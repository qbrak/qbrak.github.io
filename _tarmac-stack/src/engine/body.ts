import type RAPIER from '@dimforge/rapier3d-compat';
import { add, clamp, cross, dot, heading, rotate, scale, sub, unrotate, v3, yawOf, type Quat, type V3 } from './math.ts';
import type { Surface } from './specs.ts';

/**
 * Local mirror of a Rapier body. Tyres and the tow hook are solved here, in sequence, at full precision;
 * Rapier then adds gravity and collisions and integrates.
 */
export class BodyState {
  pos = v3(); rot: Quat = { x: 0, y: 0, z: 0, w: 1 }; vel = v3(); ang = v3(); com = v3(); yaw = 0; /** What the slope of the ground does to it, m/s². Null on level ground. */ pull: { x: number; z: number } | null = null;
  private localCom: V3; private invI: V3; readonly invM: number;
  constructor(readonly rb: RAPIER.RigidBody, readonly mass: number, com: V3, readonly inertia: V3) {
    this.localCom = com; this.invM = 1 / mass; this.invI = v3(1 / inertia.x, 1 / inertia.y, 1 / inertia.z);
    this.load();
  }
  load() {
    this.pos = this.rb.translation(); this.rot = this.rb.rotation(); this.vel = this.rb.linvel(); this.ang = this.rb.angvel();
    this.com = add(this.pos, rotate(this.rot, this.localCom)); this.yaw = yawOf(rotate(this.rot, v3(1, 0, 0)));
  }
  flush(wake: boolean) { this.rb.setLinvel(this.vel, wake); this.rb.setAngvel(this.ang, wake); }
  world(p: V3) { return add(this.pos, rotate(this.rot, p)); }
  velAt(p: V3) { return add(this.vel, cross(this.ang, sub(p, this.com))); }
  private invITimes(t: V3) {
    const l = unrotate(this.rot, t);
    return rotate(this.rot, v3(l.x * this.invI.x, l.y * this.invI.y, l.z * this.invI.z));
  }
  impulse(j: V3, p: V3) {
    this.vel = add(this.vel, scale(j, this.invM));
    this.ang = add(this.ang, this.invITimes(cross(sub(p, this.com), j)));
  }
  yawImpulse(l: number) { this.ang = add(this.ang, this.invITimes(v3(0, l, 0))); }
  /** Inverse effective mass at point p along unit n. */
  invMassAt(p: V3, n: V3) { const c = cross(sub(p, this.com), n); return this.invM + dot(c, this.invITimes(c)); }
}

export interface Tyre {
  /** Local contact position with the suspension at rest (y = 0). */ at: V3;
  stiffness: number; damping: number; rest: number;
  /** Radius that turns pivoting on the spot into scrub friction. */ scrub: number;
  steer: number; drive: number; brake: number;
  /** Fore and aft give in the standing tyre, in metres. It holds a parked vehicle exactly where it stopped. */ stick: number; /** The same sideways, on a slope. */ bite: number; /** Extra drag to get rolling on a slope, as a share of the rolling drag. */ start: number;
  /** Outputs, for gauges and effects. */ load: number; slip: number; lateral: number;
  /** Set on a wheel that can lock and spin on a slippery surface. Left out, a tyre there only holds less. */ grip?: Grip;
}
/** A wheel that has a speed of its own once it slides. */
export interface Grip {
  /** Speed of its tread, m/s: 0 is locked, faster than the ground is spinning. */ tread: number; /** Its tread slides over the ground. */ loose: boolean; /** How fast it slides, m/s. */ slid: number;
  /** The engine turns it no faster than this, m/s. */ most: number; /** Share of the grip that this tyre has. */ share: number;
}
/**
 * Extra drag at rest. A tug has gears and a converter to turn over. An aircraft's wheels turn freely: a Q400 at Aberdeen started by itself on a slope of just
 * under 1 degree (1.7 %) once its brakes had leaked off, and was doing 5 knots after 70 m (AAIB Bulletin 10/2020, G-JECK). With 1.2 % rolling drag that
 * works out to the same speed and time, and the drag at rest has to be under 1.7 %. It is set to 1.6 % for every type, which is an estimate.
 * On level ground nothing can start by itself, and there everything keeps the drag it always had.
 */
export const START = { vehicle: 1.2, aircraft: 0.3 };
export function makeTyre(at: V3, staticLoad: number, sag: number, scrub: number): Tyre {
  const k = staticLoad / sag;
  return { at, stiffness: k, damping: 2 * 0.6 * Math.sqrt(k * staticLoad / 9.81), rest: sag, scrub, steer: 0, drive: 0, brake: 0, stick: 0, bite: 0, start: START.vehicle, load: 0, slip: 0, lateral: 0 };
}

/** The surface under one tyre. */ export const under = (s: Surface, b: BodyState, t: Tyre) => { if (!s.at) return s; const p = b.world(t.at); return s.at(p.x, p.z); };

/** Cornering stiffness per radian, as a multiple of tyre load (estimate). */
const CORNERING = 9;
const V_LOW = 0.25;
/** How briskly the standing tyre springs back, 1/s. */
const HOLD = 15;

/**
 * Suspension only. Call it for every tyre of a vehicle before any solveTyre: lifting one corner at a time gives the body a
 * passing tilt, and friction that reacts to that tilt makes a parked vehicle creep.
 */
export function supportTyre(b: BodyState, t: Tyre, dt: number) {
  const hub = b.world(t.at); t.load = Math.max(0, t.stiffness * (t.rest - hub.y) - t.damping * b.velAt(hub).y);
  if (t.load > 0) b.impulse(v3(0, t.load * dt, 0), hub);
}
/** The slope pulls. Call it between winding up the tyres and solving them, so that they hold against it in the same step. */
export function slide(b: BodyState, dt: number) { if (b.pull) b.vel = v3(b.vel.x + b.pull.x * dt, b.vel.y, b.vel.z + b.pull.z * dt); }
/** Winds up the standing tyre. Once per step for every tyre, before any impulse, so that all of them see the motion the vehicle really made. */
export function windTyre(b: BodyState, t: Tyre, dt: number) {
  if (t.load <= 0) { t.stick = t.bite = 0; return; }
  const hub = b.world(t.at), v = b.velAt(v3(hub.x, 0, hub.z)), f = heading(b.yaw + t.steer), vf = dot(v, f); t.stick += vf * dt;
  // Standing across a slope it does not creep sideways either. Rolling, that lets go within a centimetre.
  if (b.pull) t.bite = clamp((t.bite + (v.z * f.x - v.x * f.z) * dt) * Math.max(0, 1 - Math.abs(vf) * dt / 0.01), -0.004, 0.004);
}
/** Less friction than this, and a wheel that slides locks or spins. */ export const SLICK = 0.45;
/** Weight of a turning wheel, with what turns along, as a share of the load on it (estimate). */ const TURNS = 0.05;
/** Sliding slower than this the snow gives way instead of rubbing, m/s. */ const SOFT = 0.3;
/**
 * A wheel whose tread slides. The ground holds it with all it has, but only against the way it slides: locked, it slows the vehicle and does not steer it,
 * and spinning it does neither. So letting go of the pedal is what brings the steering back.
 */
function slideTyre(b: BodyState, t: Tyre, g: Grip, p: V3, f: V3, s: V3, vf: number, vs: number, cap: number, drag: number, dt: number) {
  const k = cap / Math.max(SOFT, Math.hypot(vf - g.tread, vs)), m = t.load / 9.81 * TURNS + k, push = t.drive * g.tread > 0 && Math.abs(g.tread) >= g.most ? 0 : t.drive;
  // Solved together with the grip, or it would shake: a wheel is light for what the ground does to it.
  const free = (g.tread * (m - k) + k * vf + push * dt) / m, stop = drag * dt / m; g.tread = Math.abs(free) <= stop ? 0 : free - Math.sign(free) * stop;
  const fore = -k * (vf - g.tread), lat = -Math.min(k, 0.4 / b.invMassAt(p, s)) * vs; g.slid = Math.hypot(vf - g.tread, vs); t.stick = t.bite = 0; t.slip = 1; t.lateral = lat / dt;
  b.impulse(add(scale(f, fore), scale(s, lat)), p);
}
/**
 * One tyre on flat ground: slip-angle side force, rolling drag with extra
 * breakaway drag at rest, brakes and drive, all limited by a friction circle. `slide` is what is left of the grip once it slips.
 */
export function solveTyre(b: BodyState, t: Tyre, mu: number, rolling: number, dt: number, offset?: V3, slide = 1) {
  const hub = b.world(t.at), p = v3(hub.x + (offset?.x ?? 0), 0, hub.z + (offset?.z ?? 0));
  const N = t.load;
  t.slip = 0; t.lateral = 0;
  if (N <= 0) { t.stick = t.bite = 0; return; }
  const f = heading(b.yaw + t.steer), s = v3(-f.z, 0, f.x), v = b.velAt(p), vf = dot(v, f), vs = dot(v, s);
  const mf = 0.4 / b.invMassAt(p, f), ms = 0.4 / b.invMassAt(p, s);
  const side = -(vs + t.bite * HOLD) * Math.min((CORNERING * N * dt) / Math.max(Math.abs(vf), V_LOW), ms);
  const drag = rolling * N * (1 + (b.pull ? t.start : START.vehicle) * Math.exp(-Math.abs(vf) / 0.04)) + t.brake;
  const give = drag * dt / (mf * HOLD); t.stick = clamp(t.stick, -give, give);
  let fore = t.drive * dt + clamp(-(vf + t.stick * HOLD) * mf, -drag * dt, drag * dt);
  let lat = side;
  const q = t.grip, slick = !!q && mu < SLICK, cap = mu * N * dt * (slick ? q.share : 1), mag = Math.hypot(fore, lat);
  if (q) {
    // It holds again once its tread goes along with the ground and nobody asks for more than there is.
    if (slick && (mag > cap || q.loose && Math.abs(vf - q.tread) > 0.15)) { if (!q.loose) { q.loose = true; q.tread = vf; } slideTyre(b, t, q, p, f, s, vf, vs, cap * slide, rolling * N + t.brake, dt); return; }
    q.loose = false; q.tread = vf; q.slid = 0;
  }
  if (mag > cap) { const k = cap * slide / mag; fore *= k; lat *= k; }
  t.slip = mag / cap; t.lateral = lat / dt;
  b.impulse(add(scale(f, fore), scale(s, lat)), p);
  if (t.scrub > 0) {
    const w = b.ang.y, limit = mu * N * t.scrub * Math.min(1, (Math.abs(w) * t.scrub * CORNERING) / Math.max(Math.abs(vf), 0.02));
    b.yawImpulse(clamp(-w * b.inertia.y * 0.2, -limit * dt, limit * dt));
  }
}
