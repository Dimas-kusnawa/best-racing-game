// car.js — car physics and the AI driver.
//
// Physics is arcade with real drift: forward speed, a velocity vector that
// lags the heading when you throw the car sideways, grip that pulls it back,
// off-track drag, and boost pads. AI cars chase a lookahead point on the
// racing line, brake for corners by the curvature ahead, and rubber-band
// gently so the field stays close without feeling rigged.

import { TRACK_HALF } from './track.js';

export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;

// Six cars, told apart by colour AND silhouette (each body has its own shape).
export const LIVERY = [
  { name: 'YOU', color: '#e33f2e', dark: '#8f1d12', shape: 'dart', topSpeed: 432, accel: 300, grip: 3.4 },
  { name: 'AZURE', color: '#2e7de3', dark: '#144a8f', shape: 'hatch', topSpeed: 424, accel: 292, grip: 3.3 },
  { name: 'VOLT', color: '#f2c200', dark: '#8a6d00', shape: 'wedge', topSpeed: 428, accel: 296, grip: 3.2 },
  { name: 'JADE', color: '#2fae5f', dark: '#14663a', shape: 'hatch', topSpeed: 420, accel: 288, grip: 3.5 },
  { name: 'ORCHID', color: '#9b4fd8', dark: '#5a2487', shape: 'dart', topSpeed: 426, accel: 294, grip: 3.3 },
  { name: 'EMBER', color: '#ff7a1a', dark: '#9a4300', shape: 'wedge', topSpeed: 422, accel: 290, grip: 3.4 },
];

export class Car {
  constructor(livery, x, y, angle) {
    this.livery = livery;
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0; // forward speed along heading, px/s
    this.steer = 0; // smoothed steering input -1..1
    this.offTrack = false;
    this.drifting = false;
    this.boosting = false;
    this.boostTimer = 0;
    this.skid = 0; // 0..1 how hard the tyres are sliding
    this.lap = 1;
    this.progress = 0; // unwrapped centreline samples covered
    this.lastIndex = 0;
    this.finished = false;
    this.finishTime = 0;
    this.aiOffset = 0; // lateral racing-line offset for AI cars
    this.aiSkill = 1;
    this.wobble = 0;
  }

  get kmh() {
    return Math.round(Math.abs(this.speed) * 0.55);
  }

  reset(x, y, angle) {
    this.x = x; this.y = y; this.angle = angle;
    this.vx = 0; this.vy = 0; this.speed = 0; this.steer = 0;
    this.offTrack = false; this.drifting = false; this.boosting = false; this.boostTimer = 0;
    this.skid = 0; this.lap = 1; this.progress = 0; this.lastIndex = 0;
    this.finished = false; this.finishTime = 0;
  }

  // input: {throttle 0..1, brake 0..1, steer -1..1}
  update(dt, input, track) {
    const l = this.livery;
    const fwdX = Math.cos(this.angle);
    const fwdY = Math.sin(this.angle);

    // Steering: sharper at low speed, lazier at full speed; drift loosens it.
    const steerTarget = input.steer;
    this.steer += (steerTarget - this.steer) * Math.min(1, dt * 9);
    const speedFactor = Math.max(0.35, 1 - Math.abs(this.speed) / 900);
    const steerRate = 3.2 * speedFactor * (this.drifting ? 1.35 : 1);
    this.angle += this.steer * steerRate * dt * Math.sign(this.speed || 1) * Math.min(1, Math.abs(this.speed) / 60 + 0.25);

    // Forward speed: throttle, brake, drag, off-track drag, boost.
    let top = l.topSpeed;
    if (this.boostTimer > 0) { top *= 1.28; this.boostTimer -= dt; this.boosting = true; }
    else this.boosting = false;
    if (input.throttle > 0) this.speed += l.accel * input.throttle * dt * (1 - Math.max(0, this.speed) / top);
    if (input.brake > 0) {
      if (this.speed > 20) this.speed -= 560 * input.brake * dt;
      else this.speed -= 140 * input.brake * dt; // reverse, slow
    }
    this.speed -= this.speed * 0.22 * dt; // rolling drag
    if (this.speed < -90) this.speed = -90;
    if (Math.abs(this.speed) < 4 && input.throttle === 0 && input.brake === 0) this.speed = 0;

    // Velocity follows the heading through grip; the leftover is the slide.
    // Throwing the wheel hard at speed overwhelms the tyres: grip drops and
    // the tail steps out, which is what makes the drift (and the skid marks).
    const hardSteer = Math.abs(this.steer) > 0.7 && Math.abs(this.speed) > 180;
    const grip = (this.offTrack ? l.grip * 0.45 : l.grip) * (hardSteer ? 0.7 : 1);
    const k = Math.min(1, grip * dt * (this.drifting ? 0.55 : 1));
    const targetVx = fwdX * this.speed;
    const targetVy = fwdY * this.speed;
    this.vx += (targetVx - this.vx) * k;
    this.vy += (targetVy - this.vy) * k;
    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Slide amount: how much of the velocity is sideways to the heading.
    const latVx = this.vx - fwdX * (this.vx * fwdX + this.vy * fwdY);
    const latVy = this.vy - fwdY * (this.vx * fwdX + this.vy * fwdY);
    const lateral = Math.hypot(latVx, latVy);
    this.skid = Math.max(0, Math.min(1, (lateral - 45) / 130));
    this.drifting = lateral > 80 && Math.abs(this.speed) > 150;

    // Track state, boost pads, progress.
    const loc = track.locate(this.x, this.y);
    const wasOff = this.offTrack;
    this.offTrack = !loc.onTrack;
    if (this.offTrack) {
      this.speed -= this.speed * 1.5 * dt; // grass and gravel eat speed
      this.vx *= 1 - 0.9 * dt;
      this.vy *= 1 - 0.9 * dt;
    }
    if (wasOff !== this.offTrack) this.skid = Math.max(this.skid, 0.4);
    if (loc.onTrack && track.onBoost(loc.index) && this.boostTimer <= 0) {
      this.boostTimer = 0.9;
    }
    // Progress: unwrap the centreline index so laps count through the wrap.
    let d = loc.index - this.lastIndex;
    if (d > 360) d -= 720;
    if (d < -360) d += 720;
    if (Math.abs(d) < 60) this.progress += d; // ignore teleports / noise
    this.lastIndex = loc.index;
    this.loc = loc;
  }

  // AI: returns {throttle, brake, steer} for this frame.
  driveAI(dt, track, playerProgress, raceTime) {
    const loc = this.loc ?? track.locate(this.x, this.y);
    const look = 14 + Math.abs(this.speed) * 0.055;
    const target = track.pointAt(Math.round(loc.index + look) + Math.round(this.aiOffset));
    // Aim at a point ahead, with a little human wobble.
    this.wobble += dt;
    const wob = Math.sin(this.wobble * 1.7 + this.aiOffset) * 3;
    const tx = target.x - Math.sin(target.angle) * (this.aiOffset + wob);
    const ty = target.y + Math.cos(target.angle) * (this.aiOffset + wob);
    const desired = Math.atan2(ty - this.y, tx - this.x);
    let diff = desired - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, diff * 2.4));

    // Corner speed: slow for the bend ahead, flat out on straights.
    const bend = track.curveAhead(loc.index, 26);
    let cornerSpeed = 430 - bend * 68000;
    cornerSpeed = Math.max(145, Math.min(432, cornerSpeed));
    // Rubber band: a car far ahead of the player eases off, one behind pushes.
    const gap = playerProgress - this.progress;
    if (gap > 160) cornerSpeed *= 1.10; // player ahead: AI chases
    else if (gap < -260) cornerSpeed *= 0.90; // AI ahead: AI relaxes
    // Outside-line cars take a wider radius, so they brake a touch more.
    if (this.aiOffset < 0) cornerSpeed *= 1 + this.aiOffset * 0.005;
    cornerSpeed *= this.aiSkill;

    const throttle = this.speed < cornerSpeed ? 1 : 0.25;
    const brake = this.speed > cornerSpeed + 25 ? 1 : 0;
    return { throttle, brake, steer };
  }
}
