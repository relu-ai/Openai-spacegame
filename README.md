# Silent Vector

**Two original operations and a non-hostile training flight** in a browser-based hard-science-fiction space-stealth game designed for standalone WebXR headsets and desktop browsers.

A small reconnaissance ship must cross a contested debris belt, recover intelligence from an isolated relay, then escape to an extraction corridor. Two autonomous patrol vessels investigate thermal emissions and active scans. Drift cold, use asteroid cover, and avoid prolonged exposure. Two disposable thermal decoys can break a pursuit long enough to manoeuvre away.

## Spacecraft

![Procedural spacecraft geometry preview](assets/ship-lineup.jpg)

All five designs are original, built from equipment-driven low-poly hulls rather than imported assets. The recon courier has stowed radiators and heat sink bays; the twin-drive patrol has outriggers, open trusses and radiator banks; the tall sentinel has vertical radiator stacks and a sensor tower; the relay has a parabolic dish and power arrays; the freighter uses eight removable cargo cassettes. The first mission uses the courier in the briefing, the patrol and sentinel as hunters, and the relay as the objective. Ash Ledger uses the freighter as its recovery objective and a relay as its optical transmission terminal. This image is an offline Blender geometry review, not a WebGL gameplay screenshot.

## Play

The repository root is a static site at https://relu-ai.github.io/Openai-spacegame/. **Current verified release: https://relu-ai.github.io/Openai-spacegame/?v=0.6.1** (the version query avoids an older cached entry page). The Pages entry returned HTTP 200 in cloud Chrome on 17 December 2026. The browser also loaded Three.js, but its WebGL context was disabled (reported GL_VENDOR/GL_RENDERER Disabled). The release uses conventional .js paths, a diagnostic loader, and a GPU-independent tactical desktop fallback. The HTML publication and automatic tactical fallback are verified in the versioned release. Immersive rendering is not yet verified. If Pages ever needs re-enabling, choose **Deploy from a branch → main → / (root)** in the repository Pages settings.

Local desktop development:

```sh
python -m http.server 8000
```

Open http://localhost:8000. The page loads pinned Three.js 0.170.0 from jsDelivr, falling back to unpkg if downloading fails or times out. Internet access to at least one mirror is required for 3D; each attempt has a 15-second timeout. If the download or WebGL context fails, a Canvas 2D tactical sensor display uses the same simulation and desktop controls. You can explicitly select it by appending `?mode=tactical` to the game URL; it is not immersive VR. WebXR requires a secure context (HTTPS or localhost) and an immersive-VR-capable browser. The game starts without package installation or build steps.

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
| Pause/resume | Escape | B or Y to pause; B to resume |
| Restart | Fly again button | B after mission |
| Select operations | Operation selector / Abort to Operations | Y to cycle on briefing; Y to return to operations from pause/result |
| Recenter seat | — | Left grip (look straight ahead before pressing) |
| Look around | Mouse drag steers vessel | Headset view, independent of craft yaw |

In the flight controls menu, choose 30° or 45° VR snap turns and Performance (0.90 XR framebuffer scale) or Quality (1.0). Game controls remain seated-relative, with no artificial pitch/roll in VR. The initial headset pose sets the seat tracking origin; look straight ahead and press left grip to realign it at any time. Two tracked controllers are required to launch or resume headset flight. A missing controller pauses an active flight; reconnect and release held inputs before resuming. On returning from a hidden or blurred headset session, release triggers and sticks to re-arm movement. Controller haptics are optional and used only for meaningful alerts.

### Operations

**New pilot?** Choose 00 / Drift Check before your first hostile sortie. This calibration flight uses the same inertial physics, sensors, radiators, link requirements and collision rules, but no hostile patrols and fewer rocks. Approach the calibration beacon below 12 m/s within 85 m, then practise a five-second low-signature optical link (within 100 m, below 12 m/s, signature at most 30%) and extract below 16 m/s. Use short burns, coast and brake; the flight prompt adapts to approach speed. The ship is not invulnerable, but there is no hostile fire.

Select the operation on the briefing screen, then start desktop flight or enter VR. Fly again replays the current operation; on desktop, Operations (or Pause → Abort to Operations) returns to selection. Inside VR the cockpit briefing is interactive: Y cycles operations and B launches. During flight B or Y pauses, B resumes, and Y aborts to the operation selector. At the debrief B replays and Y returns to the selector without leaving VR. Exiting VR during an active mission returns to paused desktop flight.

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

All three flights show the active objective, required speed/range, progress, and an inertial drift collision forecast. A warning predicts the first rock impact within 12 seconds at current velocity, separate from the hostile-contact alert. It assumes no further manoeuvres; use the brake or strafe to change course. Desktop debrief shows hull, peak signature, tracked time, active scans, decoys and collisions/hostile hits; the VR debrief shows the same flight statistics, with replay and operations actions. The canopy-mounted flight director shows left/right heading, vertical offset, range and signed closing speed, and highlights collision and late-braking warnings.

## Stealth model

- **Passive:** receives heat emissions through clear line of sight; samples a slightly noisy bearing/elevation only, fading after 1.45 seconds without reception.
- **Active:** an expanding 720 m scan travels over 1.8 seconds. A clear return gives a measured position snapshot; rock cover blocks the echo. Old fixes remain at the recorded location, become hollow and gain uncertainty, then vanish after 12 seconds. The scan advertises a noisy source position to patrol receivers (weaker range through debris) and raises your heat.
- **Hunters:** periodically sample candidate sources, favour sustained strong returns, build confidence, investigate and track, then search around a bounded prediction of the last measurement when a contact is lost. They cannot directly follow your hidden position or fire through rock cover. A decoy is another thermal source, not a guaranteed invisibility button.
- **Cover:** the scope estimates masking only against known contact directions; no received contact means cover is unknown, not guaranteed. Threat warnings indicate targeting risk.

## Architecture

- `src/sim.js` — fixed-step deterministic flight, heat, collision/mission states and telemetry. No DOM or renderer dependency.
- `src/missions.js` — authored scenario catalogue, seeded debris, objective rules and stage-specific briefings.
- `src/math.js` — common vector math and sphere occlusion.
- `src/sensors.js` — passive bearings, finite-range active echoes, aging observations and contact-based masking estimates.
- `src/hunters.js` — patrol, investigation, search, tracking, thermal decoys and collision-aware steering.
- `src/blueprints.js` — independent, testable original spacecraft layouts and faceted hull geometry.
- `src/models.js` — Three.js geometry baking, ship templates, cockpit display/bezel and physical system strip.
- `src/scene.js` — procedural environment, instanced asteroids and pooled/reused mission models.
- `src/controls.js` — deterministic Quest/WebXR control mapping, snap turns and neutral re-arming.
- `src/flight-deck.js` — renderer-independent seated calibration, headset menu commands and navigation readouts.
- `src/launch.js` and `src/engine.js` — classic-script bootstrap, ES module error reporting, pinned Three.js loading with fallback and timeout.
- `src/tactical.js` — Canvas 2D desktop fallback using the same mission simulation and sensor-limited contact display.
- `src/main.js` — Three.js scene, WebXR sessions and control mapping, desktop UI, canvas-texture cockpit instruments and loop.
- `src/audio.js` — synthesised ship and event feedback using Web Audio, including HRTF spatial cue synthesis where supported, with stereo fallback and headset orientation.
- `tests/*.test.mjs` — Node's native test runner for simulation, stealth, XR controls and blueprint geometry.
- `tests/browser_smoke.py` — optional browser interaction smoke test.

## Tests and status

```sh
node --test tests/*.test.mjs
```

58 tests pass: physics, both complete missions and the training flight, startup mirror fallback and timeout, 2D tactical scope geometry and a simulated DOM/canvas lifecycle (start, keyboard, pause, mission selection and debrief), tactical sensing/hunter/decoy behaviour, original blueprint geometry, XR controls, simultaneous failure/extraction precedence, debrief counters and 3D drift forecasting. The conservative scripted pilot (normal flight inputs, real collisions and hunter AI) completes Ash Ledger on five field seeds in ~88.2 s with 100% hull; it also completes the original Black Ice. An additional pilot test drives both missions via the real XRControls gamepad mapping (30° snap yaw, analog triggers/strafe/vertical, no artificial pitch): Black Ice completes in 73.8 s at 93.7% hull; Ash Ledger in 87.2 s at 100% hull. Drift Check also completes via the same simulated gamepad mapping. Static host tests check every local module import and runtime DOM ID; a local HTTP server returned 200 for the entry, stylesheet, fleet preview and all runtime modules (18 files in total plus the two versioned launch URLs), with JavaScript MIME types for every module. These are simulation and static-host-contract results, not human or headset playtests. All JavaScript modules pass syntax checks. The five ship layouts were also rendered and visually reviewed offline with Blender.

The local Playwright browser smoke test could not start because Chromium's executable was missing. Cloud Chrome loaded the public versioned release and automatically entered tactical mode because WebGL was disabled. A live interaction smoke check also explicitly selected Drift Check, launched, applied thrust, toggled radiators, activated scan, spent a decoy, paused and resumed; the visible HUD and canvas updated. A full browser sortie and 3D rendering/real Quest performance remain unverified. The 58 local automated tests include simulated full flights, not physical headset tests. Run the smoke test on a system with Chromium/Playwright installed (and the local server running):

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
```

## Rendering and performance

The detailed spacecraft templates bake 48–101 component parts into 9–12 material groups per craft (plus a dynamic exhaust plume group where applicable). Mesh buffers are reused across mission restarts. Asteroids are rendered in five instanced batches rather than 52 separate meshes. The cockpit uses a tilted instrument panel, physical annunciator LEDs, a canopy flight director, seated recentering, headset menus and internal system sounds. These are implemented optimisations, not measured Quest frame-rate claims.

Optional offline geometry review (does not require WebGL):

```sh
node tools/export-blueprints.mjs > /tmp/silent-vector-ships.json
blender -b -t 4 -P tools/render-blueprints.py -- /tmp/silent-vector-ships.json /tmp/silent-vector-previews
python tools/compose-lineup.py /tmp/silent-vector-previews assets/ship-lineup.jpg
```

## Known limitations / next passes

- GitHub Pages HTML and the tactical fallback are live and verified at the versioned URL. Cloud Chrome could not create a WebGL context. Real Three.js rendering and headset performance still need device testing.
- Test immersive WebXR controller mapping and comfort on a real Quest. Desktop browser launch also still needs verification.
- Hunter navigation, emission ranges, pulse propagation and weapons are stylised gameplay abstractions; expand balance and combat feedback after real playtests.
- Both authored operations and the safe calibration range are simulation-tested; human difficulty tuning, real headset verification and additional mission variety remain future work. HRTF audio is implemented but needs real headset listening tests.
- All geometry and procedural art are original. No external game or television assets are used.
