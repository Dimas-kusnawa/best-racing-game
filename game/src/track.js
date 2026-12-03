// track.js — the Sunset Ridge circuit: centreline spline, kerbs, boost pads,
// start/finish line, and the "where am I on the track?" queries the cars use.
//
// The track is a closed Catmull-Rom loop through hand-placed control points.
// Everything is in canvas pixels (1280x720 world); the whole circuit fits on
// screen, so one screenshot shows the full track, every car and the HUD.

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const TRACK_HALF = 46; // half the asphalt width in px
export const SAMPLES = 720; // centreline samples around the loop

// Control points, in order around the lap. The shape is the point of the game:
// a long start straight, a fast right-hand sweeper, a top straight with a kink,
// a tight hairpin on the left, and a chicane back onto the straight.
const CONTROL = [
  [330, 598], // start straight, bottom-left
  [560, 626],
  [760, 628], // start/finish line sits near here
  [990, 612],
  [1150, 540], // fast sweeper, right side
  [1186, 400],
  [1130, 268],
  [1000, 196], // top-right corner
  [800, 158], // top straight
  [640, 188], // kink
  [470, 152],
  [310, 208], // hairpin entry
  [176, 318], // hairpin
  [186, 470],
  [238, 566], // chicane
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    this.points = []; // {x, y, angle, curve}
    const n = CONTROL.length;
    const per = SAMPLES / n;
    for (let i = 0; i < n; i++) {
      const p0 = CONTROL[(i - 1 + n) % n];
      const p1 = CONTROL[i];
      const p2 = CONTROL[(i + 1) % n];
      const p3 = CONTROL[(i + 2) % n];
      for (let j = 0; j < per; j++) {
        const [x, y] = catmullRom(p0, p1, p2, p3, j / per);
        this.points.push({ x, y, angle: 0, curve: 0 });
      }
    }
    // Tangent angle + curvature (signed turn rate) per sample.
    for (let i = 0; i < SAMPLES; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % SAMPLES];
      const c = this.points[(i + 2) % SAMPLES];
      a.angle = Math.atan2(b.y - a.y, b.x - a.x);
      let d = Math.atan2(c.y - b.y, c.x - b.x) - a.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      a.curve = d;
    }
    // Start/finish sits on the bottom straight, sample nearest (760, 628).
    this.startIndex = this.nearestIndex(760, 628);
    // Boost pads: one on the start straight, one on the top straight.
    this.boosts = [
      { index: (this.startIndex + 90) % SAMPLES, label: 'BOOST' },
      { index: this.nearestIndex(800, 158), label: 'BOOST' },
    ];
    // Decorative trees scattered off the asphalt (seeded, fixed positions).
    this.trees = this.scatterTrees();
    // Kerb runs: stretches where the road bends hard get red/white kerbs.
    this.kerbs = [];
    for (let i = 0; i < SAMPLES; i++) {
      if (Math.abs(this.points[i].curve) > 0.0045) this.kerbs.push(i);
    }
  }

  scatterTrees() {
    let seed = 20261202;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const trees = [];
    let guard = 0;
    while (trees.length < 46 && guard++ < 4000) {
      const x = 30 + rnd() * (WORLD_W - 60);
      const y = 84 + rnd() * (WORLD_H - 110);
      if (this.nearestDistance(x, y) < TRACK_HALF + 34) continue;
      if (trees.some((t) => (t.x - x) ** 2 + (t.y - y) ** 2 < 34 * 34)) continue;
      trees.push({ x, y, r: 9 + rnd() * 7, hue: rnd() });
    }
    return trees;
  }

  nearestIndex(x, y) {
    let best = 0;
    let bd = Infinity;
    for (let i = 0; i < SAMPLES; i++) {
      const p = this.points[i];
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  nearestDistance(x, y) {
    const i = this.nearestIndex(x, y);
    const p = this.points[i];
    return Math.hypot(p.x - x, p.y - y);
  }

  // Full track query for a car: nearest sample, lateral offset, on/off track.
  locate(x, y) {
    const i = this.nearestIndex(x, y);
    const p = this.points[i];
    const dx = x - p.x;
    const dy = y - p.y;
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    return { index: i, lateral: dx * nx + dy * ny, dist: Math.hypot(dx, dy), onTrack: Math.hypot(dx, dy) <= TRACK_HALF };
  }

  pointAt(index) {
    return this.points[((index % SAMPLES) + SAMPLES) % SAMPLES];
  }

  // Signed distance along the loop from sample a to sample b (forward).
  forward(a, b) {
    return ((b - a) % SAMPLES + SAMPLES) % SAMPLES;
  }

  // Curvature a few samples ahead of index — the AI brakes for this.
  curveAhead(index, look) {
    let sum = 0;
    for (let k = 0; k < look; k++) sum += Math.abs(this.points[(index + k) % SAMPLES].curve);
    return sum / look;
  }

  onBoost(index) {
    for (const b of this.boosts) {
      if (this.forward(b.index, index) < 26) return true;
    }
    return false;
  }
}
