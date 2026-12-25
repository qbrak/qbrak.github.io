/** Engine, belt and hydraulics, synthesised. Starts on the first touch or key press. */
export class LoadSound {
  private c: AudioContext | null = null; private motor!: OscillatorNode; private mg!: GainNode; private pump!: OscillatorNode; private pg!: GainNode; private last = 0;
  wake() {
    if (this.c) { if (this.c.state === 'suspended') void this.c.resume().catch(() => {}); return; }
    try {
      const n = navigator as unknown as { audioSession?: { type: string } }; if (n.audioSession) n.audioSession.type = 'playback'; const c = this.c = new AudioContext(), osc = (f: number, lp: number): [OscillatorNode, GainNode] => { const o = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; b.frequency.value = lp; g.gain.value = 0; o.connect(b).connect(g).connect(c.destination); o.start(); return [o, g]; };
      [this.motor, this.mg] = osc(28, 210); [this.pump, this.pg] = osc(118, 420);
    } catch { this.c = null; }
  }
  engine(throttle: number, speed: number, on: boolean) { if (!this.c) return; const t = this.c.currentTime; this.motor.frequency.setTargetAtTime(27 + throttle * 16 + speed * 5, t, 0.2); this.mg.gain.setTargetAtTime(on ? 0.035 + throttle * 0.05 : 0, t, 0.2); }
  /** The whine of the hydraulics (1) or the rumble of the belt (0.4). */
  hum(k: number) { if (!this.c) return; const t = this.c.currentTime; this.pump.frequency.setTargetAtTime(62 + k * 90, t, 0.08); this.pg.gain.setTargetAtTime(k ? 0.018 + k * 0.03 : 0, t, 0.06); }
  /** A knock on the door. */
  knock() { for (const d of [0, 210, 420]) setTimeout(() => { this.hit(240, 0.09, 0.35, 'triangle'); this.hit(620, 0.04, 0.12, 'square'); }, d); }
  /** A bag landing on the belt. */
  bag() { this.hit(110, 0.14, 0.3); }
  private hit(freq: number, len: number, vol: number, type: OscillatorType = 'triangle') { if (!this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g).connect(c.destination); o.start(t); o.stop(t + len); }
  clunk() { this.hit(190, 0.12, 0.2, 'square'); this.hit(1250, 0.2, 0.06); }
  thud(v: number) { this.hit(80, 0.35, Math.min(0.6, 0.3 + v)); this.hit(420, 0.12, 0.2, 'square'); }
  tick() { this.hit(1500, 0.04, 0.05, 'sine'); }
  good() { this.hit(660, 0.16, 0.1, 'sine'); setTimeout(() => this.hit(990, 0.25, 0.1, 'sine'), 110); }
  /** Reversing bleeper. */
  back() { if (!this.c || this.c.currentTime - this.last < 0.9) return; this.last = this.c.currentTime; this.hit(1150, 0.35, 0.05, 'square'); }
  near(d: number) { if (!this.c || this.c.currentTime - this.last < 0.18 + d * 0.5) return; this.last = this.c.currentTime; this.hit(1650, 0.07, 0.07, 'sine'); }
}
