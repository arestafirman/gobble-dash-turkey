# Gobble Dash: 400 Yards to the Woods

[![turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/c/turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/arestafirman/gobble-dash-turkey/rank.svg)](https://make.fun/c/turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/arestafirman/gobble-dash-turkey/reward.svg)](https://make.fun/c/turkey-run-game-01)

Thanksgiving is coming, and one turkey is not waiting around to find out what that means. **Gobble Dash** is a 2D canvas runner: sprint 400 yards from the farmhouse door to the safety of the woods at dusk, with the farmer and his net closing in behind you the whole way.

## How to play

- **Jump** — `Space` or `↑` (or click). Clear the burning oven and the carving knife stuck in the dirt.
- **Duck** — `↓`. Slide faster, and duck under the farmer's net when he lunges for you up close.
- **Gobble Dash** — `Shift`. A burst of speed with a visible cooldown in the HUD. Use it when the farmer gets too close.
- **Pickups** — corn is +100 points, a gravy boat is a 3-second speed burst.
- **The chase** — the "FARMER _m BEHIND" meter is the real timer. Dawdle and he catches you; dash and gravy push him back. A feather shield absorbs one hit, and you have 3 feathers.
- **The goal** — reach 400 yards and the woods. Get caught and it's Sunday roast at yard N. Press `Enter` or click to run again. `P` pauses.

## What is in the game

- A complete run with a finish line: distance progress bar, score, lives, dash cooldown, farmer proximity meter.
- Two hazards straight from the farm: a lit oven on the ground (fire + smoke) and a carving knife that telegraphs its shadow before it drops.
- Three stretches of scenery — farmyard, kitchen garden, woods edge — in one warm autumn-dusk palette.
- Procedural WebAudio sound: gobble, knife clang, footsteps, pickups, and a small music loop. No audio files, no images, no network calls — everything is drawn and sounded in code.
- Title screen over a living farmyard, a caught screen ("SUNDAY ROAST"), an escaped screen ("FREE RANGE!"), and restart on both.

## Files

- `game/index.html` — the page; `game/src/` holds one job per file: `config.js` (tuning), `world.js` (the run, spawning, collisions, the chase), `input.js` (keyboard + mouse), `render.js` (all procedural art + HUD), `audio.js` (procedural sound), `main.js` (loop + screens), `shots.js` (deterministic screenshot scenes).
- `main.ts` — the hand-in program (Node 22, standard library only): copies `game/` and `screenshots/` to the output and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — four real renders of the running game: title, mid-run, caught, escaped.

Play it locally with `node serve.ts` and open the address it prints.
