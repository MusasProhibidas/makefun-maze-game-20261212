# Lumen Labyrinth

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/MusasProhibidas/makefun-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/MusasProhibidas/makefun-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

Carry a lantern through five fog-bound labyrinths. Each maze is carved
from a fixed seed, so every level is a real place you can learn — but the
lantern only lights the cells around you, and the minimap fills in only
where you have actually been. Find the glowing exit before the par clock
eats your bonus: every wrong turn costs time, and some cost more.

- **5 levels**, growing from a 15×11 first maze to the 23×19 Heart of the
  Maze, each with its own name, par time and fixed seed.
- **Keys and locked doors** bar the solution route from level 2 on; the
  key always waits in a side passage you must detour to first.
- **Gems** worth 100 points alternate between the solution route and the
  dead ends, so both the direct run and the explorer get paid.
- **Spikes** hide only off the solution route and tax a wrong turn
  +5 seconds, with a flash and a buzz so you feel it.
- **Timed and counted**: a live clock, a move counter, gem and key tallies,
  score, and a par-time bonus of ten points per second saved.
- **Fog and minimap**: explored cells stay lit on the map; the exit portal
  glows through the dark so the goal is always worth finding.
- **Feel**: smooth 150 ms steps with a queued-input buffer, a wall-bump
  shake, click-to-walk along the shortest route, and fully synthesised
  WebAudio effects — no libraries, no assets, no network requests.

## How to play

Serve the game folder and open it in a desktop browser:

```sh
node serve.ts
# then open http://localhost:8080
```

Move with the arrow keys or WASD, or click any cell to walk there by the
shortest route. Enter or Space starts and advances, `M` mutes, `R`
restarts the run.

## How to hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into `out/` and writes
`out/dossier.json` with the vendored make.fun library under the
competition's caps.

## Verification notes

- `main.ts` was run twice locally and produced a byte-identical
  `out/dossier.json` both times (deterministic hand-in).
- A full autopilot playthrough of all five levels (the `?shot=win` scene,
  which plays by the real rules) clears the labyrinth in 06:37.5 with
  3,925 points.
- The four screenshots in `screenshots/` are real 1280×800 renders of the
  game's own code, posed through its `?shot=title|play|door|win` scenes:
  the title card, a gem chase mid-level, the locked door of level 2 with
  key in hand, and the victory card after the full winning run.

## License

MIT — see [LICENSE](LICENSE).
