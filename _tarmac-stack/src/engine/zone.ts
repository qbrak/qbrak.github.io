import { heading, type V3 } from './math.ts';
import type { AircraftSpec } from './specs.ts';
import { collisionParts, noseX } from './airframe.ts';
import type { Pose } from './vehicles.ts';

export interface Zone { x: number; z: number; w: number; d: number; /** Tie-downs to stand on, in place of the painted box: for each spot the middles of its two wing holes and its tail hole. */ ties?: { x: number; z: number }[][] }
const cache = new Map<string, { x: number; z: number }[]>();
/** Outline of an aircraft seen from above, as a convex polygon in local coordinates. */
export function planHull(spec: AircraftSpec) {
  let h = cache.get(spec.id);
  if (!h) cache.set(spec.id, h = convexHull(collisionParts(spec).flatMap(p => p.points)));
  return h;
}
export function toWorld(p: { x: number; z: number }, pose: Pose) {
  const f = heading(pose.yaw); return { x: pose.x + f.x * p.x - f.z * p.z, z: pose.z + f.z * p.x + f.x * p.z };
}
/** Metres by which the worst point sticks out of the zone. Zero or less means fully inside. */
export function overhang(spec: AircraftSpec, pose: Pose, zone: Zone) {
  let worst = -Infinity;
  for (const p of planHull(spec)) { const q = toWorld(p, pose); worst = Math.max(worst, Math.abs(q.x - zone.x) - zone.w / 2, Math.abs(q.z - zone.z) - zone.d / 2); }
  return worst;
}
/** The part of an aircraft that is furthest outside a zone, and by how much in metres. Zero or less means that all of it is inside. */
export function furthestOut(spec: AircraftSpec, pose: Pose, zone: Zone) {
  let out = -Infinity, at = { x: 0, z: 0 };
  for (const p of planHull(spec)) { const q = toWorld(p, pose), o = Math.max(Math.abs(q.x - zone.x) - zone.w / 2, Math.abs(q.z - zone.z) - zone.d / 2); if (o > out) { out = o; at = p; } }
  const side = Math.abs(at.z) > spec.span * 0.3; return { out, part: side ? (at.z > 0 ? 'right wing' : 'left wing') : at.x > noseX(spec) - spec.length / 2 ? 'nose' : 'tail' };
}
/** True when two convex outlines overlap (separating axis test). */
export function overlaps(a: { x: number; z: number }[], b: { x: number; z: number }[]) {
  for (const h of [a, b]) for (let i = 0; i < h.length; i++) {
    const p = h[i], q = h[(i + 1) % h.length], nx = q.z - p.z, nz = p.x - q.x; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const o of a) { const d = o.x * nx + o.z * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); } for (const o of b) { const d = o.x * nx + o.z * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 < b0 || b1 < a0) return false;
  }
  return true;
}
export function convexHull(pts: { x: number; z: number }[] | V3[]) {
  const s = [...pts].sort((a, b) => a.x - b.x || a.z - b.z), half = (l: typeof s) => {
    const o: typeof s = [];
    for (const p of l) { while (o.length > 1 && (o[o.length - 1].x - o[o.length - 2].x) * (p.z - o[o.length - 2].z) - (o[o.length - 1].z - o[o.length - 2].z) * (p.x - o[o.length - 2].x) <= 0) o.pop(); o.push(p); }
    o.pop(); return o;
  };
  return [...half(s), ...half([...s].reverse())].map(p => ({ x: p.x, z: p.z }));
}
