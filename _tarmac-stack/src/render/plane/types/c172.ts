import type { Look } from '../looks.ts';

export const c172: Look = {
  source: 'Body and wing are estimates drawn to the published length, span and height. Windows are fitted by eye.',
  base: '#f6f5f0', belly: '#1f5a8a', stripe: '#b8322a', tail: '#1f5a8a', rim: '#3a3d41',
  bellyLine: { y: 0.9, from: 0.55, full: 2.2 },
  stripes: [{ color: '#b8322a', from: 0.6, to: 7.8, y: [1.12, 1.4], h: [0.05, 0.06], ease: 2.2 }],
  panes: [
    { at: [[1.55, 0.022, 'top'], [1.56, 0.3, 'top'], [1.72, 0.47, 'top'], [2.1, 0.46, 'top'], [2.16, 0.022, 'top']], round: 0.05, rim: 0.015 },
    { at: [[2.16, 1.98], [2.95, 2], [2.95, 1.42], [2.12, 1.42]], round: 0.06 },
    { at: [[3.04, 1.98], [3.7, 1.97], [3.72, 1.44], [3.04, 1.42]], round: 0.06 },
    { at: [[3.82, 1.86], [4.35, 1.8], [4.45, 1.5], [3.82, 1.46]], round: 0.07 },
  ],
  doors: [{ d: 2.6, y: 1.35, w: 0.95, h: 1.15, side: 1 }, { d: 2.6, y: 1.35, w: 0.95, h: 1.15, side: -1 }],
  prop: { chord: 0.08, belly: 0.5, tip: 0.6, color: '#23262a', tips: '#f0efe8', spinner: [0.16, 0.3], pointed: true, park: 60 },
};
