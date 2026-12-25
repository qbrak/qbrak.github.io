import type { Sound } from '../game/sound.ts';

/** The cart's diesel, the aircraft's engines, and small sounds of the work. Made from oscillators and noise on the game's own sound output. */
export class Noise {
  private g: { set: GainNode; hiss: GainNode; whine: GainNode; tone: OscillatorNode; tone2: OscillatorNode; band: BiquadFilterNode; pitch: OscillatorNode[]; base: number[] } | null = null; private grit!: AudioBuffer;
  constructor(private sound: Sound) {}
  private build() {
    const b = this.sound.bus; if (!b || this.g) return; const { c, out } = b, gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const n = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.grit = n;
    // A three-cylinder diesel at a steady 1800 rpm: 45 power strokes a second with their overtones, under a cover.
    const set = gain(0, out), low = c.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 620; low.connect(set); const base = [45, 90, 135, 181], pitch = base.map((f, i) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.connect(gain([0.5, 0.42, 0.2, 0.16][i], low)); o.start(); return o; });
    const src = () => { const s = c.createBufferSource(); s.buffer = n; s.loop = true; s.start(); return s; }, hiss = gain(0, out), band = c.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 0.5; band.connect(hiss); src().connect(band);
    const whine = gain(0, out), osc = () => { const o = c.createOscillator(); o.type = 'triangle'; o.connect(whine); o.start(); return o; }; this.g = { set, hiss, whine, tone: osc(), tone2: osc(), band, pitch, base };
  }
  /** `set` and `engines` run 0 to 1 and are how fast each turns. `farSet` and `farJet` are how far off they are, metres. `prop` makes a turboprop's lower note. */
  run(set: number, farSet: number, engines: number, farJet: number, prop: boolean, on: boolean) {
    this.build(); const g = this.g, c = this.sound.bus?.c; if (!g || !c) return; const t = c.currentTime, near = (d: number, r: number) => r / (r + Math.max(0, d)), go = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.12);
    go(g.set.gain, on && set > 0.05 ? 0.2 * near(farSet, 5) * Math.min(1, set * 1.5) : 0); g.pitch.forEach((o, i) => go(o.frequency, g.base[i] * (0.45 + 0.55 * set)));
    const k = on ? engines * near(farJet, 9) : 0; go(g.hiss.gain, 0.34 * k); go(g.band.frequency, (prop ? 260 : 700) + (prop ? 300 : 1500) * engines); go(g.whine.gain, 0.05 * k); go(g.tone.frequency, (prop ? 420 : 900) + (prop ? 700 : 2300) * engines); go(g.tone2.frequency, (prop ? 440 : 960) + (prop ? 760 : 2450) * engines);
  }
  private puff(f: number, len: number, vol: number, q = 1) { this.build(); const b = this.sound.bus; if (!b || !this.g || !this.sound.live) return; const { c, out } = b, t = c.currentTime, s = c.createBufferSource(), w = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.grit; w.type = 'bandpass'; w.frequency.value = f; w.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); s.connect(w).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len); }
  step(speed: number) { this.puff(420 + Math.random() * 160, 0.09, 0.10 + 0.05 * speed, 0.8); }
  /** Rubber over concrete. */ scrape() { this.puff(300, 0.14, 0.12, 0.7); }
  rubber() { this.puff(180, 0.16, 0.5, 0.8); } grab() { this.puff(900, 0.08, 0.16); }
  /** The plug goes home. */ seat() { this.puff(1400, 0.05, 0.5, 2); setTimeout(() => this.puff(240, 0.12, 0.5), 45); }
  toggle() { this.puff(2200, 0.03, 0.4, 3); }
  arc() { for (let i = 0; i < 6; i++) setTimeout(() => this.puff(2600 + Math.random() * 2500, 0.05, 0.6, 0.6), i * 38); }
}
