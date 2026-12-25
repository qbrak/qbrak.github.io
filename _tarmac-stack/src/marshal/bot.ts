import { clamp, wrap, type V3 } from '../engine/math.ts';
import type { Kind, Phase } from './signals.ts';

export interface Look { wheel: V3; yaw: number; speed: number; /** Closest wing gap on the pilot's left and right. */ left?: number; right?: number; /** Metres from main to nose gear. */ base: number; lock: number; lane?: number; /** The turn, shown now, would end on the line. Without it the bot works out its own moment. */ cue?: boolean; phase: Phase; truck: boolean; /** A wing walker shows stop. */ halt?: boolean; delay: number; brake: number; steer: number; /** Seconds the person with the wands takes to do what the coach says. */ react?: number }
/** A steady marshaller, for the demonstration and the tests. Reads the aircraft and picks a signal. */
export class Bot {
  private turning = false; private stopping = false; private found = false; private last = 0; private swing = 0; private kind: Kind = 'none'; private since = 0;
  constructor(/** For coaching: fewer, longer instructions. */ private calm = false) {}
  pick(s: Look, dt: number): { kind: Kind; brisk: number } {
    this.swing += ((dt > 0 ? wrap(s.yaw - this.last) / dt : 0) - this.swing) * Math.min(1, dt * 6); this.last = s.yaw; this.since += dt; const [kind, brisk] = this.think(s);
    if (kind !== this.kind && (this.since > (this.calm ? 1.4 : 0.45) || kind === 'estop' || kind === 'stop')) { this.kind = kind; this.since = 0; } return { kind: this.kind, brisk };
  }
  private think(s: Look): [Kind, number] {
    if (s.phase === 'arrive') return ['gate', 0]; if (s.phase === 'braked') return ['cut', 0]; if (s.phase === 'cut') return ['none', 0];
    if (s.truck) return ['estop', 1]; if (s.halt) return s.speed > 0.05 ? ['stop', 0] : ['brakes', 0]; const { x, z } = s.wheel, togo = -x, reach = s.speed * (s.delay + (s.react ?? 0.35)) + s.speed ** 2 / (2 * s.brake) + 0.45;
    // Close enough: hold the stop until the pilot stands, then the brakes. No beckoning it on over the last foot.
    if (s.speed < 0.05 && Math.abs(togo) < 0.9 && Math.abs(s.yaw) < 1) return s.phase === 'stopped' ? ['brakes', 0] : ['stop', 0];
    if (this.calm && this.kind === 'slow' && this.since < 3.5 && togo > 4.5 && s.speed > 0.5) return ['slow', 0.4]; /* It takes a moment before slowing down shows. */
    if (s.speed < 0.05) this.stopping = false; if (s.phase !== 'stopped' && (this.stopping || togo < reach && Math.abs(s.yaw) < 1)) { this.stopping = togo < 3 || this.calm; return ['stop', 0]; }
    if (togo < reach && Math.abs(s.yaw) < 1) return s.phase === 'stopped' ? ['brakes', 0] : ['stop', 0];
    const R = s.base / Math.tan(s.lock * s.steer * 0.58), lag = s.speed * (s.delay + (s.react ?? 0.5));
    if (s.lane !== undefined && !this.turning) { if (s.cue !== undefined ? !s.cue && Math.abs(z) > 3 : Math.abs(z) > R + lag) return ['ahead', 0.4]; this.turning = true; }
    // Aim at a point on the line ahead, allowing for how far the aircraft will swing before the pilot reacts.
    const ahead = Math.max(4, s.base), want = clamp(Math.atan2(z, ahead), -0.6, 0.6), off = wrap(want - s.yaw - this.swing * (s.delay + 0.4)), near = togo < 7;
    // Never steer towards a wing that is already close.
    const tight = (off > 0 ? s.left : s.right) ?? 9; if (this.turning && Math.abs(off) > 0.1 && tight < 1) return s.phase === 'stopped' ? ['brakes', 0] : ['stop', 0];
    // A coach asks for one turn. Once the nose has come most of the way round, or will have before anyone can react, the pilot sees the spot and does the rest alone.
    if (this.calm && this.turning && Math.abs(z) < 4.6 && Math.abs(s.yaw + this.swing * (s.delay + (s.react ?? 0.6))) < 0.95 && togo > 3) this.found = true; if (this.found && Math.abs(z) < 5 && Math.abs(s.yaw) < 1.2 && togo > 3) return s.speed > 0.35 && togo < Math.max(9, s.speed * (3.4 + (s.react ?? 0.6)) + s.speed ** 2 / (2 * s.brake)) ? ['slow', 0.4] : ['ahead', s.speed > 0.35 ? 0.45 : 0];
    // Close to the line, a pilot shown straight ahead finds it alone, so a coach leaves well alone and only watches the speed.
    if (Math.abs(z) < 2.7 && Math.abs(s.yaw) < 0.6 && togo > 3) return togo < Math.max(9, s.speed * 4 + s.speed ** 2 / (2 * s.brake)) ? s.speed > 0.35 ? ['slow', 0.4] : ['ahead', 0] : ['ahead', 0.45]; if (togo <= 3 && s.speed > 0.35 && Math.abs(off) < 0.15) return ['slow', 0.4];
    const fuss = (near ? 0.03 : 0.06) * (this.calm ? 1.7 : 1); if (Math.abs(off) > fuss && s.speed > 0.2) return [off > 0 ? 'left' : 'right', clamp(Math.abs(off) * 2, 0, 0.95)];
    return togo < Math.max(8, s.speed * (s.delay + 1) + s.speed ** 2 / (2 * s.brake) + 3) && s.speed > 1.15 ? ['slow', 0.4] : ['ahead', near ? 0 : 0.45];
  }
}
