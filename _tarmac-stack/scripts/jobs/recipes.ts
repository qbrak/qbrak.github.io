import type { Pose } from '../../src/engine/index.ts';
/** A patch of ramp to wait on. `yaw` and `tol` in degrees; -90 has the nose away from the hangar. */
export interface Region { x: [number, number]; z: [number, number]; yaw?: number; tol?: number }
export interface Step { i: number; /** Ends exactly here. */ to?: Pose; /** Or anywhere here. */ out?: Region; /** Where it waits at the start, when the job does not say. */ from?: Region; /** Directions the plane may roll in on the way, seen backwards from the end: 1 is nose first. */ dirs?: number[]; margin?: number; /** Share of the tow limit to plan with. */ share?: number; cap?: number; /** Metres off line at the start, for the triangle. */ side?: number; /** Back along the way it came out. */ back?: boolean }
export interface Recipe { steps: Step[]; /** Last drive of the bare tug. */ tug?: Pose }
const OUT = -Math.PI / 2, IN = Math.PI / 2, P = (x: number, z: number, yaw = OUT): Pose => ({ x, z, yaw });
const ramp = (x0: number, x1: number, z0 = 2, z1 = 26): Region => ({ x: [x0, x1], z: [z0, z1] });
/** One way to do each job, worked out by hand or by pack.ts. solve.ts turns it into paths and drives them. */
export const RECIPES: Record<string, Recipe> = {
  'j-tri': { steps: [{ i: 0, to: P(0, -14.4), side: 5 }] },
  'j-duck': { steps: [{ i: 0, to: P(0, -19.6, IN), from: { x: [-0.15, 0.15], z: [12, 30], yaw: 90 }, dirs: [-1], share: 0.35 }], tug: P(-9, 6) },
  'j-parallel': { steps: [{ i: 0, to: P(-0.8, -18, 0), from: { x: [2, 19], z: [-6, 6], yaw: 0, tol: 10 }, dirs: [1, -1], share: 0.35 }] },
  'j-dig': { steps: [{ i: 0, out: { x: [6, 24], z: [0, 24], tol: 30 } }, { i: 1, out: { x: [-25, -17], z: [6, 18], tol: 181 }, dirs: [1, -1] }, { i: 0, back: true }] },
  'j-six': { steps: [{ i: 2, to: P(-6.7, -29.7), from: ramp(-13.5, -11, 6, 11) }, { i: 1, to: P(4.17, -26.77), from: ramp(5, 14, 0, 14) }, { i: 0, to: P(-3.96, -18.63), from: ramp(4, 9, 24, 36) }] },
  'j-four': { steps: [{ i: 1, to: P(-0.58, -26.8), from: ramp(-7.5, -2.5, 3, 12) }, { i: 3, to: P(6.6, -27.7), from: ramp(5, 9, 2, 12) }, { i: 0, to: P(-4.66, -16.65), from: ramp(-14, -3, 31, 48) }, { i: 2, to: P(6.88, -14.7), from: ramp(8, 18, 26, 50) }] },
  'j-beam4': { steps: [{ i: 0, to: P(-7.6, -29.4), from: ramp(4, 12, 4, 16) }, { i: 1, to: P(6.2, -29.6), from: ramp(-12, -4, 4, 16), share: 0.25 }, { i: 2, to: P(6.7, -15.08), from: ramp(-16, -5, 24, 48) }, { i: 3, to: P(-6.1, -16.1), from: ramp(6, 16, 24, 48) }] },
  'j-full': { steps: [{ i: 2, to: P(-0.71, -31.56), from: ramp(4, 9, 0, 14) }, { i: 3, to: P(8.1, -32.16), from: ramp(14, 17.5, 10, 17) }, { i: 4, to: P(-8.6, -32.17), from: ramp(-12, -6.5, 2, 14) }, { i: 1, to: P(-6.33, -20.24), from: ramp(-16, -5, 28, 56) }, { i: 0, to: P(4.93, -18.36), from: ramp(6, 18, 28, 56) }] },
  'j-under': { steps: [{ i: 0, to: P(5.6, -17.6), from: ramp(4.2, 5.4, 4) }] },
  'j-ten': { steps: [{ i: 0, to: P(0, -18.7), dirs: [1, -1] }] },
  'j-corner': { steps: [{ i: 0, to: P(0, -19.6), dirs: [1, -1], share: 0.5 }] },
  'j-diamond': { steps: [{ i: 0, to: P(0.7, -19.3, -Math.PI / 4), from: { x: [-8, 24], z: [2, 22], yaw: -90, tol: 95 }, dirs: [1, -1], share: 0.3 }] },
  'j-low': { steps: [{ i: 0, to: P(1.5, -26), from: ramp(-9, -4.5) }, { i: 1, to: P(0, -14.6), from: ramp(8.5, 14) }] },
  'j-mast': { steps: [{ i: 0, to: P(0, -17), from: ramp(-16, 16, 18, 36), margin: 1.2 }] },
  'j-beside': { steps: [{ i: 0, to: P(-8.2, -33.8), from: ramp(-15, -10, 6, 20) }, { i: 1, to: P(8.2, -33.8), from: ramp(12, 18, 0, 14) }, { i: 2, to: P(0, -25.7), from: ramp(4, 9, 20, 36) }] },
};
