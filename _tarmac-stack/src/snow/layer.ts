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
/** A winter boot, metres. */ const BOOT = 0.33; /** Marks up to here are only drawn, and are not sunk into the snow. */ const LIGHT_MARK = 92;
/** Tyre marks are kept finer than the snow itself: 3 cm. */ export const FINE = 8;
/** In `marks`, beside a rut: snow that was thrown out of it. This is the highest it gets, and from there to `LIGHT_MARK` it falls off again, so that the crest of a ridge runs on into the wall of the rut. */ const CREST = 51;
/** Chance that stays with a place, 0 to 1. */ const lot = (i: number, j: number) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
const grain = (x: number, z: number) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v); return (lot(i, j) * (1 - p) + lot(i + 1, j) * p) * (1 - q) + (lot(i, j + 1) * (1 - p) + lot(i + 1, j + 1) * p) * q; };
/** Width of one worn or sharp spot on a cutting edge, metres. */ const SPOT = 0.0625;
/** What a tyre prints: nothing but the rut, the big slanted bars of a machine, the blocks of a car, the grooves of an airplane. */ export type Tread = 'plain' | 'bars' | 'blocks' | 'grooves';
/** Tiles that the layer remembers after it has moved on. */ const KEPT = 1600;
/** Tiles for drawing and sliding, in cells. */ export const TILE = 16;
/** kg/m3 */ export const DENSITY = { powder: 100, heap: 145, pack: 520 };
const TO_HEAP = DENSITY.powder / DENSITY.heap, TO_PACK = DENSITY.powder / DENSITY.pack, HEAP_PACK = DENSITY.heap / DENSITY.pack;
/** Packed snow this thick covers the pavement for a tyre, metres: about what a blade leaves. */ export const COVERS = 0.0021;
/** Friction of each surface for rubber tyres. */ export const MU = { bare: 0.8, powder: 0.36, pack: 0.31, ice: 0.13 };
/** How high snow piles up before a blade with side plates, as a share of the blade's height. */ const HEAPED = 1.38;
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
/** The film a worn edge leaves at a place across it, as a share of an even one. */ export const wear = (w: number) => { const n = Math.floor(w / SPOT) + 128; return 0.31 + 0.8 * (WEAR[(n - 1) & 255] + WEAR[n & 255]); };
export const footing = (): Footing => ({ mu: MU.bare, rolling: 0.012, depth: 0, pack: 0, ice: 0, kind: 'bare' });
export interface Mix { /** Metres. */ powder?: number; heap?: number; pack?: number; /** 0 to 1. */ ice?: number }
/** A turned rectangle: middle, size along x and z before turning, and how far the edge fades. */
export interface Patch { x: number; z: number; w: number; d: number; yaw?: number; soft?: number }
/** The scoop's cutting edge: middle, heading, half its width, and height above the pavement. */
export interface Edge { x: number; z: number; yaw: number; half: number; bottom: number; /** How high snow can stand in front before it spills over. */ tall: number; /** Side plates that reach this far ahead of the edge and keep the snow in, metres. */ plate?: number; /** Share of the snow near its ends that slips out past them and stays behind as a ridge, 0 to 1. */ leak?: number }

export class SnowLayer {
  readonly nx: number; readonly nz: number; readonly powder: Float32Array; readonly heap: Float32Array; readonly pack: Float32Array; readonly ice: Float32Array;
  /** How far tyres pressed the loose snow down, metres. Only for drawing: the ruts themselves are in `marks`. */ readonly dent: Float32Array;
  /** Tyre marks, `FINE` to a cell each way: how hard the snow was pressed, 0 to 255. */ readonly marks: Uint8Array;
  /** Tiles to draw again: 1 snow, 2 marks, 4 before all others, because a machine works there. The drawing code clears them. */ readonly stale: Uint8Array; readonly tx: number; readonly tz: number;
  /** m3 of heaped snow that went over the edge of the layer. */ gone = 0;
  /** Amounts of the last `take`, m3 as they lay. */ readonly taken = { powder: 0, heap: 0, pack: 0 };
  /** The west and south edge of what the layer covers now. It moves in whole tiles: see `follow`. */ x0: number; z0: number; /** Tiles it has moved away from where it began. */ ox = 0; oz = 0;
  /** What lies on ground that nobody has touched, for ground that the layer comes to later. */ base: Mix = {}; /** Ground under a roof, where no snow lies. */ cover: ((x: number, z: number) => boolean) | null = null; protected dry: Uint8Array | null = null; /** How much the falling snow has to fill the tracks in, for each row of tiles. */ private fade: Float32Array;
  /** Metres of powder that fell so far. */ private snowed = 0; /** Tiles that something has touched, and those the layer has left behind. */ private used: Uint8Array; private kept = new Map<string, { snowed: number; cells: Float32Array; marks: Uint8Array }>();
  private hot: Uint8Array; private wall: Uint8Array; private walls: number[] = []; private flip = 0; private slice = 0; private seed = 7;
  /** Covers x0 to x0 + w and z0 to z0 + d. */
  constructor(x0: number, z0: number, w: number, d: number) {
    this.x0 = x0; this.z0 = z0;
    this.tx = Math.ceil(w / CELL / TILE); this.tz = Math.ceil(d / CELL / TILE); this.nx = this.tx * TILE; this.nz = this.tz * TILE; const n = this.nx * this.nz, t = this.tx * this.tz;
    this.powder = new Float32Array(n); this.heap = new Float32Array(n); this.pack = new Float32Array(n); this.ice = new Float32Array(n); this.dent = new Float32Array(n); this.wall = new Uint8Array(n); this.marks = new Uint8Array(n * FINE * FINE); this.hot = new Uint8Array(t); this.used = new Uint8Array(t); this.fade = new Float32Array(this.tz); this.stale = new Uint8Array(t).fill(3);
  }
  get width() { return this.nx * CELL; } get depth() { return this.nz * CELL; }
  private rnd() { return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647; }
  private mark(i: number, j: number, what = 1) { const t = ((j / TILE) | 0) * this.tx + ((i / TILE) | 0); this.stale[t] |= what | 4; this.used[t] = 1; }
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
    const hard = Math.min(1, pack / COVERS), soft = Math.min(1, loose / 0.03); let mu = MU.bare + (MU.pack - MU.bare) * hard; mu += (MU.ice - mu) * ice; mu += (MU.powder - mu) * soft * (1 - 0.45 * ice);
    out.mu = mu; out.rolling = 0.012 + 0.006 * hard + 0.42 * Math.min(loose, 0.6); out.depth = loose; out.pack = pack; out.ice = ice; out.kind = loose > 0.025 ? 'powder' : ice > 0.45 ? 'ice' : pack > 0.001 ? 'pack' : 'bare'; return out;
  }

  /**
   * One tyre rolling from (x0, z0) to (x1, z1) in `dt` seconds: `width` in metres, `load` in newtons, `slip` how fast the tread
   * slides over the snow, m/s. Presses a rut, turns powder into pack, digs and throws when it spins, and polishes pack into ice.
   */
  press(x0: number, z0: number, x1: number, z1: number, width: number, load: number, slip = 0, dt = 1 / 60, tread: Tread = 'plain', /** Metres that this tyre has rolled. */ rolled = 0, /** How sharply it turns, 1/m, left is positive: more snow is thrown to the outside. */ bend = 0) {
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
          const out = a * 0.2 * TO_HEAP + b * 0.2, side = (ax * -dz + az * dx) >= 0 ? 1 : -1, t2 = this.index(cx + ax - dz * side * (r + 0.2), cz + az + dx * side * (r + 0.2)); if (t2 >= 0) { this.heap[t2] += out; this.mark(t2 % this.nx, (t2 / this.nx) | 0); }
          this.pack[k] = Math.min(0.09, this.pack[k] + a * 0.8 * TO_PACK + b * 0.8 * HEAP_PACK); this.ice[k] *= 1 - 0.5 * w * Math.min(1, loose / 0.05); this.mark(i, j);
          if (rub > 0.004) { const dig = Math.min(0.5, rub * 0.9 / n) * cov * loose, back = this.index(cx + ax + (this.rnd() - 0.5) * 1.6, cz + az + (this.rnd() - 0.5) * 1.6); if (back >= 0 && dig > 0) { const p = Math.min(dig, this.powder[k]); this.powder[k] -= p; const h = Math.min(dig - p, this.heap[k]); this.heap[k] -= h; this.heap[back] += p * TO_HEAP + h; this.mark(back % this.nx, (back / this.nx) | 0); } }
        }
        if (this.pack[k] > 0.002 && loose < 0.05 && this.ice[k] < 1) { const was = this.ice[k]; this.ice[k] = Math.min(1, was + cov * (rub * 0.5 / n + (this.pack[k] > PACKED ? BONDS : 0.008) * roll * firm)); if (((was * 32) | 0) !== ((this.ice[k] * 32) | 0)) this.mark(i, j); }
      }
    }
    this.draw(x0, z0, x1, z1, width, load, rub, tread, rolled, bend);
  }
  /** The picture of a tyre's track: the rut with its tread, and what is thrown out of it. `rub`: metres the tread slid. */
  protected draw(x0: number, z0: number, x1: number, z1: number, width: number, load: number, rub: number, tread: Tread, rolled: number, bend: number) {
    const len = Math.hypot(x1 - x0, z1 - z0), r = width / 2, dx = len > 1e-5 ? (x1 - x0) / len : 1, dz = len > 1e-5 ? (z1 - z0) / len : 0, firm = clamp(load / (width * 45000), 0.35, 1);
    this.scratch(x0, z0, x1, z1, r, len, dx, dz, Math.min(255, 105 * firm + 115 + rub * 900), rub > 0.03 ? 'plain' : tread, rolled); if (len > 0.01) this.spill(x0, z0, x1, z1, r, len, dx, dz, bend, rub);
  }
  /** What a tyre throws out of its rut: a crumbly ridge along both sides, and lumps scattered beside it. Every place has its own lump or none, so passing twice shows more of them and never makes them jump. */
  private spill(x0: number, z0: number, x1: number, z1: number, r: number, len: number, dx: number, dz: number, bend: number, rub: number) {
    if (len > 1.5) return; const f = CELL / FINE, W = this.nx * FINE, D = this.nz * FINE, far = 0.62, turn = clamp(bend * 4, -1, 1), wild = Math.min(1, rub * 20);
    const R = r + far, i0 = Math.max(0, Math.floor((Math.min(x0, x1) - R - this.x0) / f)), i1 = Math.min(W - 1, Math.ceil((Math.max(x0, x1) + R - this.x0) / f)), j0 = Math.max(0, Math.floor((Math.min(z0, z1) - R - this.z0) / f)), j1 = Math.min(D - 1, Math.ceil((Math.max(z0, z1) + R - this.z0) / f));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = this.x0 + (i + 0.5) * f, Z = this.z0 + (j + 0.5) * f, ax = X - x0, az = Z - z0, along = ax * dx + az * dz, side = -ax * dz + az * dx, off = Math.abs(side) - r; if (off <= 0 || off > far || along < -0.02 || along > len + 0.02) continue;
      const c = ((j / FINE) | 0) * this.nx + ((i / FINE) | 0), deep = this.powder[c] + this.heap[c] + this.dent[c]; if (deep < 0.02) continue; const much = Math.min(1, deep / 0.08), out = clamp((side > 0 ? 1 : -1) * turn, -1, 1), wide = (0.09 + 0.09 * grain(X * 2.3, Z * 2.3)) * (1 + 0.8 * Math.max(0, out) + wild) * (0.6 + 0.4 * much);
      let v = off < wide ? CREST * much * (1 - 0.75 * off / wide) * (0.35 + 0.65 * clamp(grain(X * 14, Z * 14) * 1.7 - 0.3, 0, 1)) : 0;
      { /* Lumps: one place in a net of 11 cm has one, or not, and fewer further out. */ const n = 0.11, a = Math.floor(X / n), b = Math.floor(Z / n), g = lot(a, b), some = (0.42 + 0.3 * Math.max(0, out) + 0.3 * wild) * (1 - off / far) ** 1.6; if (g < some) { const u = (X / n - a - 0.3 - 0.4 * lot(a + 91, b)) * n, w = (Z / n - b - 0.3 - 0.4 * lot(a, b + 53)) * n, s = 0.018 + 0.036 * lot(a + 7, b + 29), h = 1.25 - Math.hypot(u, w) / s; if (h > 0) v = Math.max(v, CREST * much * Math.min(1, h * 1.4)); } }
      const k = j * W + i, m = this.marks[k]; if (m >= LIGHT_MARK ? v < CREST * 0.7 * much || off < 0.03 : v <= m) continue; this.marks[k] = v; this.mark((i / FINE) | 0, (j / FINE) | 0, 2);
    }
  }
  /** A boot comes down: a print, and some of the loose snow under it is packed. */
  print(x: number, z: number, yaw: number) {
    const k = this.index(x, z); if (k < 0) return; const c = Math.cos(yaw), s = -Math.sin(yaw), a = this.powder[k] * 0.3, b = this.heap[k] * 0.18; if (a + b < 0.0008) return; this.powder[k] -= a; this.heap[k] -= b; this.dent[k] += a + b; this.pack[k] = Math.min(0.09, this.pack[k] + a * TO_PACK + b * HEAP_PACK); this.mark(k % this.nx, (k / this.nx) | 0);
    this.boot(x, z, c, s);
  }
  /** The shape of a winter boot, with soft edges, or the 3 cm squares would show: round toe, narrow middle, and a ridge where the heel begins. */
  protected boot(x: number, z: number, c: number, s: number) {
    const f = CELL / FINE, W = this.nx * FINE, D = this.nz * FINE, R = BOOT / 2 + 0.05, i0 = Math.max(0, Math.floor((x - R - this.x0) / f)), i1 = Math.min(W - 1, Math.ceil((x + R - this.x0) / f)), j0 = Math.max(0, Math.floor((z - R - this.z0) / f)), j1 = Math.min(D - 1, Math.ceil((z + R - this.z0) / f));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ax = this.x0 + (i + 0.5) * f - x, az = this.z0 + (j + 0.5) * f - z, u = ax * c + az * s, over = Math.abs(-ax * s + az * c), ball = 0.068 - Math.hypot(Math.max(0, Math.abs(u - 0.045) - 0.052), over), heel = 0.056 - Math.hypot(Math.max(0, Math.abs(u + 0.105) - 0.008), over), cov = clamp(Math.max(ball, heel) / f + 0.5, 0, 1); if (cov <= 0) continue;
      const v = LIGHT_MARK + (236 - LIGHT_MARK) * cov * (Math.abs(u + 0.052) < 0.014 ? 0.6 : 1), k = j * W + i; if (v <= this.marks[k]) continue; this.marks[k] = v; this.mark((i / FINE) | 0, (j / FINE) | 0, 2);
    }
  }
  /** Draw the mark of a tyre into the fine picture. A tread stands out against what was there: the last wheel over a place prints it anew. */
  private scratch(x0: number, z0: number, x1: number, z1: number, r: number, len: number, dx: number, dz: number, v: number, tread: Tread = 'plain', rolled = 0) {
    if (len > 1.5) return; const f = CELL / FINE, W = this.nx * FINE, D = this.nz * FINE, i0 = Math.max(0, Math.floor((Math.min(x0, x1) - r - f - this.x0) / f)), i1 = Math.min(W - 1, Math.ceil((Math.max(x0, x1) + r + f - this.x0) / f)), j0 = Math.max(0, Math.floor((Math.min(z0, z1) - r - f - this.z0) / f)), j1 = Math.min(D - 1, Math.ceil((Math.max(z0, z1) + r + f - this.z0) / f));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ax = this.x0 + (i + 0.5) * f - x0, az = this.z0 + (j + 0.5) * f - z0, along = ax * dx + az * dz, side = -ax * dz + az * dx, over = Math.abs(side), k = j * W + i; if (along < -0.08 || along > len + 0.08 || over >= r + f * 0.7) continue; let e = 1;
      /* Its edge is written as how far away it is, so that it runs straight between the points of the picture. In or out alone would give a track that turns a stair for an edge. */ if (over > r - f * 0.7) { const q = LIGHT_MARK + Math.max(0, v * 0.8 - LIGHT_MARK) * (0.5 + (r - over) / (1.4 * f)); if (q > this.marks[k]) { this.marks[k] = q; this.mark((i / FINE) | 0, (j / FINE) | 0, 2); } continue; }
      if (tread !== 'plain' && along >= 0 && along <= len + 0.02) { const u = rolled + along; e = tread === 'grooves' ? (Math.abs(over / r - 0.42) < 0.13 ? 0.72 : 1) : tread === 'bars' ? ((u + (side > 0 ? 0.13 : 0) + over * 0.75) % 0.26 < 0.12 && over > 0.02 ? 1 : 0.7) : (((u + (side > 0 ? 0.045 : 0)) % 0.11 < 0.065) && over > 0.012 ? 1 : 0.72); this.marks[k] = Math.max(96, v * e); }
      else { e = tread === 'plain' ? 1 : 0.7; const q = v * e; if (q <= this.marks[k]) continue; this.marks[k] = q; } this.mark((i / FINE) | 0, (j / FINE) | 0, 2);
    }
  }

  /** Remove loose snow under a turned rectangle, `length` along `yaw`. Returns the m3 taken as it lay; `taken` has powder and heap apart. With `packed` it also takes packed snow. With `film` it leaves that much of the snow behind as a streaked film, metres of pack. */
  take(x: number, z: number, yaw: number, width: number, length: number, share = 1, packed = 0, film = 0): number {
    const c = Math.cos(yaw), s = -Math.sin(yaw), R = (width + length) / 2, T = this.taken; T.powder = T.heap = T.pack = 0;
    const i0 = Math.max(0, Math.floor((x - R - this.x0) / CELL)), i1 = Math.min(this.nx - 1, Math.ceil((x + R - this.x0) / CELL)), j0 = Math.max(0, Math.floor((z - R - this.z0) / CELL)), j1 = Math.min(this.nz - 1, Math.ceil((z + R - this.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ax = this.x0 + (i + 0.5) * CELL - x, az = this.z0 + (j + 0.5) * CELL - z, u = Math.abs(ax * c + az * s), w = Math.abs(-ax * s + az * c), q = clamp((length / 2 - u) / CELL + 0.5, 0, 1) * clamp((width / 2 - w) / CELL + 0.5, 0, 1) * share; if (q <= 0) continue;
      const k = j * this.nx + i, a = this.powder[k] * q, b = this.heap[k] * q, p = Math.max(0, this.pack[k] - film) * q * packed; if (a + b + p < 1e-5) continue; this.powder[k] -= a; this.heap[k] -= b; this.pack[k] -= p; this.dent[k] *= 1 - q; T.powder += a; T.heap += b; T.pack += p; this.mark(i, j); this.heat(i, j); this.wipe(i, j);
      if (film > 0 && q > 0.3) { const f = film * (0.35 + 0.65 * WEAR[(Math.round((-ax * s + az * c) / SPOT) + 128) & 255]) - this.pack[k]; if (f > 0) { const l = Math.min(b, f / HEAP_PACK), o = Math.min(a, Math.max(0, f - l * HEAP_PACK) / TO_PACK); T.heap -= l; T.powder -= o; this.pack[k] += l * HEAP_PACK + o * TO_PACK; } this.streak(i, j, { x, z }, c, s); }
    }
    const A = CELL * CELL; T.powder *= A; T.heap *= A; T.pack *= A; return T.powder + T.heap + T.pack;
  }
  /** Take the loose snow of one cell away but for `stay` metres of powder. Returns m3 of heaped snow. */
  skim(k: number, stay: number): number { const m = (this.powder[k] - stay) * TO_HEAP + this.heap[k]; this.powder[k] = stay; this.heap[k] = 0; this.mark(k % this.nx, (k / this.nx) | 0); return m * CELL * CELL; }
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
      if (m.powder !== undefined) this.powder[k] += (m.powder - this.powder[k]) * q; if (m.heap !== undefined) this.heap[k] += (m.heap - this.heap[k]) * q; if (m.pack !== undefined) this.pack[k] += (m.pack - this.pack[k]) * q; if (m.ice !== undefined) this.ice[k] += (m.ice - this.ice[k]) * q; if (p) this.used[((j / TILE) | 0) * this.tx + ((i / TILE) | 0)] = 1; if (q > 0.5) this.wipe(i, j);
    }
    if (!p) this.base = { ...this.base, ...m }; this.stale.fill(3);
  }
  /**
   * Keep whatever moves at (x, z) well inside. The layer covers a square round the job; when somebody drives off across the airfield it
   * goes with them in steps of a few tiles, remembers what they leave behind, and is back in its first place when they are. True when it moved.
   */
  follow(x: number, z: number): boolean {
    const S = TILE * CELL, R = 26, W = this.width, D = this.depth; if (W < 3 * R || D < 3 * R) return false; const hx = this.x0 - this.ox * S, hz = this.z0 - this.oz * S, step = 8;
    if ((this.ox || this.oz) && Math.min(x - hx, hx + W - x, z - hz, hz + D - z) > R + 3) { this.shift(-this.ox, -this.oz); return true; }
    const go = (p: number, from: number, size: number) => p < from + R ? -Math.ceil((from + R - p) / S / step) * step : p > from + size - R ? Math.ceil((p - from - size + R) / S / step) * step : 0, a = go(x, this.x0, W), b = go(z, this.z0, D); if (!a && !b) return false; this.shift(a, b); return true;
  }
  /** Whether it lies where the job is. */ get home() { return !this.ox && !this.oz; }
  private shift(a: number, b: number) {
    const { tx, tz, nx, nz } = this, key = (i: number, j: number) => `${i + this.ox},${j + this.oz}`, stays = (i: number, j: number) => i >= a && i < tx + a && j >= b && j < tz + b, five = [this.powder, this.heap, this.pack, this.ice, this.dent], n = TILE * TILE, F = TILE * FINE, W = nx * FINE;
    for (let j = 0; j < tz; j++) for (let i = 0; i < tx; i++) if (!stays(i, j) && this.used[j * tx + i]) {
      const cells = new Float32Array(n * 5), marks = new Uint8Array(F * F); five.forEach((q, m) => { for (let r = 0; r < TILE; r++) { const o = (j * TILE + r) * nx + i * TILE; cells.set(q.subarray(o, o + TILE), m * n + r * TILE); } }); for (let r = 0; r < F; r++) { const o = (j * F + r) * W + i * F; marks.set(this.marks.subarray(o, o + F), r * F); }
      const id = key(i, j); this.kept.delete(id); this.kept.set(id, { snowed: this.snowed, cells, marks }); if (this.kept.size > KEPT) this.kept.delete(this.kept.keys().next().value!);
    }
    const move = (q: Float32Array | Uint8Array, wide: number, high: number, f: number) => { if (Math.abs(a) >= tx || Math.abs(b) >= tz) return; const by = b * f * wide + a * f; if (by > 0) q.copyWithin(0, by); else q.copyWithin(-by, 0, wide * high + by); };
    for (const q of five) move(q, nx, nz, TILE); move(this.marks, W, nz * FINE, F); for (const q of [this.hot, this.used, this.stale]) move(q, tx, tz, 1);
    this.ox += a; this.oz += b; this.x0 += a * TILE * CELL; this.z0 += b * TILE * CELL; this.walls.length = 0; this.wall.fill(0);
    for (let j = 0; j < tz; j++) for (let i = 0; i < tx; i++) {
      if (i + a >= 0 && i + a < tx && j + b >= 0 && j + b < tz) continue; const t = j * tx + i, id = key(i, j), was = this.kept.get(id); this.hot[t] = 0; this.stale[t] = 3; this.used[t] = was ? 1 : 0; this.kept.delete(id);
      if (was) { five.forEach((q, m) => { for (let r = 0; r < TILE; r++) q.set(was.cells.subarray(m * n + r * TILE, m * n + (r + 1) * TILE), (j * TILE + r) * nx + i * TILE); }); for (let r = 0; r < F; r++) this.marks.set(was.marks.subarray(r * F, (r + 1) * F), (j * F + r) * W + i * F); const more = this.snowed - was.snowed; for (let r = 0; r < TILE; r++) for (let c = 0; c < TILE; c++) { const k = (j * TILE + r) * nx + i * TILE + c, under = !!this.cover?.(this.x0 + (i * TILE + c + 0.5) * CELL, this.z0 + (j * TILE + r + 0.5) * CELL); if (this.dry) this.dry[k] = under ? 1 : 0; if (!under) this.powder[k] = Math.max(0, this.powder[k] + more); } }
      else this.virgin(i, j);
    }
  }
  /** One tile as the weather left it. */
  private virgin(i: number, j: number) {
    const F = TILE * FINE, W = this.nx * FINE, m = this.base; for (let r = 0; r < F; r++) { const o = (j * F + r) * W + i * F; this.marks.fill(0, o, o + F); }
    for (let r = 0; r < TILE; r++) for (let c = 0; c < TILE; c++) { const k = (j * TILE + r) * this.nx + i * TILE + c, dry = !!this.cover?.(this.x0 + (i * TILE + c + 0.5) * CELL, this.z0 + (j * TILE + r + 0.5) * CELL); if (this.dry) this.dry[k] = dry ? 1 : 0; this.powder[k] = dry ? 0 : Math.max(0, (m.powder ?? 0) + this.snowed); this.heap[k] = dry ? 0 : m.heap ?? 0; this.pack[k] = dry ? 0 : m.pack ?? 0; this.ice[k] = dry ? 0 : m.ice ?? 0; this.dent[k] = 0; }
  }
  /** From now on no snow lies where `cover` says so. */
  shelter(cover: (x: number, z: number) => boolean) {
    this.cover = cover; const dry = this.dry = new Uint8Array(this.nx * this.nz);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { if (!cover(this.x0 + (i + 0.5) * CELL, this.z0 + (j + 0.5) * CELL)) continue; const k = j * this.nx + i; dry[k] = 1; if (this.powder[k] || this.heap[k] || this.pack[k] || this.ice[k]) { this.powder[k] = this.heap[k] = this.pack[k] = this.ice[k] = 0; this.wipe(i, j); this.mark(i, j); } }
  }
  /** Bare pavement everywhere. */ clear() { this.fill({ powder: 0, heap: 0, pack: 0, ice: 0 }); this.gone = 0; }
  private wipe(i: number, j: number) { this.dent[j * this.nx + i] = 0; const W = this.nx * FINE; let any = false; for (let b = 0; b < FINE; b++) { const o = (j * FINE + b) * W + i * FINE; for (let a = 0; a < FINE; a++) if (this.marks[o + a]) { this.marks[o + a] = 0; any = true; } } if (any) this.mark(i, j, 2); }
  /** Melts so many metres of loose snow away, everywhere at once. What was pressed goes with it. */
  thaw(depth: number) {
    this.snowed -= depth; for (let k = 0; k < this.powder.length; k++) { const a = this.powder[k], b = this.heap[k], d = this.dent[k]; if (d > 0) { /* In a rut little is left to melt, but the rut sinks no faster than the snow round it, or it would be bare at once. */ const l = Math.max(0, 1 - depth / (a + b + d)); this.powder[k] = a * l; this.heap[k] = b * l; this.dent[k] = d * l; } else { this.powder[k] = Math.max(0, a - depth); if (b) this.heap[k] = Math.max(0, b - depth); } if (this.pack[k]) this.pack[k] = Math.max(0, this.pack[k] - depth * TO_PACK); } for (let t = 0; t < this.stale.length; t++) this.stale[t] |= 1;
  }
  /** Snowfall, metres of powder in this frame. Spread over a few frames, so call it every frame. */
  fall(depth: number) {
    this.snowed += depth;
    const N = this.tz, t = this.slice = (this.slice + 1) % N, a = t * TILE * this.nx, b = a + TILE * this.nx, add = depth * N, dry = this.dry; if (add <= 0) return; for (let k = a; k < b; k++) if (!dry || !dry[k]) this.powder[k] += add;
    this.bury(t, add); for (let i = 0; i < this.tx; i++) this.stale[t * this.tx + i] |= 1;
  }
  /** A mark after new snow. The tread goes long before the rut does. */ private sink(m: number, left: number) { const r = m - LIGHT_MARK, v = (r - Math.max(0, r - 55) * Math.min(1, (1 - left) * 1.5)) * left; return v < 3 ? 0 : LIGHT_MARK + v; }
  /** New snow, so many metres of it, fills the marks in one row of tiles. */
  protected bury(t: number, add: number) {
    const a = t * TILE * this.nx, b = a + TILE * this.nx;
    // Tracks fill in now and then, not a hair in every frame: that would be a lot of work for nothing.
    const due = this.fade[t] += Math.min(1, add / 0.06), f = FINE * FINE; if (due > 0.12) { this.fade[t] = 0; const left = Math.max(0, 1 - due); for (let i = 0; i < this.tx; i++) { const o = t * this.tx + i; if (!this.used[o]) continue; this.stale[o] |= 2; } for (let k = a; k < b; k++) this.dent[k] *= left; for (let k = a * f; k < b * f; k++) { const m = this.marks[k]; if (m) this.marks[k] = m < LIGHT_MARK ? m * left : /* A rut gets shallower and is gone. It does not turn into a ridge. */ this.sink(m, left); } }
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
      const at = (w / SPOT + 128) & 255, wear = (WEAR[at] + WEAR[(at + 1) & 255] + WEAR[(at + 2) & 255] + WEAR[(at + 3) & 255]) / 4, film = /* On average 1 kg on every square metre, 1 cm of fresh powder. */ keep ? 0 : (0.0006 + 0.0031 * wear) * clamp(0.6 + speed * 0.12, 0.65, 1.12);
      if (film > 0 && H * DENSITY.powder > film * DENSITY.pack && this.pack[k] < film) { const f = (film - this.pack[k]) * cov, need = f / TO_PACK, p = Math.min(this.powder[k], need), h = Math.min(this.heap[k], (need - p) * TO_HEAP); this.powder[k] -= p; this.heap[k] -= h; this.pack[k] += p * TO_PACK + h * HEAP_PACK; }
      if (H > keep) { const q = cov * (1 - keep / H), p = this.powder[k] * q, h = this.heap[k] * q; this.powder[k] -= p; this.heap[k] -= h; vol += p * TO_HEAP + h; }
      if (bite > 0 && this.pack[k] > film) { /* What has turned to ice the edge only chips at. */ const p = this.pack[k], off = (p - film) * bite * cov * (1 - 0.72 * this.ice[k]); this.pack[k] = p - off < 0.0004 ? 0 : p - off; vol += off / HEAP_PACK; /* Pack that sat long has bonded: a thin glaze stays on the pavement, and slow scraping thins that too. */ this.ice[k] = Math.max(this.ice[k] * (1 - 0.34 * bite * cov), Math.min(0.62, off * 22)); }
      else if (bite > 0 && this.ice[k] > 0) { this.ice[k] *= 1 - 0.34 * bite * cov; if (this.ice[k] < 0.05) this.ice[k] = 0; }
      if (vol > 0) {
        const inn = Math.min(vol * A, room - got); got += inn; let rest = vol - inn / A; this.mark(i, j); this.heat(i, j);
        const edge_ = b.half - Math.abs(w); if (b.leak && rest > 1e-6 && edge_ < 0.8) { const out = rest * b.leak, side = w >= 0 ? 1 : -1, far = (edge_ + 0.2 + this.rnd() * 0.45) * side, t = this.index(x - sb * far, z + cb * far); if (t >= 0) { this.heap[t] += out; rest -= out; this.mark(t % this.nx, (t / this.nx) | 0); this.heat(t % this.nx, (t / this.nx) | 0); } }
        if (rest > 1e-6) { const on = 0.15 + (b.plate ? (this.rnd() + this.rnd()) * 0.55 : this.rnd() * 0.45) - u; const top = b.bottom + b.tall * (b.plate ? HEAPED : 1); let t = this.index(x + cb * on, z + sb * on), most = top; /* Once it stands that high it rolls down the front, and the heap grows forward. */ if (b.plate && t >= 0 && this.powder[t] + this.heap[t] > top) { t = this.index(x + cb * (on + 1), z + sb * (on + 1)); most = top * 0.72; } if (t >= 0 && this.powder[t] + this.heap[t] > most) { const side = w >= 0 ? 1 : -1, far = (b.half - Math.abs(w) + 0.15 + this.rnd() * 0.5) * side; t = this.index(x - sb * far + cb * 0.2, z + cb * far + sb * 0.2); } if (t < 0) this.gone += rest * A; else { this.heap[t] += rest; this.mark(t % this.nx, (t / this.nx) | 0); this.heat(t % this.nx, (t / this.nx) | 0); } }
      }
      if (cov > 0.5) { this.wipe(i, j); if (film > 0 && this.pack[k] > 0.0008) this.streak(i, j, b, cb, sb); }
    }
    if (b.plate) this.churn(b, Math.hypot(b.x - a.x, b.z - a.z)); return got;
  }
  /** Snow in front of a blade that moves turns over all the time: what was a peak rolls down, and the pile takes a round, even shape. Nothing is lost. */
  private churn(b: Edge, far: number) {
    const share = Math.min(0.18, far * 1.6); if (share < 0.002) return; const c = Math.cos(b.yaw), s = -Math.sin(b.yaw), plate = b.plate ?? 0, reach = 2.8, /* It evens out along the blade, and keeps its steep front. */ across = Math.abs(c) > 0.7 ? this.nx : 1, cx = b.x + c * reach / 2, cz = b.z + s * reach / 2, R = b.half + 1.6, { nx, heap, powder, wall } = this, i0 = Math.max(1, Math.floor((cx - R - this.x0) / CELL)), i1 = Math.min(nx - 2, Math.ceil((cx + R - this.x0) / CELL)), j0 = Math.max(1, Math.floor((cz - R - this.z0) / CELL)), j1 = Math.min(this.nz - 2, Math.ceil((cz + R - this.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = this.x0 + (i + 0.5) * CELL - b.x, z = this.z0 + (j + 0.5) * CELL - b.z, u = x * c + z * s; if (u < 0 || u > reach || Math.abs(-x * s + z * c) > b.half - (u < plate ? 0.35 : 1.3)) continue; const k = j * nx + i; if (wall[k]) continue; let any = false;
      /* Along the blade it evens out faster than ahead. */ for (const k2 of [k + 1, k + nx, k + 2 * across]) { if (wall[k2]) continue; { /* Nothing is pushed out past the ends: what falls off there does so by itself. */ const X = this.x0 + (k2 % nx + 0.5) * CELL - b.x, Z = this.z0 + (((k2 / nx) | 0) + 0.5) * CELL - b.z; if (Math.abs(-X * s + Z * c) > b.half - (X * c + Z * s < plate ? 0.35 : 1.3)) continue; } const d = (heap[k] + powder[k] - heap[k2] - powder[k2]) * (k2 - k === across || k2 - k === 2 * across ? share : share * 0.2); if (d > 0.0005) { const m = Math.min(d, heap[k]); heap[k] -= m; heap[k2] += m; any = true; } else if (d < -0.0005) { const m = Math.min(-d, heap[k2]); heap[k2] -= m; heap[k] += m; any = true; } }
      if (any) { this.mark(i, j); this.heat(i, j); }
    }
  }
  /** Fine lines along the way the edge went, for the picture. */
  /** Only the picture: a cutting edge went from `a` to `b`. Old marks there are gone, and with `film` the worn edge draws its streaks. */
  protected swept(a: Edge, b: Edge, film: boolean) {
    const ca = Math.cos(a.yaw), sa = -Math.sin(a.yaw), cb = Math.cos(b.yaw), sb = -Math.sin(b.yaw), R = b.half + 1.4, i0 = Math.max(0, Math.floor((b.x - R - this.x0) / CELL)), i1 = Math.min(this.nx - 1, Math.ceil((b.x + R - this.x0) / CELL)), j0 = Math.max(0, Math.floor((b.z - R - this.z0) / CELL)), j1 = Math.min(this.nz - 1, Math.ceil((b.z + R - this.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = this.x0 + (i + 0.5) * CELL, z = this.z0 + (j + 0.5) * CELL, u = (x - b.x) * cb + (z - b.z) * sb; if (u > 0 || u < -1.2 || (x - a.x) * ca + (z - a.z) * sa <= 0 || Math.abs(-(x - b.x) * sb + (z - b.z) * cb) >= b.half) continue; this.wipe(i, j); if (film) this.streak(i, j, b, cb, sb); }
  }
  /** Only the picture: snow was taken from under a turned rectangle, as `take` does it. */
  protected cleared(x: number, z: number, yaw: number, width: number, length: number, film: boolean) {
    const c = Math.cos(yaw), s = -Math.sin(yaw), R = (width + length) / 2, i0 = Math.max(0, Math.floor((x - R - this.x0) / CELL)), i1 = Math.min(this.nx - 1, Math.ceil((x + R - this.x0) / CELL)), j0 = Math.max(0, Math.floor((z - R - this.z0) / CELL)), j1 = Math.min(this.nz - 1, Math.ceil((z + R - this.z0) / CELL));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const ax = this.x0 + (i + 0.5) * CELL - x, az = this.z0 + (j + 0.5) * CELL - z; if (Math.abs(ax * c + az * s) > length / 2 || Math.abs(-ax * s + az * c) > width / 2) continue; this.wipe(i, j); if (film) this.streak(i, j, { x, z }, c, s); }
  }
  private streak(i: number, j: number, b: { x: number; z: number }, c: number, s: number) {
    const f = CELL / FINE, W = this.nx * FINE; for (let q = 0; q < FINE; q++) for (let p = 0; p < FINE; p++) { const x = this.x0 + (i * FINE + p + 0.5) * f - b.x, z = this.z0 + (j * FINE + q + 0.5) * f - b.z, w = -x * s + z * c, n = w / SPOT + 128, a = WEAR[Math.floor(n) & 255], v = a + (WEAR[(Math.floor(n) + 1) & 255] - a) * (n - Math.floor(n)); this.marks[(j * FINE + q) * W + i * FINE + p] = 8 + 80 * v; /* Below what a tyre leaves, so that the two can be told apart. */ } this.mark(i, j, 2);
  }
  /** Weight of snow leaning on the edge from in front, as newtons of drag, and how full the front is, 0 to 1. */
  ahead(b: Edge, out: { force: number; turn: number; full: number }) {
    const c = Math.cos(b.yaw), s = -Math.sin(b.yaw), dw = 0.4, g = 9.81 * DENSITY.heap; let force = 0, turn = 0, full = 0, n = 0;
    for (let w = -b.half + dw / 2; w < b.half; w += dw) { let area = 0, deep = 0, face = 0; for (let u = 0.2; u < 2.9; u += 0.25) { const k = this.index(b.x + c * u - s * w, b.z + s * u + c * w); if (k < 0) continue; const h = Math.max(0, this.heap[k] + this.powder[k] * TO_HEAP - b.bottom); area += h * 0.25; if (u < 0.6) face = Math.max(face, h); if (u > 1.5 && u < 2.1) deep = Math.max(deep, h); } const f = (1.0 * g * area + 1.5 * g * deep * deep) * dw; force += f; turn += f * w; full += Math.min(1, face / (b.tall * (b.plate ? 0.85 : 1))); n++; }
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
