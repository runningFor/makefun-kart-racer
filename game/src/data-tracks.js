// Turbo Picnic Grand Prix — track catalogue.
// 24 named circuits, each drivable forward or reversed (48 layouts),
// each with 8 named corners (192 in total). A track's shape is a closed
// spline described by harmonic radii; the engine samples it into a
// centreline with elevation, so every layout is real, drivable geometry,
// not a picture. `surface` is one of the six surfaces in data-items.js and
// really changes grip together with the weather.
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};

  // shape: rx/ry base radii (world units), h = [amplitude, phase] pairs for
  // the 2nd, 3rd and 5th harmonics that bend the loop into its character,
  // rot rotates the whole circuit, width is the road half-width, hills is
  // the elevation amplitude that makes the picnic basket matter.
  var TRACKS = [
    { id: 'gingham-meadows', name: 'Gingham Meadows', surface: 'asphalt', laps: 3,
      sky: '#8fd3f4', ground: '#69b455', groundAlt: '#5da84c', road: '#4a4a55', edge: '#e33f4e', accent: '#ffffff',
      shape: { rx: 430, ry: 300, rot: 0.2, h: [[0.10, 0.4], [0.06, 2.1], [0.03, 4.0]] }, width: 46, hills: 14,
      blurb: 'The classic picnic blanket circuit. Gentle, fast, forgiving.',
      corners: ['Blanket Bend', 'Ants\u2019 Elbow', 'Thermos Turn', 'Sandwich Straight', 'Napkin Hairpin', 'Wicker Curve', 'Jam Jar Kink', 'Home Hamper'] },
    { id: 'lemonade-lake', name: 'Lemonade Lake Loop', surface: 'boardwalk', laps: 3,
      sky: '#a5e3f0', ground: '#7ec850', groundAlt: '#72b846', road: '#b08954', edge: '#f7d154', accent: '#fff3b0',
      shape: { rx: 460, ry: 270, rot: -0.3, h: [[0.14, 1.2], [0.05, 0.2], [0.04, 2.8]] }, width: 42, hills: 8,
      blurb: 'Planks over sparkling lemonade. Slippery when it rains.',
      corners: ['Lemon Slice', 'Straw Bend', 'Ice Cube Chicane', 'Pitcher Point', 'Fizz Falls', 'Citrus Sweep', 'Dockside Drift', 'Last Sip'] },
    { id: 'strawberry-patch', name: 'Strawberry Patch', surface: 'mud', laps: 3,
      sky: '#f6c9d8', ground: '#4e9a3d', groundAlt: '#458a35', road: '#7a5230', edge: '#e33f4e', accent: '#ffd6e0',
      shape: { rx: 390, ry: 330, rot: 0.7, h: [[0.16, 2.6], [0.09, 1.0], [0.05, 0.5]] }, width: 44, hills: 18,
      blurb: 'Rutted farm rows between the berry beds. Mud loves a heavy basket.',
      corners: ['Seedling Bend', 'Jam Pot Turn', 'Runner Vine', 'Berry Basket', 'Cream Corner', 'Shortcake Chicane', 'Pickers\u2019 Path', 'Ripe Red Run'] },
    { id: 'baguette-boulevard', name: 'Baguette Boulevard', surface: 'asphalt', laps: 3,
      sky: '#ffd9a0', ground: '#8a9a5b', groundAlt: '#7c8a50', road: '#55525e', edge: '#f2e3c6', accent: '#e8b04b',
      shape: { rx: 500, ry: 240, rot: 0.0, h: [[0.08, 0.0], [0.11, 3.3], [0.02, 1.4]] }, width: 40, hills: 10,
      blurb: 'A long crusty straight and two bakery hairpins.',
      corners: ['Crust Corner', 'Baker\u2019s Dozen', 'Flour Dust Bend', 'Oven Door', 'Brie Chicane', 'Cafe Terrace', 'Crumb Trail', 'Golden Loaf'] },
    { id: 'watermelon-sands', name: 'Watermelon Sands', surface: 'sand', laps: 3,
      sky: '#ffe3a3', ground: '#f2d38a', groundAlt: '#eac87c', road: '#e8b96a', edge: '#2e9e5b', accent: '#ff5d73',
      shape: { rx: 420, ry: 320, rot: 0.5, h: [[0.18, 0.9], [0.07, 2.4], [0.05, 5.1]] }, width: 48, hills: 22,
      blurb: 'Dunes, seeds and sliding turns. Light baskets float, heavy ones dig in.',
      corners: ['Rind Bend', 'Seed Scatter', 'Dune Drop', 'Melon Slice', 'Salt Flat Sweep', 'Picnic Shade', 'Juice Run', 'Spit Seed Straight'] },
    { id: 'pinecone-forest', name: 'Pinecone Forest', surface: 'grass', laps: 3,
      sky: '#b7e4c7', ground: '#2d6a4f', groundAlt: '#276046', road: '#74a35c', edge: '#d8f3dc', accent: '#95d5b2',
      shape: { rx: 400, ry: 350, rot: 1.1, h: [[0.15, 3.8], [0.10, 0.7], [0.06, 2.2]] }, width: 42, hills: 26,
      blurb: 'Mossy grass under tall pines. Rain turns it to a skating rink.',
      corners: ['Sapling Bend', 'Owl Hollow', 'Cone Drop', 'Moss Bank', 'Fern Chicane', 'Stump Turn', 'Firefly Lane', 'Canopy Run'] },
    { id: 'glacier-sorbet', name: 'Glacier Sorbet', surface: 'ice', laps: 3,
      sky: '#d6f0ff', ground: '#eaf6ff', groundAlt: '#dcefff', road: '#bfe3f7', edge: '#ff8fab', accent: '#ffffff',
      shape: { rx: 450, ry: 290, rot: -0.6, h: [[0.12, 1.8], [0.08, 4.4], [0.03, 0.9]] }, width: 46, hills: 16,
      blurb: 'Polished sorbet ice. Drift early, brake earlier.',
      corners: ['Scoop Bend', 'Brain Freeze', 'Mint Shard', 'Cone Tip', 'Sorbet Sweep', 'Frostbite Kink', 'Sundae Slide', 'Cherry Top'] },
    { id: 'honeycomb-hills', name: 'Honeycomb Hills', surface: 'grass', laps: 3,
      sky: '#fff3b0', ground: '#a7c957', groundAlt: '#97b84c', road: '#8fbf5a', edge: '#f4a259', accent: '#ffe8a3',
      shape: { rx: 380, ry: 340, rot: 0.3, h: [[0.20, 0.2], [0.06, 1.6], [0.04, 3.7]] }, width: 44, hills: 34,
      blurb: 'Rolling hills where a full basket really costs you uphill.',
      corners: ['Bee Line', 'Comb Corner', 'Sticky Bend', 'Hive Hairpin', 'Pollen Drift', 'Wax Seal', 'Honey Pot', 'Queen\u2019s Sweep'] },
    { id: 'pretzel-pier', name: 'Pretzel Pier', surface: 'boardwalk', laps: 3,
      sky: '#ffd6a5', ground: '#5fb4c9', groundAlt: '#54a5ba', road: '#c49a68', edge: '#8a5a2b', accent: '#ffe5c2',
      shape: { rx: 470, ry: 260, rot: 0.9, h: [[0.22, 2.9], [0.12, 0.4], [0.05, 1.9]] }, width: 38, hills: 6,
      blurb: 'A twisted pier over the bay. Narrow planks, big drops of pride.',
      corners: ['Salt Twist', 'Pier Head', 'Gull Bend', 'Knot Turn', 'Mustard Dip', 'Tide Line', 'Boardwalk Bounce', 'Last Pretzel'] },
    { id: 'cherry-orchard', name: 'Cherry Orchard', surface: 'grass', laps: 3,
      sky: '#ffe5ec', ground: '#6ab04c', groundAlt: '#5da043', road: '#7fb85c', edge: '#c9184a', accent: '#ffb3c6',
      shape: { rx: 410, ry: 310, rot: -0.2, h: [[0.13, 4.8], [0.09, 2.0], [0.04, 0.1]] }, width: 43, hills: 20,
      blurb: 'Blossom shade and grass that grabs your wheels.',
      corners: ['Blossom Bend', 'Twin Cherries', 'Ladder Turn', 'Orchard Row', 'Pit Stop', 'Pie Corner', 'Stem Twist', 'Harvest Run'] },
    { id: 'cheese-wheel', name: 'Cheese Wheel Circuit', surface: 'asphalt', laps: 4,
      sky: '#fff1c9', ground: '#95b86a', groundAlt: '#87a95e', road: '#4f4c58', edge: '#f6c453', accent: '#ffe29a',
      shape: { rx: 360, ry: 360, rot: 0.0, h: [[0.06, 1.0], [0.05, 3.0], [0.02, 5.0]] }, width: 50, hills: 8,
      blurb: 'A near-perfect wheel of a track. Four laps, pure slipstream.',
      corners: ['Rind Run', 'Hole In One', 'Wedge Bend', 'Cracker Straight', 'Brie Bank', 'Gouda Curve', 'Mouse Hole', 'Aged Finish'] },
    { id: 'blueberry-bog', name: 'Blueberry Bog', surface: 'mud', laps: 3,
      sky: '#cdb4db', ground: '#43615a', groundAlt: '#3a554f', road: '#5d4633', edge: '#7b6fd6', accent: '#b8c0ff',
      shape: { rx: 430, ry: 300, rot: 1.4, h: [[0.17, 5.3], [0.10, 1.3], [0.06, 3.1]] }, width: 45, hills: 12,
      blurb: 'Purple puddles and boggy straights. Momentum is everything.',
      corners: ['Bog Standard', 'Muffin Bend', 'Puddle Jump', 'Berry Stain', 'Reed Chicane', 'Jam Slick', 'Crumble Corner', 'Deep Purple'] },
    { id: 'marshmallow-alps', name: 'Marshmallow Alps', surface: 'ice', laps: 3,
      sky: '#e0fbfc', ground: '#f4fbff', groundAlt: '#e6f4fb', road: '#cdeffb', edge: '#ee6c4d', accent: '#ffffff',
      shape: { rx: 440, ry: 330, rot: 0.6, h: [[0.19, 0.6], [0.08, 2.7], [0.05, 4.6]] }, width: 44, hills: 40,
      blurb: 'Toasted peaks, icy descents. Eat before the climb or crawl up it.',
      corners: ['Toasted Bend', 'Cocoa Pass', 'Fluff Drift', 'Summit Snack', 'Avalanche Alley', 'Stick Turn', 'Campfire Curve', 'S\u2019more Sweep'] },
    { id: 'sunflower-speedway', name: 'Sunflower Speedway', surface: 'asphalt', laps: 3,
      sky: '#caf0f8', ground: '#80b918', groundAlt: '#72a815', road: '#47454f', edge: '#ffd60a', accent: '#fff3b0',
      shape: { rx: 490, ry: 280, rot: -0.4, h: [[0.10, 2.2], [0.13, 5.5], [0.03, 1.1]] }, width: 42, hills: 15,
      blurb: 'Fast sweepers between giant sunflowers. Built for drift boosts.',
      corners: ['Petal Bend', 'Seed Head', 'Sun Chaser', 'Pollen Straight', 'Stem Chicane', 'Golden Hour', 'Bee Crossing', 'Tallest Bloom'] },
    { id: 'cucumber-creek', name: 'Cucumber Creek', surface: 'boardwalk', laps: 3,
      sky: '#d8f3dc', ground: '#40916c', groundAlt: '#37805e', road: '#b08954', edge: '#95d5b2', accent: '#d8f3dc',
      shape: { rx: 400, ry: 320, rot: 1.8, h: [[0.21, 1.5], [0.07, 4.1], [0.05, 2.6]] }, width: 40, hills: 10,
      blurb: 'Cool planks over a winding creek. Technical and tight.',
      corners: ['Cool Bend', 'Slice Turn', 'Creek Crossing', 'Vine Twist', 'Pickle Jar', 'Shade Bank', 'Ripple Run', 'Fresh Finish'] },
    { id: 'peach-cobbler-canyon', name: 'Peach Cobbler Canyon', surface: 'sand', laps: 3,
      sky: '#ffcfd2', ground: '#e5989b', groundAlt: '#d98a8d', road: '#f2c094', edge: '#b5838d', accent: '#ffe5d9',
      shape: { rx: 460, ry: 300, rot: 0.1, h: [[0.15, 3.4], [0.11, 0.8], [0.04, 5.8]] }, width: 47, hills: 36,
      blurb: 'Warm canyon walls and sandy climbs that punish a loaded basket.',
      corners: ['Cobbler Bend', 'Pit Turn', 'Canyon Echo', 'Crust Climb', 'Syrup Slide', 'Orchard Gate', 'Dust Devil', 'Sweet Descent'] },
    { id: 'mint-chip-glacier', name: 'Mint Chip Glacier', surface: 'ice', laps: 3,
      sky: '#caf0f8', ground: '#eafbf3', groundAlt: '#dcf5e9', road: '#b8ecd4', edge: '#5a3a2e', accent: '#ffffff',
      shape: { rx: 420, ry: 340, rot: -1.0, h: [[0.14, 2.4], [0.12, 5.9], [0.06, 0.3]] }, width: 45, hills: 24,
      blurb: 'Chocolate-chip boulders on mint ice. Slide with style.',
      corners: ['Chip Bend', 'Mint Fresh', 'Scoop Slide', 'Cone Crunch', 'Fudge Vein', 'Cold Snap', 'Wafer Wall', 'Double Scoop'] },
    { id: 'tomato-vineyard', name: 'Tomato Vineyard', surface: 'mud', laps: 3,
      sky: '#ffe8d6', ground: '#5a7d2a', groundAlt: '#4f7024', road: '#6e4a2f', edge: '#d90429', accent: '#ffb4a2',
      shape: { rx: 450, ry: 290, rot: 0.8, h: [[0.12, 0.7], [0.14, 3.9], [0.05, 1.7]] }, width: 43, hills: 17,
      blurb: 'Vine rows and rich soil. Splat happens.',
      corners: ['Vine Bend', 'Ketchup Corner', 'Trellis Turn', 'Salsa Chicane', 'Green Tomato', 'Harvest Bend', 'Sauce Run', 'Ripe Finish'] },
    { id: 'croissant-coast', name: 'Croissant Coast', surface: 'sand', laps: 3,
      sky: '#ffe5b4', ground: '#f4d58d', groundAlt: '#ecc97c', road: '#eebd7a', edge: '#c97b3d', accent: '#fff1d6',
      shape: { rx: 480, ry: 270, rot: -0.8, h: [[0.16, 4.2], [0.06, 1.9], [0.04, 3.3]] }, width: 46, hills: 13,
      blurb: 'Buttery beach bends along a crescent bay.',
      corners: ['Crescent Bend', 'Butter Slide', 'Flaky Turn', 'Tide Pool', 'Almond Curve', 'Bakery Breeze', 'Crumb Coast', 'Golden Layers'] },
    { id: 'grand-picnic-finale', name: 'Grand Picnic Finale', surface: 'asphalt', laps: 4,
      sky: '#a2d2ff', ground: '#5da84c', groundAlt: '#519644', road: '#403e4a', edge: '#ffffff', accent: '#e33f4e',
      shape: { rx: 500, ry: 340, rot: 0.4, h: [[0.18, 1.1], [0.10, 4.9], [0.06, 2.3]] }, width: 48, hills: 28,
      blurb: 'The championship decider: every trick the picnic can throw at you.',
      corners: ['Champions Bend', 'Hamper Hill', 'Trophy Turn', 'Blanket of Stars', 'Final Feast', 'Confetti Chicane', 'Victory Vine', 'Grand Finish'] },
    { id: 'lavender-lawns', name: 'Lavender Lawns', surface: 'grass', laps: 3,
      sky: '#e3d7ff', ground: '#7a6fc0', groundAlt: '#6d61b2', road: '#86b45e', edge: '#cdb4ff', accent: '#f3e8ff',
      shape: { rx: 430, ry: 315, rot: -1.3, h: [[0.17, 2.0], [0.09, 5.2], [0.05, 0.8]] }, width: 44, hills: 19,
      blurb: 'Purple lawns that grab your wheels. Calm to look at, rude to drive.',
      corners: ['Lavender Bend', 'Beehive Turn', 'Sachet Chicane', 'Purple Haze', 'Herb Garden', 'Soap Suds Slide', 'Dusk Bloom', 'Calm Before'] },
    { id: 'apricot-dunes', name: 'Apricot Dunes', surface: 'sand', laps: 3,
      sky: '#ffd8b1', ground: '#f0b26b', groundAlt: '#e5a45c', road: '#f7c98a', edge: '#d96f32', accent: '#fff1d6',
      shape: { rx: 465, ry: 295, rot: 1.0, h: [[0.19, 4.6], [0.08, 1.5], [0.06, 3.0]] }, width: 47, hills: 31,
      blurb: 'Sun-baked apricot dunes. Heavy baskets dig in on every climb.',
      corners: ['Apricot Bend', 'Stone Turn', 'Dune Crest', 'Jam Jar Drop', 'Oasis Kink', 'Sunbaked Sweep', 'Pit Lane Mirage', 'Golden Hour Run'] },
    { id: 'truffle-hollow', name: 'Truffle Hollow', surface: 'mud', laps: 3,
      sky: '#c9b8a3', ground: '#4c5b3a', groundAlt: '#425233', road: '#5d4633', edge: '#d8c3a5', accent: '#f2e3c6',
      shape: { rx: 405, ry: 345, rot: -0.5, h: [[0.21, 0.9], [0.11, 3.6], [0.05, 5.4]] }, width: 43, hills: 23,
      blurb: 'Dark hollow, rich mud, hidden grip. Momentum or nothing.',
      corners: ['Truffle Bend', 'Root Turn', 'Hollow Drop', 'Mushroom Chicane', 'Earthy Sweep', 'Pig Snout Kink', 'Forest Floor', 'Rich Finish'] },
    { id: 'yogurt-glacier', name: 'Yogurt Glacier', surface: 'ice', laps: 3,
      sky: '#ffe3f1', ground: '#fdf0f6', groundAlt: '#f6e2ef', road: '#f3cfe3', edge: '#ff8fab', accent: '#ffffff',
      shape: { rx: 445, ry: 320, rot: 0.25, h: [[0.13, 5.0], [0.12, 2.3], [0.04, 1.2]] }, width: 46, hills: 27,
      blurb: 'Swirled yogurt ice with berry streaks. Slide, catch, repeat.',
      corners: ['Swirl Bend', 'Berry Streak', 'Culture Curve', 'Spoon Slide', 'Tangy Turn', 'Granola Bank', 'Probiotic Pass', 'Smooth Finish'] },
  ];

  // 8 cups, each a 4-race tour of themed circuits (forward, then the same
  // cup can be run reversed for 8 more tours).
  var CUPS = [
    { id: 'blanket-cup', name: 'Blanket Cup', icon: '\u25A6', color: '#e33f4e', tracks: ['gingham-meadows', 'cherry-orchard', 'lavender-lawns', 'sunflower-speedway'] },
    { id: 'citrus-cup', name: 'Citrus Cup', icon: '\u25CF', color: '#f7d154', tracks: ['lemonade-lake', 'cucumber-creek', 'pretzel-pier', 'croissant-coast'] },
    { id: 'berry-cup', name: 'Berry Cup', icon: '\u2766', color: '#c9184a', tracks: ['strawberry-patch', 'blueberry-bog', 'tomato-vineyard', 'peach-cobbler-canyon'] },
    { id: 'bakery-cup', name: 'Bakery Cup', icon: '\u273F', color: '#e8b04b', tracks: ['baguette-boulevard', 'cheese-wheel', 'croissant-coast', 'gingham-meadows'] },
    { id: 'frost-cup', name: 'Frost Cup', icon: '\u2744', color: '#48cae4', tracks: ['glacier-sorbet', 'mint-chip-glacier', 'yogurt-glacier', 'marshmallow-alps'] },
    { id: 'forest-cup', name: 'Forest Cup', icon: '\u2663', color: '#2d6a4f', tracks: ['pinecone-forest', 'truffle-hollow', 'cherry-orchard', 'blueberry-bog'] },
    { id: 'desert-cup', name: 'Desert Cup', icon: '\u2600', color: '#ee6c4d', tracks: ['watermelon-sands', 'apricot-dunes', 'peach-cobbler-canyon', 'croissant-coast'] },
    { id: 'grand-cup', name: 'Grand Picnic Cup', icon: '\u2605', color: '#7b2cbf', tracks: ['honeycomb-hills', 'marshmallow-alps', 'pretzel-pier', 'grand-picnic-finale'] },
  ];

  // The 20-round season championship runs 20 of the 24 circuits (the
  // original twenty, finale last), alternating direction and rotating
  // weather, so no two rounds drive the same.
  var CHAMPIONSHIP = TRACKS.slice(0, 20).map(function (t, i) {
    return { round: i + 1, trackId: t.id, reversed: i % 2 === 1,
             weather: ['sunny', 'rain', 'sunny', 'snow', 'dusk'][i % 5] };
  });

  // Championship points for places 1..8.
  var POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

  function trackById(id) {
    for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i].id === id) return TRACKS[i];
    return TRACKS[0];
  }

  TP.TRACKS = TRACKS;
  TP.CUPS = CUPS;
  TP.CHAMPIONSHIP = CHAMPIONSHIP;
  TP.POINTS = POINTS;
  TP.trackById = trackById;
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
