import { AIRCRAFT, type Pose } from '../engine/index.ts';
import type { Level } from '../game/levels.ts';
import { onTies, onSpot } from '../game/tie-spots.ts';
import type { Kind as Sky } from '../render/air.ts';
import type { Mix, Patch } from './layer.ts';

export interface Box { x: number; z: number; w: number; d: number }
/** What makes a level a snow job: first clear a way with the plow, then tow the aircraft over what is left. */
export interface SnowJob {
  /** What lies on the ramp, and places where it differs. */ mix: Mix; patches?: [Mix, Patch][]; /** Ground that has snow with depth. */ area: Box;
  /** Has to be cleared, tinted blue. */ clear: Box[]; /** Snow may be piled here, striped green. */ pile: Box[]; /** Share that has to be clear, 0 to 1. */ goal: number; /** Seconds at the plow that a good driver needs. */ par: number;
  /** After the plow, a snow blower opens the wall that was pushed up. */ wall?: { gap: Box; goal: number; dump: Box[]; yard: Box; truck: Pose; /** Seconds at the tug before the passengers want to board. */ board: number };
  plow: Pose; /** Where the plow waits during the tow, out of the way. */ park: Pose; sky: Sky; hour: number; /** Fresh snow while you work, metres a minute while it snows as `sky` says. */ fall?: number; /** Snow that lies on the aircraft to begin with, metres. */ onPlanes?: number; /** What the sky turns to once the tug sets off. */ then?: Sky;
}
const N = Math.PI / 2;
/** Pose that centres an aircraft on (x, z) with its nose towards south (`N`) or north. */
const on = (type: string, x: number, z: number, yaw: number): Pose => { const s = AIRCRAFT[type], o = s.noseOverhang + (s.taildragger ? 0 : s.wheelbase) - s.length / 2; return { x, z: z + (yaw > 0 ? o : -o), yaw }; };
const job = (l: Omit<Level, 'plan' | 'hookup' | 'aircraft'> & { type: string; from: number; /** Metres that the aircraft starts beside the line of its box. */ aside?: number; snow: SnowJob }): Level => { const { type, from, aside = 0, ...rest } = l; return { ...rest, hookup: undefined, aircraft: [{ id: 'p', type, pose: { x: l.zone.x + aside, z: from, yaw: N } }], plan: [on(type, l.zone.x, l.zone.z, N)] }; };

export const SNOWS: Level[] = [
  onTies(onSpot(job({ id: 'snow-first', name: 'First snow', brief: 'Nine inches of fresh powder. Push a way clear for the Bonanza, then tow it to its tie-downs.', how: 'Blade down, push the blue snow over to the green, back off and take the next strip. Then get in the tug.', tug: 'open5', zone: { x: 0, z: -20, w: 14, d: 13 }, type: 'v35', from: 16,
    snow: { mix: { powder: 0.22 }, area: { x: 0, z: -1, w: 96, d: 68 }, clear: [{ x: 0, z: -13.5, w: 17, d: 35 }], pile: [{ x: 20, z: -13, w: 17, d: 38 }, { x: -20, z: -13, w: 17, d: 38 }], goal: 0.78, par: 140, plow: { x: -14.5, z: 1, yaw: 0 }, park: { x: -30, z: 14, yaw: -0.4 }, sky: 'fair', hour: 10.5, onPlanes: 0.1 } }), 'small')),
  onSpot(job({ id: 'snow-row', name: 'Beside the wings', brief: 'Cars and tugs have packed it down, and there is ice under it. Clear the lane beside the parked aircraft, then bring the PC-12 through.', how: 'Go slow to scrape packed snow off the ground. Fast, the blade skips over it. Push away from the parked aircraft, and mind their wings when you back up.', tug: 'open5', zone: { x: 0, z: -19, w: 19, d: 17 }, type: 'pc12', from: 20,
    snow: { mix: { powder: 0.12, pack: 0.018 }, patches: [[{ powder: 0.1, pack: 0.026, ice: 0.3 }, { x: 0, z: 0, w: 11, d: 70, soft: 2 }], [{ powder: 0.02, pack: 0, ice: 1 }, { x: 1, z: -4, w: 13, d: 13, yaw: 0.3, soft: 3 }]], area: { x: 0, z: 0, w: 112, d: 72 }, clear: [{ x: 0, z: -14, w: 19, d: 36 }], pile: [{ x: -21, z: -14, w: 17, d: 38 }], goal: 0.7, par: 190, plow: { x: 14, z: 0, yaw: Math.PI }, park: { x: 26, z: 14, yaw: 2.6 }, sky: 'flurries', hour: 13, fall: 0.004, onPlanes: 0.04 } }), 'king', [['p180', 2], ['c208', -2]]),
  onSpot(job({ id: 'snow-storm', name: 'Blizzard', brief: 'Eleven inches of powder and it keeps coming. The Citation has to get to its box tonight.', how: 'Push every strip right over to the green. A tug gets stuck in snow this deep, so clear the way first.', tug: 'open5', zone: { x: 0, z: -21, w: 20, d: 20 }, type: 'c560', from: 18,
    snow: { mix: { powder: 0.28 }, patches: [[{ heap: 0.4 }, { x: 4, z: -7, w: 14, d: 3, yaw: 0.2, soft: 2 }]], area: { x: 0, z: -1, w: 112, d: 76 }, clear: [{ x: 0, z: -17.25, w: 18, d: 37.5 }], pile: [{ x: 23, z: -16, w: 22, d: 42 }, { x: -20, z: -16, w: 16, d: 40 }], goal: 0.7, par: 220, plow: { x: -14.5, z: -1, yaw: 0 }, park: { x: 30, z: 18, yaw: 2.6 }, sky: 'blizzard', hour: 16.2, fall: 0.025, onPlanes: 0.09 } }), 'king', [['c90', -2]]),
  job({ id: 'snow-morning', name: 'Winter morning', brief: 'Ten inches fell overnight, it is still snowing, and the PC-12 has to be at the door for its passengers. Three machines, one after the other.', how: 'Push the blue snow north with the plow. That leaves a wall across the way in. Blow a gap through it with the big truck, then tow the aircraft through. Its wings are low, so keep them clear of the piles.', tug: 'open5', zone: { x: 0, z: -17.5, w: 20, d: 21 }, type: 'pc12', from: 34, aside: 9,
    snow: { mix: { powder: 0.25 }, patches: [[{ heap: 0.55 }, { x: 0, z: 13, w: 30, d: 2, soft: 1.2 }], [{ powder: 0.01, pack: 0.004 }, { x: 0, z: -26, w: 130, d: 14, soft: 1 }], [{ ice: 0.95 }, { x: 0, z: -7, w: 17, d: 9, yaw: 0.15, soft: 2 }], [{ powder: 0.02, pack: 0.006 }, { x: 0, z: 36, w: 34, d: 30, soft: 2 }]], area: { x: 0, z: 5, w: 112, d: 76 }, clear: [{ x: 0, z: -5.5, w: 24, d: 27 }], pile: [{ x: 0, z: 13, w: 28, d: 11 }], goal: 0.7, par: 130, plow: { x: -8.5, z: -23, yaw: -N }, park: { x: -18, z: -17, yaw: -N }, sky: 'snow', hour: 8.6, fall: 0.009, onPlanes: 0.12,
      wall: { board: 70, gap: { x: 0, z: 13.5, w: 20, d: 13 }, goal: 0.75, dump: [{ x: 31, z: 4, w: 30, d: 26 }, { x: -33, z: 4, w: 20, d: 26 }], yard: { x: 0, z: 8, w: 96, d: 34 }, truck: { x: -22, z: 13, yaw: 0 } } } }),
];
