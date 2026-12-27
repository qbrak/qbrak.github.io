import type { Cell, P3, Soup } from './soup.ts';
import { part, RIBS } from './wall-finish.ts';

/**
 * What hangs on the big metal walls round the ramp, and what is seen through the hangar doors that stand open. After street photos: windows with sills,
 * steel doors in frames, gutters with downpipes, lamps, meters and coolers. Places along the walls are estimated. x is west, z north, and nothing here has a name or a number on it.
 */
type Ground = (x: number, z: number) => number; type Bounds = { x0: number; x1: number; z0: number; z1: number };
type Shade = [number, number, number, number];
/** The way a wall looks out. */ type Side = 'N' | 'S' | 'E' | 'W';
const FRAME = '#e6e7e3', DARK = '#33383b', GLASS = '#2a343b', STEEL = '#8b9498', EDGE = '#666e72', PIPE = '#d3d7d7', GREY = '#9da3a5', SHADE = '#5d6366';

/** One wall. `u` runs along it, in the airport's own x or z, and `out` is how far something stands off it. */
class Wall {
  constructor(private s: Soup, private side: Side, private at: number, private ground: Ground) {}
  /** Height of the ground at the foot. */ foot(u: number) { return this.side === 'N' || this.side === 'S' ? this.ground(u, this.at) : this.ground(this.at, u); }
  box(u0: number, u1: number, y0: number, y1: number, out: number, c: string, from = 0, /** Sides to leave out as well. */ less = '') {
    const { s, at, side } = this, n = side === 'N' || side === 'W' ? 1 : -1, a = at + n * from, b = at + n * out, [p, q] = a < b ? [a, b] : [b, a], back = from > 0 ? '' : { N: 'z', S: 'Z', W: 'x', E: 'X' }[side], skip = back + less;
    return side === 'N' || side === 'S' ? s.box(u0, y0, p, u1, y1, q, c, skip) : s.box(p, y0, u0, q, y1, u1, c, skip);
  }
  /** A window `w` wide with its sill `up` above the ground: frame, dark glass, bars between the panes, and a drip edge above. */
  window(u: number, up: number, w: number, h: number, panes = 2, frame = FRAME) {
    const y = this.foot(u) + up, a = u - w / 2, b = u + w / 2; this.box(a - 0.08, b + 0.08, y - 0.08, y + h + 0.08, 0.05, frame); this.box(a, b, y, y + h, 0.07, GLASS); for (let i = 1; i < panes; i++) { const v = a + w * i / panes; this.box(v - 0.03, v + 0.03, y + 0.01, y + h - 0.01, 0.09, frame); }
    this.box(a - 0.14, b + 0.14, y - 0.15, y - 0.09, 0.13, frame); this.box(a - 0.12, b + 0.12, y + h + 0.09, y + h + 0.13, 0.12, frame);
  }
  /** A steel door with a handle, hinges and a slab before it. */
  door(u: number, c = STEEL, glass = false) {
    const y = this.foot(u); this.box(u - 0.55, u + 0.55, y - 0.4, y + 2.22, 0.05, EDGE); this.box(u - 0.47, u + 0.47, y + 0.03, y + 2.14, 0.08, c); if (glass) this.box(u - 0.17, u + 0.23, y + 1.2, y + 1.9, 0.1, GLASS); this.box(u + 0.34, u + 0.42, y + 0.98, y + 1.1, 0.15, '#25282a'); for (const h of [0.25, 1.05, 1.85]) this.box(u - 0.52, u - 0.46, y + h, y + h + 0.13, 0.1, '#50575a');
    this.box(u - 0.75, u + 0.75, y - 0.4, y + 0.02, 1.1, '#aaa598'); this.lamp(u, y + 2.62);
  }
  /** A lamp in a dark housing that shines down the wall. */
  lamp(u: number, y: number) { this.box(u - 0.17, u + 0.17, y, y + 0.24, 0.2, DARK); this.box(u - 0.13, u + 0.13, y - 0.03, y - 0.005, 0.18, '#f4eedb', 0.03); }
  /** Down from the gutter at `top`, with straps, and a shoe that turns out over a splash block. */
  pipe(u: number, top: number, c = PIPE) { const y = this.foot(u); this.box(u - 0.06, u + 0.06, y + 0.16, top, 0.14, c, 0.03); this.box(u - 0.065, u + 0.065, y + 0.06, y + 0.2, 0.36, c, 0.03); for (let h = y + 1.5; h < top - 0.4; h += 2.2) this.box(u - 0.11, u + 0.11, h, h + 0.05, 0.16, GREY); this.box(u - 0.2, u + 0.2, y - 0.3, y + 0.05, 0.85, '#a8a397', 0.05); }
  /** Sloped-looking gutter under the eaves from `a` to `b`. */ gutter(a: number, b: number, top: number, out = 0.2, c = FRAME) { this.box(a, b, top - 0.17, top - 0.02, out, c); }
  /** Louvres in a frame. */
  vent(u: number, up: number, w: number, h: number, c = GREY) { const y = this.foot(u) + up, n = Math.max(3, Math.round(h / 0.16)); this.box(u - w / 2 - 0.05, u + w / 2 + 0.05, y - 0.05, y + h + 0.05, 0.05, c); this.box(u - w / 2, u + w / 2, y, y + h, 0.07, '#4a5053'); for (let i = 0; i < n; i++) this.box(u - w / 2 + 0.01, u + w / 2 - 0.01, y + h * (i + 0.25) / n, y + h * (i + 0.75) / n, 0.1, c); }
  /** Meters, a switch box and the pipes between them. */
  meters(u: number) { const y = this.foot(u); this.box(u - 0.3, u + 0.25, y + 1.05, y + 1.8, 0.2, '#a5abad'); this.box(u - 0.18, u + 0.13, y + 1.32, y + 1.62, 0.26, '#d9dddd'); this.box(u + 0.5, u + 0.85, y + 0.95, y + 1.75, 0.18, '#8f9699'); this.box(u + 0.25, u + 0.5, y + 1.35, y + 1.41, 0.09, GREY, 0.02); for (const [e, lo, hi] of [[-0.04, 1.8, 4.2], [-0.1, -0.2, 1.05], [0.66, -0.2, 0.95]]) this.box(u + e - 0.03, u + e + 0.03, y + lo, y + hi, 0.09, GREY, 0.02); }
  /** A gas meter on its pipe, with a yellow pipe post on both sides. */
  gas(u: number) { const y = this.foot(u); this.box(u - 0.16, u + 0.16, y + 0.55, y + 0.9, 0.34, '#b7bcbb', 0.12); for (const e of [-0.25, 0.25]) this.box(u + e - 0.025, u + e + 0.025, y - 0.2, y + 1.08, 0.21, '#c0a34a', 0.16); this.box(u - 0.27, u + 0.27, y + 1.03, y + 1.085, 0.215, '#c0a34a', 0.155); for (const e of [-0.75, 0.75]) this.box(u + e - 0.07, u + e + 0.07, y - 0.2, y + 1.1, 0.92, '#d9b43c', 0.78); }
  /** An outdoor cooling unit on a slab, and the pipes to it. */
  cooler(u: number) { const y = this.foot(u); this.box(u - 0.6, u + 0.6, y - 0.3, y + 0.08, 1.35, '#aaa598', 0.12); this.box(u - 0.42, u + 0.42, y + 0.08, y + 0.98, 1.12, '#b9bfbf', 0.3); for (let i = 0; i < 5; i++) this.box(u - 0.36, u + 0.36, y + 0.18 + i * 0.15, y + 0.25 + i * 0.15, 1.14, '#6f7678', 0.9); this.box(u - 0.3, u + 0.3, y + 0.98, y + 1.02, 1, '#4a5053', 0.42); this.box(u + 0.5, u + 0.56, y + 0.3, y + 2.3, 0.09, '#e1e3e0', 0.02); }
  /** A concrete kerb that shows under the sheets. */ base(a: number, b: number, h = 0.22, c = '#a39e92') { const n = Math.max(1, Math.round(Math.abs(b - a) / 6)); for (let i = 0; i < n; i++) { const p = a + (b - a) * i / n, q = a + (b - a) * (i + 1) / n, y = Math.max(this.foot(p), this.foot(q)); this.box(p, q, y - 0.6, y + h, 0.035, i % 2 ? c : '#9d988c'); } }
}

/** Metal sheets round an opening from `a` to `b`, `h` high, in a wall from `u0` to `u1`: `at` turns a place along the wall into a point. */
function round(s: Soup, at: (u: number, y: number) => P3, u0: number, u1: number, a: number, b: number, lo: number, h: number, top: number, c: string) {
  const f = { ...RIBS, h: top - lo }, run = (p: number, q: number, y0: number, y1: number) => { const n = Math.max(1, Math.round(Math.abs(q - p) / RIBS.w)); for (let i = 0; i < n; i++) { const u = p + (q - p) * i / n, v = p + (q - p) * (i + 1) / n; s.quad(at(u, y0), at(v, y0), at(v, y1), at(u, y1), c, part(f, 0, y0 - lo, RIBS.w, y1 - y0)); } };
  run(u0, a, lo, top); run(a, b, h, top); run(b, u1, lo, top);
}

/** The hall behind an open door, `deep` from front to back and a little wider than the opening. `at(u, y, d)` is a point: along the front from its left end, up, and in. Everything is lit from below, as light comes in off the ramp. */
function hall(s: Soup, at: (u: number, y: number, d: number) => P3, w: number, h: number, deep: number, pale: string, stripe: string) {
  const L: P3 = [0, -1, 0], m = 1.6, H = h + 1.1, face = (a: P3, b: P3, c: P3, d: P3, col: string, sh: Shade = [1, 1, 1, 1], cell?: Cell) => s.quad(at(...a), at(...b), at(...c), at(...d), col, cell, sh, L), n = 5;
  /* A crate: its front, its lid and its two sides. */ const crate = (u0: number, u1: number, y0: number, y1: number, d0: number, d1: number, c: string) => { face([u0, y0, d0], [u1, y0, d0], [u1, y1, d0], [u0, y1, d0], c); face([u0, y1, d0], [u1, y1, d0], [u1, y1, d1], [u0, y1, d1], c, [1.15, 1.15, 0.9, 0.9]); face([u0, y0, d1], [u0, y0, d0], [u0, y1, d0], [u0, y1, d1], c, [0.6, 0.75, 0.75, 0.6]); face([u1, y0, d0], [u1, y0, d1], [u1, y1, d1], [u1, y1, d0], c, [0.75, 0.6, 0.6, 0.75]); };
  // The floor is bright by the door and goes dark further in, and so do the walls. The jambs and the lintel hide the front corners.
  for (let i = 0; i < n; i++) { /* The room begins just behind the sheets of the wall, and only the floor comes out to the ramp. */ const p = i ? deep * i / n : 0.13, q = deep * (i + 1) / n, a = 1.25 - 0.1 * i, b = 1.25 - 0.1 * (i + 1); face([-m, 0, p], [w + m, 0, p], [w + m, 0, q], [-m, 0, q], '#a5a399', [a * a, a * a, b * b, b * b]); face([-m, H, q], [w + m, H, q], [w + m, H, p], [-m, H, p], '#6c6e6c', [b, b, a, a]); face([-m, 0, p], [-m, 0, q], [-m, H, q], [-m, H, p], pale, [a * 0.8, b * 0.8, b * 0.7, a * 0.7]); face([w + m, 0, q], [w + m, 0, p], [w + m, H, p], [w + m, H, q], pale, [b * 0.8, a * 0.8, a * 0.7, b * 0.7]);
    /* A roof beam and a row of lamps in each bay. */ if (i) { crate(-m, w + m, H - 0.45, H - 0.02, p, p + 0.22, '#55595a'); face([-m, H - 0.45, p + 0.22], [w + m, H - 0.45, p + 0.22], [w + m, H - 0.45, p], [-m, H - 0.45, p], '#474b4c'); } for (let k = 0; k < 4; k++) { const u = w * (k + 0.5) / 4, d = p + deep / n / 2; face([u - 0.75, H - 0.3, d + 0.16], [u + 0.75, H - 0.3, d + 0.16], [u + 0.75, H - 0.3, d - 0.16], [u - 0.75, H - 0.3, d - 0.16], '#ffffff', [1.6, 1.6, 1.6, 1.6]); } }
  const r = Math.round((w + 2 * m) / 4); for (let i = 0; i < r; i++) { const a = -m + (w + 2 * m) * i / r, b = -m + (w + 2 * m) * (i + 1) / r; face([a, 0, deep], [b, 0, deep], [b, H, deep], [a, H, deep], pale, [0.88, 0.88, 0.68, 0.68]); crate(a - 0.09, a + 0.09, 0.01, H, deep - 0.2, deep - 0.03, '#575b5c'); }
  // Jambs, dark at the edge, so that the wall has a thickness.
  for (const [u, v] of [[-0.02, -m], [w + 0.02, w + m]]) { const [a, b] = u < v ? [u, v] : [v, u]; face([a, 0, 0.1], [b, 0, 0.1], [b, H, 0.1], [a, H, 0.1], '#3f4445'); }
  face([0, 0, 0], [w, 0, 0], [w, 0, 0.13], [0, 0, 0.13], '#a5a399', [1.56, 1.56, 1.56, 1.56]);
  /* The edge of the floor, where the ramp outside lies lower. */ face([0, -0.7, 0], [w, -0.7, 0], [w, 0, 0], [0, 0, 0], '#8b887f');
  // Along the back: shelves with boxes, a bench under a board of tools, a red tool chest, drums. In front of them a yellow work stand.
  const D = deep - 0.9; { const u = w * 0.08; for (let i = 0; i < 4; i++) crate(u, u + 4.2, 0.35 + i * 0.75, 0.42 + i * 0.75, D, D + 0.65, '#6f7577'); for (const e of [-0.01, 2.05, 4.13]) crate(u + e, u + e + 0.08, 0.01, 2.95, D - 0.03, D + 0.05, '#4b5254'); const C = ['#9b7f55', '#7d868a', '#a88a5e', '#48637a', '#8f4a38']; for (let i = 0; i < 14; i++) { const v = u + 0.16 + (i % 7) * 0.57, y = 0.43 + (i % 2 + (i > 6 ? 2 : 0)) * 0.75; crate(v, v + 0.42, y, y + 0.28 + (i * 5 % 3) * 0.08, D + 0.08, D + 0.5, C[i % 5]); } }
  { const u = w * 0.42; crate(u, u + 3.6, 0.82, 0.92, D - 0.1, D + 0.65, '#8d7a5c'); for (const e of [0.05, 3.45]) crate(u + e, u + e + 0.1, 0.01, 0.82, D, D + 0.1, '#4b5254'); crate(u + 0.2, u + 3.4, 1.35, 2.35, D + 0.66, D + 0.7, '#a8926c'); for (let i = 0; i < 8; i++) crate(u + 0.4 + i * 0.36, u + 0.47 + i * 0.36, 1.55 + (i * 3 % 4) * 0.08, 2.2, D + 0.63, D + 0.655, i % 3 ? '#3d4244' : '#a5392c'); crate(u + 4.1, u + 5.3, 0.12, 1.35, D - 0.1, D + 0.5, '#a3302a'); for (let i = 0; i < 5; i++) crate(u + 4.14, u + 5.26, 0.3 + i * 0.2, 0.32 + i * 0.2, D - 0.115, D - 0.08, '#d9d4c8'); }
  { const u = w * 0.8; for (let i = 0; i < 3; i++) crate(u + i * 0.72, u + 0.58 + i * 0.72, 0.01, 0.88, D, D + 0.55, ['#2d5273', '#3f4547', '#2d5273'][i]); const a = w * 0.7, b = a + 2.2, d = deep * 0.55, Y = '#d1a52e'; crate(a + 0.01, b - 0.01, 1.7, 1.8, d + 0.01, d + 1.08, Y); for (const e of [a, b - 0.07]) for (const f of [d, d + 1.02]) crate(e, e + 0.07, 0.01, 2.7, f, f + 0.07, Y); for (const y of [2.22, 2.64]) crate(a + 0.07, b - 0.07, y, y + 0.05, d + 1.03, d + 1.08, Y); for (let i = 0; i < 5; i++) crate(a - 0.28 * (5 - i), a - 0.28 * (4 - i), 0.3 * (i + 1), 0.3 * (i + 1) + 0.05, d + 0.2, d + 0.9, '#b48c24'); }
  // A small high-wing airplane with its nose to the door and its cowling off, in the middle of its yearly inspection.
  { const u = w * 0.4, C = Math.max(2.6, deep * 0.3), white = '#e9eae6', N = 8, rings: [number, number, number, number][] = /* In from the nose: half width, belly, back. */ [[0, 0.1, 1.2, 1.4], [0.12, 0.42, 0.85, 1.62], [1.1, 0.5, 0.72, 1.72], [1.75, 0.54, 0.7, 2.2], [3.6, 0.52, 0.74, 2.2], [4.6, 0.36, 0.95, 1.85], [7.4, 0.07, 1.4, 1.62]], T = 0.35;
    const p = ([d, r, lo, hi]: readonly number[], k: number): P3 => { const a = (k + 0.5) / N * Math.PI * 2; return [u + Math.sin(a) * r * 1.08, (lo + hi) / 2 - Math.cos(a) * (hi - lo) / 2 * 1.08, C + d]; };
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < N; k++) { const lit = 0.72 + 0.4 * Math.max(0, -Math.cos((k + 1) / N * Math.PI * 2)), sd: Shade = [lit, lit, lit, lit], glass = i === 2 && k > 0 && k < 6 && k !== 3 || i === 3 && (k === 1 || k === 5), c = i < 2 ? (k % 2 ? '#4e5355' : '#7a7f80') : glass ? '#27323a' : k === 0 || k === 6 || k === 7 ? stripe : white; face(p(rings[i], k + 1), p(rings[i], k), p(rings[i + 1], k), p(rings[i + 1], k + 1), c, sd); }
    face(p(rings[0], 7), p(rings[0], 1), p(rings[0], 3), p(rings[0], 5), '#33383a'); crate(u - 0.07, u + 0.07, 0.42, 2.28, C - 0.08, C - 0.03, '#2b2f31'); crate(u - 0.15, u + 0.15, 1.18, 1.46, C - 0.3, C - 0.09, stripe);
    for (const e of [-1, 1]) { const [a, b] = e < 0 ? [u - 5.4, u - 0.42] : [u + 0.42, u + 5.4]; crate(a, b, 2.16, 2.3, C + 1.8, C + 3.2, white); face([a, 2.16, C + 3.2], [b, 2.16, C + 3.2], [b, 2.16, C + 1.8], [a, 2.16, C + 1.8], '#c9cbc7'); const tip = e < 0 ? a - 0.05 : b + 0.01; crate(tip, tip + 0.04, 2.15, 2.31, C + 1.79, C + 3.21, stripe); const m = u + e * 2.4; face([u + e * 0.5, 0.86, C + 2.5], [u + e * 0.5, 0.96, C + 2.5], [m, 2.18, C + 2.5], [m, 2.08, C + 2.5], '#b9bcb8'); face([u + e * 0.5, 0.96, C + 2.5], [u + e * 0.5, 0.86, C + 2.5], [m, 2.08, C + 2.5], [m, 2.18, C + 2.5], '#b9bcb8'); const g = u + e * 1.15; crate(g - 0.08, g + 0.08, 0.01, T, C + 2.9, C + 3.35, '#1f2122'); crate(Math.min(u + e * 0.35, g), Math.max(u + e * 0.35, g), T + 0.02, 0.5, C + 3.05, C + 3.2, '#c9cbc7'); }
    crate(u - 0.07, u + 0.07, 0.01, 0.33, C + 0.55, C + 0.95, '#1f2122'); crate(u - 0.04, u + 0.04, 0.33, 0.85, C + 0.68, C + 0.78, '#9aa0a1'); crate(u - 1.65, u + 1.65, 1.52, 1.58, C + 6.6, C + 7.5, white); crate(u - 0.05, u + 0.05, 1.6, 2.75, C + 6.75, C + 7.55, white); crate(u - 0.062, u + 0.062, 2.4, 2.765, C + 6.735, C + 7.565, stripe);
    /* The cowling lies on the floor beside it, and a tool cart stands by. */ crate(u + 1.1, u + 2, 0.01, 0.42, C - 0.6, C + 0.3, white); crate(u - 2.1, u - 1.4, 0.15, 0.95, C - 0.2, C + 0.3, '#a3302a'); }
}

/** A door in one leaf, folded up and standing out like a roof: ribs below, steel struts and a rail on top. `u` runs from `a` to `b` along the wall and `o` out from it. */
function canopy(s: Soup, at: (u: number, y: number, o: number) => P3, a: number, b: number, y: number, out: number, c: string) {
  const L: P3 = [0, -1, 0], n = Math.round((b - a) / RIBS.w), t = 0.24, f = { ...RIBS, h: 1 }, y1 = y - 0.45, lath = (p: P3, q: P3, w: number, col: string) => { s.quad(at(p[0] - w, p[1], p[2]), at(p[0] + w, p[1], p[2]), at(q[0] + w, q[1], q[2]), at(q[0] - w, q[1], q[2]), col); s.quad(at(p[0] + w, p[1], p[2]), at(p[0] - w, p[1], p[2]), at(q[0] - w, q[1], q[2]), at(q[0] + w, q[1], q[2]), col); };
  /* It hangs down a little towards its edge. */ for (let i = 0; i < n; i++) { const u = a + (b - a) * i / n, v = a + (b - a) * (i + 1) / n; s.quad(at(u, y, 0), at(v, y, 0), at(v, y1, out), at(u, y1, out), c, part(f, 0, 0.3, RIBS.w, 0.5), [0.72, 0.72, 0.95, 0.95], L); s.quad(at(u, y1 + t, out), at(v, y1 + t, out), at(v, y + t, 0), at(u, y + t, 0), c, part(f, 0, 0.3, RIBS.w, 0.5)); s.quad(at(u, y1, out), at(v, y1, out), at(v, y1 + t, out), at(u, y1 + t, out), i % 2 ? '#d6dada' : '#cfd3d4'); }
  s.quad(at(a, y, 0), at(a, y1, out), at(a, y1 + t, out), at(a, y + t, 0), SHADE); s.quad(at(b, y1, out), at(b, y, 0), at(b, y + t, 0), at(b, y1 + t, out), SHADE); s.quad(at(a, y1, out), at(a, y, 0), at(a, y + t, 0), at(a, y1 + t, out), SHADE); s.quad(at(b, y, 0), at(b, y1, out), at(b, y1 + t, out), at(b, y + t, 0), SHADE);
  /* Struts from the wall above down to the middle of the leaf. */ const k = Math.max(2, Math.round((b - a) / 5)); for (let i = 0; i <= k; i++) { const u = a + 0.3 + (b - a - 0.6) * i / k; lath([u, y + 1.5, 0.05], [u, (y + y1) / 2 + t + 0.02, out * 0.55], 0.06, '#8b9294'); }
}

/** What stands out from these walls, for somebody on foot: a cooler and a gas meter each at the main building and the workshop. */
export const WALL_SOLIDS = [{ x: 8.45, z: -46.7, yaw: 0, l: 1.2, w: 1 }, { x: 8.1, z: -59.1, yaw: 0, l: 1, w: 1.7 }, { x: 52.1, z: -80.3, yaw: 0, l: 1.2, w: 1 }, { x: 11.75, z: -99.9, yaw: 0, l: 1, w: 1.7 }];

/** The workshop between the car park and the main building. Its door to the main building stands open, onto a hall with people's work in it. */ export const WORKSHOP = { a: -97.3, b: -71.3, h: 7.4 };
/** Its hall. This goes into the walls by day, and once more into the lamplight after dark. Returns the height of the floor. */
export function inside(s: Soup, x: number, ground: Ground) { const { a, b, h } = WORKSHOP, floor = Math.max(ground(x, a), ground(x, b)) + 0.02; hall(s, (u, y, d) => [x + d, floor + y, a + u], b - a, h - floor, 14, '#c9cac3', '#1f5a45'); return floor; }
export function workshop(s: Soup, q: Bounds, y0: number, top: number, wall: string, ground: Ground) {
  const { x0, x1, z0, z1 } = q, { a, b, h } = WORKSHOP; /* Seen from outside, the wall that looks east runs from its south end to its north end. */ round(s, (u, y) => [x0, y, u], z0, z1, a, b, y0, h, top, wall);
  const floor = inside(s, x0, ground); canopy(s, (u, y, o) => [x0 - o, y, u], a - 0.1, b + 0.1, h + 0.05, 6.4, '#dfe2e2');
  const E = new Wall(s, 'E', x0, ground), W = new Wall(s, 'W', x1, ground), S = new Wall(s, 'S', z0, ground);
  E.door(z1 - 3.4); E.lamp(z1 - 6.4, floor + 5.4); E.meters(z0 + 3.4); E.box(a - 0.16, a, y0, h, 0.09, SHADE); E.box(b, b + 0.16, y0, h, 0.09, SHADE); E.gas(z0 + 7.2);
  // The west wall, along the car park: offices by the ramp end, then the shop.
  W.base(z0, z1); for (const u of [z1 - 5, z1 - 8.6, z1 - 12.2]) W.window(u, 1.05, 1.7, 1.15); W.door(z1 - 15.6, '#7f898d', true); for (const u of [z1 - 5, z1 - 8.6, z1 - 12.2]) W.window(u, 4.5, 1.7, 1); W.cooler(z1 - 18.8); W.meters(z1 - 21.6); W.vent(z1 - 27, 3.6, 1.6, 1.3); W.vent(z1 - 35, 3.6, 1.6, 1.3); W.door(z0 + 4.2); for (const u of [z1 - 24.5, z0 + 12]) W.lamp(u, W.foot(u) + 5.6); W.box(z0 + 0.02, z0 + 0.24, y0, top - 0.02, 0.06, FRAME); W.box(z1 - 0.24, z1 - 0.02, y0, top - 0.02, 0.06, FRAME);
  // The south wall, to the road, is under the eaves: a gutter with four pipes, a loading door and two windows.
  S.base(x0, x1); S.gutter(x0 - 0.5, x1 + 0.5, top, 0.42); for (const u of [x0 + 0.4, x0 + (x1 - x0) / 3, x1 - (x1 - x0) / 3, x1 - 0.4]) S.pipe(u, top - 0.17); { const u = x0 + 7.5, y = S.foot(u); S.box(u - 2.1, u + 2.1, y0, y + 3.7, 0.06, EDGE); for (let i = 0; i < 7; i++) S.box(u - 1.95, u + 1.95, y + 0.02 + i * 0.51, y + 0.5 + i * 0.51, 0.09, i % 2 ? '#d5d8d6' : '#cdd1cf', 0, 'Yy'); for (const e of [-2.45, 2.45]) S.box(u + e - 0.08, u + e + 0.08, y - 0.2, y + 1.1, 0.75, '#d9b43c', 0.59); S.lamp(u, y + 4.1); } S.door(x0 + 11.6); for (const u of [x0 + 19, x0 + 22.6, x0 + 29]) S.window(u, 1.1, 1.7, 1.1); S.vent(x0 + 33.6, 3.4, 1.4, 1.2); S.lamp(x0 + 25.8, S.foot(x0 + 25.8) + 4.6);
}

/** The back half of the main building's west wall, along the car park: the maintenance hangar. `eave` is the underside of its roof. */
export function backWall(s: Soup, x: number, z0: number, z1: number, eave: number, ground: Ground) {
  const W = new Wall(s, 'W', x, ground), DK = '#4a4038', C = '#a3967f'; W.base(z0, z1, 0.25); for (const u of [z1 - 3.2, z1 - 6.8]) W.window(u, 1.1, 1.5, 1.2, 2, DK); W.door(z1 - 10.4, '#4e463e', true); W.window(z1 - 14, 1.1, 1.5, 1.2, 2, DK); W.cooler(z1 - 17.4); W.meters(z1 - 20.4); W.vent(z1 - 24.2, 3.2, 1.2, 0.95, C); W.door(z0 + 5.4, '#6b6256'); W.gas(z0 + 2.2);
  for (const u of [z1 - 0.3, z1 - 15.7, z0 + 0.35]) W.pipe(u, eave - 0.02, DK); for (const u of [z1 - 8.6, z1 - 22.4]) W.lamp(u, eave - 1.1);
}

/** The line crew's metal building: corners, gutters with pipes, and what is on the sides that had nothing. */
export function crewWalls(s: Soup, q: Bounds, top: number, ground: Ground) {
  const { x0, x1, z0, z1 } = q, N = new Wall(s, 'N', z1, ground), W = new Wall(s, 'W', x1, ground), S = new Wall(s, 'S', z0, ground), E = new Wall(s, 'E', x0, ground), A = new Wall(s, 'E', -20.6, ground), T = '#8b8f86', lo = (w: Wall, u: number) => w.foot(u) - 0.4;
  N.base(x0, x1); W.base(z0, z1); for (const [w, a, b] of [[N, x0, x1], [S, x0, x1], [W, z0, z1]] as const) for (const u of [a + 0.01, b - 0.19]) w.box(u, u + 0.18, lo(w, u), top - 0.02, 0.055, T);
  /* Towards the ramp: a wide door that rolls up, a small one, and a window. */ { const u = -13.6, y = N.foot(u); N.box(u - 1.95, u + 1.95, lo(N, u), y + 3.3, 0.06, EDGE); for (let i = 0; i < 8; i++) N.box(u - 1.8, u + 1.8, y + 0.02 + i * 0.4, y + 0.395 + i * 0.4, i % 2 ? 0.09 : 0.1, i % 2 ? '#c6c8c0' : '#cfd1c9', 0, /* Their thin tops would only glitter. */ 'Yy'); N.box(u - 2.05, u + 2.05, y + 3.3, y + 3.75, 0.32, '#b3b6ae'); for (const e of [-2.35, 2.35]) N.box(u + e - 0.08, u + e + 0.08, y - 0.2, y + 1.1, 0.7, '#d9b43c', 0.54); } N.door(-9.2, '#5b6468'); N.window(-6, 1.1, 1.5, 1.05); N.lamp(-11, N.foot(-11) + 3.4); N.box(-4.3, -3.9, N.foot(-4) + 0.9, N.foot(-4) + 1.5, 0.16, '#b3271f');
  /* On the grass side. */ W.gutter(z0 - 0.3, z1 + 0.3, top, 0.32); for (const u of [z0 + 0.5, (z0 + z1) / 2, z1 - 0.5]) W.pipe(u, top - 0.17); for (const u of [z1 - 3.4, z1 - 7.4, z0 + 4]) W.window(u, 1.2, 1.5, 0.95); W.cooler(z1 - 10); W.meters(z0 + 8.2); W.vent(z0 + 16.6, 2.4, 1, 0.8);
  E.gutter(z0 - 0.3, z1 + 0.3, top, 0.32); /* The annex on the east side: a frame round its open bay, pipe posts, and a lamp. */ { const y = A.foot(-125); for (const u of [-126.86, -123.3]) A.box(u, u + 0.16, y - 0.3, y + 2.96, 0.1, T); A.box(-126.7, -123.3, y + 2.8, y + 2.96, 0.1, T); for (const u of [-127.1, -122.9]) A.box(u - 0.08, u + 0.08, y - 0.2, y + 1.1, 0.6, '#d9b43c', 0.44); A.lamp(-121.4, y + 2.8); }
}

/** The north end of the long hangar: a doorway `w` to both sides of the middle and `h` high, with the hall behind it. */
export function northDoor(s: Soup, q: Bounds, w: number, y0: number, h: number, top: number, wall: string, ground: Ground) {
  const { x0, x1, z1 } = q, cx = (x0 + x1) / 2, floor = Math.max(ground(cx - w, z1), ground(cx + w, z1)) + 0.02; round(s, (u, y) => [u, y, z1], x0, x1, cx - w, cx + w, y0, h, top, wall); hall(s, (u, y, d) => [cx - w + u, floor + y, z1 - d], w * 2, h - floor, 11, '#d8d2c2', '#2d4f7c');
  const N = new Wall(s, 'N', z1, ground); N.lamp(x0 + 1.2, h - 0.6); N.lamp(x1 - 1.2, h - 0.6);
}

/** The end of the tan hangar that looks over the ramp: a door for people, windows, a vent and lamps. */
export function tanNorth(s: Soup, q: Bounds, top: number, ground: Ground) {
  const N = new Wall(s, 'N', q.z1, ground), { x0, x1 } = q; N.base(x0, x1); N.door(x1 - 3); for (const u of [x1 - 6.4, x1 - 10, x0 + 4]) N.window(u, 1.1, 1.6, 1.1, 2, '#54463a'); N.vent((x0 + x1) / 2, 5.6, 1.6, 1.2); N.lamp(x0 + 7.6, top - 1.4); N.lamp(x1 - 7.6, top - 1.4); N.meters(x0 + 8.4);
}
