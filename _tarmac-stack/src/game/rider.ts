import { clamp, type Aircraft } from '../engine/index.ts';

/** What the person in the cockpit is doing with the aircraft's brakes. */
export type RiderState = 'off' | 'called' | 'braking' | 'set' | 'letting go';
/** Seconds between a call and the feet moving: hearing it, then doing it. */
const HEAR = 0.6, SPREAD = 0.12;
/** Seconds for the pedals to go down and to come up. */
const PRESS = 0.45, LIFT = 0.35;
/** How hard they brake, m/s². Firm, but nobody falls over. */
const FIRM = 1.5;

/**
 * Which aircraft the brakes button is about: one that rolls away first, then the one on the bar, then the nearest.
 * `person` is true when someone sits in that one, so that the button is a call and not a lever.
 */
export function brakeTarget<T>(runaway: T | null, hooked: T | null, near: T | null, riding: T | null) { const aircraft = runaway ?? hooked ?? near; return { aircraft, person: aircraft !== null && aircraft === riding }; }

/** The person in the left seat. They cannot see the wingtips, so they brake when they are told to, and a moment later than you would like. */
export class Rider {
  state: RiderState = 'set'; /** 0..1, pedals. */ pedal = 0; /** Seconds since the call. */ since = 9; /** Delay of this call, s. */ delay = HEAR; private still = 0; private push = 0; private seed = 11;
  /** Calls while rolling: how fast it was going, and how far it still rolled. */ readonly stops: { speed: number; rolled: number }[] = []; private from: { x: number; z: number; speed: number } | null = null;
  reset(a: Aircraft | null) { this.state = a?.parkingBrake === false ? 'off' : 'set'; this.pedal = this.state === 'set' ? 1 : 0; this.since = 9; this.still = 0; this.stops.length = 0; this.from = null; if (a) a.pedal = 0; }
  private hear() { this.seed = (this.seed * 16807) % 2147483647; this.delay = HEAR + SPREAD * (2 * (this.seed / 2147483647) - 1); this.since = 0; }
  /** "Brakes!" or "Brakes off". Returns what was called, or null when it changes nothing. */
  call(a: Aircraft): 'on' | 'off' | null {
    if (this.state === 'off' || this.state === 'letting go') { this.state = 'called'; this.hear(); this.from = a.speed > 0.1 ? { x: a.pose.x, z: a.pose.z, speed: a.speed } : null; return 'on'; }
    if (this.state === 'set') { this.state = 'letting go'; this.hear(); return 'off'; }
    return null; // Already on its way down: they heard you the first time.
  }
  /** `grip` is the ground's friction. Returns a state that was just reached, for the reply. */
  update(a: Aircraft, dt: number, grip = 0.8): 'braking' | 'set' | 'off' | null {
    this.since += dt; const was = this.state;
    if (this.state === 'called' && this.since >= this.delay) this.state = 'braking';
    if (this.state === 'braking') { this.pedal = Math.min(1, this.pedal + dt / PRESS); /* Still moving well after they pressed: someone is pulling against them, so they stand on it. */ this.push = this.since > this.delay + 1.6 && a.speed > 0.03 ? Math.min(1, this.push + dt) : 0; this.still = a.speed < 0.03 ? this.still + dt : 0; if (this.still > 0.35 && this.pedal >= 1) { this.state = 'set'; this.still = 0; a.parkingBrake = true; if (this.from) { this.stops.push({ speed: this.from.speed, rolled: Math.hypot(a.pose.x - this.from.x, a.pose.z - this.from.z) }); this.from = null; } } }
    if (this.state !== 'braking') this.push = 0;
    if (this.state === 'letting go' && this.since >= this.delay) { this.pedal = Math.max(0, this.pedal - dt / LIFT); a.parkingBrake = false; if (this.pedal <= 0) this.state = 'off'; }
    a.pedal = this.state === 'set' ? 0 : clamp(this.pedal * FIRM / (9.81 * grip) + this.push, 0, 1); /* Not with the brakes set: a parked aircraft has to come to rest, or it creeps away from a tug that is lining up. */ if (a.pedal > 0 || was !== this.state) a.body.rb.wakeUp();
    return was !== this.state && this.state !== 'called' && this.state !== 'letting go' ? this.state : null;
  }
}
