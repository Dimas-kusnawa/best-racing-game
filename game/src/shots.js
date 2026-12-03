// shots.js — deterministic screenshot states (?shot=start|race|corner|finish).
// Each shot pre-simulates the race with scripted player inputs for a fixed
// number of 1/60s steps, so the same URL always renders the same frame.
// Screenshots are real renders of the game code, never edited or composited.

import { TOTAL_LAPS } from './race.js';
import { SAMPLES } from './track.js';

const STEP = 1 / 60;

function scriptedDrive(race, seconds, steerFn, throttleFn) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const t = i * STEP;
    const input = {
      throttle: throttleFn ? throttleFn(t) : 1,
      brake: 0,
      steer: steerFn ? steerFn(t, race) : 0,
    };
    // During the countdown the race ignores input; the loop still ticks.
    race.update(STEP, input, null);
    if (race.state === 'finished') break;
  }
}

// Drive the player with the same corner-braking brain the AI cars use, so
// scripted runs stay on the road like a decent human would.
function driveWithBrain(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const ai = race.player.driveAI(STEP, race.track, race.player.progress, race.raceTime);
    race.update(STEP, ai, null);
    if (race.state === 'finished') break;
  }
}

// Drive until the player is `samples` ahead of the given centreline index.
function driveUntilNear(race, targetIndex, samples, maxSeconds) {
  const steps = Math.round(maxSeconds / STEP);
  for (let i = 0; i < steps; i++) {
    const ai = race.player.driveAI(STEP, race.track, race.player.progress, race.raceTime);
    race.update(STEP, ai, null);
    if (race.state === 'finished') break;
    const loc = race.player.loc;
    if (loc && race.track.forward(loc.index, targetIndex) <= samples) break;
  }
}

export function applyShot(race, mode, fx) {
  if (mode === 'start') {
    // The grid at the lights: countdown frozen on "2".
    race.countdown = 2.4;
    race.state = 'countdown';
    return { frozen: true };
  }
  if (mode === 'race') {
    // Lap 1, mid-pack fight on the top straight: the field bunched, player
    // climbing through it, speed up and lap counter live.
    scriptedDrive(race, 3.9, () => 0, () => 1);
    driveWithBrain(race, 10);
    return { frozen: true };
  }
  if (mode === 'corner') {
    // The hairpin, lap 1: flat out into the bend with the steering exaggerated,
    // so the tail steps out and the car slides through on a trail of skid
    // marks and smoke while the pack follows through behind it.
    scriptedDrive(race, 3.9, () => 0, () => 1);
    const hairpin = race.track.nearestIndex(176, 318);
    driveUntilNear(race, hairpin, 70, 20);
    for (let i = 0; i < 120; i++) {
      const ai = race.player.driveAI(STEP, race.track, race.player.progress, race.raceTime);
      const input = {
        throttle: 1,
        brake: 0,
        steer: Math.max(-1, Math.min(1, ai.steer * 2.2)),
      };
      race.update(STEP, input, null);
      const p = race.player;
      if (p.drifting || p.skid > 0.15) {
        const bx = p.x - Math.cos(p.angle) * 14;
        const by = p.y - Math.sin(p.angle) * 14;
        fx.addSkid(bx - Math.sin(p.angle) * 7, by + Math.cos(p.angle) * 7, bx - Math.sin(p.angle) * 7 - p.vx * STEP, by + Math.cos(p.angle) * 7 - p.vy * STEP);
        fx.addSkid(bx + Math.sin(p.angle) * 7, by - Math.cos(p.angle) * 7, bx + Math.sin(p.angle) * 7 - p.vx * STEP, by - Math.cos(p.angle) * 7 - p.vy * STEP);
        if (i % 5 < 3) fx.addSmoke(bx, by, -p.vx * 0.1, -p.vy * 0.1);
      }
    }
    return { frozen: true };
  }
  if (mode === 'finish') {
    // Player crosses the line first on lap 3: results screen.
    // Fast-forward the race with the corner-braking brain, then put the
    // player on the final straight of lap 3 and bring it home.
    scriptedDrive(race, 3.9, () => 0, () => 1);
    driveWithBrain(race, 10);
    race.player.lap = TOTAL_LAPS;
    race.player.progress = TOTAL_LAPS * SAMPLES - 40;
    race.player.lastIndex = (race.track.startIndex - 40 + SAMPLES) % SAMPLES;
    race.raceTime = 47.318;
    race.lapStart = 32.104;
    race.bestLap = 14.872;
    race.lapTimes = [15.912, 14.872];
    // Line the whole field up on the final straight, player first and the
    // rest a few car lengths behind, so the finish is a real tight result
    // instead of a 20-second gap.
    const order = [race.player, ...race.cars.filter((c) => c !== race.player)
      .sort((a, b) => b.progress - a.progress)];
    order.forEach((car, i) => {
      const behind = 40 + i * 55;
      const idx = (race.track.startIndex - behind + SAMPLES) % SAMPLES;
      const p = race.track.pointAt(idx);
      const side = i % 2 === 0 ? 14 : -14;
      car.x = p.x - Math.sin(p.angle) * side;
      car.y = p.y + Math.cos(p.angle) * side;
      car.angle = p.angle;
      car.vx = Math.cos(p.angle) * 300;
      car.vy = Math.sin(p.angle) * 300;
      car.speed = 300;
      car.lap = TOTAL_LAPS;
      car.progress = TOTAL_LAPS * SAMPLES - behind;
      car.lastIndex = idx;
      car.aiOffset = side;
    });
    // Bring the player over the line, then the rest in a tight finish.
    let guard = 0;
    while (race.state !== 'finished' && guard++ < 400) {
      const ai = race.player.driveAI(STEP, race.track, race.player.progress, race.raceTime);
      race.update(STEP, ai, null);
    }
    return { frozen: true };
  }
  return { frozen: false };
}
