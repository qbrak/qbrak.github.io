import { heading, toWorld, wrap, type Pose } from '../engine/index.ts';
import { boxAt, type P2 } from '../truck/nav.ts';
import type { Shape } from './gear.ts';

/** A bag cart: a wagon whose front axle is steered by its tongue, as real ones are. Sizes are usual for the class. */
export const CART = { length: 3.1, width: 1.6, height: 1.9, tongue: 1.05, base: 1.9, /** Hitch behind the rear axle. */ hitch: 0.72, floor: 0.55 };
/** Tongue this far round is a folded train. */ const FOLD = 1.25;
interface Cart { a: P2; b: P2 }
const pull = (from: P2, to: P2, l: number): P2 => { const dx = to.x - from.x, dz = to.z - from.z, d = Math.hypot(dx, dz) || 1; return { x: from.x + dx / d * l, z: from.z + dz / d * l }; };
const dir = (a: P2, b: P2) => Math.atan2(-(a.z - b.z), a.x - b.x);

/** Carts behind a tug. Each one is dragged by its tongue, so they cut corners, and they fold when pushed back. */
export class Train {
  carts: Cart[] = [];
  constructor(readonly count: number, hitch: P2, yaw: number) { const h = heading(yaw); let p = hitch; for (let i = 0; i < count; i++) { const a = { x: p.x - h.x * CART.tongue, z: p.z - h.z * CART.tongue }, b = { x: a.x - h.x * CART.base, z: a.z - h.z * CART.base }; this.carts.push({ a, b }); p = { x: b.x - h.x * CART.hitch, z: b.z - h.z * CART.hitch }; } }
  follow(hitch: P2) { let p = hitch; for (const c of this.carts) { c.a = pull(p, c.a, CART.tongue); c.b = pull(c.a, c.b, CART.base); const h = heading(dir(c.a, c.b)); p = { x: c.b.x - h.x * CART.hitch, z: c.b.z - h.z * CART.hitch }; } }
  pose(i: number): Pose { const { a, b } = this.carts[i]; return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: dir(a, b) }; }
  /** Direction of the tongue of a cart. */
  tongue(i: number, hitch: P2) { return dir(i ? this.tail(i - 1) : hitch, this.carts[i].a); }
  tail(i: number): P2 { const p = this.pose(i), h = heading(p.yaw), b = this.carts[i].b; return { x: b.x - h.x * CART.hitch, z: b.z - h.z * CART.hitch }; }
  /** The sharpest bend in the train, radians. */
  bend(hitch: P2, yaw: number) { let m = 0; for (let i = 0; i < this.count; i++) { const t = this.tongue(i, hitch), front = i ? this.pose(i - 1).yaw : yaw; m = Math.max(m, Math.abs(wrap(t - front)), Math.abs(wrap(t - this.pose(i).yaw))); } return m; }
  folded(hitch: P2, yaw: number) { return this.bend(hitch, yaw) > FOLD; }
  shapes(): Shape[] { return this.carts.map((_, i) => ({ pts: boxAt(this.pose(i), CART.length, CART.width), lo: 0.15, hi: CART.height, name: `cart ${i + 1}` })); }
  /** The cart that stands at the foot of a belt: its number, how far off its side is and which side faces the belt. */
  at(foot: P2, lo = 0, hi = this.count) { let best: { i: number; gap: number; along: number; side: 1 | -1 } | null = null; for (let i = lo; i < hi; i++) { const p = this.pose(i), c = Math.cos(p.yaw), s = Math.sin(p.yaw), dx = foot.x - p.x, dz = foot.z - p.z, x = dx * c - dz * s, z = dx * s + dz * c, q = { i, gap: Math.abs(z) - CART.width / 2, along: x, side: (z > 0 ? 1 : -1) as 1 | -1 }; if (!best || Math.abs(x) + Math.max(0, q.gap) < Math.abs(best.along) + Math.max(0, best.gap)) best = q; } return best!; }
}
/** Room for a person between cart and belt, and a cart opening that faces it. */
export const cartOk = (q: { gap: number; along: number }) => q.gap > 0.25 && q.gap < 1.7 && Math.abs(q.along) < 1.15;
export const hitchOf = (pose: Pose, length: number): P2 => toWorld({ x: -length / 2 - 0.1, z: 0 }, pose);
