import * as THREE from 'three';
import { finish, tinted } from './gfx/finish.ts';
import type { P2 } from './slab.ts';
import { Soup, type P3 } from './soup.ts';

/**
 * The ordinary cars that stand about the airport: small and big cars, wagons, vans, off-roaders and pickups. A handful of bodies, each drawn from a few measures, and never a real make, badge or plate.
 * A car stands on y = 0 with its nose to +x and its middle at 0. The right side is made and the left is its mirror.
 */
export type Kind = 'sedan' | 'suv' | 'pickup';
/** Length and width of each kind, the largest of its bodies. */ export const SIZE: Record<Kind, [number, number]> = { sedan: [4.7, 1.82], suv: [4.8, 1.92], pickup: [5.75, 2] };
/** How closely it is looked at: from across a car park, from beside it, or from an arm's length. */ export type Look = 0 | 1 | 2;

const GLASS = '#1c252b', TYRE = '#17191a', DARK = '#1f2224', PLASTIC = '#3b3f42', ALLOY = '#a9afb3', STEEL = '#7c8286', CHROME = '#c4c9cc', LAMP = '#dde4e5', RED = '#8e1c1a', AMBER = '#c9762a', SEAM = '#101213', INSIDE = '#26282a', GLOW = '#0f171c';
interface Body {
  l: number; w: number; /** Ground clearance, and the axles ahead of the middle. */ sill: number; axles: [number, number]; r: number;
  /** How far the nose and the tail stand back from the ends at each height. */ nose: P2[]; tail: P2[];
  /** Upper edge of the body from tail to nose. */ top: P2[];
  /** Windshield foot, front and back of the roof, foot of the rear window. */ cab: [P2, P2, P2, P2]; /** Posts between the side windows. */ posts: number[]; /** Seams of the doors. */ doors: number[];
  /** Corners seen from above: a high number is a square one. */ square: number; /** How much the windows lean in. */ lean: number;
  /** Open bed of a pickup, from back to front. */ bed?: [number, number]; /** Height range of the head lamps and of the tail lamps. */ lamp: P2; back: P2;
  /** Dark plastic around the wheels and along the sills. */ clad?: boolean; rack?: boolean; chrome?: boolean; /** A cover on the bed: flat, or as high as the cab. */ cover?: 'flat' | 'high'; /** A spare wheel on the back. */ spare?: boolean; spokes: number;
}
const FRONT: P2[] = [[0.2, 0.1], [0.34, 0.02], [0.5, 0], [0.62, 0.03], [0.8, 0.13], [0.95, 0.26]], REAR: P2[] = [[0.2, 0.12], [0.36, 0.02], [0.55, 0], [0.7, 0.04], [1.05, 0.1]], UPRIGHT: P2[] = [[0.3, 0.09], [0.45, 0], [0.68, 0], [0.74, 0.05], [1.02, 0.08], [1.15, 0.16]], GATE: P2[] = [[0.3, 0.06], [0.45, 0], [0.68, 0], [0.72, 0.07], [1.25, 0.08]];
const BODIES = {
  sedan: { l: 4.7, w: 1.82, sill: 0.21, axles: [1.42, -1.36], r: 0.33, nose: FRONT, tail: REAR, top: [[-2.35, 0.94], [-1.75, 1.0], [-0.4, 0.95], [1.0, 0.92], [1.7, 0.86], [2.35, 0.7]], cab: [[1.12, 0.92], [0.28, 1.38], [-0.82, 1.4], [-1.78, 1.0]], posts: [-0.3], doors: [0.92, -0.26, -1.12], square: 2.6, lean: 0.42, lamp: [0.62, 0.76], back: [0.72, 0.9], spokes: 5 },
  /** An older one, more upright. */
  saloon: { l: 4.68, w: 1.78, sill: 0.22, axles: [1.38, -1.32], r: 0.31, nose: [[0.2, 0.08], [0.4, 0], [0.55, 0], [0.6, 0.05], [0.84, 0.12]], tail: [[0.2, 0.08], [0.4, 0], [0.56, 0], [0.61, 0.05], [1, 0.08]], top: [[-2.34, 0.92], [-1.5, 0.96], [0.9, 0.92], [1.6, 0.87], [2.34, 0.76]], cab: [[0.98, 0.92], [0.34, 1.36], [-0.84, 1.37], [-1.42, 0.96]], posts: [-0.26], doors: [0.86, -0.22, -1.06], square: 3.6, lean: 0.36, lamp: [0.62, 0.75], back: [0.66, 0.84], spokes: 9 },
  hatch: { l: 4.15, w: 1.76, sill: 0.2, axles: [1.27, -1.3], r: 0.32, nose: FRONT, tail: [[0.2, 0.1], [0.4, 0], [0.62, 0.02], [1, 0.1]], top: [[-2.07, 1.0], [-1.2, 1.01], [0.8, 0.94], [1.5, 0.87], [2.07, 0.72]], cab: [[1.02, 0.94], [0.2, 1.44], [-1.35, 1.44], [-1.94, 1.0]], posts: [-0.28, -1.12], doors: [0.86, -0.24, -1.02], square: 2.5, lean: 0.4, lamp: [0.64, 0.8], back: [0.78, 0.98], spokes: 5 },
  crossover: { l: 4.58, w: 1.86, sill: 0.27, axles: [1.38, -1.3], r: 0.37, nose: [[0.25, 0.1], [0.42, 0.01], [0.62, 0], [0.8, 0.05], [1.0, 0.16], [1.1, 0.26]], tail: [[0.25, 0.1], [0.42, 0], [0.66, 0.01], [0.8, 0.06], [1.2, 0.12]], top: [[-2.29, 1.12], [-1.2, 1.1], [0.95, 1.06], [1.6, 1.0], [2.29, 0.84]], cab: [[1.08, 1.06], [0.34, 1.62], [-1.5, 1.62], [-2.1, 1.12]], posts: [-0.24, -1.2], doors: [0.92, -0.2, -1.05], square: 2.7, lean: 0.36, lamp: [0.78, 0.92], back: [0.86, 1.08], clad: true, spokes: 5 },
  wagon: { l: 4.78, w: 1.84, sill: 0.25, axles: [1.42, -1.33], r: 0.35, nose: FRONT, tail: REAR, top: [[-2.39, 1.05], [-1.2, 1.03], [1.0, 0.99], [1.7, 0.93], [2.39, 0.78]], cab: [[1.12, 0.99], [0.34, 1.5], [-1.72, 1.52], [-2.24, 1.05]], posts: [-0.26, -1.24], doors: [0.95, -0.22, -1.1], square: 2.8, lean: 0.38, lamp: [0.7, 0.84], back: [0.8, 0.98], clad: true, rack: true, spokes: 5 },
  /** The long one with a square back. */
  suv: { l: 4.8, w: 1.92, sill: 0.33, axles: [1.52, -1.4], r: 0.39, nose: UPRIGHT, tail: [[0.3, 0.08], [0.45, 0], [0.66, 0], [0.72, 0.05], [1.2, 0.08]], top: [[-2.4, 1.16], [1.0, 1.13], [1.7, 1.09], [2.4, 0.99]], cab: [[1.12, 1.13], [0.52, 1.74], [-2.08, 1.75], [-2.28, 1.16]], posts: [-0.14, -1.18], doors: [1.0, -0.1, -1.02], square: 3.6, lean: 0.26, lamp: [0.8, 0.97], back: [0.78, 1.12], rack: true, chrome: true, spokes: 6 },
  /** Upright and short, for bad roads. */
  boxy: { l: 4.35, w: 1.84, sill: 0.42, axles: [1.36, -1.22], r: 0.41, nose: [[0.35, 0.08], [0.5, 0], [0.68, 0], [0.7, 0.12], [1.1, 0.14]], tail: [[0.35, 0.08], [0.5, 0.02], [0.66, 0.02], [0.7, 0.07], [1.2, 0.07]], top: [[-2.17, 1.18], [0.8, 1.16], [2.17, 1.09]], cab: [[0.86, 1.16], [0.54, 1.8], [-2.02, 1.8], [-2.1, 1.18]], posts: [-0.14, -1.1], doors: [0.76, -0.1, -0.86], square: 6, lean: 0.14, lamp: [0.84, 1.02], back: [0.84, 1.08], clad: true, spare: true, spokes: 5 },
  van: { l: 4.8, w: 1.92, sill: 0.21, axles: [1.5, -1.42], r: 0.34, nose: FRONT, tail: [[0.2, 0.1], [0.4, 0], [0.62, 0.01], [1.1, 0.07]], top: [[-2.4, 1.06], [0.9, 1.0], [1.7, 0.95], [2.4, 0.76]], cab: [[1.42, 0.98], [0.5, 1.68], [-1.96, 1.7], [-2.3, 1.06]], posts: [-0.02, -1.14], doors: [0.98, 0.02, -1.0], square: 2.6, lean: 0.24, lamp: [0.68, 0.84], back: [0.72, 1.0], spokes: 7 },
  /** Four doors and a short bed: what most people here drive. */
  crew: { l: 5.75, w: 1.98, sill: 0.4, axles: [1.86, -1.74], r: 0.41, nose: UPRIGHT, tail: GATE, top: [[-2.87, 1.2], [-1.12, 1.2], [1.4, 1.16], [2.2, 1.13], [2.87, 1.04]], cab: [[1.44, 1.16], [0.76, 1.84], [-0.86, 1.86], [-1.08, 1.2]], posts: [0.2], doors: [1.3, 0.24, -0.86], square: 3.6, lean: 0.26, bed: [-2.76, -1.18], lamp: [0.86, 1.03], back: [0.8, 1.13], chrome: true, spokes: 6 },
  /** The same with black trim and bigger wheels. */
  trail: { l: 5.7, w: 2, sill: 0.48, axles: [1.86, -1.74], r: 0.45, nose: UPRIGHT, tail: GATE, top: [[-2.85, 1.26], [-1.12, 1.25], [1.4, 1.22], [2.2, 1.19], [2.85, 1.1]], cab: [[1.4, 1.22], [0.78, 1.9], [-0.86, 1.92], [-1.08, 1.25]], posts: [0.2], doors: [1.28, 0.24, -0.84], square: 4.4, lean: 0.24, bed: [-2.74, -1.18], lamp: [0.9, 1.06], back: [0.86, 1.18], clad: true, cover: 'flat', spokes: 5 },
  /** Two doors and a long bed, old and for work. */
  work: { l: 5.6, w: 1.94, sill: 0.4, axles: [1.72, -1.6], r: 0.39, nose: [[0.3, 0.08], [0.44, 0], [0.64, 0], [0.68, 0.09], [1.08, 0.13]], tail: GATE, top: [[-2.8, 1.12], [-0.4, 1.12], [1.2, 1.1], [2.8, 1.0]], cab: [[1.18, 1.1], [0.62, 1.74], [-0.36, 1.75], [-0.48, 1.12]], posts: [], doors: [1.06, -0.22], square: 5, lean: 0.24, bed: [-2.7, -0.6], lamp: [0.8, 0.95], back: [0.78, 1.04], chrome: true, spokes: 9 },
  /** With a cap on the bed, as high as the cab. */
  capped: { l: 5.5, w: 1.88, sill: 0.36, axles: [1.72, -1.62], r: 0.38, nose: UPRIGHT, tail: GATE, top: [[-2.75, 1.12], [-0.96, 1.12], [1.3, 1.08], [2.1, 1.05], [2.75, 0.97]], cab: [[1.32, 1.08], [0.66, 1.7], [-0.72, 1.72], [-0.92, 1.12]], posts: [0.12], doors: [1.18, 0.16, -0.72], square: 3.2, lean: 0.28, bed: [-2.66, -1.02], lamp: [0.8, 0.95], back: [0.76, 1.04], cover: 'high', spokes: 6 }
} satisfies Record<string, Body> as Record<string, Body>;
export type Name = 'sedan' | 'saloon' | 'hatch' | 'crossover' | 'wagon' | 'suv' | 'boxy' | 'van' | 'crew' | 'trail' | 'work' | 'capped';
/** What stands in a lot under each kind. The common ones come more than once. */
const MIX: Record<Kind, Name[]> = { sedan: ['sedan', 'hatch', 'sedan', 'saloon'], suv: ['crossover', 'suv', 'wagon', 'crossover', 'boxy', 'suv', 'van'], pickup: ['crew', 'work', 'trail', 'crew', 'capped'] };
/** The body of the car at a place, always the same one. */
export const bodyAt = (kind: Kind, x: number, z: number): Name => { const n = Math.abs(Math.round(x * 7.3) * 31 + Math.round(z * 3.7) * 17), m = MIX[kind]; return m[(n ^ (n >> 3)) % m.length]; };
export const axlesOf = (name: Name) => BODIES[name].axles; /** All measures of a body, for whatever has to lie on it. */ export const measures = (name: Name): Readonly<Body> => BODIES[name];

const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** A soft curve through points, which run from low to high. */
const run = (p: P2[], x: number) => { if (x <= p[0][0]) return p[0][1]; let i = 1; while (i < p.length - 1 && x > p[i][0]) i++; const slope = (k: number) => { const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); }, [a, b] = [p[i - 1], p[i]], h = b[0] - a[0], t = Math.min(1, (x - a[0]) / h), u = 1 - t; return a[1] * u * u * (1 + 2 * t) + b[1] * t * t * (3 - 2 * t) + slope(i - 1) * h * t * u * u - slope(i) * h * t * t * u; };

type Part = { g: THREE.BufferGeometry; c: string };
/** Stand-ins for the car's own colours. */ const PAINT = 'paint', LOW = 'low', TRIM = 'trim', SEAT = 'seat';
class Shop {
  readonly parts: Part[] = [];
  private keep(pos: number[], idx: number[], c: string, both = false) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); if (both) { /* Where the two sides meet in the middle there is no crease. */ const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (Math.abs(pos[i * 3 + 2]) < 1e-3) { const l = Math.hypot(n.getX(i), n.getY(i)); if (l > 0.3) n.setXYZ(i, n.getX(i) / l, n.getY(i) / l, 0); } } const flat = g.toNonIndexed(); g.dispose(); this.parts.push({ g: flat, c }); }
  /** A curved sheet on both sides, seen from the right side with `i` running to the front and `j` up. */
  sheet(ni: number, nj: number, p: (i: number, j: number) => P3, c: string, both = true) {
    const pos: number[] = [], idx: number[] = []; for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) pos.push(...p(i, j)); for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) { const a = j * (ni + 1) + i, b = a + 1, d = a + ni + 1; idx.push(a, b, d + 1, a, d + 1, d); }
    this.keep(pos, idx, c, both); if (both) this.keep(pos.map((v, k) => (k % 3 === 2 ? -v : v)), idx.map((_, k) => idx[k % 3 === 1 ? k + 1 : k % 3 === 2 ? k - 1 : k]), c, true);
  }
  quad(a: P3, b: P3, c: P3, d: P3, color: string, both = true) { const q = [a, b, d, c]; this.sheet(1, 1, (i, j) => q[j * 2 + i], color, both); }
  box(x: number, y: number, z: number, l: number, h: number, w: number, c: string, both = true) { const b = new THREE.BoxGeometry(l, h, w), g = b.toNonIndexed(); b.dispose(); g.translate(x, y, z); this.parts.push({ g, c }); if (both) { const o = g.clone().translate(0, 0, -2 * z); this.parts.push({ g: o, c }); } }
}

function build(b: Body, look: Look): Part[] {
  const s = new Shop(), half = b.l / 2, W = b.w / 2, [F, B] = b.axles, near = look > 0, fine = look > 1, arch = b.r + 0.07, END = 0.62;
  const top = (x: number) => run(b.top, x), nose = (y: number) => half - run(b.nose, y), tail = (y: number) => run(b.tail, y) - half;
  /** How far the side stands out at each height: fullest along the crease, drawn in at the sill and at the upper edge. */
  const out = (y: number, x: number) => { const t = clamp((y - b.sill) / (top(x) - b.sill), 0, 1); return W * run([[0, 0.945], [0.3, 0.985], [0.62, 1], [0.86, 0.975], [1, 0.925]], t) * (1 - 0.025 * (x / half) ** 2); };
  // A place on the skin: `u` runs from the middle of the tail (-2..-1) along the side (-1..1) to the middle of the nose (1..2).
  const n = 2 / b.square, skin = (u: number, y: number, off = 0): P3 => {
    const at = (u: number): P2 => { const e = Math.abs(u) - 1, d = u > 0 ? half - END : END - half; if (e <= 0) return [d * Math.abs(u) * (u ? 1 : 0), out(y, d * Math.abs(u))]; const a = Math.min(1, e) * Math.PI / 2, to = u > 0 ? nose(y) : tail(y); return [mix(d, to, Math.sin(a) ** n), Math.max(0, Math.cos(a)) ** n * out(y, d)]; };
    const [x, z] = at(u); if (!off) return [x, y, z]; const h = 0.01, p = at(clamp(u - h, -2, 2)), q = at(clamp(u + h, -2, 2)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [x - (q[1] - p[1]) / l * off, y, z + (q[0] - p[0]) / l * off];
  };
  const U = (x: number) => x / (half - END), side = (x: number, y: number, off = 0) => skin(clamp(U(x), -1.99, 1.99), y, off);
  /** Where the nose or the tail is `z` out from the middle. */ const turn = (z: number, way: 1 | -1) => { let a = 1, c = 2; for (let i = 0; i < 22; i++) { const m = (a + c) / 2; if (skin(way * m, 0.62)[2] > z) a = m; else c = m; } return way * a; };
  // ---- The skin, cut out around the wheels.
  const cuts: number[] = [], ends = fine ? [1, 1.1, 1.22, 1.34, 1.46, 1.58, 1.72, 1.86, 2] : near ? [1, 1.2, 1.42, 1.66, 2] : [1, 1.42, 2], steps = fine ? 14 : 7; for (const e of [...ends].reverse()) cuts.push(-e);
  const X: number[] = []; if (near) for (const c of [B, F]) for (let i = 0; i <= steps; i++) X.push(c - arch * Math.cos(i / steps * Math.PI)); for (const x of X) cuts.push(U(x)); if (near) cuts.push(U((F + B) / 2)); cuts.push(...ends); cuts.sort((a, c) => a - c); const U_ = cuts.filter((c, i) => !i || c - cuts[i - 1] > 1e-4);
  const over = (x: number, r = arch) => Math.max(...[F, B].map(c => (Math.abs(x - c) < r - 1e-6 ? b.r + Math.sqrt(r * r - (x - c) ** 2) : 0))), xOf = (u: number) => skin(u, 0.62)[0], low = (u: number) => (near ? Math.max(b.sill, over(xOf(u))) : b.sill), brim = (u: number) => { let y = 0.62; for (let i = 0; i < 6; i++) y = top(skin(u, y)[0]); return y; }, rows = fine ? [0, 0.18, 0.4, 0.62, 0.8, 0.93, 1] : near ? [0, 0.3, 0.62, 0.88, 1] : [0, 0.6, 1];
  /** The front end of the brim is rounded off to the hood. */ s.sheet(U_.length - 1, rows.length - 1, (i, j) => { const u = U_[i]; return skin(u, mix(low(u), brim(u), rows[j])); }, PAINT);
  // What lies on the skin follows the flat pieces it is made of, or it would dip into them between the corners.
  const grid = U_.map(u => rows.map(t => skin(u, mix(low(u), brim(u), t)))), column = (k: number, y: number): P2 => { const g = grid[k]; let i = 1; while (i < g.length - 1 && y > g[i][1]) i++; const t = clamp((y - g[i - 1][1]) / (g[i][1] - g[i - 1][1]), 0, 1); return [mix(g[i - 1][0], g[i][0], t), mix(g[i - 1][2], g[i][2], t)]; };
  const on = (u: number, y: number, off: number): P3 => { let k = 1; while (k < U_.length - 1 && u > U_[k]) k++; const t = clamp((u - U_[k - 1]) / (U_[k] - U_[k - 1]), 0, 1), a = column(k - 1, y), b = column(k, y), p = skin(clamp(u - 0.03, -2, 2), y), q = skin(clamp(u + 0.03, -2, 2), y), l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1; return [mix(a[0], b[0], t) - (q[2] - p[2]) / l * off, y, mix(a[1], b[1], t) + (q[0] - p[0]) / l * off]; };
  /** A patch on the skin, from tail to nose and from low to high. */
  const patch = (u0: number, u1: number, y0: number | ((u: number) => number), y1: number | ((u: number) => number), c: string, off = 0.012) => { const at = [u0, ...U_.filter(u => u > u0 + 0.01 && u < u1 - 0.01), u1], v = (q: typeof y0, u: number) => (typeof q === 'number' ? q : q(u)), m = (u0 + u1) / 2, g = grid[Math.max(0, U_.findIndex(u => u >= m))], a = v(y0, m), h = v(y1, m) - a, t = [0, ...g.map(q => (q[1] - a) / h).filter(k => k > 0.03 && k < 0.97), 1]; s.sheet(at.length - 1, t.length - 1, (i, j) => on(at[i], mix(v(y0, at[i]), v(y1, at[i]), t[j]), off), c); };
  // Dark inside of the wheel arches, and the floor.
  if (near) for (const c of [F, B]) s.sheet(steps, 1, (i, j) => { const a = i / steps * Math.PI, x = c - Math.cos(a) * arch, y = Math.max(b.sill, b.r + Math.sin(a) * arch); return [x, y, j ? W * 0.5 : out(y, x) - 0.002]; }, DARK);
  { const e = near ? [[-half + 0.2, B - arch], [B + arch, F - arch], [F + arch, half - 0.25]] : [[-half + 0.2, half - 0.25]]; for (const [p, q] of e) s.quad([q, b.sill, -W * 0.86], [p, b.sill, -W * 0.86], [p, b.sill, W * 0.86], [q, b.sill, W * 0.86], DARK, false); }

  // ---- What lies on top: hood, trunk and the edges of a bed. It hangs on to the brim, and bulges a little.
  const [A, R0, R1, D] = b.cab, flat = (x0: number, x1: number, ni: number, c = PAINT) => { const nz = fine ? 6 : near ? 4 : 2, rim = (x: number) => { let p = 0, q = 2; const way = x > 0 ? 1 : -1; for (let i = 0; i < 20; i++) { const m = (p + q) / 2; if (skin(way * m, top(x))[0] * way < Math.abs(x)) p = m; else q = m; } return skin(way * p, top(x))[2]; };
    s.sheet(ni, nz, (i, j) => { /* Closer together where the edge curves in. */ const x = mix(x0, x1, Math.sin(i / ni * Math.PI / 2)), z = rim(x), t = 1 - 2 * j / nz, dome = b.lean * 0.12 * (1 - t * t) * clamp((half - Math.abs(x)) / 0.6, 0, 1) ** 0.7; return [x, top(x) + dome, z * (x1 < x0 ? -t : t)]; }, c, false); };
  const lip = (way: 1 | -1) => { let x = way * half; for (let i = 0; i < 6; i++) x = way > 0 ? nose(top(x)) : tail(top(x)); return x; }; flat(A[0] - 0.12, lip(1), fine ? 8 : near ? 5 : 4);
  if (b.bed) {
    const [x0, x1] = b.bed, w = W * 0.925 - 0.1, h = (x: number) => top(x), deep = b.sill + 0.3; flat(x1, D[0] + 0.1, 1); s.sheet(near ? 3 : 1, 1, (i, j) => { const x = mix(x0, x1, i / (near ? 3 : 1)); return [x, h(x), j ? w : side(x, h(x))[2]]; }, near && b.clad ? PLASTIC : PAINT); { const e = lip(-1); s.quad([e, h(e), W * 0.86], [x0, h(x0), W * 0.86], [x0, h(x0), 0], [e, h(e), 0], PAINT); }
    if (b.cover === 'flat') s.quad([x0, h(x0) - 0.02, -w], [x0, h(x0) - 0.02, w], [x1, h(x1) - 0.02, w], [x1, h(x1) - 0.02, -w], DARK, false);
    else if (!b.cover) { const H = h(x0), d: P3[] = [[x0, deep, -w], [x0, deep, w], [x1, deep, w], [x1, deep, -w]], u: P3[] = [[x0, H, -w], [x0, H, w], [x1, h(x1), w], [x1, h(x1), -w]]; s.quad(d[0], d[1], d[2], d[3], PLASTIC, false); s.quad(d[2], d[1], u[1], u[2], DARK, false); s.quad(d[0], d[3], u[3], u[0], DARK, false); s.quad(d[1], d[0], u[0], u[1], DARK, false); s.quad(d[3], d[2], u[2], u[3], DARK, false); }
  } else flat(D[0] + 0.12, lip(-1), fine ? 7 : near ? 5 : 3);

  // ---- The cab: a painted frame with its roof, and dark glass lying on it.
  const foot = Math.min(A[1], D[1]), wide = (y: number) => W * 0.915 - (y - foot) * b.lean, wall = (x: number, y: number, off = 0): P3 => [x, y, wide(y) + off];
  /** Seen from inside as well: the same piece a little further in, facing the other way. */ const LINED = near ? 0.02 : 0;
  const cab = (a: P2, r0: P2, r1: P2, d: P2, posts: number[], c: string, front: boolean) => {
    const rear = front && b.bed ? 0.05 : 0.15, fr = (y: number) => mix(a[0], r0[0], (y - a[1]) / (r0[1] - a[1])), bk = (y: number) => mix(d[0], r1[0], (y - d[1]) / (r1[1] - d[1])), roofAt = (x: number) => mix(r1[1], r0[1], clamp((x - r1[0]) / (r0[0] - r1[0]), 0, 1)), bow = near ? 4 : 2, belly = (t: number) => 1 - t * t;
    const piece = (p: P3, q: P3, r: P3, t: P3) => { s.quad(p, q, r, t, c); if (LINED) { const i = (v: P3): P3 => [v[0], v[1], v[2] - LINED]; s.quad(i(q), i(p), i(t), i(r), INSIDE); } };
    // The sides: a frame around the windows, and the windows in it.
    const yb = Math.max(a[1], d[1]) + 0.035, yt = Math.min(r0[1], r1[1]) - 0.06, base = Math.min(a[1], d[1]) - 0.06, line = [(y: number) => bk(y) + 0.12, ...posts.slice().reverse().flatMap(p => [() => p - 0.035, () => p + 0.035]), (y: number) => fr(y) - (front ? 0.1 : 0.12)], at: number[][] = []; for (let i = 0; i < line.length; i += 2) { const [p, q] = [line[i], line[i + 1]]; if (q(yb) - p(yb) < 0.1) continue; const x = p(yt), e = Math.max(q(yt), x + 0.03); at.push([p(yb), q(yb), e, x]); }
    piece(wall(bk(base), base), wall(fr(base), base), wall(fr(yb), yb), wall(bk(yb), yb)); piece(wall(bk(yt), yt), wall(fr(yt), yt), wall(r0[0], r0[1]), wall(r1[0], r1[1]));
    { let p = bk(yb), q = bk(yt); for (const [x0, x1, x2, x3] of [...at, [fr(yb), 0, 0, fr(yt)]]) { piece(wall(p, yb), wall(x0, yb), wall(x3, yt), wall(q, yt)); [p, q] = [x1, x2]; } } for (const [x0, x1, x2, x3] of at) s.quad(wall(x0, yb, -0.004), wall(x1, yb, -0.004), wall(x2, yt, -0.004), wall(x3, yt, -0.004), GLASS);
    if (near && front) for (const p of posts.slice(0, 1)) s.quad(wall(p - 0.034, yb, 0.0075), wall(p + 0.034, yb, 0.0075), wall(p + 0.034, yt, 0.0075), wall(p - 0.034, yt, 0.0075), DARK);
    // The roof turns down over the windows on every side.
    { const nx = fine ? 7 : near ? 5 : 2, nz = fine ? 8 : near ? 6 : 2, soft = near ? 0.05 : 0.03; s.sheet(nx, nz, (i, j) => { const v = i / nx, t = 1 - 2 * j / nz, k = Math.abs(t) > 0.999 ? 0 : 1, x = mix(r1[0], r0[0], v), y = mix(r1[1], r0[1], v), q = near ? Math.sign(t) * Math.abs(t) ** 0.6 : t; return [x + (v === 1 ? 0.012 + 0.045 * belly(t) : v ? 0 : -0.012 - rear * 0.45 * belly(t)), y - (v % 1 ? 0 : 0.012) + (soft + 0.02 * belly(t)) * k * (v % 1 ? 1 : 0.18) + 0.03 * Math.sin(v * Math.PI) * k, q * (wide(y) + 0.003)]; }, c, false); }
    if (LINED) { const [x0, x1] = [r1[0], r0[0]], w = wide(roofAt(0)) - 0.03; s.quad([x0, r1[1] - 0.02, -w], [x1, r0[1] - 0.02, -w], [x1, r0[1] - 0.02, w], [x0, r1[1] - 0.02, w], INSIDE, false); }
    // Front and back: a painted frame, bowed, and the pane in it.
    const end = (p: P2, q: P2, way: 1 | -1, bulge: number, y0: number, y1: number) => {
      const f = (t: number, v: number, off = 0): P3 => { const y = mix(p[1] - 0.04, q[1], v); return [mix(p[0], q[0], v) + way * (bulge * belly(t) * (1 - 0.55 * v) + off), y + off * 0.5, t * wide(y)]; }, E = 0.91, strip = (t0: number, t1: number, v0: number, v1: number, n: number, col: string, off = 0, back = false) => s.sheet(n, 1, (i, j) => f((back ? -way : way) * mix(t1, t0, i / n), j ? v1 : v0, off), col, false);
      for (const back of LINED ? [false, true] : [false]) { const o = back ? -LINED : 0, k = back ? INSIDE : c; strip(-1, 1, 0, y0, bow, k, o, back); strip(-1, 1, y1, 1, bow, k, o, back); for (const e of [-1, 1]) strip(Math.min(e, e * E), Math.max(e, e * E), y0, y1, 1, k, o, back); } strip(-E, E, y0, y1, bow, GLASS, -0.011);
    };
    if (front) end(a, r0, 1, 0.1, 0.06, 0.9); end(d, r1, -1, rear, b.bed && front ? 0.2 : 0.12, b.bed && front ? 0.82 : 0.88);
  };
  if (near) { // ---- Inside: a floor, door panels, a dashboard with its wheel, seats in front and behind.
    const f = b.sill + 0.12, x0 = b.bed ? D[0] + 0.06 : D[0] + 0.1, x1 = A[0] + 0.05, y = Math.min(A[1], D[1]) - 0.03, w = W - 0.13, van = b.cab[1][0] - 0.02, seat = van - 0.62, hip = f + 0.26; s.quad([x0, f, w], [x1, f, w], [x1, f, -w], [x0, f, -w], INSIDE, false); s.quad([x1, f, w], [x0, f, w], [x0, y, w + 0.02], [x1, y, w + 0.02], INSIDE); s.quad([x0, f, w], [x0, f, -w], [x0, y, -w], [x0, y, w], INSIDE, false); s.quad([x1, f, -w], [x1, f, w], [x1, y, w], [x1, y, -w], INSIDE, false);
    { const g = x1 - 0.02, h = van - 0.02 + (A[0] - van) * 0.35, q: P2[] = [[g, f + 0.2], [h, f + 0.25], [h - 0.05, y - 0.12], [h + 0.02, y + 0.005], [g, y + 0.015]]; for (let i = 1; i < q.length - 1; i++) s.quad([q[i][0], q[i][1], w], [q[i][0], q[i][1], -w], [q[i + 1][0], q[i + 1][1], -w], [q[i + 1][0], q[i + 1][1], w], i === 2 ? PLASTIC : TYRE, false); /* The screen in the middle and the dials before the driver. */ s.quad([h - 0.056, y - 0.14, 0.15], [h - 0.056, y - 0.14, -0.15], [h - 0.03, y - 0.02, -0.15], [h - 0.03, y - 0.02, 0.15], GLOW, false);
      const m = new THREE.Matrix4().makeRotationY(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationZ(0.42)).setPosition(h - 0.17, y - 0.06, -w * 0.5), g0 = new THREE.TorusGeometry(0.185, 0.016, fine ? 8 : 3, fine ? 22 : 10).toNonIndexed().applyMatrix4(m), g1 = new THREE.BoxGeometry(0.36, 0.07, 0.03).toNonIndexed().applyMatrix4(m); s.parts.push({ g: g0, c: TYRE }, { g: g1, c: TYRE }); }
    const chair = (x: number, z: number, wide: number, heads: number[], both: boolean, back = 0.6) => { const tip = 0.2, a: P2[] = [[x + 0.5, hip - 0.12], [x + 0.52, hip + 0.02], [x + 0.04, hip - 0.03], [x - back * tip, hip + back], [x - back * tip - 0.1, hip + back - 0.02], [x - 0.12, hip - 0.12]]; for (const e of both ? [1, -1] : [1]) { const zs = [e * z - wide / 2, e * z + wide / 2]; for (let i = 0; i < 4; i++) s.quad([a[i][0], a[i][1], zs[1]], [a[i][0], a[i][1], zs[0]], [a[i + 1][0], a[i + 1][1], zs[0]], [a[i + 1][0], a[i + 1][1], zs[1]], SEAT, false); s.quad([a[5][0], a[5][1], zs[0]], [a[5][0], a[5][1], zs[1]], [a[4][0], a[4][1], zs[1]], [a[4][0], a[4][1], zs[0]], SEAT, false); for (const [k, o] of [[1, 1], [0, -1]] as const) { const p = a.map(([u, v]): P3 => [u, v, zs[k]]), t = (i: number, j: number, m: number, n: number) => (o > 0 ? s.quad(p[i], p[j], p[m], p[n], SEAT, false) : s.quad(p[j], p[i], p[n], p[m], SEAT, false)); t(5, 0, 1, 2); t(5, 2, 3, 4); } for (const h of heads) s.box(x - back * tip - 0.07, hip + back + 0.09, e * z + h, 0.09, 0.15, 0.24, SEAT, false); } };
    chair(seat, w * 0.5, 0.5, [0], true); if (b.doors.length > 2) { const x = Math.max(x0 + 0.26, seat - 0.88); /* Under the back window, where that slopes. */ chair(x, 0, w * 1.7, [-w * 0.5, w * 0.5], false, clamp(mix(D[1], R1[1], clamp((x - 0.12 - D[0]) / (R1[0] - D[0]), 0, 1)) - hip - 0.26, 0.3, 0.6)); } s.box(seat + 0.35, hip - 0.04, 0, 0.7, 0.16, 0.16, PLASTIC, false);
  }
  /* The back of a closed car is bowed, so its corners stand further in. */ const inset = b.bed ? 0 : 0.13; cab(A, R0, [R1[0] + inset * 0.5, R1[1]], [D[0] + inset, D[1]], b.posts, PAINT, true); if (b.cover === 'high') { const [x0, x1] = b.bed!; cab([x1 + 0.06, top(x1)], [x1 + 0.04, R1[1] - 0.05], [x0 + 0.2, R1[1] - 0.06], [x0 + 0.02, top(x0)], [(x0 + x1) / 2], PAINT, false); }
  if (b.rack) for (const z of [wide(R0[1]) - 0.1]) s.box((R0[0] + R1[0]) / 2 - 0.1, R0[1] + 0.105, z, (R0[0] - R1[0]) * 0.78, 0.03, 0.035, near ? DARK : PLASTIC);

  // ---- Face and back.
  const [l0, l1] = b.lamp, [t0, t1] = b.back, inner = turn(W * 0.56, 1), mid = (l0 + l1) / 2, tall = b.square > 3 ? 0.9 : 1, bumper = b.chrome ? CHROME : b.clad ? PLASTIC : LOW;
  patch(1.16, inner, u => l0 + (1.6 - u) * 0.04, u => l1 + (1.6 - u) * 0.06, near ? DARK : LAMP, 0.012); if (near) { patch(1.24, inner - 0.05, l0 + 0.03, l1 - 0.012, LAMP, 0.02); patch(1.17, 1.22, l0 + 0.035, l1 - 0.01, AMBER, 0.02); }
  patch(inner + 0.04, 2, mid - 0.13 * (b.square > 3 ? 1.35 : 0.6), l1 - 0.005, DARK, 0.012); if (near) { const g0 = mid - 0.13 * (b.square > 3 ? 1.35 : 0.6), bars = b.square > 3 ? 3 : 1; for (let i = 1; i <= bars; i++) { const y = mix(g0, l1, i / (bars + 1)); patch(inner + 0.06, 2, y - 0.012, y + 0.012, TRIM, 0.022); } }
  const by = b.square > 3 ? [b.nose[1][0], b.nose[2][0] - 0.02] : [0.3, 0.44]; if (b.square > 3) { patch(1.08, 2, by[0], by[1], bumper, 0.02); patch(-2, -1.08, b.tail[1][0], b.tail[2][0] - 0.02, bumper, 0.02); if (near) patch(1.55, 2, by[0] + 0.05, by[1] - 0.06, DARK, 0.034); } else { patch(turn(W * 0.66, 1), 2, by[0], by[1], DARK, 0.012); patch(-2, -1.12, b.sill + 0.01, 0.4, near ? PLASTIC : DARK, 0.012); }
  if (b.bed || b.square > 5) patch(-turn(W * 0.79, 1), -1.04, t0, t1, RED, 0.014); else patch(-turn(W * 0.62, 1), -1.06, u => t0 + (-u - 1.06) * 0.05, t1, RED, 0.014);
  if (near) { /* Clear part of the tail lamp, the plate's empty place and the gap around the lid. */ const m = mix(t0, t1, 0.4); if (b.bed) patch(-turn(W * 0.79, 1), -1.12, m - 0.05, m + 0.04, LAMP, 0.026); const h0 = b.square > 3 ? 0.72 : 0.62; patch(-2, -turn(0.24, 1), h0, h0 + 0.14, DARK, 0.012); }
  if (b.spare) { const g = new THREE.CylinderGeometry(0.37, 0.37, 0.2, near ? 18 : 8).toNonIndexed().rotateZ(Math.PI / 2).translate(-half - 0.02, 0.98, 0); s.parts.push({ g, c: TYRE }); if (near) { const c = new THREE.CircleGeometry(0.2, 12).toNonIndexed().rotateY(-Math.PI / 2).translate(-half - 0.13, 0.98, 0); s.parts.push({ g: c, c: STEEL }); } }

  // ---- Along the side: cladding or the second colour, seams, handles, mirrors.
  { const k = near ? b.clad ? PLASTIC : LOW : '', band = b.clad ? 0.1 : 0.24; if (k) patch(U(B + arch + 0.045), U(F - arch - 0.045), b.sill + 0.004, b.sill + band, k, 0.012);
    if (near && b.clad) for (const c of [F, B]) { const m = fine ? 14 : 8, a0 = Math.asin(clamp((b.sill - b.r) / arch, -1, 1)); s.sheet(m, 1, (i, j) => { const a = mix(a0, Math.PI - a0, i / m), r = arch + (j ? 0.06 : 0), y = b.r + Math.sin(a) * r, x = c - Math.cos(a) * r, p = on(U(x), Math.max(y, b.sill), 0.014); return [x, p[1], p[2]]; }, PLASTIC); } }
  if (near) {
    for (const x of b.doors) { const y0 = Math.max(b.sill + 0.06, over(x, arch + 0.07) + 0.02), yt = top(x) - 0.02; const m = fine ? 5 : 3; s.sheet(1, m, (i, j) => on(U(x + (i - 0.5) * 0.011), mix(y0, yt, j / m), 0.018), SEAM); }
    for (const x of b.doors.slice(1)) { const y = top(x) - 0.13, p = side(x + 0.17, y); s.box(x + 0.17, y, p[2] + 0.012, 0.16, 0.026, 0.03, b.chrome ? CHROME : PAINT); }
    { const x = A[0] - 0.24, y = A[1] + 0.09; s.box(x, y, W + 0.06, 0.1, 0.14, 0.19, b.clad ? PLASTIC : PAINT); s.quad([x - 0.056, y - 0.05, W - 0.02], [x - 0.056, y - 0.05, W + 0.14], [x - 0.056, y + 0.05, W + 0.14], [x - 0.056, y + 0.05, W - 0.02], STEEL); }
    if (b.bed && !b.clad && b.posts.length) s.box((A[0] + D[0]) / 2, b.sill - 0.02, W * 0.9, 1.7, 0.05, 0.16, DARK);
  }

  // ---- Wheels: tyre, a rim set in a little, and spokes.
  for (const c of [F, B]) {
    const r = b.r, z = W - 0.025, m = fine ? 26 : near ? 14 : 8, on = (a: number, q: number, k: number): P3 => [c + Math.cos(a) * q, r + Math.sin(a) * q, k], a = (i: number) => i / m * Math.PI * 2, rim = r * 0.66;
    if (!near) { s.sheet(m, 1, (i, j) => on(a(i), j ? 0.01 : r, z + 0.045), TYRE); s.sheet(6, 1, (i, j) => on(i / 6 * Math.PI * 2, j ? 0.01 : rim, z + 0.06), ALLOY); s.sheet(4, 1, (i, j) => on(Math.PI + i / 4 * Math.PI, r, j ? z - 0.2 : z), TYRE); continue; }
    { const k = fine ? 2 : 1; s.sheet(m, k, (i, j) => on(a(i), j === 2 ? r * 0.965 : r, j ? (j < k ? z - 0.025 : z) : z - 0.23), TYRE); } s.sheet(m, 1, (i, j) => on(a(i), j ? rim : fine ? r * 0.965 : r, z), TYRE); s.sheet(m, 1, (i, j) => on(a(i), j ? rim * 0.88 : rim, j ? z - 0.012 : z - 0.001), ALLOY); s.sheet(m / 2, 1, (i, j) => on(a(i * 2), j ? 0.01 : rim * 0.92, z - 0.055), DARK);
    for (let k = 0; k < b.spokes; k++) { const e = k / b.spokes * Math.PI * 2 + 0.3, w0 = b.spokes > 6 ? 0.026 : 0.04, w1 = w0 * 0.75, dx = -Math.sin(e), dy = Math.cos(e), q = (d: number, w: number, zz: number): P3 => [c + Math.cos(e) * d + dx * w, r + Math.sin(e) * d + dy * w, zz]; s.quad(q(0.03, -w0, z - 0.02), q(rim * 0.9, -w1, z - 0.014), q(rim * 0.9, w1, z - 0.014), q(0.03, w0, z - 0.02), ALLOY); }
    s.sheet(fine ? 12 : 6, 1, (i, j) => on(i / (fine ? 12 : 6) * Math.PI * 2, j ? 0.005 : 0.055, z - 0.006), STEEL);
  }
  return s.parts;
}
const built = new Map<string, Part[]>();
const partsOf = (name: Name, look: Look) => { const k = name + look; let p = built.get(k); if (!p) { p = []; for (const { g, c } of build(BODIES[name], look)) { /* Parts of one colour become one. */ const o = p.find(q => q.c === c); if (!o) p.push({ g, c }); else { for (const a of ['position', 'normal'] as const) { const u = o.g.attributes[a].array, v = g.attributes[a].array, t = new Float32Array(u.length + v.length); t.set(u); t.set(v, u.length); o.g.setAttribute(a, new THREE.BufferAttribute(t, 3)); } g.dispose(); } } for (const { g } of p) for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a); built.set(k, p); } return p; };

const MADE: Record<string, 'paint' | 'glass' | 'metal' | 'rubber' | 'plain'> = { [GLASS]: 'glass', [LAMP]: 'glass', [RED]: 'paint', [AMBER]: 'paint', [CHROME]: 'metal', [ALLOY]: 'metal', [STEEL]: 'metal', [TYRE]: 'rubber', [DARK]: 'plain', [PLASTIC]: 'plain', [SEAM]: 'plain', [INSIDE]: 'plain', [GLOW]: 'glass' }, CLOTH = ['#4a4d50', '#8a7b66', '#2c2e31', '#6b6d6e'], LOAD = {};
/** Black paint still gives back a little light; darker than this the finish takes it for a window. */
const tone = new THREE.Color(), painted = (c: string) => { tone.set(c); const m = Math.max(tone.r, tone.g, tone.b); if (m < 0.034) tone.multiplyScalar(0.036 / m); const h = '#' + tone.getHexString(); MADE[h] = 'paint'; return h; };
/**
 * One car into the soup, on the frame `m`. `low` is a second colour along the bottom. With a soup for `panes`, the windows go there, to be seen through; without one they are dark.
 */
export function drawCar(s: Soup, m: THREE.Matrix4, name: Name, paint: string, look: Look = 1, panes?: Soup, low?: string) {
  const own = painted(paint), under = low ? painted(low) : own, cloth = CLOTH[(m.elements[12] * 3 + m.elements[14] * 5 | 0) & 3];
  for (const { g, c } of partsOf(name, look)) (c === GLASS && panes ? panes : s).add(g, m, c === PAINT ? own : c === LOW ? under : c === SEAT ? cloth : c === TRIM ? (BODIES[name].chrome ? CHROME : PLASTIC) : c);
}
/** Gloss for the paint, glass and metal of a mesh with cars in it. All of them share one material. */
export const polish = (m: THREE.Mesh) => tinted(m, MADE, LOAD);
let pane: THREE.MeshStandardMaterial | null = null;
/** The windows of many cars in one mesh: tinted, and with the sky in them. */
export function paneMesh(s: Soup) { pane ??= finish(new THREE.MeshStandardMaterial({ color: '#0d1316', roughness: 0.05, transparent: true, opacity: 0.62, depthWrite: false })) as THREE.MeshStandardMaterial; const m = new THREE.Mesh(s.geometry(), pane); m.name = 'car windows'; return m; }
/** Dozens of cars are a lot of corners. Kept small: the picture of them never needs more. */
function pack(g: THREE.BufferGeometry) { g.deleteAttribute('uv'); const { normal, kind } = g.attributes, n = normal.count, a = new Int8Array(n * 4), c = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) a[i * 4 + k] = Math.round(normal.array[i * 3 + k] * 127); c[i * 4] = kind.array[i]; } g.setAttribute('normal', new THREE.BufferAttribute(a, 4, true)); g.setAttribute('kind', new THREE.BufferAttribute(c, 4)); }
/** Cars around a place: in full with see-through windows, and plain from further than `d` metres. The soups are in the airport's frame. */
export function lodOf(x: number, z: number, d: number, near: Soup, panes: Soup, far: Soup) {
  const m = new THREE.LOD(); m.position.set(x, 0, z); for (const [k, from] of [[near, 0], [far, d]] as const) { const t = polish(new THREE.Mesh(k.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true }))); pack(t.geometry); (t.material as THREE.Material).shadowSide = THREE.DoubleSide; t.receiveShadow = true; t.visible = !from; t.geometry.translate(-x, 0, -z); if (!from) { const p = paneMesh(panes); p.geometry.deleteAttribute('uv'); p.geometry.deleteAttribute('color'); p.geometry.translate(-x, 0, -z); t.add(p); } m.addLevel(t, from); } return m;
}
