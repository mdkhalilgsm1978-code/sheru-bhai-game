/* ============================================================================
   SHERU BHAI — SB.ui
   All screen navigation, rendering and button wiring. The engine (SB.game)
   owns gameplay + coin/lifetime/stats crediting + level-up unlock/reward;
   this file displays, persists, and does missions/achievements bookkeeping.
   ============================================================================ */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  var state = null;
  var currentScreen = 'screen-menu';
  var currentModeKind = 'classic';
  var currentModeId = 'classic';
  var levelAtGameStart = 1;
  var lastGameOverSession = null;
  var resumeAfterLevelUp = null;
  var heroRaf = null;
  var coinsRain = [];
  var hudCache = {};
  var bannerTimer = null;
  var toastTimer = null;
  var audioBooted = false;
  var pickedAvatar = null;
  var lbTab = 'global';
  var lbRequestSeq = 0;
  /* Unity Ads (v1.6.0) */
  var lastResult = null;
  var doubleCoinsUsed = false;
  var reviveAccept = null;
  var reviveDecline = null;
  var adBusy = false;
  var FREE_COINS_AMOUNT = 500;
  /* Free coins: unlimited, no cooldown (v1.7.6) */

  /* ---------------- definitions ---------------- */
  /* Endless missions (v1.7.9): claiming one instantly refills a new,
     harder mission — the list is never empty. */
  var MISSION_ACTIVE = 6;
  var MISSION_POOL = [
    { type: 'banknotes', icon: 'item-banknote', verb: 'Catch', noun: 'banknotes', base: 50, step: 50, reward: 300 },
    { type: 'goldCoins', icon: 'item-coin', verb: 'Collect', noun: 'gold coins', base: 5, step: 5, reward: 400 },
    { type: 'diamonds', icon: 'item-diamond', verb: 'Collect', noun: 'diamonds', base: 3, step: 2, reward: 600 },
    { type: 'items', icon: 'icon-missions', verb: 'Catch', noun: 'items', base: 100, step: 100, reward: 350 },
    { type: 'coins', icon: 'item-chest', verb: 'Earn', noun: 'coins in games', base: 1000, step: 1000, reward: 500 },
    { type: 'games', icon: 'btn-play', verb: 'Play', noun: 'games', base: 3, step: 2, reward: 350 },
    { type: 'noTax', icon: 'item-tax', verb: 'Finish', noun: 'games with no Tax Man hits', base: 1, step: 1, reward: 400 },
    { type: 'score', icon: 'icon-leaderboard', verb: 'Score', noun: 'points in one game', base: 500, step: 500, reward: 500, max: true },
    { type: 'rewarded', icon: 'item-chest', verb: 'Watch', noun: 'rewarded ads', base: 2, step: 2, reward: 400 },
    { type: 'dailyClaim', icon: 'icon-daily', verb: 'Claim', noun: 'daily rewards', base: 1, step: 1, reward: 300 },
    { type: 'levelUp', icon: 'icon-crown', verb: 'Level up', noun: 'times', base: 1, step: 1, reward: 1000 }
  ];
  function missionDef(type) {
    for (var i = 0; i < MISSION_POOL.length; i++) if (MISSION_POOL[i].type === type) return MISSION_POOL[i];
    return MISSION_POOL[0];
  }
  function missionTitle(m) {
    var d = missionDef(m.type);
    return d.verb + ' ' + fmt(m.target) + ' ' + d.noun;
  }
  var ACHIEVEMENTS = [
    { id: 'firstCatch', icon: 'icon-missions', title: 'First Catch', sub: 'Catch your very first item', reward: 100,
      test: function (s) { return (s.stats.itemsCollected || 0) >= 1; } },
    { id: 'first1000', icon: 'item-banknote', title: 'First 1,000', sub: 'Earn 1,000 lifetime coins', reward: 250,
      test: function (s) { return (s.lifetimeCoins || 0) >= 1000; } },
    { id: 'goldCollector', icon: 'item-goldbar', title: 'Gold Collector', sub: 'Collect 50 gold coins in total', reward: 500,
      test: function (s) { return (s.stats.goldCoins || 0) >= 50; } },
    { id: 'diamondHunter', icon: 'item-diamond', title: 'Diamond Hunter', sub: 'Collect 25 diamonds in total', reward: 750,
      test: function (s) { return (s.stats.diamonds || 0) >= 25; } },
    { id: 'taxSurvivor', icon: 'pu-shield', title: 'Tax Survivor', sub: 'Finish 3 games with no Tax Man hits', reward: 500,
      test: function (s) { return (s.stats.noTaxGames || 0) >= 3; } },
    { id: 'millionaire', icon: 'item-chest', title: 'Millionaire', sub: 'Reach Level 5 — Millionaire', reward: 2000,
      test: function (s) { return (s.level || 1) >= 5; } },
    { id: 'billionaire', icon: 'item-banknote', title: 'Billionaire', sub: 'Reach Level 7 — Billionaire', reward: 5000,
      test: function (s) { return (s.level || 1) >= 7; } },
    { id: 'royalKing', icon: 'icon-crown', title: 'Royal King', sub: 'Reach Level 9 — Royal King', reward: 10000,
      test: function (s) { return (s.level || 1) >= 9; } },
    { id: 'globalChampion', icon: 'set-language', title: 'Global Champion', sub: 'Reach #1 on the global leaderboard', reward: 20000,
      test: function () { return false; } } // unlocked only via a verified global rank 1
  ];
  var OUTFIT_EMOJI = ['🧑', '💪', '🏪', '💼', '🤑', '💎', '🏦', '🏢', '👑', '🦁'];

  /* ---------------- i18n (menu/nav/settings) ---------------- */
  var I18N = {
    en: { play: 'PLAY', upgrade: 'Upgrade', missions: 'Missions', leaderboard: 'Leaderboard',
      daily: 'Daily', profile: 'Profile', settings: 'Settings', upgradeTitle: 'Upgrade Sheru',
      dailyTitle: 'Daily Rewards', lifetime: 'Lifetime Coins', rank: 'Rank',
      music: 'Music', sfx: 'Sound Effects', vibration: 'Vibration',
      graphics: 'Graphics', language: 'Language' },
    bn: { play: 'খেলো', upgrade: 'আপগ্রেড', missions: 'মিশন', leaderboard: 'লিডারবোর্ড',
      daily: 'ডেইলি', profile: 'প্রোফাইল', settings: 'সেটিংস', upgradeTitle: 'শেরুকে আপগ্রেড করো',
      dailyTitle: 'ডেইলি রিওয়ার্ড', lifetime: 'মোট কয়েন', rank: 'র‍্যাংক',
      music: 'মিউজিক', sfx: 'সাউন্ড', vibration: 'ভাইব্রেশন',
      graphics: 'গ্রাফিক্স', language: 'ভাষা' }
  };
  function lang() {
    return (state && state.settings && state.settings.language === 'bn') ? 'bn' : 'en';
  }
  function applyLanguage() {
    var dict = I18N[lang()];
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });
    document.documentElement.lang = lang() === 'bn' ? 'bn' : 'en';
  }
  function ensureSettings() {
    if (!state.settings) state.settings = {};
    var d = { music: true, sfx: true, vibration: true, graphics: 'high', language: 'en' };
    Object.keys(d).forEach(function (k) {
      if (state.settings[k] === undefined) state.settings[k] = d[k];
    });
    return state.settings;
  }
  function popCoins() {
    document.querySelectorAll('.coin-pill').forEach(function (el) {
      el.classList.remove('claim-pop'); void el.offsetWidth; el.classList.add('claim-pop');
    });
  }

  /* ---------------- tiny helpers ---------------- */
  function $(id) { return document.getElementById(id); }
  function fmt(n) { return Math.floor(Number(n) || 0).toLocaleString('en-US'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function todayKey(offsetDays) {
    var d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function save() {
    try { SB.storage.save(state); } catch (e) { console.warn(e); }
    try { if (SB.firebase && SB.firebase.queueCloudSave) SB.firebase.queueCloudSave(state); } catch (e) { /* local-first */ }
  }
  function deviceAccountText() {
    var shortId = (SB.device && SB.device.shortId) ? SB.device.shortId(state) : '------';
    var name = (state.profile && state.profile.username) || 'SheruFan';
    var online = (typeof navigator === 'undefined' || navigator.onLine !== false) &&
      (!SB.firebase || SB.firebase.status() !== 'offline');
    return 'ID •••' + shortId + ' • ' + name + ' • ' + (online ? 'Online' : 'Offline');
  }
  function renderDeviceAccount() {
    var text = deviceAccountText();
    var a = $('profileDeviceAccount'); if (a) a.textContent = text + ' — auto-detected, no sign-in needed';
    var b = $('settingsDeviceAccount'); if (b) b.textContent = text;
    var rc = $('recoveryCode'); if (rc) rc.textContent = state.deviceId || '…';
  }
  function sound(name) {
    try { if (SB.audio && SB.audio.play) SB.audio.play(name); } catch (e) { /* audio is optional */ }
  }
  function toast(message) {
    var el = $('toast');
    el.textContent = message;
    el.classList.remove('hidden', 'show');
    void el.offsetWidth; // restart the pop animation
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2600);
  }
  function levels() {
    return (SB.config && Array.isArray(SB.config.levels) && SB.config.levels.length)
      ? SB.config.levels : [{ level: 1, name: 'Poor Sheru', threshold: 0, outfit: 'Poor Sheru', reward: 0 }];
  }
  function levelInfo(level) {
    var list = levels();
    for (var i = 0; i < list.length; i++) if (list[i].level === level) return list[i];
    return list[Math.min(list.length - 1, Math.max(0, (level || 1) - 1))];
  }
  function outfitLabel(info) {
    if (!info) return '';
    if (typeof info.outfit === 'string') return info.outfit;
    if (info.outfit && info.outfit.name) return info.outfit.name;
    return info.name || '';
  }
  function dailyRewards() {
    var r = SB.config && SB.config.dailyRewards;
    return (Array.isArray(r) && r.length === 7) ? r : [100, 200, 300, 500, 750, 1000, 1500];
  }
  /* Resolve the engine's mode id for a mode kind from SB.config.modes,
     whatever shape part A chose (array of {id,name} or an object map). */
  function resolveModeId(kind) {
    var fallback = { classic: 'classic', time: 'time', goldrush: 'goldrush', survival: 'survival' }[kind] || kind;
    var modes = SB.config && SB.config.modes;
    if (!modes) return fallback;
    var entries = [];
    if (Array.isArray(modes)) {
      modes.forEach(function (m) {
        if (typeof m === 'string') entries.push({ id: m, label: m });
        else if (m) entries.push({ id: m.id || m.key || m.name, label: (m.id || '') + ' ' + (m.name || '') });
      });
    } else if (typeof modes === 'object') {
      Object.keys(modes).forEach(function (k) {
        var m = modes[k];
        entries.push({ id: k, label: k + ' ' + ((m && m.name) || '') });
      });
    }
    var needle = { classic: /classic/i, time: /time/i, goldrush: /gold/i, survival: /survival/i }[kind];
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].id && needle.test(String(entries[i].label))) return entries[i].id;
    }
    return fallback;
  }
  function fitCanvas(canvas) {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(rect.width));
    var h = Math.max(1, Math.round(rect.height));
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx: ctx, w: w, h: h };
  }
  function drawSheruScene(canvas, level, t, mood) {
    if (!canvas) return;
    if (canvas.tagName === 'IMG') {
      if (SB.assets) canvas.src = SB.assets.sheruUrl(level);
      return;
    }
    if (!SB.character) return;
    var f = fitCanvas(canvas);
    try {
      SB.character.drawBackground(f.ctx, f.w, f.h, level, t);
      SB.character.draw(f.ctx, f.w / 2, f.h * 0.97, f.h * 0.70, level, {
        t: t, lean: Math.sin(t * 1.6) * 0.06, mood: mood || 'happy', moving: false, shield: false
      });
    } catch (e) { console.warn('[SheruBhai] character draw failed', e); }
  }

  /* ---------------- navigation ---------------- */
  function showScreen(id) {
    currentScreen = id;
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) {
      screens[i].classList.toggle('active', screens[i].id === id);
    }
    if (id === 'screen-menu') { renderMenu(); startHeroLoop(); }
    else stopHeroLoop();
    if (id === 'screen-upgrade') renderUpgrade();
    if (id === 'screen-missions') renderMissions();
    if (id === 'screen-leaderboard') renderLeaderboard();
    if (id === 'screen-daily') renderDaily();
    if (id === 'screen-profile') renderProfile();
    if (id === 'screen-settings') renderSettings();
    var el = $(id);
    if (el) el.scrollTop = 0;
    /* Banner on menu screens only; hidden during gameplay. */
    if (SB.ads) SB.ads.onScreen(id);
  }
  function showOverlay(id) { $(id).classList.remove('hidden'); }
  function hideOverlay(id) { $(id).classList.add('hidden'); }
  function anyOverlayOpen() {
    return !!document.querySelector('.overlay:not(.hidden)');
  }

  /* ---------------- menu ---------------- */
  function ensureDailyMissions() {
    if (!state.missions) state.missions = { date: '', progress: {}, claimed: {} };
    if (!state.missions.progress) state.missions.progress = {};
    if (!state.missions.claimed) state.missions.claimed = {};
    var e = state.missions.endless;
    if (!e || typeof e !== 'object') e = state.missions.endless = { active: [], seq: 0, completed: 0, tiers: {} };
    if (!Array.isArray(e.active)) e.active = [];
    if (!e.tiers || typeof e.tiers !== 'object') e.tiers = {};
    e.seq = e.seq || 0; e.completed = e.completed || 0;
    e.active = e.active.filter(function (m) { return m && m.uid && m.type && m.target > 0; });
    refillMissions();
  }
  function refillMissions() {
    var e = state.missions.endless;
    var guard = 0;
    while (e.active.length < MISSION_ACTIVE && guard++ < 50) {
      var used = {};
      e.active.forEach(function (m) { used[m.type] = true; });
      var fresh = MISSION_POOL.filter(function (d) { return !used[d.type]; });
      var pickFrom = fresh.length ? fresh : MISSION_POOL;
      var def = pickFrom[Math.floor(Math.random() * pickFrom.length)];
      var tier = (e.tiers[def.type] || 0) + 1;
      e.tiers[def.type] = tier;
      e.seq += 1;
      e.active.push({
        uid: 'm' + e.seq, type: def.type, tier: tier,
        target: def.base + def.step * (tier - 1),
        reward: Math.round(def.reward * (1 + 0.5 * (tier - 1)) / 10) * 10,
        progress: 0
      });
    }
  }
  function addMissionProgress(metric, amount) {
    if (!amount) return;
    ensureDailyMissions();
    var def = missionDef(metric);
    state.missions.endless.active.forEach(function (m) {
      if (m.type !== metric) return;
      m.progress = def.max ? Math.max(m.progress || 0, amount)
        : Math.min(m.target, (m.progress || 0) + amount);
    });
  }
  function missionClaimable() {
    ensureDailyMissions();
    return state.missions.endless.active.some(function (m) {
      return (m.progress || 0) >= m.target;
    }) || ACHIEVEMENTS.some(function (a) {
      return state.achievements && state.achievements.unlocked[a.id] &&
        !state.achievements.claimed[a.id];
    });
  }
  function renderCoins() {
    var text = fmt(state.coins);
    $('playerCoins').textContent = text;
    var mirrors = document.querySelectorAll('.coins-mirror');
    for (var i = 0; i < mirrors.length; i++) mirrors[i].textContent = text;
  }
  function renderMenu() {
    var p = state.profile || {};
    $('playerAvatar').textContent = p.avatar || '🦁';
    $('playerName').textContent = (p.flag ? p.flag + ' ' : '') + (p.username || 'SheruFan');
    $('playerLevel').textContent = 'Lv ' + (state.level || 1);
    $('playerRank').textContent = levelInfo(state.level || 1).name;
    $('playerBest').textContent = fmt(state.bestScore);
    var info = levelInfo(state.level || 1);
    var nextInfo = levelInfo(Math.min(10, (state.level || 1) + 1));
    var hasNext = (state.level || 1) < 10;
    $('statLifetime').textContent = fmt(state.lifetimeCoins);
    $('statNext').textContent = hasNext ? '/ ' + fmt(nextInfo.threshold) : '👑 MAX';
    var span = hasNext ? Math.max(1, nextInfo.threshold - info.threshold) : 1;
    var pct = hasNext
      ? Math.max(0, Math.min(1, ((state.lifetimeCoins || 0) - info.threshold) / span)) * 100 : 100;
    $('menuProgressFill').style.width = pct.toFixed(1) + '%';
    /* v1.2 reference home: top bar + stats card + hero sprite */
    var outfit = state.selectedOutfit || state.level || 1;
    if (SB.assets) {
      $('heroSheru').src = SB.assets.sheruUrl(outfit);
      $('topAvatarImg').src = SB.assets.sheruUrl(outfit);
      SB.assets.applyDom(document);
    }
    $('topName').textContent = p.username || 'SheruFan';
    $('topLevel').textContent = 'Lv. ' + (state.level || 1);
    $('topXpFill').style.width = pct.toFixed(1) + '%';
    $('topXpText').textContent = fmt(Math.max(0, (state.lifetimeCoins || 0) - info.threshold)) +
      ' / ' + fmt(hasNext ? (nextInfo.threshold - info.threshold) : Math.max(1, state.lifetimeCoins || 0));
    renderCoins();
    $('dotMissions').classList.toggle('hidden', !missionClaimable());
    $('dotDaily').classList.toggle('hidden', !dailyInfo().claimable);
    updateBadge(SB.firebase ? SB.firebase.status() : 'local');
    renderDeviceAccount();
    renderDeviceAccount();
  }
  function updateBadge(status) {
    var badge = $('onlineBadge');
    var label = {
      local: '● Local Mode', connecting: '● Connecting…',
      global: '● Online • Global', offline: '● Offline'
    }[status] || '● Local Mode';
    badge.textContent = label;
    badge.className = 'online-badge ' + status;
    var fb = $('firebaseStatus');
    if (fb) {
      fb.textContent = {
        local: 'Local Mode', connecting: 'Connecting…',
        global: 'Online • Global Leaderboard', offline: 'Offline — will sync later'
      }[status] || 'Local Mode';
    }
  }
  function startHeroLoop() {
    if (SB.assets) {
      var outfit = state.selectedOutfit || state.level || 1;
      var hero = $('heroSheru');
      if (hero) hero.src = SB.assets.sheruUrl(outfit);
      SB.assets.applyDom(document);
    }
  }
  function stopHeroLoop() {
    if (heroRaf) cancelAnimationFrame(heroRaf);
    heroRaf = null;
  }

  /* ---------------- game flow ---------------- */
  function startGame(kind) {
    currentModeKind = kind || currentModeKind;
    currentModeId = resolveModeId(currentModeKind);
    levelAtGameStart = state.level || 1;
    lastGameOverSession = null;
    hudCache = {};
    hideOverlay('overlay-modes');
    hideOverlay('overlay-pause');
    hideOverlay('overlay-gameover');
    hideOverlay('overlay-levelup');
    hideOverlay('overlay-revive');
    doubleCoinsUsed = false;
    if (SB.ads) SB.ads.resetGameOverFlags();
    showScreen('screen-game');
    var canvas = $('gameCanvas');
    fitCanvas(canvas); // size the backing store before the engine takes over
    $('powerupChips').innerHTML = '';
    $('powerupBanner').classList.add('hidden');
    setHudText('hudScore', '0'); setHudText('hudCoins', '0');
    if (SB.assets) $('hudAvatarImg').src = SB.assets.sheruUrl(state.selectedOutfit || state.level || 1);
    setHudText('hudPlayerName', (state.profile && state.profile.username) || 'SheruFan');
    setHudText('hudPlayerLevel', 'Lv. ' + (state.level || 1));
    updateLevelHud(state.level || 1, null, null);
    try {
      SB.game.start(canvas, currentModeId, state, {
        onHud: onHud,
        onLevelUp: onLevelUp,
        onGameOver: onGameOver,
        onPowerup: onPowerup,
        onTax: onTax,
        onAutoPause: onAutoPause,
        onReviveOffer: onReviveOffer
      });
    } catch (err) {
      console.error('[SheruBhai] game start failed', err);
      toast('😢 The game could not start. Please try again.');
      showScreen('screen-menu');
    }
  }
  function setHudText(id, text) {
    if (hudCache[id] === text) return;
    hudCache[id] = text;
    $(id).textContent = text;
  }
  function updateLevelHud(level, progress01, nextThreshold) {
    var info = levelInfo(level);
    setHudText('hudLevel', 'Lv ' + level + ' • ' + info.name);
    var pct = progress01 == null ? null : Math.max(0, Math.min(1, progress01)) * 100;
    if (pct == null) {
      var next = SB.config && SB.config.nextLevel ? SB.config.nextLevel(state.lifetimeCoins || 0) : null;
      if (next) {
        var span = Math.max(1, next.threshold - info.threshold);
        pct = Math.max(0, Math.min(1, ((state.lifetimeCoins || 0) - info.threshold) / span)) * 100;
        nextThreshold = next.threshold;
      } else pct = 100;
    }
    var pctText = pct.toFixed(1) + '%';
    if (hudCache.progress !== pctText) {
      hudCache.progress = pctText;
      $('hudProgressFill').style.width = pctText;
    }
    setHudText('hudNext', nextThreshold ? 'Next: ' + fmt(nextThreshold) : 'MAX LEVEL 👑');
  }
  function onHud(hud) {
    if (!hud) return;
    setHudText('hudScore', fmt(hud.score));
    setHudText('hudCoins', fmt(hud.coins));
    updateLevelHud(hud.level || state.level || 1, hud.progress01, hud.nextThreshold);
    var hearts = hud.hearts;
    var heartImg = '<img class="hud-heart-img" src="' +
      (SB.assets ? SB.assets.url('icon-heart') : 'assets/icon-heart.webp') + '" alt="">';
    var heartsHtml = (hearts == null) ? heartImg + ' ∞'
      : hearts > 5 ? heartImg + ' × ' + hearts
      : hearts > 0 ? new Array(hearts + 1).join(heartImg)
      : '<img class="hud-heart-img off" src="' +
        (SB.assets ? SB.assets.url('icon-heart') : 'assets/icon-heart.webp') + '" alt="">';
    if (hudCache.hearts !== heartsHtml) {
      hudCache.hearts = heartsHtml;
      $('hudHearts').innerHTML = heartsHtml;
    }
    var urgent = false;
    var shownSecs = (hud.timeLeft != null && isFinite(hud.timeLeft))
      ? Math.max(0, Math.ceil(hud.timeLeft))
      : Math.max(0, Math.floor(hud.elapsed || 0));
    var timeText = Math.floor(shownSecs / 60) + ':' + ('0' + (shownSecs % 60)).slice(-2);
    urgent = hud.timeLeft != null && shownSecs <= 10;
    setHudText('hudTime', timeText);
    if (hudCache.urgent !== urgent) {
      hudCache.urgent = urgent;
      $('hudTime').classList.toggle('urgent', urgent);
    }
    var chips = Array.isArray(hud.powerups) ? hud.powerups : [];
    var sig = chips.map(function (p) {
      return p.name + ':' + (p.secondsLeft == null ? 'inf' : Math.ceil(p.secondsLeft));
    }).join('|');
    if (hudCache.chips !== sig) {
      hudCache.chips = sig;
      var PU_IMG = { magnet: 'pu-magnet', goldmagnet: 'pu-magnet', shield: 'pu-shield',
        double: 'pu-double', slow: 'pu-slow', lucky: 'pu-lucky' };
      $('powerupChips').innerHTML = chips.map(function (p) {
        var when = p.secondsLeft == null ? '' : ' ' + Math.ceil(p.secondsLeft) + 's';
        var img = PU_IMG[p.name] && SB.assets
          ? '<img src="' + SB.assets.url(PU_IMG[p.name]) + '" alt="">' : esc(p.icon || '⭐');
        return '<span class="powerup-chip">' + img +
          esc(p.label || p.name) + when + '</span>';
      }).join('');
    }
  }
  function showBanner(text) {
    var banner = $('powerupBanner');
    banner.textContent = text;
    banner.classList.remove('hidden', 'show');
    void banner.offsetWidth;
    banner.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { banner.classList.add('hidden'); }, 1700);
  }
  function onPowerup(name, label) {
    // (engine plays the powerup sound)
    showBanner('⭐ ' + (label || name) + '!');
  }
  function onTax(amount, blocked) {
    if (blocked) { showBanner('🛡️ Shield blocked the Tax Man!'); return; }
    // (engine plays the tax sound)
    var banner = $('powerupBanner');
    banner.innerHTML = (SB.assets
      ? '<img class="taxman-banner-img" src="' + SB.assets.url('taxman') + '" alt="Tax Man">'
      : '🧾 ') + 'Tax Man took ' + fmt(amount) + ' coins!';
    banner.classList.remove('hidden', 'show');
    void banner.offsetWidth;
    banner.classList.add('show');
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () { banner.classList.add('hidden'); }, 1900);
  }
  function onLevelUp(newLevel, reward, resumeFn) {
    // (engine plays the levelup sound)
    // Auto-equip the new outfit immediately (manual wear still allowed later).
    state.selectedOutfit = newLevel;
    save();
    if (SB.assets) {
      var hudImg = $('hudAvatarImg');
      if (hudImg) hudImg.src = SB.assets.sheruUrl(newLevel);
    }
    resumeAfterLevelUp = typeof resumeFn === 'function' ? resumeFn : null;
    var info = levelInfo(newLevel);
    $('levelupName').textContent = 'Lv ' + newLevel + ' • ' + info.name;
    $('levelupReward').textContent = reward
      ? 'New outfit equipped! Reward: ' + fmt(reward) + ' coins'
      : 'New outfit equipped!';
    showOverlay('overlay-levelup');
    spawnConfetti();
    drawSheruScene($('levelupCanvas'), newLevel, performance.now() / 1000, 'celebrate');
    renderCoins();
  }
  function spawnConfetti() {
    var box = $('levelupConfetti');
    if (!box) return;
    var colors = ['#FFD700', '#7B4DFF', '#20B76A', '#E84E9B', '#4E86F5', '#FF8A2A'];
    var count = (state.settings && state.settings.graphics === 'low') ? 18 : 46;
    var html = '';
    for (var i = 0; i < count; i++) {
      var size = 6 + Math.random() * 7;
      html += '<span style="left:' + (Math.random() * 100).toFixed(1) + '%;width:' + size.toFixed(0) +
        'px;height:' + (size * 0.55).toFixed(0) + 'px;background:' + colors[i % colors.length] +
        ';animation-duration:' + (1.5 + Math.random() * 1.6).toFixed(2) +
        's;animation-delay:' + (Math.random() * 0.5).toFixed(2) + 's"></span>';
    }
    box.innerHTML = html;
    setTimeout(function () { box.innerHTML = ''; }, 3800);
  }
  /* ---------------- Unity Ads UI (v1.6.0) ---------------- */
  function adsNative() { return !!(SB.ads && SB.ads.isNative()); }
  function renderAdButtons() {
    var dbl = $('btnAdDouble');
    if (dbl) {
      var show = adsNative() && lastResult && !lastResult.abandoned &&
        (lastResult.coinsCollected || 0) > 0 && !doubleCoinsUsed;
      dbl.classList.toggle('hidden', !show);
      dbl.disabled = adBusy || !(SB.ads && SB.ads.rewardedReady());
      var lbl = $('adDoubleLabel');
      if (lbl && lastResult) {
        lbl.textContent = 'Watch Ad — 2x Coins (+' + fmt(lastResult.coinsCollected) + ')';
      }
    }
    renderFreeCoinsButton();
  }
  function freeCoinsWaitMs() { return 0; } /* unlimited */
  function renderFreeCoinsButton() {
    var btn = $('btnAdFreeCoins');
    if (!btn) return;
    btn.classList.toggle('hidden', !adsNative());
    if (!adsNative()) return;
    var wait = freeCoinsWaitMs();
    btn.disabled = adBusy || wait > 0 || !(SB.ads && SB.ads.rewardedReady());
    var lbl = $('adFreeCoinsLabel');
    if (lbl) {
      if (wait > 0) {
        var mins = Math.ceil(wait / 60000);
        lbl.textContent = 'Free 500 Coins in ' +
          (mins >= 60 ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm' : mins + 'm');
      } else {
        lbl.textContent = 'WATCH AD — FREE ' + FREE_COINS_AMOUNT + ' COINS';
      }
    }
  }
  function onReviveOffer(accept, decline) {
    /* No ad ready (web / no fill): go straight to game over, no dead offer. */
    if (!SB.ads || !SB.ads.rewardedReady()) { decline(); return; }
    reviveAccept = accept;
    reviveDecline = decline;
    var btn = $('btnAdRevive');
    if (btn) btn.disabled = false;
    showOverlay('overlay-revive');
  }
  function settleRevive(accepted) {
    hideOverlay('overlay-revive');
    var accept = reviveAccept, decline = reviveDecline;
    reviveAccept = reviveDecline = null;
    if (accepted && accept) {
      accept();
      toast('❤️ Sheru revived! Keep catching!');
    } else if (decline) {
      decline();
    }
  }
  function watchRewardedFor(onCompleted) {
    if (adBusy || !SB.ads || !SB.ads.rewardedReady()) return;
    adBusy = true;
    renderAdButtons();
    SB.ads.showRewarded().then(function (completed) {
      adBusy = false;
      if (completed) { addMissionProgress('rewarded', 1); save(); onCompleted(); }
      else toast('📺 Ad not completed — no reward.');
      renderAdButtons();
    }).catch(function () {
      adBusy = false;
      renderAdButtons();
    });
  }
  /* Interstitial when leaving the game-over screen (every 3rd game,
     never after a rewarded ad — enforced inside SB.ads). */
  function leaveGameOver(action) {
    hideOverlay('overlay-gameover');
    if (SB.ads && SB.ads.interstitialDue()) {
      SB.ads.showInterstitial().then(function () { action(); })
        .catch(function () { action(); });
    } else {
      action();
    }
  }

  function onAutoPause() {
    if (currentScreen !== 'screen-game') return;
    if (!$('overlay-gameover').classList.contains('hidden')) return;
    if (!$('overlay-levelup').classList.contains('hidden')) return;
    if (!$('overlay-revive').classList.contains('hidden')) return;
    showOverlay('overlay-pause');
  }
  function pauseGame() {
    if (currentScreen !== 'screen-game') return;
    try { SB.game.pause(); } catch (e) { /* engine may already be paused */ }
    showOverlay('overlay-pause');
  }
  function resumeGame() {
    hideOverlay('overlay-pause');
    try { SB.game.resume(); } catch (e) { /* ignore */ }
  }
  function goHome() {
    // Leaving mid-game finalizes the session (games played, best score,
    // leaderboard submission) instead of silently discarding it.
    try {
      if (SB.game.isRunning() && SB.game.finish) SB.game.finish();
      else if (SB.game.isRunning()) SB.game.stop();
    } catch (e) { /* ignore */ }
    hideOverlay('overlay-pause');
    hideOverlay('overlay-gameover');
    hideOverlay('overlay-levelup');
    hideOverlay('overlay-revive');
    reviveAccept = reviveDecline = null;
    showScreen('screen-menu');
  }

  function checkAchievements() {
    if (!state.achievements) state.achievements = { unlocked: {}, claimed: {} };
    if (!state.achievements.unlocked) state.achievements.unlocked = {};
    if (!state.achievements.claimed) state.achievements.claimed = {};
    var newly = [];
    ACHIEVEMENTS.forEach(function (a) {
      if (!state.achievements.unlocked[a.id] && a.test(state)) {
        state.achievements.unlocked[a.id] = todayKey(0);
        newly.push(a);
      }
    });
    return newly;
  }
  function unlockGlobalChampionIfEarned(ownRank, mode) {
    if (mode !== 'global' || ownRank !== 1) return;
    if (!state.achievements) state.achievements = { unlocked: {}, claimed: {} };
    if (!state.achievements.unlocked.globalChampion) {
      state.achievements.unlocked.globalChampion = todayKey(0);
      save();
      toast('🌍 Achievement unlocked: Global Champion! Claim it in Missions.');
      if (currentScreen === 'screen-menu') renderMenu();
      if (currentScreen === 'screen-missions') renderMissions();
    }
  }

  function onGameOver(result) {
    if (!result) return;
    if (result.sessionId && result.sessionId === lastGameOverSession) return;
    lastGameOverSession = result.sessionId || null;
    lastResult = result;
    doubleCoinsUsed = false;
    if (!result.abandoned && SB.ads) SB.ads.noteGameFinished();
    // (engine plays the gameover/victory sound)
    hideOverlay('overlay-pause');
    hideOverlay('overlay-levelup');

    // Endless missions progress.
    ensureDailyMissions();
    addMissionProgress('banknotes', result.banknotes || 0);
    addMissionProgress('goldCoins', result.goldCoins || 0);
    addMissionProgress('diamonds', result.diamonds || 0);
    addMissionProgress('items', result.itemsCollected || 0);
    addMissionProgress('coins', result.coinsCollected || 0);
    addMissionProgress('games', 1);
    if (result.taxHits === 0) addMissionProgress('noTax', 1);
    addMissionProgress('score', result.score || 0);
    if ((state.level || 1) > levelAtGameStart) addMissionProgress('levelUp', (state.level || 1) - levelAtGameStart);

    if (!state.stats) state.stats = {};
    state.stats.gamesPlayed = (state.stats.gamesPlayed || 0) + 1;

    var record = { isBest: false };
    try { record = SB.storage.recordScore(state, result) || record; }
    catch (e) { console.warn('[SheruBhai] recordScore failed', e); }

    var newly = checkAchievements();
    save();
    renderCoins();

    // Server-verified submission (queues offline; no-op in local mode).
    if (SB.firebase) {
      SB.firebase.submitSession(state, result).then(function (res) {
        if (res && res.ok) {
          return SB.firebase.fetchLeaderboard('global', state).then(function (lb) {
            unlockGlobalChampionIfEarned(lb.ownRank, lb.mode);
          });
        }
        return null;
      }).catch(function () { /* firebase layer already degrades gracefully */ });
    }

    $('goNewBest').classList.toggle('hidden', !record.isBest);
    $('goScore').textContent = fmt(result.score);
    $('goCoins').textContent = '+' + fmt(result.coinsCollected);
    $('goTax').textContent = '-' + fmt(result.taxPenalty);
    $('goBest').textContent = fmt(state.bestScore);
    $('goLevel').textContent = 'Lv ' + (state.level || 1) + ' ' + levelInfo(state.level || 1).name;
    if (result.abandoned) {
      // Quit via Pause > Home: stats/submission above already applied;
      // no game-over overlay — the player is already heading home.
      renderCoins();
      return;
    }
    $('goAchievements').innerHTML = newly.length
      ? newly.map(function (a) {
          return '<span class="go-ach">' + a.icon + ' Achievement unlocked: ' +
            esc(a.title) + ' — claim 🪙 ' + fmt(a.reward) + ' in Missions!</span>';
        }).join('')
      : '';
    renderAdButtons();
    showOverlay('overlay-gameover');
  }

  /* ---------------- upgrade ---------------- */
  function renderUpgrade() {
    renderCoins();
    var selected = state.selectedOutfit || state.level || 1;
    var info = levelInfo(selected);
    drawSheruScene($('upgradeCanvas'), selected, performance.now() / 1000, 'happy');
    $('upgradeCurrent').textContent = 'Lv ' + info.level + ' • ' + info.name +
      (outfitLabel(info) && outfitLabel(info) !== info.name ? ' — ' + outfitLabel(info) : '');
    var next = null;
    levels().forEach(function (l) { if (!next && l.level === (state.level || 1) + 1) next = l; });
    if (next) {
      var need = Math.max(0, next.threshold - (state.lifetimeCoins || 0));
      $('upgradeNext').textContent = 'Next: Lv ' + next.level + ' ' + next.name +
        ' — ' + fmt(need) + ' more lifetime coins';
      var span = Math.max(1, next.threshold - levelInfo(state.level || 1).threshold);
      var pct = Math.max(0, Math.min(1,
        ((state.lifetimeCoins || 0) - levelInfo(state.level || 1).threshold) / span)) * 100;
      $('upgradeProgressFill').style.width = pct.toFixed(1) + '%';
      $('upgradeProgressText').textContent =
        fmt(state.lifetimeCoins) + ' / ' + fmt(next.threshold) + ' lifetime coins';
    } else {
      $('upgradeNext').textContent = '👑 Maximum level reached — Ultimate Emperor!';
      $('upgradeProgressFill').style.width = '100%';
      $('upgradeProgressText').textContent = fmt(state.lifetimeCoins) + ' lifetime coins';
    }
    var unlocked = Array.isArray(state.unlockedOutfits) ? state.unlockedOutfits : [];
    $('outfitGrid').innerHTML = levels().map(function (l) {
      var isUnlocked = unlocked.indexOf(l.level) >= 0 || l.level <= (state.level || 1);
      var cls = 'outfit-card' + (isUnlocked ? '' : ' locked') +
        (l.level === selected ? ' selected' : '') + (l.level >= 7 ? ' tier-gold' : '');
      return '<button type="button" class="' + cls + '" data-outfit="' + l.level + '">' +
        (isUnlocked ? '' : '<span class="lock-badge"><svg><use href="#i-lock"/></svg></span>') +
        '<img class="outfit-img" src="' + (SB.assets ? SB.assets.sheruUrl(l.level) : '') + '" alt="">' +
        '<span class="outfit-level">LEVEL ' + l.level + '</span>' +
        '<span class="outfit-name">' + esc(l.name) + '</span>' +
        '<span class="outfit-threshold">' +
        (isUnlocked ? esc(outfitLabel(l)) : '🔒 ' + fmt(l.threshold) + ' lifetime coins') +
        '</span></button>';
    }).join('');
    var cards = $('outfitGrid').querySelectorAll('.outfit-card');
    cards.forEach(function (card) {
      card.addEventListener('click', function () {
        var level = Number(card.getAttribute('data-outfit'));
        var isUnlocked = unlocked.indexOf(level) >= 0 || level <= (state.level || 1);
        if (!isUnlocked) {
          sound('click');
          toast('🔒 Reach ' + fmt(levelInfo(level).threshold) +
            ' lifetime coins to unlock ' + levelInfo(level).name + '!');
          return;
        }
        state.selectedOutfit = level;
        save();
        sound('coin');
        toast('👔 Sheru is now wearing: ' + levelInfo(level).name);
        renderUpgrade();
      });
    });
  }

  /* ---------------- missions & achievements ---------------- */
  function claimRewardCoins(amount, soundName) {
    // Claim rewards add spendable coins only — never lifetimeCoins,
    // so claiming cannot inflate Sheru's level.
    state.coins = (state.coins || 0) + amount;
    sound(soundName || 'coin');
    popCoins();
    if (state.settings && state.settings.vibration !== false && navigator.vibrate) {
      try { navigator.vibrate(35); } catch (e) { /* optional */ }
    }
    save();
    renderCoins();
  }
  function renderMissions() {
    renderCoins();
    ensureDailyMissions();
    var e = state.missions.endless;
    $('missionsDate').textContent = '• new mission after every claim • done: ' + fmt(e.completed);
    $('missionsList').innerHTML = e.active.map(function (m) {
      var def = missionDef(m.type);
      var done = Math.min(m.target, m.progress || 0);
      var complete = done >= m.target;
      var pct = Math.round((done / m.target) * 100);
      var action = '<button type="button" class="claim-btn" data-mission="' + m.uid + '"' +
        (complete ? '' : ' disabled') + ' aria-label="Claim ' + fmt(m.reward) + ' coins"><img src="' + SB.assets.url('btn-claim') + '" alt="Claim"><span class="claim-amt">' + fmt(m.reward) + '</span></button>';
      return '<div class="list-card"><div class="list-icon"><img src="' + SB.assets.url(def.icon) + '" alt=""></div>' +
        '<div class="list-main"><div class="list-title">' + esc(missionTitle(m)) + '</div>' +
        '<div class="list-sub">' + fmt(done) + ' / ' + fmt(m.target) +
        ' • Reward <span class="reward-tag"><img class="inline-coin" src="' + SB.assets.url('item-coin') + '" alt=""> ' + fmt(m.reward) + '</span></div>' +
        '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div></div>' +
        action + '</div>';
    }).join('');
    $('missionsList').querySelectorAll('[data-mission]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ensureDailyMissions();
        var e2 = state.missions.endless;
        var idx = -1;
        e2.active.forEach(function (m, i) { if (m.uid === btn.getAttribute('data-mission')) idx = i; });
        if (idx < 0) return;
        var mission = e2.active[idx];
        if ((mission.progress || 0) < mission.target) return;
        e2.active.splice(idx, 1);
        e2.completed += 1;
        refillMissions(); /* a new harder mission appears instantly */
        claimRewardCoins(mission.reward, 'mission');
        toast('🎯 Mission complete! +' + fmt(mission.reward) + ' coins • New mission added!');
        renderMissions();
      });
    });

    checkAchievements();
    save();
    $('achievementsList').innerHTML = ACHIEVEMENTS.map(function (a) {
      var unlocked = !!(state.achievements && state.achievements.unlocked[a.id]);
      var claimed = !!(state.achievements && state.achievements.claimed[a.id]);
      var action = claimed
        ? '<span class="claimed-tag">✓ Claimed</span>'
        : unlocked
          ? '<button type="button" class="claim-btn" data-achievement="' + a.id + '" aria-label="Claim ' + fmt(a.reward) + ' coins"><img src="' + SB.assets.url('btn-claim') + '" alt="Claim"><span class="claim-amt">' + fmt(a.reward) + '</span></button>'
          : '<span class="locked-tag">Locked</span>';
      return '<div class="list-card"><div class="list-icon"><img src="' + SB.assets.url(a.icon) + '" alt=""></div>' +
        '<div class="list-main"><div class="list-title">' + esc(a.title) + '</div>' +
        '<div class="list-sub">' + esc(a.sub) +
        ' • Reward <span class="reward-tag"><img class="inline-coin" src="' + SB.assets.url('item-coin') + '" alt=""> ' + fmt(a.reward) + '</span></div></div>' +
        action + '</div>';
    }).join('');
    $('achievementsList').querySelectorAll('[data-achievement]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var ach = ACHIEVEMENTS.filter(function (a) { return a.id === btn.getAttribute('data-achievement'); })[0];
        if (!ach || !state.achievements.unlocked[ach.id] || state.achievements.claimed[ach.id]) return;
        state.achievements.claimed[ach.id] = true;
        claimRewardCoins(ach.reward, 'victory');
        toast('🏅 ' + ach.title + '! +' + fmt(ach.reward) + ' coins');
        renderMissions();
      });
    });
  }

  /* ---------------- leaderboard ---------------- */
  function renderLeaderboard() {
    renderCoins();
    var tabs = document.querySelectorAll('.lb-tab');
    tabs.forEach(function (tab) {
      tab.classList.toggle('active', tab.getAttribute('data-tab') === lbTab);
    });
    var seq = ++lbRequestSeq;
    $('leaderboardLoading').classList.remove('hidden');
    $('podium').innerHTML = '';
    $('leaderboardList').innerHTML = '';
    $('ownRankLine').classList.add('hidden');
    $('leaderboardNotice').classList.add('hidden');
    var fetchLb = SB.firebase
      ? SB.firebase.fetchLeaderboard(lbTab, state)
      : Promise.resolve({ mode: 'local', entries: [], ownRank: null, message: 'Local Mode' });
    fetchLb.then(function (result) {
      if (seq !== lbRequestSeq || currentScreen !== 'screen-leaderboard') return;
      $('leaderboardLoading').classList.add('hidden');
      var entries = (result && result.entries) || [];
      if (result && result.message) {
        $('leaderboardNotice').textContent = 'ℹ️ ' + result.message;
        $('leaderboardNotice').classList.remove('hidden');
      }
      var modeBadge = $('lbModeBadge');
      if (modeBadge) {
        modeBadge.textContent = result && result.mode === 'global'
          ? 'Global Leaderboard' : 'Local Mode';
      }
      var headSub = $('lbHeadSub');
      if (headSub) {
        headSub.textContent = result && result.mode === 'global'
          ? 'The richest Sherus in the world'
          : 'Your records on this device — connect to go global';
      }
      // Podium always shows all three pedestals; empty places are ghost
      // slots waiting for a challenger (never fake players).
      var byRank = {};
      entries.slice(0, 3).forEach(function (e) { byRank[e.rank] = e; });
      $('podium').innerHTML = [2, 1, 3].map(function (rank) {
        var e = byRank[rank];
        if (!e) {
          return '<div class="podium-slot podium-' + rank + ' ghost">' +
            '<span class="podium-avatar">?</span>' +
            '<div class="podium-name">Waiting for challenger</div>' +
            '<div class="podium-score">—</div>' +
            '<div class="podium-block">' + rank + '</div></div>';
        }
        return '<div class="podium-slot podium-' + rank + (e.isMe ? ' me' : '') + '">' +
          (rank === 1 ? '<img class="podium-crown-img" src="' + (SB.assets ? SB.assets.url('icon-crown') : 'assets/icon-crown.webp') + '" alt="">' : '') +
          '<span class="podium-avatar">' + esc(e.avatar || '🦁') + '</span>' +
          '<div class="podium-name">' + esc(e.flag || '') + ' ' + esc(e.username) + (e.isMe ? ' (You)' : '') + '</div>' +
          '<div class="podium-score">' + fmt(e.score) + '</div>' +
          '<div class="podium-block">' + rank + '</div></div>';
      }).join('');
      if (!entries.length) {
        $('leaderboardList').innerHTML =
          '<div class="card lb-empty"><img class="lb-empty-icon-img" src="' + (SB.assets ? SB.assets.url('icon-crown') : 'assets/icon-crown.webp') + '" alt="">' +
          '<div class="lb-empty-title">Be the first king</div>' +
          '<div class="lb-empty-sub">No scores yet for this period.<br>' +
          'Play a game and claim the throne!</div></div>';
      } else {
        $('leaderboardList').innerHTML = entries.map(function (e) {
          return '<div class="list-card lb-row' + (e.isMe ? ' me' : '') + '">' +
            '<div class="lb-rank">#' + e.rank + '</div>' +
            '<div class="list-icon">' + esc(e.avatar || '🦁') + '</div>' +
            '<div class="list-main"><div class="list-title">' + esc(e.flag || '') + ' ' +
            esc(e.username) + (e.isMe ? ' (You)' : '') + '</div>' +
            '<div class="list-sub">Lv ' + (e.level || 1) + ' • ' + esc(levelInfo(e.level || 1).name) + '</div></div>' +
            '<div class="lb-score"><b>' + fmt(e.score) + '</b><span>points</span></div></div>';
        }).join('');
      }
      if (result && result.ownRank) {
        $('ownRankLine').textContent = result.mode === 'global'
          ? '👑 Your global rank: #' + result.ownRank
          : '👑 Your best score is saved on this device';
        $('ownRankLine').classList.remove('hidden');
      }
      unlockGlobalChampionIfEarned(result && result.ownRank, result && result.mode);
    }).catch(function () {
      if (seq !== lbRequestSeq) return;
      $('leaderboardLoading').classList.add('hidden');
      $('leaderboardNotice').textContent = 'ℹ️ Could not load rankings — please try again.';
      $('leaderboardNotice').classList.remove('hidden');
    });
  }

  /* ---------------- daily rewards ---------------- */
  function dailyInfo() {
    var daily = state.daily || { lastClaimDate: null, streak: 0, dayIndex: 0 };
    var today = todayKey(0), yesterday = todayKey(-1);
    if (daily.lastClaimDate && daily.lastClaimDate > today) {
      return { claimable: true, todayIndex: daily.dayIndex || 0, claimedThrough: -1, streak: daily.streak || 0 };
    }
    if (daily.lastClaimDate === today) {
      return { claimable: false, todayIndex: daily.dayIndex || 0, claimedThrough: daily.dayIndex || 0, streak: daily.streak || 0 };
    }
    if (daily.lastClaimDate === yesterday) {
      var next = ((daily.dayIndex || 0) + 1) % 7;
      return { claimable: true, todayIndex: next, claimedThrough: daily.dayIndex || 0, streak: daily.streak || 0 };
    }
    return { claimable: true, todayIndex: 0, claimedThrough: -1, streak: 0 };
  }
  function renderDaily() {
    renderCoins();
    var info = dailyInfo();
    var rewards = dailyRewards();
    var icons = ['🪙', '💵', '💰', '🪙', '💎', '💸', '👑'];
    $('dailyStreak').textContent = info.streak + (info.streak === 1 ? ' day streak' : ' day streak');
    $('dailyGrid').innerHTML = rewards.map(function (reward, i) {
      var cls = 'daily-card';
      if (i <= info.claimedThrough && !(info.claimable && info.todayIndex === 0 && info.claimedThrough === 6)) cls += ' claimed';
      if (i === info.todayIndex && info.claimable) cls += ' today';
      if (i === info.todayIndex && !info.claimable) cls += ' claimed';
      return '<div class="' + cls + '"><span class="day-label">DAY ' + (i + 1) + '</span>' +
        '<span class="day-icon">' + icons[i] + '</span>' +
        '<span class="day-reward">🪙 ' + fmt(reward) + '</span></div>';
    }).join('');
    var btn = $('btnClaimDaily');
    btn.disabled = !info.claimable;
    btn.classList.toggle('is-claimed', !info.claimable);
    var lbl = $('btnClaimDailyLabel');
    if (lbl) lbl.textContent = info.claimable
      ? 'Claim Day ' + (info.todayIndex + 1) + ' — ' + fmt(rewards[info.todayIndex]) + ' Coins'
      : '✓ CLAIMED — COME BACK TOMORROW';
    $('dailyMessage').textContent = info.claimable
      ? 'Day ' + (info.todayIndex + 1) + ' reward: ' + fmt(rewards[info.todayIndex]) + ' coins — claim to keep your streak alive!'
      : 'Your next reward unlocks tomorrow. Sheru believes in you! 🦁';
    renderFreeCoinsButton();
  }
  function claimDaily() {
    var info = dailyInfo();
    if (!info.claimable) { toast('🎁 Already claimed today — come back tomorrow!'); return; }
    var reward = dailyRewards()[info.todayIndex];
    var yesterday = todayKey(-1);
    var wasConsecutive = state.daily && state.daily.lastClaimDate === yesterday;
    state.daily = {
      lastClaimDate: todayKey(0),
      streak: wasConsecutive ? (state.daily.streak || 0) + 1 : 1,
      dayIndex: info.todayIndex
    };
    addMissionProgress('dailyClaim', 1);
    claimRewardCoins(reward, 'daily'); // coins only, never lifetimeCoins
    toast('🎁 Daily reward claimed: +' + fmt(reward) + ' coins! 🔥 ' + state.daily.streak + ' day streak');
    renderDaily();
  }

  /* ---------------- profile ---------------- */
  function validUsername(name) {
    return /^[\p{L}\p{N} _.\-]{3,16}$/u.test(name);
  }
  function renderProfile() {
    renderCoins();
    drawSheruScene($('profileCanvas'), state.selectedOutfit || state.level || 1,
      performance.now() / 1000, 'happy');
    $('profileName').textContent = ((state.profile && state.profile.flag) || '') + ' ' +
      ((state.profile && state.profile.username) || 'SheruFan');
    $('profileTitle').textContent = 'Lv ' + (state.level || 1) + ' • ' +
      levelInfo(state.level || 1).name;
    var p = state.profile || {};
    $('profileUsername').value = p.username || '';
    pickedAvatar = p.avatar || '🦁';
    var options = $('avatarPicker').querySelectorAll('.avatar-option');
    options.forEach(function (opt) {
      opt.classList.toggle('selected', opt.getAttribute('data-avatar') === pickedAvatar);
    });
    var select = $('countrySelect');
    var found = false;
    for (var i = 0; i < select.options.length; i++) {
      if (select.options[i].value === p.country) { select.selectedIndex = i; found = true; }
    }
    if (!found) select.selectedIndex = 0;
    var s = state.stats || {};
    var stats = [
      ['🎮', fmt(s.gamesPlayed), 'Games Played'],
      ['🏆', fmt(state.bestScore), 'Best Score'],
      ['🪙', fmt(state.coins), 'Coins'],
      ['💰', fmt(state.lifetimeCoins), 'Lifetime Coins'],
      ['👑', 'Lv ' + (state.level || 1), levelInfo(state.level || 1).name],
      ['🎯', fmt(s.itemsCollected), 'Items Caught'],
      ['💵', fmt(s.banknotes), 'Banknotes'],
      ['🪙', fmt(s.goldCoins), 'Gold Coins'],
      ['💎', fmt(s.diamonds), 'Diamonds'],
      ['🧾', fmt(s.taxHits), 'Tax Man Hits'],
      ['🛡️', fmt(s.noTaxGames), 'No-Tax Games'],
      ['💸', fmt(s.totalEarned), 'Total Earned'],
      ['🏅', fmt(Object.keys((state.achievements && state.achievements.unlocked) || {}).length) + ' / ' + ACHIEVEMENTS.length, 'Achievements'],
      ['👔', fmt((state.unlockedOutfits || [1]).length) + ' / 10', 'Outfits Unlocked']
    ];
    renderDeviceAccount();
    $('statsGrid').innerHTML = stats.map(function (row) {
      return '<div class="stat-card"><span class="stat-icon">' + row[0] + '</span>' +
        '<span class="stat-value">' + esc(row[1]) + '</span>' +
        '<div class="stat-label">' + esc(row[2]) + '</div></div>';
    }).join('');
  }
  function saveProfile() {
    var name = $('profileUsername').value.trim().replace(/\s+/g, ' ');
    if (!validUsername(name)) {
      toast('✏️ Username must be 3–16 letters, numbers, spaces, _ . or -');
      $('profileUsername').focus();
      return;
    }
    var select = $('countrySelect');
    var option = select.options[select.selectedIndex];
    state.profile.username = name;
    state.profile.avatar = pickedAvatar || state.profile.avatar || '🦁';
    state.profile.country = option.value;
    state.profile.flag = option.getAttribute('data-flag') || '';
    save();
    sound('coin');
    toast('👤 Profile saved! Looking royal, ' + name + ' 👑');
    if (SB.firebase) SB.firebase.init(state); // refresh the global profile card
    renderProfile();
  }

  /* ---------------- settings ---------------- */
  function applySettings() {
    var settings = ensureSettings();
    updateSoundIcon();
    try {
      if (SB.audio) {
        SB.audio.setMusic(!!settings.music);
        SB.audio.setSfx(!!settings.sfx);
        if (settings.music && audioBooted) SB.audio.startMusic();
        if (!settings.music) SB.audio.stopMusic();
      }
    } catch (e) { /* audio optional */ }
  }
  function renderSettings() {
    renderCoins();
    var settings = ensureSettings();
    $('toggleMusic').checked = !!settings.music;
    $('toggleSfx').checked = !!settings.sfx;
    $('toggleVibration').checked = settings.vibration !== false;
    $('gfxHigh').classList.toggle('active', settings.graphics !== 'low');
    $('gfxLow').classList.toggle('active', settings.graphics === 'low');
    $('langEn').classList.toggle('active', lang() === 'en');
    $('langBn').classList.toggle('active', lang() === 'bn');
    updateBadge(SB.firebase ? SB.firebase.status() : 'local');
    renderDeviceAccount();
  }
  function resetProgress() {
    var sure = window.confirm(
      'Reset ALL progress?\n\nCoins, levels, outfits, missions and records on this device will be deleted. This cannot be undone.');
    if (!sure) return;
    try { if (SB.game && SB.game.isRunning()) SB.game.stop(); } catch (e) { /* ignore */ }
    var keepUid = state.accountUid || '';
    SB.storage.reset();
    state = SB.storage.load();
    state.accountUid = keepUid; /* same device = same account */
    state.resetAt = Date.now();
    state.cloudSyncPending = true;
    save();
    try { if (SB.firebase) SB.firebase.pushCloudSave(state, true); } catch (e) { /* queued */ }
    ensureDailyMissions();
    applySettings();
    sound('click');
    toast('🗑️ Progress reset. Sheru starts his journey again!');
    applyLanguage();
    updateSoundIcon();
    if (SB.firebase && SB.firebase.onCloudRestore) {
      SB.firebase.onCloudRestore(function () {
        /* Device account auto-detected: progress/username restored. */
        hideOverlay('overlay-username');
        renderMenu();
        renderDeviceAccount();
        if (currentScreen === 'screen-profile') renderProfile();
        if (currentScreen === 'screen-settings') renderSettings();
      });
    }
    showScreen('screen-menu');
    maybeShowOnboarding();
  }

  /* ---------------- onboarding ---------------- */
  function maybeShowOnboarding() {
    if (state.onboarded) return;
    if (state.profile && state.profile.username) {
      state.onboarded = true; save(); return; /* returning device: auto-loaded */
    }
    var existing = state.profile && state.profile.username;
    var suggestion = existing && existing !== 'Sheru' && existing !== 'Player'
      ? existing
      : 'SheruFan' + Math.floor(1000 + Math.random() * 9000);
    $('usernameInput').value = suggestion;
    showOverlay('overlay-username');
  }
  function finishOnboarding(name) {
    state.profile.username = name;
    state.onboarded = true;
    save();
    hideOverlay('overlay-username');
    sound('coin');
    toast('🦁 Welcome, ' + name + '! Catch money and become the King! 👑');
    renderMenu();
    if (SB.firebase) SB.firebase.init(state);
  }

  /* ---------------- input wiring ---------------- */
  function bootAudioOnce() {
    if (audioBooted) return;
    audioBooted = true;
    try {
      if (SB.audio) {
        SB.audio.initOnGesture();
        applySettings();
        if (!state.settings || state.settings.music) SB.audio.startMusic();
      }
    } catch (e) { /* audio optional */ }
  }
  /* Bulletproof tap for HUD buttons: fire on pointerup (touch) AND click
     (mouse/keyboard), debounced so one tap never double-fires. pointerdown
     is stopped so the canvas drag handler can never capture the touch. */
  function wireTapButton(el, handler) {
    if (!el) return;
    var lastFire = 0;
    var fire = function (e) {
      if (e) { e.stopPropagation(); }
      var now = Date.now();
      if (now - lastFire < 300) return;
      lastFire = now;
      handler();
    };
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    el.addEventListener('pointerup', fire);
    el.addEventListener('click', fire);
  }
  function wireHoldButton(el, dir) {
    var press = function (e) {
      e.preventDefault();
      el.classList.add('held');
      try { SB.game.setMove(dir); } catch (err) { /* not running */ }
    };
    var release = function (e) {
      if (e) e.preventDefault();
      el.classList.remove('held');
      try { SB.game.setMove(0); } catch (err) { /* not running */ }
    };
    el.addEventListener('pointerdown', press);
    el.addEventListener('pointerup', release);
    el.addEventListener('pointerleave', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }
  function updateSoundIcon() {
    var btn = $('btnSound');
    if (!btn) return;
    var on = !state || !state.settings || state.settings.music || state.settings.sfx;
    btn.innerHTML = '<svg class="icon-svg"><use href="#' + (on ? 'i-sound' : 'i-mute') + '"/></svg>';
  }
  function wire() {
    document.addEventListener('pointerdown', bootAudioOnce, { once: false });
    document.addEventListener('keydown', bootAudioOnce);

    // Menu
    $('btnPlay').addEventListener('click', function () { sound('click'); showOverlay('overlay-modes'); });
    $('btnUpgrade').addEventListener('click', function () { sound('click'); showScreen('screen-upgrade'); });
    $('btnLeaderboard').addEventListener('click', function () { sound('click'); showScreen('screen-leaderboard'); });
    $('btnProfile').addEventListener('click', function () { sound('click'); showScreen('screen-profile'); });
    $('btnSettings').addEventListener('click', function () { sound('click'); showScreen('screen-settings'); });
    $('btnTopSettings').addEventListener('click', function () { sound('click'); showScreen('screen-settings'); });
    $('btnDailyShortcut').addEventListener('click', function () { sound('click'); showScreen('screen-daily'); });
    $('btnMissionsShortcut').addEventListener('click', function () { sound('click'); showScreen('screen-missions'); });
    $('btnCoinPlus').addEventListener('click', function () { sound('click'); showScreen('screen-daily'); });
    wireTapButton($('btnSound'), function () {
      ensureSettings();
      var on = !(state.settings.music || state.settings.sfx);
      state.settings.music = on; state.settings.sfx = on;
      save(); applySettings(); updateSoundIcon();
      toast(on ? '🔊 Sound on' : '🔇 Sound off');
    });

    // Back buttons
    document.querySelectorAll('[data-back]').forEach(function (btn) {
      btn.addEventListener('click', function () { sound('click'); showScreen(btn.getAttribute('data-back')); });
    });

    // Mode select
    $('btnCloseModes').addEventListener('click', function () { sound('click'); hideOverlay('overlay-modes'); });
    document.querySelectorAll('.mode-card-img, .mode-card, [data-mode-kind]').forEach(function (card) {
      card.addEventListener('click', function () {
        sound('click');
        startGame(card.getAttribute('data-mode-kind'));
      });
    });

    // Game controls
    wireTapButton($('btnPause'), function () { sound('click'); pauseGame(); });
    wireHoldButton($('btnLeft'), -1);
    wireHoldButton($('btnRight'), 1);
    var canvas = $('gameCanvas');
    var dragging = false;
    canvas.addEventListener('pointerdown', function (e) {
      dragging = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* optional */ }
      try { SB.game.dragTo(e.clientX); } catch (err) { /* not running */ }
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      try { SB.game.dragTo(e.clientX); } catch (err) { /* not running */ }
      e.preventDefault();
    });
    ['pointerup', 'pointercancel'].forEach(function (type) {
      canvas.addEventListener(type, function () { dragging = false; });
    });
    canvas.addEventListener('touchmove', function (e) { e.preventDefault(); }, { passive: false });

    var heldKeys = {};
    document.addEventListener('keydown', function (e) {
      var key = e.key.toLowerCase();
      if (currentScreen === 'screen-game' && !anyOverlayOpen()) {
        if (key === 'arrowleft' || key === 'a') { heldKeys.left = true; SB.game.setMove(-1); e.preventDefault(); }
        if (key === 'arrowright' || key === 'd') { heldKeys.right = true; SB.game.setMove(1); e.preventDefault(); }
      }
      if ((key === 'escape' || key === 'p') && currentScreen === 'screen-game') {
        if (!$('overlay-pause').classList.contains('hidden')) resumeGame();
        else if (!anyOverlayOpen()) pauseGame();
      }
    });
    document.addEventListener('keyup', function (e) {
      var key = e.key.toLowerCase();
      if (key === 'arrowleft' || key === 'a') heldKeys.left = false;
      if (key === 'arrowright' || key === 'd') heldKeys.right = false;
      if (currentScreen === 'screen-game') {
        try { SB.game.setMove(heldKeys.left ? -1 : heldKeys.right ? 1 : 0); } catch (err) { /* ignore */ }
      }
    });

    // Pause overlay
    $('btnResume').addEventListener('click', function () { sound('click'); resumeGame(); });
    $('btnRestart').addEventListener('click', function () { sound('click'); startGame(currentModeKind); });
    $('btnPauseHome').addEventListener('click', function () { sound('click'); goHome(); });

    // Level-up overlay
    $('btnLevelupContinue').addEventListener('click', function () {
      sound('click');
      hideOverlay('overlay-levelup');
      var resume = resumeAfterLevelUp;
      resumeAfterLevelUp = null;
      if (resume) resume();
    });

    // Revive overlay (rewarded ad, once per game)
    $('btnAdRevive').addEventListener('click', function () {
      sound('click');
      if (adBusy || !SB.ads || !SB.ads.rewardedReady()) return;
      adBusy = true;
      $('btnAdRevive').disabled = true;
      SB.ads.showRewarded().then(function (completed) {
        adBusy = false;
        if (completed) { addMissionProgress('rewarded', 1); save(); }
        settleRevive(completed);
        if (!completed) toast('📺 Ad not completed — no revive.');
      }).catch(function () {
        adBusy = false;
        settleRevive(false);
      });
    });
    $('btnReviveDecline').addEventListener('click', function () {
      sound('click');
      settleRevive(false);
    });

    // Game-over overlay
    $('btnAdDouble').addEventListener('click', function () {
      sound('click');
      if (!lastResult || doubleCoinsUsed) return;
      var amount = Math.max(0, Math.floor(lastResult.coinsCollected) || 0);
      if (!amount) return;
      watchRewardedFor(function () {
        doubleCoinsUsed = true;
        claimRewardCoins(amount, 'mission'); /* spendable coins, not lifetime */
        $('goCoins').textContent = '+' + fmt(amount * 2);
        toast('🪙 Double coins! +' + fmt(amount) + ' bonus coins!');
      });
    });
    $('btnPlayAgain').addEventListener('click', function () {
      sound('click');
      leaveGameOver(function () { startGame(currentModeKind); });
    });
    $('btnGoHome').addEventListener('click', function () {
      sound('click');
      leaveGameOver(function () { goHome(); });
    });
    $('btnGoLeaderboard').addEventListener('click', function () {
      sound('click'); hideOverlay('overlay-gameover'); showScreen('screen-leaderboard');
    });
    $('btnGoUpgrade').addEventListener('click', function () {
      sound('click'); hideOverlay('overlay-gameover'); showScreen('screen-upgrade');
    });

    // Leaderboard tabs
    document.querySelectorAll('.lb-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        sound('click');
        lbTab = tab.getAttribute('data-tab');
        renderLeaderboard();
      });
    });

    // Daily
    wireTapButton($('btnClaimDaily'), claimDaily);
    var restoreBtn = $('btnRestoreAccount');
    if (restoreBtn) restoreBtn.addEventListener('click', function () {
      var code = ($('restoreCodeInput').value || '').trim();
      if (!code) { toast('🔑 Paste your recovery code first'); return; }
      if (!SB.firebase || !SB.firebase.restoreByCode) { toast('☁️ Cloud not ready yet'); return; }
      restoreBtn.disabled = true;
      SB.firebase.restoreByCode(state, code).then(function (ok) {
        restoreBtn.disabled = false;
        if (ok) { save(); renderMenu(); renderProfile(); renderDeviceAccount(); toast('✅ Account restored!'); }
        else toast('❌ Code not found — check and try again');
      }).catch(function () { restoreBtn.disabled = false; toast('❌ Restore failed — check internet'); });
    });
    $('btnAdFreeCoins').addEventListener('click', function () {
      sound('click');
      if (freeCoinsWaitMs() > 0) return;
      watchRewardedFor(function () {
        state.adsFreeCoinsAt = Date.now();
        claimRewardCoins(FREE_COINS_AMOUNT, 'mission');
        toast('🎁 +' + FREE_COINS_AMOUNT + ' free coins!');
        renderDaily();
      });
    });

    // Profile
    $('avatarPicker').querySelectorAll('.avatar-option').forEach(function (opt) {
      opt.addEventListener('click', function () {
        sound('click');
        pickedAvatar = opt.getAttribute('data-avatar');
        $('avatarPicker').querySelectorAll('.avatar-option').forEach(function (o) {
          o.classList.toggle('selected', o === opt);
        });
      });
    });
    $('btnSaveProfile').addEventListener('click', saveProfile);

    // Settings
    $('toggleMusic').addEventListener('change', function (e) {
      state.settings.music = e.target.checked;
      save(); applySettings(); sound('click');
      toast(e.target.checked ? '🎵 Music on' : '🔇 Music off');
    });
    $('toggleSfx').addEventListener('change', function (e) {
      state.settings.sfx = e.target.checked;
      save(); applySettings(); sound('click');
      toast(e.target.checked ? '🔊 Sound effects on' : '🔇 Sound effects off');
    });
    $('toggleVibration').addEventListener('change', function (e) {
      ensureSettings();
      state.settings.vibration = e.target.checked;
      save(); sound('click');
      if (e.target.checked && navigator.vibrate) { try { navigator.vibrate(40); } catch (err) {} }
      toast(e.target.checked ? '📳 Vibration on' : '📳 Vibration off');
    });
    document.querySelectorAll('[data-gfx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ensureSettings();
        state.settings.graphics = btn.getAttribute('data-gfx');
        coinsRain = [];
        save(); sound('click'); renderSettings();
        toast(state.settings.graphics === 'low' ? '✨ Graphics: Low (faster)' : '✨ Graphics: High');
      });
    });
    document.querySelectorAll('[data-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        ensureSettings();
        state.settings.language = btn.getAttribute('data-lang');
        save(); sound('click'); applyLanguage(); renderSettings(); renderMenu();
        toast(lang() === 'bn' ? '🌐 ভাষা: বাংলা' : '🌐 Language: English');
      });
    });
    $('btnReset').addEventListener('click', resetProgress);

    // Onboarding
    $('btnStartUsername').addEventListener('click', function () {
      var name = $('usernameInput').value.trim().replace(/\s+/g, ' ');
      if (!validUsername(name)) {
        toast('✏️ Username must be 3–16 letters, numbers, spaces, _ . or -');
        $('usernameInput').focus();
        return;
      }
      finishOnboarding(name);
    });
    $('btnSkipUsername').addEventListener('click', function () {
      var name = $('usernameInput').value.trim();
      finishOnboarding(validUsername(name) ? name : 'SheruFan' + Math.floor(1000 + Math.random() * 9000));
    });
    $('usernameInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') $('btnStartUsername').click();
    });

    // Keep canvases crisp on rotate/resize (engine owns the game canvas size).
    window.addEventListener('resize', function () {
      if (currentScreen === 'screen-upgrade') renderUpgrade();
    });
    document.addEventListener('visibilitychange', function () {
      document.body.classList.toggle('doc-hidden', document.hidden);
      if (document.hidden && currentScreen === 'screen-game' &&
          SB.game && SB.game.isRunning && SB.game.isRunning() && !anyOverlayOpen()) {
        pauseGame();
      }
    });
  }

  /* ---------------- init ---------------- */
  function init(initialState) {
    state = initialState;
    if (!state.profile) state.profile = { username: 'SheruFan', avatar: '🦁', country: 'BD', flag: '🇧🇩' };
    ensureSettings();
    if (!state.stats) state.stats = {};
    if (!state.achievements) state.achievements = { unlocked: {}, claimed: {} };
    if (!state.daily) state.daily = { lastClaimDate: null, streak: 0, dayIndex: 0 };
    if (SB.assets) SB.assets.applyDom(document);
    ensureDailyMissions();
    checkAchievements();
    save();
    wire();
    if (SB.firebase && SB.firebase.onStatusChange) {
      SB.firebase.onStatusChange(function (status) {
        updateBadge(status);
        if (currentScreen === 'screen-leaderboard') renderLeaderboard();
      });
    }
    if (SB.firebase && SB.firebase.onCloudRestore) {
      SB.firebase.onCloudRestore(function () {
        /* Device account auto-detected: progress/username restored. */
        hideOverlay('overlay-username');
        renderMenu();
        renderDeviceAccount();
        if (currentScreen === 'screen-profile') renderProfile();
        if (currentScreen === 'screen-settings') renderSettings();
      });
    }
    if (SB.ads) {
      SB.ads.onChange(function () {
        renderAdButtons();
        if (currentScreen === 'screen-daily') renderFreeCoinsButton();
      });
      SB.ads.init();
    }
    showScreen('screen-menu');
    maybeShowOnboarding();
  }

  SB.ui = { init: init, toast: toast, showScreen: showScreen };
})();
