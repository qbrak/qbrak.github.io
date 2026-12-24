import type { Air } from '../render/air.ts';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** 0 below `a`, 1 above `b`, smooth between. */
const ease = (v: number, a: number, b: number) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** Slow wander, -1 to 1. */
const wander = (t: number, p: number) => (Math.sin(t * 0.83 + p) + Math.sin(t * 2.17 + p * 2.3) * 0.6 + Math.sin(t * 5.3 + p * 4.1) * 0.3) / 1.9;

/** Overall loudness of each part. The idling tug motor is about -32 dB RMS and pulls at -24, so steady weather stays below those. */
const MIX = { few: 0.28, many: 0.2, sheet: 0.1, ground: 1, roof: 3, wind: 0.36, howl: 0.7, cricket: 0.03, bird: 0.045, thunder: 1 };
const PAUSED = 0.25, SOUND = 343, MOST = 8, REACH = 25000;

/** A looping buffer behind its own gain. The source runs only while it can be heard. */
class Loop {
  private src: AudioBufferSourceNode | null = null; private readonly g: GainNode; private quiet = 0;
  constructor(private c: AudioContext, private make: () => AudioBuffer | null, to: AudioNode[]) { this.g = c.createGain(); this.g.gain.value = 0; for (const n of to) this.g.connect(n); }
  set(level: number, k = 0.4, rate = 1) {
    const t = this.c.currentTime; if (level > 0.0002) this.quiet = t; else level = 0;
    if (!this.src) {
      if (!level) return; const b = this.make(); if (!b) return;
      const s = this.src = this.c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = rate; s.connect(this.g); s.start(t, Math.random() * b.duration);
    }
    this.g.gain.setTargetAtTime(level, t, k); this.src.playbackRate.setTargetAtTime(rate, t, 0.5);
    if (t - this.quiet > 3 + k * 8) this.stop(t);
  }
  stop(at: number) { const s = this.src; if (!s) return; this.src = null; s.onended = () => s.disconnect(); s.stop(at); }
}

/** One bird note: start and end pitch in Hz, length and the gap after it in seconds, loudness. */
interface Note { a: number; b: number; len: number; gap: number; vol: number }

/**
 * Rain, wind, thunder and the birds and crickets of the airfield, all synthesised. It plays into the game's own output.
 * A phone speaker gives almost nothing below 400 Hz, so each sound, thunder too, has a part above that.
 */
export class WeatherSound {
  private readonly bus: GainNode; private readonly veil: BiquadFilterNode; private readonly boomTone: BiquadFilterNode; private readonly storm: GainNode;
  private readonly ground: GainNode; private readonly roof: GainNode; private readonly windTone: BiquadFilterNode; private readonly howls: BiquadFilterNode[];
  private readonly few: Loop; private readonly many: Loop; private readonly sheet: Loop; private readonly wind: Loop; private readonly howl: Loop; private readonly crickets: Loop;
  private readonly bufs = new Map<string, AudioBuffer>(); /** One buffer is built per update, so a change of weather never costs a frame. */ private built = false;
  private readonly strikes = new Set<() => void>(); private readonly phase = Math.random() * 40; private dead = false;
  private songs: Note[][] = []; private song = 0; private birdAt = 0; private flute: PeriodicWave | null = null; private readonly birds: GainNode;

  constructor(private c: AudioContext, out: AudioNode) {
    this.bus = this.gain(1, out); this.veil = this.filter('lowpass', 18000, 0.5, this.bus);
    // Thunder ends in a soft curve that cannot pass 0.57, however many strikes overlap.
    const soft = c.createWaveShaper(), curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) curve[i] = 0.62 * Math.tanh((i / 512 - 1) * 1.6);
    soft.curve = curve; soft.connect(this.bus); this.boomTone = this.filter('lowpass', 15000, 0.5, soft); this.storm = this.gain(MIX.thunder, this.boomTone);
    // The same drops are heard as a hiss on tarmac, or through the ringing notes of a steel roof.
    this.ground = this.gain(1, this.veil); this.roof = this.gain(0, this.veil); const tar = this.filter('highpass', 900, 0.5, this.ground);
    const steel = [[430, 3], [790, 4], [1370, 5]].map(([f, q]) => this.filter('bandpass', f, q, this.roof)), rain = [tar, ...steel];
    this.few = new Loop(c, () => this.buf('few', this.makeFew), rain); this.many = new Loop(c, () => this.buf('many', this.makeMany), rain);
    this.sheet = new Loop(c, this.noise, [this.filter('bandpass', 2600, 0.4, this.ground), ...steel]);
    this.wind = new Loop(c, this.noise, [this.windTone = this.filter('lowpass', 500, 0.4, this.veil)]);
    this.howls = [this.filter('bandpass', 560, 16, this.veil), this.filter('bandpass', 860, 24, this.veil)]; this.howl = new Loop(c, this.noise, this.howls);
    this.crickets = new Loop(c, () => this.buf('crickets', this.makeCrickets), [this.veil]); this.birds = this.gain(1, this.veil);
  }

  /** Called about 20 times a second. `under` 0..1 = listener under a steel hangar roof; `run` false = paused (duck, do not stop dead). */
  update(air: Air, under: number, run: boolean) {
    if (this.dead) return; this.built = false; const t = this.c.currentTime, set = (p: AudioParam, v: number, k = 0.4) => p.setTargetAtTime(v, t, k);
    const u = clamp(under), hush = clamp(air.snow * 1.6), gust = Math.max(0, air.gust), w = wander(t, this.phase);
    set(this.bus.gain, run ? 1 : PAUSED, 0.15); set(this.veil.frequency, 18000 * (1 - hush) + 2200 * hush); set(this.boomTone.frequency, 15000 * (1 - Math.max(u * 0.88, hush * 0.8)));
    // Rain: separate drops first, then a thick patter, then a sheet of water. It breathes a little with the wind.
    const r = clamp(air.rain), breath = 1 + w * 0.12 * ease(gust, 3, 14);
    this.few.set(MIX.few * ease(r, 0, 0.3) ** 0.6 * (1 - r * 0.4), 0.4, 0.88 + r * 0.25); this.many.set(MIX.many * ease(r, 0.05, 0.8) * breath, 0.4, 0.9 + r * 0.2); this.sheet.set(MIX.sheet * clamp((r - 0.2) / 0.8) ** 1.4 * breath);
    set(this.ground.gain, MIX.ground * (1 - u * 0.88)); set(this.roof.gain, MIX.roof * u);
    // Wind: a low rush that opens up with speed, and two thin notes that slide with each gust. Falling snow and a roof both take the edge off.
    const blow = clamp((gust - 1.5) / 17) ** 1.25, soften = (1 - hush * 0.45) * (1 - u * 0.5);
    this.wind.set(MIX.wind * blow * soften * (1 + w * 0.22), 0.3); set(this.windTone.frequency, (380 + gust * 42) * (1 - u * 0.35) * (1 + w * 0.15), 0.3);
    this.howl.set(MIX.howl * ease(gust, 8.5, 22) * soften * (1 + wander(t, this.phase + 9) * 0.5), 0.3);
    const note = (430 + Math.min(gust, 30) * 17) * (1 + w * 0.09); set(this.howls[0].frequency, note, 0.3); set(this.howls[1].frequency, note * 1.53 * (1 + wander(t, this.phase + 5) * 0.06), 0.3);
    // The airfield itself.
    const dry = 1 - ease(r, 0, 0.06), calm = 1 - ease(gust, 6, 12), indoors = 1 - u * 0.7;
    const night = air.season === 'summer' ? ease(-air.sunAlt, 2, 9) * ease(air.temp, 13, 16) * (1 - hush) : 0;
    this.crickets.set(MIX.cricket * night * dry * calm * indoors, 1.2, clamp(0.9 + (air.temp - 14) * 0.012, 0.9, 1.1));
    const lark = air.day > 74 && air.day < 200 && air.hour < 11 && air.sunAlt > -4 && air.temp > 1 && air.snow < 0.02 ? dry * calm : 0;
    set(this.birds.gain, lark * indoors); if (!lark) this.birdAt = 0; else if (!this.birdAt) this.birdAt = t + rnd(2, 9); else if (t > this.birdAt && run) this.birdAt = t + this.sing(t + 0.05) + (Math.random() < 0.25 ? rnd(30, 60) : rnd(9, 22));
    // Thunder has to start at once, so its buffers are made as soon as a storm is on its way.
    if (air.kind === 'storm' && this.noise()) this.buf('rumble', this.makeRumble);
  }

  /** Thunder for a lightning strike `metres` away. Delays itself by metres / 343 s. `power` 0..1. */
  thunder(metres: number, power = 0.7) {
    if (this.dead || !(metres < REACH) || this.strikes.size >= MOST) return;
    const c = this.c, d = Math.max(0, metres), p = clamp(power), t0 = c.currentTime + 0.01 + d / SOUND, near = 1 - ease(d, 1100, 3000);
    this.built = false; const rumble = this.buf('rumble', this.makeRumble)!; this.built = false; const noise = this.noise()!;
    const nodes: AudioNode[] = [], srcs: AudioBufferSourceNode[] = [], keep = <T extends AudioNode>(n: T) => { nodes.push(n); return n; };
    const play = (b: AudioBuffer, at: number, len: number, rate: number, to: AudioNode[]) => { const s = keep(c.createBufferSource()); s.buffer = b; s.loop = true; s.playbackRate.value = rate; for (const n of to) s.connect(n); s.start(at, Math.random() * b.duration); s.stop(at + len); srcs.push(s); };
    const pan = keep(c.createStereoPanner()); pan.pan.value = rnd(-0.6, 0.6); pan.connect(this.storm);
    const loud = (0.4 + 0.6 * p) * (0.16 + 0.84 / (1 + (d / 4200) ** 1.5)) * (1 - ease(d, 17000, REACH) * 0.7);

    // The roll: sound from different parts of the bolt arrives at different times, as swells of uneven size.
    const len = near > 0.5 ? rnd(6, 9.5) : clamp(rnd(7, 11) + d / 3000, 6, 15), rise = near > 0.5 ? 0.03 : rnd(0.5, 1.1) + d / 15000, tear = near * rnd(0.12, 0.45), rate = 50, count = Math.round(rnd(4, 7)), env = new Float32Array(Math.ceil(len * rate));
    const swells = Array.from({ length: count }, (_, i) => { const first = i === 0, at = first ? 0 : (i + rnd(-0.35, 0.35)) / count * len * 0.85; return { at, up: first ? rise : rnd(0.25, 0.9), down: rnd(0.45, 1.3) * (first && near > 0.5 ? 0.8 : 1), v: first ? 0.55 + near * 0.45 : rnd(0.3, 1) * (1 - 0.65 * at / len) * (1 - near * 0.45) }; });
    for (let i = 0; i < env.length; i++) { const s = i / rate; let v = 0.12 * ease(s, 0, rise * 2); for (const w of swells) { const q = s - w.at; if (q > 0) v = Math.hypot(v, w.v * (q < w.up ? Math.sin(q / w.up * Math.PI / 2) : Math.exp((w.up - q) / w.down))); } env[i] = v * (1 - ease(s, len * 0.72, len - 0.05)); } env[0] = env[env.length - 1] = 0;
    const body = keep(this.gain(0, pan)), at = t0 + tear; body.gain.setValueCurveAtTime(env, at, len);
    // The deep part is for headphones; the band around 600 Hz is what a phone can play.
    const deep = keep(this.filter('lowpass', 150 + near * 160, 0.6, keep(this.gain(loud * 0.8, body)))), mid = keep(this.filter('bandpass', rnd(520, 640) + near * 160, 0.7, keep(this.gain(loud * (1.5 + near * 0.5), body))));
    play(rumble, at, len, rnd(0.8, 1.2), [deep, mid]);

    if (near > 0.02) {
      // The tear: a burst of sharp snaps that ends in the main crack.
      const fast = 1500, n = Math.ceil((tear + 1.1) * fast), snap = new Float32Array(n), hits = Array.from({ length: Math.round(8 + tear * rnd(35, 60)) }, (_, i) => { const k = i ? Math.random() ** 0.7 : 0; return { at: k * tear, v: rnd(0.12, 0.35) * (1 + k), k: rnd(35, 130) }; });
      hits.push({ at: tear, v: 1, k: 16 }, { at: tear + rnd(0.05, 0.12), v: rnd(0.3, 0.6), k: 22 }, { at: tear + rnd(0.16, 0.35), v: rnd(0.15, 0.4), k: 12 });
      for (const h of hits) for (let i = Math.max(1, Math.ceil(h.at * fast)); i < n; i++) { const v = h.v * Math.exp((h.at - i / fast) * h.k); if (v < 0.001) break; snap[i] = Math.min(1, snap[i] + v); } snap[n - 1] = 0;
      const crack = keep(this.gain(0, pan)); crack.gain.setValueCurveAtTime(snap.map(v => v * loud * near * 0.6), t0, n / fast);
      const tone = keep(this.filter('lowpass', 9000, 0.5, crack)); tone.frequency.setValueAtTime(9000, t0 + tear); tone.frequency.exponentialRampToValueAtTime(900, t0 + tear + 0.9);
      play(noise, t0, tear + 1.1, 1, [keep(this.filter('highpass', 380, 0.5, tone))]);
    }
    let left = srcs.length; const free = () => { for (const s of srcs) { s.onended = null; try { s.stop(); } catch { /* already over */ } } for (const x of nodes) x.disconnect(); this.strikes.delete(free); };
    for (const s of srcs) s.onended = () => { if (!--left) free(); }; this.strikes.add(free);
  }

  dispose() {
    if (this.dead) return; const t = this.c.currentTime; this.dead = true; this.bus.gain.setTargetAtTime(0, t, 0.03);
    for (const l of [this.few, this.many, this.sheet, this.wind, this.howl, this.crickets]) l.stop(t + 0.25);
    setTimeout(() => { for (const f of [...this.strikes]) f(); this.bus.disconnect(); this.bufs.clear(); }, 300);
  }

  private gain(v: number, to: AudioNode) { const g = this.c.createGain(); g.gain.value = v; g.connect(to); return g; }
  private filter(type: BiquadFilterType, f: number, q: number, to: AudioNode) { const b = this.c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; }

  /** A western meadowlark: one to three clear whistles, then a quick bubbling fall. Returns its length. A bird repeats one song a few times before it changes. */
  private sing(t: number) {
    const c = this.c; if (!this.songs.length) this.songs = Array.from({ length: 4 }, () => this.compose()); if (Math.random() < 0.3) this.song = Math.floor(Math.random() * 4);
    this.flute ??= c.createPeriodicWave(new Float32Array([0, 0, 0, 0]), new Float32Array([0, 1, 0.07, 0.025])); const o = c.createOscillator(), g = c.createGain(), pan = c.createStereoPanner(), far = Math.random(), start = t;
    o.setPeriodicWave(this.flute); g.gain.value = 0; pan.pan.value = rnd(-0.8, 0.8); o.connect(g).connect(pan).connect(this.birds); o.frequency.value = this.songs[this.song][0].a; o.start(t);
    for (const n of this.songs[this.song]) {
      const v = MIX.bird * n.vol * (1 - far * 0.7), soft = Math.min(0.02, n.len * 0.3); o.frequency.setValueAtTime(n.a, t); o.frequency.linearRampToValueAtTime(n.b, t + n.len);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + soft); g.gain.linearRampToValueAtTime(v * 0.7, t + n.len - soft); g.gain.linearRampToValueAtTime(0, t + n.len); t += n.len + n.gap;
    }
    o.stop(t + 0.05); o.onended = () => { o.disconnect(); g.disconnect(); pan.disconnect(); }; return t - start;
  }
  private compose() {
    const s: Note[] = [], top = rnd(2300, 2900); for (let i = Math.round(rnd(1, 3)); i > 0; i--) { const f = top * rnd(0.72, 1.05); s.push({ a: f, b: f * rnd(0.93, 1.04), len: rnd(0.16, 0.34), gap: rnd(0.05, 0.12), vol: rnd(0.7, 0.9) }); }
    const n = Math.round(rnd(6, 10)); for (let i = 0; i < n; i++) { const f = top * (1.15 - 0.5 * i / n) * (i % 2 ? rnd(0.72, 0.85) : rnd(0.95, 1.15)); s.push({ a: f, b: f * rnd(0.8, 1.2), len: rnd(0.045, 0.12), gap: rnd(0.008, 0.035), vol: rnd(0.6, 1) }); } return s;
  }

  private buf(name: string, make: () => AudioBuffer) { let b = this.bufs.get(name); if (!b && !this.built) { this.built = true; this.bufs.set(name, b = make()); } return b ?? null; }
  /** Sets the RMS of a buffer, so that the levels above mean the same on every run. */
  private even(b: AudioBuffer, rms: number) { for (let ch = 0; ch < b.numberOfChannels; ch++) { const d = b.getChannelData(ch); let s = 0; for (let i = 0; i < d.length; i++) s += d[i] * d[i]; const k = rms / Math.sqrt(s / d.length || 1); for (let i = 0; i < d.length; i++) d[i] *= k; } return b; }
  private noise = () => this.buf('noise', () => { const b = this.c.createBuffer(2, this.c.sampleRate * 3, this.c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 0.6 - 0.3; } return b; });
  /** Drops scattered at random in time, size and side. They wrap round the end, so the loop has no seam. */
  private drops(secs: number, count: number, small: number, plip: number) {
    const sr = this.c.sampleRate, n = Math.floor(secs * sr), b = this.c.createBuffer(2, n, sr), L = b.getChannelData(0), R = b.getChannelData(1);
    for (let k = 0; k < count; k++) {
      const side = Math.random(), v = small + (1 - small) * Math.random() ** 4, fall = Math.exp(-1 / (sr * rnd(0.0006, 0.0024))), bubble = Math.random() < plip, f = rnd(1700, 4600) * 6.2832 / sr, dull = rnd(0.25, 0.9); let i = Math.floor(Math.random() * n), e = v, s = 0, a = 0;
      for (let j = 0; e > 0.03 * v; j++) { s += ((Math.random() * 2 - 1) - s) * dull; a = bubble ? s * 0.4 + Math.sin(j * f * (1 + j * 0.0004)) * 0.6 : s; a *= e * Math.min(1, j / 8); L[i] += a * (1 - side * 0.8); R[i] += a * (0.2 + side * 0.8); e *= fall; if (++i === n) i = 0; }
    } return b;
  }
  private makeFew = () => this.even(this.drops(5.9, 210, 0.2, 0.4), 0.035);
  private makeMany = () => this.even(this.drops(3.1, 1700, 0.25, 0.12), 0.1);
  /** Dark noise broken into short claps, at half the sample rate because nothing in it is high. */
  private makeRumble = () => {
    const sr = this.c.sampleRate / 2, n = Math.floor(sr * 7), b = this.c.createBuffer(1, n, sr), d = b.getChannelData(0), e = new Float32Array(n).fill(0.22), lap = Math.floor(sr * 0.2); let lo = 0, hi = 0;
    for (let k = 0; k < 75; k++) { const v = rnd(0.25, 1), up = Math.floor(sr * rnd(0.004, 0.03)), fall = Math.exp(-1 / (sr * rnd(0.03, 0.16))); let i = Math.floor(Math.random() * n), q = v; for (let j = 0; q > 0.01; j++) { e[i] += j < up ? v * j / up : (q *= fall); if (++i === n) i = 0; } }
    const head = new Float32Array(lap); for (let i = -lap; i < n; i++) { const x = Math.random() * 2 - 1; lo += (x - lo) * 0.03; hi += (x - hi) * 0.16; const v = lo * 3.2 + hi * 0.55; if (i < 0) head[i + lap] = v; else d[i] = v; }
    // The noise just before the start fades in over the end, which hides the seam.
    for (let i = 0; i < lap; i++) { const k = i / lap; d[n - lap + i] = d[n - lap + i] * Math.sqrt(1 - k) + head[i] * Math.sqrt(k); } for (let i = 0; i < n; i++) d[i] *= e[i]; return this.even(b, 0.2);
  };
  /** Four field crickets, each with its own pitch, pace and distance. Chirps are three or four quick pulses. */
  private makeCrickets = () => {
    const sr = this.c.sampleRate, n = Math.floor(sr * 5.3), b = this.c.createBuffer(2, n, sr), L = b.getChannelData(0), R = b.getChannelData(1);
    for (const [f, chirps, v, side] of [[4350, 9, 1, 0.25], [4720, 7, 0.55, 0.8], [4540, 10, 0.35, 0.6], [5050, 8, 0.2, 0.1]]) for (let k = 0; k < chirps; k++) {
      if (Math.random() < 0.12) continue; const at = (k + rnd(-0.12, 0.12) + 1) / chirps * n, pulses = Math.random() < 0.3 ? 4 : 3, m = Math.floor(sr * 0.019), step = f * 6.2832 / sr;
      for (let q = 0; q < pulses; q++) for (let j = 0, i = Math.floor(at + q * sr * 0.034) % n; j < m; j++) { const a = Math.sin(j * step) * Math.sin(j / m * Math.PI) * v * (0.6 + q * 0.2); L[i] += a * (1 - side); R[i] += a * side; if (++i === n) i = 0; }
    } return this.even(b, 0.1);
  };
}
