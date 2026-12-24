/**
 * A small mesh builder for rooms. Everything is cut into a grid of points, because light is baked per point (tools/lobby/bake.ts).
 * No graphics or browser code in here, so the bake can run it in Node.
 */
export type V3 = [number, number, number];
export type Mat = 'plain' | 'wall' | 'ceiling' | 'tile' | 'carpet' | 'lino' | 'vinyl' | 'runner' | 'wood' | 'stone' | 'leather' | 'leaf' | 'art' | 'board' | 'radar' | 'mesh' | 'glow' | 'glass' | 'granite';
/** A hole in a wall: from, to along it, then low and high edge. */ export type Hole = [number, number, number, number];
export interface Part { pos: number[]; nor: number[]; uv: number[]; col: number[]; idx: number[] }
const srgb = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const colours = new Map<string, V3>();
/** Linear red, green and blue of a #rrggbb colour. */
export const linear = (hex: string): V3 => { let c = colours.get(hex); if (!c) colours.set(hex, c = [1, 3, 5].map(i => srgb(parseInt(hex.slice(i, i + 2), 16) / 255)) as V3); return c; };
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a: V3) => Math.hypot(...a) || 1, unit = (a: V3): V3 => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };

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
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, on = (k: string) => !skip.includes(k);
    if (on('Z')) this.flat(m, [x0, y0, z1], [w, 0, 0], [0, h, 0], colour, step); if (on('z')) this.flat(m, [x1, y0, z0], [-w, 0, 0], [0, h, 0], colour, step);
    if (on('X')) this.flat(m, [x1, y0, z1], [0, 0, -d], [0, h, 0], colour, step); if (on('x')) this.flat(m, [x0, y0, z0], [0, 0, d], [0, h, 0], colour, step);
    if (on('Y')) this.flat(m, [x0, y1, z1], [w, 0, 0], [0, 0, -d], colour, step); if (on('y')) this.flat(m, [x0, y0, z0], [w, 0, 0], [0, 0, d], colour, step); return this;
  }
  /** Everything `f` adds is turned by `yaw` round the upright and set down at x, y, z. */
  at(x: number, y: number, z: number, yaw: number, f: () => void) {
    const from = new Map([...this.parts].map(([k, p]) => [k, p.pos.length])), c = Math.cos(yaw), s = Math.sin(yaw); f();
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
    const P = (s: number, y: number, off = 0): V3 => (axis === 'x' ? [s, y, at - face * off] : [at - face * off, y, s]), piece = (a: number, b: number, lo: number, hi: number) => { if (b - a < 1e-4 || hi - lo < 1e-4) return; const flip = axis === 'x' ? face < 0 : face > 0, s = flip ? b : a, w = flip ? a - b : b - a; this.flat(m, P(s, lo), axis === 'x' ? [w, 0, 0] : [0, 0, w], [0, hi - lo, 0], colour, 0.28); };
    let s = from; for (const [a, b, lo, hi] of [...holes].sort((p, q) => p[0] - q[0])) {
      piece(s, a, y0, y1); piece(a, b, y0, lo); piece(a, b, hi, y1); s = b; const D = (axis === 'x' ? [0, 0, -face * deep] : [-face * deep, 0, 0]) as V3, L = (axis === 'x' ? [b - a, 0, 0] : [0, 0, b - a]) as V3, H: V3 = [0, hi - lo, 0], turn = (axis === 'x') === (face > 0);
      const f = (o: V3, u: V3, v: V3, k: boolean) => (k ? this.flat(m, o, u, v, colour, 0.5) : this.flat(m, o, v, u, colour, 0.5)); f(P(a, lo), D, H, turn); f(P(b, lo), D, H, !turn); if (lo > 0.01) f(P(a, lo), L, D, turn); f(P(a, hi), L, D, !turn);
    } piece(s, to, y0, y1); return this;
  }
}
