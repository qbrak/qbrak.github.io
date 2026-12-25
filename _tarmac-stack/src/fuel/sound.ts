/** Truck and pump sounds, synthesised. Starts on the first touch or key press. */
export class FuelSound {
  private c: AudioContext | null = null; private motor!: OscillatorNode; private mg!: GainNode; private pump!: OscillatorNode; private pg!: GainNode; private pour!: BiquadFilterNode; private wg!: GainNode; private last = 0;
  wake() {
    if (this.c) { if (this.c.state === 'suspended') void this.c.resume().catch(() => {}); return; }
    try {
      const c = this.c = new AudioContext(), osc = (f: number, lp: number): [OscillatorNode, GainNode] => { const o = c.createOscillator(), b = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; b.frequency.value = lp; g.gain.value = 0; o.connect(b).connect(g).connect(c.destination); o.start(); return [o, g]; };
      [this.motor, this.mg] = osc(28, 210); [this.pump, this.pg] = osc(118, 420);
      const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = n; s.loop = true; this.pour = c.createBiquadFilter(); this.pour.type = 'bandpass'; this.pour.Q.value = 5; this.wg = c.createGain(); this.wg.gain.value = 0; s.connect(this.pour).connect(this.wg).connect(c.destination); s.start();
    } catch { this.c = null; }
  }
  engine(throttle: number, speed: number, on: boolean) { if (!this.c) return; const t = this.c.currentTime; this.motor.frequency.setTargetAtTime(27 + throttle * 16 + speed * 5, t, 0.2); this.mg.gain.setTargetAtTime(on ? 0.035 + throttle * 0.05 : 0, t, 0.2); }
  /** The pitch of the pouring climbs as the tank fills, as it does in a real neck. */
  fuel(share: number, level: number) { if (!this.c) return; const t = this.c.currentTime; this.pump.frequency.setTargetAtTime(100 + share * 30, t, 0.1); this.pg.gain.setTargetAtTime(share > 0.01 ? 0.015 + share * 0.02 : 0, t, 0.08); this.pour.frequency.setTargetAtTime(320 + 1900 * level ** 4, t, 0.05); this.wg.gain.setTargetAtTime(share > 0.01 ? 0.08 + share * 0.22 : 0, t, 0.05); }
  private hit(freq: number, len: number, vol: number, type: OscillatorType = 'triangle') { if (!this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g).connect(c.destination); o.start(t); o.stop(t + len); }
  clunk() { this.hit(190, 0.12, 0.2, 'square'); this.hit(1250, 0.2, 0.06); }
  thud(v: number) { this.hit(80, 0.35, Math.min(0.6, 0.3 + v)); this.hit(420, 0.12, 0.2, 'square'); }
  tick() { this.hit(1500, 0.04, 0.05, 'sine'); }
  good() { this.hit(660, 0.16, 0.1, 'sine'); setTimeout(() => this.hit(990, 0.25, 0.1, 'sine'), 110); }
  /** Reversing bleeper. */
  back() { if (!this.c || this.c.currentTime - this.last < 0.9) return; this.last = this.c.currentTime; this.hit(1150, 0.35, 0.05, 'square'); }
  near(d: number) { if (!this.c || this.c.currentTime - this.last < 0.18 + d * 0.5) return; this.last = this.c.currentTime; this.hit(1650, 0.07, 0.07, 'sine'); }
}
