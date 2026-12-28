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
/** The cells that a turned rectangle can touch: from `u0` to `u1` along (fx, fz) from (x, z), and `half` to each side. Into `box` as first and last cell each way. */
const box = { i0: 0, i1: 0, j0: 0, j1: 0 };
function reach(x: number, z: number, fx: number, fz: number, u0: number, u1: number, half: number, c: number) {
  const ax = Math.abs(fx), az = Math.abs(fz), mx = x + fx * (u0 + u1) / 2, mz = z + fz * (u0 + u1) / 2, l = (u1 - u0) / 2, rx = ax * l + az * half + c, rz = az * l + ax * half + c;
  box.i0 = Math.floor((mx - rx) / c); box.i1 = Math.floor((mx + rx) / c); box.j0 = Math.floor((mz - rz) / c); box.j1 = Math.floor((mz + rz) / c); return box;
}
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
  /** With this, snow within so many metres of an end slips past it (see `leak`) and comes to lie outside the edge, and what finds no room in front of a full blade goes there too. */ spill?: number;
  /** Share of what a full blade cannot hold that comes down behind its edge instead of beside it, in lumps, 0 to 1. Only with `spill`. */ over?: number;
  /** Pushing presses snow together. With this, a full blade presses part of what it cannot hold into the pile, up to this density, kg/m3. Only with `spill`. */ dense?: number;
  /** Uneven wear: how much of `film` stays, by place across the edge, metres from its middle. */ wear?: (w: number) => number;
  /** Side plates that reach this far ahead of the edge and keep sliding snow in, metres. */ plate?: number;
}
/** Share of the surplus of a full blade that loose snow lets itself be pressed into. */ const PRESSED = 0.7;
export interface Pushed { /** kg the edge picked up in this move. */ cut: number; /** kg of that kept by the caller's bucket, out of the field. */ kept: number }

export class Blade implements Barrier {
  x = 0; z = 0; fx = 1; fz = 0; readonly half: number; private down = false; private cols: Float64Array; private vols: Float64Array; private bucket: { t: Tile[]; k: number[]; u: number[] }[] = []; private plates: Barrier[] = [];
  constructor(readonly field: SnowField, readonly o: BladeOptions) { this.half = o.half; const n = Math.ceil(2 * o.half / field.p.cell) + 1; this.cols = new Float64Array(n); this.vols = new Float64Array(n); for (let i = 0; i < n; i++) this.bucket.push({ t: [], k: [], u: [] }); if (o.plate) for (let i = 0; i < 2; i++) this.plates.push({ x: 0, z: 0, fx: 0, fz: 1, half: o.plate / 2 }); }
  /** The edge left the snow: what it pushed is free to slump back. */ lift() { if (this.down) { this.down = false; this.field.barriers.delete(this); for (const q of this.plates) this.field.barriers.delete(q); } }
  /**
   * The edge is now at `e`. Loose snow that it passed over since the last call is cut off above `e.bottom` and laid
   * down ahead of it as a pile at the angle of repose, no higher than the blade is tall.
   * `scrape` (0 to 1) is how much of the bonded pack it lifts: a slow, pressed-down edge lifts most, a fast one skips.
   * `room` is how many kg the caller's bucket still takes; that much leaves the field and is returned as `kept`.
   */
  move(e: Edge, scrape = 0, room = 0, out: Pushed = { cut: 0, kept: 0 }): Pushed {
    const f = this.field, p = f.p, c = p.cell, A = c * c, half = this.half, ax = this.x, az = this.z, afx = this.fx, afz = this.fz, was = this.down; out.cut = out.kept = 0;
    this.x = e.x; this.z = e.z; this.fx = e.fx; this.fz = e.fz; if (!this.down) { this.down = true; f.barriers.add(this); for (const q of this.plates) f.barriers.add(q); }
    this.plates.forEach((q, i) => { const s = i ? 1 : -1; q.x = e.x - e.fz * s * half + e.fx * q.half; q.z = e.z + e.fx * s * half + e.fz * q.half; q.fx = -e.fz; q.fz = e.fx; }); if (!was) return out;
    const { cols, vols } = this, n = cols.length, full = this.o.film ?? 0, wear = this.o.wear, leak = this.o.leak ?? 0, spill = this.o.spill ?? 0; cols.fill(0); vols.fill(0);
    const back = Math.min(1.5, Math.hypot(e.x - ax, e.z - az) + half * Math.abs(afx * e.fz - afz * e.fx) + c), { i0, i1, j0, j1 } = reach(e.x, e.z, e.fx, e.fz, -back, 0, half + c, c);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = (i + 0.5) * c, Z = (j + 0.5) * c, u = (X - e.x) * e.fx + (Z - e.z) * e.fz; if (u > 0 || u < -back) continue; // Only cells the edge has just gone over.
      if ((X - ax) * afx + (Z - az) * afz <= -0.5 * c) continue; const w = -(X - e.x) * e.fz + (Z - e.z) * e.fx, cov = clamp((half - Math.abs(w)) / c + 0.5, 0, 1); if (cov <= 0 || !f.at(i, j)) { if (cov <= 0 || f.heightAt(i, j) <= e.bottom + 1e-4) continue; f.at(i, j, true); }
      const t = f.T, k = f.K, film = wear ? full * wear(w) : full, base = t.pack[k] / p.packed, d = t.depth[k], keep = Math.max(0, e.bottom - base); let m = 0, vol = 0;
      if (d > keep + 1e-5) {
        const share = cov * (1 - keep / d); vol = d * share; m = f.lift(share);
        if (film > 0 && keep === 0) { const stays = Math.min(m, Math.max(0, film - t.pack[k]) * cov); t.pack[k] += stays; vol *= 1 - stays / m; m -= stays; }
      }
      if (scrape > 0 && e.bottom < base && t.pack[k] > film) { const off = (t.pack[k] - Math.max(film, e.bottom * p.packed)) * scrape * cov * (1 - 0.7 * t.ice[k]); if (off > 0) { t.pack[k] -= off; m += off; vol += off / p.worked; if (t.pack[k] < 0.05) t.ice[k] *= 1 - cov; } }
      if (m <= 0) continue; f.touch(t);
      // Near the ends some of it slips out sideways and stays where it is, as moved snow.
      const end = leak > 0 ? leak * clamp(1 - (half - Math.abs(w)) / (spill || 0.3), 0, 1) : 0; if (end > 0) { const s = m * end; if (spill) this.beside(e, w >= 0 ? 1 : -1, s, hash(i, j)); else f.put(s, Math.max(p.worked, s / (vol * end))); m -= s; vol *= 1 - end; }
      const col = clamp(Math.round((w + half) / c), 0, n - 1); cols[col] += m * A; vols[col] += vol * A; out.cut += m * A;
    }
    if (out.cut <= 0) return out;
    if (room > 0) { const share = Math.min(1, room / out.cut); out.kept = out.cut * share; f.ledger.taken += out.kept; if (share >= 1) return out; for (let q = 0; q < n; q++) { cols[q] *= 1 - share; vols[q] *= 1 - share; } }
    this.pour(e);
    return out;
  }
  /** Put snow (kg/m2 on one cell) down just outside an end of the edge. It slides to its own shape from there. `dice` is 0 to 1. */
  private beside(e: Edge, side: number, mass: number, dice: number, long = 0.4) { const f = this.field, c = f.p.cell, w = side * (this.half + c + 0.5 * dice), u = long * (dice * 7 % 1); f.at(Math.floor((e.x + e.fx * u - e.fz * w) / c), Math.floor((e.z + e.fz * u + e.fx * w) / c), true); f.put(mass, f.p.worked); f.touch(f.T); }
  /** What finds no room ahead of a full blade: most runs over the side plates, all along them, and lies there as a ridge once the blade has gone by. Some falls over the top. Nothing of it moves on with the blade. */
  private overflow(e: Edge, q: number, mass: number) {
    const f = this.field, c = f.p.cell, half = this.half, w = q * c - half, s = w < 0 ? -1 : 1, long = this.o.plate ?? 0.4, parts = 4, spot = Math.floor((e.x + e.z) * 9), dice = (n: number) => hash(q + n * 31, spot);
    // Over the top it falls in lumps near the ends, where the machine's own wheels do not pack it.
    const lump = dice(5) < 0.12 ? (this.o.over ?? 0) / 0.12 : 0, top = Math.abs(w) > half * 0.52 ? mass * Math.min(1, lump) : 0;
    if (top > 0) { const u = -0.35 - 0.5 * dice(6); f.at(Math.floor((e.x + e.fx * u - e.fz * w) / c), Math.floor((e.z + e.fz * u + e.fx * w) / c), true); f.put(top, f.p.worked); f.touch(f.T); }
    for (let i = 0; i < parts; i++) this.beside(e, s, (mass - top) / parts, dice(i), long);
  }
  /** Lay what each strip of the edge carries down ahead of it: filled up to a line that falls away from the blade at the angle of repose. */
  private pour(e: Edge) {
    const f = this.field, p = f.p, c = p.cell, A = c * c, half = this.half, { cols, vols, bucket } = this, n = cols.length, far = 3, cap = e.bottom + this.o.tall;
    for (const b of bucket) b.t.length = b.k.length = b.u.length = 0;
    const { i0, i1, j0, j1 } = reach(e.x, e.z, e.fx, e.fz, 0, far, half + c, c);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = (i + 0.5) * c, Z = (j + 0.5) * c, u = (X - e.x) * e.fx + (Z - e.z) * e.fz; if (u <= 0 || u > far) continue; const w = -(X - e.x) * e.fz + (Z - e.z) * e.fx; if (Math.abs(w) > half + 0.5 * c) continue;
      const col = clamp(Math.round((w + half) / c), 0, n - 1); if (cols[col] <= 0) continue; f.at(i, j, true); const b = bucket[col]; b.t.push(f.T); b.k.push(f.K); b.u.push(u);
    }
    for (let q = 0; q < n; q++) {
      const mass = cols[q]; if (mass <= 0) continue; const cells = bucket[q], N = cells.t.length, { packed, repose } = p;
      if (!N) { f.at(Math.floor((e.x + e.fx * c) / c), Math.floor((e.z + e.fz * c) / c), true); f.put(mass / A, p.worked); f.touch(f.T); continue; } // Cannot happen on open ground; nothing may be lost if it does.
      let rho = Math.max(p.worked, mass / Math.max(vols[q], 1e-9)), room = mass / rho / A; const loose = rho, dense = Math.max(loose, this.o.dense ?? 0); let need = room; // Metres of depth to hand out over the cells of this strip.
      const added = (L: number, capped: number) => { let s = 0; for (let i = 0; i < N; i++) { const t = cells.t[i], k = cells.k[i], want = Math.min(capped, L - cells.u[i] * repose) - t.pack[k] / packed - t.depth[k]; if (want > 0) s += want; } return s; };
      // Find the level of the line. If the blade's height is not room enough, the snow stands higher than the blade: it has nowhere else to go.
      // A blade with `spill` holds no more than lies level between its side plates, up to half their length, and the slope ahead of that: a pile with a flat top would grow on ahead, and be pushed along for ever.
      let top = cap; const most = this.o.spill ? cap + (this.o.plate ?? 0) / 2 * repose : cap + far * repose + 1, fits = added(most, cap); if (fits < need) { if (this.o.spill) { /* The denser the pile is already, the less goes in, and the more runs over. */ if (fits > 0 && dense > loose) { rho = Math.min(dense, loose * (1 + (room / fits - 1) * PRESSED * (dense - loose) / (dense - p.worked))); room = mass / rho / A; } need = Math.min(room, fits); if (room > fits) this.overflow(e, q, (room - fits) * rho); if (need <= 0) continue; } else top = Infinity; } let lo = 0, hi = most; if (top === Infinity) while (added(hi, top) < need) hi *= 2;
      for (let it = 0; it < 13; it++) { const mid = (lo + hi) / 2; if (added(mid, top) < need) lo = mid; else hi = mid; }
      const got = added(hi, top), scale = got > 0 ? need / got : 0;
      for (let i = 0; i < N; i++) { const t = cells.t[i], k = cells.k[i], want = (Math.min(top, hi - cells.u[i] * repose) - t.pack[k] / packed - t.depth[k]) * scale; if (want <= 0) continue; const m = want * rho; t.mass[k] += m; t.depth[k] += want; t.worked[k] += m; f.touch(t); }
    }
  }
  /** Loose snow standing in front of the edge, as kg and as a turning moment (kg m, positive to the left), for a vehicle to feel. */
  ahead(e: Edge, far = 3, out = { mass: 0, moment: 0, full: 0 }) {
    const f = this.field, p = f.p, c = p.cell, half = this.half, { i0, i1, j0, j1 } = reach(e.x, e.z, e.fx, e.fz, 0, far, half, c); let mass = 0, moment = 0, face = 0, n = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const X = (i + 0.5) * c, Z = (j + 0.5) * c, u = (X - e.x) * e.fx + (Z - e.z) * e.fz; if (u <= 0 || u > far) continue; const w = -(X - e.x) * e.fz + (Z - e.z) * e.fx; if (Math.abs(w) > half || !f.at(i, j)) continue;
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

/** A patch of ground: its middle, its size along and across (fx, fz), and over how many metres its edge fades. */
export interface Patch { x: number; z: number; fx: number; fz: number; length: number; width: number; soft?: number }
/** What to lay down. Kinds left out stay as they are. */
export interface Lay { /** Untouched loose snow, metres. */ fresh?: number; /** Moved loose snow, metres. */ moved?: number; /** Bonded snow, kg/m2. */ pack?: number; /** 0 to 1. */ ice?: number }
/** Set what lies in a patch, for building a scene: a cleared lane, a drift, a sheet of ice. Counted as put down or taken. */
export function lay(f: SnowField, a: Patch, what: Lay) {
  const c = f.p.cell, soft = Math.max(a.soft ?? 0, c), R = Math.hypot(a.length, a.width) / 2 + soft, { fresh, worked } = f.p; let net = 0;
  for (let j = Math.floor((a.z - R) / c); j <= Math.floor((a.z + R) / c); j++) for (let i = Math.floor((a.x - R) / c); i <= Math.floor((a.x + R) / c); i++) {
    const ax = (i + 0.5) * c - a.x, az = (j + 0.5) * c - a.z, q = clamp((a.length / 2 - Math.abs(ax * a.fx + az * a.fz)) / soft + 0.5, 0, 1) * clamp((a.width / 2 - Math.abs(-ax * a.fz + az * a.fx)) / soft + 0.5, 0, 1); if (q <= 0) continue;
    f.at(i, j, true); const t = f.T, k = f.K; if (t.open && !t.open[k]) continue; const m = t.mass[k], d = t.depth[k], w = Math.min(t.worked[k], m), before = m + t.pack[k]; let mu = m - w, mw = w, dw = m > 0 ? d * w / m : 0, du = d - dw;
    if (what.fresh !== undefined) { du += (what.fresh - du) * q; mu += (what.fresh * fresh - mu) * q; } if (what.moved !== undefined) { dw += (what.moved - dw) * q; mw += (what.moved * worked - mw) * q; }
    if (mu < 1e-7 || du < 1e-8) mu = du = 0; if (mw < 1e-7 || dw < 1e-8) mw = dw = 0; t.mass[k] = mu + mw; t.depth[k] = du + dw; t.worked[k] = mw;
    if (what.pack !== undefined) t.pack[k] += (what.pack - t.pack[k]) * q; if (what.ice !== undefined) t.ice[k] += (what.ice - t.ice[k]) * q; net += t.mass[k] + t.pack[k] - before; f.touch(t);
  }
  if (net > 0) f.ledger.deposited += net * c * c; else f.ledger.taken -= net * c * c;
}
/** Something broad passes over the snow and presses it down by `by` metres, as far as loose snow gives: the belly of a vehicle. Nothing is moved away. */
export function flatten(f: SnowField, x: number, z: number, half: number, by: number) {
  const c = f.p.cell, dense = f.p.worked;
  for (let j = Math.floor((z - half) / c); j <= Math.floor((z + half) / c - 1e-9); j++) for (let i = Math.floor((x - half) / c); i <= Math.floor((x + half) / c - 1e-9); i++) {
    if (!f.at(i, j, true)) continue; const t = f.T, k = f.K, m = t.mass[k], d = t.depth[k], least = m / dense; if (d <= least) continue; t.depth[k] = Math.max(least, d - by); t.worked[k] = Math.min(m, t.worked[k] + m * Math.min(1, by / (d - least))); f.touch(t);
  }
}
