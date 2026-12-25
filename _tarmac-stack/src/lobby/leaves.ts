import { Build } from './build.ts';
import { BACK_DOOR, BACK_WALL } from '../render/front.ts';
import type { P } from '../walk/place.ts';
import { FOLD } from './doors.ts';

/** What a door is made of, which is also how it sounds. */ export type Look = 'glass' | 'wood' | 'staff' | 'steel' | 'ramp' | 'back' | 'main';
/**
 * One door leaf. `x`, `z` is the hinge and `yaw` the way the shut leaf runs from it (0 is west, half a turn is east, as in Build.at). `only` lets it open one
 * way: 1 turns with the yaw, -1 against it. Without it the leaf swings away from whoever comes.
 */
export interface Leaf { id: string; x: number; z: number; yaw: number; w: number; h: number; look: Look; only?: 1 | -1; locked?: boolean; /** Inside, this door is that much further north than outside: see `FOLD`. */ fold?: number }
const Q = Math.PI / 2;
/** Doors in the outside walls. The same leaves are drawn from the ramp and from inside. */
export const OUTER = { ramp: { id: 'ramp', x: -11.71, z: -14.55, yaw: -Q, w: 1.1, h: 2.12, look: 'glass', only: -1 }, 'ramp-west': { id: 'ramp-west', x: -7.855, z: -14.55, yaw: -Q, w: 1.1, h: 2.12, look: 'glass', only: 1 }, 'line-door': { id: 'line-door', x: -24.69, z: -14.55, yaw: Math.PI, w: 0.91, h: 2.14, look: 'ramp', only: 1 }, 'locker-door': { id: 'locker-door', x: -30.5, z: -22.42, yaw: Q, w: 0.91, h: 2.14, look: 'steel', only: 1 }, 'back-door': { id: 'back-door', x: BACK_DOOR[0] + 0.005, z: BACK_WALL - 0.18, yaw: 0, w: 0.89, h: 2.11, look: 'back', only: 1, fold: FOLD }, 'main-door': { id: 'main-door', x: 7.94, z: -20.56, yaw: Q, w: 1.03, h: 2.34, look: 'main', only: -1 } } as const satisfies Record<string, Leaf>;
/** Doors between the rooms. The one to the hangar has nothing behind it yet. */
export const INNER: Leaf[] = [
  { id: 'porch', x: -8.44, z: -14.85, yaw: Math.PI, w: 1.33, h: 2.42, look: 'glass' }, { id: 'staff', x: -20.26, z: -20.72, yaw: -Q, w: 0.95, h: 2.18, look: 'staff' }, { id: 'line', x: -24.21, z: -20.33, yaw: -Q, w: 0.96, h: 2.1, look: 'wood' },
  { id: 'office', x: -19.87, z: -17.96, yaw: 0, w: 0.86, h: 2.05, look: 'wood' }, { id: 'lockers', x: -28.73, z: -20.575, yaw: 0, w: 0.96, h: 2.1, look: 'steel' }, { id: 'hangar', x: -10.94, z: -22.722, yaw: 0, w: 0.93, h: 2.09, look: 'steel', locked: true },
];

/** How far a leaf is open, and what makes it move. */
export class Swing {
  /** Turned this far from shut, rad. */ a = 0; private v = 0; private want = 0; private rattle = 0; private shutIn = 0; heard: (look: Look, what: 'open' | 'shut' | 'locked') => void = () => {};
  constructor(readonly leaf: Leaf) {}
  /** Middle of the doorway. */ get mid(): P { const l = this.leaf; return { x: l.x + Math.cos(l.yaw) * l.w / 2, z: l.z - Math.sin(l.yaw) * l.w / 2 }; }
  /** How far in front of the shut leaf, and how far along it from the hinge. */
  over(p: P) { const l = this.leaf, c = Math.cos(l.yaw), s = Math.sin(l.yaw), dx = p.x - l.x, dz = p.z - l.z; return { off: -dx * s - dz * c, along: dx * c - dz * s }; }
  /** Wide enough to walk through. */ get clear() { return Math.abs(this.a) > 1; }
  get shut() { return this.a === 0; }
  /** Swing away from somebody at `p`. */
  open(p: P) { const l = this.leaf; if (l.locked) { if (this.rattle <= 0) { this.rattle = 0.5; this.heard(l.look, 'locked'); } return; } this.shutIn = 0.5; if (this.want) return; if (Math.abs(this.a) < 0.05) this.heard(l.look, 'open'); this.want = (this.a ? Math.sign(this.a) : l.only ?? (this.over(p).off > 0 ? -1 : 1)) * 1.47; }
  close() { this.want = 0; } /** Shut at once, unheard. */ still() { this.a = this.v = this.want = this.rattle = 0; }
  /** On by `dt`. Somebody in the doorway keeps it open. */
  step(dt: number, p: P | null) {
    if (this.leaf.locked) { this.rattle = Math.max(0, this.rattle - dt); this.a = this.rattle ? Math.sin(this.rattle * 60) * 0.007 : 0; return; }
    if (this.want) { const m = this.mid; if (!p || Math.hypot(p.x - m.x, p.z - m.z) > 1.35) { this.shutIn -= dt; if (this.shutIn <= 0) this.close(); } else this.shutIn = 0.5; }
    if (!this.want && !this.a) return; const was = this.a; for (let t = dt; t > 0; t -= 0.02) { const h = Math.min(t, 0.02), k = this.want ? 34 : 9; this.v += ((this.want - this.a) * k - this.v * (this.want ? 9.5 : 4.6)) * h; this.a += this.v * h; }
    // Shut: the latch catches it.
    if (!this.want && (this.a * was <= 0 || Math.abs(this.a) < 0.012)) { this.a = this.v = 0; this.heard(this.leaf.look, 'shut'); }
  }
}

/** The leaf itself, hinge at the origin and along x. */
/** The pull of a glass door, from its frame round and back: x from the free edge, height, and how far out. */
const PULL: [[number, number, number], [number, number, number]][] = (([a, b, c, d, e, f]) => [[a, b], [b, c], [c, d], [d, e], [e, f]] as [[number, number, number], [number, number, number]][])([[-0.03, 1.2, 0.02], [-0.03, 1.2, 0.07], [-0.095, 1.2, 0.09], [-0.095, 0.82, 0.09], [-0.03, 0.82, 0.07], [-0.03, 0.82, 0.02]] as [number, number, number][]);
export function leafParts({ w, h, look }: Leaf) {
  const b = new Build(), T = 0.022, y0 = 0.055, STEEL = '#b9bdbf', BLACK = '#17191a';
  /** A leaf round a pane from x0 to x1 and y1 to y2. */
  const round = (m: 'wood' | 'plain' | 'metal', c: string, x0: number, x1: number, y1: number, y2: number, rim = 0.02) => {
    b.box(m, 0, y0, -T, x0, h, T, c, 'X', 0.5); b.box(m, x1, y0, -T, w, h, T, c, 'x', 0.5); b.box(m, x0, y0, -T, x1, y1, T, c, 'xXY', 0.5); b.box(m, x0, y2, -T, x1, h, T, c, 'xXy', 0.5);
    for (const [a, q, e, g] of [[x0, x0 + rim, y1, y2], [x1 - rim, x1, y1, y2], [x0, x1, y1, y1 + rim], [x0, x1, y2 - rim, y2]]) b.box('plain', a, e, -T - 0.004, q, g, T + 0.004, BLACK, '', 1); b.flat('glass', [x0, y1, 0], [x1 - x0, 0, 0], [0, y2 - y1, 0], '#8fa0a4', 9);
  };
  const lever = (y = 1.03) => { for (const s of [-1, 1]) { b.rod('plain', [w - 0.07, y, s * T], [w - 0.07, y, s * (T + 0.05)], 0.012, 0.012, STEEL, 6); b.rod('plain', [w - 0.06, y, s * (T + 0.05)], [w - 0.19, y, s * (T + 0.05)], 0.011, 0.009, STEEL, 6); } };
  const plate = (c = STEEL) => { for (const s of [-1, 1]) b.box('plain', 0.03, 0.08, Math.min(s * T, s * (T + 0.003)), w - 0.03, 0.3, Math.max(s * T, s * (T + 0.003)), c, 'xXyY', 1); };
  if (look === 'glass') { round('plain', BLACK, 0.06, w - 0.06, 0.16, h - 0.07, 0.005); for (const s of [-1, 1]) b.box('plain', 0.05, 0.98, s > 0 ? T : -T - 0.045, w - 0.05, 1.03, s > 0 ? T + 0.045 : -T, BLACK, '', 1); /* An upright pull on the frame by the edge that opens, a little past the bar above and below. */ for (const s of [-1, 1]) for (const [p, q] of PULL) b.rod('plain', [p[0] + w, p[1], s * p[2]], [q[0] + w, q[1], s * q[2]], 0.0125, 0.0125, BLACK, 10); }
  // The line crew's doors to the ramp and out the back: bare steel, handled for years. The first has a nearly square window.
  else if (look === 'ramp' || look === 'back') {
    const C = '#8b9092', DARK = '#54585a'; if (look === 'ramp') round('metal', C, w * 0.13, w * 0.87, 1.2, 1.95); else b.box('metal', 0, y0, -T, w, h, T, C, '', 0.5); lever(1.0);
    for (const s of [-1, 1]) { const q = (d: number) => [Math.min(s * T, s * (T + d)), Math.max(s * T, s * (T + d))] as const, on = (m: 'metal' | 'plain', x0: number, y: number, x1: number, y2: number, d: number, c: string) => { const [a, e] = q(d); b.box(m, x0, y, a, x1, y2, e, c, s > 0 ? 'z' : 'Z', 0.3); };
      on('metal', 0.02, 0.075, w - 0.02, 0.36, 0.0025, '#a3a8aa'); on('metal', w - 0.105, 0.9, w - 0.035, 1.14, 0.004, '#a3a8aa'); for (const x of [0.05, w / 2, w - 0.05]) for (const y of [0.1, 0.335]) b.rod('plain', [x, y, s * T], [x, y, s * (T + 0.0045)], 0.006, 0.005, DARK, 8);
      // Lock above the lever.
      b.rod('plain', [w - 0.07, 1.105, s * T], [w - 0.07, 1.105, s * (T + 0.012)], 0.02, 0.018, STEEL, 14); b.box('plain', w - 0.072, 1.097, s > 0 ? T + 0.012 : -T - 0.0125, w - 0.068, 1.113, s > 0 ? T + 0.0125 : -T - 0.012, BLACK, '', 1);
      // Hinges.
      for (const y of [0.25, 1.05, h - 0.2]) { on('plain', 0.004, y - 0.055, 0.04, y + 0.055, 0.002, '#767b7d'); b.rod('plain', [0.004, y - 0.055, s * (T + 0.006)], [0.004, y + 0.055, s * (T + 0.006)], 0.007, 0.007, '#767b7d', 8); for (const v of [-0.018, 0.018]) b.rod('plain', [0.004, y + v - 0.001, s * (T + 0.006)], [0.004, y + v + 0.001, s * (T + 0.006)], 0.0076, 0.0076, DARK, 8, false); }
    }
    // The closer, on the inside.
    b.box('metal', 0.1, h - 0.1, T, 0.34, h - 0.04, T + 0.055, '#7a7f82', 'z', 0.3); b.rod('plain', [0.2, h - 0.035, T + 0.03], [0.46, h - 0.02, T + 0.02], 0.007, 0.007, DARK, 6);
  }
  else if (look === 'main') { round('wood', '#2a1c14', 0.24, w - 0.27, 0.35, 2.1); for (const s of [-1, 1]) b.rod('plain', [w - 0.13, 0.95, s * (T + 0.05)], [w - 0.13, 1.4, s * (T + 0.05)], 0.014, 0.014, '#b9a36a', 6); }
  else if (look === 'staff') { round('wood', '#7a4a2a', w - 0.36, w - 0.2, 1.05, 1.85); lever(0.98); plate(); }
  else if (look === 'steel') { b.box('plain', 0, y0, -T, w, h, T, '#6d6a5c', '', 0.5); for (const s of [-1, 1]) b.box('plain', w - 0.36, 1.2, s > 0 ? T : -T - 0.003, w - 0.16, 1.85, s > 0 ? T + 0.003 : -T, '#23282b', '', 1); lever(); plate(); }
  else { b.box('wood', 0, y0, -T, w, h, T, '#7a4a2a', '', 0.5); lever(); }
  return b;
}
