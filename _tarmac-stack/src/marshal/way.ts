import { clamp, patchesAt, wrap, type AircraftSpec, type Obstacle, type Pose } from '../engine/index.ts';
import { apart, blocksOf, type Block } from '../truck/nav.ts';

/** A person fits under anything higher than this, metres. */ const HEAD = 1.95;
/** Two pieces with this much height between them pass over one another. */ const AIR = 0.08;
export interface Others { planes: { id: string; spec: AircraftSpec; pose: Pose }[]; things: readonly Obstacle[] }

/** Metres on the ground from a person to the nearest piece of the aircraft that they could not stand under. */
export function reachOf(spec: AircraftSpec, pose: Pose, p: { x: number; z: number }) { let d = Infinity; const at = [{ x: p.x, z: p.z }, { x: p.x + 0.01, z: p.z }, { x: p.x, z: p.z + 0.01 }]; for (const q of patchesAt(spec, pose)) if (q.lo < HEAD) d = Math.min(d, apart(at, q.pts)); return d; }
/** Metres between the aircraft standing at `pose` and the nearest thing on the ramp. */
export function roomAt(spec: AircraftSpec, pose: Pose, blocks: Block[]) {
  let d = 9; for (const a of patchesAt(spec, pose)) { const c = ring(a.pts); for (const b of blocks) { if (a.lo >= b.hi + AIR || b.lo >= a.hi + AIR) continue; const o = rings.get(b) ?? ring(b.pts); rings.set(b, o); if (Math.hypot(o.x - c.x, o.z - c.z) - o.r - c.r < d) d = Math.min(d, apart(a.pts, b.pts)); } } return d;
}
/** A circle round a piece: most pieces are too far away to need a closer look. */ const rings = new WeakMap<Block, { x: number; z: number; r: number }>();
function ring(p: { x: number; z: number }[]) { let x = 0, z = 0, r = 0; for (const q of p) { x += q.x / p.length; z += q.z / p.length; } for (const q of p) r = Math.max(r, Math.hypot(q.x - x, q.z - z)); return { x, z, r }; }
/** What stands near enough to matter. */
export const around = (o: Others, at: Pose, reach: number) => blocksOf(o.planes.filter(p => Math.hypot(p.pose.x - at.x, p.pose.z - at.z) < reach + p.spec.length / 2 + p.spec.span / 2), o.things as Obstacle[]);

export interface Course { spec: AircraftSpec; pose: Pose; /** Nose wheel now, and where the pilot turns it to, radians, positive left. */ steer: number; goal: number; /** Radians the wheel turns for each metre rolled. */ hands: number; metres: number; /** Stop looking once the nose points within a few degrees of this. */ until?: number }
/**
 * Rolls the aircraft on over the ground, geometry only, and gives the least room on the way. The first step does not count when it leads
 * away from what is close: an aircraft that stands inches from a wing may still roll off from it.
 */
export function clearOn(c: Course, blocks: Block[]) {
  const L = c.spec.wheelbase, d = 0.25; let { x, z, yaw } = c.pose, steer = c.steer, least = 9; const first = roomAt(c.spec, c.pose, blocks);
  for (let s = 0; s < c.metres; s += d) { steer += clamp(c.goal - steer, -c.hands * d, c.hands * d); x += Math.cos(yaw) * d * Math.cos(steer); z -= Math.sin(yaw) * d * Math.cos(steer); yaw += Math.sin(steer) / L * d; least = Math.min(least, roomAt(c.spec, { x, z, yaw }, blocks)); if (least < 0.02) return 0; if (c.until !== undefined && Math.abs(wrap(yaw - c.until)) < 0.12) break; }
  return least >= first - 0.02 ? Math.max(least, 1) : least;
}
