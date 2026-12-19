# Soundings / Kepler range

Standalone WebXR exercise. Command one corvette, Kilo, from a stable space around the ship. The test of success is making a plan under pressure, seeing why a shot failed and changing the approach. No campaign or fleet management.

## Play contract

1. Crossfire. Designate a moving reflector. Watch a search return become a useful solution. Fire solid shot. Compare a snapshot with a settled track. Earn points for ammunition saved.
2. Blind side. A surveyed but unobserved relay behind a rock. Either choose a flank and recover the radar picture, or loft a guided round through a clear waypoint. A short overdrive pulse helps beat jamming but cannot see through rock.
3. Return fire. Face two manoeuvring drones. Choose the emitter to track. Decide whether to use the point-defence magazine or seduce an incoming round with a decoy. Disable launchers before another pass. Recover one subsystem at a time.

Each sortie resets the hull and magazines. A debrief keeps hits, expenditure, defences and elapsed time. Offer retry, advance and direct drill selection without reloading. Every command must be available inside VR. Planning holds simulation time. A cancelled preview leaves standing orders intact.

## Model and compromises

Local inertial sandbox, km and seconds, fixed integration. No solar gravity over the small exercise volume. Acceleration-limited manoeuvre jets match a braking envelope. Strong main drive follows hull orientation. A separate heading order trades travel performance for a clear firing arc. No drag while coasting. The plot and ship are intentionally exaggerated relative to collision radii. Range rings, drop lines and endpoint ghosts carry spatial information.

Search returns scale with inverse fourth power and interference with inverse square. Seeded noisy observations update track position and velocity. A single selected track gets more frequent samples and smaller errors. Unseen contacts extrapolate with increasing uncertainty. The sight uses relative motion, positive intercept time, turret rotation and inherited velocity. Test segment against relative target motion to avoid skipping. Guided rounds use a finite game motor, steering limit, optional dogleg, local acquisition and decoy attraction. Layer point defence behind soft kill. Model directional armour and independent equipment failures. These are original game abstractions, not reference-game statistics.

## Acceptance and research

Run node verify.mjs. Also run the browser in stereo emulation. Check both grip transitions, a controller-issued shot, a movement point above the grid and the reset path. Reserve physical headset judgement for the wearer.

Reading used for design comparisons
- https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Movement
- https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Radar
- https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Electronic_Warfare
- https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Missiles
- https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Missile_Defense
- https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Component_Damage
- https://wiki.hoodedhorse.com/NEBULOUS_Fleet_Command/Damage_Control
- https://medium.com/@reclowill/vr-ui-design-guide-52c5a6510386
