import type { Look } from '../looks.ts';

const wing = '#c3c9cf';
export const b738: Look = {
  source: 'Outline, windshield panes, doors, cabin windows, nacelle, flap track fairings and gear measured from a three-view with Boeing\'s dimensions on it (the-blueprints.com). Winglets, gear doors, lights and fan are estimates. Paint invented.',
  base: '#f8f7f3', belly: '#c4cad1', stripe: '#e2602a', tail: '#e2602a', bellyLine: { y: 1.75, from: 5, full: 11, to: 33 },
  stripes: [{ color: '#e2602a', from: 9, to: 38, y: [2.75, 4.7], h: [0.05, 0.75], ease: 3 }, { color: '#2b3a4a', from: 9, to: 38, y: [2.6, 4.2], h: [0.05, 0.22], ease: 3 }],
  cabin: [{ from: 5.63, to: 13.02, pitch: 0.528, w: 0.24, h: 0.34, y: 3.57, rise: 0.0133 }, { from: 14.14, to: 14.2, pitch: 0.5, w: 0.24, h: 0.34, y: 3.68 }, { from: 15.18, to: 16.17, pitch: 0.495, w: 0.24, h: 0.34, y: 3.7, rise: 0.0133 }, { from: 16.72, to: 17.68, pitch: 0.96, w: 0.24, h: 0.34, y: 3.72, rise: 0.0133 }, { from: 18.27, to: 30.4, pitch: 0.5274, w: 0.24, h: 0.34, y: 3.74, rise: 0.0133 }],
  // The sill drops from the front pane to the second and climbs again on the third: the 737's V.
  panes: [
    { at: [[1.55, 0.06, 'top'], [1.95, 0.8, 'top'], [2.24, 0.69, 'top'], [1.85, 0.05, 'top']], round: 0.05, rim: 0.03 },
    { at: [[2.06, 3.53], [2.27, 3.84], [2.63, 3.84], [2.54, 3.46], [2.43, 3.36]], round: 0.04, rim: 0.03 },
    { at: [[2.75, 3.88], [3.27, 3.88], [3.3, 3.71], [3.27, 3.61], [2.63, 3.4], [2.56, 3.52]], round: 0.04, rim: 0.03 },
  ],
  doors: [{ d: 5.02, y: 3.42, w: 0.86, h: 1.72, side: -1, round: 0.15 }, { d: 4.68, y: 3.41, w: 0.76, h: 1.65, side: 1, round: 0.15 }, { d: 31.9, y: 3.77, w: 0.76, h: 1.66, round: 0.15 }, { d: 16.72, y: 3.57, w: 0.53, h: 0.97 }, { d: 17.68, y: 3.58, w: 0.53, h: 0.97 }, { d: 8.54, y: 1.78, w: 1.24, h: 1, side: 1 }, { d: 27.97, y: 2.1, w: 1.24, h: 1, side: 1 }],
  nose: { type: 'twin', w: 0.2, brace: 'forward', bay: [2.42, 4.3, 0.76], doors: [{ from: 2.45, to: 3.95, drop: 0.42, lean: 8 }], lights: { n: 1, y: 0.98, r: 0.09 }, links: 'aft' },
  main: { w: 0.42, pair: 0.43, top: [0.1, 1.95, 2.75], brace: [0, 1.75, 1.6] },
  fan: { blades: 24, flat: 0.17, cowl: [[0.94, 0.955], [0.86, 0.99], [0.7, 1.015], [0.42, 1.02], [0.1, 0.985], [-0.2, 0.9], [-0.45, 0.79], [-0.62, 0.71]], nozzle: [[-0.55, 0.5], [-0.72, 0.455], [-0.9, 0.35], [-1, 0.3], [-0.98, 0.27], [-0.8, 0.28]], plug: [[-0.75, 0.2], [-0.95, 0.17], [-1.1, 0.005]], pylon: { l: 5.6, t: 0.55, x: -1.57 } },
  edges: { wing: 'metal' }, dorsal: { from: 28.7, up: 0.26, ease: 1.3, color: '#e2602a' }, flaps: { cuts: [0.38] }, stabColor: wing,
  fairings: [{ at: [18, 2.05, 0], size: [10.1, 1.9, 3.9], square: 2.7, color: '#c4cad1' }, { at: [21.8, 2.82, 8.97], size: [3.05, 0.46, 0.42], color: wing, both: true }, { at: [21, 2.48, 6.4], size: [3.3, 0.46, 0.42], color: wing, both: true }, { at: [20.3, 2.2, 4.27], size: [3.1, 0.42, 0.4], color: wing, both: true }],
  schemes: [{ '#e2602a': '#15736e', '#2b3a4a': '#e6b93f' }, { '#e2602a': '#2a4f9e', '#2b3a4a': '#c2343c' }],
};
