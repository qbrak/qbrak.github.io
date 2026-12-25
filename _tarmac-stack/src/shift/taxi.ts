import { clamp, overlaps, planHull, toWorld, type Aircraft, type Pose, type TowWorld } from '../engine/index.ts';

/** Turning circle of the main wheels, metres for each metre of wheelbase (made up, gentle). */ const ROUND = 0.75;
/** The way out for a departure: straight ahead, round to the west on a clean arc, and off along the lane. */
export function wayOut(from: Pose, wheelbase: number, lane: number, end = 190): Pose[] {
  const r = Math.min(wheelbase * ROUND + 3, lane - from.z), out: Pose[] = [], up = lane - r; for (let z = from.z; z < up; z += 0.5) out.push({ x: from.x, z, yaw: from.yaw });
  for (let a = 0; a < Math.PI / 2; a += 0.5 / r) out.push({ x: from.x + r * (1 - Math.cos(a)), z: up + r * Math.sin(a), yaw: from.yaw + a }); for (let x = from.x + r; x < end; x += 0.5) out.push({ x, z: lane, yaw: 0 }); return out;
}
/** What stands in the way along `path`, by name, or ''. `room` is the space it wants on all sides. */
export function inTheWay(w: TowWorld, a: Aircraft, path: Pose[], room = 0.8, upTo = 130, /** Names that do not count. */ skip: string[] = [], /** Other things on the ramp that count. */ also: { name: string; x: number; z: number; yaw: number; w: number; d: number }[] = []): string {
  const hull = planHull(a.spec).map(p => { const l = Math.hypot(p.x, p.z) || 1; return { x: p.x * (1 + room / l), z: p.z * (1 + room / l) }; }), box = (o: { x: number; z: number; yaw?: number; w: number; d: number }) => { const c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: o.x + i * o.w / 2 * c + j * o.d / 2 * s, z: o.z - i * o.w / 2 * s + j * o.d / 2 * c })); };
  const t = w.tug, things = [...[...w.standing, ...also].map(o => ({ name: o.name, hull: box(o), x: o.x, z: o.z, r: 9 })), { name: w.driving || 'tug', hull: box({ x: t.body.pos.x, z: t.body.pos.z, yaw: t.body.yaw, w: t.spec.length, d: t.spec.width }), x: t.body.pos.x, z: t.body.pos.z, r: 9 }, ...w.aircraft.filter(q => q !== a && Math.abs(q.body.pos.x) < 150).map(q => ({ name: q.id, hull: planHull(q.spec).map(p => toWorld(p, q.pose)), x: q.body.pos.x, z: q.body.pos.z, r: q.radius }))].filter(o => !skip.includes(o.name));
  for (let i = 0; i < path.length; i += 6) { const p = path[i]; if (p.x > upTo) break; const near = things.filter(o => Math.hypot(o.x - p.x, o.z - p.z) < o.r + a.radius); if (!near.length) continue; const h = hull.map(q => toWorld(q, p)), hit = near.find(o => overlaps(h, o.hull)); if (hit) return hit.name; }
  return '';
}
/** Moves an aircraft along a path under its own power. It is a picture of a taxi, not a simulation: nothing is allowed in its way. */
export class Roll {
  private at = 0; speed = 0; done = false; private yaw0: number;
  constructor(private a: Aircraft, private path: Pose[], private top = 7) { this.yaw0 = path[0].yaw; a.parkingBrake = true; }
  step(dt: number) {
    if (this.done) return; const p = this.path, i = Math.min(p.length - 2, Math.floor(this.at)), f = this.at - i, q = p[i], n = p[i + 1], bend = Math.abs(n.yaw - q.yaw) > 1e-4; this.speed += clamp((bend ? 2.6 : this.top) - this.speed, -1.2 * dt, 0.55 * dt); this.at += this.speed * dt * 2;
    const yaw = q.yaw + (n.yaw - q.yaw) * f, x = q.x + (n.x - q.x) * f, z = q.z + (n.z - q.z) * f, rb = this.a.body.rb; rb.setTranslation({ x, y: rb.translation().y, z }, true); rb.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); this.a.body.load(); this.a.steer = bend ? 0.5 : 0; void this.yaw0;
    if (this.at >= p.length - 1) { this.done = true; put(this.a, { x: 900, z: 900, yaw: 0 }); }
  }
}
/** Sets an aircraft down somewhere else. */
export function put(a: Aircraft, p: Pose) { const rb = a.body.rb; rb.setTranslation({ x: p.x, y: rb.translation().y, z: p.z }, true); rb.setRotation({ x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); a.body.load(); }
