import RAPIER from '@dimforge/rapier3d-compat';
import { drive, SLICK, SURFACES, TowWorld, type Gear, type Lever } from '../engine/index.ts';
import type { Block, P } from './place.ts';
import { Drive, light, ROAD, room, type Ask, type AtWheel, type Kind } from './rides.ts';
import type { Pose } from '../engine/index.ts';

/** How much earlier the driver of a tug starts to brake for somebody, s: the boot takes that long to come down on the pedal. */ const BOOT = 0.35;
/** Once it has braked for somebody, they have to be this much farther off before it goes on, m. */ const AGAIN = 0.3;
/** How high anything solid is taken to be, m. What is higher than a tug has been left out before. */ const TALL = 3;

/**
 * A tug that somebody on foot has climbed into. It is the tug of the job, in a small world of its own while the job stands still: the same physics, tyres, gears and `drive`.
 * Here is only what is different about being on foot: what is solid comes as outlines, and it stops by itself for people.
 */
export class TugDrive implements AtWheel {
  private readonly world = TowWorld.now(); private readonly tug; private solid = new Map<string, { c: RAPIER.Collider; b: Block }>();
  hit = 0; struck: Block | null = null; shy = false; /** Seconds since it last touched something: a bounce is no second knock. */ private apart = 9;
  constructor(readonly kind: Kind, readonly at: Pose) { const w = this.world; this.tug = w.setTug(kind.gears!, at); this.tug.gear = 3; this.tug.brake = 1; /* It settles on its springs. */ for (let i = 0; i < 60; i++) w.step(); }
  get v() { return this.tug.forwardSpeed; } get steer() { return this.tug.steerAngle; } get foot() { return Math.abs(this.tug.throttle); } get braking() { return this.tug.brake; }
  get gear() { return this.tug.gear; } set gear(g: Gear) { this.tug.gear = g; } get lever(): Lever { return this.tug.lever; }
  /** Top speed the way it goes now. */ get top() { return this.tug.gearSpeed; } /** How fast the engine turns, and how hard it works, 0 to 1. */ get engine() { return { share: this.tug.revShare, load: this.tug.load }; }
  get bend() { return this.v * this.tug.body.ang.y; }
  /** Its wheels lock and spin on snow, as in a job. */ get tread() { return this.tug.treads; } get slide() { const { vel, yaw } = this.tug.body; return -vel.x * Math.sin(yaw) - vel.z * Math.cos(yaw); }
  /** Metres each tread slid in the last step. */ readonly slid = [0, 0, 0, 0];
  step(dt: number, ask: Ask, solid: readonly Block[], people: readonly P[] = []) {
    this.hit = 0; this.struck = null; dt = Math.min(dt, 0.1); if (dt <= 0) return; const { world: w, tug: t } = this, s = t.spec, mu = ROAD.mu; this.wall(solid);
    w.surface = mu ? { ...SURFACES.dry, at: (x, z) => ({ ...SURFACES.dry, mu: Math.min(SURFACES.dry.mu, mu(x, z)), slide: mu(x, z) < SLICK ? 0.9 : 1 }) } : SURFACES.dry;
    // For people it brakes by itself.
    const v = t.forwardSpeed, way = Math.abs(v) > 0.05 ? Math.sign(v) : Math.sign(ask.go), stop = Math.min(s.brakeForce / t.mass, 9.81 * (mu?.(this.at.x, this.at.z) ?? 1)); this.shy = !!way && Math.abs(v) >= room(this.kind, this.at, way, v, stop, people, Math.abs(v) * BOOT + (this.shy ? AGAIN : 0));
    drive(t, dt, { drive: this.shy && ask.go * way > 0 ? 0 : ask.go, steer: ask.turn, brake: ask.brake }, { strength: ask.strength, check: this.shy ? 1 : 0 });
    w.advance(dt); t.wheels.forEach((q, i) => { this.slid[i] = (q.grip?.slid ?? 0) * dt; }); const { x, z } = t.body.pos; Object.assign(this.at, { x, z, yaw: t.body.yaw });
    this.apart += dt; for (const e of w.drainEvents()) if (e.type === 'contact') { const b = this.solid.get(e.a === 'tug' ? e.b : e.a)?.b; if (!b) continue; if (this.apart > 0.25 && e.speed > this.hit) { this.hit = e.speed; this.struck = b; } this.apart = 0; }
  }
  /** What is solid near by, put into its world. Only what is new or has moved is made again. */
  private wall(solid: readonly Block[]) {
    const { world: w, solid: had } = this, now = new Set<string>(), reach = Math.hypot(this.kind.l, this.kind.w) / 2 + 1;
    for (const b of solid) {
      if (b.pts.length < 3 || Math.hypot(b.x - this.at.x, b.z - this.at.z) > b.r + reach) continue; const key = b.pts.map(p => `${p.x.toFixed(3)},${p.z.toFixed(3)}`).join(' '); now.add(key); if (had.has(key)) continue;
      const c = RAPIER.ColliderDesc.convexHull(new Float32Array(b.pts.flatMap(p => [p.x, 0, p.z, p.x, TALL, p.z]))); if (c) had.set(key, { c: w.adopt(c, key), b });
    }
    for (const [key] of had) if (!now.has(key)) { w.removeObstacle(key); had.delete(key); }
  }
  dispose() { this.world.dispose(); }
}
/** Somebody takes the wheel. */
export const takeWheel = (k: Kind, at: Pose): AtWheel => (light(k) ? new Drive(k, at) : new TugDrive(k, at));
