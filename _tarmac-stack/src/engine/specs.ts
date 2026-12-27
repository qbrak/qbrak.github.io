/**
 * Real-world data. For a game, not for ramp use: always follow the aircraft's own placard and manual.
 * Units: metres, kilograms, newtons, degrees.
 * "Published" figures come from manufacturer/regulator documents or reference tables; "estimate" marks
 * values fitted by eye or by scaling. Tune estimates here; nothing else in the engine hard-codes them.
 */
/** `widest` is the height of the widest point (default halfway up). `square` is 2 for an ellipse and about 3 for a boxy cabin. `crown` is the same for the part above the widest point alone: 1.4 is a ridged roof, as where flat windshield panes meet at a centre post. */
export type Station = [aftOfNose: number, bottom: number, top: number, width: number, widest?: number, square?: number, crown?: number];
export interface EngineSpec {
  /** Centre of the nacelle. z = 0 is a single engine in the nose; anything else is mirrored left and right. */
  x: number; y: number; z: number; r: number; length: number; prop?: number; blades?: number; /** Towed with the propeller strapped still: degrees of its first blade from straight up. */ held?: number; /** Single in the nose: blades, metres aft of the spinner tip (default 0.3). */ propAt?: number; pusher?: boolean; pylon?: 'wing' | 'body';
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
  wing: { rootLeX: number; y: number; rootChord: number; tipChord: number; sweep: number; dihedral: number; winglet: number; /** How far a winglet leans out, in metres. */ wingletOut?: number; strut?: boolean; /** A break in the planform: distance out from the centre line, leading edge forward of the main gear, and chord there. */ kink?: { z: number; leX: number; chord: number }; /** Raked tip: the same, where the tip's extra sweep starts. */ rake?: { z: number; leX: number; chord: number } };
  canard?: { x: number; y: number; span: number; rootChord: number; tipChord: number };
  engines: EngineSpec;
  fin: { rootChord: number; tipChord: number; sweep: number; top?: number; /** Leading edge at the tip, metres aft of the nose, where the fin does not end flush with the tail. */ tipAt?: number; /** Two fins side by side: distance of each root from the centre line, degrees it leans out, height of the root and its leading edge in metres aft of the nose. */ pair?: { z: number; cant: number; base: number; rootAt: number } };
  stab: { span: number; rootChord: number; tipChord: number; sweep: number; y: number; /** Degrees. Negative droops towards the tips. */ dihedral?: number; /** Leading edge at the centre line, metres aft of the nose. */ rootAt?: number; /** The two halves are the whole tail: no fin. */ vee?: boolean };
  /** Wing root extension along the body, as a plain taper: leading edge in metres aft of the nose at the centre line and at `z`, both ending at `to`. */ strake?: { from: number; at: number; to: number; z: number; y: number };
  /** Fuel tanks slung under the wings (mirrored) or the body (z = 0), or the fairing at the top of a T-tail. Centre of each. */ pods?: { name: string; x: number; y: number; z: number; r: number; length: number }[];
  gear: { mainR: number; noseR: number; mainAxles: number; axleGap: number; /** Two wheels side by side on each main leg. */ dual?: boolean };
  towbar: TowbarSpec;
  /** A trailer on a drawbar instead of an aircraft. The front axle turns with the bar, as a nose gear does. Its solid parts, in its own frame. */ cart?: { name: string; from: [number, number, number]; to: [number, number, number] }[];
  /** Share of the weight on the front wheels, where it is not that of the aircraft group. */ noseShare?: number;
}
export interface TowbarSpec {
  length: number; mass: number;
  /** Hole diameter of the two rings on the bar. */ eyeBore: number;
  /** Axial force that shears the pin. */ pinAxial: number;
  /** Turning moment at the bar head that shears the turning pin. */ pinTurn: number;
}
/** How a driver's boots work the pedals of a machine, as shares of full travel a second where not said otherwise. */
export interface Pedals {
  /** Pressing on, and lifting off. */ press: number; lift: number; /** The brake coming on. */ brake: number;
  /** With the lever pulled against the way it rolls faster than `rolls`, m/s, it brakes itself this hard, 0 to 1. */ against: number; rolls: number;
  /** Gathering speed at full pedal, m/s², the same in every gear. Left out, the gear decides. */ pickUp?: number;
  /** Most of the brake that a boot puts on, 0 to 1, and the speed, m/s, below which it eases off again so that the machine comes to rest without a jolt. Left out, all of it to the end. */ most?: number; soft?: number;
  /** How hard the driver lets it go round a bend, m/s²: the faster it goes, the less the wheel is turned. Left out, it is turned as far as asked. */ side?: number;
}
export interface TugSpec {
  id: string; name: string;
  /** Mass without ballast. */ chassis: number;
  /** Concrete cast into the body. It sits low and presses the tyres down, which is where the pull comes from. */ ballast: number;
  length: number; width: number; height: number;
  wheelbase: number; track: number; wheelR: number; /** How far the middle between the axles lies ahead of the middle of the body. 0 when left out. */ axle?: number;
  /** Peak tractive effort at the wheels. */ maxForce: number;
  power: number; maxSpeed: number; /** Top speed backing up, for a machine geared lower that way. The same as forward when left out. */ reverse?: number; brakeForce: number; maxSteer: number;
  /** Diameter of the pin that joins the rings. */ pintle: number; /** Hole diameter of the tug's own ring. */ ringBore: number;
  hitchHeight: number;
  /** Which of the three tugs this is. Burgundy when left out. */ style?: TugStyle;
  /** How quickly speed and pull build, as a share of the burgundy tug's. 1 when left out. */ response?: number;
  /** How its driver works the pedals. The tugs' way (`PEDALS` in vehicles.ts) for all that is left out. */ pedals?: Partial<Pedals>;
  /** Set for a machine that bends in the middle to steer, as a wheel loader does: metres from the middle to the pivot. The front axle and all ahead of it swing round it. */ hinge?: number;
  /** Its wheels lock and spin on snow and ice, and it can slide. The tow tugs do. */ slides?: boolean;
}
/** Three tugs of the same shape, in every size. */
export type TugStyle = 'burgundy' | 'green' | 'white';
export interface Surface { id: string; name: string; mu: number; rolling: number; /** Share of the grip left once a tyre slips; all of it when left out. */ slide?: number; /** Set when the surface differs from place to place, as under snow. Returns the one at a point. */ at?: (x: number, z: number) => Surface }

const LB = 0.45359237, G = 9.81;
/** Nose gear design tow load, 14 CFR 25.509(a)(3). Mass in kg, result in N. */
export function towLoad(rampMass: number): number {
  const w = rampMass / LB;
  const f = w < 30000 ? 0.3 * w : w <= 100000 ? (6 * w + 450000) / 70 : 0.15 * w;
  return f * LB * G;
}
/** So small that nobody walks at its wingtips. */
export const light = (s: AircraftSpec) => s.group === 'Pistons';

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
  // Length, span, height: Cessna TTx brochure and EASA type certificate data (LC41/LC42). Wheelbase 80.2 in and track 88 in: pilotfriend.com,
  // Columbia 400 (same airframe). Side profile, windows, fin and nose overhang: worked out from a photo of a Columbia 400 with a camera fitted
  // to those dimensions, good to about 5 to 10 cm. Body widths, chords and tailplane are estimates from the cabin width and wing area.
  ttx: {
    id: 'ttx', name: 'Cessna TTx', group: 'Pistons', length: 7.67, span: 10.92, height: 2.74, wheelbase: 2.04, track: 2.24,
    noseOverhang: 1.04, oew: 1168, mtow: 1633, maxTowAngle: 45,
    fuselage: { width: 1.3, height: 1.32, centreY: 1.32, noseLen: 1.6, tailLen: 3.6, profile: [[0.1, 1.17, 1.27, 0.1, 1.22, 2], [0.36, 1.06, 1.39, 0.34, 1.22, 2], [0.4, 1.03, 1.43, 0.46, 1.22, 2.1], [0.45, 1.0, 1.46, 0.58, 1.23, 2.2], [0.52, 0.955, 1.49, 0.8, 1.23, 2.3], [0.62, 0.925, 1.51, 0.93, 1.23, 2.3], [0.8, 0.88, 1.53, 1.02, 1.22, 2.4], [1.1, 0.8, 1.555, 1.12, 1.2, 2.4], [1.52, 0.735, 1.59, 1.21, 1.18, 2.4], [1.64, 0.725, 1.66, 1.22, 1.18, 2.4], [1.9, 0.71, 1.8, 1.25, 1.19, 2.35], [2.2, 0.69, 1.9, 1.28, 1.2, 2.3], [2.55, 0.675, 1.965, 1.3, 1.2, 2.3], [3, 0.66, 1.99, 1.3, 1.2, 2.3], [3.45, 0.665, 1.98, 1.25, 1.22, 2.3], [3.9, 0.71, 1.925, 1.12, 1.24, 2.3], [4.35, 0.785, 1.82, 0.96, 1.26, 2.2], [4.85, 0.875, 1.68, 0.77, 1.28, 2.2], [5.3, 0.945, 1.6, 0.61, 1.29, 2.1], [6, 1.02, 1.54, 0.42, 1.3, 2], [6.8, 1.1, 1.5, 0.24, 1.32, 2], [7.2, 1.16, 1.48, 0.15, 1.34, 2], [7.4, 1.28, 1.47, 0.07]] },
    wing: { rootLeX: 0.84, y: 0.86, rootChord: 1.52, tipChord: 0.88, sweep: 3, dihedral: 4.6, winglet: 0 },
    engines: { x: 2.4, y: 1.22, z: 0, r: 0.45, length: 1.2, prop: 1.98, blades: 3 },
    fin: { rootChord: 1.56, tipChord: 0.56, sweep: 47, tipAt: 7.11 }, stab: { span: 4.34, rootChord: 1.1, tipChord: 0.58, sweep: 6, y: 1.52, rootAt: 6 },
    gear: { mainR: 0.19, noseR: 0.18, mainAxles: 1, axleGap: 0 }, towbar: bar(1633, 2.7, 9, 0.064),
  },
  // V-tail. Length, span, height, weights and propeller: published V35B figures. Track and tail span: owner's manual three-view.
  // Everything else is traced from a V35B three-view (Wikimedia Commons), stretched 3 % along the body to the published length and tipped
  // 0.7 degrees nose up, which brings the tail to the published height.
  v35: {
    id: 'v35', name: 'Beechcraft Bonanza V35B', group: 'Pistons', length: 8.05, span: 10.21, height: 2.31, wheelbase: 2.15, track: 2.92,
    noseOverhang: 0.49, oew: 957, mtow: 1542, maxTowAngle: 10, limitSource: LIST,
    fuselage: { width: 1.18, height: 1.53, centreY: 1.16, noseLen: 1.8, tailLen: 4, profile: [[0.1, 1.19, 1.29, 0.1, 1.24, 2], [0.35, 1.07, 1.37, 0.36, 1.22, 2.2], [0.385, 0.96, 1.4, 0.54, 1.19, 2.7], [0.41, 0.8, 1.41, 0.7, 1.15, 3], [0.45, 0.64, 1.42, 0.79, 1.12, 3.2, 2.8], [0.5, 0.605, 1.43, 0.82, 1.1, 3.2, 2.8], [0.59, 0.58, 1.445, 0.88, 1.1, 3.2, 2.8], [0.77, 0.536, 1.47, 0.965, 1.1, 3.3, 2.8], [0.99, 0.495, 1.49, 1.035, 1.1, 3.3, 2.8], [1.28, 0.459, 1.509, 1.1, 1.1, 3.4, 2.8], [1.46, 0.44, 1.52, 1.135, 1.1, 3.4, 2.8], [1.54, 0.433, 1.545, 1.145, 1.1, 3.4, 2.8], [1.6, 0.427, 1.597, 1.15, 1.11, 3.4, 2.7], [1.71, 0.418, 1.687, 1.157, 1.12, 3.4, 2.6], [1.86, 0.41, 1.77, 1.163, 1.14, 3.4, 2.5], [2, 0.405, 1.832, 1.17, 1.15, 3.4, 2.5], [2.22, 0.4, 1.893, 1.177, 1.16, 3.4, 2.5], [2.55, 0.393, 1.924, 1.177, 1.16, 3.4, 2.5], [2.87, 0.39, 1.899, 1.17, 1.15, 3.4, 2.5], [3.45, 0.391, 1.815, 1.155, 1.14, 3.3, 2.5], [4.18, 0.418, 1.707, 1.09, 1.1, 3.1, 2.5], [4.9, 0.516, 1.6, 0.98, 1.1, 2.9, 2.5], [5.63, 0.609, 1.49, 0.82, 1.08, 2.7, 2.4], [6.35, 0.703, 1.38, 0.62, 1.06, 2.5, 2.3], [6.64, 0.74, 1.335, 0.535, 1.05, 2.4, 2.2], [7.2, 0.812, 1.24, 0.37, 1.04], [7.6, 0.863, 1.16, 0.24, 1.02], [7.9, 0.91, 1.08, 0.13, 1], [8.03, 0.97, 1.03, 0.05]] },
    wing: { rootLeX: 1.305, y: 0.68, rootChord: 2.705, tipChord: 1.055, sweep: 8.9, dihedral: 6, winglet: 0, kink: { z: 1.18, leX: 0.81, chord: 2.01 } },
    engines: { x: 1.96, y: 1.24, z: 0, r: 0.45, length: 1.2, prop: 2.13, blades: 2 },
    fin: { rootChord: 0, tipChord: 0, sweep: 0 }, stab: { span: 3.1, rootChord: 1.44, tipChord: 0.92, sweep: 12, y: 1.265, dihedral: 33, rootAt: 6.56, vee: true },
    gear: { mainR: 0.22, noseR: 0.18, mainAxles: 1, axleGap: 0 }, towbar: bar(1542, 2.7, 9, 0.064),
  },
  // Nose, windshield, cowls, wing and tail: traced from the Baron D55 owner's manual three-view (same nose, wing and tail); everything
  // behind the windshield moved 0.25 m aft for the longer 58 cabin. Length, span, height and tail span: G58 specification. Track and
  // the longer 58 wheelbase: published figures. Where the extra cabin length goes is an estimate.
  g58: {
    id: 'g58', name: 'Beechcraft Baron G58', group: 'Pistons', length: 9.09, span: 11.53, height: 2.97, wheelbase: 2.72, track: 2.92,
    noseOverhang: 0.62, oew: 1780, mtow: 2495, maxTowAngle: 15, limitSource: LIST,
    fuselage: { width: 1.21, height: 1.48, centreY: 1.33, noseLen: 2.4, tailLen: 4, profile: [[0.012, 1.118, 1.262, 0.155, 1.19, 2], [0.03, 1.09, 1.29, 0.21, 1.185, 2], [0.07, 1.052, 1.322, 0.295, 1.18, 2], [0.18, 0.985, 1.37, 0.43, 1.175, 2.1], [0.5, 0.86, 1.47, 0.64, 1.15, 2.2], [1, 0.76, 1.575, 0.82, 1.14, 2.4], [1.5, 0.695, 1.63, 0.98, 1.14, 2.6], [2.18, 0.63, 1.68, 1.13, 1.15, 2.9], [2.3, 0.62, 1.77, 1.15, 1.15, 2.9], [2.5, 0.61, 1.94, 1.17, 1.15, 2.8], [2.66, 0.6, 2.03, 1.19, 1.15, 2.8], [2.84, 0.6, 2.08, 1.2, 1.15, 2.8], [3.4, 0.59, 2.08, 1.21, 1.14, 2.9], [4.25, 0.605, 1.985, 1.19, 1.15, 2.9], [4.75, 0.64, 1.9, 1.09, 1.16, 2.8], [5.25, 0.69, 1.8, 0.95, 1.18, 2.6], [6.25, 0.81, 1.655, 0.69, 1.2, 2.4], [7.25, 0.92, 1.5, 0.42, 1.2, 2.2], [7.9, 1.0, 1.42, 0.26, 1.22, 2], [8.3, 1.09, 1.36, 0.16, 1.24, 2], [8.58, 1.24, 1.34, 0.06]] },
    wing: { rootLeX: 1.12, y: 0.79, rootChord: 2.55, tipChord: 0.91, sweep: 6.4, dihedral: 6, winglet: 0, kink: { z: 1.35, leX: 0.65, chord: 1.87 } },
    engines: { x: 0.56, y: 1.22, z: 1.75, r: 0.42, length: 2.4, prop: 1.93, blades: 3 },
    fin: { rootChord: 1.9, tipChord: 0.89, sweep: 42.5, tipAt: 8.28 }, stab: { span: 4.85, rootChord: 1.3, tipChord: 0.86, sweep: 6.9, y: 1.34, rootAt: 7.1 },
    gear: { mainR: 0.25, noseR: 0.18, mainAxles: 1, axleGap: 0 }, towbar: bar(2495, 2.9, 11, 0.064),
  },
  // Length, span, height, track, tail span, tyres, propeller and its 0.32 m clearance (thrust line) are published. Body, wing, tail and wheelbase were
  // measured from a community model (FlightGear's Pilatus PC-12), whose length, span, height and track are within 0.08 m of the published figures.
  pc12: {
    id: 'pc12', name: 'Pilatus PC-12', group: 'Turboprops', length: 14.4, span: 16.28, height: 4.26, wheelbase: 3.48, track: 4.53,
    noseOverhang: 2.5, oew: 3000, mtow: 4740, maxTowAngle: 70, limitSource: LIST,
    fuselage: { width: 1.7, height: 1.83, centreY: 1.88, noseLen: 3, tailLen: 5, profile: [[0, 1.635, 1.675, 0.04], [0.5, 1.46, 1.85, 0.4], [0.62, 1.42, 1.94, 0.52, 1.68], [0.72, 1.3, 1.97, 0.67, 1.62, 2.2], [0.82, 1.22, 1.99, 0.73, 1.57, 2.2], [1.01, 1.155, 2.03, 0.79, 1.56, 2.2], [1.31, 1.09, 2.07, 0.89, 1.57, 2.1], [1.61, 1.037, 2.105, 1.04, 1.57, 2.1], [2.01, 0.99, 2.14, 1.243, 1.565, 2.1], [2.41, 0.97, 2.173, 1.43, 1.57, 2.1], [2.61, 0.967, 2.197, 1.5, 1.59, 2.3], [2.81, 0.965, 2.261, 1.57, 1.626, 2.5], [3.01, 0.964, 2.374, 1.63, 1.67, 2.7, 2.5], [3.21, 0.963, 2.487, 1.667, 1.72, 2.9, 2.5], [3.41, 0.963, 2.6, 1.69, 1.765, 3, 2.4], [3.61, 0.963, 2.69, 1.698, 1.8, 3, 2.4], [4.01, 0.963, 2.781, 1.704, 1.85, 3, 2.5], [4.6, 0.963, 2.791, 1.705, 1.85, 3, 2.6], [7.6, 0.963, 2.791, 1.705, 1.85, 3, 2.6], [8.6, 1.048, 2.78, 1.7, 1.9, 2.9, 2.5], [9.6, 1.271, 2.72, 1.51, 2, 2.5, 2.3], [10.6, 1.504, 2.61, 1.12, 2.08, 2.4, 2.2], [11.6, 1.682, 2.49, 0.73, 2.12, 2.3, 2.1], [12.3, 1.79, 2.39, 0.42, 2.12, 2.1], [12.8, 1.87, 2.3, 0.2, 2.1], [13, 1.95, 2.22, 0.08, 2.09]] },
    wing: { rootLeX: 1.04, y: 1.02, rootChord: 2.26, tipChord: 1.2, sweep: 2.15, dihedral: 5.8, winglet: 0.4, wingletOut: 0.5 },
    engines: { x: 4.4, y: 1.655, z: 0, r: 0.6, length: 2, prop: 2.67, blades: 5, propAt: 0.47, held: 0 },
    fin: { rootChord: 2.1, tipChord: 1.42, sweep: 38, top: 4.08, tipAt: 12.58 }, stab: { span: 5.2, rootChord: 1.25, tipChord: 0.95, sweep: 5.5, y: 4.14, dihedral: 0, rootAt: 12.75 },
    gear: { mainR: 0.326, noseR: 0.222, mainAxles: 1, axleGap: 0 }, towbar: bar(4740, 3.2, 18, 0.064),
    pods: [{ name: 'tail fairing', x: -7.27, y: 4.14, z: 0, r: 0.12, length: 2.27 }],
  },
  // Wikimedia three-view (Caravan three views.png), 35 px/m, scaled to the published length, height, wheelbase and track. Tyres from their size.
  c208: {
    id: 'c208', name: 'Cessna 208B Caravan', group: 'Turboprops', length: 12.67, span: 15.87, height: 4.71, wheelbase: 4.05, track: 3.56,
    noseOverhang: 1.25, oew: 2400, mtow: 3995, maxTowAngle: 56,
    fuselage: { width: 1.79, height: 1.78, centreY: 1.77, noseLen: 3, tailLen: 5, profile: [[0, 1.54, 1.58, 0.04], [0.5, 1.36, 1.76, 0.4], [0.62, 1.24, 1.87, 0.78, 1.56, 2.3], [0.75, 1.14, 1.92, 1.08, 1.53, 2.5], [1.05, 1.02, 1.99, 1.28, 1.52, 2.7], [1.5, 0.94, 2.05, 1.43, 1.52, 2.8], [2.1, 0.9, 2.1, 1.57, 1.52, 3], [2.28, 0.89, 2.11, 1.6, 1.52, 3], [2.45, 0.89, 2.23, 1.63, 1.55, 3], [2.92, 0.88, 2.49, 1.7, 1.6, 3.3], [3.26, 0.88, 2.58, 1.73, 1.62, 3.6], [4.1, 0.88, 2.64, 1.79, 1.65, 3.9], [6.3, 0.89, 2.58, 1.79, 1.65, 3.9], [7.7, 0.95, 2.53, 1.61, 1.65, 3.8], [8.3, 1.01, 2.5, 1.48, 1.7, 3.6], [9, 1.14, 2.47, 1.28, 1.8, 3.3], [10, 1.33, 2.42, 0.99, 1.9, 3], [11, 1.55, 2.36, 0.67, 2, 2.6], [12.1, 1.8, 2.32, 0.3, 2.1, 2.2], [12.5, 2.04, 2.28, 0.17], [12.67, 2.18, 2.26, 0.06]] },
    wing: { rootLeX: 1.23, y: 2.42, rootChord: 2.1, tipChord: 1.26, sweep: 2.6, dihedral: 2.4, winglet: 0, strut: true },
    engines: { x: 4.4, y: 1.56, z: 0, r: 0.6, length: 2, prop: 2.69, blades: 3, propAt: 0.48 },
    fin: { rootChord: 1.87, tipChord: 0.71, sweep: 26.8, tipAt: 11.95 }, stab: { span: 6.25, rootChord: 1.3, tipChord: 0.84, sweep: 5.7, y: 2.25, dihedral: 0, rootAt: 10.9 },
    gear: { mainR: 0.326, noseR: 0.25, mainAxles: 1, axleGap: 0 }, towbar: bar(3995, 3.2, 18, 0.064),
  },
  // Side outline, gear position and tail from a side photo (VH-OUM, Wikimedia), 81.5 px/m, scaled to the published length. Sitting angle from the wheel contacts;
  // it puts the top of the propeller at the published height and its tip 0.97 m off the ground (0.99 published). Wing chord is area over span. Tyres and propeller from the maker and type certificate. Widths, tailplane and track are estimates.
  at8t: {
    id: 'at8t', name: 'Air Tractor AT-802A', group: 'Turboprops', length: 10.95, span: 18.06, height: 3.89, wheelbase: -7.17, track: 3.1,
    noseOverhang: 3.18, taildragger: 7, oew: 2951, mtow: 7257, maxTowAngle: 60,
    fuselage: { width: 1.24, height: 1.9, centreY: 2.1, noseLen: 2, tailLen: 5, profile: [[0, 2.08, 2.12, 0.04], [0.45, 1.95, 2.25, 0.34], [0.56, 1.86, 2.32, 0.5], [0.72, 1.77, 2.38, 0.68, 2, 2.2], [0.95, 1.66, 2.43, 0.8, 2.08, 2.3], [1.5, 1.56, 2.52, 0.92, 1.98, 2.5], [2.6, 1.39, 2.72, 1.06, 1.9, 2.7], [2.85, 1.3, 2.75, 1.1, 1.85, 2.8], [3.4, 1.02, 2.83, 1.18, 1.8, 2.9], [4.2, 0.95, 2.94, 1.22, 1.8, 3], [4.8, 0.95, 3.04, 1.22, 1.8, 3], [4.9, 0.96, 3.08, 1.21, 1.8, 3], [5.15, 0.98, 3.28, 1.19, 1.82, 3], [5.4, 1.04, 3.46, 1.17, 1.85, 3], [5.65, 1.14, 3.5, 1.14, 1.88, 3], [6, 1.28, 3.42, 1.09, 1.92, 2.9], [6.35, 1.36, 3.22, 1.02, 1.95, 2.7], [6.7, 1.42, 2.97, 0.94, 1.97, 2.6], [7.05, 1.47, 2.78, 0.87, 1.98, 2.6], [8, 1.58, 2.66, 0.68, 2, 2.6], [9.2, 1.69, 2.53, 0.44, 2.03, 2.5], [10.1, 1.8, 2.4, 0.24], [10.85, 2, 2.26, 0.08], [10.95, 2.08, 2.2, 0.05]] },
    wing: { rootLeX: -0.2, y: 1.12, rootChord: 2.07, tipChord: 2.07, sweep: 0, dihedral: 3.5, winglet: 0 },
    engines: { x: 1.8, y: 2.1, z: 0, r: 0.6, length: 2, prop: 2.92, blades: 5, propAt: 0.44 },
    fin: { rootChord: 1.87, tipChord: 0.95, sweep: 21, top: 4.2, tipAt: 9.65 }, stab: { span: 6.1, rootChord: 1.3, tipChord: 1, sweep: 5, y: 2.2, dihedral: 0, rootAt: 9.3 },
    gear: { mainR: 0.41, noseR: 0.222, mainAxles: 1, axleGap: 0 }, towbar: bar(7257, 4.6, 60),
  },
  // Length, spans, height, wheelbase, track, propeller and tyres are published. Body, wing, foreplane, tail and nacelles were measured from a
  // community model (FlightGear's P180), whose length, span, height and track are within 0.07 m of the published figures.
  p180: {
    id: 'p180', name: 'Piaggio P.180 Avanti', group: 'Turboprops', length: 14.41, span: 14.03, height: 3.98, wheelbase: 5.79, track: 2.84,
    noseOverhang: 1.6, oew: 3400, mtow: 5239, maxTowAngle: 60, limitSource: LIST,
    fuselage: { width: 1.96, height: 1.91, centreY: 1.4, noseLen: 4, tailLen: 5.5, profile: [[0, 0.82, 0.84, 0.03, 0.83], [0.01, 0.8, 0.86, 0.09, 0.83], [0.07, 0.775, 0.895, 0.21, 0.834], [0.15, 0.747, 0.936, 0.32, 0.842], [0.3, 0.7, 1.017, 0.5, 0.859], [0.5, 0.645, 1.125, 0.69, 0.885], [0.8, 0.595, 1.278, 0.89, 0.942], [1.2, 0.572, 1.48, 1.11, 1.024], [1.6, 0.55, 1.677, 1.29, 1.11], [2, 0.531, 1.841, 1.43, 1.188], [2.4, 0.521, 1.974, 1.54, 1.251], [2.8, 0.514, 2.076, 1.63, 1.3], [3.2, 0.507, 2.171, 1.705, 1.35], [3.6, 0.498, 2.239, 1.765, 1.38], [4.5, 0.48, 2.317, 1.86, 1.42], [5.5, 0.447, 2.345, 1.94, 1.43], [6.3, 0.437, 2.346, 1.957, 1.43], [7, 0.457, 2.33, 1.925, 1.425], [8, 0.511, 2.265, 1.783, 1.41], [9, 0.654, 2.145, 1.56, 1.41], [10, 0.865, 2.007, 1.19, 1.436], [11, 1.121, 1.773, 0.754, 1.45], [12, 1.35, 1.615, 0.297, 1.482], [12.4, 1.42, 1.58, 0.12, 1.5]] },
    wing: { rootLeX: -0.09, y: 1.62, rootChord: 1.81, tipChord: 0.66, sweep: 0.9, dihedral: 1.4, winglet: 0 },
    canard: { x: 6.91, y: 0.91, span: 3.38, rootChord: 0.76, tipChord: 0.55 },
    engines: { x: -0.655, y: 1.84, z: 2.045, r: 0.38, length: 3.37, prop: 2.16, blades: 5, pusher: true },
    fin: { rootChord: 2.57, tipChord: 1.55, sweep: 43.5, top: 3.8, tipAt: 11.9 }, stab: { span: 4.25, rootChord: 1.15, tipChord: 0.72, sweep: 31.5, y: 3.8, rootAt: 12.18, dihedral: -5 },
    gear: { mainR: 0.28, noseR: 0.18, mainAxles: 1, axleGap: 0 }, towbar: bar(5239, 3.4, 18, 0.064),
    pods: [{ name: 'tail fairing', x: -5.63, y: 3.76, z: 0, r: 0.2, length: 2.74 }],
  },
  // Outside dimensions, wheelbase, track, tail span and 90 in propeller: flyradius.com (C90GTx, same airframe); 50 ft 3 in span
  // without winglets and weights for the C90GTi: Wikipedia. Tyres 8.50-10 and 6.50-10: vseaviation.com. Everything else is estimated.
  c90: {
    id: 'c90', name: 'Beechcraft King Air C90GTi', group: 'Turboprops', length: 10.82, span: 15.32, height: 4.34, wheelbase: 3.73, track: 3.89,
    noseOverhang: 0.4, oew: 3150, mtow: 4580, maxTowAngle: 30, limitSource: LIST,
    fuselage: { width: 1.51, height: 1.83, centreY: 1.84, noseLen: 2.6, tailLen: 4.4, profile: [[0, 1.47, 1.51, 0.04, 1.49, 2, 2], [0.02, 1.4, 1.58, 0.2, 1.49, 2, 2], [0.06, 1.345, 1.635, 0.31, 1.49, 2, 2], [0.14, 1.29, 1.69, 0.43, 1.49, 2, 2], [0.25, 1.24, 1.75, 0.54, 1.49, 2, 2], [0.48, 1.15, 1.84, 0.74, 1.48, 2.1, 2], [0.8, 1.085, 1.94, 0.92, 1.46, 2.2, 2], [1.2, 1.05, 2.05, 1.12, 1.45, 2.4, 2.1], [1.6, 1.02, 2.165, 1.27, 1.45, 2.6, 2.2], [2.05, 1.01, 2.265, 1.38, 1.46, 2.8, 2.3], [2.17, 1.0, 2.3, 1.4, 1.46, 2.9, 2.3], [2.4, 0.99, 2.48, 1.44, 1.48, 3, 2.3], [2.66, 0.965, 2.64, 1.48, 1.5, 3.1, 2.4], [2.94, 0.94, 2.73, 1.5, 1.52, 3.2, 2.45], [3.2, 0.93, 2.76, 1.51, 1.55, 3.2, 2.5], [5.6, 0.95, 2.72, 1.51, 1.55, 3.2, 2.5], [6.4, 1.03, 2.69, 1.42, 1.62, 2.9, 2.4], [7.3, 1.2, 2.58, 1.18, 1.75, 2.5, 2.3], [8.3, 1.42, 2.42, 0.86, 1.88, 2.3, 2.2], [9.3, 1.64, 2.27, 0.5, 1.97, 2.1, 2], [10, 1.8, 2.19, 0.26, 2.01, 2, 2], [10.3, 1.9, 2.14, 0.12, 2.03, 2, 2]] },
    wing: { rootLeX: 1.1, y: 1.2, rootChord: 2.15, tipChord: 1.07, sweep: 2.8, dihedral: 7, winglet: 0, kink: { z: 2.4, leX: 1.08, chord: 2.13 } },
    engines: { x: 0.85, y: 1.6, z: 1.945, r: 0.4, length: 4, prop: 2.29, blades: 4, held: 10 },
    fin: { rootChord: 2.2, tipChord: 0.98, sweep: 36, tipAt: 9.84 }, stab: { span: 5.26, rootChord: 1.5, tipChord: 0.82, sweep: 14, y: 2.06, rootAt: 9.0, dihedral: 0 },
    gear: { mainR: 0.32, noseR: 0.28, mainAxles: 1, axleGap: 0 }, towbar: bar(4580, 3.2, 16, 0.064),
  },
  // Span, length, height, weights: King Air 350i product card. 18 ft 5 in tail span and 105 in propeller: 350i specification and
  // description, 2015. 17 ft 2 in track: King Air 350 study guide. Tyres 19.5x6.75-8 and 22x6.75-10: vseaviation.com. Body, wing, engine and tail
  // positions and the nose wheel are measured from a B200 three-view, with 0.43 m added ahead of the wing and behind it.
  b350: {
    id: 'b350', name: 'Beechcraft King Air 350', group: 'Turboprops', length: 14.22, span: 17.65, height: 4.37, wheelbase: 4.95, track: 5.23,
    noseOverhang: 0.4, oew: 4310, mtow: 6804, maxTowAngle: 30, limitSource: LIST,
    fuselage: { width: 1.51, height: 1.83, centreY: 1.87, noseLen: 3, tailLen: 5, profile: [[0, 1.55, 1.59, 0.04, 1.57, 2, 2], [0.02, 1.48, 1.66, 0.2, 1.57, 2, 2], [0.06, 1.424, 1.714, 0.31, 1.569, 2, 2], [0.14, 1.368, 1.768, 0.43, 1.568, 2, 2], [0.25, 1.317, 1.827, 0.54, 1.567, 2, 2], [0.48, 1.224, 1.914, 0.74, 1.554, 2.1, 2], [0.8, 1.154, 2.009, 0.92, 1.529, 2.2, 2], [1.2, 1.114, 2.114, 1.12, 1.514, 2.4, 2.1], [1.6, 1.078, 2.223, 1.27, 1.508, 2.6, 2.2], [2.05, 1.062, 2.317, 1.38, 1.512, 2.8, 2.3], [2.17, 1.051, 2.351, 1.4, 1.511, 2.9, 2.3], [2.4, 1.038, 2.528, 1.44, 1.528, 3, 2.3], [2.66, 1.009, 2.684, 1.48, 1.544, 3.1, 2.4], [2.94, 0.98, 2.77, 1.5, 1.56, 3.2, 2.45], [3.2, 0.967, 2.797, 1.51, 1.587, 3.2, 2.5], [7.1, 0.934, 2.704, 1.51, 1.534, 3.2, 2.5], [7.93, 1.003, 2.673, 1.45, 1.573, 3, 2.5], [8.48, 1.076, 2.646, 1.38, 1.646, 2.8, 2.4], [9.03, 1.148, 2.608, 1.28, 1.738, 2.6, 2.3], [9.86, 1.277, 2.517, 1.07, 1.827, 2.4, 2.2], [10.7, 1.386, 2.416, 0.84, 1.886, 2.2, 2.1], [11.68, 1.522, 2.282, 0.58, 1.922, 2, 2], [12.25, 1.595, 2.215, 0.4, 1.935, 2, 2], [12.6, 1.69, 2.16, 0.24, 1.96, 2, 2], [12.8, 1.887, 2.107, 0.1, 2.007, 2, 2]] },
    wing: { rootLeX: 1.18, y: 1.2, rootChord: 2.26, tipChord: 0.92, sweep: 3.4, dihedral: 6, winglet: 0.6, kink: { z: 3.2, leX: 1.12, chord: 2.18 } },
    engines: { x: 1.01, y: 1.62, z: 2.615, r: 0.42, length: 4.6, prop: 2.67, blades: 4, held: 10 },
    fin: { rootChord: 2.65, tipChord: 1.7, sweep: 41, tipAt: 12.02, top: 4.22 }, stab: { span: 5.61, rootChord: 1.42, tipChord: 0.8, sweep: 19, y: 4.24, rootAt: 12.3, dihedral: 0 },
    gear: { mainR: 0.25, noseR: 0.28, mainAxles: 1, axleGap: 0, dual: true }, towbar: bar(6804, 3.3, 20, 0.064),
  },
  // Length, span and height: EASA type certificate data sheet. No side drawing was available: nose, windshield, windows, wing and tail are
  // measured off one photo of a Citation V in flight, seen from 23 degrees below. Wheelbase (from memory) and height on the wheels are estimates.
  c560: {
    id: 'c560', name: 'Cessna Citation 560', group: 'Jets', length: 14.9, span: 15.9, height: 4.57, wheelbase: 6.06, track: 5.3,
    noseOverhang: 1.83, oew: 4502, mtow: 7212, maxTowAngle: 90, limitSource: `${XLS}, and ${LIST}`,
    fuselage: { width: 1.63, height: 1.65, centreY: 1.5, noseLen: 3.2, tailLen: 5, profile: [[0, 1.043, 1.053, 0.01], [0.012, 0.985, 1.11, 0.14], [0.05, 0.92, 1.19, 0.31], [0.12, 0.87, 1.25, 0.53], [0.25, 0.82, 1.31, 0.78], [0.4, 0.785, 1.38, 0.97], [0.83, 0.71, 1.57, 1.3], [1.14, 0.69, 1.69, 1.43], [1.63, 0.67, 1.81, 1.53], [2, 0.67, 1.88, 1.57], [2.12, 0.67, 1.92, 1.58], [2.45, 0.67, 2.1, 1.6], [2.72, 0.67, 2.23, 1.61], [3, 0.675, 2.29, 1.62], [3.4, 0.675, 2.33, 1.63], [8.6, 0.675, 2.33, 1.63], [9.9, 0.825, 2.27, 1.42], [11, 1.08, 2.24, 1.12], [12.3, 1.37, 2.17, 0.72], [13.5, 1.65, 2.07, 0.36], [14.27, 1.8, 2, 0.16]] },
    wing: { rootLeX: 2.29, y: 0.93, rootChord: 3.9, tipChord: 1.01, sweep: 10.65, dihedral: 4, winglet: 0, kink: { z: 2.38, leX: 1.18, chord: 2.39 } },
    engines: { x: -1.85, y: 1.84, z: 1.25, r: 0.45, length: 2.65, pylon: 'body' },
    fin: { rootChord: 2.56, tipChord: 1.09, sweep: 37.2, tipAt: 13.81 }, stab: { span: 6.55, rootChord: 1.65, tipChord: 0.8, sweep: 11.8, y: 2.46, dihedral: 9, rootAt: 12.36 },
    gear: { mainR: 0.28, noseR: 0.23, mainAxles: 1, axleGap: 0, dual: false }, towbar: bar(7212, 3.3, 32, 0.064),
  },
  // Span, length, height, tail span, wheelbase, track, tyres and weights: Jane's, Cessna 560 Citation Encore (janes.migavia.com). The
  // track is 3.7 ft less than on the older 560s, because the Encore has trailing-link main gear. Side profile, nose overhang, wing and tail
  // chords and engine position are estimates, the chords fitted to the published areas. The nose is as wide as the Bravo's, which was measured. No towing limit for the Encore itself was found.
  c56e: {
    id: 'c56e', name: 'Cessna Citation Encore', group: 'Jets', length: 14.9, span: 16.48, height: 4.63, wheelbase: 6.13, track: 4.05,
    noseOverhang: 2, oew: 4590, mtow: 7543, maxTowAngle: 90, limitSource: `Citations in ${LIST}`,
    fuselage: { width: 1.63, height: 1.65, centreY: 1.43, noseLen: 3.2, tailLen: 5.5, profile: [[0, 0.96, 1, 0.04], [0.02, 0.895, 1.065, 0.18], [0.09, 0.81, 1.155, 0.42], [0.25, 0.75, 1.23, 0.73], [0.4, 0.713, 1.29, 0.92], [0.6, 0.67, 1.36, 1.1], [1.1, 0.62, 1.49, 1.36], [1.8, 0.6, 1.61, 1.52], [2.4, 0.6, 1.7, 1.58], [2.75, 0.6, 1.93, 1.6], [3.15, 0.6, 2.15, 1.615], [3.6, 0.6, 2.24, 1.62], [4.4, 0.6, 2.25, 1.63], [9.2, 0.62, 2.25, 1.63], [11, 0.92, 2.25, 1.32], [12.7, 1.38, 2.22, 0.86], [14, 1.8, 2.17, 0.42], [14.9, 2.02, 2.12, 0.08]] },
    wing: { rootLeX: 2, y: 0.85, rootChord: 2.55, tipChord: 1.08, sweep: 5, dihedral: 4, winglet: 0 },
    engines: { x: -2.15, y: 1.86, z: 1.34, r: 0.44, length: 2.5, pylon: 'body' },
    fin: { rootChord: 2.65, tipChord: 1.2, sweep: 33 }, stab: { span: 6.55, rootChord: 1.6, tipChord: 0.8, sweep: 11, y: 2.42, dihedral: 9, rootAt: 12.55 },
    gear: { mainR: 0.279, noseR: 0.229, mainAxles: 1, axleGap: 0, dual: false }, towbar: bar(7543, 3.3, 32, 0.064),
  },
  // Length, span and height are published. Wheelbase (8.68 m), body, engines, wing and tail are measured off a three-view drawing at
  // the-blueprints.com, set down on its wheels, which tips it 1.3 degrees nose down. Tyres: 26x6.6 and 16x4.4 from memory.
  c750: {
    id: 'c750', name: 'Cessna Citation X', group: 'Jets', length: 22.04, span: 19.39, height: 5.85, wheelbase: 8.68, track: 3.25,
    noseOverhang: 1.96, oew: 9798, mtow: 16375, maxTowAngle: 90, limitSource: `${XLS}, and ${LIST}`,
    fuselage: { width: 1.84, height: 1.95, centreY: 1.95, noseLen: 3.6, tailLen: 7.5, profile: [[0, 1.28, 1.29, 0.01, 1.285], [0.012, 1.23, 1.34, 0.11, 1.285], [0.04, 1.185, 1.385, 0.2, 1.29], [0.1, 1.13, 1.445, 0.31, 1.295], [0.3, 1.04, 1.57, 0.55, 1.33], [0.6, 0.96, 1.7, 0.79, 1.38], [1, 0.9, 1.83, 1.05, 1.46], [1.6, 0.87, 2.02, 1.35, 1.6], [2, 0.87, 2.16, 1.51, 1.74], [2.4, 0.89, 2.41, 1.65, 1.86], [2.75, 0.96, 2.62, 1.74, 1.95], [3.2, 1, 2.77, 1.8, 2.02, 2.05], [3.8, 0.94, 2.86, 1.84, 2.05, 2.1], [5, 0.78, 2.92, 1.84, 2.05, 2.3], [7, 0.6, 2.96, 1.84, 2.06, 2.45], [9, 0.5, 3, 1.84, 2.08, 2.5], [10.8, 0.52, 3.01, 1.8, 2.1, 2.4], [12, 0.8, 3, 1.72, 2.12, 2.2], [13.5, 1.15, 2.96, 1.6, 2.2], [15, 1.48, 2.91, 1.3, 2.3], [16.3, 1.88, 2.83, 0.85, 2.4], [17.4, 2.24, 2.74, 0.45], [17.85, 2.42, 2.68, 0.25]] },
    wing: { rootLeX: 4.44, y: 1.18, rootChord: 4.8, tipChord: 0.85, sweep: 40.5, dihedral: 2.6, winglet: 0, kink: { z: 3.31, leX: 1.61, chord: 2.77 } },
    engines: { x: -2.64, y: 2.77, z: 1.68, r: 0.635, length: 4.64, pylon: 'body' },
    fin: { rootChord: 3.95, tipChord: 2.45, sweep: 54.6, top: 5.6, tipAt: 17.85 }, stab: { span: 7.95, rootChord: 2.15, tipChord: 0.68, sweep: 43, y: 5.2, dihedral: 0, rootAt: 17.6 },
    gear: { mainR: 0.33, noseR: 0.21, mainAxles: 1, axleGap: 0 }, towbar: bar(16375, 3.4, 50),
  },
  // Tyres and weights: EASA type certificate data sheet and published 900B figures. Shape, wheelbase and every position are
  // measured off the dimensioned four-view drawing of the 900DX at getoutlines.com, with the belly fairing and the wing's kinked leading edge.
  f900: {
    id: 'f900', name: 'Dassault Falcon 900', group: 'Jets', length: 20.21, span: 19.33, height: 7.55, wheelbase: 7.9, track: 4.45,
    noseOverhang: 3.48, oew: 10255, mtow: 20640, maxTowAngle: 90, limitSource: LIST,
    fuselage: { width: 2.5, height: 2.52, centreY: 2.45, noseLen: 4.8, tailLen: 7, profile: [[0, 1.71, 1.72, 0.01], [0.012, 1.66, 1.775, 0.115], [0.04, 1.615, 1.82, 0.21], [0.12, 1.56, 1.89, 0.37], [0.4, 1.46, 2.08, 0.7], [0.7, 1.39, 2.24, 1], [1.1, 1.31, 2.41, 1.32], [1.5, 1.25, 2.55, 1.6, 1.95], [1.85, 1.22, 2.67, 1.8, 2.05], [2.15, 1.21, 2.88, 1.96, 2.14], [2.5, 1.2, 3.16, 2.09, 2.24], [2.7, 1.19, 3.28, 2.15, 2.3], [3.1, 1.18, 3.45, 2.28, 2.36], [3.7, 1.17, 3.6, 2.4, 2.4], [4.3, 1.17, 3.67, 2.47, 2.42], [5, 1.16, 3.71, 2.5, 2.44], [6.6, 1.16, 3.71, 2.5, 2.44], [7.6, 1.04, 3.7, 2.5, 2.44, 2.2], [8.7, 0.95, 3.7, 2.5, 2.44, 2.35], [10.6, 0.95, 3.69, 2.5, 2.44, 2.35], [12.4, 1.13, 3.68, 2.5, 2.48, 2.15], [14, 1.33, 3.68, 2.42, 2.55], [15.2, 1.57, 3.66, 2.2, 2.65], [16.6, 1.9, 3.62, 1.72, 2.78], [18, 2.27, 3.5, 1.15], [18.7, 2.46, 3.38, 0.88], [19.2, 2.58, 3.3, 0.72]] },
    wing: { rootLeX: 3.92, y: 1.38, rootChord: 4.77, tipChord: 1.18, sweep: 30.05, dihedral: 0.7, winglet: 0, kink: { z: 3.88, leX: 1.28, chord: 2.53 } },
    engines: { x: -3.09, y: 2.88, z: 1.82, r: 0.585, length: 3.2, pylon: 'body', centre: { x: -1.21, y: 4.29, r: 0.5, duct: 5.7 } },
    fin: { rootChord: 3.9, tipChord: 1.25, sweep: 41, tipAt: 18.2 }, stab: { span: 7.72, rootChord: 2.35, tipChord: 1.2, sweep: 36, y: 4.87, dihedral: -6.4, rootAt: 16.25 },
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
  // Length, span, height, track and tyres (EASA type certificate data sheet) are published. Nose, windshield, cross-section and wing
  // shape are measured off a three-view of the longer Global 7500 on Wikimedia Commons, which shares them. The cabin is shortened, wing
  // and tail are scaled by span, and the body sits 0.25 m lower as in a photo of a parked aircraft, so those positions are estimates.
  glex: {
    id: 'glex', name: 'Bombardier Global Express', group: 'Jets', length: 30.3, span: 28.65, height: 7.57, wheelbase: 12.75, track: 4.06,
    noseOverhang: 2.62, oew: 22600, mtow: 44452, maxTowAngle: 70, limitSource: 'Global 6000/XRS handling manual, torque links connected',
    fuselage: { width: 2.72, height: 2.72, centreY: 2.8, noseLen: 4.2, tailLen: 10, profile: [[0, 2.115, 2.125, 0.01], [0.012, 2.05, 2.19, 0.14], [0.045, 1.995, 2.25, 0.26], [0.11, 1.94, 2.32, 0.4], [0.22, 1.89, 2.4, 0.57], [0.4, 1.83, 2.52, 0.81], [0.7, 1.73, 2.71, 1.16], [1, 1.65, 2.88, 1.48], [1.35, 1.57, 3.06, 1.79], [1.6, 1.53, 3.2, 1.97], [1.8, 1.51, 3.33, 2.09], [2.2, 1.48, 3.59, 2.31], [2.5, 1.46, 3.77, 2.44], [2.8, 1.45, 3.9, 2.54], [3.2, 1.44, 4.04, 2.63], [3.7, 1.43, 4.14, 2.7], [4.3, 1.43, 4.18, 2.72], [7.7, 1.43, 4.18, 2.72, 2.8], [8.8, 1.2, 4.18, 2.72, 2.8, 2.2], [10.2, 0.88, 4.18, 2.72, 2.8, 2.45], [11.6, 0.8, 4.18, 2.72, 2.8, 2.5], [15.6, 0.8, 4.18, 2.72, 2.8, 2.5], [17.6, 0.98, 4.18, 2.64, 2.85, 2.25], [19.4, 1.4, 4.17, 2.3, 2.9], [21.1, 1.73, 4.07, 1.95, 2.95], [22.65, 2.04, 3.86, 1.72], [24.2, 2.38, 3.66, 1.35], [25.4, 2.63, 3.52, 0.85], [26.25, 2.86, 3.38, 0.48], [26.57, 3.02, 3.22, 0.2]] },
    wing: { rootLeX: 6.16, y: 1.92, rootChord: 7.6, tipChord: 1.5, sweep: 38.17, dihedral: 2.9, winglet: 1.25, wingletOut: 1.2, kink: { z: 4.77, leX: 2.41, chord: 3.95 } },
    engines: { x: -5.95, y: 3.65, z: 2.2, r: 0.83, length: 4.6, pylon: 'body' },
    fin: { rootChord: 4.79, tipChord: 2.91, sweep: 48.3, top: 7.35, tipAt: 25.21 }, stab: { span: 9.7, rootChord: 3.2, tipChord: 1.4, sweep: 38, y: 6.95, dihedral: -4.5, rootAt: 24.93 },
    gear: { mainR: 0.483, noseR: 0.267, mainAxles: 1, axleGap: 0 }, towbar: bar(44452, 4.0, 80),
  },
  // Published: length, span, height, wheelbase, track, propeller, clearances. Fuselage, nacelle and tail stations: Q400 recovery manual.
  // Nose section and nacelle outline are read off photos.
  q400: {
    id: 'q400', name: 'Dash 8 Q400', group: 'Airliners', length: 32.83, span: 28.42, height: 8.34, wheelbase: 13.94, track: 8.8,
    noseOverhang: 2.0, oew: 17819, mtow: 29347, maxTowAngle: 70, limitSource: 'Q400 planning manual, steering limit',
    fuselage: { width: 2.69, height: 2.69, centreY: 2.23, noseLen: 3.43, tailLen: 10.5, profile: [[0, 1.305, 1.365, 0.06, 1.335], [0.015, 1.265, 1.41, 0.15, 1.338], [0.05, 1.205, 1.485, 0.3, 1.345], [0.16, 1.11, 1.635, 0.49, 1.37], [0.4, 1.02, 1.84, 0.8, 1.44], [0.9, 0.94, 2.17, 1.28, 1.64, 2.06], [1.4, 0.91, 2.46, 1.69, 1.84, 2.17], [1.52, 0.905, 2.54, 1.78, 1.88, 2.2], [2.05, 0.89, 2.97, 2.14, 2.05, 2.2], [2.2, 0.885, 3.07, 2.22, 2.08, 2.13], [2.8, 0.885, 3.36, 2.5, 2.18], [3.43, 0.885, 3.51, 2.63, 2.22], [4.4, 0.885, 3.575, 2.69, 2.23], [12.6, 0.885, 3.575, 2.69, 2.23], [13.4, 0.885, 3.8, 2.69, 2.23, 2.3], [16.2, 0.885, 3.8, 2.69, 2.23, 2.3], [17.6, 0.885, 3.575, 2.69, 2.23], [20.6, 0.9, 3.575, 2.69, 2.23], [22.4, 1.1, 3.57, 2.6, 2.33], [25, 1.72, 3.55, 2.02, 2.62], [27.5, 2.3, 3.52, 1.36, 2.9], [30, 2.82, 3.44, 0.66, 3.13], [31.04, 3, 3.36, 0.38, 3.18]] },
    wing: { rootLeX: 2.65, y: 3.55, rootChord: 3.08, tipChord: 1.183, sweep: 3.7, dihedral: 2.2, winglet: 0, kink: { z: 4.4, leX: 2.55, chord: 2.72 } },
    engines: { x: 1.4, y: 3.185, z: 4.4, r: 0.72, length: 6.28, prop: 4.11, blades: 6 },
    fin: { rootChord: 3.95, tipChord: 2.9, sweep: 29.6, top: 8.05, tipAt: 29 }, stab: { span: 9.27, rootChord: 2.45, tipChord: 1.55, sweep: 6, y: 8.08, rootAt: 30.15 },
    gear: { mainR: 0.406, noseR: 0.28, mainAxles: 1, axleGap: 0 }, towbar: bar(29347, 3.96, 86),
  },
  // Published: length, span, height, wheelbase, track, propeller, fuselage width, wing area. The engine height follows from the published gap
  // of 0.835 m between propeller and fuselage. No drawing could be fetched: nose, nose overhang, tail outline and engine station are estimates.
  atr72: {
    id: 'atr72', name: 'ATR 72-600', group: 'Airliners', length: 27.17, span: 27.05, height: 7.65, wheelbase: 10.77, track: 4.1,
    noseOverhang: 1.75, oew: 13500, mtow: 22800, maxTowAngle: 60,
    fuselage: { width: 2.865, height: 2.68, centreY: 1.98, noseLen: 3.5, tailLen: 8.3, profile: [[0, 1.51, 1.57, 0.06, 1.54], [0.02, 1.45, 1.65, 0.2, 1.54], [0.06, 1.4, 1.72, 0.38, 1.54], [0.19, 1.31, 1.85, 0.72, 1.54], [0.48, 1.155, 2.04, 1.27, 1.56, 2.05], [0.87, 1.02, 2.28, 1.8, 1.62, 2.1], [1.21, 0.93, 2.5, 2.12, 1.7, 2.15], [1.5, 0.87, 2.77, 2.32, 1.77, 2.2], [1.8, 0.815, 3.02, 2.5, 1.83, 2.2], [2.18, 0.765, 3.23, 2.66, 1.88, 2.15], [2.6, 0.71, 3.36, 2.78, 1.93, 2.05], [3.15, 0.685, 3.4, 2.865, 1.98], [4.5, 0.68, 3.4, 2.865, 1.98], [9.9, 0.68, 3.4, 2.865, 1.98], [10.7, 0.68, 3.68, 2.865, 1.98, 2.25], [13.4, 0.68, 3.68, 2.865, 1.98, 2.25], [15, 0.68, 3.4, 2.865, 1.98], [18.3, 0.68, 3.4, 2.865, 1.98], [19.9, 0.91, 3.34, 2.76, 2.1], [21.1, 1.1, 3.26, 2.5, 2.2], [22.4, 1.38, 3.17, 2.05, 2.3], [23.6, 1.65, 3.09, 1.55, 2.4], [24.8, 1.91, 3, 1.15, 2.48], [25.8, 2.14, 2.92, 0.84, 2.55], [26.5, 2.3, 2.87, 0.58, 2.6], [26.9, 2.42, 2.84, 0.42, 2.63], [27.08, 2.55, 2.73, 0.2, 2.64]] },
    wing: { rootLeX: 1.5, y: 3.42, rootChord: 2.626, tipChord: 1.55, sweep: 3.2, dihedral: 0.8, winglet: 0, kink: { z: 4.7, leX: 1.5, chord: 2.626 } },
    engines: { x: 1.18, y: 3.12, z: 4.05, r: 0.66, length: 4.8, prop: 3.93, blades: 6 },
    fin: { rootChord: 3.95, tipChord: 2.1, sweep: 33.5, tipAt: 25.0 },
    stab: { span: 7.31, rootChord: 1.95, tipChord: 1.2, sweep: 8, y: 6.98, rootAt: 24.95 },
    gear: { mainR: 0.43, noseR: 0.225, mainAxles: 1, axleGap: 0 },
    towbar: bar(22800, 3.6, 70),
  },
  // Drawing (the-blueprints.com, with Boeing's dimensions on it), 25.3 px per metre: outline, panes, wing without winglets, nacelle, tail, gear and the
  // nose-low stance were measured. The winglet is an estimate. Nose overhang is the drawing's 4.09 m.
  b738: {
    id: 'b738', name: 'Boeing 737-800', group: 'Airliners', length: 39.47, span: 35.79, height: 12.55, wheelbase: 15.6, track: 5.72,
    noseOverhang: 4.09, oew: 41415, mtow: 79010, maxTowAngle: 78,
    fuselage: { width: 3.76, height: 4.01, centreY: 3.15, noseLen: 5.2, tailLen: 12.5, profile: [[0, 2.48, 2.52, 0.04, 2.5], [0.01, 2.44, 2.57, 0.13, 2.5], [0.02, 2.39, 2.61, 0.21, 2.5], [0.04, 2.35, 2.66, 0.31, 2.51], [0.07, 2.3, 2.7, 0.39, 2.5], [0.19, 2.2, 2.84, 0.61, 2.55], [0.38, 2.08, 3, 0.85, 2.63], [0.7, 1.93, 3.18, 1.11, 2.71], [1.09, 1.74, 3.37, 1.44, 2.8, 2, 1.95], [1.49, 1.6, 3.54, 1.71, 2.86, 2, 1.8], [1.59, 1.57, 3.59, 1.77, 2.86, 2, 1.75], [1.73, 1.51, 3.76, 1.85, 2.93, 2, 1.75], [1.88, 1.46, 3.92, 1.94, 2.99, 2, 1.8], [2.08, 1.41, 4.05, 2.05, 3.02, 2, 1.9], [2.4, 1.32, 4.21, 2.23, 3.05], [2.95, 1.21, 4.43, 2.5, 3.1], [3.54, 1.14, 4.61, 2.78, 3.12], [4.33, 1.11, 4.77, 3.14, 3.13], [5.32, 1.1, 4.92, 3.48, 3.16], [6.7, 1.1, 5.03, 3.73, 3.2], [8.48, 1.13, 5.14, 3.75, 3.27], [26.25, 1.36, 5.37, 3.75, 3.51], [27.83, 1.48, 5.39, 3.75, 3.58], [29.41, 1.7, 5.41, 3.65, 3.69], [30.99, 1.98, 5.41, 3.48, 3.83], [32.57, 2.4, 5.37, 3.08, 4.03], [34.15, 2.83, 5.3, 2.41, 4.19], [35.73, 3.31, 5.24, 1.7, 4.37], [37.11, 3.76, 5.18, 1.07, 4.51], [37.74, 4.12, 5.11, 0.67, 4.62], [38.02, 4.44, 5, 0.32, 4.72]] },
    wing: { rootLeX: 6.19, y: 2.07, rootChord: 7.71, tipChord: 1.46, sweep: 29.73, dihedral: 6, winglet: 2.4, kink: { z: 4.85, leX: 2.97, chord: 4.49 } },
    engines: { x: 3.96, y: 1.41, z: 4.85, r: 1.127, length: 4.68 },
    fin: { rootChord: 6.26, tipChord: 1.55, sweep: 40.8, tipAt: 37.6 },
    stab: { span: 14.35, rootChord: 3.83, tipChord: 0.77, sweep: 34.6, y: 4.65, dihedral: 7, rootAt: 33.78 },
    gear: { mainR: 0.565, noseR: 0.343, mainAxles: 1, axleGap: 0 },
    towbar: bar(79010, 4.58, 94),
  },
  // Small three-view of the A320 (the-blueprints.com, only 7.5 px per metre, so 0.1 m at best): outline, wing, tail, doors and engine position. The height
  // of the body follows from the published 11.76 m. The larger LEAP-1A nacelle and the sharklets are estimates.
  // Small three-view of the A320 (the-blueprints.com, only 7.5 px per metre, so 0.1 m at best): outline, wing, tail, doors and engine position. The height
  // of the body follows from the published 11.76 m. The larger LEAP-1A nacelle and the sharklets are estimates.
  a20n: {
    id: 'a20n', name: 'Airbus A320neo', group: 'Airliners', length: 37.57, span: 35.8, height: 11.76, wheelbase: 12.64, track: 7.59,
    noseOverhang: 5.07, oew: 44300, mtow: 79000, maxTowAngle: 95, limitSource: 'A320 towing procedures',
    fuselage: { width: 3.95, height: 4.14, centreY: 3.79, noseLen: 5.0, tailLen: 12.5, profile: [[0, 3.09, 3.13, 0.04, 3.11], [0.01, 3.05, 3.17, 0.13, 3.11], [0.03, 2.99, 3.24, 0.24, 3.12], [0.07, 2.92, 3.34, 0.44, 3.13], [0.14, 2.76, 3.48, 0.72, 3.13], [0.26, 2.6, 3.66, 1, 3.17], [0.45, 2.44, 3.82, 1.32, 3.21], [0.76, 2.29, 3.98, 1.72, 3.27, 2, 1.95], [1.1, 2.17, 4.14, 2.12, 3.33, 2, 1.85], [1.33, 2.1, 4.26, 2.36, 3.37, 2, 1.7], [1.5, 2.06, 4.42, 2.52, 3.45, 2, 1.6], [1.7, 2.01, 4.61, 2.68, 3.53, 2, 1.55], [1.92, 1.96, 4.81, 2.84, 3.61, 2, 1.6], [2.15, 1.92, 5, 3, 3.68, 2, 1.7], [2.45, 1.88, 5.19, 3.2, 3.7, 2, 1.85], [2.9, 1.82, 5.42, 3.44, 3.75], [3.5, 1.77, 5.6, 3.68, 3.74], [4.4, 1.73, 5.75, 3.87, 3.76], [5.4, 1.72, 5.83, 3.94, 3.78], [6.5, 1.72, 5.86, 3.95, 3.79], [25.2, 1.72, 5.86, 3.95, 3.79], [27, 1.9, 5.86, 3.95, 3.88], [29, 2.32, 5.86, 3.76, 4.13], [30.7, 2.72, 5.81, 3.4, 4.34], [32.3, 3.14, 5.74, 2.75, 4.5], [33.6, 3.49, 5.67, 2.1, 4.63], [35, 3.87, 5.58, 1.84, 4.77], [36.2, 4.22, 5.43, 1.5, 4.86], [37, 4.46, 5.27, 1.12, 4.87], [37.4, 4.67, 5.1, 0.72, 4.88], [37.55, 4.8, 4.96, 0.35, 4.88]] },
    wing: { rootLeX: 5.99, y: 2.55, rootChord: 7.18, tipChord: 1.45, sweep: 27.5, dihedral: 5.1, winglet: 2.4, kink: { z: 6.6, leX: 2.55, chord: 3.74 } },
    engines: { x: 3.86, y: 1.72, z: 5.75, r: 1.22, length: 5.05 },
    fin: { rootChord: 5.7, tipChord: 2.03, sweep: 38.6, tipAt: 34.77 },
    stab: { span: 12.45, rootChord: 4.1, tipChord: 1.2, sweep: 34.1, y: 4.65, dihedral: 6, rootAt: 31.4 },
    gear: { mainR: 0.585, noseR: 0.38, mainAxles: 1, axleGap: 0 },
    towbar: bar(79000, 4.58, 94),
  },
  // Drawing (the-blueprints.com, "777-300X"), 13.9 px per metre: outline, panes, wing with raked tip, nacelle, tail, gear and the slightly nose-low
  // stance were measured. Height stays at the published 18.5 m.
  b77w: {
    id: 'b77w', name: 'Boeing 777-300ER', group: 'Airliners', length: 73.86, span: 64.8, height: 18.5, wheelbase: 31.22, track: 10.97,
    noseOverhang: 5.89, oew: 167829, mtow: 351533, maxTowAngle: 70,
    fuselage: { width: 6.2, height: 6.2, centreY: 5.5, noseLen: 8.2, tailLen: 20, profile: [[0, 4.72, 4.75, 0.03, 4.74], [0.01, 4.65, 4.82, 0.17, 4.74], [0.03, 4.56, 4.91, 0.34, 4.74], [0.07, 4.48, 5, 0.54, 4.75], [0.13, 4.4, 5.08, 0.72, 4.76], [0.34, 4.12, 5.33, 1.09, 4.79], [0.63, 3.92, 5.57, 1.51, 4.91, 2, 1.9], [0.99, 3.76, 5.79, 1.95, 5.06, 2, 1.7], [1.31, 3.63, 6.02, 2.29, 5.16, 2, 1.45], [1.56, 3.53, 6.23, 2.55, 5.22, 2, 1.4], [1.85, 3.44, 6.49, 2.81, 5.3, 2, 1.4], [2.14, 3.34, 6.7, 3.05, 5.36, 2, 1.4], [2.57, 3.2, 6.91, 3.37, 5.37, 2, 1.5], [3.28, 3.02, 7.24, 3.92, 5.41, 2, 1.7], [4.36, 2.77, 7.61, 4.59, 5.41, 2, 1.9], [5.79, 2.52, 7.97, 5.26, 5.38], [9.02, 2.34, 8.47, 6.31, 5.41], [10.46, 2.36, 8.54, 6.31, 5.45], [54.2, 2.81, 8.99, 6.31, 5.9], [55.92, 2.92, 9.01, 6.25, 5.96], [59.36, 3.52, 8.98, 5.74, 6.25], [62.8, 4.3, 8.85, 4.69, 6.69], [64.52, 4.71, 8.7, 3.73, 6.81], [66.25, 5.12, 8.52, 2.9, 6.91], [71.41, 6.33, 7.99, 0.86, 7.2], [72.84, 6.54, 7.94, 0.23, 7.24]] },
    wing: { rootLeX: 12.29, y: 3.75, rootChord: 15.3, tipChord: 0.65, sweep: 36.14, dihedral: 7, winglet: 0, kink: { z: 9.8, leX: 5.6, chord: 8.69 }, rake: { z: 30.6, leX: -8.59, chord: 2.15 } },
    engines: { x: 8.23, y: 2.85, z: 9.75, r: 1.9, length: 6.58 },
    fin: { rootChord: 8.8, tipChord: 2.15, sweep: 44.6, tipAt: 70.95 },
    stab: { span: 21.53, rootChord: 7.18, tipChord: 2.37, sweep: 39.4, y: 6.55, dihedral: 6.8, rootAt: 62.58 },
    gear: { mainR: 0.66, noseR: 0.546, mainAxles: 3, axleGap: 1.46 },
    towbar: bar(351533, 5.6, 420),
  },
};

export const TUGS: Record<string, TugSpec> = {
  /** Open-top four-wheel-drive tractor with concrete in the body, front-wheel steering. Pull is the 5,000 lbf published for this class (Textron MA50); size and mass are estimates. */
  open5: {
    id: 'open5', name: 'Open 4WD tug, 5 t', chassis: 2600, ballast: 2400, length: 3.0, width: 1.55, height: 1.25, wheelbase: 1.95, track: 1.25, wheelR: 0.33,
    maxForce: 22240, power: 45000, maxSpeed: 6.7, brakeForce: 26000, maxSteer: 43.6, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.45, slides: true,
  },
  /** Middle size for large business jets and regional turboprops (estimate). */
  open8: {
    id: 'open8', name: 'Open 4WD tug, 8 t', chassis: 4200, ballast: 3800, length: 3.6, width: 1.8, height: 1.35, wheelbase: 2.35, track: 1.46, wheelR: 0.37,
    maxForce: 62000, power: 70000, maxSpeed: 6.7, brakeForce: 52000, maxSteer: 43.8, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.52, slides: true,
  },
  /** The same idea for narrowbody airliners; 120 kN matches the published TLD TMX-150 drawbar pull. */
  open15: {
    id: 'open15', name: 'Open 4WD tug, 15 t', chassis: 8000, ballast: 7000, length: 4.8, width: 2.2, height: 1.45, wheelbase: 3.05, track: 1.8, wheelR: 0.45,
    maxForce: 120000, power: 95000, maxSpeed: 6.5, brakeForce: 110000, maxSteer: 43.9, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.62, slides: true,
  },
  /** 45 t, 7.18 x 2.98 x 1.65 m and 330 kN published. */
  tmx450: {
    id: 'tmx450', name: 'TLD TMX-450', chassis: 37000, ballast: 8000, length: 7.18, width: 2.98, height: 1.65, wheelbase: 4.4, track: 2.35, wheelR: 0.55,
    maxForce: 330000, power: 190000, maxSpeed: 6.5, brakeForce: 320000, maxSteer: 42.2, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.72, slides: true,
  },
};
/** The green tug against the burgundy one, after how the real pair drove: a bit more power, and a bit jerkier as it comes on. The sizes of the steps are game choices. */
export const GREEN = { pull: 1.15, response: 1.6 };
/** A tug of this size in the chosen style. */
export function styledTug(s: TugSpec, style: TugStyle = 'burgundy'): TugSpec {
  if (style === 'burgundy') return s; if (style === 'white') return { ...s, style };
  return { ...s, style, response: GREEN.response, maxForce: s.maxForce * GREEN.pull, power: s.power * GREEN.pull };
}
export const tugFor = (a: AircraftSpec): TugSpec => (a.mtow > 150000 ? TUGS.tmx450 : a.mtow > 50000 ? TUGS.open15 : a.mtow > 17000 ? TUGS.open8 : TUGS.open5);

/** Friction and rolling coefficients (estimates in the usual textbook ranges). */
export const SURFACES: Record<string, Surface> = {
  dry: { id: 'dry', name: 'Dry', mu: 0.8, rolling: 0.012 },
  wet: { id: 'wet', name: 'Wet', mu: 0.5, rolling: 0.013 },
  ice: { id: 'ice', name: 'Icy', mu: 0.12, rolling: 0.011 },
};
