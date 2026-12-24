import type { Look } from '../looks.ts';
import type { Door } from '../skin.ts';

const hatch = (d0: number, d1: number, y0: number, y1: number, side?: 1 | -1): Door => ({ d: 0, y: 0, w: 0, h: 0, round: 0.07, side, at: [[d0, y0], [d0, y1], [d1, y1], [d1, y0]] });
export const c208: Look = {
  source: 'Body, windows, doors, wing, tail and gear position measured from the Wikimedia three-view of the 208B (Caravan three views.png), scaled to the published length, height, wheelbase, span and track. Body and wing height checked against a flight simulator model. Nose leg details, exhaust and intake depth estimated from photos.',
  base: '#f6f4ee', belly: '#1f3f6e', stripe: '#d9822b', tail: '#1f3f6e', wingColor: '#f6f4ee',
  bellyLine: { y: 1.2, from: 0.7, full: 2.2 }, stripes: [{ color: '#d9822b', from: 0.9, to: 12.4, y: [1.3, 2.05], h: [0.09, 0.14], ease: 3 }],
  panes: [
    { at: [[2.35, 0.025, 'top'], [3.2, 0.025, 'top'], [3.2, 0.5, 'top'], [3.41, 2.28], [2.95, 1.83], [2.76, 1.81], [2.55, 1.88], [2.38, 0.5, 'top']], round: 0.07 },
    { at: [[3.29, 1.83], [3.62, 2.2], [3.83, 2.15], [3.83, 1.83]], round: 0.05 },
  ],
  cabin: [[4.2, 0.36], [4.88, 0.51], [5.73, 0.51], [6.59, 0.51], [7.23, 0.51], [7.83, 0.51], [8.46, 0.51]].map(([d, w]) => ({ from: d, to: d, pitch: 1, w, h: 0.345, y: 1.98, round: 0.35 })), frame: '#dcdcd6',
  doors: [
    { d: 0, y: 0, w: 0, h: 0, round: 0.08, at: [[3.05, 1.1], [3.05, 1.72], [3.58, 2.3], [3.9, 2.24], [3.9, 1.22], [3.8, 1.1]] },
    hatch(6.9, 8.16, 1.74, 2.38, -1), hatch(6.9, 8.16, 1.07, 1.73, -1), hatch(7.19, 7.87, 1.74, 2.36, 1), hatch(7.19, 7.87, 1.07, 1.73, 1),
    // Cowling side panel.
    hatch(0.95, 2.24, 1.28, 1.86),
  ],
  nose: { type: 'fork', r: 0.055, links: 'forward', chrome: 0.5, brace: 'none' },
  main: { top: [0, 1, 0.75], bend: [0, 1.0, 1.1], spring: true, flat: 0.36, r: 0.055, color: '#f6f4ee' },
  prop: { chord: 0.075, belly: 0.6, tip: 0.8, spinner: [0.25, 0.62], feathered: true, color: '#1f2226', tips: '#eeeee8' },
  dorsal: { from: 9.05, up: 0.37 }, flaps: { cuts: [0.68] }, edges: { wing: 'boot', tail: 'boot', depth: 0.05 },
  fairings: [{ at: [5.3, 1, 0.74], size: [1.05, 0.34, 0.42], both: true }, { at: [1.6, 0.92, 0], size: [1.35, 0.4, 0.36] }, { at: [4.6, 1.18, 0.86], size: [0.42, 0.22, 0.12], both: true }],
  schemes: [{ '#1f3f6e': '#7a2430', '#d9822b': '#c8a65a' }, { '#1f3f6e': '#2a5b43', '#d9822b': '#e4c33f' }, { '#1f3f6e': '#2c2f34', '#d9822b': '#c23a2c' }],
};
