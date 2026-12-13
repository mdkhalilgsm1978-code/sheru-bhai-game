/* SHERU BHAI — boot */
(function () {
  'use strict';
  function boot() {
    var state;
    try {
      state = SB.storage.load();
    } catch (err) {
      console.error('[SheruBhai] Could not load saved progress, starting fresh.', err);
      state = SB.storage.defaultState();
    }
    try {
      SB.ui.init(state);
    } catch (err) {
      console.error('[SheruBhai] UI failed to start.', err);
      if (SB.ui && SB.ui.toast) SB.ui.toast('😢 Something went wrong starting the game.');
      return;
    }
    // Firebase is optional: local mode when no config is present.
    try {
      var initResult = SB.firebase.init(state);
      if (initResult && initResult.then) {
        initResult.then(function () {
          return SB.firebase.syncPending(state);
        }).catch(function (err) {
          console.warn('[SheruBhai] Firebase init failed, staying local.', err);
        });
      }
    } catch (err) {
      console.warn('[SheruBhai] Firebase unavailable, staying local.', err);
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
