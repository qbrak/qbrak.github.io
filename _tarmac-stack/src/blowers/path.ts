/**
 * The road the snow blowers clear, in the airport's frame (x west, z north, metres): the taxiway past the ramp, up the link beside it,
 * west along the long runway, and back over a crossing that no aircraft uses. The lines follow the mapped taxiways and runway.
 */
export type P2 = [number, number];
/** Parts of the road that only one may use at a time. The names are those of the live traffic. */ export type Part = 'gates' | 'front' | 'link' | 'runway';
/** The long runway's middle line: it rises to the north as it goes west. */ export const runwayZ = (x: number) => 48.3 + (x + 590.2) * (845 - 48.3) / (1409.3 + 590.2);
/** Where the convoy waits: on the crossing between the terminal and the runway, clear of both. */ const WAIT: P2 = [521, 393];
const POINTS: P2[] = [WAIT, [560.4, 293.6], [229.5, 160.9], [205, 153.4], [180.8, 147.6], [133.7, 142.8], [-3, 143.2], [-33.9, 138], [-80.1, 120.8], [-99.7, 119.4], [-117.8, 124.8], [-132.1, 135.3], [-141.6, 148.8], [-153.4, 177], [-154.9, 193.1], [-152.9, 203.1], [-144.4, 218.6], [-129.3, runwayZ(-129.3)], [483, runwayZ(483)], WAIT];
const STEP = 2;

/** The loop as points two metres apart with rounded corners. */
export class Loop {
  readonly x: number[] = []; readonly z: number[] = []; readonly length: number;
  /** Where each part begins and ends along the loop. */ readonly parts: { part: Part; a: number; b: number }[];
  constructor() {
    const fine: P2[] = [POINTS[0]], put = (p: P2) => { const q = fine[fine.length - 1], n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 0.5); for (let i = 1; i <= n; i++) fine.push([q[0] + (p[0] - q[0]) * i / n, q[1] + (p[1] - q[1]) * i / n]); };
    for (let i = 1; i < POINTS.length - 1; i++) {
      const [a, b, c] = [POINTS[i - 1], POINTS[i], POINTS[i + 1]], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), u = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], v = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc], half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2, d = Math.min(32 / Math.tan(half), la * 0.49, lc * 0.49);
      const p: P2 = [b[0] + u[0] * d, b[1] + u[1] * d], q: P2 = [b[0] + v[0] * d, b[1] + v[1] * d]; put(p); for (let k = 1; k <= 12; k++) { const t = k / 12, e = (1 - t) ** 2, f = 2 * t * (1 - t), g = t * t; put([p[0] * e + b[0] * f + q[0] * g, p[1] * e + b[1] * f + q[1] * g]); }
    }
    put(POINTS[POINTS.length - 1]);
    let s = 0, next = 0; fine.forEach((p, i) => { if (i) s += Math.hypot(p[0] - fine[i - 1][0], p[1] - fine[i - 1][1]); if (s >= next) { this.x.push(p[0]); this.z.push(p[1]); next += STEP; } }); this.length = (this.x.length - 1) * STEP;
    const at = (p: P2) => { let best = Infinity, k = 0; for (let i = 0; i < this.x.length; i++) { const q = Math.hypot(this.x[i] - p[0], this.z[i] - p[1]); if (q < best) { best = q; k = i; } } return k * STEP; };
    const gates = at([560, 293]) - 34, front = at([232, 162]), link = at([-126, 131]), /* Well short of the runway, so that a wing passes in front of them. */ runway = at([-153, 175]), off = at([483, runwayZ(483)]) + 38;
    this.parts = [{ part: 'gates', a: gates, b: front }, { part: 'front', a: front, b: link }, { part: 'link', a: link, b: runway }, { part: 'runway', a: runway, b: off }];
  }
  /** Point `side` metres left of the line at `s`, and which way the line runs there. Writes into `out`. */
  at(s: number, side: number, out: { x: number; z: number; yaw: number }) {
    const f = Math.max(0, Math.min(this.length - 0.001, s)) / STEP, i = Math.min(Math.floor(f), this.x.length - 2), t = f - i, n = this.x.length - 1, a = Math.max(0, i - 2), b = Math.min(n, a + 1), c = Math.min(n, i + 3), d = Math.max(0, c - 1), dx = (this.x[d] - this.x[a]) * (1 - t) + (this.x[c] - this.x[b]) * t, dz = (this.z[d] - this.z[a]) * (1 - t) + (this.z[c] - this.z[b]) * t, l = Math.hypot(dx, dz);
    // Left of heading (dx, dz) is (dz, -dx), as x is west and z is north.
    out.x = this.x[i] + (this.x[i + 1] - this.x[i]) * t + dz / l * side; out.z = this.z[i] + (this.z[i + 1] - this.z[i]) * t - dx / l * side; out.yaw = Math.atan2(-dz, dx); return out;
  }
  /** Speed for the bends between here and `ahead` metres further on, m/s, for a gentle push to the side. */
  bend(s: number, ahead: number) { let v = 99; for (let q = s; q <= s + ahead; q += 4) { const i = Math.max(3, Math.min(this.x.length - 4, Math.round(q / STEP))), a = Math.atan2(this.z[i] - this.z[i - 3], this.x[i] - this.x[i - 3]), b = Math.atan2(this.z[i + 3] - this.z[i], this.x[i + 3] - this.x[i]), k = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / (3 * STEP); v = Math.min(v, Math.sqrt(0.9 / Math.max(k, 1e-3))); } return v; }
  range(part: Part) { return this.parts.find(p => p.part === part)!; }
}
