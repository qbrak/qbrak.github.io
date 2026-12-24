/** Small synthesised sounds; no audio files. Starts on the first touch or key press. */
export class Sound {
  private c: AudioContext | null = null; private motor: OscillatorNode | null = null; private gain: GainNode | null = null; private lastBeep = 0;
  wake() { if (this.c) { if (this.c.state === 'suspended') void this.c.resume().catch(() => {}); return; } try { const c = this.c = new AudioContext(), f = c.createBiquadFilter(); f.frequency.value = 260; this.motor = c.createOscillator(); this.motor.type = 'sawtooth'; this.gain = c.createGain(); this.gain.gain.value = 0; this.motor.connect(f).connect(this.gain).connect(c.destination); this.motor.start(); } catch { this.c = null; } }
  engine(throttle: number, speed: number) { if (!this.c) return; const t = this.c.currentTime; this.motor!.frequency.setTargetAtTime(34 + throttle * 26 + speed * 9, t, 0.15); this.gain!.gain.setTargetAtTime(0.025 + throttle * 0.05, t, 0.15); }
  private hit(freq: number, len: number, vol: number, type: OscillatorType = 'triangle') { if (!this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g).connect(c.destination); o.start(t); o.stop(t + len); }
  clunk(v: number) { const k = Math.min(1, v * 2.5); this.hit(190, 0.12, 0.08 + 0.3 * k, 'square'); this.hit(1250, 0.2, 0.03 + 0.08 * k); }
  shout() { this.hit(980, 0.16, 0.16, 'square'); this.hit(740, 0.3, 0.1, 'square'); }
  shift() { this.hit(420, 0.06, 0.12, 'square'); }
  snap() { this.hit(2400, 0.09, 0.3, 'square'); this.hit(140, 0.25, 0.4); }
  thud(v: number) { this.hit(80, 0.35, Math.min(0.6, 0.25 + v)); }
  beep(d: number) { if (!this.c || this.c.currentTime - this.lastBeep < 0.18 + d * 0.5) return; this.lastBeep = this.c.currentTime; this.hit(1650, 0.07, 0.07, 'sine'); }
}
