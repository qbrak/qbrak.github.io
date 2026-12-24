import type RAPIER from '@dimforge/rapier3d-compat';
import { collisionParts, headX, noseX, tailX } from './airframe.ts';
import { BodyState, makeTyre, solveTyre, supportTyre, windTyre, type Tyre } from './body.ts';
import { clamp, quatFromYaw, rad, v3, type V3 } from './math.ts';
import type { AircraftSpec, Surface, TugSpec } from './specs.ts';

type R = typeof RAPIER;
export interface Pose { x: number; z: number; yaw: number }

function makeBody(R: R, world: RAPIER.World, pose: Pose, mass: number, com: V3, I: V3, sleep: boolean) {
  const d = R.RigidBodyDesc.dynamic().setTranslation(pose.x, 0, pose.z).setRotation(quatFromYaw(pose.yaw))
    .setAdditionalMassProperties(mass, com, I, { x: 0, y: 0, z: 0, w: 1 }).setCanSleep(sleep);
  return new BodyState(world.createRigidBody(d), mass, com, I);
}

/** Share of weight on the nose or tail wheel when empty (estimate). */
const NOSE_SHARE = { Pistons: 0.2, Turboprops: 0.13, Jets: 0.1, Airliners: 0.08 };

export class Aircraft {
  readonly body: BodyState; readonly nose: Tyre; readonly mains: Tyre[]; readonly parts = new Map<number, string>();
  readonly colliders: RAPIER.Collider[] = []; readonly outline: V3[]; readonly radius: number;
  /** Picks one of the type's paint jobs: any text, the same text always giving the same one. */ paint?: string; parkingBrake = true; /** 0..1, someone's feet on the brakes, as a share of the grip. */ pedal = 0;
  /** Nose wheel angle relative to the airframe, set by the towbar. */ steer = 0;
  constructor(R: R, world: RAPIER.World, readonly id: string, readonly spec: AircraftSpec, pose: Pose, readonly mass = spec.oew) {
    const noseShare = NOSE_SHARE[spec.group], s = spec, g = 9.81, sag = clamp(s.length * 0.005, 0.04, 0.14);
    const com = v3(noseShare * s.wheelbase, s.fuselage.centreY * 0.85, 0);
    const k = (r: number, d: number) => mass * (r * d / 2) ** 2;
    this.body = makeBody(R, world, pose, mass, com, v3(k(0.25, s.span), k(0.39, (s.span + s.length) / 2), k(0.38, s.length)), true);
    this.nose = makeTyre(v3(s.wheelbase, 0, 0), mass * g * noseShare, sag * 0.6, 0);
    this.mains = [-1, 1].map(z => makeTyre(v3(0, 0, z * s.track / 2), mass * g * (1 - noseShare) / 2, sag, s.gear.mainR * 0.35 + s.gear.axleGap * 0.55));
    const parts = collisionParts(s);
    for (const p of parts) {
      const desc = R.ColliderDesc.convexHull(new Float32Array(p.points.flatMap(q => [q.x, q.y, q.z])));
      if (!desc) throw new Error(`Bad hull: ${s.id} ${p.name}`);
      const c = world.createCollider(desc.setDensity(0).setFriction(0.35).setRestitution(0.05).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), this.body.rb);
      this.parts.set(c.handle, p.name); this.colliders.push(c);
    }
    this.outline = parts.flatMap(p => p.points);
    this.radius = Math.max(noseX(s), -tailX(s), s.span / 2) + 1;
  }
  get triangle() { return !!this.spec.taildragger; }
  /** World position of the towbar head: the nose gear axle, or midway between the main axles for a triangle bar. */
  get towPoint() { return this.body.world(v3(headX(this.spec), this.triangle ? this.spec.gear.mainR : this.spec.gear.noseR, 0)); }
  support(dt: number) { for (const t of [this.nose, ...this.mains]) windTyre(this.body, t, dt); for (const t of [this.nose, ...this.mains]) supportTyre(this.body, t, dt); }
  solveMains(surface: Surface, dt: number) {
    for (const t of this.mains) { t.brake = t.load * surface.mu * (this.parkingBrake ? 1 : this.pedal); solveTyre(this.body, t, surface.mu, surface.rolling, dt); }
  }
  /** Nose-up pitch in radians. */
  get pitch() { const q = this.body.rot; return Math.asin(clamp(2 * (q.x * q.y + q.w * q.z), -1, 1)); }
  /** True once the nose wheel has lifted and the aircraft is rocking back on its tail. */ tipped = false;
  get speed() { return Math.hypot(this.body.vel.x, this.body.vel.z); }
  get pose(): Pose { return { x: this.body.pos.x, z: this.body.pos.z, yaw: this.body.yaw }; }
}

/** Hand-picked gears, the same in forward and reverse: share of top speed and share of peak pull (estimate). */
export type Gear = 1 | 2 | 3;
export const GEARS: Record<Gear, { speed: number; pull: number }> = { 1: { speed: 0.11, pull: 1 }, 2: { speed: 0.24, pull: 0.6 }, 3: { speed: 0.5, pull: 0.32 } };
/** Seconds without drive while the gears change over. */
const SHIFT_TIME = 0.35;
/** How quickly full pedal builds speed, in m/s², when the pull is there to do it (estimate of a careful driver). */
export const PICK_UP = 0.28;

/** Engine speed at idle and held by the governor, rpm (estimates for a four-cylinder petrol tug), and how quickly the revs rise and fall, seconds. */
export const REVS = { idle: 800, top: 2500, rise: 0.22, fall: 0.35 };

/** Four-wheel drive, front-wheel steering. The engine pulls through a torque converter: the revs rise first and the pull follows. */
export class Tug {
  readonly body: BodyState; readonly wheels: Tyre[]; readonly collider: RAPIER.Collider;
  /** -1..1 pedal. The sign is the direction of travel. */ throttle = 0;
  /** 0..1 */ brake = 0;
  /** -1..1, positive steers left. */ steer = 0;
  /** Limits how fast full pedal will drive. */ speedLimit: number;
  /** Scales gear speeds. 1 is a careful ramp pace. */ pace = 1; /** m/s² at full pedal. */ pickUp = PICK_UP;
  private asked = 0; private trim = 0; private effort = 0; private inGear: Gear = 1; private shift = 0; steerAngle = 0;
  constructor(R: R, world: RAPIER.World, readonly spec: TugSpec, pose: Pose) {
    const s = spec, m = s.chassis + s.ballast, L2 = s.length ** 2, W2 = s.width ** 2, H2 = s.height ** 2;
    // Concrete lies low in the body and pulls the centre of gravity down with it.
    const com = v3(0, (s.chassis * s.height * 0.46 + s.ballast * s.height * 0.3) / m, 0);
    this.speedLimit = s.maxSpeed;
    this.body = makeBody(R, world, pose, m, com, v3((W2 + H2) * m / 12, (L2 + W2) * m / 12, (L2 + H2) * m / 12), false);
    const at = (fx: number, z: number) => makeTyre(v3(fx * s.wheelbase / 2, 0, z * s.track / 2), m * 9.81 / 4, 0.03, 0.08);
    this.wheels = [at(1, -1), at(1, 1), at(-1, -1), at(-1, 1)];
    const desc = R.ColliderDesc.cuboid(s.length / 2, (s.height - 0.3) / 2, s.width / 2).setTranslation(0, 0.3 + (s.height - 0.3) / 2, 0)
      .setDensity(0).setFriction(0.4).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    this.collider = world.createCollider(desc, this.body.rb);
  }
  /** Pintle position. end = 1 is the front bumper, -1 the rear. */
  hitch(end: 1 | -1) { return this.body.world(v3(end * (this.spec.length / 2 + 0.12), this.spec.hitchHeight, 0)); }
  get forwardSpeed() { const c = Math.cos(this.body.yaw), s = -Math.sin(this.body.yaw); return this.body.vel.x * c + this.body.vel.z * s; }
  get gear() { return this.inGear; }
  /** Changing gear cuts drive briefly, so the slack can run in or out. */
  set gear(g: Gear) { if (g !== this.inGear) { this.inGear = g; this.shift = SHIFT_TIME; } }
  /** Top speed in the current gear, in m/s. */
  get gearSpeed() { return Math.min(this.speedLimit, this.spec.maxSpeed * Math.min(1, GEARS[this.inGear].speed * this.pace)); }
  /** 0 at idle, 1 at the governor. */ private revs = 0;
  /** How hard the engine works, 0 to 1. */ get load() { return clamp(Math.abs(this.effort) / (this.spec.maxForce * GEARS[this.inGear].pull), 0, 1); }
/** Engine speed between idle (0) and the governor (1). It runs ahead of the wheels, climbs with them, and sags when the tug pulls hard and hardly moves. */
  get revShare() { const pace = clamp(Math.abs(this.forwardSpeed) / Math.max(0.1, this.gearSpeed), 0, 1); return Math.max(0.2 * pace, this.revs * (0.62 + 0.38 * pace) * (1 - 0.35 * this.load * (1 - pace))); }
  /** The same in rpm. */ get rpm() { return REVS.idle + (REVS.top - REVS.idle) * this.revShare; }
  get mass() { return this.body.mass; }
  /** True when the drive wheels have run out of grip. */
  get spinning() { return Math.abs(this.throttle) > 0.05 && this.wheels.filter(t => t.slip > 0.98).length >= 2; }
  get tractive() { return this.effort; }
  solve(surface: Surface, dt: number, freewheel = false) {
    const s = this.spec, v = this.forwardSpeed;
    const target = rad(s.maxSteer) * clamp(this.steer, -1, 1);
    this.steerAngle += clamp(target - this.steerAngle, -rad(38) * dt, rad(38) * dt);
    this.shift = Math.max(0, this.shift - dt); if (this.shift > 0) this.effort = 0;
    // The pedal asks for a speed, and that speed is approached gradually however light the load is.
    // It also caps the effort, which builds with a short lag. A heavy aircraft still gets the full pull.
    const foot = Math.abs(this.throttle); this.revs += (foot - this.revs) * Math.min(1, dt / (foot > this.revs ? REVS.rise / (s.response ?? 1) : REVS.fall)); const pedal = Math.sign(this.throttle) * Math.min(foot, this.revs * 1.1 + 0.04);
    const goalSpeed = pedal * this.gearSpeed, idle = Math.abs(this.throttle) < 0.02 || this.brake > 0.05;
    // Slowing down answers quicker than speeding up, so a lever pulled back while rolling checks the tug at once.
    const slowing = goalSpeed * v < 0 && Math.abs(v) > 0.05 || Math.abs(goalSpeed) < Math.abs(v) && Math.abs(this.asked) > Math.abs(goalSpeed), quick = s.response ?? 1, step = (slowing ? Math.max(this.pickUp * quick, 0.9) : this.pickUp * quick) * dt;
    if (slowing && Math.abs(this.asked) > Math.abs(v) && this.asked * v > 0) this.asked = v;
    if (idle) this.asked = v; else this.asked += clamp(goalSpeed - this.asked, -step, step);
    // The driver also feeds in what it takes to keep rolling: the tug's own drag at once, the load's drag by feel.
    const slow = this.asked - v; this.trim = idle || this.shift > 0 || freewheel ? 0 : clamp(this.trim + slow * 0.9 * dt, -0.45, 0.45);
    const roll = Math.sign(this.throttle) * surface.rolling * this.mass * 9.81 * (1 + 1.2 * Math.exp(-Math.abs(v) / 0.04));
    const want = roll + clamp(slow / (0.3 + 0.05 * this.gearSpeed) + this.trim, -1, 1) * (0.4 + 0.6 * Math.abs(pedal)) * Math.min(s.maxForce * GEARS[this.inGear].pull, s.power / Math.max(Math.abs(v), 0.3));
    const goal = freewheel || this.shift > 0 || this.brake > 0.05 || Math.abs(this.throttle) < 0.02 ? 0 : want;
    // Lifting off acts faster than pressing on, so speed settles instead of surging.
    this.effort += (goal - this.effort) * Math.min(1, dt / (goal * this.effort < 0 || Math.abs(goal) < Math.abs(this.effort) ? 0.12 : 0.45 / quick));
    const hold = Math.abs(this.throttle) < 0.02 && !freewheel ? 0.18 : 0;
    const wb = s.wheelbase, a = this.steerAngle;
    for (const t of this.wheels) windTyre(this.body, t, dt);
    for (const t of this.wheels) supportTyre(this.body, t, dt);
    this.wheels.forEach((t, i) => {
      const front = i < 2, z = i % 2 ? 1 : -1;
      // Ackermann: the inside wheel turns tighter. In a left turn (a > 0) that is the left wheel (z < 0).
      t.steer = !front || Math.abs(a) < 1e-4 ? 0 : Math.atan(wb / (wb / Math.tan(a) + z * s.track / 2));
      t.drive = this.effort / 4; t.brake = Math.max(this.brake, hold) * s.brakeForce / 4;
      solveTyre(this.body, t, surface.mu, surface.rolling, dt);
    });
  }
}
