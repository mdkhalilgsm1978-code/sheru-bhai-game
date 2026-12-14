/* ============================================================================
   SHERU BHAI — SB.ads (v1.8.2)
   Adsterra banner 320x50 (menu screens, web layer in index.html) +
   Unity Rewarded (revive / 2x coins / free coins) +
   Interstitial (every 3rd finished game). Unity formats are native
   Android only via plugins/unity-ads (no-op on web, ad buttons hidden);
   the Adsterra banner is web-layer and shows wherever it can load.
   Rewards are granted ONLY when the SDK reports COMPLETED — never faked.
   ============================================================================ */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  /* ============================ CONFIG ==================================
     ADS_TEST_MODE = true  -> Unity test ads (safe for development).
     Flip to false ONLY when the Unity project is approved for real ads
     and the APK is the one players will install. One-line change.       */
  var ADS_TEST_MODE = false;
  var GAME_ID = '800527439';
  /* Unity banner disabled in v1.8.2 — banner is Adsterra (index.html).
     BP_Banner_Android is never requested or shown. */
  var PLACEMENTS = {
    rewarded: 'BP_Rewarded_Android',
    interstitial: 'BP_Interstitial_Android'
  };
  var BANNER_SCREENS = {
    'screen-menu': true, 'screen-upgrade': true, 'screen-missions': true,
    'screen-leaderboard': true, 'screen-daily': true,
    'screen-profile': true, 'screen-settings': true
    /* screen-game intentionally absent: no banner during gameplay */
  };
  var GAMES_KEY = 'sheru-bhai-ads-games-finished';
  /* ==================================================================== */

  var plugin = null;
  var native = false;
  var initialized = false;
  var initPromise = null;
  var ready = { rewarded: false, interstitial: false };
  var bannerDesired = false;   /* current screen wants a banner */
  var bannerVisible = false;   /* Adsterra banner actually on screen */
  var bannerLoaded = false;    /* Adsterra iframe present in container */
  var rewardedWatchedThisGameOver = false;
  var lastError = '';
  var initAttempts = 0;
  var sdkVersion = '';
  var nativeAttempts = 0;
  var nativeInitialized = false;
  var eventsWired = false;
  var initStartedAt = Date.now(); /* from script load: status always shows elapsed */
  var INIT_TIMEOUT_MS = 15000;
  var loadRetryTimers = {};
  function errText(e){ try{ return String((e&&e.message)||e||'unknown').slice(0,120);}catch(_){return 'unknown';} }
  function diag(){
    var secs = initStartedAt ? Math.max(0,Math.round((Date.now()-initStartedAt)/1000)) : 0;
    return 'bridge='+(native?'yes':'no')+' plugin='+(plugin?'yes':'no')+' SDK '+(sdkVersion||'?')+' • init='+(initialized||nativeInitialized)
      +' • tries '+Math.max(initAttempts,nativeAttempts)+' • '+secs+'s'
      +(lastError ? ' • '+lastError : '');
  }
  function statusText(){
    if(!native) return 'Ads: Web (no ads)';
    if(!plugin) return 'Ads: Error: plugin not registered';
    if(initialized && ready.rewarded) return 'Ads: Ready'+(bannerVisible?' • Banner on':'')+' • '+diag();
    if(initialized) return 'Ads: Loading ad… • '+diag();
    return 'Ads: Loading… (initializing) • '+diag();
  }
  var changeListeners = [];

  function detectPlugin() {
    try {
      var cap = window.Capacitor;
      if (!cap) return null;
      var isNative = typeof cap.isNativePlatform === 'function'
        ? cap.isNativePlatform()
        : cap.platform && cap.platform !== 'web';
      if (!isNative) return null;
      if (typeof cap.isPluginAvailable === 'function' && !cap.isPluginAvailable('UnityAds')) return null;
      return (cap.Plugins && cap.Plugins.UnityAds) || null;
    } catch (e) {
      return null;
    }
  }

  /* Detect immediately so UI can show/hide ad buttons before init resolves. */
  plugin = detectPlugin();
  native = (function(){ try{ var c=window.Capacitor; return !!c && (typeof c.isNativePlatform==='function'?c.isNativePlatform():(c.platform&&c.platform!=='web')); }catch(e){ return false; } })();

  function emitChange() {
    changeListeners.slice().forEach(function (fn) {
      try { fn(); } catch (e) { /* UI listener errors must not break ads */ }
    });
  }
  function onChange(fn) {
    if (typeof fn === 'function') changeListeners.push(fn);
  }

  function setBannerVisible(visible) {
    bannerVisible = !!visible;
    try {
      document.body.classList.toggle('ads-banner-visible', bannerVisible);
    } catch (e) { /* no DOM yet */ }
    emitChange();
  }

  function preload(placementKey) {
    if (!native || !initialized || !plugin) return;
    plugin.loadAd({ placementId: PLACEMENTS[placementKey] }).then(function () {
      ready[placementKey] = true; lastError='';
      emitChange();
    }).catch(function (e) {
      ready[placementKey] = false; lastError = errText(e);
      emitChange();
      clearTimeout(loadRetryTimers[placementKey]);
      loadRetryTimers[placementKey] = setTimeout(function () {
        if (native && initialized && !ready[placementKey]) preload(placementKey);
      }, 15000); /* retry every 30s until ready */
    });
  }

  function wireEvents() {
    if (eventsWired || !plugin || typeof plugin.addListener !== 'function') return;
    eventsWired = true;
    plugin.addListener('initialized', function () { onInitSuccess(); });
    plugin.addListener('adLoaded', function (data) {
      if (!data) return;
      if (data.placementId === PLACEMENTS.rewarded) ready.rewarded = true;
      if (data.placementId === PLACEMENTS.interstitial) ready.interstitial = true;
      emitChange();
    });
    plugin.addListener('adFailedToLoad', function (data) {
      if (!data) return;
      lastError = String(data.error||'')+' '+String(data.message||'');
      if (data.placementId === PLACEMENTS.rewarded) ready.rewarded = false;
      if (data.placementId === PLACEMENTS.interstitial) ready.interstitial = false;
      emitChange();
    });
    plugin.addListener('initializationFailed', function (data) {
      lastError = String((data&&data.error)||'')+' '+String((data&&data.message)||'init failed');
      emitChange();
    });
  }

  function onInitSuccess() {
    if (initialized) return;
    initialized = true; lastError=''; initAttempts=0; initStartedAt=0;
    preload('rewarded'); preload('interstitial');
    emitChange();
  }
  /* If the SDK finished natively but the promise callback was lost,
     polling getStatus recovers instead of hanging on 'initializing'. */
  var polling = false;
  function pollNativeInit() {
    if (polling || !plugin || typeof plugin.getStatus !== 'function') return;
    polling = true;
    (function step() {
      if (!plugin) { polling = false; return; }
      plugin.getStatus().then(function (st) {
        if (st) {
          if (st.version) sdkVersion = String(st.version);
          if (typeof st.attempts === 'number') nativeAttempts = st.attempts;
          nativeInitialized = !!st.initialized;
          if (st.lastError && !initialized) lastError = String(st.lastError).slice(0,120);
          emitChange();
          if (st.initialized && !initialized) onInitSuccess();
        }
        if (!initialized || !ready.rewarded) setTimeout(step, 3000);
        else polling = false;
      }).catch(function () { setTimeout(step, 3000); });
    })();
  }
  function refreshNative() {
    try { var c=window.Capacitor; native = !!c && (typeof c.isNativePlatform==='function'?c.isNativePlatform():(c.platform&&c.platform!=='web')); } catch(e) {}
    plugin = detectPlugin();
    return native;
  }
  function init() {
    refreshNative();
    if (!native) return Promise.resolve(false); /* web: complete no-op */
    if (!plugin) { lastError='plugin not registered'; emitChange();
      if (initAttempts < 5) { initAttempts++; setTimeout(function(){ initPromise=null; init(); }, 5000*initAttempts); }
      return Promise.resolve(false); }
    if (initialized) return Promise.resolve(true);
    if (initPromise) return initPromise; /* single-flight */
    wireEvents();
    if(!initStartedAt) initStartedAt = Date.now();
    lastError=''; emitChange();
    var tick = setInterval(function(){ if(!initialized) emitChange(); else clearInterval(tick); }, 1000);
    var nativeInit;
    try { nativeInit = plugin.initialize({ gameId: GAME_ID, testMode: ADS_TEST_MODE }); }
    catch (e) { nativeInit = Promise.reject(e); }
    pollNativeInit();
    var timed = Promise.race([
      Promise.resolve(nativeInit),
      new Promise(function (_, reject) {
        setTimeout(function(){ reject(new Error('init timeout — retrying')); }, INIT_TIMEOUT_MS);
      })
    ]);
    initPromise = timed.then(function (res) { if(res&&res.version) sdkVersion=String(res.version);
        clearInterval(tick); initPromise = null; onInitSuccess(); return true;
      })
      .catch(function (err) {
        clearInterval(tick);
        console.warn('[SheruBhai] Unity Ads init failed', err);
        initialized = false; lastError = errText(err); initPromise = null;
        emitChange();
        initAttempts++;
        var wait = Math.min(60000, 5000 * Math.pow(2, initAttempts - 1));
        setTimeout(function () { if (!initialized) init(); }, wait);
        return false;
      });
    return initPromise;
  }

  /* -------------------- banner (Adsterra, v1.8.2) --------------------
     The Adsterra script tags live once in index.html (#adsterraBanner)
     and load a single time. Here we only control visibility: menu
     screens show it, gameplay hides it. It becomes visible (and the
     50px space is reserved via body.ads-banner-visible) ONLY after
     its iframe actually appears — offline / blocked / no-fill means
     no iframe, container stays hidden, no blank gap. Unity banner
     (BP_Banner_Android) is disabled and never requested. */
  function bannerEl() {
    try { return document.getElementById('adsterraBanner'); } catch (e) { return null; }
  }
  function applyBanner() {
    var el = bannerEl();
    var show = !!(bannerDesired && bannerLoaded);
    if (el) {
      el.classList.toggle('is-visible', show);
      el.classList.toggle('is-offscreen', !bannerDesired);
    }
    if (show !== bannerVisible) setBannerVisible(show);
    else if (el) { /* keep body class in sync even without a change event */
      try { document.body.classList.toggle('ads-banner-visible', show); } catch (e) {}
    }
  }
  function checkBannerLoaded() {
    var el = bannerEl();
    if (!el) return false;
    if (!bannerLoaded && el.querySelector('iframe')) {
      bannerLoaded = true;
      applyBanner();
    }
    return bannerLoaded;
  }
  /* Watch for the Adsterra iframe (script may insert it async).
     Observer + short poll; both stop mattering once loaded, and a
     late iframe after a slow network still revives the banner. */
  (function watchBanner() {
    function arm() {
      var el = bannerEl();
      if (!el) { setTimeout(arm, 250); return; }
      checkBannerLoaded();
      if (typeof MutationObserver !== 'undefined') {
        new MutationObserver(checkBannerLoaded).observe(el, { childList: true, subtree: true });
      }
      var tries = 0;
      var poll = setInterval(function () {
        if (checkBannerLoaded() || ++tries > 40) clearInterval(poll); /* ~20s */
      }, 500);
    }
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', arm);
    } else arm();
  })();
  /* Called by SB.ui.showScreen on every navigation. */
  function onScreen(screenId) {
    bannerDesired = !!BANNER_SCREENS[screenId];
    checkBannerLoaded();
    applyBanner();
    if (!initialized) { refreshNative(); if (native && !initPromise) init(); }
  }

  /* --------------------------- rewarded ------------------------------- */
  /* Resolves true ONLY if the ad played to completion. */
  function showRewarded() {
    if (!native || !initialized || !plugin || !ready.rewarded) {
      return Promise.resolve(false);
    }
    ready.rewarded = false;
    emitChange();
    return plugin.showAd({ placementId: PLACEMENTS.rewarded }).then(function (res) {
      var completed = !!(res && res.completed);
      if (completed) rewardedWatchedThisGameOver = true;
      preload('rewarded');
      return completed;
    }).catch(function () {
      preload('rewarded');
      return false;
    });
  }

  /* -------------------------- interstitial ---------------------------- */
  function gamesFinished() {
    try {
      return Math.max(0, parseInt(window.localStorage.getItem(GAMES_KEY), 10) || 0);
    } catch (e) { return 0; }
  }
  /* Call once per finished (not abandoned) game. Returns true when an
     interstitial is due on leaving the game-over screen: every 3rd game,
     never the first, never right after a rewarded ad. */
  function noteGameFinished() {
    var count = gamesFinished() + 1;
    try { window.localStorage.setItem(GAMES_KEY, String(count)); } catch (e) { /* ignore */ }
    return count;
  }
  function interstitialDue() {
    var count = gamesFinished();
    return native && initialized && ready.interstitial &&
      count >= 3 && count % 3 === 0 && !rewardedWatchedThisGameOver;
  }
  function showInterstitial() {
    if (!interstitialDue()) return Promise.resolve(false);
    ready.interstitial = false;
    emitChange();
    return plugin.showAd({ placementId: PLACEMENTS.interstitial }).then(function (res) {
      preload('interstitial');
      return !!(res && res.completed);
    }).catch(function () {
      preload('interstitial');
      return false;
    });
  }
  function resetGameOverFlags() {
    rewardedWatchedThisGameOver = false;
  }
  function markRewardedWatched() {
    rewardedWatchedThisGameOver = true;
  }

  function testAds() {
    if (!native) return Promise.resolve('Web — no ads');
    if (!plugin) { init(); return Promise.resolve('Plugin not registered — retrying'); }
    if (initialized) {
      preload('rewarded'); preload('interstitial');
      return Promise.resolve('Init OK — loading rewarded… '+diag());
    }
    initPromise = null; /* force a fresh JS attempt (native single-flights) */
    return init().then(function (ok) {
      return (ok ? 'Init OK — loading rewarded… ' : 'Init failed — ') + diag();
    });
  }
  SB.ads = {
    init: init,
    testAds: testAds,
    diagnostics: diag,
    onScreen: onScreen,
    onChange: onChange,
    showRewarded: showRewarded,
    showInterstitial: showInterstitial,
    noteGameFinished: noteGameFinished,
    interstitialDue: interstitialDue,
    resetGameOverFlags: resetGameOverFlags,
    markRewardedWatched: markRewardedWatched,
    isNative: function () { return native || refreshNative(); },
    isInitialized: function () { return initialized; },
    rewardedReady: function () { return native && initialized && ready.rewarded; },
    interstitialReady: function () { return native && initialized && ready.interstitial; },
    bannerVisible: function () { return bannerVisible; },
    statusText: statusText,
    lastError: function () { return lastError; },
    testMode: ADS_TEST_MODE,
    placements: PLACEMENTS
  };
})();
