// Turbo Picnic Grand Prix — browser bootstrap. Fixed-timestep loop,
// keyboard wiring, and deterministic ?shot= scenes used to render the
// dossier screenshots from the game's own code.
(function (root) {
  'use strict';
  var TP = root.TP;
  var W = 1280, H = 720;

  // Pose a real app state for a screenshot: title, circuit select, a live
  // autopilot race mid-pack, or the garage with a season in progress.
  function shotScene(name) {
    var app = TP.createApp();
    app.progress.medals = TP.buildMedals(TP.TRACKS, TP.CUPS, TP.RACERS, TP.MODES).slice(0, 36).map(function (m) { return m.id; });
    app.progress.races = 23; app.progress.wins = 6;
    app.parts = { engine: 'eng-espresso', tyres: 'tyr-pretzel', basket: 'bsk-cooler', spoiler: 'spl-kite' };
    app.progress.parts = app.parts;
    if (name === 'title') { app.screen = 'title'; app.time = 0.2; }
    else if (name === 'grid') {
      app.autopilot = true;
      app.racerIndex = 0;
      TP.startRace(app, 'gingham-meadows', 'sunny', false);
      app.race.countdown = 2.6; app.race.state = 'countdown';
      // grid shot: baskets start empty, as in a real race
      app.time = 0.6;
    }
    else if (name === 'select') {
      app.screen = 'select'; app.trackIndex = 21; app.weather = 'rain'; app.reversed = false;
      app.modeIndex = 1; // Time Trial + Ghost highlighted
    } else if (name === 'garage') {
      app.screen = 'garage'; app.racerIndex = 15; app.slotIndex = 1;
      app.modeIndex = 2; // Elimination chip highlighted in the mode panel
      app.modelIndex = TP.MODELS.map(function (m) { return m.id; }).indexOf('muscle-1');
      app.diy = { paint: 'grape', livery: 'flames', wheels: 'spoke5', wing: 'double',
                  number: 7, basketLook: 'golden', flame: 'grape' };
      var rng = TP.makeRng(777);
      app.championship = { round: 7, standings: TP.RACERS.map(function (r) {
        return { racerId: r.id, points: Math.round(18 + r.skill * 62 + rng() * 14), wins: r.skill > 0.9 ? 2 : r.skill > 0.86 ? 1 : 0 };
      }).sort(function (a, b) { return b.points - a.points; }) };
    } else if (name === 'race') {
      app.autopilot = true;
      app.racerIndex = 0;
      app.progress.races = 3;
      app.modeIndex = 2; // Elimination: banner + alive count in the HUD
      TP.startRace(app, 'sunflower-speedway', 'sunny', false);
      app.race.countdown = 0; app.race.state = 'racing';
      for (var i = 0; i < 60 * 17; i++) TP.updateApp(app, 1 / 60);
      var player = app.race.karts.filter(function (k) { return k.isPlayer; })[0];
      player.basket = ['cake', 'chili', 'star'];
      player.basketKg = player.basket.reduce(function (s, id) { return s + TP.itemById(id).kg; }, 0);
      // pose the money shot: nitro burning, drift sparks, shielded rival,
      // a tomato in flight and a banana behind
      player.boostTimer = 1.6; player.drifting = true; player.driftCharge = 1.8;
      player.steerVis = 0.8; player.slipActive = false;
      var geom = app.race.geom;
      // pose on the steepest climb so the basket-weight HUD warning
      // ("CLIMB: 4.6 kg is crawling") is on show
      var climbIdx = player.index, climbBest = -1;
      for (var ci = 0; ci < geom.points.length; ci++) {
        var sl = (geom.points[(ci + 6) % geom.points.length].elev - geom.points[ci].elev) / 30;
        if (sl > climbBest && geom.points[ci].curve < 0.30) { climbBest = sl; climbIdx = ci; }
      }
      player.index = climbIdx;
      player.slope = climbBest;
      var pp = geom.points[player.index];
      player.x = pp.x + pp.nx * 8; player.y = pp.y + pp.ny * 8;
      player.heading = pp.heading; player.offTrack = false;
      player.vx = Math.cos(pp.heading) * 320; player.vy = Math.sin(pp.heading) * 320;
      player.speed = 320;
      var rivals = app.race.karts.filter(function (k) { return !k.isPlayer; });
      var rival = rivals[0];
      [95, 165].forEach(function (ahead, ri) {
        var rp = geom.points[(player.index + Math.round(ahead / 9)) % geom.points.length];
        var rk = rivals[ri];
        rk.x = rp.x + rp.nx * (ri === 0 ? 20 : -16);
        rk.y = rp.y + rp.ny * (ri === 0 ? 20 : -16);
        rk.heading = rp.heading; rk.index = (player.index + Math.round(ahead / 9)) % geom.points.length;
        rk.vx = Math.cos(rp.heading) * 300; rk.vy = Math.sin(rp.heading) * 300; rk.speed = 300;
      });
      rival.shieldTimer = 5;
      app.race.projectiles.push({ x: player.x + Math.cos(player.heading) * 85,
        y: player.y + Math.sin(player.heading) * 85,
        vx: Math.cos(player.heading) * 430, vy: Math.sin(player.heading) * 430,
        kind: 'tomato', owner: player.slot, life: 3 });
      app.race.hazards.push({ x: player.x + Math.cos(player.heading) * 58 - Math.sin(player.heading) * 26,
        y: player.y + Math.sin(player.heading) * 58 + Math.cos(player.heading) * 26, kind: 'banana', radius: 15,
        owner: rival.slot, life: 25 });
      app.time = 17;
    }
    return app;
  }

  function boot() {
    var canvas = document.getElementById('game');
    var glCanvas = document.getElementById('gl');
    var ctx = canvas.getContext('2d');
    var params = new URLSearchParams(root.location.search);
    var shot = params.get('shot');
    var app = shot ? shotScene(shot) : TP.createApp();
    root.__turboPicnic = app; // handy for play-testing in the console

    root.addEventListener('keydown', function (e) {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].indexOf(e.code) >= 0) e.preventDefault();
      if (!app.keys[e.code]) TP.handleKey(app, e.code);
      app.keys[e.code] = true;
    });
    root.addEventListener('keyup', function (e) { app.keys[e.code] = false; });
    canvas.addEventListener('click', function (e) {
      var rect = canvas.getBoundingClientRect();
      var x = (e.clientX - rect.left) / rect.width * W;
      var y = (e.clientY - rect.top) / rect.height * H;
      TP.handleClick(app, x, y);
    });

    var last = performance.now(), acc = 0;
    function frame(now) {
      var dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!shot) {
        acc += dt;
        while (acc >= 1 / 60) { TP.updateApp(app, 1 / 60); acc -= 1 / 60; }
      }
      if (glCanvas && TP.render3D) TP.render3D(glCanvas, app);
      ctx.clearRect(0, 0, W, H);
      TP.render(ctx, W, H, app);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  TP.shotScene = shotScene;
  if (typeof document !== 'undefined' && document.getElementById) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
