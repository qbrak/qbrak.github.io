/** Small signal tools shared by the synthesised ramp sounds. No browser code, so everything can be measured in Node. */

/** Samples per second of every made sound. Nothing here has anything worth hearing above 14 kHz. */
export const RATE = 32000;
export type Sig = Float32Array<ArrayBuffer>;
export const seconds = (s: number): Sig => new Float32Array(Math.round(s * RATE));

/** Repeatable random numbers, 0 to 1. A sound is the same every time it is made. */
export function dice(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hiss = (seed: number) => { const d = dice(seed); return () => d() * 2 - 1; };

export type Shape = 'low' | 'high' | 'band' | 'peak';
/** Second-order filter after the Audio EQ Cookbook. `tune` may be called while it runs. */
export class Filter {
  private b0 = 1; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0; private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  constructor(private shape: Shape, hz: number, q = 0.707, private db = 0, private rate = RATE) { this.tune(hz, q); }
  tune(hz: number, q = 0.707) {
    const w = 2 * Math.PI * Math.min(hz, this.rate * 0.47) / this.rate, c = Math.cos(w), al = Math.sin(w) / 2 / q, A = 10 ** (this.db / 40); let b0, b1, b2, a0 = 1 + al, a2 = 1 - al;
    if (this.shape === 'low') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (this.shape === 'high') { b0 = b2 = (1 + c) / 2; b1 = -1 - c; } else if (this.shape === 'band') { b0 = al; b1 = 0; b2 = -al; } else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = -2 * c / a0; this.a2 = a2 / a0;
  }
  run(x: number) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
/** Noise that falls 3 dB per octave (Paul Kellet's filter). */
export function pink(seed: number) { const w = hiss(seed); let a = 0, b = 0, c = 0; return () => { const x = w(); a = 0.99765 * a + x * 0.099046; b = 0.963 * b + x * 0.2965164; c = 0.57 * c + x * 1.0526913; return (a + b + c + x * 0.1848) * 0.25; }; }

/** A line through points [time, value], eased between them. */
export function curve(...pts: [number, number][]) { return (t: number) => { if (t <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (t < pts[i][0]) { const [a, x] = pts[i - 1], [b, y] = pts[i], k = (t - a) / (b - a); return x + (y - x) * k * k * (3 - 2 * k); } return pts[pts.length - 1][1]; }; }
/** Slow wander between about -1 and 1 that repeats exactly after `span` seconds, so it is safe in a loop. */
export function wander(seed: number, span: number, from: number, to: number, n = 6) {
  const d = dice(seed), w = Array.from({ length: n }, () => ({ k: Math.max(1, Math.round((from + (to - from) * d()) * span)) * 2 * Math.PI / span, p: d() * 2 * Math.PI })), g = 1 / Math.sqrt(n / 2) / 1.6;
  return (t: number) => { let s = 0; for (const q of w) s += Math.sin(q.k * t + q.p); return s * g; };
}
/** Turn noise that is `over` samples too long into a seamless loop: the tail fades into the start. */
export function seam(x: Sig, over: number): Sig { const n = x.length - over, y = x.slice(0, n) as Sig; for (let i = 0; i < over; i++) { const k = i / over * Math.PI / 2; y[i] = x[i] * Math.sin(k) + x[n + i] * Math.cos(k); } return y; }
/** Round a frequency so that a whole number of cycles fits in a loop. */
export const fit = (hz: number, span: number) => Math.round(hz * span) / span;

/** One ringing mode of a struck body: frequency, loudness and the time in seconds to fall by 60 dB. */
export type Mode = [hz: number, gain: number, t60: number];
/** Hit a body: `force` drives every mode, and the result is added to `out` from sample `at`. */
export function strike(out: Sig, at: number, force: ArrayLike<number>, modes: Mode[], gain = 1) {
  for (const [hz, g, t60] of modes) {
    if (hz > RATE * 0.45) continue; const r = Math.exp(-6.91 / t60 / RATE), th = 2 * Math.PI * hz / RATE, a = 2 * r * Math.cos(th), b = -r * r, k = Math.sin(th) * g * gain, end = Math.min(out.length, at + force.length + Math.ceil(t60 * RATE * 1.2)); let y1 = 0, y2 = 0;
    for (let i = at; i < end; i++) { const j = i - at, y = a * y1 + b * y2 + (j < force.length ? force[j] * k : 0); y2 = y1; y1 = y; out[i] += y; }
  }
}
/** The push of one contact: half a sine, `ms` long, with area 1. Harder things and harder hits are shorter, which sounds brighter. */
export function knock(ms: number) { const n = Math.max(2, Math.round(ms / 1000 * RATE)), f = new Float32Array(n); let s = 0; for (let i = 0; i < n; i++) s += f[i] = Math.sin(Math.PI * (i + 0.5) / n); for (let i = 0; i < n; i++) f[i] /= s; return f; }
/** A burst of filtered noise added at `at`: attack and decay in seconds. */
export function puff(out: Sig, at: number, len: number, up: number, down: number, gain: number, filters: Filter[], seed: number) { const w = hiss(seed), n = Math.round(len * RATE); for (let i = 0; i < n && at + i < out.length; i++) { const t = i / RATE; let x = w(); for (const f of filters) x = f.run(x); if (at + i >= 0) out[at + i] += x * gain * Math.min(1, t / up) * Math.exp(-t / down); } }

/** Soften the first and last moments, so nothing starts or ends with a click. */
export function edges(x: Sig, up: number, down: number) { const a = Math.round(up * RATE), b = Math.round(down * RATE); for (let i = 0; i < a; i++) x[i] *= i / a; for (let i = 0; i < b; i++) x[x.length - 1 - i] *= i / b; return x; }
export const peakOf = (x: ArrayLike<number>) => { let m = 0; for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i])); return m; };
/** Remove any standing offset and rumble no speaker can play, then scale to a peak. */
export function finish(x: Sig, top = 0.8, floor = 25, loop = false): Sig {
  const f = new Filter('high', floor); if (loop) for (let i = Math.max(0, x.length - RATE); i < x.length; i++) f.run(x[i]); for (let i = 0; i < x.length; i++) x[i] = f.run(x[i]);
  const k = top / (peakOf(x) || 1); for (let i = 0; i < x.length; i++) x[i] *= k; return x;
}
/** Hold back stray spikes above `top` before scaling, so that one odd peak does not make a whole sound quiet. */
export function tame(x: Sig, top: number) { for (let i = 0; i < x.length; i++) { const v = x[i] / top, a = Math.abs(v); if (a > 0.7) x[i] = Math.sign(v) * top * (0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3)); } return x; }
export const rmsOf = (x: ArrayLike<number>, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / Math.max(1, b - a)); };
