// Turbo Picnic Grand Prix — canvas renderer. Every screen (title, track
// and cup select, garage with championship standings, the race itself and
// results) is drawn here from live game state; the screenshots in the
// dossier are real frames of this code.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};
  var FONT = '"Noto Sans", "Segoe UI", system-ui, sans-serif';

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(ctx, str, x, y, size, color, align, weight) {
    ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT;
    if (size >= 20) { ctx.shadowColor = 'rgba(10,16,24,0.45)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2; }
    else { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; }
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }
  function panel(ctx, x, y, w, h, fill) {
    ctx.save();
    ctx.shadowColor = 'rgba(20,30,20,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    rr(ctx, x, y, w, h, 18); ctx.fillStyle = fill || 'rgba(255,252,244,0.96)'; ctx.fill();
    ctx.restore();
  }
  function gingham(ctx, W, H, base, alt) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = alt;
    var s = 64;
    for (var y = 0; y < H / s; y++) for (var x = 0; x < W / s; x++) {
      if ((x + y) % 2 === 0) ctx.fillRect(x * s, y * s, s, s);
    }
  }
  function statBar(ctx, x, y, w, label, value, max, color, dark) {
    text(ctx, label, x, y, 13, dark ? '#b9c4d4' : '#5a5348', 'left', 700);
    rr(ctx, x + 74, y - 6, w, 12, 6); ctx.fillStyle = dark ? 'rgba(255,255,255,0.16)' : '#e7dfcf'; ctx.fill();
    rr(ctx, x + 74, y - 6, w * Math.min(1, value / max), 12, 6); ctx.fillStyle = color; ctx.fill();
    text(ctx, String(value), x + 82 + w, y, 13, dark ? '#ffffff' : '#33302a', 'left', 800);
  }

  // Miniature circuit outline for select cards and the minimap.
  var geomCache = {};
  function miniTrack(ctx, track, reversed, cx, cy, scale, roadColor, edgeColor) {
    var key = track.id + (reversed ? 'r' : 'f');
    if (!geomCache[key]) geomCache[key] = TP.buildTrack(track, reversed);
    var geom = geomCache[key];
    ctx.save();
    ctx.translate(cx, cy); ctx.scale(scale, scale);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    [[Math.max(geom.halfWidth * 2 + 26, 11 / scale), edgeColor],
     [Math.max(geom.halfWidth * 2, 7.5 / scale), roadColor]].forEach(function (pass) {
      ctx.beginPath();
      geom.points.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.closePath();
      ctx.strokeStyle = pass[1]; ctx.lineWidth = pass[0]; ctx.stroke();
    });
    ctx.restore();
    return geom;
  }

  // Fit a whole circuit outline inside a box, returns the scale used.
  function miniTrackFit(ctx, track, reversed, cx, cy, maxW, maxH, roadColor, edgeColor) {
    var key = track.id + (reversed ? 'r' : 'f');
    if (!geomCache[key]) geomCache[key] = TP.buildTrack(track, reversed);
    var geom = geomCache[key];
    if (!geom.bounds) {
      var xs = geom.points.map(function (p) { return p.x; });
      var ys = geom.points.map(function (p) { return p.y; });
      geom.bounds = { x: Math.max.apply(null, xs.map(Math.abs)), y: Math.max.apply(null, ys.map(Math.abs)) };
    }
    var scale = Math.min(maxW / (geom.bounds.x * 2 + 160), maxH / (geom.bounds.y * 2 + 160));
    miniTrack(ctx, track, reversed, cx, cy, scale, roadColor, edgeColor);
    return scale;
  }

  function drawKart(ctx, kart, scale) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.rotate(kart.heading);
    ctx.scale(scale, scale);
    var c = kart.racer.color, a = kart.racer.accent;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(2, 5, 24, 15, 0, 0, Math.PI * 2); ctx.fill();
    // wheels
    ctx.fillStyle = '#26242c';
    [[13, -14], [13, 14], [-14, -15], [-14, 15]].forEach(function (w) {
      rr(ctx, w[0] - 7, w[1] - 5, 14, 10, 4); ctx.fill();
    });
    // body
    rr(ctx, -22, -14, 46, 28, 11); ctx.fillStyle = c; ctx.fill();
    rr(ctx, 4, -11, 20, 22, 8); ctx.fillStyle = a; ctx.fill();
    // nose stripe + number roundel
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(13, 0, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, String(kart.slot + 1), 13, 1, 11, '#26242c', 'center', 900);
    // driver: helmet + scarf
    ctx.fillStyle = a;
    ctx.beginPath(); ctx.arc(-4, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(-4, 0, 10, Math.PI * 0.9, Math.PI * 1.9); ctx.fill();
    ctx.fillStyle = '#ffe0bd';
    ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, Math.PI * 2); ctx.fill();
    // picnic basket on the back, items poking out, sagging with weight
    var sag = Math.min(4, kart.basketKg * 0.8);
    rr(ctx, -34, -12 + sag, 15, 24, 4); ctx.fillStyle = '#a9743f'; ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 2;
    for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-34, -6 + i * 7 + sag); ctx.lineTo(-19, -6 + i * 7 + sag); ctx.stroke(); }
    kart.basket.forEach(function (id, bi) {
      var item = TP.itemById(id);
      ctx.fillStyle = item.color;
      ctx.beginPath(); ctx.arc(-30 + bi * 5, -10 + sag - (bi % 2) * 3, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
    });
    if (kart.shieldTimer > 0) {
      ctx.strokeStyle = 'rgba(120,220,255,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(-2, 0, 34, 0, Math.PI * 2); ctx.stroke();
    }
    if (kart.boostTimer > 0) {
      ctx.fillStyle = 'rgba(255,150,40,0.85)';
      ctx.beginPath();
      ctx.moveTo(-36, -7); ctx.lineTo(-58 - Math.random() * 14, 0); ctx.lineTo(-36, 7);
      ctx.closePath(); ctx.fill();
    }
    if (kart.drifting) {
      ctx.fillStyle = kart.driftCharge > 1.4 ? '#ffd60a' : kart.driftCharge > 0.45 ? '#48cae4' : '#ffffff';
      [-16, 16].forEach(function (wy) {
        ctx.beginPath(); ctx.arc(-16, wy, 4 + Math.random() * 3, 0, Math.PI * 2); ctx.fill();
      });
    }
    ctx.restore();
    if (kart.stormTimer > 0) {
      ctx.save(); ctx.translate(kart.x, kart.y - 52);
      ctx.fillStyle = 'rgba(70,80,110,0.95)';
      [[-16, 4, 15], [0, -4, 19], [17, 4, 14]].forEach(function (b) {
        ctx.beginPath(); ctx.arc(b[0], b[1], b[2], 0, Math.PI * 2); ctx.fill();
      });
      ctx.strokeStyle = '#7ec8f7'; ctx.lineWidth = 2.4;
      for (var r = 0; r < 6; r++) {
        var rx = -20 + r * 8, ry = 14 + (r % 2) * 6;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 3, ry + 9); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ---------- title screen ----------
  function titleText(ctx, str, x, y, size, stops) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.032);
    ctx.transform(1, 0, -0.09, 1, 0, 0);
    ctx.font = '900 ' + size + 'px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    // chromatic speed layers, then a fat ink outline, then gradient fill
    ctx.fillStyle = 'rgba(227,63,78,0.85)';
    ctx.fillText(str, 5, 5);
    ctx.fillStyle = 'rgba(72,202,228,0.75)';
    ctx.fillText(str, -5, -3);
    ctx.strokeStyle = '#141824'; ctx.lineWidth = size * 0.16;
    ctx.strokeText(str, 0, 0);
    var grad = ctx.createLinearGradient(0, -size * 0.55, 0, size * 0.55);
    stops.forEach(function (st) { grad.addColorStop(st[0], st[1]); });
    ctx.fillStyle = grad;
    ctx.fillText(str, 0, 0);
    // gloss sweep
    ctx.save();
    ctx.beginPath(); ctx.rect(-size * 4.4, -size * 0.55, size * 8.8, size * 0.34); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillText(str, 0, 0);
    ctx.restore();
    ctx.restore();
  }
  function drawTitle(ctx, W, H, app) {
    if (!app.use3D) {
      gingham(ctx, W, H, '#f7ead2', '#f3dfc0');
      ctx.save(); ctx.globalAlpha = 0.16;
      miniTrack(ctx, TP.trackById('grand-picnic-finale'), false, W * 0.82, H * 0.34, 0.42, '#403e4a', '#ffffff');
      miniTrack(ctx, TP.trackById('pretzel-pier'), true, W * 0.14, H * 0.78, 0.34, '#c49a68', '#8a5a2b');
      ctx.restore();
    } else {
      // cinematic vignette: dark top for the logo, dark floor for stats,
      // the hero kart owns the bright middle of the frame
      var grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, 'rgba(10,10,34,0.55)');
      grad.addColorStop(0.30, 'rgba(10,10,34,0.02)');
      grad.addColorStop(0.72, 'rgba(10,10,34,0.05)');
      grad.addColorStop(1, 'rgba(10,10,34,0.62)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      var side = ctx.createLinearGradient(0, 0, W, 0);
      side.addColorStop(0, 'rgba(10,10,34,0.38)');
      side.addColorStop(0.22, 'rgba(10,10,34,0)');
      side.addColorStop(0.78, 'rgba(10,10,34,0)');
      side.addColorStop(1, 'rgba(10,10,34,0.38)');
      ctx.fillStyle = side; ctx.fillRect(0, 0, W, H);
    }
    // speed lines streaking in from both edges (deterministic, animated)
    ctx.save();
    ctx.lineCap = 'round';
    for (var li = 0; li < 26; li++) {
      var seed = Math.sin(li * 127.1) * 43758.5453;
      var frac = seed - Math.floor(seed);
      var ly = 120 + frac * 430;
      var speed = 260 + frac * 420;
      var lx = ((li * 173 + app.time * speed) % (W + 360)) - 180;
      var len = 46 + frac * 110;
      ctx.strokeStyle = li % 4 === 0 ? 'rgba(255,214,10,0.5)' : 'rgba(255,255,255,0.34)';
      ctx.lineWidth = li % 4 === 0 ? 3.4 : 2.2;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + len, ly - len * 0.06); ctx.stroke();
    }
    // confetti drifting over the scene
    var confCols = ['#ffd60a', '#e33f4e', '#48cae4', '#ff8fa3', '#95d5b2'];
    for (var ci = 0; ci < 70; ci++) {
      var cs = Math.sin(ci * 311.7) * 12543.21;
      var cf = cs - Math.floor(cs);
      var cx = (cf * W + app.time * (18 + cf * 30)) % W;
      var cy = ((ci * 97 + app.time * (26 + cf * 44)) % (H - 120)) + 30;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(app.time * (1 + cf * 2) + ci);
      ctx.fillStyle = confCols[ci % confCols.length];
      ctx.globalAlpha = 0.55 + cf * 0.45;
      ctx.fillRect(-4, -2, 8, 4.4);
      ctx.restore();
    }
    ctx.restore();
    ctx.fillStyle = '#e33f4e'; ctx.fillRect(0, 0, W, 8); ctx.fillRect(0, H - 8, W, 8);

    titleText(ctx, 'TURBO PICNIC', W / 2, 66, 92,
              [[0, '#fff3b0'], [0.45, '#ffd60a'], [0.78, '#ff9e2c'], [1, '#f3722c']]);
    titleText(ctx, 'GRAND PRIX', W / 2, 146, 92,
              [[0, '#ffffff'], [0.5, '#ffe5ec'], [0.82, '#ff8fa3'], [1, '#e33f4e']]);

    // hook ribbon, tilted like a race banner
    ctx.save();
    ctx.translate(W / 2, 206);
    ctx.rotate(-0.022);
    ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 5;
    rr(ctx, -392, -25, 784, 50, 12);
    var ribbon = ctx.createLinearGradient(-392, 0, 392, 0);
    ribbon.addColorStop(0, '#c1121f'); ribbon.addColorStop(0.5, '#e33f4e');
    ribbon.addColorStop(1, '#9d0d1d');
    ctx.fillStyle = ribbon; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.4;
    rr(ctx, -384, -18, 768, 36, 9); ctx.stroke();
    text(ctx, 'EAT IT OR HAUL IT \u2014 every item weighs real kg!', 0, 1, 25, '#ffffff', 'center', 900);
    ctx.restore();

    if (!app.use3D) {
      [0, 5, 10, 15].forEach(function (ri, i) {
        var racer = TP.RACERS[ri];
        var fake = { x: W / 2 - 330 + i * 220, y: 452, heading: -0.12 + i * 0.08, racer: racer,
                     slot: ri, basket: ['cake', 'chili', 'star'].slice(0, i % 3 + 1), basketKg: i * 1.3,
                     shieldTimer: i === 2 ? 1 : 0, boostTimer: i === 1 ? 1 : 0, drifting: i === 3, driftCharge: 1.6, stormTimer: 0 };
        drawKart(ctx, fake, 1.9);
        text(ctx, racer.name, fake.x, 508, 16, '#33302a', 'center', 800);
        text(ctx, racer.kart, fake.x, 530, 13, '#8a7f6d', 'center', 600);
      });
    }

    // content numbers: one compact strip along the floor, hero stays clear
    var stats = [
      ['24', 'tracks'], ['48', 'layouts'], ['192', 'corners'], ['16', 'racers'],
      ['16', 'models'], ['19.3M', 'DIY looks'], ['144', 'medals'], ['4', 'modes'],
      ['8', 'cups'], ['20', 'rounds'], ['24', 'parts'], ['3,072', 'setups'],
    ];
    var cols = 12, cw = (W - 56) / cols, sy = H - 158;
    panel(ctx, 20, sy - 8, W - 40, 66, 'rgba(13,17,30,0.66)');
    stats.forEach(function (s2, i) {
      var x = 28 + i * cw;
      if (i > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(x - 1, sy + 6, 2, 38);
      }
      text(ctx, s2[0], x + cw / 2, sy + 17, 25, '#ffd60a', 'center', 900);
      text(ctx, s2[1], x + cw / 2, sy + 42, 12.5, '#e8eef6', 'center', 700);
    });
    text(ctx, 'Grand Prix \u00B7 Time Trial + Ghost \u00B7 Elimination \u00B7 Item Brawl' +
              '   \u2014   8 cups, 20-round championship',
         W / 2, H - 76, 17, '#ffd6e0', 'center', 800);
    var blink = Math.floor(app.time * 1.6) % 2 === 0;
    if (blink) text(ctx, 'Press ENTER to race   \u00B7   G garage   \u00B7   H how to play', W / 2, H - 46, 25, '#ffd60a', 'center', 900);
    text(ctx, 'WASD drive \u00B7 SHIFT drift \u2192 NITRO \u00B7 SPACE use item \u00B7 F eat it, shed the kg',
         W / 2, H - 20, 15, '#e8eef6', 'center', 600);
  }

  // ---------- track / cup select ----------
  function drawSelect(ctx, W, H, app) {
    if (app.use3D) { ctx.fillStyle = 'rgba(14,26,34,0.42)'; ctx.fillRect(0, 0, W, H); }
    else gingham(ctx, W, H, '#eef6e4', '#e2efcf');
    text(ctx, 'Choose your circuit', 48, 52, 40, app.use3D ? '#ffffff' : '#2d6a4f', 'left', 900);
    var weather = TP.weatherById(app.weather);
    text(ctx, 'Weather: ' + weather.name + '  (W to change)    Direction: ' + (app.reversed ? 'REVERSED' : 'FORWARD') + '  (R)', W - 48, 52, 19, '#5a5348', 'right', 700);
    text(ctx, weather.blurb, W - 48, 82, 15, app.use3D ? '#e8eef6' : '#8a7f6d', 'right', 600);

    var cols = 6, cw = (W - 96) / cols, ch = 104;
    TP.TRACKS.forEach(function (track, i) {
      var x = 48 + (i % cols) * cw, y = 100 + Math.floor(i / cols) * (ch + 7);
      var sel = i === app.trackIndex;
      panel(ctx, x + 4, y, cw - 8, ch, sel ? '#fff7e0' : 'rgba(255,255,255,0.94)');
      if (sel) { rr(ctx, x + 4, y, cw - 8, ch, 18); ctx.strokeStyle = '#e33f4e'; ctx.lineWidth = 4; ctx.stroke(); }
      ctx.save();
      rr(ctx, x + 10, y + 6, cw - 20, 56, 12); ctx.clip();
      ctx.fillStyle = track.ground; ctx.fillRect(x + 10, y + 6, cw - 20, 56);
      miniTrackFit(ctx, track, app.reversed, x + cw / 2, y + 34, cw - 34, 50, track.road, track.edge);
      ctx.restore();
      text(ctx, track.name, x + cw / 2, y + 76, 14.5, '#33302a', 'center', 800);
      var surf = TP.surfaceById(track.surface);
      text(ctx, surf.name + ' \u00B7 ' + track.laps + ' laps \u00B7 grip ' + TP.gripFor(app.weather, track.surface, 0).toFixed(2),
           x + cw / 2, y + 94, 12, '#8a7f6d', 'center', 600);
    });

    // mode select: 4 chips, V cycles (cups/championship stay Grand Prix)
    var modeY = 100 + 4 * (ch + 7) + 8;
    TP.MODES.forEach(function (mode, mi) {
      var mw = (W - 96 - 18) / 4, mx = 48 + mi * (mw + 6);
      var selMode = mi === (app.modeIndex || 0);
      panel(ctx, mx, modeY, mw, 52, selMode ? '#fff7e0' : 'rgba(20,26,38,0.66)');
      if (selMode) { rr(ctx, mx, modeY, mw, 52, 18); ctx.strokeStyle = mode.color; ctx.lineWidth = 4; ctx.stroke(); }
      text(ctx, mode.icon + ' ' + mode.name, mx + mw / 2, modeY + 17, 17,
           selMode ? '#33302a' : '#ffffff', 'center', 900);
      text(ctx, mode.blurb, mx + mw / 2, modeY + 38, 11.5,
           selMode ? '#8a7f6d' : '#b9c4d4', 'center', 600);
    });
    var selTrack = TP.TRACKS[app.trackIndex];
    var cupNames = TP.CUPS.filter(function (c) { return c.tracks.indexOf(selTrack.id) >= 0; })
                          .map(function (c) { return c.name; }).join(' + ');
    text(ctx, selTrack.blurb + '   Corners: ' + selTrack.corners.slice(0, 4).join(', ') + '\u2026   In: ' + cupNames,
         W / 2, H - 34, 16, app.use3D ? '#e8eef6' : '#5a5348', 'center', 600);
    text(ctx, 'Arrows choose \u00B7 V game mode \u00B7 ENTER race \u00B7 C cup \u00B7 T championship \u00B7 G garage', W / 2, H - 62, 17, app.use3D ? '#ffd60a' : '#2d6a4f', 'center', 800);
  }

  TP._renderParts = { rr: rr, text: text, panel: panel, gingham: gingham, statBar: statBar,
                      miniTrack: miniTrack, miniTrackFit: miniTrackFit, drawKart: drawKart, drawTitle: drawTitle, drawSelect: drawSelect, FONT: FONT };
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
