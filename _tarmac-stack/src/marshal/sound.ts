import { Ramp, type Spot, type Voice } from '../sound/ramp.ts';

/** The jet, its tyres and brakes, a horn and the small sounds of the wands. The engines come from the ramp sounds in src/sound, worked out from published fan speeds. Starts on the first touch. */
export class RampSound {
  private c: AudioContext | null = null; private idle: 'jetIdle' | 'kingAirIdle' | 'piston';
  constructor(turboprop = false) { this.idle = turboprop ? 'kingAirIdle' : 'jetIdle'; }
  /** Which engine the next aircraft has. */ kind(group: string) { const id = group === 'Pistons' ? 'piston' : group === 'Turboprops' ? 'kingAirIdle' : 'jetIdle'; if (id === this.idle) return; this.idle = id; if (this.c) void this.ramp.load(id); }
  private out!: GainNode; private ramp!: Ramp; private jet: Voice | null = null; private squealG!: GainNode; private rumbleG!: GainNode; private noise!: AudioBuffer; private wind = false; muted = false; private quiet = false;
  wake() {
    if (this.c) { if (this.c.state !== 'running') void this.c.resume().catch(() => {}); return; }
    try {
      // An iPhone's silent switch mutes a page unless it says that it plays.
      const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s) s.type = 'playback'; const c = (this.c = new AudioContext()), gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }; void c.resume().catch(() => {}); this.out = gain(this.quiet ? 0 : 1, c.destination); this.ramp = new Ramp(c, this.out); for (const id of [this.idle, 'wind', 'chocksIn'] as const) void this.ramp.load(id);
      const n = (this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const src = (to: AudioNode) => { const q = c.createBufferSource(); q.buffer = n; q.loop = true; q.connect(to); q.start(); };
      const band = (f: number, q: number) => { const b = c.createBiquadFilter(), g = gain(0, this.out); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; b.connect(g); src(b); return g; }; this.squealG = band(1150, 9); this.rumbleG = band(140, 0.8);
    } catch { this.c = null; }
  }
  /** The page is hidden, or back: nothing goes on roaring behind a locked screen. */ sleep(on: boolean) { if (this.c) void (on ? this.c.suspend() : this.c.resume()).catch(() => {}); }
  /** Everything off at once: muted, or in the menu. */ hush(on: boolean) { this.quiet = on; if (!this.c) return; const t = this.c.currentTime; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(on ? 0 : 1, t, 0.05); }
  /** `rev` 0 stopped, 0.35 idle, 1 brisk. `size` is the aircraft's length, `v` its speed. `ear` listens towards `look`. */
  engine(size: number, rev: number, at: Spot, v: number, ear: Spot, look: Spot, dt: number) {
    if (!this.c || this.c.state !== 'running') return; const r = this.ramp; r.listen(ear, look.x, look.z, dt); if (!this.wind && r.has('wind')) { r.flat('wind', r.far, 0.8); this.wind = true; }
    if (this.jet?.over) this.jet = null; if (!this.jet && rev > 0.05) this.jet = r.play(this.idle, at, { gain: 0.01, near: size > 20 ? 12 : 8 });
    if (this.jet) { const k = Math.min(1, rev / 0.35), more = Math.max(0, rev - 0.35), big = size > 20; this.jet.move(at, dt); this.jet.power(0.62 * k * k * (0.8 + 0.7 * more) * (r.has(this.idle)?.gain ?? 1), (big ? 0.82 : 1) * (0.35 + 0.65 * k + 0.16 * more)); }
    this.rumbleG.gain.setTargetAtTime(Math.min(0.05, v * 0.014) * 12 / Math.max(12, Math.hypot(at.x - ear.x, at.z - ear.z)), this.c.currentTime, 0.1);
  }
  /** Forget the last aircraft. */ clear() { this.jet?.stop(0.2); this.jet = null; this.squeal(0); if (this.c) this.rumbleG.gain.value = 0; }
  /** Everything off for good. */ close() { this.clear(); void this.c?.close().catch(() => {}); this.c = null; }
  squeal(v: number) { if (this.c) this.squealG.gain.setTargetAtTime(Math.min(0.2, v), this.c.currentTime, 0.05); }
  private burst(f: number, len: number, vol: number, type: BiquadFilterType = 'lowpass', soft = 0) { if (!this.c || this.quiet) return; const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(soft ? 0.0005 : vol, t); if (soft) g.gain.exponentialRampToValueAtTime(vol, t + soft); g.gain.exponentialRampToValueAtTime(0.0005, t + len); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len); }
  private note(f: number, at: number, len: number, vol: number, type: OscillatorType = 'triangle') { if (!this.c || this.quiet) return; const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.015); g.gain.setValueAtTime(vol, t + len * 0.7); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len); }
  /** A wand cutting the air, once for each beat. */ swish(rate: number) { this.burst(700 + 900 * rate, 0.16, 0.03 + 0.05 * rate, 'bandpass', 0.05); }
  /** A wing walker's whistle: two close tones that beat. */ whistle() { for (const f of [2850, 2980]) this.note(f, 0, 0.85, 0.05, 'sine'); }
  /** A rope pulled tight and knotted. */ knot() { this.burst(420, 0.14, 0.22, 'bandpass'); setTimeout(() => this.burst(560, 0.1, 0.2, 'bandpass'), 170); }
  horn() { for (const at of [0, 0.45]) for (const f of [311, 392]) this.note(f, at, at ? 0.7 : 0.3, 0.09, 'square'); }
  crunch() { this.burst(900, 0.5, 0.9); this.burst(3200, 0.25, 0.4, 'highpass'); this.note(70, 0, 0.3, 0.4); }
  chock(at: Spot) { if (this.c && !this.quiet) this.ramp.play('chocksIn', at, { near: 8 }); } tick() { this.note(880, 0, 0.05, 0.05, 'sine'); }
  done(wands: number) { [523, 659, 784].slice(0, Math.max(1, wands)).forEach((f, i) => this.note(f, i * 0.14, 0.3, 0.1)); }
}
