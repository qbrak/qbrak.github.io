import type { Look } from '../looks.ts';

export const c750: Look = {
  source: 'Body, windshield, doors, engines, wing and tail measured off a three-view drawing at the-blueprints.com. Body widths, engine and tail positions agree with a flight simulator model. Gear doors, leg details and paint are estimates.',
  base: '#f6f6f4', belly: '#343a42', stripe: '#a8203a', tail: '#f6f6f4', bellyLine: { y: 1.35, from: 3.2, full: 7.5 },
  stripes: [{ color: '#a8203a', from: 3.4, to: 17.6, y: [1.5, 2.5], h: [0.03, 0.12], ease: 2.6 }, { color: '#343a42', from: 3.2, to: 17.6, y: [1.42, 2.36], h: [0.03, 0.1], ease: 2.6 }],
  panes: [
    { at: [[2.04, 0.035, 'top'], [2.64, 0.035, 'top'], [2.72, 0.25, 'top'], [2.84, 0.5, 'top'], [2.44, 2.09], [2.16, 0.42, 'top']], round: 0.07, rim: 0.03 },
    { at: [[2.56, 2.1], [2.91, 2.49], [3.1, 2.5], [2.88, 2.1]], round: 0.05 },
    { at: [[2.98, 2.1], [3.2, 2.47], [3.36, 2.47], [3.36, 2.1]], round: 0.05 },
  ],
  cabin: [{ from: 5.35, to: 9.09, pitch: 0.748, w: 0.29, h: 0.39, y: 2.36, round: 0.8, rise: 0.022 }],
  doors: [{ d: 4.61, y: 1.88, w: 0.68, h: 1.52, side: -1 }, { d: 1.4, y: 1.55, w: 0.7, h: 0.38, round: 0.06 }],
  nose: { type: 'twin', rake: -0.02, bay: [1.62, 2.55, 0.42], doors: [{ from: 1.66, to: 2.45, drop: 0.3, lean: 14 }], lights: { n: 2, y: 0.6, r: 0.07 }, links: 'forward', brace: 'aft', r: 0.055 },
  main: { top: [0.15, 1, 1.25], trail: 0.3, door: { l: 0.62, top: 1, bottom: 0.42, out: 0.36 } },
  fan: { cowl: [[0.95, 0.955], [0.86, 0.995], [0.55, 1.03], [0.1, 1.04], [-0.35, 1.0], [-0.65, 0.92], [-0.98, 0.7]], nozzle: [[-0.7, 0.66], [-0.9, 0.62], [-1.0, 0.6], [-0.97, 0.56], [-0.8, 0.56]], plug: [[-0.7, 0.3], [-0.85, 0.2], [-0.97, 0.005]], pylon: { l: 4.4, t: 0.34, x: -0.27 } },
  edges: { wing: 'metal', tail: 'metal', depth: 0.045 }, flaps: { from: 0.12, u: 0.78, cuts: [0.1, 0.45, 0.82] },
  dorsal: { from: 13.1, up: 0.22 },
  fairings: [{ at: [19.5, 5.31, 0], size: [3.7, 0.86, 0.46], tilt: 4 }, { at: [21.4, 5.25, 0], size: [1.3, 0.13, 0.13] }, { at: [12.9, 2.32, 1.68], size: [3.7, 0.62, 0.9], both: true }],
  schemes: [{ '#343a42': '#1c3557', '#a8203a': '#b8a06a' }, { '#343a42': '#4b2b2a', '#a8203a': '#c99a4b' }],
};
