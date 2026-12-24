import { EngineVoice, type EngineSound } from './engine-sound.ts';

/**
 * Small synthesised sounds; no audio files. Starts on the first touch or key press.
 *
 * The engine is in engine-sound.ts. The rest of the bed is noise: tyres that grow with speed, and brakes.
 */
export class Sound {
  private c: AudioContext | null = null; private out: GainNode | null = null; private motor: EngineVoice | null = null; private lastBeep = 0; private level = 1;
  private tyres!: GainNode; private brakes!: GainNode;
  /** Browsers before Safari 16.4 need a playing media element to get past the silent switch. */ private keeper: HTMLAudioElement | null = null;
  /** Loudness from the menu, 0 to 1. */
  get volume() { return this.level; } set volume(v: number) { this.level = v; if (this.c && this.out) this.out.gain.setTargetAtTime(v, this.c.currentTime, 0.03); }
  /** Call on every touch, click and key: it starts the sound, and brings it back after a phone call or another app has taken it. */
  wake() {
    if (this.c) { if (this.c.state !== 'running') this.resume(); return; }
    try {
      // An iPhone mutes web sound with the silent switch unless the page says that it plays media.
      const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback'; else if (/iP(hone|ad|od)/.test(navigator.userAgent)) this.hold();
    } catch { /* not offered here */ }
    try { this.build(); this.resume(); } catch { this.c = null; }
  }
  private resume() { void this.c?.resume().catch(() => {}); void this.keeper?.play().catch(() => {}); }
  /** Quiet while the page is out of sight. */
  sleep(on: boolean) { if (!this.c) return; if (on) { void this.c.suspend().catch(() => {}); this.keeper?.pause(); } else this.resume(); }
  private hold() {
    // Half a second of silence as a wave file, looped.
    const n = 4000, b = new DataView(new ArrayBuffer(44 + n)), s = (o: number, t: string) => [...t].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    s(0, 'RIFF'); b.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); s(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
    const a = this.keeper = new Audio(URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }))); a.loop = true; a.setAttribute('playsinline', ''); void a.play().catch(() => {});
  }
  private build() {
    const c = this.c = new AudioContext(), gain = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; }, filter = (type: BiquadFilterType, f: number, q: number, to: AudioNode) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    // Everything goes through a limiter, so several sounds at once do not crackle on a small speaker.
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 8; lim.connect(c.destination); this.out = gain(this.level, lim);
    this.motor = new EngineVoice(c, this.out);
    const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const hiss = c.createBufferSource(); hiss.buffer = noise; hiss.loop = true; this.tyres = gain(0, this.out); this.brakes = gain(0, this.out); hiss.connect(filter('bandpass', 520, 0.6, this.tyres)); hiss.connect(filter('bandpass', 2600, 5, this.brakes)); hiss.start();
  }
  /** The running bed. `rpm` and `load` (0 to 1) drive the engine, and rpm 0 is a stalled one. `speed` is in m/s, `brake` 0 to 1; `run` is false while the game is paused. */
  bed(engine: EngineSound, rpm: number, load: number, speed: number, brake: number, run: boolean) {
    if (!this.c) return; const t = this.c.currentTime, v = Math.abs(speed), set = (g: AudioParam, x: number, k = 0.12) => g.setTargetAtTime(x, t, k);
    this.motor!.set(engine, rpm, load, run);
    set(this.tyres.gain, run ? Math.min(0.12, v * 0.045) : 0); set(this.brakes.gain, run && v > 0.08 ? Math.min(0.2, brake * 0.3) * Math.min(1, v * 1.2) : 0, 0.06);
  }
  private hit(freq: number, len: number, vol: number, type: OscillatorType = 'triangle') { if (!this.c) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g).connect(this.out!); o.start(t); o.stop(t + len); }
  clunk(v: number) { const k = Math.min(1, v * 2.5); this.hit(190, 0.12, 0.08 + 0.3 * k, 'square'); this.hit(1250, 0.2, 0.05 + 0.1 * k); }
  shout() { this.hit(980, 0.16, 0.16, 'square'); this.hit(740, 0.3, 0.1, 'square'); }
  /** One cough of a tired engine. */ cough() { this.hit(95 + Math.random() * 40, 0.16, 0.3, 'square'); this.hit(430 + Math.random() * 160, 0.1, 0.16, 'sawtooth'); }
  /** It gives up: three sinking thumps and a sigh. */ dies() { [0, 170, 380].forEach((t, i) => setTimeout(() => this.hit(300 - i * 70, 0.2, 0.26 - i * 0.05, 'sawtooth'), t)); setTimeout(() => this.hit(620, 0.7, 0.09), 620); }
  /** The starter turning it over. */ crank() { for (let i = 0; i < 6; i++) setTimeout(() => this.hit(210 + (i % 2) * 60, 0.12, 0.2, 'sawtooth'), i * 170); }
  shift() { this.hit(420, 0.06, 0.12, 'square'); }
  snap() { this.hit(2400, 0.09, 0.3, 'square'); this.hit(140, 0.25, 0.4); }
  thud(v: number) { const k = Math.min(0.6, 0.25 + v); this.hit(80, 0.35, k); this.hit(430, 0.16, k * 0.6, 'square'); }
  beep(d: number) { if (!this.c || this.c.currentTime - this.lastBeep < 0.18 + d * 0.5) return; this.lastBeep = this.c.currentTime; this.hit(1650, 0.07, 0.07, 'sine'); }
}
