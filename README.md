# Silent Vector

**Two original operations** in a browser-based hard-science-fiction space-stealth game designed for standalone WebXR headsets and desktop browsers.

A small reconnaissance ship must cross a contested debris belt, recover intelligence from an isolated relay, then escape to an extraction corridor. Two autonomous patrol vessels investigate thermal emissions and active scans. Drift cold, use asteroid cover, and avoid prolonged exposure. Two disposable thermal decoys can break a pursuit long enough to manoeuvre away.

## Spacecraft

![Procedural spacecraft geometry preview](assets/ship-lineup.jpg)

All five designs are original, built from equipment-driven low-poly hulls rather than imported assets. The recon courier has stowed radiators and heat sink bays; the twin-drive patrol has outriggers, open trusses and radiator banks; the tall sentinel has vertical radiator stacks and a sensor tower; the relay has a parabolic dish and power arrays; the freighter uses eight removable cargo cassettes. The first mission uses the courier in the briefing, the patrol and sentinel as hunters, and the relay as the objective. Ash Ledger uses the freighter as its recovery objective and a relay as its optical transmission terminal. This image is an offline Blender geometry review, not a WebGL gameplay screenshot.

## Play

The repository root is a static site. Once GitHub Pages is enabled with **Deploy from a branch → main → / (root)**, it can be played at https://relu-ai.github.io/Openai-spacegame/.

Local desktop development:

```sh
python -m http.server 8000
```

Open http://localhost:8000. The page loads pinned Three.js 0.170.0 from jsDelivr; internet access to that CDN is required. WebXR requires a secure context (HTTPS or localhost) and an immersive-VR-capable browser. The game starts without package installation or build steps.

### Controls

| Action | Desktop | Quest / WebXR |
| --- | --- | --- |
| Thrust | W (S reverse) | Right trigger |
| Brake | Space | Left trigger |
| Strafe | A/D | Left stick X |
| Vertical translation | R/F | Left stick Y |
| Steer | Arrow keys / mouse drag | Right stick snap yaw |
| Active scan | E | Right A |
| Radiators | Q | Left X |
| Deploy thermal decoy | C | Right grip (squeeze) |
| Pause/resume | Escape | System overlay pauses; exiting VR returns to paused desktop flight |
| Restart | Fly again button | B or Y after mission |
| Look around | Mouse drag steers vessel | Headset view, independent of craft yaw |

In the flight controls menu, choose 30° or 45° VR snap turns and Performance (0.90 XR framebuffer scale) or Quality (1.0). Game controls remain seated-relative, with no artificial pitch/roll in VR. On returning from a hidden or blurred headset session, release triggers and sticks to re-arm movement. Controller haptics are optional and used only for meaningful alerts.

### Operations

Select the operation on the briefing screen, then start desktop flight or enter VR. Fly again replays the current operation; on desktop, Operations (or Pause → Abort to Operations) returns to selection. After a VR mission, B/Y replays the same operation; exit immersive VR to choose another.

**01 / Black Ice — intercept and extract**

1. Follow the pale objective marker to the relay. Get within 110 m and below 22 m/s to receive nine seconds of intelligence.
2. The objective moves to the extraction point automatically when the transfer completes.
3. Approach within 100 m of extraction below 28 m/s. Watch your signature and hull. A collision or sustained enemy lock can destroy the ship.
4. If a rock interrupts the direct approach, strafe or climb above it. A short burn followed by coasting is often safer than full thrust. Radiators release heat faster but increase immediate signature; the active scan reveals contacts while advertising your last position.
5. The cockpit tactical scope is relative to craft heading: orange edge arcs are fresh passive bearings (range unknown); orange diamonds are measured active fixes; hollow diamonds and expanding circles indicate old or uncertain fixes. Pale amber is the mission objective, blue marks own decoys and drift vector, dim circles indicate nearby rocks. Objective range/vertical offset and braking distance are shown. For VR, steer the craft independently of headset look.
6. Deploy a thermal decoy only when it buys enough time to drift or manoeuvre away. There are two per flight, with a four-second cooldown. They drift away from your ship, radiate for up to 19 seconds and can absorb a hostile shot; the patrol can reacquire you if you stay close.

**02 / Ash Ledger — recover, transmit, extract**

1. Approach the silent freighter within 125 m at less than 18 m/s. Hold for eight seconds to recover the manifest.
2. Follow the new green objective marker to the optical terminal. Within 145 m, slow below 16 m/s, maintain signature at or below 30%, and keep a direct optical path. Let the ship cool and drift; radiators, braking and active scans can push signature above the limit.
3. The optical link needs eight uninterrupted seconds. Excess speed, high signature, range or asteroid occlusion drops the link and resets its progress (the recovered ledger is retained). The cockpit and desktop indicate the reason.
4. Reach within 100 m of extraction at less than 28 m/s after transmission. Extraction before the link completes is not possible.

Both operations show the active objective, required speed/range, progress, and an inertial drift collision forecast. A warning predicts the first rock impact within 12 seconds at current velocity, separate from the hostile-contact alert. It assumes no further manoeuvres; use the brake or strafe to change course. Desktop debrief shows hull, peak signature, tracked time, active scans, decoys and collisions/hostile hits; the VR panel reports the result, remaining hull and elapsed time.

## Stealth model

- **Passive:** receives heat emissions through clear line of sight; samples a slightly noisy bearing/elevation only, fading after 1.45 seconds without reception.
- **Active:** an expanding 720 m scan travels over 1.8 seconds. A clear return gives a measured position snapshot; rock cover blocks the echo. Old fixes remain at the recorded location, become hollow and gain uncertainty, then vanish after 12 seconds. The scan advertises a noisy source position to patrol receivers (weaker range through debris) and raises your heat.
- **Hunters:** periodically sample candidate sources, favour sustained strong returns, build confidence, investigate and track, then search around a bounded prediction of the last measurement when a contact is lost. They cannot directly follow your hidden position or fire through rock cover. A decoy is another thermal source, not a guaranteed invisibility button.
- **Cover:** the scope estimates masking only against known contact directions; no received contact means cover is unknown, not guaranteed. Threat warnings indicate targeting risk.

## Architecture

- `src/sim.mjs` — fixed-step deterministic flight, heat, collision/mission states and telemetry. No DOM or renderer dependency.
- `src/missions.mjs` — authored scenario catalogue, seeded debris, objective rules and stage-specific briefings.
- `src/math.mjs` — common vector math and sphere occlusion.
- `src/sensors.mjs` — passive bearings, finite-range active echoes, aging observations and contact-based masking estimates.
- `src/hunters.mjs` — patrol, investigation, search, tracking, thermal decoys and collision-aware steering.
- `src/blueprints.mjs` — independent, testable original spacecraft layouts and faceted hull geometry.
- `src/models.mjs` — Three.js geometry baking, ship templates, cockpit display/bezel and physical system strip.
- `src/scene.mjs` — procedural environment, instanced asteroids and pooled/reused mission models.
- `src/controls.mjs` — deterministic Quest/WebXR control mapping, snap turns and neutral re-arming.
- `src/main.mjs` — Three.js scene, WebXR sessions and control mapping, desktop UI, canvas-texture cockpit instruments and loop.
- `src/audio.mjs` — synthesised ship and event feedback using Web Audio, including HRTF spatial cue synthesis where supported, with stereo fallback and headset orientation.
- `tests/*.test.mjs` — Node's native test runner for simulation, stealth, XR controls and blueprint geometry.
- `tests/browser_smoke.py` — optional browser interaction smoke test.

## Tests and status

```sh
node --test tests/*.test.mjs
```

38 tests pass: physics, both complete missions, tactical sensing/hunter/decoy behaviour, original blueprint geometry, XR controls, simultaneous failure/extraction precedence, debrief counters and 3D drift forecasting. The conservative scripted pilot (normal flight inputs, real collisions and hunter AI) completes Ash Ledger on five field seeds in ~88.2 s with 100% hull; it also completes the original Black Ice. These are simulation results, not human or headset playtests. All JavaScript modules pass syntax checks. The five ship layouts were also rendered and visually reviewed offline with Blender.

The local Playwright browser smoke test could not start because Chromium's executable was missing; rendering and real Quest performance therefore remain unverified. Run the smoke test on a system with Chromium/Playwright installed (and the local server running):

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
```

## Rendering and performance

The detailed spacecraft templates bake 48–101 component parts into 9–12 material groups per craft (plus a dynamic exhaust plume group where applicable). Mesh buffers are reused across mission restarts. Asteroids are rendered in five instanced batches rather than 52 separate meshes. The cockpit uses a tilted instrument panel, physical annunciator LEDs, stable seat-relative structures and internal system sounds. These are implemented optimisations, not measured Quest frame-rate claims.

Optional offline geometry review (does not require WebGL):

```sh
node tools/export-blueprints.mjs > /tmp/silent-vector-ships.json
blender -b -t 4 -P tools/render-blueprints.py -- /tmp/silent-vector-ships.json /tmp/silent-vector-previews
python tools/compose-lineup.py /tmp/silent-vector-previews assets/ship-lineup.jpg
```

## Known limitations / next passes

- GitHub Pages publishing status is not yet verified; Pages may need enabling in repository settings.
- Test immersive WebXR controller mapping and comfort on a real Quest. Desktop browser launch also still needs verification.
- Hunter navigation, emission ranges, pulse propagation and weapons are stylised gameplay abstractions; expand balance and combat feedback after real playtests.
- Both authored operations are simulation-tested; human difficulty tuning, VR selection within the headset and additional mission variety remain future work. HRTF audio is implemented but needs real headset listening tests.
- All geometry and procedural art are original. No external game or television assets are used.
