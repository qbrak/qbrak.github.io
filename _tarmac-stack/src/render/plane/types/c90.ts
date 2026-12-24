import type { Look } from '../looks.ts';

export const c90: Look = {
  source: 'No drawing was available. Length, span, height, wheelbase, track, tail span, propeller (flyradius.com) and tyre sizes (vseaviation.com) are published; nose, windows, nacelles, gear doors and tail shape are estimates.',
  base: '#f7f6f1', belly: '#8f1f2b', stripe: '#b9a27a', tail: '#8f1f2b', stabColor: '#f7f6f1', bellyLine: { y: 1.24, from: 0.9, full: 3.4 },
  stripes: [{ color: '#b9a27a', from: 1.5, to: 10.5, y: [1.38, 2.02], h: [0.03, 0.05], ease: 3 }, { color: '#8f1f2b', from: 2.2, to: 10.6, y: [1.31, 1.92], h: [0.02, 0.1], ease: 3 }],
  rim: '#3a3e42', frame: '#d8dadb',
  panes: [
    { at: [[2.43, 0.035, 'top'], [3.0, 0.035, 'top'], [3.1, 0.465, 'top'], [2.62, 0.565, 'top']], round: 0.05, rim: 0.018 },
    { at: [[2.72, 2.13], [3.16, 2.47], [3.2, 2.12]], round: 0.05, rim: 0.018 },
    { at: [[3.28, 2.12], [3.25, 2.47], [3.58, 2.47], [3.66, 2.13]], round: 0.09, rim: 0.018 },
  ],
  cabin: [{ from: 4.32, to: 7.2, pitch: 0.72, w: 0.4, h: 0.42, y: 2.14, round: 1, smooth: true }],
  doors: [{ d: 7.2, y: 1.8, w: 0.7, h: 1.24, side: -1, round: 0.12 }, { d: 1.1, y: 1.6, w: 0.6, h: 0.3, round: 0.06 }],
  nose: { type: 'fork', rake: -0.05, brace: 'aft', bay: [1.72, 2.62, 0.3], doors: [{ from: 1.95, to: 2.62, drop: 0.3, lean: 8 }], lights: { n: 2, y: 0.74, r: 0.065 }, links: 'forward' },
  main: { top: [0.02, 1.3, 1.94], trail: 0, brace: [0.8, 1.25, 1.94], door: { l: 0.75, top: 1.18, bottom: 0.72, out: 0.2 } },
  prop: { feathered: true, chord: 0.075, belly: 0.6, tip: 0.72, color: '#24272b', tips: '#f2f2ec', spinner: [0.18, 0.4], park: 45 },
  nacelle: [[1.66, -0.3, 0.2, 0.44, -0.02], [1.6, -0.38, 0.25, 0.56, -0.04], [1.35, -0.43, 0.32, 0.7, -0.05, 2.3], [0.8, -0.46, 0.38, 0.8, -0.05, 2.5], [0, -0.47, 0.39, 0.82, -0.05, 2.6], [-0.9, -0.4, 0.34, 0.76, -0.05, 2.4], [-1.6, -0.24, 0.2, 0.52, -0.02], [-2.1, -0.08, 0.06, 0.16]],
  edges: { wing: 'boot', tail: 'boot', depth: 0.05 }, dorsal: { from: 6.9, up: 0.3 }, flaps: { u: 0.74, cuts: [0.42] },
  fairings: [{ at: [4.4, 2.71, 0], size: [0.3, 0.16, 0.03] }, { at: [9.95, 1.72, 0], size: [1.4, 0.34, 0.05] }],
};
