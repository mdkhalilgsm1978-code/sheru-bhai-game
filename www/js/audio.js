/* SHERU BHAI: FROM BEGGAR TO BILLIONAIRE — audio.js
   WebAudio-synthesized sound effects + gentle looping music. No assets.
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
    master.gain.value = 0.9;
    master.connect(ctx.destination);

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

  /* Short filtered noise burst (for tax thud / shield clang body). */
  function noise(startAt, dur, vol, filterFreq) {
    if (!ctx) return;
    var len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 800;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol, startAt);
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(sfxGain);
    src.start(startAt);
  }

  function seq(notes, step, type, vol) {
    var t = ctx.currentTime + 0.01;
    notes.forEach(function (f, i) {
      if (f > 0) tone(f, t + i * step, step * 1.9, type, vol);
    });
  }

  var SOUNDS = {
    click: function () {
      tone(660, ctx.currentTime, 0.07, 'triangle', 0.25, sfxGain, 520);
    },
    coin: function () {
      var t = ctx.currentTime;
      tone(988, t, 0.09, 'square', 0.12);
      tone(1319, t + 0.07, 0.16, 'square', 0.12);
    },
    gold: function () {
      seq([784, 988, 1175, 1568], 0.07, 'triangle', 0.28);
    },
    diamond: function () {
      var t = ctx.currentTime;
      seq([1568, 2093, 2637, 3136], 0.06, 'sine', 0.30);
      tone(4186, t + 0.24, 0.35, 'sine', 0.18);
    },
    tax: function () {
      var t = ctx.currentTime;
      tone(220, t, 0.32, 'sawtooth', 0.28, sfxGain, 82);
      tone(233, t, 0.32, 'square', 0.12, sfxGain, 87);
      noise(t, 0.22, 0.20, 500);
    },
    levelup: function () {
      seq([523, 659, 784, 1047, 784, 1047, 1319], 0.11, 'triangle', 0.32);
    },
    mission: function () {
      seq([659, 784, 988], 0.09, 'triangle', 0.28);
    },
    gameover: function () {
      seq([392, 370, 349, 311], 0.22, 'triangle', 0.30);
    },
    victory: function () {
      var t = ctx.currentTime;
      seq([523, 659, 784, 1047], 0.12, 'triangle', 0.32);
      tone(1319, t + 0.48, 0.5, 'triangle', 0.30);
      tone(1047, t + 0.48, 0.5, 'sine', 0.20);
    },
    powerup: function () {
      tone(523, ctx.currentTime, 0.28, 'sine', 0.30, sfxGain, 1568);
      seq([1047, 1319, 1568], 0.06, 'triangle', 0.18);
    },
    shield: function () {
      var t = ctx.currentTime;
      tone(1568, t, 0.25, 'square', 0.10, sfxGain, 1175);
      tone(2349, t, 0.30, 'sine', 0.20);
      noise(t, 0.10, 0.10, 3500);
    }
  };

  function play(name) {
    if (!ctx || !sfxOn) return;          /* safe before init / when muted */
    var fn = SOUNDS[name];
    if (!fn) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    try { fn(); } catch (e) { /* never let audio break the game */ }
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
      if (i % 8 === 0) {
        var bass = BASS[Math.floor(i / 8) % BASS.length];
        tone(bass, nextNoteTime, STEP * 7, 'sine', 0.55, musicGain);
        tone(bass * 2, nextNoteTime, STEP * 7, 'sine', 0.12, musicGain);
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
    if (ctx && ctx.state === 'running' && ctx.suspend) ctx.suspend();
  }
  function onVisible() {
    if (!ctx) return;
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
    if (musicWanted && musicOn) startMusic();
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
  }

  SB.audio = {
    initOnGesture: initOnGesture,
    play: play,
    setMusic: setMusic,
    setSfx: setSfx,
    startMusic: startMusic,
    stopMusic: stopMusic
  };
})();
