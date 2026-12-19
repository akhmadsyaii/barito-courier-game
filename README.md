# Barito Courier

A river seaplane flight game. Fly a chubby blue courier plane up a winding
delta river: thread gold rings, drop parcels on stilt villages, make a low
rescue pass, cross a squall and a lantern-lit night, then punch through the
storm gate and land gentle between the runway buoys.

Six sorties, three difficulties (Cozy / Steady / Stormy), upgrades between
sorties, fuel and hull management, stall discipline, wind gusts, landing
grades, stars, and synthesised engine / chime / splash audio. Keyboard and
mouse, fully offline, no assets.

Controls: arrows pitch and bank, W/S throttle, SPACE drop parcel, hold the
mouse to steer, P pause, M mute, H help.

Open `game/index.html` in a desktop browser, or serve the folder statically.
Deterministic scenes: `?shot=cover|rings|storm|win&seed=7`.
Balance self-test: `?selftest=1` (good autopilot lands, sloppy pilot stalls
and crashes).

Source layout: `game/src/config.js` sortie ladder and difficulty,
`world.js` river delta generation, `flight.js` flight model and autopilots,
`render.js` chase-view canvas renderer and HUD, `audio.js` synth sound,
`input.js` keyboard and mouse, `main.js` game loop and screens.
