// Turbo Picnic Grand Prix — the 16 racers, their 16 karts and the
// 24 garage parts (4 slots x 6). Every stat here feeds the physics:
// top speed, acceleration, handling (steering response) and weight
// (how much the picnic basket slows you on a climb).
(function (root) {
  'use strict';
  var TP = root.TP = root.TP || {};

  // stats are 1..10; skill drives AI pace and item use, temper drives how
  // aggressively an AI racer shoves and spends items.
  var RACERS = [
    { id: 'pippa',   name: 'Pippa Plum',      kart: 'Jam Jar Jet',      color: '#e33f4e', accent: '#ffd6e0', speed: 7, accel: 8, handling: 8, weight: 4, skill: 0.86, temper: 0.4, home: 'gingham-meadows',  motto: 'Jam today, trophy tomorrow.' },
    { id: 'bruno',   name: 'Bruno Baguette',  kart: 'Crust Cruiser',    color: '#e8b04b', accent: '#7a4a21', speed: 9, accel: 6, handling: 5, weight: 8, skill: 0.88, temper: 0.7, home: 'baguette-boulevard', motto: 'Crusty outside, quick inside.' },
    { id: 'mimi',    name: 'Mimi Mint',       kart: 'Sorbet Scooter',   color: '#48cae4', accent: '#ffffff', speed: 6, accel: 9, handling: 9, weight: 3, skill: 0.84, temper: 0.3, home: 'glacier-sorbet',   motto: 'Cool head, colder tyres.' },
    { id: 'gus',     name: 'Gus Gouda',       kart: 'Cheese Wheelie',   color: '#f6c453', accent: '#8a5a2b', speed: 8, accel: 7, handling: 6, weight: 7, skill: 0.90, temper: 0.6, home: 'cheese-wheel',     motto: 'Aged to perfection, driven flat out.' },
    { id: 'fern',    name: 'Fern Foxglove',   kart: 'Moss Hopper',      color: '#2d6a4f', accent: '#95d5b2', speed: 6, accel: 8, handling: 10, weight: 3, skill: 0.85, temper: 0.2, home: 'pinecone-forest',  motto: 'The forest always finds a line.' },
    { id: 'sol',     name: 'Sol Sunflower',   kart: 'Petal Dasher',     color: '#ffd60a', accent: '#7a4a21', speed: 9, accel: 7, handling: 6, weight: 5, skill: 0.91, temper: 0.5, home: 'sunflower-speedway', motto: 'Chase the sun, catch the pack.' },
    { id: 'bea',     name: 'Bea Blueberry',   kart: 'Bog Hopper',       color: '#4361ee', accent: '#b8c0ff', speed: 7, accel: 7, handling: 7, weight: 6, skill: 0.83, temper: 0.4, home: 'blueberry-bog',    motto: 'Small berry, big splash.' },
    { id: 'marco',   name: 'Marco Melon',     kart: 'Rind Runner',      color: '#2e9e5b', accent: '#ff5d73', speed: 8, accel: 6, handling: 7, weight: 9, skill: 0.87, temper: 0.8, home: 'watermelon-sands', motto: 'Heavy is just another word for planted.' },
    { id: 'hilda',   name: 'Hilda Honey',    kart: 'Hive Driver',      color: '#f4a259', accent: '#5a3a1e', speed: 7, accel: 9, handling: 6, weight: 5, skill: 0.89, temper: 0.6, home: 'honeycomb-hills',  motto: 'Sweet start, sticky finish.' },
    { id: 'otto',    name: 'Otto Olive',      kart: 'Brine Buggy',      color: '#606c38', accent: '#dda15e', speed: 6, accel: 6, handling: 9, weight: 4, skill: 0.82, temper: 0.3, home: 'tomato-vineyard',  motto: 'Slow brine, fast line.' },
    { id: 'coco',    name: 'Coco Croissant',  kart: 'Butter Bullet',    color: '#c97b3d', accent: '#ffe5c2', speed: 10, accel: 5, handling: 5, weight: 6, skill: 0.92, temper: 0.7, home: 'croissant-coast',  motto: 'Layers of speed.' },
    { id: 'iggy',    name: 'Iggy Iceberg',    kart: 'Glacier Glider',   color: '#90e0ef', accent: '#023e8a', speed: 8, accel: 5, handling: 8, weight: 10, skill: 0.88, temper: 0.5, home: 'mint-chip-glacier', motto: 'Unstoppable, eventually.' },
    { id: 'ruby',    name: 'Ruby Rhubarb',    kart: 'Crumble Cart',     color: '#c9184a', accent: '#ffb3c6', speed: 7, accel: 10, handling: 7, weight: 4, skill: 0.90, temper: 0.9, home: 'strawberry-patch', motto: 'First off the line, every time.' },
    { id: 'pablo',   name: 'Pablo Peach',     kart: 'Cobbler Climber',  color: '#ff8fa3', accent: '#7a2e3a', speed: 6, accel: 8, handling: 8, weight: 5, skill: 0.84, temper: 0.4, home: 'peach-cobbler-canyon', motto: 'Soft landing, hard racing.' },
    { id: 'wren',    name: 'Wren Willow',     kart: 'Creek Skimmer',    color: '#40916c', accent: '#d8f3dc', speed: 7, accel: 8, handling: 9, weight: 3, skill: 0.86, temper: 0.2, home: 'cucumber-creek',   motto: 'Light as a leaf on the creek.' },
    { id: 'grandma', name: 'Grandma Gingham', kart: 'Hamper Hauler',    color: '#7b2cbf', accent: '#e0aaff', speed: 8, accel: 8, handling: 8, weight: 7, skill: 0.95, temper: 0.6, home: 'grand-picnic-finale', motto: 'I packed this basket. I can outrun it too.' },
  ];

  // 24 parts: 4 slots x 6 tiers. Deltas apply to racer stats; basket parts
  // change how much each kilogram in the basket hurts (weightFactor) and
  // how much the basket can hold (capacity).
  var PART_SLOTS = ['engine', 'tyres', 'basket', 'spoiler'];
  var PARTS = [
    // engines — top speed / acceleration
    { id: 'eng-kettle',   slot: 'engine', name: 'Kettle Motor',      speed: 0, accel: 0, handling: 0, weight: 0, unlock: 0,  blurb: 'Whistles at full throttle.' },
    { id: 'eng-soda',     slot: 'engine', name: 'Soda-Fizz Engine',  speed: 1, accel: 1, handling: 0, weight: 0, unlock: 2,  blurb: 'Shaken, not stirred.' },
    { id: 'eng-espresso', slot: 'engine', name: 'Espresso Block',    speed: 1, accel: 2, handling: 0, weight: 1, unlock: 6,  blurb: 'Double shot, double pace.' },
    { id: 'eng-jam',      slot: 'engine', name: 'Jam-Pressure V4',   speed: 2, accel: 1, handling: 0, weight: 1, unlock: 12, blurb: 'Preserved power.' },
    { id: 'eng-chili',    slot: 'engine', name: 'Chili Rocket',      speed: 3, accel: 2, handling: -1, weight: 1, unlock: 20, blurb: 'Handle with oven gloves.' },
    { id: 'eng-grandma',  slot: 'engine', name: 'Grandma\u2019s Secret', speed: 3, accel: 3, handling: 0, weight: 2, unlock: 32, blurb: 'The recipe is classified.' },
    // tyres — handling, and grip on loose surfaces
    { id: 'tyr-bald',     slot: 'tyres', name: 'Bald Picnic Tyres',  speed: 0, accel: 0, handling: 0, weight: 0, looseGrip: 0.00, unlock: 0,  blurb: 'Smooth as a melon rind.' },
    { id: 'tyr-waffle',   slot: 'tyres', name: 'Waffle Treads',      speed: 0, accel: 0, handling: 1, weight: 0, looseGrip: 0.06, unlock: 2,  blurb: 'Syrup channels included.' },
    { id: 'tyr-pretzel',  slot: 'tyres', name: 'Pretzel Knots',      speed: 0, accel: 1, handling: 1, weight: 0, looseGrip: 0.10, unlock: 6,  blurb: 'Twisted for traction.' },
    { id: 'tyr-spike',    slot: 'tyres', name: 'Cocktail-Stick Spikes', speed: 0, accel: 0, handling: 2, weight: 1, looseGrip: 0.16, unlock: 12, blurb: 'Ice fears these.' },
    { id: 'tyr-honey',    slot: 'tyres', name: 'Honey-Glue Slicks',  speed: 1, accel: 0, handling: 2, weight: 0, looseGrip: 0.12, unlock: 20, blurb: 'Sticky on tarmac, sweet everywhere.' },
    { id: 'tyr-cloud',    slot: 'tyres', name: 'Marshmallow Clouds', speed: 1, accel: 1, handling: 3, weight: 0, looseGrip: 0.20, unlock: 32, blurb: 'Float over the bog.' },
    // baskets — capacity and weight penalty
    { id: 'bsk-paper',    slot: 'basket', name: 'Paper Bag',         speed: 0, accel: 0, handling: 0, weight: 0, capacity: 2, weightFactor: 1.00, unlock: 0,  blurb: 'Two items, full of hope.' },
    { id: 'bsk-wicker',   slot: 'basket', name: 'Wicker Hamper',     speed: 0, accel: 0, handling: 0, weight: 0, capacity: 3, weightFactor: 0.90, unlock: 2,  blurb: 'The classic.' },
    { id: 'bsk-cooler',   slot: 'basket', name: 'Ice Cooler',        speed: 0, accel: 0, handling: 1, weight: 1, capacity: 3, weightFactor: 0.75, unlock: 6,  blurb: 'Cold items, calm handling.' },
    { id: 'bsk-feather',  slot: 'basket', name: 'Featherweave Basket', speed: 0, accel: 1, handling: 0, weight: 0, capacity: 3, weightFactor: 0.55, unlock: 12, blurb: 'Carries lunch like it is nothing.' },
    { id: 'bsk-tardis',   slot: 'basket', name: 'Bottomless Hamper', speed: 0, accel: 0, handling: 0, weight: 1, capacity: 4, weightFactor: 0.65, unlock: 20, blurb: 'Four items deep.' },
    { id: 'bsk-levitate', slot: 'basket', name: 'Levitating Picnic Rug', speed: 1, accel: 1, handling: 1, weight: 0, capacity: 4, weightFactor: 0.35, unlock: 32, blurb: 'The basket floats. So do you.' },
    // spoilers — handling at speed, drift charge rate
    { id: 'spl-napkin',   slot: 'spoiler', name: 'Napkin Flap',      speed: 0, accel: 0, handling: 0, weight: 0, driftRate: 1.00, unlock: 0,  blurb: 'Flaps bravely.' },
    { id: 'spl-umbrella', slot: 'spoiler', name: 'Cocktail Umbrella', speed: 0, accel: 0, handling: 1, weight: 0, driftRate: 1.15, unlock: 2,  blurb: 'Shade and downforce.' },
    { id: 'spl-kite',     slot: 'spoiler', name: 'Paper Kite Wing',  speed: 1, accel: 0, handling: 1, weight: 0, driftRate: 1.30, unlock: 6,  blurb: 'Catches every breeze.' },
    { id: 'spl-baguette', slot: 'spoiler', name: 'Baguette Wing',    speed: 1, accel: 0, handling: 2, weight: 1, driftRate: 1.45, unlock: 12, blurb: 'Crusty aerodynamics.' },
    { id: 'spl-blanket',  slot: 'spoiler', name: 'Gingham Sail',     speed: 2, accel: 0, handling: 2, weight: 0, driftRate: 1.60, unlock: 20, blurb: 'A sail, but make it picnic.' },
    { id: 'spl-trophy',   slot: 'spoiler', name: 'Golden Hamper Wing', speed: 2, accel: 1, handling: 3, weight: 1, driftRate: 1.90, unlock: 32, blurb: 'Drift boosts charge almost instantly.' },
  ];

  function partById(id) {
    for (var i = 0; i < PARTS.length; i++) if (PARTS[i].id === id) return PARTS[i];
    return PARTS[0];
  }
  function partsInSlot(slot) { return PARTS.filter(function (p) { return p.slot === slot; }); }
  function racerById(id) {
    for (var i = 0; i < RACERS.length; i++) if (RACERS[i].id === id) return RACERS[i];
    return RACERS[0];
  }

  // Combine a racer, a chosen kart model and a chosen part per slot
  // into effective stats. Model deltas are real: a streamliner is
  // faster and twitchier, a hamper van is heavy and planted.
  function buildStats(racer, chosen, model) {
    var m = model && model.speed !== undefined ? model : modelById(model);
    var s = { speed: racer.speed + (m.speed || 0), accel: racer.accel + (m.accel || 0),
              handling: racer.handling + (m.handling || 0),
              weight: racer.weight + (m.weight || 0), capacity: 3, weightFactor: 1, looseGrip: 0, driftRate: 1 };
    PART_SLOTS.forEach(function (slot) {
      var p = partById(chosen && chosen[slot]);
      if (!p || p.slot !== slot) return;
      s.speed += p.speed || 0; s.accel += p.accel || 0;
      s.handling += p.handling || 0; s.weight += p.weight || 0;
      if (p.capacity) s.capacity = p.capacity;
      if (p.weightFactor) s.weightFactor = p.weightFactor;
      if (p.looseGrip) s.looseGrip = p.looseGrip;
      if (p.driftRate) s.driftRate = p.driftRate;
    });
    return s;
  }


  // ---------- 16 kart models: 8 body styles x 2 variants ----------
  // Every model is real geometry parameters for kart3d.js (body length
  // and width, nose length/height, ride height, front/rear wheel
  // radius and width, wing height/width, fenders, canopy, exhausts)
  // plus stat deltas that feed buildStats. No two models share the
  // same parameter set, so all 16 look and drive differently.
  var MODELS = [
    { id: 'formula-1', name: 'Jam Jar Formula', style: 'formula', speed: 2, accel: 0, handling: 1, weight: -1,
      len: 1.10, wid: 0.92, nose: 1.35, noseH: 0.62, ride: 0.72, wheelF: 4.7, wheelR: 6.9, wheelW: 1.25, wingH: 1.25, wingW: 1.10, fender: 0, canopy: 0, exhaust: 2,
      blurb: 'Long nose, huge rear wing, knife-edge steering.' },
    { id: 'formula-2', name: 'Espresso GP', style: 'formula', speed: 3, accel: -1, handling: 0, weight: -1,
      len: 1.16, wid: 0.88, nose: 1.50, noseH: 0.55, ride: 0.66, wheelF: 4.5, wheelR: 7.2, wheelW: 1.35, wingH: 1.38, wingW: 1.18, fender: 0, canopy: 0, exhaust: 2,
      blurb: 'The fastest thing on the picnic blanket. Barely steers.' },
    { id: 'buggy-1', name: 'Bog Hopper Buggy', style: 'buggy', speed: -1, accel: 2, handling: 1, weight: 0,
      len: 0.94, wid: 1.10, nose: 0.72, noseH: 1.05, ride: 1.45, wheelF: 6.6, wheelR: 7.0, wheelW: 1.30, wingH: 0.55, wingW: 0.85, fender: 1, canopy: 0, exhaust: 2,
      blurb: 'Tall knobbly wheels and a roll cage. Laughs at mud.' },
    { id: 'buggy-2', name: 'Dune Scone', style: 'buggy', speed: 0, accel: 2, handling: 0, weight: 1,
      len: 0.98, wid: 1.16, nose: 0.66, noseH: 1.15, ride: 1.58, wheelF: 7.0, wheelR: 7.4, wheelW: 1.45, wingH: 0.45, wingW: 0.92, fender: 1, canopy: 0, exhaust: 1,
      blurb: 'Monster-truck picnic energy, launches off the line.' },
    { id: 'retro-1', name: 'Gingham Roadster', style: 'retro', speed: 0, accel: 1, handling: 2, weight: -1,
      len: 1.02, wid: 0.96, nose: 1.05, noseH: 0.95, ride: 0.95, wheelF: 5.6, wheelR: 5.9, wheelW: 0.82, wingH: 0.30, wingW: 0.80, fender: 1, canopy: 0, exhaust: 1,
      blurb: 'Skinny tyres, cycle fenders, 1950s Sunday drive.' },
    { id: 'retro-2', name: 'Crust Classic', style: 'retro', speed: 1, accel: 0, handling: 2, weight: 0,
      len: 1.06, wid: 1.00, nose: 1.18, noseH: 1.02, ride: 1.00, wheelF: 5.8, wheelR: 6.2, wheelW: 0.90, wingH: 0.36, wingW: 0.88, fender: 1, canopy: 0, exhaust: 2,
      blurb: 'A bread-van silhouette with surprisingly sweet handling.' },
    { id: 'pickup-1', name: 'Hamper Pickup', style: 'pickup', speed: 0, accel: 0, handling: 0, weight: 2,
      len: 1.08, wid: 1.08, nose: 0.85, noseH: 1.10, ride: 1.12, wheelF: 6.0, wheelR: 6.3, wheelW: 1.10, wingH: 0.42, wingW: 0.95, fender: 1, canopy: 1, exhaust: 2,
      blurb: 'Cab, flat bed, room for the whole picnic. Heavy.' },
    { id: 'pickup-2', name: 'Melon Hauler', style: 'pickup', speed: 1, accel: -1, handling: -1, weight: 3,
      len: 1.14, wid: 1.14, nose: 0.92, noseH: 1.18, ride: 1.20, wheelF: 6.3, wheelR: 6.8, wheelW: 1.22, wingH: 0.50, wingW: 1.02, fender: 1, canopy: 1, exhaust: 2,
      blurb: 'Shoves everyone aside and barely notices the basket.' },
    { id: 'stream-1', name: 'Sorbet Streamliner', style: 'streamliner', speed: 2, accel: 1, handling: -1, weight: -1,
      len: 1.14, wid: 0.90, nose: 1.25, noseH: 0.72, ride: 0.80, wheelF: 5.0, wheelR: 6.0, wheelW: 0.95, wingH: 0.85, wingW: 0.90, fender: 0, canopy: 1, exhaust: 2,
      blurb: 'Teardrop canopy, slippery through the air.' },
    { id: 'stream-2', name: 'Glacier Bullet', style: 'streamliner', speed: 3, accel: 0, handling: -2, weight: 0,
      len: 1.20, wid: 0.86, nose: 1.42, noseH: 0.66, ride: 0.74, wheelF: 4.8, wheelR: 6.4, wheelW: 1.00, wingH: 0.95, wingW: 0.96, fender: 0, canopy: 1, exhaust: 1,
      blurb: 'A land-speed record attempt with a basket strapped on.' },
    { id: 'muscle-1', name: 'Butter Muscle', style: 'muscle', speed: 2, accel: 2, handling: -2, weight: 2,
      len: 1.06, wid: 1.10, nose: 1.02, noseH: 1.08, ride: 0.92, wheelF: 5.5, wheelR: 7.1, wheelW: 1.45, wingH: 0.62, wingW: 1.05, fender: 1, canopy: 0, exhaust: 2,
      blurb: 'Huge rear tyres, hood scoop, drift machine.' },
    { id: 'muscle-2', name: 'Chili Charger', style: 'muscle', speed: 3, accel: 1, handling: -2, weight: 2,
      len: 1.10, wid: 1.14, nose: 1.10, noseH: 1.14, ride: 0.88, wheelF: 5.6, wheelR: 7.5, wheelW: 1.55, wingH: 0.72, wingW: 1.12, fender: 1, canopy: 0, exhaust: 2,
      blurb: 'All engine. Corners are a negotiation.' },
    { id: 'classic-1', name: 'Picnic Classic', style: 'classic', speed: 0, accel: 0, handling: 0, weight: 0,
      len: 1.00, wid: 1.00, nose: 1.00, noseH: 1.00, ride: 1.00, wheelF: 5.3, wheelR: 6.4, wheelW: 1.00, wingH: 1.00, wingW: 1.00, fender: 0, canopy: 0, exhaust: 2,
      blurb: 'The balanced all-rounder every rival copies.' },
    { id: 'classic-2', name: 'Blanket Racer', style: 'classic', speed: 0, accel: 1, handling: 1, weight: -1,
      len: 0.97, wid: 0.98, nose: 0.94, noseH: 0.96, ride: 0.96, wheelF: 5.2, wheelR: 6.1, wheelW: 0.96, wingH: 0.92, wingW: 0.96, fender: 0, canopy: 0, exhaust: 2,
      blurb: 'A touch lighter and keener than the Classic.' },
    { id: 'van-1', name: 'Tea Trolley Van', style: 'van', speed: -1, accel: 0, handling: 1, weight: 2,
      len: 1.02, wid: 1.06, nose: 0.60, noseH: 1.30, ride: 1.08, wheelF: 5.8, wheelR: 6.0, wheelW: 1.02, wingH: 0.34, wingW: 0.90, fender: 1, canopy: 1, exhaust: 1,
      blurb: 'Boxy, upright, weirdly agile for a tea trolley.' },
    { id: 'van-2', name: 'Grandma\u2019s Hamper Van', style: 'van', speed: 0, accel: 1, handling: 0, weight: 3,
      len: 1.08, wid: 1.12, nose: 0.55, noseH: 1.42, ride: 1.16, wheelF: 6.0, wheelR: 6.5, wheelW: 1.12, wingH: 0.40, wingW: 0.98, fender: 1, canopy: 1, exhaust: 1,
      blurb: 'Carries the whole family picnic and still wins.' },
  ];
  function modelById(id) {
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i];
    return MODELS[12]; // Picnic Classic
  }

  // ---------- DIY customisation catalogues ----------
  // Paint, livery, wheel style, wing look, race number, basket look
  // and nitro flame colour. All are real options rendered on the 3D
  // model; performance tuning lives in the 24 PARTS above.
  var PAINTS = [
    { id: 'factory', name: 'Factory colour', color: null },
    { id: 'jam-red', name: 'Jam Red', color: '#c1121f' },
    { id: 'mustard', name: 'Mustard', color: '#e9c46a' },
    { id: 'mint', name: 'Mint Sorbet', color: '#2ec4b6' },
    { id: 'blueberry', name: 'Blueberry', color: '#4361ee' },
    { id: 'grape', name: 'Grape Soda', color: '#7b2cbf' },
    { id: 'peach', name: 'Peach Cream', color: '#ff8fa3' },
    { id: 'forest', name: 'Forest', color: '#1b4332' },
    { id: 'chocolate', name: 'Chocolate', color: '#5a3a1e' },
    { id: 'bubblegum', name: 'Bubblegum', color: '#ff5d8f' },
    { id: 'midnight', name: 'Midnight', color: '#14213d' },
    { id: 'cream', name: 'Clotted Cream', color: '#fdf0d5' },
  ];
  var LIVERIES = [
    { id: 'stripe', name: 'Centre stripe' },
    { id: 'twin', name: 'Twin stripes' },
    { id: 'checker', name: 'Checker nose' },
    { id: 'gingham', name: 'Gingham blanket' },
    { id: 'flames', name: 'Side flames' },
    { id: 'dots', name: 'Polka dots' },
    { id: 'none', name: 'Clean / none' },
  ];
  var WHEEL_STYLES = [
    { id: 'spoke3', name: 'Tri-spoke', spokes: 3, hub: null },
    { id: 'spoke5', name: 'Five-spoke gold', spokes: 5, hub: '#f6c453' },
    { id: 'spoke6', name: 'Six-spoke chrome', spokes: 6, hub: '#d7dde6' },
    { id: 'disc', name: 'Aero disc', spokes: 0, hub: '#8a93a3' },
    { id: 'ring', name: 'Neon ring', spokes: 4, hub: '#48cae4' },
    { id: 'wood', name: 'Wooden cartwheel', spokes: 8, hub: '#a9743f' },
  ];
  var WING_STYLES = [
    { id: 'factory', name: 'Model wing' },
    { id: 'high', name: 'High GT wing' },
    { id: 'low', name: 'Low ducktail' },
    { id: 'double', name: 'Double decker' },
    { id: 'none', name: 'No wing' },
  ];
  var BASKET_LOOKS = [
    { id: 'wicker', name: 'Wicker hamper', color: '#a9743f', lid: '#e33f4e' },
    { id: 'cooler', name: 'Ice cooler', color: '#48cae4', lid: '#ffffff' },
    { id: 'crate', name: 'Wooden crate', color: '#8a5a2b', lid: '#c97b3d' },
    { id: 'rug', name: 'Gingham rug', color: '#e33f4e', lid: '#ffffff' },
    { id: 'golden', name: 'Golden hamper', color: '#f6c453', lid: '#b8860b' },
  ];
  var FLAMES = [
    { id: 'nitro', name: 'Nitro blue', core: [0.30, 0.65, 1.0], sheath: [1.0, 0.45, 0.08] },
    { id: 'chili', name: 'Chili red', core: [1.0, 0.85, 0.25], sheath: [0.95, 0.12, 0.08] },
    { id: 'mint', name: 'Mint green', core: [0.75, 1.0, 0.85], sheath: [0.10, 0.85, 0.45] },
    { id: 'grape', name: 'Grape purple', core: [0.95, 0.75, 1.0], sheath: [0.55, 0.15, 0.95] },
    { id: 'bubblegum', name: 'Bubblegum pink', core: [1.0, 0.90, 0.97], sheath: [1.0, 0.30, 0.62] },
    { id: 'gold', name: 'Golden syrup', core: [1.0, 0.97, 0.80], sheath: [1.0, 0.72, 0.10] },
  ];
  var DIY_CATEGORIES = [
    { id: 'paint', name: 'Paint', options: PAINTS },
    { id: 'livery', name: 'Livery', options: LIVERIES },
    { id: 'wheels', name: 'Wheels', options: WHEEL_STYLES },
    { id: 'wing', name: 'Wing look', options: WING_STYLES },
    { id: 'number', name: 'Race number', options: null }, // 1..16 plates
    { id: 'basketLook', name: 'Basket look', options: BASKET_LOOKS },
    { id: 'flame', name: 'Nitro flame', options: FLAMES },
  ];
  var DEFAULT_DIY = { paint: 'factory', livery: 'stripe', wheels: 'spoke3',
                      wing: 'factory', number: 1, basketLook: 'wicker', flame: 'nitro' };
  function diyOption(catId, value) {
    var cat = null;
    DIY_CATEGORIES.forEach(function (c) { if (c.id === catId) cat = c; });
    if (!cat || !cat.options) return null;
    for (var i = 0; i < cat.options.length; i++) if (cat.options[i].id === value) return cat.options[i];
    return cat.options[0];
  }
  function normalizeDiy(diy) {
    var out = {};
    DIY_CATEGORIES.forEach(function (cat) {
      var v = diy && diy[cat.id];
      if (cat.id === 'number') {
        var n = Math.round(Number(v));
        out.number = (n >= 1 && n <= 16) ? n : DEFAULT_DIY.number;
      } else {
        out[cat.id] = diyOption(cat.id, v).id;
      }
    });
    return out;
  }
  // Real count of distinct DIY looks: 16 models x every DIY category.
  function diyComboCount() {
    var n = MODELS.length;
    DIY_CATEGORIES.forEach(function (cat) {
      n *= cat.id === 'number' ? 16 : cat.options.length;
    });
    return n;
  }

  TP.RACERS = RACERS;
  TP.PARTS = PARTS;
  TP.PART_SLOTS = PART_SLOTS;
  TP.partById = partById;
  TP.partsInSlot = partsInSlot;
  TP.racerById = racerById;
  TP.buildStats = buildStats;
  TP.MODELS = MODELS;
  TP.modelById = modelById;
  TP.PAINTS = PAINTS;
  TP.LIVERIES = LIVERIES;
  TP.WHEEL_STYLES = WHEEL_STYLES;
  TP.WING_STYLES = WING_STYLES;
  TP.BASKET_LOOKS = BASKET_LOOKS;
  TP.FLAMES = FLAMES;
  TP.DIY_CATEGORIES = DIY_CATEGORIES;
  TP.DEFAULT_DIY = DEFAULT_DIY;
  TP.diyOption = diyOption;
  TP.normalizeDiy = normalizeDiy;
  TP.diyComboCount = diyComboCount;
  if (typeof module !== 'undefined' && module.exports) module.exports = TP;
})(typeof window !== 'undefined' ? window : globalThis);
