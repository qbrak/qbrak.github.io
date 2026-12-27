import type * as THREE from 'three';
import { clamp } from '../engine/index.ts';
/** A soft body on four springs: it leans out of the bend, squats when it pulls away and dips when it brakes, and swings once or so afterwards. */
export class Springs {
  /** Right side down, and nose up, radians. */ roll = 0; pitch = 0; private dr = 0; private dp = 0; private pull = 0;
  /** `bend` is how hard it goes round to the left and `push` how hard it gathers speed, m/s². */
  step(dt: number, bend: number, push: number) { const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n, f = 9, lim = (v: number, m: number) => clamp(v, -m, m); for (let i = 0; i < n; i++) { /* A knock is no pull: it goes through a little at a time. */ this.pull += (lim(push, 9) - this.pull) * Math.min(1, h * 14); this.dr += (f * f * (0.0105 * lim(bend, 8) - this.roll) - 2 * 0.42 * f * this.dr) * h; this.dp += (f * f * (0.0042 * this.pull - this.pitch) - 2 * 0.42 * f * this.dp) * h; this.roll += this.dr * h; this.pitch += this.dp * h; } }
}
/** Lean a body about a point just above the axles. */ export const sway = (o: THREE.Object3D, roll: number, pitch: number) => { o.rotation.set(roll, 0, pitch); o.position.set(0, -0.38, 0).applyEuler(o.rotation).y += 0.38; o.updateMatrix(); o.updateMatrixWorld(); };
/** How rough the ramp is under a wheel, metres up or down: old asphalt with low waves and a grain on top. The same place is always the same. */
export function rough(x: number, z: number) {
  const n = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) - 0.5; }, at = (u: number, v: number) => { const i = Math.floor(u), j = Math.floor(v), e = (t: number) => t * t * (3 - 2 * t), a = e(u - i), b = e(v - j); return (n(i, j) * (1 - a) + n(i + 1, j) * a) * (1 - b) + (n(i, j + 1) * (1 - a) + n(i + 1, j + 1) * a) * b; };
  return at(x / 1.9, z / 1.9) * 0.02 + at(x / 0.55 + 40, z / 0.55) * 0.006;
}
/** What the road does to a body: it follows the ground under its two axles, a little late and rounded off, and the more the faster it goes. Standing still it lies level. */
export class Road {
  /** Metres up, and nose up in radians. */ up = 0; tip = 0; private a = 0; private b = 0;
  /** Ground under the front and the back axle, `v` in m/s and `base` between the axles. `soft` is how much of it gets through, 0 to 1. */
  step(dt: number, front: number, back: number, v: number, base: number, soft: number) { const k = 1 - Math.exp(-dt * 16), g = soft * clamp(Math.abs(v) / 4, 0, 1); this.a += (front * g - this.a) * k; this.b += (back * g - this.b) * k; this.up = (this.a + this.b) / 2; this.tip = (this.a - this.b) / base; }
}
/** Everything that sits on the wheels of something with an engine: it leans out of a bend, dips when it brakes, and rides over the ramp. `root` stands on the ground, and `soft` is 1 for a car. */
export class Carriage {
  private springs = new Springs(); private road = new Road(); private was = 0; /** Somebody who gets sick from moving pictures has said so. */ private calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private root: THREE.Object3D, private body: THREE.Object3D, /** Where the axles are, ahead of the middle. */ private front: number, private rear: number, private soft: number) {}
  update(dt: number, v: number, steer: number) {
    if (dt <= 0) return; const base = this.front - this.rear, s = this.springs, r = this.road, p = this.root.position, q = this.root.quaternion, fx = 1 - 2 * (q.y * q.y + q.z * q.z), fz = 2 * (q.x * q.z - q.w * q.y), under = (x: number) => rough(p.x + fx * x, p.z + fz * x);
    s.step(dt, v * v * Math.tan(steer) / base, (v - this.was) / dt); this.was = v; if (!this.calm) r.step(dt, under(this.front), under(this.rear), v, base, this.soft); sway(this.body, s.roll * this.soft, s.pitch * this.soft + r.tip); this.body.position.y += r.up; this.body.updateMatrix(); this.body.updateMatrixWorld();
  }
  /** Still, for whoever looks out from inside. */ level() { sway(this.body, 0, 0); }
}
