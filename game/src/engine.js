// Turbo Picnic Grand Prix — race engine (pure logic, no DOM).
// The same code drives the browser game and the headless autopilot tests:
// createRace() builds a field of 8 karts on any of the 48 layouts in any
// of the 4 weathers, stepRace() advances physics, AI, items and the
// picnic-basket weight model at a fixed timestep.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};

  function makeRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function angleWrap(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  var SAMPLES = 480;

  // Build the centreline for a track (optionally reversed): control points
  // on a harmonically-bent ellipse, smoothed with a closed Catmull-Rom
  // spline, with elevation so climbs and descents are real.
  function buildTrack(track, reversed) {
    var ctrl = [];
    var NC = 16;
    for (var i = 0; i < NC; i++) {
      var a = (i / NC) * Math.PI * 2;
      var r = 1;
      track.shape.h.forEach(function (h, hi) {
        r += h[0] * Math.sin((hi === 0 ? 2 : hi === 1 ? 3 : 5) * a + h[1]);
      });
      var x = Math.cos(a) * track.shape.rx * r * 1.55;
      var y = Math.sin(a) * track.shape.ry * r * 1.55;
      var ca = Math.cos(track.shape.rot), sa = Math.sin(track.shape.rot);
      ctrl.push({ x: x * ca - y * sa, y: x * sa + y * ca });
    }
    var pts = [];
    for (var s = 0; s < SAMPLES; s++) {
      var t = (s / SAMPLES) * NC;
      var i0 = Math.floor(t) % NC, f = t - Math.floor(t);
      var p0 = ctrl[(i0 + NC - 1) % NC], p1 = ctrl[i0];
      var p2 = ctrl[(i0 + 1) % NC], p3 = ctrl[(i0 + 2) % NC];
      pts.push({ x: catmull(p0.x, p1.x, p2.x, p3.x, f), y: catmull(p0.y, p1.y, p2.y, p3.y, f) });
    }
    if (reversed) pts.reverse();
    var elevPhase = track.shape.h[0][1] * 2.3;
    for (var j = 0; j < SAMPLES; j++) {
      var prev = pts[(j + SAMPLES - 1) % SAMPLES], next = pts[(j + 1) % SAMPLES];
      var dx = next.x - prev.x, dy = next.y - prev.y;
      var len = Math.hypot(dx, dy) || 1;
      pts[j].tx = dx / len; pts[j].ty = dy / len;
      pts[j].nx = -pts[j].ty; pts[j].ny = pts[j].tx;
      pts[j].heading = Math.atan2(pts[j].ty, pts[j].tx);
      var u = j / SAMPLES;
      pts[j].elev = track.hills * (Math.sin(u * Math.PI * 4 + elevPhase) * 0.7 +
                                   Math.sin(u * Math.PI * 10 + elevPhase * 2) * 0.3);
      // curvature ahead, for AI braking and corner naming
      var ahead = pts[(j + 18) % SAMPLES];
      pts[j].curve = Math.abs(angleWrap(Math.atan2(ahead.y - pts[j].y, ahead.x - pts[j].x) - pts[j].heading));
    }
    // name the 8 corners at evenly spaced anchors, snapped to local
    // curvature maxima so the name sits on the actual bend
    var corners = [];
    for (var c = 0; c < 8; c++) {
      var anchor = Math.floor(((c + 0.5) / 8) * SAMPLES);
      var best = anchor, bestCurve = -1;
      for (var k = -26; k <= 26; k++) {
        var idx = (anchor + k + SAMPLES) % SAMPLES;
        if (pts[idx].curve > bestCurve) { bestCurve = pts[idx].curve; best = idx; }
      }
      corners.push({ name: track.corners[c], index: best });
      pts[best].corner = track.corners[c];
    }
    var length = 0;
    for (var m = 0; m < SAMPLES; m++) {
      var q = pts[(m + 1) % SAMPLES];
      length += Math.hypot(q.x - pts[m].x, q.y - pts[m].y);
    }
    return { track: track, reversed: !!reversed, points: pts, corners: corners,
             length: length, halfWidth: track.width };
  }
  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
                  (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  // Item boxes sit in rows across the road at fixed lap fractions.
  function buildItemBoxes(geom) {
    var boxes = [];
    var rows = [0.08, 0.21, 0.34, 0.47, 0.60, 0.73, 0.86, 0.96];
    rows.forEach(function (frac, ri) {
      var idx = Math.floor(frac * SAMPLES) % SAMPLES;
      [-0.55, 0, 0.55].forEach(function (lat, li) {
        var p = geom.points[idx];
        boxes.push({ x: p.x + p.nx * lat * geom.halfWidth,
                     y: p.y + p.ny * lat * geom.halfWidth,
                     index: idx, timer: 0, spin: (ri * 3 + li) * 0.7 });
      });
    });
    return boxes;
  }

  // Weighted item draw: racers further back draw stronger (and heavier)
  // items, which is exactly where the basket-weight trade-off bites.
  var ITEM_POOL = [
    ['chili', 16], ['banana', 14], ['sandwich', 12], ['tomato', 12],
    ['umbrella', 10], ['soda', 9], ['jam', 7], ['pie', 6],
    ['star', 5], ['magnet', 4], ['cake', 3], ['storm', 2],
  ];
  function drawItem(rng, place, fieldSize) {
    var boost = fieldSize > 1 ? (place - 1) / (fieldSize - 1) : 0; // 0 leader .. 1 last
    var total = 0, weights = ITEM_POOL.map(function (e, i) {
      var w = e[1] * (i >= 6 ? 0.4 + boost * 1.8 : 1.25 - boost * 0.5);
      total += w; return w;
    });
    var roll = rng() * total;
    for (var i = 0; i < ITEM_POOL.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return ITEM_POOL[i][0];
    }
    return 'chili';
  }

  function createRace(opts) {
    var track = TP.trackById(opts.trackId);
    var geom = buildTrack(track, opts.reversed);
    var rng = makeRng(opts.seed || 12345);
    var field = opts.field; // [{racerId, parts, isPlayer, name?}]
    var karts = field.map(function (entry, i) {
      var racer = TP.racerById(entry.racerId);
      var model = TP.modelById(entry.modelId || entry.model);
      var diy = TP.normalizeDiy(entry.diy);
      var stats = TP.buildStats(racer, entry.parts, model);
      // grid: two columns behind the start line, player starts last unless told
      var row = Math.floor(i / 2), col = i % 2 === 0 ? -0.45 : 0.45;
      var idx = (SAMPLES - 14 - row * 9 + SAMPLES) % SAMPLES;
      var p = geom.points[idx];
      return {
        slot: i, racer: racer, model: model, diy: diy, stats: stats, isPlayer: !!entry.isPlayer,
        x: p.x + p.nx * col * geom.halfWidth, y: p.y + p.ny * col * geom.halfWidth,
        heading: p.heading, vx: 0, vy: 0, speed: 0,
        index: idx, lap: 0, progress: idx - SAMPLES, place: i + 1,
        basket: [], basketKg: 0, boostTimer: 0, shieldTimer: 0, spinTimer: 0,
        stormTimer: 0, magnetTimer: 0, driftCharge: 0, drifting: false,
        steerVis: 0, wheelSpin: 0, slipTimer: 0, slipActive: false, accelVis: 0,
        // smoothed controls / body motion: inputs never jump in one frame
        steerSmooth: 0, throttleSmooth: 0, brakeSmooth: 0, yawRate: 0, yawVel: 0,
        driftBlend: 0, boostBlend: 0, offAmount: 0, lateral: 0,
        bumpCooldown: 0, wallCooldown: 0, jolt: 0, joltDir: 0, aiSpeedSmooth: 0,
        finished: false, finishTime: 0, bestLap: 0, lapStart: 0, lastLapTime: 0,
        aiOffset: (rng() - 0.5) * 0.9, aiItemDelay: 2 + rng() * 4,
        offTrack: false, surface: track.surface, cornerName: '', color: racer.color,
        topSpeed: 255 + stats.speed * 13, accelBase: 150 + stats.accel * 16,
      };
    });
    return {
      track: track, geom: geom, weather: opts.weather || 'sunny',
      laps: opts.laps || track.laps, karts: karts, boxes: buildItemBoxes(geom),
      hazards: [], projectiles: [], standings: karts.slice(), time: 0, countdown: opts.countdown == null ? 3.2 : opts.countdown,
      state: 'countdown', rng: rng, events: [], seed: opts.seed || 12345,
      reversed: !!opts.reversed,
    };
  }

  function nearestIndex(geom, kart) {
    var best = kart.index, bestD = Infinity;
    for (var k = -30; k <= 46; k++) {
      var idx = (kart.index + k + SAMPLES) % SAMPLES;
      var p = geom.points[idx];
      var d = (p.x - kart.x) * (p.x - kart.x) + (p.y - kart.y) * (p.y - kart.y);
      if (d < bestD) { bestD = d; best = idx; }
    }
    return best;
  }

  // AI / autopilot controller: chase a lookahead point on the centreline,
  // brake for curvature, spend items when the moment looks right.
  function aiInput(race, kart, dt) {
    var geom = race.geom;
    var look = Math.floor(16 + kart.speed * 0.10);
    var idx = (kart.index + look) % SAMPLES;
    var p = geom.points[idx];
    var wobble = Math.sin(race.time * 0.22 + kart.slot * 1.7) * 0.10;
    // traffic awareness: swing the aim point away from a kart just ahead
    // and lift off instead of ramming through it
    var avoid = 0, trafficLift = 0;
    race.karts.forEach(function (other) {
      if (other === kart) return;
      var dx = other.x - kart.x, dy = other.y - kart.y;
      var aheadDist = dx * Math.cos(kart.heading) + dy * Math.sin(kart.heading);
      var sideDist = -dx * Math.sin(kart.heading) + dy * Math.cos(kart.heading);
      if (aheadDist > 6 && aheadDist < 78 && Math.abs(sideDist) < 30) {
        avoid += (sideDist >= 0 ? -1 : 1) * (1 - Math.abs(sideDist) / 30) * 0.55;
        if (aheadDist < 46 && kart.speed > other.speed + 18) trafficLift = 1;
      }
    });
    var aimLat = clamp(kart.aiOffset + wobble + avoid, -0.92, 0.92);
    var tx = p.x + p.nx * aimLat * geom.halfWidth * 0.8;
    var ty = p.y + p.ny * aimLat * geom.halfWidth * 0.8;
    var want = Math.atan2(ty - kart.y, tx - kart.x);
    var diff = angleWrap(want - kart.heading);
    var curve = geom.points[(kart.index + 26) % SAMPLES].curve;
    var grip = TP.gripFor(race.weather, kart.surface, kart.stats.looseGrip);
    var rawTarget = kart.topSpeed * (0.72 + kart.racer.skill * 0.30) *
                      clamp(1.15 - curve * 1.5, 0.42, 1) * clamp(0.75 + grip * 0.35, 0.8, 1.1);
    if (!kart.aiSpeedSmooth) kart.aiSpeedSmooth = rawTarget;
    kart.aiSpeedSmooth += (rawTarget - kart.aiSpeedSmooth) * Math.min(1, dt * 1.6);
    var targetSpeed = kart.aiSpeedSmooth;
    // AI drifts through real corners and holds it long enough to charge
    if ((Math.abs(diff) > 0.30 || curve > 0.34) && kart.speed > 160 && kart.racer.skill > 0.83) {
      kart.aiDriftTimer = Math.max(kart.aiDriftTimer || 0, 0.85);
    }
    if (kart.aiDriftTimer > 0) kart.aiDriftTimer -= dt;
    var input = { steer: clamp(diff * 2.1, -1, 1),
                  throttle: trafficLift ? 0.25 : clamp((targetSpeed - kart.speed) / 55 + 0.55, 0, 1),
                  brake: kart.speed > targetSpeed * 1.16 ? clamp((kart.speed - targetSpeed * 1.16) / 70, 0.25, 1) : 0,
                  drift: kart.aiDriftTimer > 0 && Math.abs(diff) > 0.08, useItem: false, eat: false };
    kart.aiItemDelay -= dt;
    if (kart.basket.length && kart.aiItemDelay <= 0 && race.state === 'racing') {
      var item = TP.itemById(kart.basket[0]);
      var ahead = race.karts.some(function (o) { return o !== kart && o.progress > kart.progress && o.progress - kart.progress < 60; });
      var behind = race.karts.some(function (o) { return o !== kart && kart.progress - o.progress > 0 && kart.progress - o.progress < 40; });
      if (item.kind === 'snack') input.eat = kart.basketKg > 2.2 || kart.racer.temper > 0.6;
      else if (item.kind === 'hazard') input.useItem = behind || kart.racer.temper > 0.65;
      else if (item.kind === 'projectile' || item.kind === 'storm' || item.kind === 'magnet') input.useItem = ahead || item.kind === 'storm';
      else input.useItem = Math.abs(diff) < 0.25;
      if (input.useItem || input.eat) kart.aiItemDelay = 2.5 + race.rng() * 4;
    }
    return input;
  }

  function useItem(race, kart, eatOnly) {
    if (!kart.basket.length) return;
    var id = kart.basket[0];
    var item = TP.itemById(id);
    if (eatOnly && item.kind !== 'snack') {
      // eating a non-snack: nibble it for a tiny boost, still shed the weight
      kart.basket.shift();
      kart.boostTimer = Math.max(kart.boostTimer, 0.35);
      race.events.push({ type: 'eat', kart: kart.slot, item: id });
      return;
    }
    kart.basket.shift();
    var fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
    switch (item.kind) {
      case 'boost': kart.boostTimer = Math.max(kart.boostTimer, id === 'soda' ? 1.7 : 1.0); break;
      case 'shield': kart.shieldTimer = 6; break;
      case 'star': kart.boostTimer = Math.max(kart.boostTimer, 1.4); kart.shieldTimer = 4; break;
      case 'snack': kart.boostTimer = Math.max(kart.boostTimer, id === 'cake' ? 0.9 : 0.55); break;
      case 'hazard':
        race.hazards.push({ x: kart.x - fx * 26, y: kart.y - fy * 26, kind: id,
                            radius: id === 'jam' ? 26 : 15, owner: kart.slot, life: 25 });
        break;
      case 'projectile':
        race.projectiles.push({ x: kart.x + fx * 24, y: kart.y + fy * 24,
          vx: fx * 430 + kart.vx * 0.5, vy: fy * 430 + kart.vy * 0.5,
          kind: id, owner: kart.slot, life: 3.2 });
        break;
      case 'magnet': kart.magnetTimer = 5; break;
      case 'storm': {
        var leader = race.karts.slice().sort(function (a, b) { return b.progress - a.progress; })[0];
        if (leader && leader !== kart) leader.stormTimer = 4;
        else kart.stormTimer = 2;
        break;
      }
    }
    race.events.push({ type: eatOnly ? 'eat' : 'use', kart: kart.slot, item: id });
  }

  function hitKart(race, kart, cause, owner) {
    if (kart.shieldTimer > 0) {
      kart.shieldTimer = 0;
      race.events.push({ type: 'blocked', kart: kart.slot, cause: cause });
      return;
    }
    kart.spinTimer = 1.1;
    kart.spinDir = ((kart.slot * 7 + Math.floor(race.time * 3)) % 2) ? 1 : -1;
    kart.vx *= 0.25; kart.vy *= 0.25;
    kart.jolt = 1; kart.joltDir = kart.spinDir;
    race.events.push({ type: 'hit', kart: kart.slot, cause: cause, owner: owner, x: kart.x, y: kart.y });
  }

  function stepKart(race, kart, input, dt) {
    var geom = race.geom;
    var idx = nearestIndex(geom, kart);
    var prevIdx = kart.index;
    kart.index = idx;
    var p = geom.points[idx];
    var lateral = (kart.x - p.x) * p.nx + (kart.y - p.y) * p.ny;
    kart.lateral = lateral;
    // kerb -> verge is a gradient, not a cliff: rumble strip first,
    // then full off-track drag once the whole kart is off the road
    kart.offAmount = clamp((Math.abs(lateral) - geom.halfWidth + 4) / 10, 0, 1);
    kart.offTrack = kart.offAmount > 0.45;
    kart.surface = kart.offTrack ? offTrackSurface(race.track) : race.track.surface;
    if (p.corner) kart.cornerName = p.corner;
    // lap counting by crossing the start sample
    if (prevIdx > SAMPLES * 0.8 && idx < SAMPLES * 0.2 && race.state === 'racing') {
      kart.lap++;
      var lapTime = race.time - kart.lapStart;
      kart.lastLapTime = lapTime;
      if (kart.lap > 1 && (!kart.bestLap || lapTime < kart.bestLap)) kart.bestLap = lapTime;
      kart.lapStart = race.time;
      race.events.push({ type: 'lap', kart: kart.slot, lap: kart.lap });
      if (kart.lap > race.laps && !kart.finished) {
        kart.finished = true;
        kart.finishTime = race.time;
        race.events.push({ type: 'finish', kart: kart.slot, time: race.time });
      }
    }
    kart.progress = (kart.lap - 1) * SAMPLES + idx;
    if (kart.lap === 0) kart.progress = idx - SAMPLES;

    kart.basketKg = kart.basket.reduce(function (sum, id) { return sum + TP.itemById(id).kg; }, 0);
    ['boostTimer', 'shieldTimer', 'spinTimer', 'stormTimer', 'magnetTimer'].forEach(function (k) {
      if (kart[k] > 0) kart[k] = Math.max(0, kart[k] - dt);
    });
    if (kart.eliminated) {
      // elimination mode: out of the race, rolls to a stop, no items
      input = { steer: 0, throttle: 0, brake: 0.6, drift: false };
    } else if (race.state !== 'racing' || kart.finished) {
      input = { steer: kart.finished ? input.steer : 0, throttle: kart.finished ? 0.6 : 0, brake: 0, drift: false };
    }
    if (input.useItem) useItem(race, kart, false);
    if (input.eat) useItem(race, kart, true);
    kart.bumpCooldown = Math.max(0, kart.bumpCooldown - dt);
    kart.wallCooldown = Math.max(0, kart.wallCooldown - dt);
    kart.jolt = Math.max(0, kart.jolt - dt * 2.6);
    // --- smoothed controls: wheel, pedals and boost all ramp ---
    function approach(cur, target, rate) {
      return cur + (target - cur) * (1 - Math.exp(-dt * rate));
    }
    var steerTarget = clamp(input.steer || 0, -1, 1);
    // counter-steering (sign flip) answers faster than winding lock on
    var steerRateIn = steerTarget === 0 ? 9.5
      : (kart.steerSmooth * steerTarget < 0 ? 11 : 6.8);
    kart.steerSmooth = approach(kart.steerSmooth, steerTarget, steerRateIn);
    kart.throttleSmooth = approach(kart.throttleSmooth, clamp(input.throttle || 0, 0, 1),
                                   input.throttle ? 4.6 : 7.5);
    kart.brakeSmooth = approach(kart.brakeSmooth, clamp(input.brake || 0, 0, 1),
                                input.brake ? 8.5 : 10);
    kart.boostBlend = approach(kart.boostBlend, kart.boostTimer > 0 ? 1 : 0,
                               kart.boostTimer > 0 ? 5.5 : 3.2);

    var grip = TP.gripFor(race.weather, kart.surface, kart.stats.looseGrip);
    var surf = TP.surfaceById(kart.surface);
    var fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
    var fwdSpeed = kart.vx * fx + kart.vy * fy;
    kart.speed = fwdSpeed;

    // drift state blends in/out so the slide angle grows and settles
    // instead of snapping on the frame SHIFT is pressed/released
    var wantDrift = !!input.drift && Math.abs(kart.steerSmooth) > 0.22 &&
                    fwdSpeed > 145 && kart.spinTimer <= 0;
    var wasDrifting = kart.drifting;
    kart.driftBlend = approach(kart.driftBlend, wantDrift ? 1 : 0, wantDrift ? 5.2 : 6.5);
    kart.drifting = kart.driftBlend > 0.45;
    if (kart.drifting) {
      kart.driftCharge = Math.min(2.2, kart.driftCharge + dt * kart.stats.driftRate * kart.driftBlend);
    } else if (wasDrifting && !wantDrift && kart.driftCharge > 0.45) {
      kart.boostTimer = Math.max(kart.boostTimer, kart.driftCharge > 1.4 ? 1.5 : 0.8);
      race.events.push({ type: 'driftBoost', kart: kart.slot, charge: kart.driftCharge });
      kart.driftCharge = 0;
    } else if (!kart.drifting) kart.driftCharge = Math.max(0, kart.driftCharge - dt * 2);

    // steering: nimble at low speed, calmer at top speed (the wheel
    // effectively gets heavier), yaw rate itself is smoothed, and a
    // spinning kart rotates fast then settles rather than at a
    // constant rate. Collision yaw (yawVel) decays on top.
    if (kart.spinTimer > 0) {
      var spinRate = 10.5 * Math.pow(clamp(kart.spinTimer / 1.1, 0, 1), 0.65);
      kart.heading += dt * spinRate * (kart.spinDir || 1);
      kart.yawRate = approach(kart.yawRate, 0, 6);
    } else {
      var steerRate = (1.62 + kart.stats.handling * 0.11) * clamp(0.45 + grip * 0.65, 0.5, 1.15);
      steerRate /= 1 + Math.max(0, Math.abs(fwdSpeed) - 150) / 300;
      var speedFactor = Math.sqrt(clamp(Math.abs(fwdSpeed) / 85, 0, 1)) * (fwdSpeed < 0 ? -1 : 1);
      var wantYaw = kart.steerSmooth * steerRate * speedFactor * (1 + 0.38 * kart.driftBlend);
      kart.yawRate = approach(kart.yawRate, wantYaw, kart.drifting ? 7.5 : 10.5);
      kart.heading += kart.yawRate * dt;
    }
    if (kart.yawVel) {
      kart.heading += kart.yawVel * dt;
      kart.yawVel *= Math.exp(-dt * 4.2);
      if (Math.abs(kart.yawVel) < 0.01) kart.yawVel = 0;
    }
    kart.heading = angleWrap(kart.heading);
    fx = Math.cos(kart.heading); fy = Math.sin(kart.heading);
    // forward speed along the NEW nose (velocity kept from before)
    fwdSpeed = kart.vx * fx + kart.vy * fy;

    // engine force, divided by real mass: kart + basket contents.
    var mass = 42 + kart.stats.weight * 5 + kart.basketKg * 9 * kart.stats.weightFactor;
    var massFactor = 72 / mass;
    var top = kart.topSpeed * (1 + 0.38 * kart.boostBlend) * (kart.stormTimer > 0 ? 0.62 : 1);
    var accel = 0;
    if (kart.throttleSmooth > 0.01 && kart.spinTimer <= 0) {
      // torque curve: strong launch, easing off as speed nears the top
      var torque = clamp(1.12 - fwdSpeed / (top * 1.18), 0, 1.12);
      accel = kart.accelBase * massFactor * torque * kart.throttleSmooth;
      accel += 185 * massFactor * kart.boostBlend * kart.throttleSmooth;
    }
    if (kart.brakeSmooth > 0.01) {
      // brake hard while rolling forward, then a capped reverse
      accel -= (fwdSpeed > 14 ? 275 : (fwdSpeed > -72 ? 95 : 0)) * kart.brakeSmooth;
    }
    // slope: elevation gradient along the road; a heavy basket crawls up
    // and flies down.
    var aheadP = geom.points[(idx + 6) % SAMPLES];
    var slope = (aheadP.elev - p.elev) / 30;
    kart.slope = slope; // HUD: climb warning when the basket is heavy
    accel -= slope * 46 * (1 + kart.basketKg * 0.16 * kart.stats.weightFactor) * (fwdSpeed >= 0 ? 1 : 0.4);
    kart.vx += fx * accel * dt;
    kart.vy += fy * accel * dt;

    // magnet pulls toward the leader
    if (kart.magnetTimer > 0) {
      var leader = race.karts.slice().sort(function (a, b) { return b.progress - a.progress; })[0];
      if (leader && leader !== kart) {
        var dx = leader.x - kart.x, dy = leader.y - kart.y;
        var d = Math.hypot(dx, dy) || 1;
        kart.vx += (dx / d) * 130 * dt; kart.vy += (dy / d) * 130 * dt;
      }
    }

    // grip: kill lateral velocity at a rate set by surface x weather;
    // drifting deliberately keeps some slide.
    var latX = kart.vx - fx * fwdSpeed, latY = kart.vy - fy * fwdSpeed;
    var latKill = clamp(grip * (7.5 - 5.3 * kart.driftBlend), 0.6, 9);
    var keep = Math.exp(-latKill * dt);
    kart.vx = fx * fwdSpeed + latX * keep;
    kart.vy = fy * fwdSpeed + latY * keep;

    // drag: rolling resistance, surface drag, graded verge drag,
    // storm headwind. Off the road the kart also bleeds top speed.
    var drag = 0.25 + surf.drag * 2.4 * (0.35 + 0.65 * kart.offAmount) +
               0.62 * kart.offAmount + (kart.stormTimer > 0 ? 0.8 : 0);
    var dragKeep = Math.exp(-drag * dt * clamp(Math.abs(fwdSpeed) / 160, 0.15, 1));
    kart.vx *= dragKeep; kart.vy *= dragKeep;

    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.speed = kart.vx * fx + kart.vy * fy;
    // visual state follows the same smoothed controls the physics used
    kart.steerVis = kart.steerSmooth;
    kart.wheelSpin += kart.speed * dt / 5.8;
  }

  function offTrackSurface(track) {
    // the verge: grass beside tarmac, deeper stuff beside loose surfaces
    if (track.surface === 'ice') return 'grass';
    if (track.surface === 'sand') return 'sand';
    if (track.surface === 'boardwalk') return 'grass';
    return track.surface === 'asphalt' ? 'grass' : 'mud';
  }

  // ---------- collision ----------
  // A kart is a capsule: a segment along its nose-tail axis with a
  // radius matching the modelled body (~24 wide, ~46 long). Two
  // karts collide when their segments come within two radii.
  var KART_HALF_LEN = 11, KART_RADIUS = 12;
  // guardrail sits at halfWidth + 20 in the 3D scene; the kart centre
  // may reach halfWidth + WALL_OFFSET before its flank touches it
  var WALL_OFFSET = 8;

  function capsuleEnds(kart) {
    var fx = Math.cos(kart.heading), fy = Math.sin(kart.heading);
    return [{ x: kart.x - fx * KART_HALF_LEN, y: kart.y - fy * KART_HALF_LEN },
            { x: kart.x + fx * KART_HALF_LEN, y: kart.y + fy * KART_HALF_LEN }];
  }
  function closestOnSegment(px, py, a, b) {
    var abx = b.x - a.x, aby = b.y - a.y;
    var t = ((px - a.x) * abx + (py - a.y) * aby) / (abx * abx + aby * aby || 1);
    t = clamp(t, 0, 1);
    return { x: a.x + abx * t, y: a.y + aby * t };
  }
  // closest points between two kart capsules (+ distance)
  function capsuleContact(a, b) {
    var ea = capsuleEnds(a), eb = capsuleEnds(b);
    var best = null;
    [[ea[0], eb], [ea[1], eb]].forEach(function (pair) {
      var q = closestOnSegment(pair[0].x, pair[0].y, pair[1][0], pair[1][1]);
      var d = Math.hypot(pair[0].x - q.x, pair[0].y - q.y);
      if (!best || d < best.d) best = { d: d, pa: pair[0], pb: q };
    });
    [[eb[0], ea], [eb[1], ea]].forEach(function (pair) {
      var q = closestOnSegment(pair[0].x, pair[0].y, pair[1][0], pair[1][1]);
      var d = Math.hypot(pair[0].x - q.x, pair[0].y - q.y);
      if (d < best.d) best = { d: d, pa: q, pb: pair[0] };
    });
    return best;
  }
  function pointCapsuleDist(px, py, kart) {
    var e = capsuleEnds(kart);
    var q = closestOnSegment(px, py, e[0], e[1]);
    return Math.hypot(px - q.x, py - q.y);
  }
  function kartMass(kart) {
    return 42 + kart.stats.weight * 5 + kart.basketKg * 9 * kart.stats.weightFactor;
  }

  // Kart vs kart: positional separation so bodies never overlap, plus
  // a momentum impulse along the contact normal (heavier kart shoves
  // lighter), tangential friction, and a yaw kick when the hit lands
  // off-centre. Returns impact strength (0 = no contact).
  function collideKarts(race, a, b) {
    var contact = capsuleContact(a, b);
    var minDist = KART_RADIUS * 2;
    if (contact.d >= minDist) return 0;
    var nx = contact.pb.x - contact.pa.x, ny = contact.pb.y - contact.pa.y;
    var d = Math.hypot(nx, ny);
    if (d < 0.001) { // centres exactly on top of each other: split sideways
      nx = -Math.sin(a.heading); ny = Math.cos(a.heading); d = 1;
    } else { nx /= d; ny /= d; }
    var ma = kartMass(a), mb = kartMass(b);
    var total = ma + mb;
    var penetration = minDist - contact.d;
    a.x -= nx * penetration * (mb / total); a.y -= ny * penetration * (mb / total);
    b.x += nx * penetration * (ma / total); b.y += ny * penetration * (ma / total);
    // impulse: only while closing, restitution keeps it bouncy not sticky
    var rvx = b.vx - a.vx, rvy = b.vy - a.vy;
    var closing = -(rvx * nx + rvy * ny);
    var strength = 0;
    if (closing > 0) {
      var restitution = 0.28;
      var impulse = 0.88 * (1 + restitution) * closing / (1 / ma + 1 / mb);
      a.vx -= nx * impulse / ma; a.vy -= ny * impulse / ma;
      b.vx += nx * impulse / mb; b.vy += ny * impulse / mb;
      // tangential friction: sideswipe scrubs speed off both
      var tx = -ny, ty = nx;
      var relTan = rvx * tx + rvy * ty;
      var fric = clamp(relTan * 0.32, -60, 60) / (1 / ma + 1 / mb) * 0.02;
      a.vx += tx * fric / ma * 10; a.vy += ty * fric / ma * 10;
      b.vx -= tx * fric / mb * 10; b.vy -= ty * fric / mb * 10;
      // off-centre hits twist the nose
      var cax = contact.pa.x - a.x, cay = contact.pa.y - a.y;
      var cbx = contact.pb.x - b.x, cby = contact.pb.y - b.y;
      a.yawVel = clamp((a.yawVel || 0) - (cax * ny - cay * nx) * impulse / ma * 0.004, -2.4, 2.4);
      b.yawVel = clamp((b.yawVel || 0) + (cbx * ny - cby * nx) * impulse / mb * 0.004, -2.4, 2.4);
      strength = closing;
    }
    if (strength > 14) {
      var cx = (contact.pa.x + contact.pb.x) / 2, cy = (contact.pa.y + contact.pb.y) / 2;
      [a, b].forEach(function (kart, i) {
        kart.jolt = Math.max(kart.jolt, clamp(strength / 170, 0.25, 1));
        kart.joltDir = i === 0 ? 1 : -1;
      });
      if (a.bumpCooldown <= 0 && b.bumpCooldown <= 0) {
        race.events.push({ type: 'bump', kart: a.slot, other: b.slot,
                           x: cx, y: cy, strength: strength });
        a.bumpCooldown = 0.22; b.bumpCooldown = 0.22;
      }
    }
    return strength;
  }

  // Kart vs guardrail: the centre may run onto the kerb and verge,
  // but the rail stops it. The outward velocity component is killed
  // and partly reflected, the along-rail speed is scrubbed, and the
  // nose is nudged back toward the road — a scrape, not a teleport.
  function collideWall(race, kart) {
    var geom = race.geom;
    var idx = nearestIndex(geom, kart);
    var p = geom.points[idx];
    var lateral = (kart.x - p.x) * p.nx + (kart.y - p.y) * p.ny;
    var limit = geom.halfWidth + WALL_OFFSET;
    if (Math.abs(lateral) <= limit) return 0;
    var side = lateral > 0 ? 1 : -1;
    var over = Math.abs(lateral) - limit;
    kart.x -= p.nx * side * over;
    kart.y -= p.ny * side * over;
    kart.lateral = side * limit;
    var vn = kart.vx * p.nx * side + kart.vy * p.ny * side; // outward speed
    var strength = 0;
    if (vn > 0) {
      var bounce = vn > 55 ? 0.32 : 0.08; // hard hit rebounds, scrape doesn't
      kart.vx -= p.nx * side * vn * (1 + bounce);
      kart.vy -= p.ny * side * vn * (1 + bounce);
      // scrub along-rail speed, more the harder the hit
      var scrub = clamp(0.10 + vn / 420, 0.10, 0.42);
      var vt = kart.vx * p.tx + kart.vy * p.ty;
      kart.vx -= p.tx * vt * scrub;
      kart.vy -= p.ty * vt * scrub;
      // nose deflects away from the rail
      var headingVsRoad = angleWrap(kart.heading - p.heading);
      kart.yawVel = clamp((kart.yawVel || 0) - side * clamp(vn / 160, 0.15, 1.1) *
                          (headingVsRoad * side > 0 ? 1 : 0.35), -2.2, 2.2);
      strength = vn;
      kart.jolt = Math.max(kart.jolt, clamp(vn / 190, 0.2, 1));
      kart.joltDir = -side;
      if (vn > 26 && kart.wallCooldown <= 0) {
        race.events.push({ type: 'wall', kart: kart.slot, strength: vn,
                           x: kart.x + p.nx * side * KART_RADIUS,
                           y: kart.y + p.ny * side * KART_RADIUS });
        kart.wallCooldown = 0.28;
      }
    }
    return strength;
  }

  function stepRace(race, playerInput, dt) {
    race.events = [];
    if (race.state === 'countdown') {
      race.countdown -= dt;
      if (race.countdown <= 0) { race.state = 'racing'; race.karts.forEach(function (k) { k.lapStart = 0; }); }
    } else {
      race.time += dt;
    }
    race.karts.forEach(function (kart) {
      var input = kart.isPlayer && playerInput ? playerInput : aiInput(race, kart, dt);
      stepKart(race, kart, input, dt);
    });
    // collisions, two relaxation passes so a pack squeeze resolves
    // without leaving anyone overlapped or pushed through the rail
    for (var pass = 0; pass < 2; pass++) {
      for (var i = 0; i < race.karts.length; i++) {
        for (var j = i + 1; j < race.karts.length; j++) {
          if (race.karts[i].eliminated || race.karts[j].eliminated) continue;
          collideKarts(race, race.karts[i], race.karts[j]);
        }
      }
      race.karts.forEach(function (kart) { collideWall(race, kart); });
    }
    // refresh forward speed after impulses
    race.karts.forEach(function (kart) {
      kart.speed = kart.vx * Math.cos(kart.heading) + kart.vy * Math.sin(kart.heading);
    });
    // item boxes
    race.boxes.forEach(function (box) {
      if (box.timer > 0) { box.timer -= dt; return; }
      for (var k = 0; k < race.karts.length; k++) {
        var kart = race.karts[k];
        // capsule vs box: any part of the kart touching the cube counts
        var reach = kart.magnetTimer > 0 ? 58 : KART_RADIUS + 8;
        if (pointCapsuleDist(box.x, box.y, kart) < reach &&
            kart.basket.length < kart.stats.capacity && !kart.finished) {
          var itemId = drawItem(race.rng, kart.place, race.karts.length);
          kart.basket.push(itemId);
          box.timer = 6;
          race.events.push({ type: 'pickup', kart: kart.slot, item: itemId });
          break;
        }
      }
    });
    // hazards
    race.hazards = race.hazards.filter(function (hz) {
      hz.life -= dt;
      if (hz.life <= 0) return false;
      for (var k = 0; k < race.karts.length; k++) {
        var kart = race.karts[k];
        if (kart.slot === hz.owner && hz.life > 24.2) continue;
        if (pointCapsuleDist(hz.x, hz.y, kart) < hz.radius + 7 && kart.spinTimer <= 0 && !kart.eliminated) {
          hitKart(race, kart, hz.kind, hz.owner);
          return false;
        }
      }
      return true;
    });
    // projectiles home slightly toward the kart ahead of the owner
    race.projectiles = race.projectiles.filter(function (pr) {
      pr.life -= dt;
      if (pr.life <= 0) return false;
      var owner = race.karts[pr.owner];
      var target = null, bestGap = Infinity;
      race.karts.forEach(function (o) {
        if (o === owner) return;
        var gap = o.progress - owner.progress;
        if (gap > 0 && gap < bestGap) { bestGap = gap; target = o; }
      });
      if (target) {
        var want = Math.atan2(target.y - pr.y, target.x - pr.x);
        var cur = Math.atan2(pr.vy, pr.vx);
        var turn = clamp(angleWrap(want - cur), -1.6 * dt, 1.6 * dt);
        var sp = Math.hypot(pr.vx, pr.vy);
        pr.vx = Math.cos(cur + turn) * sp; pr.vy = Math.sin(cur + turn) * sp;
      }
      var prevX = pr.x, prevY = pr.y;
      pr.x += pr.vx * dt; pr.y += pr.vy * dt;
      // guardrail stops projectiles too
      if (pr.index == null) pr.index = owner.index;
      pr.index = nearestIndex(race.geom, pr);
      var nearP = race.geom.points[pr.index];
      if (Math.abs((pr.x - nearP.x) * nearP.nx + (pr.y - nearP.y) * nearP.ny) >
          race.geom.halfWidth + WALL_OFFSET + KART_RADIUS) return false;
      for (var k = 0; k < race.karts.length; k++) {
        var kart = race.karts[k];
        if (kart.slot === pr.owner) continue;
        // swept test: fast projectiles can't tunnel through a kart
        var ends = capsuleEnds(kart);
        var segA = { x: prevX, y: prevY }, segB = { x: pr.x, y: pr.y };
        var q1 = closestOnSegment(ends[0].x, ends[0].y, segA, segB);
        var q2 = closestOnSegment(ends[1].x, ends[1].y, segA, segB);
        var q3 = closestOnSegment(prevX, prevY, ends[0], ends[1]);
        var q4 = closestOnSegment(pr.x, pr.y, ends[0], ends[1]);
        var swept = Math.min(
          Math.hypot(ends[0].x - q1.x, ends[0].y - q1.y),
          Math.hypot(ends[1].x - q2.x, ends[1].y - q2.y),
          Math.hypot(prevX - q3.x, prevY - q3.y),
          Math.hypot(pr.x - q4.x, pr.y - q4.y));
        if (swept < KART_RADIUS + 6 && !kart.eliminated) {
          hitKart(race, kart, pr.kind, pr.owner);
          return false;
        }
      }
      return true;
    });
    // slipstream: tuck in behind a rival to charge a draft boost,
    // KartRider-style — the wind streaks show while it builds
    race.karts.forEach(function (kart) {
      var drafting = false;
      if (race.state === 'racing' && kart.speed > 175 && !kart.finished) {
        race.karts.forEach(function (other) {
          if (other === kart) return;
          var gap = other.progress - kart.progress;
          var dist = Math.hypot(other.x - kart.x, other.y - kart.y);
          if (gap > 3 && gap < 30 && dist > 34 && dist < 105) drafting = true;
        });
      }
      kart.slipActive = drafting;
      if (drafting) {
        kart.slipTimer += dt;
        if (kart.slipTimer > 1.15) {
          kart.slipTimer = 0;
          kart.boostTimer = Math.max(kart.boostTimer, 0.95);
          race.events.push({ type: 'slipstream', kart: kart.slot });
        }
      } else {
        kart.slipTimer = Math.max(0, kart.slipTimer - dt * 1.6);
      }
    });
    // places
    var sorted = race.karts.slice().sort(function (a, b) {
      if (a.eliminated && b.eliminated) return (a.elimPlace || 99) - (b.elimPlace || 99);
      if (a.eliminated) return 1;
      if (b.eliminated) return -1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach(function (kart, i) { kart.place = i + 1; });
    race.standings = sorted;
    if (race.karts.every(function (k) { return k.finished; })) race.state = 'finished';
    return race.events;
  }

  TP.SAMPLES = SAMPLES;
  TP.makeRng = makeRng;
  TP.buildTrack = buildTrack;
  TP.createRace = createRace;
  TP.stepRace = stepRace;
  TP.aiInput = aiInput;
  TP.clamp = clamp;
  TP.angleWrap = angleWrap;
  TP.KART_RADIUS = KART_RADIUS;
  TP.KART_HALF_LEN = KART_HALF_LEN;
  TP.WALL_OFFSET = WALL_OFFSET;
  TP._capsuleContact = capsuleContact;
  TP._pointCapsuleDist = pointCapsuleDist;
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
