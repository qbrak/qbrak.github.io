import type { Look } from '../looks.ts';

export const p28a: Look = {
  source: 'Body and wing are estimates drawn to the commonly quoted length, span and height. Windows are fitted by eye.',
  base: '#f7f5ee', belly: '#2c6b4f', stripe: '#d99a2b', tail: '#2c6b4f', rim: '#3a3d41',
  bellyLine: { y: 0.86, from: 0.55, full: 2.2 },
  stripes: [{ color: '#d99a2b', from: 0.6, to: 6.9, y: [1.04, 1.24], h: [0.05, 0.05], ease: 2.2 }],
  panes: [
    { at: [[1.66, 0.022, 'top'], [1.67, 0.3, 'top'], [1.84, 0.5, 'top'], [2.3, 0.48, 'top'], [2.36, 0.022, 'top']], round: 0.05, rim: 0.015 },
    { at: [[2.34, 1.84], [3, 1.86], [3, 1.45], [2.24, 1.45]], round: 0.06 },
    { at: [[3.08, 1.86], [3.7, 1.82], [3.72, 1.46], [3.08, 1.45]], round: 0.06 },
    { at: [[3.82, 1.76], [4.2, 1.68], [4.26, 1.5], [3.82, 1.47]], round: 0.06 },
  ],
  doors: [{ d: 2.75, y: 1.35, w: 0.9, h: 0.95, side: 1 }],
  prop: { chord: 0.08, belly: 0.5, tip: 0.6, color: '#23262a', tips: '#f0efe8', spinner: [0.16, 0.3], pointed: true, park: 60 },
};
