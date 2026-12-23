// Turbo Picnic Grand Prix — garage, race and results rendering.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};
  var P = TP._renderParts;
  var rr = P.rr, text = P.text, panel = P.panel, gingham = P.gingham,
      statBar = P.statBar, miniTrack = P.miniTrack, miniTrackFit = P.miniTrackFit, drawKart = P.drawKart;

  function fmtTime(t) {
    if (!t && t !== 0) return '--:--.-';
    var m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  // ---------- garage: model select + DIY + parts + championship ----------
  function garageRowValue(app, rowId) {
    var racer = TP.RACERS[app.racerIndex];
    if (rowId === 'racer') return { label: racer.name, count: (app.racerIndex + 1) + '/16', swatch: racer.color };
    if (rowId === 'model') {
      var m = TP.MODELS[app.modelIndex];
      return { label: m.name, count: (app.modelIndex + 1) + '/16' };
    }
    if (TP.PART_SLOTS.indexOf(rowId) >= 0) {
      var part = TP.partById(app.parts[rowId]);
      var list = TP.partsInSlot(rowId);
      return { label: part.name, count: (list.indexOf(part) + 1) + '/6' };
    }
    if (rowId === 'number') return { label: 'No. ' + app.diy.number, count: app.diy.number + '/16' };
    var cat = TP.DIY_CATEGORIES.filter(function (c) { return c.id === rowId; })[0];
    var opt = TP.diyOption(rowId, app.diy[rowId]);
    var out = { label: opt.name, count: (cat.options.indexOf(opt) + 1) + '/' + cat.options.length };
    if (rowId === 'paint') out.swatch = opt.color || racer.color;
    if (rowId === 'basketLook') out.swatch = opt.color;
    if (rowId === 'wheels' && opt.hub) out.swatch = opt.hub;
    return out;
  }

  function drawGarage(ctx, W, H, app) {
    if (app.use3D) {
      var grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, 'rgba(16,28,48,0.45)');
      grad.addColorStop(0.5, 'rgba(16,28,48,0.02)');
      grad.addColorStop(1, 'rgba(16,28,48,0.35)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    } else gingham(ctx, W, H, '#fdf3e3', '#f9e8cd');
    text(ctx, 'Garage — pick a kart, DIY it', 40, 50, 38, app.use3D ? '#ffffff' : '#7a4a21', 'left', 900);
    text(ctx, 'Medals: ' + app.progress.medals.length + ' / 144    Races: ' + app.progress.races +
              '    Wins: ' + app.progress.wins, W - 40, 50, 19,
         app.use3D ? '#ffd6e0' : '#5a5348', 'right', 700);

    var racer = TP.RACERS[app.racerIndex];
    var model = TP.MODELS[app.modelIndex];
    var stats = TP.buildStats(racer, app.parts, model);
    var panelFill = app.use3D ? 'rgba(20,26,38,0.82)' : undefined;
    var ink = app.use3D ? '#f2f5fa' : '#33302a';
    var sub = app.use3D ? '#b9c4d4' : '#8a7f6d';

    // left: the 13-row build list (racer / model / 7 DIY / 4 parts)
    var L = TP.GARAGE_LAYOUT;
    panel(ctx, L.x, L.y, L.w, L.headerH + TP.GARAGE_ROWS.length * L.rowH + 14, panelFill);
    text(ctx, '16 models · 7 DIY categories · 24 parts', L.x + 24, L.y + 30, 18, ink, 'left', 900);
    TP.GARAGE_ROWS.forEach(function (row, ri) {
      var y = L.y + L.headerH + ri * L.rowH;
      var sel = ri === app.slotIndex;
      if (sel) { rr(ctx, L.x + 12, y + 2, L.w - 24, L.rowH - 4, 9);
                 ctx.fillStyle = app.use3D ? 'rgba(255,214,10,0.22)' : '#fff0d6'; ctx.fill();
                 ctx.strokeStyle = '#e8b04b'; ctx.lineWidth = 2.5; ctx.stroke(); }
      var val = garageRowValue(app, row.id);
      text(ctx, row.name.toUpperCase(), L.x + 24, y + 22, 12, sub, 'left', 800);
      text(ctx, '<', L.x + 132, y + 23, 17, sel ? '#ffd60a' : sub, 'center', 900);
      if (val.swatch) {
        ctx.fillStyle = val.swatch;
        ctx.beginPath(); ctx.arc(L.x + 158, y + 17, 8, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      text(ctx, val.label, L.x + (val.swatch ? 174 : 152), y + 22, 16, ink, 'left', 800);
      text(ctx, val.count, L.x + L.w - 52, y + 22, 13, sub, 'right', 700);
      text(ctx, '>', L.x + L.w - 26, y + 23, 17, sel ? '#ffd60a' : sub, 'center', 900);
    });
    text(ctx, 'Up/Down row · Left/Right change · Q/E rotate preview · click works too',
         L.x + 4, L.y + L.headerH + TP.GARAGE_ROWS.length * L.rowH + 40, 14,
         app.use3D ? '#e8eef6' : sub, 'left', 700);
    text(ctx, 'ENTER back to circuits — your build saves automatically',
         L.x + 4, L.y + L.headerH + TP.GARAGE_ROWS.length * L.rowH + 62, 14,
         app.use3D ? '#ffd60a' : sub, 'left', 700);

    // right: who + what + stat bars (model and parts move these live)
    var rx = W - 472;
    panel(ctx, rx, 96, 436, 300, panelFill);
    text(ctx, racer.name, rx + 24, 132, 30, racer.color, 'left', 900);
    text(ctx, model.name + ' · ' + model.style, rx + 24, 162, 19, ink, 'left', 800);
    text(ctx, model.blurb.length > 46 ? model.blurb.slice(0, 46) + '…' : model.blurb,
         rx + 24, 186, 14, sub, 'left', 600);
    if (!app.use3D) {
      drawKart(ctx, { x: rx + 360, y: 150, heading: -0.15, racer: racer, slot: app.racerIndex,
                      basket: ['sandwich', 'chili'], basketKg: 1.8, shieldTimer: 0,
                      boostTimer: 0, drifting: false, driftCharge: 0, stormTimer: 0 }, 1.3);
    }
    statBar(ctx, rx + 24, 222, 250, 'Speed', stats.speed, 16, '#e33f4e', app.use3D);
    statBar(ctx, rx + 24, 252, 250, 'Accel', stats.accel, 16, '#f4a259', app.use3D);
    statBar(ctx, rx + 24, 282, 250, 'Handling', stats.handling, 16, '#2d9e6b', app.use3D);
    statBar(ctx, rx + 24, 312, 250, 'Weight', stats.weight, 16, '#4361ee', app.use3D);
    text(ctx, 'Basket holds ' + stats.capacity + ' items · weight ×' + stats.weightFactor.toFixed(2) +
              ' · drift charge ×' + stats.driftRate.toFixed(2), rx + 24, 346, 15, ink, 'left', 700);
    text(ctx, '19,353,600 DIY looks — paint, livery, wheels, wing,',
         rx + 24, 370, 14, '#ffd60a', 'left', 700);
    text(ctx, 'number, basket and nitro flame, all on the 3D model',
         rx + 24, 390, 14, '#ffd60a', 'left', 700);

    // right-bottom: championship standings (top 3) + game modes + medal wall
    panel(ctx, rx, 412, 436, 140, panelFill);
    var champ = app.championship;
    text(ctx, 'Season Championship \u2014 20 rounds', rx + 24, 438, 20,
         app.use3D ? '#d8b4fe' : '#7b2cbf', 'left', 900);
    text(ctx, champ ? ('Round ' + Math.min(20, champ.round + 1) + ' of 20 \u00B7 next: ' +
          TP.trackById(TP.CHAMPIONSHIP[Math.min(19, champ.round)].trackId).name)
                    : 'Press T on the circuit screen to start the season',
         rx + 24, 460, 13, sub, 'left', 600);
    var rows = champ ? champ.standings : TP.RACERS.slice(0, 8).map(function (r) {
      return { racerId: r.id, points: 0, wins: 0 };
    });
    rows.slice(0, 3).forEach(function (row, i) {
      var r = TP.racerById(row.racerId);
      var y = 484 + i * 26;
      if (row.racerId === racer.id) { rr(ctx, rx + 14, y - 13, 408, 26, 9);
        ctx.fillStyle = app.use3D ? 'rgba(123,44,191,0.35)' : '#f3e8ff'; ctx.fill(); }
      ctx.fillStyle = r.color;
      ctx.beginPath(); ctx.arc(rx + 38, y, 10, 0, Math.PI * 2); ctx.fill();
      text(ctx, String(i + 1), rx + 38, y + 1, 12, '#ffffff', 'center', 900);
      text(ctx, r.name, rx + 58, y, 15, ink, 'left', 700);
      text(ctx, row.points + ' pts', rx + 404, y, 15, app.use3D ? '#d8b4fe' : '#7b2cbf', 'right', 900);
    });
    panel(ctx, rx, 560, 436, 104, panelFill);
    text(ctx, '4 game modes (V on circuit screen)', rx + 24, 578, 14, ink, 'left', 800);
    TP.MODES.forEach(function (mode, mi) {
      var mx = rx + 16 + (mi % 2) * 206, my = 588 + Math.floor(mi / 2) * 26;
      var selMode = mi === (app.modeIndex || 0);
      rr(ctx, mx, my, 198, 23, 8);
      ctx.fillStyle = selMode ? mode.color : (app.use3D ? 'rgba(255,255,255,0.10)' : '#f1e9d8');
      ctx.fill();
      text(ctx, mode.icon + ' ' + mode.name, mx + 99, my + 12, 12.5,
           selMode ? '#ffffff' : ink, 'center', 800);
    });
    var tiers = { Gold: '#f6c453', Silver: '#c0c8d4', Bronze: '#d08a4e' };
    text(ctx, 'Medal wall ' + app.progress.medals.length + '/144', rx + 24, 652, 12.5, ink, 'left', 800);
    for (var mi2 = 0; mi2 < 36; mi2++) {
      var owned = mi2 < Math.round(app.progress.medals.length / 144 * 36);
      ctx.fillStyle = owned ? tiers[['Gold', 'Silver', 'Bronze'][mi2 % 3]]
                            : (app.use3D ? 'rgba(255,255,255,0.18)' : '#e7dfcf');
      ctx.beginPath(); ctx.arc(rx + 150 + mi2 * 7.4, 652, 3.4, 0, Math.PI * 2); ctx.fill();
    }
    if (app.use3D) {
      panel(ctx, W / 2 - 190, H - 52, 380, 42, 'rgba(20,26,38,0.78)');
      text(ctx, racer.name + ' · ' + model.name + ' · No.' + app.diy.number,
           W / 2, H - 31, 17, '#ffd60a', 'center', 900);
    }
  }

  // ---------- the race ----------
  function drawRace(ctx, W, H, app) {
    var race = app.race, geom = race.geom, track = race.track;
    var player = race.karts.filter(function (k) { return k.isPlayer; })[0] || race.karts[0];
    if (app.use3D) {
      // speed lines while the nitro burns
      if (player.boostTimer > 0) {
        ctx.save();
        ctx.strokeStyle = 'rgba(190,225,255,0.55)';
        ctx.lineCap = 'round';
        var rngS = TP.makeRng(Math.floor(app.time * 30) + 3);
        for (var li = 0; li < 34; li++) {
          var ang = rngS() * Math.PI * 2;
          var r0 = 300 + rngS() * 240, r1 = r0 + 60 + rngS() * 110;
          ctx.lineWidth = 2 + rngS() * 2.5;
          ctx.beginPath();
          ctx.moveTo(W / 2 + Math.cos(ang) * r0, H / 2 + Math.sin(ang) * r0 * 0.62);
          ctx.lineTo(W / 2 + Math.cos(ang) * r1, H / 2 + Math.sin(ang) * r1 * 0.62);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (race.weather === 'rain') { ctx.fillStyle = 'rgba(60,80,120,0.10)'; ctx.fillRect(0, 0, W, H); }
      if (race.weather === 'dusk') {
        var gradD = ctx.createRadialGradient(W / 2, H / 2, H * 0.30, W / 2, H / 2, H * 0.80);
        gradD.addColorStop(0, 'rgba(40,30,70,0)');
        gradD.addColorStop(1, 'rgba(40,30,70,0.42)');
        ctx.fillStyle = gradD; ctx.fillRect(0, 0, W, H);
      }
      drawRaceHud(ctx, W, H, app, player);
      return;
    }
    var zoom = 1.12;
    // ground: picnic checker in world space
    ctx.fillStyle = track.ground; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-player.x, -player.y);
    var view = Math.max(W, H) / zoom + 200;
    ctx.fillStyle = track.groundAlt;
    var cell = 130;
    var gx0 = Math.floor((player.x - view / 2) / cell), gx1 = Math.ceil((player.x + view / 2) / cell);
    var gy0 = Math.floor((player.y - view / 2) / cell), gy1 = Math.ceil((player.y + view / 2) / cell);
    for (var gy = gy0; gy <= gy1; gy++) for (var gx = gx0; gx <= gx1; gx++) {
      if ((gx + gy) % 2 === 0) ctx.fillRect(gx * cell, gy * cell, cell, cell);
    }
    // road ribbon: kerb, asphalt, centre dashes
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    [[geom.halfWidth * 2 + 18, track.edge], [geom.halfWidth * 2, track.road]].forEach(function (pass) {
      ctx.beginPath();
      geom.points.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.closePath(); ctx.strokeStyle = pass[1]; ctx.lineWidth = pass[0]; ctx.stroke();
    });
    ctx.save();
    ctx.setLineDash([26, 34]);
    ctx.beginPath();
    geom.points.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath(); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.restore();
    // start/finish checker band
    var sp = geom.points[0];
    ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.heading);
    for (var r = 0; r < 2; r++) for (var cI = 0; cI < 8; cI++) {
      ctx.fillStyle = (r + cI) % 2 ? '#26242c' : '#ffffff';
      ctx.fillRect(r * 14 - 14, -geom.halfWidth + cI * (geom.halfWidth * 2 / 8), 14, geom.halfWidth * 2 / 8);
    }
    ctx.restore();
    // corner name signs
    geom.corners.forEach(function (corner) {
      var p = geom.points[corner.index];
      var sx = p.x + p.nx * (geom.halfWidth + 52), sy = p.y + p.ny * (geom.halfWidth + 52);
      ctx.save(); ctx.translate(sx, sy);
      rr(ctx, -74, -15, 148, 30, 8); ctx.fillStyle = 'rgba(38,36,44,0.82)'; ctx.fill();
      text(ctx, corner.name, 0, 1, 14, '#ffffff', 'center', 700);
      ctx.restore();
    });
    // item boxes: gingham gift cubes
    race.boxes.forEach(function (box) {
      if (box.timer > 0) return;
      var bob = Math.sin(app.time * 3 + box.spin) * 3;
      ctx.save(); ctx.translate(box.x, box.y + bob); ctx.rotate(Math.sin(app.time * 2 + box.spin) * 0.25);
      rr(ctx, -15, -15, 30, 30, 7); ctx.fillStyle = '#e33f4e'; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillRect(-15, -4, 30, 8); ctx.fillRect(-4, -15, 8, 30);
      text(ctx, '?', 0, 1, 19, '#c9184a', 'center', 900);
      ctx.restore();
    });
    race.hazards.forEach(function (hz) {
      ctx.save(); ctx.translate(hz.x, hz.y);
      if (hz.kind === 'jam') {
        ctx.fillStyle = 'rgba(201,24,74,0.75)';
        ctx.beginPath(); ctx.ellipse(0, 0, hz.radius, hz.radius * 0.7, 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.beginPath(); ctx.ellipse(-7, -5, 8, 4, 0.4, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#ffd60a';
        for (var b = 0; b < 4; b++) {
          ctx.save(); ctx.rotate(b * Math.PI / 2 + 0.4);
          ctx.beginPath(); ctx.ellipse(9, 0, 10, 4.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
      }
      ctx.restore();
    });
    race.projectiles.forEach(function (pr) {
      var item = TP.itemById(pr.kind);
      ctx.fillStyle = item.color;
      ctx.beginPath(); ctx.arc(pr.x, pr.y, 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    });
    // karts, player last so it is never hidden
    race.karts.slice().sort(function (a, b) { return (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0); })
      .forEach(function (kart) {
        drawKart(ctx, kart, 1);
        text(ctx, kart.racer.name.split(' ')[0], kart.x, kart.y - 38, 14,
             kart.isPlayer ? '#ffffff' : 'rgba(255,255,255,0.85)', 'center', 800);
      });
    ctx.restore();

    // weather overlay
    if (race.weather === 'rain' || race.weather === 'snow') {
      ctx.save();
      var rng = TP.makeRng(Math.floor(app.time * 24) + 7);
      if (race.weather === 'rain') {
        ctx.strokeStyle = 'rgba(160,210,255,0.55)'; ctx.lineWidth = 2;
        for (var i = 0; i < 130; i++) {
          var x = rng() * W, y = rng() * H;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17); ctx.stroke();
        }
        ctx.fillStyle = 'rgba(60,80,120,0.13)'; ctx.fillRect(0, 0, W, H);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        for (var j = 0; j < 160; j++) {
          ctx.beginPath(); ctx.arc(rng() * W, rng() * H, 1.6 + rng() * 2.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(190,220,250,0.10)'; ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    }
    if (race.weather === 'dusk') {
      var grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.24, W / 2, H / 2, H * 0.78);
      grad.addColorStop(0, 'rgba(40,30,70,0)');
      grad.addColorStop(1, 'rgba(40,30,70,0.55)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    }

    drawRaceHud(ctx, W, H, app, player);
  }

  function drawRaceHud(ctx, W, H, app, player) {
    var race = app.race;
    // top-left: place + lap
    panel(ctx, 22, 20, 212, 104, 'rgba(38,36,44,0.82)');
    text(ctx, 'P' + player.place, 42, 62, 56, '#ffd60a', 'left', 900);
    text(ctx, '/ ' + race.karts.length, 128, 78, 20, '#ffffff', 'left', 700);
    text(ctx, race.laps > 50 ? TP.modeById(race.mode).name.toUpperCase()
                             : 'LAP ' + Math.min(race.laps, Math.max(1, player.lap)) + ' / ' + race.laps,
         42, 104, race.laps > 50 ? 15 : 19, '#ffffff', 'left', 800);
    // top-centre: race clock + track
    panel(ctx, W / 2 - 190, 20, 380, 62, 'rgba(38,36,44,0.82)');
    text(ctx, race.track.name + (race.reversed ? ' (reversed)' : ''), W / 2, 40, 19, '#ffffff', 'center', 800);
    text(ctx, fmtTime(race.time) + '   \u00B7   ' + TP.weatherById(race.weather).name +
              '   \u00B7   ' + TP.surfaceById(player.surface).name +
              ' grip ' + TP.gripFor(race.weather, player.surface, player.stats.looseGrip).toFixed(2),
         W / 2, 66, 15, '#ffd6e0', 'center', 700);
    var banner = TP.modeBanner ? TP.modeBanner(race) : '';
    if (banner) {
      panel(ctx, W / 2 - 260, 90, 520, 36, 'rgba(123,44,191,0.85)');
      text(ctx, banner, W / 2, 108, 16, '#ffffff', 'center', 900);
    }
    // top-right: live standings
    panel(ctx, W - 252, 20, 230, 34 + race.karts.length * 27, 'rgba(38,36,44,0.82)');
    race.standings.forEach(function (kart, i) {
      var y = 44 + i * 27;
      ctx.fillStyle = kart.racer.color;
      ctx.beginPath(); ctx.arc(W - 224, y, 8, 0, Math.PI * 2); ctx.fill();
      text(ctx, (i + 1) + '. ' + kart.racer.name, W - 208, y, 15,
           kart.isPlayer ? '#ffd60a' : '#ffffff', 'left', kart.isPlayer ? 900 : 600);
      if (kart.eliminated) text(ctx, 'OUT', W - 36, y, 13, '#ff8fab', 'right', 900);
      else if (race.modeState && race.modeState.scores) {
        text(ctx, race.modeState.scores[kart.slot].score + ' pts', W - 36, y, 13, '#ffd60a', 'right', 800);
      } else if (kart.finished) text(ctx, fmtTime(kart.finishTime), W - 36, y, 13, '#95d5b2', 'right', 700);
    });
    // bottom-left: basket contents and weight — the heart of the game
    var bw = 330;
    panel(ctx, 22, H - 168, bw, 146, 'rgba(255,252,244,0.94)');
    text(ctx, 'PICNIC BASKET (kg = slow)', 42, H - 144, 15, '#7a4a21', 'left', 900);
    text(ctx, player.basketKg.toFixed(1) + ' kg', 42 + bw - 40, H - 144, 20,
         player.basketKg > 3 ? '#c9184a' : '#2d6a4f', 'right', 900);
    // weight bar: green light -> red crawling, marker at real kg (max 8)
    var barX = 42, barW = bw - 40, barY = H - 130;
    rr(ctx, barX, barY, barW, 13, 6); ctx.fillStyle = '#e7dfcf'; ctx.fill();
    var fillW = barW * Math.min(1, player.basketKg / 8);
    if (fillW > 4) {
      rr(ctx, barX, barY, fillW, 13, 6);
      ctx.fillStyle = player.basketKg > 4.5 ? '#c9184a'
                    : player.basketKg > 2.5 ? '#f4841a' : '#2d9e6b';
      ctx.fill();
    }
    [0, 2, 4, 6, 8].forEach(function (kg) {
      text(ctx, kg + '', barX + barW * kg / 8, barY + 22, 10, '#8a7f6d', 'center', 700);
    });
    text(ctx, 'kg', barX + barW + 2, barY + 22, 10, '#8a7f6d', 'left', 700);
    for (var s = 0; s < player.stats.capacity; s++) {
      var x = 42 + s * 76, y = H - 96;
      rr(ctx, x, y, 66, 52, 10);
      ctx.fillStyle = s === 0 && player.basket.length ? '#fff0d6' : '#f1e9d8'; ctx.fill();
      if (s === 0 && player.basket.length) { ctx.strokeStyle = '#e8b04b'; ctx.lineWidth = 3; ctx.stroke(); }
      if (player.basket[s]) {
        var item = TP.itemById(player.basket[s]);
        ctx.fillStyle = item.color;
        ctx.beginPath(); ctx.arc(x + 33, y + 20, 13, 0, Math.PI * 2); ctx.fill();
        text(ctx, ({chili:'Chili',soda:'Soda',umbrella:'Shield',banana:'Banana',jam:'Jam',tomato:'Tomato',pie:'Pie',magnet:'Magnet',storm:'Storm',star:'Star',sandwich:'Sandwich',cake:'Cake'})[item.id] || item.name, x + 33, y + 42, 11, '#5a5348', 'center', 700);
      } else {
        text(ctx, 'empty', x + 33, y + 26, 12, '#b8ab90', 'center', 600);
      }
    }
    // climb / eat hint: what the basket is costing right now
    var front = player.basket.length ? TP.itemById(player.basket[0]) : null;
    var slope = player.slope || 0;
    var hint, hintCol = '#8a7f6d';
    var shortName = front ? ({chili:'Chili',soda:'Soda',umbrella:'Shield',banana:'Banana',jam:'Jam',tomato:'Tomato',pie:'Pie',magnet:'Magnet',storm:'Storm',star:'Star',sandwich:'Sandwich',cake:'Cake'})[front.id] || front.name : '';
    if (slope > 0.035 && player.basketKg > 1.5) {
      hint = '\u25B2 CLIMB!' +
             (front ? ' \u2014 F eat ' + shortName + ' (-' + front.kg.toFixed(1) + ' kg)' : '');
      hintCol = '#c9184a';
    } else if (slope < -0.035 && player.basketKg > 1.5) {
      hint = '\u25BC DESCENT: heavy basket pushes you faster';
      hintCol = '#2d6a4f';
    } else if (front) {
      hint = 'SPACE use ' + shortName + ' \u00B7 F eat it (-' + front.kg.toFixed(1) + ' kg)';
    } else {
      hint = 'Basket empty \u2014 light and quick uphill';
      hintCol = '#2d6a4f';
    }
    text(ctx, hint, 42, H - 32, 13.5, hintCol, 'left', 800);
    // bottom-right: speed + drift meter + minimap
    panel(ctx, W - 252, H - 196, 230, 174, 'rgba(38,36,44,0.82)');
    var mapScale = miniTrackFit(ctx, race.track, race.reversed, W - 137, H - 134, 196, 104, 'rgba(255,255,255,0.85)', 'rgba(255,255,255,0.25)');
    race.karts.forEach(function (kart) {
      ctx.fillStyle = kart.isPlayer ? '#ffd60a' : kart.racer.color;
      ctx.beginPath();
      ctx.arc(W - 137 + kart.x * mapScale, H - 134 + kart.y * mapScale, kart.isPlayer ? 5 : 3.6, 0, Math.PI * 2);
      ctx.fill();
    });
    text(ctx, Math.round(Math.abs(player.speed) * 0.42) + ' km/h', W - 232, H - 48, 24, '#ffffff', 'left', 900);
    rr(ctx, W - 122, H - 56, 84, 12, 6); ctx.fillStyle = '#55525e'; ctx.fill();
    rr(ctx, W - 122, H - 56, 84 * Math.min(1, player.driftCharge / 1.4), 12, 6);
    ctx.fillStyle = player.driftCharge > 1.4 ? '#c77dff'
                  : player.driftCharge > 0.45 ? '#ffd60a' : '#48cae4'; ctx.fill();
    text(ctx, player.boostTimer > 0 ? 'NITRO!' : 'DRIFT \u2192 NITRO', W - 122, H - 70, 11,
         player.boostTimer > 0 ? '#7dd3fc' : '#b8c0ff', 'left', 900);
    if (player.slipActive) {
      text(ctx, 'SLIPSTREAM\u2026', W / 2, banner ? 146 : 108, 19, '#a5f3fc', 'center', 900);
    }
    if (player.drifting && player.driftCharge > 0.45) {
      text(ctx, player.driftCharge > 1.4 ? 'MAX NITRO READY!' : 'NITRO READY',
           W / 2, H - 108, 21, player.driftCharge > 1.4 ? '#c77dff' : '#ffd60a', 'center', 900);
    }
    // corner toast + countdown + finish banner
    if (player.cornerName && race.state === 'racing') {
      text(ctx, player.cornerName, W / 2, H - 44, 22, 'rgba(255,255,255,0.92)', 'center', 800);
    }
    if (race.state === 'countdown') {
      var n = Math.ceil(race.countdown - 0.2);
      text(ctx, n > 0 ? String(n) : 'GO!', W / 2, H / 2 - 60, 130, '#ffd60a', 'center', 900);
      text(ctx, race.track.name + ' \u00B7 ' + race.laps + ' laps \u00B7 basket starts empty — fill it wisely',
           W / 2, H / 2 + 30, 22, '#ffffff', 'center', 700);
    }
    if (player.finished) {
      panel(ctx, W / 2 - 260, H / 2 - 90, 520, 150, 'rgba(38,36,44,0.9)');
      text(ctx, 'FINISH — P' + player.place + '!', W / 2, H / 2 - 48, 44, '#ffd60a', 'center', 900);
      text(ctx, 'Time ' + fmtTime(player.finishTime) + ' \u00B7 best lap ' + fmtTime(player.bestLap), W / 2, H / 2 + 2, 20, '#ffffff', 'center', 700);
      text(ctx, 'ENTER for results', W / 2, H / 2 + 38, 17, '#95d5b2', 'center', 700);
    }
  }

  // ---------- results ----------
  function drawResults(ctx, W, H, app) {
    if (app.use3D) { ctx.fillStyle = 'rgba(14,26,34,0.45)'; ctx.fillRect(0, 0, W, H); }
    else gingham(ctx, W, H, '#eef6e4', '#e2efcf');
    var res = app.lastResult;
    text(ctx, res.title, W / 2, 76, 46, app.use3D ? '#ffffff' : '#2d6a4f', 'center', 900);
    text(ctx, res.subtitle, W / 2, 118, 20, app.use3D ? '#ffd6e0' : '#5a5348', 'center', 600);
    panel(ctx, W / 2 - 380, 152, 760, 70 + res.rows.length * 52);
    res.rows.forEach(function (row, i) {
      var y = 196 + i * 52;
      var r = TP.racerById(row.racerId);
      if (row.isPlayer) { rr(ctx, W / 2 - 356, y - 23, 712, 46, 12); ctx.fillStyle = '#fff0d6'; ctx.fill(); }
      text(ctx, String(i + 1), W / 2 - 320, y, 28, i === 0 ? '#f6c453' : '#8a7f6d', 'center', 900);
      ctx.fillStyle = r.color;
      ctx.beginPath(); ctx.arc(W / 2 - 272, y, 15, 0, Math.PI * 2); ctx.fill();
      text(ctx, r.name, W / 2 - 244, y - 9, 21, '#33302a', 'left', 800);
      text(ctx, r.kart, W / 2 - 244, y + 14, 14, '#8a7f6d', 'left', 600);
      if (row.score != null) {
        text(ctx, row.hits + ' hits', W / 2 + 210, y, 18, '#5a5348', 'right', 700);
        text(ctx, row.score + ' pts', W / 2 + 336, y, 21, '#f4841a', 'right', 900);
      } else {
        text(ctx, row.eliminated ? 'eliminated' : fmtTime(row.time), W / 2 + 210, y, 20, '#5a5348', 'right', 700);
        text(ctx, '+' + row.points + ' pts', W / 2 + 336, y, 21, '#7b2cbf', 'right', 900);
      }
    });
    if (res.newMedals && res.newMedals.length) {
      text(ctx, 'New medals: ' + res.newMedals.join('  \u00B7  '), W / 2, H - 92, 19, '#b5830a', 'center', 800);
    }
    text(ctx, res.nextLabel, W / 2, H - 48, 21, '#2d6a4f', 'center', 800);
  }

  // ---------- how to play / item catalogue ----------
  function drawHelp(ctx, W, H, app) {
    if (app.use3D) { ctx.fillStyle = 'rgba(14,26,34,0.55)'; ctx.fillRect(0, 0, W, H); }
    else gingham(ctx, W, H, '#fdf3e3', '#f9e8cd');
    text(ctx, 'How to play', 48, 56, 42, app.use3D ? '#ffffff' : '#7a4a21', 'left', 900);
    var lines = [
      'Drive: WASD or arrows. Drift: hold SHIFT steering to charge NITRO, release to fire. Slipstream rivals for boost.',
      'Items ride in your picnic basket with real kg weight: heavy accelerates slowly and crawls uphill.',
      'SPACE uses the front item, F eats it and sheds the weight. Rain/snow/fog change grip on 6 surfaces.',
      '24 tracks / 48 layouts / 192 named corners. Modes (V): Grand Prix, Time Trial + Ghost,',
      'Elimination (last out every 20s), Item Brawl (90s, hits score 100). 8 cups, 20-round championship.',
      'Garage (G): 16 kart models, 19.3M DIY looks, 24 performance parts. 144 medals; build + ghosts save.',
    ];
    lines.forEach(function (line, i) { text(ctx, line, 48, 102 + i * 28, 18, app.use3D ? '#e8eef6' : '#5a5348', 'left', 600); });
    text(ctx, 'The 12 items (weight matters!)', 48, 292, 24, '#c9184a', 'left', 900);
    TP.ITEMS.forEach(function (item, i) {
      var x = 48 + (i % 4) * 300, y = 316 + Math.floor(i / 4) * 102;
      panel(ctx, x, y, 284, 92);
      ctx.fillStyle = item.color;
      ctx.beginPath(); ctx.arc(x + 36, y + 36, 20, 0, Math.PI * 2); ctx.fill();
      text(ctx, item.name, x + 66, y + 28, 18, '#33302a', 'left', 800);
      text(ctx, item.kg.toFixed(1) + ' kg \u00B7 ' + item.kind, x + 66, y + 52, 14, '#c9184a', 'left', 700);
      text(ctx, item.blurb.length > 40 ? item.blurb.slice(0, 39) + '\u2026' : item.blurb, x + 18, y + 76, 13, '#8a7f6d', 'left', 600);
    });
    text(ctx, 'ESC / ENTER to go back', W / 2, H - 36, 19, app.use3D ? '#ffd60a' : '#2d6a4f', 'center', 800);
  }

  TP.fmtTime = fmtTime;
  TP.render = function (ctx, W, H, app) {
    if (app.screen === 'title') P.drawTitle(ctx, W, H, app);
    else if (app.screen === 'select') P.drawSelect(ctx, W, H, app);
    else if (app.screen === 'garage') drawGarage(ctx, W, H, app);
    else if (app.screen === 'race') drawRace(ctx, W, H, app);
    else if (app.screen === 'results') drawResults(ctx, W, H, app);
    else if (app.screen === 'help') drawHelp(ctx, W, H, app);
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
