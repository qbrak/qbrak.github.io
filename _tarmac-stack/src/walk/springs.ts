import type * as THREE from 'three';
import { clamp } from '../engine/index.ts';
/** A soft body on four springs: it leans out of the bend, squats when it pulls away and dips when it brakes, and swings once or so afterwards. */
export class Springs {
  /** Right side down, and nose up, radians. */ roll = 0; pitch = 0; private dr = 0; private dp = 0; private pull = 0;
  /** `bend` is how hard it goes round to the left and `push` how hard it gathers speed, m/s². */
  step(dt: number, bend: number, push: number) { const n = Math.max(1, Math.ceil(dt / 0.01)), h = dt / n, f = 9, lim = (v: number, m: number) => clamp(v, -m, m); for (let i = 0; i < n; i++) { /* A knock is no pull: it goes through a little at a time. */ this.pull += (lim(push, 9) - this.pull) * Math.min(1, h * 14); this.dr += (f * f * (0.0105 * lim(bend, 8) - this.roll) - 2 * 0.42 * f * this.dr) * h; this.dp += (f * f * (0.0042 * this.pull - this.pitch) - 2 * 0.42 * f * this.dp) * h; this.roll += this.dr * h; this.pitch += this.dp * h; } }
}
/** Lean a body about a point just above the axles. */ export const sway = (o: THREE.Object3D, roll: number, pitch: number) => { o.rotation.set(roll, 0, pitch); o.position.set(0, -0.38, 0).applyEuler(o.rotation).y += 0.38; o.updateMatrix(); o.updateMatrixWorld(); };
