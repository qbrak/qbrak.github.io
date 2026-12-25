import { clamp, type Tug } from '../engine/index.ts';

/** What the driver's hands and feet ask for. */
export interface TruckInput { /** -1..1, positive steers left. */ steer: number; /** -1..1, positive drives forward. */ drive: number; /** Foot on the brake. */ brake: boolean }
/** Speeds near things, m/s: the first row whose distance is larger than the gap applies. */
export const NEAR: readonly [distance: number, speed: number][] = [[1.2, 1.8], [3, 2.7], [7, 3.6]];
/** Reversing never goes faster than this, m/s. */ const REVERSE = 1.8;
/** Closer than this to something, the truck still counts as touching it, metres. */ const TOUCH = 0.08;

/**
 * Drives a road truck on the game's own physics. Give the world a truck with `world.setTug(spec, pose)`, then call `step` before `world.advance`.
 * It eases the lever and the wheel, keeps to walking pace near things, brakes by itself when the lever is let go, and stops the truck when it touches something.
 */
export class TruckDrive {
  /** Times the truck was put into reverse and moved. */ backs = 0;
  private backing = 0; private counted = false;
  /** Direction of travel when something was touched, or 0. */ private hit = 0;
  /** The lever has not been let go since the touch. */ private jam = false;

  /** Call for a new truck or a new job. */
  reset() { this.backs = this.backing = this.hit = 0; this.counted = this.jam = false; }
  /** Call when the world reports a contact. The truck then only moves the other way until it is off. */
  touched(tug: Tug) { if (this.hit) return; this.jam = true; this.hit = Math.sign(tug.throttle) || Math.sign(tug.forwardSpeed); }
  /** Something was touched going forward (1) or backward (-1), and it still counts. */ get against() { return this.hit; }
  /** True while the truck rolls backwards, for the bleeper. */
  reversing = false;

  /** `gap` is the distance to the nearest thing to stay off, in metres; see `truckGap`. */
  step(dt: number, tug: Tug, input: TruckInput, gap: number) {
    const ease = (v: number, to: number, rate: number) => v + clamp(to - v, -rate * dt, rate * dt), v = tug.forwardSpeed, lever = input.drive;
    const held = this.hit !== 0 && Math.sign(lever) === this.hit && (this.jam || gap < TOUCH), ask = held ? 0 : lever;
    tug.throttle = ease(tug.throttle * ask < 0 ? 0 : tug.throttle, ask, Math.abs(ask) > Math.abs(tug.throttle) ? 4 : 6); tug.steer = ease(tug.steer, input.steer, 2.6);
    tug.pace = 1.7; tug.pickUp = Math.abs(v) < 0.9 ? 2.6 : 1.5;
    tug.speedLimit = ask < 0 ? REVERSE : NEAR.find(([d]) => gap < d)?.[1] ?? tug.spec.maxSpeed;
    if (Math.sign(lever) !== this.hit && Math.abs(v) < 0.1) this.jam = false; if (!this.jam && gap > 0.3) this.hit = 0;
    const against = ask * v < 0 && Math.abs(v) > 0.15, over = Math.abs(v) > tug.speedLimit + 0.25;
    tug.brake = held ? 1 : input.brake ? Math.min(1, tug.brake + dt * 4) : against ? 0.4 : over ? 0.22 : Math.abs(ask) < 0.02 && Math.abs(v) > 0.05 ? 0.2 : 0;
    this.reversing = v < -0.15; if (this.reversing) { this.backing += -v * dt; if (this.backing > 0.5 && !this.counted) { this.counted = true; this.backs++; } } else if (v > 0.3) { this.counted = false; this.backing = 0; }
  }
}
