import type { Look } from '../looks.ts';

export const atr72: Look = {
  source: 'Length, span, height, wheelbase, track, propeller and wing area from the ATR 72-600 factsheet; engine height from its propeller-to-fuselage gap; tyre sizes from the type certificate data sheet; inner wing chord from a published redesign study. Six cockpit panes from an airworthiness directive and a parts list. No drawing could be fetched, so the nose outline, pane corners, nose gear position, nacelle, sponsons and tail outline are estimates.',
  base: '#f6f5f1', belly: '#f6f5f1', stripe: '#b8402c', tail: '#b8402c', wingColor: '#cdd2d6',
  bellyLine: { y: 0.69, from: 3, full: 6 },
  stripes: [{ color: '#b8402c', from: 14.5, to: 26.7, y: [0.8, 3.0], h: [0.25, 1.6], ease: 1.35 }, { color: '#e8b64c', from: 14.1, to: 26.7, y: [0.98, 3.9], h: [0.09, 0.16], ease: 1.35 }],
  panes: [
    { at: [[1.3, 0.045, 'top'], [1.79, 0.045, 'top'], [2.027, 0.7, 'top'], [1.417, 0.79, 'top']], round: 0.05, rim: 0.035 },
    { at: [[1.462, 0.88, 'top'], [2.128, 0.78, 'top'], [2.5, 2.9], [2.3, 2.37]], round: 0.05, rim: 0.035 },
    { at: [[2.4, 2.37], [2.6, 2.89], [2.98, 2.8], [2.94, 2.4]], round: 0.06, rim: 0.035 },
  ],
  cabin: [{ from: 5.9, to: 20.2, pitch: 0.79, w: 0.27, h: 0.38, y: 2.26, round: 0.7 }], frame: '#d9dbdc',
  doors: [{ d: 4.35, y: 1.98, w: 1.27, h: 1.52, side: -1 }, { d: 4.3, y: 2.02, w: 0.51, h: 0.91, side: 1 }, { d: 21.2, y: 2.12, w: 0.75, h: 1.7, side: -1 }, { d: 21.2, y: 2.1, w: 0.61, h: 1.22, side: 1 }],
  nose: { type: 'twin', r: 0.06, spread: 0.36, rake: 0.1, bay: [1.35, 2.55, 0.42], brace: 'aft', doors: [{ from: 1.95, to: 2.5, drop: 0.3, lean: 10 }], lights: { n: 1, y: 0.52, r: 0.065 }, links: 'forward' },
  main: { top: [0.05, 1.02, 1.5], r: 0.085, spread: 0.42, brace: [-0.75, 0.95, 1.35], color: '#c4c9cd' },
  prop: { chord: 0.085, belly: 0.55, tip: 0.5, sweep: 0.03, color: '#24272b', tips: '#f0efe8', spinner: [0.36, 0.85], spinnerColor: '#eceae4', feathered: true, park: 0 },
  nacelle: [[2.4, -0.62, 0.38, 0.76, -0.05, 2.2], [2.2, -0.76, 0.46, 0.88, -0.08, 2.3], [1.4, -0.82, 0.54, 1.0, -0.1, 2.4], [0.2, -0.78, 0.56, 1.06, -0.08, 2.4], [-1.2, -0.6, 0.5, 0.96, -0.02, 2.3], [-2.2, -0.3, 0.38, 0.62, 0.06], [-3.0, -0.02, 0.24, 0.2, 0.12]],
  edges: { wing: 'boot', tail: 'boot', depth: 0.07, from: 0.12 }, dorsal: { from: 18.9, up: 0.3 }, flaps: { u: 0.75, cuts: [0.68] },
  fairings: [{ at: [11.7, 1.0, 1.05], size: [4.4, 0.86, 1.3], both: true }, { at: [13.3, 1.0, 1.05], size: [4.8, 0.88, 1.34], both: true }, { at: [25.9, 7.38, 0], size: [2.9, 0.42, 0.42] }],
};
