import { linear, type Build, type Mat, type V3 } from './build.ts';

/**
 * Toy airplanes for the cabinet in the lobby. Every one is made up: no maker, no airline and no real type. They are built a unit long with the nose
 * along x, y up and the middle at the origin, and `toy` makes them small, tilts them and puts them on a stand or on their wheels.
 */
const BLACK = '#1a1b1d', GLASS = '#26343d', STEEL = '#c3c8ca', CREAM = '#ece6d4', RED = '#b5332a', YELLOW = '#dba526', NAVY = '#24406b', GREEN = '#2f5f46', SKY = '#5b93b8', ORANGE = '#d2691e', PINE = '#c39a62', OAK = '#8d5a30';
type Row = [x: number, half: number, wide: number, y?: number];
const loop = (n: number, f: (c: number, s: number) => V3): V3[] => Array.from({ length: n + 1 }, (_, j) => { const a = (j % n) / n * Math.PI * 2; return f(Math.cos(a), Math.sin(a)); });
/** A body from the tail to the nose: half its height and width at each x. The colour can change along it. */
function hull(b: Build, rows: Row[], colour: string | ((i: number) => string), z = 0, m: Mat = 'plain', n = 10) { b.skin(m, rows.map(([x, h, w, y = 0]) => loop(n, (c, s): V3 => [x, y + h * c, z + w * s])), i => linear(typeof colour === 'string' ? colour : colour(i)), (i, j) => [rows[i][0], j * 0.03]); }
/** A wing from tip to tip: `x` is its middle at the root, `back` how far the tips sit behind it and `up` how far above. */
function wing(b: Build, x: number, y: number, half: number, root: number, tip: number, colour: string, back = 0, up = 0, tips = colour, m: Mat = 'plain') {
  const at = (k: number, t: number, w: number): V3[] => loop(8, (c, s): V3 => [x - back * Math.abs(k) + c * w / 2, y + up * Math.abs(k) + s * t, k * half]); const s = [-1, -0.985, -0.8, 0, 0.8, 0.985, 1], w = (k: number) => root + (tip - root) * Math.abs(k), T = 0.05;
  b.skin(m, s.map((k, i) => at(k, i % 6 ? w(k) * T : 0.0005, i % 6 ? w(k) : w(k) * 0.7)), i => linear(Math.abs(i - 3) > 1 ? tips : colour), (i, j) => [j * 0.02, s[i] * half]);
}
/** A fin that stands up from y. */
function fin(b: Build, x: number, y: number, h: number, root: number, tip: number, back: number, colour: string, z = 0, m: Mat = 'plain') { b.skin(m, [0, 0.55, 0.97, 1].map((k, i) => { const w = (root + (tip - root) * k) * (i > 2 ? 0.7 : 1), t = i > 2 ? 0.0005 : 0.009; return loop(8, (c, s): V3 => [x - back * k + s * w / 2, y + h * k, z + c * t]); }), () => linear(colour), (i, j) => [j * 0.02, i * 0.05]); }
/** Two blades and a spinner. */
function prop(b: Build, x: number, r: number, y = 0, z = 0, colour = BLACK, turn = 0.5) { for (const s of [0, Math.PI]) { const c = Math.cos(turn + s), q = Math.sin(turn + s); b.rod('plain', [x, y, z], [x + 0.004, y + c * r, z + q * r], 0.012, 0.007, colour, 5); } b.turned('plain', [x - 0.012, y, z], [1, 0, 0], [[0.026, 0], [0.02, 0.022], [0.0001, 0.04]], STEEL, 8); }
/** Two wheels on legs, and a small one under the tail or the nose. */
function wheels(b: Build, x: number, y: number, track: number, r: number, third: number, colour = BLACK) { for (const z of [-track, track]) { b.rod('plain', [x, y, z * 0.35], [x, y - 0.1, z], 0.008, 0.007, STEEL, 5, false); b.turned('plain', [x, y - 0.1, z - 0.014], [0, 0, 1], [[0.0001, 0], [r, 0.002], [r, 0.026], [0.0001, 0.028]], colour, 10); } const q = r * 0.6; b.rod('plain', [third, y + 0.02, 0], [third, y - 0.1 + r * 0.4, 0], 0.007, 0.006, STEEL, 5, false); b.turned('plain', [third, y - 0.1 - r + q, -0.01], [0, 0, 1], [[0.0001, 0], [q, 0.002], [q, 0.018], [0.0001, 0.02]], colour, 8); }

/** Wings one above the other, wires and a round nose. */
function biplane(b: Build, body: string, wings: string, decks = 2) {
  hull(b, [[-0.5, 0.002, 0.002, 0.02], [-0.46, 0.025, 0.018, 0.02], [-0.1, 0.075, 0.06], [0.2, 0.085, 0.075], [0.36, 0.088, 0.085], [0.42, 0.07, 0.07], [0.425, 0.0005, 0.0005]], i => (i > 3 ? STEEL : body)); hull(b, [[-0.1, 0.002, 0.002, 0.07], [-0.07, 0.03, 0.035, 0.07], [0.02, 0.035, 0.04, 0.07], [0.05, 0.002, 0.002, 0.07]], BLACK, 0, 'plain', 8);
  const y = decks > 2 ? [-0.07, 0.07, 0.21] : [-0.07, 0.19]; for (const [i, h] of y.entries()) wing(b, 0.17 + i * 0.03, h, 0.46 - (decks > 2 ? (y.length - 1 - i) * 0.03 : 0), 0.17, 0.16, wings); for (const z of [-0.33, 0.33]) for (const e of [-0.05, 0.05]) b.rod('plain', [0.17 + e, -0.07, z], [0.2 + e, y[y.length - 1], z], 0.006, 0.006, CREAM, 4, false); for (const z of [-0.06, 0.06]) b.rod('plain', [0.2, 0.05, z * 0.8], [0.21, y[y.length - 1], z], 0.006, 0.006, CREAM, 4, false);
  wing(b, -0.41, 0.03, 0.17, 0.12, 0.08, wings); fin(b, -0.42, 0.02, 0.14, 0.15, 0.08, 0.03, body); prop(b, 0.43, 0.15); wheels(b, 0.22, -0.06, 0.1, 0.045, -0.44); return 0.205;
}
/** One engine in the nose, the wing on top or below, on wheels or on floats. */
function single(b: Build, body: string, wings: string, trim: string, high: boolean, floats = false) {
  hull(b, [[-0.5, 0.002, 0.002, 0.025], [-0.46, 0.022, 0.014, 0.025], [-0.12, 0.062, 0.05, 0.01], [0.1, 0.08, 0.066], [0.3, 0.07, 0.062, -0.005], [0.4, 0.055, 0.052, -0.01], [0.41, 0.0005, 0.0005, -0.01]], i => (i < 2 || i > 4 ? trim : body)); hull(b, [[-0.16, 0.002, 0.03, 0.05], [-0.08, 0.05, 0.05, 0.05], [0.1, 0.06, 0.052, 0.05], [0.21, 0.002, 0.04, 0.05]], GLASS, 0, 'plain', 10);
  wing(b, 0.08, high ? 0.115 : -0.045, 0.52, 0.18, high ? 0.16 : 0.1, wings, high ? 0 : 0.02, high ? 0.01 : 0.05, trim); if (high) for (const z of [-1, 1]) b.rod('plain', [0.08, -0.05, z * 0.055], [0.08, 0.108, z * 0.27], 0.007, 0.007, wings, 5, false); wing(b, -0.42, 0.035, 0.18, 0.12, 0.08, wings, 0.02); fin(b, -0.42, 0.03, 0.15, 0.16, 0.08, 0.06, trim); prop(b, 0.415, 0.14, -0.01, 0, BLACK, 0.9);
  if (!floats) { wheels(b, high ? 0.17 : 0.12, -0.05, 0.12, 0.04, -0.45); return 0.19; }
  for (const z of [-0.13, 0.13]) { hull(b, [[-0.3, 0.004, 0.01, -0.165], [-0.24, 0.02, 0.028, -0.175], [0.05, 0.036, 0.036, -0.185], [0.3, 0.032, 0.03, -0.175], [0.38, 0.004, 0.008, -0.16]], trim, z, 'plain', 8); for (const x of [-0.06, 0.2]) b.rod('plain', [x, -0.05, z * 0.35], [x, -0.16, z], 0.007, 0.007, STEEL, 5, false); } return 0.222;
}
/** Propellers on both wings. */
function twin(b: Build, body: string, trim: string) {
  hull(b, [[-0.5, 0.002, 0.002, 0.03], [-0.45, 0.022, 0.016, 0.028], [-0.12, 0.062, 0.055, 0.005], [0.14, 0.07, 0.064], [0.34, 0.05, 0.048, -0.012], [0.45, 0.022, 0.022, -0.02], [0.475, 0.001, 0.001, -0.022]], i => (i > 4 ? trim : body)); hull(b, [[-0.02, 0.002, 0.03, 0.045], [0.06, 0.035, 0.046, 0.045], [0.2, 0.032, 0.042, 0.035], [0.29, 0.002, 0.03, 0.03]], GLASS);
  for (const z of [-0.0575, 0.0575]) b.box('plain', -0.3, 0.004, Math.min(z, z * 1.12), 0.05, 0.02, Math.max(z, z * 1.12), trim, '', 1); wing(b, 0.05, -0.035, 0.56, 0.17, 0.09, body, 0.02, 0.05, trim); wing(b, -0.42, 0.04, 0.2, 0.12, 0.07, body, 0.03); fin(b, -0.4, 0.03, 0.17, 0.17, 0.09, 0.08, trim);
  for (const z of [-0.2, 0.2]) { hull(b, [[-0.08, 0.002, 0.002, -0.015], [0.02, 0.036, 0.034, -0.015], [0.2, 0.036, 0.034, -0.015], [0.225, 0.0005, 0.0005, -0.015]], trim, z, 'plain', 8); prop(b, 0.23, 0.11, -0.015, z, BLACK, z * 3); } wheels(b, 0.04, -0.045, 0.19, 0.034, 0.36); return 0.179;
}
/** A passenger jet with `n` engines. */
function airliner(b: Build, trim: string, n = 2, body = '#eeefec') {
  hull(b, [[-0.5, 0.006, 0.006, 0.03], [-0.42, 0.025, 0.024, 0.022], [-0.26, 0.052, 0.052, 0.003], [-0.18, 0.055, 0.055], [0.38, 0.055, 0.055], [0.45, 0.042, 0.042, -0.006], [0.485, 0.022, 0.022, -0.014], [0.5, 0.001, 0.001, -0.018]], i => (i < 2 ? trim : body), 0, 'plain', 14); for (const s of [-1, 1]) { b.box('plain', -0.26, 0.008, s > 0 ? 0.05 : -0.0562, 0.4, 0.016, s > 0 ? 0.0562 : -0.05, GLASS, 'xX', 1); b.box('plain', -0.26, -0.012, s > 0 ? 0.05 : -0.0558, 0.41, 0.001, s > 0 ? 0.0558 : -0.05, trim, 'xX', 1); } hull(b, [[0.41, 0.002, 0.02, 0.034], [0.438, 0.014, 0.034, 0.028], [0.468, 0.002, 0.022, 0.016]], GLASS, 0, 'plain', 8);
  wing(b, 0.06, -0.035, 0.5, 0.2, 0.06, '#c9cdcf', 0.22, 0.05); wing(b, -0.41, 0.03, 0.19, 0.11, 0.05, '#c9cdcf', 0.09, 0.02); fin(b, -0.4, 0.03, 0.2, 0.17, 0.08, 0.12, trim);
  for (const s of [-1, 1]) for (const q of n > 2 ? [0.17, 0.31] : [0.19]) { const x = 0.11 - q * 0.44; hull(b, [[x - 0.07, 0.012, 0.012, -0.065], [x, 0.027, 0.027, -0.065], [x + 0.08, 0.027, 0.027, -0.065], [x + 0.082, 0.021, 0.021, -0.065], [x + 0.06, 0.0005, 0.0005, -0.065]], i => (i > 2 ? BLACK : trim), s * q, 'plain', 10); } return 0;
}
/** A pointed jet with a delta wing. */
function dart(b: Build, body: string, trim: string) {
  hull(b, [[-0.46, 0.001, 0.001], [-0.42, 0.034, 0.036], [-0.47, 0.04, 0.042], [-0.1, 0.055, 0.062], [0.15, 0.048, 0.046], [0.36, 0.024, 0.022, -0.006], [0.5, 0.001, 0.001, -0.012]], i => (i < 2 ? BLACK : i > 4 ? trim : body)); hull(b, [[0.02, 0.002, 0.012, 0.045], [0.1, 0.032, 0.026, 0.045], [0.19, 0.026, 0.024, 0.036], [0.28, 0.002, 0.012, 0.022]], GLASS, 0, 'plain', 8);
  wing(b, -0.13, -0.01, 0.36, 0.5, 0.09, body, 0.2, 0, trim); fin(b, -0.33, 0.035, 0.18, 0.22, 0.09, 0.12, trim); wing(b, 0.2, 0.0, 0.13, 0.11, 0.04, body, 0.05); return 0;
}
/** Long thin wings and no engine. */
function glider(b: Build, trim: string) { hull(b, [[-0.42, 0.002, 0.002, 0.02], [-0.38, 0.014, 0.012, 0.02], [-0.02, 0.02, 0.018, 0.015], [0.12, 0.048, 0.038], [0.3, 0.044, 0.036, -0.006], [0.4, 0.001, 0.001, -0.014]], CREAM); hull(b, [[0.1, 0.002, 0.014, 0.034], [0.18, 0.024, 0.028, 0.03], [0.28, 0.02, 0.024, 0.018], [0.36, 0.002, 0.012, 0.004]], GLASS, 0, 'plain', 8); wing(b, 0.1, 0.035, 0.78, 0.1, 0.045, CREAM, 0, 0.06, trim); fin(b, -0.37, 0.02, 0.15, 0.11, 0.07, 0.03, trim); wing(b, -0.4, 0.17, 0.14, 0.07, 0.045, CREAM); return 0; }
/** A child's plane of plain wood, thick everywhere. */
function wooden(b: Build, wings: string) { hull(b, [[-0.5, 0.0005, 0.0005, 0.01], [-0.499, 0.035, 0.035, 0.01], [-0.1, 0.09, 0.08], [0.34, 0.1, 0.09], [0.4, 0.075, 0.07], [0.402, 0.0005, 0.0005]], PINE, 0, 'wood', 12); b.box('wood', 0.03, 0.07, -0.44, 0.24, 0.105, 0.44, wings, '', 0.3); b.box('wood', -0.48, 0.03, -0.17, -0.36, 0.055, 0.17, wings, '', 0.3); b.box('wood', -0.49, 0.03, -0.014, -0.37, 0.2, 0.014, wings, '', 0.3); b.turned('wood', [0.02, 0.1, 0], [0, 1, 0], [[0.05, 0], [0.05, 0.05], [0.03, 0.08], [0.0001, 0.088]], OAK, 10); b.box('wood', 0.41, -0.16, -0.025, 0.43, 0.16, 0.025, OAK, '', 0.4); for (const z of [-0.13, 0.1]) b.turned('wood', [0.17, -0.1, z], [0, 0, 1], [[0.0001, 0], [0.07, 0], [0.07, 0.03], [0.0001, 0.03]], OAK, 14); return 0.17; }

/** The whole collection. Each builds itself and says how far below its middle its wheels are, 0 if it has none. */
const MAKE: readonly ((b: Build) => number)[] = [
  b => biplane(b, RED, CREAM), b => airliner(b, NAVY), b => single(b, YELLOW, YELLOW, BLACK, true), b => dart(b, '#a9b0b3', RED), b => wooden(b, RED), b => twin(b, CREAM, GREEN), b => biplane(b, RED, RED, 3), b => single(b, CREAM, CREAM, ORANGE, true, true), b => glider(b, RED), b => airliner(b, RED, 4),
  b => single(b, SKY, CREAM, NAVY, false), b => biplane(b, NAVY, YELLOW), b => wooden(b, GREEN), b => dart(b, NAVY, YELLOW), b => twin(b, STEEL, RED), b => airliner(b, GREEN, 2, CREAM), b => single(b, RED, CREAM, CREAM, true), b => single(b, '#7c8a5a', '#7c8a5a', CREAM, false), b => biplane(b, GREEN, CREAM), b => airliner(b, ORANGE), b => glider(b, NAVY), b => single(b, YELLOW, CREAM, RED, true, true),
];
export const TOYS = MAKE.length;
/** Toy number `n`, `size` long, its nose turned by `yaw`. With a `lift` it flies that high over the shelf on a stand that starts `behind` it, climbing by `climb` and leaning by `bank`; without one it stands on its wheels. */
export function toy(b: Build, n: number, size: number, yaw: number, lift = 0, behind = 0, climb = 0.12, bank = 0) {
  let y = lift; b.at(0, 0, 0, yaw, () => {
    const from = new Map([...b.parts].map(([k, p]) => [k, p.pos.length])), low = MAKE[n % TOYS](b); if (!lift) { y = low * size; climb = bank = 0; } const c = Math.cos(climb), s = Math.sin(climb), d = Math.cos(bank), e = Math.sin(bank), turn = (v: number[], i: number, k: number, up: number) => { const [X, Y, Z] = [v[i], v[i + 1], v[i + 2]], q = Y * d - Z * e; v[i] = (X * c - q * s) * k; v[i + 1] = (X * s + q * c) * k + up; v[i + 2] = (Y * e + Z * d) * k; };
    for (const [k, p] of b.parts) { const o = from.get(k) ?? 0; for (let i = o; i < p.pos.length; i += 3) { turn(p.pos, i, size, y); turn(p.nor, i, 1, 0); } for (let i = o / 3 * 2; i < p.uv.length; i++) p.uv[i] *= size; }
  });
  if (lift) { b.turned('plain', [0, 0, -behind], [0, 1, 0], [[0.03, 0], [0.03, 0.004], [0.024, 0.008], [0.0001, 0.009]], BLACK, 14); b.cord('plain', [[0, 0.006, -behind], [0, lift * 0.5, -behind * 0.95], [0, lift * 0.85, -behind * 0.45], [0, lift - size * 0.03, 0]], 0.0021, linear(STEEL)); }
}
