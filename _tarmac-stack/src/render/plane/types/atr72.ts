import type { Look } from '../looks.ts';

export const atr72: Look = {
  source: 'Length, span, height, wheelbase, track, propeller and wing area from the ATR 72-600 factsheet; engine height from its propeller-to-fuselage gap; tyre sizes from the type certificate data sheet; inner wing chord from a published redesign study. Six cockpit panes from an airworthiness directive and a parts list. Side outline, cockpit side panes, doors, cabin windows, propeller, nacelle, sponsons and tail: measured from a side drawing of the ATR 72. Body width toward the nose and tail and both gear positions are checked against a flight simulator model. The panes seen from the front are estimates.',
  base: '#f6f5f1', belly: '#f6f5f1', stripe: '#b8402c', tail: '#b8402c', wingColor: '#cdd2d6',
  bellyLine: { y: 0.69, from: 3, full: 6 },
  stripes: [{ color: '#b8402c', from: 14.5, to: 26.7, y: [0.8, 3.0], h: [0.25, 1.6], ease: 1.35 }, { color: '#e8b64c', from: 14.1, to: 26.7, y: [0.98, 3.9], h: [0.09, 0.16], ease: 1.35 }],
  panes: [
    { at: [[1.27, 0.045, 'top'], [1.72, 0.045, 'top'], [1.86, 0.66, 'top'], [1.38, 0.78, 'top']], round: 0.05, rim: 0.035 },
    { at: [[1.42, 0.86, 'top'], [1.94, 0.74, 'top'], [2.36, 2.88], [2.36, 2.36], [1.84, 2.46]], round: 0.05, rim: 0.035 },
    { at: [[2.46, 2.35], [2.46, 2.87], [2.68, 2.84], [2.86, 2.44]], round: 0.05, rim: 0.035 },
  ],
  cabin: [{ from: 5.6, to: 18.92, pitch: 0.555, w: 0.24, h: 0.4, y: 2.24, round: 0.7 }], frame: '#d9dbdc',
  doors: [{ d: 4.33, y: 1.93, w: 1.39, h: 1.74, side: -1 }, { d: 4.3, y: 2.02, w: 0.51, h: 0.91, side: 1 }, { d: 20.05, y: 2.02, w: 0.68, h: 1.72, side: -1 }, { d: 20.05, y: 2.1, w: 0.61, h: 1.22, side: 1 }],
  nose: { type: 'twin', r: 0.06, spread: 0.36, rake: 0.1, bay: [1.35, 2.55, 0.42], brace: 'aft', doors: [{ from: 1.95, to: 2.5, drop: 0.3, lean: 10 }], lights: { n: 1, y: 0.52, r: 0.065 }, links: 'forward' },
  main: { top: [0.05, 1.02, 1.5], r: 0.085, spread: 0.42, brace: [-0.75, 0.95, 1.35], color: '#c4c9cd' },
  prop: { chord: 0.085, belly: 0.55, tip: 0.5, sweep: 0.03, color: '#24272b', tips: '#f0efe8', spinner: [0.36, 0.85], spinnerColor: '#eceae4', feathered: true, park: 0 },
  nacelle: [[2.4, -0.62, 0.38, 0.76, -0.05, 2.2], [2.2, -0.76, 0.46, 0.88, -0.08, 2.3], [1.4, -0.82, 0.54, 1.0, -0.1, 2.4], [0.2, -0.78, 0.56, 1.06, -0.08, 2.4], [-1.2, -0.6, 0.5, 0.96, -0.02, 2.3], [-2.2, -0.3, 0.38, 0.62, 0.06], [-3.0, -0.02, 0.24, 0.2, 0.12]],
  edges: { wing: 'boot', tail: 'boot', depth: 0.07, from: 0.12 }, dorsal: { from: 18.9, up: 0.3, line: [[18.9, 3.4], [20, 3.62], [21.4, 3.92], [22.1, 4.3], [22.7, 4.7], [23.3, 5.12], [23.9, 5.6], [24.2, 6.05]] }, flaps: { u: 0.75, cuts: [0.68] },
  fairings: [{ at: [12.26, 0.95, 1.05], size: [6.5, 1.04, 1.34], both: true }],
  schemes: [{ '#b8402c': '#1f5f8f', '#e8b64c': '#8fc4d8' }, { '#b8402c': '#2f6b46', '#e8b64c': '#c9d64f' }],
};
