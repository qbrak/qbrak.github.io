import type { Look } from '../looks.ts';

export const q400: Look = {
  source: 'Clearances, propeller position and tyre sizes from the Q400 airport planning manual; fuselage diameter and sections, engine axis, wing chords, tail stations from its recovery manual. Pane, spinner, intake and gear widths are measured on a head-on photo. Tail outline and jet pipe are read off a photo taken at an angle. No drawing could be fetched: the taper of the nose seen from above, and so the slope of the side panes, is checked against a flight simulator model, and the rear of the nacelle is an estimate.',
  base: '#f4f5f6', belly: '#c6ccd2', stripe: '#1f6f8b', tail: '#1f6f8b', wingColor: '#cfd4d8', nacelleColor: '#f4f5f6',
  bellyLine: { y: 1.3, from: 0.9, full: 5.5 },
  stripes: [{ color: '#1f6f8b', from: 3.6, to: 30.6, y: [1.62, 3.05], h: [0.2, 0.42], ease: 6 }, { color: '#f2a33a', from: 3.9, to: 30.6, y: [1.78, 3.31], h: [0.06, 0.1], ease: 6 }],
  panes: [
    { at: [[1.507, 0.055, 'top'], [2.024, 0.055, 'top'], [2.326, 0.69, 'top'], [1.846, 0.815, 'top']], round: 0.05, rim: 0.05 },
    { at: [[1.946, 0.9, 'top'], [2.452, 0.78, 'top'], [3.066, 2.94], [2.972, 2.5]], round: 0.06, rim: 0.05 },
  ], rim: '#c9ced2',
  cabin: [{ from: 5.6, to: 20.4, pitch: 0.787, w: 0.27, h: 0.4, y: 2.5, round: 1 }], frame: '#d9dde0',
  doors: [{ d: 4.36, y: 2.2, w: 0.76, h: 1.65, side: -1 }, { d: 4.4, y: 2.2, w: 0.52, h: 1.42, side: 1 }, { d: 21.3, y: 2.35, w: 0.61, h: 1.65, side: -1 }, { d: 21.3, y: 2.3, w: 0.61, h: 1.37, side: 1 }, { d: 23.1, y: 2.42, w: 1.3, h: 1.5, side: 1 }],
  nose: { type: 'twin', r: 0.075, spread: 0.44, bay: [1.55, 2.75, 0.42], brace: 'aft', doors: [{ from: 1.6, to: 2.15, drop: 0.2, lean: 55 }], lights: { n: 2, y: 0.72, r: 0.075 }, links: 'forward' },
  main: { top: [0.15, 2.7, 4.4], r: 0.09, spread: 0.533, vee: [0.1, 2.35, 0.36], flaps: { from: -0.1, to: 0.9, y: 2.24, half: 0.42, drop: 0.32, lean: 35 } },
  prop: { chord: 0.082, belly: 0.5, tip: 0.55, sweep: 0.045, color: '#1f2226', tips: '#e9b52c', spinner: [0.41, 0.95], spinnerColor: '#d8dcdf', feathered: true, park: 20 },
  nacelle: [[3.1, -0.93, 0.43, 0.86, -0.05, 2.6], [2.9, -0.98, 0.5, 0.92, -0.1, 2.7], [2, -1, 0.62, 0.98, -0.15, 2.8], [0.8, -1, 0.72, 1.02, -0.15, 2.8], [-1.5, -0.98, 0.7, 1.02, -0.15, 2.8], [-2.5, -0.86, 0.66, 0.96, -0.1, 2.6], [-2.75, -0.8, 0.5, 0.92, -0.12, 2.6], [-3.5, -0.52, -0.2, 0.7, -0.35, 2.4], [-3.6, -0.46, -0.27, 0.6, -0.36, 2.2]],
  edges: { wing: 'boot', tail: 'boot', depth: 0.07 }, dorsal: { from: 21.8, up: 0.24 }, flaps: { u: 0.76, cuts: [0.68] },
  fairings: [{ at: [30.6, 8.08, 0], size: [3.9, 0.5, 0.5] }, { at: [17.57, 3.3, 4.4], size: [1.15, 0.34, 0.64], color: '#1d1c1b', tilt: 43, both: true }],
  schemes: [{ '#1f6f8b': '#6a2c70', '#f2a33a': '#e8c24a' }, { '#1f6f8b': '#1f6a45', '#f2a33a': '#d9d24a' }],
};
