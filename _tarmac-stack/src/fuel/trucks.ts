import type { TugSpec } from '../engine/index.ts';
/** Fuel grades by their US ramp names. Decal colours follow EI 1542: avgas red, jet black. */
export type Grade = '100LL' | 'JET A';
export interface TruckSpec extends TugSpec {
  grade: Grade; /** Tank size, US gallons. */ gallons: number;
  /** Hose on the reel, metres. */ hose: number; /** Bonding cable on its reel, metres. */ cable: number;
  /** Full trigger, US gallons a minute through an overwing nozzle. */ gpm: number;
  /** In the truck frame: +X forward, +Y up, +Z right, origin on the ground at the centre. */
  /** Where the hose and the bonding cable leave the truck: the pump deck at the back, as on the real Billings trucks. */
  reel: { x: number; y: number; z: number }; bond: { x: number; y: number; z: number };
}
/** Drawn and driven from the same numbers. Pull is set for a prompt answer to the lever, not from an engine sheet. The Jet A truck has the sizes of the ones parked at the jet center; the avgas truck's are estimates for a light cab-over. */
export const TRUCKS: Record<Grade, TruckSpec> = {
  '100LL': {
    id: 'avgas', name: '100LL truck', grade: '100LL', gallons: 1000, hose: 15.2, cable: 15.2, gpm: 25,
    chassis: 3600, ballast: 2200, length: 6.3, width: 2.1, height: 2.35, wheelbase: 3.4, track: 1.66, wheelR: 0.38,
    maxForce: 62000, power: 170000, maxSpeed: 10.8, reverse: 5.4, response: 0.95, brakeForce: 42000, maxSteer: 40, pedals: { press: 0.7, brake: 2, against: 0.25, most: 0.62, soft: 1.6, side: 2.9 }, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.5,
    reel: { x: -3.05, y: 1.15, z: 0.3 }, bond: { x: -3.05, y: 0.8, z: -0.45 },
  },
  'JET A': {
    id: 'jet', name: 'Jet A truck', grade: 'JET A', gallons: 3000, hose: 18.3, cable: 18.3, gpm: 50,
    chassis: 7200, ballast: 7600, length: 8.9, width: 2.45, height: 2.8, wheelbase: 4.9, axle: 1.2, track: 1.88, wheelR: 0.5,
    maxForce: 150000, power: 300000, maxSpeed: 10.4, reverse: 5, response: 0.8, brakeForce: 100000, maxSteer: 40, /* Heavy, and what is in the tank moves about. */ pedals: { brake: 1.7, against: 0.25, most: 0.55, soft: 2, side: 2.4 }, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.5,
    reel: { x: -4.2, y: 1.1, z: 0.25 }, bond: { x: -4.36, y: 0.92, z: -0.55 },
  },
};
export const OTHER: Record<Grade, Grade> = { '100LL': 'JET A', 'JET A': '100LL' };
/** US gallons to pounds, the line figures: 6.0 for avgas and 6.7 for Jet A at 59 °F. */
export const LB_PER_GAL: Record<Grade, number> = { '100LL': 6, 'JET A': 6.7 };
