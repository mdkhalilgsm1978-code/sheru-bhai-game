/* SHERU BHAI: FROM BEGGAR TO BILLIONAIRE — audio.js (v1.6.1 audio upgrade)
   WebAudio-synthesized SFX + looping music + "Sheru Bhai!" voice chant
   (assets/sheru-chant.mp3, inlined as data URI in the single-file bundle).
   Safe to call before initOnGesture() (everything is a no-op until then).
   Vanilla JS IIFE, attaches to window.SB. */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  var ctx = null;
  var master = null;      /* overall gain */
  var sfxGain = null;
  var musicGain = null;
  var musicOn = true;
  var sfxOn = true;
  var musicTimer = null;
  var nextNoteTime = 0;
  var noteIndex = 0;
  var musicWanted = false;   /* music should play whenever the page is visible */
  var activeMusicOsc = [];   /* scheduled music oscillators, so stop is instant */

  /* ---- Voice chant: "Sheru Bhai! Sheru Bhai!" during gameplay ---- */
  var chantAudio = null;     /* lazily created <audio> element */
  var chantTimer = null;     /* pending periodic chant */
  var chantWanted = false;   /* gameplay is running */
  var chantPaused = false;   /* gameplay paused / overlay up */

  function initOnGesture() {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      return true;
    }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch (e) {
      ctx = null;
      return false;
    }
    master = ctx.createGain();
    master.gain.value = 0.85;
    if (ctx.createDynamicsCompressor) {
      var comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 6;
      master.connect(comp);
      comp.connect(ctx.destination);
    } else {
      master.connect(ctx.destination);
    }

    sfxGain = ctx.createGain();
    sfxGain.gain.value = 0.55;
    sfxGain.connect(master);

    musicGain = ctx.createGain();
    musicGain.gain.value = 0.16; /* gentle, low volume */
    musicGain.connect(master);

    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    if (musicOn) startMusic();
    return true;
  }

  /* One enveloped oscillator note. */
  function tone(freq, startAt, dur, type, vol, dest, slideTo) {
    if (!ctx) return;
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, startAt);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), startAt + dur);
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), startAt + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    osc.connect(g);
    g.connect(dest || sfxGain);
    osc.start(startAt);
    osc.stop(startAt + dur + 0.05);
    if (dest && dest === musicGain) {
      activeMusicOsc.push(osc);
      osc.onended = function () {
        var i = activeMusicOsc.indexOf(osc);
        if (i >= 0) activeMusicOsc.splice(i, 1);
      };
    }
  }

  /* Short filtered noise burst (tax thud, cha-ching, whoosh...).
     opts: {type, dest, sweepTo} — sweepTo glides the filter frequency. */
  function noise(startAt, dur, vol, filterFreq, opts) {
    if (!ctx) return;
    opts = opts || {};
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = opts.type || 'lowpass';
    filter.frequency.setValueAtTime(filterFreq || 800, startAt);
    if (opts.sweepTo) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.sweepTo), startAt + dur);
    }
    if (opts.q) filter.Q.value = opts.q;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, startAt);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), startAt + Math.min(0.03, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(opts.dest || sfxGain);
    src.start(startAt);
    if (opts.dest && opts.dest === musicGain) {
      activeMusicOsc.push(src);
      src.onended = function () {
        var j = activeMusicOsc.indexOf(src);
        if (j >= 0) activeMusicOsc.splice(j, 1);
      };
    }
  }

  function seq(notes, step, type, vol) {
    var t = ctx.currentTime + 0.01;
    notes.forEach(function (f, i) {
      if (f > 0) tone(f, t + i * step, step * 1.9, type, vol);
    });
  }

  /* Pentatonic ladder so combo pitch rises musically, never harsh. */
  var LADDER = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66, 1318.51];
  function ladder(combo, offset) {
    var i = Math.min(LADDER.length - 1, Math.max(0, (combo || 0) + (offset || 0)));
    return LADDER[i];
  }

  var SOUNDS = {
    /* Button pop */
    click: function () {
      var t = ctx.currentTime;
      tone(520, t, 0.09, 'sine', 0.22, sfxGain, 880);
      noise(t, 0.03, 0.05, 3000, { type: 'highpass' });
    },
    /* Gold coin: sparkle arpeggio, pitch climbs with combo */
    coin: function (opts) {
      var t = ctx.currentTime;
      var c = opts && opts.combo;
      tone(ladder(c, 2), t, 0.10, 'square', 0.09);
      tone(ladder(c, 4), t + 0.05, 0.12, 'square', 0.09);
      tone(ladder(c, 5) * 2, t + 0.10, 0.18, 'sine', 0.10);
    },
    /* Banknote: cha-ching — paper noise + register ding */
    banknote: function (opts) {
      var t = ctx.currentTime;
      var c = opts && opts.combo;
      noise(t, 0.09, 0.10, 4500, { type: 'highpass' });
      tone(ladder(c, 3), t + 0.03, 0.10, 'triangle', 0.16);
      tone(1567.98, t + 0.09, 0.22, 'sine', 0.16);
      tone(2093.00, t + 0.09, 0.18, 'sine', 0.08);
    },
    /* Gold bar: deep, heavy ding */
    goldbar: function () {
      var t = ctx.currentTime;
      tone(392.00, t, 0.55, 'sine', 0.30);
      tone(783.99, t, 0.45, 'triangle', 0.18);
      tone(1174.66, t + 0.02, 0.35, 'sine', 0.10);
      noise(t, 0.06, 0.06, 2500, { type: 'bandpass', q: 4 });
    },
    gold: function () {
      seq([783.99, 987.77, 1174.66, 1567.98], 0.07, 'triangle', 0.24);
    },
    /* Diamond: rising chime glissando + shimmer tail */
    diamond: function () {
      var t = ctx.currentTime;
      seq([1567.98, 1975.53, 2349.32, 3135.96], 0.055, 'sine', 0.22);
      tone(4186.01, t + 0.22, 0.45, 'sine', 0.14);
      tone(5274.04, t + 0.30, 0.35, 'sine', 0.07);
    },
    /* Treasure chest: lid creak-pop + coin fanfare arpeggio */
    chest: function () {
      var t = ctx.currentTime;
      noise(t, 0.14, 0.12, 900, { type: 'bandpass', q: 2, sweepTo: 2400 });
      seq([523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98], 0.075, 'triangle', 0.24);
      tone(2093.00, t + 0.46, 0.4, 'sine', 0.14);
    },
    /* Mystery bag: soft pop + curious wobble */
    mystery: function () {
      var t = ctx.currentTime;
      tone(300, t, 0.12, 'sine', 0.26, sfxGain, 720);
      noise(t, 0.05, 0.08, 1800, { type: 'bandpass', q: 3 });
      tone(987.77, t + 0.13, 0.16, 'triangle', 0.16, sfxGain, 1318.51);
    },
    /* Tax Man approaching: low warning buzz (two pulses) */
    taxwarn: function () {
      var t = ctx.currentTime;
      tone(146.83, t, 0.14, 'sawtooth', 0.10, sfxGain, 138.59);
      tone(146.83, t + 0.19, 0.14, 'sawtooth', 0.10, sfxGain, 138.59);
    },
    /* Tax hit: heavy thud + descending buzz */
    tax: function () {
      var t = ctx.currentTime;
      tone(160, t, 0.30, 'sine', 0.38, sfxGain, 45);
      tone(220, t, 0.34, 'sawtooth', 0.20, sfxGain, 82);
      tone(233.08, t, 0.34, 'square', 0.09, sfxGain, 87.31);
      noise(t, 0.22, 0.22, 420);
    },
    levelup: function () {
      var t = ctx.currentTime;
      seq([523.25, 659.25, 783.99, 1046.50], 0.10, 'triangle', 0.28);
      seq([1046.50, 1318.51, 1567.98], 0.10, 'square', 0.07);
      tone(1567.98, t + 0.42, 0.55, 'triangle', 0.26);
      tone(1046.50, t + 0.42, 0.55, 'sine', 0.18);
      tone(2093.00, t + 0.42, 0.45, 'sine', 0.10);
    },
    mission: function () {
      seq([659.25, 783.99, 987.77, 1318.51], 0.09, 'triangle', 0.24);
    },
    /* Daily reward claim jingle */
    daily: function () {
      var t = ctx.currentTime;
      seq([783.99, 1046.50, 1318.51], 0.09, 'triangle', 0.26);
      tone(1567.98, t + 0.28, 0.4, 'sine', 0.20);
      noise(t + 0.05, 0.25, 0.05, 6000, { type: 'highpass' });
    },
    /* Revive: rising whoosh + warm chord */
    revive: function () {
      var t = ctx.currentTime;
      noise(t, 0.55, 0.20, 400, { type: 'bandpass', q: 1.5, sweepTo: 3200 });
      tone(392.00, t + 0.18, 0.5, 'sine', 0.20, sfxGain, 783.99);
      seq([783.99, 987.77, 1174.66], 0.09, 'triangle', 0.18);
    },
    gameover: function () {
      seq([392.00, 369.99, 349.23, 311.13], 0.22, 'triangle', 0.26);
    },
    victory: function () {
      var t = ctx.currentTime;
      seq([523.25, 659.25, 783.99, 1046.50], 0.12, 'triangle', 0.28);
      tone(1318.51, t + 0.48, 0.5, 'triangle', 0.26);
      tone(1046.50, t + 0.48, 0.5, 'sine', 0.18);
    },
    /* Power-up: sweep up + sparkle */
    powerup: function () {
      var t = ctx.currentTime;
      tone(523.25, t, 0.30, 'sine', 0.24, sfxGain, 1567.98);
      noise(t, 0.28, 0.06, 1200, { type: 'bandpass', q: 2, sweepTo: 4200 });
      seq([1046.50, 1318.51, 1567.98], 0.06, 'triangle', 0.15);
    },
    shield: function () {
      var t = ctx.currentTime;
      tone(1567.98, t, 0.25, 'square', 0.08, sfxGain, 1174.66);
      tone(2349.32, t, 0.30, 'sine', 0.16);
      noise(t, 0.10, 0.08, 3500, { type: 'highpass' });
    }
  };

  function play(name, opts) {
    if (!ctx || !sfxOn) return;          /* safe before init / when muted */
    var fn = SOUNDS[name];
    if (!fn) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    try { fn(opts); } catch (e) { /* never let audio break the game */ }
  }

  /* ================= Voice chant =================
     "Sheru Bhai! Sheru Bhai!" — first ~4s into a game, then every
     14–20s, plus once on level-up. SFX toggle, pause, game-over,
     home and backgrounding all silence it. */
  function chantUrl() {
    if (window.SB_ASSETS && window.SB_ASSETS['sheru-chant']) {
      return window.SB_ASSETS['sheru-chant'];   /* single-file bundle */
    }
    if (SB.assets && SB.assets.chantUrl) return SB.assets.chantUrl();
    return 'assets/sheru-chant.mp3';
  }
  function ensureChantAudio() {
    if (chantAudio) return chantAudio;
    if (typeof Audio === 'undefined') return null;
    try {
      chantAudio = new Audio(chantUrl());
      chantAudio.preload = 'auto';
      chantAudio.volume = 0.5;
    } catch (e) { chantAudio = null; }
    return chantAudio;
  }
  function clearChantTimer() {
    if (chantTimer) { clearTimeout(chantTimer); chantTimer = null; }
  }
  function silenceChant() {
    clearChantTimer();
    if (chantAudio) {
      try { chantAudio.pause(); chantAudio.currentTime = 0; } catch (e) { /* ok */ }
    }
  }
  function chantAudible() {
    return sfxOn && chantWanted && !chantPaused &&
      !(typeof document !== 'undefined' && document.hidden);
  }
  function playChantNow() {
    if (!sfxOn) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    var a = ensureChantAudio();
    if (!a) return;
    try {
      a.volume = 0.5;
      a.currentTime = 0;
      var p = a.play();
      if (p && p.catch) p.catch(function () { /* autoplay policy: stay silent */ });
    } catch (e) { /* chant is decoration, never break the game */ }
  }
  function scheduleChant(delayMs) {
    clearChantTimer();
    if (!chantWanted || chantPaused || !sfxOn) return;
    chantTimer = setTimeout(function () {
      chantTimer = null;
      if (!chantAudible()) return;
      playChantNow();
      scheduleChant(14000 + Math.random() * 6000);   /* every 14–20s */
    }, delayMs);
  }
  function startChant() {          /* gameplay started */
    chantWanted = true;
    chantPaused = false;
    ensureChantAudio();            /* warm the file during the first seconds */
    scheduleChant(4000);           /* first chant ~4s in */
  }
  function stopChant() {           /* game over / home / session stopped */
    chantWanted = false;
    chantPaused = false;
    silenceChant();
  }
  function pauseChant() {          /* pause dialog / revive / level-up overlay */
    chantPaused = true;
    silenceChant();
  }
  function resumeChant() {
    chantPaused = false;
    if (chantWanted) scheduleChant(8000 + Math.random() * 6000);
  }
  function chantOnLevelUp() {      /* one celebratory chant, then loop resumes */
    if (!chantWanted) return;
    clearChantTimer();
    setTimeout(function () {
      if (!chantWanted || !sfxOn) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      playChantNow();
    }, 650);                       /* let the fanfare speak first */
  }

  /* ---- Music: gentle looping pentatonic melody + soft bass ---------- */
  /* C major pentatonic-ish lullaby loop (Hz), 0 = rest. */
  var MELODY = [
    523.25, 0, 587.33, 659.25, 0, 587.33, 523.25, 0,
    440.00, 0, 523.25, 587.33, 0, 0, 392.00, 0,
    523.25, 0, 587.33, 659.25, 783.99, 0, 659.25, 587.33,
    523.25, 0, 440.00, 0, 392.00, 0, 0, 0
  ];
  var BASS = [130.81, 196.00, 174.61, 196.00]; /* C3 G3 F3 G3, one per bar */
  var STEP = 0.34;                              /* seconds per melody step */

  function scheduleMusic() {
    if (!ctx || !musicOn || !musicWanted) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    while (nextNoteTime < ctx.currentTime + 0.6) {
      var i = noteIndex % MELODY.length;
      var f = MELODY[i];
      if (f > 0) tone(f, nextNoteTime, STEP * 1.8, 'triangle', 0.5, musicGain);
      var bass = BASS[Math.floor(i / 8) % BASS.length];
      if (i % 8 === 0) {
        tone(bass, nextNoteTime, STEP * 7, 'sine', 0.5, musicGain);
        tone(bass * 2, nextNoteTime, STEP * 7, 'sine', 0.10, musicGain);
      }
      if (i % 4 === 0) {
        /* soft kick on the beat */
        tone(120, nextNoteTime, 0.16, 'sine', 0.55, musicGain, 45);
      }
      if (i % 4 === 2) {
        /* light bass bounce off the beat (root / fifth) */
        tone(bass * (i % 8 === 2 ? 1.5 : 2), nextNoteTime, STEP * 1.6, 'triangle', 0.22, musicGain);
      }
      if (i % 2 === 1) {
        /* whisper hat */
        noise(nextNoteTime, 0.04, 0.05, 7000, { type: 'highpass', dest: musicGain });
      }
      nextNoteTime += STEP;
      noteIndex++;
    }
  }

  function startMusic() {
    musicWanted = true;
    if (!ctx || !musicOn || musicTimer) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    nextNoteTime = ctx.currentTime + 0.08;
    noteIndex = 0;
    scheduleMusic();
    musicTimer = setInterval(scheduleMusic, 250);
  }

  function silenceMusicNow() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    activeMusicOsc.slice().forEach(function (osc) {
      try { osc.stop(); } catch (e) { /* already stopped */ }
    });
    activeMusicOsc = [];
  }

  function stopMusic() {
    musicWanted = false;
    silenceMusicNow();
  }

  /* Never keep playing in the background: when the page/app is hidden,
     closed or loses focus, stop the music and suspend audio entirely.
     When the player comes back, resume only if music was on. */
  function onHidden() {
    silenceMusicNow();
    silenceChant();   /* no chant in the background, ever */
    if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend();
  }
  function onVisible() {
    if (!ctx) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    if (musicWanted && musicOn) startMusic();
    if (chantWanted && !chantPaused && sfxOn) scheduleChant(6000);
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) onHidden(); else onVisible();
    });
  }
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('pagehide', onHidden);
    window.addEventListener('blur', onHidden);
    window.addEventListener('focus', onVisible);
    window.addEventListener('pageshow', onVisible);
  }

  function setMusic(on) {
    musicOn = !!on;
    if (musicOn) startMusic();
    else stopMusic();
  }

  function setSfx(on) {
    sfxOn = !!on;
    if (!sfxOn) silenceChant();
    else if (chantWanted && !chantPaused) scheduleChant(5000);
  }

  SB.audio = {
    initOnGesture: initOnGesture,
    play: play,
    setMusic: setMusic,
    setSfx: setSfx,
    startMusic: startMusic,
    stopMusic: stopMusic,
    startChant: startChant,
    stopChant: stopChant,
    pauseChant: pauseChant,
    resumeChant: resumeChant,
    chantOnLevelUp: chantOnLevelUp,
    playChantNow: playChantNow
  };
})();
