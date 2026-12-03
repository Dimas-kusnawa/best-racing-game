// main.js — boot and the game loop. One job: own the frame, feed input to
// the race, feed skid marks and smoke to the renderer, handle pause/restart.

import { Race, TOTAL_LAPS } from './race.js';
import { Renderer, Effects } from './render.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { applyShot } from './shots.js';
import { WORLD_W, WORLD_H } from './track.js';

const canvas = document.getElementById('game');
canvas.width = WORLD_W;
canvas.height = WORLD_H;

const race = new Race();
const renderer = new Renderer(canvas);
const fx = new Effects();
const input = new Input();
const audio = new AudioEngine();
input.onFirstGesture = () => audio.unlock();

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');
let frozen = false;
let paused = false;
let flashMsg = '';
let flashUntil = 0;
let lastLap = 1;
let lastTime = performance.now();

// Debug handle for automated play-tests (read-only state inspection).
window.__race = race;

if (shotMode) {
  // Deterministic screenshot state: pre-simulate, then render one frozen frame.
  const result = applyShot(race, shotMode, fx);
  frozen = result.frozen;
  document.title = `Sunset Ridge — shot ${shotMode}`;
}

function trackSkids(dt) {
  const p = race.player;
  if ((p.drifting || p.skid > 0.25) && Math.abs(p.speed) > 120) {
    const bx = p.x - Math.cos(p.angle) * 14;
    const by = p.y - Math.sin(p.angle) * 14;
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    fx.addSkid(bx + nx * 7, by + ny * 7, bx + nx * 7 - p.vx * dt, by + ny * 7 - p.vy * dt);
    fx.addSkid(bx - nx * 7, by - ny * 7, bx - nx * 7 - p.vx * dt, by - ny * 7 - p.vy * dt);
    if (Math.random() < 0.5) fx.addSmoke(bx, by, -p.vx * 0.12 + (Math.random() - 0.5) * 20, -p.vy * 0.12 + (Math.random() - 0.5) * 20);
  }
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  if (!frozen) {
    if (input.wasPressed('p')) paused = !paused;
    if (input.wasPressed('r')) { race.reset(); paused = false; lastLap = 1; flashMsg = ''; }
    if (input.wasPressed('m')) audio.toggleMute();
    if (input.wasPressed('enter') && race.state === 'finished') { race.reset(); lastLap = 1; }

    if (!paused) {
      race.update(dt, input.drive(), audio);
      trackSkids(dt);
      fx.update(dt);
      // Lap flash: "LAP 2" / "FINAL LAP" / "FINISH!".
      if (race.player.lap !== lastLap) {
        lastLap = race.player.lap;
        if (race.state === 'racing') {
          flashMsg = race.player.lap > TOTAL_LAPS ? 'FINISH!' : race.player.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${race.player.lap}`;
          flashUntil = now + 1800;
        }
      }
      if (flashMsg && now > flashUntil) flashMsg = '';
    }
  }

  renderer.draw(race, fx, paused, flashMsg);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
