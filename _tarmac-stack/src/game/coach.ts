import { clamp, headX, heading, predictPath, rad, wrap, type Pose, type RigState, type Towbar } from '../engine/index.ts';

export interface Advice {
  /** Where the steering belongs right now, -1 (hard right) to 1 (hard left). */ wheel: number;
  /** Pushing on from here ends beside the space: pull out first. */ pull: boolean;
}
/** Rolls this far with each choice of the wheel when it looks ahead, m. */
const STEP = 0.4;
/** Speaks this far ahead, m, because the driver needs a moment to follow. */
const LEAD = 0.3;
/**
 * Someone at the driver's shoulder who knows how to push. Told where the aircraft has to end up, tail first, it says where the wheel belongs at this moment.
 *
 * It thinks backwards from the space, as a lineman does. The line into the space gives the heading the aircraft should have here. That heading gives the
 * angle of the nose wheel, the nose wheel gives the fold between tug and bar, and the fold gives the wheel. It only speaks: it never touches the tug.
 */
export class Coach {
  /** How softly each part is corrected: metres to bring the nose wheel round (in bar lengths), the tug behind the bar (in metres) and the aircraft (in wheelbases). Tuned so that a driver who is a moment late still gets there. */
  static nose = 1.5; static tug = 3; static plane = 0.9;
  private pulling = false; private doubt = 0; private due = 0; private smooth = 0;
  reset() { this.pulling = false; this.doubt = 0; this.due = 0; this.smooth = 0; }

  /** Offsets from the space: `left` of its line, `front` still to go, and heading error, all seen along the nose. */
  static off(a: Pose, to: Pose) { const f = heading(to.yaw), dx = a.x - to.x, dz = a.z - to.z; return { front: dx * f.x + dz * f.z, left: dx * f.z - dz * f.x, turn: wrap(a.yaw - to.yaw) }; }

  /** The wheel for one moment of a push, on geometry alone. */
  static wheel(bar: Towbar, q: RigState, to: Pose): number {
    const s = bar.tug.spec, L = headX(bar.aircraft.spec), Lb = bar.spec.length, r = s.length / 2 + 0.12 + bar.end * s.wheelbase / 2, max = bar.limit.max, end = bar.end;
    // The turn the nose wheel can hold with a good reserve, and the heading that joins the line at the end of such a turn.
    const steady = max * 0.5, R = L / Math.tan(steady), { left: e, front, turn } = Coach.off(q.aircraft, to), m = Math.abs(e), soft = Math.max(3, Math.min(L * 2.2, Math.max(front, 0) * 0.45));
    const round = Math.acos(clamp(1 - m / R, 0, 1)), line = Math.atan(m / soft), want = Math.sign(e) * Math.min(round, line), slope = m > R ? 0 : round < line ? 1 / (R * Math.max(0.15, Math.sin(round))) : 1 / soft / (1 + (m / soft) ** 2);
    const bend = -slope * Math.sin(turn) + wrap(want - turn) / (L * Coach.plane), d = -Math.atan(clamp(bend * L, -Math.tan(max * 0.72), Math.tan(max * 0.72)));
    // Rate of the nose wheel for each metre, then the fold that gives that rate, then the wheel that gives the fold.
    const fold = wrap(q.tugYaw + (end === 1 ? Math.PI : 0) - q.aircraft.yaw - q.steer), rate = clamp((d - q.steer) / (Lb * Coach.nose), -0.35, 0.35), yawing = -Math.sin(q.steer) / L, across = Lb * (rate + yawing);
    const spin = yawing + rate, lean = -Math.asin(clamp(across + spin * r, -0.8, 0.8)), w = spin + (lean - fold) / Coach.tug;
    return clamp(Math.atan(end * w * s.wheelbase) / rad(s.maxSteer), -1, 1);
  }
  /** Follow its own advice down the path. Where does the aircraft come to stand beside the line? Infinity if the bar folds on the way. */
  static rollout(bar: Towbar, to: Pose, from: RigState): number {
    let q = from; const dir = bar.end as 1 | -1, far = Coach.off(q.aircraft, to).front, most = rad(bar.tug.spec.maxSteer);
    for (let i = 0; i < (Math.max(far, 0) + 25) / STEP; i++) {
      const o = Coach.off(q.aircraft, to); if (o.front <= 0.1) return Math.abs(o.left) + Math.abs(o.turn) * bar.aircraft.spec.length * 0.5;
      const way = predictPath(bar, most * Coach.wheel(bar, q, to), dir, STEP, STEP / 2, true, q); q = way.at(-1)!; if (Math.abs(q.steer) > bar.limit.max) return Infinity;
    }
    return Infinity;
  }
  /** `room` is how far beside the line the aircraft may end, m. */
  advise(bar: Towbar, to: Pose, room: number, dt: number): Advice | null {
    const a = bar.aircraft; if (a.triangle || !bar.hooked || bar.aligning) { this.reset(); return null; }
    const now: RigState = { aircraft: a.pose, steer: a.steer, tugYaw: bar.tug.body.yaw }, o = Coach.off(a.pose, to);
    if (Math.abs(o.turn) > rad(125) || o.front < -1) return null;
    if ((this.due -= dt) <= 0) { this.due = 0.5; const miss = Coach.rollout(bar, to, now); /* One bad look is often a wheel that is still on its way. */ this.doubt = miss > room ? this.doubt + 1 : 0;
      // Close to the space there is nothing left to gain by going back, and once back it has to be well on its line, or the driver is sent to and fro.
      this.pulling = this.pulling ? miss > room * 0.35 : this.doubt >= 3 && o.front > Math.max(3, a.spec.wheelbase * 0.6); }
    const wheel = this.pulling ? 0 : Coach.wheel(bar, predictPath(bar, bar.tug.steerAngle, bar.end as 1 | -1, LEAD, LEAD / 3, true, now).at(-1)!, to); this.smooth += (wheel - this.smooth) * Math.min(1, dt * 8);
    return { wheel: this.smooth, pull: this.pulling };
  }
}
/** Where on the steering strip a thumb gives this much wheel, -1 to 1. The strip is finer near its middle, see `pad` in main.ts. */
export const onStrip = (w: number) => (Math.abs(w) < 0.02 ? 0 : Math.sign(w) * (0.06 + 0.94 * Math.abs(w) ** (1 / 1.9)));
/** The advice in words. They follow the place on the strip, so that they never contradict the frame. */
export const say = (w: number) => { const s = Math.abs(onStrip(w)), side = w > 0 ? 'left' : 'right'; return s < 0.2 ? 'Wheel straight' : s < 0.5 ? `Wheel a little ${side}` : s < 0.85 ? `Wheel ${side}` : `Wheel hard ${side}`; };

/** Pushes parked with the hint before it leaves the driver to it. */
export const LESSONS = 3;
/**
 * Whether the hint is on. It helps with the first pushes and then switches itself off. A driver who sets the tick, either way, has the last word from then on.
 * `store` is the browser's storage, which may be missing or refuse.
 */
export class Lessons {
  on = true; /** Switched itself off, not the driver. */ over = false; private count = 0; private chosen = false;
  constructor(private store: () => Pick<Storage, 'getItem' | 'setItem'>) {
    try { const s = store(), v = s.getItem('tarmac-coach'); this.count = Number(s.getItem('tarmac-coach-pushes')) || 0; this.chosen = v === 'on' || v === 'off'; this.over = !this.chosen && this.count >= LESSONS; this.on = this.chosen ? v === 'on' : !this.over; } catch { /* private mode */ }
  }
  private keep(k: string, v: string) { try { this.store().setItem(k, v); } catch { /* private mode */ } }
  /** The driver set the tick. */
  choose(on: boolean) { this.on = on; this.chosen = true; this.over = false; this.keep('tarmac-coach', on ? 'on' : 'off'); }
  /** A push is parked. */
  parked() { if (!this.on || this.chosen) return; this.keep('tarmac-coach-pushes', String(++this.count)); if (this.count >= LESSONS) { this.on = false; this.over = true; } }
}
