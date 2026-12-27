import type RAPIER from '@dimforge/rapier3d-compat';
import { collisionParts, headX, heldBlades, noseX, tailX } from './airframe.ts';
import { BodyState, START, makeTyre, SLICK, slide, solveTyre, supportTyre, windTyre, under, type Tyre } from './body.ts';
import { clamp, quatFromYaw, rad, v3, type V3 } from './math.ts';
import type { AircraftSpec, Pedals, Surface, TugSpec } from './specs.ts';
import { REACH } from './towbar.ts';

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
  colliders: RAPIER.Collider[] = []; readonly outline: V3[]; readonly radius: number;
  /** Picks one of the type's paint jobs: any text, the same text always giving the same one. */ paint?: string; parkingBrake = true; /** 0..1, someone's feet on the brakes, as a share of the grip. */ pedal = 0; /** A job works on it on foot: that job sets its own chocks, and the propellers can turn. Set before it is drawn. */ get served() { return this.serviced; } set served(on: boolean) { this.serviced = on; this.free(); } private serviced = false;
  /** Nose wheel angle relative to the airframe, set by the towbar. */ steer = 0;
  constructor(R: R, world: RAPIER.World, readonly id: string, readonly spec: AircraftSpec, pose: Pose, readonly mass = spec.oew) {
    const noseShare = spec.noseShare ?? NOSE_SHARE[spec.group], s = spec, g = 9.81, sag = clamp(s.length * 0.005, 0.04, 0.14);
    const com = v3(noseShare * s.wheelbase, s.fuselage.centreY * 0.85, 0);
    const k = (r: number, d: number) => mass * (r * d / 2) ** 2;
    this.body = makeBody(R, world, pose, mass, com, v3(k(0.25, s.span), k(0.39, (s.span + s.length) / 2), k(0.38, s.length)), true);
    this.nose = makeTyre(v3(s.wheelbase, 0, 0), mass * g * noseShare, sag * 0.6, 0);
    this.mains = [-1, 1].map(z => makeTyre(v3(0, 0, z * s.track / 2), mass * g * (1 - noseShare) / 2, sag, s.gear.mainR * 0.35 + s.gear.axleGap * 0.55));
    for (const t of [this.nose, ...this.mains]) t.start = START.aircraft;
    const parts = collisionParts(s), blades = heldBlades(s);
    for (const p of [...parts, ...blades]) {
      const desc = R.ColliderDesc.convexHull(new Float32Array(p.points.flatMap(q => [q.x, q.y, q.z])));
      if (!desc) throw new Error(`Bad hull: ${s.id} ${p.name}`);
      const c = world.createCollider(desc.setDensity(0).setFriction(0.35).setRestitution(0.05).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), this.body.rb);
      this.parts.set(c.handle, p.name); this.colliders.push(c); if (blades.includes(p)) this.blades.push(c); else if (blades.length && p.name.endsWith('propeller')) this.discs.push(c);
    }
    this.free();
    this.outline = parts.flatMap(p => p.points);
    this.radius = Math.max(noseX(s), -tailX(s), s.span / 2) + 1;
  }
  get triangle() { return !!this.spec.taildragger; }
  /** World position of the towbar head: the nose gear axle, or midway between the main axles for a triangle bar. */
  get towPoint() { return this.body.world(v3(headX(this.spec), this.triangle ? this.spec.gear.mainR : this.spec.gear.noseR, 0)); }
  support(dt: number) { for (const t of [this.nose, ...this.mains]) windTyre(this.body, t, dt); slide(this.body, dt); for (const t of [this.nose, ...this.mains]) supportTyre(this.body, t, dt); }
  solveMains(surface: Surface, dt: number) {
    for (const t of this.mains) { const s = under(surface, this.body, t); t.brake = t.load * s.mu * (this.parkingBrake ? 1 : this.pedal); solveTyre(this.body, t, s.mu, s.rolling, dt, undefined, s.slide); }
  }
  /** Nose-up pitch in radians. */
  get pitch() { const q = this.body.rot; return Math.asin(clamp(2 * (q.x * q.y + q.w * q.z), -1, 1)); }
  /** True once the nose wheel has lifted and the aircraft is rocking back on its tail. */ tipped = false;
  get speed() { return Math.hypot(this.body.vel.x, this.body.vel.z); }
  get pose(): Pose { return { x: this.body.pos.x, z: this.body.pos.z, yaw: this.body.yaw }; }
  /** Its engines can run: the propellers are built so that they turn. Set it before the aircraft is drawn. */ get live() { return this.running; } set live(on: boolean) { this.running = on; this.free(); } private running = false;
  private readonly blades: RAPIER.Collider[] = []; private readonly discs: RAPIER.Collider[] = [];
  /** A turning propeller is hit anywhere in its circle, a strapped one only at its blades. */
  private free() { if (!this.blades.length) return; const turns = this.live || this.served, out = turns ? this.blades : this.discs, on = turns ? this.discs : this.blades; for (const c of out) c.setEnabled(false); for (const c of on) c.setEnabled(true); this.colliders = [...this.colliders.filter(c => !out.includes(c) && !on.includes(c)), ...on]; }
}

/** Three gears, picked by the driver. Each works forward and back, so that a higher one is also faster in reverse. */
export type Gear = 1 | 2 | 3;
/** Where the shift lever stands: reverse or forward in one of the gears. */
export type Lever = 'R' | Gear;
/** Share of top speed, share of peak pull, how briskly it gathers speed, and how hard it holds back with the pedal up (estimates). First is strong and holds the tug back, third comes on softly and coasts far. */
export interface Ratio { speed: number; pull: number; brisk: number; hold: number }
export const GEARS: Record<Gear, Ratio> = { 1: { speed: 0.11, pull: 1, brisk: 1, hold: 0.18 }, 2: { speed: 0.24, pull: 0.6, brisk: 0.85, hold: 0.15 }, 3: { speed: 0.5, pull: 0.32, brisk: 0.65, hold: 0.1 } };
/** The same going back. First is as quick as second forward: most of the work between airplanes is done in reverse. All three hold the tug back alike, because the wing walkers count on that. */
export const REVERSE: Record<Gear, Ratio> = { 1: { speed: 0.24, pull: 0.85, brisk: 1, hold: 0.18 }, 2: { speed: 0.36, pull: 0.6, brisk: 0.85, hold: 0.18 }, 3: { speed: 0.5, pull: 0.4, brisk: 0.65, hold: 0.18 } };
/** Seconds without drive while the gears change over. */
const SHIFT_TIME = 0.35, /** The same between forward and reverse. */ TURN_TIME = 0.25;
/** The gear that would suit the work better, or 0 when this one is right. */
export function betterGear(t: Tug, towing: boolean): Gear | 0 {
  const v = Math.abs(t.forwardSpeed), foot = Math.abs(t.throttle), top = t.gearSpeed; if (t.brake > 0.05 || t.forwardSpeed * t.throttle < 0) return 0;
  if (t.gear < 3 && foot > 0.75 && v > top * 0.85 && top < t.speedLimit * 0.99 && !(towing && t.throttle > 0)) return (t.gear + 1) as Gear;
  return t.gear > 1 && foot > 0.6 && v < top * 0.25 && t.load > 0.85 ? (t.gear - 1) as Gear : 0;
}
/** How quickly full pedal builds speed, in m/s², when the pull is there to do it (estimate of a careful driver). */
export const PICK_UP = 0.28;
/** How much quicker than that it goes, for a gear and a speed. With an airplane on the bar every gear starts gently, for the slack in the pins, and past a crawl a higher gear pulls away from a lower one. A tug by itself has nothing to be gentle with. */
export function haste(gear: Gear, speed: number, towing: boolean) {
  const u = clamp((Math.abs(speed) - 0.35) / 0.45, 0, 1), far = u * u * (3 - 2 * u); return towing ? [1, 1.18, 1.54][gear - 1] + far * [0, 0.9, 2.6][gear - 1] : [2, 3.2, 4.6][gear - 1];
}

/** Engine speed at idle and held by the governor, rpm (estimates for a four-cylinder petrol tug), and how quickly the revs rise and fall, seconds. */
export const REVS = { idle: 800, top: 2500, rise: 0.22, fall: 0.35 };

/** The rear tyres hold a little less on snow, so the tail goes before the nose. */ const TAIL = 0.93;
/** How much faster than the gear's speed spinning wheels get, m/s. */ const RACE = 1.2;
/** Most of the grip that slowing down by itself takes on snow. The rest is left for steering. */ export const EASED = 0.55;
/** The same once it slides: then the wheels roll nearly free, so that they find their hold again. */ const FREE = 0.12;
const topOf = (s: TugSpec, back: boolean) => (back ? s.reverse ?? s.maxSpeed : s.maxSpeed);
/** Four-wheel drive, front-wheel steering. The engine pulls through a torque converter: the revs rise first and the pull follows. */
export class Tug {
  readonly body: BodyState; readonly wheels: Tyre[]; readonly collider: RAPIER.Collider;
  /** -1..1 pedal. The sign is the direction of travel. */ throttle = 0;
  /** 0..1 */ brake = 0; /** Nobody's boot is on the brake: it slows down by itself, and never so hard that the wheels lock on snow, unless somebody stands in the way. */ eased = false;
  /** -1..1, positive steers left. */ steer = 0;
  /** Limits how fast full pedal will drive. */ speedLimit: number;
  /** Scales gear speeds. 1 is a careful ramp pace. */ pace = 1; /** m/s² at full pedal. */ pickUp = PICK_UP;
  private asked = 0; private trim = 0; private effort = 0; private inGear: Gear = 1; private shift = 0; /** Seconds that it has pulled without moving. */ private vain = 0; steerAngle = 0;
  constructor(R: R, world: RAPIER.World, readonly spec: TugSpec, pose: Pose) {
    const s = spec, m = s.chassis + s.ballast, L2 = s.length ** 2, W2 = s.width ** 2, H2 = s.height ** 2;
    // Concrete lies low in the body and pulls the centre of gravity down with it.
    const com = v3(0, (s.chassis * s.height * 0.46 + s.ballast * s.height * 0.3) / m, 0);
    this.speedLimit = s.maxSpeed;
    this.body = makeBody(R, world, pose, m, com, v3((W2 + H2) * m / 12, (L2 + W2) * m / 12, (L2 + H2) * m / 12), false);
    const ahead = s.axle ?? 0, at = (fx: number, z: number) => makeTyre(v3(ahead + fx * s.wheelbase / 2, 0, z * s.track / 2), m * 9.81 / 4 * (1 - fx * 2 * ahead / s.wheelbase), 0.03, 0.08);
    this.wheels = [at(1, -1), at(1, 1), at(-1, -1), at(-1, 1)];
    if (s.slides) this.wheels.forEach((t, i) => { t.grip = { tread: 0, loose: false, slid: 0, most: 0, share: i < 2 ? 1 : TAIL }; });
    const nose = s.hinge ?? s.length / 2 /* What swings in front is added by the machine itself. */, desc = R.ColliderDesc.cuboid((nose + s.length / 2) / 2, (s.height - 0.3) / 2, s.width / 2).setTranslation((nose - s.length / 2) / 2, 0.3 + (s.height - 0.3) / 2, 0)
      .setDensity(0).setFriction(0.4).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS);
    this.collider = world.createCollider(desc, this.body.rb);
  }
  /** Pintle position. end = 1 is the front bumper, -1 the rear. */
  hitch(end: 1 | -1) { return this.body.world(v3(end * (this.spec.length / 2 + REACH), this.spec.hitchHeight, 0)); }
  get forwardSpeed() { const c = Math.cos(this.body.yaw), s = -Math.sin(this.body.yaw); return this.body.vel.x * c + this.body.vel.z * s; }
  get gear() { return this.inGear; }
  /** Changing gear cuts drive briefly, so the slack can run in or out. */
  set gear(g: Gear) { if (g !== this.inGear) { this.inGear = g; if (!this.back) this.shift = SHIFT_TIME; } }
  private back = false;
  /** Where the lever stands. It follows the pedal into reverse and out of it. The gear stays as picked. */
  get lever(): Lever { return this.back ? 'R' : this.inGear; }
  private get ratio() { return (this.back ? REVERSE : GEARS)[this.inGear]; }
  /** Top speed in the current gear, in m/s. */
  get gearSpeed() { return Math.min(this.speedLimit, topOf(this.spec, this.back) * Math.min(1, this.ratio.speed * this.pace)); }
  /** 0 at idle, 1 at the governor. */ private revs = 0;
  /** How hard the engine works, 0 to 1. */ get load() { return clamp(Math.abs(this.effort) / (this.spec.maxForce * this.ratio.pull), 0, 1); }
/** Engine speed between idle (0) and the governor (1). It runs ahead of the wheels, climbs with them, and sags when the tug pulls hard and hardly moves. */
  get revShare() { const pace = clamp(Math.abs(this.forwardSpeed) / Math.max(0.1, this.gearSpeed), 0, 1); return Math.max(0.2 * pace, this.revs * (0.62 + 0.38 * pace) * (1 - 0.35 * this.load * (1 - pace))); }
  /** The same in rpm. */ get rpm() { return REVS.idle + (REVS.top - REVS.idle) * this.revShare; }
  get mass() { return this.body.mass; }
  /** True when the drive wheels have run out of grip. */
  get spinning() { return Math.abs(this.throttle) > 0.05 && this.wheels.filter(t => t.slip > 0.98).length >= 2; }
  /** How fast the treads slide over the ground, m/s, the fastest of the four. 0 while all of them hold. */ get sliding() { let m = 0; for (const t of this.wheels) if (t.grip) m = Math.max(m, t.grip.slid); return m; }
  /** The brakes hold the wheels still, but not the tug. */ get locked() { return this.brake > 0.05 && Math.abs(this.forwardSpeed) > 0.3 && this.wheels.filter(t => t.grip?.loose && Math.abs(t.grip.tread) < 0.1).length >= 2; }
  /** Speed of the treads of the front and of the rear wheels, m/s. */ get treads(): [number, number] { const v = this.forwardSpeed, w = this.wheels, of = (i: number) => ((w[i].grip?.loose ? w[i].grip!.tread : v) + (w[i + 1].grip?.loose ? w[i + 1].grip!.tread : v)) / 2; return [of(0), of(2)]; }
  get tractive() { return this.effort; }
  solve(surface: Surface, dt: number, freewheel = false) {
    const s = this.spec, v = this.forwardSpeed;
    const target = rad(s.maxSteer) * clamp(this.steer, -1, 1);
    this.steerAngle += clamp(target - this.steerAngle, -rad(38) * dt, rad(38) * dt);
    if (Math.abs(this.throttle) > 0.02 && this.throttle < 0 !== this.back) { this.back = this.throttle < 0; this.shift = Math.max(this.shift, TURN_TIME); /* It has stood pushing at something: the speed asked for in vain is forgotten, or it would go on pushing for seconds. */ if (this.vain > 1) this.asked = v; }
    this.vain = Math.abs(v) < 0.06 && Math.abs(this.throttle) > 0.02 ? this.vain + dt : 0;
    const g = this.ratio; this.shift = Math.max(0, this.shift - dt); if (this.shift > 0) this.effort = 0;
    // The pedal asks for a speed, and that speed is approached gradually however light the load is.
    // It also caps the effort, which builds with a short lag. A heavy aircraft still gets the full pull.
    const foot = Math.abs(this.throttle); this.revs += (foot - this.revs) * Math.min(1, dt / (foot > this.revs ? REVS.rise / (s.response ?? 1) : REVS.fall)); const pedal = Math.sign(this.throttle) * Math.min(foot, this.revs * 1.1 + 0.04);
    const goalSpeed = pedal * this.gearSpeed, idle = Math.abs(this.throttle) < 0.02 || this.brake > 0.05;
    // Slowing down answers quicker than speeding up, so a lever pulled back while rolling checks the tug at once.
    const slowing = goalSpeed * v < 0 && Math.abs(v) > 0.05 || Math.abs(goalSpeed) < Math.abs(v) && Math.abs(this.asked) > Math.abs(goalSpeed), quick = s.response ?? 1, step = (slowing ? Math.max(this.pickUp * quick, 0.9) : this.pickUp * quick * g.brisk) * dt;
    if (slowing && Math.abs(this.asked) > Math.abs(v) && this.asked * v > 0) this.asked = v;
    if (idle) this.asked = v; else this.asked += clamp(goalSpeed - this.asked, -step, step);
    // The driver also feeds in what it takes to keep rolling: the tug's own drag at once, the load's drag by feel.
    const slow = this.asked - v; this.trim = idle || this.shift > 0 || freewheel ? 0 : clamp(this.trim + slow * 0.9 * dt, -0.45, 0.45);
    let drag = surface.rolling; if (surface.at) { drag = 0; for (const t of this.wheels) drag += under(surface, this.body, t).rolling / 4; }
    const roll = Math.sign(this.throttle) * drag * this.mass * 9.81 * (1 + 1.2 * Math.exp(-Math.abs(v) / 0.04));
    const want = roll + clamp(slow / (0.3 + 0.05 * this.gearSpeed) + this.trim, -1, 1) * (0.4 + 0.6 * Math.abs(pedal)) * Math.min(s.maxForce * g.pull, s.power / Math.max(Math.abs(v), 0.3));
    const goal = freewheel || this.shift > 0 || this.brake > 0.05 || Math.abs(this.throttle) < 0.02 ? 0 : want;
    // Lifting off acts faster than pressing on, so speed settles instead of surging.
    this.effort += (goal - this.effort) * Math.min(1, dt / (goal * this.effort < 0 || Math.abs(goal) < Math.abs(this.effort) ? 0.12 : 0.45 / quick));
    const hold = Math.abs(this.throttle) < 0.02 && !freewheel ? g.hold : 0;
    const wb = s.wheelbase, a = this.steerAngle;
    for (const t of this.wheels) windTyre(this.body, t, dt); slide(this.body, dt);
    if (s.hinge !== undefined) { const c = Math.cos(a), n = Math.sin(a), x = wb / 2 - s.hinge; for (let i = 0; i < 2; i++) { const z = (i ? 1 : -1) * s.track / 2, at = this.wheels[i].at; at.x = s.hinge + x * c + z * n; at.z = -x * n + z * c; } }
    for (const t of this.wheels) supportTyre(this.body, t, dt);
    this.wheels.forEach((t, i) => {
      const front = i < 2, z = i % 2 ? 1 : -1;
      // Ackermann: the inside wheel turns tighter. In a left turn (a > 0) that is the left wheel (z < 0).
      t.steer = !front || Math.abs(a) < 1e-4 ? 0 : s.hinge !== undefined ? a : Math.atan(wb / (wb / Math.tan(a) + z * s.track / 2));
      t.drive = this.effort / 4; t.brake = Math.max(this.brake, hold) * s.brakeForce / 4;
      const g = under(surface, this.body, t); if (t.grip) { t.grip.most = this.gearSpeed * Math.abs(this.throttle) + RACE; if (g.mu < SLICK && (this.eased || this.brake <= hold)) t.brake = Math.min(t.brake, (t.grip.loose ? FREE : EASED) * g.mu * t.load); }
      solveTyre(this.body, t, g.mu, g.rolling, dt, undefined, g.slide);
    });
  }
}

/** What the driver of any machine asks for. */
export interface Feet { /** -1..1, positive steers left. */ steer: number; /** -1..1, positive drives forward. */ drive: number; /** Foot on the brake. */ brake: boolean }
/** How the pedals of a tug are worked. A machine that differs says so in its spec. */
export const PEDALS: Pedals = { press: 0.6, lift: 2.5, brake: 3, against: 0.14, rolls: 0.15 };
/** What a job adds to that. */
export interface Orders {
  /** Pedal strength from the menu. 1 when left out. */ strength?: number; /** An airplane hangs on the bar, so everything comes on more gently. */ towing?: boolean;
  /** No faster than this, m/s, whatever the gear. */ limit?: number; /** Somebody else has the wheel, so it is taken as it is given. */ wheel?: boolean; /** How hard the machine brakes by itself, 0 to 1. */ check?: number; /** How fast the wheel is turned, shares of full lock a second. */ hands?: number;
}
/**
 * How anybody drives anything here, from the pushback tug to the fuel truck. Call it once a frame, before the world moves.
 * A boot on a pedal, not a switch: drive and brake come on over about a second and lift off quickly. The gear the driver picked sets the speed and how it is reached, and the machine's own numbers do the rest.
 */
export function drive(t: Tug, dt: number, ask: Feet, { strength = 1, towing = false, limit = t.spec.maxSpeed, wheel = false, check = 0, hands = 1.5 }: Orders = {}) {
  const p = t.spec.pedals ? { ...PEDALS, ...t.spec.pedals } : PEDALS, ease = (v: number, to: number, r: number) => v + clamp(to - v, -r * dt, r * dt), go = ask.drive, v = t.forwardSpeed, against = go * v < 0 && Math.abs(v) > p.rolls, own = Math.max(check, against ? p.against : 0);
  t.throttle = ease(t.throttle * go < 0 ? 0 : t.throttle, go, Math.abs(go) > Math.abs(t.throttle) ? p.press : p.lift); const lock = p.side ? Math.min(1, Math.atan(p.side * t.spec.wheelbase / Math.max(0.5, v * v)) / rad(t.spec.maxSteer)) : 1; t.steer = wheel ? ask.steer : ease(t.steer, clamp(ask.steer, -lock, lock), hands);
  t.pace = strength; t.pickUp = p.pickUp ?? PICK_UP * strength * haste(t.gear, v, towing); t.speedLimit = limit;
  // With the lever pulled against the way it rolls the machine brakes itself, more gently than with the pedal.
  const boot = (p.most ?? 1) * (p.soft && /* Once it stands, the boot holds it. */ Math.abs(v) > 0.05 ? Math.min(1, 0.3 + 0.7 * Math.abs(v) / p.soft) : 1);
  t.brake = ask.brake || own ? Math.min(ask.brake ? towing ? 0.7 : Math.max(boot, own) : own, t.brake + dt * (ask.brake && towing ? 0.6 : towing ? 1.2 : p.brake)) : 0; t.eased = !ask.brake && check < 1;
}
