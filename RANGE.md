# Soundings · Single-ship tactical simulation

[Play the range](https://relu-ai.github.io/Openai-spacegame/) in the Quest browser. Select Enter VR. Use both controllers. The first three drills isolate systems. **Breakwater** combines them. All four are immediately selectable. Units on the tactical plot are kilometres and seconds. The hull models, projectile markers and pointing targets are enlarged for visibility.

## Training plan

| Sortie | Task | What to watch |
|---|---|---|
| Crossfire | Select the moving T01, wait for a cyan solution and fire twice. | The small diamond leads the moving target. The uncertainty ring tightens as the selected radar samples more frequently. |
| Blind Side | Defeat a stationary jammer screened by a rock. | Select the surveyed marker. Try Via point and pick HIGH. On a second run, move to HIGH, pulse and attack by gun. |
| Return Fire | Survive two independent launchers. | Open Orders and deploy Guard. Keep the threat out of your rear blind cone. Try a decoy as a missile closes. The first enemy is eligible to launch at eight seconds if it has a useful track. |
| Breakwater | Destroy two escorts and a jamming relay. Stay alive until incoming fire is clear. | T01 has its own defensive gun. T03 sits behind cover. A pair can exhaust a belt but may cost both missiles. Use terrain, recover damaged systems and save ammunition for the last engagement. |

At the end choose **Review** to scrub through the last three minutes or **Retry** to replay. Review is also available from Log. Your score rewards hits, interceptions, remaining stores and surviving hull, with a time deduction. Best scores are local to this browser.

## Inputs

| Action | Headset | Desktop |
|---|---|---|
| Orders and tactical pause | A or X, or trigger on Kilo / lower strip | Right click or Space |
| Cancel or restore view | B or Y | Escape or R |
| Orbit | Grip both and rotate, or use right stick | Drag |
| Scale | Separate or bring grips together, or use left stick | Wheel |
| Designate | Trigger on contact | Click contact |
| Fire at selected track | Trigger on selected track or empty space | Click track or empty space |
| Quick movement | Trigger on HIGH or LOW | Click a cyan diamond |

**Movement.** Move replaces the route. Add leg queues up to four additional stops. Aim at the reference plane and click, lift or lower the controller and click again to commit. Left stick trims altitude. On desktop use pointer motion or wheel. A beacon pick commits immediately. Red warns of interference by terrain. The planning strip estimates the closest pass to a linearly extrapolated contact. It cannot predict a future evasive burn.

Face track keeps the nose turning towards the selected estimate as the ship translates. Free nose returns attitude authority to the helm. Coast preserves momentum. All stop asks the computer to brake with remaining thrust. The Rate control alternates between 1× and 3×. A hostile launch requests normal time. Planning freezes the whole engagement.

**Fire control.** Select tracks from the chart or the numbered buttons. A ship can concentrate on one contact at a time. Search, thermal, survey, lock, memory and jamming states have different implications for firing. Unknowns retain their exercise survey positions. A quality above 48% enables component aim offsets. The projection assumes the estimated aspect, so a far-side section can be screened by the near side. Face track resolves most masked firing arcs. Pulse raises radar power for five seconds with a thirteen-second cooldown.

**Missiles.** Missile fires direct, Pair schedules a second launch 0.48 seconds later, Via point accepts one bend, and 2 points accepts two in order. Check each leg for terrain clearance. Curved flight can still clip a rock. A waypoint is passed within 580 m. Active uses the onboard seeker. Link prefers the parent track while the data path is valid and falls back to acquisition. Heat weights thrust and heat. An active seeker can capture a different target after passing the last waypoint. Inertial memory continues between observations. The number beside the flight stage shows the remaining game motor budget.

**Defence.** Guard takes one second to deploy. A bright arc shows its working sector. The mount slews, fires limited bursts, accumulates heat and needs two pellet hits to destroy a guided threat. Watch the cycling and blind-sector messages. Guard cannot stop a kinetic slug. Decoys separate from your ship and live for four seconds. Timing and seeker geometry matter.

**Systems.** Silent suspends regular active search and generator recharge. Close or hot objects can still be tracked passively. Pulse overrides silence for one sweep. Jam adds noise to hostile observations and affects distant seekers, drawing power and creating heat. Cool accelerates heat rejection at a cost in thrust and power. A depleted battery or overheat derates the drive. Repair automatically chooses a job, prioritising fire. Select a specific component in Systems to assign the single team. Fire suppression takes three seconds, section repair six. Repairs do not restore lost hull or armour.

## Implementation and test map

| Module | Responsibility |
|---|---|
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
node trial.mjs
python3 -m pip install playwright
python3 -m playwright install chromium
python3 -m http.server 8893
```

Run `python3 quest.py` in a second terminal. CHROMIUM can override the executable. The controller suite uses an emulated Quest 3 and read-only scene coordinates to point. It exercises the UI. The Node tests issue simulation commands directly. The desktop test host uses localhost. A physical headset needs HTTPS.

## Scope and assumptions

This is a local single-ship tactical sandbox. It has no campaign economy, orbital transfer, planetary gravity, multiplayer or crew simulation. The handling and engagement distances are tuned for short sessions. Inertial translation uses assisted attitude control and finite acceleration. Range safety stops a ship that would enter a terrain proxy. Ships can pass through each other. Target locations are pre-surveyed in each drill. Enemy pilots have separate estimates, while threat warning and the exercise referee reveal inbound ordnance and impact outcomes. Armour is directional with a spherical envelope, not a mesh penetration solver. Electronic warfare and thermal channels use normalised game values. The review is sampled plot history, not a branchable save. Hardware comfort and headset performance must be evaluated on a real device.

## Design reading

- [Movement](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Movement), [Radar](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Radar), [Electronic warfare](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Electronic_Warfare)
- [Missiles](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Missiles), [Missile defence](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Missile_Defense)
- [Component damage](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Component_Damage), [Damage control](https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Damage_Control)
- [VR UI design guide](https://medium.com/@reclowill/vr-ui-design-guide-52c5a6510386)
