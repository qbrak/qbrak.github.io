/**
 * Real-world data. For a game, not for ramp use: always follow the aircraft's own placard and manual.
 * Units: metres, kilograms, newtons, degrees.
 * "Published" figures come from manufacturer/regulator documents or reference tables; "estimate" marks
 * values fitted by eye or by scaling. Tune estimates here; nothing else in the engine hard-codes them.
 */
export type Station = [aftOfNose: number, bottom: number, top: number, width: number];
export interface EngineSpec {
  /** Centre of the nacelle. z = 0 is a single engine in the nose; anything else is mirrored left and right. */
  x: number; y: number; z: number; r: number; length: number; prop?: number; blades?: number; pusher?: boolean; pylon?: 'wing' | 'body';
  /** A third engine in the tail: its intake on top of the fuselage, fed back through a duct to a nozzle at the tail end. x is the intake lip. */ centre?: { x: number; y: number; r: number; duct: number };
}
export interface AircraftSpec {
  id: string; name: string; group: 'Pistons' | 'Turboprops' | 'Jets' | 'Airliners';
  length: number; span: number; height: number;
  wheelbase: number; track: number;
  /** Nose tip to nose gear, or to the main gear on a taildragger. */ noseOverhang: number;
  /** Tailwheel aircraft: nose-up attitude on the ground, in degrees. The bar is a triangle fixed to both main legs. */ taildragger?: number;
  /** Empty operating mass, used when towing an empty aircraft. */ oew: number;
  mtow: number;
  /** Towing limit, each side of centre: nose gear angle, or angle at the hook for a triangle bar. */ maxTowAngle: number;
  /** Where the limit comes from. Anything without a source is a placeholder to replace with the placard value. */ limitSource?: string;
  /** Tube with a rounded nose and tapered tail, or explicit side-profile stations. */
  fuselage: { width: number; height: number; centreY: number; noseLen: number; tailLen: number; profile?: Station[] };
  /** x is measured forward from the main gear. */
  wing: { rootLeX: number; y: number; rootChord: number; tipChord: number; sweep: number; dihedral: number; winglet: number; strut?: boolean };
  canard?: { x: number; y: number; span: number; rootChord: number; tipChord: number };
  engines: EngineSpec;
  fin: { rootChord: number; tipChord: number; sweep: number; top?: number; /** Leading edge at the tip, metres aft of the nose, where the fin does not end flush with the tail. */ tipAt?: number; /** Two fins side by side: distance of each root from the centre line, degrees it leans out, height of the root and its leading edge in metres aft of the nose. */ pair?: { z: number; cant: number; base: number; rootAt: number } };
  stab: { span: number; rootChord: number; tipChord: number; sweep: number; y: number; /** Degrees. Negative droops towards the tips. */ dihedral?: number; /** Leading edge at the centre line, metres aft of the nose. */ rootAt?: number; /** The two halves are the whole tail: no fin. */ vee?: boolean };
  /** Wing root extension along the body, as a plain taper: leading edge in metres aft of the nose at the centre line and at `z`, both ending at `to`. */ strake?: { from: number; at: number; to: number; z: number; y: number };
  /** Fuel tanks slung under the wings (mirrored) or the body (z = 0). Centre of each. */ pods?: { name: string; x: number; y: number; z: number; r: number; length: number }[];
  gear: { mainR: number; noseR: number; mainAxles: number; axleGap: number; /** Two wheels side by side on each main leg. */ dual?: boolean };
  towbar: TowbarSpec;
}
export interface TowbarSpec {
  length: number; mass: number;
  /** Hole diameter of the two rings on the bar. */ eyeBore: number;
  /** Axial force that shears the pin. */ pinAxial: number;
  /** Turning moment at the bar head that shears the turning pin. */ pinTurn: number;
}
export interface TugSpec {
  id: string; name: string;
  /** Mass without ballast. */ chassis: number;
  /** Concrete cast into the body. It sits low and presses the tyres down, which is where the pull comes from. */ ballast: number;
  length: number; width: number; height: number;
  wheelbase: number; track: number; wheelR: number;
  /** Peak tractive effort at the wheels. */ maxForce: number;
  power: number; maxSpeed: number; brakeForce: number; maxSteer: number;
  /** Diameter of the pin that joins the rings. */ pintle: number; /** Hole diameter of the tug's own ring. */ ringBore: number;
  hitchHeight: number;
  /** Which of the two tugs this is. Burgundy when left out. */ style?: TugStyle;
  /** How quickly speed and pull build, as a share of the burgundy tug's. 1 when left out. */ response?: number;
}
/** Two tugs of the same shape, in every size. */
export type TugStyle = 'burgundy' | 'green';
export interface Surface { id: string; name: string; mu: number; rolling: number }

const LB = 0.45359237, G = 9.81;
/** Nose gear design tow load, 14 CFR 25.509(a)(3). Mass in kg, result in N. */
export function towLoad(rampMass: number): number {
  const w = rampMass / LB;
  const f = w < 30000 ? 0.3 * w : w <= 100000 ? (6 * w + 450000) / 70 : 0.15 * w;
  return f * LB * G;
}
/** 18,900 lbf is the published shear value for a Hall 737/A320 bar. Other bars keep the same share of the 25.509 load (estimate). */
const PIN_A320 = 18900 * LB * G;
const PIN_SHARE = PIN_A320 / towLoad(79000);
const bar = (mtow: number, length: number, mass: number, eyeBore = 0.064): TowbarSpec => {
  // Light-aircraft bars: no published rating found, so they break at the full 25.509 design load (estimate).
  const pinAxial = towLoad(mtow) * (mtow < 14000 ? 1 : PIN_SHARE);
  return { length, mass, eyeBore, pinAxial, pinTurn: pinAxial * 0.35 };
};

/** A lineman's list that names no sources of its own. The placard on the nose gear always wins. */
const LIST = 'towing turn limits list, brycedbell.wordpress.com, 2023', XLS = 'Citation XLS handling manual, control lock off';

export const AIRCRAFT: Record<string, AircraftSpec> = {
  ttx: {
    id: 'ttx', name: 'Cessna TTx', group: 'Pistons', length: 7.67, span: 11.0, height: 2.74, wheelbase: 2.2, track: 2.2,
    noseOverhang: 1.3, oew: 1168, mtow: 1633, maxTowAngle: 45,
    fuselage: { width: 1.25, height: 1.4, centreY: 1.4, noseLen: 1.8, tailLen: 3.8, profile: [[0, 1.2, 1.24, 0.04], [0.28, 0.98, 1.46, 0.42], [0.48, 0.8, 1.58, 0.95], [1.8, 0.72, 1.7, 1.2], [2.8, 0.7, 2.12, 1.25], [3.7, 0.75, 2.1, 1.22], [5.2, 0.98, 1.7, 0.7], [7, 1.2, 1.5, 0.25], [7.67, 1.3, 1.45, 0.06]] },
    wing: { rootLeX: 0.75, y: 0.85, rootChord: 1.55, tipChord: 0.85, sweep: 3, dihedral: 5, winglet: 0 },
    engines: { x: 2.7, y: 1.22, z: 0, r: 0.45, length: 1.2, prop: 1.96, blades: 3 },
    fin: { rootChord: 1.45, tipChord: 0.6, sweep: 32 }, stab: { span: 4.1, rootChord: 0.95, tipChord: 0.6, sweep: 8, y: 1.4 },
    gear: { mainR: 0.2, noseR: 0.17, mainAxles: 1, axleGap: 0 }, towbar: bar(1633, 2.7, 9, 0.064),
  },
  // V-tail. Length, span, height, weights and propeller: published V35B figures. Track and tail span: owner's manual three-view.
  // Wheelbase, V angle, tail chords and the side profile are estimates; the V angle fits the published tail span and height.
  v35: {
    id: 'v35', name: 'Beechcraft Bonanza V35B', group: 'Pistons', length: 8.05, span: 10.21, height: 2.31, wheelbase: 2.13, track: 2.92,
    noseOverhang: 1.31, oew: 957, mtow: 1542, maxTowAngle: 10, limitSource: LIST,
    fuselage: { width: 1.2, height: 1.4, centreY: 1.4, noseLen: 1.8, tailLen: 4, profile: [[0, 1.18, 1.22, 0.04], [0.28, 0.96, 1.44, 0.42], [0.46, 0.76, 1.6, 0.98], [1.7, 0.72, 1.7, 1.15], [2.45, 0.72, 2.13, 1.2], [3.5, 0.73, 2.16, 1.2], [4.4, 0.77, 2.08, 1.15], [5.8, 0.96, 1.74, 0.74], [7.1, 1.14, 1.52, 0.34], [8.05, 1.28, 1.42, 0.06]] },
    wing: { rootLeX: 0.75, y: 0.85, rootChord: 2.1, tipChord: 1.05, sweep: 5, dihedral: 6, winglet: 0 },
    engines: { x: 2.65, y: 1.2, z: 0, r: 0.45, length: 1.2, prop: 2.13, blades: 2 },
    fin: { rootChord: 0, tipChord: 0, sweep: 0 }, stab: { span: 3.1, rootChord: 1.35, tipChord: 0.72, sweep: 20, y: 1.3, dihedral: 33, rootAt: 6.4, vee: true },
    gear: { mainR: 0.24, noseR: 0.18, mainAxles: 1, axleGap: 0 }, towbar: bar(1542, 2.7, 9, 0.064),
  },
  g58: {
    id: 'g58', name: 'Beechcraft Baron G58', group: 'Pistons', length: 9.09, span: 11.53, height: 2.97, wheelbase: 2.72, track: 2.92,
    noseOverhang: 1.5, oew: 1780, mtow: 2495, maxTowAngle: 15, limitSource: LIST,
    fuselage: { width: 1.2, height: 1.45, centreY: 1.5, noseLen: 2.4, tailLen: 4, profile: [[0, 1.2, 1.24, 0.05], [0.3, 1, 1.45, 0.5], [1.2, 0.82, 1.7, 0.95], [2.4, 0.78, 1.85, 1.15], [3.3, 0.78, 2.26, 1.2], [5.1, 0.82, 2.24, 1.18], [6.8, 1.05, 1.82, 0.72], [8.4, 1.28, 1.6, 0.26], [9.09, 1.36, 1.5, 0.06]] },
    wing: { rootLeX: 0.95, y: 0.95, rootChord: 2.15, tipChord: 0.95, sweep: 6, dihedral: 6, winglet: 0 },
    engines: { x: 1.55, y: 1.25, z: 1.75, r: 0.38, length: 2.3, prop: 1.93, blades: 3 },
    fin: { rootChord: 1.9, tipChord: 0.75, sweep: 38 }, stab: { span: 4.85, rootChord: 1.25, tipChord: 0.75, sweep: 14, y: 1.52 },
    gear: { mainR: 0.25, noseR: 0.2, mainAxles: 1, axleGap: 0 }, towbar: bar(2495, 2.9, 11, 0.064),
  },
  pc12: {
    id: 'pc12', name: 'Pilatus PC-12', group: 'Turboprops', length: 14.4, span: 16.28, height: 4.26, wheelbase: 3.48, track: 4.53,
    noseOverhang: 1.75, oew: 3000, mtow: 4740, maxTowAngle: 70, limitSource: LIST,
    fuselage: { width: 1.65, height: 1.9, centreY: 1.95, noseLen: 3, tailLen: 6, profile: [[0, 1.66, 1.7, 0.05], [0.35, 1.44, 1.94, 0.5], [0.6, 1.2, 2.06, 0.8], [2.6, 1, 2.3, 1.35], [3.7, 0.95, 2.78, 1.62], [5, 0.95, 2.86, 1.65], [8.4, 0.98, 2.84, 1.62], [11.4, 1.6, 2.7, 0.9], [13.6, 2.15, 2.6, 0.3], [14.4, 2.3, 2.5, 0.08]] },
    wing: { rootLeX: 0.95, y: 1.2, rootChord: 2.1, tipChord: 1.0, sweep: 3, dihedral: 5, winglet: 0.55 },
    engines: { x: 4.4, y: 1.68, z: 0, r: 0.6, length: 2, prop: 2.67, blades: 5 },
    fin: { rootChord: 2.6, tipChord: 1.5, sweep: 33 }, stab: { span: 5.2, rootChord: 1.25, tipChord: 0.8, sweep: 8, y: 4.1 },
    gear: { mainR: 0.3, noseR: 0.23, mainAxles: 1, axleGap: 0 }, towbar: bar(4740, 3.2, 18, 0.064),
  },
  c208: {
    id: 'c208', name: 'Cessna 208B Caravan', group: 'Turboprops', length: 12.67, span: 15.87, height: 4.71, wheelbase: 4.05, track: 3.56,
    noseOverhang: 1.5, oew: 2400, mtow: 3995, maxTowAngle: 56,
    fuselage: { width: 1.65, height: 1.9, centreY: 1.95, noseLen: 3, tailLen: 5, profile: [[0, 1.75, 1.79, 0.05], [0.35, 1.5, 2.04, 0.5], [0.6, 1.2, 2.16, 0.85], [2.5, 1.02, 2.3, 1.35], [3.6, 0.95, 2.95, 1.62], [5, 0.95, 3, 1.65], [8.6, 0.98, 2.95, 1.6], [11.2, 1.75, 2.72, 0.75], [12.67, 2.15, 2.5, 0.1]] },
    wing: { rootLeX: 1.05, y: 2.95, rootChord: 1.98, tipChord: 1.22, sweep: 2, dihedral: 3, winglet: 0, strut: true },
    engines: { x: 4.6, y: 1.77, z: 0, r: 0.6, length: 2, prop: 2.69, blades: 3 },
    fin: { rootChord: 2.3, tipChord: 1.1, sweep: 36 }, stab: { span: 6.25, rootChord: 1.4, tipChord: 0.9, sweep: 6, y: 2.45 },
    gear: { mainR: 0.33, noseR: 0.28, mainAxles: 1, axleGap: 0 }, towbar: bar(3995, 3.2, 18, 0.064),
  },
  at8t: {
    id: 'at8t', name: 'Air Tractor AT-802A', group: 'Turboprops', length: 10.95, span: 18.06, height: 3.89, wheelbase: -7.1, track: 3.1,
    noseOverhang: 2.75, taildragger: 10.5, oew: 2951, mtow: 7257, maxTowAngle: 60,
    fuselage: { width: 1.3, height: 1.9, centreY: 2.1, noseLen: 2, tailLen: 5, profile: [[0, 1.93, 1.97, 0.05], [0.35, 1.7, 2.22, 0.5], [0.6, 1.45, 2.4, 0.85], [2.4, 1.25, 2.62, 1.15], [4, 1.22, 2.75, 1.25], [4.9, 1.24, 3.4, 1.2], [5.9, 1.32, 3.35, 1.1], [7.2, 1.55, 2.75, 0.8], [10.2, 2.05, 2.55, 0.28], [10.95, 2.2, 2.45, 0.08]] },
    wing: { rootLeX: 0.35, y: 1.35, rootChord: 2.1, tipChord: 2.0, sweep: 0.5, dihedral: 3.5, winglet: 0 },
    engines: { x: 1.4, y: 1.95, z: 0, r: 0.6, length: 2, prop: 2.92, blades: 5 },
    fin: { rootChord: 1.9, tipChord: 1.0, sweep: 22, top: 4.55 }, stab: { span: 6.1, rootChord: 1.4, tipChord: 1.1, sweep: 5, y: 2.4 },
    gear: { mainR: 0.47, noseR: 0.2, mainAxles: 1, axleGap: 0 }, towbar: bar(7257, 4.6, 60),
  },
  p180: {
    id: 'p180', name: 'Piaggio P.180 Avanti', group: 'Turboprops', length: 14.41, span: 14.03, height: 3.98, wheelbase: 5.79, track: 2.84,
    noseOverhang: 1.95, oew: 3400, mtow: 5239, maxTowAngle: 60, limitSource: LIST,
    fuselage: { width: 1.95, height: 1.85, centreY: 1.6, noseLen: 4, tailLen: 5.5, profile: [[0, 1.1, 1.14, 0.05], [0.4, 0.88, 1.38, 0.55], [1.6, 0.72, 1.75, 1.1], [3, 0.65, 2.35, 1.65], [5, 0.63, 2.5, 1.92], [8.6, 0.68, 2.5, 1.92], [11.2, 1.15, 2.38, 1.2], [13.4, 1.7, 2.2, 0.45], [14.41, 1.95, 2.1, 0.06]] },
    wing: { rootLeX: 0.1, y: 1.75, rootChord: 1.8, tipChord: 0.65, sweep: 2, dihedral: 1.5, winglet: 0 },
    canard: { x: 6.3, y: 0.95, span: 3.36, rootChord: 0.75, tipChord: 0.55 },
    engines: { x: -0.7, y: 1.95, z: 2.1, r: 0.4, length: 3.1, prop: 2.16, blades: 5, pusher: true },
    fin: { rootChord: 2.5, tipChord: 1.4, sweep: 38 }, stab: { span: 4.25, rootChord: 1.25, tipChord: 0.7, sweep: 28, y: 3.85 },
    gear: { mainR: 0.3, noseR: 0.22, mainAxles: 1, axleGap: 0 }, towbar: bar(5239, 3.4, 18, 0.064),
  },
  // Outside dimensions, wheelbase, track, tail span and 90 in propeller: flyradius.com (C90GTx, same airframe); 50 ft 3 in span
  // without winglets and weights for the C90GTi: Wikipedia. Fuselage profile, nacelles and tow limit are estimates.
  c90: {
    id: 'c90', name: 'Beechcraft King Air C90GTi', group: 'Turboprops', length: 10.82, span: 15.32, height: 4.34, wheelbase: 3.73, track: 3.89,
    noseOverhang: 1.85, oew: 3150, mtow: 4580, maxTowAngle: 30, limitSource: LIST,
    fuselage: { width: 1.45, height: 1.6, centreY: 1.75, noseLen: 2.6, tailLen: 4.4, profile: [[0, 1.42, 1.47, 0.05], [0.3, 1.2, 1.7, 0.5], [1.3, 1.0, 1.98, 0.98], [2.35, 0.95, 2.14, 1.3], [3.15, 0.93, 2.62, 1.44], [4, 0.93, 2.68, 1.46], [6.3, 0.97, 2.64, 1.42], [8.3, 1.35, 2.3, 0.8], [10.1, 1.72, 2.05, 0.28], [10.82, 1.85, 1.98, 0.06]] },
    wing: { rootLeX: 1.3, y: 1.2, rootChord: 2.35, tipChord: 1.07, sweep: 4, dihedral: 7, winglet: 0 },
    engines: { x: 1.05, y: 1.52, z: 1.95, r: 0.42, length: 3.5, prop: 2.29, blades: 4 },
    fin: { rootChord: 2.3, tipChord: 0.95, sweep: 38 }, stab: { span: 5.26, rootChord: 1.45, tipChord: 0.8, sweep: 14, y: 1.95 },
    gear: { mainR: 0.33, noseR: 0.24, mainAxles: 1, axleGap: 0 }, towbar: bar(4580, 3.2, 16, 0.064),
  },
  // Span, length, height, weights: King Air 350i product card. 18 ft 5 in tail span and 105 in propeller: 350i specification and
  // description, 2015. 17 ft 2 in track: King Air 350 study guide. Wheelbase, fuselage profile, nacelles and tow limit are estimates.
  b350: {
    id: 'b350', name: 'Beechcraft King Air 350', group: 'Turboprops', length: 14.22, span: 17.65, height: 4.37, wheelbase: 4.95, track: 5.23,
    noseOverhang: 2.05, oew: 4310, mtow: 6804, maxTowAngle: 30, limitSource: LIST,
    fuselage: { width: 1.5, height: 1.65, centreY: 1.85, noseLen: 3, tailLen: 5, profile: [[0, 1.5, 1.55, 0.05], [0.3, 1.28, 1.8, 0.5], [1.6, 1.06, 2.1, 1.05], [2.9, 1.0, 2.26, 1.36], [3.75, 0.98, 2.74, 1.48], [4.7, 0.98, 2.8, 1.5], [9.2, 1.02, 2.77, 1.46], [11.4, 1.5, 2.5, 0.85], [13.4, 2.0, 2.35, 0.3], [14.22, 2.15, 2.28, 0.06]] },
    wing: { rootLeX: 1.55, y: 1.25, rootChord: 2.5, tipChord: 1.0, sweep: 4, dihedral: 6, winglet: 0.6 },
    engines: { x: 1.2, y: 1.72, z: 2.6, r: 0.46, length: 4.1, prop: 2.67, blades: 4 },
    fin: { rootChord: 2.7, tipChord: 1.7, sweep: 36 }, stab: { span: 5.61, rootChord: 1.35, tipChord: 0.85, sweep: 17, y: 4.25 },
    gear: { mainR: 0.29, noseR: 0.27, mainAxles: 1, axleGap: 0, dual: true }, towbar: bar(6804, 3.3, 20, 0.064),
  },
  c560: {
    id: 'c560', name: 'Cessna Citation 560', group: 'Jets', length: 14.9, span: 15.9, height: 4.57, wheelbase: 6.1, track: 5.3,
    noseOverhang: 2.2, oew: 4502, mtow: 7212, maxTowAngle: 90, limitSource: `${XLS}, and ${LIST}`,
    fuselage: { width: 1.62, height: 1.65, centreY: 1.65, noseLen: 3.2, tailLen: 5, profile: [[0, 1.2, 1.38, 0.17], [0.35, 1.03, 1.62, 0.64], [1.3, 0.9, 1.87, 1.1], [2.35, 0.86, 2.06, 1.36], [3.2, 0.84, 2.42, 1.53], [4, 0.83, 2.5, 1.62], [8.9, 0.85, 2.48, 1.62], [11.2, 1.1, 2.42, 1.2], [13.4, 1.62, 2.26, 0.6], [14.9, 1.96, 2.1, 0.12]] },
    wing: { rootLeX: 1.6, y: 1.05, rootChord: 2.75, tipChord: 1.05, sweep: 4, dihedral: 4, winglet: 0 },
    engines: { x: -2.6, y: 2.15, z: 1.3, r: 0.45, length: 2.5, pylon: 'body' },
    fin: { rootChord: 2.9, tipChord: 1.15, sweep: 38 }, stab: { span: 6.55, rootChord: 1.5, tipChord: 0.75, sweep: 8, y: 2.75 },
    gear: { mainR: 0.28, noseR: 0.23, mainAxles: 1, axleGap: 0, dual: false }, towbar: bar(7212, 3.3, 32, 0.064),
  },
  // Span, length, height, tail span, wheelbase, track, tyres and weights: Jane's, Cessna 560 Citation Encore (janes.migavia.com). The
  // track is 3.7 ft less than on the older 560s, because the Encore has trailing-link main gear. Side profile, nose overhang, wing and tail
  // chords and engine position are estimates, the chords fitted to the published areas. No towing limit for the Encore itself was found.
  c56e: {
    id: 'c56e', name: 'Cessna Citation Encore', group: 'Jets', length: 14.9, span: 16.48, height: 4.63, wheelbase: 6.13, track: 4.05,
    noseOverhang: 2, oew: 4590, mtow: 7543, maxTowAngle: 90, limitSource: `Citations in ${LIST}`,
    fuselage: { width: 1.63, height: 1.65, centreY: 1.43, noseLen: 3.2, tailLen: 5.5, profile: [[0, 0.96, 1, 0.04], [0.02, 0.895, 1.065, 0.18], [0.09, 0.81, 1.155, 0.37], [0.25, 0.75, 1.23, 0.54], [0.6, 0.67, 1.36, 0.84], [1.1, 0.62, 1.49, 1.1], [1.8, 0.6, 1.61, 1.33], [2.4, 0.6, 1.7, 1.47], [2.75, 0.6, 1.93, 1.53], [3.15, 0.6, 2.15, 1.58], [3.6, 0.6, 2.24, 1.62], [4.4, 0.6, 2.25, 1.63], [9.2, 0.62, 2.25, 1.63], [11, 0.92, 2.25, 1.32], [12.7, 1.38, 2.22, 0.86], [14, 1.8, 2.17, 0.42], [14.9, 2.02, 2.12, 0.08]] },
    wing: { rootLeX: 2, y: 0.85, rootChord: 2.55, tipChord: 1.08, sweep: 5, dihedral: 4, winglet: 0 },
    engines: { x: -2.15, y: 1.86, z: 1.34, r: 0.44, length: 2.5, pylon: 'body' },
    fin: { rootChord: 2.65, tipChord: 1.2, sweep: 33 }, stab: { span: 6.55, rootChord: 1.6, tipChord: 0.8, sweep: 11, y: 2.42, dihedral: 9, rootAt: 12.55 },
    gear: { mainR: 0.279, noseR: 0.229, mainAxles: 1, axleGap: 0, dual: false }, towbar: bar(7543, 3.3, 32, 0.064),
  },
  c750: {
    id: 'c750', name: 'Cessna Citation X', group: 'Jets', length: 22.04, span: 19.39, height: 5.85, wheelbase: 8.9, track: 3.25,
    noseOverhang: 2.9, oew: 9798, mtow: 16375, maxTowAngle: 90, limitSource: `${XLS}, and ${LIST}`,
    fuselage: { width: 1.85, height: 1.95, centreY: 1.95, noseLen: 4, tailLen: 7.5, profile: [[0, 1.42, 1.6, 0.18], [0.4, 1.2, 1.92, 0.74], [1.6, 1.04, 2.24, 1.27], [2.9, 1, 2.46, 1.6], [3.9, 0.98, 2.84, 1.78], [4.9, 0.98, 2.92, 1.85], [14.5, 0.98, 2.92, 1.85], [17.5, 1.35, 2.85, 1.35], [20.3, 2, 2.65, 0.65], [22.04, 2.35, 2.5, 0.12]] },
    wing: { rootLeX: 3.1, y: 1.15, rootChord: 5.6, tipChord: 1.05, sweep: 40, dihedral: 3, winglet: 0 },
    engines: { x: -4.2, y: 2.65, z: 1.75, r: 0.65, length: 4.1, pylon: 'body' },
    fin: { rootChord: 4.4, tipChord: 2.4, sweep: 48 }, stab: { span: 7.95, rootChord: 2.1, tipChord: 0.9, sweep: 40, y: 5.7 },
    gear: { mainR: 0.33, noseR: 0.24, mainAxles: 1, axleGap: 0 }, towbar: bar(16375, 3.4, 50),
  },
  // Tyres and weights: EASA type certificate data sheet and published 900B figures. Shape, wheelbase and every position are
  // measured off the dimensioned four-view drawing of the 900DX at getoutlines.com. The wing's kinked leading edge is drawn straight.
  f900: {
    id: 'f900', name: 'Dassault Falcon 900', group: 'Jets', length: 20.21, span: 19.33, height: 7.55, wheelbase: 7.9, track: 4.45,
    noseOverhang: 3.45, oew: 10255, mtow: 20640, maxTowAngle: 90, limitSource: LIST,
    fuselage: { width: 2.5, height: 2.52, centreY: 2.45, noseLen: 4.8, tailLen: 7, profile: [[0, 1.6, 1.8, 0.2], [0.4, 1.38, 2.06, 0.68], [1.1, 1.27, 2.4, 1.25], [2, 1.2, 2.66, 1.86], [2.65, 1.18, 3.18, 2.18], [3.3, 1.17, 3.52, 2.4], [4.3, 1.16, 3.69, 2.5], [5, 1.16, 3.72, 2.5], [13, 1.18, 3.72, 2.5], [14.7, 1.5, 3.7, 2.36], [16.6, 2.04, 3.64, 1.76], [18.4, 2.46, 3.42, 1.02], [19.2, 2.58, 3.3, 0.72]] },
    wing: { rootLeX: 3.7, y: 1.3, rootChord: 3.75, tipChord: 1.25, sweep: 29, dihedral: 1, winglet: 0 },
    engines: { x: -2.95, y: 2.97, z: 1.87, r: 0.57, length: 3.15, pylon: 'body', centre: { x: -1.25, y: 4.27, r: 0.49, duct: 5.7 } },
    fin: { rootChord: 3.9, tipChord: 1.25, sweep: 41, tipAt: 18.05 }, stab: { span: 7.72, rootChord: 2.35, tipChord: 1.2, sweep: 36, y: 4.87, dihedral: -6.4, rootAt: 16.25 },
    gear: { mainR: 0.368, noseR: 0.222, mainAxles: 1, axleGap: 0 }, towbar: bar(20640, 4.4, 66),
  },
  // Two-seat Navy Hornet. Length, span, height, track, wheelbase, tail span and weights: fas.org (F/A-18C/D). Body, wing and fin
  // outlines are measured off a three-view drawing at getoutlines.com, which matches the published spans to 2%. Where the wheels
  // sit under the body, their size and the tanks are estimates. The steering turns 75 degrees each way in its high mode, but no
  // towing limit was found, so 75 is an estimate too. The Navy's adjustable towbar comes in four lengths; 6.1 m is an estimate.
  f18: {
    id: 'f18', name: 'F/A-18D Hornet', group: 'Jets', length: 17.07, span: 11.43, height: 4.66, wheelbase: 5.42, track: 3.11,
    noseOverhang: 5.6, oew: 10810, mtow: 25401, maxTowAngle: 75,
    fuselage: { width: 2.3, height: 1.75, centreY: 2.05, noseLen: 3.6, tailLen: 5, profile: [[0, 1.96, 2.02, 0.04], [0.4, 1.8, 2.2, 0.38], [1.8, 1.62, 2.6, 0.86], [3.6, 1.56, 2.9, 1.04], [4.6, 1.55, 3.38, 1.1], [6, 1.53, 3.62, 1.18], [7.9, 1.48, 3.25, 1.5], [9.2, 1.32, 3.1, 2.5], [11.8, 1.22, 2.82, 2.35], [14.2, 1.22, 2.5, 2.1], [15.6, 1.45, 2.3, 1.75], [16.78, 1.58, 2.18, 1.5]] },
    wing: { rootLeX: 2.87, y: 2.15, rootChord: 4.65, tipChord: 1.75, sweep: 25.3, dihedral: -3, winglet: 0 },
    strake: { from: 3.5, at: 6.4, to: 11.5, z: 1.32, y: 2.35 },
    pods: [{ name: 'wing tank', x: 0.3, y: 1.33, z: 2.24, r: 0.37, length: 4.6 }, { name: 'belly tank', x: 2.0, y: 0.94, z: 0, r: 0.37, length: 4.6 }],
    engines: { x: -4.5, y: 1.88, z: 0.46, r: 0.37, length: 2.5 },
    fin: { rootChord: 2.95, tipChord: 1.1, sweep: 42, tipAt: 13.85, pair: { z: 1.0, cant: 20, base: 2.4, rootAt: 11.75 } }, stab: { span: 6.58, rootChord: 3.2, tipChord: 0.95, sweep: 46, y: 1.95, dihedral: -2, rootAt: 12.7 },
    gear: { mainR: 0.38, noseR: 0.28, mainAxles: 1, axleGap: 0, dual: false }, towbar: bar(25401, 6.1, 60),
  },
  glex: {
    id: 'glex', name: 'Bombardier Global Express', group: 'Jets', length: 30.3, span: 28.65, height: 7.57, wheelbase: 12.75, track: 4.06,
    noseOverhang: 2.6, oew: 22600, mtow: 44452, maxTowAngle: 70, limitSource: 'Global 6000/XRS handling manual, torque links connected',
    fuselage: { width: 2.69, height: 2.69, centreY: 2.55, noseLen: 4.8, tailLen: 10, profile: [[0, 1.75, 2, 0.25], [0.45, 1.5, 2.4, 1], [1.6, 1.28, 2.85, 1.85], [2.7, 1.22, 3.15, 2.3], [3.9, 1.2, 3.75, 2.6], [5, 1.2, 3.9, 2.69], [20.3, 1.2, 3.9, 2.69], [24.5, 1.75, 3.85, 2], [28.2, 2.7, 3.6, 0.9], [30.3, 3.15, 3.35, 0.15]] },
    wing: { rootLeX: 4.0, y: 1.5, rootChord: 7.2, tipChord: 1.3, sweep: 36, dihedral: 3, winglet: 1.5 },
    engines: { x: -5.6, y: 3.3, z: 2.35, r: 0.82, length: 4.6, pylon: 'body' },
    fin: { rootChord: 5, tipChord: 3, sweep: 43 }, stab: { span: 9.7, rootChord: 2.6, tipChord: 1.2, sweep: 34, y: 7.4 },
    gear: { mainR: 0.48, noseR: 0.27, mainAxles: 1, axleGap: 0 }, towbar: bar(44452, 4.0, 80),
  },
  q400: {
    id: 'q400', name: 'Dash 8 Q400', group: 'Airliners', length: 32.83, span: 28.42, height: 8.34, wheelbase: 13.94, track: 8.8,
    noseOverhang: 2.0, oew: 17819, mtow: 29347, maxTowAngle: 70, limitSource: 'Q400 planning manual, steering limit',
    fuselage: { width: 2.69, height: 2.69, centreY: 2.4, noseLen: 4.2, tailLen: 10 },
    wing: { rootLeX: 1.9, y: 3.75, rootChord: 3.0, tipChord: 1.5, sweep: 4, dihedral: 1.5, winglet: 0 },
    engines: { x: 1.6, y: 3.15, z: 4.4, r: 0.6, length: 6.2, prop: 4.11, blades: 6 },
    fin: { rootChord: 5, tipChord: 3, sweep: 32 }, stab: { span: 9.27, rootChord: 2.3, tipChord: 1.4, sweep: 8, y: 8.15 },
    gear: { mainR: 0.5, noseR: 0.28, mainAxles: 1, axleGap: 0 }, towbar: bar(29347, 3.96, 86),
  },
  atr72: {
    id: 'atr72', name: 'ATR 72-600', group: 'Airliners', length: 27.17, span: 27.05, height: 7.65, wheelbase: 10.77, track: 4.1,
    noseOverhang: 1.75, oew: 13500, mtow: 22800, maxTowAngle: 60,
    fuselage: { width: 2.87, height: 2.77, centreY: 2.05, noseLen: 3.6, tailLen: 8.6 },
    wing: { rootLeX: 1.75, y: 3.5, rootChord: 2.57, tipChord: 1.59, sweep: 2.5, dihedral: 0.6, winglet: 0 },
    engines: { x: 1.9, y: 3.15, z: 4.05, r: 0.58, length: 4.6, prop: 3.93, blades: 6 },
    fin: { rootChord: 4.2, tipChord: 2.2, sweep: 30 },
    stab: { span: 7.31, rootChord: 1.95, tipChord: 1.2, sweep: 8, y: 7.4 },
    gear: { mainR: 0.43, noseR: 0.23, mainAxles: 1, axleGap: 0 },
    towbar: bar(22800, 3.6, 70),
  },
  b738: {
    id: 'b738', name: 'Boeing 737-800', group: 'Airliners', length: 39.47, span: 35.79, height: 12.55, wheelbase: 15.6, track: 5.72,
    noseOverhang: 4.0, oew: 41415, mtow: 79010, maxTowAngle: 78,
    fuselage: { width: 3.76, height: 4.01, centreY: 3.3, noseLen: 5.2, tailLen: 12.5 },
    wing: { rootLeX: 5.7, y: 2.35, rootChord: 7.3, tipChord: 1.5, sweep: 27, dihedral: 6, winglet: 2.4 },
    engines: { x: 5.3, y: 1.55, z: 4.83, r: 1.04, length: 4.3 },
    fin: { rootChord: 6.0, tipChord: 1.9, sweep: 38 },
    stab: { span: 14.35, rootChord: 4.0, tipChord: 1.2, sweep: 33, y: 4.4 },
    gear: { mainR: 0.565, noseR: 0.34, mainAxles: 1, axleGap: 0 },
    towbar: bar(79010, 4.58, 94),
  },
  a20n: {
    id: 'a20n', name: 'Airbus A320neo', group: 'Airliners', length: 37.57, span: 35.8, height: 11.76, wheelbase: 12.64, track: 7.59,
    noseOverhang: 5.07, oew: 44300, mtow: 79000, maxTowAngle: 95, limitSource: 'A320 towing procedures',
    fuselage: { width: 3.95, height: 4.14, centreY: 3.75, noseLen: 5.0, tailLen: 12.5 },
    wing: { rootLeX: 5.9, y: 2.85, rootChord: 6.9, tipChord: 1.5, sweep: 27, dihedral: 5.1, winglet: 2.4 },
    engines: { x: 5.2, y: 1.85, z: 5.75, r: 1.2, length: 4.4 },
    fin: { rootChord: 5.9, tipChord: 1.9, sweep: 38 },
    stab: { span: 12.45, rootChord: 3.9, tipChord: 1.3, sweep: 31, y: 4.8 },
    gear: { mainR: 0.585, noseR: 0.38, mainAxles: 1, axleGap: 0 },
    towbar: bar(79000, 4.58, 94),
  },
  b77w: {
    id: 'b77w', name: 'Boeing 777-300ER', group: 'Airliners', length: 73.86, span: 64.8, height: 18.5, wheelbase: 31.22, track: 10.97,
    noseOverhang: 5.89, oew: 167829, mtow: 351533, maxTowAngle: 70,
    fuselage: { width: 6.2, height: 6.2, centreY: 5.5, noseLen: 8.2, tailLen: 20 },
    wing: { rootLeX: 12.5, y: 4.0, rootChord: 13.8, tipChord: 1.4, sweep: 34, dihedral: 6, winglet: 0 },
    engines: { x: 10.8, y: 2.85, z: 9.6, r: 1.95, length: 7.3 },
    fin: { rootChord: 9.6, tipChord: 3.3, sweep: 43 },
    stab: { span: 21.5, rootChord: 7.2, tipChord: 2.3, sweep: 36, y: 6.9 },
    gear: { mainR: 0.67, noseR: 0.55, mainAxles: 3, axleGap: 1.46 },
    towbar: bar(351533, 5.6, 420),
  },
};

export const TUGS: Record<string, TugSpec> = {
  /** Open-top four-wheel-drive tractor with concrete in the body, front-wheel steering. Pull is the 5,000 lbf published for this class (Textron MA50); size and mass are estimates. */
  open5: {
    id: 'open5', name: 'Open 4WD tug, 5 t', chassis: 2600, ballast: 2400, length: 3.0, width: 1.55, height: 1.25, wheelbase: 1.95, track: 1.25, wheelR: 0.33,
    maxForce: 22240, power: 45000, maxSpeed: 6.7, brakeForce: 26000, maxSteer: 43.6, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.45,
  },
  /** Middle size for large business jets and regional turboprops (estimate). */
  open8: {
    id: 'open8', name: 'Open 4WD tug, 8 t', chassis: 4200, ballast: 3800, length: 3.6, width: 1.8, height: 1.35, wheelbase: 2.35, track: 1.46, wheelR: 0.37,
    maxForce: 62000, power: 70000, maxSpeed: 6.7, brakeForce: 52000, maxSteer: 43.8, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.52,
  },
  /** The same idea for narrowbody airliners; 120 kN matches the published TLD TMX-150 drawbar pull. */
  open15: {
    id: 'open15', name: 'Open 4WD tug, 15 t', chassis: 8000, ballast: 7000, length: 4.8, width: 2.2, height: 1.45, wheelbase: 3.05, track: 1.8, wheelR: 0.45,
    maxForce: 120000, power: 95000, maxSpeed: 6.5, brakeForce: 110000, maxSteer: 43.9, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.62,
  },
  /** 45 t, 7.18 x 2.98 x 1.65 m and 330 kN published. */
  tmx450: {
    id: 'tmx450', name: 'TLD TMX-450', chassis: 37000, ballast: 8000, length: 7.18, width: 2.98, height: 1.65, wheelbase: 4.4, track: 2.35, wheelR: 0.55,
    maxForce: 330000, power: 190000, maxSpeed: 6.5, brakeForce: 320000, maxSteer: 42.2, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.72,
  },
};
/** The green tug against the burgundy one, after how the real pair drove: a bit more power, and a bit jerkier as it comes on. The sizes of the steps are game choices. */
export const GREEN = { pull: 1.15, response: 1.6 };
/** A tug of this size in the chosen style. */
export function styledTug(s: TugSpec, style: TugStyle = 'burgundy'): TugSpec {
  return style === 'burgundy' ? s : { ...s, style, response: GREEN.response, maxForce: s.maxForce * GREEN.pull, power: s.power * GREEN.pull };
}
export const tugFor = (a: AircraftSpec): TugSpec => (a.mtow > 150000 ? TUGS.tmx450 : a.mtow > 50000 ? TUGS.open15 : a.mtow > 17000 ? TUGS.open8 : TUGS.open5);

/** Friction and rolling coefficients (estimates in the usual textbook ranges). */
export const SURFACES: Record<string, Surface> = {
  dry: { id: 'dry', name: 'Dry', mu: 0.8, rolling: 0.012 },
  wet: { id: 'wet', name: 'Wet', mu: 0.5, rolling: 0.013 },
  ice: { id: 'ice', name: 'Icy', mu: 0.12, rolling: 0.011 },
};
