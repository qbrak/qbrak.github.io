import { clamp, rad, wrap, type Pose, type Towbar, type TowWorld } from '../engine/index.ts';

/**
 * Drives the tug for the training films. It only works the wheel and the lever, so what a film shows is what the physics does.
 *
 * Pushing a bar is unstable: left alone it folds. With `d` the angle of the nose wheel, `f` the fold at the ring, `v` the speed, `B` the length of the
 * bar and `W` the wheelbase: d' = v (sin d / W - sin f / B), and the fold follows the tug's own turning. Both are steered in turn, the fold first.
 */
export class Pilot {
  constructor(readonly w: TowWorld) {}
  private get bar(): Towbar | null { return this.w.hooked; }
  /** Drive at `v` m/s, forward (pushing) if positive. */
  speed(v: number) {
    const t = this.w.tug, now = t.forwardSpeed; t.gear = Math.abs(v) > 0.3 ? 2 : 1; t.pace = 2; t.pickUp = 0.5; t.speedLimit = Math.max(0.05, Math.abs(v)); t.throttle = Math.abs(v) < 0.02 ? 0 : clamp(Math.sign(v) * 0.75, -1, 1);
    t.brake = Math.abs(v) < 0.02 || now * v < -0.01 || Math.abs(now) > Math.abs(v) + 0.15 ? 0.22 : 0;
  }
  /** Hold the nose wheel at `angle` radians while moving in direction `dir` (1 pushes, -1 pulls). */
  bend(angle: number, dir: 1 | -1, keen = 0.55) {
    const b = this.bar; if (b) this.w.tug.steer = this.wheel(b, angle, dir, keen);
  }
  /** Where the steering has to be for that, from -1 (right) to 1 (left). */
  private wheel(b: Towbar, angle: number, dir: 1 | -1, keen: number, quick = 1.5) {
    const t = this.w.tug, a = b.aircraft, B = b.spec.length, W = a.spec.wheelbase, d = a.steer, f = wrap(t.body.yaw - b.yaw - Math.PI);
    const want = Math.asin(clamp(B * (Math.sin(d) / W + dir * keen * (d - angle)), -0.6, 0.6)), s = Math.atan(-t.spec.wheelbase * (Math.sin(f) / B + dir * quick * (f - want)));
    return clamp(s / rad(t.spec.maxSteer), -1, 1);
  }
  /** Move the aircraft along the line through `to` that points along `to.yaw`: tail first when pushing, nose first when pulling. Returns the distance still to go. */
  along(to: Pose, dir: 1 | -1, most = 0.6) {
    const b = this.bar; if (!b) return 0; const q = this.course(b, to, dir, most); this.bend(q.angle, dir); return q.left;
  }
  /** The angle of the nose wheel that brings it onto that line, and the distance to go. */
  private course(b: Towbar, to: Pose, dir: 1 | -1, most: number, /** Give a long aircraft the metres it needs to answer, or it weaves. */ patient = false) {
    const a = b.aircraft, p = a.pose, c = Math.cos(to.yaw), s = -Math.sin(to.yaw), dx = p.x - to.x, dz = p.z - to.z, side = dx * s - dz * c, off = wrap(p.yaw - to.yaw), max = rad(a.spec.maxTowAngle) * most, turn = patient ? Math.min(0.25, 1.5 / a.spec.wheelbase) : 0.45, lean = Math.min(/* A person is late. Led straight at the line they come out on its other side, so they get the long way across. */ patient ? 0.04 : 0.09, turn / 3.5);
    // Off to one side: aim back at the line, never more than 17 degrees across it.
    const aim = clamp(dir * side * lean, -0.3, 0.3); return { angle: clamp(dir * a.spec.wheelbase * turn * (off - aim), -max, max), left: dir * (dx * c + dz * s) };
  }
  /** What an instructor in the next seat would say about parking at `to`: which way to drive, and where the steering belongs now. */
  advise(to: Pose) {
    const b = this.bar!, p = b.aircraft.pose, /* Anything bigger than a small twin starts to weave, and folds the tug, when it is hurried. */ long = b.aircraft.spec.wheelbase > 3, dir = (to.x - p.x) * Math.cos(to.yaw) - (to.z - p.z) * Math.sin(to.yaw) > 0 ? -1 : 1, q = this.course(b, to, dir, long ? 0.45 : 0.25, true); return { drive: dir as 1 | -1, wheel: this.wheel(b, q.angle, dir, long ? 0.4 : 0.5, 0.7), left: q.left };
  }
  /** The same for driving up to a towbar. `ahead` is how far it still is. Null: too far to one side for the distance left. */
  approach(b: Towbar) {
    const r = b.closestRing, far = Math.max(0.3, r.ahead), off = -r.crooked; if (Math.abs(r.left) > 0.012 + Math.max(0, r.ahead) * 0.3) return null;
    // Turn towards the rings twice as far as they are off, so that the tug has straightened out again by the time it is there.
    return { wheel: clamp((2 * r.left / far + off) * 2.2, -1, 1), ahead: r.ahead };
  }
}
