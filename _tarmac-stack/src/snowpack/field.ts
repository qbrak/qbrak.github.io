/**
 * Snow on flat ground, as a model with no knowledge of any game. No imports, no drawing, no clock of its own.
 *
 * Every cell of the ground holds four things:
 * - loose snow as `mass` (kg/m2) and `depth` (m). Its density is mass / depth and changes with what happened to it:
 *   about 100 as it fell, about 165 after it was pushed or thrown, up to 450 under a boot;
 * - `worked`: how much of that loose mass has been moved at least once. Snow that lies where it fell holds a
 *   vertical cut; snow that was moved slides to its angle of repose;
 * - `pack` (kg/m2): snow that tyres have bonded to the ground. Fixed density, hard, a blade only scrapes it;
 * - `ice`: a glaze on top of the pack or pavement, 0 to 1.
 *
 * The ground has no edges. It is cut into tiles, and a tile exists only once something has touched the snow there.
 * Everywhere else the snow is `virgin`: one column that falling and melting snow change for the whole world at once.
 *
 * Units: metres, kilograms, seconds, pascals. x and z are the two ground axes; directions are unit vectors (fx, fz).
 * Mass is never created or lost by accident: every kilogram that enters or leaves the tiles is counted in `ledger`.
 */
export interface SnowParams {
  /** Size of a cell, metres, and cells along one side of a tile. */ cell: number; tile: number;
  /** Densities, kg/m3: falling snow, snow that was pushed or thrown, and snow bonded to the ground by tyres. */ fresh: number; worked: number; packed: number;
  /** Loose snow pressed to this density bonds to the ground and becomes pack, kg/m3. */ bondAt: number;
  /** Steepest slope that moved snow holds (rise over run), and how high a cut through untouched snow stands, metres. */ repose: number; stand: number;
  /** Share of the snow under a tyre or boot that is squeezed out to the sides instead of pressed down, at most. */ squeeze: number;
  /** Sliding steps per second. More is faster avalanches and more work. */ settleRate: number;
  /** Falling and melting snow reach the tiles in steps of this many kg/m2, so the result does not depend on the frame rate. */ weatherStep: number;
  /** Falling snow fills hollows faster than it covers bumps. A hollow this deep gets twice its share, metres. 0 turns it off. */ level: number;
  /** Melt, kg/m2, that removes a full glaze of ice. */ glaze: number;
}
export const DEFAULTS: SnowParams = { cell: 0.0625, tile: 32, fresh: 100, worked: 165, packed: 520, bondAt: 450, repose: 0.84, stand: 0.15, squeeze: 0.25, settleRate: 120, weatherStep: 0.2, level: 0.05, glaze: 2 };

/** What lies at one point. */
export interface Column {
  /** Loose snow: kg/m2, metres, and the share of it that has been moved, 0 to 1. */ mass: number; depth: number; worked: number;
  /** Bonded snow, kg/m2, and the glaze on it, 0 to 1. */ pack: number; ice: number;
  /** Top of the snow above the pavement, metres. */ height: number;
  /** Density of the loose snow, kg/m3. 0 where there is none. */ density: number;
}
export const column = (): Column => ({ mass: 0, depth: 0, worked: 0, pack: 0, ice: 0, height: 0, density: 0 });

/** Kilograms that crossed the border of the tiles, by cause. `SnowField.balance()` checks them against what lies there. */
export interface Ledger { /** Virgin snow that a new tile took over. */ adopted: number; fallen: number; melted: number; /** Put down by `deposit` or a tool. */ deposited: number; /** Removed by `take` or a tool. */ taken: number; /** Lay in tiles that `forget` let go. */ forgotten: number }

export class Tile {
  readonly mass: Float64Array; readonly depth: Float32Array; readonly worked: Float32Array; readonly pack: Float64Array; readonly ice: Float32Array;
  /** 1 where snow can fall, 0 under a roof. Null when the whole tile is open. */ open: Uint8Array | null = null;
  /** Goes up whenever anything in the tile changes. A renderer keeps the last number it drew. */ version = 1;
  /** Sliding steps for which the tile is still looked at. */ hot = 0;
  /** How many steps of the weather have reached this tile. */ seen = 0;
  constructor(/** Position in tiles. */ readonly ix: number, readonly iz: number, /** Cells along one side. */ readonly n: number, /** West and south corner, metres. */ readonly x0: number, readonly z0: number) {
    const c = n * n; this.mass = new Float64Array(c); this.depth = new Float32Array(c); this.worked = new Float32Array(c); this.pack = new Float64Array(c); this.ice = new Float32Array(c);
  }
}

/** A line that sliding snow does not cross: a blade standing in the snow. */
export interface Barrier { x: number; z: number; fx: number; fz: number; half: number }

const HOT = 30;

export class SnowField {
  readonly p: SnowParams;
  /** What lies on ground that nothing has touched. */ readonly virgin = { mass: 0, depth: 0, pack: 0, ice: 0 };
  readonly ledger: Ledger = { adopted: 0, fallen: 0, melted: 0, deposited: 0, taken: 0, forgotten: 0 };
  readonly barriers = new Set<Barrier>();
  private map = new Map<number, Tile>(); private last: Tile | null = null; private hot = new Set<Tile>();
  private due = { fall: 0, volume: 0, melt: 0 }; /** Steps of weather that some tile has not had yet: mass above zero fell with that depth, below zero melted. */ private log: { mass: number; depth: number; /** Metres that fell in all steps before this one. */ before: number }[] = []; private fell = 0; private now = 0; private slide = 0; private flip = 0; private weights: Float32Array; private near: Float32Array; private wide: Float32Array; private around: (Tile | null)[] = new Array(9).fill(null);
  /** The tile and cell that `at` found last. */ T!: Tile; K = 0;

  /** `open` says where snow can fall and lie as virgin snow: false under a roof. */
  constructor(params: Partial<SnowParams> = {}, public open: ((x: number, z: number) => boolean) | null = null) { this.p = { ...DEFAULTS, ...params }; const n = this.p.tile; this.weights = new Float32Array(n * n); this.near = new Float32Array((n + 2) ** 2); this.wide = new Float32Array((n + 6) ** 2); }

  // ---- Reading -------------------------------------------------------------------------------------------------

  /** All tiles that exist, for a renderer or a test. A tile far from everything may be a few frames behind the weather: see `catchUp`. */ tiles(): IterableIterator<Tile> { return this.map.values(); }
  get tileCount() { return this.map.size; }
  /** Height of virgin snow, metres. */ get virginHeight() { return this.virgin.pack / this.p.packed + this.virgin.depth; }
  /** Top of the snow in one cell of a tile, metres above the pavement. */ top(t: Tile, k: number) { return t.pack[k] / this.p.packed + t.depth[k]; }

  /** The tile at tile position (ix, iz). With `make` it comes into being, holding the virgin snow. */
  tile(ix: number, iz: number, make = false): Tile | null {
    const l = this.last; if (l && l.ix === ix && l.iz === iz) return l;
    const key = (ix + 32768) + (iz + 32768) * 65536; let t = this.map.get(key);
    if (!t) { if (!make) return null; t = this.create(ix, iz); t.seen = this.log.length; this.map.set(key, t); } else if (t.seen < this.log.length) this.sync(t);
    return this.last = t;
  }
  private create(ix: number, iz: number): Tile {
    const { tile: n, cell } = this.p, t = new Tile(ix, iz, n, ix * n * cell, iz * n * cell), v = this.virgin; let cells = n * n;
    if (this.open) { const o = new Uint8Array(n * n); cells = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (this.open(t.x0 + (i + 0.5) * cell, t.z0 + (j + 0.5) * cell)) { o[j * n + i] = 1; cells++; } if (cells < n * n) t.open = o; }
    for (let k = 0; k < n * n; k++) { if (t.open && !t.open[k]) continue; t.mass[k] = v.mass; t.depth[k] = v.depth; t.pack[k] = v.pack; t.ice[k] = v.ice; }
    this.ledger.adopted += (v.mass + v.pack) * cells * cell * cell; return t;
  }
  /** Find the cell with whole-number position (i, j) in cells. Sets `T` and `K`. Without `make`, false where no tile exists. */
  at(i: number, j: number, make = false): boolean {
    const n = this.p.tile, ix = Math.floor(i / n), iz = Math.floor(j / n), t = this.tile(ix, iz, make); if (!t) return false;
    this.T = t; this.K = (j - iz * n) * n + (i - ix * n); return true;
  }
  /** Top of the snow in cell (i, j), without making a tile. */
  heightAt(i: number, j: number): number {
    if (this.at(i, j)) return this.top(this.T, this.K);
    const c = this.p.cell; return this.open && !this.open((i + 0.5) * c, (j + 0.5) * c) ? 0 : this.virginHeight;
  }
  /** What lies at a point, blended between the four nearest cells. Writes into `out` and returns it. Makes no tile. */
  sample(x: number, z: number, out: Column): Column {
    const c = this.p.cell, u = x / c - 0.5, v = z / c - 0.5, i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j; let mass = 0, depth = 0, worked = 0, pack = 0, ice = 0;
    for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
      const w = (a ? p : 1 - p) * (b ? q : 1 - q); if (w === 0) continue;
      if (this.at(i + a, j + b)) { const t = this.T, k = this.K; mass += t.mass[k] * w; depth += t.depth[k] * w; worked += t.worked[k] * w; pack += t.pack[k] * w; ice += t.ice[k] * w; }
      else if (!this.open || this.open((i + a + 0.5) * c, (j + b + 0.5) * c)) { const g = this.virgin; mass += g.mass * w; depth += g.depth * w; pack += g.pack * w; ice += g.ice * w; }
    }
    out.mass = mass; out.depth = depth; out.worked = mass > 0 ? Math.min(1, worked / mass) : 0; out.pack = pack; out.ice = ice; out.height = pack / this.p.packed + depth; out.density = depth > 1e-6 ? mass / depth : 0; return out;
  }
  /** Kilograms of snow, loose and packed, in all tiles. */
  liveMass(): number { this.catchUp(); let s = 0; for (const t of this.map.values()) for (let k = 0; k < t.mass.length; k++) s += t.mass[k] + t.pack[k]; return s * this.p.cell * this.p.cell; }
  /** Kilograms that are unaccounted for: what lies in the tiles against what the ledger says should lie there. Zero but for rounding. */
  balance(): number { const l = this.ledger; return this.liveMass() - (l.adopted + l.fallen - l.melted + l.deposited - l.taken - l.forgotten); }
  /** Kilograms inside a rectangle of whole cells, virgin ground included. For tests and counters. */
  massIn(x0: number, z0: number, x1: number, z1: number): number {
    const c = this.p.cell, i0 = Math.round(x0 / c), i1 = Math.round(x1 / c), j0 = Math.round(z0 / c), j1 = Math.round(z1 / c), v = this.virgin.mass + this.virgin.pack; let s = 0;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) s += this.at(i, j) ? this.T.mass[this.K] + this.T.pack[this.K] : !this.open || this.open((i + 0.5) * c, (j + 0.5) * c) ? v : 0;
    return s * c * c;
  }
  /** Everything that must never be true, as a list of complaints. Empty when the snow is sound. */
  check(): string[] {
    this.catchUp(); const bad: string[] = [], { fresh, packed } = this.p; const say = (t: Tile, k: number, what: string) => { if (bad.length < 20) bad.push(`tile ${t.ix},${t.iz} cell ${k}: ${what}`); };
    for (const t of this.map.values()) for (let k = 0; k < t.mass.length; k++) {
      const m = t.mass[k], d = t.depth[k], w = t.worked[k], p = t.pack[k], i = t.ice[k];
      if (!(m >= 0) || !(d >= 0) || !(w >= 0) || !(p >= 0) || !(i >= 0 && i <= 1)) say(t, k, `not a sound number: mass ${m} depth ${d} worked ${w} pack ${p} ice ${i}`);
      else if (m > 1e-4 && d < 1e-9 || d > 1e-5 && m < 1e-9) say(t, k, `mass ${m} with depth ${d}`);
      else if (m > 1e-3 && (m / d < fresh * 0.45 || m / d > packed * 1.05)) say(t, k, `density ${m / d}`);
      else if (w > m * 1.001 + 1e-6) say(t, k, `worked ${w} above mass ${m}`);
    }
    return bad;
  }

  // ---- Changing ------------------------------------------------------------------------------------------------

  /** Say that a tile changed: it is drawn again, and its snow is looked at for sliding. */
  touch(t: Tile) { t.version++; if (!t.hot) this.hot.add(t); t.hot = HOT; }

  /** Put loose snow into the cell that `at` found. `moved` snow counts as worked. */
  put(mass: number, density: number, moved = true) { const t = this.T, k = this.K; t.mass[k] += mass; t.depth[k] += mass / density; if (moved) t.worked[k] += mass; }
  /** Take a share of the loose snow out of the cell that `at` found. Returns kg/m2. */
  lift(share: number): number { const t = this.T, k = this.K, m = t.mass[k] * share; if (m <= 0) return 0; if (share >= 1) { t.mass[k] = 0; t.depth[k] = 0; t.worked[k] = 0; return m; } t.mass[k] -= m; t.depth[k] *= 1 - share; t.worked[k] *= 1 - share; return m; }

  /** Lay the same snow everywhere, replacing what is there, and forget all tiles. For the start of a scene. */
  reset(depth = 0, density = this.p.fresh, pack = 0, ice = 0) {
    this.map.clear(); this.hot.clear(); this.last = null; this.barriers.clear(); const v = this.virgin; v.depth = depth; v.mass = depth * density; v.pack = pack; v.ice = ice;
    const l = this.ledger; l.adopted = l.fallen = l.melted = l.deposited = l.taken = l.forgotten = 0; this.due.fall = this.due.volume = this.due.melt = 0; this.slide = 0; this.log.length = 0; this.fell = 0;
  }

  /** Let go of every tile further than `beyond` metres from a point. The ground there is virgin snow again: tracks are gone. Returns how many went. */
  forget(x: number, z: number, beyond: number): number {
    this.catchUp(); const side = this.p.tile * this.p.cell, A = this.p.cell ** 2; let n = 0;
    for (const [key, t] of this.map) { if (Math.hypot(t.x0 + side / 2 - x, t.z0 + side / 2 - z) <= beyond) continue; let m = 0; for (let k = 0; k < t.mass.length; k++) m += t.mass[k] + t.pack[k]; this.ledger.forgotten += m * A; this.map.delete(key); this.hot.delete(t); n++; }
    if (n) this.last = null; return n;
  }

  /** Roofs went up or came down: from now on snow lies and falls only where `open` says so. Snow under a new roof is taken away. */
  roof(open: ((x: number, z: number) => boolean) | null) {
    this.catchUp(); this.open = open; const { tile: n, cell } = this.p; let gone = 0;
    for (const t of this.map.values()) {
      let all = true; const o = new Uint8Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (!open || open(t.x0 + (i + 0.5) * cell, t.z0 + (j + 0.5) * cell)) { o[k] = 1; continue; } all = false; if (t.mass[k] || t.pack[k] || t.ice[k]) { gone += t.mass[k] + t.pack[k]; t.mass[k] = t.pack[k] = 0; t.depth[k] = t.worked[k] = t.ice[k] = 0; } }
      t.open = all ? null : o; t.version++;
    }
    this.ledger.taken += gone * cell * cell;
  }
  /** Kilograms of loose snow in the tiles beyond what untouched ground would hold there. Only its changes mean something: what was added or removed. */
  get looseSurplus() { this.catchUp(); let s = 0; const v = this.virgin.mass; for (const t of this.map.values()) for (let k = 0; k < t.mass.length; k++) s += t.mass[k] - (t.open && !t.open[k] ? 0 : v); return s * this.p.cell ** 2; }

  /** Snow falls: `mass` in kg/m2 on all open ground. 1 cm of fresh snow is about 1 kg/m2. Call as often as you like. */
  fall(mass: number, density = this.p.fresh) { if (!(mass > 0)) return; this.due.fall += mass; this.due.volume += mass / density; this.weather(false); }
  /** Snow melts: `mass` in kg/m2 off the top everywhere, loose snow first, then pack, and the glaze thins. */
  melt(mass: number) { if (!(mass > 0)) return; this.due.melt += mass; this.weather(false); }
  /** Bring what fell and melted since the last whole step onto the ground now, in every tile. Call before comparing two fields. */
  flush() { this.weather(true); this.catchUp(); }
  /**
   * Weather changes virgin ground at once, and a tile when something next touches it. Tiles that nothing touches are
   * brought up to date here, at most `most` of them a call, so that a snowfall never costs one long frame. `settle` calls it.
   */
  catchUp(most = Infinity) {
    const N = this.log.length; if (!N) return; let left = false;
    for (const t of this.map.values()) { if (t.seen >= N) continue; if (most <= 0) { left = true; break; } this.sync(t); most--; }
    if (!left) { this.log.length = 0; this.fell = 0; for (const t of this.map.values()) t.seen = 0; }
  }
  private sync(t: Tile) { const L = this.log; while (t.seen < L.length) { const e = L[t.seen++]; this.now = e.before; if (e.mass > 0) this.fallOn(t, e.mass, e.depth); else this.meltOn(t, -e.mass); } t.version++; }

  private weather(all: boolean) {
    const d = this.due, q = this.p.weatherStep;
    while (d.fall >= q || all && d.fall > 0) { const m = Math.min(q, d.fall), vol = d.volume * m / d.fall; d.fall -= m; d.volume -= vol; if (d.fall < 1e-12) d.fall = d.volume = 0; this.fallStep(m, vol); }
    while (d.melt >= q || all && d.melt > 0) { const m = Math.min(q, d.melt); d.melt -= m; if (d.melt < 1e-12) d.melt = 0; this.meltStep(m); }
  }
  /** Heights of a tile with `ring` cells of its surroundings on every side, into `buf`, which is (n + 2 ring) wide. */
  private pad(t: Tile, ring: number, buf: Float32Array, fresh = true) {
    const n = this.p.tile, S = n + 2 * ring, gi = t.ix * n, gj = t.iz * n, packed = this.p.packed, { pack, depth } = t, around = this.around;
    for (let j = 0; j < n; j++) for (let i = 0, k = j * n, c = (j + ring) * S + ring; i < n; i++, k++, c++) buf[c] = pack[k] / packed + depth[k];
    if (!fresh) { for (let j = -ring; j < n + ring; j++) { const inner = j >= 0 && j < n; for (let i = -ring; i < n + ring; i++) { if (inner && i === 0) i = n; buf[(j + ring) * S + i + ring] = this.staleHeight(gi + i, gj + j); } } return; }
    // The eight tiles around are looked up once, not once for every cell of the ring.
    for (let q = 0; q < 9; q++) around[q] = q === 4 ? t : this.tile(t.ix + q % 3 - 1, t.iz + ((q / 3) | 0) - 1); const v = this.virginHeight, c0 = this.p.cell;
    for (let j = -ring; j < n + ring; j++) { const inner = j >= 0 && j < n, qj = j < 0 ? 0 : j >= n ? 2 : 1, lj = j - (qj - 1) * n; for (let i = -ring; i < n + ring; i++) { if (inner && i === 0) i = n; const qi = i < 0 ? 0 : i >= n ? 2 : 1, o = around[qj * 3 + qi], k = lj * n + i - (qi - 1) * n; buf[(j + ring) * S + i + ring] = o ? o.pack[k] / packed + o.depth[k] : this.open && !this.open((gi + i + 0.5) * c0, (gj + j + 0.5) * c0) ? 0 : v; } }
  }
  /** As `heightAt`, but brings no tile up to date: for use while another tile catches up. The snow that the place is ahead or behind in falling is taken off or put on, so that the two compare. */
  private staleHeight(i: number, j: number): number {
    const n = this.p.tile, ix = Math.floor(i / n), iz = Math.floor(j / n), t = this.map.get((ix + 32768) + (iz + 32768) * 65536), c = this.p.cell, L = this.log;
    if (t) { const k = (j - iz * n) * n + (i - ix * n); return this.top(t, k) + (t.open && !t.open[k] ? 0 : this.now - (t.seen < L.length ? L[t.seen].before : this.fell)); }
    return this.open && !this.open((i + 0.5) * c, (j + 0.5) * c) ? 0 : Math.max(0, this.virginHeight - (this.fell - this.now));
  }
  private fallStep(mass: number, depth: number) { this.log.push({ mass, depth, before: this.fell }); this.fell += depth; this.virgin.mass += mass; this.virgin.depth += depth; }
  private fallOn(t: Tile, mass: number, depth: number) {
    const { tile: n, cell, level } = this.p, w = this.weights, R = 3, S = n + 2 * R, H = this.wide; let sum = 0, cells = 0; if (level > 0) this.pad(t, R, H, false);
    // Hollows get more and bumps less, and the tile as a whole gets exactly its share. A hollow is measured against the snow 20 cm around.
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i; if (t.open && !t.open[k]) { w[k] = 0; continue; } let f = 1;
      if (level > 0) { const c = (j + R) * S + i + R; f = Math.min(3, Math.max(0.25, 1 + ((H[c - R] + H[c + R] + H[c - R * S] + H[c + R * S]) / 4 - H[c]) / level)); }
      w[k] = f; sum += f; cells++;
    }
    if (!cells) return; const scale = cells / sum;
    for (let k = 0; k < n * n; k++) { const f = w[k] * scale; if (f > 0) { t.mass[k] += mass * f; t.depth[k] += depth * f; } }
    this.ledger.fallen += mass * cells * cell * cell;
  }
  private meltStep(mass: number) {
    this.log.push({ mass: -mass, depth: 0, before: this.fell }); const v = this.virgin, glaze = mass / this.p.glaze; let left = mass;
    if (v.mass > 0) { if (v.mass <= left) { left -= v.mass; v.mass = 0; v.depth = 0; } else { v.depth *= 1 - left / v.mass; v.mass -= left; left = 0; } }
    if (left > 0) v.pack = Math.max(0, v.pack - left); if (v.depth < 0.01) v.ice = Math.max(0, v.ice - glaze);
  }
  private meltOn(t: Tile, mass: number) {
    const glaze = mass / this.p.glaze; let lost = 0;
    for (let k = 0; k < t.mass.length; k++) {
      const m = t.mass[k]; let left = mass;
      if (m > 0) { if (m <= left) { left -= m; lost += m; t.mass[k] = 0; t.depth[k] = 0; t.worked[k] = 0; } else { const f = 1 - left / m; lost += left; left = 0; t.mass[k] = m * f; t.depth[k] *= f; t.worked[k] *= f; } }
      if (left > 0 && t.pack[k] > 0) { const p = Math.min(left, t.pack[k]); t.pack[k] -= p; lost += p; }
      if (t.ice[k] > 0 && t.depth[k] < 0.01) t.ice[k] = Math.max(0, t.ice[k] - glaze);
    }
    this.ledger.melted += lost * this.p.cell * this.p.cell;
  }

  /** Let steep snow slide for `dt` seconds. Only tiles that changed lately cost anything. */
  settle(dt: number) { this.catchUp(6); this.slide += dt * this.p.settleRate; let n = Math.floor(this.slide); this.slide -= n; if (n > 24) n = 24; while (n-- > 0) this.sweep(); }

  private sweep() {
    const { tile: n, cell, repose, stand, packed } = this.p, lim = repose * cell, lim2 = lim * Math.SQRT2, S = n + 2, H = this.near; this.flip ^= 1; const flip = this.flip;
    for (const t of [...this.hot]) {
      const gi = t.ix * n, gj = t.iz * n, { mass, depth, worked, pack } = t; let any = false; if (t.seen < this.log.length) this.sync(t); this.pad(t, 1, H);
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
        const i = flip ? b : n - 1 - b, j = flip ? a : n - 1 - a, k = j * n + i; let d = depth[k]; if (d <= 1e-5) continue; const c = (j + 1) * S + i + 1; let h = H[c];
        // Most cells lie flat: look at the eight heights around before doing anything else.
        if (h - Math.min(H[c - 1], H[c + 1], H[c - S], H[c + S]) <= lim + 0.002 && h - Math.min(H[c - S - 1], H[c - S + 1], H[c + S - 1], H[c + S + 1]) <= lim2 + 0.002) continue;
        for (let q = 0; q < 8; q++) {
          const di = q === 0 ? 1 : q === 1 ? -1 : q < 4 ? 0 : q & 1 ? 1 : -1, dj = q < 2 ? 0 : q === 2 ? 1 : q === 3 ? -1 : q < 6 ? 1 : -1, c2 = c + dj * S + di, over = h - H[c2] - (q < 4 ? lim : lim2); if (over <= 0.002) continue;
          const m = mass[k], w = Math.min(worked[k], m), loose = over > stand ? d : d * (w / m), go = Math.min(over * (q < 4 ? 0.45 : 0.3), loose); if (go < 1e-5) continue;
          const i2 = i + di, j2 = j + dj; if (this.barriers.size && this.blocked((gi + i + 0.5) * cell, (gj + j + 0.5) * cell, (gi + i2 + 0.5) * cell, (gj + j2 + 0.5) * cell)) continue;
          let t2 = t, k2 = j2 * n + i2; if (i2 < 0 || j2 < 0 || i2 >= n || j2 >= n) { this.at(gi + i2, gj + j2, true); t2 = this.T; k2 = this.K; }
          const mm = go >= d ? m : m * go / d; mass[k] = m - mm; depth[k] = go >= d ? 0 : d - go; worked[k] = go >= d ? 0 : Math.max(0, w - mm);
          t2.mass[k2] += mm; t2.depth[k2] += go; t2.worked[k2] += mm; if (t2 !== t) this.touch(t2); any = true;
          H[c2] += go; d = depth[k]; h = H[c] = pack[k] / packed + d; if (d <= 1e-5) break;
        }
      }
      if (any) { t.version++; t.hot = HOT; } else if (--t.hot <= 0) { t.hot = 0; this.hot.delete(t); }
    }
  }
  /** Whether the way from one point to another crosses a barrier. */
  private blocked(ax: number, az: number, bx: number, bz: number): boolean {
    for (const w of this.barriers) {
      const sa = (ax - w.x) * w.fx + (az - w.z) * w.fz, sb = (bx - w.x) * w.fx + (bz - w.z) * w.fz; if (sa > 0 === sb > 0) continue;
      const f = sa / (sa - sb), x = ax + (bx - ax) * f, z = az + (bz - az) * f; if (Math.abs(-(x - w.x) * w.fz + (z - w.z) * w.fx) <= w.half) return true;
    }
    return false;
  }
  /** True while any snow may still be sliding. */ get moving() { return this.hot.size > 0; }
}
