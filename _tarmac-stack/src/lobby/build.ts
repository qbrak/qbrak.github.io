/**
 * A small mesh builder for rooms. Everything is cut into a grid of points, because light is baked per point (tools/lobby/bake.ts).
 * No graphics or browser code in here, so the bake can run it in Node.
 */
export type V3 = [number, number, number];
export type Mat = 'plain' | 'wall' | 'ceiling' | 'tile' | 'carpet' | 'lino' | 'vinyl' | 'runner' | 'wood' | 'stone' | 'leather' | 'leaf' | 'art' | 'cover' | 'board' | 'radar' | 'mesh' | 'glow' | 'glass' | 'granite' | 'hide' | 'paint' | 'metal' | 'amber' | 'cloth';
/** A hole in a wall: from, to along it, then low and high edge. */ export type Hole = [number, number, number, number];
export interface Part { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }
const srgb = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const colours = new Map<string, V3>();
/** Linear red, green and blue of a #rrggbb colour. */
export const linear = (hex: string): V3 => { let c = colours.get(hex); if (!c) colours.set(hex, c = [1, 3, 5].map(i => srgb(parseInt(hex.slice(i, i + 2), 16) / 255)) as V3); return c; };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a: V3) => Math.hypot(...a) || 1, unit = (a: V3): V3 => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };

/** A part of the furniture that opens. `runs` are its points: which surface, from, to. */
export interface Flap { kind: 'cupboard' | 'fridge' | 'microwave' | 'dishwasher'; at: V3; axis: V3; most: number; grip: V3; runs: [Mat, number, number][] }
export class Build {
  readonly parts = new Map<Mat, Part>();
  part(m: Mat) { let p = this.parts.get(m); if (!p) this.parts.set(m, p = { pos: [], nor: [], uv: [], col: [], idx: [] }); return p; }
  private point(p: Part, at: V3, n: V3, u: number, v: number, c: V3) { p.pos.push(...at); p.nor.push(...n); p.uv.push(u, v); p.col.push(...c); return p.pos.length / 3 - 1; }
  /** A flat piece from corner `o` along `u` and `v`; it shows on the side of u × v. `cell` stretches one picture over it, otherwise the texture runs in metres. */
  flat(m: Mat, o: V3, u: V3, v: V3, colour: string, step = 0.35, cell?: [number, number, number, number]) {
    const p = this.part(m), n = unit(cross(u, v)), c = linear(colour), a = len(u), b = len(v), i1 = Math.max(1, Math.round(a / step)), j1 = Math.max(1, Math.round(b / step)), start = p.pos.length / 3;
    // Textures in metres are laid from the world's own origin, so neighbouring pieces of a wall join up.
    const U = unit(u), V = unit(v), u0 = o[0] * U[0] + o[1] * U[1] + o[2] * U[2], v0 = o[0] * V[0] + o[1] * V[1] + o[2] * V[2];
    for (let j = 0; j <= j1; j++) for (let i = 0; i <= i1; i++) { const s = i / i1, t = j / j1; this.point(p, [o[0] + u[0] * s + v[0] * t, o[1] + u[1] * s + v[1] * t, o[2] + u[2] * s + v[2] * t], n, cell ? cell[0] + (cell[2] - cell[0]) * s : u0 + a * s, cell ? cell[1] + (cell[3] - cell[1]) * t : v0 + b * t, c); }
    for (let j = 0; j < j1; j++) for (let i = 0; i < i1; i++) { const q = start + j * (i1 + 1) + i, r = q + i1 + 1; p.idx.push(q, q + 1, r + 1, q, r + 1, r); }
    return this;
  }
  /** A box between two corners. `skip` leaves out hidden sides, letters of "xXyYzZ". */
  box(m: Mat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, colour: string, skip = '', step = 0.4) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, on = (k: string) => !skip.includes(k); /* Print on paper needs no edges. */ if (d < 0.0008 && skip === 'z') skip = 'zxXyY';
    if (on('Z')) this.flat(m, [x0, y0, z1], [w, 0, 0], [0, h, 0], colour, step); if (on('z')) this.flat(m, [x1, y0, z0], [-w, 0, 0], [0, h, 0], colour, step);
    if (on('X')) this.flat(m, [x1, y0, z1], [0, 0, -d], [0, h, 0], colour, step); if (on('x')) this.flat(m, [x0, y0, z0], [0, 0, d], [0, h, 0], colour, step);
    if (on('Y')) this.flat(m, [x0, y1, z1], [w, 0, 0], [0, 0, -d], colour, step); if (on('y')) this.flat(m, [x0, y0, z0], [w, 0, 0], [0, 0, d], colour, step); return this;
  }
  /** Everything that turns on a hinge. */ readonly flaps: Flap[] = [];
  /** What `f` adds is a door, a lid or the like: it turns round `axis` through `at`, up to `most`. `grip` is where a hand goes. It is drawn shut. */
  flap(kind: Flap['kind'], at: V3, axis: V3, most: number, grip: V3, f: () => void) {
    const from = new Map([...this.parts].map(([k, p]) => [k, p.pos.length / 3])); f(); this.flaps.push({ kind, at: [...at], axis: [...axis], most, grip: [...grip], runs: [...this.parts].flatMap(([k, p]): Flap['runs'] => (p.pos.length / 3 > (from.get(k) ?? 0) ? [[k, from.get(k) ?? 0, p.pos.length / 3]] : [])) }); return this;
  }
  /** What `f` adds has a lamp of its own, at least this bright (0 to 1). */ readonly bright: { least: number; runs: Flap['runs'] }[] = [];
  own(least: number, f: () => void) { const from = new Map([...this.parts].map(([k, p]) => [k, p.pos.length / 3])); f(); this.bright.push({ least, runs: [...this.parts].map(([k, p]): Flap['runs'][number] => [k, from.get(k) ?? 0, p.pos.length / 3]) }); return this; }
  /** Everything `f` adds is turned by `yaw` round the upright and set down at x, y, z. */
  at(x: number, y: number, z: number, yaw: number, f: () => void) {
    const from = new Map([...this.parts].map(([k, p]) => [k, p.pos.length])), c = Math.cos(yaw), s = Math.sin(yaw), old = this.flaps.length; f();
    for (const q of this.flaps.slice(old)) { for (const v of [q.at, q.grip]) { const [a, b, d] = v; v[0] = x + a * c + d * s; v[1] = y + b; v[2] = z - a * s + d * c; } const [a, , d] = q.axis; q.axis[0] = a * c + d * s; q.axis[2] = -a * s + d * c; }
    for (const [k, p] of this.parts) for (let i = from.get(k) ?? 0; i < p.pos.length; i += 3) { const [a, b, d] = [p.pos[i], p.pos[i + 1], p.pos[i + 2]], [e, g] = [p.nor[i], p.nor[i + 2]]; p.pos[i] = x + a * c + d * s; p.pos[i + 1] = y + b; p.pos[i + 2] = z - a * s + d * c; p.nor[i] = e * c + g * s; p.nor[i + 2] = -e * s + g * c; } return this;
  }
  /** Round post or pot between two points, `r0` thick at the start and `r1` at the end. */
  rod(m: Mat, a: V3, b: V3, r0: number, r1: number, colour: string, sides = 8, caps = true) {
    const p = this.part(m), d = unit(sub(b, a)), e = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), f = cross(d, e), c = linear(colour), start = p.pos.length / 3, l = len(sub(b, a)), slope = (r0 - r1) / l;
    for (let i = 0; i <= sides; i++) { const t = i / sides * Math.PI * 2, n: V3 = [0, 1, 2].map(k => e[k] * Math.cos(t) + f[k] * Math.sin(t)) as V3, nn = unit([0, 1, 2].map(k => n[k] + d[k] * slope) as V3); for (const [q, r, w] of [[a, r0, 0], [b, r1, l]] as const) this.point(p, [q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r], nn, w, i / sides * r0 * 6, c); }
    for (let i = 0; i < sides; i++) { const q = start + i * 2; p.idx.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    if (caps) for (const [q, r, k] of [[a, r0, -1], [b, r1, 1]] as const) { if (r < 0.004) continue; const n = d.map(v => v * k) as V3, mid = this.point(p, q, n, 0, 0, c); for (let i = 0; i <= sides; i++) { const t = i / sides * Math.PI * 2, x = [0, 1, 2].map(j => (e[j] * Math.cos(t) + f[j] * Math.sin(t)) * r) as V3; this.point(p, [q[0] + x[0], q[1] + x[1], q[2] + x[2]], n, x[0], x[2], c); } for (let i = 1; i <= sides; i++) k > 0 ? p.idx.push(mid, mid + i, mid + i + 1) : p.idx.push(mid, mid + i + 1, mid + i); }
    return this;
  }
  /** An upright block over any rounded-out outline of x, z corners, open underneath. */
  prism(m: Mat, pts: [number, number][], y0: number, y1: number, colour: string, top = colour, step = 0.3) {
    const mx = pts.reduce((s, q) => s + q[0], 0) / pts.length, mz = pts.reduce((s, q) => s + q[1], 0) / pts.length, p = this.part(m);
    pts.forEach((a, i) => { let q = pts[(i + 1) % pts.length], o = a; const n = [-(q[1] - o[1]), q[0] - o[0]]; if (n[0] * ((o[0] + q[0]) / 2 - mx) + n[1] * ((o[1] + q[1]) / 2 - mz) < 0) [o, q] = [q, o]; this.flat(m, [o[0], y0, o[1]], [q[0] - o[0], 0, q[1] - o[1]], [0, y1 - y0, 0], colour, step); });
    const c = linear(top), k = p.pos.length / 3, area = pts.reduce((s, a, i) => { const q = pts[(i + 1) % pts.length]; return s + a[0] * q[1] - q[0] * a[1]; }, 0); this.point(p, [mx, y1, mz], [0, 1, 0], mx, mz, c); for (const [x, z] of pts) this.point(p, [x, y1, z], [0, 1, 0], x, z, c); for (let i = 0; i < pts.length; i++) { const u = k + 1 + i, w = k + 1 + (i + 1) % pts.length; if (area > 0) p.idx.push(k, w, u); else p.idx.push(k, u, w); } return this;
  }
  /** Half-round edge of radius `r`, its middle at height `y`, along points that each carry the way out: x, z, out x, out z. */
  nose(m: Mat, path: [number, number, number, number][], y: number, r: number, colour: string) {
    const p = this.part(m), c = linear(colour), N = 8, start = p.pos.length / 3; for (const [x, z, a, b] of path) for (let i = 0; i <= N; i++) { const t = (i / N - 0.5) * Math.PI, k = Math.cos(t), h = Math.sin(t); this.point(p, [x + a * k * r, y + h * r, z + b * k * r], [a * k, h, b * k], 0, 0, c); }
    for (let j = 0; j + 1 < path.length; j++) { const [x, z, a, b] = path[j], [u, w] = path[j + 1], turn = Math.abs(u - x) + Math.abs(w - z) > 1e-6 ? (u - x) * b - (w - z) * a : path[j][3] * path[j + 1][2] - path[j][2] * path[j + 1][3]; for (let i = 0; i < N; i++) { const q = start + j * (N + 1) + i, s = q + N + 1; if (turn > 0) p.idx.push(q, s, s + 1, q, s + 1, q + 1); else p.idx.push(q, s + 1, s, q, q + 1, s + 1); } } return this;
  }
  /** A bent surface through rows of points, smooth all over. If each row ends where it starts, the seam is smooth too. `out` turns it round. */
  skin(m: Mat, rows: V3[][], colour: (i: number, j: number) => V3, uv: (i: number, j: number) => [number, number], out: 1 | -1 = 1) {
    const p = this.part(m), I = rows.length, J = rows[0].length, start = p.pos.length / 3, shut = len(sub(rows[1][0], rows[1][J - 1])) < 1e-6;
    for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { const u = sub(rows[i][j + 1 < J ? j + 1 : shut ? 1 : j], rows[i][j ? j - 1 : shut ? J - 2 : j]), v = sub(rows[Math.min(I - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]), w = cross(u, v), n = Math.hypot(...w) > 1e-14 ? unit(w) : unit(cross(sub(rows[i][Math.min(J - 1, j + 1)], rows[i][Math.max(0, j - 1)]), sub(rows[i ? i - 1 : 1][j], rows[i][j])).map(k => (i ? -k : k)) as V3); this.point(p, rows[i][j], n.map(k => k * out) as V3, ...uv(i, j), colour(i, j)); }
    for (let i = 0; i + 1 < I; i++) for (let j = 0; j + 1 < J; j++) { const a = start + i * J + j, d = a + J; if (out > 0) p.idx.push(a, a + 1, d + 1, a, d + 1, d); else p.idx.push(a, d + 1, a + 1, a, d, d + 1); } return this;
  }
  /** A thin cord along points. */
  cord(m: Mat, path: V3[], r: number, colour: V3) {
    const N = 5, rows = path.map((q, i) => { const d = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), e = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), f = cross(d, e); return Array.from({ length: N + 1 }, (_, j) => { const t = (j % N) / N * Math.PI * 2; return [0, 1, 2].map(k => q[k] + (e[k] * Math.cos(t) + f[k] * Math.sin(t)) * r) as V3; }); });
    return this.skin(m, rows, () => colour, (i, j) => [i * 0.02, j * 0.004]);
  }
  /** Something turned on a lathe: rings of radius and height, from `at` along `dir`. The same ring twice makes a sharp edge there. */
  turned(m: Mat, at: V3, dir: V3, rings: [number, number][], colour: string | ((i: number) => string), n = 16, squash = 1) {
    const d = unit(dir), e = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), f = cross(d, e), c = typeof colour === 'string' ? linear(colour) : null;
    let run = 0; const along = rings.map(([r, h], i) => (run += i ? Math.hypot(r - rings[i - 1][0], h - rings[i - 1][1]) : 0));
    return this.skin(m, rings.map(([r, h]) => Array.from({ length: n + 1 }, (_, j) => { const t = (j % n) / n * Math.PI * 2, q = Math.max(r, 1e-4); return [0, 1, 2].map(k => at[k] + d[k] * h + (e[k] * Math.cos(t) + f[k] * Math.sin(t) * squash) * q) as V3; })), i => c ?? linear((colour as (i: number) => string)(i)), (i, j) => [j / n * 6.2832 * Math.max(...rings.map(q => q[0])), along[i]]);
  }
  /** A block with every edge rounded by `r`, for cushions and machines. The top swells by `crown`. It is open underneath unless `under`. */
  slab(m: Mat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number, colour: string, crown = 0, under = false, step = 0.3) {
    const small = Math.max(x1 - x0, y1 - y0, z1 - z0) < 0.16, K = small ? 1 : r < 0.02 ? 2 : 3, c = linear(colour), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, hx = (x1 - x0) / 2 - r, hz = (z1 - z0) / 2 - r, edge: [number, number, number, number, number][] = []; let s = 0;
    const put = (x: number, z: number, a: number) => { const q = edge.at(-1), nx = Math.cos(a), nz = -Math.sin(a); if (q) s += Math.hypot(mx + x + nx * r - q[0] - q[2] * r, mz + z + nz * r - q[1] - q[3] * r); edge.push([mx + x, mz + z, nx, nz, s]); };
    for (const [i, [a, q, e, g]] of [[hx, hz, hx, -hz], [hx, -hz, -hx, -hz], [-hx, -hz, -hx, hz], [-hx, hz, hx, hz]].entries()) { const n = Math.max(1, Math.round(Math.hypot(e - a, g - q) / step)), t = i * Math.PI / 2; for (let k = 0; k <= n; k++) put(a + (e - a) * k / n, q + (g - q) * k / n, t); for (let k = 1; k < K; k++) put(e, g, t + k / K * Math.PI / 2); } put(hx, hz, 0);
    const ring = (d: number, y: number): V3[] => edge.map(([x, z, a, b]) => [x + a * Math.max(r - d, r * 0.08), y, z + b * Math.max(r - d, r * 0.08)]), rows: V3[][] = [], n = Math.max(1, Math.round((y1 - y0 - 2 * r) / step)), arc = (k: number) => [r * (1 - Math.cos(k / K * Math.PI / 2)), r * (1 - Math.sin(k / K * Math.PI / 2))];
    if (under) for (let k = K; k > 0; k--) { const [d, h] = arc(k); rows.push(ring(d, y0 + h)); } else rows.push(ring(0, y0)); const lo = under ? y0 + r : y0; for (let i = under ? 0 : 1; i <= n; i++) rows.push(ring(0, lo + (y1 - r - lo) * i / n)); for (let k = 1; k <= K; k++) { const [d, h] = arc(k); rows.push(ring(d, y1 - h)); }
    this.skin(m, rows, () => c, (i, j) => [edge[j][4], rows[i][j][1]]);
    const cap = (y: number, up: 1 | -1) => { const rim = rows[up > 0 ? rows.length - 1 : 0], ks = small ? [1, 0.001] : crown ? [1, 0.97, 0.7, 0.35, 0.001] : [1, 0.6, 0.001]; this.skin(m, ks.map(k => rim.map(([x, , z]): V3 => [mx + (x - mx) * k, y + up * crown * (1 - k * k), mz + (z - mz) * k])), () => c, (i, j) => [rim[j][0] * ks[i], rim[j][2] * ks[i]], up); }; cap(y1, 1); if (under) cap(y0, -1); return this;
  }
  /** A quarter of a disc from the angle `from`, facing up or down. */
  fan(m: Mat, at: V3, r: number, from: number, up: boolean, colour: string) { const p = this.part(m), c = linear(colour), n: V3 = [0, up ? 1 : -1, 0], q = this.point(p, at, n, 0, 0, c); for (let i = 0; i <= 8; i++) { const t = from + i / 8 * Math.PI / 2; this.point(p, [at[0] + Math.cos(t) * r, at[1], at[2] + Math.sin(t) * r], n, 0, 0, c); } for (let i = 1; i <= 8; i++) if (up) p.idx.push(q, q + i + 1, q + i); else p.idx.push(q, q + i, q + i + 1); return this; }
  /** Flat convex shape seen from below: corners x, z. */
  lid(m: Mat, pts: [number, number][], y: number, colour: string) { const p = this.part(m), c = linear(colour), k = p.pos.length / 3, area = pts.reduce((s, a, i) => { const q = pts[(i + 1) % pts.length]; return s + a[0] * q[1] - q[0] * a[1]; }, 0); for (const [x, z] of pts) this.point(p, [x, y, z], [0, -1, 0], x, z, c); for (let i = 1; i + 1 < pts.length; i++) if (area > 0) p.idx.push(k, k + i, k + i + 1); else p.idx.push(k, k + i + 1, k + i); return this; }
  /** One leaf: a bent, pointed blade, lit as if it faced up. */
  blade(root: V3, out: V3, width: number, droop: number, colour: string) {
    const p = this.part('leaf'), c = linear(colour), l = Math.hypot(out[0], out[2]) || 1, side: V3 = [-out[2] / l * width / 2, 0, out[0] / l * width / 2], start = p.pos.length / 3;
    for (const [t, w] of [[0, 0.25], [0.45, 1], [1, 0.05]]) for (const s of [-1, 1]) this.point(p, [root[0] + out[0] * t + side[0] * w * s, root[1] + out[1] * t - droop * t * t, root[2] + out[2] * t + side[2] * w * s], unit([out[0] * 0.3, 1, out[2] * 0.3]), t, s, c.map(v => v * (0.55 + 0.55 * t)) as V3);
    for (const q of [0, 2]) p.idx.push(start + q, start + q + 1, start + q + 3, start + q, start + q + 3, start + q + 2);
  }
  /**
   * A wall of thickness `deep` standing on the line `at`, with holes. `axis` is the way it runs, `face` is which side the room is on (1 or -1).
   * The sides of each hole are closed, so a window shows how thick the wall is.
   */
  wall(axis: 'x' | 'z', at: number, from: number, to: number, y0: number, y1: number, face: 1 | -1, colour: string, holes: Hole[] = [], deep = 0.22, m: Mat = 'wall') {
    const P = (s: number, y: number, off = 0): V3 => (axis === 'x' ? [s, y, at - face * off] : [at - face * off, y, s]);
    // One grid with the holes left out, so that the light runs on across every seam.
    const cuts = (from: number, to: number, at: number[]) => { const q = [from, ...at.filter(v => v > from + 1e-4 && v < to - 1e-4), to].sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1] > 1e-4); return q.flatMap((v, i) => { if (!i) return [v]; const n = Math.max(1, Math.round((v - q[i - 1]) / 0.28)); return Array.from({ length: n }, (_, k) => q[i - 1] + (v - q[i - 1]) * (k + 1) / n); }); };
    const S = cuts(from, to, holes.flatMap(h => [h[0], h[1]])), Y = cuts(y0, y1, holes.flatMap(h => [h[2], h[3]])), p = this.part(m), c = linear(colour), n: V3 = axis === 'x' ? [0, 0, face] : [face, 0, 0], flip = axis === 'x' ? face < 0 : face > 0, seen = new Map<number, number>();
    const dot = (i: number, j: number) => { const k = j * S.length + i; let q = seen.get(k); if (q === undefined) seen.set(k, q = this.point(p, P(S[i], Y[j]), n, flip ? -S[i] : S[i], Y[j], c)); return q; };
    for (let j = 0; j + 1 < Y.length; j++) for (let i = 0; i + 1 < S.length; i++) { const u = (S[i] + S[i + 1]) / 2, v = (Y[j] + Y[j + 1]) / 2; if (holes.some(h => u > h[0] && u < h[1] && v > h[2] && v < h[3])) continue; const [a, b] = flip ? [i + 1, i] : [i, i + 1]; p.idx.push(dot(a, j), dot(b, j), dot(b, j + 1), dot(a, j), dot(b, j + 1), dot(a, j + 1)); }
    for (const [a, b, lo, hi] of holes) {
      const D = (axis === 'x' ? [0, 0, -face * deep] : [-face * deep, 0, 0]) as V3, L = (axis === 'x' ? [b - a, 0, 0] : [0, 0, b - a]) as V3, H: V3 = [0, hi - lo, 0], turn = (axis === 'x') === (face > 0);
      const f = (o: V3, u: V3, v: V3, k: boolean) => (k ? this.flat(m, o, u, v, colour, 0.5) : this.flat(m, o, v, u, colour, 0.5)); f(P(a, lo), D, H, turn); f(P(b, lo), D, H, !turn); if (lo > 0.01) f(P(a, lo), L, D, turn); f(P(a, hi), L, D, !turn);
    } return this;
  }
}
