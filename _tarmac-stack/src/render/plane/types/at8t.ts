import type { Look } from '../looks.ts';

export const at8t: Look = {
  source: 'Side outline, cabin, fin, main and tail gear positions measured from a side photo (VH-OUM, Wikimedia) scaled to the published length. Tyre sizes, propeller and wing area from airtractor.com and the FAA type certificate. Widths, tailplane and window frames are estimated.',
  base: '#f3b61f', belly: '#f3b61f', stripe: '#1d3f8a', tail: '#f3b61f', wingColor: '#f3b61f', bellyLine: { y: 0, from: 50, full: 60 },
  stripes: [{ color: '#1d3f8a', from: 0.95, to: 10.4, y: [2.16, 2.36], h: [0.16, 0.09], ease: 1 }], glare: { from: 0.75, to: 4.86, w: 0.6 },
  panes: [
    { at: [[4.88, 0.03, 'top'], [5.36, 0.03, 'top'], [5.36, 0.3, 'top'], [4.92, 0.34, 'top']], round: 0.03 },
    { at: [[4.95, 0.39, 'top'], [5.36, 0.35, 'top'], [5.3, 3.12], [5.1, 2.86], [4.98, 2.84]], round: 0.03 },
    { at: [[5.18, 2.76], [5.4, 3.16], [5.5, 3.27], [5.95, 3.24], [6, 2.76]], round: 0.06 },
    { at: [[6.12, 2.8], [6.1, 3.16], [6.35, 3.06], [6.55, 2.82]], round: 0.05 },
  ],
  doors: [{ d: 0, y: 0, w: 0, h: 0, round: 0.06, at: [[5.1, 2.3], [5.1, 2.72], [5.44, 3.33], [6.03, 3.3], [6.05, 2.3]] }],
  main: { top: [0, 1.4, 0.2], bend: [0, 1.16, 0.6], spring: true, flat: 0.22, r: 0.045, color: '#f3b61f' },
  prop: { chord: 0.06, belly: 0.5, tip: 0.75, spinner: [0.225, 0.575], feathered: true, color: '#202327', tips: '#e8c21c' },
  struts: [{ a: [9.55, 1.72, 0.12], b: [9.75, 2.17, 1.5], w: 0.09, t: 0.035, both: true }, { a: [9.95, 1.78, 0.1], b: [10.02, 2.17, 1.5], w: 0.07, t: 0.03, both: true }],
  inside: { rows: 1, seat: 5.75, from: 5.0, to: 6.4, color: '#4a4d50' },
  // Where the legs come out, ahead of the wing.
  flaps: { cuts: [0.55] }, fairings: [{ at: [3.15, 1.24, 0.46], size: [1.15, 0.4, 0.32], both: true, tilt: -14 }],
  schemes: [{ '#f3b61f': '#f2f1ec', '#1d3f8a': '#b3262b' }, { '#f3b61f': '#f4f2ea', '#1d3f8a': '#2c6a3f' }],
};
