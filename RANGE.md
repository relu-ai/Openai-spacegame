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

## Delivery and restart

The served application is index.html, deck.mjs and sim.mjs. These are ES modules. No build step. The page imports Three.js 0.170.0 from jsDelivr. Serve over HTTPS for headsets or localhost for desktop. Use the root URL. Older repository build scripts belong to a different project and should not be run over this page.

- Press A or X for orders. B or Y cancels a preview or restores the view. Grip with both controllers and spread to zoom, move together to rotate. Right stick rotates. Left stick scales or adjusts altitude.
- A trigger on a track designates it. Once designated, another trigger over empty space fires. A trigger on the ship or status strip opens orders. Cyan HIGH and LOW diamonds issue quick movement orders. For arbitrary locations select Move, click the grid, lift and click again. Via point uses the same interaction. Face track keeps the nose pointing towards a track. Free nose restores drive alignment.
- Desktop controls use right click or Space for orders. Drag to orbit and wheel to zoom. Left click selects or fires. R recentres. While plotting, use mouse movement or the wheel for height.
- Select Ranges to abandon the current sortie. Retry starts fresh. A 3× clock returns to 1× on hostile launch. Pausing to plan does not affect the score.

To validate from a fresh checkout in a separate directory, install three@0.170.0 and iwer@2.9.2 with npm install --no-save --package-lock=false. Run node verify.mjs. To test XR, install Python Playwright with Chromium, serve this directory using python3 -m http.server 8893 and run python3 quest.py in a second terminal. CHROMIUM can override the browser executable. The test injects an emulated headset and points the controllers using read-only scene coordinates. It never issues helm or fire orders directly to the simulation. The ?qa hook is only for local automation.

Limitations: scripted training pilots, simplified armour zones, spherical occlusion proxies, one radar channel. The point defence mount spends a fixed burst on an eligible threat rather than integrating individual pellets. Known target stations are visible as surveyed markers even without radar. Final hardware checks require a Quest wearer.
