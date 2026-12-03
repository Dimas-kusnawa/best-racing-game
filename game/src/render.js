// render.js — everything the player sees: the circuit, the cars, the skid
// marks and smoke, the HUD, and the countdown / pause / results screens.
// All drawing is canvas 2D, no images, so screenshots are exact renders.

import { WORLD_W, WORLD_H, TRACK_HALF, SAMPLES } from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { TOTAL_LAPS, Race } from './race.js';

const GRASS_A = '#3f8f3a';
const GRASS_B = '#378233';
const ASPHALT = '#3a3d44';
const ASPHALT_EDGE = '#f5f2e8';

export class Effects {
  constructor() {
    this.skids = []; // {x1,y1,x2,y2,a}
    this.smoke = []; // {x,y,vx,vy,r,a}
  }

  addSkid(x1, y1, x2, y2) {
    this.skids.push({ x1, y1, x2, y2, a: 0.55 });
    if (this.skids.length > 900) this.skids.splice(0, this.skids.length - 900);
  }

  addSmoke(x, y, vx, vy) {
    this.smoke.push({ x, y, vx, vy, r: 5, a: 0.5 });
    if (this.smoke.length > 160) this.smoke.shift();
  }

  update(dt) {
    for (const s of this.skids) s.a = Math.max(0, s.a - dt * 0.03);
    this.skids = this.skids.filter((s) => s.a > 0.02);
    for (const p of this.smoke) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.r += 14 * dt; p.a -= dt * 0.9;
    }
    this.smoke = this.smoke.filter((p) => p.a > 0.02);
  }
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

function drawCarShape(ctx, car) {
  const l = car.livery;
  const L = CAR_LENGTH / 2;
  const W = CAR_WIDTH / 2;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(2, 3, L + 2, W + 2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels (stick out when steering, like a real car mid-corner).
  ctx.fillStyle = '#141414';
  const steer = car.steer * 0.35;
  const wheel = (wx, wy, ang) => {
    ctx.save(); ctx.translate(wx, wy); ctx.rotate(ang);
    ctx.fillRect(-5, -2.5, 10, 5); ctx.restore();
  };
  wheel(L * 0.62, -W - 1, steer); wheel(L * 0.62, W + 1, steer);
  wheel(-L * 0.62, -W - 1, 0); wheel(-L * 0.62, W + 1, 0);
  // Body, by silhouette.
  ctx.fillStyle = l.color;
  ctx.strokeStyle = l.dark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (l.shape === 'dart') {
    ctx.moveTo(L, 0); ctx.lineTo(L * 0.45, -W); ctx.lineTo(-L * 0.7, -W);
    ctx.lineTo(-L, -W * 0.55); ctx.lineTo(-L, W * 0.55); ctx.lineTo(-L * 0.7, W);
    ctx.lineTo(L * 0.45, W);
  } else if (l.shape === 'wedge') {
    ctx.moveTo(L, -W * 0.35); ctx.lineTo(L * 0.55, -W); ctx.lineTo(-L * 0.55, -W);
    ctx.lineTo(-L, -W * 0.6); ctx.lineTo(-L, W * 0.6); ctx.lineTo(-L * 0.55, W);
    ctx.lineTo(L * 0.55, W); ctx.lineTo(L, W * 0.35);
  } else { // hatch
    ctx.moveTo(L * 0.85, -W * 0.7); ctx.lineTo(L, -W * 0.4); ctx.lineTo(L, W * 0.4);
    ctx.lineTo(L * 0.85, W * 0.7); ctx.lineTo(-L * 0.85, W * 0.8);
    ctx.lineTo(-L, W * 0.5); ctx.lineTo(-L, -W * 0.5); ctx.lineTo(-L * 0.85, -W * 0.8);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Windshield + roof.
  ctx.fillStyle = 'rgba(20,30,45,0.85)';
  ctx.beginPath();
  ctx.moveTo(L * 0.42, -W * 0.62); ctx.lineTo(L * 0.12, -W * 0.62);
  ctx.lineTo(L * 0.12, W * 0.62); ctx.lineTo(L * 0.42, W * 0.62);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = l.dark;
  ctx.fillRect(-L * 0.35, -W * 0.6, L * 0.42, W * 1.2);
  // Player stripe so the eye finds its own car in the pack.
  if (l.name === 'YOU') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-L * 0.95, -2.5, L * 1.7, 5);
  }
  // Rear wing + headlights.
  ctx.fillStyle = l.dark;
  ctx.fillRect(-L - 1, -W * 0.9, 3.5, W * 1.8);
  ctx.fillStyle = '#fff8c0';
  ctx.fillRect(L - 1.5, -W * 0.62, 2.5, 4);
  ctx.fillRect(L - 1.5, W * 0.62 - 4, 2.5, 4);
  // Boost flame.
  if (car.boosting) {
    ctx.fillStyle = '#37d6ff';
    ctx.beginPath();
    ctx.moveTo(-L - 2, -5); ctx.lineTo(-L - 16 - Math.random() * 8, 0); ctx.lineTo(-L - 2, 5);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  draw(race, fx, paused, flashMsg) {
    const ctx = this.ctx;
    const t = race.track;
    ctx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.drawGrass(ctx, t);
    this.drawTrack(ctx, t);
    this.drawSkids(ctx, fx);
    this.drawSmoke(ctx, fx);
    // Cars sorted so the player draws last (on top) when overlapping.
    const sorted = [...race.cars].sort((a, b) => (a === race.player ? 1 : 0) - (b === race.player ? 1 : 0));
    for (const car of sorted) drawCarShape(ctx, car);
    this.drawSpeedStreaks(ctx, race.player);
    this.drawHUD(ctx, race, flashMsg);
    if (race.state === 'countdown') this.drawCountdown(ctx, race);
    if (race.state === 'finished') this.drawResults(ctx, race);
    if (paused) this.drawPaused(ctx);
    if (race.finishFlash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${race.finishFlash * 0.45})`;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }
  }

  drawGrass(ctx, t) {
    ctx.fillStyle = GRASS_A;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    // Mow stripes.
    ctx.fillStyle = GRASS_B;
    for (let i = 0; i < 8; i++) {
      if (i % 2 === 0) ctx.fillRect(0, 90 + i * 78, WORLD_W, 78);
    }
    // Infield decoration: a little lake and trees.
    ctx.fillStyle = '#5aa7d6';
    ctx.beginPath(); ctx.ellipse(640, 400, 74, 40, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8ec8e8'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#2c6e2a';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SUNSET RIDGE', 640, 404);
    for (const tree of t.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(tree.x + 3, tree.y + 4, tree.r, tree.r * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = tree.hue > 0.5 ? '#2f7d2e' : '#3a9a35';
      ctx.beginPath(); ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(tree.x - tree.r * 0.3, tree.y - tree.r * 0.3, tree.r * 0.45, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawTrack(ctx, t) {
    const pts = t.points;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < SAMPLES; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
    };
    // Kerbs first (under the asphalt edge): red/white blocks on hard corners.
    for (const i of t.kerbs) {
      const p = pts[i];
      const nx = -Math.sin(p.angle);
      const ny = Math.cos(p.angle);
      const seg = Math.floor(i / 6) % 2 === 0;
      ctx.strokeStyle = seg ? '#d8322a' : '#f5f2e8';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(p.x + nx * (TRACK_HALF + 2), p.y + ny * (TRACK_HALF + 2));
      ctx.lineTo(p.x + nx * (TRACK_HALF + 2) + (pts[(i + 1) % SAMPLES].x - p.x), p.y + ny * (TRACK_HALF + 2) + (pts[(i + 1) % SAMPLES].y - p.y));
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.x - nx * (TRACK_HALF + 2), p.y - ny * (TRACK_HALF + 2));
      ctx.lineTo(p.x - nx * (TRACK_HALF + 2) + (pts[(i + 1) % SAMPLES].x - p.x), p.y - ny * (TRACK_HALF + 2) + (pts[(i + 1) % SAMPLES].y - p.y));
      ctx.stroke();
    }
    // Asphalt.
    ctx.strokeStyle = ASPHALT;
    ctx.lineWidth = TRACK_HALF * 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    path(); ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = 'rgba(245,242,232,0.55)';
    ctx.lineWidth = 3;
    ctx.setLineDash([18, 26]);
    path(); ctx.stroke();
    ctx.setLineDash([]);
    // Edge lines.
    ctx.strokeStyle = ASPHALT_EDGE;
    ctx.lineWidth = 3;
    for (const side of [1, -1]) {
      ctx.beginPath();
      for (let i = 0; i <= SAMPLES; i++) {
        const p = pts[i % SAMPLES];
        const nx = -Math.sin(p.angle) * side;
        const ny = Math.cos(p.angle) * side;
        const x = p.x + nx * (TRACK_HALF - 4);
        const y = p.y + ny * (TRACK_HALF - 4);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Boost pads: cyan chevrons across the road.
    for (const b of t.boosts) {
      const p = t.pointAt(b.index);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = '#19c8f5';
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        ctx.moveTo(-14 + k * 16, -30); ctx.lineTo(2 + k * 16, 0); ctx.lineTo(-14 + k * 16, 30);
        ctx.lineTo(-6 + k * 16, 30); ctx.lineTo(10 + k * 16, 0); ctx.lineTo(-6 + k * 16, -30);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    // Start/finish: checkered band across the road.
    const s = t.pointAt(t.startIndex);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    const sq = 8;
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 12; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(-sq + r * sq, -TRACK_HALF + c * (TRACK_HALF * 2 / 12), sq, TRACK_HALF * 2 / 12 + 0.5);
      }
    }
    ctx.restore();
  }

  drawSkids(ctx, fx) {
    ctx.lineCap = 'round';
    for (const s of fx.skids) {
      ctx.strokeStyle = `rgba(15,15,15,${s.a})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    }
  }

  drawSmoke(ctx, fx) {
    for (const p of fx.smoke) {
      ctx.fillStyle = `rgba(230,230,230,${p.a * 0.55})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  drawSpeedStreaks(ctx, player) {
    const v = Math.abs(player.speed);
    if (v < 330 || player.offTrack) return;
    const n = Math.floor((v - 330) / 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(player.vy, player.vx) + (Math.random() - 0.5) * 1.1;
      const d = 60 + Math.random() * 130;
      const x = player.x + Math.cos(a) * d;
      const y = player.y + Math.sin(a) * d;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - Math.cos(a) * 26, y - Math.sin(a) * 26);
      ctx.stroke();
    }
  }

  drawHUD(ctx, race, flashMsg) {
    const p = race.player;
    ctx.textBaseline = 'alphabetic';
    // Top bar.
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.fillRect(0, 0, WORLD_W, 62);
    ctx.fillStyle = '#f5f2e8';
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(p.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 18, 40);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = '#c9d2de';
    ctx.fillText(`TIME ${Race.formatTime(race.raceTime)}`, 170, 38);
    ctx.fillText(`BEST ${Race.formatTime(race.bestLap)}`, 330, 38);
    // Position, top-right, big.
    const pos = race.playerPosition;
    ctx.textAlign = 'right';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.fillStyle = pos === 1 ? '#ffd94a' : pos <= 3 ? '#f5f2e8' : '#c9d2de';
    ctx.fillText(ordinal(pos), WORLD_W - 18, 42);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#c9d2de';
    ctx.fillText('of 6', WORLD_W - 108, 38);
    // Speed, bottom-right.
    ctx.textAlign = 'right';
    ctx.fillStyle = p.boosting ? '#37d6ff' : '#ffffff';
    ctx.font = 'bold 52px system-ui, sans-serif';
    ctx.fillText(String(p.kmh), WORLD_W - 24, WORLD_H - 26);
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = '#c9d2de';
    ctx.fillText('km/h', WORLD_W - 24, WORLD_H - 62);
    // Throttle bar under the speed.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(WORLD_W - 184, WORLD_H - 18, 160, 8);
    ctx.fillStyle = p.boosting ? '#37d6ff' : '#2fae5f';
    ctx.fillRect(WORLD_W - 184, WORLD_H - 18, 160 * Math.min(1, Math.abs(p.speed) / 432), 8);
    // Controls hint, bottom-left.
    ctx.textAlign = 'left';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(245,242,232,0.85)';
    ctx.fillText('↑/W accelerate   ↓/S brake   ← → steer   P pause   R restart   M sound', 16, WORLD_H - 22);
    // Off-track warning.
    if (p.offTrack && race.state === 'racing') {
      ctx.textAlign = 'center';
      ctx.font = 'bold 26px system-ui, sans-serif';
      ctx.fillStyle = Math.floor(performance.now() / 250) % 2 === 0 ? '#ffb02e' : '#ffffff';
      ctx.fillText('OFF TRACK — SLOWING DOWN', WORLD_W / 2, 100);
    }
    if (flashMsg) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px system-ui, sans-serif';
      ctx.fillStyle = '#ffd94a';
      ctx.fillText(flashMsg, WORLD_W / 2, 140);
    }
  }

  drawCountdown(ctx, race) {
    const c = race.countdown;
    let text = '';
    let sub = '';
    if (c > 2.9) { text = '3'; sub = 'GET READY'; }
    else if (c > 1.9) { text = '2'; }
    else if (c > 0.9) { text = '1'; }
    else { text = 'GO!'; sub = ''; }
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,14,20,0.55)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.fillStyle = text === 'GO!' ? '#2fae5f' : '#ffffff';
    ctx.font = 'bold 150px system-ui, sans-serif';
    ctx.fillText(text, WORLD_W / 2, WORLD_H / 2 + 40);
    ctx.fillStyle = '#f5f2e8';
    ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.fillText('SUNSET RIDGE GRAND PRIX', WORLD_W / 2, WORLD_H / 2 - 120);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#c9d2de';
    ctx.fillText(sub || '3 LAPS  ·  6 CARS  ·  FIRST TO THE FLAG WINS', WORLD_W / 2, WORLD_H / 2 + 100);
  }

  drawResults(ctx, race) {
    ctx.fillStyle = 'rgba(8,12,18,0.62)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    const pos = race.playerPosition;
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? '#ffd94a' : '#ffffff';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(pos === 1 ? 'YOU WIN!' : `FINISHED ${ordinal(pos).toUpperCase()}`, WORLD_W / 2, 150);
    ctx.fillStyle = '#c9d2de';
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillText(`Total time ${Race.formatTime(race.raceTime)}   ·   Best lap ${Race.formatTime(race.bestLap)}`, WORLD_W / 2, 190);
    // Standings table.
    const x0 = WORLD_W / 2 - 260;
    let y = 250;
    ctx.font = 'bold 22px system-ui, sans-serif';
    for (const r of race.results) {
      ctx.textAlign = 'left';
      ctx.fillStyle = r.color;
      ctx.fillRect(x0, y - 18, 18, 18);
      ctx.fillStyle = r.isPlayer ? '#ffd94a' : '#f5f2e8';
      ctx.fillText(`${r.pos}.  ${r.name}${r.isPlayer && r.name !== 'YOU' ? '  (YOU)' : ''}`, x0 + 30, y);
      ctx.textAlign = 'right';
      ctx.fillText(Race.formatTime(r.time), x0 + 520, y);
      y += 36;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.fillText('Press R to race again', WORLD_W / 2, y + 30);
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(8,12,18,0.6)';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px system-ui, sans-serif';
    ctx.fillText('PAUSED', WORLD_W / 2, WORLD_H / 2);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#c9d2de';
    ctx.fillText('P to resume  ·  R to restart', WORLD_W / 2, WORLD_H / 2 + 44);
  }
}
