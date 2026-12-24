import type { Look } from '../looks.ts';

const wing = '#c3c9cf', belly = '#b9c0c8';
export const b77w: Look = {
  source: 'Outline, windshield panes, doors, cabin windows, raked wingtip, nacelle, flap track fairings and gear measured from a three-view of the 777-300ER (the-blueprints.com). Gear doors, lights, cargo door frames and fan are estimates. Paint invented.',
  base: '#f6f6f4', belly, stripe: '#7a1f3d', tail: '#7a1f3d', bellyLine: { y: 3.7, from: 9, full: 19, to: 66 },
  stripes: [{ color: '#7a1f3d', from: 12, to: 73, y: [4.5, 7.1], h: [0.12, 1.5], ease: 3.4 }, { color: '#c9a24b', from: 12, to: 73, y: [4.3, 6.1], h: [0.06, 0.25], ease: 3.4 }],
  cabin: ([[8.08, 14.8, 0.559], [15.9, 16, 0.5], [18.23, 18.3, 0.5], [19.35, 26.9, 0.582], [28.03, 28.6, 0.57], [29.7, 31.95, 0.558], [34.17, 45.1, 0.5465], [47.65, 58.3, 0.563]] as const).map(([from, to, pitch]) => ({ from, to, pitch, w: 0.25, h: 0.38, y: 5.73 + 0.01037 * from, rise: 0.01037 })),
  panes: [
    { at: [[1.27, 0.08, 'top'], [1.73, 0.89, 'top'], [2.13, 0.72, 'top'], [1.79, 0.07, 'top']], round: 0.06, rim: 0.035 },
    { at: [[2.17, 6.27], [2.53, 6.28], [2.39, 5.68], [1.94, 5.84]], round: 0.06, rim: 0.035 },
    { at: [[2.71, 6.28], [3.05, 6.23], [3.01, 5.78], [2.6, 5.67], [2.53, 5.74]], round: 0.06, rim: 0.035 },
  ],
  doors: [...[[6.75, 5.78], [17.05, 5.89], [32.9, 6.05], [46.35, 6.19], [59.65, 6.33]].map(([d, y]) => ({ d, y, w: 1.07, h: 1.88, round: 0.16 })), { d: 11.8, y: 3.78, w: 2.8, h: 1.95, side: 1 }, { d: 51.4, y: 4.16, w: 1.8, h: 1.95, side: 1 }, { d: 56.5, y: 3.95, w: 0.95, h: 1.3, side: 1 }],
  nose: { type: 'twin', w: 0.44, r: 0.14, brace: 'forward', bay: [4.9, 6.35, 1.05], doors: [{ from: 4.95, to: 6.25, drop: 0.85, lean: 6 }], lights: { n: 2, y: 2, r: 0.13 }, links: 'aft' },
  main: { w: 0.53, pair: 0.67, r: 0.17, top: [0.1, 3.6, 5.3], brace: [0, 3.2, 3], door: { l: 1.5, top: 3.4, bottom: 1.7, out: 0.5 } },
  fan: { blades: 22, carbon: true, cowl: [[0.94, 0.955], [0.8, 0.985], [0.6, 1.01], [0.4, 1.02], [0.12, 1.015], [-0.15, 0.97], [-0.4, 0.89], [-0.586, 0.8]], nozzle: [[-0.5, 0.6], [-0.75, 0.52], [-1, 0.4], [-0.98, 0.37], [-0.8, 0.38]], plug: [[-0.8, 0.3], [-1, 0.27], [-1.375, 0.005]], pylon: { l: 8.5, t: 0.75, x: -2.6 } },
  edges: { wing: 'metal' }, dorsal: { from: 58.5, up: 0.27, color: '#7a1f3d' }, flaps: { cuts: [0.45] }, stabColor: wing,
  fairings: [{ at: [35.2, 3.75, 0], size: [20, 3.05, 6.5], square: 3.2, color: belly }, { at: [41.6, 5.85, 19.2], size: [4.6, 0.75, 0.62], seg: 14, color: wing, both: true }, { at: [39.9, 5.2, 13.8], size: [4.6, 0.75, 0.62], seg: 14, color: wing, both: true }, { at: [38.4, 4.4, 8.4], size: [4.7, 0.75, 0.62], seg: 14, color: wing, both: true }],
  schemes: [{ '#7a1f3d': '#1c3a63', '#c9a24b': '#a9b8c4' }, { '#7a1f3d': '#1d5c4a', '#c9a24b': '#d8a93a' }],
};
