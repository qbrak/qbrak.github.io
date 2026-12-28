/**
 * Snow for the snow jobs: plow, loader, blower, shovelling crew. The snow itself is a `SnowField` (`src/snowpack`), the model
 * that stands apart from the game. This sheet lets the jobs go on speaking the way they did to the old `SnowLayer`: what
 * they read is a copy of the model, and whatever they do to the snow is done to the model and shows in the copy a frame later.
 */
import { Blade, deposit, flatten, lay, SnowField, step, Tyre } from '../snowpack/index.ts';
import { CELL, DENSITY, wear, type Edge, type Mix, type Patch, type Tread } from './layer.ts';
import { FieldSheet } from './sheet.ts';

/** Snow stands this much higher than a blade with side plates is tall, before it runs over. */ const HEAPED = 1.04; /** What pushed snow is pressed to at most, kg/m3. Plowed banks weigh 250 to 400. */ const DENSE = 280;
/** Film that a cutting edge leaves on the pavement, kg/m2, and the share of a full film that `take` leaves on average. */ const FILM = 1, WORN = 0.67;
/** Length of a tyre's contact patch, metres, and the pressures a tyre can have, pascals. */ const PATCH = 0.22, PRESSURE = { least: 60000, most: 900000 };
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

export class JobSheet extends FieldSheet {
  /** Seconds that the snow slides in the next `settle`. Whoever steps the job sets it once a frame. */ dt = 0;
  protected override film = 2.3; private blade: Blade | null = null; private tyres = new Map<number, Tyre>();
  /** A sheet over the ground from (x0, z0), `w` by `d` metres, on a model with the game's densities. */
  static over(x0: number, z0: number, w: number, d: number) { return new JobSheet(new SnowField({ fresh: DENSITY.powder, worked: DENSITY.heap, packed: DENSITY.pack, settleRate: 60, /* The picture shows 25 cm cells, so half of that is fine enough here, and four times cheaper than the model's own 6 cm. */ cell: 0.125, tile: 16 }), x0 + w / 2, z0 + d / 2, Math.max(w, d)); }

  override fill(m: Mix, p?: Patch) {
    const F = this.field, P = F.p, what = { fresh: m.powder, moved: m.heap, pack: m.pack === undefined ? undefined : m.pack * P.packed, ice: m.ice };
    if (p) lay(F, { x: p.x, z: p.z, fx: Math.cos(p.yaw ?? 0), fz: -Math.sin(p.yaw ?? 0), length: p.w, width: p.d, soft: p.soft }, what);
    else { /* Everywhere: the untouched ground, and whatever has been touched. */ const v = F.virgin; if (m.powder !== undefined) { v.depth = m.powder; v.mass = m.powder * P.fresh; } if (m.pack !== undefined) v.pack = m.pack * P.packed; if (m.ice !== undefined) v.ice = m.ice; if (F.tileCount || m.heap) lay(F, { x: this.x0 + this.width / 2, z: this.z0 + this.depth / 2, fx: 1, fz: 0, length: this.width, width: this.depth }, what); }
    super.fill(m, p);
  }
  override add(x: number, z: number, radius: number, volume: number, kind: 'powder' | 'heap' = 'heap') { deposit(this.field, x, z, radius, volume * DENSITY[kind], kind === 'powder' ? this.field.p.fresh : this.field.p.worked); }
  override take(x: number, z: number, yaw: number, width: number, length: number, share = 1, packed = 0, film = 0): number {
    const F = this.field, c = F.p.cell, fx = Math.cos(yaw), fz = -Math.sin(yaw), R = (width + length) / 2 + c, T = this.taken, stays = film * F.p.packed * WORN; let fresh = 0, moved = 0, hard = 0;
    for (let j = Math.floor((z - R) / c); j <= Math.floor((z + R) / c); j++) for (let i = Math.floor((x - R) / c); i <= Math.floor((x + R) / c); i++) {
      const ax = (i + 0.5) * c - x, az = (j + 0.5) * c - z, q = clamp((length / 2 - Math.abs(ax * fx + az * fz)) / c + 0.5, 0, 1) * clamp((width / 2 - Math.abs(-ax * fz + az * fx)) / c + 0.5, 0, 1) * share; if (q <= 0) continue;
      if (!F.at(i, j)) { if (F.heightAt(i, j) <= 0) continue; F.at(i, j, true); } const t = F.T, k = F.K, m = t.mass[k], w = m > 0 ? Math.min(1, t.worked[k] / m) : 0; let up = F.lift(q), p = 0;
      if (packed > 0) { p = Math.max(0, t.pack[k] - film * F.p.packed) * q * packed; t.pack[k] -= p; }
      if (stays > 0 && q > 0.3 && t.pack[k] < stays) { const left = Math.min(up, stays - t.pack[k]); t.pack[k] += left; up -= left; }
      if (up + p <= 0) continue; fresh += up * (1 - w); moved += up * w; hard += p; F.touch(t);
    }
    if (fresh + moved + hard > 0) this.cleared(x, z, yaw, width, length, film > 0);
    const A = c * c; F.ledger.taken += (fresh + moved + hard) * A; T.powder = fresh * A / DENSITY.powder; T.heap = moved * A / DENSITY.heap; T.pack = hard * A / DENSITY.pack; return T.powder + T.heap + T.pack;
  }
  override skim(k: number, stay: number): number {
    const F = this.field, P = F.p, c = P.cell, x = this.x0 + k % this.nx * CELL, z = this.z0 + ((k / this.nx) | 0) * CELL, n = Math.round(CELL / c), keep = stay * P.fresh; let kg = 0;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { F.at(Math.floor((x + (a + 0.5) * c) / c), Math.floor((z + (b + 0.5) * c) / c), true); const t = F.T, q = F.K; if (t.open && !t.open[q] || t.mass[q] <= keep) continue; kg += F.lift(1 - keep / t.mass[q]) * c * c; F.touch(t); }
    F.ledger.taken += kg; return kg / DENSITY.heap;
  }
  override squash(k: number, by: number) { flatten(this.field, this.x0 + (k % this.nx + 0.5) * CELL, this.z0 + (((k / this.nx) | 0) + 0.5) * CELL, CELL / 2, by); }
  /** The cutting edge moved to `b`. Returns the m3 of heaped snow that went into the bucket. */
  override scoop(a: Edge, b: Edge, speed: number, room: number): number {
    if (b.bottom > 0.5) { this.blade?.lift(); return 0; } const low = b.bottom < 0.03;
    const B = this.blade ??= new Blade(this.field, { half: b.half, tall: b.tall * (b.plate ? HEAPED : 1), leak: b.leak, plate: b.plate, spill: b.plate ? 0.8 : undefined, dense: DENSE, wear }); if (Math.hypot(b.x - B.x, b.z - B.z) > 1.5) B.lift();
    // A cutting edge never leaves bare ground, and leaves more the faster it goes. Slow and pressed down it lifts nearly all of the packed snow.
    B.o.film = low ? FILM * clamp(0.6 + speed * 0.12, 0.65, 1.12) : 0;
    this.swept(a, b, low); return B.move({ x: b.x, z: b.z, fx: Math.cos(b.yaw), fz: -Math.sin(b.yaw), bottom: low ? 0 : b.bottom - 0.02 }, low ? clamp(1.12 - speed / 3.8, 0.06, 0.97) : 0, room * DENSITY.heap).kept / DENSITY.heap;
  }
  override press(x0: number, z0: number, x1: number, z1: number, width: number, load: number, slip = 0, dt = 1 / 60, tread: Tread = 'plain', rolled = 0, bend = 0) {
    super.press(x0, z0, x1, z1, width, load, slip, dt, tread, rolled, bend); if (!(load > 0)) return;
    const key = Math.round(width * 1000); let t = this.tyres.get(key); if (!t) this.tyres.set(key, t = new Tyre(this.field, width)); const p = clamp(load / (width * PATCH), PRESSURE.least, PRESSURE.most); t.lift(); t.roll(x0, z0, p); t.roll(x1, z1, p, slip * dt);
  }
  override print(x: number, z: number, yaw: number) { super.print(x, z, yaw); step(this.field, x, z, Math.cos(yaw), -Math.sin(yaw)); }
  override fall(depth: number) { super.fall(depth); this.field.fall(depth * this.field.p.fresh); }
  override thaw(depth?: number) { if (depth) this.field.melt(depth * this.field.p.fresh); }
  override shelter(cover: (x: number, z: number) => boolean) { super.shelter(cover); this.field.roof((x, z) => !cover(x, z)); }
  override settle() { if (this.dt > 0) { this.field.settle(this.dt); this.dt = 0; } super.settle(); }
  /** Everything loose, as m3 of heaped snow. Only its changes mean something. */ override get volume() { return this.field.looseSurplus / DENSITY.heap; }
}
