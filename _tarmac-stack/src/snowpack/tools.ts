/**
 * The things that act on snow: tyres, boots, a blade, and plain taking and putting. Each is a small object that
 * remembers where it was, so the caller only says where it is now. None of them knows what vehicle it belongs to.
 *
 * All of them give the same result whether they are called 30 or 240 times a second for the same path.
 */
import { SnowField, type Barrier, type Tile } from './field.ts';

/** What a tool did, for anything that wants to draw finer detail than the cells hold: tread, boot shapes, thrown lumps. */
export type Trace =
  | { kind: 'tyre'; x0: number; z0: number; x1: number; z1: number; width: number; pressure: number; /** Metres the tread slid. */ slip: number; /** Turn of the path over this piece, radians, left positive. */ bend: number; /** How much the tyre went sideways, 0 rolling straight to 1 broadside. */ sideways: number; /** kg squeezed out to the sides. */ thrown: number }
  | { kind: 'boot'; x: number; z: number; fx: number; fz: number; length: number; width: number; /** Depth of loose snow it came down on, metres. */ depth: number };
export type Watcher = (t: Trace) => void;

/** Density that snow reaches under a pressure, kg/m3: about 290 under a boot (25 kPa), 540 under a tyre (200 kPa). An estimate. */
export const densityUnder = (pressure: number) => 150 + 400 * (1 - Math.exp(-pressure / 60000));

const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
/** Below any real snow, kg/m3: a cell that is only half under a tyre is asked for a density between this and the full one. */ const NOTHING = 40;
/** Glaze that one pass of a tyre over packed snow adds, and that a metre of sliding tread adds. */ const POLISH = { pass: 0.07, slide: 0.5 };
/** Length of a tyre's contact patch, metres: what a tyre that slides broadside sweeps. */ const PATCH = 0.2;
/** A sliding tread digs: the share of the snow under it that a metre of sliding throws out, as a rate, and the pack it cannot get off the ground, kg/m2. */ const DIG = { rate: 1.6, stays: 2 };
const hash = (i: number, j: number) => { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) & 1023) / 1023; };
/** The tread slid `slid` metres over the cell that `field.at` found: throw some of what lies there out behind the wheel, along (-hx, -hz). Returns kg/m2 thrown. */
function dig(f: SnowField, i: number, j: number, slid: number, hx: number, hz: number): number {
  const t = f.T, k = f.K, share = 1 - Math.exp(-slid * DIG.rate), c = f.p.cell, hard = Math.max(0, t.pack[k] - DIG.stays) * share * (1 - 0.7 * t.ice[k]), loose = f.lift(share), m = loose + hard; if (m < 1e-6) { if (loose > 0) f.put(loose, f.p.worked); return 0; }
  t.pack[k] -= hard; const a = hash(i, j), b = hash(j + 71, i - 13), far = 0.5 + 1.3 * a, off = (b - 0.5) * 0.5;
  f.at(Math.floor(((i + 0.5) * c - hx * far - hz * off) / c), Math.floor(((j + 0.5) * c - hz * far + hx * off) / c), true); f.put(m, f.p.worked); f.touch(f.T); f.touch(t); return m;
}

/**
 * Press the cell that `field.at` found until its loose snow is at least as dense as `want`. Snow that is already denser
 * is left alone, which is why pressing twice changes nothing. Returns the kg/m2 squeezed out, for the caller to put beside.
 */
function press(f: SnowField, want: number, shove = 1): number {
  const t = f.T, k = f.K, m = t.mass[k]; if (m <= 1e-6) return 0; const d = t.depth[k], rho = m / d; if (rho >= want) return 0;
  const out = m * Math.min(0.8, f.p.squeeze * shove) * (1 - rho / want), left = m - out;
  if (want >= f.p.bondAt) { t.pack[k] += left; t.mass[k] = 0; t.depth[k] = 0; t.worked[k] = 0; }
  else { t.mass[k] = left; t.depth[k] = left / want; t.worked[k] = Math.min(t.worked[k], left); }
  return out;
}

export class Tyre {
  private x = NaN; private z = NaN; private fx = 1; private fz = 0;
  constructor(readonly field: SnowField, /** Width of the tread, metres. */ readonly width: number, public watch: Watcher | null = null) {}
  /** Forget where it was: after a jump, or when the wheel is off the ground. */ lift() { this.x = NaN; }
  /**
   * The tyre is now at (x, z), pressing with `pressure` pascals: its load over its contact patch, or simply its
   * inflation pressure. `slip` is how many metres the tread slid over the ground since the last call, spinning, locked
   * or sideways. (hx, hz) is the way the wheel points; without it the wheel is taken to roll the way it moves.
   * A wheel that goes sideways leaves a wider, smeared track and shoves more snow aside; a sliding tread digs snow
   * out and throws it behind the wheel, down to a thin pack that it polishes to ice.
   */
  roll(x: number, z: number, pressure: number, slip = 0, hx = NaN, hz = NaN) {
    const f = this.field, c = f.p.cell, x0 = this.x, z0 = this.z; this.x = x; this.z = z;
    if (x0 !== x0) return; const len = Math.hypot(x - x0, z - z0); if (len > 2) return; if (!(pressure > 0)) return;
    if (len < 1e-6) { if (slip > 0) this.spin(x, z, this.width / 2, slip, hx === hx ? hx : this.fx, hz === hz ? hz : this.fz); return; }
    const dx = (x - x0) / len, dz = (z - z0) / len, bend = Math.atan2(this.fx * dz - this.fz * dx, this.fx * dx + this.fz * dz); this.fx = dx; this.fz = dz; if (hx !== hx) { hx = dx; hz = dz; }
    const sideways = Math.abs(dx * hz - dz * hx), r = (this.width * Math.abs(dx * hx + dz * hz) + PATCH * sideways) / 2, shove = 1 + 2 * sideways, slid = slip / len * c;
    const want = densityUnder(pressure), R = r + c, i0 = Math.floor((Math.min(x0, x) - R) / c), i1 = Math.floor((Math.max(x0, x) + R) / c), j0 = Math.floor((Math.min(z0, z) - R) / c), j1 = Math.floor((Math.max(z0, z) + R) / c); let thrown = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const ax = (i + 0.5) * c - x0, az = (j + 0.5) * c - z0, along = ax * dx + az * dz; if (along < -0.5 * c || along >= len) continue; // A little overlap behind, so that no cell is missed in a bend.
      const side = -ax * dz + az * dx, cov = clamp((r - Math.abs(side)) / c + 0.5, 0, 1); if (cov <= 0 || !f.at(i, j, true)) continue; const t = f.T, k = f.K;
      const out = press(f, NOTHING + (want - NOTHING) * cov, shove); let changed = out > 0;
      if (along >= 0 && slid > 1e-4) { thrown += dig(f, i, j, slid * cov, hx, hz) * c * c; f.at(i, j); }
      // Packed snow with little on top is polished by every pass, and more by a sliding tread.
      if (along >= 0 && t.pack[k] > 0.5 && t.depth[k] < 0.01 && t.ice[k] < 1) { t.ice[k] = Math.min(1, t.ice[k] + cov * (POLISH.pass + POLISH.slide * slid)); changed = true; }
      if (changed) f.touch(t);
      if (out > 0) { // Squeezed-out snow lands as a rim just outside the edge of the tyre, on the side it came from.
        const s = side >= 0 ? 1 : -1, far = r - Math.abs(side) + 1.5 * c, px = (i + 0.5) * c - dz * s * far, pz = (j + 0.5) * c + dx * s * far;
        f.at(Math.floor(px / c), Math.floor(pz / c), true); f.put(out, f.p.worked); f.touch(f.T); thrown += out * c * c;
      }
    }
    this.watch?.({ kind: 'tyre', x0, z0, x1: x, z1: z, width: this.width, pressure, slip, bend, sideways, thrown });
  }
  /** A wheel that spins on the spot digs itself in and polishes what is left under it. */
  private spin(x: number, z: number, r: number, slip: number, hx: number, hz: number) {
    const f = this.field, c = f.p.cell;
    for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) {
      if (Math.hypot((i + 0.5) * c - x, (j + 0.5) * c - z) > r || !f.at(i, j, true)) continue; const t = f.T, k = f.K; dig(f, i, j, slip, hx, hz);
      if (t.pack[k] > 0.5 && t.depth[k] < 0.01 && t.ice[k] < 1) { t.ice[k] = Math.min(1, t.ice[k] + POLISH.slide * slip); f.touch(t); }
    }
  }
}

/** A boot comes down at (x, z), pointing along (fx, fz). It presses the snow under it; nothing is pushed sideways. */
export function step(f: SnowField, x: number, z: number, fx: number, fz: number, pressure = 25000, length = 0.3, width = 0.11, watch: Watcher | null = null) {
  const c = f.p.cell, R = (length + width) / 2 + c, want = densityUnder(pressure); let depth = 0, n = 0;
  for (let j = Math.floor((z - R) / c); j <= Math.floor((z + R) / c); j++) for (let i = Math.floor((x - R) / c); i <= Math.floor((x + R) / c); i++) {
    const ax = (i + 0.5) * c - x, az = (j + 0.5) * c - z, cov = clamp((length / 2 - Math.abs(ax * fx + az * fz)) / c + 0.5, 0, 1) * clamp((width / 2 - Math.abs(-ax * fz + az * fx)) / c + 0.5, 0, 1); if (cov <= 0 || !f.at(i, j, true)) continue;
    depth += f.T.depth[f.K]; n++; const t = f.T, out = press(f, NOTHING + (want - NOTHING) * cov); if (out > 0) { f.put(out, want); f.touch(t); } // What would be squeezed out stays under the boot.
  }
  watch?.({ kind: 'boot', x, z, fx, fz, length, width, depth: n ? depth / n : 0 });
}

/** Where a blade's cutting edge is: its middle, the way it faces, and how high it is held above the pavement, metres. */
export interface Edge { x: number; z: number; fx: number; fz: number; bottom: number }
export interface BladeOptions {
  /** Half the width of the cutting edge, metres. */ half: number;
  /** How high snow can stand against it before it rolls on ahead, metres. */ tall: number;
  /** Loose snow that a lowered edge presses onto the pavement instead of taking along, kg/m2. A real edge leaves about 1. */ film?: number;
  /** Share of the snow near each end of the edge that slips out past it and stays behind as a windrow, 0 to 1. */ leak?: number;
}
export interface Pushed { /** kg the edge picked up in this move. */ cut: number; /** kg of that kept by the caller's bucket, out of the field. */ kept: number }

export class Blade implements Barrier {
  x = 0; z = 0; fx = 1; fz = 0; readonly half: number; private down = false; private cols: Float64Array; private vols: Float64Array; private bucket: { t: Tile; k: number; u: number }[][] = [];
  constructor(readonly field: SnowField, readonly o: BladeOptions) { this.half = o.half; const n = Math.ceil(2 * o.half / field.p.cell) + 1; this.cols = new Float64Array(n); this.vols = new Float64Array(n); for (let i = 0; i < n; i++) this.bucket.push([]); }
  /** The edge left the snow: what it pushed is free to slump back. */ lift() { if (this.down) { this.down = false; this.field.barriers.delete(this); } }
  /**
   * The edge is now at `e`. Loose snow that it passed over since the last call is cut off above `e.bottom` and laid
   * down ahead of it as a pile at the angle of repose, no higher than the blade is tall.
   * `scrape` (0 to 1) is how much of the bonded pack it lifts: a slow, pressed-down edge lifts most, a fast one skips.
   * `room` is how many kg the caller's bucket still takes; that much leaves the field and is returned as `kept`.
   */
  move(e: Edge, scrape = 0, room = 0, out: Pushed = { cut: 0, kept: 0 }): Pushed {
    const f = this.field, p = f.p, c = p.cell, A = c * c, half = this.half, ax = this.x, az = this.z, afx = this.fx, afz = this.fz, was = this.down; out.cut = out.kept = 0;
    this.x = e.x; this.z = e.z; this.fx = e.fx; this.fz = e.fz; if (!this.down) { this.down = true; f.barriers.add(this); } if (!was) return out;
    const { cols, vols } = this, n = cols.length, film = this.o.film ?? 0, leak = this.o.leak ?? 0; cols.fill(0); vols.fill(0);
    const R = half + c + Math.hypot(e.x - ax, e.z - az), i0 = Math.floor((e.x - R) / c), i1 = Math.floor((e.x + R) / c), j0 = Math.floor((e.z - R) / c), j1 = Math.floor((e.z + R) / c);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = (i + 0.5) * c, Z = (j + 0.5) * c, u = (X - e.x) * e.fx + (Z - e.z) * e.fz; if (u > 0 || u < -1.5) continue; // Only cells the edge has just gone over.
      if ((X - ax) * afx + (Z - az) * afz <= -0.5 * c) continue; const w = -(X - e.x) * e.fz + (Z - e.z) * e.fx, cov = clamp((half - Math.abs(w)) / c + 0.5, 0, 1); if (cov <= 0 || !f.at(i, j)) { if (cov <= 0 || f.heightAt(i, j) <= e.bottom + 1e-4) continue; f.at(i, j, true); }
      const t = f.T, k = f.K, base = t.pack[k] / p.packed, d = t.depth[k], keep = Math.max(0, e.bottom - base); let m = 0, vol = 0;
      if (d > keep + 1e-5) {
        const share = cov * (1 - keep / d); vol = d * share; m = f.lift(share);
        if (film > 0 && keep === 0) { const stays = Math.min(m, Math.max(0, film - t.pack[k]) * cov); t.pack[k] += stays; vol *= 1 - stays / m; m -= stays; }
      }
      if (scrape > 0 && e.bottom < base && t.pack[k] > film) { const off = (t.pack[k] - Math.max(film, e.bottom * p.packed)) * scrape * cov * (1 - 0.7 * t.ice[k]); if (off > 0) { t.pack[k] -= off; m += off; vol += off / p.worked; if (t.pack[k] < 0.05) t.ice[k] *= 1 - cov; } }
      if (m <= 0) continue; f.touch(t);
      // Near the ends some of it slips out sideways and stays where it is, as moved snow.
      const end = leak > 0 ? leak * clamp(1 - (half - Math.abs(w)) / 0.3, 0, 1) : 0; if (end > 0) { const s = m * end; f.put(s, Math.max(p.worked, s / (vol * end))); m -= s; vol *= 1 - end; }
      const col = clamp(Math.round((w + half) / c), 0, n - 1); cols[col] += m * A; vols[col] += vol * A; out.cut += m * A;
    }
    if (out.cut <= 0) return out;
    if (room > 0) { const share = Math.min(1, room / out.cut); out.kept = out.cut * share; f.ledger.taken += out.kept; if (share >= 1) return out; for (let q = 0; q < n; q++) { cols[q] *= 1 - share; vols[q] *= 1 - share; } }
    this.pour(e);
    return out;
  }
  /** Lay what each strip of the edge carries down ahead of it: filled up to a line that falls away from the blade at the angle of repose. */
  private pour(e: Edge) {
    const f = this.field, p = f.p, c = p.cell, A = c * c, half = this.half, { cols, vols, bucket } = this, n = cols.length, reach = 4, cap = e.bottom + this.o.tall;
    for (const b of bucket) b.length = 0;
    const R = half + reach + c, i0 = Math.floor((e.x - R) / c), i1 = Math.floor((e.x + R) / c), j0 = Math.floor((e.z - R) / c), j1 = Math.floor((e.z + R) / c);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = (i + 0.5) * c, Z = (j + 0.5) * c, u = (X - e.x) * e.fx + (Z - e.z) * e.fz; if (u <= 0 || u > reach) continue; const w = -(X - e.x) * e.fz + (Z - e.z) * e.fx; if (Math.abs(w) > half + 0.5 * c) continue;
      const col = clamp(Math.round((w + half) / c), 0, n - 1); if (cols[col] <= 0) continue; f.at(i, j, true); bucket[col].push({ t: f.T, k: f.K, u });
    }
    for (let q = 0; q < n; q++) {
      const mass = cols[q]; if (mass <= 0) continue; const cells = bucket[q];
      if (!cells.length) { f.at(Math.floor((e.x + e.fx * c) / c), Math.floor((e.z + e.fz * c) / c), true); f.put(mass / A, p.worked); f.touch(f.T); continue; } // Cannot happen on open ground; nothing may be lost if it does.
      const rho = Math.max(p.worked, mass / Math.max(vols[q], 1e-9)), need = mass / rho / A; // Metres of depth to hand out over the cells of this strip.
      const added = (L: number, capped: number) => { let s = 0; for (const { t, k, u } of cells) { const want = Math.min(capped, L - u * p.repose) - f.top(t, k); if (want > 0) s += want; } return s; };
      // Find the level of the line. If the blade's height is not room enough, the snow stands higher than the blade: it has nowhere else to go.
      let top = cap; if (added(cap + reach * p.repose + 1, cap) < need) top = Infinity; let lo = 0, hi = cap + reach * p.repose + 1; if (top === Infinity) while (added(hi, top) < need) hi *= 2;
      for (let it = 0; it < 26; it++) { const mid = (lo + hi) / 2; if (added(mid, top) < need) lo = mid; else hi = mid; }
      const got = added(hi, top), scale = got > 0 ? need / got : 0;
      for (const { t, k, u } of cells) { const want = (Math.min(top, hi - u * p.repose) - f.top(t, k)) * scale; if (want <= 0) continue; const m = want * rho; t.mass[k] += m; t.depth[k] += want; t.worked[k] += m; f.touch(t); }
    }
  }
  /** Loose snow standing in front of the edge, as kg and as a turning moment (kg m, positive to the left), for a vehicle to feel. */
  ahead(e: Edge, reach = 3, out = { mass: 0, moment: 0, full: 0 }) {
    const f = this.field, p = f.p, c = p.cell, half = this.half, R = half + reach + c; let mass = 0, moment = 0, face = 0, n = 0;
    for (let j = Math.floor((e.z - R) / c); j <= Math.floor((e.z + R) / c); j++) for (let i = Math.floor((e.x - R) / c); i <= Math.floor((e.x + R) / c); i++) {
      const X = (i + 0.5) * c, Z = (j + 0.5) * c, u = (X - e.x) * e.fx + (Z - e.z) * e.fz; if (u <= 0 || u > reach) continue; const w = -(X - e.x) * e.fz + (Z - e.z) * e.fx; if (Math.abs(w) > half || !f.at(i, j)) continue;
      const t = f.T, k = f.K, d = t.depth[k], keep = Math.max(0, e.bottom - t.pack[k] / p.packed); if (d <= keep) { if (u < 0.3) n++; continue; } const m = t.mass[k] * (1 - keep / d) * t.worked[k] / Math.max(t.mass[k], 1e-9); mass += m; moment += m * w; if (u < 0.3) { face += Math.min(1, (d - keep) / this.o.tall); n++; }
    }
    out.mass = mass * c * c; out.moment = moment * c * c; out.full = n ? face / n : 0; return out;
  }
}

/** Remove a share of the loose snow under a turned rectangle, `length` along (fx, fz). With `packed`, that share of the pack too. Returns kg. */
export function take(f: SnowField, x: number, z: number, fx: number, fz: number, length: number, width: number, share = 1, packed = 0): number {
  const c = f.p.cell, R = Math.hypot(length, width) / 2 + c; let kg = 0;
  for (let j = Math.floor((z - R) / c); j <= Math.floor((z + R) / c); j++) for (let i = Math.floor((x - R) / c); i <= Math.floor((x + R) / c); i++) {
    const ax = (i + 0.5) * c - x, az = (j + 0.5) * c - z, q = clamp((length / 2 - Math.abs(ax * fx + az * fz)) / c + 0.5, 0, 1) * clamp((width / 2 - Math.abs(-ax * fz + az * fx)) / c + 0.5, 0, 1) * share; if (q <= 0) continue;
    if (!f.at(i, j)) { if (f.heightAt(i, j) <= 0) continue; f.at(i, j, true); } const t = f.T, k = f.K; let m = f.lift(q); if (packed > 0) { const p = t.pack[k] * q * packed; t.pack[k] -= p; m += p; } if (m > 0) { kg += m; f.touch(t); }
  }
  kg *= c * c; f.ledger.taken += kg; return kg;
}

/** Drop `mass` kg of snow round a point, thickest in the middle: where a blower's stream lands, or a bucket is emptied. */
export function deposit(f: SnowField, x: number, z: number, radius: number, mass: number, density = f.p.worked) {
  if (!(mass > 0)) return; const c = f.p.cell, R = Math.max(radius, c), i0 = Math.floor((x - R) / c), i1 = Math.floor((x + R) / c), j0 = Math.floor((z - R) / c), j1 = Math.floor((z + R) / c); let sum = 0;
  for (let pass = 0; pass < 2; pass++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const w = 1 - Math.hypot((i + 0.5) * c - x, (j + 0.5) * c - z) / R; if (w <= 0) continue; if (!pass) { sum += w; continue; }
    f.at(i, j, true); f.put(mass * w / sum / (c * c), density); f.touch(f.T);
  }
  if (sum === 0) { f.at(Math.floor(x / c), Math.floor(z / c), true); f.put(mass / (c * c), density); f.touch(f.T); }
  f.ledger.deposited += mass;
}
