/* SHERU BHAI — assets.js (v1.6.1 premium 3D art)
   AI-generated sprites/icons/backgrounds in www/assets/*.webp.
   In the single-file bundle, window.SB_ASSETS maps name -> data URI.
   Everything degrades gracefully: if an image fails to load, callers
   fall back to the vector character / drawn items. */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  var NAMES = [
    'home-bg', 'game-bg', 'taxman', 'logo',
    'icon-upgrade', 'icon-missions', 'icon-leaderboard', 'icon-daily',
    'icon-profile', 'icon-settings', 'icon-chest', 'icon-scroll',
    'icon-crown', 'icon-heart',
    'item-banknote', 'item-coin', 'item-goldbar', 'item-diamond',
    'item-chest', 'item-mystery', 'item-tax', 'item-taxbomb',
    'pu-magnet', 'pu-shield', 'pu-double', 'pu-slow', 'pu-lucky',
    'btn-upgrade', 'btn-missions', 'btn-leaderboard', 'btn-daily',
    'btn-profile', 'btn-settings', 'btn-play', 'btn-pause', 'btn-back',
    'btn-plus', 'btn-gear', 'btn-claim', 'btn-again',
    'btn-resume', 'btn-restart', 'btn-home',
    'set-music', 'set-sfx', 'set-vibration', 'set-graphics',
    'set-language', 'set-trophy', 'set-book', 'set-reset',
    'mode-classic', 'mode-time', 'mode-goldrush', 'mode-survival'
  ];
  for (var i = 1; i <= 10; i++) NAMES.push('sheru-' + i);

  var cache = {};   /* name -> {img, ok} */

  function url(name) {
    if (window.SB_ASSETS && window.SB_ASSETS[name]) return window.SB_ASSETS[name];
    return 'assets/' + name + '.webp';
  }

  function load(name) {
    if (cache[name]) return cache[name];
    var entry = { img: null, ok: false };
    cache[name] = entry;
    try {
      var img = new Image();
      img.onload = function () { entry.ok = true; };
      img.onerror = function () { entry.ok = false; entry.img = null; };
      img.src = url(name);
      entry.img = img;
      if (img.complete && img.naturalWidth > 0) entry.ok = true;
    } catch (e) { /* keep fallback */ }
    return entry;
  }

  /* Loaded image or null (caller draws vector fallback). */
  function img(name) {
    var e = load(name);
    return (e.ok && e.img && e.img.naturalWidth > 0) ? e.img : null;
  }

  function sheru(level) {
    var lv = Math.min(10, Math.max(1, Math.floor(Number(level) || 1)));
    return img('sheru-' + lv);
  }
  function sheruUrl(level) {
    var lv = Math.min(10, Math.max(1, Math.floor(Number(level) || 1)));
    return url('sheru-' + lv);
  }

  /* Set src on every <img data-asset="name"> (bundle-safe). */
  function applyDom(root) {
    var scope = root || document;
    var nodes = scope.querySelectorAll('img[data-asset]');
    for (var i = 0; i < nodes.length; i++) {
      var name = nodes[i].getAttribute('data-asset');
      if (name && nodes[i].getAttribute('src') !== url(name)) nodes[i].src = url(name);
    }
  }

  function preload() {
    NAMES.forEach(load);
  }

  /* Voice chant mp3 (not an image — kept out of NAMES/preload). */
  function chantUrl() {
    if (window.SB_ASSETS && window.SB_ASSETS['sheru-chant']) {
      return window.SB_ASSETS['sheru-chant'];
    }
    return 'assets/sheru-chant.mp3';
  }

  SB.assets = {
    url: url, img: img, sheru: sheru, sheruUrl: sheruUrl,
    applyDom: applyDom, preload: preload, chantUrl: chantUrl, names: NAMES.slice()
  };
  preload();
})();
