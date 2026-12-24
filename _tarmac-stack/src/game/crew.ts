import { deg, rad, type Towbar } from '../engine/index.ts';

/** Fold between bar and tug that the crew allows. The bar itself binds at 85 degrees. */
const FOLD = rad(76);
/** Seconds before a limit at which the tug is eased down, and held. */
const EASE = 1.6, HOLD = 0.3;
/** Slowing the crew counts on, m/s². */
const SLOW = 0.45;
export interface CrewCall { /** Speed the tug is eased to, m/s. */ cap: number; stop: boolean; /** Which way straightens the bar, while the tug is held. */ out: 'Reverse' | 'Go forward' | null; say: string | null }

/**
 * The ground crew. Watches the nose gear angle and the fold at the ring. Close to a limit the tug is quietly eased
 * down, and held only when the limit is right there. The way out is always open: driving the other way straightens the
 * bar, and small corrections are allowed at a crawl. The crew speaks up only if the driver keeps pushing against the
 * hold, and then not again until the bar has been straight and some time has passed.
 */
export class Crew {
  on = true; private last = [0, 0]; private rate = [0, 0]; private blocked: 0 | 1 | -1 = 0; private why = 0; private pushing = 0; private quiet = [0, 0]; private armed = [true, true];
  reset() { this.last = [0, 0]; this.rate = [0, 0]; this.blocked = 0; this.pushing = 0; this.quiet = [0, 0]; this.armed = [true, true]; }
  watch(bar: Towbar, dt: number, ask: number): CrewCall {
    const call: CrewCall = { cap: Infinity, stop: false, out: null, say: null }; if (!this.on || dt <= 0) return call;
    const v = bar.tug.forwardSpeed, tri = bar.aircraft.triangle, now = [tri ? 0 : Math.abs(bar.limit.angle), Math.abs(bar.tugAngle)], max = [bar.limit.max, tri ? Math.min(FOLD, bar.limit.max) : FOLD];
    // A nose wheel that hardly turns gets to its limit in half a metre, so the crew keeps those tows to a slow walk.
    if (max[0] > 0 && max[0] < rad(20) && !tri) call.cap = 0.9;
    let near = -1;
    now.forEach((a, i) => {
      this.rate[i] += ((a - this.last[i]) / dt - this.rate[i]) * Math.min(1, dt * 14); this.last[i] = a; this.quiet[i] -= dt; if (a < max[i] * 0.5 && this.quiet[i] <= 0) this.armed[i] = true;
      const left = max[i] - a - rad(1), rate = this.rate[i];
      // At the limit itself, hold until the bar is really coming back, or a slow grind would carry it past.
      if (left < 0 && rate > -rad(0.5)) near = i; if (rate <= rad(0.3)) return;
      if (left < rate * EASE) call.cap = Math.min(call.cap, Math.max(0.12, Math.abs(v) * left / (rate * EASE)));
      // The faster the tug, the earlier it is eased: it must be able to slow gently in the distance that is left. The angle grows faster and faster, so count on only part of it.
      if (Math.abs(v) > 0.3) { const room = Math.max(0, left / rate * Math.abs(v) * 0.55 - 0.05), safe = Math.max(0.12, Math.sqrt(2 * SLOW * (max[i] < rad(20) ? 0.6 : 1) * room)); if (safe < Math.abs(v)) call.cap = Math.min(call.cap, safe); }
      if (left < rate * HOLD + rad(1)) near = i;
    });
    const dir = v > 0 ? 1 : -1;
    if (near >= 0 && Math.abs(v) > 0.03 && this.blocked !== dir) { this.blocked = dir; this.why = near; this.pushing = 0; }
    if (this.blocked && now[this.why] < max[this.why] - Math.min(rad(8), max[this.why] * 0.4)) this.blocked = 0;
    if (!this.blocked) return call;
    call.out = this.blocked > 0 ? 'Reverse' : 'Go forward';
    if (ask * this.blocked <= 0 && v * this.blocked < 0.05) return call;
    call.stop = near >= 0; call.cap = Math.min(call.cap, 0.15); this.pushing = ask * this.blocked > 0.05 ? this.pushing + dt : 0;
    if (near >= 0 && this.pushing > 0.8 && this.armed[this.why]) {
      const i = this.why; this.armed[i] = false; this.quiet[i] = 30;
      call.say = i === 0 ? `Nose wheel at ${Math.round(deg(now[0]))}° of ${Math.round(deg(max[0]))}°. ${call.out} to straighten it.` : `The tug is folded against the bar. ${call.out} to straighten up.`;
    }
    return call;
  }
}
