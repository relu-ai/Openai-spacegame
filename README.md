# Silent Vector

**Operation 01: Black Ice** — an original browser-based hard-science-fiction space-stealth game designed for standalone WebXR headsets and desktop browsers.

A small reconnaissance ship must cross a contested debris belt, recover intelligence from an isolated relay, then escape to an extraction corridor. Two autonomous patrol vessels investigate thermal emissions and active scans. Drift cold, use asteroid cover, and avoid prolonged exposure.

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
| Pause/resume | Escape | Exit VR via system menu |
| Restart | Fly again button | B or Y after mission |
| Look around | Mouse drag steers vessel | Headset view, independent of craft yaw |

### Mission

1. Follow the pale objective marker to the relay. Get within 110 m and below 22 m/s to receive nine seconds of intelligence.
2. The objective moves to the extraction point automatically when the transfer completes.
3. Approach within 100 m of extraction below 28 m/s. Watch your signature and hull. A collision or sustained enemy lock can destroy the ship.
4. If a rock interrupts the direct approach, strafe or climb above it. A short burn followed by coasting is often safer than full thrust. Radiators release heat faster but increase immediate signature; the active scan reveals contacts while advertising your last position.
5. The cockpit tactical scope is relative to craft heading; diamonds indicate objective/contact and dim circles indicate nearby rocks. The numerical mission distance is always available. For VR, steer the craft independently of headset look.

## Architecture

- `src/sim.mjs` — fixed-step deterministic physics, heat and emissions, sphere occlusion, patrol state machines, mission states and telemetry. No DOM or renderer dependency.
- `src/models.mjs` — original procedural industrial spacecraft, relay and cockpit geometry.
- `src/main.mjs` — Three.js scene, WebXR sessions and control mapping, desktop UI, canvas-texture cockpit instruments and loop.
- `src/audio.mjs` — synthesised ship and event feedback using Web Audio.
- `tests/sim.test.mjs` — Node's native test runner.
- `tests/browser_smoke.py` — optional browser interaction smoke test.

## Tests and status

```sh
node --test tests/sim.test.mjs
```

The initial mission simulation has 10 passing tests covering deterministic generation, inertia, braking, heat, radiators, masking, investigation, reconnaissance, extraction, damage and an entire successful full-world tactical flight. All JavaScript modules pass syntax checks.

The local Playwright browser smoke test could not start in the development environment because Chromium's executable was missing; rendering and real Quest performance therefore remain unverified. Run the smoke test on a system with Chromium/Playwright installed (and the local server running):

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/browser_smoke.py
```

## Known limitations / next passes

- GitHub Pages publishing status is not yet verified; Pages may need enabling in repository settings.
- Test immersive WebXR controller mapping and comfort on a real Quest. Desktop browser launch also still needs verification.
- Initial hunter tuning and pathfinding are intentionally lightweight; expand confidence models, obstacle avoidance and counterplay.
- The first mission is one authored operational scenario. Improve objective variety, contact classification, cockpit readability, effects and audio spatialisation.
- All geometry and procedural art are original. No external game or television assets are used.

