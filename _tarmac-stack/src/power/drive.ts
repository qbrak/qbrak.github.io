import { BackSteer, clamp, headX, predictPath, rad, type Pose, type Towbar, type Tug } from '../engine/index.ts';

/** Top speeds in m/s, forwards and back. */ const AHEAD = 2.6, ASTERN = 1.1;
/** The drawbar is folded this far or more: backing up any further only makes it worse. */ const FOLDED = rad(62);
export interface Controls { steer: number; drive: number; brake: boolean }

/** A tug with the cart behind it: lever and wheel in, throttle and steering out. With `help`, the wheel steers the cart in reverse, and the tug works out the rest. */
export class CartDrive {
  /** The tug has really been put in reverse, not just touched the lever. */ backing = false; private back: BackSteer; private turned = 0; private folded = false;
  constructor(readonly tug: Tug, readonly bar: Towbar) { this.back = new BackSteer(bar); }
  /** Once a frame. Answers true at the moment the drawbar folds. */
  step(dt: number, c: Controls, help = true, stop = false): boolean {
    const t = this.tug, ask = stop ? 0 : c.drive, turn = stop ? 0 : c.steer, v = t.forwardSpeed, against = ask * v < 0 && Math.abs(v) > 0.12, soft = (v: number, to: number, r: number) => v + clamp(to - v, -r * dt, r * dt);
    const way = ask < -0.05 ? -1 : ask > 0.05 ? 1 : 0; this.turned = way && (way < 0) !== this.backing ? this.turned + dt : 0; if (this.turned > 0.22 && Math.abs(v) < 0.5) { this.backing = way < 0; this.turned = 0; this.back.reset(); }
    t.pace = 2; t.pickUp = 0.7; t.speedLimit = this.backing ? ASTERN : AHEAD; t.throttle = soft(t.throttle * ask < 0 ? 0 : t.throttle, ask, Math.abs(ask) > Math.abs(t.throttle) ? 1.4 : 4); t.brake = stop || c.brake ? 1 : against ? 0.7 : ask === 0 ? 0.3 : 0;
    t.steer = this.backing && help && !stop ? this.back.steer(turn, v * dt) : soft(t.steer, turn, 2.4); const fold = Math.abs(this.bar.tugAngle); if (this.backing && fold > FOLDED && v < -0.05) { if (!this.folded) { this.folded = true; return true; } } else if (fold < FOLDED * 0.6) this.folded = false; return false;
  }
  /** Ground track of the cart for the steering as it is held now. */
  route(turn: number, help = true): Pose[] {
    const way: Pose[] = [], a = this.bar.aircraft, L = headX(a.spec); if (this.backing && help) { let { x, z, yaw } = a.pose, d = a.steer; const to = -turn * 0.5; for (let i = 0; i <= 45; i++) { way.push({ x, z, yaw }); d += clamp(to - d, -0.06, 0.06); x -= Math.cos(yaw) * Math.cos(d) * 0.2; z += Math.sin(yaw) * Math.cos(d) * 0.2; yaw -= Math.sin(d) / L * 0.2; } }
    else for (const p of predictPath(this.bar, this.tug.steerAngle, this.backing ? -1 : 1, this.backing ? 5 : 9)) way.push(p.aircraft); return way;
  }
}
