import type { Sound } from '../game/sound.ts';
import { AIR, type Air } from '../render/air.ts';

/** What sings on foot. In summer the crickets of the weather sound are out, so these keep still; larks sing by day, when it is dry and not winter. */
export const singing = (a: Air) => { const dry = a.rain < 0.02 && a.snow < 0.02 && a.snowLand < 0.1; return { crickets: dry && a.season !== 'summer' && a.sunAlt < -2 && a.temp > 10, larks: dry && a.sunAlt > 0 && a.season !== 'winter' && a.sight > 1000 }; };

/** What is underfoot. Outdoors it is hard concrete or soft ground. */ export type Floor = 'hard' | 'soft' | 'vinyl' | 'carpet' | 'tile' | 'wood';
/** Sounds of a quiet ramp, all synthesised: steps, wind, the sprayer, parts in a bucket, a meadowlark, crickets. */
export class Quiet {
  private c: AudioContext | null = null; private out!: GainNode; private wind!: GainNode; private windTone!: BiquadFilterNode; private hiss!: GainNode; private hissTone!: BiquadFilterNode; private noise!: AudioBuffer; private crickets!: GainNode; private bed: AudioScheduledSourceNode[] = []; private lark = 5; private time = 0; dusk = false; /** Heard through walls. */ muffled = false; /** And how much of it gets in, 0 to 1: more with a door open. */ air = 0;
  constructor(private from: Sound) {}
  /** Joins the game's sound as soon as that is allowed to run. */
  private ready() {
    const b = this.from.bus; if (this.c || !b) return !!this.c; const c = this.c = b.c; this.out = c.createGain(); this.out.gain.value = 0; this.out.gain.setTargetAtTime(1, c.currentTime, 0.6); this.out.connect(b.out);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(this.out); s.start(0, Math.random() * 2); this.bed.push(s); return [g, k] as const; };
    [this.wind, this.windTone] = loop('bandpass', 420, 0.5); [this.hiss, this.hissTone] = loop('highpass', 2600, 0.4);
    // Crickets: a high tone cut into short chirps by a slow square wave.
    const o = c.createOscillator(), g = this.crickets = c.createGain(), cut = c.createOscillator(), depth = c.createGain(), chirp = c.createGain(); o.frequency.value = 4350; cut.type = 'square'; cut.frequency.value = 17; depth.gain.value = 0.5; chirp.gain.value = 0.5; cut.connect(depth).connect(chirp.gain); g.gain.value = 0; o.connect(chirp).connect(g).connect(this.out); o.start(); cut.start(); this.bed.push(o, cut); return true;
  }
  private puff(freq: number, q: number, len: number, vol: number, type: BiquadFilterType = 'bandpass', at = 0) { if (!this.c || !this.from.live) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; k.type = type; k.frequency.value = freq; k.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0004, t + len); s.connect(k).connect(g).connect(this.out); s.start(t, Math.random() * 2.5, len + 0.05); }
  private tone(f: number, len: number, vol: number, at = 0, to = f, type: OscillatorType = 'sine') { if (!this.c || !this.from.live) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, len * 0.2)); g.gain.exponentialRampToValueAtTime(0.0004, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02); }
  step(on: Floor, fast: number) {
    const v = 0.05 + fast * 0.05, r = Math.random;
    // Rubber soles on thin vinyl over concrete: a dull slap, and now and then a squeak.
    if (on === 'vinyl') { this.puff(250 + r() * 70, 0.9, 0.09, v * 1.9); this.puff(1250 + r() * 350, 1.1, 0.04, v * 0.75, 'bandpass', 0.012); this.puff(3300, 0.7, 0.05, v * 0.16, 'bandpass', 0.05); if (r() < 0.13) { const f = 1050 + r() * 500; this.tone(f, 0.07 + r() * 0.05, v * 0.16, 0.05, f * (1.12 + r() * 0.2), 'triangle'); } return; }
    if (on === 'carpet') { this.puff(210 + r() * 60, 0.8, 0.12, v * 1.25, 'lowpass'); this.puff(900 + r() * 400, 0.5, 0.11, v * 0.3, 'bandpass', 0.02); return; }
    if (on === 'tile') { this.puff(1750 + r() * 350, 1.8, 0.035, v * 1.1); this.tone(205 + r() * 25, 0.06, v * 0.5, 0, 150, 'triangle'); this.puff(2900 + r() * 500, 1.6, 0.03, v * 0.5, 'bandpass', 0.075); return; }
    if (on === 'wood') { this.tone(118 + r() * 22, 0.12, v * 1.5, 0, 84, 'triangle'); this.puff(520 + r() * 130, 1.2, 0.07, v * 1.2); this.puff(1500, 1.2, 0.035, v * 0.4, 'bandpass', 0.06); return; }
    if (on === 'soft') this.puff(900 + Math.random() * 500, 0.6, 0.17, v * 1.1); else { this.puff(420 + Math.random() * 120, 1.1, 0.07, v * 1.5); this.puff(2100 + Math.random() * 700, 0.8, 0.045, v * 0.5, 'bandpass', 0.03); }
  }
  /** Out of breath: in, then out. */ breath(hard: number) { this.puff(1500, 0.7, 0.2, 0.022 + 0.022 * hard, 'bandpass'); this.puff(780, 0.7, 0.27, 0.03 + 0.03 * hard, 'bandpass', 0.3); }
  pump() { this.puff(1150, 2.5, 0.16, 0.09); this.puff(700, 2, 0.13, 0.08, 'bandpass', 0.17); this.tone(310, 0.05, 0.03, 0.15, 220, 'triangle'); }
  grab() { this.puff(3200, 3, 0.03, 0.16); this.tone(1700, 0.03, 0.05, 0, 1200, 'square'); }
  /** The keypad of the small gate, the latch, and the hinge. */
  gate() { [0, 0.13, 0.26].forEach(t => this.tone(1480, 0.07, 0.03, t, undefined, 'square')); this.puff(1900, 2, 0.05, 0.2, 'bandpass', 0.48); this.tone(290, 0.5, 0.018, 0.6, 410, 'sawtooth'); this.tone(405, 0.35, 0.014, 1.08, 330, 'sawtooth'); this.puff(300, 1, 0.12, 0.2, 'bandpass', 1.6); }
  /** A door in the building: the handle and hinge as it opens, the latch as it shuts, or a handle that does not give. */
  door(look: 'glass' | 'wood' | 'staff' | 'steel' | 'ramp' | 'back' | 'main', what: 'open' | 'shut' | 'locked') {
    const metal = look === 'steel' || look === 'ramp' || look === 'back', glass = look === 'glass'; if (what === 'locked') { [0, 0.11, 0.25, 0.33].forEach((t, i) => { this.puff(1500 + i * 130, 2.4, 0.045, 0.17, 'bandpass', t); this.tone(190, 0.06, 0.05, t, 140, 'triangle'); }); return; }
    if (what === 'open') { this.puff(glass ? 900 : 2300, 2, 0.045, 0.15); if (glass) { this.puff(420, 0.6, 0.5, 0.07, 'bandpass', 0.05); this.tone(142, 0.35, 0.012, 0.08, 176); } else { this.puff(1500, 2, 0.03, 0.1, 'bandpass', 0.07); this.tone(metal ? 236 : 318, 0.34, 0.011, 0.14, metal ? 300 : 452, 'sawtooth'); this.puff(300, 0.7, 0.4, 0.05, 'bandpass', 0.1); } return; }
    this.puff(metal ? 170 : 230, 0.9, metal ? 0.24 : 0.15, glass ? 0.2 : 0.32); this.tone(metal ? 96 : glass ? 128 : 112, metal ? 0.3 : 0.14, 0.12, 0, 66, 'triangle'); this.puff(glass ? 1100 : 2500, 2, 0.035, 0.13, 'bandpass', 0.035); if (metal) this.tone(415, 0.34, 0.012, 0.01, 398);
  }
  /** A part dropped in the bucket. */
  drop(ring: 'tink' | 'clank' | 'tap') { if (ring === 'tap') { this.puff(520, 1.5, 0.09, 0.24); this.tone(240, 0.1, 0.12, 0, 170, 'triangle'); return; } const f = ring === 'tink' ? 2700 : 1500; [1, 1.47, 2.09, 2.56].forEach((k, i) => this.tone(f * k * (0.98 + Math.random() * 0.04), 0.5 - i * 0.09, 0.085 / (i + 1))); this.tone(f * 0.6, 0.3, 0.05, 0.12); this.tone(f * 1.1, 0.18, 0.03, 0.2); this.puff(900, 1, 0.05, 0.14); }
  /** A weed has had enough. */ done(n: number) { this.tone([523, 587, 659, 784, 880][n % 5], 0.22, 0.035, 0, undefined, 'triangle'); }
  /** A row finished, or everything. */ row() { [659, 784, 988].forEach((f, i) => this.tone(f, 0.5, 0.05, i * 0.11, undefined, 'triangle')); }
  /** Western meadowlark: a few slow clear whistles, then a quick low warble. Pitches after typical recordings, by ear. */
  meadowlark(vol = 0.05) { const p = Math.random() < 0.5 ? [[0, 2350, 0.26, 2300], [0.33, 3050, 0.2, 2980], [0.58, 2500, 0.24, 2420]] : [[0, 2900, 0.3, 2840], [0.38, 2300, 0.2, 2250], [0.62, 2650, 0.16, 2600]]; for (const [t, f, l, e] of p) this.tone(f, l, vol, t, e); let t = 0.9; for (let i = 0; i < 9; i++) { const f = 1700 + Math.random() * 1700; this.tone(f, 0.055, vol * 0.8, t, f * (0.8 + Math.random() * 0.5)); t += 0.058; } }
  /** A propeller aircraft climbing away: `near` 0 to 1. */
  private far: { o: OscillatorNode; g: GainNode } | null = null;
  engine(near: number) { if (!this.c) return; if (!this.far) { if (near <= 0) return; const c = this.c, o = c.createOscillator(), k = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; k.type = 'lowpass'; k.frequency.value = 520; g.gain.value = 0; o.connect(k).connect(g).connect(this.out); o.start(); this.bed.push(o); this.far = { o, g }; } this.far.o.frequency.setTargetAtTime(92 + near * 14, this.c.currentTime, 0.4); this.far.g.gain.setTargetAtTime(near * 0.07, this.c.currentTime, 0.4); }
  /** The motor of the golf cart: a hum that climbs with the speed, and harder with the pedal down. */
  private motor: { o: OscillatorNode[]; g: GainNode } | null = null;
  hum(speed: number, foot: number) { if (!this.c) return; if (!this.motor) { if (!speed && !foot) return; const c = this.c, k = c.createBiquadFilter(), g = c.createGain(), o = ['triangle', 'sawtooth'].map(t => { const q = c.createOscillator(); q.type = t as OscillatorType; q.connect(k); q.start(); return q; }); k.type = 'lowpass'; k.frequency.value = 900; g.gain.value = 0; k.connect(g).connect(this.out); this.bed.push(...o); this.motor = { o, g }; } const t = this.c.currentTime, v = Math.abs(speed); this.motor.o.forEach((o, i) => o.frequency.setTargetAtTime((60 + 74 * v) * (i ? 2.01 : 1), t, 0.06)); this.motor.g.gain.setTargetAtTime(v < 0.03 ? 0 : 0.012 + 0.006 * Math.min(4, v) + 0.02 * foot, t, 0.08); }
  /** Ran into something at `v` m/s: a dull knock, and sheet metal after it. */
  bump(v: number) { const k = Math.min(1, v / 3); this.puff(150, 0.8, 0.2, 0.15 + 0.5 * k, 'lowpass'); this.tone(92, 0.16, 0.1 + 0.25 * k, 0, 55, 'triangle'); if (k > 0.3) { this.puff(1300, 1.4, 0.12, 0.2 * k, 'bandpass', 0.02); this.tone(330, 0.2, 0.03 * k, 0.03, 260, 'square'); } }
  /** Sitting down on the seat, or getting up from it. */ seat(on: boolean) { this.puff(on ? 260 : 420, 0.8, 0.16, 0.16, 'lowpass'); this.puff(1500, 1.2, 0.05, 0.05, 'bandpass', on ? 0.1 : 0.02); }
  update(dt: number, spray: number) {
    if (!this.ready() || !this.c) return; const t = this.c.currentTime; this.time += dt; const gust = 0.5 + 0.3 * Math.sin(this.time * 0.37) + 0.2 * Math.sin(this.time * 0.91 + 2); const thin = this.muffled ? 0.14 + 0.86 * this.air : 1, sings = singing(AIR); this.wind.gain.setTargetAtTime(thin * (this.dusk ? 0.02 : 0.035) * (0.5 + gust), t, 0.5); this.windTone.frequency.setTargetAtTime(300 + gust * 260, t, 0.6);
    this.hiss.gain.setTargetAtTime(spray * 0.16, t, 0.03); this.hissTone.frequency.setTargetAtTime(2100 + spray * 1500, t, 0.05); this.crickets.gain.setTargetAtTime(sings.crickets && Math.sin(this.time * 2.1) > -0.25 ? 0.011 * thin : 0, t, 0.09);
    this.lark -= dt; if (this.lark < 0 && sings.larks) { if (!this.muffled) this.meadowlark(0.02 + Math.random() * 0.03); this.lark = 11 + Math.random() * 16; }
  }
  /** Silence, or back again. */ hold(on: boolean) { if (this.c) this.out.gain.setTargetAtTime(on ? 0 : 1, this.c.currentTime, on ? 0.02 : 0.4); }
  stop() { if (!this.c) return; const c = this.c, out = this.out, bed = this.bed; out.gain.setTargetAtTime(0, c.currentTime, 0.15); setTimeout(() => { for (const s of bed) s.stop(); out.disconnect(); }, 900); this.c = null; this.bed = []; this.far = this.motor = null; }
}
