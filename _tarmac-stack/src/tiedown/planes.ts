import { AIRCRAFT, towLoad, type AircraftSpec, type TowbarSpec } from '../engine/index.ts';

/**
 * Two everyday light singles for the tie-down row. Importing this file adds them to AIRCRAFT.
 * Skyhawk: span, wheelbase and empty weight from the 172S handbook. Its other sizes, and all of the Archer's, are the commonly
 * quoted figures and were not checked against a handbook. Both 30 degree tow limits are the usual figure for the type;
 * the placard always wins. Shapes, tail positions and nacelles are estimates.
 */
const bar = (mtow: number, length: number, mass: number): TowbarSpec => { const pinAxial = towLoad(mtow); return { length, mass, eyeBore: 0.064, pinAxial, pinTurn: pinAxial * 0.35 }; };
export const LIGHT_SINGLES: Record<string, AircraftSpec> = {
  c172: {
    id: 'c172', name: 'Cessna 172 Skyhawk', group: 'Pistons', length: 8.28, span: 11.0, height: 2.72, wheelbase: 1.65, track: 2.55,
    noseOverhang: 1.2, oew: 754, mtow: 1157, maxTowAngle: 30,
    fuselage: { width: 1.08, height: 1.35, centreY: 1.35, noseLen: 1.7, tailLen: 4.3, profile: [[0, 1.16, 1.2, 0.04], [0.25, 0.92, 1.4, 0.45], [0.45, 0.78, 1.5, 0.88], [1.5, 0.66, 1.6, 1.04], [2.2, 0.62, 2.14, 1.08], [3.3, 0.62, 2.2, 1.08], [4.5, 0.74, 1.98, 0.96], [5.9, 0.98, 1.66, 0.6], [7.4, 1.16, 1.5, 0.26], [8.28, 1.28, 1.42, 0.06]] },
    wing: { rootLeX: 0.85, y: 2.14, rootChord: 1.63, tipChord: 1.13, sweep: 1, dihedral: 1.7, winglet: 0, strut: true },
    engines: { x: 2.55, y: 1.18, z: 0, r: 0.4, length: 1.1, prop: 1.93, blades: 2 },
    fin: { rootChord: 1.55, tipChord: 0.65, sweep: 36 }, stab: { span: 3.45, rootChord: 1.2, tipChord: 0.75, sweep: 7, y: 1.35 },
    gear: { mainR: 0.21, noseR: 0.18, mainAxles: 1, axleGap: 0 }, towbar: bar(1157, 2.5, 8),
  },
  p28a: {
    id: 'p28a', name: 'Piper Archer', group: 'Pistons', length: 7.32, span: 10.82, height: 2.23, wheelbase: 1.98, track: 3.05,
    noseOverhang: 1.05, oew: 765, mtow: 1157, maxTowAngle: 30,
    fuselage: { width: 1.12, height: 1.3, centreY: 1.25, noseLen: 1.7, tailLen: 3.6, profile: [[0, 1.08, 1.12, 0.04], [0.25, 0.86, 1.3, 0.45], [0.45, 0.7, 1.4, 0.9], [1.6, 0.64, 1.5, 1.08], [2.4, 0.64, 1.96, 1.12], [3.3, 0.65, 1.98, 1.12], [4.3, 0.72, 1.76, 0.95], [5.5, 0.88, 1.46, 0.58], [6.6, 1.04, 1.32, 0.28], [7.32, 1.14, 1.26, 0.06]] },
    wing: { rootLeX: 0.95, y: 0.76, rootChord: 1.7, tipChord: 1.07, sweep: 2, dihedral: 7, winglet: 0 },
    engines: { x: 2.55, y: 1.08, z: 0, r: 0.4, length: 1.1, prop: 1.93, blades: 2 },
    fin: { rootChord: 1.3, tipChord: 0.6, sweep: 32 }, stab: { span: 3.92, rootChord: 0.8, tipChord: 0.8, sweep: 0, y: 1.2 },
    gear: { mainR: 0.21, noseR: 0.18, mainAxles: 1, axleGap: 0 }, towbar: bar(1157, 2.5, 8),
  },
};
Object.assign(AIRCRAFT, LIGHT_SINGLES);
