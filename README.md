# Silent Vector

**Operation 01: Black Ice** — an original browser-based hard-science-fiction space-stealth game designed for standalone WebXR headsets and desktop browsers.

A small reconnaissance ship must cross a contested debris belt, recover intelligence from an isolated relay, then escape to an extraction corridor. Two autonomous patrol vessels investigate thermal emissions and active scans. Drift cold, use asteroid cover, and avoid prolonged exposure. Two disposable thermal decoys can break a pursuit long enough to manoeuvre away.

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
| Pause/resume | Escape | Exit VR via system menu |
| Restart | Fly again button | B or Y after mission |
| Look around | Mouse drag steers vessel | Headset view, independent of craft yaw |

### Mission

1. Follow the pale objective marker to the relay. Get within 110 m and below 22 m/s to receive nine seconds of intelligence.
2. The objective moves to the extraction point automatically when the transfer completes.
3. Approach within 100 m of extraction below 28 m/s. Watch your signature and hull. A collision or sustained enemy lock can destroy the ship.
4. If a rock interrupts the direct approach, strafe or climb above it. A short burn followed by coasting is often safer than full thrust. Radiators release heat faster but increase immediate signature; the active scan reveals contacts while advertising your last position.
5. The cockpit tactical scope is relative to craft heading: orange edge arcs are fresh passive bearings (range unknown); orange diamonds are measured active fixes; hollow diamonds and expanding circles indicate old or uncertain fixes. Pale amber is the mission objective, blue marks own decoys and drift vector, dim circles indicate nearby rocks. Objective range/vertical offset and braking distance are shown. For VR, steer the craft independently of headset look.
6. Deploy a thermal decoy only when it buys enough time to drift or manoeuvre away. There are two per flight, with a four-second cooldown. They drift away from your ship, radiate for up to 19 seconds and can absorb a hostile shot; the patrol can reacquire you if you stay close.

## Stealth model

- **Passive:** receives heat emissions through clear line of sight; samples a slightly noisy bearing/elevation only, fading after 1.45 seconds without reception.
- **Active:** an expanding 720 m scan travels over 1.8 seconds. A clear return gives a measured position snapshot; rock cover blocks the echo. Old fixes remain at the recorded location, become hollow and gain uncertainty, then vanish after 12 seconds. The scan advertises a noisy source position to patrol receivers (weaker range through debris) and raises your heat.
- **Hunters:** periodically sample candidate sources, favour sustained strong returns, build confidence, investigate and track, then search around a bounded prediction of the last measurement when a contact is lost. They cannot directly follow your hidden position or fire through rock cover. A decoy is another thermal source, not a guaranteed invisibility button.
- **Cover:** the scope estimates masking only against known contact directions; no received contact means cover is unknown, not guaranteed. Threat warnings indicate targeting risk.

## Architecture

- `src/sim.mjs` — fixed-step deterministic flight, heat, collision/mission states and telemetry. No DOM or renderer dependency.
- `src/math.mjs` — common vector math and sphere occlusion.
- `src/sensors.mjs` — passive bearings, finite-range active echoes, aging observations and contact-based masking estimates.
- `src/hunters.mjs` — patrol, investigation, search, tracking, thermal decoys and collision-aware steering.
- `src/models.mjs` — original procedural industrial spacecraft, relay and cockpit geometry.
- `src/main.mjs` — Three.js scene, WebXR sessions and control mapping, desktop UI, canvas-texture cockpit instruments and loop.
- `src/audio.mjs` — synthesised ship and event feedback using Web Audio, including directionally panned sensor signals.
- `tests/sim.test.mjs` and `tests/stealth.test.mjs` — Node's native test runner.
- `tests/browser_smoke.py` — optional browser interaction smoke test.

## Tests and status

```sh
node --test tests/*.test.mjs
```

19 simulation tests pass: initial mission physics and complete flight plus bearing-only passive sensing, finite-wave active fixes, occlusion, stale-contact expiry, non-omniscient search, decoy distraction/impact, hunter collision avoidance and stopping distance. All JavaScript modules pass syntax checks.

The local Playwright browser smoke test could not start during the first development pass because Chromium's executable was missing; rendering and real Quest performance therefore remain unverified. Run the smoke test on a system with Chromium/Playwright installed (and the local server running):

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
```

## Known limitations / next passes

- GitHub Pages publishing status is not yet verified; Pages may need enabling in repository settings.
- Test immersive WebXR controller mapping and comfort on a real Quest. Desktop browser launch also still needs verification.
- Hunter navigation, emission ranges, pulse propagation and weapons are stylised gameplay abstractions; expand balance and combat feedback after real playtests.
- The first mission is one authored operational scenario. Improve objective variety, cockpit readability, industrial ship silhouettes, effect polish and VR performance. Directional sensor audio uses stereo panning; true positional audio is still outstanding.
- All geometry and procedural art are original. No external game or television assets are used.
