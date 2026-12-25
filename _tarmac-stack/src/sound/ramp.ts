import { RATE, type Sig } from './dsp.ts';
import { entry, make, type Made, type SoundId } from './catalogue.ts';
import { hangarEcho } from './ground.ts';

declare const SOUND_FILE: string; /** File name of the worker, with its content in it: see scripts/build.mjs. */
export interface Spot { x: number; y?: number; z: number }
/** Speed of sound on a cold day, m/s. */ const AIR = 330;
/** The note above which the air has taken 6 dB away over this distance, Hz (rough fit for cold, dry air). */
export const airCut = (d: number) => Math.min(15000, 1000 * (1500 / Math.max(1, d)) ** 0.59);
const loudAs = (db: number) => 10 ** (db / 20);

/** The last stop before the speaker: untouched up to 0.7, then bent over so that it never passes 0.97. A limiter lets the first milliseconds of a knock through, and those would clip. */
export function guard(c: BaseAudioContext, to: AudioNode) { const half = c.createGain(), w = c.createWaveShaper(), n = 2049, k = new Float32Array(n); half.gain.value = 0.25; for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 4, a = Math.abs(x); k[i] = a < 0.7 ? x : Math.sign(x) * (0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); } w.curve = k; half.connect(w).connect(to); return half; }

/** One sound in the world. It can move, and its pitch follows how fast it comes closer. */
export class Voice {
  readonly src: AudioBufferSourceNode; readonly level: GainNode; private pan: PannerNode; private air: BiquadFilterNode; private far = -1; over = false;
  constructor(private ramp: Ramp, buffer: AudioBuffer, gain: number, at: Spot, private near: number, loop: boolean, bus: AudioNode, private rate = 1, when = 0, private baked = false) {
    const c = ramp.c; this.src = c.createBufferSource(); this.src.buffer = buffer; this.src.loop = loop; this.src.playbackRate.value = rate; this.level = c.createGain(); this.level.gain.value = gain; this.air = c.createBiquadFilter(); this.air.type = 'lowpass'; this.air.Q.value = 0.5;
    // Left and right by loudness only. The head model costs more on a phone and does nothing on its speaker.
    this.pan = c.createPanner(); this.pan.panningModel = 'equalpower'; this.pan.distanceModel = 'inverse'; this.pan.refDistance = near; this.pan.rolloffFactor = 1; this.pan.maxDistance = 20000;
    this.src.connect(this.air).connect(this.level).connect(this.pan).connect(bus); this.move(at, 0); this.src.onended = () => { this.over = true; this.pan.disconnect(); this.level.disconnect(); }; this.src.start(c.currentTime + when);
  }
  /** Put it somewhere. `dt` is the time since the last call, for the Doppler shift; 0 means it jumped there. */
  move(at: Spot, dt: number) {
    const t = this.ramp.c.currentTime, e = this.ramp.ear, y = at.y ?? 1, d = Math.hypot(at.x - e.x, y - e.y, at.z - e.z), p = this.pan, set = (q: AudioParam | undefined, v: number) => { if (q) { if (dt) q.setTargetAtTime(v, t, 0.04); else q.value = v; } };
    if (p.positionX) { set(p.positionX, at.x); set(p.positionY, y); set(p.positionZ, at.z); } else p.setPosition(at.x, y, at.z);
    set(this.air.frequency, this.baked ? 15000 : airCut(d)); if (!this.baked && dt > 0 && this.far >= 0) { const v = Math.max(-120, Math.min(120, (d - this.far) / dt)); this.src.playbackRate.setTargetAtTime(this.rate * AIR / (AIR + v), t, 0.12); } this.far = d;
  }
  /** Loudness and pitch of an engine that is working harder or less hard. */ power(gain: number, rate: number) { this.rate = rate; this.level.gain.setTargetAtTime(gain, this.ramp.c.currentTime, 0.25); }
  fade(to: number, s = 0.3) { this.level.gain.setTargetAtTime(to, this.ramp.c.currentTime, s / 3); }
  stop(s = 0.25) { if (this.over) return; this.fade(0, s); try { this.src.stop(this.ramp.c.currentTime + s * 1.6); } catch { /* never started */ } }
}

/**
 * Everything on the ramp except the tug's engine. Three groups: `far` is the background and steps back when a warning sounds, `close` is
 * what the tug and the bar do, `warn` is never turned down by anything.
 */
export class Ramp {
  readonly far: GainNode; readonly close: GainNode; readonly warn: GainNode; private duckNode: GainNode; private send: GainNode; private hall: ConvolverNode | null = null; readonly ear = { x: 0, y: 1.7, z: 0 };
  private made = new Map<SoundId, Promise<{ buffer: AudioBuffer; gain: number }>>(); private ready = new Map<SoundId, { buffer: AudioBuffer; gain: number }>(); private worker: Worker | null | undefined; private waiting = new Map<SoundId, (m: Made) => void>();
  constructor(readonly c: BaseAudioContext, out: AudioNode) { const g = (v: number, to: AudioNode) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; }; this.duckNode = g(1, out); this.far = g(1, this.duckNode); this.close = g(1, out); this.warn = g(1, out); this.send = g(0, c.destination); this.send.disconnect(); this.out = out; this.close.connect(this.send); this.warn.connect(this.send); this.inside = 0; }
  private out: AudioNode; private inside: number;
  /** Let another sound, such as the engine, ring in the hangar too. */ echo(node: AudioNode, share = 0.6) { const g = this.c.createGain(); g.gain.value = share; node.connect(g).connect(this.send); }

  // ---- Making the sounds ----
  /** Make a sound now if it is not there yet. */
  load(id: SoundId) {
    let p = this.made.get(id); if (p) return p;
    p = (entry(id).slow ? this.away(id) : Promise.resolve(make(id))).then(m => { const b = this.c.createBuffer(m.data.length, m.data[0].length, RATE); m.data.forEach((x, i) => b.copyToChannel(x, i)); const r = { buffer: b, gain: loudAs(entry(id).db - m.loud) }; this.ready.set(id, r); return r; });
    this.made.set(id, p); return p;
  }
  private away(id: SoundId): Promise<Made> {
    const here = () => new Promise<Made>(done => setTimeout(() => done(make(id)), 30));
    if (this.worker === undefined) try { const w = this.worker = new Worker(new URL(SOUND_FILE, import.meta.url)); let alive = false; w.onmessage = (e: MessageEvent<Made & { id: SoundId }>) => { alive = true; this.waiting.get(e.data.id)?.(e.data); this.waiting.delete(e.data.id); }; /* No worker, or one that stays silent: make them here, one at a time. */ const give = () => { if (this.worker !== w) return; w.terminate(); this.worker = null; const left = [...this.waiting]; this.waiting.clear(); left.forEach(([k, f], i) => setTimeout(() => f(make(k)), 60 * i + 30)); }; w.onerror = give; setTimeout(() => { if (!alive) give(); }, 9000); } catch { this.worker = null; }
    if (!this.worker) return here(); return new Promise(done => { this.waiting.set(id, done); this.worker!.postMessage(id); });
  }
  has(id: SoundId) { return this.ready.get(id) ?? null; }

  // ---- Playing ----
  /** Where the listener stands and which way they face, as a compass vector on the ground. */
  listen(at: Spot, fx: number, fz: number, dt = 0) {
    Object.assign(this.ear, { x: at.x, y: at.y ?? 1.7, z: at.z }); const l = this.c.listener, n = Math.hypot(fx, fz) || 1, t = this.c.currentTime; if (!l.positionX) { l.setPosition(this.ear.x, this.ear.y, this.ear.z); l.setOrientation(fx / n, 0, fz / n, 0, 1, 0); return; }
    for (const [p, v] of [[l.positionX, this.ear.x], [l.positionY, this.ear.y], [l.positionZ, this.ear.z], [l.forwardX, fx / n], [l.forwardY, 0], [l.forwardZ, fz / n], [l.upX, 0], [l.upY, 1], [l.upZ, 0]] as [AudioParam, number][]) if (dt) p.setTargetAtTime(v, t, 0.05); else p.value = v;
  }
  /** Play a sound at a place if it is ready, else nothing. `near` is the distance in metres where it has its full loudness. */
  play(id: SoundId, at: Spot, { gain = 1, near = 6, bus = this.close, rate = 1, when = 0, baked = false }: { gain?: number; near?: number; bus?: AudioNode; rate?: number; when?: number; /** Distance, air and Doppler are already in the sound: only the direction is added. */ baked?: boolean } = {}) { const r = this.ready.get(id); if (!r) { void this.load(id); return null; } return new Voice(this, r.buffer, r.gain * gain, at, near, !!entry(id).loop, bus, rate, when, baked); }
  /** Play a sound that is everywhere, such as the wind, or one held in the hand. */
  flat(id: SoundId, bus: AudioNode, gain = 1) { const r = this.ready.get(id); if (!r) { void this.load(id); return null; } const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = r.buffer; s.loop = !!entry(id).loop; g.gain.value = gain * r.gain; s.connect(g).connect(bus); s.start(); return { src: s, level: g, unit: r.gain }; }
  /** Push the background down for a moment so a warning stands alone. */
  duck(s = 1.1) { const g = this.duckNode.gain, t = this.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(0.3, t, 0.03); g.setTargetAtTime(1, t + s, 0.35); }
  /** 0 on the open ramp, 1 deep inside a hangar. The echo is made the first time it is needed. */
  room(k: number) {
    if (Math.abs(k - this.inside) < 0.01) return; this.inside = k; const t = this.c.currentTime;
    if (k > 0 && !this.hall) { const h = this.hall = this.c.createConvolver(), b = this.c.createBuffer(2, Math.round(this.c.sampleRate * 2.4), this.c.sampleRate); for (let i = 0; i < 2; i++) { const e = hangarEcho(this.c.sampleRate, 40, 32, 10, i ? 1 : -1); b.copyToChannel(e.subarray(0, b.length) as Sig, i); } h.normalize = false; h.buffer = b; this.send.connect(h); h.connect(this.out); }
    this.send.gain.setTargetAtTime(k * 0.4, t, 0.25); this.far.gain.setTargetAtTime(1 - 0.55 * k, t, 0.25);
  }
}
