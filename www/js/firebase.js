/* ============================================================================
   SHERU BHAI — SB.firebase
   Local mode by default (no config => no network, no fake players, ever).
   With a config: anonymous Firebase Auth + Firestore leaderboards +
   submitScore Cloud Function (server-verified scores). Every failure
   degrades gracefully to local mode; nothing here throws into the UI.
   ============================================================================ */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var LOCAL_MESSAGE = 'Local Mode — connect Firebase for the world leaderboard';

  var status = 'local';           // 'local' | 'connecting' | 'global' | 'offline'
  var listeners = [];
  var stateRef = null;
  var app = null, auth = null, db = null, functions = null, mods = null;
  var uid = null;
  var initPromise = null;
  var syncing = false;
  var cloudListeners = [];
  var cloudTimer = null;
  var cloudPushing = false;
  var lastCloudFingerprint = '';
  var lastCloudPushAt = 0;

  function config() {
    var c = window.SHERU_FIREBASE_CONFIG;
    if (c && typeof c === 'object' && c.apiKey && c.projectId && c.appId) return c;
    return null;
  }
  function setStatus(next) {
    if (status === next) return;
    status = next;
    listeners.slice().forEach(function (cb) {
      try { cb(status); } catch (e) { /* listener errors never break the game */ }
    });
  }
  function save() {
    try { if (stateRef && SB.storage) SB.storage.save(stateRef); } catch (e) { /* ignore */ }
  }
  function profileOf(state) {
    var p = (state && state.profile) || {};
    return {
      username: String(p.username || 'SheruFan').slice(0, 16),
      avatar: String(p.avatar || '🦁').slice(0, 8),
      country: String(p.country || 'BD').slice(0, 2),
      flag: String(p.flag || '🇧🇩').slice(0, 8),
      selectedOutfit: Math.min(10, Math.max(1, Number(state && state.selectedOutfit) || 1))
    };
  }

  /* Period document ids — must match functions/index.js exactly. */
  function periodId(tab) {
    var now = new Date();
    if (tab === 'daily') return 'daily-' + now.toISOString().slice(0, 10); // UTC date
    if (tab === 'weekly') {
      var d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      var day = d.getUTCDay() || 7;
      d.setUTCDate(d.getUTCDate() + 4 - day); // Thursday of this ISO week
      var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      var week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
      return 'weekly-' + d.getUTCFullYear() + '-W' + (week < 10 ? '0' : '') + week;
    }
    return 'allTime'; // 'global' and 'allTime' tabs share the all-time board
  }

  function localLeaderboard(tab, state) {
    var records = (state && state.records) || {};
    var score = 0;
    if (tab === 'daily') score = Number(records.daily && records.daily.score) || 0;
    else if (tab === 'weekly') score = Number(records.weekly && records.weekly.score) || 0;
    else {
      var at = records.allTime;
      score = Number(at && typeof at === 'object' ? at.score : at) || 0;
      if (!score) score = Number(state && state.bestScore) || 0;
    }
    var entries = [];
    if (score > 0) {
      var p = profileOf(state);
      entries.push({
        rank: 1, username: p.username, avatar: p.avatar, flag: p.flag,
        score: score, level: Number(state && state.level) || 1, isMe: true
      });
    }
    return {
      mode: 'local', entries: entries, ownRank: entries.length ? 1 : null,
      message: LOCAL_MESSAGE
    };
  }

  function upsertProfile(state) {
    if (!db || !uid || !mods) return Promise.resolve();
    var p = profileOf(state);
    // Whitelisted display fields ONLY (see firestore.rules). Authoritative
    // fields (verifiedScore / highestScore / totalCoins / currentLevel) are
    // written exclusively by the submitScore Cloud Function.
    return mods.firestore.setDoc(
      mods.firestore.doc(db, 'users', uid),
      {
        username: p.username, avatar: p.avatar, country: p.country,
        flag: p.flag, selectedOutfit: p.selectedOutfit,
        updatedAt: mods.firestore.serverTimestamp()
      },
      { merge: true }
    ).catch(function () { /* profile sync is best-effort */ });
  }


  /* ---------------- device account cloud save (players/{uid}) ----------------
     One account per device: anonymous uid persisted on the device +
     deviceId in localStorage. No Gmail/Google anywhere. Local-first:
     progress always saves locally; cloud sync is throttled and queued. */
  function num(v) { return Math.max(0, Math.floor(Number(v) || 0)); }
  function plainMap(v) { return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }

  function cloudDocOf(state) {
    var p = profileOf(state);
    return {
      coins: num(state && state.coins),
      lifetimeCoins: num(state && state.lifetimeCoins),
      level: Math.min(10, Math.max(1, num(state && state.level) || 1)),
      bestScore: num(state && state.bestScore),
      bestByMode: plainMap(state && state.bestByMode),
      username: String((state && state.profile && state.profile.username) || '').slice(0, 16),
      avatar: p.avatar, country: p.country, flag: p.flag,
      selectedOutfit: p.selectedOutfit,
      unlockedOutfits: Array.isArray(state && state.unlockedOutfits) ? state.unlockedOutfits.slice() : [1],
      daily: plainMap(state && state.daily),
      missions: plainMap(state && state.missions),
      achievements: plainMap(state && state.achievements),
      stats: plainMap(state && state.stats),
      records: plainMap(state && state.records),
      deviceId: String((state && state.deviceId) || '').slice(0, 64),
      resetAt: num(state && state.resetAt)
    };
  }

  function mergeMaxMap(local, cloud) {
    var out = {};
    var k;
    for (k in plainMap(local)) out[k] = local[k];
    for (k in plainMap(cloud)) {
      if (typeof cloud[k] === 'number' && typeof out[k] === 'number') out[k] = Math.max(out[k], cloud[k]);
      else if (out[k] === undefined) out[k] = cloud[k];
      else if (cloud[k] && typeof cloud[k] === 'object' && out[k] && typeof out[k] === 'object') {
        out[k] = mergeMaxMap(out[k], cloud[k]);
      }
    }
    return out;
  }

  /* Merge a cloud doc into local state. Never downgrades progress.
     Returns true when local state changed (caller persists + re-renders). */
  function mergeCloud(state, cloud) {
    if (!state || !cloud || typeof cloud !== 'object') return false;
    var localReset = num(state.resetAt), cloudReset = num(cloud.resetAt);
    if (localReset > cloudReset) return false; /* local reset is newer: push wins */
    var before = JSON.stringify(cloudDocOf(state));
    var cloudAhead = num(cloud.lifetimeCoins) > num(state.lifetimeCoins);
    if (cloudReset > localReset) {
      /* A reset happened on this account after our local copy: adopt cloud. */
      state.coins = num(cloud.coins);
      state.lifetimeCoins = num(cloud.lifetimeCoins);
      state.level = Math.min(10, Math.max(1, num(cloud.level) || 1));
      state.bestScore = num(cloud.bestScore);
      state.bestByMode = plainMap(cloud.bestByMode);
      state.resetAt = cloudReset;
    } else {
      state.coins = Math.max(num(state.coins), num(cloud.coins));
      state.lifetimeCoins = Math.max(num(state.lifetimeCoins), num(cloud.lifetimeCoins));
      state.level = Math.max(Math.min(10, Math.max(1, num(state.level) || 1)),
        Math.min(10, Math.max(1, num(cloud.level) || 1)));
      state.bestScore = Math.max(num(state.bestScore), num(cloud.bestScore));
      state.bestByMode = mergeMaxMap(state.bestByMode, cloud.bestByMode);
    }
    var unlocked = {};
    (Array.isArray(state.unlockedOutfits) ? state.unlockedOutfits : [1]).forEach(function (n) { unlocked[n] = true; });
    (Array.isArray(cloud.unlockedOutfits) ? cloud.unlockedOutfits : []).forEach(function (n) { unlocked[n] = true; });
    state.unlockedOutfits = Object.keys(unlocked).map(Number)
      .filter(function (n) { return n >= 1 && n <= 10; }).sort(function (a, b) { return a - b; });
    if (!state.unlockedOutfits.length) state.unlockedOutfits = [1];
    if (cloudAhead && cloud.selectedOutfit) {
      state.selectedOutfit = Math.min(10, Math.max(1, num(cloud.selectedOutfit) || 1));
    }
    if (state.unlockedOutfits.indexOf(state.selectedOutfit) === -1) {
      state.selectedOutfit = state.unlockedOutfits[state.unlockedOutfits.length - 1];
    }
    if (!state.profile) state.profile = {};
    if (cloud.username && (!state.profile.username || cloudAhead)) {
      state.profile.username = String(cloud.username).slice(0, 16);
      if (cloud.avatar) state.profile.avatar = String(cloud.avatar).slice(0, 8);
      if (cloud.country) state.profile.country = String(cloud.country).slice(0, 2);
      if (cloud.flag) state.profile.flag = String(cloud.flag).slice(0, 8);
    }
    if (state.profile.username) state.onboarded = true;
    var cd = plainMap(cloud.daily), ld = plainMap(state.daily);
    if (String(cd.lastClaimDate || '') > String(ld.lastClaimDate || '')) state.daily = cd;
    var cm = plainMap(cloud.missions), lm = plainMap(state.missions);
    if (String(cm.date || '') > String(lm.date || '')) state.missions = cm;
    else if (cm.date && cm.date === lm.date) {
      var le = plainMap(lm.endless), ce = plainMap(cm.endless);
      state.missions = {
        date: lm.date,
        progress: mergeMaxMap(lm.progress, cm.progress),
        claimed: mergeMaxMap(lm.claimed, cm.claimed),
        endless: (num(ce.completed) > num(le.completed)) ? ce : le
      };
    } else if (plainMap(cm.endless).active && !plainMap(lm.endless).active) {
      state.missions.endless = cm.endless;
    }
    state.achievements = mergeMaxMap(state.achievements, cloud.achievements);
    state.stats = mergeMaxMap(state.stats, cloud.stats);
    state.records = mergeMaxMap(state.records, cloud.records);
    return JSON.stringify(cloudDocOf(state)) !== before;
  }

  function cloudFingerprint(state) {
    var d = cloudDocOf(state || {});
    return [d.coins, d.lifetimeCoins, d.level, d.bestScore, d.username,
      d.selectedOutfit, d.resetAt].join('|');
  }

  function markCloudPending(pending) {
    if (stateRef && stateRef.cloudSyncPending !== pending) {
      stateRef.cloudSyncPending = pending;
      save();
    }
  }

  function pushCloudSave(state, force) {
    stateRef = state || stateRef;
    if (!stateRef) return Promise.resolve(false);
    if (!config() || status !== 'global' || !db || !uid || !mods) {
      markCloudPending(true); /* queued: syncs when back online */
      return Promise.resolve(false);
    }
    var fp = cloudFingerprint(stateRef);
    if (!force && fp === lastCloudFingerprint) { markCloudPending(false); return Promise.resolve(true); }
    if (cloudPushing) { markCloudPending(true); return Promise.resolve(false); }
    cloudPushing = true;
    var doc = cloudDocOf(stateRef);
    doc.updatedAt = mods.firestore.serverTimestamp();
    var writes = [mods.firestore.setDoc(mods.firestore.doc(db, 'players', uid), doc, { merge: true })];
    if (doc.deviceId) {
      writes.push(mods.firestore.setDoc(
        mods.firestore.doc(db, 'recovery', doc.deviceId), doc, { merge: true })
        .catch(function () { /* recovery mirror best-effort until rules published */ }));
    }
    return Promise.all(writes)
      .then(function () {
        cloudPushing = false;
        lastCloudFingerprint = fp;
        lastCloudPushAt = Date.now();
        markCloudPending(false);
        return true;
      })
      .catch(function (err) {
        cloudPushing = false;
        console.warn('[SheruBhai] Cloud save queued (will retry):', err && err.message);
        markCloudPending(true);
        return false;
      });
  }

  /* Throttled: at most one cloud write per 5s from progress changes. */
  function queueCloudSave(state) {
    stateRef = state || stateRef;
    if (!stateRef) return;
    markCloudPending(true);
    if (cloudTimer) return;
    var wait = Math.max(0, 5000 - (Date.now() - lastCloudPushAt));
    cloudTimer = setTimeout(function () {
      cloudTimer = null;
      pushCloudSave(stateRef);
    }, wait);
  }

  function fetchCloudSave(state) {
    stateRef = state || stateRef;
    if (!db || !uid || !mods || !stateRef) return Promise.resolve(false);
    return mods.firestore.getDoc(mods.firestore.doc(db, 'players', uid))
      .then(function (snap) {
        var changed = false;
        if (snap.exists()) changed = mergeCloud(stateRef, snap.data() || {});
        if (changed) {
          save();
          cloudListeners.slice().forEach(function (cb) {
            try { cb(stateRef); } catch (e) { /* ignore */ }
          });
          try { window.dispatchEvent(new Event('sb-cloud-restored')); } catch (e) { /* ignore */ }
        }
        /* Local ahead (or first run): push our copy up. */
        return pushCloudSave(stateRef, !snap.exists()).then(function () { return changed; });
      })
      .catch(function (err) {
        console.warn('[SheruBhai] Cloud restore skipped:', err && err.message);
        markCloudPending(true);
        return false;
      });
  }

  /* Gameplay saves locally every catch; poll fingerprint to sync progress. */
  function startCloudSyncLoop() {
    if (startCloudSyncLoop.started) return;
    startCloudSyncLoop.started = true;
    setInterval(function () {
      if (!stateRef || status !== 'global') return;
      if (cloudFingerprint(stateRef) !== lastCloudFingerprint) queueCloudSave(stateRef);
    }, 15000);
  }

  function init(state) {
    stateRef = state || stateRef;
    var cfg = config();
    if (!cfg) { setStatus('local'); return Promise.resolve(status); }
    if (status === 'global' && uid) {
      return upsertProfile(stateRef)
        .then(function () { return pushCloudSave(stateRef); })
        .then(function () { return status; });
    }
    if (initPromise) return initPromise;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
      return Promise.resolve(status);
    }
    setStatus('connecting');
    initPromise = Promise.all([
      import(SDK + 'firebase-app.js'),
      import(SDK + 'firebase-auth.js'),
      import(SDK + 'firebase-firestore.js'),
      import(SDK + 'firebase-functions.js')
    ]).then(function (loaded) {
      mods = { app: loaded[0], auth: loaded[1], firestore: loaded[2], functions: loaded[3] };
      app = mods.app.initializeApp(cfg);
      auth = mods.auth.getAuth(app);
      db = mods.firestore.getFirestore(app);
      functions = mods.functions.getFunctions(app);
      // Persist the anonymous session on this device (default behaviour,
      // requested explicitly so the same player keeps the same uid).
      return mods.auth.setPersistence(auth, mods.auth.browserLocalPersistence)
        .catch(function () { return null; });
    }).then(function () {
      /* Wait for Firebase to restore the persisted device session first.
         Checking auth.currentUser immediately can read null before restore
         finishes and mint a NEW anonymous account on the same device. */
      return new Promise(function (resolve) {
        var done = false;
        var unsub = mods.auth.onAuthStateChanged(auth, function (user) {
          if (done) return;
          done = true;
          try { unsub(); } catch (e) { /* ignore */ }
          resolve(user || null);
        });
        setTimeout(function () {
          if (!done) { done = true; resolve(auth.currentUser || null); }
        }, 4000);
      });
    }).then(function (existing) {
      if (existing) return existing; /* same device = same account */
      return mods.auth.signInAnonymously(auth).then(function (cred) { return cred.user; });
    }).then(function (user) {
      uid = user && user.uid;
      if (stateRef && uid) { stateRef.accountUid = uid; save(); }
      setStatus('global');
      startCloudSyncLoop();
      return upsertProfile(stateRef).then(function () { return fetchCloudSave(stateRef); });
    }).then(function () {
      initPromise = null;
      return syncPending(stateRef).then(function () { return status; });
    }).catch(function (err) {
      initPromise = null;
      console.warn('[SheruBhai] Firebase unavailable, staying local:', err && err.message);
      setStatus(typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'local');
      return status;
    });
    return initPromise;
  }

  function queuePending(state, result) {
    if (!state) return;
    if (!Array.isArray(state.pendingSessions)) state.pendingSessions = [];
    var exists = state.pendingSessions.some(function (s) { return s && s.sessionId === result.sessionId; });
    if (!exists) state.pendingSessions.push(result);
    save();
  }

  function callSubmit(state, result) {
    var callable = mods.functions.httpsCallable(functions, 'submitScore');
    var payload = {
      sessionId: result.sessionId, mode: result.mode, score: result.score,
      coinsCollected: result.coinsCollected, taxPenalty: result.taxPenalty,
      itemsCollected: result.itemsCollected, banknotes: result.banknotes,
      goldCoins: result.goldCoins, diamonds: result.diamonds,
      taxHits: result.taxHits, durationSec: result.durationSec,
      startedAt: result.startedAt, endedAt: result.endedAt,
      lifetimeCoins: Number(state && state.lifetimeCoins) || 0,
      level: Number(state && state.level) || 1,
      profile: profileOf(state)
    };
    return callable(payload).then(function (res) { return res && res.data; });
  }

  /* Spark-plan fallback: Cloud Functions need the Blaze plan, so when the
     submitScore function is not deployed the game writes its OWN leaderboard
     entry directly. firestore.rules constrain this tightly: own uid only,
     whitelisted fields, score capped, and scores can only move up. When the
     function is deployed later it takes over automatically (tried first). */
  function directSubmit(state, result) {
    var p = profileOf(state);
    var score = Math.max(0, Math.floor(Number(result.score) || 0));
    var entry = {
      uid: uid,
      username: p.username, avatar: p.avatar, country: p.country, flag: p.flag,
      verifiedScore: score,
      level: Math.min(10, Math.max(1, Number(state && state.level) || 1)),
      totalCoins: Math.max(0, Math.floor(Number(state && state.lifetimeCoins) || 0)),
      updatedAt: mods.firestore.serverTimestamp()
    };
    var periods = [periodId('allTime'), periodId('daily'), periodId('weekly')];
    var chain = Promise.resolve();
    periods.forEach(function (period) {
      chain = chain.then(function () {
        var ref = mods.firestore.doc(db, 'leaderboards', period, 'entries', uid);
        return mods.firestore.runTransaction(db, function (tx) {
          return tx.get(ref).then(function (snap) {
            var existing = snap.exists() ? (Number(snap.data().verifiedScore) || 0) : -1;
            if (score >= existing) tx.set(ref, entry);
          });
        });
      });
    });
    return chain.then(function () { return { ok: true, via: 'direct' }; });
  }

  function submitWithFallback(state, result) {
    return callSubmit(state, result).catch(function (err) {
      var code = String((err && err.code) || '');
      if (code.indexOf('invalid-argument') >= 0) throw err; // permanent reject
      return directSubmit(state, result);
    });
  }

  function submitSession(state, result) {
    stateRef = state || stateRef;
    queueCloudSave(stateRef);
    if (!result || !result.sessionId) return Promise.resolve({ ok: false, mode: status });
    if (Number(result.durationSec) < 5) {
      // Too short to be a verified session (server minimum is 5s): keep it
      // local-only instead of queueing a session that can never succeed.
      return Promise.resolve({ ok: false, mode: status, skipped: true });
    }
    if (!config()) return Promise.resolve({ ok: false, mode: 'local' });
    if (status !== 'global' || !functions || !uid) {
      queuePending(state, result);
      if (typeof navigator !== 'undefined' && navigator.onLine) init(state);
      return Promise.resolve({ ok: false, mode: status, queued: true });
    }
    return submitWithFallback(state, result).then(function (data) {
      if (state && Array.isArray(state.pendingSessions)) {
        state.pendingSessions = state.pendingSessions.filter(function (s) {
          return !s || s.sessionId !== result.sessionId;
        });
        save();
      }
      return { ok: true, mode: 'global', data: data || null };
    }).catch(function (err) {
      var code = String((err && err.code) || '');
      if (code.indexOf('invalid-argument') >= 0) {
        console.warn('[SheruBhai] submitScore rejected this session permanently:', err && err.message);
        return { ok: false, mode: status, rejected: true };
      }
      console.warn('[SheruBhai] submitScore failed, queued for retry:', err && err.message);
      queuePending(state, result);
      return { ok: false, mode: status, queued: true };
    });
  }

  function syncPending(state) {
    stateRef = state || stateRef;
    if (syncing || status !== 'global' || !functions || !uid) return Promise.resolve(0);
    var queue = (stateRef && Array.isArray(stateRef.pendingSessions))
      ? stateRef.pendingSessions.slice() : [];
    if (!queue.length) return Promise.resolve(0);
    syncing = true;
    var sent = 0;
    var chain = Promise.resolve();
    queue.forEach(function (result) {
      chain = chain.then(function () {
        return submitWithFallback(stateRef, result).then(function () {
          sent += 1;
          stateRef.pendingSessions = stateRef.pendingSessions.filter(function (s) {
            return !s || s.sessionId !== result.sessionId;
          });
          save();
        }).catch(function (err) {
          var code = String((err && err.code) || '');
          if (code.indexOf('invalid-argument') >= 0 || Number(result.durationSec) < 5) {
            // Permanently unverifiable: drop it so it cannot block the queue.
            stateRef.pendingSessions = stateRef.pendingSessions.filter(function (s) {
              return !s || s.sessionId !== result.sessionId;
            });
            save();
          }
          /* otherwise keep it queued for the next reconnect */
        });
      });
    });
    return chain.then(function () { syncing = false; return sent; })
      .catch(function () { syncing = false; return sent; });
  }

  function fetchLeaderboard(tab, state) {
    stateRef = state || stateRef;
    var safeTab = ['global', 'daily', 'weekly', 'allTime'].indexOf(tab) >= 0 ? tab : 'global';
    if (!config() || status !== 'global' || !db || !mods) {
      return Promise.resolve(localLeaderboard(safeTab, state));
    }
    var period = periodId(safeTab);
    var entriesRef = mods.firestore.collection(db, 'leaderboards', period, 'entries');
    var q = mods.firestore.query(
      entriesRef,
      mods.firestore.orderBy('verifiedScore', 'desc'),
      mods.firestore.limit(50)
    );
    return mods.firestore.getDocs(q).then(function (snap) {
      var entries = [];
      snap.forEach(function (docSnap) {
        var d = docSnap.data() || {};
        entries.push({
          rank: entries.length + 1,
          username: String(d.username || 'SheruFan'),
          avatar: String(d.avatar || '🦁'),
          flag: String(d.flag || ''),
          score: Number(d.verifiedScore) || 0,
          level: Number(d.level) || 1,
          isMe: docSnap.id === uid
        });
      });
      var mine = null;
      entries.forEach(function (e) { if (e.isMe) mine = e; });
      if (mine) {
        return { mode: 'global', entries: entries, ownRank: mine.rank, message: '' };
      }
      // Not in the top 50: count how many verified scores beat mine.
      return mods.firestore.getDoc(mods.firestore.doc(db, 'leaderboards', period, 'entries', uid))
        .then(function (myDoc) {
          if (!myDoc.exists()) {
            return { mode: 'global', entries: entries, ownRank: null, message: '' };
          }
          var myScore = Number(myDoc.data().verifiedScore) || 0;
          var countQ = mods.firestore.query(
            entriesRef, mods.firestore.where('verifiedScore', '>', myScore)
          );
          return mods.firestore.getCountFromServer(countQ).then(function (countSnap) {
            return {
              mode: 'global', entries: entries,
              ownRank: countSnap.data().count + 1, message: ''
            };
          });
        })
        .catch(function () {
          return { mode: 'global', entries: entries, ownRank: null, message: '' };
        });
    }).catch(function (err) {
      console.warn('[SheruBhai] Leaderboard fetch failed, showing local record:', err && err.message);
      var local = localLeaderboard(safeTab, state);
      local.message = 'Could not reach the global leaderboard — showing your local record.';
      return local;
    });
  }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('online', function () {
      if (!config()) { setStatus('local'); return; }
      init(stateRef).then(function () { return syncPending(stateRef); })
        .then(function () { return pushCloudSave(stateRef); });
    });
    window.addEventListener('pagehide', function () { pushCloudSave(stateRef); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') pushCloudSave(stateRef);
    });
    window.addEventListener('offline', function () {
      setStatus(config() ? 'offline' : 'local');
    });
  }

  SB.firebase = {
    init: init,
    status: function () { return status; },
    uid: function () { return uid || (stateRef && stateRef.accountUid) || ''; },
    pushCloudSave: pushCloudSave,
    queueCloudSave: queueCloudSave,
    fetchCloudSave: fetchCloudSave,
    restoreByCode: function (state, code) {
      stateRef = state || stateRef;
      code = String(code || '').trim().slice(0, 64);
      if (!db || !mods || !stateRef || !code) return Promise.resolve(false);
      return mods.firestore.getDoc(mods.firestore.doc(db, 'recovery', code))
        .then(function (snap) {
          if (!snap.exists()) return false;
          var data = snap.data() || {};
          mergeCloud(stateRef, data);
          stateRef.deviceId = code;
          try { window.localStorage.setItem('sheru-bhai-device-id', code); } catch (e) {}
          if (stateRef.profile && stateRef.profile.username) stateRef.onboarded = true;
          save();
          cloudListeners.slice().forEach(function (cb) { try { cb(stateRef); } catch (e) {} });
          return pushCloudSave(stateRef, true).then(function () { return true; });
        });
    },
    onCloudRestore: function (cb) { if (typeof cb === 'function') cloudListeners.push(cb); },
    _mergeCloud: mergeCloud,
    _cloudDocOf: cloudDocOf,
    submitSession: submitSession,
    fetchLeaderboard: fetchLeaderboard,
    syncPending: syncPending,
    onStatusChange: function (cb) {
      if (typeof cb === 'function') listeners.push(cb);
    }
  };
})();
