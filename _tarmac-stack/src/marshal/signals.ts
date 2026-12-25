import { clamp } from '../engine/math.ts';

/**
 * Reads marshalling signals from the way two hands move. The signals are the ICAO ones (Annex 2, Appendix 1).
 * `left` and `right` are the pilot's: the marshaller stands face to face, so an outstretched right arm sends the aircraft to its left.
 */
export type Kind = 'none' | 'gate' | 'ahead' | 'left' | 'right' | 'slow' | 'closing' | 'stop' | 'estop' | 'brakes' | 'cut';
export interface Signal { kind: Kind; /** 0 to 1: how briskly the wands beat, or for `closing` how near they are to crossing. */ rate: number }
/** One hand. u: 0 in front of the shoulder, 1 straight out to the side, negative across the body. v: 0 chest, 0.6 head, 1 overhead, -1 knees. */
export interface Hand { u: number; v: number; /** In use, rather than hanging at the side. */ on: boolean }
/** What the job is up to, which settles what a one-handed signal means. */
export type Phase = 'arrive' | 'taxi' | 'stopped' | 'braked' | 'cut';

export const NAMES: Record<Kind, string> = { none: 'Arms down', gate: 'This is your stand', ahead: 'Straight ahead', left: 'Turn → (their left)', right: '← Turn (their right)', slow: 'Slow down', closing: 'Stop coming', stop: 'Stop', estop: 'Emergency stop', brakes: 'Set brakes', cut: 'Cut engines' };

/** Shortest stroke that counts as a beat of the wand. */ const STROKE = 0.15;
/** Hand speed, in arm lengths a second, that turns a stop into an emergency stop. */ const SNAP = 2.7;
class Beat {
  /** Smoothed speed of the hand up and down. */ energy = 0; /** Height of the hand, smoothed over a beat. */ mid = 0; since = 9; private hi = 0; private lo = 0; private dir = 0; private last = 0; private on = false;
  move(h: Hand, dt: number) {
    this.since += dt; if (!h.on) { this.on = false; this.energy *= Math.exp(-dt / 0.15); return; }
    if (!this.on) { this.on = true; this.hi = this.lo = this.last = this.mid = h.v; this.dir = 0; this.energy = 0; this.since = 9; return; }
    const speed = Math.abs(h.v - this.last) / dt; this.last = h.v; this.mid += (h.v - this.mid) * (1 - Math.exp(-dt / 0.28)); this.energy += (Math.min(speed, 8) - this.energy) * (1 - Math.exp(-dt / 0.3));
    this.hi = Math.max(this.hi, h.v); this.lo = Math.min(this.lo, h.v);
    const turned = this.dir >= 0 && this.hi - h.v > STROKE ? -1 : this.dir <= 0 && h.v - this.lo > STROKE ? 1 : 0;
    // The first move after the hand arrives only sets the direction. A beat is a move there and back.
    if (turned) { if (this.dir) this.since = 0; this.dir = turned; if (turned < 0) this.lo = h.v; else this.hi = h.v; }
  }
  get beating() { return this.since < 0.8 && this.energy > 0.3; }
  get rate() { return clamp((this.energy - 0.5) / 2.6, 0, 1); }
}

export class Reader {
  /** One finger is driving both hands, which makes every move up look quick. */ solo = false;
  private L = new Beat(); private R = new Beat(); private out: Signal = { kind: 'none', rate: 0 }; private raw: Kind = 'none'; private held = 0; private idle = 0; private high = 0; private snap = [0, 0]; /** Seconds since both arms were out wide, on the way round to an ordinary stop. */ private wide = 9; private past: { t: number; p: number[] }[] = [];
  private still = 0; private trail: { t: number; u: number; v: number }[] = []; private t = 0; private side = ''; /** After pointing out the stand, the arms must come down before the top means stop. */ private armed = true;
  reset() { Object.assign(this, new Reader()); }
  read(l: Hand, r: Hand, dt: number, phase: Phase): Signal {
    if (dt <= 0) return this.out; this.t += dt; this.L.move(l, dt); this.R.move(r, dt);
    const [k, rate] = this.look(l, r, dt, phase);
    if (k === this.raw) this.held += dt; else { this.raw = k; this.held = 0; }
    const now = this.out;
    if (k === now.kind) { now.rate = k === 'closing' ? rate : now.rate + (rate - now.rate) * (1 - Math.exp(-dt / 0.2)); this.idle = 0; }
    else if (k === 'none') { this.idle += dt; if (this.idle > 0.4) this.out = { kind: 'none', rate: 0 }; }
    else if (this.held >= (k === 'estop' || k === 'stop' ? 0 : phase === 'stopped' && k !== 'brakes' ? 0.5 : k === 'ahead' && now.kind !== 'none' ? 0.25 : 0.1)) { this.out = { kind: k, rate }; this.idle = 0; }
    return this.out;
  }
  private look(l: Hand, r: Hand, dt: number, phase: Phase): [Kind, number] {
    // Speed over the last tenth of a second. Single frames lie: touches arrive in bursts.
    const both = l.on && r.on, at = [l.u, l.v, r.u, r.v]; this.past.push({ t: this.t, p: at }); while (this.past[0].t < this.t - 0.1) this.past.shift(); const o = this.past[0], span = Math.max(this.t - o.t, 0.05), sl = Math.hypot(at[0] - o.p[0], at[1] - o.p[1]) / span, sr = Math.hypot(at[2] - o.p[2], at[3] - o.p[3]) / span, speed = l.on && r.on ? Math.max(sl, sr) : l.on ? sl : sr; if (!both) this.past = [this.past[this.past.length - 1]]; this.snap = [sl, sr].map((v, i) => Math.max(both ? v : 0, this.snap[i] - dt * 7)); this.wide = both && l.u > 0.5 && r.u > 0.5 ? 0 : this.wide + dt;
    const top = both && l.v > 0.82 && r.v > 0.82 && l.u < 0.6 && r.u < 0.6; this.high = top ? this.high + dt : 0; if (phase === 'arrive') this.armed = false; else if (!both || Math.min(l.v, r.v) < 0.7) this.armed = true;
    if (top) { if (phase === 'arrive') return this.high > 0.15 ? ['gate', 1] : ['none', 0]; const was = this.out.kind; if (this.high > (was === 'ahead' ? 0.28 : 0.12) && this.armed) { return was === 'estop' || was !== 'stop' && this.wide > 0.45 && Math.min(...this.snap) > SNAP * (this.solo ? 1.7 : 1) ? ['estop', 1] : ['stop', 1]; } }
    const out = (h: Hand, b: Beat) => h.on && h.u > 0.6 && h.v > -0.42 && h.v < 0.6 && !(b.beating && b.rate > 0.45);
    const lo = out(l, this.L), ro = out(r, this.R);
    if (both && phase !== 'braked') {
      // Both hands low is slow down. Patting makes it plain, but holding them there reads the same.
      const was = this.out.kind, low = was === 'slow' ? -0.08 : -0.24; if (this.L.mid < low && this.R.mid < low && l.v < 0.1 && r.v < 0.1 && this.armed) return ['slow', (this.L.rate + this.R.rate) / 2];
      if (ro && !lo && (this.L.beating || this.out.kind === 'left')) return ['left', this.L.beating ? this.L.rate : 0]; if (lo && !ro && (this.R.beating || this.out.kind === 'right')) return ['right', this.R.beating ? this.R.rate : 0];
      // Arms out and coming up together: the closer the wands, the sooner the aircraft should be still.
      const up = (h: Hand) => Math.hypot(h.u, h.v) > 0.72 && h.v > -0.35 ? clamp((Math.atan2(h.v, h.u) - 0.12) / 1.2, 0, 1) : -1, a = up(l), b = up(r); if (this.armed && a >= 0 && b >= 0 && !(this.L.beating && this.R.beating && l.u < 0.4 && r.u < 0.4)) return ['closing', (a + b) / 2];
      if (this.L.beating && this.R.beating && l.u < 0.6 && r.u < 0.6) return ['ahead', (this.L.rate + this.R.rate) / 2];
    }
    if (l.on !== r.on) {
      const h = l.on ? l : r, b = l.on ? this.L : this.R, name = l.on ? 'l' : 'r'; if (name !== this.side) { this.side = name; this.trail = []; this.still = 0; }
      if (b.beating && phase === 'stopped' && this.solo) return ['ahead', b.rate * 0.6];
      this.trail.push({ t: this.t, u: h.u, v: h.v }); while (this.trail[0].t < this.t - 0.9) this.trail.shift();
      // Judged over a quarter of a second, and a tremble only sets it back a little: no thumb is perfectly still.
      const was = this.trail.find(q => q.t > this.t - 0.25) ?? h, moved = Math.hypot(h.u - was.u, h.v - was.v); this.still = h.v < 0.12 || h.v > 0.9 || h.u > 0.75 ? 0 : moved < 0.2 ? this.still + dt : Math.max(0, this.still - dt * 2);
      if (phase === 'stopped' && this.still > 0.55) return ['brakes', 1];
      if (phase === 'braked') { const us = this.trail.map(q => q.u), wide = Math.max(...us) - Math.min(...us), vs = this.trail.map(q => q.v), tall = Math.max(...vs) - Math.min(...vs); if (wide > 0.7 && tall < wide * 0.75 && vs.every(v => v > -0.35 && v < 0.95)) return ['cut', 1]; }
    } else { this.trail = []; this.still = 0; }
    return ['none', 0];
  }
  /** How far the open palm has closed into a fist, for drawing. */ get fist() { return clamp((this.still - 0.25) / 0.3, 0, 1); }
}

/** Turns one finger, or a mouse, into two hands. Middle: both beat together. Towards a side: that arm goes out and the other one beats. Top: wands cross. */
export class OneHand {
  private side = 0; private l: Hand | null = null; private r: Hand | null = null;
  hands(x: number, y: number, phase: Phase, dt: number): [Hand, Hand] {
    const top = clamp((y - 0.62) / 0.22, 0, 1), v = y + (1 - y) * top; this.side = top > 0.5 ? 0 : x > 0.62 ? 1 : x < -0.62 ? -1 : Math.abs(x) < 0.4 ? 0 : this.side;
    const u = 0.05 * (1 - top), beat = { u, v, on: true }, wide = { u: 1, v: 0.04, on: true }, L = this.side < 0 ? wide : beat, R = this.side > 0 ? wide : beat;
    // Arms take a moment to travel, so changing sides is never mistaken for a snap.
    const k = 1 - Math.exp(-dt / 0.07), go = (a: Hand | null, b: Hand) => (a ? { u: a.u + (b.u - a.u) * k, v: Math.abs(b.v - a.v) < 0.3 ? b.v : a.v + (b.v - a.v) * k, on: true } : { ...b }); this.l = go(this.l, L); this.r = go(this.r, R); return [{ ...this.l }, { ...this.r }];
  }
  drop() { this.l = this.r = null; this.side = 0; }
}

/** Plays a signal with two hands, for the keyboard, the on-screen lesson and the tests. `t` is seconds since it began, `brisk` 0 to 1. */
export function perform(kind: Kind, t: number, brisk = 0.5): [Hand, Hand] {
  const h = (u: number, v: number, on = true): Hand => ({ u, v, on }), w = Math.sin(t * (5.5 + brisk * 5)), beat = h(0.05, 0.3 + 0.32 * w), away = h(0.2, -1, false), ease = (x: number) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  switch (kind) {
    case 'gate': return [h(0.12, 0.97), h(0.12, 0.97)];
    case 'ahead': return [beat, { ...beat }];
    case 'left': return [beat, h(1, 0.03)];
    case 'right': return [h(1, 0.03), beat];
    case 'slow': { const p = h(0.4, -0.5 + 0.25 * w); return [p, { ...p }]; }
    case 'closing': case 'stop': { const a = 0.05 + (Math.PI / 2 - 0.05) * ease(t / 1.3), p = h(Math.cos(a), Math.sin(a)); return [p, { ...p }]; }
    case 'estop': { const p = h(0, Math.min(1, t / 0.12)); return [p, { ...p }]; }
    case 'brakes': return [away, h(0.25, 0.4)];
    case 'cut': return [away, h(0.55 - 1.15 * ease((t % 1.1) / 0.45), 0.42)];
    default: return [away, { ...away }];
  }
}
