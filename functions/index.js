/**
 * SHERU BHAI — Cloud Functions (2nd gen).
 *
 * submitScore: the ONLY way a score reaches the global leaderboard.
 *   - Requires a signed-in player (anonymous accounts included).
 *   - Validates the session shape and rejects physically implausible runs.
 *   - Dedupes by sessionId, so offline retries can never double-count.
 *   - Writes authoritative fields (highestScore / totalCoins /
 *     currentLevel / lifetimeCoins) and leaderboard entries with the
 *     Admin SDK. Clients cannot write any of those (see firestore.rules).
 *
 * claimDailyReward: server-dated daily reward for the global economy.
 *   (The shipped client claims daily rewards locally; this callable is
 *   ready if daily coins ever move server-side.)
 */
'use strict';

const { onCall, HttpsError } = require('firebase-functions/v2/https');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();
const { FieldValue } = admin.firestore;

const LEVEL_THRESHOLDS = [0, 500, 2000, 5000, 15000, 35000, 75000, 150000, 300000, 750000];
const DAILY_REWARDS = [100, 200, 300, 500, 750, 1000, 1500];
// Level-up rewards + mission/achievement claims can legitimately push a
// player's lifetime total a little beyond one session's caught coins.
const REWARD_SLACK = 25000;

const MODES = {
  classic: 'classic',
  time: 'time',
  timechallenge: 'time',
  goldrush: 'goldrush',
  survival: 'survival',
};

function levelForLifetime(lifetimeCoins) {
  let level = 1;
  LEVEL_THRESHOLDS.forEach((threshold, i) => {
    if (lifetimeCoins >= threshold) level = i + 1;
  });
  return level;
}

/** Period document ids — must match www/js/firebase.js exactly (UTC). */
function periodIds(date) {
  const daily = 'daily-' + date.toISOString().slice(0, 10);
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day); // Thursday of this ISO week
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  const weekly = 'weekly-' + d.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
  return { allTime: 'allTime', daily, weekly };
}

function requireInt(data, field, min, max) {
  const value = data[field];
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new HttpsError('invalid-argument', `Field "${field}" must be an integer between ${min} and ${max}.`);
  }
  return value;
}

function sanitizeProfile(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  let username = String(p.username || 'SheruFan').replace(/[<>&"']/g, '').trim().slice(0, 16);
  if (username.length < 3) username = 'SheruFan';
  return {
    username,
    avatar: String(p.avatar || '🦁').slice(0, 8),
    country: String(p.country || 'BD').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase() || 'BD',
    flag: String(p.flag || '🇧🇩').slice(0, 8),
    selectedOutfit: Math.min(10, Math.max(1, Number(p.selectedOutfit) || 1)),
  };
}

exports.submitScore = onCall(async (request) => {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'Sign in (anonymous is fine) before submitting a score.');
  }
  const uid = request.auth.uid;
  const data = request.data && typeof request.data === 'object' ? request.data : {};

  const sessionId = String(data.sessionId || '');
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(sessionId)) {
    throw new HttpsError('invalid-argument', 'A valid sessionId is required.');
  }
  const modeKey = String(data.mode || '').toLowerCase().replace(/[^a-z]/g, '');
  const mode = MODES[modeKey];
  if (!mode) {
    throw new HttpsError('invalid-argument', 'Unknown game mode.');
  }

  const durationSec = Number(data.durationSec);
  if (!Number.isFinite(durationSec) || durationSec < 5 || durationSec > 3600) {
    throw new HttpsError('invalid-argument', 'durationSec must be between 5 and 3600.');
  }
  const score = requireInt(data, 'score', 0, 100000000);
  const coinsCollected = requireInt(data, 'coinsCollected', 0, 100000000);
  const itemsCollected = requireInt(data, 'itemsCollected', 0, 1000000);
  const banknotes = requireInt(data, 'banknotes', 0, 1000000);
  const goldCoins = requireInt(data, 'goldCoins', 0, 1000000);
  const diamonds = requireInt(data, 'diamonds', 0, 1000000);
  const taxHits = requireInt(data, 'taxHits', 0, 100000);
  const taxPenalty = requireInt(data, 'taxPenalty', 0, 100000000);

  // Plausibility caps: even a perfect Gold Rush run has physical limits.
  const scorePerSecond = mode === 'goldrush' ? 4000 : 2500;
  if (score > durationSec * scorePerSecond + 5000) {
    throw new HttpsError('invalid-argument', 'Score is not plausible for this session length.');
  }
  if (itemsCollected > durationSec * 4 + 20) {
    throw new HttpsError('invalid-argument', 'Too many items for this session length.');
  }
  if (banknotes + goldCoins + diamonds > itemsCollected + 20) {
    throw new HttpsError('invalid-argument', 'Item breakdown does not match itemsCollected.');
  }
  if (coinsCollected > score + durationSec * 1000 + 10000) {
    throw new HttpsError('invalid-argument', 'coinsCollected is not consistent with the score.');
  }

  const profile = sanitizeProfile(data.profile);
  const claimedLifetime = Number.isInteger(data.lifetimeCoins) && data.lifetimeCoins >= 0
    ? data.lifetimeCoins : null;

  const periods = periodIds(new Date());
  const userRef = db.collection('users').doc(uid);
  const processedRef = db.collection('processedSessions').doc(uid + '_' + sessionId);
  const entryRefs = {
    allTime: db.collection('leaderboards').doc(periods.allTime).collection('entries').doc(uid),
    daily: db.collection('leaderboards').doc(periods.daily).collection('entries').doc(uid),
    weekly: db.collection('leaderboards').doc(periods.weekly).collection('entries').doc(uid),
  };

  return db.runTransaction(async (tx) => {
    const [processedSnap, userSnap, allTimeSnap, dailySnap, weeklySnap] = await Promise.all([
      tx.get(processedRef),
      tx.get(userRef),
      tx.get(entryRefs.allTime),
      tx.get(entryRefs.daily),
      tx.get(entryRefs.weekly),
    ]);
    const user = userSnap.exists ? userSnap.data() : {};

    if (processedSnap.exists) {
      // Offline retry of an already-counted session: report, never re-credit.
      return {
        ok: true,
        duplicate: true,
        highestScore: user.highestScore || 0,
        totalCoins: user.totalCoins || 0,
        currentLevel: user.currentLevel || 1,
      };
    }

    const previousLifetime = Number(user.lifetimeCoins) || 0;
    const maxLifetime = previousLifetime + coinsCollected + REWARD_SLACK;
    const lifetimeCoins = claimedLifetime === null
      ? previousLifetime + coinsCollected
      : Math.min(Math.max(previousLifetime, claimedLifetime), maxLifetime);
    const currentLevel = levelForLifetime(lifetimeCoins);
    const highestScore = Math.max(Number(user.highestScore) || 0, score);
    const totalCoins = Math.max(Number(user.totalCoins) || 0, lifetimeCoins);

    tx.set(processedRef, {
      uid, sessionId, mode, score, coinsCollected, durationSec,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.set(userRef, {
      username: profile.username,
      avatar: profile.avatar,
      country: profile.country,
      flag: profile.flag,
      selectedOutfit: profile.selectedOutfit,
      highestScore,
      totalCoins,
      lifetimeCoins,
      currentLevel,
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });

    const best = {};
    const snaps = { allTime: allTimeSnap, daily: dailySnap, weekly: weeklySnap };
    Object.keys(entryRefs).forEach((key) => {
      const existing = snaps[key].exists ? (Number(snaps[key].data().verifiedScore) || 0) : null;
      best[key] = existing === null ? score : Math.max(existing, score);
      if (existing === null || score > existing) {
        tx.set(entryRefs[key], {
          username: profile.username,
          avatar: profile.avatar,
          flag: profile.flag,
          level: currentLevel,
          verifiedScore: score,
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    });

    return { ok: true, duplicate: false, highestScore, totalCoins, currentLevel, best };
  });
});

exports.claimDailyReward = onCall(async (request) => {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'Sign in (anonymous is fine) before claiming a daily reward.');
  }
  const uid = request.auth.uid;
  const userRef = db.collection('users').doc(uid);
  const now = new Date();
  const today = now.toISOString().slice(0, 10); // server date (UTC)
  const yesterday = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(userRef);
    const user = snap.exists ? snap.data() : {};
    const daily = user.daily && typeof user.daily === 'object' ? user.daily : {};
    if (daily.lastClaimDate === today) {
      throw new HttpsError('already-exists', 'Daily reward already claimed today.');
    }
    const consecutive = daily.lastClaimDate === yesterday;
    const dayIndex = consecutive ? ((Number(daily.dayIndex) || 0) + 1) % 7 : 0;
    const streak = consecutive ? (Number(daily.streak) || 0) + 1 : 1;
    const coins = DAILY_REWARDS[dayIndex];
    tx.set(userRef, {
      daily: { lastClaimDate: today, streak, dayIndex },
      rewardCoins: FieldValue.increment(coins),
      updatedAt: FieldValue.serverTimestamp(),
    }, { merge: true });
    return { ok: true, coins, streak, dayIndex, lastClaimDate: today };
  });
});
