import RAPIER from '@dimforge/rapier3d-compat';
import { headX } from './airframe.ts';
import { add, cross, len, quatFromYaw, sub, v3, type V3 } from './math.ts';
import { AIRCRAFT, SURFACES, TUGS, styledTug, type AircraftSpec, type Surface, type TugSpec, type TugStyle } from './specs.ts';
import { Towbar, type HitchEvent } from './towbar.ts';
import { Aircraft, Tug, type Gear, type Pose } from './vehicles.ts';
import { Door, type DoorSpec, type DoorState } from './door.ts';

export interface Obstacle { x: number; z: number; yaw?: number; w: number; d: number; h: number; name: string }
export type WorldEvent =
  | { type: 'contact'; a: string; b: string; partA: string; partB: string; speed: number; at: V3 }
  | { type: 'tail-tip'; aircraft: string }
  | (HitchEvent & { aircraft: string });
export interface Clearance { distance: number; from: V3; to: V3; a: string; b: string; partA: string; partB: string }
export interface SavedState { aircraft: { id: string; type: string; mass: number; pose: Pose; steer: number; brake: boolean; paint?: string }[]; tug: { type: string; style?: TugStyle; ballast: number; gear?: Gear; pose: Pose }; hooked: string | null; surface: string; extraPlay: number; door?: DoorState }

export const STEP = 1 / 240;
let ready: Promise<void> | null = null;

/** The simulation. No rendering or DOM: it runs the same in a browser, a worker, Node or a test. */
export class TowWorld {
  static async create() { await (ready ??= RAPIER.init() as Promise<void>); return new TowWorld(); }
  readonly physics = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  readonly aircraft: Aircraft[] = []; readonly bars = new Map<string, Towbar>();
  readonly obstacles: Obstacle[] = [];
  tug!: Tug; surface: Surface = SURFACES.dry; time = 0;
  private play = 0; private acc = 0; private queue = new RAPIER.EventQueue(true); private events: WorldEvent[] = [];
  private owner = new Map<number, { id: string; part: string; body?: Aircraft | Tug }>();
  private constructor() {
    this.physics.timestep = STEP;
    const g = this.physics.createCollider(RAPIER.ColliderDesc.cuboid(2000, 1, 2000).setTranslation(0, -1.02, 0));
    this.owner.set(g.handle, { id: 'ground', part: 'tarmac' });
  }
  addAircraft(id: string, type: string | AircraftSpec, pose: Pose, mass?: number) {
    if (this.aircraft.some(a => a.id === id)) throw new Error(`Aircraft id already used: ${id}`);
    const spec = typeof type === 'string' ? AIRCRAFT[type] : type; if (!spec) throw new Error(`Unknown aircraft: ${type}`);
    const a = new Aircraft(RAPIER, this.physics, id, spec, pose, mass); this.aircraft.push(a);
    for (const [h, part] of a.parts) this.owner.set(h, { id, part, body: a });
    if (this.tug) this.bars.set(id, new Towbar(a, this.tug));
    this.extraPlay = this.play;
    return a;
  }
  setTug(type: string | TugSpec, pose: Pose) {
    const spec = typeof type === 'string' ? TUGS[type] : type; if (!spec) throw new Error(`Unknown tug: ${type}`);
    if (this.tug) { this.owner.delete(this.tug.collider.handle); this.physics.removeRigidBody(this.tug.body.rb); }
    this.tug = new Tug(RAPIER, this.physics, spec, pose);
    this.owner.set(this.tug.collider.handle, { id: 'tug', part: 'tug', body: this.tug });
    this.bars.clear(); for (const a of this.aircraft) this.bars.set(a.id, new Towbar(a, this.tug));
    this.extraPlay = this.play;
    return this.tug;
  }
  /** Change the concrete on board, keeping position and hook. */
  setBallast(kg: number) {
    const t = this.tug.body, gear = this.tug.gear, id = this.hooked?.aircraft.id;
    this.setTug({ ...this.tug.spec, ballast: kg }, { x: t.pos.x, z: t.pos.z, yaw: t.yaw }); this.tug.gear = gear; if (id) this.bars.get(id)!.hook();
  }
  addObstacle(o: Obstacle) {
    const c = this.physics.createCollider(RAPIER.ColliderDesc.cuboid(o.w / 2, o.h / 2, o.d / 2).setTranslation(o.x, o.h / 2, o.z).setRotation(quatFromYaw(o.yaw ?? 0)));
    this.owner.set(c.handle, { id: o.name, part: o.name }); this.obstacles.push(o);
  }
  /** The hangar door, where the job has one. */ door: Door | null = null;
  addDoor(spec: DoorSpec, s?: DoorState) { return this.door = new Door(this, spec, s); }
  /** Something solid that is moved from outside, such as a door. */
  adopt(shape: RAPIER.ColliderDesc, name: string) { const c = this.physics.createCollider(shape); this.owner.set(c.handle, { id: name, part: name }); return c; }
  /** Extra hook play for every bar, in metres of radius. */
  set extraPlay(m: number) { this.play = m; for (const b of this.bars.values()) b.extraPlay = m; }
  get extraPlay() { return this.play; }

  get hooked() { for (const b of this.bars.values()) if (b.hooked) return b; return null; }
  get hookable() { if (this.hooked) return null; for (const b of this.bars.values()) if (!b.stowed && (b.check(1).ok || b.check(-1).ok)) return b; return null; }
  /** The bar whose rings are lined up with the tug's ring closely enough for the pin to drop through. */
  get seated() { if (this.hooked) return null; for (const b of this.bars.values()) if (!b.stowed && b.closestRing.seated) return b; return null; }
  hook() { return this.hookable?.hook() ?? false; }
  unhook() { this.hooked?.unhook(); }

  /** Advance by real elapsed time using fixed steps. Returns the number of steps taken. */
  advance(seconds: number, maxSteps = 24) {
    this.acc += seconds; let n = 0;
    while (this.acc >= STEP && n < maxSteps) { this.step(); this.acc -= STEP; n++; }
    if (n === maxSteps) this.acc = 0;
    return n;
  }
  step() {
    const hooked = this.hooked;
    this.tug.body.load();
    const awake = this.aircraft.filter(a => { const b = this.bars.get(a.id)!; if (hooked?.aircraft === a || !hooked && !b.stowed && b.touching) a.body.rb.wakeUp(); return !a.body.rb.isSleeping(); });
    for (const a of awake) a.body.load();
    this.tug.solve(this.surface, STEP, hooked?.aligning ?? false);
    for (const a of awake) { a.support(STEP); a.solveMains(this.surface, STEP); this.bars.get(a.id)!.solve(this.surface, STEP); }
    for (const a of awake) a.body.flush(false);
    this.tug.body.flush(true);
    for (const b of this.bars.values()) while (b.events.length) this.events.push({ ...b.events.shift()!, aircraft: b.aircraft.id });
    this.physics.step(this.queue);
    this.queue.drainCollisionEvents((h1, h2, started) => { if (started) this.contact(h1, h2); });
    this.tug.body.load(); for (const a of awake) a.body.load();
    for (const a of awake) {
      const up = !a.triangle && a.nose.load === 0 && a.pitch > 0.05;
      if (up && !a.tipped) this.events.push({ type: 'tail-tip', aircraft: a.id });
      a.tipped = up;
    }
    this.time += STEP;
  }
  private contact(h1: number, h2: number) {
    const a = this.owner.get(h1), b = this.owner.get(h2);
    if (!a || !b || a.id === 'ground' || b.id === 'ground' || a.id === b.id) return;
    const hit = this.physics.getCollider(h1).contactCollider(this.physics.getCollider(h2), 0.5);
    const at = hit ? { ...hit.point1 } : v3();
    // Body mirrors still hold the velocities from just before the impact.
    const vel = (o: typeof a) => o.body ? add(o.body.body.vel, cross(o.body.body.ang, sub(at, o.body.body.com))) : v3();
    this.events.push({ type: 'contact', a: a.id, b: b.id, partA: a.part, partB: b.part, speed: len(sub(vel(a), vel(b))), at });
  }
  drainEvents() { const e = this.events; this.events = []; return e; }

  /** Closest gap between an aircraft and anything else, up to `range` metres. Uses true 3D shapes, so a wing can pass over a tailplane. */
  clearance(a: Aircraft, range = 12, others = this.aircraft): Clearance | null {
    let best: Clearance | null = null;
    const test = (c1: RAPIER.Collider, c2: RAPIER.Collider) => {
      const r = c1.contactCollider(c2, best ? Math.max(0.001, best.distance) : range);
      if (r && (!best || r.distance < best.distance)) {
        const o1 = this.owner.get(c1.handle)!, o2 = this.owner.get(c2.handle)!;
        best = { distance: r.distance, from: { ...r.point1 }, to: { ...r.point2 }, a: o1.id, b: o2.id, partA: o1.part, partB: o2.part };
      }
    };
    for (const o of others) {
      if (o === a || Math.hypot(o.body.pos.x - a.body.pos.x, o.body.pos.z - a.body.pos.z) > o.radius + a.radius + range) continue;
      for (const c1 of a.colliders) for (const c2 of o.colliders) test(c1, c2);
    }
    for (const [h, o] of this.owner) if (!o.body && o.id !== 'ground') for (const c1 of a.colliders) test(c1, this.physics.getCollider(h));
    return best;
  }
  save(): SavedState {
    return {
      aircraft: this.aircraft.map(a => ({ id: a.id, type: a.spec.id, mass: a.mass, pose: a.pose, steer: a.steer, brake: a.parkingBrake, ...(a.paint ? { paint: a.paint } : {}) })),
      tug: { type: this.tug.spec.id, style: this.tug.spec.style, ballast: this.tug.spec.ballast, gear: this.tug.gear, pose: { x: this.tug.body.pos.x, z: this.tug.body.pos.z, yaw: this.tug.body.yaw } },
      hooked: this.hooked?.aircraft.id ?? null, surface: this.surface.id, extraPlay: this.play, ...(this.door ? { door: this.door.save() } : {}),
    };
  }
  /** A place saved before hangars had doors comes back with the door open. */
  static async restore(s: SavedState, obstacles: Obstacle[] = [], door?: DoorSpec) {
    const w = await TowWorld.create(); w.surface = SURFACES[s.surface]; w.setTug({ ...styledTug(TUGS[s.tug.type], s.tug.style), ballast: s.tug.ballast }, s.tug.pose); w.tug.gear = s.tug.gear ?? 1;
    for (const a of s.aircraft) { const n = w.addAircraft(a.id, a.type, a.pose, a.mass); n.steer = a.steer; n.parkingBrake = a.brake; n.paint = a.paint; }
    obstacles.forEach(o => w.addObstacle(o)); if (door) w.addDoor(door, s.door ?? { open: 1, run: 0 }); w.extraPlay = s.extraPlay;
    w.physics.step(); if (s.hooked) w.bars.get(s.hooked)?.hook(true);
    return w;
  }
  dispose() { this.queue.free(); this.physics.free(); }
}

/** Tug pose that puts a pintle exactly in the eye of an aircraft parked at `pose` with the bar at `steer` radians. */
export function tugPoseFor(spec: AircraftSpec, tug: TugSpec, pose: Pose, steer = 0, end: 1 | -1 = 1): Pose {
  const r = spec.towbar.length + tug.length / 2 + 0.12, y = pose.yaw + steer;
  return {
    x: pose.x + Math.cos(pose.yaw) * headX(spec) + Math.cos(y) * r,
    z: pose.z - Math.sin(pose.yaw) * headX(spec) - Math.sin(y) * r, yaw: end === 1 ? y + Math.PI : y,
  };
}
