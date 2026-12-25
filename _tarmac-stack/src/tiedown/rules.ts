import { AIRCRAFT, deg, rotate, tailX, toWorld, v3, wrap, type AircraftSpec, type Pose, type Quat, type V3 } from '../engine/index.ts';

/**
 * Tie-down rules: where the holes are, where an aircraft's rings are, and whether three ropes can join them.
 * No drawing and no browser code. x is west, z is north; a tied aircraft faces west, as the real row does.
 *
 * Holes. Wing holes 18 ft apart is the most the Cirrus SR22 handbook allows, and it asks for ropes at about 45 degrees to the
 * ground. The game takes 45 degrees as the flattest rope that counts. The spacing of the spots is measured by eye off a satellite
 * picture of the row. How far the tail hole lies behind the wing holes is an estimate, set so that the longest type on each line still
 * ties down: a Baron on the small one, a King Air 350 on the wide one. The same spots are painted in render/billings.ts.
 */
export interface Lane { /** Spot to spot. */ pitch: number; /** Middle line to a wing hole. */ wing: number; ahead: number; /** Wing holes back to the tail hole. */ tail: number }
/** `small` is the lane of light aircraft. `wide` is the line on the main ramp, set farther apart for King Air sizes. Its
 * spacing is worked out from a photo of the real line, scaled by the wheelbase of the King Air 350 in it, so it is good to a metre or two. */
export const LANES = { small: { pitch: 12.6, wing: 18 * 0.3048 / 2, ahead: 0.3, tail: 5 }, wide: { pitch: 19.5, wing: 3.7, ahead: 0.3, tail: 7.5 } } satisfies Record<string, Lane>;
export const FLATTEST = 45;
export interface Spot { x: number; z: number; lane: Lane }
export type RopeName = 'left' | 'tail' | 'right';
export const NAMES: RopeName[] = ['left', 'tail', 'right'];
export interface Rope { name: RopeName; ring: V3; hole: V3; /** Degrees away from straight down. */ angle: number; /** How far the ring may be from the hole over the ground, m. */ reach: number; off: number; ok: boolean }

export const holes = (s: Spot): Record<RopeName, V3> => ({ left: v3(s.x + s.lane.ahead, 0, s.z - s.lane.wing), right: v3(s.x + s.lane.ahead, 0, s.z + s.lane.wing), tail: v3(s.x + s.lane.ahead - s.lane.tail, 0, s.z) });
/** How far out along the wing the ring sits, m (estimates). */
const OUT: Record<string, number> = { c172: 2.6, p28a: 2.95, v35: 2.9, ttx: 3.0, g58: 3.25, c90: 4.0, b350: 4.6, pc12: 4.0, c208: 3.9 };
/** Rings in the aircraft's own frame: under each wing, and under the tail. */
export function rings(s: AircraftSpec): Record<RopeName, V3> {
  const z = OUT[s.id] ?? s.span * 0.28, w = s.wing, half = s.span / 2, t = z / half, le = w.rootLeX - z * Math.tan(w.sweep * Math.PI / 180), chord = w.rootChord + (w.tipChord - w.rootChord) * t, y = w.y + z * Math.tan(w.dihedral * Math.PI / 180) - 0.09, x = le - chord * 0.35;
  const p = s.fuselage.profile, back = 0.4, ty = p ? p[p.length - 2][1] - 0.2 : 1; return { left: v3(x, y, -z), right: v3(x, y, z), tail: v3(tailX(s) + back, ty, 0) };
}
export function ropes(s: AircraftSpec, pose: Pose, spot: Spot): Rope[] {
  const r = rings(s), h = holes(spot); return NAMES.map(name => { const q = toWorld(r[name], pose), y = r[name].y, off = Math.hypot(q.x - h[name].x, q.z - h[name].z), angle = deg(Math.atan2(off, y)); return { name, ring: v3(q.x, y, q.z), hole: h[name], angle, reach: y * Math.tan(FLATTEST * Math.PI / 180), off, ok: angle <= FLATTEST }; });
}
export const worst = (r: Rope[]) => Math.max(...r.map(q => q.angle));
const bests = new Map<string, number>();
/** The place in a spot where the steepest-to-flattest rope is as good as it gets for this type. */
export function bestPose(type: string, spot: Spot): Pose {
  const s = AIRCRAFT[type]; const key = type + spot.lane.wing; let x = bests.get(key); if (x === undefined) { x = 0; let b = Infinity; for (let d = -2; d <= 2; d += 0.01) { const w = worst(ropes(s, { x: d, z: 0, yaw: 0 }, { x: 0, z: 0, lane: spot.lane })); if (w < b) { b = w; x = d; } } bests.set(key, x); }
  return { x: spot.x + x, z: spot.z, yaw: 0 };
}
/** What is left to do, seen from the aircraft: metres to go forwards, metres to go to its right, degrees to turn left. */
export function toGo(type: string, pose: Pose, spot: Spot) { const b = bestPose(type, spot), dx = b.x - pose.x, dz = b.z - pose.z, c = Math.cos(pose.yaw), s = -Math.sin(pose.yaw); return { ahead: dx * c + dz * s, right: -dx * s + dz * c, turn: deg(wrap(b.yaw - pose.yaw)) }; }
/** A ring's true place on a moving aircraft. */
export const ringAt = (s: AircraftSpec, name: RopeName, pos: V3, rot: Quat): V3 => { const q = rotate(rot, rings(s)[name]); return v3(pos.x + q.x, pos.y + q.y, pos.z + q.z); };
