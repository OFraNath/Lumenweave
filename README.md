# LUMENWEAVE

*A controller-first 3D web game about weaving living light to mend a fractured sky.*

You are a lone wanderer in a golden-ochre cloak, carrying a brass lantern on a
floating slate island in the middle of the void. Hold the trigger and the
lantern spins filaments of lumen into geometric bridges of light — one golden
span at a time, slowly re-stitching the constellations overhead.

## One-click launch (Windows)

Double-click **`start_game.bat`**.

It will:
1. Find a runtime (Python 3 preferred, Node.js as fallback).
2. Start a lightweight local HTTP server on a free port.
3. Open your browser at the game automatically.
4. Keep a clean terminal window open — press `Ctrl+C` (or close the window)
   to stop the server.

No installation, no dependencies, no internet required — Three.js is vendored
locally in `vendor/`.

## Controls

| Action | Gamepad | Keyboard / Mouse |
|---|---|---|
| Walk | Left stick | `WASD` / arrows |
| Weave bridge | **Hold RT** (analog) | Hold `Space` / left click |
| Aim the light beam | Right stick | Move mouse while weaving |
| Steady wild (cyan) light | `LB` / `A` (spends lantern charge) | `E` / `Shift` |
| Begin / replay | Any button | Any key / click |

## The journey (≈ 5–15 minutes)

- **Act I — The First Thread.** Wake, walk, and weave your first span.
- **Act II — The Fractured Loom.** Cyan wild-light drifts; pulse it steady.
- **Act III — The Ascent.** Long spans across open starlit space.
- **Finale — The Woven Starlight.** Raise the lantern and mend the whole sky.

If you slip into the void, the moth-spirit carries you back to your last
checkpoint in a bloom of light — no game-overs, only recovery.

## Project layout

```
lumenweave/
├── start_game.bat        one-click launcher
├── serve.py              python static server (auto port + browser)
├── serve.js              node static server (fallback)
├── index.html            shell + diegetic HUD overlays
├── css/style.css         interface styling
├── js/
│   ├── main.js           game orchestration, states, loop
│   ├── config.js         palette & tuning
│   ├── input.js          gamepad-first input + haptics
│   ├── audio.js          procedural Web Audio soundscape
│   ├── sky.js            dome, stars, ignitable constellations
│   ├── world.js          islands, crystals, runes, monolith
│   ├── player.js         wanderer, movement, collision
│   ├── weave.js          beam, tension, bridges, finale
│   ├── companion.js      the moth-spirit
│   ├── camera.js         cinematic damped camera
│   ├── ui.js             HUD / prompts / screens
│   └── postfx.js         bloom + vignette composer
└── vendor/three/         vendored Three.js r160 + addons
```

Enjoy the climb. ✦

## License

Released under the [MIT License](LICENSE) — © 2026 Nathan.