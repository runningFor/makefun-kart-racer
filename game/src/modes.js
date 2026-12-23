// Turbo Picnic Grand Prix — the 4 game modes.
//
//   1. Grand Prix          the classic 8-kart race (cups and the
//                          20-round championship run in this mode)
//   2. Time Trial + Ghost  solo against the clock; your best lap is
//                          recorded sample by sample and replayed as a
//                          translucent ghost kart on the next laps and
//                          the next visit (persisted in localStorage)
//   3. Elimination         8 karts, no finish line: every 20 seconds
//                          the last kart on the road is eliminated
//                          until one winner remains
//   4. Item Brawl          90 seconds of high-frequency items; hits
//                          score 100, pickups 10, drift/slipstream
//                          boosts score too — most points wins
//
// Every mode is real, playable logic on top of engine.js: attachMode()
// configures a race, stepMode() advances the mode rules each tick from
// the engine's own events, and each mode ends with real standings, a
// winner and a results summary. Mode medals (gold/silver/bronze per
// mode) are part of the 144-medal cabinet in data-items.js.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};

  var MODES = [
    { id: 'grand-prix', name: 'Grand Prix', icon: '\u2605', color: '#e33f4e',
      blurb: '8 karts, cups, 20-round season' },
    { id: 'time-trial', name: 'Time Trial + Ghost', icon: '\u23F1', color: '#48cae4',
      blurb: 'Solo vs clock, race your ghost' },
    { id: 'elimination', name: 'Elimination', icon: '\u2716', color: '#7b2cbf',
      blurb: 'Last out every 20s, one winner' },
    { id: 'item-brawl', name: 'Item Brawl', icon: '\u2726', color: '#f4841a',
      blurb: '90s item chaos, hits score 100' },
  ];

  function modeById(id) {
    for (var i = 0; i < MODES.length; i++) if (MODES[i].id === id) return MODES[i];
    return MODES[0];
  }
  function playerOf(race) {
    return race.karts.filter(function (k) { return k.isPlayer; })[0] || race.karts[0];
  }
  function fmt(t) {
    if (!t || t < 0) return '--:--.-';
    var m = Math.floor(t / 60), s = t - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  // Configure a freshly created race for a mode. opts carries the
  // persisted ghost (time trial) and test overrides (short timers).
  function attachMode(race, modeId, opts) {
    opts = opts || {};
    var mode = modeById(modeId);
    race.mode = mode.id;
    var st = { mode: mode.id, summary: '', finished: false };
    race.modeState = st;
    if (mode.id === 'time-trial') {
      race.laps = opts.laps || 3;
      st.ghostSamples = opts.ghostSamples || null;   // recorded best lap
      st.ghostBest = opts.ghostBest || 0;            // its lap time
      st.ghostBestOriginal = st.ghostBest;           // target to beat
      st.recording = [];                             // current lap samples
      st.recordTimer = 0;
      st.lastLapSeen = 0;
      st.bestLap = 0;
      st.newGhost = null;                            // set when improved
      st.ghostPose = null;                           // {x,y,heading} now
    } else if (mode.id === 'elimination') {
      race.laps = 99;                                // no finish line
      st.elimInterval = opts.elimInterval || 20;
      st.elimTimer = st.elimInterval;
      st.alive = race.karts.length;
      st.eliminatedOrder = [];
    } else if (mode.id === 'item-brawl') {
      race.laps = 99;
      st.duration = opts.duration || 90;
      st.timeLeft = st.duration;
      st.grantTimer = 0;
      st.scores = {};
      var starter = ['tomato', 'banana', 'chili', 'pie', 'jam', 'soda', 'star', 'magnet'];
      race.karts.forEach(function (kart, i) {
        st.scores[kart.slot] = { slot: kart.slot, score: 0, hits: 0, pickups: 0 };
        if (!kart.basket.length) kart.basket.push(starter[i % starter.length]);
        kart.aiItemDelay = 0.6 + (i % 4) * 0.35;     // items fly early
      });
      race.boxes.forEach(function (box) { box.timer = 0; });
    }
    return race;
  }

  // Where the ghost kart is t seconds into its recorded lap.
  function ghostPoseAt(samples, t) {
    if (!samples || !samples.length) return null;
    if (t <= samples[0].t) return samples[0];
    var last = samples[samples.length - 1];
    if (t >= last.t) return last;
    var lo = 0, hi = samples.length - 1;
    while (hi - lo > 1) {
      var mid = (lo + hi) >> 1;
      if (samples[mid].t <= t) lo = mid; else hi = mid;
    }
    var a = samples[lo], b = samples[hi];
    var f = (t - a.t) / Math.max(0.0001, b.t - a.t);
    var dh = b.heading - a.heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    return { t: t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f,
             heading: a.heading + dh * f };
  }

  function sortStandings(race) {
    race.standings = race.karts.slice().sort(function (a, b) {
      if (a.eliminated && b.eliminated) return (a.elimPlace || 99) - (b.elimPlace || 99);
      if (a.eliminated) return 1;
      if (b.eliminated) return -1;
      return b.progress - a.progress;
    });
    race.standings.forEach(function (kart, i) { kart.place = i + 1; });
  }

  function stepTimeTrial(race, st, dt) {
    var player = playerOf(race);
    var out = [];
    if ((race.state === 'racing' || race.state === 'finished') && !st.finished) {
      // record the current lap at 10 Hz
      if (race.state === 'racing' && player.lap >= 1 && !player.finished) {
        st.recordTimer -= dt;
        if (st.recordTimer <= 0) {
          st.recordTimer = 0.1;
          st.recording.push({ t: race.time - player.lapStart, x: player.x,
                              y: player.y, heading: player.heading });
        }
      }
      // lap crossed: bank the recording if it is the best lap so far
      if (player.lap !== st.lastLapSeen) {
        var completed = st.lastLapSeen >= 1; // lap 0->1 is the start line
        st.lastLapSeen = player.lap;
        if (completed && player.lastLapTime > 0) {
          var lapTime = player.lastLapTime;
          if (!st.bestLap || lapTime < st.bestLap) st.bestLap = lapTime;
          if (!st.ghostBest || lapTime < st.ghostBest) {
            st.ghostBest = lapTime;
            st.ghostSamples = st.recording.slice();
            st.newGhost = { samples: st.ghostSamples, time: lapTime };
            out.push({ type: 'ghostSaved', kart: player.slot, time: lapTime });
          }
        }
        st.recording = [];
        st.recordTimer = 0;
      }
    }
    // ghost replay runs from the start of the current lap
    st.ghostPose = st.ghostSamples
      ? ghostPoseAt(st.ghostSamples, Math.max(0, race.time - player.lapStart))
      : null;
    if (race.state === 'finished' && !st.finished) {
      st.finished = true;
      if (!st.bestLap && player.bestLap) st.bestLap = player.bestLap;
      // place vs the ghost you came in with: beat it = gold pace
      var target = st.ghostBestOriginal;
      var place = !target || st.bestLap <= target ? 1
                : st.bestLap <= target * 1.05 ? 2 : 3;
      player.place = place;
      st.finalPlace = place;
      st.summary = 'Time Trial best lap ' + fmt(st.bestLap) +
        (target ? ' vs ghost ' + fmt(target) +
                  (st.bestLap <= target ? ' — ghost beaten!' : ' — ghost wins this time')
                : ' — first ghost recorded, race it next time');
    }
    return out;
  }

  function stepElimination(race, st, dt) {
    var out = [];
    if (race.state !== 'racing' || st.finished) return out;
    st.elimTimer -= dt;
    if (st.elimTimer <= 0 && st.alive > 1) {
      st.elimTimer = st.elimInterval;
      var alive = race.karts.filter(function (k) { return !k.eliminated; })
        .sort(function (a, b) { return a.progress - b.progress; });
      var victim = alive[0]; // last on the road is out
      victim.eliminated = true;
      victim.finished = true;
      victim.finishTime = race.time;
      victim.elimPlace = st.alive;
      st.alive--;
      st.eliminatedOrder.push(victim.slot);
      out.push({ type: 'eliminated', kart: victim.slot, place: victim.elimPlace });
      sortStandings(race);
      var player = playerOf(race);
      if (victim === player || st.alive === 1) {
        if (st.alive === 1) {
          var winner = race.karts.filter(function (k) { return !k.eliminated; })[0];
          winner.finished = true;
          winner.finishTime = race.time;
        }
        sortStandings(race);
        st.finished = true;
        race.state = 'finished';
        st.summary = player.eliminated
          ? 'Elimination: you were knocked out in P' + player.elimPlace +
            ' of ' + race.karts.length
          : 'Elimination: last kart standing — you win!';
      }
    }
    return out;
  }

  var BRAWL_POINTS = { hit: 100, pickup: 10, driftBoost: 15, slipstream: 20, eat: 5 };

  function stepBrawl(race, st, events, dt) {
    var out = [];
    if (race.state !== 'racing' || st.finished) return out;
    st.timeLeft -= dt;
    events.forEach(function (e) {
      if (e.type === 'hit' && e.owner != null && e.owner !== e.kart &&
          st.scores[e.owner]) {
        st.scores[e.owner].score += BRAWL_POINTS.hit;
        st.scores[e.owner].hits++;
      } else if (BRAWL_POINTS[e.type] && st.scores[e.kart]) {
        st.scores[e.kart].score += BRAWL_POINTS[e.type];
        if (e.type === 'pickup') st.scores[e.kart].pickups++;
      }
    });
    // high-frequency items: boxes respawn in ~1s, empty baskets refill
    race.boxes.forEach(function (box) { if (box.timer > 1.1) box.timer = 1.1; });
    st.grantTimer -= dt;
    if (st.grantTimer <= 0) {
      st.grantTimer = 4;
      var refill = ['tomato', 'pie', 'banana', 'jam', 'chili', 'soda'];
      race.karts.forEach(function (kart, i) {
        if (!kart.basket.length && !kart.finished) {
          kart.basket.push(refill[(i + Math.floor(race.time)) % refill.length]);
        }
        kart.aiItemDelay = Math.min(kart.aiItemDelay, 1.1);
      });
    }
    // live standings are by score, progress breaks ties
    race.standings = race.karts.slice().sort(function (a, b) {
      var d = st.scores[b.slot].score - st.scores[a.slot].score;
      return d !== 0 ? d : b.progress - a.progress;
    });
    race.standings.forEach(function (kart, i) { kart.place = i + 1; });
    if (st.timeLeft <= 0) {
      st.timeLeft = 0;
      st.finished = true;
      race.karts.forEach(function (kart) {
        kart.finished = true;
        kart.finishTime = race.time;
      });
      race.state = 'finished';
      var player = playerOf(race);
      var mine = st.scores[player.slot];
      st.summary = 'Item Brawl: you scored ' + mine.score + ' pts (' +
        mine.hits + ' hits, ' + mine.pickups + ' pickups) — P' + player.place;
      out.push({ type: 'brawlEnd', kart: player.slot, score: mine.score });
    }
    return out;
  }

  // Advance the mode rules after engine.stepRace. Returns extra events
  // (eliminated / ghostSaved / brawlEnd) for audio and effects.
  function stepMode(race, events, dt) {
    if (!race || !race.modeState) return [];
    var st = race.modeState;
    if (st.mode === 'time-trial') return stepTimeTrial(race, st, dt);
    if (st.mode === 'elimination') return stepElimination(race, st, dt);
    if (st.mode === 'item-brawl') return stepBrawl(race, st, events || [], dt);
    return [];
  }

  // One-line HUD banner for the active mode ('' for Grand Prix).
  function modeBanner(race) {
    if (!race || !race.modeState) return '';
    var st = race.modeState, player = playerOf(race);
    if (st.mode === 'time-trial') {
      return 'TIME TRIAL + GHOST  ·  lap ' + fmt(race.time - player.lapStart) +
        '  ·  ghost ' + fmt(st.ghostBest) + '  ·  best ' + fmt(st.bestLap);
    }
    if (st.mode === 'elimination') {
      return 'ELIMINATION  ·  last kart out in ' +
        Math.max(0, Math.ceil(st.elimTimer)) + 's  ·  ' + st.alive + ' alive';
    }
    if (st.mode === 'item-brawl') {
      var mine = st.scores[player.slot];
      return 'ITEM BRAWL  ·  ' + Math.max(0, Math.ceil(st.timeLeft)) +
        's left  ·  you ' + mine.score + ' pts  ·  ' + mine.hits + ' hits';
    }
    return '';
  }

  TP.MODES = MODES;
  TP.modeById = modeById;
  TP.attachMode = attachMode;
  TP.stepMode = stepMode;
  TP.ghostPoseAt = ghostPoseAt;
  TP.modeBanner = modeBanner;
  TP.BRAWL_POINTS = BRAWL_POINTS;
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
