/* SHERU BHAI: FROM BEGGAR TO BILLIONAIRE — game.js
   Canvas catching-game engine: spawning, movement, powerups, particles,
   level-ups, mode endings. Vanilla JS IIFE, attaches to window.SB.
   Depends on SB.config, SB.storage, SB.audio, SB.character. */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  var MAX_PARTICLES = 120;
  function particleScale() {
    var g = S && S.state && S.state.settings && S.state.settings.graphics;
    return g === 'low' ? 0.35 : 1;
  }
  function buzz(pattern) {
    try {
      if (S && S.state && S.state.settings && S.state.settings.vibration !== false &&
          typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) { /* vibration optional */ }
  }
  var MAX_ITEMS = 40;

  /* Singleton session state (one game at a time). */
  var S = null;

  function nowIso() { return new Date().toISOString(); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function randRange(a, b) { return a + Math.random() * (b - a); }

  /* ================================================================== *
   * start(canvas, mode, state, callbacks)
   * callbacks: onHud(hud), onLevelUp(level, reward, resumeFn),
   *            onGameOver(result), onPowerup(name, label),
   *            onTax(amount, blocked), onAutoPause() [optional]
   * ================================================================== */
  function start(canvas, mode, state, callbacks) {
    stop(); /* clean up any previous session */

    var cfg = SB.config;
    var modeCfg = cfg.modes[mode] || cfg.modes.classic;

    S = {
      canvas: canvas,
      ctx: canvas.getContext('2d'),
      mode: modeCfg.id,
      modeCfg: modeCfg,
      state: state,
      callbacks: callbacks || {},
      running: true,
      paused: false,
      levelUpPause: false,
      revivePause: false,   /* waiting on the revive-ad offer */
      reviveUsed: false,    /* one revive per game */
      ended: false,
      sessionId: 's_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9),
      startedAt: nowIso(),
      startStamp: Date.now(),
      elapsed: 0,          /* active play seconds (excludes pauses) */
      animT: 0,            /* animation clock */
      lastTs: 0,
      rafId: 0,
      W: 360, H: 640, dpr: 1,
      playerX: 180, targetX: 180, prevX: 180, lean: 0, moveDir: 0,
      items: [],
      particles: [],
      floaters: [],
      spawnTimer: 0.35,
      powerupTimer: randRange(9, 13),   /* first powerup a bit early */
      saveTimer: 0,
      score: 0,
      coinsCollected: 0,
      taxPenalty: 0,
      itemsCollected: 0,
      banknotes: 0,
      goldCoins: 0,
      diamonds: 0,
      taxHits: 0,
      hearts: modeCfg.hearts,           /* null = no hearts */
      timeLeft: modeCfg.duration,       /* null = endless */
      shield: false,
      timers: {},                       /* powerup name -> seconds left */
      mood: 'idle',
      moodTimer: 0,
      redFlash: 0,
      goldFlash: 0,
      taxWarnT: 0,
      catchSquashT: 0,
      combo: 0,            /* consecutive good catches (SFX pitch) */
      comboTimer: 0,
      onResize: null,
      onVisibility: null,
      onPageHide: null,
      lastBestSaveAt: 0
    };

    resize();
    S.playerX = S.targetX = S.prevX = S.W / 2;

    S.onResize = function () { resize(); };
    window.addEventListener('resize', S.onResize);
    S.onVisibility = function () {
      if (document.hidden && S && S.running && !S.ended) finalizeBest();
      if (document.hidden && S && S.running && !S.paused && !S.ended) {
        pause();
        if (S.callbacks.onAutoPause) {
          try { S.callbacks.onAutoPause(); } catch (e) { /* UI error must not kill engine */ }
        }
      }
    };
    document.addEventListener('visibilitychange', S.onVisibility);
    S.onPageHide = function () {
      if (S && S.running && !S.ended) finalizeBest();
    };
    window.addEventListener('pagehide', S.onPageHide);

    if (SB.audio) { SB.audio.initOnGesture(); if (SB.audio.startChant) SB.audio.startChant(); }
    emitHud();
    S.rafId = requestAnimationFrame(frame);
  }

  function resize() {
    if (!S) return;
    var cw = S.canvas.clientWidth;
    var ch = S.canvas.clientHeight;
    if (!cw || !ch) { /* screen not laid out yet — retry next frame */
      cw = window.innerWidth || 360;
      ch = window.innerHeight || 640;
      requestAnimationFrame(function () { if (S) resize(); });
    }
    S.dpr = Math.min(window.devicePixelRatio || 1, 2);
    S.canvas.width = Math.round(cw * S.dpr);
    S.canvas.height = Math.round(ch * S.dpr);
    S.W = cw;
    S.H = ch;
    S.ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    S.playerX = clamp(S.playerX, boundMin(), boundMax());
    S.targetX = clamp(S.targetX, boundMin(), boundMax());
  }

  function playerH() { return S.H * 0.27; }
  function playerHalfW() { return playerH() * 0.30; }
  function boundMin() { return playerHalfW() + 34; }
  function boundMax() { return Math.max(boundMin(), S.W - playerHalfW() - 34); }
  function hudSafeY() { return Math.min(148, S.H * 0.20); }
  function groundY() { return S.H * 0.965; }
  function itemScale() { return clamp(S.W / 400, 0.75, 1.35); }

  /* ---------------- public controls ---------------- */
  function stop() {
    if (!S) return;
    if (S.rafId) cancelAnimationFrame(S.rafId);
    if (S.onResize) window.removeEventListener('resize', S.onResize);
    if (S.onVisibility) document.removeEventListener('visibilitychange', S.onVisibility);
    if (S.onPageHide) window.removeEventListener('pagehide', S.onPageHide);
    S.running = false;
    S = null;
    if (SB.audio && SB.audio.stopChant) SB.audio.stopChant();
  }

  function pause() {
    if (S && !S.ended) {
      S.paused = true;
      if (SB.audio && SB.audio.pauseChant) SB.audio.pauseChant();
    }
  }

  function resume() {
    if (S && !S.ended) {
      S.paused = false;
      S.lastTs = 0; /* avoid a dt jump after pausing */
      if (SB.audio && SB.audio.resumeChant) SB.audio.resumeChant();
    }
  }

  function setMove(dir) {
    if (S) S.moveDir = clamp(Math.sign(dir || 0), -1, 1);
  }

  function dragTo(clientX) {
    if (!S) return;
    var rect = S.canvas.getBoundingClientRect();
    if (!rect.width) return;
    var x = (clientX - rect.left) * (S.W / rect.width);
    S.targetX = clamp(x, boundMin(), boundMax());
  }

  function isRunning() {
    return !!(S && S.running && !S.ended);
  }

  function isPaused() {
    return !!(S && S.paused);
  }

  /* Live best-score tracking: Home "Best" must reflect the current run
     even if the player reloads/closes mid-game, not only at game over.
     Updates state.bestScore/bestByMode in memory the moment the score
     passes them; persists at most every 2s (the periodic save also
     carries it), or immediately when forced (hide/pagehide/finish). */
  function updateLiveBest(force) {
    if (!S || !S.state) return false;
    var st = S.state;
    var score = Math.max(0, Math.floor(S.score) || 0);
    var changed = false;
    if (score > (Number(st.bestScore) || 0)) { st.bestScore = score; changed = true; }
    if (!st.bestByMode || typeof st.bestByMode !== 'object') st.bestByMode = {};
    if (score > (Number(st.bestByMode[S.mode]) || 0)) {
      st.bestByMode[S.mode] = score; changed = true;
    }
    var now = Date.now();
    if (changed && (force || now - S.lastBestSaveAt >= 2000)) {
      S.lastBestSaveAt = now;
      if (SB.storage) SB.storage.save(st);
    }
    return changed;
  }

  /* Reload/close/tab-switch mid-game: lock in the best score + save. */
  function finalizeBest() {
    if (!S || !S.state) return;
    updateLiveBest(true);
    if (SB.storage) SB.storage.save(S.state);
  }

  /* ---------------- spawning ---------------- */
  function pickItemDef() {
    var table = SB.config.items;
    var lucky = S.timers.lucky > 0;
    var taxMul = S.modeCfg.taxMul;
    if (S.mode === 'survival') taxMul *= 1 + S.elapsed / 45; /* escalating tax */
    var total = 0;
    var weights = table.map(function (def) {
      var w = def.weight;
      if (def.kind === 'tax') w *= taxMul;
      if (def.kind === 'gold' || def.kind === 'rare') w *= S.modeCfg.goldMul;
      if (lucky && def.kind === 'rare') w *= 3;
      if (lucky && def.kind === 'gold') w *= 2;
      total += w;
      return w;
    });
    var roll = Math.random() * total;
    for (var i = 0; i < table.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return table[i];
    }
    return table[0];
  }

  function spawnItem(def, powerupName) {
    if (S.items.length >= MAX_ITEMS) return;
    if (def.kind === 'tax') {
      if (S.taxWarnT <= 0 && SB.audio) SB.audio.play('taxwarn');
      S.taxWarnT = 1.6; /* Tax Man peeks in */
    }
    var size = def.size * itemScale();
    S.items.push({
      def: def,
      powerup: powerupName || null,
      x: randRange(boundMin(), boundMax()),
      y: hudSafeY() - size * 0.4,
      age: 0,
      size: size,
      speedMul: def.speedMul,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: randRange(6, 20),
      rot: randRange(-0.25, 0.25),
      vr: randRange(-0.9, 0.9)
    });
  }

  function spawnPowerup() {
    var names = Object.keys(SB.config.powerups);
    var name = names[Math.floor(Math.random() * names.length)];
    var p = SB.config.powerups[name];
    spawnItem({
      type: 'powerup', label: p.label, value: 0, weight: 0,
      speedMul: 0.95, size: 52, kind: 'powerup', powerup: name,
      icon: p.icon
    }, name);
  }

  /* ---------------- main loop ---------------- */
  function frame(ts) {
    if (!S || !S.running) return;
    S.rafId = requestAnimationFrame(frame);
    if (!S.lastTs) S.lastTs = ts;
    var dt = clamp((ts - S.lastTs) / 1000, 0, 0.05); /* dt clamped */
    S.lastTs = ts;

    if (!S.paused && !S.ended) {
      S.animT += dt;
      if (!S.levelUpPause && !S.revivePause) {
        update(dt);
      } else {
        updateFx(dt); /* particles/floaters keep celebrating */
      }
    }
    draw();
    if (!S.paused && !S.ended) emitHud();
  }

  function update(dt) {
    S.elapsed += dt;

    /* Countdown modes */
    if (S.timeLeft !== null) {
      S.timeLeft -= dt;
      if (S.timeLeft <= 0) {
        S.timeLeft = 0;
        endGame(true);
        return;
      }
    }

    /* Powerup timers */
    Object.keys(S.timers).forEach(function (name) {
      S.timers[name] -= dt;
      if (S.timers[name] <= 0) delete S.timers[name];
    });
    if (S.moodTimer > 0) {
      S.moodTimer -= dt;
      if (S.moodTimer <= 0) S.mood = 'idle';
    }
    if (S.redFlash > 0) S.redFlash = Math.max(0, S.redFlash - dt * 2.2);
    if (S.goldFlash > 0) S.goldFlash = Math.max(0, S.goldFlash - dt * 2.6);
    if (S.taxWarnT > 0) S.taxWarnT = Math.max(0, S.taxWarnT - dt);
    if (S.catchSquashT > 0) S.catchSquashT = Math.max(0, S.catchSquashT - dt);
    if (S.comboTimer > 0) {
      S.comboTimer -= dt;
      if (S.comboTimer <= 0) S.combo = 0;
    }

    /* Movement: buttons/keys move the target, drag sets it directly. */
    if (S.moveDir !== 0) {
      S.targetX = clamp(S.targetX + S.moveDir * S.W * 0.95 * dt,
        boundMin(), boundMax());
    }
    S.prevX = S.playerX;
    var k = 1 - Math.exp(-14 * dt); /* smooth lerp, framerate independent */
    S.playerX += (S.targetX - S.playerX) * k;
    var vel = dt > 0 ? (S.playerX - S.prevX) / dt : 0;
    var targetLean = clamp(vel / (S.W * 0.85), -1, 1);
    S.lean += (targetLean - S.lean) * Math.min(1, dt * 10);

    /* Spawning */
    S.spawnTimer -= dt;
    if (S.spawnTimer <= 0) {
      spawnItem(pickItemDef());
      var level = S.state.level || 1;
      var interval = 0.95 - Math.min(0.34, level * 0.022 + S.elapsed * 0.0022);
      interval /= S.modeCfg.spawnMul;
      S.spawnTimer = Math.max(0.42, interval) * randRange(0.75, 1.25);
    }
    S.powerupTimer -= dt;
    if (S.powerupTimer <= 0) {
      spawnPowerup();
      S.powerupTimer = randRange(12, 18);
    }

    updateItems(dt);
    updateFx(dt);

    /* Periodic save (every 2s) */
    S.saveTimer += dt;
    if (S.saveTimer >= 2) {
      S.saveTimer = 0;
      updateLiveBest(false);
      if (SB.storage) SB.storage.save(S.state);
    }
  }

  function fallSpeed(item) {
    var level = S.state.level || 1;
    var speed = S.H * 0.30 * item.speedMul * S.modeCfg.speedMul;
    speed *= 1 + Math.min(0.65, level * 0.035 + S.elapsed * 0.004);
    if (S.timers.slow > 0) speed *= 0.45; /* slow motion */
    return speed;
  }

  function updateItems(dt) {
    var ph = playerH();
    var gy = groundY();
    var catchBox = {
      left: S.playerX - ph * 0.29,
      right: S.playerX + ph * 0.29,
      top: gy - ph * 0.98,
      bottom: gy - ph * 0.30
    };
    var magnetRangeY = S.H * 0.45;

    for (var i = S.items.length - 1; i >= 0; i--) {
      var item = S.items[i];
      item.age = (item.age || 0) + dt;
      item.y += fallSpeed(item) * dt;
      item.rot += item.vr * dt;
      item.swayPhase += dt * 2.4;

      /* Magnets pull items toward Sheru */
      var attracted =
        (S.timers.magnet > 0 && item.def.kind === 'money') ||
        (S.timers.goldmagnet > 0 && (item.def.kind === 'gold' || item.def.kind === 'rare'));
      if (attracted) {
        var dy = catchBox.top - item.y;
        if (dy > 0 && dy < magnetRangeY && Math.abs(item.x - S.playerX) < S.W * 0.48) {
          var pull = clamp(1 - dy / magnetRangeY, 0.15, 1);
          item.x += (S.playerX - item.x) * Math.min(1, dt * 7 * pull);
          item.y += S.H * 0.22 * pull * dt;
        }
      }

      var drawX = item.x + Math.sin(item.swayPhase) * item.swayAmp * 0.35;
      var half = item.size * 0.42;
      var caught =
        drawX + half > catchBox.left && drawX - half < catchBox.right &&
        item.y + half > catchBox.top && item.y - half < catchBox.bottom;

      if (caught) {
        S.items.splice(i, 1);
        onCatch(item, drawX);
        if (!S || S.ended || S.revivePause) return; /* ended / revive offer inside onCatch */
        continue;
      }
      if (item.y - item.size > gy + S.H * 0.04) {
        S.items.splice(i, 1);
        if (item.def.kind !== 'tax') { spawnDust(item.x, gy); S.combo = 0; }
      }
    }
  }

  /* ---------------- catching ---------------- */
  function onCatch(item, drawX) {
    var def = item.def;
    var catchY = groundY() - playerH() * 0.72;

    if (def.kind === 'powerup') {
      activatePowerup(item.powerup, drawX, catchY);
      return;
    }
    if (def.kind === 'tax') {
      onTaxCatch(def, drawX, catchY);
      return;
    }

    /* Money / gold / rare */
    var value = def.value;
    if (def.type === 'mystery') value = 100 + Math.floor(Math.random() * 1401); /* 100–1500 */
    var gained = value * (S.timers.double > 0 ? 2 : 1);

    S.score += gained;
    updateLiveBest(false);
    S.coinsCollected += gained;
    S.itemsCollected++;
    if (def.kind === 'money') S.banknotes++;
    if (def.type === 'goldcoin') S.goldCoins++;
    if (def.type === 'diamond') S.diamonds++;

    var st = S.state;
    st.coins = Math.max(0, (st.coins || 0) + gained);
    st.lifetimeCoins = Math.max(0, (st.lifetimeCoins || 0) + gained);
    if (st.stats) {
      st.stats.itemsCollected = (st.stats.itemsCollected || 0) + 1;
      st.stats.totalEarned = (st.stats.totalEarned || 0) + gained;
      if (def.kind === 'money') st.stats.banknotes = (st.stats.banknotes || 0) + 1;
      if (def.type === 'goldcoin') st.stats.goldCoins = (st.stats.goldCoins || 0) + 1;
      if (def.type === 'diamond') st.stats.diamonds = (st.stats.diamonds || 0) + 1;
    }

    S.mood = 'happy';
    S.moodTimer = 0.65;
    S.catchSquashT = 0.28;
    if (def.kind === 'rare' || gained >= 500) buzz(45);
    if (def.type === 'diamond' || def.type === 'chest') S.goldFlash = 0.35;
    addFloater(drawX, catchY, '+' + gained, def.kind === 'rare' ? '#ffd94d' : '#7dff8a',
      def.kind === 'rare' ? 30 : 22);
    burst(drawX, catchY,
      def.kind === 'rare' ? ['#ffd94d', '#ffffff', '#8ad8ff'] :
      def.kind === 'gold' ? ['#ffd94d', '#ffb83d', '#fff3b0'] :
                            ['#7dff8a', '#c8ffd0', '#ffd94d'],
      def.kind === 'rare' ? 26 : 14);

    S.combo = Math.min(12, S.combo + 1);
    S.comboTimer = 2.5;
    if (SB.audio) {
      var sfxName =
        def.type === 'diamond' ? 'diamond' :
        def.type === 'chest' ? 'chest' :
        def.type === 'mystery' ? 'mystery' :
        def.type === 'goldbar' ? 'goldbar' :
        def.type === 'goldcoin' ? 'coin' :
        def.kind === 'money' ? 'banknote' : 'coin';
      SB.audio.play(sfxName, { combo: S.combo });
    }

    checkLevelUp();
  }

  function onTaxCatch(def, drawX, catchY) {
    var amount = def.value;
    S.itemsCollected++;

    if (S.shield) {
      S.shield = false;
      S.mood = 'happy';
      S.moodTimer = 0.6;
      addFloater(drawX, catchY, '🛡️ BLOCKED!', '#8ad8ff', 24);
      burst(drawX, catchY, ['#8ad8ff', '#ffffff', '#5ab8e8'], 18);
      if (SB.audio) SB.audio.play('shield');
      if (S.callbacks.onTax) safeCall(S.callbacks.onTax, amount, true);
      return;
    }

    S.score = Math.max(0, S.score - amount);
    S.taxPenalty += amount;
    S.taxHits++;
    var st = S.state;
    st.coins = Math.max(0, (st.coins || 0) - amount);
    if (st.stats) st.stats.taxHits = (st.stats.taxHits || 0) + 1;

    S.mood = 'sad';
    S.moodTimer = 0.85;
    S.redFlash = 0.55;
    buzz([70, 40, 70]);
    addFloater(drawX, catchY, '-$' + amount + ' TAX!', '#ff6b6b', 26);
    burst(drawX, catchY, ['#ff6b6b', '#c81e3a', '#ffb36b'], 16);
    S.combo = 0;
    if (SB.audio) SB.audio.play('tax');
    if (S.callbacks.onTax) safeCall(S.callbacks.onTax, amount, false);

    if (S.hearts !== null) {
      S.hearts--;
      emitHud();
      if (S.hearts <= 0) offerRevive();
    }
  }

  /* Death by Tax Man: one rewarded-ad revive per game. The engine
     freezes (revivePause) and hands accept/decline to the UI; stats and
     game-over are only finalized on decline (or if no offer is wired).
     Timed modes ending on the clock never pass through here. */
  function offerRevive() {
    if (!S || S.ended) return;
    if (S.reviveUsed || !S.callbacks.onReviveOffer) { endGame(false); return; }
    S.revivePause = true;
    if (SB.audio && SB.audio.pauseChant) SB.audio.pauseChant();
    var settled = false;
    var accept = function () {
      if (settled || !S || S.ended) return false;
      settled = true;
      S.reviveUsed = true;
      S.revivePause = false;
      S.hearts = 1;
      S.items = []; /* clear the screen so Sheru is not instantly re-hit */
      S.mood = 'happy';
      S.moodTimer = 0.9;
      S.lastTs = 0;
      burst(S.playerX, groundY() - playerH() * 0.8,
        ['#ff8ab0', '#ffd94d', '#ffffff'], 34);
      if (SB.audio) {
        SB.audio.play('revive');
        if (SB.audio.resumeChant) SB.audio.resumeChant();
      }
      emitHud();
      return true;
    };
    var decline = function () {
      if (settled || !S || S.ended) return;
      settled = true;
      S.revivePause = false;
      endGame(false);
    };
    safeCall(S.callbacks.onReviveOffer, accept, decline);
    /* If the UI never settles the offer, the game stays frozen behind
       its overlay — the UI always wires both buttons. */
  }

  function activatePowerup(name, x, y) {
    var p = SB.config.powerups[name];
    if (!p) return;
    S.itemsCollected++;
    if (name === 'shield') S.shield = true;
    else S.timers[name] = p.duration;
    S.mood = 'happy';
    S.moodTimer = 0.7;
    addFloater(x, y, p.icon + ' ' + p.label + '!', '#c8a8ff', 24);
    burst(x, y, ['#c8a8ff', '#ffffff', '#ffd94d'], 22);
    if (SB.audio) SB.audio.play('powerup');
    if (S.callbacks.onPowerup) safeCall(S.callbacks.onPowerup, name, p.label);
    emitHud();
  }

  function checkLevelUp() {
    var st = S.state;
    var newLevel = SB.config.levelForLifetime(st.lifetimeCoins || 0);
    if (newLevel <= (st.level || 1)) return;

    /* Sum rewards if a big catch jumps more than one level. */
    var reward = 0;
    for (var lvl = (st.level || 1) + 1; lvl <= newLevel; lvl++) {
      reward += SB.config.levelByNumber(lvl).reward || 0;
      if (!Array.isArray(st.unlockedOutfits)) st.unlockedOutfits = [1];
      if (st.unlockedOutfits.indexOf(lvl) === -1) st.unlockedOutfits.push(lvl);
    }
    st.level = newLevel;
    st.selectedOutfit = newLevel; /* auto-equip new outfit on level-up */
    st.coins = Math.max(0, (st.coins || 0) + reward); /* reward coins (not lifetime) */

    S.mood = 'celebrate';
    S.moodTimer = 999; /* until resume */
    S.levelUpPause = true;
    burst(S.playerX, groundY() - playerH() * 0.8,
      ['#ffd94d', '#ff8ab0', '#8ad8ff', '#a8ffb0', '#ffffff'], 60);
    if (SB.audio) {
      SB.audio.play('levelup');
      if (SB.audio.pauseChant) SB.audio.pauseChant();
      if (SB.audio.chantOnLevelUp) SB.audio.chantOnLevelUp();
    }
    if (SB.storage) SB.storage.save(st);
    emitHud();

    var resumed = false;
    var resumeFn = function () {
      if (resumed || !S) return;
      resumed = true;
      S.levelUpPause = false;
      S.mood = 'idle';
      S.moodTimer = 0;
      S.lastTs = 0;
      if (SB.audio && SB.audio.resumeChant) SB.audio.resumeChant();
    };
    if (S.callbacks.onLevelUp) {
      safeCall(S.callbacks.onLevelUp, newLevel, reward, resumeFn);
    } else {
      resumeFn();
    }
  }

  function endGame(completed, abandoned) {
    if (!S || S.ended) return;
    S.ended = true;
    S.revivePause = false;
    S.running = false;
    if (S.rafId) cancelAnimationFrame(S.rafId);
    if (S.onResize) window.removeEventListener('resize', S.onResize);
    if (S.onVisibility) document.removeEventListener('visibilitychange', S.onVisibility);
    if (S.onPageHide) window.removeEventListener('pagehide', S.onPageHide);

    var st = S.state;
    /* NOTE: stats.gamesPlayed is incremented by the UI in onGameOver;
       the engine owns noTaxGames so it is counted exactly once here. */
    if (st.stats && S.taxHits === 0) {
      st.stats.noTaxGames = (st.stats.noTaxGames || 0) + 1;
    }
    updateLiveBest(true);
    if (SB.storage) SB.storage.save(st);
    if (SB.audio) {
      if (SB.audio.stopChant) SB.audio.stopChant();
      if (!abandoned) SB.audio.play(completed ? 'victory' : 'gameover');
    }

    var result = {
      sessionId: S.sessionId,
      mode: S.mode,
      score: S.score,
      coinsCollected: S.coinsCollected,
      taxPenalty: S.taxPenalty,
      itemsCollected: S.itemsCollected,
      banknotes: S.banknotes,
      goldCoins: S.goldCoins,
      diamonds: S.diamonds,
      taxHits: S.taxHits,
      durationSec: Math.round(S.elapsed),
      startedAt: S.startedAt,
      endedAt: nowIso(),
      abandoned: !!abandoned
    };
    var cb = S.callbacks.onGameOver;
    emitHud();
    if (cb) safeCall(cb, result);
  }

  function safeCall(fn) {
    var args = Array.prototype.slice.call(arguments, 1);
    try { fn.apply(null, args); } catch (e) { /* UI callbacks must not crash engine */ }
  }

  /* ---------------- HUD ---------------- */
  function emitHud() {
    if (!S || !S.callbacks.onHud) return;
    var st = S.state;
    var lifetime = st.lifetimeCoins || 0;
    var cur = SB.config.levelByNumber(st.level || 1);
    var next = SB.config.nextLevel(lifetime);
    var progress = 1;
    if (next) {
      progress = clamp((lifetime - cur.threshold) / (next.threshold - cur.threshold), 0, 1);
    }
    var powerups = [];
    if (S.shield) {
      var sp = SB.config.powerups.shield;
      powerups.push({ name: 'shield', label: sp.label, icon: sp.icon, secondsLeft: null });
    }
    Object.keys(S.timers).forEach(function (name) {
      var p = SB.config.powerups[name];
      if (p) powerups.push({
        name: name, label: p.label, icon: p.icon,
        secondsLeft: Math.max(0, Math.ceil(S.timers[name]))
      });
    });
    safeCall(S.callbacks.onHud, {
      score: S.score,
      coins: st.coins || 0,
      level: st.level || 1,
      progress01: progress,
      nextThreshold: next ? next.threshold : null,
      hearts: S.hearts,
      timeLeft: S.timeLeft === null ? null : Math.max(0, Math.ceil(S.timeLeft)),
      elapsed: S.elapsed,
      powerups: powerups,
      mode: S.mode
    });
  }

  /* ---------------- particles & floaters ---------------- */
  function burst(x, y, colors, count) {
    count = Math.max(2, Math.round(count * particleScale()));
    for (var i = 0; i < count && S.particles.length < MAX_PARTICLES; i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = randRange(40, 230);
      S.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 90,
        life: randRange(0.45, 0.95),
        maxLife: 0.95,
        size: randRange(2.5, 6),
        color: colors[i % colors.length],
        gravity: 420
      });
    }
  }

  function spawnDust(x, y) {
    for (var i = 0; i < 5 && S.particles.length < MAX_PARTICLES; i++) {
      S.particles.push({
        x: x + randRange(-14, 14), y: y,
        vx: randRange(-35, 35), vy: randRange(-45, -12),
        life: randRange(0.3, 0.6), maxLife: 0.6,
        size: randRange(3, 7), color: 'rgba(200,190,170,0.8)', gravity: -60
      });
    }
  }

  function addFloater(x, y, text, color, size) {
    if (S.floaters.length > 14) S.floaters.shift();
    S.floaters.push({ x: x, y: y, text: text, color: color, size: size * itemScale(), life: 1.05 });
  }

  function updateFx(dt) {
    for (var i = S.particles.length - 1; i >= 0; i--) {
      var p = S.particles[i];
      p.life -= dt;
      if (p.life <= 0) { S.particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (var j = S.floaters.length - 1; j >= 0; j--) {
      var f = S.floaters[j];
      f.life -= dt;
      f.y -= 62 * dt;
      if (f.life <= 0) S.floaters.splice(j, 1);
    }
  }

  /* ---------------- drawing ---------------- */
  function draw() {
    var ctx = S.ctx;
    var st = S.state;
    var bgImg = SB.assets ? SB.assets.img('game-bg') : null;
    if (bgImg) {
      var bs = Math.max(S.W / bgImg.naturalWidth, S.H / bgImg.naturalHeight);
      var bw = bgImg.naturalWidth * bs, bh = bgImg.naturalHeight * bs;
      ctx.drawImage(bgImg, (S.W - bw) / 2, (S.H - bh) / 2, bw, bh);
    } else {
      var sky = ctx.createLinearGradient(0, 0, 0, S.H);
      sky.addColorStop(0, '#4FA8E8'); sky.addColorStop(0.55, '#9FD4F2');
      sky.addColorStop(0.78, '#CDE9C8'); sky.addColorStop(1, '#5E6B7A');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, S.W, S.H);
      if (SB.character) SB.character.drawBackground(ctx, S.W, S.H, st.level || 1, S.animT);
    }

    /* Tax Man: stands at the side in Survival, peeks in when tax spawns */
    var taxImg = SB.assets ? SB.assets.img('taxman') : null;
    var taxShow = S.mode === 'survival' ? 1 : Math.min(1, S.taxWarnT / 0.5);
    if (taxImg && taxShow > 0) {
      var th = playerH() * 0.92, tw = th * taxImg.naturalWidth / taxImg.naturalHeight;
      var slide = (1 - taxShow) * tw * 0.9;
      ctx.save();
      ctx.globalAlpha = 0.96;
      ctx.beginPath();
      ctx.ellipse(tw * 0.42 - slide, groundY() - 4, tw * 0.34, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
      ctx.drawImage(taxImg, -tw * 0.08 - slide, groundY() - th, tw, th);
      ctx.restore();
    }

    S.items.forEach(function (item) { drawItem(ctx, item); });

    var outfit = st.selectedOutfit || st.level || 1;
    var spr = SB.assets ? SB.assets.sheru(outfit) : null;
    if (spr) {
      var ph = playerH() * 1.04;
      var pw = ph * spr.naturalWidth / spr.naturalHeight;
      var bob = Math.sin(S.animT * 3.2) * ph * 0.012;
      var squash = S.catchSquashT > 0 ? Math.sin((0.28 - S.catchSquashT) / 0.28 * Math.PI) : 0;
      var shake = S.mood === 'sad' ? Math.sin(S.animT * 42) * 3 : 0;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(S.playerX, groundY() - 3, pw * 0.36, 10, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fill();
      ctx.translate(S.playerX + shake, groundY() + bob);
      ctx.rotate(S.lean * 0.10);
      ctx.scale(1 + squash * 0.10, 1 - squash * 0.10);
      if (S.shield) {
        ctx.beginPath();
        ctx.arc(0, -ph * 0.52, ph * 0.56, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(120,200,255,0.16)'; ctx.fill();
        ctx.strokeStyle = 'rgba(140,220,255,0.85)'; ctx.lineWidth = 3; ctx.stroke();
      }
      /* Bright Sheru: soft gold glow + brightness lift so fur/face
         reads light golden-white, never a dark silhouette. */
      var glow = ctx.createRadialGradient(0, -ph * 0.55, ph * 0.08, 0, -ph * 0.55, ph * 0.62);
      glow.addColorStop(0, 'rgba(255,236,180,0.42)');
      glow.addColorStop(1, 'rgba(255,236,180,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(0, -ph * 0.55, pw * 0.72, ph * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      try { ctx.filter = 'brightness(1.14) saturate(1.06)'; } catch (e) { /* older WebView */ }
      ctx.drawImage(spr, -pw / 2, -ph, pw, ph);
      try { ctx.filter = 'none'; } catch (e) { /* ignore */ }
      ctx.restore();
    } else if (SB.character) {
      SB.character.draw(ctx, S.playerX, groundY(), playerH(), outfit, {
        t: S.animT,
        lean: S.lean,
        mood: S.levelUpPause ? 'celebrate' : S.mood,
        moving: Math.abs(S.lean) > 0.12,
        shield: S.shield
      });
    }

    /* Particles */
    S.particles.forEach(function (p) {
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    /* Floating +N / -N text */
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    S.floaters.forEach(function (f) {
      ctx.globalAlpha = clamp(f.life / 0.7, 0, 1);
      ctx.font = '900 ' + Math.round(f.size) + 'px "Segoe UI", system-ui, sans-serif';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(30,20,8,0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    });
    ctx.globalAlpha = 1;

    /* Gold flash on diamond / chest */
    if (S.goldFlash > 0) {
      var gg = ctx.createRadialGradient(S.W/2, S.H*0.55, 10, S.W/2, S.H*0.55, S.H*0.75);
      gg.addColorStop(0, 'rgba(255,225,120,' + (S.goldFlash * 0.55).toFixed(3) + ')');
      gg.addColorStop(1, 'rgba(255,190,0,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(0, 0, S.W, S.H);
    }
    /* Red flash on tax hit */
    if (S.redFlash > 0) {
      ctx.fillStyle = 'rgba(220,30,40,' + (S.redFlash * 0.45).toFixed(3) + ')';
      ctx.fillRect(0, 0, S.W, S.H);
    }
  }

  function rrect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  var ITEM_SPRITE = {
    bill1: 'item-banknote', bill5: 'item-banknote', bill10: 'item-banknote',
    bill50: 'item-banknote', bill100: 'item-banknote',
    goldcoin: 'item-coin', goldbar: 'item-goldbar', diamond: 'item-diamond',
    chest: 'item-chest', mystery: 'item-mystery',
    tax50: 'item-tax', tax100: 'item-tax', tax250: 'item-tax', tax500: 'item-taxbomb'
  };
  var PU_SPRITE = { magnet: 'pu-magnet', goldmagnet: 'pu-magnet', shield: 'pu-shield',
    double: 'pu-double', slow: 'pu-slow', lucky: 'pu-lucky' };
  function drawItemSprite(ctx, item, s) {
    if (!SB.assets) return false;
    var name = item.def.type === 'powerup'
      ? PU_SPRITE[item.powerup || item.def.powerup] : ITEM_SPRITE[item.def.type];
    if (!name) return false;
    var img = SB.assets.img(name);
    if (!img) return false;
    var w = s * 1.55;
    var h = w * img.naturalHeight / img.naturalWidth;
    ctx.save();
    ctx.rotate(Math.sin(S.animT * 2.4 + item.swayPhase) * 0.10);
    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 8; ctx.shadowOffsetY = 5;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
    ctx.restore();
    /* value label pill */
    var label = null;
    if (item.def.kind === 'money') label = item.def.label;
    else if (item.def.kind === 'tax') label = '-$' + item.def.value;
    if (label) {
      ctx.save();
      ctx.font = '900 ' + Math.round(s * 0.34) + 'px "Segoe UI", system-ui, sans-serif';
      var tw = ctx.measureText(label).width + 14;
      var ly = h / 2 - s * 0.10;
      rrect(ctx, -tw / 2, ly - s * 0.21, tw, s * 0.42, s * 0.21);
      ctx.fillStyle = item.def.kind === 'tax' ? 'rgba(200,30,45,0.95)' : 'rgba(16,90,40,0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, ly + 1);
      ctx.restore();
    }
    return true;
  }

  function drawItem(ctx, item) {
    var x = item.x + Math.sin(item.swayPhase) * item.swayAmp * 0.35;
    var y = item.y;
    var s = item.size;
    ctx.save();
    ctx.translate(x, y);
    if (item.age != null && item.age < 0.22) {
      var fadeK = Math.max(0, item.age / 0.22);
      ctx.globalAlpha = fadeK;
      ctx.scale(0.7 + 0.3 * fadeK, 0.7 + 0.3 * fadeK);
    }

    /* Glow behind every item so it pops against the street */
    {
      var pulse = (item.def.kind === 'rare' || item.def.kind === 'powerup')
        ? 0.34 + Math.sin(S.animT * 6 + item.swayPhase) * 0.12 : 0.22;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = item.def.kind === 'powerup'
        ? 'rgba(190,140,255,' + pulse.toFixed(2) + ')'
        : item.def.kind === 'tax'
          ? 'rgba(255,70,70,' + pulse.toFixed(2) + ')'
          : 'rgba(255,225,120,' + pulse.toFixed(2) + ')';
      ctx.fill();
    }

    if (drawItemSprite(ctx, item, s)) { ctx.restore(); return; }
    switch (item.def.type) {
      case 'bill1': case 'bill5': case 'bill10': case 'bill50': case 'bill100':
        drawBanknote(ctx, item, s);
        break;
      case 'goldcoin': drawGoldCoin(ctx, s); break;
      case 'goldbar': drawGoldBar(ctx, s); break;
      case 'diamond': drawDiamond(ctx, s); break;
      case 'chest': drawChest(ctx, s); break;
      case 'mystery': drawMysteryBag(ctx, s); break;
      case 'tax50': case 'tax100': case 'tax250': case 'tax500':
        drawTax(ctx, item, s);
        break;
      case 'powerup': drawPowerupOrb(ctx, item, s); break;
      default: drawGoldCoin(ctx, s);
    }
    ctx.restore();
  }

  function drawBanknote(ctx, item, s) {
    ctx.rotate(item.rot * 0.7);
    var w = s * 1.28, h = s * 0.66;
    var denom = item.def.label;
    var rich = item.def.value >= 50;
    rrect(ctx, -w / 2, -h / 2, w, h, s * 0.09);
    var g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, rich ? '#b8e6a0' : '#a8dba8');
    g.addColorStop(0.5, rich ? '#7ec850' : '#5cb85c');
    g.addColorStop(1, rich ? '#4a9a2e' : '#3d8a3d');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#2e6b2e';
    ctx.lineWidth = 2;
    ctx.stroke();
    rrect(ctx, -w / 2 + 4, -h / 2 + 4, w - 8, h - 8, s * 0.06);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    /* Center seal */
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.20, s * 0.17, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,246,200,0.9)';
    ctx.fill();
    ctx.strokeStyle = '#2e6b2e';
    ctx.stroke();
    ctx.fillStyle = '#1e5a1e';
    ctx.font = '900 ' + Math.round(s * 0.30) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 1);
    ctx.font = '900 ' + Math.round(s * 0.24) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#145214';
    ctx.fillText(denom, -w * 0.33, -h * 0.22);
    ctx.fillText(denom, w * 0.33, h * 0.24);
    if (rich) { /* gold band on big bills */
      ctx.fillStyle = 'rgba(255,215,80,0.85)';
      ctx.fillRect(-w * 0.08, -h / 2, w * 0.05, h);
    }
  }

  function drawGoldCoin(ctx, s) {
    var squish = 0.72 + Math.abs(Math.sin(S.animT * 5)) * 0.28; /* spin */
    ctx.scale(squish, 1);
    var r = s * 0.46;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    var g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#fff3b0');
    g.addColorStop(0.55, '#ffd94d');
    g.addColorStop(1, '#c9920e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#a87908';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(168,121,8,0.8)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#8a6508';
    ctx.font = '900 ' + Math.round(s * 0.52) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, 1);
    ctx.beginPath();
    ctx.ellipse(-r * 0.38, -r * 0.45, r * 0.28, r * 0.14, -0.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fill();
  }

  function drawGoldBar(ctx, s) {
    ctx.rotate(item0Rot(s));
    var w = s * 1.15, h = s * 0.58;
    /* Trapezoid ingot */
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h / 2);
    ctx.lineTo(w * 0.34, -h / 2);
    ctx.lineTo(w / 2, h / 2);
    ctx.lineTo(-w / 2, h / 2);
    ctx.closePath();
    var g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, '#ffe98a');
    g.addColorStop(0.5, '#e8b81e');
    g.addColorStop(1, '#a87908');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#8a6508';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h / 2);
    ctx.lineTo(w * 0.34, -h / 2);
    ctx.lineTo(w * 0.40, -h * 0.08);
    ctx.lineTo(-w * 0.40, -h * 0.08);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,246,190,0.85)';
    ctx.fill();
    ctx.fillStyle = '#7a5206';
    ctx.font = '900 ' + Math.round(s * 0.26) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOLD', 0, h * 0.20);
    ctx.beginPath();
    ctx.ellipse(-w * 0.22, -h * 0.30, w * 0.16, h * 0.10, -0.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fill();
  }
  function item0Rot() { return Math.sin(S.animT * 2.2) * 0.10; }

  function drawDiamond(ctx, s) {
    ctx.rotate(Math.sin(S.animT * 3) * 0.14);
    var w = s * 0.95, h = s * 0.95;
    /* Crown facets */
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h * 0.18);
    ctx.lineTo(-w * 0.28, -h / 2);
    ctx.lineTo(w * 0.28, -h / 2);
    ctx.lineTo(w / 2, -h * 0.18);
    ctx.closePath();
    var g1 = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    g1.addColorStop(0, '#8ad8ff');
    g1.addColorStop(0.5, '#e6f7ff');
    g1.addColorStop(1, '#5ab8e8');
    ctx.fillStyle = g1;
    ctx.fill();
    /* Pavilion */
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h * 0.18);
    ctx.lineTo(w / 2, -h * 0.18);
    ctx.lineTo(0, h / 2);
    ctx.closePath();
    var g2 = ctx.createLinearGradient(0, -h * 0.18, 0, h / 2);
    g2.addColorStop(0, '#bfe9ff');
    g2.addColorStop(1, '#2e8ac8');
    ctx.fillStyle = g2;
    ctx.fill();
    /* Facet lines */
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h * 0.18); ctx.lineTo(w / 2, -h * 0.18);
    ctx.moveTo(-w * 0.28, -h / 2); ctx.lineTo(-w * 0.18, -h * 0.18); ctx.lineTo(0, h / 2);
    ctx.moveTo(w * 0.28, -h / 2); ctx.lineTo(w * 0.18, -h * 0.18); ctx.lineTo(0, h / 2);
    ctx.moveTo(0, -h / 2); ctx.lineTo(0, -h * 0.18);
    ctx.stroke();
    ctx.strokeStyle = '#2e7ab8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.28, -h / 2);
    ctx.lineTo(w * 0.28, -h / 2);
    ctx.lineTo(w / 2, -h * 0.18);
    ctx.lineTo(0, h / 2);
    ctx.lineTo(-w / 2, -h * 0.18);
    ctx.closePath();
    ctx.stroke();
    /* Sparkle */
    var tw = 0.5 + Math.abs(Math.sin(S.animT * 7)) * 0.5;
    ctx.strokeStyle = 'rgba(255,255,255,' + tw.toFixed(2) + ')';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    var sx = w * 0.30, sy = -h * 0.36, sr = s * 0.16;
    ctx.beginPath();
    ctx.moveTo(sx - sr, sy); ctx.lineTo(sx + sr, sy);
    ctx.moveTo(sx, sy - sr); ctx.lineTo(sx, sy + sr);
    ctx.stroke();
  }

  function drawChest(ctx, s) {
    ctx.rotate(Math.sin(S.animT * 2.6) * 0.07);
    var w = s * 1.18, h = s * 0.88;
    /* Body */
    rrect(ctx, -w / 2, -h * 0.08, w, h * 0.58, s * 0.07);
    var g = ctx.createLinearGradient(0, 0, 0, h / 2);
    g.addColorStop(0, '#a06a34');
    g.addColorStop(1, '#6e4520');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#4a2e14';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    /* Lid */
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h * 0.08);
    ctx.quadraticCurveTo(-w / 2, -h * 0.52, 0, -h * 0.52);
    ctx.quadraticCurveTo(w / 2, -h * 0.52, w / 2, -h * 0.08);
    ctx.closePath();
    var g2 = ctx.createLinearGradient(0, -h * 0.52, 0, -h * 0.08);
    g2.addColorStop(0, '#c08442');
    g2.addColorStop(1, '#8a5a2a');
    ctx.fillStyle = g2;
    ctx.fill();
    ctx.stroke();
    /* Gold bands */
    ctx.fillStyle = '#e8b81e';
    [-0.34, 0.30].forEach(function (u) {
      ctx.fillRect(w * u, -h * 0.44, w * 0.09, h * 0.92);
    });
    ctx.fillRect(-w / 2, -h * 0.13, w, h * 0.09);
    ctx.strokeStyle = '#a87908';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-w / 2, -h * 0.13, w, h * 0.09);
    /* Coins peeking from the lid seam */
    [-0.22, 0.05, 0.26].forEach(function (u, i) {
      ctx.beginPath();
      ctx.arc(w * u, -h * 0.14, s * (0.09 + (i % 2) * 0.02), 0, Math.PI * 2);
      ctx.fillStyle = '#ffd94d';
      ctx.fill();
      ctx.strokeStyle = '#a87908';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    /* Lock */
    rrect(ctx, -s * 0.13, -h * 0.16, s * 0.26, s * 0.30, s * 0.05);
    var lg = ctx.createLinearGradient(0, -h * 0.16, 0, s * 0.14);
    lg.addColorStop(0, '#ffe98a');
    lg.addColorStop(1, '#c9920e');
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.strokeStyle = '#8a6508';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -h * 0.02, s * 0.055, 0, Math.PI * 2);
    ctx.fillStyle = '#4a3206';
    ctx.fill();
    ctx.fillRect(-s * 0.02, -h * 0.02, s * 0.04, s * 0.09);
  }

  function drawMysteryBag(ctx, s) {
    ctx.rotate(Math.sin(S.animT * 3.2) * 0.10);
    /* Sack body */
    ctx.beginPath();
    ctx.moveTo(-s * 0.14, -s * 0.30);
    ctx.quadraticCurveTo(-s * 0.48, -s * 0.05, -s * 0.42, s * 0.26);
    ctx.quadraticCurveTo(-s * 0.36, s * 0.50, 0, s * 0.50);
    ctx.quadraticCurveTo(s * 0.36, s * 0.50, s * 0.42, s * 0.26);
    ctx.quadraticCurveTo(s * 0.48, -s * 0.05, s * 0.14, -s * 0.30);
    ctx.closePath();
    var g = ctx.createRadialGradient(-s * 0.14, -s * 0.05, s * 0.08, 0, s * 0.12, s * 0.58);
    g.addColorStop(0, '#c9a8e8');
    g.addColorStop(0.55, '#8a5ac8');
    g.addColorStop(1, '#5e3496');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#45247a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    /* Tied top */
    ctx.beginPath();
    ctx.moveTo(-s * 0.16, -s * 0.30);
    ctx.quadraticCurveTo(-s * 0.24, -s * 0.52, -s * 0.05, -s * 0.50);
    ctx.quadraticCurveTo(0, -s * 0.40, s * 0.05, -s * 0.50);
    ctx.quadraticCurveTo(s * 0.24, -s * 0.52, s * 0.16, -s * 0.30);
    ctx.closePath();
    ctx.fillStyle = '#7a4ab8';
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#e8b81e';
    ctx.lineWidth = s * 0.07;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.17, -s * 0.29);
    ctx.lineTo(s * 0.17, -s * 0.29);
    ctx.stroke();
    /* ? */
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + Math.round(s * 0.62) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(40,16,80,0.8)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.fillText('?', 0, s * 0.14);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  function drawTax(ctx, item, s) {
    ctx.rotate(item.rot * 0.5);
    var w = s * 1.05, h = s * 1.18;
    /* Red document / envelope */
    rrect(ctx, -w / 2, -h / 2, w, h, s * 0.08);
    var g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, '#ff7a6b');
    g.addColorStop(0.5, '#e83a3a');
    g.addColorStop(1, '#b81e2e');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#7a1020';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    /* Folded corner */
    ctx.beginPath();
    ctx.moveTo(w / 2 - s * 0.22, -h / 2);
    ctx.lineTo(w / 2, -h / 2 + s * 0.22);
    ctx.lineTo(w / 2 - s * 0.22, -h / 2 + s * 0.22);
    ctx.closePath();
    ctx.fillStyle = '#ffd9d2';
    ctx.fill();
    /* Warning triangle */
    var ty = -h * 0.24;
    ctx.beginPath();
    ctx.moveTo(0, ty - s * 0.20);
    ctx.lineTo(s * 0.21, ty + s * 0.15);
    ctx.lineTo(-s * 0.21, ty + s * 0.15);
    ctx.closePath();
    ctx.fillStyle = '#ffd94d';
    ctx.fill();
    ctx.strokeStyle = '#7a1020';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#7a1020';
    ctx.font = '900 ' + Math.round(s * 0.30) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('!', 0, ty + s * 0.045);
    /* TAX + amount */
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 ' + Math.round(s * 0.34) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.shadowColor = 'rgba(90,8,18,0.9)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 2;
    ctx.fillText('TAX', 0, h * 0.10);
    ctx.font = '900 ' + Math.round(s * 0.30) + 'px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('-$' + item.def.value, 0, h * 0.34);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  }

  function drawPowerupOrb(ctx, item, s) {
    var bob = Math.sin(S.animT * 5 + item.swayPhase) * s * 0.05;
    ctx.translate(0, bob);
    var r = s * 0.50;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    var g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.45, '#d9c2ff');
    g.addColorStop(1, '#8a5ac8');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.12, S.animT * 3, S.animT * 3 + Math.PI * 1.3);
    ctx.strokeStyle = 'rgba(255,217,77,0.95)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.font = Math.round(s * 0.52) + 'px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.def.icon || '⭐', 0, s * 0.03);
  }

  /* Finalize the current session as if it ended (Pause > Home quit):
     stats, best score and leaderboard submission all apply. */
  function finish() {
    if (S && S.running && !S.ended) endGame(false, true);
  }

  SB.game = {
    start: start,
    stop: stop,
    finish: finish,
    pause: pause,
    resume: resume,
    setMove: setMove,
    dragTo: dragTo,
    isRunning: isRunning,
    isPaused: isPaused,
    syncBest: finalizeBest,
    _debug: {
      session: function () { return S; },
      onCatch: onCatch,
      updateLiveBest: updateLiveBest
    }
  };
})();
