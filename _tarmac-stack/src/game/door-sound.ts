import type { Sound } from './sound.ts';

/** A hangar door on the move, synthesised: steel rollers on a rail, the hum of the electric drive and a warning tone. */
export class DoorSound {
  private c: AudioContext | null = null; private out!: GainNode; private noise!: AudioBuffer; private roll!: GainNode; private rollTone!: BiquadFilterNode; private motor!: GainNode; private tones: { o: OscillatorNode; k: number }[] = []; private tone!: BiquadFilterNode; private click = 0; private creak = 2; private was = 0; private beep = 0;
  constructor(private from: Sound) {}
  private ready() {
    const b = this.from.bus; if (this.c || !b) return !!this.c; const c = this.c = b.c, gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; this.out = gain(1, b.out);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.roll = gain(0, this.out); this.rollTone = c.createBiquadFilter(); this.rollTone.type = 'lowpass'; this.rollTone.frequency.value = 240; this.rollTone.connect(this.roll); const s = c.createBufferSource(); s.buffer = n; s.loop = true; s.connect(this.rollTone); s.start();
    this.motor = gain(0, this.out); this.tone = c.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 900; this.tone.connect(this.motor); for (const [k, v, type] of [[1, 0.5, 'sawtooth'], [2.02, 0.22, 'square'], [5.9, 0.1, 'triangle']] as const) { const o = c.createOscillator(); o.type = type; o.frequency.value = 30 * k; o.connect(gain(v, this.tone)); o.start(); this.tones.push({ o, k }); } return true;
  }
  private knock(f: number, len: number, vol: number, q = 3) { if (!this.c || vol < 0.002) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; k.type = 'bandpass'; k.frequency.value = f; k.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0004, t + len); s.connect(k).connect(g).connect(this.out); s.start(t, Math.random(), len + 0.02); }
  private groan(f: number, len: number, vol: number) { if (!this.c || vol < 0.002) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.3, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + len * 0.3); g.gain.exponentialRampToValueAtTime(0.0004, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02); }
  private warn(vol: number) { if (!this.c || vol < 0.002) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = 1050; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.02); g.gain.setValueAtTime(vol, t + 0.26); g.gain.linearRampToValueAtTime(0.0001, t + 0.32); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.34); }
  /** `pace` is the share of full speed, `far` the distance to whoever listens, m. Call every frame, with pace 0 while nothing moves. */
  update(pace: number, far: number, dt: number) {
    if (!pace && !this.was || !this.ready()) { this.was = pace; return; } const c = this.c!, t = c.currentTime, near = 1 / (1 + (far / 22) ** 2), v = pace * near;
    /* The drive's pitch follows the speed as it ramps up and down. */ this.motor.gain.setTargetAtTime(0.03 * near * Math.min(1, pace * 3), t, 0.1); for (const q of this.tones) q.o.frequency.setTargetAtTime((30 + 70 * pace) * q.k, t, 0.1); this.tone.frequency.setTargetAtTime(380 + 500 * pace, t, 0.1);
    /* It warns for as long as it moves. */ this.beep -= dt; if (pace && this.beep <= 0) { this.beep = 1; this.warn(0.035 * near); }
    this.roll.gain.setTargetAtTime(0.55 * v, t, 0.1); this.rollTone.frequency.setTargetAtTime(130 + 260 * pace, t, 0.1);
    /* Joints in the rail pass under one roller after the other. */ this.click -= dt * pace; if (pace > 0.1 && this.click <= 0) { this.click = [0.16, 0.74][Math.random() < 0.5 ? 0 : 1]; this.knock(620 + Math.random() * 160, 0.09, 0.32 * near, 4); this.knock(2300, 0.04, 0.08 * near); }
    this.creak -= dt; if (pace > 0.2 && this.creak <= 0) { this.creak = 1.6 + Math.random() * 3; this.groan(520 + Math.random() * 300, 0.25 + Math.random() * 0.3, 0.02 * near); }
    // It comes to rest: the panels run into the stop.
    if (!pace && this.was) { this.roll.gain.setTargetAtTime(0, t, 0.06); this.motor.gain.setTargetAtTime(0, t, 0.12); this.knock(150, 0.35, 0.8 * near, 1.2); this.knock(900, 0.18, 0.25 * near); }
    this.was = pace;
  }
}
