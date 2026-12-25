import { AIR } from '../render/air.ts';
import { Sound } from '../game/sound.ts';
import { Revs, engineOf } from '../game/engine-sound.ts';
import type { Tug } from '../engine/index.ts';

/** The tug sounds as it does in the game. On top come the hose, the pump, drips and a splash. All of it is made in code. */
export class LavSound {
  /** `base` is the game's own sound, when it has one. */ constructor(readonly base = new Sound()) {} private revs = new Revs(); private rush: { g: GainNode; f: BiquadFilterNode; w: GainNode } | null = null; private noise: AudioBuffer | null = null; private due = 0;
  wake() { this.base.wake(); }
  engine(t: Tug, dt: number, run: boolean) { const e = engineOf(t.spec); this.revs.step(e, dt, 'ok' as Parameters<Revs['step']>[2], run ? t.revShare : 0, run ? t.load : 0); this.base.bed(e, this.revs.rpm, this.revs.load, run ? Math.abs(t.forwardSpeed) : 0, run ? t.brake : 0, run); this.base.weather(AIR, 0, true); }
  /** Fluid in the hose. `flow` in gallons a second; `air` is how much air gurgles along with it, 0 to 1. */
  hose(flow: number, air: number, time: number) {
    const b = this.base.bus; if (!b || b.c.state !== 'running') return; const { c, out } = b;
    if (!this.rush) { const n = this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = n; s.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5; const w = c.createGain(), g = c.createGain(); g.gain.value = 0; s.connect(f).connect(w).connect(g).connect(out); s.start(); this.rush = { g, f, w }; }
    const t = c.currentTime, on = flow > 0.02, r = this.rush, glug = 0.5 + 0.5 * Math.sin(time * 21 + Math.sin(time * 6.3) * 3); r.g.gain.setTargetAtTime(on ? 0.14 + Math.min(0.3, flow * 0.16) : 0, t, 0.06); r.f.frequency.setTargetAtTime(260 + 170 * glug + 220 * Math.min(1, flow / 2), t, 0.03); r.w.gain.setTargetAtTime(1 - air * 0.75 * glug, t, 0.03);
    if (on && air > 0.45 && time > this.due) { this.due = time + 0.1 + Math.random() * 0.22; this.blip(150 + Math.random() * 130, 0.09, 0.16); }
  }
  private blip(f: number, len: number, vol: number, up = 1.9, type: OscillatorType = 'sine') { const b = this.base.bus; if (!b || !this.base.live) return; const { c, out } = b, t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * up, t + len); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0004, t + len); o.connect(g).connect(out); o.start(t); o.stop(t + len); }
  drip() { this.blip(900 + Math.random() * 500, 0.07, 0.09, 1.7); }
  stroke(down: boolean) { this.blip(down ? 310 : 420, 0.16, 0.08, down ? 0.7 : 1.25, 'triangle'); if (down) this.blip(190, 0.22, 0.13, 1.5); }
  click() { this.blip(1900, 0.04, 0.16, 0.6, 'square'); this.blip(420, 0.1, 0.18, 0.6, 'square'); }
  clunk() { this.base.clunk(0.12); }
  kick() { this.blip(120, 0.18, 0.4, 0.5); this.blip(2600, 0.05, 0.05, 0.8, 'square'); }
  splat(k = 1) { const b = this.base.bus; if (!b || !this.base.live) return; const { c, out } = b, t = c.currentTime; if (this.noise) { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(260, t + 0.5); g.gain.setValueAtTime(0.5 * k, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6); s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 0.3, 0.65); } this.blip(130, 0.3, 0.35 * k, 0.5); }
  good() { this.blip(660, 0.16, 0.12, 1); setTimeout(() => this.blip(990, 0.25, 0.12, 1), 110); }
}
