// race.js — the race itself: grid, countdown, laps, timing, positions,
// finish and results. One job: know where the race stands, nothing visual.

import { Car, LIVERY } from './car.js';
import { Track, SAMPLES } from './track.js';

export const TOTAL_LAPS = 3;
export const COUNTDOWN_SECONDS = 3;

export class Race {
  constructor() {
    this.track = new Track();
    this.cars = [];
    this.state = 'countdown'; // countdown | racing | finished
    this.countdown = COUNTDOWN_SECONDS + 0.9; // 3, 2, 1, GO
    this.raceTime = 0;
    this.lapStart = 0;
    this.currentLapTime = 0;
    this.bestLap = null;
    this.lapTimes = [];
    this.positions = [];
    this.results = null;
    this.finishFlash = 0;
    this.buildGrid();
  }

  buildGrid() {
    this.cars = [];
    const t = this.track;
    // Grid slots: two columns behind the start line, player at the back (6th)
    // so the race is a fight forward from the green light.
    const order = [1, 2, 3, 4, 5, 0]; // livery index per grid slot, player last
    const skills = [0.985, 0.975, 1.0, 0.965, 0.99, 1.0];
    const offsets = [14, -14, 14, -14, 14, -14];
    for (let slot = 0; slot < 6; slot++) {
      const li = order[slot];
      const row = Math.floor(slot / 2);
      const idx = (t.startIndex - 26 - row * 30 + SAMPLES) % SAMPLES;
      const p = t.pointAt(idx);
      const side = offsets[slot];
      const x = p.x - Math.sin(p.angle) * side;
      const y = p.y + Math.cos(p.angle) * side;
      const car = new Car(LIVERY[li], x, y, p.angle);
      car.aiOffset = li === 0 ? 0 : (li % 2 === 0 ? 8 : -8) + (li - 2);
      car.aiSkill = skills[slot];
      car.lastIndex = idx;
      car.progress = -((t.startIndex - idx + SAMPLES) % SAMPLES);
      this.cars.push(car);
    }
    this.player = this.cars[5];
    this.updatePositions();
  }

  reset() {
    this.state = 'countdown';
    this.countdown = COUNTDOWN_SECONDS + 0.9;
    this.raceTime = 0;
    this.lapStart = 0;
    this.currentLapTime = 0;
    this.bestLap = null;
    this.lapTimes = [];
    this.results = null;
    this.finishFlash = 0;
    this.buildGrid();
  }

  get playerLap() {
    return this.player.lap;
  }

  get playerPosition() {
    return this.positions.indexOf(this.player) + 1;
  }

  updatePositions() {
    this.positions = [...this.cars].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.progress - a.progress;
    });
  }

  // Gentle push-apart so cars can't stack into one sprite in a pack fight.
  separateCars() {
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 30;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
        }
      }
    }
  }

  update(dt, playerInput, audio) {
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const n = Math.ceil(this.countdown - 0.9);
      if (audio) audio.countdownTick(n, this.countdown);
      if (this.countdown <= 0.9) {
        this.state = 'racing';
        if (audio) audio.go();
      }
      return;
    }
    if (this.state === 'racing') {
      this.raceTime += dt;
      this.currentLapTime = this.raceTime - this.lapStart;
      // Player input only counts once the lights are out.
      this.player.update(dt, playerInput, this.track);
      for (const car of this.cars) {
        if (car === this.player) continue;
        car.update(dt, car.driveAI(dt, this.track, this.player.progress, this.raceTime), this.track);
      }
      this.updatePositions();
      this.separateCars();
      if (audio) audio.engine(this.player);

      // Lap crossing: player progress passes the start line forward.
      const lap = Math.floor(this.player.progress / SAMPLES) + 1;
      if (lap > this.player.lap && this.player.progress > 0) {
        this.player.lap = lap;
        const lt = this.raceTime - this.lapStart;
        this.lapTimes.push(lt);
        if (this.bestLap === null || lt < this.bestLap) this.bestLap = lt;
        this.lapStart = this.raceTime;
        if (audio) audio.lap();
        if (lap > TOTAL_LAPS) {
          this.player.finished = true;
          this.player.finishTime = this.raceTime;
          this.finishRace(audio);
        }
      }
      // AI cars finish too, so the results table is real.
      for (const car of this.cars) {
        if (car === this.player || car.finished) continue;
        if (Math.floor(car.progress / SAMPLES) + 1 > TOTAL_LAPS && car.progress > 0) {
          car.finished = true;
          car.finishTime = this.raceTime;
          car.lap = TOTAL_LAPS + 1;
        }
      }
      // If every car is home, show results even if the player is last.
      if (this.cars.every((c) => c.finished)) this.finishRace(audio);
    }
    if (this.state === 'finished') {
      this.finishFlash = Math.max(0, this.finishFlash - dt);
      // Cars roll on gently behind the results screen.
      for (const car of this.cars) {
        car.update(dt, { throttle: 0.35, brake: 0, steer: 0 }, this.track);
      }
      this.updatePositions();
    }
  }

  finishRace(audio) {
    if (this.state === 'finished') return;
    this.state = 'finished';
    this.finishFlash = 1.2;
    // Cars still out on track get an estimated finish time from the progress
    // they have left, so the standings table shows real times for everyone.
    for (const car of this.cars) {
      if (car.finished) continue;
      const remaining = TOTAL_LAPS * SAMPLES - car.progress;
      car.finished = true;
      car.finishTime = this.raceTime + Math.max(0, remaining) / 75;
    }
    this.updatePositions();
    this.results = this.positions.map((car, i) => ({
      pos: i + 1,
      name: car.livery.name,
      color: car.livery.color,
      time: car.finishTime,
      isPlayer: car === this.player,
    }));
    if (audio) audio.fanfare(this.playerPosition);
  }

  static formatTime(t) {
    if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    const ms = Math.floor((t % 1) * 1000);
    return `${m}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
  }
}
