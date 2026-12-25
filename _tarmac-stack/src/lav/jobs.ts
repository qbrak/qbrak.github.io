import type { Pose } from '../engine/index.ts';
import type { Kind } from '../render/air.ts';
import type { Lav } from './plumbing.ts';

/** What a service needs to know about one airplane. */
export interface Order { lav: Lav; /** Where the panel is: share of the length from the nose, and the angle at which it looks down, degrees. */ panel: { along: number; down: number }; /** Gallons of waste already in the cart. */ cartHas: number; /** Printed inside the panel. */ placard: string; /** What people call the airplane. */ tail?: string }

/**
 * Four airplanes with the same bad smell. Where the panel sits is an estimate on all of them: behind the wing, low on the left
 * side, given as a share of the length from the nose. The Q400 needs about 3.3 gallons of flush fluid (its planning manual).
 */
export interface Job extends Order {
  id: string; name: string; type: string; tail: string; /** What the front desk wrote down. */ slip: string; /** What the one who got out of it says. */ brief: string; 
  /** Where you set off. The airplane stands at 0, 0 with its nose to +x. */ start: Pose; sky: { day: number; hour: number; kind: Kind };
}
export const JOBS: Job[] = [
  { id: 'sun', name: 'Five days in the sun', type: 'c750', tail: 'N52LV', slip: 'Lav service. Leaves at 4.', brief: 'It is July. This one has been sitting on hot concrete since Monday with a full tank. Everybody else is suddenly very busy, so the new guy gets it.', lav: { waste: 7, holds: 10, rate: 0.75, rinse: 1.5, blue: 1 }, panel: { along: 0.73, down: 58 }, start: { x: 17, z: -19, yaw: Math.PI + 0.2 }, sky: { day: 200, hour: 15, kind: 'fair' }, cartHas: 11, placard: 'BLUE 1 GAL' },
  { id: 'donut', name: 'The donut', type: 'f900', tail: 'N900DO', slip: 'Lav, please. Owner had shrimp.', brief: 'This one has two plugs: the cap outside, and a rubber donut up inside the pipe. Forget the donut and nothing comes out. Pull it at the wrong moment and everything does.', lav: { waste: 6, holds: 11, rate: 0.8, rinse: 2, blue: 1.5, plug: true, behind: 0.3 }, panel: { along: 0.74, down: 55 }, start: { x: 20, z: -20, yaw: Math.PI + 0.12 }, sky: { day: 281, hour: 17.4, kind: 'clear' }, cartHas: 24, placard: 'BLUE 1.5 GAL' },
  { id: 'present', name: 'Day shift left a present', type: 'q400', tail: 'N412QL', slip: 'Lav, before the 9:30.', brief: 'Day shift says they already had a look at it. Day shift was laughing. Look at everything before you touch the cap.', lav: { waste: 9, holds: 15, rate: 1.1, rinse: 2, blue: 3.25, pulled: true, behind: 0.8 }, panel: { along: 0.77, down: 50 }, start: { x: 18, z: -24, yaw: Math.PI + 0.12 }, sky: { day: 330, hour: 8.6, kind: 'flurries' }, cartHas: 38, placard: 'BLUE 3.25 GAL' },
  { id: 'denver', name: 'Diverted from Denver', type: 'b738', tail: 'N738PU', slip: 'Lav. 162 people. 3 hours on the ground.', brief: 'Denver is shut and they all had coffee. It is well below freezing, and what was left in your hose this morning is now a plug of ice.', lav: { waste: 38, holds: 55, rate: 2.6, rinse: 3, blue: 2, ice: 4 }, panel: { along: 0.79, down: 58 }, start: { x: 18, z: -27, yaw: Math.PI + 0.12 }, sky: { day: 20, hour: 16.4, kind: 'overcast' }, cartHas: 60, placard: 'BLUE 2 GAL' },
];
/** A 737-800 between two flights: an honest full tank, no tricks. */
export const AIRLINER: Order = { lav: { waste: 34, holds: 55, rate: 3.2, rinse: 2, blue: 2 }, panel: { along: 0.79, down: 58 }, cartHas: 12, placard: 'BLUE 2 GAL' };
