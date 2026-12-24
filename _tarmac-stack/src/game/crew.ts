import { deg, predictPath, rad, wrap, type RigState, type Towbar } from '../engine/index.ts';

/** Fold between bar and tug that the crew allows. The bar itself binds at 85 degrees. */
export const FOLD = rad(76);
/** Seconds before a limit at which the tug is eased down, and held. */
const EASE = 1.6, HOLD = 0.3;
/** Slowing the crew counts on, m/s². */
const SLOW = 0.45;
/** And the slowing it counts on when it looks down the path, with a plane behind the tug that pushes on, m/s². */
const STOP = 0.3;
/** Share of both limits below which the bar counts as straightened out again. */
const CLEAR = 0.7;
/** Wheel positions the crew considers when it looks for a way out, the plainest first. */
const WHEELS = [0, 0.5, -0.5, 1, -1];

export interface CrewCall {
  /** Speed the tug is eased to, m/s. */ cap: number; stop: boolean;
  /** Which way straightens the bar, from the moment the tug is held until both angles are well clear. */ out: 'Reverse' | 'Go forward' | null;
  /** Where the steering has to be for that, -1 (right) to 1 (left). */ wheel: number;
  /** The driver is on the way out with the wheel turned so that the bar would fold further: the tug should steer to `wheel`. */ help: boolean;
  say: string | null;
}
/** The wheel position in words, for the driver. */
export const wheelWord = (w: number) => (Math.abs(w) < 0.25 ? 'straight' : w > 0 ? 'left' : 'right');

/**
 * The ground crew. Watches two angles: the nose gear against its tow limit, and the fold at the ring. Close to a limit
 * the tug is quietly eased down, and held only when the limit is right there and driving on would make it worse.
 *
 * There is always one way out, and it stays open. When the tug is held the crew rolls the rig ahead in both directions
 * with several wheel positions, picks the one that straightens both angles, and sticks to it. A driver who goes that way is not
 * stopped again; if the wheel is turned the wrong way the crew asks the tug to steer it back. The crew speaks up only if
 * the driver keeps pushing against the hold, and then not again until the bar has been straight and some time has passed.
 */
export class Crew {
  on = true; private last = [0, 0]; private rate = [0, 0]; private quiet = [0, 0]; private armed = [true, true];
  /** Direction the tug is held in, and the limit that did it. */ private blocked: 0 | 1 | -1 = 0; private why = 0; private pushing = 0;
  /** The way out: direction and wheel. */ private exit: { dir: 1 | -1; wheel: number } | null = null; private look = 0; /** The wheel as the driver held it would not have led out, so the crew steers from there on. */ private trap = false;
  reset() { this.last = [0, 0]; this.rate = [0, 0]; this.blocked = 0; this.exit = null; this.pushing = 0; this.quiet = [0, 0]; this.armed = [true, true]; }

  /** Both angles as they stand, and what the crew allows. The nose wheel has no say on a triangle bar. */
  static angles(bar: Towbar) {
    const tri = bar.aircraft.triangle; return { now: [tri ? 0 : Math.abs(bar.limit.angle), Math.abs(bar.tugAngle)], max: [bar.limit.max, tri ? Math.min(FOLD, bar.limit.max) : FOLD] };
  }
  /** The larger share of its limit that either angle has used after rolling some metres, with the wheel held. */
  private static worst(bar: Towbar, wheel: number, dir: 1 | -1, metres: number, only = -1) {
    const p = predictPath(bar, rad(bar.tug.spec.maxSteer) * wheel, dir, metres, 0.1, true).at(-1)!, tri = bar.aircraft.triangle, { max } = Crew.angles(bar);
    const fold = Math.abs(wrap(p.tugYaw + (bar.end === 1 ? Math.PI : 0) - p.aircraft.yaw - p.steer)), share = [tri ? 0 : Math.abs(p.steer) / max[0], fold / max[1]]; return only < 0 ? Math.max(...share) : share[only];
  }
  /** Metres the tug can roll on before either angle is a degree short of its limit, up to `most`: with the wheel as it is now or as the driver asks, whichever is worse. */
  private static ahead(bar: Towbar, steer: number, dir: 1 | -1, most: number) {
    const tri = bar.aircraft.triangle, { now, max } = Crew.angles(bar), step = 0.1; let left = most;
    for (const wheel of new Set([bar.tug.steerAngle, rad(bar.tug.spec.maxSteer) * steer])) {
      const at = predictPath(bar, wheel, dir, left, step, true).findIndex((p, i) => i > 0 && [tri ? 0 : Math.abs(p.steer), Math.abs(wrap(p.tugYaw + (bar.end === 1 ? Math.PI : 0) - p.aircraft.yaw - p.steer))].some((a, k) => a > max[k] - rad(1) && a > now[k]));
      if (at > 0) left = Math.min(left, at * step);
    }
    return left;
  }
  /**
   * What it takes to get both angles well clear with the wheel held at `wheel` for the first metre and a bit, and the best wheel of `then` after that.
   * Metres to roll, more if an angle grows on the way, and over 100 if it cannot be done. The nose wheel often comes back at first
   * and then swings out again as the tug folds, so a look at the next metre alone is not enough.
   */
  private static cost(bar: Towbar, wheel: number, dir: 1 | -1, then = WHEELS) {
    const tri = bar.aircraft.triangle, { now, max } = Crew.angles(bar), most = rad(bar.tug.spec.maxSteer), start = Math.max(...now.map((a, i) => a / max[i])), far = 4 + bar.spec.length * 3, first = 1.2;
    const share = (p: RigState) => Math.max(tri ? 0 : Math.abs(p.steer) / max[0], Math.abs(wrap(p.tugYaw + (bar.end === 1 ? Math.PI : 0) - p.aircraft.yaw - p.steer)) / max[1]);
    const head = predictPath(bar, most * wheel, dir, first, 0.2, true); let best = Infinity;
    for (const next of then) {
      const way = [...head, ...predictPath(bar, most * next, dir, far, 0.2, true, head.at(-1)).slice(1)].map(share), end = way.findIndex(v => v < CLEAR), peak = Math.max(...way.slice(0, end < 0 ? undefined : end + 1));
      best = Math.min(best, (end < 0 ? 100 + 10 * Math.min(...way) : end * 0.2) + 60 * Math.max(0, peak - Math.max(start, 0.9)));
    }
    return best + Math.abs(wheel) * 0.1;
  }
  /** Best way to straighten up. Backing out the way the tug came is preferred unless the other way is clearly better. */
  private static wayOut(bar: Towbar, back: 1 | -1) {
    let best = { dir: back, wheel: 0 }, low = Infinity;
    for (const dir of [back, -back as 1 | -1]) for (const wheel of WHEELS) { const s = Crew.cost(bar, wheel, dir) + (dir === back ? 0 : 3); if (s < low) { low = s; best = { dir, wheel }; } }
    return best;
  }

  watch(bar: Towbar, dt: number, ask: number, steer = 0): CrewCall {
    const call: CrewCall = { cap: Infinity, stop: false, out: null, wheel: 0, help: false, say: null }; if (!this.on || dt <= 0) return call;
    const v = bar.tug.forwardSpeed, tri = bar.aircraft.triangle, { now, max } = Crew.angles(bar), going = ask ? Math.sign(ask) as 1 | -1 : v > 0 ? 1 : -1, leaving = !!this.exit && going === this.exit.dir;
    // A nose wheel that hardly turns gets to its limit in half a metre, so the crew keeps those tows to a slow walk.
    if (max[0] > 0 && max[0] < rad(20) && !tri) call.cap = 0.9;
    // Turning the wheel can make an angle run away faster than it has grown so far, so look down the path as well: never faster than the tug can slow in what is left.
    if (Math.abs(v) > 0.2) { const most = v * v / (2 * STOP) + 0.4, left = Crew.ahead(bar, steer, v > 0 ? 1 : -1, most); if (left < most) call.cap = Math.min(call.cap, Math.max(0.12, Math.sqrt(2 * STOP * Math.max(0, left - 0.2)))); }
    let near = -1; const wheel = bar.tug.steerAngle / rad(bar.tug.spec.maxSteer);
    now.forEach((a, i) => {
      this.rate[i] += ((a - this.last[i]) / dt - this.rate[i]) * Math.min(1, dt * 14); this.last[i] = a; this.quiet[i] -= dt; if (a < max[i] * 0.5 && this.quiet[i] <= 0) this.armed[i] = true;
      const left = max[i] - a - rad(1), rate = this.rate[i];
      // Standing at the limit: hold only what would push it further. Any drive that brings the bar back is free to go.
      if (left < 0 && rate > -rad(0.5) && Crew.worst(bar, wheel, going, 0.5, i) > a / max[i] - 0.004) near = i; if (rate <= rad(0.3)) return;
      if (left < rate * EASE) call.cap = Math.min(call.cap, Math.max(0.12, Math.abs(v) * left / (rate * EASE)));
      // The faster the tug, the earlier it is eased: it must be able to slow gently in the distance that is left. The angle grows faster and faster, so count on only part of it.
      if (Math.abs(v) > 0.3) { const room = Math.max(0, left / rate * Math.abs(v) * 0.55 - 0.05), safe = Math.max(0.12, Math.sqrt(2 * SLOW * (max[i] < rad(20) ? 0.6 : 1) * room)); if (safe < Math.abs(v)) call.cap = Math.min(call.cap, safe); }
      if (left < rate * HOLD + rad(1)) near = i;
    });
    if (near >= 0 && !this.blocked && Math.abs(v) > 0.03) { this.blocked = v > 0 ? 1 : -1; this.why = near; this.pushing = 0; this.exit = Crew.wayOut(bar, -this.blocked as 1 | -1); this.look = 0.4; this.trap = false; }
    if (!this.blocked || !this.exit) return call;
    const share = Math.max(...now.map((a, i) => a / max[i])), room = now.every((a, i) => a < max[i] - Math.min(rad(8), max[i] * 0.4));
    // Straight enough, or the driver has turned the wheel and is getting clear going on: the crew steps back.
    if (share < CLEAR || (room && !leaving && ask && near < 0)) { this.blocked = 0; this.exit = null; return call; }
    // The best wheel changes as the bar comes round. The direction does not, or the driver would be sent to and fro.
    if ((this.look -= dt) <= 0) { this.look = 0.4; const s = WHEELS.map(w => ({ w, s: Crew.cost(bar, w, this.exit!.dir) - (w === this.exit!.wheel ? 0.4 : 0) })); this.exit.wheel = s.reduce((a, b) => (b.s < a.s ? b : a)).w; this.trap ||= Crew.cost(bar, steer, this.exit.dir, [steer]) > 100; }
    call.out = this.exit.dir < 0 ? 'Reverse' : 'Go forward'; call.wheel = this.exit.wheel;
    if (leaving) {
      // On the way out nothing holds the tug. With the wheel turned the wrong way it is steered back, slowly, instead of being stopped.
      const base = Math.max(share, 0.85); call.help = Math.max(Crew.worst(bar, steer, this.exit.dir, 0.6), Crew.worst(bar, steer, this.exit.dir, 1.6)) > base || this.trap; call.cap = share > 0.92 ? Math.max(0.35, Math.min(call.cap, 0.5)) : Math.max(0.35, call.cap); return call;
    }
    if (!ask && Math.abs(v) < 0.05) return call;
    call.stop = near >= 0; call.cap = Math.min(call.cap, 0.15); this.pushing = Math.abs(ask) > 0.05 ? this.pushing + dt : 0;
    if (near >= 0 && this.pushing > 0.8 && this.armed[this.why]) {
      const i = this.why; this.armed[i] = false; this.quiet[i] = 30;
      // Only what is wrong. The panel has the way out and keeps it up to date, and two orders at once can contradict each other.
      call.say = i === 0 ? `The nose wheel is almost at its limit: ${Math.round(deg(now[0]))}° of ${Math.round(deg(max[0]))}°. The panel says how to straighten it.` : 'The tug is folded too far against the bar. The panel says how to straighten it.';
    }
    return call;
  }
}
