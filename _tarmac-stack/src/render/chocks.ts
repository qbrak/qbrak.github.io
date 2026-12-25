import * as THREE from 'three';
import { V, mesh } from './plane/parts.ts';

/** Slope of the face against the tyre, radians, and the size of a chock, metres. The same wedge as in the ground power prototype. Sizes are estimates. */
const SLOPE = 0.98, LONG = 0.2, HIGH = 0.135;
/** One chock in front of the wheel at `front` and one behind the wheel at `back`, for a tyre of radius `r`, `wide` across. Bigger tyres get bigger chocks. */
export function chockPair(to: THREE.Object3D, front: number, back: number, z: number, r: number, wide: number, m: THREE.Material) {
  const k = Math.max(1, r / 0.3), l = LONG * k, h = HIGH * k, run = h / Math.tan(SLOPE), s = new THREE.Shape([[0, 0.012], [0.012, 0], [l - 0.008, 0], [l, 0.01], [l - 0.012, h * 0.62], [run + 0.045 * k, h], [run, h - 0.006]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const d of [1, -1]) { const c = mesh(new THREE.ExtrudeGeometry(s, { depth: wide, bevelEnabled: false }).translate(0, 0, -wide / 2), m, V((d > 0 ? front : back) + d * r * Math.tan(SLOPE / 2), 0.003, z)); c.rotation.y = d > 0 ? 0 : Math.PI; to.add(c); }
}
