// Turbo Picnic Grand Prix — 12 items, 4 weathers, 6 surfaces and the
// 144-medal cabinet. Items ride in your picnic basket and every one has a
// real weight in kilograms: a loaded basket accelerates slower and crawls
// uphill, so using (or eating) items is a genuine trade-off, not flavour.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};

  // kind: boost | shield | hazard (dropped behind) | projectile (thrown
  // ahead) | magnet | storm (hits the leader) | star (boost + shield) |
  // snack (eat for a small boost, best weight relief)
  var ITEMS = [
    { id: 'chili',    name: 'Chili Pepper',   icon: '\uD83C\uDF36', kind: 'boost',      kg: 0.4, color: '#e33f4e', blurb: 'Instant turbo kick.' },
    { id: 'soda',     name: 'Soda Rocket',    icon: '\uD83E\uDD64', kind: 'boost',      kg: 0.9, color: '#48cae4', blurb: 'Shake, point, launch. Longer boost.' },
    { id: 'umbrella', name: 'Parasol Shield', icon: '\u2602',       kind: 'shield',     kg: 1.2, color: '#f7d154', blurb: 'Blocks one hit, keeps the rain off.' },
    { id: 'banana',   name: 'Banana Peel',    icon: '\uD83C\uDF4C', kind: 'hazard',     kg: 0.3, color: '#ffd60a', blurb: 'Drop it. Someone will find it.' },
    { id: 'jam',      name: 'Jam Slick',      icon: '\uD83E\uDED9', kind: 'hazard',     kg: 1.5, color: '#c9184a', blurb: 'A wide sticky patch that spins karts.' },
    { id: 'tomato',   name: 'Tomato Toss',    icon: '\uD83C\uDF45', kind: 'projectile', kg: 0.6, color: '#d90429', blurb: 'Homes gently toward the kart ahead.' },
    { id: 'pie',      name: 'Custard Pie',    icon: '\uD83E\uDD67', kind: 'projectile', kg: 1.8, color: '#f6c453', blurb: 'Heavy, slow, devastatingly funny.' },
    { id: 'magnet',   name: 'Fridge Magnet',  icon: '\uD83E\uDDF2', kind: 'magnet',     kg: 2.2, color: '#7b2cbf', blurb: 'Pulls you toward the leader and snacks to you.' },
    { id: 'storm',    name: 'Picnic Storm',   icon: '\u26C8',       kind: 'storm',      kg: 2.6, color: '#4361ee', blurb: 'A rain cloud parks over the race leader.' },
    { id: 'star',     name: 'Golden Starfruit', icon: '\u2B50',     kind: 'star',       kg: 1.0, color: '#ffb703', blurb: 'Boost and shield together. Sparkly.' },
    { id: 'sandwich', name: 'Club Sandwich',  icon: '\uD83E\uDD6A', kind: 'snack',      kg: 1.4, color: '#95d5b2', blurb: 'Eat it: shed the weight, gain a nibble of boost.' },
    { id: 'cake',     name: 'Whole Cake',     icon: '\uD83C\uDF82', kind: 'snack',      kg: 3.2, color: '#ff8fa3', blurb: 'The heaviest item in the game. Eating it is a strategy.' },
  ];

  var SURFACES = [
    { id: 'asphalt',   name: 'Asphalt',   grip: 1.00, drag: 0.00, color: '#4a4a55' },
    { id: 'boardwalk', name: 'Boardwalk', grip: 0.92, drag: 0.02, color: '#b08954' },
    { id: 'grass',     name: 'Grass',     grip: 0.78, drag: 0.10, color: '#5da84c' },
    { id: 'sand',      name: 'Sand',      grip: 0.70, drag: 0.16, color: '#e8b96a' },
    { id: 'mud',       name: 'Mud',       grip: 0.66, drag: 0.20, color: '#7a5230' },
    { id: 'ice',       name: 'Ice',       grip: 0.52, drag: 0.00, color: '#bfe3f7' },
  ];

  var WEATHERS = [
    { id: 'sunny', name: 'Sunny Picnic', icon: '\u2600', blurb: 'Perfect blanket weather. Full grip everywhere.' },
    { id: 'rain',  name: 'Rain Shower',  icon: '\uD83C\uDF27', blurb: 'Boardwalk and asphalt get slick; mud gets worse.' },
    { id: 'snow',  name: 'Snow Flurry',  icon: '\u2744', blurb: 'Everything slides; ice barely notices.' },
    { id: 'dusk',  name: 'Foggy Dusk',   icon: '\uD83C\uDF2B', blurb: 'Dew on the grass, low light, short sight lines.' },
  ];

  // Grip multiplier for every weather x surface pair (4 x 6 = 24 real
  // combinations, applied to steering response and drift slide).
  var GRIP_MATRIX = {
    sunny: { asphalt: 1.00, boardwalk: 1.00, grass: 1.00, sand: 1.00, mud: 1.00, ice: 1.00 },
    rain:  { asphalt: 0.82, boardwalk: 0.68, grass: 0.74, sand: 0.90, mud: 0.58, ice: 0.80 },
    snow:  { asphalt: 0.66, boardwalk: 0.70, grass: 0.72, sand: 0.78, mud: 0.80, ice: 0.95 },
    dusk:  { asphalt: 0.94, boardwalk: 0.90, grass: 0.80, sand: 0.95, mud: 0.85, ice: 0.90 },
  };

  function gripFor(weatherId, surfaceId, looseGripBonus) {
    var surf = SURFACES.filter(function (s) { return s.id === surfaceId; })[0] || SURFACES[0];
    var mult = (GRIP_MATRIX[weatherId] || GRIP_MATRIX.sunny)[surfaceId] || 1;
    var loose = surfaceId !== 'asphalt' && surfaceId !== 'boardwalk';
    return surf.grip * mult + (loose ? (looseGripBonus || 0) : 0);
  }
  function surfaceById(id) {
    return SURFACES.filter(function (s) { return s.id === id; })[0] || SURFACES[0];
  }
  function weatherById(id) {
    return WEATHERS.filter(function (w) { return w.id === id; })[0] || WEATHERS[0];
  }
  function itemById(id) {
    return ITEMS.filter(function (i) { return i.id === id; })[0] || ITEMS[0];
  }

  // The 144-medal cabinet, built from the real catalogues:
  //   72 track medals   (gold/silver/bronze finish on each of 24 tracks)
  //   24 cup medals     (gold/silver/bronze in each of 8 cups)
  //   20 round medals   (win each of the 20 championship rounds)
  //   16 rival medals   (beat each of the 16 racers head-to-head)
  //   12 mode medals    (gold/silver/bronze in each of the 4 game modes:
  //                      Grand Prix, Time Trial + Ghost, Elimination,
  //                      Item Brawl — see modes.js)
  // 72 + 24 + 20 + 16 + 12 = 144.
  function buildMedals(tracks, cups, racers, modes) {
    var medals = [];
    tracks.forEach(function (t) {
      ['Gold', 'Silver', 'Bronze'].forEach(function (tier) {
        medals.push({ id: 'track-' + t.id + '-' + tier.toLowerCase(), tier: tier,
          name: t.name + ' ' + tier, how: 'Finish ' + (tier === 'Gold' ? '1st' : tier === 'Silver' ? '2nd' : '3rd') + ' on ' + t.name });
      });
    });
    cups.forEach(function (c) {
      ['Gold', 'Silver', 'Bronze'].forEach(function (tier) {
        medals.push({ id: 'cup-' + c.id + '-' + tier.toLowerCase(), tier: tier,
          name: c.name + ' ' + tier, how: 'Take ' + tier.toLowerCase() + ' in the ' + c.name });
      });
    });
    (TP.CHAMPIONSHIP || tracks.slice(0, 20).map(function (t, i) {
      return { round: i + 1, trackId: t.id };
    })).forEach(function (round) {
      var t = TP.trackById ? TP.trackById(round.trackId) : tracks[round.round - 1];
      medals.push({ id: 'round-' + round.round, tier: 'Gold',
        name: 'Round ' + round.round + ' Winner',
        how: 'Win championship round ' + round.round + ' (' + t.name + ')' });
    });
    racers.forEach(function (r) {
      medals.push({ id: 'rival-' + r.id, tier: 'Silver',
        name: 'Beat ' + r.name, how: 'Finish ahead of ' + r.name + ' (' + r.kart + ')' });
    });
    (modes || TP.MODES || []).forEach(function (mode) {
      ['Gold', 'Silver', 'Bronze'].forEach(function (tier) {
        medals.push({ id: 'mode-' + mode.id + '-' + tier.toLowerCase(), tier: tier,
          name: mode.name + ' ' + tier,
          how: 'Finish ' + (tier === 'Gold' ? '1st' : tier === 'Silver' ? '2nd' : '3rd') +
               ' in ' + mode.name + ' mode' });
      });
    });
    return medals;
  }

  TP.ITEMS = ITEMS;
  TP.SURFACES = SURFACES;
  TP.WEATHERS = WEATHERS;
  TP.GRIP_MATRIX = GRIP_MATRIX;
  TP.gripFor = gripFor;
  TP.surfaceById = surfaceById;
  TP.weatherById = weatherById;
  TP.itemById = itemById;
  TP.buildMedals = buildMedals;
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
