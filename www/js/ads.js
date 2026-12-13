/* ============================================================================
   SHERU BHAI — SB.ads (Unity Ads, v1.6.0)
   Banner (menu screens) + Rewarded (revive / 2x coins / free coins) +
   Interstitial (every 3rd finished game). Native Android only via the
   local Capacitor plugin plugins/unity-ads; a complete no-op on web, so
   the browser/Pages build behaves exactly as before (ad buttons hidden).
   Rewards are granted ONLY when the SDK reports COMPLETED — never faked.
   ============================================================================ */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  /* ============================ CONFIG ==================================
     ADS_TEST_MODE = true  -> Unity test ads (safe for development).
     Flip to false ONLY when the Unity project is approved for real ads
     and the APK is the one players will install. One-line change.       */
  var ADS_TEST_MODE = true;
  var GAME_ID = '800527439';
  var PLACEMENTS = {
    banner: 'BP_Banner_Android',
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
  var bannerVisible = false;   /* SDK banner actually on screen */
  var rewardedWatchedThisGameOver = false;
  var changeListeners = [];

  function detectPlugin() {
    try {
      var cap = window.Capacitor;
      if (!cap) return null;
      var isNative = typeof cap.isNativePlatform === 'function'
        ? cap.isNativePlatform()
        : cap.platform && cap.platform !== 'web';
      if (!isNative) return null;
      return (cap.Plugins && cap.Plugins.UnityAds) || null;
    } catch (e) {
      return null;
    }
  }

  /* Detect immediately so UI can show/hide ad buttons before init resolves. */
  plugin = detectPlugin();
  native = !!plugin;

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
      ready[placementKey] = true;
      emitChange();
    }).catch(function () {
      ready[placementKey] = false;
      emitChange();
      /* one quiet retry so a transient no-fill does not kill the button */
      setTimeout(function () {
        if (native && initialized && !ready[placementKey]) {
          plugin.loadAd({ placementId: PLACEMENTS[placementKey] }).then(function () {
            ready[placementKey] = true;
            emitChange();
          }).catch(function () { /* stay not-ready, button stays disabled */ });
        }
      }, 20000);
    });
  }

  function wireEvents() {
    if (!plugin || typeof plugin.addListener !== 'function') return;
    plugin.addListener('adLoaded', function (data) {
      if (!data) return;
      if (data.placementId === PLACEMENTS.rewarded) ready.rewarded = true;
      if (data.placementId === PLACEMENTS.interstitial) ready.interstitial = true;
      emitChange();
    });
    plugin.addListener('adFailedToLoad', function (data) {
      if (!data) return;
      if (data.placementId === PLACEMENTS.rewarded) ready.rewarded = false;
      if (data.placementId === PLACEMENTS.interstitial) ready.interstitial = false;
      emitChange();
    });
    plugin.addListener('bannerLoaded', function () {
      if (bannerDesired) setBannerVisible(true);
    });
    plugin.addListener('bannerFailedToLoad', function () {
      setBannerVisible(false);
    });
  }

  function init() {
    plugin = detectPlugin();
    native = !!plugin;
    if (!native) return Promise.resolve(false); /* web: complete no-op */
    if (initPromise) return initPromise;
    wireEvents();
    initPromise = plugin.initialize({ gameId: GAME_ID, testMode: ADS_TEST_MODE })
      .then(function () {
        initialized = true;
        preload('rewarded');
        preload('interstitial');
        if (bannerDesired) requestBanner();
        emitChange();
        return true;
      })
      .catch(function (err) {
        console.warn('[SheruBhai] Unity Ads init failed', err);
        initialized = false;
        emitChange();
        return false;
      });
    return initPromise;
  }

  /* ------------------------------ banner ------------------------------ */
  function requestBanner() {
    if (!native || !initialized || !plugin || !bannerDesired) return;
    plugin.showBanner({ placementId: PLACEMENTS.banner }).then(function () {
      if (bannerDesired) setBannerVisible(true);
    }).catch(function () {
      setBannerVisible(false); /* no fill: no reserved space, no harm */
    });
  }
  function hideBanner() {
    if (!native || !plugin) { setBannerVisible(false); return; }
    plugin.hideBanner().catch(function () { /* ignore */ });
    setBannerVisible(false);
  }
  /* Called by SB.ui.showScreen on every navigation. */
  function onScreen(screenId) {
    bannerDesired = !!BANNER_SCREENS[screenId];
    if (!native) return;
    if (bannerDesired) requestBanner();
    else hideBanner();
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

  SB.ads = {
    init: init,
    onScreen: onScreen,
    onChange: onChange,
    showRewarded: showRewarded,
    showInterstitial: showInterstitial,
    noteGameFinished: noteGameFinished,
    interstitialDue: interstitialDue,
    resetGameOverFlags: resetGameOverFlags,
    markRewardedWatched: markRewardedWatched,
    isNative: function () { return native; },
    isInitialized: function () { return initialized; },
    rewardedReady: function () { return native && initialized && ready.rewarded; },
    interstitialReady: function () { return native && initialized && ready.interstitial; },
    bannerVisible: function () { return bannerVisible; },
    testMode: ADS_TEST_MODE,
    placements: PLACEMENTS
  };
})();
