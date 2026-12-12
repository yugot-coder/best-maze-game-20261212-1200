[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/yugot-coder/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/yugot-coder/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Aurelia — The Gilded Labyrinth

A complete, original maze game for the make.fun
**best-maze-game-20261212-1200** bounty. The sunken garden has swallowed its
golden key: walk the hedge maze by lantern-light, gather the sun-gems, claim
the key, and reach the glowing exit gate. Your map fills in as you explore.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network, no build step, no downloaded art or sound.

1. **Explore** — fog-of-war lifts around your lantern; the sidebar map fills
   in cell by cell, with an explored-% meter.
2. **Gather sun-gems** ◆ (+250 each), scattered through the hedges.
3. **Find the golden key** 🗝 (+500), hidden far from the direct route — it
   unlocks the EXIT gate, which glows gold once open.
4. **Escape** through the gate for +1000 plus a time bonus. Every run is
   timed and counted: time, steps, score and gems are always on screen, and
   the win screen awards 1–3 stars against par.

### Controls

| Input | Does |
| --- | --- |
| `W A S D` / `← ↑ ↓ →` | Walk the maze |
| Click a path | Pathfind and walk there |
| `H` | Firefly hint toward key/gate (−150) |
| `R` | Restart the labyrinth |
| `P` | Pause |
| `M` | Mute |
| `Esc` | Back to menu |

## What's inside

- **Three labyrinths** — The Garden (21×15), The Temple (25×17) and The Abyss
  (29×19) — each procedurally generated per run (recursive-backtracker carving
  plus knocked-down hedges for loops), with its own palette, gem count and par
  time. The key is placed by distance analysis so it is always worth the detour.
- **A map that fills as you go**: fog-of-war on the board, a live minimap in
  the sidebar showing explored hedges/paths, gems, key, gate and you.
- **A timed, counted run**: clock, step counter, score, gem tally, objective
  banner, breadcrumb trail, and a best-run record per level (localStorage).
- **All art drawn in code** on one canvas — gradient hedges with blossoms,
  worn stone paths, a cloaked keeper with a swinging lantern, fireflies, mist,
  particles — and **all sound synthesised** with WebAudio (steps, gem chimes,
  the key arpeggio, the locked-gate rattle, the win fanfare).

## Layout

```
main.ts                  the hand-in program (Node 22, stdlib only)
vendor/makefun-game.ts   the kit's dossier library, unchanged
game/
  index.html             the page: canvas + menu/win panels
  src/
    maze.js              levels, generation, BFS distances & pathfinding
    render.js            the painted board, fog, sidebar, minimap
    audio.js             synthesised WebAudio sounds
    main.js              state, input, run loop, screenshot scenes
screenshots/             four real renders (1-menu, 2-start, 3-deep, 4-win)
shots.json               the shot list used to take them
```

The screenshots are staged with `?shot=menu|start|deep|win`, which plays the
real rules forward from a fresh state with an autopilot (the same pathfinding
and arrival handlers a player uses) and freezes at a fixed clock — so every
shot is a genuine render of the game's code.

## License

MIT — see `LICENSE`.
