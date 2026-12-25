import { clamp, heading, wrap, type Pose } from '../engine/index.ts';

/**
 * The lav cart behind the tug: four wheels, and a drawbar that turns the front axle. It rolls after the hitch without slipping,
 * so it cuts corners going forward and folds up going back, as a real one does. It has no weight for the tug.
 * Length, width and height are those of Tronair's 136 gallon cart (81 x 46 x 51 in); axles and drawbar are estimates.
 */
export const CART = { length: 2.06, width: 1.17, height: 1.3, bar: 1.05, wheelbase: 1.2, track: 0.98, wheelR: 0.2, holds: 136, blue: 68 };
/** Where the waste hose leaves it, in its own frame. */ export const OUTLET = { x: -1.05, y: 0.42, z: 0 };
/** How far the waste hose reaches over the ground, m: 15 ft of it, less the drop from the panel. The length is an estimate; a smaller Tronair cart has 10 ft. */ export const REACH = 4.2;
/** The drawbar or the front axle turned further than this is folded. */ const FOLD = 1.25;

export class Trailer {
  /** Middle of the cart, facing the tug. */ pose: Pose = { x: 0, z: 0, yaw: 0 }; /** Direction of the drawbar. */ bar = 0; rolled = 0; folded = false;
  private f = { x: 0, z: 0 }; private r = { x: 0, z: 0 };
  /** Stand straight behind a hitch. */
  set(hitch: { x: number; z: number }, yaw: number) { const h = heading(yaw); this.bar = yaw; this.f = { x: hitch.x - h.x * CART.bar, z: hitch.z - h.z * CART.bar }; this.r = { x: this.f.x - h.x * CART.wheelbase, z: this.f.z - h.z * CART.wheelbase }; this.rolled = 0; this.settle(); }
  /** All there is to know about where it is, to put it back there later. */ get state() { return { f: { ...this.f }, r: { ...this.r }, bar: this.bar }; }
  set state(s: { f: { x: number; z: number }; r: { x: number; z: number }; bar: number }) { this.f = { ...s.f }; this.r = { ...s.r }; this.bar = s.bar; this.folded = false; this.settle(); }
  private settle() { const yaw = Math.atan2(-(this.f.z - this.r.z), this.f.x - this.r.x); this.pose = { x: (this.f.x + this.r.x) / 2, z: (this.f.z + this.r.z) / 2, yaw }; }
  /** Angle of the front axle. */ get steer() { return wrap(this.bar - this.pose.yaw); }
  follow(hitch: { x: number; z: number }, tugYaw: number) {
    const f = { ...this.f }, r = { ...this.r }, was = this.pose.yaw, pull = (a: { x: number; z: number }, to: { x: number; z: number }, l: number) => { const dx = to.x - a.x, dz = to.z - a.z, d = Math.hypot(dx, dz) || 1; return { x: to.x - dx / d * l, z: to.z - dz / d * l }; };
    this.f = pull(f, hitch, CART.bar); this.bar = Math.atan2(-(hitch.z - this.f.z), hitch.x - this.f.x); this.r = pull(r, this.f, CART.wheelbase); this.settle();
    const h = heading(was); this.rolled += (this.r.x - r.x) * h.x + (this.r.z - r.z) * h.z; this.folded = Math.abs(this.steer) > FOLD || Math.abs(wrap(this.bar - tugYaw)) > FOLD;
  }
  /** How far it is folded, 0 to 1. */ fold(tugYaw: number) { return clamp(Math.max(Math.abs(this.steer), Math.abs(wrap(this.bar - tugYaw))) / FOLD, 0, 1); }
}
