import type { Air } from '../render/air.ts';
import { WeatherSound } from './weather-sound.ts';
import { EngineVoice, type EngineSound } from './engine-sound.ts';

/** A second of plain noise. */ const hush = (c: AudioContext) => { const b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
/**
 * Small synthesised sounds; no audio files. Starts on the first touch or key press.
 *
 * The engine is in engine-sound.ts. The rest of the bed is noise: tyres that grow with speed, and brakes.
 */
export class Sound {
  private c: AudioContext | null = null; private out: GainNode | null = null; private motor: EngineVoice | null = null; private lastBeep = 0; private level = 0.5;
  private tyres!: GainNode; private brakes!: GainNode; private edge!: GainNode; private snow!: GainNode;
  /** Browsers before Safari 16.4 need a playing media element to get past the silent switch. */ private keeper: HTMLAudioElement | null = null;
  /** Loudness from the menu, 0 to 1. */
  get volume() { return this.level; } set volume(v: number) { this.level = v; if (this.c && this.out) this.out.gain.setTargetAtTime(v, this.c.currentTime, 0.03); }
  /** Call on every touch, click and key: it starts the sound, and brings it back after a phone call or another app has taken it. */
  wake() {
    if (this.c?.state !== 'running') this.woken = performance.now();
    if (this.c) { if (this.c.state !== 'running') this.resume(); return; }
    try {
      // An iPhone mutes web sound with the silent switch unless the page says that it plays media.
      const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback'; else if (/iP(hone|ad|od)/.test(navigator.userAgent)) this.hold();
    } catch { /* not offered here */ }
    try { this.build(); this.resume(); } catch { this.c = null; }
  }
  private woken = -1e9;
  /** One-shots start only while the sound runs, or is just waking up. While it is stopped its clock stands still, and they would all go off together when it returns. */
  get live() { return !!this.c && (this.c.state === 'running' || performance.now() - this.woken < 400); }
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
    const hiss = c.createBufferSource(); hiss.buffer = noise; hiss.loop = true; this.tyres = gain(0, this.out); this.brakes = gain(0, this.out); hiss.connect(this.road = filter('bandpass', 520, 0.6, this.tyres)); hiss.connect(filter('bandpass', 2600, 5, this.brakes)); this.edge = gain(0, this.out); hiss.connect(filter('bandpass', 1350, 1.6, this.edge)); this.snow = gain(0, this.out); hiss.connect(filter('lowpass', 420, 0.7, this.snow)); hiss.start();
    this.outside = new WeatherSound(c, this.out!);
  }
  private outside: WeatherSound | null = null;
  /** Rain, wind and what lives on the airfield. `under` is 1 beneath a hangar roof. */ weather(air: Air, under: number, run: boolean) { if (this.c?.state === 'running') this.outside?.update(air, under, run); }
  thunder(metres: number, power: number) { if (this.c?.state === 'running') this.outside?.thunder(metres, power); }
  /** The running bed. `rpm` and `load` (0 to 1) drive the engine, and rpm 0 is a stalled one. `speed` is in m/s, `brake` 0 to 1; `run` is false while the game is paused. */
  /** For the walk, which plays its own sounds: the running context and where to connect. */ get bus() { return this.c && this.out ? { c: this.c, out: this.out } : null; }
  bed(engine: EngineSound, rpm: number, load: number, speed: number, brake: number, run: boolean) {
    if (!this.c) return; const t = this.c.currentTime, v = Math.abs(speed), set = (g: AudioParam, x: number, k = 0.12) => g.setTargetAtTime(x, t, k);
    this.motor!.set(engine, rpm, load, run);
    // Past the pace of a tug the road gets louder and brighter, in something that goes that fast.
    const fast = (engine.road ? 1 : 0) * Math.min(1, Math.max(0, v - 3) / 13); if (this.road) set(this.road.frequency, 520 + 520 * fast);
    set(this.tyres.gain, run ? Math.min(0.12, v * 0.045) + 0.13 * fast : 0); set(this.brakes.gain, run && v > 0.08 ? Math.min(0.2, brake * 0.3) * Math.min(1, v * 1.2) * (engine.squeal ?? 1) : 0, 0.06);
    // Air brakes: what was held is let go.
    if (engine.air && run && rpm > 0) { if (brake > 0.2) this.held = Math.max(this.held, brake); else if (this.held && brake < 0.03) { this.sigh(this.held); this.held = 0; } } else this.held = 0;
  }
  /** Tyres that slide or spin on snow, `k` from 0 to 1: a soft rush. */ skid(k: number) { if (!this.c || !k && !this.skids) return; this.skids = k > 0; const t = this.c.currentTime; this.snow!.gain.setTargetAtTime(k * 0.3, t, 0.07); this.edge!.gain.setTargetAtTime(k * 0.03, t, 0.07); } private skids = false;
  private road: BiquadFilterNode | null = null; private held = 0;
  /** Air out of the brakes of a truck, `k` for how hard they were on, 0 to 1. */ private sigh(k: number) { const c = this.c; if (!c || !this.live) return; const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime, len = 0.25 + 0.3 * k; n.buffer = this.air ??= hush(c); b.type = 'highpass'; b.frequency.setValueAtTime(3200, t); b.frequency.exponentialRampToValueAtTime(1500, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05 + 0.09 * k, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0004, t + len); n.connect(b).connect(g).connect(this.out!); n.start(t); n.stop(t + len); }
  private air: AudioBuffer | null = null;
  /** Snow under the wheels and against the blade: `scrape` is the bare edge on hard ground, `full` the heap that is pushed, both 0 to 1. */
  plow(speed: number, scrape: number, full: number) { if (!this.c) return; const t = this.c.currentTime, v = Math.min(1, Math.abs(speed) / 4); this.edge.gain.setTargetAtTime(scrape * 0.09, t, 0.08); /* A heap breaks and rolls as it is pushed, so its rumble is never even. */ this.snow.gain.setTargetAtTime(Math.sqrt(v) * (0.05 + 0.34 * full * (0.7 + 0.6 * Math.random())), t, 0.08); }
  private hit(freq: number, len: number, vol: number, type: OscillatorType = 'triangle') { if (!this.c || !this.live) return; const c = this.c, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.5, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g).connect(this.out!); o.start(t); o.stop(t + len); }
  clunk(v: number) { const k = Math.min(1, v * 2.5); this.hit(190, 0.12, 0.08 + 0.3 * k, 'square'); this.hit(1250, 0.2, 0.05 + 0.1 * k); }
  private rang = { t: -9, v: 0 }; private grit: AudioBuffer | null = null;
  /** The slack ran out and steel met steel. `v` is the speed at which the rings met, in m/s, and `long` the length of the bar: a longer bar rings lower. A soft take-up is a tick, a hard one a clang. */
  clang(v: number, long: number) {
    if (!this.c || !this.live) return; const c = this.c, t = c.currentTime, k = Math.min(1, Math.max(0, v - 0.03) / 0.22), r = this.rang; if (k <= 0 || t - r.t < 0.3 && v < r.v * 1.3) return; this.rang = { t, v };
    const loud = 0.7 * k ** 1.5, f = 560 / Math.sqrt(Math.max(1, long / 2)) * (0.94 + 0.12 * k), ring = (hz: number, vol: number, len: number) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.0015); g.gain.exponentialRampToValueAtTime(0.0003, t + len); o.connect(g).connect(this.out!); o.start(t); o.stop(t + len); };
    // The ways a free steel bar rings, and the shorter, higher ring of the hook. The harder the hit, the more of the high ones.
    [1, 2.76, 5.4, 8.93].forEach((m, i) => ring(f * m, loud * [0.5, 0.55, 0.42 * k, 0.26 * k * k][i], (0.95 - i * 0.17) * (0.35 + 0.65 * k))); ring(1870, loud * 0.35, 0.16 + 0.3 * k); ring(1893, loud * 0.3, 0.16 + 0.26 * k);
    // The blow itself: a crack of noise and a thump through the frame.
    if (!this.grit) { this.grit = c.createBuffer(1, Math.round(c.sampleRate * 0.06), c.sampleRate); const d = this.grit.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
    const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.grit; b.type = 'lowpass'; b.frequency.value = 900 + 6500 * k; g.gain.value = 0.05 + 0.85 * loud; n.connect(b).connect(g).connect(this.out!); n.start(t); this.hit(120, 0.2, 0.04 + 0.6 * loud);
  }
  shout() { this.hit(980, 0.16, 0.16, 'square'); this.hit(740, 0.3, 0.1, 'square'); }
  /** One cough of a tired engine. */ cough() { this.hit(95 + Math.random() * 40, 0.16, 0.3, 'square'); this.hit(430 + Math.random() * 160, 0.1, 0.16, 'sawtooth'); }
  /** It gives up: three sinking thumps and a sigh. */ dies() { [0, 170, 380].forEach((t, i) => setTimeout(() => this.hit(300 - i * 70, 0.2, 0.26 - i * 0.05, 'sawtooth'), t)); setTimeout(() => this.hit(620, 0.7, 0.09), 620); }
  /** The starter turning it over. */ crank() { for (let i = 0; i < 6; i++) setTimeout(() => this.hit(210 + (i % 2) * 60, 0.12, 0.2, 'sawtooth'), i * 170); }
  /** A radio opening or closing: a short scratch of noise. */
  squelch(open = true) { if (!this.c) return; const c = this.c, t = c.currentTime, n = Math.round(c.sampleRate * (open ? 0.07 : 0.13)), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (open ? 1 : 1 - i / n); const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = b; f.type = 'bandpass'; f.frequency.value = 2100; f.Q.value = 0.8; g.gain.value = 0.11; s.connect(f).connect(g).connect(this.out!); s.start(t); if (open) this.hit(1320, 0.05, 0.035, 'sine'); }
  /** A referee's whistle: two close tones that beat, chopped by the pea inside. Long means stop, short means you are still rolling. */
  whistle(long: boolean) {
    if (!this.c) return; const c = this.c, t = c.currentTime, len = long ? 0.75 : 0.18, g = c.createGain(), pea = c.createOscillator(), depth = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.1, t + 0.02); g.gain.setValueAtTime(0.1, t + len - 0.05); g.gain.linearRampToValueAtTime(0.0001, t + len);
    pea.frequency.value = 38; depth.gain.value = 0.05; pea.connect(depth).connect(g.gain); pea.start(t); pea.stop(t + len); g.connect(this.out ?? c.destination); for (const f of [2650, 2890]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f * 0.93, t); o.frequency.linearRampToValueAtTime(f, t + 0.05); o.connect(g); o.start(t); o.stop(t + len); }
  }
  /** The headset clicking: the person in the cockpit has done it. */
  radio() { this.hit(1900, 0.03, 0.05, 'square'); this.hit(900, 0.09, 0.04, 'square'); }
  /** A boot coming down: on the ramp, or on the floor of the tug, which rings a little. */ boot(tug = false) { this.hit(tug ? 105 : 82, 0.09, 0.22); this.hit(tug ? 640 : 380, 0.05, tug ? 0.07 : 0.05); }
  shift() { this.hit(420, 0.06, 0.12, 'square'); }
  snap() { this.hit(2400, 0.09, 0.3, 'square'); this.hit(140, 0.25, 0.4); }
  thud(v: number) { const k = Math.min(0.6, 0.25 + v); this.hit(80, 0.35, k); this.hit(430, 0.16, k * 0.6, 'square'); }
  beep(d: number) { if (!this.c || this.c.currentTime - this.lastBeep < 0.18 + d * 0.5) return; this.lastBeep = this.c.currentTime; this.hit(1650, 0.07, 0.07, 'sine'); }
}
