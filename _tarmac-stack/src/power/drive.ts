import { BackSteer, clamp, drive, headX, predictPath, rad, type Pose, type Towbar, type Tug } from '../engine/index.ts';

/** With a bent drawbar the cart is backed up no faster than this, m/s. */ const BEND = 1.1;
/** The drawbar is folded this far or more: backing up any further only makes it worse. */ const FOLDED = rad(62);
export interface Controls { steer: number; drive: number; brake: boolean; strength?: number }

/** A tug with the cart behind it: lever and wheel in, throttle and steering out. With `help`, the wheel steers the cart in reverse, and the tug works out the rest. */
export class CartDrive {
  /** The tug has really been put in reverse, not just touched the lever. */ backing = false; private back: BackSteer; private turned = 0; private folded = false;
  constructor(readonly tug: Tug, readonly bar: Towbar) { this.back = new BackSteer(bar); }
  /** Once a frame. Answers true at the moment the drawbar folds. */
  step(dt: number, c: Controls, help = true, stop = false): boolean {
    const t = this.tug, ask = stop ? 0 : c.drive, turn = stop ? 0 : c.steer, v = t.forwardSpeed;
    const way = ask < -0.05 ? -1 : ask > 0.05 ? 1 : 0; this.turned = way && (way < 0) !== this.backing ? this.turned + dt : 0; if (this.turned > 0.22 && Math.abs(v) < 0.5) { this.backing = way < 0; this.turned = 0; this.back.reset(); }
    /* Straight back it goes as fast as the gear. In a bend a cart folds sooner than the wheel can follow, so the bend waits until it rolls slowly. */
    const helped = this.backing && help && !stop, bent = Math.abs(this.bar.tugAngle) + Math.abs(this.bar.aircraft.steer), limit = helped ? clamp(3.4 - 6 * Math.max(0, bent - 0.1) - 5 * Math.abs(turn), BEND, 3.4) : t.spec.maxSpeed, late = clamp((2 - Math.abs(v)) / 0.7, 0, 1);
    drive(t, dt, { drive: ask, steer: helped ? this.back.steer(turn * late, v * dt) : turn, brake: stop || c.brake }, { strength: c.strength, wheel: helped, limit, check: Math.abs(v) > limit + 0.15 ? 0.25 : 0 }); if (stop) t.brake = 1;
    const fold = Math.abs(this.bar.tugAngle); if (this.backing && fold > FOLDED && v < -0.05) { if (!this.folded) { this.folded = true; return true; } } else if (fold < FOLDED * 0.6) this.folded = false; return false;
  }
  /** Ground track of the cart for the steering as it is held now. */
  route(turn: number, help = true): Pose[] {
    const way: Pose[] = [], a = this.bar.aircraft, L = headX(a.spec); if (this.backing && help) { let { x, z, yaw } = a.pose, d = a.steer; const to = -turn * 0.5; for (let i = 0; i <= 45; i++) { way.push({ x, z, yaw }); d += clamp(to - d, -0.06, 0.06); x -= Math.cos(yaw) * Math.cos(d) * 0.2; z += Math.sin(yaw) * Math.cos(d) * 0.2; yaw -= Math.sin(d) / L * 0.2; } }
    else for (const p of predictPath(this.bar, this.tug.steerAngle, this.backing ? -1 : 1, this.backing ? 5 : 9)) way.push(p.aircraft); return way;
  }
}
