import * as THREE from 'three';
import type { Soup } from './soup.ts';

type P2 = [number, number]; type Ground = (x: number, z: number) => number;
/** Metres of chain link that one square of its picture covers. */ export const LINK = 0.28;
const POST = '#9ba1a5', WIRE = '#8b9094', UP = new THREE.Vector3(0, 1, 0);
/** A straight round bar between two points. */
export function bar(s: Soup, p: THREE.Vector3, q: THREE.Vector3, r: number, sides: number, colour = WIRE) { const d = q.clone().sub(p), l = d.length(); s.add(new THREE.CylinderGeometry(r, r, l, sides, 1, true), new THREE.Matrix4().compose(p.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.divideScalar(l)), new THREE.Vector3(1, 1, 1)), colour); }
/**
 * The airport fence from post to post, all but its mesh, after street photos: a round post at `a`, a rail over the mesh, and an arm that leans out
 * to the public side and holds three strands of barbed wire. That side is on the right on the way from `a` to `b` when x points west, or on the left with `flip`. `last` adds the post at `b`.
 */
export function fenceBay(s: Soup, ground: Ground, a: P2, b: P2, flip = false, last = false) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), f = (flip ? -0.3 : 0.3) / l, x = (b[1] - a[1]) * f, z = (a[0] - b[0]) * f, at = (p: P2, k: number, h: number) => new THREE.Vector3(p[0] + x * k, ground(...p) + h, p[1] + z * k);
  for (const p of last ? [a, b] : [a]) { bar(s, at(p, 0, -0.1), at(p, 0, 2.17), 0.035, 5, POST); bar(s, at(p, 0, 2.15), at(p, 1, 2.5), 0.02, 4, POST); }
  bar(s, at(a, 0, 2.1), at(b, 0, 2.1), 0.022, 5, POST); for (const k of [0.32, 0.64, 0.96]) bar(s, at(a, k, 2.16 + 0.35 * k), at(b, k, 2.16 + 0.35 * k), 0.007, 3);
}
