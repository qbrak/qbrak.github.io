import { clamp, headX, heading, predictPath, rad, wrap, type Pose, type RigState, type Towbar } from '../engine/index.ts';

export interface Advice {
  /** Where the steering belongs right now, -1 (hard right) to 1 (hard left). */ wheel: number;
  /** Pushing on from here ends beside the space: pull out first. */ pull: boolean;
}
/** A hangar door on the way in: how far before the space it stands, and its two posts, measured to the left of the line into the space, m. */
export interface Gate { front: number; left: number; right: number }
/** In line this far before the door, m. */
const EARLY = 2;
/** Rolls this far with each choice of the wheel when it looks ahead, m. */
const STEP = 0.4;
/** Speaks this far ahead, m, because the driver needs a moment to follow. */
const LEAD = 0.3;
/** Over the last metres it stops correcting: a small error does no harm there, and a wheel thrown over does. */
const CALM = 2.5;
/** Further from the space than this it never sends the driver back, m. And it never asks for more than this on a straight rig, m. */
const FAR = 30, BACK = 9;
/** The frame rests until the wheel belongs this far away from it, as a share of half the strip. Without a rest it hops from side to side with every small correction, and a thumb that chases it swings the bar. More than this, and it leads some aircraft half a metre off. */
const REST = 0.1;
/**
 * Someone at the driver's shoulder who knows how to push. Told where the aircraft has to end up, tail first, it says where the wheel belongs at this moment.
 *
 * It thinks backwards from the space, as a lineman does. The line into the space gives the heading the aircraft should have here. That heading gives the
 * angle of the nose wheel, the nose wheel gives the fold between tug and bar, and the fold gives the wheel. It only speaks: it never touches the tug.
 */
export class Coach {
  /** How softly each part is corrected: metres to bring the nose wheel round (in bar lengths), the tug behind the bar (in metres) and the aircraft (in wheelbases). Tuned on every push of the shift and every hangar plan, with a driver who is up to a second late: change one, and small aircraft on a long run start to swing from side to side. */
  static nose = 1.2; static tug = 2.5; static plane = 2;
  /** How it comes onto its line: within so many wheelbases, or this share of the way that is left, whichever is shorter. */ static soft = 3; static share = 0.3;
  /** Turns no tighter than this many bar lengths, since the tug has to keep up, and comes in at no more than this angle to the line. */ static wide = 2; static cap = 0.8;
  private pulling = false; private doubt = 0; private from = 0; /** How far out it said to push again. Going back once more is only worth saying after a try. */ private back = Infinity; private due = 0; private smooth = 0; private rest = 0;
  reset() { this.pulling = false; this.back = Infinity; this.doubt = 0; this.due = 0; this.smooth = this.rest = 0; }

  /** Offsets from the space: `left` of its line, `front` still to go, and heading error, all seen along the nose. */
  static off(a: Pose, to: Pose) { const f = heading(to.yaw), dx = a.x - to.x, dz = a.z - to.z; return { front: dx * f.x + dz * f.z, left: dx * f.z - dz * f.x, turn: wrap(a.yaw - to.yaw) }; }

  /** The wheel for one moment of a push, on geometry alone. */
  static wheel(bar: Towbar, q: RigState, to: Pose, gate?: Gate): number {
    const s = bar.tug.spec, L = headX(bar.aircraft.spec), Lb = bar.spec.length, r = s.length / 2 + 0.12 + bar.end * s.wheelbase / 2, max = bar.limit.max, end = bar.end;
    // The turn the nose wheel can hold with a good reserve, and the heading that joins the line at the end of such a turn.
    const steady = Math.min(max * 0.5, Math.atan(L / (Lb * Coach.wide))), R = L / Math.tan(steady), { left: e, front, turn } = Coach.off(q.aircraft, to), m = Math.abs(e), run = gate && front > gate.front ? front - gate.front - EARLY : front, soft = Math.max(3, Math.min(L * Coach.soft, Math.max(run, 0) * Coach.share));
    const round = Math.acos(clamp(1 - m / R, 0, 1)), line = Math.atan(m / soft), want = Math.sign(e) * Math.min(round, line, Coach.cap), slope = m > R ? 0 : round < line ? 1 / (R * Math.max(0.15, Math.sin(round))) : 1 / soft / (1 + (m / soft) ** 2);
    const bend = clamp(front / CALM, 0.15, 1) * (-slope * Math.sin(turn) + wrap(want - turn) / (L * Coach.plane)), d = -Math.atan(clamp(bend * L, -Math.tan(max * 0.72), Math.tan(max * 0.72)));
    // Rate of the nose wheel for each metre, then the fold that gives that rate, then the wheel that gives the fold.
    const fold = wrap(q.tugYaw + (end === 1 ? Math.PI : 0) - q.aircraft.yaw - q.steer), rate = clamp((d - q.steer) / (Lb * Coach.nose), -0.35, 0.35), yawing = -Math.sin(q.steer) / L, across = Lb * (rate + yawing);
    const spin = yawing + rate, lean = -Math.asin(clamp(across + spin * r, -0.8, 0.8)), w = spin + (lean - fold) / Coach.tug;
    return clamp(Math.atan(end * w * s.wheelbase) / rad(s.maxSteer), -1, 1);
  }
  /** Is a wingtip in the wall beside the door? An aircraft that comes in at an angle gets there with one wing first. */
  private static hits(bar: Towbar, o: ReturnType<typeof Coach.off>, gate: Gate) {
    const half = bar.aircraft.spec.span / 2; return [1, -1].some(e => { const front = o.front - e * half * Math.sin(o.turn), left = o.left + e * half * Math.cos(o.turn); return Math.abs(front - gate.front) < 0.8 && (left > gate.left - 0.1 || left < gate.right + 0.1); });
  }
  /** Follow its own advice down the path. Where does the aircraft come to stand beside the line? Infinity if the bar folds on the way, or a wing would meet the door post. */
  static rollout(bar: Towbar, to: Pose, from: RigState, gate?: Gate): number {
    let q = from; const dir = bar.end as 1 | -1, { front: far, left } = Coach.off(q.aircraft, to), aside = Math.abs(left), most = rad(bar.tug.spec.maxSteer);
    for (let i = 0; i < (Math.max(far, 0) + aside + 25) / STEP; i++) {
      const o = Coach.off(q.aircraft, to); if (gate && Coach.hits(bar, o, gate)) return Infinity; if (o.front <= 0.1) return Math.abs(o.left) + Math.abs(o.turn) * bar.aircraft.spec.length * 0.5;
      const way = predictPath(bar, most * Coach.wheel(bar, q, to, gate), dir, STEP, STEP / 2, true, q); q = way.at(-1)!; if (Math.abs(q.steer) > bar.limit.max) return Infinity;
    }
    return Infinity;
  }
  /** The way the aircraft goes while the driver keeps following, a pose for every 0.2 m. */
  static path(bar: Towbar, to: Pose, from: RigState, metres: number, gate?: Gate): RigState[] {
    const way: RigState[] = [], most = rad(bar.tug.spec.maxSteer); let q = from;
    for (let m = 0; m < metres; m += STEP) { way.push(...predictPath(bar, most * Coach.wheel(bar, q, to, gate), bar.end as 1 | -1, STEP, STEP / 2, true, q).slice(way.length ? 1 : 0)); q = way.at(-1)!; }
    return way;
  }
  /** `room` is how far beside the line the aircraft may end, m. */
  advise(bar: Towbar, to: Pose, room: number, dt: number, gate?: Gate): Advice | null {
    const a = bar.aircraft; if (a.triangle || !bar.hooked || bar.aligning) { this.reset(); return null; }
    const now: RigState = { aircraft: a.pose, steer: a.steer, tugYaw: bar.tug.body.yaw }, o = Coach.off(a.pose, to);
    if (Math.abs(o.turn) > rad(125) || o.front < -1) return null;
    if ((this.due -= dt) <= 0) {
      this.due = 0.5; const miss = Coach.rollout(bar, to, now, gate); /* One bad look is often a wheel that is still on its way. */ this.doubt = miss > room ? this.doubt + 1 : 0;
      // Close to the space there is nothing left to gain by going back, and far from it there is room to come right on the way in. Once back, it has to be well on its line, or with the rig straight and a fair run-up, or the driver is sent to and fro.
      const near = o.front > Math.max(3, a.spec.wheelbase * 0.6) && o.front < FAR, straight = Math.abs(a.steer) < bar.limit.max * 0.35 && Math.abs(bar.tugAngle) < rad(15);
      if (!this.pulling && this.doubt >= 3 && near && o.front < this.back - 1.5) { this.pulling = true; this.from = o.front; } else if (this.pulling && (miss < room * 0.35 || straight && o.front > this.from + BACK)) { this.pulling = false; this.doubt = 0; this.back = o.front; }
      /* Still rolling back: the try has not begun yet. */ if (!this.pulling && this.back < Infinity) this.back = Math.max(this.back, o.front);
    }
    /* A faster tug needs to hear it earlier. */ const lead = clamp(Math.abs(bar.tug.forwardSpeed) * 0.5, LEAD, 1); const wheel = this.pulling ? 0 : Coach.wheel(bar, predictPath(bar, bar.tug.steerAngle, bar.end as 1 | -1, lead, lead / 3, true, now).at(-1)!, to, gate); if (this.pulling || Math.abs(onStrip(wheel) - onStrip(this.rest)) > REST) this.rest = wheel; this.smooth += (this.rest - this.smooth) * Math.min(1, dt * 8);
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
  /** Hangars with several planes are counted on their own: by the time the first one comes, the pushes are long used up. */ hall = false;
  private counts = { push: 0, hall: 0 }; private pick: boolean | null = null;
  constructor(private store: () => Pick<Storage, 'getItem' | 'setItem'>) {
    try { const s = store(), v = s.getItem('tarmac-coach'), n = (k: string) => Number(s.getItem(k)) || 0; this.counts = { push: n('tarmac-coach-pushes'), hall: n('tarmac-coach-hangars') }; this.pick = v === 'on' ? true : v === 'off' ? false : null; } catch { /* private mode */ }
  }
  private get kind() { return this.hall ? 'hall' : 'push'; }
  /** Switched itself off, not the driver. */ get over() { return this.pick === null && this.counts[this.kind] >= LESSONS; }
  get on() { return this.pick ?? !this.over; }
  private keep(k: string, v: string) { try { this.store().setItem(k, v); } catch { /* private mode */ } }
  /** The driver set the tick. */
  choose(on: boolean) { this.pick = on; this.keep('tarmac-coach', on ? 'on' : 'off'); }
  /** A push is parked, or a hangar is full. */
  parked() { if (!this.on || this.pick !== null) return; this.keep(this.hall ? 'tarmac-coach-hangars' : 'tarmac-coach-pushes', String(++this.counts[this.kind])); }
}
