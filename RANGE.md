# Soundings · Single-ship tactical simulation

[Play the range](https://relu-ai.github.io/Openai-spacegame/) in the Quest browser. Select Enter VR. Use both controllers. The first three drills isolate systems. **Breakwater** combines them. All four are immediately selectable. Units on the tactical plot are kilometres and seconds. The chart is fixed horizontally in headset space. On a monitor it has a fixed elevated viewpoint. Ships occupy world space and scale with the view. Labels and selection brackets remain readable at long range.

## Start here

Choose **Crossfire → Fly**. Point at T01 and squeeze the trigger. Wait for a track, then select it again or use **T01 parts**. Select the radar at the bow, resume and press **Fire**. The debrief offers replay and retry. Choose **My ship** or select your own vessel to inspect Kilo.

| Control | Quest | Desktop |
|---|---|---|
| Pan | Drag with one grip or move the right stick | Drag |
| Zoom | Spread both grips or use the left stick | Wheel over chart |
| Centre / cancel | B or Y | R to centre, Escape to cancel |
| Commands | A or X | Space or right click |
| Select | Point and trigger | Click |
| Set course | Move, click a point, lift, trigger again | Move, click, move vertically, click again |
| Clock | Point at minus, pause or plus | Click the same controls |

The cyan markers are quick destinations. **Add stop** queues up to four additional stops. A red projected route warns of terrain. White dots on a route mark travel intervals of about ten seconds. The closest pass estimate assumes constant contact velocity. Choosing Follow in a target inspection sets the chart centre to that track. B returns to Kilo. Menus and plotting pause time.

## Four exercises

- **Crossfire** tests gunnery. The radar, gun mount, communications, cooling, drive and reactor share a coordinate layout with the ship model. Select a callout or the physical part on the reconstruction. A shot aimed at a hidden part can strike the intervening structure. The selected point is held until the track quality clears 48%. Last-hit figures are referee reports. Unverified parts have no health reading.
- **Blind Side** tests route planning against jamming. Select the surveyed contact, open Arms and use Via point with the high beacon. Alternatively move to a new viewing angle, pulse and fire the gun.
- **Return Fire** tests defensive orientation. Try Guard before launch, then manoeuvre to keep the threat away from the rear blind cone. A decoy can attract an approaching seeker. The first attacker can fire after 64 simulated seconds with a usable track.
- **Breakwater** combines two escorts and a jammer. T01 has its own defensive gun. T03 sits behind cover. Direct fire, split missile approaches, cooling and a single repair team compete for your attention.

## Clock and orders

Controls offer 1×, 4×, 12× and 36×. A hostile launch returns the game to 1×. Kinematics use km and internal integration units, each lasting eight simulated seconds. The 60 integration steps in each internal unit are independent of render rate. Examples include 160 m/s cruise, a 1,500 m/s muzzle velocity relative to Kilo and a guided round cruising at about 269 m/s. Displayed times include this conversion. In a stationary Return Fire run, launch occurred at 67 s and impact at 110 s. Terrain, evasion and damage can change both.

- **Arms** includes rail, missiles, pair, seeker selection, one or two bends and dropping a lock. Active, Link and Heat weight different observations. A round that loses guidance continues on its estimate. Another contact can capture the seeker.
- **Defence** includes Guard, decoys, passive sensing, jamming, cooling and a radar pulse. Guard needs time to deploy and traverse. Each pellet is simulated. Two hits destroy a guided threat. It cannot stop a railgun slug.
- **My ship** shows a selectable hull, subsystem condition, fire, heat, reserve power and available change of velocity. Pick a damaged component and press Repair. A team can suppress a fire in 24 s or restore one section in 48 s. Armour and hull damage persist.
- **Navigation** includes heading hold, drift, braking, waypoints and overview. The main drive turns with the hull. Lateral jets are weaker.
- **Review** shows sampled plot history, up to 24 simulated minutes. Your score rewards hits, interceptions and surviving stores, with a time deduction. Best scores are stored locally.

## Implementation and test map

| Module | Responsibility |
|---|---|
| hull.mjs and yard.mjs | Shared component positions, local collision geometry and batched ship models |
| dynamics.mjs | Relative-motion intercept and swept collision, rate-limited attitude with angular acceleration, finite thrust and delta-v, shared route preview |
| contacts.mjs | Independent position/velocity estimates, propagated covariance and noisy measurements, aspect and range, occlusion, link sharing |
| ordnance.mjs | Missile phase and motor integration, seeker selection, data link, countermeasures, defensive scheduling and individual projectile intersections |
| systems.mjs | Six armour faces, module health, incidence, penetration, damage control, power and thermal state |
| doctrine.mjs | Hostile search, flanking, closing, separation, evasion, withdrawal, resupply-free finite magazines and repairs |
| sim.mjs | Fixed 60 Hz engagement, interactions, fire orders, scoring, objectives |
| analysis.mjs | Bounded review recorder and predicted closest approach |
| deck.mjs | WebXR presentation, commands, planning controls, playback and audio |

The game is distributed as native JS modules through index.html. It uses Three.js 0.170.0 from jsDelivr. Older build scripts in the repository predate Soundings and do not produce this game. No bundler is required. From a clean checkout, with Node 22+ and Python installed, run the following locally.

```sh
npm install --no-save --package-lock=false three@0.170.0 iwer@2.9.2
node verify.mjs
node campaign.mjs
node layout-tests.mjs
node trial.mjs
python3 -m pip install playwright
python3 -m playwright install chromium
python3 -m http.server 8893
```

Run `python3 quest.py` in a second terminal. CHROMIUM can override the executable. The controller suite uses an emulated Quest 3 and read-only scene coordinates to point. It exercises the UI. The Node tests issue simulation commands directly. The desktop test host uses localhost. A physical headset needs HTTPS.

## Scope and assumptions

This is a local single-ship tactical sandbox. It has no campaign economy, orbital transfer, planetary gravity, multiplayer or crew simulation. The handling and engagement distances are tuned for short sessions. Inertial translation uses assisted attitude control and finite acceleration. Range safety stops a ship that would enter a terrain proxy. Ships can pass through each other. Target locations are pre-surveyed in each drill. Enemy pilots have separate estimates, while threat warning and the exercise referee reveal inbound ordnance and impact outcomes. Armour is directional. Kinetic shots test six module volumes and an ellipsoid in ship coordinates. Missiles retain a spherical proximity fuse. Individual visual panels are cosmetic. Electronic warfare and thermal channels use normalised game values. The review is sampled plot history, not a branchable save. Hardware comfort and headset performance must be evaluated on a real device.

## Design reading

- [Movement](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Movement), [Radar](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Radar), [Electronic warfare](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Electronic_Warfare)
- [Missiles](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Missiles), [Missile defence](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Missile_Defense)
- [Component damage](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Component_Damage), [Damage control](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Damage_Control)
- [VR UI design guide](https://medium.com/@reclowill/vr-ui-design-guide-52c5a6510386)
