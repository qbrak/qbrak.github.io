/**
 * The one shared layer of snow on the ramp. No drawing code, so it also runs in tests and bots.
 *
 * Three kinds lie on top of each other in every 25 cm cell:
 * - loose snow: `powder` as it fell, light and deep, and `heap`, the same snow after something pushed or threw it;
 * - `pack`: what tyres make of loose snow. Hard, a few centimetres at most, and a cutting edge can still scrape it;
 * - `ice`: a glaze from 0 to 1. Spinning or passing tyres polish pack into it, and scraping pack leaves some behind.
 *
 * Metres are the job's own: x west, z north, the same as `TowWorld`. Nothing in `read`, `press`, `take` and `add` allocates.
 * Densities, grip and drag are estimates.
 */
export const CELL = 0.25;
/** Tyre marks are kept finer than the snow itself. */ export const FINE = 4;
/** Tiles for drawing and sliding, in cells. */ export const TILE = 16;
/** kg/m3 */ export const DENSITY = { powder: 100, heap: 200, pack: 520 };
const TO_HEAP = DENSITY.powder / DENSITY.heap, TO_PACK = DENSITY.powder / DENSITY.pack, HEAP_PACK = DENSITY.heap / DENSITY.pack;
/** Friction of each surface for rubber tyres. */ export const MU = { bare: 0.8, powder: 0.36, pack: 0.31, ice: 0.13 };
/** Steepest slope loose snow holds, and how high a clean cut through undisturbed powder stands by itself, metres. */ const SLOPE = 0.84, CUT = 0.14;
/** Snow packed thicker than this bonds under tyres and turns to ice, metres, and how fast. A blade's film is thinner. One pass packs it, the second makes it hard, after four or five it is a glaze. */ export const PACKED = 0.013, BONDS = 0.07;
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

export type Kind = 'bare' | 'powder' | 'pack' | 'ice';
export interface Footing {
  /** Friction, and rolling drag as a share of the load, for `solveTyre`. */ mu: number; rolling: number;
  /** Loose snow, powder and heap together, metres. */ depth: number; /** Packed snow, metres. */ pack: number; /** 0 to 1. */ ice: number;
  /** What a wheel mostly stands on. */ kind: Kind;
}
/** How much of the film each 6 cm of a cutting edge leaves behind, 0 to 1: worn spots leave streaks. */
const WEAR = Float32Array.from({ length: 256 }, (_, i) => { const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin((i >> 2) * 78.233) * 12543.21, f = a - Math.floor(a), g = b - Math.floor(b); return clamp(f * f * 0.8 + (g > 0.6 ? 0.45 : 0), 0, 1); });
export const footing = (): Footing => ({ mu: MU.bare, rolling: 0.012, depth: 0, pack: 0, ice: 0, kind: 'bare' });
export interface Mix { /** Metres. */ powder?: number; heap?: number; pack?: number; /** 0 to 1. */ ice?: number }
/** A turned rectangle: middle, size along x and z before turning, and how far the edge fades. */
export interface Patch { x: number; z: number; w: number; d: number; yaw?: number; soft?: number }
/** The scoop's cutting edge: middle, heading, half its width, and height above the pavement. */
export interface Edge { x: number; z: number; yaw: number; half: number; bottom: number; /** How high snow can stand in front before it spills over. */ tall: number; /** Side plates that reach this far ahead of the edge and keep the snow in, metres. */ plate?: number; /** Share of the snow near its ends that slips out past them and stays behind as a ridge, 0 to 1. */ leak?: number }

export class SnowLayer {
  readonly nx: number; readonly nz: number; readonly powder: Float32Array; readonly heap: Float32Array; readonly pack: Float32Array; readonly ice: Float32Array;
  /** How far tyres pressed the loose snow down, metres. Only for drawing: the ruts themselves are in `marks`. */ readonly dent: Float32Array;
  /** Tyre marks, four to a cell each way: how hard the snow was pressed, 0 to 255. */ readonly marks: Uint8Array;
  /** Tiles to draw again: 1 snow, 2 marks, 4 before all others, because a machine works there. The drawing code clears them. */ readonly stale: Uint8Array; readonly tx: number; readonly tz: number;
  /** m3 of heaped snow that went over the edge of the layer. */ gone = 0;
  /** Amounts of the last `take`, m3 as they lay. */ readonly taken = { powder: 0, heap: 0, pack: 0 };
  private hot: Uint8Array; private wall: Uint8Array; private walls: number[] = []; private flip = 0; private slice = 0; private seed = 7;
  /** Covers x0 to x0 + w and z0 to z0 + d. */
  constructor(readonly x0: number, readonly z0: number, w: number, d: number) {
    this.tx = Math.ceil(w / CELL / TILE); this.tz = Math.ceil(d / CELL / TILE); this.nx = this.tx * TILE; this.nz = this.tz * TILE; const n = this.nx * this.nz, t = this.tx * this.tz;
    this.powder = new Float32Array(n); this.heap = new Float32Array(n); this.pack = new Float32Array(n); this.ice = new Float32Array(n); this.dent = new Float32Array(n); this.wall = new Uint8Array(n); this.marks = new Uint8Array(n * FINE * FINE); this.hot = new Uint8Array(t); this.stale = new Uint8Array(t).fill(3);
  }
  get width() { return this.nx * CELL; } get depth() { return this.nz * CELL; }
  private rnd() { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }
  private mark(i: number, j: number, what = 1) { this.stale[((j / TILE) | 0) * this.tx + ((i / TILE) | 0)] |= what | 4; }
  private heat(i: number, j: number) { this.hot[((j / TILE) | 0) * this.tx + ((i / TILE) | 0)] = 24; }
  index(x: number, z: number) { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i; }
  inside(x: number, z: number) { return this.index(x, z) >= 0; }
  /** Loose snow at a point, metres. */ depthAt(x: number, z: number) { const k = this.index(x, z); return k < 0 ? 0 : this.powder[k] + this.heap[k]; }

  /** What a tyre finds at a point. Writes into `out` and returns it. Outside the layer it is bare. */
  read(x: number, z: number, out: Footing): Footing {
    const u = (x - this.x0) / CELL - 0.5, v = (z - this.z0) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v);
    let loose = 0, pack = 0, ice = 0;
    if (i >= 0 && j >= 0 && i < this.nx - 1 && j < this.nz - 1) {
      const p = u - i, q = v - j, k = j * this.nx + i, a = (1 - p) * (1 - q), b = p * (1 - q), c = (1 - p) * q, d = p * q, n = k + this.nx, P = this.powder, H = this.heap, K = this.pack, I = this.ice;
      loose = (P[k] + H[k]) * a + (P[k + 1] + H[k + 1]) * b + (P[n] + H[n]) * c + (P[n + 1] + H[n + 1]) * d; pack = K[k] * a + K[k + 1] * b + K[n] * c + K[n + 1] * d; ice = I[k] * a + I[k + 1] * b + I[n] * c + I[n + 1] * d;
    }
    const hard = Math.min(1, pack / 0.006), soft = Math.min(1, loose / 0.03); let mu = MU.bare + (MU.pack - MU.bare) * hard; mu += (MU.ice - mu) * ice; mu += (MU.powder - mu) * soft * (1 - 0.45 * ice);
    out.mu = mu; out.rolling = 0.012 + 0.006 * hard + 0.42 * Math.min(loose, 0.6); out.depth = loose; out.pack = pack; out.ice = ice; out.kind = loose > 0.025 ? 'powder' : ice > 0.45 ? 'ice' : pack > 0.003 ? 'pack' : 'bare'; return out;
  }

  /**
   * One tyre rolling from (x0, z0) to (x1, z1) in `dt` seconds: `width` in metres, `load` in newtons, `slip` how fast the tread
   * slides over the snow, m/s. Presses a rut, turns powder into pack, digs and throws when it spins, and polishes pack into ice.
   */
  press(x0: number, z0: number, x1: number, z1: number, width: number, load: number, slip = 0, dt = 1 / 60) {
    if (!(load > 0)) return; const len = Math.hypot(x1 - x0, z1 - z0), r = width / 2, go = Math.min(len, 1.5) + 0.12, n = Math.max(1, Math.ceil(go / 0.18)), dx = len > 1e-5 ? (x1 - x0) / len : 1, dz = len > 1e-5 ? (z1 - z0) / len : 0;
    // A heavier tyre leaves less of the powder standing. Rolling presses, standing still does not press twice.
    const firm = clamp(load / (width * 45000), 0.35, 1), roll = 1 - Math.exp(-Math.min(1, len / (n * CELL)) * 2.6 * firm), rub = slip * dt;
    for (let s = 0; s < n; s++) {
      const t = (s + 0.5) / n, cx = x0 + (x1 - x0) * t, cz = z0 + (z1 - z0) * t, i0 = Math.max(1, Math.floor((cx - r - this.x0) / CELL - 0.5)), i1 = Math.min(this.nx - 2, Math.ceil((cx + r - this.x0) / CELL - 0.5)), j0 = Math.max(1, Math.floor((cz - r - this.z0) / CELL - 0.5)), j1 = Math.min(this.nz - 2, Math.ceil((cz + r - this.z0) / CELL - 0.5));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const ax = this.x0 + (i + 0.5) * CELL - cx, az = this.z0 + (j + 0.5) * CELL - cz, over = Math.abs(ax * -dz + az * dx), cov = clamp((r - over) / CELL + 0.5, 0, 1), along = Math.abs(ax * dx + az * dz); if (cov <= 0 || along > CELL) continue; const k = j * this.nx + i;
        const loose = this.powder[k] + this.heap[k], w = roll * cov;
        if (loose > 0.0005) {
          const a = this.powder[k] * w, b = this.heap[k] * w * 0.6; this.powder[k] -= a; this.heap[k] -= b; this.dent[k] += a + b;
          // Some of it squeezes out to the sides as a low rim, the rest packs down.
          const out = a * 0.12 * TO_HEAP + b * 0.12, side = (ax * -dz + az * dx) >= 0 ? 1 : -1, t2 = this.index(cx + ax - dz * side * (r + 0.2), cz + az + dx * side * (r + 0.2)); if (t2 >= 0) { this.heap[t2] += out; this.mark(t2 % this.nx, (t2 / this.nx) | 0); }
          this.pack[k] = Math.min(0.09, this.pack[k] + a * 0.88 * TO_PACK + b * 0.88 * HEAP_PACK); this.ice[k] *= 1 - 0.5 * w * Math.min(1, loose / 0.05); this.mark(i, j);
          if (rub > 0.004) { const dig = Math.min(0.5, rub * 0.9 / n) * cov * loose, back = this.index(cx + ax + (this.rnd() - 0.5) * 1.6, cz + az + (this.rnd() - 0.5) * 1.6); if (back >= 0 && dig > 0) { const p = Math.min(dig, this.powder[k]); this.powder[k] -= p; const h = Math.min(dig - p, this.heap[k]); this.heap[k] -= h; this.heap[back] += p * TO_HEAP + h; this.mark(back % this.nx, (back / this.nx) | 0); } }
        }
        if (this.pack[k] > 0.002 && loose < 0.05 && this.ice[k] < 1) { const was = this.ice[k]; this.ice[k] = Math.min(1, was + cov * (rub * 0.5 / n + (this.pack[k] > PACKED ? BONDS : 0.008) * roll * firm)); if (((was * 32) | 0) !== ((this.ice[k] * 32) | 0)) this.mark(i, j); }
      }
    }
    this.scratch(x0, z0, x1, z1, r, len, dx, dz, Math.min(255, 150 * firm + 50 + rub * 900));
  }
  /** A boot comes down: a print, and some of the loose snow under it is packed. */
  print(x: number, z: number, yaw: number) {
    const k = this.index(x, z); if (k < 0) return; const c = Math.cos(yaw), s = -Math.sin(yaw), a = this.powder[k] * 0.3, b = this.heap[k] * 0.18; if (a + b < 0.0008) return; this.powder[k] -= a; this.heap[k] -= b; this.dent[k] += a + b; this.pack[k] = Math.min(0.09, this.pack[k] + a * TO_PACK + b * HEAP_PACK); this.mark(k % this.nx, (k / this.nx) | 0);
    this.scratch(x - c * 0.12, z - s * 0.12, x + c * 0.12, z + s * 0.12, 0.085, 0.24, c, s, 205);
  }
  /** Draw the mark of a tyre into the fine picture. */
  private scratch(x0: number, z0: number, x1: number, z1: number, r: number, len: number, dx: number, dz: number, v: number) {
    const f = CELL / FINE, W = this.nx * FINE, D = this.nz * FINE, i0 = Math.max(0, Math.floor((Math.min(x0, x1) - r - this.x0) / f)), i1 = Math.min(W - 1, Math.ceil((Math.max(x0, x1) + r - this.x0) / f)), j0 = Math.max(0, Math.floor((Math.min(z0, z1) - r - this.z0) / f)), j1 = Math.min(D - 1, Math.ceil((Math.max(z0, z1) + r - this.z0) / f)); if (len > 1.5) return;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const ax = this.x0 + (i + 0.5) * f - x0, az = this.z0 + (j + 0.5) * f - z0, along = ax * dx + az * dz, over = Math.abs(ax * -dz + az * dx); if (along < -0.08 || along > len + 0.08 || over > r) continue; const e = over > r - f ? 0.6 : 1, k = j * W + i, q = v * e; if (q > this.marks[k]) { this.marks[k] = q; this.mark((i / FINE) | 0, (j / FINE) | 0, 2); } }
  }

  /** Remove loose snow under a turned rectangle, `length` along `yaw`. Returns the m3 taken as it lay; `taken` has powder and heap apart. With `packed` it also takes packed snow. With `film` it leaves that much of the snow behind as a streaked film, metres of pack. */
  take(x: number, z: number, yaw: number, width: number, length: number, share = 1, packed = 0, film = 0): number {
    const c = Math.cos(yaw), s = -Math.sin(yaw), R = (width + length) / 2, T = this.taken; T.powder = T.heap = T.pack = 0;
    const i0 = Math.max(0, Math.floor((x - R - this.x0) / CELL)), i1 = Math.min(this.nx - 1, Math.ceil((x + R - this.x0) / CELL)), j0 = Math.max(0, Math.floor((z - R - this.z0) / CELL)), j1 = Math.min(this.nz - 1, Math.ceil((z + R - this.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ax = this.x0 + (i + 0.5) * CELL - x, az = this.z0 + (j + 0.5) * CELL - z, u = Math.abs(ax * c + az * s), w = Math.abs(-ax * s + az * c), q = clamp((length / 2 - u) / CELL + 0.5, 0, 1) * clamp((width / 2 - w) / CELL + 0.5, 0, 1) * share; if (q <= 0) continue;
      const k = j * this.nx + i, a = this.powder[k] * q, b = this.heap[k] * q, p = Math.max(0, this.pack[k] - film) * q * packed; if (a + b + p < 1e-5) continue; this.powder[k] -= a; this.heap[k] -= b; this.pack[k] -= p; this.dent[k] *= 1 - q; T.powder += a; T.heap += b; T.pack += p; this.mark(i, j); this.heat(i, j); this.wipe(i, j);
      if (film > 0 && q > 0.3) { const f = film * (0.35 + 0.65 * WEAR[(Math.round((-ax * s + az * c) / (CELL / FINE)) + 128) & 255]) - this.pack[k]; if (f > 0) { const l = Math.min(b, f / HEAP_PACK), o = Math.min(a, Math.max(0, f - l * HEAP_PACK) / TO_PACK); T.heap -= l; T.powder -= o; this.pack[k] += l * HEAP_PACK + o * TO_PACK; } this.streak(i, j, { x, z }, c, s); }
    }
    const A = CELL * CELL; T.powder *= A; T.heap *= A; T.pack *= A; return T.powder + T.heap + T.pack;
  }
  /** Drop snow round a point, thickest in the middle. `volume` is m3 of that kind. It slides if it lands too steep. */
  add(x: number, z: number, radius: number, volume: number, kind: 'powder' | 'heap' = 'heap') {
    const to = kind === 'powder' ? this.powder : this.heap, R = Math.max(radius, CELL), i0 = Math.floor((x - R - this.x0) / CELL), i1 = Math.ceil((x + R - this.x0) / CELL), j0 = Math.floor((z - R - this.z0) / CELL), j1 = Math.ceil((z + R - this.z0) / CELL); let sum = 0;
    for (let pass = 0; pass < 2; pass++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const w = 1 - Math.hypot(this.x0 + (i + 0.5) * CELL - x, this.z0 + (j + 0.5) * CELL - z) / R; if (w <= 0) continue; if (!pass) { sum += w; continue; } const v = volume * w / sum; if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) { this.gone += v * (kind === 'powder' ? TO_HEAP : 1); continue; } to[j * this.nx + i] += v / (CELL * CELL); this.mark(i, j); this.heat(i, j);
    }
    if (sum === 0) { const k = this.index(x, z); if (k >= 0) { to[k] += volume / (CELL * CELL); this.mark(k % this.nx, (k / this.nx) | 0); this.heat(k % this.nx, (k / this.nx) | 0); } else this.gone += volume * (kind === 'powder' ? TO_HEAP : 1); }
  }
  /** Press the loose snow of one cell down by that much, in place: it gets denser, not less. */
  squash(k: number, by: number) { const p = Math.min(this.powder[k], by / (1 - TO_HEAP)); if (p <= 0) return; this.powder[k] -= p; this.heap[k] += p * TO_HEAP; this.dent[k] += p * (1 - TO_HEAP); this.mark(k % this.nx, (k / this.nx) | 0); }
  /** Set what lies in an area, or everywhere. Kinds left out stay as they are. */
  fill(m: Mix, p?: Patch) {
    const c = Math.cos(p?.yaw ?? 0), s = -Math.sin(p?.yaw ?? 0), soft = Math.max(p?.soft ?? 0, CELL);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const k = j * this.nx + i; let q = 1; if (p) { const ax = this.x0 + (i + 0.5) * CELL - p.x, az = this.z0 + (j + 0.5) * CELL - p.z; q = clamp((p.w / 2 - Math.abs(ax * c + az * s)) / soft + 0.5, 0, 1) * clamp((p.d / 2 - Math.abs(-ax * s + az * c)) / soft + 0.5, 0, 1); if (q <= 0) continue; }
      if (m.powder !== undefined) this.powder[k] += (m.powder - this.powder[k]) * q; if (m.heap !== undefined) this.heap[k] += (m.heap - this.heap[k]) * q; if (m.pack !== undefined) this.pack[k] += (m.pack - this.pack[k]) * q; if (m.ice !== undefined) this.ice[k] += (m.ice - this.ice[k]) * q; if (q > 0.5) this.wipe(i, j);
    }
    this.stale.fill(3);
  }
  /** Bare pavement everywhere. */ clear() { this.fill({ powder: 0, heap: 0, pack: 0, ice: 0 }); this.gone = 0; }
  private wipe(i: number, j: number) { this.dent[j * this.nx + i] = 0; const W = this.nx * FINE; let any = false; for (let b = 0; b < FINE; b++) { const o = (j * FINE + b) * W + i * FINE; for (let a = 0; a < FINE; a++) if (this.marks[o + a]) { this.marks[o + a] = 0; any = true; } } if (any) this.mark(i, j, 2); }
  /** Snowfall, metres of powder in this frame. Spread over a few frames, so call it every frame. */
  fall(depth: number) {
    const N = this.tz, t = this.slice = (this.slice + 1) % N, a = t * TILE * this.nx, b = a + TILE * this.nx, add = depth * N; if (add <= 0) return; for (let k = a; k < b; k++) this.powder[k] += add;
    const f = FINE * FINE, fade = Math.min(1, add / 0.06), n = b * f; for (let k = a; k < b; k++) this.dent[k] *= 1 - fade; if (fade > 0.002) for (let k = a * f; k < n; k++) if (this.marks[k]) this.marks[k] *= 1 - fade; for (let i = 0; i < this.tx; i++) this.stale[t * this.tx + i] |= fade > 0.002 ? 3 : 1;
  }

  /**
   * The scoop moved from `a` to `b` with its edge near the pavement. Snow the edge passed over goes into the scoop as far as there is
   * `room` (m3 of heaped snow); the rest is pushed ahead. Returns the m3 that went in. The slower the edge, the more packed snow it lifts.
   */
  scoop(a: Edge, b: Edge, speed: number, room: number): number {
    for (const k of this.walls) this.wall[k] = 0; this.walls.length = 0; if (b.bottom > 0.5) return 0;
    const ca = Math.cos(a.yaw), sa = -Math.sin(a.yaw), cb = Math.cos(b.yaw), sb = -Math.sin(b.yaw), R = b.half + 1.4, A = CELL * CELL, i0 = Math.max(0, Math.floor((b.x - R - this.x0) / CELL)), i1 = Math.min(this.nx - 1, Math.ceil((b.x + R - this.x0) / CELL)), j0 = Math.max(0, Math.floor((b.z - R - this.z0) / CELL)), j1 = Math.min(this.nz - 1, Math.ceil((b.z + R - this.z0) / CELL)); let got = 0;
    // Slow and pressed down it lifts nearly all of the packed snow, at a trot it skips over.
    const plate = b.plate ?? 0, bite = b.bottom < 0.03 ? clamp(1.12 - speed / 3.8, 0.06, 0.97) : 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = this.x0 + (i + 0.5) * CELL, z = this.z0 + (j + 0.5) * CELL, u = (x - b.x) * cb + (z - b.z) * sb, w = -(x - b.x) * sb + (z - b.z) * cb, cov = clamp((b.half - Math.abs(w)) / CELL + 0.5, 0, 1), k = j * this.nx + i;
      if (u > -1.0 && u <= 0 && cov > 0.5 || plate > 0 && u > 0 && u < plate && Math.abs(Math.abs(w) - b.half) < 0.19) { this.wall[k] = 1; this.walls.push(k); } if (cov <= 0) continue;
      if (u > 0 || (x - a.x) * ca + (z - a.z) * sa <= 0 || u < -1.2) continue; // Only cells the edge has just gone over.
      const keep = b.bottom > 0.03 ? b.bottom - 0.02 : 0, H = this.powder[k] + this.heap[k]; let vol = 0;
      // A cutting edge never leaves bare ground: a thin film stays, packed down hard, in streaks where the edge is worn. Slower leaves less.
      const at = (w / (CELL / FINE) + 128) & 255, wear = (WEAR[at] + WEAR[(at + 1) & 255] + WEAR[(at + 2) & 255] + WEAR[(at + 3) & 255]) / 4, film = keep ? 0 : (0.0018 + 0.0088 * wear) * clamp(0.6 + speed * 0.12, 0.65, 1.12);
      if (film > 0 && H * DENSITY.powder > film * DENSITY.pack && this.pack[k] < film) { const f = (film - this.pack[k]) * cov, need = f / TO_PACK, p = Math.min(this.powder[k], need), h = Math.min(this.heap[k], (need - p) * TO_HEAP); this.powder[k] -= p; this.heap[k] -= h; this.pack[k] += p * TO_PACK + h * HEAP_PACK; }
      if (H > keep) { const q = cov * (1 - keep / H), p = this.powder[k] * q, h = this.heap[k] * q; this.powder[k] -= p; this.heap[k] -= h; vol += p * TO_HEAP + h; }
      if (bite > 0 && this.pack[k] > film) { /* What has turned to ice the edge only chips at. */ const p = this.pack[k], off = (p - film) * bite * cov * (1 - 0.72 * this.ice[k]); this.pack[k] = p - off < 0.0004 ? 0 : p - off; vol += off / HEAP_PACK; /* Pack that sat long has bonded: a thin glaze stays on the pavement, and slow scraping thins that too. */ this.ice[k] = Math.max(this.ice[k] * (1 - 0.34 * bite * cov), Math.min(0.62, off * 22)); }
      else if (bite > 0 && this.ice[k] > 0) { this.ice[k] *= 1 - 0.34 * bite * cov; if (this.ice[k] < 0.05) this.ice[k] = 0; }
      if (vol > 0) {
        const inn = Math.min(vol * A, room - got); got += inn; let rest = vol - inn / A; this.mark(i, j); this.heat(i, j);
        const edge_ = b.half - Math.abs(w); if (b.leak && rest > 1e-6 && edge_ < 0.8) { const out = rest * b.leak, side = w >= 0 ? 1 : -1, far = (edge_ + 0.2 + this.rnd() * 0.45) * side, t = this.index(x - sb * far, z + cb * far); if (t >= 0) { this.heap[t] += out; rest -= out; this.mark(t % this.nx, (t / this.nx) | 0); this.heat(t % this.nx, (t / this.nx) | 0); } }
        if (rest > 1e-6) { const on = 0.2 + this.rnd() * (b.plate ? 1.1 : 0.45) - u; let t = this.index(x + cb * on, z + sb * on); if (t >= 0 && this.powder[t] + this.heap[t] > b.bottom + b.tall * (b.plate ? 1.3 : 1)) { const side = w >= 0 ? 1 : -1, far = (b.half - Math.abs(w) + 0.15 + this.rnd() * 0.5) * side; t = this.index(x - sb * far + cb * 0.2, z + cb * far + sb * 0.2); } if (t < 0) this.gone += rest * A; else { this.heap[t] += rest; this.mark(t % this.nx, (t / this.nx) | 0); this.heat(t % this.nx, (t / this.nx) | 0); } }
      }
      if (cov > 0.5) { this.wipe(i, j); if (film > 0 && this.pack[k] > 0.0008) this.streak(i, j, b, cb, sb); }
    }
    return got;
  }
  /** Fine lines along the way the edge went, for the picture. */
  private streak(i: number, j: number, b: { x: number; z: number }, c: number, s: number) {
    const f = CELL / FINE, W = this.nx * FINE; for (let q = 0; q < FINE; q++) for (let p = 0; p < FINE; p++) { const x = this.x0 + (i * FINE + p + 0.5) * f - b.x, z = this.z0 + (j * FINE + q + 0.5) * f - b.z, w = -x * s + z * c, v = WEAR[(Math.round(w / f) + 128) & 255]; this.marks[(j * FINE + q) * W + i * FINE + p] = 8 + 80 * v; /* Below what a tyre leaves, so that the two can be told apart. */ } this.mark(i, j, 2);
  }
  /** Weight of snow leaning on the edge from in front, as newtons of drag, and how full the front is, 0 to 1. */
  ahead(b: Edge, out: { force: number; turn: number; full: number }) {
    const c = Math.cos(b.yaw), s = -Math.sin(b.yaw), dw = 0.4, g = 9.81 * DENSITY.heap; let force = 0, turn = 0, full = 0, n = 0;
    for (let w = -b.half + dw / 2; w < b.half; w += dw) { let area = 0, deep = 0, face = 0; for (let u = 0.2; u < 2.9; u += 0.25) { const k = this.index(b.x + c * u - s * w, b.z + s * u + c * w); if (k < 0) continue; const h = Math.max(0, this.heap[k] + this.powder[k] * TO_HEAP - b.bottom); area += h * 0.25; if (u < 0.6) face = Math.max(face, h); if (u > 1.5 && u < 2.1) deep = Math.max(deep, h); } const f = (1.0 * g * area + 1.5 * g * deep * deep) * dw; force += f; turn += f * w; full += Math.min(1, face / b.tall); n++; }
    out.force = force; out.turn = turn; out.full = full / Math.max(1, n); return out;
  }

  /** Let steep snow slide. Call once or twice a frame; only tiles touched lately cost anything. */
  settle() {
    const { nx, nz, powder, heap, wall } = this, T = SLOPE * CELL, T2 = T * 1.414; this.flip ^= 1;
    for (let t = 0; t < this.hot.length; t++) {
      if (!this.hot[t]) continue; const ti = (t % this.tx) * TILE, tj = ((t / this.tx) | 0) * TILE, i0 = Math.max(1, ti), i1 = Math.min(nx - 2, ti + TILE - 1), j0 = Math.max(1, tj), j1 = Math.min(nz - 2, tj + TILE - 1); let any = false;
      for (let a = 0; a <= j1 - j0; a++) for (let b = 0; b <= i1 - i0; b++) {
        const i = this.flip ? i0 + b : i1 - b, j = this.flip ? j0 + a : j1 - a, k = j * nx + i; let H = powder[k] + heap[k]; if (H < T) continue;
        for (let q = 0; q < 8; q++) {
          const k2 = k + (q === 0 ? 1 : q === 1 ? -1 : q === 2 ? nx : q === 3 ? -nx : q === 4 ? nx + 1 : q === 5 ? nx - 1 : q === 6 ? -nx + 1 : -nx - 1); if (wall[k2]) continue; const over = H - powder[k2] - heap[k2] - (q < 4 ? T : T2); if (over <= 0.004) continue;
          let m = over * (q < 4 ? 0.3 : 0.2); const h = Math.min(m, heap[k]); heap[k] -= h; m -= h; let p = 0; if (m > 0 && over > CUT) { p = Math.min(m, powder[k]); powder[k] -= p; } if (h + p < 1e-5) continue; heap[k2] += h + p * TO_HEAP; H = powder[k] + heap[k]; any = true;
          const i2 = k2 % nx, j2 = (k2 / nx) | 0; if (i2 < ti || i2 >= ti + TILE || j2 < tj || j2 >= tj + TILE) { this.heat(i2, j2); this.mark(i2, j2); }
        }
      }
      if (any) { this.hot[t] = 24; this.stale[t] |= 1; } else this.hot[t]--;
    }
  }
  /** Everything loose, as m3 of heaped snow. */ get volume() { let s = 0; for (let k = 0; k < this.heap.length; k++) s += this.heap[k] + this.powder[k] * TO_HEAP; return s * CELL * CELL; }
}
