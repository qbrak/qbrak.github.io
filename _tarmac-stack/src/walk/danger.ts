import { heading, propX, type AircraftSpec, type Pose } from '../engine/index.ts';
import { PARKED, specOf, type Parked } from '../render/parked-planes.ts';
import { block, GIRTH, HEAD, type Block, type P } from './place.ts';

/**
 * Where a running engine hurts somebody on foot: the circle of a turning propeller, and the ground in front of a jet's intake. No drawing here.
 * Everything is on the ground: x and z, metres.
 */
export type Harm = 'propeller' | 'intake';
/**
 * How far the intake of an idling 737 reaches, and how far back past its lip, m: 10 ft and 4 ft in Boeing's "Engine Hazard Areas".
 * Other airliners get the same.
 */
export const INTAKE = { r: 3.05, back: 1.22 };
/** Half the depth of a propeller's circle, m (estimate). */ const THICK = 0.12;

interface Arc { kind: 'propeller'; x: number; z: number; /** Half the width of the circle, up to the height of a head. */ half: number }
interface Mouth { kind: 'intake'; x: number; z: number }
/** The dangerous places of a type with its engines running, in its own frame: x ahead, z to its right. */
export function dangers(s: AircraftSpec): (Arc | Mouth)[] {
  const e = s.engines, sides = e.z ? [-1, 1] : [0];
  if (e.prop) { const r = e.prop / 2, up = Math.min(HEAD, e.y); if (e.y - r >= HEAD) return []; const half = Math.sqrt(r * r - (e.y - up) ** 2); return sides.map(k => ({ kind: 'propeller', x: propX(s), z: k * e.z, half })); }
  // Engines on the tail breathe in above the wing, out of anybody's reach. Those under a wing stand at chest height.
  if (!e.z || e.pylon === 'body' || e.y - e.r > HEAD || s.id === 'f18') return [];
  return sides.map(k => ({ kind: 'intake', x: e.x + e.length / 2, z: k * e.z }));
}
/** The nearest danger to somebody at `p`, and how many metres they are from it. 0 is in it. */
export function nearest(s: AircraftSpec, pose: Pose, p: P): { kind: Harm; gap: number } | null {
  const f = heading(pose.yaw), dx = p.x - pose.x, dz = p.z - pose.z, x = dx * f.x + dz * f.z, z = -dx * f.z + dz * f.x; let best: { kind: Harm; gap: number } | null = null;
  for (const d of dangers(s)) {
    const gap = Math.max(0, d.kind === 'propeller' ? Math.hypot(Math.max(0, Math.abs(x - d.x) - THICK), Math.max(0, Math.abs(z - d.z) - d.half)) - GIRTH : Math.max(Math.hypot(x - d.x, z - d.z) - INTAKE.r, d.x - INTAKE.back - x));
    if (!best || gap < best.gap) best = { kind: d.kind, gap };
  } return best;
}
/** The same ground with room round it, for everybody who has more sense: the crew, whatever is on wheels, and a walk to something that was tapped. */
export function keepOff(s: AircraftSpec, pose: Pose, room = 1.5): Block[] {
  const f = heading(pose.yaw), at = (x: number, z: number) => ({ x: pose.x + x * f.x - z * f.z, z: pose.z + x * f.z + z * f.x });
  return dangers(s).map(d => { const [x0, x1, w] = d.kind === 'propeller' ? [d.x - THICK, d.x + THICK + room, d.half + room * 0.6] : [d.x - INTAKE.back, d.x + INTAKE.r + room, INTAKE.r + room]; return block([at(x0, d.z - w), at(x1, d.z - w), at(x1, d.z + w), at(x0, d.z + w)]); });
}

/** The planes that wait with their engines running while the player is on foot, out of those that are there now: one with propellers and one jet. */
export function running(standing: readonly Parked[]): Parked[] { const all = PARKED.filter(p => p.runs && standing.includes(p)), one = (prop: boolean) => all.filter(p => !!specOf(p.type).engines.prop === prop).slice(0, 1); return [...one(true), ...one(false)]; }

/** When to call out to somebody who comes too close, and how. */
export class Caution {
  /** Metres at which they are warned, standing, and the seconds of walking that come on top. */ static readonly FAR = 5; static readonly AHEAD = 1.3; /** The last call. */ static readonly CLOSE = 2.2;
  private said = 0; private last = Infinity;
  /** Once a frame. Answers 1 for the first call, 2 for the last one, else 0. */
  step(dt: number, gap: number): 0 | 1 | 2 {
    const v = dt > 0 && Number.isFinite(this.last) && Number.isFinite(gap) ? Math.min(9, Math.max(0, (this.last - gap) / dt)) : 0; this.last = gap; if (gap > Caution.FAR + 6 + v * Caution.AHEAD) this.said = 0;
    if (this.said < 2 && gap < Caution.CLOSE + v * 0.35) { this.said = 2; return 2; } if (this.said < 1 && gap < Caution.FAR + v * Caution.AHEAD) { this.said = 1; return 1; } return 0;
  }
  /** Back where it was safe. */ reset() { this.said = 0; this.last = Infinity; }
}
