import { Build, type V3 } from './build.ts';

/** The two novels on the shelves under the line crew's bar. The covers are our own drawings and look like no edition of the books. */
export const TITLES = ['Catching Fire', 'Mockingjay'], /** A hardback: width, height, thickness, and how far it leans back so that a standing person sees its cover. */ BOOK = { w: 0.168, h: 0.252, t: 0.036, lean: 0.24 };
/** The sheet of covers in pixels: each front is `W` by `H`, and the two spines, `S` wide, come after the fronts. */ export const SHEET = { W: 256, H: 384, S: 56, w: 624 };
const cell = (x: number, w: number): [number, number, number, number] => [(x + 1) / SHEET.w, 1 / SHEET.H, (x + w - 1) / SHEET.w, 1 - 1 / SHEET.H];

/** Book `n` on a small wooden stand. It looks towards z, and the middle of its lower front edge is over x and z 0. */
export function book(b: Build, n: number) {
  const { w, h, t, lean } = BOOK, c = Math.cos(lean), s = Math.sin(lean), up = 0.014 + t * s, e = 0.003, cloth = ['#1d1512', '#1d3a2c'][n], STAND = '#3f2a1c';
  // Along the book: across, up its cover, and out of its cover.
  const P = (u: number, v: number, d: number): V3 => [u, up + v * c + d * s, -v * s + d * c], V = (u: number, v: number, d: number): V3 => [u, v * c + d * s, -v * s + d * c];
  const block = (u0: number, v0: number, d0: number, u1: number, v1: number, d1: number, colour: string, skip = '') => { const U = u1 - u0, H = v1 - v0, D = d1 - d0, m = 'plain'; for (const [k, o, p, q] of [['Z', P(u0, v0, d1), V(U, 0, 0), V(0, H, 0)], ['z', P(u1, v0, d0), V(-U, 0, 0), V(0, H, 0)], ['X', P(u1, v0, d1), V(0, 0, -D), V(0, H, 0)], ['x', P(u0, v0, d0), V(0, 0, D), V(0, H, 0)], ['Y', P(u0, v1, d1), V(U, 0, 0), V(0, 0, -D)], ['y', P(u0, v0, d0), V(U, 0, 0), V(0, 0, D)]] as const) if (!skip.includes(k)) b.flat(m, o, p, q, colour, 1); };
  block(-w / 2, 0, -e, w / 2, h, 0, cloth, 'Zx'); block(-w / 2, 0, -t, w / 2, h, -t + e, cloth, 'x'); block(-w / 2, 0, -t + e, -w / 2 + e, h, -e, cloth, 'xzZ'); block(-w / 2 + e, 0.004, -t + e, w / 2 - 0.005, h - 0.004, -e, '#e6dcc2', 'xzZ');
  b.flat('cover', P(-w / 2, 0, 0), V(w, 0, 0), V(0, h, 0), '#ffffff', 0.09, cell(n * SHEET.W, SHEET.W)); b.flat('cover', P(-w / 2, 0, -t), V(0, 0, t), V(0, h, 0), '#ffffff', 0.09, cell(2 * SHEET.W + n * SHEET.S, SHEET.S));
  // The stand: a foot, a rest behind the book, and a low lip in front of it.
  b.box('wood', -0.05, 0, -0.13, 0.05, 0.012, 0.016, STAND, 'y', 1); block(-0.04, 0.004, -t - 0.009, 0.04, h * 0.7, -t - 0.001, STAND); b.box('wood', -0.05, 0.012, 0.009, 0.05, 0.026, 0.016, STAND, 'y', 1);
}
