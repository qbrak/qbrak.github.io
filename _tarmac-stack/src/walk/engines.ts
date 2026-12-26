import type { Sound } from '../game/sound.ts';
import type { Parked } from '../render/parked-planes.ts';
import { specOf } from '../render/parked-planes.ts';
import { Ramp, type Voice } from '../sound/ramp.ts';
import type { P } from './place.ts';

/** Loudness beside it, and the pitch: an airliner's fans are bigger and turn slower. */ const LOUD = 0.5, PITCH = 0.82;
/** The planes whose engines run while somebody walks about: what they sound like from where the walker stands. */
export class Engines {
  private ramp: Ramp | null = null; private out: GainNode | null = null; private voices = new Map<Parked, Voice>(); private dead = false;
  constructor(private from: Sound, readonly planes: Parked[]) {}
  /** `eye` and `yaw` are the walker's, `air` how much of the noise outside gets to them, and `gap` the metres to the nearest danger. */
  update(dt: number, eye: P, yaw: number, air: number, gap: number) {
    const bus = this.from.bus; if (this.dead || !bus || !this.from.live) return; if (!this.ramp) { this.out = bus.c.createGain(); this.out.connect(bus.out); this.ramp = new Ramp(bus.c, this.out); }
    const r = this.ramp; r.listen({ x: eye.x, y: 1.7, z: eye.z }, Math.cos(yaw), -Math.sin(yaw), dt); this.out!.gain.setTargetAtTime(air, bus.c.currentTime, 0.3);
    // Close by it grows faster than distance alone would make it: that is the warning.
    const near = Math.max(0, 1 - gap / 9), up = 1 + 1.1 * near * near;
    for (const p of this.planes) { const s = specOf(p.type), id = s.engines.prop ? 'kingAirIdle' : 'jetIdle', at = { x: p.x, y: s.engines.y, z: p.z }, v = this.voices.get(p); if (!v || v.over) { const n = r.play(id, at, { gain: 0.01, near: 7 }); if (n) this.voices.set(p, n); } else { v.move(at, dt); v.power(LOUD * up * (r.has(id)?.gain ?? 1), s.engines.prop ? 1 : PITCH); } }
  }
  /** All of it off at once. */ cut() { for (const v of this.voices.values()) v.stop(0.05); this.voices.clear(); }
  stop() { this.dead = true; for (const v of this.voices.values()) v.stop(0.4); this.voices.clear(); const o = this.out; if (o) setTimeout(() => o.disconnect(), 900); this.ramp = this.out = null; }
}
