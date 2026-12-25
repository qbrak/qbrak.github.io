import { Filter, RATE, dice, edges, finish, hiss, seconds, wander, type Sig } from './dsp.ts';

/**
 * A talking machine for the weather broadcast. It is a formant synthesiser of the kind Dennis Klatt described in 1980: a buzz for the
 * vocal cords, noise for the breath, and five resonances for the mouth, moved from sound to sound by rule. No recording of anyone is in
 * it, and no trained model: only the table of numbers below.
 */
interface Phone { /** First three resonances, Hz. */ f: [number, number, number]; /** Where they end up, for a sound that glides. */ to?: [number, number, number]; ms: number; /** Voice, 0 to 1. */ v?: number; /** Breath through the whole mouth. */ h?: number; /** Rush at a narrow place: loudness, then centre and width in Hz. */ n?: [number, number, number][]; /** Closed with the nose open. */ nose?: boolean; /** Closed, then released. */ stop?: { burst: number; hz: number; wide: number; puff: number } }
const P: Record<string, Phone> = {
  IY: { f: [290, 2250, 2950], ms: 115, v: 1 }, IH: { f: [400, 1950, 2570], ms: 80, v: 1 }, EH: { f: [560, 1800, 2500], ms: 100, v: 1 }, AE: { f: [680, 1700, 2430], ms: 130, v: 1 }, AA: { f: [720, 1130, 2480], ms: 135, v: 1 }, AO: { f: [580, 880, 2500], ms: 130, v: 1 }, AH: { f: [630, 1220, 2450], ms: 90, v: 1 }, UH: { f: [450, 1080, 2300], ms: 85, v: 1 }, UW: { f: [320, 1000, 2250], ms: 115, v: 1 }, ER: { f: [470, 1290, 1620], ms: 125, v: 1 }, AX: { f: [500, 1480, 2480], ms: 55, v: 0.85 },
  EY: { f: [500, 1900, 2550], to: [330, 2230, 2700], ms: 140, v: 1 }, AY: { f: [710, 1180, 2500], to: [390, 2000, 2580], ms: 170, v: 1 }, OW: { f: [550, 1050, 2380], to: [370, 800, 2300], ms: 145, v: 1 }, AW: { f: [720, 1300, 2500], to: [420, 920, 2350], ms: 170, v: 1 }, OY: { f: [560, 850, 2450], to: [380, 1950, 2550], ms: 180, v: 1 },
  L: { f: [360, 960, 2750], ms: 65, v: 0.75 }, R: { f: [340, 1130, 1520], ms: 65, v: 0.8 }, W: { f: [300, 640, 2250], ms: 65, v: 0.75 }, Y: { f: [270, 2250, 3000], ms: 60, v: 0.75 },
  M: { f: [260, 1000, 2200], ms: 70, v: 0.85, nose: true }, N: { f: [260, 1600, 2550], ms: 65, v: 0.85, nose: true }, NG: { f: [260, 2050, 2600], ms: 75, v: 0.85, nose: true },
  S: { f: [330, 1650, 2600], ms: 105, n: [[1, 5200, 2600], [0.34, 3500, 1200]] }, Z: { f: [290, 1650, 2600], ms: 80, v: 0.45, n: [[0.55, 5200, 2600], [0.2, 3500, 1200]] }, SH: { f: [310, 1850, 2550], ms: 110, n: [[0.95, 2650, 900], [0.6, 4300, 2000]] }, ZH: { f: [300, 1850, 2550], ms: 75, v: 0.45, n: [[0.5, 2650, 900]] }, F: { f: [330, 1000, 2150], ms: 95, n: [[0.17, 1500, 2600], [0.2, 6000, 5000]] }, V: { f: [290, 1050, 2150], ms: 60, v: 0.5, n: [[0.09, 1500, 2600], [0.08, 6000, 5000]] }, TH: { f: [330, 1350, 2550], ms: 90, n: [[0.16, 1900, 2800], [0.16, 6000, 4000]] }, DH: { f: [290, 1350, 2550], ms: 45, v: 0.55, n: [[0.05, 1900, 2800]] }, HH: { f: [500, 1500, 2500], ms: 60, h: 0.55 },
  P: { f: [250, 850, 2150], ms: 75, stop: { burst: 0.35, hz: 1000, wide: 1600, puff: 42 } }, T: { f: [250, 1750, 2700], ms: 65, stop: { burst: 0.9, hz: 3700, wide: 2400, puff: 45 } }, K: { f: [250, 1900, 2350], ms: 70, stop: { burst: 0.8, hz: 0, wide: 700, puff: 52 } }, B: { f: [220, 850, 2150], ms: 62, stop: { burst: 0.22, hz: 900, wide: 1500, puff: 6 } }, D: { f: [220, 1750, 2700], ms: 52, stop: { burst: 0.45, hz: 3400, wide: 2200, puff: 9 } }, G: { f: [220, 1900, 2350], ms: 58, stop: { burst: 0.45, hz: 0, wide: 700, puff: 14 } },
  CH: { f: [250, 1800, 2550], ms: 55, stop: { burst: 0.9, hz: 2800, wide: 1200, puff: 70 } }, JH: { f: [230, 1800, 2550], ms: 45, stop: { burst: 0.65, hz: 2700, wide: 1100, puff: 38 } },
};
/** Spoken words as sounds. 1 marks the stressed one. */
const WORDS: Record<string, string> = {
  billings: 'B IH1 L IH NG Z', logan: 'L OW1 G AX N', airport: 'EH1 R P AO R T', information: 'IH N F ER M EY1 SH AX N', kilo: 'K IY1 L OW', zulu: 'Z UW1 L UW', wind: 'W IH1 N D', at: 'AE1 T', visibility: 'V IH Z AX B IH1 L AX T IY', ceiling: 'S IY1 L IH NG', thousand: 'TH AW1 Z AX N D', broken: 'B R OW1 K AX N', temperature: 'T EH1 M P R AX CH ER', minus: 'M AY1 N AX S', dewpoint: 'D UW1 P OY N T', altimeter: 'AE L T IH1 M AX T ER', landing: 'L AE1 N D IH NG', and: 'AE N D', departing: 'D IH P AA1 R T IH NG', runway: 'R AH1 N W EY', right: 'R AY1 T', advise: 'AE D V AY1 Z', on: 'AA1 N', initial: 'IH N IH1 SH AX L', contact: 'K AA1 N T AE K T', you: 'Y UW1', have: 'HH AE1 V',
  zero: 'Z IH1 R OW', one: 'W AH1 N', two: 'T UW1', three: 'TH R IY1', four: 'F OW1 R', five: 'F AY1 V', six: 'S IH1 K S', seven: 'S EH1 V AX N', eight: 'EY1 T', niner: 'N AY1 N ER',
};
/** Made-up weather in the order of FAA Order 7110.65, paragraph 2-9-3. A comma is a short stop and a full stop a long one. */
export const ATIS = 'billings logan airport information kilo. one eight five three zulu. wind two four zero at one two. visibility one zero. ceiling eight thousand broken. temperature minus four, dewpoint minus niner. altimeter two niner eight seven. landing and departing runway two eight right. advise on initial contact you have information kilo.';

/** Smooth a track with a raised-cosine window `ms` wide, in 1 ms frames. This is what makes one sound lean towards the next. */
function lean(x: Float32Array, ms: number) { const h = Math.round(ms / 2), w = Array.from({ length: 2 * h + 1 }, (_, i) => 0.5 + 0.5 * Math.cos(Math.PI * (i - h) / (h + 1))), s = w.reduce((a, b) => a + b), y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) { let v = 0; for (let j = -h; j <= h; j++) v += w[j + h] * x[Math.max(0, Math.min(x.length - 1, i + j))]; y[i] = v / s; } return y; }

/** Say something, as clean speech. `pace` above 1 is slower. */
export function speak(text: string, pace = 1.06, pitch = 104): Sig {
  type Item = { p: Phone; id: string; ms: number; stress: boolean; hush?: number; end?: boolean }; const items: Item[] = [];
  for (const m of text.toLowerCase().matchAll(/([a-z]+)([.,]?)/g)) {
    const ph = WORDS[m[1]]; if (!ph) throw new Error(`No sounds for the word: ${m[1]}`); const list = ph.split(' '), last = m[2] !== '';
    list.forEach((q, i) => { const id = q.replace('1', ''), p = P[id], stress = q.endsWith('1'), vowel = !!p.v && p.v > 0.8 && !p.nose, tail = last && i >= list.length - 3; items.push({ p, id, stress, ms: p.ms * pace * (vowel ? stress ? 1.12 : 0.84 : 1) * (tail && (vowel || p.nose || p.v) ? 1.3 : 1) }); });
    if (m[2]) { items[items.length - 1].end = true; items.push({ p: { f: [500, 1500, 2500], ms: 0 }, id: '_', ms: m[2] === '.' ? 430 : 190, stress: false }); }
  }
  const open = (i: number) => { for (let j = i + 1; j < items.length && j < i + 3; j++) if (items[j].p.v && !items[j].p.nose) return items[j].p.f; for (let j = i - 1; j >= 0 && j > i - 3; j--) if (items[j].p.v) return items[j].p.to ?? items[j].p.f; return [500, 1600, 2500]; };
  const total = Math.ceil(items.reduce((s, q) => s + q.ms + (q.p.stop ? q.p.stop.puff + 8 : 0), 0)) + 160, track = () => new Float32Array(total), F = [track(), track(), track()], V = track(), H = track(), nose = track(), tone = track(), noise: { at: number; len: number; g: number; hz: number; wide: number; soft: number }[] = [];
  let t = 60; const set = (a: number, b: number, f: (i: number, u: number) => void) => { const i0 = Math.round(a), i1 = Math.round(b); for (let i = i0; i < i1 && i < total; i++) f(i, (i - i0) / Math.max(1, i1 - i0)); };
  set(0, 60, i => { F[0][i] = 500; F[1][i] = 1500; F[2][i] = 2500; }); let line = 1, since = 0;
  items.forEach((q, i) => {
    const { p } = q, s = p.stop, t1 = t + q.ms, near = open(i), voiced = 'BDGJH'.includes(q.id) || q.id === 'JH', next = items[i + 1], shut = !next || next.id === '_', cluster = i > 0 && items[i - 1].id === 'S';
    const f = s && !s.hz ? [p.f[0], Math.max(900, Math.min(2300, near[1] * 1.06 + 60)), Math.max(2100, near[2] - 150)] : q.id === 'HH' ? near : p.f, long = s ? s.puff * (cluster || shut ? 0.4 : 1) + 8 : 0, t2 = t1 + long;
    set(t, t2, (k, u) => { for (let j = 0; j < 3; j++) F[j][k] = p.to ? f[j] + (p.to[j] - f[j]) * Math.max(0, Math.min(1, (u - 0.25) / 0.6)) : s && k > t1 ? near[j] * 0.6 + f[j] * 0.4 : f[j]; nose[k] = p.nose ? 1 : 0; tone[k] = line * (1 - 0.1 * Math.min(1, since / 2600)) * (q.stress ? 1.09 : 1); since++; });
    if (q.id === '_') { since = 0; } if (q.end) set(t, t1, (k, u) => { tone[k] *= 1 - 0.13 * u; });
    if (s) { if (voiced) set(t, t1, k => { V[k] = 0.16; }); const hz = s.hz || f[1]; noise.push({ at: t1, len: q.id === 'CH' || q.id === 'JH' ? long : 13, g: s.burst * (shut ? 0.55 : 1), hz, wide: s.wide, soft: q.id === 'CH' || q.id === 'JH' ? 12 : 1 }); if (!voiced && q.id !== 'CH') set(t1 + 6, t2, (k, u) => { H[k] = 0.62 * (1 - 0.45 * u); }); }
    else { set(t, t1, k => { V[k] = (p.v ?? 0) * (q.stress ? 1.08 : 0.94); H[k] = p.h ?? 0; }); for (const [g, hz, wide] of p.n ?? []) noise.push({ at: t - 8, len: q.ms + 14, g, hz, wide, soft: 26 }); }
    t = t2;
  });
  const f1 = lean(F[0], 58), f2 = lean(F[1], 76), f3 = lean(F[2], 76), v = lean(V, 18), h = lean(H, 14), ns = lean(nose, 22), pt = lean(tone, 110);
  const n = Math.round(total / 1000 * RATE), out = seconds(total / 1000), w = hiss(201), R = (hz: number, bw: number) => new Reson(hz, bw), r = [R(500, 70), R(1500, 90), R(2500, 130), R(3450, 220), R(4300, 300)], jit = wander(202, total / 1000, 2, 9), tilt = new Filter('low', 5200, 0.6), hum = new Reson(250, 90), lift = new Filter('peak', 2300, 0.45, 9); let ph = 0;
  for (let i = 0; i < n; i++) {
    const m = Math.min(total - 2, i / RATE * 1000), k = m | 0, u = m - k, at = (x: Float32Array) => x[k] * (1 - u) + x[k + 1] * u;
    if (i % 32 === 0) { const q = at(ns); r[0].tune(at(f1), 65 + 60 * q + 160 * at(h)); r[1].tune(at(f2), 90 + 130 * q); r[2].tune(at(f3), 130 + 130 * q); }
    ph += pitch * at(pt) * (1 + 0.009 * jit(i / RATE)) / RATE; const c = ph - Math.floor(ph);
    // Flow through the cords, already differentiated: a slow opening, then a sharp close that carries the brightness.
    const g = c < 0.4 ? Math.sin(Math.PI * c / 0.4) * 0.3 : c < 0.58 ? -Math.sin(Math.PI * (c - 0.4) / 0.36) : -Math.exp(-(c - 0.58) / 0.018), vv = at(v), x0 = tilt.run(lift.run(g)) * vv + w() * (0.055 * at(h) + 0.006 * vv * (c < 0.6 ? 1 : 0.4)) * 3; let x = x0; for (const q of r) x = q.run(x); out[i] = x * (1 - 0.35 * at(ns)) + hum.run(x0) * 0.05 * at(ns);
  }
  const e = Math.max(...Array.from({ length: Math.floor(n / 800) }, (_, i) => { let s = 0; for (let j = 0; j < 800; j++) s += out[i * 800 + j] ** 2; return Math.sqrt(s / 800); })), d = dice(203);
  for (const q of noise) { const a = Math.round(q.at / 1000 * RATE), len = Math.round(q.len / 1000 * RATE), f = new Filter('band', Math.min(q.hz, 9000), Math.max(0.4, q.hz / q.wide)), s = q.soft / 1000 * RATE; for (let i = 0; i < len && a + i < n; i++) { const y = f.run(d() * 2 - 1) * q.g * e * 0.62 * Math.min(1, i / s) * Math.min(1, (len - i) / Math.min(s, len / 2)); if (a + i >= 0) out[a + i] += y; } }
  return finish(out, 0.8, 70);
}
/** Klatt's resonator: unity gain at 0 Hz, so a chain of them keeps the balance between formants by itself. */
class Reson { private a = 0; private b = 0; private c = 0; private y1 = 0; private y2 = 0; constructor(hz: number, bw: number) { this.tune(hz, bw); } tune(hz: number, bw: number) { const r = Math.exp(-Math.PI * bw / RATE); this.c = -r * r; this.b = 2 * r * Math.cos(2 * Math.PI * hz / RATE); this.a = 1 - this.b - this.c; } run(x: number) { const y = this.a * x + this.b * this.y1 + this.c * this.y2; this.y2 = this.y1; this.y1 = y; return y; } }

/** Any speech as it comes out of a hand-held airband radio: a narrow AM voice, levelled hard, on a bed of hiss, with the squelch opening and closing. */
export function overRadio(speech: Sig, band: [number, number] = [350, 2700]): Sig {
  const lead = Math.round(0.42 * RATE), tail = Math.round(0.5 * RATE), n = speech.length + lead + tail, x = seconds(n / RATE), w = hiss(211), hp = [new Filter('high', band[0], 0.54), new Filter('high', band[0], 1.3)], lp = [new Filter('low', band[1], 0.54), new Filter('low', band[1], 1.3)], box = new Filter('peak', 1750, 1.1, 5), bed = new Filter('band', 1500, 0.4), mic = new Filter('peak', 2100, 0.5, 10), fade = wander(212, n / RATE, 0.2, 1.4), d = dice(213); let env = 0.05, crack = 0;
  for (let i = 0; i < n; i++) {
    const s = speech[i - lead] ?? 0, t = i / RATE, end = (n - i) / RATE, open = t < 0.05 ? 0 : 1; let y = mic.run(s); for (const f of hp) y = f.run(y); env = Math.max(Math.abs(y), env * 0.99985); y *= 0.55 / Math.max(0.08, env);
    if (d() < 2.2 / RATE) crack = 0.5 * d(); crack *= 0.994; const r = w(), squelch = t < 0.17 ? 1.5 : end < 0.16 ? 1.9 : 0; y = y + bed.run(r) * (0.05 * (1 + 0.4 * fade(t)) + crack * 0.5 + squelch) * open; y = Math.tanh(1.5 * y) / 1.5; for (const f of lp) y = f.run(y); x[i] = end < 0.012 ? 0 : box.run(y) * open;
  }
  return edges(finish(x, 0.8, 200), 0.001, 0.004);
}
