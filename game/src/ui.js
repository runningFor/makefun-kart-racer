// Turbo Picnic Grand Prix — game shell: screens, keyboard input, season
// championship and cup flow, the 4 game modes (modes.js: Grand Prix,
// Time Trial + Ghost, Elimination, Item Brawl), medal awards and
// localStorage progress (including recorded ghost laps).
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};

  var DEFAULT_PARTS = { engine: 'eng-kettle', tyres: 'tyr-bald', basket: 'bsk-wicker', spoiler: 'spl-napkin' };

  // Garage rows, top to bottom: racer, kart model, the 7 DIY look
  // categories, then the 4 performance part slots (24 parts).
  var GARAGE_ROWS = [
    { id: 'racer', name: 'Racer' },
    { id: 'model', name: 'Kart model' },
    { id: 'paint', name: 'Paint' },
    { id: 'livery', name: 'Livery' },
    { id: 'wheels', name: 'Wheels' },
    { id: 'wing', name: 'Wing look' },
    { id: 'number', name: 'Race number' },
    { id: 'basketLook', name: 'Basket look' },
    { id: 'flame', name: 'Nitro flame' },
    { id: 'engine', name: 'Engine' },
    { id: 'tyres', name: 'Tyres' },
    { id: 'basket', name: 'Basket' },
    { id: 'spoiler', name: 'Spoiler' },
  ];
  // shared garage layout so rendering and mouse clicks agree
  var GARAGE_LAYOUT = { x: 36, y: 96, w: 452, rowH: 34, headerH: 44 };

  function loadProgress() {
    var fallback = { medals: [], races: 0, wins: 0, racerIndex: 0, modelIndex: 12,
                     diy: Object.assign({}, TP.DEFAULT_DIY), parts: DEFAULT_PARTS,
                     ghosts: {} };
    try {
      var raw = root.localStorage && root.localStorage.getItem('turbo-picnic-progress');
      if (!raw) return fallback;
      var parsed = JSON.parse(raw);
      parsed.parts = Object.assign({}, DEFAULT_PARTS, parsed.parts || {});
      if (!parsed.ghosts || typeof parsed.ghosts !== 'object') parsed.ghosts = {};
      parsed.diy = TP.normalizeDiy(parsed.diy);
      if (!(parsed.modelIndex >= 0 && parsed.modelIndex < TP.MODELS.length)) parsed.modelIndex = 12;
      return Object.assign(fallback, parsed);
    } catch (e) { return fallback; }
  }
  function saveProgress(app) {
    try {
      if (root.localStorage) root.localStorage.setItem('turbo-picnic-progress', JSON.stringify(app.progress));
    } catch (e) { /* private mode: progress simply does not persist */ }
  }

  function createApp() {
    var progress = loadProgress();
    return {
      screen: 'title', time: 0, trackIndex: 0, racerIndex: progress.racerIndex || 0,
      modelIndex: progress.modelIndex == null ? 12 : progress.modelIndex,
      diy: TP.normalizeDiy(progress.diy), previewAngle: 0,
      slotIndex: 1, weather: 'sunny', reversed: false, parts: progress.parts,
      modeIndex: 0,
      progress: progress, race: null, championship: null, cup: null,
      lastResult: null, keys: {}, seed: 20261223, fxQueue: [],
    };
  }

  // Pick 7 AI rivals: the strongest racers plus a shuffle, so the field is
  // always a real contest out of the 16-racer roster.
  function pickField(app) {
    var rng = TP.makeRng(app.seed + app.progress.races * 131);
    var player = TP.RACERS[app.racerIndex];
    var others = TP.RACERS.filter(function (r) { return r.id !== player.id; })
      .sort(function (a, b) { return (b.skill + rng() * 0.08) - (a.skill + rng() * 0.08); })
      .slice(0, 7);
    var field = others.map(function (r) {
      var ri = TP.RACERS.indexOf(r);
      return { racerId: r.id, parts: aiParts(r, app.progress.medals.length),
               modelId: TP.MODELS[ri].id,
               diy: Object.assign({}, TP.DEFAULT_DIY, { number: ri + 1 }) };
    });
    field.push({ racerId: player.id, parts: app.parts, isPlayer: true,
                 modelId: TP.MODELS[app.modelIndex].id, diy: TP.normalizeDiy(app.diy) });
    return field;
  }
  function aiParts(racer, medalCount) {
    var tier = racer.skill > 0.9 ? 3 : racer.skill > 0.86 ? 2 : 1;
    var pick = function (slot) {
      var list = TP.partsInSlot(slot);
      return list[Math.min(list.length - 1, tier)].id;
    };
    return { engine: pick('engine'), tyres: pick('tyres'), basket: pick('basket'), spoiler: pick('spoiler') };
  }

  function startRace(app, trackId, weather, reversed, modeId) {
    app.seed += 977;
    // cups and the championship always run Grand Prix; single races use
    // the mode chosen on the circuit screen (V to change)
    var mode = modeId || (app.cup || app.championship ? 'grand-prix'
                          : TP.MODES[app.modeIndex || 0].id);
    var field = pickField(app);
    if (mode === 'time-trial') field = field.filter(function (e) { return e.isPlayer; });
    app.race = TP.createRace({
      trackId: trackId, weather: weather, reversed: reversed,
      seed: app.seed, field: field,
    });
    var ghost = (app.progress.ghosts || {})[trackId + (reversed ? ':rev' : ':fwd')];
    TP.attachMode(app.race, mode, ghost
      ? { ghostSamples: ghost.samples, ghostBest: ghost.time } : {});
    app.screen = 'race';
    app.countdownBeeped = 4;
  }

  function startChampionship(app) {
    app.championship = {
      round: 0,
      standings: TP.RACERS.map(function (r) { return { racerId: r.id, points: 0, wins: 0 }; }),
    };
    nextChampionshipRound(app);
  }
  function nextChampionshipRound(app) {
    var round = TP.CHAMPIONSHIP[app.championship.round];
    startRace(app, round.trackId, round.weather, round.reversed);
  }
  function startCup(app) {
    var track = TP.TRACKS[app.trackIndex];
    var cup = TP.CUPS.filter(function (c) { return c.tracks.indexOf(track.id) >= 0; })[0] || TP.CUPS[0];
    app.cup = { cup: cup, raceIndex: 0, points: {} };
    startRace(app, cup.tracks[0], app.weather, app.reversed);
  }

  function awardMedals(app, race, playerPlace) {
    var owned = {};
    app.progress.medals.forEach(function (id) { owned[id] = true; });
    var fresh = [];
    var all = TP.buildMedals(TP.TRACKS, TP.CUPS, TP.RACERS, TP.MODES);
    var byId = {};
    all.forEach(function (m) { byId[m.id] = m; });
    function grant(id) {
      if (byId[id] && !owned[id]) { owned[id] = true; app.progress.medals.push(id); fresh.push(byId[id].name); }
    }
    if (playerPlace <= 3) {
      grant('track-' + race.track.id + '-' + ['gold', 'silver', 'bronze'][playerPlace - 1]);
      if (race.mode) {
        grant('mode-' + race.mode + '-' + ['gold', 'silver', 'bronze'][playerPlace - 1]);
      }
    }
    race.karts.forEach(function (kart) {
      if (!kart.isPlayer && playerPlace < kart.place) grant('rival-' + kart.racer.id);
    });
    if (app.championship && playerPlace === 1) grant('round-' + (app.championship.round + 1));
    return fresh;
  }

  function finishRace(app) {
    var race = app.race;
    var player = race.karts.filter(function (k) { return k.isPlayer; })[0];
    app.progress.races++;
    if (player.place === 1) app.progress.wins++;
    var fresh = awardMedals(app, race, player.place);
    var rows = race.standings.map(function (kart, i) {
      var row = { racerId: kart.racer.id, time: kart.finishTime,
                  points: TP.POINTS[i] || 0, isPlayer: kart.isPlayer,
                  eliminated: !!kart.eliminated };
      if (race.modeState && race.modeState.scores) {
        row.score = race.modeState.scores[kart.slot].score;
        row.hits = race.modeState.scores[kart.slot].hits;
      }
      return row;
    });
    var title = race.track.name + ' — P' + player.place;
    var subtitle = TP.weatherById(race.weather).name + (race.reversed ? ' \u00B7 reversed layout' : '') +
                   ' \u00B7 basket finished at ' + player.basketKg.toFixed(1) + ' kg';
    if (race.modeState && race.modeState.summary) subtitle = race.modeState.summary;
    var nextLabel = 'ENTER back to circuits';
    if (app.championship) {
      rows.forEach(function (row) {
        var entry = app.championship.standings.filter(function (s) { return s.racerId === row.racerId; })[0];
        if (entry) { entry.points += row.points; if (row.points === TP.POINTS[0]) entry.wins++; }
      });
      app.championship.standings.sort(function (a, b) { return b.points - a.points || b.wins - a.wins; });
      title = 'Round ' + (app.championship.round + 1) + ' — ' + race.track.name;
      if (app.championship.round >= 19) {
        var champ = app.championship.standings[0];
        subtitle = 'Season over! Champion: ' + TP.racerById(champ.racerId).name + ' (' + champ.points + ' pts)';
        nextLabel = 'ENTER back to circuits';
        app.championship = null;
      } else {
        var next = TP.CHAMPIONSHIP[app.championship.round + 1];
        nextLabel = 'ENTER for round ' + (app.championship.round + 2) + ': ' + TP.trackById(next.trackId).name;
      }
    } else if (app.cup) {
      rows.forEach(function (row) { app.cup.points[row.racerId] = (app.cup.points[row.racerId] || 0) + row.points; });
      title = app.cup.cup.name + ' race ' + (app.cup.raceIndex + 1) + ' of 4 — ' + race.track.name;
      if (app.cup.raceIndex >= 3) {
        var table = Object.keys(app.cup.points).map(function (id) { return { id: id, pts: app.cup.points[id] }; })
          .sort(function (a, b) { return b.pts - a.pts; });
        var playerId = TP.RACERS[app.racerIndex].id;
        var cupPlace = table.map(function (t) { return t.id; }).indexOf(playerId) + 1;
        if (cupPlace <= 3) {
          var medalId = 'cup-' + app.cup.cup.id + '-' + ['gold', 'silver', 'bronze'][cupPlace - 1];
          if (app.progress.medals.indexOf(medalId) < 0) {
            app.progress.medals.push(medalId);
            fresh.push(app.cup.cup.name + ' ' + ['Gold', 'Silver', 'Bronze'][cupPlace - 1]);
          }
        }
        subtitle = app.cup.cup.name + ' final: you took P' + cupPlace + ' overall';
        app.cup = null;
      } else {
        nextLabel = 'ENTER for ' + app.cup.cup.name + ' race ' + (app.cup.raceIndex + 2) + ': ' +
                    TP.trackById(app.cup.cup.tracks[app.cup.raceIndex + 1]).name;
      }
    }
    app.lastResult = { title: title, subtitle: subtitle, rows: rows, newMedals: fresh, nextLabel: nextLabel };
    saveProgress(app);
    if (player.place === 1 && TP.audio) TP.audio.fanfare();
    app.screen = 'results';
  }

  function playerInput(app) {
    var k = app.keys;
    return {
      steer: (k.ArrowLeft || k.KeyA ? -1 : 0) + (k.ArrowRight || k.KeyD ? 1 : 0),
      throttle: (k.ArrowUp || k.KeyW) ? 1 : 0,
      brake: (k.ArrowDown || k.KeyS) ? 1 : 0,
      drift: !!(k.ShiftLeft || k.ShiftRight),
      useItem: !!k._useItem, eat: !!k._eat,
    };
  }

  function update(app, dt) {
    app.time += dt;
    if (app.screen !== 'race' || !app.race) return;
    var input = app.autopilot ? null : playerInput(app);
    var events = TP.stepRace(app.race, input, dt);
    var modeEvents = TP.stepMode ? TP.stepMode(app.race, events, dt) : [];
    if (modeEvents.length) events = events.concat(modeEvents);
    // persist an improved ghost lap for the next visit
    var mst = app.race.modeState;
    if (mst && mst.newGhost) {
      if (!app.progress.ghosts) app.progress.ghosts = {};
      app.progress.ghosts[app.race.track.id + (app.race.reversed ? ':rev' : ':fwd')] =
        { samples: mst.newGhost.samples, time: mst.newGhost.time };
      mst.newGhost = null;
      saveProgress(app);
    }
    // hand race events to the 3D effects layer (positions read there)
    if (events.length) {
      app.fxQueue = (app.fxQueue || []).concat(events).slice(-64);
    }
    app.keys._useItem = false; app.keys._eat = false;
    var player = app.race.karts.filter(function (k) { return k.isPlayer; })[0];
    if (TP.audio) {
      TP.audio.engine(player.speed / player.topSpeed, app.race.state === 'racing');
      if (app.race.state === 'countdown') {
        var n = Math.ceil(app.race.countdown - 0.2);
        if (n !== app.countdownBeeped && n >= 0) { app.countdownBeeped = n; TP.audio.countdown(n === 0); }
      }
      events.forEach(function (e) {
        if (e.type === 'bump' && (e.kart === player.slot || e.other === player.slot)) {
          TP.audio.bump(e.strength); return;
        }
        if (e.type === 'wall' && e.kart === player.slot) { TP.audio.wall(e.strength); return; }
        if (e.kart !== player.slot) return;
        if (e.type === 'pickup') TP.audio.pickup();
        else if (e.type === 'use') TP.audio.use();
        else if (e.type === 'eat') TP.audio.eat();
        else if (e.type === 'hit') TP.audio.hit();
        else if (e.type === 'driftBoost' || e.type === 'slipstream') TP.audio.boost();
        else if (e.type === 'lap' && e.lap > 1) TP.audio.lap();
        else if (e.type === 'eliminated') TP.audio.hit();
        else if (e.type === 'ghostSaved') TP.audio.fanfare();
      });
    }
    if (player.finished && app.keys.Enter) finishRace(app);
    else if (app.race.state === 'finished') finishRace(app);
  }

  function saveBuild(app) {
    app.progress.racerIndex = app.racerIndex;
    app.progress.modelIndex = app.modelIndex;
    app.progress.diy = TP.normalizeDiy(app.diy);
    app.progress.parts = app.parts;
    saveProgress(app);
  }
  // Change the highlighted garage row by dir (-1/+1). Returns true if
  // the build changed. Used by arrow keys and mouse clicks alike.
  function cycleGarageRow(app, dir) {
    var row = GARAGE_ROWS[app.slotIndex];
    if (!row) return false;
    if (row.id === 'racer') {
      app.racerIndex = (app.racerIndex + dir + 16) % 16;
    } else if (row.id === 'model') {
      app.modelIndex = (app.modelIndex + dir + TP.MODELS.length) % TP.MODELS.length;
    } else if (TP.PART_SLOTS.indexOf(row.id) >= 0) {
      var list = TP.partsInSlot(row.id);
      var idx = list.map(function (pt) { return pt.id; }).indexOf(app.parts[row.id]);
      var changed = false;
      for (var step = 1; step <= list.length; step++) {
        var next = list[(idx + dir * step + list.length * 2) % list.length];
        if (app.progress.medals.length >= next.unlock) { app.parts[row.id] = next.id; changed = true; break; }
      }
      if (!changed) return false;
    } else if (row.id === 'number') {
      app.diy.number = ((app.diy.number - 1 + dir + 16) % 16) + 1;
    } else {
      var cat = TP.DIY_CATEGORIES.filter(function (c) { return c.id === row.id; })[0];
      var opts = cat.options;
      var oi = opts.map(function (o) { return o.id; }).indexOf(app.diy[row.id]);
      app.diy[row.id] = opts[(oi + dir + opts.length) % opts.length].id;
    }
    saveBuild(app);
    return true;
  }
  // Mouse: click a garage row to select it; click its left/right end
  // (the < > zones) to change the value.
  function handleClick(app, x, y) {
    if (TP.audio) TP.audio.unlock();
    if (app.screen !== 'garage') return false;
    var L = GARAGE_LAYOUT;
    var row = Math.floor((y - (L.y + L.headerH)) / L.rowH);
    if (x < L.x || x > L.x + L.w || row < 0 || row >= GARAGE_ROWS.length) return false;
    app.slotIndex = row;
    if (x < L.x + 150) cycleGarageRow(app, -1);
    else if (x > L.x + L.w - 150) cycleGarageRow(app, 1);
    return true;
  }

  function cyclePart(app, dir) {
    var slot = TP.PART_SLOTS[app.slotIndex];
    var list = TP.partsInSlot(slot);
    var idx = list.map(function (p) { return p.id; }).indexOf(app.parts[slot]);
    for (var step = 1; step <= list.length; step++) {
      var next = list[(idx + dir * step + list.length * 2) % list.length];
      if (app.progress.medals.length >= next.unlock) { app.parts[slot] = next.id; break; }
    }
    app.progress.parts = app.parts;
    saveProgress(app);
  }

  function handleKey(app, code) {
    if (TP.audio) TP.audio.unlock();
    if (code === 'KeyM' && TP.audio) { TP.audio.toggleMute(); return; }
    if (app.screen === 'title') {
      if (code === 'Enter') app.screen = 'select';
      else if (code === 'KeyG') app.screen = 'garage';
      else if (code === 'KeyH') app.screen = 'help';
    } else if (app.screen === 'help') {
      if (code === 'Escape' || code === 'Enter') app.screen = 'title';
    } else if (app.screen === 'select') {
      if (code === 'ArrowRight') app.trackIndex = (app.trackIndex + 1) % TP.TRACKS.length;
      else if (code === 'ArrowLeft') app.trackIndex = (app.trackIndex + TP.TRACKS.length - 1) % TP.TRACKS.length;
      else if (code === 'ArrowDown') app.trackIndex = (app.trackIndex + 6) % TP.TRACKS.length;
      else if (code === 'ArrowUp') app.trackIndex = (app.trackIndex + TP.TRACKS.length - 6) % TP.TRACKS.length;
      else if (code === 'KeyV') app.modeIndex = ((app.modeIndex || 0) + 1) % TP.MODES.length;
      else if (code === 'KeyW') {
        var ids = TP.WEATHERS.map(function (w) { return w.id; });
        app.weather = ids[(ids.indexOf(app.weather) + 1) % ids.length];
      } else if (code === 'KeyR') app.reversed = !app.reversed;
      else if (code === 'KeyG') app.screen = 'garage';
      else if (code === 'KeyC') startCup(app);
      else if (code === 'KeyT') startChampionship(app);
      else if (code === 'Enter') startRace(app, TP.TRACKS[app.trackIndex].id, app.weather, app.reversed);
      else if (code === 'Escape') app.screen = 'title';
    } else if (app.screen === 'garage') {
      if (code === 'ArrowUp') app.slotIndex = (app.slotIndex + GARAGE_ROWS.length - 1) % GARAGE_ROWS.length;
      else if (code === 'ArrowDown') app.slotIndex = (app.slotIndex + 1) % GARAGE_ROWS.length;
      else if (code === 'ArrowRight') cycleGarageRow(app, 1);
      else if (code === 'ArrowLeft') cycleGarageRow(app, -1);
      else if (code === 'KeyD') { app.racerIndex = (app.racerIndex + 1) % 16; saveBuild(app); }
      else if (code === 'KeyA') { app.racerIndex = (app.racerIndex + 15) % 16; saveBuild(app); }
      else if (code === 'KeyQ') app.previewAngle -= 0.45;
      else if (code === 'KeyE') app.previewAngle += 0.45;
      else if (code === 'Enter' || code === 'Escape') app.screen = 'select';
    } else if (app.screen === 'race') {
      if (code === 'Space') app.keys._useItem = true;
      else if (code === 'KeyF') app.keys._eat = true;
      else if (code === 'Escape') { app.race = null; app.championship = null; app.cup = null; app.screen = 'select'; }
    } else if (app.screen === 'results') {
      if (code === 'Enter') {
        if (app.championship) { app.championship.round++; nextChampionshipRound(app); }
        else if (app.cup) {
          app.cup.raceIndex++;
          startRace(app, app.cup.cup.tracks[app.cup.raceIndex], app.weather, app.reversed);
        } else app.screen = 'select';
      } else if (code === 'Escape') { app.championship = null; app.cup = null; app.screen = 'select'; }
    }
  }

  TP.createApp = createApp;
  TP.startRace = startRace;
  TP.startChampionship = startChampionship;
  TP.updateApp = update;
  TP.handleKey = handleKey;
  TP.handleClick = handleClick;
  TP.cycleGarageRow = cycleGarageRow;
  TP.GARAGE_ROWS = GARAGE_ROWS;
  TP.GARAGE_LAYOUT = GARAGE_LAYOUT;
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
