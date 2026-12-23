# Turbo Picnic Grand Prix

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/runningFor/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/runningFor/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

**Eat it or haul it: true-3D kart racing where every item weighs real
kilograms in your picnic basket** — 24 tracks / 48 layouts, 192 named
corners, 16 racers, 16 kart models, 19,353,600 DIY looks, 24 garage
parts, 12 items, 144 medals, 4 game modes (Grand Prix, Time Trial +
Ghost, Elimination, Item Brawl), 8 cups, a 20-round championship,
4 weathers × 6 surfaces, 3,072 race setups (48 layouts × 4 weathers ×
16 racers).

The 3D upgrade (2026-12-23, at the owner's request for modelled,
near-realistic karts and drivers, richer KartRider-style play and
spectacular effects): a hand-written WebGL renderer with no library and
no network requests draws modelled karts (spinning/steering wheels,
spoiler, exhausts, sagging picnic basket, number plates) with seated
drivers (helmet and visor, suit, arms on the wheel, fluttering scarf),
a ribbon circuit with kerbs, guardrails, start gantry with banner and
lights, grandstand with crowd, corner-name signs, billboards, trees,
mountains and weather (rain, snow, foggy dusk with headlights and
fireflies). Drift to charge nitro (blue → gold → purple sparks, twin
flames, FOV kick and speed lines), tuck in behind a rival for a
slipstream boost, and fire items with real effects: shield bubble,
magnet rings, storm cloud, homing tomato and custard pie, banana and
jam hazards. If WebGL is unavailable the game falls back to the
original 2D renderer.

Every item you pick up rides in your picnic basket with a real weight in
kilograms. A loaded basket accelerates slower and crawls uphill, so each
item is a decision: use it now, eat it to shed the weight, or haul it and
pay on every climb. Drift through corners to charge a boost, and watch
the weather — rain on boardwalk and snow on asphalt really do cut grip.

Built for make.fun's "Make the best kart racer game" bounty
(https://make.fun/bounty/best-kart-racer-game-20261222-1600, $100,
50 places paid, 2026-12-23 00:00 – 2026-12-24 00:00 Beijing time).

## Play

Open `game/index.html` in a desktop browser (works offline, no network
requests), or serve the folder:

```bash
node serve.ts   # then open http://localhost:8080
```

- **ENTER** race · **WASD / arrows** drive · **SHIFT** drift to charge NITRO, release to fire it
- Tuck in behind a rival to build a **slipstream** boost
- **SPACE** use the front basket item · **F** eat it (shed weight)
- Circuit screen: **V** game mode (Grand Prix / Time Trial + Ghost /
  Elimination / Item Brawl), **W** weather, **R** reversed layout,
  **C** cup race, **T** 20-round championship, **G** garage. In Time
  Trial your best lap is recorded and replayed as a ghost kart next
  time; Elimination knocks the last kart out every 20 seconds; Item
  Brawl is 90 seconds where item hits score 100 points.
- Garage (**G**): **Up/Down** pick a row, **Left/Right** change it (mouse
  clicks work too), **Q/E** rotate the 3D preview. Rows: racer, kart
  model (16 to choose), DIY paint / livery / wheels / wing / race
  number / basket look / nitro flame, and the 24 performance parts
  (medals unlock). Your build saves to localStorage and is the kart
  you race.
- **H** how to play + item catalogue · **M** mute

## Content (all numbers are real data tables in `game/src/`)

| | |
|---|---|
| 24 tracks × forward/reversed | 48 layouts, 192 named corners with signs on track |
| 16 racers | speed/accel/handling/weight stats, AI skill & temper |
| 16 kart models | 8 body styles × 2 variants (formula, buggy, retro, pickup, streamliner, muscle, classic, van); each has distinct 3D geometry (nose, wheel size, ride height, wing, fenders, canopy) and stat deltas |
| 19,353,600 DIY looks | 16 models × 12 paints × 7 liveries × 6 wheel styles × 5 wing looks × 16 race numbers × 5 basket looks × 6 nitro flame colours, all rendered on the 3D model |
| 24 garage parts | 4 slots × 6 tiers: engine, tyres, basket, spoiler — real stat changes stacked on the model |
| 12 items | boost, shield, banana, jam, tomato, pie, magnet, storm, star, snacks — 0.3–3.2 kg each |
| 4 game modes | Grand Prix; Time Trial + Ghost (recorded best-lap ghost replay, persisted); Elimination (last kart out every 20s); Item Brawl (90s, hits score 100) |
| 8 cups | 4-race themed tours with overall standings |
| 20-round championship | 20 of the 24 circuits, alternating direction & weather, points table |
| 144 medals | 72 track + 24 cup + 20 round + 16 rival + 12 mode (gold/silver/bronze per mode) |
| 4 weathers × 6 surfaces | 24 grip combinations applied to steering and slide |
| 3,072 race setups | 48 layouts × 4 weathers × 16 racers |

Progress (medals, unlocks, chosen racer/model/DIY/parts, ghost laps) persists in localStorage.

## Structure

- `game/index.html` + `game/src/*.js` — the playable game, plain static
  files, no dependencies: `data-tracks.js`, `data-racers.js`,
  `data-items.js` (catalogues), `engine.js` (pure race simulation,
  incl. drift-nitro tiers and slipstream), `modes.js` (the 4 game
  modes: ghost recording/replay, elimination timer, brawl scoring), `render.js` / `render2.js`
  (2D HUD and menus, also the no-WebGL fallback), `render3d.js`
  (WebGL core, geometry builders, texture atlas), `kart3d.js` (kart and
  driver models, particles), `scene3d.js` (circuit scenery, weather,
  cameras, effects), `ui.js` (shell, cups, championship, medals),
  `audio.js` (synth sound), `main.js` (bootstrap)
- `screenshots/` — 4 real frames of the game (dusk hero title shot:
  low-angle drifting kart on nitro, pack behind, gradient logo,
  EAT IT OR HAUL IT ribbon and the content-number strip; start grid,
  nitro racing with HUD, garage & championship),
  rendered by `tools/render-screenshots.mjs` from the same `?shot=`
  scenes, cameras and geometry the browser runs (CPU-rasterised there;
  WebGL in the browser)
- `main.ts` + `vendor/makefun-game.ts` — make.fun kit entrypoint; the
  vendor file is copied byte-for-byte from the official kit
- `tools/test.mjs` — headless tests (catalogue counts, autopilot races,
  basket-weight effect)

## Tests (2026-12-23, local)

```bash
node tools/test.mjs
# ALL TESTS PASSED — catalogue counts match every title number
# (24 tracks / 48 layouts / 192 corners / 144 medals / 3,072 setups);
# autopilot fields finish 8 circuits incl. the 4 new ones (Lavender
# Lawns, Apricot Dunes, Truffle Hollow, Yogurt Glacier); time trial
# records and replays a ghost lap and persists it; elimination knocks
# karts out to one winner; item brawl scores hits and ends on the
# clock; an 8.0 kg basket measurably costs distance; every screen and
# all 4 weathers build full 3D frames, all 24 tracks build 3D scenes,
# and the slipstream draft charges and fires.
MAKEFUN_OUTPUT_DIR=/tmp/kart-out node main.ts   # dossier.json builds clean
```

## Kart models & DIY customisation (2026-12-23, owner request)

The owner asked to choose different kart models and DIY the kart.
The garage is now a 13-row build list with a live rotating 3D
preview (Q/E to turn it, mouse clicks work): racer, one of 16 kart
models (8 body styles × 2 variants — formula, off-road buggy with
roll cage and light bar, retro roadster, pickup with cab and bed,
streamliner with canopy, muscle car with hood scoop and huge rear
tyres, classic, and hamper van; every model is distinct geometry
parameters plus speed/accel/handling/weight deltas that feed the
physics), then 7 DIY categories rendered on the model — 12 paints,
7 liveries (stripes, checker, gingham, flames, polka dots), 6 wheel
styles (spoke counts, aero disc, neon ring, wooden cartwheel),
5 wing looks, 16 race numbers, 5 basket looks and 6 nitro flame
colours — 19,353,600 combinations in all, then the 24 performance
parts. The chosen build is the kart you race (model, colours,
number plate, flame colour and stats), AI rivals each drive their
own model, and the build persists in localStorage. Regression tests
cover model/DIY stat and geometry differences, garage keyboard and
mouse flow, persistence, and a customised kart finishing a race.

## Collision & handling fix (2026-12-23, owner play-test feedback)

The owner reported missing collision detection and unnatural feel.
Fixed in the engine (same code the tests drive):

- **Kart vs kart**: each kart is a capsule matching the modelled body
  (segment + radius). Contacts separate positionally (no overlap or
  pass-through, AI included), exchange momentum by mass (heavier kart
  and loaded basket shove lighter), scrub speed on sideswipes, and
  twist the nose on off-centre hits.
- **Guardrail**: kerb and verge are a graded slow-down (rumble, then
  off-track drag), and the rail itself stops the kart — outward
  velocity is killed/reflected, along-rail speed scrubbed, nose
  deflected back to the road. Karts can no longer leave the circuit.
- **Items**: pickup, banana/jam hazards use capsule distance;
  projectiles use a swept test (no tunnelling) and are stopped by
  the rail.
- **Feedback**: impact sparks at the contact point scaled by
  strength, decaying camera shake, body jolt/roll, bump and wall
  sound effects.
- **Handling**: steering, throttle, brake, drift and nitro all ramp
  smoothly; steering is nimble at low speed and calmer at top speed
  with smoothed yaw rate; drift slide angle blends in/out; AI aims
  away from traffic and lifts off instead of ramming; the chase
  camera smooths position and look target, anticipates bends, and
  shake is a decaying oscillation instead of random jitter.

Regression tests in `tools/test.mjs` cover rear-end and side-by-side
kart contact (no overlap, momentum transfer), guardrail containment,
banana/projectile/item-box hit detection, and control ramping, on
top of the four autopilot races.

## Status

Rebuilt after the competition opened, per the bounty rules (public
repository and build transcripts must date from inside the window).
v1 was submitted in the blind round; this v2 (24 tracks, 144 medals,
4 modes, fixed sign mirroring, volumetric clouds, basket-weight HUD)
is prepared locally only — not submitted, no new repository, nothing
pushed — awaiting the owner's play-test and explicit approval.
