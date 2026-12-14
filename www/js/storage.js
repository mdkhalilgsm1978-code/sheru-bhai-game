/* SHERU BHAI: FROM BEGGAR TO BILLIONAIRE — storage.js
   Versioned, corruption-safe localStorage persistence.
   Vanilla JS IIFE, attaches to window.SB. */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  var KEY = 'sheru-bhai-save-v1';
  var DEVICE_KEY = 'sheru-bhai-device-id';
  var deviceMemory = null;
  var VERSION = 1;

  /* In-memory fallback if localStorage is unavailable (private mode etc.). */
  var memoryFallback = null;

  function lsGet() {
    try {
      return window.localStorage ? window.localStorage.getItem(KEY) : memoryFallback;
    } catch (e) {
      return memoryFallback;
    }
  }

  function lsSet(value) {
    memoryFallback = value;
    try {
      if (window.localStorage) window.localStorage.setItem(KEY, value);
    } catch (e) { /* quota / blocked: memory copy still works for the session */ }
  }

  function lsRemove() {
    memoryFallback = null;
    try {
      if (window.localStorage) window.localStorage.removeItem(KEY);
    } catch (e) { /* ignore */ }
  }

  function lsGetKey(k) {
    try { return window.localStorage ? window.localStorage.getItem(k) : null; }
    catch (e) { return null; }
  }
  function lsSetKey(k, v) {
    try { if (window.localStorage) window.localStorage.setItem(k, v); } catch (e) { /* ignore */ }
  }
  function newUuid() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    } catch (e) { /* fall through */ }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      var r = Math.floor(Math.random() * 16);
      var v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }
  function validDeviceId(v) { return typeof v === 'string' && v.length >= 8 && v.length <= 64; }
  /* One account per device: the deviceId is generated ONCE and then reused
     forever (localStorage key + inside the save). Never regenerated while
     either copy survives. */
  function ensureDeviceId(state) {
    var id = lsGetKey(DEVICE_KEY) || deviceMemory ||
      (state && validDeviceId(state.deviceId) ? state.deviceId : null);
    if (!validDeviceId(id)) id = newUuid();
    deviceMemory = id;
    lsSetKey(DEVICE_KEY, id);
    if (state) state.deviceId = id;
    return id;
  }
  function deviceShortId(state) {
    var id = ensureDeviceId(state || null);
    return id.slice(-6).toUpperCase();
  }

  function defaultState() {
    return {
      version: VERSION,
      profile: {
        username: '',
        avatar: '🦁',
        country: 'BD',
        flag: '🇧🇩',
        createdAt: new Date().toISOString()
      },
      coins: 0,
      lifetimeCoins: 0,
      level: 1,
      selectedOutfit: 1,
      unlockedOutfits: [1],
      bestScore: 0,
      bestByMode: {},
      stats: {
        gamesPlayed: 0,
        itemsCollected: 0,
        banknotes: 0,
        goldCoins: 0,
        diamonds: 0,
        taxHits: 0,
        totalEarned: 0,
        noTaxGames: 0
      },
      missions: { date: '', progress: {}, claimed: {}, endless: { active: [], seq: 0, completed: 0, tiers: {} } },
      achievements: { unlocked: {}, claimed: {} },
      daily: { lastClaimDate: '', streak: 0, dayIndex: 0 },
      settings: { music: true, sfx: true, vibration: true, graphics: 'high', language: 'en' },
      records: {
        daily: { key: '', score: 0 },
        weekly: { key: '', score: 0 },
        allTime: 0
      },
      pendingSessions: [],
      onboarded: false,
      deviceId: '',
      accountUid: '',
      cloudSyncPending: false,
      resetAt: 0
    };
  }

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  /* Deep-merge saved data over defaults so new fields appear automatically
     and missing/corrupt sections fall back to defaults. Arrays and
     primitives from the save win when present and of a sane type. */
  function mergeDefaults(defaults, saved) {
    if (!isPlainObject(saved)) return defaults;
    var out = {};
    var key;
    for (key in defaults) {
      if (!Object.prototype.hasOwnProperty.call(defaults, key)) continue;
      var d = defaults[key];
      var s = saved[key];
      if (s === undefined || s === null) {
        out[key] = d;
      } else if (isPlainObject(d) && isPlainObject(s)) {
        out[key] = mergeDefaults(d, s);
      } else if (Array.isArray(d)) {
        out[key] = Array.isArray(s) ? s.slice() : d;
      } else if (typeof d === 'number') {
        out[key] = (typeof s === 'number' && isFinite(s)) ? s : d;
      } else if (typeof d === 'boolean') {
        out[key] = (typeof s === 'boolean') ? s : d;
      } else if (typeof d === 'string') {
        out[key] = (typeof s === 'string') ? s : d;
      } else {
        out[key] = s;
      }
    }
    /* Keep unknown extra keys from the save (forward compatibility),
       except a stale version number. */
    for (key in saved) {
      if (!Object.prototype.hasOwnProperty.call(saved, key)) continue;
      if (!(key in out) && key !== 'version') out[key] = saved[key];
    }
    out.version = VERSION;
    return out;
  }

  function sanitize(state) {
    /* Numbers that must never be negative or NaN. */
    ['coins', 'lifetimeCoins', 'bestScore'].forEach(function (k) {
      state[k] = Math.max(0, Math.floor(Number(state[k]) || 0));
    });
    state.level = Math.min(10, Math.max(1, Math.floor(Number(state.level) || 1)));
    state.selectedOutfit = Math.min(10, Math.max(1, Math.floor(Number(state.selectedOutfit) || 1)));
    if (!Array.isArray(state.unlockedOutfits) || state.unlockedOutfits.length === 0) {
      state.unlockedOutfits = [1];
    }
    state.unlockedOutfits = state.unlockedOutfits
      .map(function (n) { return Math.min(10, Math.max(1, Math.floor(Number(n) || 1))); })
      .filter(function (n, i, arr) { return arr.indexOf(n) === i; })
      .sort(function (a, b) { return a - b; });
    if (state.unlockedOutfits.indexOf(state.selectedOutfit) === -1) {
      state.selectedOutfit = state.unlockedOutfits[state.unlockedOutfits.length - 1];
    }
    if (!Array.isArray(state.pendingSessions)) state.pendingSessions = [];
    return state;
  }

  function load() {
    var raw = lsGet();
    var state;
    if (!raw) {
      state = defaultState();
    } else {
      try {
        var parsed = JSON.parse(raw);
        state = isPlainObject(parsed)
          ? sanitize(mergeDefaults(defaultState(), parsed))
          : defaultState();
      } catch (e) {
        state = defaultState(); /* corrupted save: start fresh, never crash */
      }
    }
    ensureDeviceId(state); /* returning device: same account, auto-detected */
    return state;
  }

  function save(state) {
    if (!isPlainObject(state)) return false;
    try {
      state.version = VERSION;
      ensureDeviceId(state);
      lsSet(JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function reset() {
    var id = ensureDeviceId(null);
    lsRemove();
    var fresh = defaultState();
    fresh.deviceId = id; /* reset progress, NOT the device account */
    lsSetKey(DEVICE_KEY, id);
    return fresh;
  }

  /* ---- record keys -------------------------------------------------- */
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function dailyKey(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  /* ISO-8601 year-week, e.g. "2026-W50". */
  function weeklyKey(date) {
    var d = new Date(Date.UTC(
      (date || new Date()).getFullYear(),
      (date || new Date()).getMonth(),
      (date || new Date()).getDate()
    ));
    var dayNum = d.getUTCDay() || 7;               /* Mon=1 .. Sun=7 */
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);     /* shift to Thursday */
    var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    var week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
    return d.getUTCFullYear() + '-W' + pad2(week);
  }

  /* ------------------------------------------------------------------ *
   * recordScore(state, result) -> { isBest }
   * Updates bestScore, bestByMode[mode] and daily/weekly/all-time
   * records from result.score, then persists the state.
   * ------------------------------------------------------------------ */
  function recordScore(state, result) {
    if (!isPlainObject(state) || !result) return { isBest: false };
    var score = Math.max(0, Math.floor(Number(result.score) || 0));
    var mode = result.mode || 'classic';
    var now = result.endedAt ? new Date(result.endedAt) : new Date();
    if (isNaN(now.getTime())) now = new Date();

    if (!isPlainObject(state.bestByMode)) state.bestByMode = {};
    if (!isPlainObject(state.records)) state.records = defaultState().records;

    var isBest = score > (Number(state.bestScore) || 0);
    if (isBest) state.bestScore = score;
    if (score > (Number(state.bestByMode[mode]) || 0)) state.bestByMode[mode] = score;

    var dKey = dailyKey(now);
    if (state.records.daily.key !== dKey) state.records.daily = { key: dKey, score: 0 };
    if (score > state.records.daily.score) state.records.daily.score = score;

    var wKey = weeklyKey(now);
    if (state.records.weekly.key !== wKey) state.records.weekly = { key: wKey, score: 0 };
    if (score > state.records.weekly.score) state.records.weekly.score = score;

    if (score > (Number(state.records.allTime) || 0)) state.records.allTime = score;

    save(state);
    return { isBest: isBest };
  }

  SB.storage = {
    load: load,
    save: save,
    reset: reset,
    defaultState: defaultState,
    recordScore: recordScore,
    /* helpers exposed for UI convenience */
    dailyKey: dailyKey,
    weeklyKey: weeklyKey,
    KEY: KEY,
    DEVICE_KEY: DEVICE_KEY
  };
  SB.device = {
    ensureId: ensureDeviceId,
    id: function (state) { return ensureDeviceId(state || null); },
    shortId: deviceShortId
  };
})();
