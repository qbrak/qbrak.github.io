import { clearanceParts, noseX, type Footprint } from './airframe.ts';
import { quatFromYaw } from './math.ts';
import type { AircraftSpec } from './specs.ts';
import type { Aircraft, Pose } from './vehicles.ts';
import { TowWorld, type Clearance, type Obstacle } from './world.ts';
import { convexHull, overhang, overlaps, toWorld, type Zone } from './zone.ts';

/** Outline of one piece of an aircraft on the ground, with the heights it spans. */
export interface Patch { name: string; pts: { x: number; z: number }[]; lo: number; hi: number }
const cache = new Map<string, Patch[]>();
/** An aircraft seen from above, piece by piece, so that a low wing can be told apart from a high one. */
export function patches(s: AircraftSpec): Patch[] {
  let p = cache.get(s.id);
  if (!p) cache.set(s.id, p = clearanceParts(s).map((q: Footprint) => ({ name: q.name, pts: convexHull(q.points), lo: Math.min(...q.points.map(v => v.y)), hi: Math.max(...q.points.map(v => v.y)) })));
  return p;
}
export const patchesAt = (s: AircraftSpec, pose: Pose): Patch[] => patches(s).map(p => ({ ...p, pts: p.pts.map(q => toWorld(q, pose)) }));
/** True when any two pieces share both ground and height, with `air` metres to spare in height. */
export function patchesHit(a: Patch[], b: Patch[], air = 0.08) { return a.some(p => b.some(q => p.lo < q.hi + air && q.lo < p.hi + air && overlaps(p.pts, q.pts))); }

/** The same for a wall, a beam or anything else that does not move. */
export function obstaclePatch(o: Obstacle): Patch {
  const c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0);
  return { name: o.name, lo: o.lo ?? 0, hi: o.h, pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: o.x + i * o.w / 2 * c + j * o.d / 2 * s, z: o.z - i * o.w / 2 * s + j * o.d / 2 * c })) };
}

const TUG = { length: 7.5, half: 1, height: 1.5 };
/** Floor ahead of the nose of an aircraft that was pulled in, for the bar, the tug and its turn, m. */ const DEEP = 9.5;
/**
 * Tries out arrangements on the real collision shapes, without moving anything in the game. The plan board, the level
 * solver and the tests all use this one, so they agree on what fits.
 */
export class Stacker {
  static async create(planes: { id: string; type: string }[], zone: Zone, obstacles: Obstacle[] = []) {
    const w = await TowWorld.create(); obstacles.forEach(o => w.addObstacle(o)); return new Stacker(w, planes.map((p, i) => w.addAircraft(p.id, p.type, away(i))), zone);
  }
  readonly poses: (Pose | null)[];
  private constructor(private world: TowWorld, readonly planes: Aircraft[], readonly zone: Zone) { this.poses = planes.map(() => null); }
  place(i: number, pose: Pose | null) { this.poses[i] = pose; this.put(i, pose ?? away(i)); }
  private put(i: number, p: Pose) { const b = this.planes[i].body; b.rb.setTranslation({ x: p.x, y: b.rb.translation().y, z: p.z }, true); b.rb.setRotation(quatFromYaw(p.yaw), true); b.load(); this.world.physics.propagateModifiedBodyPositionsToColliders(); }
  /** Closest thing to aircraft `i`, up to `range` metres: another aircraft or a wall. Zero or less means touching. */
  gap(i: number, range = 3, others = this.planes.filter((_, j) => j !== i && this.poses[j])): Clearance | null { return this.world.clearance(this.planes[i], range, others); }
  /** Metres that aircraft `i` sticks out of the floor lines. */
  out(i: number) { const p = this.poses[i]; return p ? overhang(this.planes[i].spec, p, this.zone) : Infinity; }
  fits(i: number, room = 0.02) { return this.out(i) <= 0 && !((this.gap(i, room)?.distance ?? 9) < room); }
  /** Which way aircraft `i` leaves: 1 nose first, because it was pushed in, -1 tail first, because it was pulled in. */
  private wayOut(i: number): 1 | -1 { return Math.sin(this.poses[i]!.yaw) > 0.7 ? -1 : 1; }
  /** An aircraft that was pulled in has its tug at the far end. Whether that tug has the floor to unhook there and turn round. */
  private tugRoom(i: number) { if (this.wayOut(i) > 0) return true; const p = this.poses[i]!, tip = p.z - Math.sin(p.yaw) * noseX(this.planes[i].spec); return tip - (this.zone.z - this.zone.d / 2) >= DEEP; }
  /** Whether aircraft `i` can no longer go straight into its place once `j` is parked, or its tug could not leave. */
  blocks(i: number, j: number, room = 0.3) {
    const p = this.poses[i]!, a = this.planes[i], b = this.planes[j], way = this.wayOut(i), f = { x: Math.cos(p.yaw) * way, z: -Math.sin(p.yaw) * way }, far = this.runOut(i); let hit = false;
    for (let s = 0.3; s < far && !hit; s += 0.3) { this.put(i, { x: p.x + f.x * s, z: p.z + f.z * s, yaw: p.yaw }); hit = (this.world.clearance(a, room, [b])?.distance ?? 9) < room; } this.put(i, p); if (hit) return true;
    const n = noseX(a.spec), ahead = way > 0 ? TUG.length + far : DEEP, lane: Patch = { name: 'tug', lo: 0, hi: TUG.height, pts: [[n, -TUG.half], [n + ahead, -TUG.half], [n + ahead, TUG.half], [n, TUG.half]].map(([x, z]) => toWorld({ x, z }, p)) };
    return patchesHit([lane], patchesAt(b.spec, this.poses[j]!));
  }
  /** Whether `j` stands in the way of aircraft `i` rolling straight out through the door, nose or tail first. */
  inWay(i: number, j: number) {
    const p = this.poses[i]!, n = -Math.sin(p.yaw), dir = n >= 0 ? 1 : -1, far = this.runOut(i), b = [this.planes[j]]; let hit = false;
    for (let s = 0; s < far && !hit; s += 0.3) { this.put(i, { x: p.x + Math.cos(p.yaw) * dir * s, z: p.z + n * dir * s, yaw: p.yaw }); hit = (this.world.clearance(this.planes[i], 0.02, b)?.distance ?? 9) < 0.02; } this.put(i, p); return hit;
  }
  /** Room to the walls all the way in. */
  wallsClear(i: number, room = 0.3) { const p = this.poses[i]!, way = this.wayOut(i), f = { x: Math.cos(p.yaw) * way, z: -Math.sin(p.yaw) * way }, far = this.runOut(i); let ok = true; for (let s = 0; s < far && ok; s += 0.4) { this.put(i, { x: p.x + f.x * s, z: p.z + f.z * s, yaw: p.yaw }); ok = !((this.world.clearance(this.planes[i], room, [])?.distance ?? 9) < room); } this.put(i, p); return ok; }
  /** Distance to push aircraft `i` out through the door, tail and all. */
  private runOut(i: number) { const p = this.poses[i]!, a = this.planes[i].spec, z = this.zone; return Math.max(0, z.z + z.d / 2 - p.z) + a.length + 1; }
  /** An order in which every placed aircraft can go straight in, pushed tail first or pulled nose first, with `room` metres to spare all the way, or null when there is none. */
  order(room = 0.3): number[] | null {
    const ids = this.planes.map((_, i) => i).filter(i => this.poses[i]); if (ids.some(i => !this.wallsClear(i, room) || !this.tugRoom(i))) return null;
    // j has to wait for i when j, once parked, is in the way of i.
    const wait = new Map(ids.map(j => [j, new Set(ids.filter(i => i !== j && this.blocks(i, j, room)))])), out: number[] = [];
    while (out.length < ids.length) { const n = ids.find(j => !out.includes(j) && [...wait.get(j)!].every(i => out.includes(i))); if (n === undefined) return null; out.push(n); }
    return out;
  }
  dispose() { this.world.dispose(); }
}
const away = (i: number): Pose => ({ x: 600 + i * 90, z: 600, yaw: 0 });
