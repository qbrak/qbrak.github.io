import { finish, tinted } from './gfx/finish.ts';
import * as THREE from 'three';
import { drawEmblem } from './sign.ts';
import { clearMesh, pad, slab, underShade, type P2 } from './slab.ts';
import { Soup, type P3 } from './soup.ts';

/**
 * The crew's old car: a small American pickup from about 2003, made out of a wagon, with four doors, a short open bed, a bar behind the cab and rails on the roof.
 * White above and green below with a gold line between them, as in the jet center's logo, which is how the player remembers it.
 * Shape and sizes come from pictures and data of the real one. It has no make or plate, and the only badge is the jet center's J on the front doors. It is a vehicle of its own, with an inside, so that it can be driven.
 */
/** Where it is parked in the airport's frame (x west, z north): behind the spare tugs, along the shack's side wall. The player asked for it there. `axles` are measured from the middle of its length. */
export const WAGON = { x: -33.35, z: -22.4, yaw: -Math.PI / 2, l: 4.91, w: 1.77, h: 1.63, wheelbase: 2.64, axles: [1.51, -1.13] as const };
/** The drawing below starts from a point this much behind the middle. */ const SHIFT = 0.09;

const WHITE = '#e4e2da', GREEN = '#17452f', GOLD = '#c49a3c', RUBBER = '#1b1d1e', TRIM = '#2b2e2f', CLOTH = '#7d7a72', SHELL = '#8f8b81', DASH = '#34363a', LAMP = '#a6b0b2', AMBER = '#d9822b', RED = '#a01d1b', ALLOY = '#a4a9ab';
const R = 0.335, ARCH = 0.425, HALF = 0.88, NOSE = 0.7, TAIL = 0.3, SILL = 0.27, WIPE = 0.95, [F, B] = WAGON.axles.map(x => x - SHIFT);
const mix = (a: number, b: number, t: number) => a + (b - a) * t, step = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** A curve through points, flat outside of them. */ const run = (p: P2[], x: number) => { let i = 1; while (i < p.length - 1 && x > p[i][0]) i++; const [a, b] = [p[i - 1], p[i]]; return mix(a[1], b[1], Math.max(0, Math.min(1, (x - a[0]) / (b[0] - a[0])))); };
/** How far the car reaches forward, back and out at each height. */
const ahead = (y: number) => run([[0.26, 2.2], [0.34, 2.31], [0.44, 2.36], [0.58, 2.365], [0.645, 2.34], [0.67, 2.3], [0.86, 2.215]], y), behind = (y: number) => run([[0.26, -2.43], [0.34, -2.51], [0.42, -2.545], [0.6, -2.545], [0.655, -2.535], [0.685, -2.45], [1.13, -2.405]], y), out = (y: number) => run([[0.26, 0.955], [0.4, 0.985], [0.6, 1], [0.8, 0.995], [1.02, 0.965]], y) * HALF;
/** The upper edge of the body: up the hood, then climbing slowly under the windows, and a little higher along the bed. */ const CLIMB = 0.033, belt = (x: number) => x > WIPE ? 0.855 + 0.15 * Math.sin(Math.max(0, Math.min(1, (2.24 - x) / (2.24 - WIPE))) * Math.PI / 2) ** 0.9 : 1.005 + CLIMB * (WIPE - x) + 0.03 * step(-1.37, -1.46, x);
/** The outline from above, one side of it: along the nose, the side and the tail, by distance from the middle of the nose. */
const PLAN = (() => { const p: P2[] = [], end = (u: number, D: number, q: number): P2 => { const a = u * Math.PI / 2; return [D * Math.cos(a) ** (2 / 2.6), Math.sin(a) ** (2 / q)]; }; for (let i = 0; i <= 60; i++) p.push(end((i / 60) ** 1.4, 1, 3)); for (let i = 60; i >= 0; i--) { const [x, z] = end((i / 60) ** 2, 1, 7); p.push([-x, z]); } return p; })();
const at = (i: number, y: number): P2 => { const [e, o] = PLAN[i], /* The straight side begins and ends at the same places at every height. */ a = ahead(0.6) - NOSE, b = behind(0.6) + TAIL, x = i <= 60 ? a + e * (ahead(y) - a) : b + e * (b - behind(y)); return [x, o * out(y)]; };
const LONG = PLAN.map((_, i) => at(i, 0.6)).reduce<number[]>((l, p, i, a) => (l.push(i ? l[i - 1] + Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) : 0), l), []), END = LONG[LONG.length - 1];
const spot = (s: number, y: number): P2 => { let i = 1; while (i < LONG.length - 1 && s > LONG[i]) i++; const t = (s - LONG[i - 1]) / (LONG[i] - LONG[i - 1]), a = at(i - 1, y), b = at(i, y); return [mix(a[0], b[0], t), mix(a[1], b[1], t)]; };
/** The distance along the outline to a place on the nose, the side or the tail. */
const seek = (f: (p: P2) => boolean) => { let a = 0, b = END; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; if (f(spot(m, 0.6))) a = m; else b = m; } return a; };
const nose = (z: number) => seek(p => p[0] > 1.7 && p[1] < z), side = (x: number) => seek(p => p[0] > x), tail = (z: number) => seek(p => p[0] > -2 || p[1] > z);
/** The body's upper edge at a place along the outline. */ const brim = (s: number) => belt(spot(s, 0.6)[0]);
/** A point on the skin of the body, `off` in front of it. The upper edge is rounded. */
const skin = (s: number, y: number, off = 0): P3 => { const [x, z] = spot(s, y), d = 0.03, a = spot(Math.max(0, s - d), y), b = spot(Math.min(END, s + d), y), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, up = Math.max(0, 1 - (brim(s) - y) / 0.07), o = off - 0.035 * (1 - Math.sqrt(1 - Math.min(1, up) ** 2)); return [x - (b[1] - a[1]) / l * -o, y, z - (b[0] - a[0]) / l * o]; };
/** The upper edge of the cladding, where the gold line runs: low along the doors, in an arc over each wheel, under the lamps in front, and high along the bed. `d` is the distance above it. */
const stripe = (x: number, d = 0) => { const over = (c: number, r: number) => Math.abs(x - c) < r + d ? R + Math.sqrt((r + d) ** 2 - (x - c) ** 2) : 0, low = 0.655 + 0.02 * step(0.8, -0.5, x) + d, soft = (a: number, b: number) => { const k = 0.05, t = Math.max(0, k - Math.abs(a - b)); return Math.max(a, b) + t * t / (4 * k); }; return x < B ? 0.92 - 0.04 * step(-1.7, -2.15, x) + d : soft(low, over(x > 0 ? F : B, x > 0 ? 0.555 : 0.585)); }, BAND = 0.03;
const arches = (x: number, r: number) => Math.max(...[F, B].map(c => Math.abs(x - c) < r ? R + Math.sqrt(r * r - (x - c) ** 2) : 0));

/** Between these the side is straight, and a patch on it needs few steps. */ const BENDS = [side(1.62), side(-1.9)];

/** Everything that does not turn goes into two soups, one solid and one see-through. Parts are made for the right side (+z) and mirrored. */
class Coach {
  readonly body = new Soup(); readonly glass = new Soup(); readonly tint: number[] = [];
  /** A curved sheet from a grid of points, smooth, seen from the side where `i` runs right and `j` runs up. */
  sheet(ni: number, nj: number, p: (i: number, j: number) => P3, color: string, both = true, into = this.body) {
    const pos: number[] = [], idx: number[] = []; for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) pos.push(...p(i, j)); for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) { const a = j * (ni + 1) + i, b = a + 1, c = a + ni + 1; idx.push(a, b, c + 1, a, c + 1, c); }
    for (const e of both ? [1, -1] : [1]) { const g = new THREE.BufferGeometry(), q = [...pos], t = [...idx]; if (e < 0) { for (let k = 2; k < q.length; k += 3) q[k] *= -1; for (let k = 0; k < t.length; k += 3) [t[k + 1], t[k + 2]] = [t[k + 2], t[k + 1]]; } g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setIndex(t); g.computeVertexNormals(); into.add(g, new THREE.Matrix4(), color); g.dispose(); }
    return ni * nj * 6 * (both ? 2 : 1);
  }
  /** A patch lying on the body between two places along the outline and two heights. */
  patch(s0: number, s1: number, y0: number, y1: number, color: string, off = 0.004, n = Math.ceil((s1 - s0) / (s0 > BENDS[0] && s1 < BENDS[1] ? 0.4 : 0.05)), m = Math.ceil((y1 - y0) / 0.07)) { this.sheet(n, m, (i, j) => skin(mix(s1, s0, i / n), mix(y0, y1, j / m), off), color); }
  box(x: number, y: number, z: number, l: number, h: number, w: number, color: string, tip = 0, both = true, turn = 0) { const g = new THREE.BoxGeometry(l, h, w); for (const e of both ? [1, -1] : [1]) this.body.add(g, new THREE.Matrix4().makeTranslation(x, y, z * e).multiply(new THREE.Matrix4().makeRotationY(turn * e)).multiply(new THREE.Matrix4().makeRotationZ(tip)), color); g.dispose(); }
  slab(p: P2[], w: number, z: number, color: string, both = false, round = 0.03) { const g = slab(p, w, round); for (const e of both ? [1, -1] : [1]) this.body.add(g, new THREE.Matrix4().makeTranslation(0, 0, z * e), color); g.dispose(); }
  pane(ni: number, nj: number, p: (i: number, j: number) => P3, color: string, solid: number, both = true) { for (let n = this.sheet(ni, nj, p, color, both, this.glass); n > 0; n--) this.tint.push(solid); }
}

/** The roof's edge and the pillars: `u` goes from the windshield's to the back window's end, `v` from the belt to the roof. */
const RIM = 1.44, FRONT: [P2, P2] = [[WIPE, 1.0], [0.3, 1.42]], BACK: [P2, P2] = [[-1.37, 1.085], [-1.07, 1.45]];
const lean = (y: number) => 0.8 - (y - 1) * 0.44, wall = (x: number, y: number, off = 0): P3 => [x, y, lean(y) + off];
const edge = (x: number) => mix(1.424, RIM, step(0.3, 0, x)), roof = (x: number, z: number) => edge(x) + 0.075 * (1 - (z / lean(RIM)) ** 2) ** 0.8 + 0.028 * step(0.12, -0.3, x);
/** The windshield's foot is bowed forward and its top less so. The back window bows a little too. */
const screen = (u: number, v: number, off = 0): P3 => { const z = mix(0.785, 0.605, v) * u, b = 1 - u * u, x = mix(WIPE + 0.17 * b, 0.3 + 0.08 * b, v), y = mix(1.004 + 0.045 * b, 1.41 + 0.075 * b, v); return [x + off * 0.55, y + off * 0.83, z]; }, gate = (u: number, v: number, off = 0): P3 => { const z = mix(0.76, 0.6, v) * u, b = 1 - u * u; return [mix(-1.375 - 0.03 * b, -1.08 - 0.05 * b, v) - off, mix(1.09, 1.44 + 0.07 * b, v), z]; };

function shell(k: Coach) {
  // The skin, in strips from the sill or the wheel arch up. The skirt goes up around the arches in a flare.
  const f = side(F + ARCH), g = side(F - ARCH), b = side(B + ARCH), c = side(B - ARCH), cuts: number[] = []; for (const [p, q, n] of [[0, f, 14], [f, g, 18], [g, b, 18], [b, c, 18], [c, END, 14]] as const) for (let i = 0; i < n; i++) cuts.push(mix(p, q, (p === f || p === b) ? (1 - Math.cos(i / n * Math.PI)) / 2 : i / n)); cuts.push(END);
  const n = cuts.length - 1, s = (i: number) => cuts[n - i], X = (i: number) => spot(s(i), 0.6)[0], low = (i: number) => Math.max(SILL, arches(X(i), ARCH - 1e-6)), line0 = (i: number) => stripe(X(i)), flare = (i: number, y: number) => { const x = X(i), d = Math.min(...[F, B].map(a => Math.hypot(x - a, y - R))); return y > line0(i) + BAND * 1.5 ? 0 : 0.012 + 0.024 * step(ARCH + 0.14, ARCH + 0.105, d); };
  for (const [y0, y1, m, color] of [[low, line0, 8, GREEN], [line0, (i: number) => stripe(X(i), BAND), 1, GOLD]] as const) k.sheet(n, m, (i, j) => { const y = mix(y0(i), y1(i), j / m); return skin(s(i), y, color === GOLD && j ? 0 : flare(i, y)); }, color);
  k.sheet(n, 6, (i, j) => { const y = mix(stripe(X(i), BAND), brim(s(i)), Math.sin(j / 6 * Math.PI / 2)); return skin(s(i), y); }, WHITE);
  // Inside of the wheel arches, and the floor pan.
  for (const a of [F, B]) k.sheet(12, 1, (i, j) => { const w = (i / 12) * Math.PI * 1.06 - 0.09, y = Math.max(SILL - 0.03, R + Math.sin(w) * ARCH), x = a + Math.cos(w) * ARCH; return [x, y, mix(out(y) + 0.029, 0.5, j)]; }, RUBBER);
  for (const [x0, x1, w] of [[F + ARCH, 2.2, 0.62], [F - ARCH, F + ARCH, 0.5], [B + ARCH, F - ARCH, 0.8], [B - ARCH, B + ARCH, 0.5], [-2.42, B - ARCH, 0.7]]) k.body.quad([x0, SILL, -w], [x1, SILL, -w], [x1, SILL, w], [x0, SILL, w], RUBBER); for (const a of [F, B]) for (const e of [1, -1]) { const p: P3[] = [[a - ARCH, SILL, e * 0.5], [a + ARCH, SILL, e * 0.5], [a + ARCH, 0.76, e * 0.5], [a - ARCH, 0.76, e * 0.5]]; k.body.quad(...(e > 0 ? p : [p[1], p[0], p[3], p[2]]) as [P3, P3, P3, P3], RUBBER); }
  // Hood, with a crown, two soft creases.
  const h = side(WIPE), H = 16, hood = (i: number, j: number): P3 => { const q = mix(0, h, i / H), y = brim(q), e = j ? skin(q, y) : skin(q, y - 0.004, 0.002), t = j / 7, u = 1 - t, m = (e[0] - WIPE) / (2.2 - WIPE); return [e[0] + 0.17 * (1 - u * u) * (1 - m), y + 0.05 * (1 - u * u) * step(1.08, 0.7, m) + 0.008 * step(0.42, 0.3, Math.abs(e[2] * u)) * (1 - m), e[2] * u]; };
  k.sheet(H, 7, (i, j) => hood(H - i, j), WHITE);
  // The seam around the hood, and those of the doors.
  const line = (p: (t: number) => P3, up: P3, m: number, w = 0.006) => k.sheet(m, 1, (i, j) => { const q = p(i / m); return [q[0] + up[0] * w * j, q[1] + up[1] * w * j, q[2] + up[2] * w * j]; }, '#0f1413');
  for (const x of [0.86, -0.27, -1.04]) { for (const [a, b, off] of [[x < -1 ? 1 : SILL + 0.07, stripe(x) - 0.002, 0.016], [stripe(x, BAND) + 0.002, belt(x) - 0.012, 0.0065]]) if (b > a) k.sheet(1, 6, (i, j) => skin(side(x) + 0.007 * (1 - i), mix(a, b, j / 6), off), '#0f1413'); }
  k.sheet(H, 1, (i, j) => { const q = hood(i, 0), z = q[2] - 0.045 + 0.007 * j; return [q[0] - (i < 6 ? 0.012 : 0), q[1] + 0.012, Math.max(0, z)]; }, '#0f1413');
}

function front(k: Coach) {
  // Grille and lamps in one band across the nose, above the bumper. The lamps go round the corner, with an amber end.
  const a = nose(0.31), b = nose(0.35), d = side(1.8); k.patch(0, a, 0.706, 0.828, '#111415', 0.012); for (const y of [0.703, 0.735, 0.767, 0.799, 0.822]) k.patch(0, a, y, y + 0.009, '#7d8385', 0.016); for (const z of [0.302]) k.patch(nose(Math.max(0, z - 0.006)), nose(z + 0.009), 0.706, 0.828, '#7d8385', 0.014);
  { /* Taller towards the outside. */ const lens = (p: number, q: number, y0: number, y1: number, off: number, color: string) => k.sheet(8, 2, (i, j) => { const u = mix(q, p, i / 8), t = (u - b) / (d - b), h = 0.118 * (0.98 + 0.42 * t); return skin(u, 0.704 + h * mix(y0, y1, j / 2), off); }, color); lens(b, d, 0, 1, 0.004, '#2c3132'); lens(b + 0.012, d - 0.012, 0.07, 0.93, 0.009, LAMP); lens(b + 0.04, mix(b, d, 0.5), 0.16, 0.84, 0.013, '#d3dada'); lens(mix(b, d, 0.6), d - 0.03, 0.12, 0.62, 0.013, AMBER); }
  // The bumper: a wide dark mouth, and big round fog lamps set deep into its corners.
  k.sheet(10, 3, (i, j) => { const q = mix(nose(0.47), 0, i / 10), z = spot(q, 0.4)[1]; return skin(q, mix(SILL + 0.01, 0.43 - 0.1 * step(0.36, 0.47, z), j / 3), 0.017); }, '#101213'); k.patch(0, nose(0.43), 0.335, 0.35, '#2c3032', 0.026); k.patch(0, side(F + ARCH + 0.02), SILL, SILL + 0.022, TRIM, 0.022);
  for (const s of [1, -1]) { const p = skin(nose(0.62), 0.425, 0.012), o = skin(nose(0.62), 0.425, 0.1), m = new THREE.Matrix4().makeTranslation(p[0], p[1], p[2] * s).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 - s * Math.atan2(o[2] - p[2], o[0] - p[0]))); k.body.add(new THREE.TorusGeometry(0.096, 0.017, 8, 24), m, GREEN); k.body.add(new THREE.CircleGeometry(0.09, 20).translate(0, 0, 0.008), m, '#0c0e0f'); k.body.add(new THREE.SphereGeometry(0.066, 14, 4, 0, Math.PI * 2, 0, 0.9).rotateX(Math.PI / 2).scale(1, 1, 0.5).translate(0, 0, -0.006), m, '#d3dada'); }
  // A groove along the bumper, and wipers.
  k.patch(0, side(F + ARCH + 0.03), 0.53, 0.537, '#0d2a1d', 0.014); for (const [z0, z1] of [[-0.62, -0.02], [-0.02, 0.58]]) { const u = (z: number, v: number) => screen(Math.abs(z) / 0.785, v, 0.02), p = u(z0, 0.02), q = u(z1, 0.09), l = Math.hypot(q[0] - p[0], q[1] - p[1], z1 - z0); k.body.add(new THREE.BoxGeometry(0.02, 0.014, l), new THREE.Matrix4().lookAt(new THREE.Vector3(q[0], q[1], z1), new THREE.Vector3(p[0], p[1], z0), new THREE.Vector3(0, 1, 0)).setPosition((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (z0 + z1) / 2), '#141617'); }
}

function back(k: Coach) {
  // Tall lamps round the corners, a dark handle strip, the empty place for a plate, and the bumper's step.
  const a = tail(0.6), b = side(-2.2); k.patch(b, a, 0.922, 1.09, '#3b1412', 0.006); k.patch(b + 0.012, a - 0.012, 1.026, 1.08, '#c9cdcc', 0.012); k.patch(b + 0.012, a - 0.012, 0.932, 1.018, RED, 0.012);
  k.patch(tail(0.1), END, 1.02, 1.055, TRIM, 0.014); k.patch(tail(0.3), END, 0.69, 0.83, '#0f2e20', 0.018); k.patch(tail(0.3), END, 0.834, 0.85, TRIM, 0.03); k.patch(tail(0.52), END, 0.622, 0.654, TRIM, 0.018); k.patch(side(B - ARCH - 0.04), END, 0.3, 0.33, TRIM, 0.018); k.patch(tail(0.585), tail(0.585) + 0.007, 0.955, 1.09, '#0f1413', 0.004); k.patch(tail(0.585), tail(0.585) + 0.007, 0.7, 0.875, '#0d2a1d', 0.016);
  // An exhaust under it, and mud flaps behind all wheels.
  const t = new THREE.CylinderGeometry(0.028, 0.028, 0.22, 10, 1, true); t.rotateZ(Math.PI / 2); k.body.add(t, new THREE.Matrix4().makeTranslation(-2.44, 0.245, 0.5), '#8d9294'); for (const x of [F, B]) k.box(x - ARCH - 0.012, 0.25, 0.72, 0.012, 0.2, 0.2, '#141617');
}

/** Roof, pillars and panes. Every pillar has an outside in paint or black and an inside in the lining's colour, and it is `T` thick. */
const BED = { x0: -2.36, x1: -1.45, w: 0.69, y: 0.63 }, LINER = '#212425';
function top(k: Coach) {
  const T = 0.04, band = (n: number, p: (t: number, j: number, off: number) => P3, color: string, inner = SHELL) => { k.sheet(n, 1, (i, j) => p(i / n, j, 0), color); k.sheet(n, 1, (i, j) => p(1 - i / n, j, -T), inner); for (const e of [0, 1]) k.sheet(n, 1, (i, j) => { const q = e ? i / n : 1 - i / n; return p(q, e, e ? (j ? -T : 0) : (j ? -T : 0)); }, RUBBER); };
  const sx = (e: [P2, P2], y: number) => mix(e[0][0], e[1][0], (y - e[0][1]) / (e[1][1] - e[0][1])), Y1 = 1.405, foot = (x: number) => belt(x) - 0.004, /** The lower edge of the windows. */ low = (x: number) => belt(Math.max(x, -1.36)) + 0.03;
  // Along the belt, along the roof, and four pillars on each side.
  band(10, (t, j, o) => { const x = mix(-1.38, WIPE + 0.02, t); return j ? wall(x, low(x), o) : [x, foot(Math.max(x, -1.36)), lean(foot(x)) + 0.012 + o]; }, RUBBER); band(10, (t, j, o) => { const y = j ? edge(mix(-1.07, 0.3, t)) + 0.003 : Y1, x = mix(sx(BACK, y), sx(FRONT, y), t); return wall(x, y, o); }, WHITE);
  const post = (x0: (y: number) => number, x1: (y: number) => number, color: string, off = 0) => band(3, (t, j, o) => { const y0 = low(x0(1.06)) - 0.004, y = mix(Y1 + 0.004, y0, t); return wall(j ? x1(y) : x0(y), y, o + off); }, color);
  post(y => sx(FRONT, y) - 0.075, y => sx(FRONT, y) + 0.01, WHITE); post(y => mix(-0.31, -0.33, (y - 1) / 0.4), y => mix(-0.22, -0.25, (y - 1) / 0.4), RUBBER, 0.002); const lash = (y: number) => mix(-1.14, -0.93, (y - 1) / 0.4); post(y => lash(y) - 0.012, y => lash(y) + 0.03, RUBBER, 0.002); post(y => sx(BACK, y) - 0.005, y => lash(y) - 0.012, WHITE);
  // The body's upper edge, from the skin to the foot of the windows. Behind the cab it is the rim of the bed.
  { const s0 = side(WIPE + 0.03), s1 = side(-1.41), lip = (s: number): P3 => { const p = skin(s, brim(s)); return [Math.max(p[0], BED.x0), p[1], Math.min(p[2], BED.w)]; }; k.sheet(12, 1, (i, j) => { const s = mix(s1, s0, i / 12), p = skin(s, brim(s)); return j ? [p[0], p[1], lean(p[1]) + 0.004] : skin(s, brim(s) - 0.004, 0.002); }, WHITE); k.sheet(22, 1, (i, j) => { const s = mix(END, s1, i / 22); const p = lip(s), q = skin(s, brim(s) - 0.012, 0.014); return j ? [p[0], p[1] + 0.012, p[2]] : [q[0], p[1] + 0.012, q[2]]; }, TRIM); /* Black caps along the top of the bed. */ k.sheet(22, 1, (i, j) => { const s = mix(END, s1, i / 22), q = skin(s, brim(s) - 0.012, 0.014); return [q[0], j ? brim(s) + 0.012 : brim(s) - 0.03, q[2]]; }, TRIM);
    // The bed: a black liner with ribs along its floor, the housings of the wheels, and the back wall of the cab.
    const { x0, x1, w, y } = BED; k.sheet(22, 1, (i, j) => { const p = lip(mix(s1, END, i / 22)); return [p[0], j ? p[1] + 0.012 : y, p[2]]; }, LINER); k.box((x0 + x1) / 2, y - 0.01, 0, x1 - x0, 0.02, 2 * w, LINER, 0, false); for (let i = -3; i <= 3; i++) k.box((x0 + x1) / 2, y + 0.006, i * 0.13, x1 - x0 - 0.06, 0.012, 0.05, '#2f3335', 0, false); k.slab([[x1, y], [x1, 0.79], [B - ARCH + 0.03, 0.79], [B - ARCH - 0.05, 0.72], [B - ARCH - 0.05, y]], w - 0.48, (w + 0.48) / 2, LINER, true, 0.02); k.box(x1 + 0.045, 0.93, 0, 0.09, 0.33, 1.5, LINER, 0, false); k.box(x1 + 0.045, 0.69, 0, 0.09, 0.16, 0.97, LINER, 0, false); }
  // The bar behind the cab: on each side a bright tube from the roof down to the bed's cap, a black one inside it along the window, and a foot. A red lamp sits at the end of the roof.
  for (const e of [1, -1]) { const tube = (p: P3[], r: number, c: string) => k.body.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(([x, y, z]) => new THREE.Vector3(x, y, z * e))), 14, r, 8), new THREE.Matrix4(), c); tube([[-1.0, 1.482, 0.6], [-1.17, 1.452, 0.612], [-1.46, 1.275, 0.68], [-1.68, 1.16, 0.73], [-1.72, 1.125, 0.742]], 0.029, '#b4b8b9'); tube([[-1.09, 1.42, 0.612], [-1.2, 1.36, 0.64], [-1.4, 1.17, 0.715], [-1.5, 1.155, 0.728], [-1.7, 1.15, 0.733]], 0.02, TRIM); }
  k.slab([[-1.82, 1.13], [-1.62, 1.13], [-1.65, 1.168], [-1.77, 1.168]], 0.085, 0.742, TRIM, true, 0.012); k.box(-1.118, 1.532, 0, 0.05, 0.034, 0.3, TRIM, 0.12, false); k.box(-1.142, 1.529, 0, 0.012, 0.022, 0.25, RED, 0.12, false);
  // Roof, its lining, and the frames of the windshield and the back window.
  const N = 14, M = 6, ends = (z: number): P2 => { const b = 1 - (z / 0.61) ** 2; return [-1.075 - 0.055 * b, 0.3 + 0.08 * b]; }, Z = lean(RIM) + 0.004; k.sheet(N, M, (i, j) => { const z = Z * (1 - j / M), [a, b] = ends(z), x = mix(a, b, i / N); return [x, roof(x, Math.min(z, Z - 0.004)), z]; }, WHITE); k.sheet(N, 3, (i, j) => { const z = (Z - 0.03) * (1 - j / 3), [a, b] = ends(z), x = mix(b, a, i / N); return [x, roof(x, z) - 0.035, z]; }, '#a7a398');
  const rim = (p: typeof screen, u0: number, u1: number, v0: number, v1: number, color: string, flip: boolean, n = 6) => { k.sheet(n, 1, (i, j) => p(mix(u0, u1, flip ? 1 - i / n : i / n), mix(v0, v1, j), 0.004), color); k.sheet(n, 1, (i, j) => p(mix(u0, u1, flip ? i / n : 1 - i / n), mix(v0, v1, j), -0.03), SHELL); }; rim(screen, 0, 1.02, 0.93, 1.01, WHITE, true); rim(screen, 0.955, 1.02, 0, 0.94, WHITE, true, 1); rim(screen, 0, 1.02, -0.03, 0.05, RUBBER, true); rim(gate, 0, 1.03, 0.9, 1.02, WHITE, false); rim(gate, 0.9, 1.03, 0, 0.91, WHITE, false, 1); rim(gate, 0, 1.03, -0.02, 0.06, WHITE, false);
  // Panes.
  k.pane(5, 3, (i, j) => screen(1 - i / 5, j / 3, -0.012), '#24332f', 0.16); k.pane(5, 1, (i, j) => gate(i / 5, j, -0.012), '#141e1f', 0.3); const pane = (a: (y: number) => number, b: (y: number) => number, solid: number) => k.pane(1, 1, (i, j) => { const f = i ? b : a, y = j ? Y1 + 0.01 : low(f(1.05)) - 0.01; return wall(f(y), y, -0.016); }, '#141e1f', solid); pane(y => mix(-0.26, -0.29, (y - 1) / 0.4), y => sx(FRONT, y) - 0.04, 0.24); pane(lash, () => -0.27, 0.3);
  // Rails with thick feet, mirrors, door handles, and a raised panel along the doors.
  const rail: P2[] = [[0.16, 0.0], [-0.02, 0.06], [-0.45, 0.075], [-0.85, 0.065], [-1.02, 0.0]]; for (let i = 1; i < rail.length; i++) { const [a, b] = [rail[i - 1], rail[i]], y0 = roof(a[0], 0.5) + a[1], y1 = roof(b[0], 0.5) + b[1], l = Math.hypot(a[0] - b[0], y0 - y1); k.box((a[0] + b[0]) / 2, (y0 + y1) / 2, 0.515, l + 0.02, 0.032, 0.045, RUBBER, Math.atan2(y0 - y1, a[0] - b[0])); } for (const x of [-0.18, -0.72]) k.box(x, roof(x, 0) + 0.045, 0, 0.05, 0.025, 1.03, RUBBER, 0, false);
  k.slab(pad(0.66, 1.1, 0.13, 0.15, 0, 0.045), 0.2, 0.975, WHITE, true, 0.035); k.box(0.69, 1.055, 0.845, 0.07, 0.05, 0.13, RUBBER); k.box(0.592, 1.1, 0.975, 0.006, 0.11, 0.155, '#9fb0b8'); k.box(0.74, 1.085, 0.775, 0.16, 0.13, 0.02, RUBBER, -0.4);
  for (const x of [-0.17, -0.94]) { k.patch(side(x + 0.075), side(x - 0.075), belt(x) - 0.115, belt(x) - 0.06, '#8d8c86', 0.007); k.patch(side(x + 0.06), side(x - 0.065), belt(x) - 0.095, belt(x) - 0.07, WHITE, 0.022); } for (const [p, q] of [[0.78, -0.2], [-0.34, -0.72]]) { k.patch(side(p), side(q), 0.5, 0.56, GREEN, 0.026); k.patch(side(p), side(q), 0.488, 0.5, '#0d2a1d', 0.017); } k.patch(side(F - ARCH - 0.02), side(B + ARCH + 0.02), 0.345, 0.351, '#0d2a1d', 0.017); k.patch(side(F - ARCH - 0.16), side(B + ARCH + 0.16), SILL + 0.002, 0.335, GREEN, 0.034);
}

/** What the driver sits in: floor, doors, dashboard, two front seats and a bench. */
const EYE = new THREE.Vector3(-0.03, 1.21, -0.37), WHEEL = new THREE.Vector3(0.46, 0.9, -0.37), CLOCKS = 0.665;
function cabin(k: Coach) {
  const W = 0.735, line = (x0: number, x1: number, y0: number, y1: number, color: string, off = 0) => k.sheet(1, 1, (i, j) => [mix(x1, x0, i), mix(y0, y1, j), W - off], color).toString(); k.box(0.1, 0.345, 0, 1.78, 0.02, 1.52, '#3a3935', 0, false); k.box(-1.06, 0.345, 0, 0.54, 0.02, 0.97, '#3a3935', 0, false); /* The housings of the back wheels, beside the bench. */ k.box(-1.07, 0.765, 0.62, 0.52, 0.02, 0.23, SHELL); k.box(-1.07, 0.55, 0.49, 0.52, 0.42, 0.012, SHELL);
  // Doors: a dark upper edge, cloth, an armrest and a speaker. Behind the bench is the wall to the bed.
  for (const [a, b] of [[-1.02, 0.95], [-1.32, -1.02]]) k.sheet(1, 1, (i, j) => { const x = i ? a : b; return [x, j ? belt(x) + 0.004 : 0.34, W]; }, SHELL); k.box(-0.2, belt(-0.2) - 0.012, W + 0.02, 2.24, 0.04, 0.08, DASH, -CLIMB); for (const [x, l] of [[0.22, 0.72], [-0.68, 0.5]]) { line(x - l / 2 - 0.06, x + l / 2 + 0.06, 0.66, 0.9, CLOTH, 0.006); k.slab(pad(x, 0.7, l, 0.06, 0, 0.025), 0.07, W - 0.03, DASH, true, 0.02); k.box(x + l / 2 - 0.08, 0.86, W - 0.012, 0.1, 0.025, 0.02, '#1b1d1e'); } k.box(-1.33, 0.93, 0, 0.03, 0.33, 1.46, SHELL, 0, false); k.box(-1.33, 0.56, 0, 0.03, 0.42, 0.97, SHELL, 0, false); k.box(1.08, 0.66, 0, 0.03, 0.64, 1.5, '#1f2123', 0, false); k.box(0.985, 0.5, W + 0.005, 0.2, 0.34, 0.02, '#26282a');
  // Dashboard: a soft top up to the windshield, a hood over the clocks, vents, radio and the heater's knobs.
  k.slab([[1.13, 0.98], [0.72, 0.975], [0.65, 0.93], [0.68, 0.76], [0.74, 0.62], [0.98, 0.5], [1.13, 0.5]], 1.46, 0, DASH, false, 0.03); k.sheet(8, 2, (i, j) => { const u = 1 - i / 8, p = screen(u, 0.012, -0.02); return [mix(0.88, p[0], 1 - j / 2), mix(0.977, p[1] + 0.012, 1 - j / 2), p[2] * 0.97]; }, '#2a2c2f');
  k.slab([[0.93, 0.965], [0.68, 1.005], [0.615, 1.0], [0.63, 0.985], [0.7, 0.96]], 0.42, WHEEL.z, DASH, false, 0.012); const face = (y: number, z: number, h: number, w: number, color: string, d = 0.012) => k.box(mix(0.655, 0.685, (0.93 - y) / 0.17) - d / 2, y, z, d, h, w, color, 0.17, false); face(0.905, WHEEL.z, 0.125, 0.36, '#0d0f10');
  for (const [z, r] of [[-0.085, 0.05], [0.05, 0.05], [0.14, 0.03], [-0.16, 0.026]]) { const m = new THREE.Matrix4().makeTranslation(CLOCKS - 0.024, 0.905, WHEEL.z + z).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)); k.body.add(new THREE.RingGeometry(r * 0.9, r, 20), m, '#d8dcd8'); for (let i = 0; i < 7; i++) { const a = (-40 + i * 260 / 6) * Math.PI / 180; k.body.add(new THREE.PlaneGeometry(r * 0.22, r * 0.05).translate(r * 0.76, 0, 0).rotateZ(a), m, '#d8dcd8'); } k.body.add(new THREE.PlaneGeometry(r * 0.8, r * 0.07).translate(r * 0.36, 0, 0.001).rotateZ(215 * Math.PI / 180), m, '#e2632c'); }
  for (const z of [-0.66, 0.66, -0.07, 0.07]) { face(0.9, z, 0.06, 0.11, '#0f1112', 0.016); for (const y of [0.885, 0.9, 0.915]) face(y, z, 0.004, 0.1, '#55595b', 0.024); } face(0.815, 0, 0.055, 0.2, '#14171a', 0.016); face(0.82, 0, 0.018, 0.1, '#5d8f6a', 0.02); for (const z of [-0.07, 0, 0.07]) { const m = new THREE.Matrix4().makeTranslation(0.69, 0.725, z).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)); k.body.add(new THREE.CylinderGeometry(0.02, 0.022, 0.03, 12), m, '#1a1c1d'); } face(0.78, 0.4, 0.004, 0.38, '#17191a', 0.014);
  // Console with the gear lever and the hand brake, and three pedals.
  k.slab([[0.8, 0.36], [0.8, 0.62], [0.62, 0.62], [0.42, 0.53], [-0.32, 0.51], [-0.36, 0.36]], 0.2, 0, DASH, false, 0.02); k.box(0.3, 0.6, 0, 0.02, 0.16, 0.02, '#9aa0a2', 0.15, false); k.box(0.285, 0.685, 0, 0.05, 0.055, 0.045, '#1a1c1d', 0.15, false); k.box(-0.05, 0.57, 0.03, 0.26, 0.03, 0.03, '#1a1c1d', 0.18, false); for (const z of [-0.5, -0.38, -0.26]) k.box(0.86, 0.46, z, 0.02, 0.09, 0.06, '#1a1c1d', 0.5, false);
  // Seats: cushion, back and headrest, cut from the side like those of the other vehicles.
  for (const z of [0.37]) { k.slab(pad(-0.12, 0.53, 0.52, 0.16, 0.1, 0.06), 0.5, z, CLOTH, true, 0.05); k.slab(pad(-0.435, 0.83, 0.15, 0.62, 0.24, 0.06), 0.48, z, CLOTH, true, 0.05); k.slab(pad(-0.55, 1.2, 0.09, 0.17, 0.2, 0.035), 0.26, z, CLOTH, true, 0.03); k.box(-0.52, 1.1, z, 0.02, 0.12, 0.13, '#6b6e6f', 0.24); }
  k.slab(pad(-0.88, 0.6, 0.46, 0.16, 0.1, 0.06), 0.96, 0, CLOTH, false, 0.05); k.slab(pad(-1.14, 0.93, 0.13, 0.36, 0.2, 0.05), 1.32, 0, CLOTH, false, 0.05); for (const z of [0.38]) k.slab(pad(-1.21, 1.14, 0.07, 0.12, 0.2, 0.03), 0.24, z, CLOTH, true, 0.025);
  // Mirror, sun visors and belts.
  k.box(0.36, 1.375, 0, 0.03, 0.065, 0.23, '#17191a', -0.2, false); k.box(0.345, 1.375, 0, 0.004, 0.05, 0.21, '#93a3ab', -0.2, false); k.box(0.39, 1.43, 0, 0.02, 0.08, 0.02, '#17191a', 0.5, false); k.box(0.2, 1.425, 0.32, 0.17, 0.016, 0.4, '#a7a398', -0.12); k.box(-0.31, 0.95, 0.7, 0.035, 0.72, 0.008, '#26282a', 0, true);
}

/** The jet center's J on both front doors, made for each side so that it reads the right way round. */
const BADGE = { x: 0.3, y: 0.843, r: 0.135 }; let art: THREE.MeshStandardMaterial | null = null;
function badges() {
  if (!art) { art = new THREE.MeshStandardMaterial({ roughness: 0.4 }); art.userData.finish = 'paint'; finish(art); /* Tests of the driving have no page to draw on. */ if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = c.height = 256; drawEmblem(c.getContext('2d')!, 128, 128, 127); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; art.map = t; } }
  // A grid that stands on its corner like the diamond itself, so nothing around it has to be see-through. It follows the curve of the door.
  const n = 6, pos: number[] = [], uv: number[] = [], idx: number[] = []; for (const e of [1, -1]) { const o = pos.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = (i - j) / n, v = (i + j) / n - 1, [x, y, z] = skin(side(BADGE.x + u * e * BADGE.r), BADGE.y + v * BADGE.r, 0.007); pos.push(x, y, z * e); uv.push(0.5 + u * 0.49, 0.5 + v * 0.49); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = o + j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.translate(SHIFT, 0, 0); const m = new THREE.Mesh(g, art); m.name = 'wagon badges'; m.receiveShadow = true; return m;
}

/** A tyre with a five-spoke alloy, turned about z. Seen from +z. */
function wheel() {
  const s = new Soup(), I = new THREE.Matrix4(), w = 0.215, prof: P2[] = [[0.2, -w / 2 + 0.02], [0.24, -w / 2], [0.315, -w / 2 + 0.012], [R, -w / 2 + 0.045], [R, w / 2 - 0.045], [0.315, w / 2 - 0.012], [0.24, w / 2], [0.205, w / 2 - 0.018]], lathe = (p: P2[], n = 28) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), n).rotateX(Math.PI / 2);
  s.add(lathe(prof), I, '#1a1b1c'); s.add(lathe([[0.17, 0.0], [0.188, 0.07], [0.208, 0.088], [0.212, 0.082]]), I, ALLOY); s.add(new THREE.CircleGeometry(0.19, 24).translate(0, 0, 0.012), I, '#232627'); s.add(new THREE.CircleGeometry(0.21, 20).rotateY(Math.PI), new THREE.Matrix4().makeTranslation(0, 0, -0.07), '#151718');
  // Broad spokes that widen towards the rim, each with a groove, so that five rounded holes are left between them.
  const blade = new THREE.Shape(); blade.moveTo(0.05, -0.04); blade.quadraticCurveTo(0.12, -0.03, 0.192, -0.056); blade.lineTo(0.192, 0.056); blade.quadraticCurveTo(0.12, 0.03, 0.05, 0.04); const g = new THREE.ExtrudeGeometry(blade, { depth: 0.03, bevelEnabled: false, curveSegments: 5 }).translate(0, 0, 0.045); const groove = new THREE.PlaneGeometry(0.1, 0.017).translate(0.135, 0, 0.0815); for (let i = 0; i < 5; i++) { const m = new THREE.Matrix4().makeRotationZ(i * Math.PI * 0.4 + Math.PI / 2); s.add(g, m, ALLOY); s.add(groove, m, '#4a4f52'); }
  s.add(lathe([[0.066, 0.045], [0.066, 0.08], [0.034, 0.088], [0.0001, 0.09]], 18), I, ALLOY); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; s.add(new THREE.CircleGeometry(0.0095, 8), new THREE.Matrix4().makeTranslation(Math.cos(a) * 0.05, Math.sin(a) * 0.05, 0.0868), '#3a3e40'); } s.add(new THREE.CircleGeometry(0.021, 12), new THREE.Matrix4().makeTranslation(0, 0, 0.0912), '#8f9496'); return s.geometry();
}
function helmGeometry() {
  const s = new Soup(), I = new THREE.Matrix4(); s.add(new THREE.TorusGeometry(0.185, 0.0155, 8, 32), I, '#1c1e20'); s.add(new THREE.CylinderGeometry(0.07, 0.078, 0.04, 20).rotateX(Math.PI / 2).scale(1.15, 1, 1), I, '#26292b'); for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42]) s.add(new THREE.BoxGeometry(0.115, 0.032, 0.016).translate(0.128, 0, -0.004), new THREE.Matrix4().makeRotationZ(a), '#26292b'); s.add(new THREE.CylinderGeometry(0.03, 0.034, 0.24, 12).rotateX(Math.PI / 2).translate(0, 0, -0.14), I, '#1c1e20'); return s.geometry();
}

export interface Wagon {
  /** Nose along +x, the driver's side at -z, the ground at y = 0, x = 0 in the middle of its length. */ root: THREE.Group;
  /** Front right, front left, rear right, rear left. Turn `m` about y to steer, and its first child about z to roll: forward is negative. */ wheels: { m: THREE.Group; r: number; front: boolean }[];
  /** The steering wheel. A positive turn about its own z axis, which points at the driver, is to the left. */ helm: THREE.Object3D; /** The driver's eyes. */ eye: THREE.Vector3;
}
/** Five draws for body, badges, panes, shade and steering wheel, and one for each wheel. */
const MADE = { [WHITE]: 'paint', [GREEN]: 'paint', [GOLD]: 'paint', '#0d2a1d': 'paint', '#0f2e20': 'paint', '#0f1413': 'rubber', [RUBBER]: 'rubber', '#1a1b1c': 'rubber', '#151718': 'rubber', '#141617': 'rubber', [LAMP]: 'glass', '#d3dada': 'glass', '#c9cdcc': 'glass', '#d8dcd8': 'glass', '#9fb0b8': 'metal', [AMBER]: 'glass', [RED]: 'glass', '#3b1412': 'glass', [ALLOY]: 'paint', '#8f9496': 'metal', '#8d9294': 'metal', '#7d8385': 'metal' } as const;
/** Snow lies only on the one that is parked, so the two do not share a material. */ const PARKED = {}, DRIVEN = {};
export function wagon(driven = false): Wagon {
  const root = new THREE.Group(), k = new Coach(), paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }), solid = (g: THREE.BufferGeometry, name: string) => { const m = new THREE.Mesh(g, paint); m.name = name; m.castShadow = m.receiveShadow = true; return tinted(m, MADE, driven ? DRIVEN : PARKED); }; root.name = 'wagon';
  shell(k); front(k); back(k); top(k); cabin(k); root.add(solid(k.body.geometry().translate(SHIFT, 0, 0), 'wagon body'), badges()); const panes = clearMesh([[k.glass, k.tint]]); panes.geometry.translate(SHIFT, 0, 0); panes.name = 'wagon glass'; (panes.material as THREE.Material).dispose(); { const m = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.userData.finish = 'glass'; panes.material = finish(m) as THREE.MeshLambertMaterial; } root.add(panes);
  const dark = new Soup(), alpha: number[] = []; underShade(dark, alpha, WAGON.l - 0.2, WAGON.w - 0.2, undefined, 0.55); const shade = clearMesh([[dark, alpha]]); shade.name = 'wagon shade'; root.add(shade);
  const tyre = wheel(), wheels = [F, B].flatMap(x => [1, -1].map(e => { const m = new THREE.Group(), roll = new THREE.Group(), t = solid(tyre, 'wagon wheel'); if (e < 0) t.rotation.y = Math.PI; roll.add(t); m.add(roll); m.position.set(x + SHIFT, R, e * 0.755); root.add(m); return { m, r: R, front: x === F }; }));
  const column = new THREE.Group(), c = Math.cos(0.42), s = Math.sin(0.42); column.matrixAutoUpdate = false; column.matrix.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(s, c, 0), new THREE.Vector3(-c, s, 0)).setPosition(WHEEL.x + SHIFT, WHEEL.y, WHEEL.z); const helm = solid(helmGeometry(), 'wagon helm'); column.add(helm); root.add(column);
  return { root, wheels, helm, eye: EYE.clone().setX(EYE.x + SHIFT) };
}
/** Puts it on all four wheels, also where the ground slopes. */
export function standWagon(root: THREE.Object3D, ground: (x: number, z: number) => number, x: number = WAGON.x, z: number = WAGON.z, yaw: number = WAGON.yaw) {
  const [f, r] = WAGON.axles, t = 0.75, c = Math.cos(yaw), s = Math.sin(yaw), y = (i: number, j: number) => ground(x + i * c + j * s, z - i * s + j * c), a = y(f, 0), b = y(r, 0), u = new THREE.Vector3(c * (f - r), a - b, -s * (f - r)).normalize(), w = new THREE.Vector3(s * 2 * t, y(0, t) - y(0, -t), c * 2 * t), up = w.cross(u).normalize();
  root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(u, up, u.clone().cross(up))); root.position.set(x, mix(b, a, -r / (f - r)), z);
}
