import { clamp, rad } from './math.ts';
import type { AircraftSpec } from './specs.ts';
import type { Towbar } from './towbar.ts';

/** Ground power cart: a generator on a four-wheel trailer. The drawbar turns the front axle. All sizes and weights are estimates from a photo. */
export const CART: AircraftSpec = {
  id: 'cart', name: 'Ground power cart', group: 'Pistons', length: 2.7, span: 1.3, height: 1.75, wheelbase: 1.7, track: 1.12, noseOverhang: 0.5, oew: 1900, mtow: 1900, maxTowAngle: 72, noseShare: 0.48,
  fuselage: { width: 1, height: 1.1, centreY: 1, noseLen: 0.5, tailLen: 0.5 }, wing: { rootLeX: 0, y: 1, rootChord: 0, tipChord: 0, sweep: 0, dihedral: 0, winglet: 0 },
  engines: { x: 0, y: 1, z: 0, r: 0, length: 0 }, fin: { rootChord: 0, tipChord: 0, sweep: 0 }, stab: { span: 0, rootChord: 0, tipChord: 0, sweep: 0, y: 1 },
  gear: { mainR: 0.29, noseR: 0.29, mainAxles: 1, axleGap: 0 }, towbar: { length: 1.3, mass: 25, eyeBore: 0.064, pinAxial: 60000, pinTurn: 60000 },
  cart: [{ name: 'trailer', from: [-0.5, 0.3, -0.65], to: [2.2, 0.6, 0.65] }, { name: 'generator', from: [-0.36, 0.6, -0.52], to: [1.96, 1.74, 0.52] }],
};
/** Where the cable leaves the cart, in its own frame. */
export const OUTLET = { x: -0.5, y: 0.85, z: 0 };
/** Sharpest turn of the front axle that the backing help asks for, radians, and how fast it may change, radians per metre of travel. */
const BEND = 0.5, EASE = 0.3;
/**
 * Steering for backing up with a cart on the rear hitch. `want` is where the cart should go, -1..1, positive to the left as seen
 * looking the way it is moving; the answer is the tug's steering, -1..1.
 *
 * Going back, both the drawbar and the front axle run away from straight by themselves. The gains put them back within a few
 * metres of travel: the rolling geometry of `predictPath`, taken as straight lines near the middle, with both angles fed back.
 * The tug can only turn so sharply, so the bend it aims for has to change gently or the drawbar gets away from it.
 */
export class BackSteer {
  private bend = 0;
  constructor(readonly bar: Towbar) {}
  /** Take over from wherever the cart stands now. */
  reset() { this.bend = clamp(this.bar.aircraft.steer, -BEND, BEND); }
  steer(want: number, metres: number): number {
    const { bar } = this, s = bar.tug.spec, a = 1 / bar.aircraft.spec.wheelbase, b = 1 / bar.spec.length, r = s.length / 2 + 0.12 - s.wheelbase / 2, c = r * b, p = 0.8, q = 1;
    const S = a + b + p + q, D = p * q - a * b, g1 = (D + a * S) / (b + a * c), g2 = (S - c * g1) / (c + 1), step = EASE * Math.abs(metres);
    this.bend += clamp(-clamp(want, -1, 1) * BEND - this.bend, -step, step);
    const d = this.bend, k = a * Math.sin(d), f = -Math.asin(clamp(a * Math.sin(d) / b, -1, 1)) - r * k;
    return clamp(Math.atan((k - g1 * (bar.aircraft.steer - d) - g2 * (bar.tugAngle - f)) * s.wheelbase) / rad(s.maxSteer), -1, 1);
  }
}
