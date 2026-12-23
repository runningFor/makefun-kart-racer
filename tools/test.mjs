// Headless tests for Turbo Picnic Grand Prix: catalogue counts match the
// title numbers, and autopilot fields finish races on different tracks
// in different weathers. Run: node tools/test.mjs
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['data-tracks', 'data-racers', 'data-items', 'engine', 'modes', 'audio', 'render', 'render2', 'render3d', 'kart3d', 'scene3d', 'ui', 'main']) {
  require(join(root, 'game', 'src', f + '.js'));
}
const TP = globalThis.TP;
let failures = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : ''));
  if (!ok) failures++;
}

const corners = TP.TRACKS.reduce((a, t) => a + t.corners.length, 0);
check('24 tracks / 48 layouts', TP.TRACKS.length === 24 && TP.TRACKS.length * 2 === 48);
check('192 named corners (24 x 8, all unique)', corners === 192 &&
  new Set(TP.TRACKS.flatMap(t => t.corners)).size === 192, String(corners));
check('16 racers / 16 karts', TP.RACERS.length === 16 && new Set(TP.RACERS.map(r => r.kart)).size === 16);
check('24 parts (4 slots x 6)', TP.PARTS.length === 24 && TP.PART_SLOTS.every(s => TP.partsInSlot(s).length === 6));
check('12 items, all weighted', TP.ITEMS.length === 12 && TP.ITEMS.every(i => i.kg > 0));
check('8 cups x 4 races', TP.CUPS.length === 8 && TP.CUPS.every(c => c.tracks.length === 4));
check('20 championship rounds', TP.CHAMPIONSHIP.length === 20);
{
  const medals = TP.buildMedals(TP.TRACKS, TP.CUPS, TP.RACERS, TP.MODES);
  const byKind = k => medals.filter(m => m.id.startsWith(k)).length;
  check('144 medals = 72 track + 24 cup + 20 round + 16 rival + 12 mode',
    medals.length === 144 && byKind('track-') === 72 && byKind('cup-') === 24 &&
    byKind('round-') === 20 && byKind('rival-') === 16 && byKind('mode-') === 12 &&
    new Set(medals.map(m => m.id)).size === 144,
    `track ${byKind('track-')} cup ${byKind('cup-')} round ${byKind('round-')} ` +
    `rival ${byKind('rival-')} mode ${byKind('mode-')}`);
}
check('4 game modes', TP.MODES.length === 4 &&
  TP.MODES.map(m => m.id).join(',') === 'grand-prix,time-trial,elimination,item-brawl');
check('4 weathers x 6 surfaces grip matrix',
  TP.WEATHERS.length === 4 && TP.SURFACES.length === 6 &&
  TP.WEATHERS.every(w => TP.SURFACES.every(s => TP.GRIP_MATRIX[w.id][s.id] > 0)));
check('3,072 race setups = 48 layouts x 4 weathers x 16 racers',
  TP.TRACKS.length * 2 * TP.WEATHERS.length * TP.RACERS.length === 3072);
check('rain really cuts boardwalk grip',
  TP.gripFor('rain', 'boardwalk', 0) < TP.gripFor('sunny', 'boardwalk', 0) * 0.75);

function autopilotRace(trackId, weather, reversed, seed) {
  const field = TP.RACERS.slice(0, 8).map((r, i) => ({
    racerId: r.id, isPlayer: i === 0,
    parts: { engine: 'eng-soda', tyres: 'tyr-waffle', basket: 'bsk-wicker', spoiler: 'spl-umbrella' },
  }));
  const race = TP.createRace({ trackId, weather, reversed, seed, field, countdown: 0 });
  race.state = 'racing';
  let t = 0, pickups = 0, hits = 0, driftBoosts = 0;
  while (race.state !== 'finished' && t < 300) {
    const ev = TP.stepRace(race, null, 1 / 60);
    pickups += ev.filter(e => e.type === 'pickup').length;
    hits += ev.filter(e => e.type === 'hit').length;
    driftBoosts += ev.filter(e => e.type === 'driftBoost').length;
    t += 1 / 60;
  }
  return { race, t, pickups, hits, driftBoosts };
}

for (const [track, weather, rev] of [
  ['gingham-meadows', 'sunny', false],
  ['glacier-sorbet', 'snow', true],
  ['marshmallow-alps', 'rain', false],
  ['pretzel-pier', 'dusk', true],
  ['lavender-lawns', 'rain', false],
  ['apricot-dunes', 'sunny', true],
  ['truffle-hollow', 'dusk', false],
  ['yogurt-glacier', 'snow', true],
]) {
  const r = autopilotRace(track, weather, rev, 42);
  check(`autopilot finishes ${track} (${weather}${rev ? ', reversed' : ''})`,
    r.race.state === 'finished' && r.race.karts.every(k => k.finished),
    `winner ${r.race.standings[0].racer.name} in ${r.race.standings[0].finishTime.toFixed(1)}s, ` +
    `${r.pickups} item pickups, ${r.hits} item hits, ${r.driftBoosts} drift boosts`);
}

// Basket weight really slows a climb: same kart, empty vs cake-loaded,
// accelerating up the steepest slope of Marshmallow Alps.
{
  const mk = (basket) => {
    const race = TP.createRace({
      trackId: 'marshmallow-alps', weather: 'sunny', seed: 5, countdown: 0,
      field: [{ racerId: 'pippa', isPlayer: true, parts: { engine: 'eng-kettle', tyres: 'tyr-bald', basket: 'bsk-wicker', spoiler: 'spl-napkin' } }],
    });
    race.state = 'racing';
    race.karts[0].basket = basket.slice();
    return race;
  };
  const light = mk([]), heavy = mk(['cake', 'storm', 'magnet']);
  for (let i = 0; i < 60 * 20; i++) {
    TP.stepRace(light, null, 1 / 60);
    TP.stepRace(heavy, null, 1 / 60);
  }
  check('a loaded basket (8.0 kg) really costs distance',
    light.karts[0].progress > heavy.karts[0].progress + 20,
    `empty basket progress ${light.karts[0].progress} vs loaded ${heavy.karts[0].progress} after 20s`);
}

// --- 3D upgrade checks: real geometry, every weather, slipstream ---
{
  const app = TP.shotScene('race');
  const parts = TP._kartParts(app.race.karts[0], [0, 0, 0.1, 0.1]);
  check('3D kart body is real modelled geometry', parts.body.n > 5000, parts.body.n + ' verts');
  check('3D wheels/basket/steering are separate animated parts',
    parts.wheelF.n > 500 && parts.wheelR.n > 500 && parts.basket.n > 200 && parts.steering.n > 200);
  for (const scene of ['title', 'grid', 'race', 'garage']) {
    TP._resetRender3D();
    const a = TP.shotScene(scene);
    let frame = null;
    for (let i = 0; i < 12; i++) frame = TP._prepareFrame3D(a, 1 / 60);
    const dyn = frame.dynO.n + frame.dynT.n + frame.dynA.n;
    let finite = true;
    for (const b of [frame.dynO, frame.dynT, frame.dynA]) {
      for (let i = 0; i < b.n * 13; i += 997) if (!Number.isFinite(b.a[i])) finite = false;
    }
    check(`3D frame builds for ${scene} screen`,
      frame.scene.data.vertexCount > 150000 && dyn > 80000 && finite,
      `scene ${frame.scene.data.vertexCount} verts, dynamic ${dyn} verts`);
  }
  for (const weather of ['sunny', 'rain', 'snow', 'dusk']) {
    TP._resetRender3D();
    const a = TP.createApp();
    TP.startRace(a, 'glacier-sorbet', weather, true);
    a.race.countdown = 0; a.race.state = 'racing';
    for (let i = 0; i < 60 * 6; i++) TP.updateApp(a, 1 / 60);
    let frame = null;
    for (let i = 0; i < 20; i++) frame = TP._prepareFrame3D(a, 1 / 60);
    check(`3D race frame builds in ${weather}`, frame.dynO.n > 80000,
      frame.dynO.n + frame.dynT.n + frame.dynA.n + ' dynamic verts');
  }
  // every one of the 24 circuits builds a 3D scene
  let allScenes = true, minVerts = Infinity;
  for (const track of TP.TRACKS) {
    const race = TP.createRace({ trackId: track.id, weather: 'sunny', seed: 7,
      field: [{ racerId: 'pippa', isPlayer: true, parts: {} }] });
    const data = TP._buildTrackScene(race);
    if (data.vertexCount < 120000) allScenes = false;
    minVerts = Math.min(minVerts, data.vertexCount);
  }
  check('all 24 tracks build full 3D scenes', allScenes, 'smallest ' + minVerts + ' verts');
  // slipstream: tucking in behind a rival charges a draft boost
  const race = TP.createRace({ trackId: 'gingham-meadows', weather: 'sunny', seed: 9, countdown: 0,
    field: [{ racerId: 'pippa', isPlayer: true, parts: {} }, { racerId: 'gus', parts: {} }] });
  race.state = 'racing';
  const me = race.karts[0], rival = race.karts[1];
  for (const [kart, idx] of [[me, 100], [rival, 110]]) {
    const pt = race.geom.points[idx];
    kart.x = pt.x; kart.y = pt.y; kart.index = idx; kart.lap = 1;
    kart.heading = pt.heading; kart.progress = idx;
  }
  let slipEvents = 0;
  for (let i = 0; i < 60 * 3; i++) {
    const p = race.geom.points[(me.index + 10) % race.geom.points.length];
    rival.x = p.x; rival.y = p.y; rival.index = (me.index + 10) % race.geom.points.length;
    rival.lap = me.lap; rival.heading = p.heading;
    rival.progress = me.progress + 10;
    me.vx = Math.cos(me.heading) * 300; me.vy = Math.sin(me.heading) * 300;
    rival.vx = Math.cos(rival.heading) * 300; rival.vy = Math.sin(rival.heading) * 300;
    me.speed = 300;
    const ev = TP.stepRace(race, { steer: 0, throttle: 1, brake: 0, drift: false }, 1 / 60);
    slipEvents += ev.filter(e => e.type === 'slipstream' && e.kart === me.slot).length;
  }
  check('slipstream draft charges and fires a boost', slipEvents >= 1, slipEvents + ' slipstream boosts');
}

// --- collision & handling regression tests (owner play-test feedback:
// "no collision detection, some of it feels unnatural") ---
{
  const mkRace = (n) => {
    const field = TP.RACERS.slice(0, n).map((r, i) => ({
      racerId: r.id, isPlayer: i === 0, parts: {},
    }));
    const race = TP.createRace({ trackId: 'gingham-meadows', weather: 'sunny',
                                 seed: 11, countdown: 0, field });
    race.state = 'racing';
    return race;
  };
  const place = (race, kart, idx, lat, speed) => {
    const p = race.geom.points[idx];
    kart.x = p.x + p.nx * lat; kart.y = p.y + p.ny * lat;
    kart.index = idx; kart.lap = 1; kart.heading = p.heading;
    kart.vx = Math.cos(p.heading) * speed; kart.vy = Math.sin(p.heading) * speed;
    kart.speed = speed; kart.progress = idx;
    return p;
  };
  const idle = { steer: 0, throttle: 0, brake: 0, drift: false };

  // rear-end shunt: fast kart into a slow one — no overlap afterwards,
  // momentum transfers, bump event fires
  {
    const race = mkRace(2);
    const [me, rival] = race.karts;
    place(race, me, 100, 0, 300);
    place(race, rival, 104, 0, 60);
    let bumps = 0, minGap = Infinity, atBump = null;
    for (let i = 0; i < 60 * 2; i++) {
      const ev = TP.stepRace(race, idle, 1 / 60);
      if (ev.some(e => e.type === 'bump') && !atBump) {
        atBump = { me: me.speed, rival: rival.speed };
      }
      bumps += ev.filter(e => e.type === 'bump').length;
      minGap = Math.min(minGap, TP._capsuleContact(me, rival).d);
    }
    check('kart-vs-kart: bodies never overlap in a rear-end shunt',
      minGap >= TP.KART_RADIUS * 2 - 0.6, 'closest capsule gap ' + minGap.toFixed(1));
    check('kart-vs-kart: momentum transfers and bump event fires',
      bumps >= 1 && atBump && atBump.rival > 130 && atBump.me < 260,
      atBump ? `at impact: me 300->${atBump.me.toFixed(0)}, rival 60->${atBump.rival.toFixed(0)}` : 'no bump');
  }
  // side-by-side squeeze (AI vs AI): overlapping pair separates
  {
    const race = mkRace(3);
    const [, a, b] = race.karts;
    place(race, race.karts[0], 60, 0, 200);
    place(race, a, 120, -8, 220);
    place(race, b, 120, 8, 220);
    let minGap = Infinity;
    for (let i = 0; i < 60; i++) {
      TP.stepRace(race, idle, 1 / 60);
      minGap = Math.min(minGap, TP._capsuleContact(a, b).d);
    }
    check('AI-vs-AI side contact separates instead of passing through',
      minGap >= TP.KART_RADIUS * 2 - 0.6 &&
      TP._capsuleContact(a, b).d >= TP.KART_RADIUS * 2 - 0.6,
      'closest gap ' + minGap.toFixed(1));
  }
  // guardrail: drive straight at the rail — centre never passes the
  // wall limit, wall event fires, speed is scrubbed
  {
    const race = mkRace(1);
    const me = race.karts[0];
    const p = place(race, me, 100, race.geom.halfWidth - 6, 0);
    me.heading = p.heading + 0.85; // aimed at the rail
    me.vx = Math.cos(me.heading) * 290; me.vy = Math.sin(me.heading) * 290;
    me.speed = 290;
    let walls = 0, maxLat = 0;
    for (let i = 0; i < 60 * 2; i++) {
      const ev = TP.stepRace(race, { steer: 0.55, throttle: 1, brake: 0, drift: false }, 1 / 60);
      walls += ev.filter(e => e.type === 'wall').length;
      const q = race.geom.points[me.index];
      maxLat = Math.max(maxLat, Math.abs((me.x - q.x) * q.nx + (me.y - q.y) * q.ny));
    }
    check('guardrail stops the kart (no flying off the circuit)',
      maxLat <= race.geom.halfWidth + TP.WALL_OFFSET + 1.5,
      `max |lateral| ${maxLat.toFixed(1)} vs limit ${(race.geom.halfWidth + TP.WALL_OFFSET).toFixed(1)}`);
    check('guardrail hit registers with feedback event', walls >= 1, walls + ' wall events');
  }
  // items: banana hazard and homing projectile actually connect,
  // item box pickup uses the kart body, not just its centre
  {
    const race = mkRace(2);
    const [me, rival] = race.karts;
    place(race, me, 100, 0, 240);
    place(race, rival, 170, 0, 200);
    const hp = race.geom.points[112];
    race.hazards.push({ x: hp.x, y: hp.y, kind: 'banana', radius: 15,
                        owner: rival.slot, life: 25 });
    let hits = 0;
    for (let i = 0; i < 60 * 2 && !hits; i++) {
      hits += TP.stepRace(race, { steer: 0, throttle: 1, brake: 0, drift: false }, 1 / 60)
        .filter(e => e.type === 'hit' && e.kart === me.slot).length;
    }
    check('banana hazard hit detection connects', hits >= 1, hits + ' hits');
  }
  {
    const race = mkRace(2);
    const [me, rival] = race.karts;
    place(race, me, 100, 0, 240);
    place(race, rival, 112, 0, 180);
    me.basket = ['tomato'];
    let hits = 0;
    for (let i = 0; i < 60 * 3 && !hits; i++) {
      const input = { steer: 0, throttle: 1, brake: 0, drift: false, useItem: i === 2 };
      hits += TP.stepRace(race, input, 1 / 60)
        .filter(e => e.type === 'hit' && e.kart === rival.slot).length;
    }
    check('projectile hit detection connects (swept)', hits >= 1, hits + ' hits');
  }
  {
    const race = mkRace(1);
    const me = race.karts[0];
    place(race, me, 100, 0, 0);
    // box beside the kart's nose: centre distance > old 30 reach is
    // not needed — capsule edge contact must pick it up
    const fx = Math.cos(me.heading), fy = Math.sin(me.heading);
    race.boxes = [{ x: me.x + fx * 11 - fy * 17, y: me.y + fy * 11 + fx * 17,
                    index: 100, timer: 0, spin: 0 }];
    const ev = TP.stepRace(race, idle, 1 / 60);
    check('item box pickup touches the kart body (capsule)',
      ev.some(e => e.type === 'pickup') && me.basket.length === 1,
      'basket ' + me.basket.join(','));
  }
  // handling smoothness: steering/throttle ramp instead of jumping
  {
    const race = mkRace(1);
    const me = race.karts[0];
    place(race, me, 100, 0, 200);
    TP.stepRace(race, { steer: 1, throttle: 1, brake: 0, drift: false }, 1 / 60);
    const firstSteer = me.steerSmooth, firstThrottle = me.throttleSmooth;
    for (let i = 0; i < 60; i++) {
      TP.stepRace(race, { steer: 1, throttle: 1, brake: 0, drift: false }, 1 / 60);
    }
    check('steering and throttle ramp smoothly (no one-frame jump)',
      firstSteer > 0.03 && firstSteer < 0.35 && me.steerSmooth > 0.9 &&
      firstThrottle > 0.02 && firstThrottle < 0.3 && me.throttleSmooth > 0.9,
      `steer ${firstSteer.toFixed(2)} -> ${me.steerSmooth.toFixed(2)}, ` +
      `throttle ${firstThrottle.toFixed(2)} -> ${me.throttleSmooth.toFixed(2)}`);
  }
}


// --- kart model select + DIY customisation (owner request) ---
{
  check('16 kart models, 8 body styles x 2 variants',
    TP.MODELS.length === 16 && new Set(TP.MODELS.map(m => m.style)).size === 8 &&
    new Set(TP.MODELS.map(m => m.name)).size === 16);
  const geomKey = m => [m.len, m.wid, m.nose, m.noseH, m.ride, m.wheelF, m.wheelR,
                        m.wheelW, m.wingH, m.wingW, m.fender, m.canopy, m.exhaust].join(',');
  check('every model has distinct geometry parameters',
    new Set(TP.MODELS.map(geomKey)).size === 16);
  check('DIY catalogues: 12 paints, 7 liveries, 6 wheels, 5 wings, 16 numbers, 5 baskets, 6 flames',
    TP.PAINTS.length === 12 && TP.LIVERIES.length === 7 && TP.WHEEL_STYLES.length === 6 &&
    TP.WING_STYLES.length === 5 && TP.BASKET_LOOKS.length === 5 && TP.FLAMES.length === 6 &&
    TP.DIY_CATEGORIES.length === 7);
  check('19,353,600 DIY looks = 16 models x all DIY categories',
    TP.diyComboCount() === 19353600, String(TP.diyComboCount()));

  // model choice really moves the stats that feed the physics
  const pippa = TP.racerById('pippa');
  const classic = TP.buildStats(pippa, {}, 'classic-1');
  const muscle = TP.buildStats(pippa, {}, 'muscle-2');
  const buggy = TP.buildStats(pippa, {}, 'buggy-1');
  check('model choice changes speed/handling/weight stats',
    muscle.speed > classic.speed && muscle.handling < classic.handling &&
    muscle.weight > classic.weight && buggy.accel > classic.accel,
    `classic ${classic.speed}/${classic.handling}/${classic.weight} vs ` +
    `muscle ${muscle.speed}/${muscle.handling}/${muscle.weight}`);
  // performance parts still stack on top of the model
  const tuned = TP.buildStats(pippa,
    { engine: 'eng-chili', tyres: 'tyr-honey', basket: 'bsk-feather', spoiler: 'spl-blanket' },
    'muscle-2');
  check('24 parts stack on the model (engine/tyres/basket/spoiler)',
    tuned.speed > muscle.speed && tuned.handling > muscle.handling &&
    tuned.weightFactor < 1 && tuned.driftRate > 1 && tuned.looseGrip > 0);

  // different models / DIY build different 3D geometry
  const mkKart = (modelId, diy) => {
    const race = TP.createRace({ trackId: 'gingham-meadows', weather: 'sunny', seed: 3,
      field: [{ racerId: 'pippa', isPlayer: true, parts: {}, modelId, diy }] });
    return race.karts[0];
  };
  const verts = k => TP._kartParts(k, [0, 0, 0.1, 0.1]).body.n;
  const vClassic = verts(mkKart('classic-1', {}));
  const vBuggy = verts(mkKart('buggy-1', {}));
  const vVan = verts(mkKart('van-2', {}));
  const vNoWing = verts(mkKart('classic-1', { wing: 'none' }));
  const vDouble = verts(mkKart('classic-1', { wing: 'double' }));
  check('models build visibly different 3D bodies (buggy cage / van box)',
    vBuggy !== vClassic && vVan > vClassic,
    `classic ${vClassic}, buggy ${vBuggy}, van ${vVan} verts`);
  check('DIY wing look changes the model (none < factory < double)',
    vNoWing < vClassic && vDouble > vClassic,
    `none ${vNoWing}, factory ${vClassic}, double ${vDouble} verts`);
  const wheelVerts = diy => TP._kartParts(mkKart('classic-1', diy), null).wheelF.n;
  check('DIY wheel style changes wheel geometry (disc vs 8-spoke wood)',
    wheelVerts({ wheels: 'disc' }) !== wheelVerts({ wheels: 'wood' }));

  // garage flow: rows cycle model + DIY, build persists to localStorage
  const store = {};
  globalThis.localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = v; },
  };
  const app = TP.createApp();
  app.screen = 'garage';
  app.slotIndex = 1; // kart model row
  const beforeModel = app.modelIndex;
  TP.handleKey(app, 'ArrowRight');
  check('garage arrow keys change the kart model',
    app.modelIndex === (beforeModel + 1) % 16, TP.MODELS[app.modelIndex].name);
  app.slotIndex = 2; // paint row
  TP.handleKey(app, 'ArrowRight');
  app.slotIndex = 6; // number row
  TP.handleKey(app, 'ArrowRight');
  check('garage arrow keys change DIY paint and race number',
    app.diy.paint === 'jam-red' && app.diy.number === 2,
    app.diy.paint + ' No.' + app.diy.number);
  const saved = JSON.parse(store['turbo-picnic-progress']);
  const app2 = TP.createApp();
  check('chosen model + DIY persist in localStorage',
    saved.modelIndex === app.modelIndex && saved.diy.paint === 'jam-red' &&
    app2.modelIndex === app.modelIndex && app2.diy.paint === 'jam-red' &&
    app2.diy.number === 2);
  // mouse: click the model row's right zone
  const L = TP.GARAGE_LAYOUT;
  const clicked = TP.handleClick(app, L.x + L.w - 30, L.y + L.headerH + 1 * L.rowH + 10);
  check('mouse click on a garage row changes its value',
    clicked && app.slotIndex === 1 && app.modelIndex === (beforeModel + 2) % 16);
  delete globalThis.localStorage;

  // the chosen build is what actually races (model, DIY, stats, top speed)
  const app3 = TP.createApp();
  app3.modelIndex = TP.MODELS.findIndex(m => m.id === 'muscle-2');
  app3.diy = { paint: 'jam-red', livery: 'flames',
               wheels: 'spoke5', wing: 'double', number: 9,
               basketLook: 'golden', flame: 'chili' };
  TP.startRace(app3, 'gingham-meadows', 'sunny', false);
  const player = app3.race.karts.find(k => k.isPlayer);
  const expected = TP.buildStats(TP.RACERS[app3.racerIndex], app3.parts, 'muscle-2');
  check('race uses the chosen model + DIY + stats',
    player.model.id === 'muscle-2' && player.diy.number === 9 &&
    player.diy.flame === 'chili' && player.stats.speed === expected.speed &&
    player.topSpeed === 255 + expected.speed * 13,
    `${player.model.name} No.${player.diy.number}, topSpeed ${player.topSpeed}`);
  // and it still finishes a race on autopilot
  app3.autopilot = true;
  app3.race.countdown = 0; app3.race.state = 'racing';
  let t3 = 0;
  while (app3.race.state !== 'finished' && t3 < 300) { TP.updateApp(app3, 1 / 60); t3 += 1 / 60; }
  check('customised kart finishes a full autopilot race',
    app3.race.state === 'finished' && player.finished,
    'player P' + player.place + ' in ' + player.finishTime.toFixed(1) + 's');
}


// --- game modes: time trial ghost, elimination, item brawl ---
{
  const field8 = () => TP.RACERS.slice(0, 8).map((r, i) => ({
    racerId: r.id, isPlayer: i === 0, parts: {},
  }));
  // time trial: solo, records a ghost lap, replays it, finishes with a place
  {
    const app = TP.createApp();
    app.autopilot = true;
    app.modeIndex = 1;
    TP.startRace(app, 'gingham-meadows', 'sunny', false);
    check('time trial is solo with ghost state',
      app.race.mode === 'time-trial' && app.race.karts.length === 1 &&
      !!app.race.modeState);
    app.race.countdown = 0; app.race.state = 'racing';
    let t = 0, ghostSeen = false, samples = 0;
    while (app.race.state !== 'finished' && t < 400) {
      TP.updateApp(app, 1 / 60);
      const st = app.race.modeState;
      if (st.ghostPose && st.ghostSamples) { ghostSeen = true; samples = st.ghostSamples.length; }
      t += 1 / 60;
    }
    const st = app.race.modeState;
    check('time trial records and replays a ghost lap',
      app.race.state === 'finished' && ghostSeen && samples > 80 &&
      st.bestLap > 0 && st.ghostBest > 0,
      `best lap ${st.bestLap.toFixed(1)}s, ghost ${samples} samples, ` +
      `summary: ${st.summary}`);
    check('ghost persists to progress for the next visit',
      !!(app.progress.ghosts && app.progress.ghosts['gingham-meadows:fwd'] &&
         app.progress.ghosts['gingham-meadows:fwd'].samples.length > 80));
    // replay interpolation is exact at sample times and sane between
    const gs = app.progress.ghosts['gingham-meadows:fwd'].samples;
    const mid = gs[Math.floor(gs.length / 2)];
    const pose = TP.ghostPoseAt(gs, mid.t);
    check('ghost replay interpolates the recorded trajectory',
      Math.abs(pose.x - mid.x) < 0.01 && Math.abs(pose.y - mid.y) < 0.01 &&
      TP.ghostPoseAt(gs, -5) === gs[0]);
    // second visit loads the ghost and races it
    const app2 = TP.createApp();
    app2.progress.ghosts = app.progress.ghosts;
    app2.modeIndex = 1;
    TP.startRace(app2, 'gingham-meadows', 'sunny', false);
    check('stored ghost loads on the next time-trial visit',
      app2.race.modeState.ghostBest > 0 &&
      app2.race.modeState.ghostSamples.length > 80,
      'ghost best ' + app2.race.modeState.ghostBest.toFixed(1) + 's');
  }
  // elimination: last kart out on the timer until one winner remains
  {
    const race = TP.createRace({ trackId: 'honeycomb-hills', weather: 'sunny',
                                 seed: 21, countdown: 0, field: field8() });
    TP.attachMode(race, 'elimination', { elimInterval: 2.5 });
    race.state = 'racing';
    let t = 0, elimEvents = 0;
    while (race.state !== 'finished' && t < 300) {
      const ev = TP.stepRace(race, null, 1 / 60);
      elimEvents += TP.stepMode(race, ev, 1 / 60)
        .filter(e => e.type === 'eliminated').length;
      t += 1 / 60;
    }
    const out = race.karts.filter(k => k.eliminated);
    const places = race.standings.map(k => k.place).join(',');
    check('elimination knocks karts out until one winner remains',
      race.state === 'finished' && elimEvents >= 1 &&
      (out.length === 7 || race.karts[0].eliminated) &&
      race.standings[0].place === 1 && places === '1,2,3,4,5,6,7,8',
      `${elimEvents} eliminations in ${t.toFixed(0)}s, winner ` +
      `${race.standings[0].racer.name}, player P${race.karts[0].place}`);
    check('eliminated karts stop and rank below the living',
      out.every(k => k.elimPlace >= 2) &&
      race.standings.slice(-out.length).every(k => k.eliminated));
  }
  // item brawl: timed, hits score, standings by points
  {
    const race = TP.createRace({ trackId: 'cheese-wheel', weather: 'sunny',
                                 seed: 33, countdown: 0, field: field8() });
    TP.attachMode(race, 'item-brawl', { duration: 45 });
    race.state = 'racing';
    check('item brawl starts every kart armed',
      race.karts.every(k => k.basket.length >= 1));
    let t = 0, hitEvents = 0;
    while (race.state !== 'finished' && t < 120) {
      const ev = TP.stepRace(race, null, 1 / 60);
      hitEvents += ev.filter(e => e.type === 'hit' && e.owner != null).length;
      TP.stepMode(race, ev, 1 / 60);
      t += 1 / 60;
    }
    const st = race.modeState;
    const totalScore = Object.values(st.scores).reduce((a, s) => a + s.score, 0);
    const totalHits = Object.values(st.scores).reduce((a, s) => a + s.hits, 0);
    check('item brawl ends on the clock with hit scoring',
      race.state === 'finished' && totalHits >= 1 && totalScore >= totalHits * 100 &&
      race.standings[0].place === 1 &&
      st.scores[race.standings[0].slot].score >= st.scores[race.standings[7].slot].score,
      `${totalHits} scored hits (${hitEvents} hit events), winner ` +
      `${race.standings[0].racer.name} ${st.scores[race.standings[0].slot].score} pts, ` +
      `summary: ${st.summary}`);
    check('item boxes respawn fast in brawl',
      race.boxes.every(b => b.timer <= 1.1 + 1 / 60));
  }
  // mode select key + grand prix default still work through the shell
  {
    const app = TP.createApp();
    app.screen = 'select';
    TP.handleKey(app, 'KeyV');
    TP.handleKey(app, 'KeyV');
    check('V cycles the game mode on the circuit screen',
      app.modeIndex === 2 && TP.MODES[app.modeIndex].id === 'elimination');
    TP.handleKey(app, 'Enter');
    check('ENTER starts the selected mode',
      app.screen === 'race' && app.race.mode === 'elimination' &&
      app.race.karts.length === 8);
    const appGp = TP.createApp();
    TP.startRace(appGp, 'lavender-lawns', 'sunny', false);
    check('grand prix is the default mode',
      appGp.race.mode === 'grand-prix' && appGp.race.laps === 3);
  }
}

console.log(failures ? `\n${failures} FAILURE(S)` : '\nALL TESTS PASSED');
process.exit(failures ? 1 : 0);
