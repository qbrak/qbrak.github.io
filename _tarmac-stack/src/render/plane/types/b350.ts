import type { Look } from '../looks.ts';

export const b350: Look = {
  source: 'Body, windows, nacelles, wing, tail and nose wheel position: measured from a three-view of the B200, stretched by 0.86 m to the published length. Window count, exhausts, spinner, nose gear and its long doors, winglets and strakes: a side photo of a 350. Body widths, wing, propeller height and nose wheel agree with a flight simulator model to about 0.1 m. Main gear doors and seams are estimates.',
  base: '#fbfaf7', belly: '#fbfaf7', stripe: '#1d2024', tail: '#fbfaf7', stabColor: '#fbfaf7', tipColor: '#1d2024', bellyLine: { y: 0.9, from: 14, full: 14.1 },
  stripes: [{ color: '#1d2024', from: 0.05, to: 12.7, y: [1.45, 2.02], h: [0.05, 0.16], ease: 4 }, { color: '#c98f2b', from: 0.7, to: 12.6, y: [1.53, 2.17], h: [0.018, 0.04], ease: 4 }],
  rim: '#3a3e42', frame: '#d8dadb',
  panes: [
    { at: [[2.16, 0.03, 'top'], [2.68, 0.03, 'top'], [2.76, 0.46, 'top'], [2.32, 0.6, 'top']], round: 0.05, rim: 0.018 },
    { at: [[2.48, 2.23], [2.72, 2.47], [2.76, 2.22]], round: 0.04, rim: 0.018 },
    { at: [[2.84, 2.19], [2.84, 2.53], [3.14, 2.53], [3.27, 2.42], [3.27, 2.29], [3.14, 2.19]], round: 0.08, rim: 0.018 },
  ],
  cabin: [{ from: 4.2, to: 7.14, pitch: 0.49, w: 0.33, h: 0.34, y: 2.3, rise: -0.0135, round: 1, smooth: true }, { from: 8.77, to: 8.77, pitch: 1, w: 0.27, h: 0.27, y: 2.22, round: 1, smooth: true }],
  doors: [{ d: 7.93, y: 1.86, w: 0.68, h: 1.3, side: -1, round: 0.1 }],
  louvres: { d: 1.25, y: 1.69, n: 7, pitch: 0.04, h: 0.3 }, seams: [0.57, 2.1, 3.9, 5.3, 6.7, 8.45, 9.6, 10.9, 12.2],
  nose: { type: 'fork', rake: 0.1, brace: 'aft', bay: [0.46, 2.0, 0.34], doors: [{ from: 0.55, to: 2.0, drop: 0.24, taper: 0.72, lean: 6 }], lights: { n: 1, y: 1.0, r: 0.06 }, links: 'forward' },
  main: { top: [0.02, 1.2, 2.615], brace: [0.7, 1.1, 2.615], flaps: { from: 0.95, to: -0.2, y: 0.98, half: 0.36, drop: 0.24, lean: 4 } },
  prop: { feathered: true, chord: 0.085, belly: 0.55, tip: 0.78, color: '#202326', tips: '#e9e9e3', bands: [[0.86, 0.885], [0.91, 0.935]], spinner: [0.225, 0.62], pointed: true, park: 10 },
  nacelle: [[2.42, -0.22, 0.22, 0.48, 0, 2.1], [2.28, -0.28, 0.255, 0.58, -0.01, 2.2], [2.13, -0.47, 0.3, 0.68, -0.05, 2.4], [1.83, -0.57, 0.34, 0.75, -0.08, 2.6], [1.33, -0.61, 0.35, 0.78, -0.1, 2.7], [0.53, -0.65, 0.29, 0.78, -0.12, 2.8], [-0.27, -0.65, 0.18, 0.77, -0.15, 2.8], [-1.27, -0.63, -0.05, 0.7, -0.25, 2.6], [-1.97, -0.58, -0.28, 0.48, -0.4, 2.3], [-2.5, -0.5, -0.45, 0.08, -0.475]], nacelleTop: { color: '#1d2024', y: [-0.1, 0.05], line: '#c98f2b' },
  edges: { wing: 'boot', tail: 'boot', depth: 0.05 }, dorsal: { from: 8.6, up: 0.3, line: [[8.6, 2.62], [10.75, 2.9], [11.05, 3.1], [11.3, 3.4]] }, flaps: { u: 0.74, cuts: [0.38] },
  fairings: [{ at: [13.03, 4.24, 0], size: [2.36, 0.26, 0.34], color: '#1d2024' }],
  details: { roof: [5.7, 8.2], belly: [7.6, 9.4], gps: [4.9], beacon: { belly: 6.6 }, pitot: [[0.75, 1.24]], caps: [0.36, 0.72], wipers: [[2.17, 0.12], [2.55, 0.32]] },
  plates: [{ at: [[11.05, 1.62, 0.12], [11.75, 1.4, 0.26], [12.7, 1.56, 0.2], [12.72, 1.86, 0.08]], t: 0.03, both: true }],
  schemes: [{ '#1d2024': '#20406b', '#c98f2b': '#9fb2c2' }, { '#1d2024': '#6d1f2f', '#c98f2b': '#b99a5b' }, { '#fbfaf7': '#e9e2d2', '#1d2024': '#3a2c25' }],
};
