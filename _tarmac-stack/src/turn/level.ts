import { AIRCRAFT, CART, TUGS, tugPoseFor, type Pose, type Zone } from '../engine/index.ts';
import type { Level } from '../game/levels.ts';

const N = Math.PI / 2, W = 0, E = Math.PI;
/** The slanted way in: metres before it meets the lead-in line, at z 40. */ const SLANT = 42 * Math.PI / 180, IN = (d: number): Pose => ({ x: Math.sin(SLANT) * d, z: 40 + Math.cos(SLANT) * d, yaw: N + SLANT });
export const TYPE = 'b738', SPEC = AIRCRAFT[TYPE];
const GPU: Pose = { x: 31, z: -27, yaw: E };
/** Metres of the job, x west and z north. The 737 comes off the taxiway from the north-west on a slant, picks up the lead-in line and stops nose south. Its right side, with the holds, the galleys and the fuel, is to the west. */
export const PLACES = {
  start: IN(62), edge: IN(34), stand: { x: 0, z: -4, yaw: N } as Pose,
  /** Behind the marshaller and pointed at the nose: one easy bend onto the bar. */ pusher: { x: -4.5, z: -39.5, yaw: -Math.PI / 2 + 0.42 } as Pose, /** On the drawbar of the generator cart, or the hook does not catch. */ tug: tugPoseFor(CART, TUGS.open5, GPU, 0, -1), cart: GPU,
  loader: { x: 30, z: 2, yaw: E } as Pose, bagtug: { x: 42, z: -5, yaw: E } as Pose, catering: { x: 32, z: -13, yaw: E } as Pose, fuel: { x: 45, z: -19, yaw: E } as Pose, lav: { x: -37, z: -1, yaw: W } as Pose,
};
/** Where the push ends: on the lane, nose west. */ export const BOX: Zone = { x: -17, z: 28, w: 48, d: 45 };
/** Where the wheel hint leads it: well inside the box, and far enough along to be square by then. */ export const BERTH: Pose = { x: -18, z: 27.5, yaw: 0 };
export const TURN: Level = {
  id: 'turnaround', name: 'One turnaround', brief: 'A 737 is landing now. You are the ground crew, all of it. Forty-five minutes on the clock, about sixteen of yours.', how: 'The bar at the top says what is next. Tap it for the whole list and take the jobs in any order you like. Fuel runs by itself once the hose is on. If you run late, some things can stay behind, but it goes on the sheet.', tug: 'open15', zone: BOX, aircraft: [{ id: 'ship', type: TYPE, pose: PLACES.start }], plan: [], back: -46,
};
