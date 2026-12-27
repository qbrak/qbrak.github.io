import { clamp, Gearbox, type TugSpec, type TugStyle } from '../engine/index.ts';
import type { EngineState } from './engine-life.ts';

/** How one tug's engine turns and sounds. A four-stroke fires each cylinder once in two turns, so the note is rpm / 60 * cylinders / 2. */
export interface EngineSound {
  cylinders: number;
  /** Speeds in rpm, warm idle and governed top. */ idle: number; governed: number;
  /** Share of the speed lost at full pull. */ sag: number;
  /** Seconds for the engine to pick up, and to fall back. */ up: number; down: number;
  /** How unlike each other the cylinders are, 0 to 1. This is the lump in the idle. */ lump: number;
  /** Wander of the idle speed, as a share. */ hunt: number;
  /** Resonances of the exhaust, in Hz. They stay put while the engine speed moves. */ pipe: [number, number];
  /** Loudness of the exhaust, 1 is normal. */ loud: number;
  /** An automatic gearbox: where each gear ends, m/s. Without it the engine only follows the pedal. */ gears?: readonly number[];
  /** Air brakes: they let go with a hiss. */ air?: boolean; /** How much its brakes are heard, 1 when left out. */ squeal?: number; /** Quick enough to hear the road. */ road?: boolean;
}
/**
 * The three tugs share one engine: the 2.5 litre petrol four that real ramp tugs of this kind carry, with an automatic gearbox.
 * It is rated at 2,500 rpm in other machines (Genie S-40 manual). The idle speeds, and how each one runs, are estimates and game choices.
 */
export const ENGINES: Record<TugStyle, EngineSound> = {
  burgundy: { cylinders: 4, idle: 780, governed: 2500, sag: 0.15, up: 0.23, down: 0.30, lump: 0.22, hunt: 0.02, pipe: [100, 240], loud: 1 },
  white: { cylinders: 4, idle: 820, governed: 2500, sag: 0.12, up: 0.20, down: 0.30, lump: 0.1, hunt: 0.005, pipe: [115, 270], loud: 0.9 },
  green: { cylinders: 4, idle: 720, governed: 2500, sag: 0.11, up: 0.11, down: 0.23, lump: 0.42, hunt: 0.03, pipe: [85, 205], loud: 1.15 },
};
/** The airliner tractor has a large diesel (estimate). */
const DIESEL: EngineSound = { cylinders: 6, idle: 600, governed: 2000, sag: 0.10, up: 0.30, down: 0.35, lump: 0.3, hunt: 0.008, pipe: [75, 180], loud: 1.2 };
/** The trucks have a middling diesel, the belt loader and the bag tug a small one that clatters (estimates). */
const TRUCK: EngineSound = { cylinders: 6, idle: 700, governed: 2400, sag: 0.10, up: 0.24, down: 0.36, lump: 0.22, hunt: 0.008, pipe: [88, 205], loud: 1.1, gears: [1.8, 3.4, 6], air: true, squeal: 0.6 }, SMALL: EngineSound = { cylinders: 4, idle: 850, governed: 2600, sag: 0.13, up: 0.18, down: 0.28, lump: 0.34, hunt: 0.012, pipe: [125, 300], loud: 0.9, gears: [2.2, 6], squeal: 0.7 }, /** The snow loader: the large diesel with an automatic box. */ LOADER: EngineSound = { ...DIESEL, gears: [2.4, 5, 10], squeal: 0.6 };
const OWN: Record<string, EngineSound> = { tmx450: DIESEL, loader: LOADER, jet: TRUCK, avgas: TRUCK, cater: TRUCK, beltloader: SMALL, bagtug: SMALL };
export const engineOf = (s: TugSpec): EngineSound => OWN[s.id] ?? ENGINES[s.style ?? 'burgundy'];
/** Power strokes per second. */
export const firing = (e: EngineSound, rpm: number) => rpm / 60 * e.cylinders / 2;

/** The engine speed that is heard. The tug works out the revs, and this adds each engine's own idle, sag and state of health. */
export class Revs {
  rpm = 0; load = 0; private first = true; private clock = 0; private box: Gearbox | null = null;
  /** `share` is 0 at idle and 1 at the governor, `load` 0 to 1, `v` how fast it goes, m/s, for an engine with a gearbox. */
  step(e: EngineSound, dt: number, state: EngineState, share: number, load: number, v = 0) {
    if (e.gears) { if (this.box?.tops !== e.gears) this.box = new Gearbox(e.gears); this.box.step(dt, v); /* Pulling, it climbs through each gear. Between two of them it lets go. */ const pulls = this.box.changing ? 0.55 : 1; load *= pulls === 1 ? 1 : 0.15; share *= pulls * (0.5 + 0.5 * this.box.turns(v)); }
    this.load += (clamp(load, 0, 1) - this.load) * Math.min(1, dt / 0.15);
    let goal = Math.max(e.idle * 0.92, (e.idle + (e.governed - e.idle) * clamp(share, 0, 1)) * (1 - e.sag * this.load));
    if (this.first) { this.rpm = e.idle; this.first = false; } this.clock += dt;
    // Off, it spins down to nothing. The starter turns it at about 200 rpm. A tired engine misses and stumbles.
    if (state === 'dead' || state === 'cranking') { this.load = 0; this.rpm += ((state === 'dead' ? 0 : 200) - this.rpm) * Math.min(1, dt / 0.25); if (state === 'dead' && this.rpm < 15) this.rpm = 0; return this.rpm; }
    if (state === 'cough') goal *= 0.72 + 0.2 * Math.sin(this.clock * 9) + 0.12 * Math.sin(this.clock * 23);
    this.rpm += (goal - this.rpm) * Math.min(1, dt / (goal > this.rpm ? e.up : e.down)); return this.rpm;
  }
}

/** The loop is made at this engine speed and played faster or slower for the others. */ const MADE_AT = 1000;
const CYCLES = 10, RATE = 24000;
/** Ten turns of the firing order as pressure pulses in the exhaust, each with a rush of gas. No two strokes are quite alike. */
export function strokes(e: EngineSound): Float32Array<ArrayBuffer> {
  let seed = 77; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647, cycle = 120 / MADE_AT * RATE, n = Math.round(cycle * CYCLES), d = new Float32Array(n), gap = cycle / e.cylinders;
  const own = Array.from({ length: e.cylinders }, () => ({ v: 1 + (dice() - 0.5) * 2 * e.lump, late: (dice() - 0.5) * 0.16 * e.lump }));
  for (let k = 0; k < CYCLES * e.cylinders; k++) {
    const c = own[k % e.cylinders], v = c.v * (1 + (dice() - 0.5) * 0.7 * e.lump), at = Math.round((k + c.late + 0.5) * gap), rise = RATE * 0.0012, fall = gap * 0.17; let gas = 0;
    for (let i = 0; i < gap * 1.2; i++) {
      gas += ((dice() - 0.5) * 2 - gas) * 0.45; const open = Math.min(1, i / rise) * Math.exp(-i / fall);
      d[(at + i) % n] += v * (open * (1 + gas * 0.7) - 0.3 * Math.min(1, i / fall) * Math.exp(-i / (fall * 1.8)));
    }
  }
  let mean = 0, top = 0; for (const x of d) mean += x / n; for (let i = 0; i < n; i++) { d[i] -= mean; top = Math.max(top, Math.abs(d[i])); } for (let i = 0; i < n; i++) d[i] /= top;
  return d;
}

/** The running engine as Web Audio nodes. It can also run in an offline context, to measure it. */
export class EngineVoice {
  private src: AudioBufferSourceNode | null = null; private kind: EngineSound | null = null; private deep: GainNode; private bark: GainNode; private p1: BiquadFilterNode; private p2: BiquadFilterNode; private lid: BiquadFilterNode;
  constructor(private c: BaseAudioContext, out: AudioNode) {
    const f = (type: BiquadFilterType, hz: number, q: number) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = hz; b.Q.value = q; return b; };
    this.deep = c.createGain(); this.bark = c.createGain(); this.deep.gain.value = this.bark.gain.value = 0; this.deep.connect(out); this.bark.connect(out);
    // Low part: the pipe and silencer. Upper part: the edge of each stroke, which is all that a phone speaker can play. The ear fills in the low note from its beat.
    this.p1 = f('peaking', 100, 1.1); this.p2 = f('peaking', 240, 1.4); this.p1.gain.value = 7; this.p2.gain.value = 5; const low = f('lowpass', 420, 0.6); this.p1.connect(this.p2).connect(low).connect(this.deep);
    this.lid = f('lowpass', 1100, 0.5); const cut = f('highpass', 330, 0.5); this.lid.connect(cut).connect(this.bark);
  }
  /** rpm 0 is a stopped engine. `load` is 0 to 1. `on` is false while the game is paused, which leaves it faint. */
  set(e: EngineSound, rpm: number, load: number, on = true) {
    const t = this.c.currentTime, go = (p: AudioParam, x: number, k = 0.06) => p.setTargetAtTime(x, t, k);
    if (e !== this.kind) {
      const d = strokes(e), b = this.c.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); this.src?.stop(); this.src?.disconnect();
      const s = this.src = this.c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = Math.max(rpm, 60) / MADE_AT; s.connect(this.p1); s.connect(this.lid); s.start(); this.kind = e; this.p1.frequency.value = e.pipe[0]; this.p2.frequency.value = e.pipe[1];
    }
    const share = clamp((rpm - e.idle) / (e.governed - e.idle), 0, 1), slow = 1 - share, hunt = 1 + e.hunt * slow * (Math.sin(t * 2.3) + 0.6 * Math.sin(t * 5.1 + 1)), alive = clamp(rpm / (e.idle * 0.4), 0, 1) * (on ? 1 : 0.18) * e.loud;
    go(this.src!.playbackRate, Math.max(rpm, 40) * hunt / MADE_AT); go(this.lid.frequency, 850 + 500 * load + 350 * share);
    go(this.deep.gain, alive * (0.2 + 0.08 * share + 0.16 * load)); go(this.bark.gain, alive * (0.64 + 0.34 * share + 0.5 * load));
  }
}
