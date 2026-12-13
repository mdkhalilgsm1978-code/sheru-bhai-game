/* SHERU BHAI: FROM BEGGAR TO BILLIONAIRE — character.js
   Code-drawn vector lion. The SAME face, mane, fur and proportions at
   every level — only the outfit and accessories change (L1 rags → L10
   golden emperor). Plus tiered background scenes.
   Vanilla JS IIFE, attaches to window.SB. */
(function () {
  'use strict';
  var SB = (window.SB = window.SB || {});

  /* ---------------- small drawing helpers ---------------- */
  function circle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2);
  }
  function ellipse(ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, Math.PI * 2);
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
  function poly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }
  function grad(ctx, x0, y0, x1, y1, stops) {
    var g = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    return g;
  }
  function radial(ctx, x, y, r0, r1, stops) {
    var g = ctx.createRadialGradient(x, y, r0, x, y, r1);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    return g;
  }
  function rand(i) {
    var x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }
  var OUTLINE = 'rgba(92,52,14,0.35)';

  /* ---------------- outfit palettes (levels 1–10) ---------------- */
  var OUTFITS = {
    1:  { top: '#8a6a4a', topDark: '#6e5238', bottom: '#6b5a44', shoes: 'barefoot',  shorts: true,  torn: true },
    2:  { top: '#2f6fd0', topDark: '#245aa9', bottom: '#33507e', shoes: 'sandals',   wristband: true },
    3:  { top: '#f2f4f6', topDark: '#d7dde3', bottom: '#4a5568', shoes: 'sneakers',  watch: 'silver', collar: true },
    4:  { top: '#2b3a55', topDark: '#1f2b40', bottom: '#232c3d', shoes: 'leather',   watch: 'gold',   suit: true, tie: '#b03a3a', shirt: '#ffffff' },
    5:  { top: '#17181c', topDark: '#0d0e11', bottom: '#17181c', shoes: 'leather',   watch: 'gold',   suit: true, vest: true, tie: '#c9920e', shirt: '#f7f3e8', chain: 1, sunglasses: true },
    6:  { top: '#3a2a7a', topDark: '#241a52', bottom: '#2a2a72', shoes: 'leather',   watch: 'diamond', suit: true, tie: '#c0c8e8', shirt: '#eef0ff', chain: 1, diamondPin: true },
    7:  { top: '#181208', topDark: '#0d0a04', bottom: '#181208', shoes: 'leather',   watch: 'diamond', suit: true, tie: '#e8b81e', shirt: '#fff6da', chain: 2, sunglasses: 'gold', goldTrim: true },
    8:  { top: '#33363d', topDark: '#23262c', bottom: '#2a2d33', shoes: 'leather',   watch: 'gold',   suit: true, tie: '#c9920e', shirt: '#ffffff', chain: 1, pocketSquare: '#e8b81e' },
    9:  { top: '#c9920e', topDark: '#9a6d08', bottom: '#7a1f2b', shoes: 'royal',     suit: false, royal: true, cape: '#8e2434', crown: 'gold', chain: 2 },
    10: { top: '#e8b81e', topDark: '#b8860b', bottom: '#8a6508', shoes: 'royal',     suit: false, armor: true, cape: '#5b1a6e', crown: 'diamond', chain: 2, glow: true }
  };

  /* ================================================================== *
   * draw(ctx, cx, groundY, height, level, opts)
   * opts: { t, lean:-1..1, mood:'idle'|'happy'|'sad'|'celebrate',
   *         moving:bool, shield:bool }
   * ================================================================== */
  function draw(ctx, cx, groundY, height, level, opts) {
    opts = opts || {};
    var t = opts.t || 0;
    var mood = opts.mood || 'idle';
    var lean = Math.max(-1, Math.min(1, opts.lean || 0));
    var lvl = Math.min(10, Math.max(1, Math.floor(level) || 1));
    var O = OUTFITS[lvl];
    var H = height;

    /* Animation: idle bob, happy/celebrate bounce, sad shake. */
    var bob = Math.sin(t * 2.2) * H * 0.008;
    if (mood === 'happy') bob -= Math.abs(Math.sin(t * 7)) * H * 0.02;
    if (mood === 'celebrate') bob -= Math.abs(Math.sin(t * 6)) * H * 0.045;
    if (mood === 'sad') bob += H * 0.006;
    var shake = mood === 'sad' ? Math.sin(t * 26) * H * 0.006 : 0;

    /* Proportions — identical at every level. */
    var maneR = H * 0.215;
    var faceR = maneR * 0.63;
    var headCy = -H + maneR * 1.04;          /* relative to feet */
    var shoulderY = headCy + maneR * 0.78;
    var hipY = -H * 0.30;
    var torsoTopW = H * 0.315;
    var torsoBotW = H * 0.275;

    ctx.save();
    /* Layered soft ground shadow (not rotated with the body). */
    ellipse(ctx, cx, groundY + H * 0.014, H * 0.27, H * 0.042);
    ctx.fillStyle = 'rgba(10,6,30,0.20)';
    ctx.fill();
    ellipse(ctx, cx, groundY + H * 0.01, H * 0.20, H * 0.03);
    ctx.fillStyle = 'rgba(10,6,30,0.34)';
    ctx.fill();
    /* Warm rim-light halo behind the mane for a 3D-cartoon pop. */
    var rim = radial(ctx, cx, groundY - H * 0.72, H * 0.05, H * 0.46, [
      [0, lvl >= 7 ? 'rgba(255,220,110,0.34)' : 'rgba(255,240,200,0.20)'],
      [1, 'rgba(255,220,110,0)']
    ]);
    circle(ctx, cx, groundY - H * 0.72, H * 0.46);
    ctx.fillStyle = rim;
    ctx.fill();

    ctx.translate(cx + shake, groundY + bob);
    ctx.rotate(lean * 0.13 + (mood === 'sad' ? 0.03 : 0));

    /* Emperor glow behind everything. */
    if (O.glow) {
      var glow = radial(ctx, 0, -H * 0.52, H * 0.05, H * 0.62, [
        [0, 'rgba(255,215,80,0.55)'], [0.55, 'rgba(255,190,40,0.22)'], [1, 'rgba(255,190,40,0)']
      ]);
      circle(ctx, 0, -H * 0.52, H * 0.62);
      ctx.fillStyle = glow;
      ctx.fill();
    }

    drawCape(ctx, H, O, shoulderY, t);
    drawTail(ctx, H, hipY, t, mood);
    drawLegs(ctx, H, O, hipY);
    drawTorso(ctx, H, O, shoulderY, hipY, torsoTopW, torsoBotW);
    drawArms(ctx, H, O, shoulderY, hipY, torsoTopW, t, mood);
    if (O.chain) drawChain(ctx, H, shoulderY, O.chain);
    drawHead(ctx, H, O, headCy, maneR, faceR, t, mood);

    /* Diamond/gold sparkles on premium tiers. */
    if (lvl >= 5) {
      var sparkPts = [[-0.24, -0.78], [0.25, -0.66], [-0.19, -0.42], [0.21, -0.88]];
      sparkPts.forEach(function (pt, i) {
        var tw = 0.5 + 0.5 * Math.sin(t * 4 + i * 1.7);
        if (tw < 0.25) return;
        var sx = pt[0] * H, sy = pt[1] * H, sr = H * 0.02 * tw + H * 0.006;
        ctx.save();
        ctx.globalAlpha = 0.35 + tw * 0.6;
        ctx.fillStyle = lvl >= 9 ? '#FFF3B0' : '#DFF4FF';
        poly(ctx, [[sx, sy - sr], [sx + sr * 0.28, sy - sr * 0.28], [sx + sr, sy],
                   [sx + sr * 0.28, sy + sr * 0.28], [sx, sy + sr],
                   [sx - sr * 0.28, sy + sr * 0.28], [sx - sr, sy],
                   [sx - sr * 0.28, sy - sr * 0.28]]);
        ctx.fill();
        ctx.restore();
      });
    }

    ctx.restore();

    /* Shield bubble around the whole character. */
    if (opts.shield) {
      var pulse = 0.75 + Math.sin(t * 5) * 0.15;
      ellipse(ctx, cx, groundY - H * 0.5, H * 0.36, H * 0.54);
      ctx.fillStyle = 'rgba(90,200,255,0.13)';
      ctx.fill();
      ctx.lineWidth = Math.max(2, H * 0.012);
      ctx.strokeStyle = 'rgba(120,220,255,' + pulse.toFixed(2) + ')';
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, groundY - H * 0.5, H * 0.33, H * 0.50, 0, Math.PI * 1.15, Math.PI * 1.55);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = Math.max(2, H * 0.016);
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  function drawCape(ctx, H, O, shoulderY, t) {
    if (!O.cape) return;
    var sway = Math.sin(t * 2.4) * H * 0.012;
    ctx.beginPath();
    ctx.moveTo(-H * 0.15, shoulderY + H * 0.02);
    ctx.quadraticCurveTo(-H * 0.30, -H * 0.28, -H * 0.26 + sway, -H * 0.015);
    ctx.quadraticCurveTo(0, -H * 0.06, H * 0.26 + sway, -H * 0.015);
    ctx.quadraticCurveTo(H * 0.30, -H * 0.28, H * 0.15, shoulderY + H * 0.02);
    ctx.closePath();
    ctx.fillStyle = grad(ctx, 0, shoulderY, 0, 0, [[0, O.cape], [1, shade(O.cape, -35)]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,184,30,0.8)';
    ctx.lineWidth = Math.max(1.5, H * 0.008);
    ctx.stroke();
  }

  /* Darken/lighten a #rrggbb colour by amt (-255..255). */
  function shade(hex, amt) {
    var n = parseInt(hex.slice(1), 16);
    var r = Math.max(0, Math.min(255, (n >> 16) + amt));
    var g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    var b = Math.max(0, Math.min(255, (n & 255) + amt));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawTail(ctx, H, hipY, t, mood) {
    var wag = Math.sin(t * (mood === 'happy' || mood === 'celebrate' ? 9 : 3)) * H * 0.03;
    var tipX = H * 0.30 + wag;
    var tipY = hipY - H * 0.10;
    ctx.beginPath();
    ctx.moveTo(H * 0.10, hipY + H * 0.02);
    ctx.quadraticCurveTo(H * 0.30, hipY + H * 0.10, tipX, tipY);
    ctx.strokeStyle = '#d99a3d';
    ctx.lineWidth = H * 0.035;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = 'rgba(146,90,25,0.5)';
    ctx.lineWidth = H * 0.012;
    ctx.stroke();
    /* Tuft */
    for (var i = 0; i < 5; i++) {
      var a = (i / 5) * Math.PI * 2 + t * 0.5;
      ellipse(ctx, tipX + Math.cos(a) * H * 0.022, tipY + Math.sin(a) * H * 0.022,
        H * 0.032, H * 0.02, a);
      ctx.fillStyle = i % 2 ? '#8a5a1e' : '#a06a24';
      ctx.fill();
    }
    circle(ctx, tipX, tipY, H * 0.026);
    ctx.fillStyle = '#7c4f18';
    ctx.fill();
  }

  function drawLegs(ctx, H, O, hipY) {
    [-1, 1].forEach(function (side) {
      var hipX = side * H * 0.075;
      var footX = side * H * 0.115;
      var legW = H * 0.088;
      var pantsBottom = O.shorts ? hipY + H * 0.13 : -H * 0.055;

      /* Fur leg under shorts */
      if (O.shorts) {
        poly(ctx, [
          [hipX - legW * 0.42, hipY + H * 0.08], [hipX + legW * 0.42, hipY + H * 0.08],
          [footX + legW * 0.36, -H * 0.02], [footX - legW * 0.36, -H * 0.02]
        ]);
        ctx.fillStyle = grad(ctx, 0, hipY, 0, 0, [[0, '#e8a94e'], [1, '#d99a3d']]);
        ctx.fill();
      }
      /* Trousers / jeans / shorts */
      poly(ctx, [
        [hipX - legW * 0.55, hipY - H * 0.01], [hipX + legW * 0.55, hipY - H * 0.01],
        [footX + legW * 0.46, pantsBottom], [footX - legW * 0.46, pantsBottom]
      ]);
      ctx.fillStyle = grad(ctx, hipX - legW, 0, hipX + legW, 0,
        [[0, shade(O.bottom, -22)], [0.45, O.bottom], [1, shade(O.bottom, -30)]]);
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1, H * 0.005);
      ctx.stroke();

      if (O.torn) { /* patch + stitches on the shorts */
        var px = hipX - legW * 0.30, py = hipY + H * 0.045;
        rrect(ctx, px, py, legW * 0.55, H * 0.05, H * 0.008);
        ctx.fillStyle = side < 0 ? '#9a7b52' : '#7d6242';
        ctx.fill();
        ctx.strokeStyle = 'rgba(60,40,20,0.7)';
        ctx.setLineDash([H * 0.008, H * 0.006]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      drawShoe(ctx, H, O, footX, side);
    });
  }

  function drawShoe(ctx, H, O, footX, side) {
    var y = -H * 0.008;
    if (O.shoes === 'barefoot') {
      ellipse(ctx, footX + side * H * 0.012, y - H * 0.014, H * 0.055, H * 0.026);
      ctx.fillStyle = grad(ctx, 0, y - H * 0.04, 0, y, [[0, '#f0b45e'], [1, '#d99a3d']]);
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1, H * 0.004);
      ctx.stroke();
      for (var i = -1; i <= 1; i++) { /* toes */
        circle(ctx, footX + side * H * 0.045 + i * H * 0.02, y - H * 0.012, H * 0.013);
        ctx.fillStyle = '#f0b45e';
        ctx.fill();
      }
    } else if (O.shoes === 'sandals') {
      ellipse(ctx, footX + side * H * 0.012, y - H * 0.008, H * 0.06, H * 0.02);
      ctx.fillStyle = '#7a4a22';
      ctx.fill();
      ellipse(ctx, footX + side * H * 0.012, y - H * 0.02, H * 0.05, H * 0.024);
      ctx.fillStyle = '#e8a94e';
      ctx.fill();
      ctx.strokeStyle = '#5e3717';
      ctx.lineWidth = H * 0.012;
      ctx.beginPath();
      ctx.moveTo(footX - H * 0.03, y - H * 0.032);
      ctx.lineTo(footX + side * H * 0.04, y - H * 0.014);
      ctx.moveTo(footX + H * 0.03, y - H * 0.032);
      ctx.lineTo(footX + side * H * 0.04, y - H * 0.014);
      ctx.stroke();
    } else if (O.shoes === 'sneakers') {
      rrect(ctx, footX - H * 0.055, y - H * 0.045, H * 0.125, H * 0.045, H * 0.018);
      ctx.fillStyle = grad(ctx, 0, y - H * 0.045, 0, y, [[0, '#ffffff'], [1, '#dfe5ea']]);
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1, H * 0.004);
      ctx.stroke();
      rrect(ctx, footX - H * 0.055, y - H * 0.016, H * 0.125, H * 0.016, H * 0.007);
      ctx.fillStyle = '#d23b3b';
      ctx.fill();
      ctx.strokeStyle = '#b9c4cd';
      ctx.lineWidth = H * 0.007;
      for (var j = 0; j < 3; j++) {
        ctx.beginPath();
        ctx.moveTo(footX - H * 0.02 + j * H * 0.022, y - H * 0.042);
        ctx.lineTo(footX - H * 0.008 + j * H * 0.022, y - H * 0.028);
        ctx.stroke();
      }
    } else { /* leather / royal polished shoes */
      var base = O.shoes === 'royal' ? '#8a6508' : '#2a1c12';
      ctx.beginPath();
      ctx.moveTo(footX - H * 0.045, y);
      ctx.lineTo(footX - H * 0.045, y - H * 0.038);
      ctx.quadraticCurveTo(footX + side * H * 0.02, y - H * 0.05, footX + side * H * 0.075, y - H * 0.018);
      ctx.quadraticCurveTo(footX + side * H * 0.082, y, footX + side * H * 0.06, y);
      ctx.closePath();
      ctx.fillStyle = grad(ctx, 0, y - H * 0.05, 0, y,
        [[0, shade(base, 45)], [0.5, base], [1, shade(base, -18)]]);
      ctx.fill();
      ellipse(ctx, footX + side * H * 0.03, y - H * 0.032, H * 0.026, H * 0.009, side * -0.25);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fill();
      if (O.shoes === 'royal') {
        circle(ctx, footX, y - H * 0.04, H * 0.012);
        ctx.fillStyle = '#e8b81e';
        ctx.fill();
      }
    }
  }

  function drawTorso(ctx, H, O, shoulderY, hipY, topW, botW) {
    var topY = shoulderY - H * 0.015;
    var botY = hipY + H * 0.035;
    /* Main garment */
    ctx.beginPath();
    ctx.moveTo(-topW / 2, topY + H * 0.02);
    ctx.quadraticCurveTo(-topW / 2, topY, -topW * 0.34, topY - H * 0.008);
    ctx.lineTo(topW * 0.34, topY - H * 0.008);
    ctx.quadraticCurveTo(topW / 2, topY, topW / 2, topY + H * 0.02);
    ctx.lineTo(botW / 2, botY - H * 0.02);
    ctx.quadraticCurveTo(botW / 2, botY, botW * 0.36, botY);
    ctx.lineTo(-botW * 0.36, botY);
    ctx.quadraticCurveTo(-botW / 2, botY, -botW / 2, botY - H * 0.02);
    ctx.closePath();
    var topFill;
    if (O.armor) {
      topFill = grad(ctx, -topW / 2, topY, topW / 2, botY,
        [[0, '#f7d154'], [0.35, '#e8b81e'], [0.6, '#fff0a8'], [1, '#b8860b']]);
    } else if (O.royal) {
      topFill = grad(ctx, 0, topY, 0, botY, [[0, '#e0aa22'], [1, '#9a6d08']]);
    } else if (O.top === '#3a2a7a') { /* designer navy→purple */
      topFill = grad(ctx, -topW / 2, topY, topW / 2, botY,
        [[0, '#2a2a72'], [0.55, '#3a2a7a'], [1, '#5b2a86']]);
    } else {
      topFill = grad(ctx, -topW / 2, 0, topW / 2, 0,
        [[0, shade(O.top, -26)], [0.42, O.top], [0.62, shade(O.top, 16)], [1, shade(O.topDark, -6)]]);
    }
    ctx.fillStyle = topFill;
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = Math.max(1, H * 0.005);
    ctx.stroke();

    if (O.torn) {
      /* Torn patches, stitching, frayed hem */
      rrect(ctx, -topW * 0.36, topY + H * 0.10, H * 0.07, H * 0.06, H * 0.01);
      ctx.fillStyle = '#a5855e';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,20,0.75)';
      ctx.setLineDash([H * 0.008, H * 0.006]);
      ctx.lineWidth = Math.max(1, H * 0.004);
      ctx.stroke();
      ctx.setLineDash([]);
      poly(ctx, [[topW * 0.14, topY + H * 0.16], [topW * 0.30, topY + H * 0.13],
                 [topW * 0.26, topY + H * 0.21], [topW * 0.16, topY + H * 0.22]]);
      ctx.fillStyle = 'rgba(70,50,30,0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,40,20,0.8)';
      ctx.lineWidth = H * 0.006;
      ctx.beginPath();
      for (var i = 0; i < 6; i++) {
        var fx = -botW * 0.38 + i * botW * 0.15;
        ctx.moveTo(fx, botY - H * 0.004);
        ctx.lineTo(fx + H * 0.008, botY + H * 0.016);
      }
      ctx.stroke();
      /* Rope belt */
      ctx.strokeStyle = '#5e4526';
      ctx.lineWidth = H * 0.016;
      ctx.beginPath();
      ctx.moveTo(-botW / 2 + H * 0.01, botY - H * 0.028);
      ctx.lineTo(botW / 2 - H * 0.01, botY - H * 0.028);
      ctx.stroke();
    }

    if (O.collar && !O.suit) {
      /* Clean shirt collar + buttons */
      poly(ctx, [[-H * 0.055, topY], [0, topY + H * 0.055], [-H * 0.012, topY - H * 0.004]]);
      poly(ctx, [[H * 0.055, topY], [0, topY + H * 0.055], [H * 0.012, topY - H * 0.004]]);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,135,150,0.6)';
      ctx.lineWidth = Math.max(1, H * 0.004);
      ctx.stroke();
      ctx.fillStyle = '#8fa3b5';
      for (var b = 0; b < 3; b++) {
        circle(ctx, 0, topY + H * (0.085 + b * 0.055), H * 0.008);
        ctx.fill();
      }
      rrect(ctx, topW * 0.16, topY + H * 0.09, H * 0.055, H * 0.045, H * 0.006);
      ctx.strokeStyle = 'rgba(120,135,150,0.7)';
      ctx.stroke();
    }

    if (O.suit) {
      /* Shirt V, lapels, tie, buttons */
      poly(ctx, [[-H * 0.062, topY - H * 0.004], [H * 0.062, topY - H * 0.004], [0, topY + H * 0.17]]);
      ctx.fillStyle = O.shirt || '#fff';
      ctx.fill();
      if (O.vest) {
        poly(ctx, [[-H * 0.052, topY + H * 0.07], [H * 0.052, topY + H * 0.07], [0, topY + H * 0.20]]);
        ctx.fillStyle = '#26272e';
        ctx.fill();
      }
      [-1, 1].forEach(function (side) {
        poly(ctx, [
          [side * H * 0.062, topY - H * 0.006],
          [side * topW * 0.30, topY + H * 0.015],
          [side * H * 0.045, topY + H * 0.15],
          [side * H * 0.012, topY + H * 0.10]
        ]);
        ctx.fillStyle = O.goldTrim ? '#241a06' : shade(O.top, 14);
        ctx.fill();
        if (O.goldTrim) {
          ctx.strokeStyle = '#e8b81e';
          ctx.lineWidth = H * 0.007;
          ctx.stroke();
        }
      });
      /* Tie */
      poly(ctx, [[-H * 0.016, topY + H * 0.008], [H * 0.016, topY + H * 0.008],
                 [H * 0.011, topY + H * 0.038], [-H * 0.011, topY + H * 0.038]]);
      poly(ctx, [[-H * 0.011, topY + H * 0.038], [H * 0.011, topY + H * 0.038],
                 [H * 0.02, topY + H * 0.13], [0, topY + H * 0.165], [-H * 0.02, topY + H * 0.13]]);
      ctx.fillStyle = grad(ctx, 0, topY, 0, topY + H * 0.17,
        [[0, shade(O.tie, 25)], [1, shade(O.tie, -20)]]);
      ctx.fill();
      /* Jacket buttons */
      ctx.fillStyle = O.goldTrim || O.royal ? '#e8b81e' : 'rgba(255,255,255,0.75)';
      for (var j = 0; j < 2; j++) {
        circle(ctx, 0, topY + H * (0.20 + j * 0.055), H * 0.009);
        ctx.fill();
      }
      if (O.pocketSquare) {
        poly(ctx, [[topW * 0.20, topY + H * 0.10], [topW * 0.32, topY + H * 0.10],
                   [topW * 0.26, topY + H * 0.065]]);
        ctx.fillStyle = O.pocketSquare;
        ctx.fill();
      }
      if (O.diamondPin) drawGem(ctx, -topW * 0.26, topY + H * 0.10, H * 0.02, '#bfe9ff');
    }

    if (O.royal || O.armor) {
      /* Sash / armor plates, medallion, trim */
      ctx.save();
      ctx.beginPath();
      ctx.rect(-topW / 2, topY, topW, botY - topY);
      ctx.clip();
      if (O.royal) {
        ctx.strokeStyle = '#8e2434';
        ctx.lineWidth = H * 0.055;
        ctx.beginPath();
        ctx.moveTo(-topW * 0.5, topY + H * 0.03);
        ctx.lineTo(topW * 0.5, botY - H * 0.05);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,225,130,0.9)';
        ctx.lineWidth = H * 0.008;
        ctx.beginPath();
        ctx.moveTo(-topW * 0.5, topY + H * 0.062);
        ctx.lineTo(topW * 0.5, botY - H * 0.018);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(146,96,8,0.75)';
        ctx.lineWidth = H * 0.009;
        for (var p = 0; p < 3; p++) {
          ctx.beginPath();
          ctx.ellipse(0, topY + H * (0.05 + p * 0.075), topW * 0.46, H * 0.075, 0, 0.15 * Math.PI, 0.85 * Math.PI);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(0, topY);
        ctx.lineTo(0, botY);
        ctx.stroke();
      }
      ctx.restore();
      /* Belt with big buckle */
      rrect(ctx, -botW / 2 + H * 0.008, botY - H * 0.045, botW - H * 0.016, H * 0.04, H * 0.01);
      ctx.fillStyle = O.armor ? '#7a5206' : '#8e2434';
      ctx.fill();
      rrect(ctx, -H * 0.032, botY - H * 0.052, H * 0.064, H * 0.054, H * 0.01);
      ctx.fillStyle = grad(ctx, 0, botY - H * 0.052, 0, botY,
        [[0, '#ffe98a'], [1, '#c9920e']]);
      ctx.fill();
      drawGem(ctx, 0, botY - H * 0.025, H * 0.016, O.armor ? '#bfe9ff' : '#ff5a6e');
    }
  }

  function drawGem(ctx, x, y, r, color) {
    poly(ctx, [[x, y - r], [x + r * 0.75, y - r * 0.2], [x, y + r], [x - r * 0.75, y - r * 0.2]]);
    ctx.fillStyle = grad(ctx, x - r, y - r, x + r, y + r,
      [[0, '#ffffff'], [0.45, color], [1, shade(color === '#ff5a6e' ? '#c81e3a' : '#5ab8e8', -10)]]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = Math.max(0.8, r * 0.14);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - r * 0.75, y - r * 0.2);
    ctx.lineTo(x + r * 0.75, y - r * 0.2);
    ctx.moveTo(x, y - r);
    ctx.lineTo(x, y + r);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(0.6, r * 0.1);
    ctx.stroke();
  }

  function drawChain(ctx, H, shoulderY, heavy) {
    var topY = shoulderY - H * 0.01;
    var drop = H * (heavy > 1 ? 0.155 : 0.125);
    ctx.beginPath();
    ctx.moveTo(-H * 0.085, topY);
    ctx.quadraticCurveTo(0, topY + drop * 2, H * 0.085, topY);
    ctx.strokeStyle = '#a87908';
    ctx.lineWidth = H * (heavy > 1 ? 0.026 : 0.016);
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#ffd94d';
    ctx.lineWidth = H * (heavy > 1 ? 0.016 : 0.009);
    ctx.setLineDash([H * 0.014, H * 0.008]);
    ctx.stroke();
    ctx.setLineDash([]);
    /* Pendant */
    var py = topY + drop + H * 0.012;
    circle(ctx, 0, py, H * (heavy > 1 ? 0.034 : 0.026));
    ctx.fillStyle = radial(ctx, -H * 0.01, py - H * 0.01, H * 0.004, H * 0.036,
      [[0, '#fff3b0'], [0.6, '#e8b81e'], [1, '#a87908']]);
    ctx.fill();
    ctx.strokeStyle = '#8a6508';
    ctx.lineWidth = Math.max(1, H * 0.005);
    ctx.stroke();
    ctx.fillStyle = '#8a6508';
    ctx.font = 'bold ' + Math.round(H * (heavy > 1 ? 0.04 : 0.03)) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('$', 0, py + H * 0.002);
  }

  function drawArms(ctx, H, O, shoulderY, hipY, torsoTopW, t, mood) {
    [-1, 1].forEach(function (side) {
      var sx = side * torsoTopW * 0.46;
      var sy = shoulderY + H * 0.025;
      var px, py;
      var sway = Math.sin(t * 2.2 + (side > 0 ? Math.PI : 0)) * H * 0.008;
      if (mood === 'celebrate') {
        px = side * H * 0.255;
        py = shoulderY - H * 0.20 + Math.sin(t * 9 + (side > 0 ? Math.PI : 0)) * H * 0.022;
      } else if (mood === 'happy') {
        px = side * H * 0.27;
        py = shoulderY - H * 0.085 + sway;
      } else if (mood === 'sad') {
        px = side * H * 0.20;
        py = hipY + H * 0.09;
      } else {
        px = side * H * 0.235;
        py = hipY + H * 0.015 + sway;
      }
      var ex = (sx + px) / 2 + side * H * 0.045;   /* elbow bowed out */
      var ey = (sy + py) / 2 + H * 0.015;
      var mx = sx + (px - sx) * 0.58;              /* sleeve cuff point */
      var my = sy + (py - sy) * 0.58;

      /* Sleeve (upper arm) */
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(ex, ey, mx, my);
      ctx.strokeStyle = O.armor ? '#d9a514' : shade(O.top, -8);
      ctx.lineWidth = H * 0.072;
      ctx.lineCap = 'round';
      ctx.stroke();
      if (O.goldTrim || O.royal || O.armor) {
        circle(ctx, mx, my, H * 0.038);
        ctx.strokeStyle = '#e8b81e';
        ctx.lineWidth = H * 0.012;
        ctx.stroke();
      }
      /* Fur forearm */
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(px, py);
      ctx.strokeStyle = '#e0a04a';
      ctx.lineWidth = H * 0.052;
      ctx.stroke();

      /* Wristband / watch on the left arm */
      if (side < 0 && (O.wristband || O.watch)) {
        var wx = mx + (px - mx) * 0.55;
        var wy = my + (py - my) * 0.55;
        if (O.wristband) {
          circle(ctx, wx, wy, H * 0.032);
          ctx.strokeStyle = '#d23b3b';
          ctx.lineWidth = H * 0.026;
          ctx.stroke();
          circle(ctx, wx, wy, H * 0.032);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = H * 0.007;
          ctx.stroke();
        } else {
          circle(ctx, wx, wy, H * 0.034);
          ctx.strokeStyle = O.watch === 'silver' ? '#9fb2c1' : '#a87908';
          ctx.lineWidth = H * 0.02;
          ctx.stroke();
          circle(ctx, wx, wy - H * 0.01, H * 0.026);
          ctx.fillStyle = O.watch === 'diamond' ? '#dff4ff' : '#fff8e6';
          ctx.fill();
          ctx.strokeStyle = O.watch === 'silver' ? '#7d93a5' : '#c9920e';
          ctx.lineWidth = H * 0.008;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(wx, wy - H * 0.01);
          ctx.lineTo(wx, wy - H * 0.028);
          ctx.moveTo(wx, wy - H * 0.01);
          ctx.lineTo(wx + H * 0.014, wy - H * 0.004);
          ctx.strokeStyle = '#333';
          ctx.lineWidth = Math.max(1, H * 0.004);
          ctx.stroke();
          if (O.watch === 'diamond') drawGem(ctx, wx, wy - H * 0.01, H * 0.011, '#bfe9ff');
        }
      }

      /* Paw with toe lines */
      circle(ctx, px, py, H * 0.042);
      ctx.fillStyle = radial(ctx, px - H * 0.012, py - H * 0.012, H * 0.005, H * 0.045,
        [[0, '#f6c26e'], [1, '#dd9c42']]);
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = Math.max(1, H * 0.004);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(146,90,25,0.65)';
      ctx.lineWidth = Math.max(1, H * 0.0045);
      [-0.016, 0, 0.016].forEach(function (off) {
        ctx.beginPath();
        ctx.moveTo(px + off * H, py - H * 0.03);
        ctx.lineTo(px + off * H, py - H * 0.014);
        ctx.stroke();
      });
    });
  }

  /* ---------------- head: same lion at every level ---------------- */
  function maneLayer(ctx, cy, R, petals, rot, inner, outer, edge) {
    var g = radial(ctx, 0, cy - R * 0.25, R * 0.15, R * 1.12,
      [[0, inner], [0.65, outer], [1, edge]]);
    ctx.fillStyle = g;
    ctx.strokeStyle = 'rgba(96,54,12,0.45)';
    ctx.lineWidth = Math.max(1, R * 0.035);
    for (var i = 0; i < petals; i++) {
      var a = rot + (i / petals) * Math.PI * 2;
      var wobble = 1 + Math.sin(i * 2.7) * 0.05;
      ellipse(ctx, Math.cos(a) * R * 0.80 * wobble, cy + Math.sin(a) * R * 0.80 * wobble,
        R * 0.34, R * 0.215, a);
      ctx.fill();
      ctx.stroke();
    }
    circle(ctx, 0, cy, R * 0.84);
    ctx.fill();
  }

  function drawHead(ctx, H, O, cy, maneR, faceR, t, mood) {
    /* Layered scalloped mane */
    maneLayer(ctx, cy, maneR, 18, 0.10, '#c97e2c', '#a35f1a', '#7c4510');
    maneLayer(ctx, cy, maneR * 0.86, 16, 0.10 + Math.PI / 16, '#e09a3e', '#bd7422', '#8a5214');
    maneLayer(ctx, cy, maneR * 0.72, 14, 0.10, '#f0b45e', '#d18a30', '#a35f1a');

    /* Ears tucked inside the mane */
    [-1, 1].forEach(function (side) {
      var ex = side * faceR * 0.80;
      var ey = cy - faceR * 0.78;
      circle(ctx, ex, ey, faceR * 0.30);
      ctx.fillStyle = grad(ctx, ex, ey - faceR * 0.3, ex, ey + faceR * 0.3,
        [[0, '#e8a94e'], [1, '#c97e2c']]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(96,54,12,0.5)';
      ctx.lineWidth = Math.max(1, H * 0.005);
      ctx.stroke();
      circle(ctx, ex, ey + faceR * 0.03, faceR * 0.17);
      ctx.fillStyle = '#f2a7a0';
      ctx.fill();
      circle(ctx, ex, ey + faceR * 0.05, faceR * 0.10);
      ctx.fillStyle = '#e58a84';
      ctx.fill();
    });

    /* Face */
    circle(ctx, 0, cy, faceR);
    ctx.fillStyle = radial(ctx, -faceR * 0.3, cy - faceR * 0.35, faceR * 0.1, faceR * 1.15,
      [[0, '#ffd98f'], [0.55, '#f6bd63'], [1, '#e8a94e']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(146,90,25,0.45)';
    ctx.lineWidth = Math.max(1, H * 0.005);
    ctx.stroke();

    /* Forehead tuft */
    for (var i = -1; i <= 1; i++) {
      ellipse(ctx, i * faceR * 0.20, cy - faceR * 0.92, faceR * 0.16, faceR * 0.24, i * 0.5);
      ctx.fillStyle = '#d18a30';
      ctx.fill();
    }

    /* Blush cheeks */
    [-1, 1].forEach(function (side) {
      ellipse(ctx, side * faceR * 0.66, cy + faceR * 0.30, faceR * 0.20, faceR * 0.12);
      ctx.fillStyle = 'rgba(244,130,110,0.38)';
      ctx.fill();
    });

    drawEyes(ctx, H, O, cy, faceR, t, mood);
    drawMuzzle(ctx, H, cy, faceR, mood);

    if (O.sunglasses) drawSunglasses(ctx, H, cy, faceR, O.sunglasses === 'gold');
    if (O.crown) drawCrown(ctx, H, cy - faceR * 0.98, faceR, O.crown === 'diamond', t);
  }

  function drawEyes(ctx, H, O, cy, faceR, t, mood) {
    var blinkPhase = t % 3.4;
    var blink = blinkPhase < 0.12 ? Math.sin((blinkPhase / 0.12) * Math.PI) : 0;
    var eyeY = cy - faceR * 0.10;
    [-1, 1].forEach(function (side) {
      var ex = side * faceR * 0.40;
      /* Strong brow */
      ctx.beginPath();
      var browY = eyeY - faceR * 0.34 - (mood === 'happy' || mood === 'celebrate' ? faceR * 0.05 : 0);
      var innerDy = mood === 'sad' ? -faceR * 0.09 : faceR * 0.02;
      ctx.moveTo(ex - side * faceR * 0.20, browY + innerDy);
      ctx.quadraticCurveTo(ex, browY - faceR * 0.10, ex + side * faceR * 0.22, browY + faceR * 0.03);
      ctx.strokeStyle = '#7c4a14';
      ctx.lineWidth = faceR * 0.085;
      ctx.lineCap = 'round';
      ctx.stroke();

      if (O.sunglasses) return; /* eyes hidden behind shades */

      var open = 1 - blink * 0.92;
      if (mood === 'sad') open = Math.min(open, 0.72);
      /* White */
      ellipse(ctx, ex, eyeY, faceR * 0.175, faceR * 0.215 * open);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = 'rgba(96,54,12,0.55)';
      ctx.lineWidth = Math.max(1, H * 0.004);
      ctx.stroke();
      if (open > 0.25) {
        /* Iris + pupil, looking slightly up toward falling money */
        circle(ctx, ex, eyeY - faceR * 0.02, faceR * 0.115 * Math.min(1, open + 0.25));
        ctx.fillStyle = radial(ctx, ex, eyeY - faceR * 0.05, faceR * 0.02, faceR * 0.12,
          [[0, '#b06a1e'], [0.7, '#7c4510'], [1, '#4a2a08']]);
        ctx.fill();
        circle(ctx, ex, eyeY - faceR * 0.02, faceR * 0.062);
        ctx.fillStyle = '#1d1206';
        ctx.fill();
        circle(ctx, ex - faceR * 0.04, eyeY - faceR * 0.085, faceR * 0.035);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        circle(ctx, ex + faceR * 0.045, eyeY + faceR * 0.03, faceR * 0.018);
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fill();
      }
      /* Upper lash line */
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, faceR * 0.185, faceR * 0.225 * open, 0, Math.PI * 1.08, Math.PI * 1.92);
      ctx.strokeStyle = '#5e3710';
      ctx.lineWidth = faceR * 0.045;
      ctx.stroke();
    });
  }

  function drawMuzzle(ctx, H, cy, faceR, mood) {
    /* Cream muzzle */
    ellipse(ctx, 0, cy + faceR * 0.46, faceR * 0.52, faceR * 0.38);
    ctx.fillStyle = radial(ctx, 0, cy + faceR * 0.34, faceR * 0.08, faceR * 0.55,
      [[0, '#fff3d9'], [1, '#f6ddae']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(176,120,50,0.35)';
    ctx.lineWidth = Math.max(1, H * 0.004);
    ctx.stroke();

    /* Nose */
    var ny = cy + faceR * 0.30;
    ctx.beginPath();
    ctx.moveTo(-faceR * 0.20, ny - faceR * 0.06);
    ctx.quadraticCurveTo(0, ny - faceR * 0.16, faceR * 0.20, ny - faceR * 0.06);
    ctx.quadraticCurveTo(faceR * 0.16, ny + faceR * 0.13, 0, ny + faceR * 0.17);
    ctx.quadraticCurveTo(-faceR * 0.16, ny + faceR * 0.13, -faceR * 0.20, ny - faceR * 0.06);
    ctx.closePath();
    ctx.fillStyle = grad(ctx, 0, ny - faceR * 0.14, 0, ny + faceR * 0.17,
      [[0, '#c96a5e'], [1, '#9c4238']]);
    ctx.fill();
    ellipse(ctx, -faceR * 0.07, ny - faceR * 0.05, faceR * 0.07, faceR * 0.035, -0.4);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
    [-1, 1].forEach(function (side) {
      ellipse(ctx, side * faceR * 0.09, ny + faceR * 0.055, faceR * 0.035, faceR * 0.025);
      ctx.fillStyle = 'rgba(70,25,20,0.65)';
      ctx.fill();
    });

    /* Philtrum + mouth by mood */
    ctx.strokeStyle = '#8a5a2a';
    ctx.lineWidth = Math.max(1.2, faceR * 0.035);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, ny + faceR * 0.16);
    ctx.lineTo(0, ny + faceR * 0.26);
    ctx.stroke();

    var my = ny + faceR * 0.26;
    if (mood === 'happy' || mood === 'celebrate') {
      /* Open smiling mouth with tongue */
      ctx.beginPath();
      ctx.moveTo(-faceR * 0.26, my);
      ctx.quadraticCurveTo(0, my + faceR * 0.42, faceR * 0.26, my);
      ctx.quadraticCurveTo(0, my + faceR * 0.16, -faceR * 0.26, my);
      ctx.closePath();
      ctx.fillStyle = '#7c2a26';
      ctx.fill();
      ellipse(ctx, 0, my + faceR * 0.20, faceR * 0.15, faceR * 0.085);
      ctx.fillStyle = '#f28a8a';
      ctx.fill();
      /* Little fang */
      poly(ctx, [[-faceR * 0.20, my + faceR * 0.015], [-faceR * 0.12, my + faceR * 0.015],
                 [-faceR * 0.16, my + faceR * 0.10]]);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    } else if (mood === 'sad') {
      ctx.beginPath();
      ctx.moveTo(-faceR * 0.20, my + faceR * 0.16);
      ctx.quadraticCurveTo(0, my - faceR * 0.02, faceR * 0.20, my + faceR * 0.16);
      ctx.strokeStyle = '#8a5a2a';
      ctx.lineWidth = Math.max(1.5, faceR * 0.045);
      ctx.stroke();
    } else {
      /* Gentle cat-like smile: two arcs */
      [-1, 1].forEach(function (side) {
        ctx.beginPath();
        ctx.moveTo(0, my);
        ctx.quadraticCurveTo(side * faceR * 0.14, my + faceR * 0.13,
          side * faceR * 0.27, my + faceR * 0.02);
        ctx.strokeStyle = '#8a5a2a';
        ctx.lineWidth = Math.max(1.5, faceR * 0.045);
        ctx.stroke();
      });
    }

    /* Whisker dots + whiskers */
    ctx.fillStyle = 'rgba(146,90,25,0.55)';
    [-1, 1].forEach(function (side) {
      for (var r = 0; r < 2; r++) {
        for (var c = 0; c < 3; c++) {
          circle(ctx, side * faceR * (0.24 + c * 0.11),
            cy + faceR * (0.42 + r * 0.10), faceR * 0.016);
          ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(255,250,238,0.75)';
      ctx.lineWidth = Math.max(0.8, faceR * 0.02);
      for (var wLine = 0; wLine < 3; wLine++) {
        ctx.beginPath();
        ctx.moveTo(side * faceR * 0.30, cy + faceR * (0.40 + wLine * 0.09));
        ctx.quadraticCurveTo(side * faceR * 0.75, cy + faceR * (0.34 + wLine * 0.11),
          side * faceR * 1.02, cy + faceR * (0.30 + wLine * 0.14));
        ctx.stroke();
      }
    });
  }

  function drawSunglasses(ctx, H, cy, faceR, goldFrame) {
    var y = cy - faceR * 0.10;
    var w = faceR * 0.52, h = faceR * 0.42;
    ctx.strokeStyle = goldFrame ? '#c9920e' : '#1a1a1e';
    ctx.lineWidth = faceR * 0.07;
    ctx.lineCap = 'round';
    ctx.beginPath(); /* temples + bridge */
    ctx.moveTo(-faceR * 0.92, y - h * 0.28);
    ctx.lineTo(-faceR * 0.40 - w / 2, y - h * 0.28);
    ctx.moveTo(faceR * 0.92, y - h * 0.28);
    ctx.lineTo(faceR * 0.40 + w / 2, y - h * 0.28);
    ctx.moveTo(-faceR * 0.40 + w / 2, y - h * 0.30);
    ctx.quadraticCurveTo(0, y - h * 0.48, faceR * 0.40 - w / 2, y - h * 0.30);
    ctx.stroke();
    [-1, 1].forEach(function (side) {
      var x = side * faceR * 0.40 - w / 2;
      rrect(ctx, x, y - h / 2, w, h, faceR * 0.13);
      ctx.fillStyle = grad(ctx, x, y - h / 2, x + w, y + h / 2,
        [[0, '#3d4450'], [0.45, '#111318'], [1, '#23262c']]);
      ctx.fill();
      ctx.strokeStyle = goldFrame ? '#e8b81e' : '#000000';
      ctx.lineWidth = faceR * 0.045;
      ctx.stroke();
      /* Diagonal shine */
      ctx.save();
      rrect(ctx, x, y - h / 2, w, h, faceR * 0.13);
      ctx.clip();
      ctx.beginPath();
      ctx.moveTo(x + w * 0.18, y + h / 2);
      ctx.lineTo(x + w * 0.52, y - h / 2);
      ctx.lineTo(x + w * 0.72, y - h / 2);
      ctx.lineTo(x + w * 0.38, y + h / 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fill();
      ctx.restore();
    });
  }

  function drawCrown(ctx, H, baseY, faceR, diamond, t) {
    var w = faceR * 1.06;
    var h = faceR * 0.52;
    var topY = baseY - h;
    /* Points */
    var pts = [];
    var spikes = 5;
    for (var i = 0; i < spikes; i++) {
      var x = -w / 2 + (i / (spikes - 1)) * w;
      var spikeH = (i === 2 ? h : h * 0.72);
      pts.push([x, baseY - spikeH]);
      if (i < spikes - 1) pts.push([x + w / (spikes - 1) / 2, baseY - h * 0.38]);
    }
    ctx.beginPath();
    ctx.moveTo(-w / 2, baseY);
    pts.forEach(function (p) { ctx.lineTo(p[0], p[1]); });
    ctx.lineTo(w / 2, baseY);
    ctx.closePath();
    ctx.fillStyle = grad(ctx, -w / 2, topY, w / 2, baseY,
      [[0, '#f7d154'], [0.5, '#e8b81e'], [1, '#a87908']]);
    ctx.fill();
    ctx.strokeStyle = '#8a6508';
    ctx.lineWidth = Math.max(1, H * 0.005);
    ctx.stroke();
    /* Orbs on spike tips */
    for (var j = 0; j < spikes; j++) {
      var ox = -w / 2 + (j / (spikes - 1)) * w;
      var oy = baseY - (j === 2 ? h : h * 0.72) - faceR * 0.05;
      if (diamond) {
        drawGem(ctx, ox, oy, faceR * 0.085, '#bfe9ff');
      } else {
        circle(ctx, ox, oy, faceR * 0.065);
        ctx.fillStyle = radial(ctx, ox - faceR * 0.02, oy - faceR * 0.02, 1, faceR * 0.07,
          [[0, '#fff3b0'], [1, '#c9920e']]);
        ctx.fill();
      }
    }
    /* Band + jewels */
    rrect(ctx, -w / 2, baseY - faceR * 0.16, w, faceR * 0.18, faceR * 0.06);
    ctx.fillStyle = grad(ctx, 0, baseY - faceR * 0.16, 0, baseY + faceR * 0.02,
      [[0, '#ffe98a'], [1, '#c9920e']]);
    ctx.fill();
    ctx.strokeStyle = '#8a6508';
    ctx.stroke();
    var jewelColors = diamond
      ? ['#bfe9ff', '#ffffff', '#8fd8ff', '#ffffff', '#bfe9ff']
      : ['#ff5a6e', '#5ab8e8', '#ff5a6e', '#5ab8e8', '#ff5a6e'];
    for (var k = 0; k < 5; k++) {
      var jx = -w * 0.36 + k * w * 0.18;
      if (diamond || k === 2) drawGem(ctx, jx, baseY - faceR * 0.07, faceR * 0.075, jewelColors[k]);
      else {
        circle(ctx, jx, baseY - faceR * 0.07, faceR * 0.055);
        ctx.fillStyle = jewelColors[k];
        ctx.fill();
      }
    }
    if (diamond) { /* sparkles */
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 + Math.sin(t * 6) * 0.35).toFixed(2) + ')';
      ctx.lineWidth = Math.max(1, H * 0.005);
      [[-w * 0.62, topY + h * 0.2], [w * 0.62, topY + h * 0.35], [0, topY - faceR * 0.22]]
        .forEach(function (s) {
          var r = faceR * 0.11;
          ctx.beginPath();
          ctx.moveTo(s[0] - r, s[1]); ctx.lineTo(s[0] + r, s[1]);
          ctx.moveTo(s[0], s[1] - r); ctx.lineTo(s[0], s[1] + r);
          ctx.stroke();
        });
    }
  }

  /* ================================================================== *
   * drawBackground(ctx, w, h, level, t)
   * Tiered scenes: street → shop → city → luxury → supercar →
   * office skyline → palace → grand palace with stars & sparkles.
   * Cheap paths only; safe to call every frame.
   * ================================================================== */
  var SKIES = {
    1:  ['#2e2a55', '#7a4460', '#e8834f'],   /* dusk street */
    2:  ['#7ec8f2', '#bfe6fb', '#fdf3d8'],   /* morning */
    3:  ['#5db9f0', '#a8ddfa', '#fff6da'],   /* bright day */
    4:  ['#4a90d9', '#9fd0f5', '#eaf6ff'],   /* city day */
    5:  ['#2b2a5e', '#5e3a7a', '#c96a8a'],   /* luxury evening */
    6:  ['#1e1c4e', '#4a2a72', '#9a4a8a'],   /* luxury night */
    7:  ['#14122e', '#33255e', '#7a4a3a'],   /* billionaire night */
    8:  ['#3a5a8a', '#7aa8d8', '#f2d8a8'],   /* office dawn */
    9:  ['#5e2a72', '#b85a7a', '#f7c873'],   /* royal sunset */
    10: ['#1a1440', '#3a2a72', '#8a5aa8']    /* emperor night */
  };

  function drawBackground(ctx, w, h, level, t) {
    var lvl = Math.min(10, Math.max(1, Math.floor(level) || 1));
    t = t || 0;
    var groundY = h * 0.88;
    var sky = SKIES[lvl];
    ctx.fillStyle = grad(ctx, 0, 0, 0, h, [[0, sky[0]], [0.55, sky[1]], [1, sky[2]]]);
    ctx.fillRect(0, 0, w, h);

    var night = lvl === 1 || lvl >= 5 && lvl !== 8 && lvl !== 9;
    if (night) drawStars(ctx, w, h, lvl >= 9 ? 90 : 45, t);
    drawCelestial(ctx, w, h, lvl, t);
    if (lvl >= 2 && lvl <= 4 || lvl === 8) drawClouds(ctx, w, h, t);

    if (lvl >= 9) drawPalace(ctx, w, h, groundY, lvl, t);
    else {
      drawSkyline(ctx, w, h, groundY, lvl);
      if (lvl === 2 || lvl === 3) drawShop(ctx, w, h, groundY, lvl);
      if (lvl === 5 || lvl === 6) drawStringLights(ctx, w, h, t);
      if (lvl === 7) drawSupercar(ctx, w, h, groundY, t);
      if (lvl === 1) { drawLamp(ctx, w * 0.10, groundY, h); drawLamp(ctx, w * 0.90, groundY, h); }
      if (lvl === 2) drawLamp(ctx, w * 0.90, groundY, h);
    }

    drawGround(ctx, w, h, groundY, lvl);
    if (lvl === 10) drawSparkles(ctx, w, h, t);
  }

  function drawStars(ctx, w, h, count, t) {
    for (var i = 0; i < count; i++) {
      var x = rand(i * 3 + 1) * w;
      var y = rand(i * 3 + 2) * h * 0.55;
      var tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 + i * 1.7));
      ctx.globalAlpha = tw * 0.9;
      circle(ctx, x, y, 0.8 + rand(i * 3 + 3) * 1.6);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCelestial(ctx, w, h, lvl, t) {
    if (lvl === 1 || lvl >= 5 && lvl !== 8 && lvl !== 9) {
      /* Moon */
      var mx = w * 0.82, my = h * 0.13, mr = Math.min(w, h) * 0.055;
      circle(ctx, mx, my, mr * 1.9);
      ctx.fillStyle = radial(ctx, mx, my, mr * 0.5, mr * 1.9,
        [[0, 'rgba(255,246,200,0.35)'], [1, 'rgba(255,246,200,0)']]);
      ctx.fill();
      circle(ctx, mx, my, mr);
      ctx.fillStyle = '#fdf6d8';
      ctx.fill();
      circle(ctx, mx + mr * 0.42, my - mr * 0.18, mr * 0.82);
      ctx.fillStyle = SKIES[lvl][0];
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      /* Sun with soft rays */
      var sx = w * 0.82, sy = h * 0.14, sr = Math.min(w, h) * 0.065;
      circle(ctx, sx, sy, sr * 2.4);
      ctx.fillStyle = radial(ctx, sx, sy, sr * 0.4, sr * 2.4,
        [[0, 'rgba(255,226,120,0.65)'], [1, 'rgba(255,226,120,0)']]);
      ctx.fill();
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 0.05);
      ctx.strokeStyle = 'rgba(255,214,90,0.55)';
      ctx.lineWidth = sr * 0.16;
      ctx.lineCap = 'round';
      for (var i = 0; i < 8; i++) {
        var a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * sr * 1.25, Math.sin(a) * sr * 1.25);
        ctx.lineTo(Math.cos(a) * sr * 1.6, Math.sin(a) * sr * 1.6);
        ctx.stroke();
      }
      ctx.restore();
      circle(ctx, sx, sy, sr);
      ctx.fillStyle = grad(ctx, sx, sy - sr, sx, sy + sr, [[0, '#fff3b0'], [1, '#ffb83d']]);
      ctx.fill();
    }
  }

  function drawClouds(ctx, w, h, t) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (var i = 0; i < 4; i++) {
      var speed = 4 + i * 2;
      var x = ((rand(i * 7 + 1) * (w + 240) + t * speed) % (w + 240)) - 120;
      var y = h * (0.07 + rand(i * 7 + 2) * 0.16);
      var s = 0.7 + rand(i * 7 + 3) * 0.7;
      ellipse(ctx, x, y, 46 * s, 17 * s);
      ellipse(ctx, x - 30 * s, y + 5 * s, 32 * s, 13 * s);
      ellipse(ctx, x + 32 * s, y + 5 * s, 34 * s, 14 * s);
      ellipse(ctx, x + 4 * s, y - 11 * s, 30 * s, 15 * s);
      ctx.fill();
    }
  }

  function drawSkyline(ctx, w, h, groundY, lvl) {
    var palettes = {
      1: ['#3a3358', '#2e2a4a'], 2: ['#8aa8c8', '#7494b8'], 3: ['#7aa4cc', '#5e8ab8'],
      4: ['#5e84b0', '#46688f'], 5: ['#33295e', '#241c48'], 6: ['#2a2154', '#1c1740'],
      7: ['#241d48', '#181236'], 8: ['#4a6d99', '#37567d']
    };
    var pal = palettes[lvl] || palettes[4];
    var litRatio = lvl === 1 || lvl >= 5 ? 0.55 : 0.18;
    /* Far row */
    var x = -10, i = 0;
    while (x < w + 10) {
      var bw = w * (0.10 + rand(i * 11 + lvl) * 0.09);
      var bh = h * (0.26 + rand(i * 11 + 5 + lvl) * 0.30);
      ctx.fillStyle = pal[1];
      ctx.globalAlpha = 0.75;
      ctx.fillRect(x, groundY - bh, bw, bh);
      ctx.globalAlpha = 1;
      x += bw + w * 0.012;
      i++;
    }
    /* Near row with windows */
    x = -6; i = 0;
    while (x < w + 6) {
      var bw2 = w * (0.13 + rand(i * 17 + 3 + lvl) * 0.10);
      var bh2 = h * (0.20 + rand(i * 17 + 8 + lvl) * 0.34);
      var by = groundY - bh2;
      ctx.fillStyle = grad(ctx, x, by, x + bw2, by, [[0, pal[0]], [1, pal[1]]]);
      ctx.fillRect(x, by, bw2, bh2);
      if (lvl >= 4) { /* rooftop detail */
        ctx.fillRect(x + bw2 * 0.3, by - h * 0.018, bw2 * 0.4, h * 0.018);
        ctx.strokeStyle = pal[1];
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + bw2 * 0.5, by - h * 0.018);
        ctx.lineTo(x + bw2 * 0.5, by - h * 0.05);
        ctx.stroke();
        circle(ctx, x + bw2 * 0.5, by - h * 0.052, 2.5);
        ctx.fillStyle = lvl >= 5 ? '#ff5a6e' : '#c8d8e8';
        ctx.fill();
      }
      var cols = Math.max(2, Math.floor(bw2 / 22));
      var rows = Math.max(3, Math.floor(bh2 / 30));
      for (var c = 0; c < cols; c++) {
        for (var r = 0; r < rows; r++) {
          var lit = rand(i * 131 + c * 17 + r * 7 + lvl) < litRatio;
          ctx.fillStyle = lit ? 'rgba(255,214,110,0.92)' : 'rgba(190,220,245,0.30)';
          ctx.fillRect(
            x + 6 + c * ((bw2 - 12) / cols),
            by + 8 + r * ((bh2 - 16) / rows),
            Math.max(3, (bw2 - 12) / cols - 6),
            Math.max(4, (bh2 - 16) / rows - 8));
        }
      }
      x += bw2 + w * 0.015;
      i++;
    }
  }

  function drawShop(ctx, w, h, groundY, lvl) {
    var shopW = w * 0.86, shopX = (w - shopW) / 2;
    var shopTop = h * 0.50, shopH = groundY - shopTop;
    /* Shop front */
    ctx.fillStyle = lvl === 3 ? '#fdf6e8' : '#f2e2c8';
    ctx.fillRect(shopX, shopTop, shopW, shopH);
    ctx.strokeStyle = 'rgba(120,90,50,0.4)';
    ctx.lineWidth = 2;
    ctx.strokeRect(shopX, shopTop, shopW, shopH);
    /* Sign */
    rrect(ctx, shopX + shopW * 0.18, shopTop - h * 0.055, shopW * 0.64, h * 0.05, 8);
    ctx.fillStyle = lvl === 3 ? '#1e7a4a' : '#b85a2a';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold ' + Math.round(h * 0.028) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(lvl === 3 ? '🦁 SHERU SHOP' : 'SHERU STORE', w / 2, shopTop - h * 0.029);
    /* Striped awning */
    var awY = shopTop + h * 0.015, awH = h * 0.055;
    var stripes = 10;
    for (var i = 0; i < stripes; i++) {
      var sx = shopX - w * 0.02 + i * ((shopW + w * 0.04) / stripes);
      ctx.fillStyle = i % 2 ? '#ffffff' : (lvl === 3 ? '#1e9a5a' : '#e8834f');
      ctx.beginPath();
      ctx.moveTo(sx, awY);
      ctx.lineTo(sx + (shopW + w * 0.04) / stripes, awY);
      ctx.lineTo(sx + (shopW + w * 0.04) / stripes - 4, awY + awH);
      ctx.lineTo(sx + 4, awY + awH);
      ctx.closePath();
      ctx.fill();
      circle(ctx, sx + (shopW + w * 0.04) / stripes / 2, awY + awH, (shopW / stripes) * 0.28);
      ctx.fill();
    }
    /* Windows with goods */
    [-1, 1].forEach(function (side) {
      var wx = w / 2 + side * shopW * 0.27 - shopW * 0.16;
      var wy = shopTop + h * 0.11;
      rrect(ctx, wx, wy, shopW * 0.32, shopH * 0.52, 6);
      ctx.fillStyle = 'rgba(170,220,245,0.75)';
      ctx.fill();
      ctx.strokeStyle = '#8a6a42';
      ctx.lineWidth = 3;
      ctx.stroke();
      var goods = ['#e85a5a', '#f2b83d', '#5ab87a', '#5a8ae8', '#c95ae8', '#f28a4a'];
      for (var gI = 0; gI < 6; gI++) {
        rrect(ctx, wx + 8 + (gI % 3) * shopW * 0.10,
          wy + shopH * 0.10 + Math.floor(gI / 3) * shopH * 0.24,
          shopW * 0.075, shopH * 0.17, 3);
        ctx.fillStyle = goods[gI];
        ctx.fill();
      }
    });
    /* Door */
    rrect(ctx, w / 2 - shopW * 0.07, shopTop + h * 0.13, shopW * 0.14, shopH * 0.66, 6);
    ctx.fillStyle = '#7a4a22';
    ctx.fill();
    circle(ctx, w / 2 + shopW * 0.045, shopTop + h * 0.13 + shopH * 0.34, 4);
    ctx.fillStyle = '#e8b81e';
    ctx.fill();
  }

  function drawStringLights(ctx, w, h, t) {
    for (var row = 0; row < 2; row++) {
      var y0 = h * (0.30 + row * 0.13);
      ctx.strokeStyle = 'rgba(20,16,40,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.quadraticCurveTo(w / 2, y0 + h * 0.07, w, y0);
      ctx.stroke();
      var colors = ['#ffd94d', '#ff8ab0', '#8ad8ff', '#a8ffb0', '#ffb36b'];
      for (var i = 0; i <= 12; i++) {
        var u = i / 12;
        var x = u * w;
        var y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * (y0 + h * 0.07) + u * u * y0;
        var tw = 0.6 + 0.4 * Math.sin(t * 3 + i * 1.3 + row * 2);
        circle(ctx, x, y + 7, 9);
        ctx.fillStyle = colors[i % colors.length];
        ctx.globalAlpha = 0.25 * tw;
        ctx.fill();
        ctx.globalAlpha = 1;
        circle(ctx, x, y + 7, 4);
        ctx.fillStyle = colors[i % colors.length];
        ctx.fill();
      }
    }
  }

  function drawLamp(ctx, x, groundY, h) {
    var topY = groundY - h * 0.34;
    circle(ctx, x, topY, h * 0.075);
    ctx.fillStyle = radial(ctx, x, topY, 4, h * 0.075,
      [[0, 'rgba(255,226,140,0.75)'], [1, 'rgba(255,226,140,0)']]);
    ctx.fill();
    ctx.strokeStyle = '#26223e';
    ctx.lineWidth = Math.max(3, h * 0.007);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, groundY);
    ctx.lineTo(x, topY);
    ctx.stroke();
    rrect(ctx, x - h * 0.016, topY - h * 0.026, h * 0.032, h * 0.04, 5);
    ctx.fillStyle = '#ffe28c';
    ctx.fill();
    ctx.strokeStyle = '#26223e';
    ctx.lineWidth = 2;
    ctx.stroke();
    poly(ctx, [[x - h * 0.024, topY - h * 0.026], [x + h * 0.024, topY - h * 0.026],
               [x, topY - h * 0.048]]);
    ctx.fillStyle = '#26223e';
    ctx.fill();
  }

  function drawSupercar(ctx, w, h, groundY, t) {
    var carW = w * 0.92, carX = (w - carW) / 2;
    var wheelR = carW * 0.075;
    var baseY = groundY - wheelR * 0.55;
    /* Under-glow */
    ellipse(ctx, w / 2, groundY + 4, carW * 0.48, h * 0.018);
    ctx.fillStyle = 'rgba(255,190,60,0.30)';
    ctx.fill();
    /* Body */
    ctx.beginPath();
    ctx.moveTo(carX, baseY);
    ctx.quadraticCurveTo(carX + carW * 0.02, baseY - carW * 0.075, carX + carW * 0.16, baseY - carW * 0.09);
    ctx.quadraticCurveTo(carX + carW * 0.30, baseY - carW * 0.185, carX + carW * 0.48, baseY - carW * 0.19);
    ctx.quadraticCurveTo(carX + carW * 0.66, baseY - carW * 0.185, carX + carW * 0.80, baseY - carW * 0.10);
    ctx.quadraticCurveTo(carX + carW * 0.97, baseY - carW * 0.075, carX + carW, baseY - carW * 0.03);
    ctx.lineTo(carX + carW, baseY);
    ctx.closePath();
    ctx.fillStyle = grad(ctx, carX, baseY - carW * 0.19, carX, baseY,
      [[0, '#4a3a1e'], [0.35, '#241c10'], [1, '#0e0b06']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232,184,30,0.85)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    /* Glass cabin */
    ctx.beginPath();
    ctx.moveTo(carX + carW * 0.33, baseY - carW * 0.10);
    ctx.quadraticCurveTo(carX + carW * 0.42, baseY - carW * 0.175, carX + carW * 0.52, baseY - carW * 0.175);
    ctx.quadraticCurveTo(carX + carW * 0.64, baseY - carW * 0.17, carX + carW * 0.72, baseY - carW * 0.10);
    ctx.closePath();
    ctx.fillStyle = grad(ctx, carX, baseY - carW * 0.18, carX, baseY - carW * 0.10,
      [[0, '#bfe6fb'], [1, '#3a5a7a']]);
    ctx.fill();
    /* Gold side stripe + door line */
    ctx.strokeStyle = '#e8b81e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(carX + carW * 0.06, baseY - carW * 0.045);
    ctx.quadraticCurveTo(carX + carW * 0.5, baseY - carW * 0.075, carX + carW * 0.94, baseY - carW * 0.04);
    ctx.stroke();
    /* Headlight beam */
    var beam = 0.35 + Math.sin(t * 2.5) * 0.08;
    poly(ctx, [[carX + carW * 0.985, baseY - carW * 0.045],
               [w, baseY - carW * 0.10], [w, baseY + carW * 0.01]]);
    ctx.fillStyle = 'rgba(255,240,180,' + beam.toFixed(2) + ')';
    ctx.fill();
    ellipse(ctx, carX + carW * 0.965, baseY - carW * 0.05, carW * 0.028, carW * 0.014, -0.2);
    ctx.fillStyle = '#fff6c8';
    ctx.fill();
    /* Wheels */
    [0.20, 0.80].forEach(function (u) {
      var wx = carX + carW * u, wy = baseY;
      circle(ctx, wx, wy, wheelR);
      ctx.fillStyle = '#0a0a0c';
      ctx.fill();
      circle(ctx, wx, wy, wheelR * 0.58);
      ctx.fillStyle = grad(ctx, wx, wy - wheelR, wx, wy + wheelR,
        [[0, '#ffe98a'], [1, '#a87908']]);
      ctx.fill();
      ctx.strokeStyle = '#5e4506';
      ctx.lineWidth = 2.5;
      for (var s = 0; s < 5; s++) {
        var a = (s / 5) * Math.PI * 2 + 0.4;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + Math.cos(a) * wheelR * 0.55, wy + Math.sin(a) * wheelR * 0.55);
        ctx.stroke();
      }
      circle(ctx, wx, wy, wheelR * 0.16);
      ctx.fillStyle = '#2a2a2e';
      ctx.fill();
    });
  }

  function drawPalace(ctx, w, h, groundY, lvl, t) {
    var grand = lvl === 10;
    var wall = grand ? '#3d2c63' : '#6e4460';
    var wallDark = grand ? '#2c1f4c' : '#54334a';
    var gold = '#e8b81e';
    /* Main hall */
    var hallW = w * 0.94, hallX = (w - hallW) / 2, hallTop = h * 0.34;
    ctx.fillStyle = grad(ctx, hallX, hallTop, hallX + hallW, hallTop,
      [[0, wallDark], [0.5, wall], [1, wallDark]]);
    ctx.fillRect(hallX, hallTop, hallW, groundY - hallTop);
    /* Central dome + side domes */
    [[0.5, 0.30, 0.20], [0.14, 0.17, 0.12], [0.86, 0.17, 0.12]].forEach(function (d) {
      var dx = w * d[0], dr = w * d[1] * 0.5, dTop = hallTop - h * d[2];
      ctx.beginPath();
      ctx.moveTo(dx - dr, hallTop);
      ctx.quadraticCurveTo(dx - dr, dTop + h * 0.02, dx, dTop);
      ctx.quadraticCurveTo(dx + dr, dTop + h * 0.02, dx + dr, hallTop);
      ctx.closePath();
      ctx.fillStyle = grad(ctx, dx - dr, 0, dx + dr, 0,
        [[0, '#a87908'], [0.5, '#f2c93d'], [1, '#8a6508']]);
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,60,6,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = gold;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(dx, dTop);
      ctx.lineTo(dx, dTop - h * 0.035);
      ctx.stroke();
      circle(ctx, dx, dTop - h * 0.042, 4.5);
      ctx.fillStyle = '#ffe98a';
      ctx.fill();
      if (grand) drawGem(ctx, dx, dTop - h * 0.07, 7, '#bfe9ff');
    });
    /* Minarets */
    [0.045, 0.955].forEach(function (u) {
      var tx = w * u, tw = w * 0.055;
      ctx.fillStyle = wallDark;
      ctx.fillRect(tx - tw / 2, h * 0.30, tw, groundY - h * 0.30);
      poly(ctx, [[tx - tw * 0.75, h * 0.30], [tx + tw * 0.75, h * 0.30], [tx, h * 0.20]]);
      ctx.fillStyle = gold;
      ctx.fill();
      rrect(ctx, tx - tw * 0.22, h * 0.40, tw * 0.44, h * 0.05, 6);
      ctx.fillStyle = 'rgba(255,226,140,0.95)';
      ctx.fill();
    });
    /* Arched windows */
    for (var i = 0; i < 5; i++) {
      var wx = hallX + hallW * (0.10 + i * 0.20) - w * 0.045;
      var wy = hallTop + h * 0.10;
      ctx.beginPath();
      ctx.moveTo(wx, wy + h * 0.14);
      ctx.lineTo(wx, wy + h * 0.035);
      ctx.quadraticCurveTo(wx + w * 0.045, wy - h * 0.03, wx + w * 0.09, wy + h * 0.035);
      ctx.lineTo(wx + w * 0.09, wy + h * 0.14);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,226,140,0.92)';
      ctx.fill();
      ctx.strokeStyle = gold;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    /* Columns */
    for (var c = 0; c < 6; c++) {
      var cxp = hallX + hallW * (0.06 + c * 0.176);
      ctx.fillStyle = grand ? '#54407f' : '#7d5570';
      ctx.fillRect(cxp, hallTop + h * 0.02, w * 0.028, groundY - hallTop - h * 0.02);
      ctx.fillStyle = gold;
      ctx.fillRect(cxp - 2, hallTop + h * 0.02, w * 0.028 + 4, 5);
    }
    /* Grand arch doorway */
    ctx.beginPath();
    ctx.moveTo(w * 0.40, groundY);
    ctx.lineTo(w * 0.40, h * 0.56);
    ctx.quadraticCurveTo(w * 0.5, h * 0.44, w * 0.60, h * 0.56);
    ctx.lineTo(w * 0.60, groundY);
    ctx.closePath();
    ctx.fillStyle = grand ? '#1c1436' : '#3a2436';
    ctx.fill();
    ctx.strokeStyle = gold;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    if (grand) {
      circle(ctx, w / 2, h * 0.52, w * 0.16);
      ctx.fillStyle = radial(ctx, w / 2, h * 0.52, 4, w * 0.16,
        [[0, 'rgba(255,226,140,0.5)'], [1, 'rgba(255,226,140,0)']]);
      ctx.fill();
    }
  }

  function drawGround(ctx, w, h, groundY, lvl) {
    var palettes = {
      1: ['#4a4258', '#332e42'], 2: ['#9ab87a', '#7a9a5e'], 3: ['#a8c488', '#86a868'],
      4: ['#6d7d8f', '#525f70'], 5: ['#3a3055', '#2a2342'], 6: ['#322a52', '#241d40'],
      7: ['#2a2248', '#1d1836'], 8: ['#5d7086', '#47586c'], 9: ['#8e2434', '#6e1a28'],
      10: ['#4a2a5e', '#351e47']
    };
    var pal = palettes[lvl] || palettes[4];
    ctx.fillStyle = grad(ctx, 0, groundY, 0, h, [[0, pal[0]], [1, pal[1]]]);
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = lvl >= 9 ? 'rgba(232,184,30,0.85)' : 'rgba(255,255,255,0.35)';
    ctx.fillRect(0, groundY, w, 3);
    if (lvl >= 9) {
      /* Red / purple carpet with gold edges */
      poly(ctx, [[w * 0.36, groundY], [w * 0.64, groundY], [w * 0.78, h], [w * 0.22, h]]);
      ctx.fillStyle = lvl === 10 ? 'rgba(110,40,140,0.85)' : 'rgba(160,36,52,0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,184,30,0.9)';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      /* Pavement slabs */
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2;
      for (var i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo((w / 6) * i, groundY + 4);
        ctx.lineTo((w / 6) * i - w * 0.03, h);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, groundY + (h - groundY) * 0.5);
      ctx.lineTo(w, groundY + (h - groundY) * 0.5);
      ctx.stroke();
      if (lvl === 1) { /* street props: crates + puddle shine */
        ctx.fillStyle = '#5a4a38';
        ctx.fillRect(w * 0.04, groundY - h * 0.045, w * 0.11, h * 0.045);
        ctx.fillRect(w * 0.065, groundY - h * 0.082, w * 0.085, h * 0.04);
        ctx.strokeStyle = 'rgba(30,22,14,0.6)';
        ctx.strokeRect(w * 0.04, groundY - h * 0.045, w * 0.11, h * 0.045);
        ellipse(ctx, w * 0.82, groundY + (h - groundY) * 0.45, w * 0.10, h * 0.014);
        ctx.fillStyle = 'rgba(255,180,120,0.35)';
        ctx.fill();
      }
    }
  }

  function drawSparkles(ctx, w, h, t) {
    var colors = ['#ffd94d', '#ff8ab0', '#8ad8ff', '#a8ffb0', '#ffffff'];
    for (var i = 0; i < 36; i++) {
      var fall = (rand(i * 13 + 1) + t * 0.045 * (0.6 + rand(i * 13 + 2))) % 1;
      var x = rand(i * 13 + 3) * w + Math.sin(t * 2 + i) * 8;
      var y = fall * h;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * 2 + i * 1.3);
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(-4, -1.6, 8, 3.2);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  SB.character = {
    draw: draw,
    drawBackground: drawBackground
  };
})();
