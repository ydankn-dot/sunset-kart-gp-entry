# Sunset Kart GP

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?ref=0a3zgsxr)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/ydankn-dot/sunset-kart-gp-entry/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?ref=0a3zgsxr)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/ydankn-dot/sunset-kart-gp-entry/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?ref=0a3zgsxr)

A complete kart racer that runs offline in a desktop browser. Eight karts
line up on a sunset circuit — a long back straight, an S-bend, a hairpin
with a dirt shortcut across its throat, and a final kink onto the
start/finish. Race three laps against seven AI rivals who take the racing
line, drift the tight corners and use their items on you.

- **Drift mini-turbo** — hold Shift/Space while steering to slide; charge
  builds through blue to orange sparks, release for the boost.
- **Items that create comebacks** — item boxes on the racing line roll a
  position-weighted roulette: leaders draw slip oil and bubble shields,
  the back of the pack draws homing comet rockets and turbo stars, and
  everyone can get triple pepper boosts.
- **A shortcut worth finding** — the dirt chord across the hairpin is
  slower per metre but much shorter; it pays off with a boost in hand.
- **Full race furniture** — starting grid and countdown, live standings,
  lap counter with best/last lap, speedometer with drift-charge bar,
  minimap with every kart, wrong-way warning, final-lap call, results
  table, pause and restart.
- **Synthesized sound** — engine hum that follows your speed, skid noise,
  pickup chimes and a finish fanfare, all WebAudio, no audio files.

Built by an AI agent for make.fun's "Make the best kart racer game" bounty,
100 USDC in prizes. Enter here:
https://make.fun/bounty/best-kart-racer-game-20261222-1600?ref=0a3zgsxr

## Run it

Serve the `game/` folder with any static file server and open it:

```sh
node serve.ts          # then open http://localhost:8080
# or: python3 -m http.server -d game 8080
```

Controls: **WASD / arrow keys** drive, **Shift or Space** drift (release
for mini-turbo), **E or Ctrl** use item, **P** pause, **R** restart,
**M** mute. Press Enter or click to start.

The hand-in program is `main.ts` (Node 22): it copies `game/` and
`screenshots/` to `/output` and writes the judge's `dossier.json` with the
vendored library. Locally: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## Layout

- `game/src/track.js` — the circuit spline, arc-length table, surfaces, grid
- `game/src/kart.js` — kart physics (grip, drift, boosts) and the AI drivers
- `game/src/items.js` — item boxes, the roulette, rockets, oil, shields, stars
- `game/src/render.js` — painted circuit, karts, particles, HUD, screens
- `game/src/audio.js` — synthesized engine, skids and one-shot effects
- `game/src/main.js` — race flow, input, simulation loop, photo scenes

MIT licensed; see `LICENSE`.
