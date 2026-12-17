# Silent Vector — visual revision

A stealth game in space for VR headsets, running in the browser. You fly a small unarmed ship through an asteroid field. Something armed is looking for you.

**Play it:** open [relu-ai.github.io/Openai-spacegame](https://relu-ai.github.io/Openai-spacegame/) in the Quest browser and press **Enter VR**. It also runs on a flat screen for a quick look.

It is a prototype, built to find out what makes the idea frightening and fun before any move to Unity.

## Model inspector

[Open the model inspector](https://relu-ai.github.io/Openai-spacegame/models.html).
It is a separate desktop/mobile tool, not a new game mode. It renders the actual
shared spacecraft and all nine asteroid meshes, including the original rock
near/far LODs and scan line overlays. Orbit by dragging, zoom with scroll/pinch,
or use the fixed camera views. Toggle textured, wireframe, clay and scan surface
modes, adjust the key light, and preview player drive and hull wear. The rock
material is boosted for inspection, not for gameplay. Each model has a stable
asset ID and a copyable deep link for feedback.

## Visual revision — 17 December 2026

This branch restores the original play-tested game from source commit
`c6da9649641956886b3dff6bab077144d46f73fc` (read-only source repository),
rather than replacing its gameplay. The original floating third-person display,
camera and interaction code, flight tuning, scanning, AI, torpedoes, G-force,
sound, and survival/restart loop are retained. The simulation and enemy source
files are byte-for-byte identical to that commit.

![Four close-up renders of the two actual in-game ship models](docs/ship-art.jpg)

- Player: asymmetrical yellow salvage tug with mismatched cargo locker, exposed
  strapped pressure tank, welded trusses, retrofitted glazed cabin and single aft drive.
- Hunter: symmetrical slate/ceramic-armored military interceptor with sealed
  bays, protected radiator banks, sensor hardware and twin aft drives.
- The original-scale models use real chamfered, flat-shaded triangles
  (1,256 player and 1,576 enemy), one batched mesh per ship, and a shared
  generated 256 × 32 nearest-filtered pixel-art surface atlas, with chips,
  panels, heat-sink fins, warning stripes and emissive-like glass/drive details.
- Known asteroid faces have a subtle blocky mineral surface. Unknown faces,
  scan fronts, outlines, heat contacts, detection timing, occlusion and scan
  information remain governed by the original code.
- Lighting is render-only: directional key and fill, stepped shading and the
  existing nuclear-blast flash. No external assets or additional runtime dependencies.

The close-up renders above are for art inspection; the ships remain at their
original display scale in play. The original camera and zoom limits are not
changed.

### Verification for this revision

- `npm ci`, `npm run build`, and `npm run test:art` passed.
- All six original IWER emulated-Quest tests passed in headless Chromium with
  SwiftShader: flight/braking, scan cooldown, hunter identification timeout,
  passive pulse, lethal blast/rock fragmentation and hunter attack/restart.
- Original and revised `tools/sim/torpedo-return.mjs` outputs were identical.
- Desktop WebGL page and both actual meshes were rendered and inspected
  in Chromium. No shader or page errors were observed in the smoke run.
- Model inspector WebGL browser test: all eleven models, all rock LODs, deep links, camera controls, visual controls and mobile layout passed (`npm run test:models`).
- Physical Quest headset feel and frame rate are **not yet verified**. The
  original survival scope and all stated limits below are intentionally retained.


## Contents

- [How to play](#how-to-play)
- [The rules of the world](#the-rules-of-the-world)
- [Getting started](#getting-started)
- [Project layout](#project-layout)
- [How it works](#how-it-works)
- [Tuning](#tuning)
- [Simulated fights](#simulated-fights)
- [Headset tests](#headset-tests)
- [Publishing](#publishing)
- [Known limits](#known-limits)

## How to play

You win by not dying: break contact, go cold and drift away. Your ship has no weapons.

### Controls (Quest controllers)

| Control | Does |
|---|---|
| Right trigger | Thrust. The last part of the pull gives far more power, and far more heat |
| Right hand | Steers. The ship points along the line from your hand. Where your hand is when you first squeeze counts as straight ahead |
| Left trigger | Brake. It makes no heat |
| X | One scan pulse, with a 2.5 second cooldown |
| Both grips | Hold the view like a ball: turn it, roll it, zoom it |
| Right thumbstick | Turn the view. Click to recentre |
| Y | Show frame rate and detail level |

With bare hands, pinch right to fly, left to brake, and both to hold the view. Scanning needs a controller.

### Flat screen

Drag from the ship to fly, drag space to turn, scroll or pinch to zoom, `G` to scan, `Space` to brake. `T` fires a test torpedo at you and `F` changes the flight mode.

## The rules of the world

The hunter flies with the same helm code as you, and both ships are found through the same kinds of evidence.

**Flight.** Ships keep their momentum, with a little help turning while under thrust. Hard, sustained turns drain the pilot's reserve and narrow your vision. It never blacks you out completely.

**Being seen**

- *Heat.* The range you can be seen from grows exponentially with thrust. Rocks block it.
- *Active scanning.* A pulse maps the rocks out to about 82 km and can be heard for a long way, even round rocks. Anyone who uses an active scanner can be located by one.
- *Passive listening* is always on. A pulse from the hunter rolls over the rocks in pink, and you hear it as it passes.
- *Cold and quiet*, you are a small ship among thousands of rocks.

| Your engine | You can see a ship like you from | The hunter sees you from |
|---|---|---|
| Off, or braking | 16 km | 16 to 20 km |
| Half trigger | 31 km | 39 km |
| 85% trigger | 51 km | 68 km |
| Full | 303 km | 447 km |

**Seeing the hunter.** It looks like nothing much until your scan identifies it. Then you see the ship for a few seconds, unless a rock is in front of it.

**The hunter** does not hide. It pulses as it searches, locks on as soon as it sees you, holds you in a targeting beam you can hear, and fires. It can have two torpedoes in the air. If you are behind a rock it may shoot the rock.

**Nukes** have momentum too. They swing round and burn like a ship, with a thruster slightly weaker than yours at full. About a second from impact they commit, and you hear the countdown. They also go off when they run out of fuel.

- Inside 4.5 km with nothing in between, you die.
- A shock front rolls outward, breaking rocks, throwing others and leaving them red hot.
- Splinters wear down your hull, which repairs slowly.
- The glowing haze blocks sensors, and its flash hides your engine for a few seconds. That is your way out.

## Getting started

You need Node 18 or later. The tests also need Python 3 with Playwright.

```sh
npm install
npm run build     # writes index.html
npm run serve     # http://localhost:8000
```

WebXR needs `https` or `localhost`. To try a local build on a headset, forward the port over USB with `adb reverse tcp:8000 tcp:8000` and open `http://localhost:8000` on the Quest.

## Project layout

```
index.html            Built game, served by GitHub Pages. Do not edit by hand
models.html           Built separate model inspector
src/
  main.js             Rendering, input, sound, scanning and the frame loop
  ship-art.js         Original batched ship geometry and pixel-art surface atlas
  asteroid-art.js     Shared original asteroid geometry/LOD and mineral shader
  model-viewer.js     Separate model and material inspector
  models.html         Inspector page template
  sim.js              Physics: ships, rocks, torpedoes, blasts, heat, line of sight, G
  enemy.js            The hunter: what it senses, decides and does
  page.html           Page shell that the build fills in
tools/
  build.mjs           Bundles src/ into index.html
  sim/                Simulated fights, run in Node with no graphics
tests/
  harness.py          Emulated Quest 3 in Chromium
  run.py              The headset tests
  art.mjs             Geometry, atlas, and baseline integrity checks
  models.py           Browser tests for all eleven assets and inspector controls
```

`sim.js` and `enemy.js` never touch the screen, so whole fights can run in Node. They are also the parts worth carrying over to another engine.

## How it works

**Units.** One unit is 250 m. The simulation runs 3.6 times faster than real time, so the constants in `sim.js` are in simulation seconds.

**The state** is one plain object, `w`: your ship `w.s`, the hunter `w.foe`, torpedoes `w.ts`, rocks `w.rocks`, moving rocks `w.loose`, splinters `w.shrap` and blast haze `w.clouds`. Each step queues events in `w.ev`, which `main.js` turns into sound, light and vibration.

**The asteroid field** is endless. Space is split into 6.5 km cells, and a hash decides whether each holds a rock, so the field is the same every time you pass. A rock always sits fully inside its own cell, which keeps line-of-sight checks cheap.

**Moving rocks.** A blast takes rocks out of the grid and into a capped list of moving bodies. They slow, come to rest, and freeze when far away.

**Drawing rocks.** Each shape is drawn in batches at several levels of detail. Inside visual range a rock shows the faces your ship has seen. Beyond it you get an outline. If the frame rate drops, detail goes first and then range.

**Torpedo guidance.** `meet()` in `sim.js` finds the one direction to burn in, held, that brings the torpedo to its target. The same sum covers closing in, overshooting and coming back.

**The hunter** moves between a few states in `decide()`: `listen`, `search`, `stalk`, `tail` (close in) and `relocate`. `track()` holds what it believes about you, which drifts once it loses sight of you.

**Sound** is synthesised with Web Audio. There are no audio files.

## Tuning

| What | Where |
|---|---|
| Thrust, sensor ranges, torpedo speed and fuse | `K` in `src/sim.js` |
| How heat turns into range | `seenFrom` in `src/sim.js` |
| Fireball, shock reach and speed | `FIRE`, `BLAST`, `FRONT` in `src/sim.js` |
| Haze size and how long it hides you | `DUST` in `src/sim.js` |
| G tolerance | `GEE` in `src/sim.js` |
| Limits on moving rocks and splinters | `LOOSE`, `SHRAP` in `src/sim.js` |
| Hunter senses, patience and salvo | `FOE` in `src/enemy.js` |
| Scan range, visual range, scan speed | `RANGE`, `EYE`, `FAST` in `src/main.js` |

`FOE.bold: true` is the current hunter, which never hides. Set it to `false` to bring back an earlier one that goes cold, uses cover and has to build a firing solution.

## Simulated fights

Simple autopilots fly against the real rules, which is how the balance was set. Compare results before and after a change. They are not a guide to how a person will do.

| Command | Answers |
|---|---|
| `npm run sim` | How long does each style of flying survive? |
| `npm run sim:nukes` | What are the odds against one torpedo? |
| `npm run sim:escape` | Can you slip away after a blast? |
| `npm run sim:lock` | How quickly does the hunter fire? |
| `npm run sim:physics` | Do repeated blasts stay stable? |
| `npm run sim:gforce` | How often does G affect your vision? |

Some take several minutes. You can try a setting without editing the source:

```sh
node tools/sim/nuke-odds.mjs '{"tac":1.2}' '{"tac":2}'
```

## Headset tests

```sh
pip install playwright && playwright install chromium
npm run build && npm test
python3 tests/run.py scan     # only tests with "scan" in the name
```

They load the built page in an emulated Quest 3, work the controllers and check what happens. Screenshots go to `tests/out/`. Rendering is in software, so they are slow and say nothing about real frame rates.

Opening the page with `#test` exposes its internals as `G_` in the console.
If using a system Chromium, set `CHROMIUM_EXECUTABLE` to its executable path.

## Publishing

GitHub Pages serves `index.html` from the `main` branch. Run `npm run build`, commit both generated HTML files along with the source, and push. The site updates in a minute or two.

## Known limits

- Frame rate on a real Quest has not been measured. Press Y to see it.
- Enemy behaviour is tuned against autopilots, not people.
- There is no goal yet beyond getting away, and only one hunter at a time.
- The view turns to follow you under thrust, which some people will find uncomfortable.

## Built with

[three.js](https://threejs.org) for rendering, [esbuild](https://esbuild.github.io) for bundling, [IWER](https://github.com/meta-quest/immersive-web-emulation-runtime) for headset emulation, and the [Share Tech Mono](https://fonts.google.com/specimen/Share+Tech+Mono) typeface.
