import { drive, type Feet, type Tug } from '../engine/index.ts';

/** What the driver's hands and feet ask for. */
export interface TruckInput extends Feet { /** Pedal strength from the menu. */ strength?: number }
/** Closer than this to something, the truck still counts as touching it, metres. */ const TOUCH = 0.08;

/**
 * Drives a road truck on the game's own physics. Give the world a truck with `world.setTug(spec, pose)`, then call `step` before `world.advance`.
 * It drives like the tugs, by the gear that is picked, and stops the truck when it touches something.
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

  /** `gap` is the distance to the nearest thing to stay off, in metres; see `truckGap`. `limit` is for the last metres to a door. */
  step(dt: number, tug: Tug, input: TruckInput, gap: number, limit = tug.spec.maxSpeed) {
    const v = tug.forwardSpeed, lever = input.drive;
    const held = this.hit !== 0 && Math.sign(lever) === this.hit && (this.jam || gap < TOUCH), ask = held ? 0 : lever;
    drive(tug, dt, { ...input, drive: ask }, { strength: input.strength, limit, check: Math.abs(v) > limit + 0.06 ? 0.5 : 0 }); if (held) tug.brake = 1;
    /* The limit is for the machine, not for the lever: a light push still gives what the gear gives, up to the limit. Otherwise it would hardly creep to a door. */ if (limit < tug.spec.maxSpeed) tug.speedLimit = Math.min(tug.spec.maxSpeed, limit / Math.max(0.05, Math.abs(tug.throttle)));
    if (Math.sign(lever) !== this.hit && Math.abs(v) < 0.1) this.jam = false; if (!this.jam && gap > 0.3) this.hit = 0;
    this.reversing = v < -0.15; if (this.reversing) { this.backing += -v * dt; if (this.backing > 0.5 && !this.counted) { this.counted = true; this.backs++; } } else if (v > 0.3) { this.counted = false; this.backing = 0; }
  }
}
