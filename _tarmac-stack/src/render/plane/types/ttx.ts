import type { Look } from '../looks.ts';

export const ttx: Look = {
  source: 'Outline, windows, intakes, wheel fairings and nose leg were measured in a photo of a Columbia 400 (the same airframe), with a camera fitted to the published length, span, height, wheelbase, track and propeller; good to about 5 to 10 cm. Body widths, tailplane and front view are estimates.',
  base: '#f3f3ef', belly: '#343a42', stripe: '#b3242b', tail: '#b3242b', rim: '#3a3d41',
  bellyLine: { y: 0.98, from: 0.6, full: 3 },
  stripes: [{ color: '#b3242b', from: 0.75, to: 7.3, y: [1.06, 1.38], h: [0.03, 0.13], ease: 2.6 }, { color: '#8d949c', from: 0.75, to: 7.3, y: [1.025, 1.265], h: [0.018, 0.05], ease: 2.6 }],
  panes: [
    { at: [[1.55, 0, 'top'], [1.58, 0.2, 'top'], [1.72, 0.41, 'top'], [1.98, 1.505], [2.24, 1.48], [2.3, 1.74], [2.27, 1.87], [2.24, 0.3, 'top'], [2.23, 0, 'top']], round: 0.05, rim: 0.015 },
    { at: [[2.42, 1.87], [2.7, 1.89], [3.03, 1.87], [3.07, 1.8], [3, 1.48], [2.4, 1.49], [2.37, 1.56]], round: 0.06 },
    { at: [[3.35, 1.86], [3.56, 1.82], [3.73, 1.7], [3.8, 1.56], [3.76, 1.49], [3.32, 1.48], [3.31, 1.62]], round: 0.06 },
  ],
  doors: [{ d: 2.72, y: 1.55, w: 0.86, h: 0.74, round: 0.08 }, { d: 4.05, y: 1.42, w: 0.4, h: 0.45, round: 0.06, side: -1 }],
  nose: { type: 'fork', r: 0.03, chrome: 0.75, brace: 'none', links: 'aft', sleeve: { l: 0.26, w: 0.12, to: 0.48 }, spat: { l: 0.92, h: 0.325, w: 0.225, y: 0.258, aft: 0.11 } },
  main: { spring: true, top: [0.06, 0.74, 0.46], r: 0.05, color: '#f3f3ef', spat: { l: 1.02, h: 0.33, w: 0.25, y: 0.245, aft: 0.13 } },
  prop: { chord: 0.085, belly: 0.55, tip: 0.72, sweep: 0.012, color: '#1f2225', tips: '#f0efe8', spinner: [0.205, 0.41], spinnerColor: '#f3f3ef', pointed: true, park: 35 },
  dorsal: { from: 5.2, up: 0.4, line: [[5.2, 1.615], [5.6, 1.605], [5.85, 1.645], [6.05, 1.73], [6.2, 1.83], [6.32, 1.94], [6.42, 2.02], [6.62, 2.02]] },
  flaps: { u: 0.77, from: 0.12, cuts: [0.55] },
  fairings: [{ at: [3.65, 0.9, 0.52], size: [1.1, 0.17, 0.26], both: true }],
  schemes: [{ '#b3242b': '#1f4e8c', '#343a42': '#1b2f4d' }, { '#b3242b': '#d98a1f', '#343a42': '#2c2f33' }],
};
