[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Dimas-kusnawa/best-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Dimas-kusnawa/best-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sunset Ridge Grand Prix

A complete top-down racing game, built for the make.fun best-racing-game bounty. Six cars, one memorable circuit, three laps — first to the flag wins.

## How to play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No network, no build step, no files to install.

- **↑ / W** — accelerate
- **↓ / S** — brake / reverse
- **← → / A D** — steer
- **P** — pause, **R** — restart, **M** — mute

## The race

- **Sunset Ridge**, a full circuit you can read in one look: a long start straight with a boost pad, a fast right-hand sweeper, a top straight with a kink, a tight hairpin, and a chicane back onto the straight. Red/white kerbs mark the hard corners.
- **6 cars**, each with its own colour and body silhouette, its own top speed, acceleration and grip — they drive differently and stay close all race (rubber-banding keeps the field within ~1 second).
- **Real racing rules**: 3 laps, lap timer and best lap, live position (1st–6th), a 3-2-1-GO countdown, and a results screen with the full standings and times.
- **Corners reward braking early**: throw the car in too fast and the tail steps out — drift leaves skid marks and smoke, and the grass slows you down. Boost pads on the two straights give a burst of speed.
- **Feel**: speed lines at full throttle, a speedometer with a throttle bar, off-track warnings, and synthesised WebAudio engine hum, tyre screech, countdown beeps and a finish fanfare — no audio files needed.

## Structure

The source is split by job under `game/src/`, one file per responsibility:

| File | Job |
| --- | --- |
| `track.js` | the Sunset Ridge circuit: spline, kerbs, boost pads, start line |
| `car.js` | car physics (drift, grip, off-track) and the AI driver |
| `race.js` | grid, countdown, laps, timing, positions, results |
| `render.js` | everything drawn: track, cars, skid marks, HUD, screens |
| `audio.js` | synthesised WebAudio: engine, skid, beeps, fanfare |
| `input.js` | keyboard state |
| `shots.js` | deterministic screenshot states (`?shot=start\|race\|corner\|finish`) |
| `main.js` | boot and the game loop |

## Screenshots

Real renders of the game's own code, 1280×720:

1. `1-start.png` — the grid at the lights
2. `2-race.png` — mid-pack fight on the top straight
3. `3-corner.png` — drifting through the hairpin, skid marks and smoke
4. `4-finish.png` — the results screen after a win

## Bounty

Built for [best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000) — ref g53j9hdm.
