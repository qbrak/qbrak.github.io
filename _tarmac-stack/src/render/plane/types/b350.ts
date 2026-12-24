import type { Look } from '../looks.ts';

export const b350: Look = {
  source: 'No drawing was available. Length, span, height, track, tail span, propeller (Beechcraft 350i specification) and tyre sizes (vseaviation.com) are published; nose, windows, nacelles, gear doors and wheelbase are estimates.',
  base: '#fbfaf7', belly: '#30363d', stripe: '#c09a4a', tail: '#fbfaf7', stabColor: '#fbfaf7', bellyLine: { y: 1.62, from: 0.35, full: 3.2 },
  stripes: [{ color: '#c09a4a', from: 0.7, to: 13.2, y: [1.62, 2.2], h: [0.03, 0.045], ease: 5 }, { color: '#5b6570', from: 1.6, to: 13.2, y: [1.7, 2.28], h: [0.014, 0.025], ease: 5 }],
  rim: '#3a3e42', frame: '#d8dadb',
  panes: [
    { at: [[2.51, 0.035, 'top'], [3.08, 0.035, 'top'], [3.18, 0.465, 'top'], [2.7, 0.565, 'top']], round: 0.05, rim: 0.018 },
    { at: [[2.8, 2.21], [3.24, 2.55], [3.28, 2.2]], round: 0.05, rim: 0.018 },
    { at: [[3.36, 2.2], [3.33, 2.55], [3.66, 2.55], [3.74, 2.21]], round: 0.09, rim: 0.018 },
  ],
  cabin: [{ from: 4.45, to: 9.35, pitch: 0.7, w: 0.4, h: 0.42, y: 2.22, round: 1, smooth: true }],
  doors: [{ d: 9.35, y: 1.88, w: 0.7, h: 1.3, side: -1, round: 0.12 }, { d: 1.1, y: 1.68, w: 0.6, h: 0.3, round: 0.06 }],
  nose: { type: 'fork', rake: -0.05, brace: 'aft', bay: [1.92, 2.82, 0.3], doors: [{ from: 2.15, to: 2.82, drop: 0.32, lean: 8 }], lights: { n: 2, y: 0.8, r: 0.07 }, links: 'forward' },
  main: { top: [0.02, 1.45, 2.615], brace: [0.85, 1.35, 2.615], door: { l: 0.8, top: 1.3, bottom: 0.8, out: 0.36 } },
  prop: { feathered: true, chord: 0.078, belly: 0.6, tip: 0.72, color: '#202326', tips: '#f2f2ec', spinner: [0.2, 0.44], park: 45 },
  nacelle: [[1.86, -0.33, 0.22, 0.48, -0.02], [1.79, -0.42, 0.28, 0.62, -0.04], [1.5, -0.47, 0.36, 0.76, -0.05, 2.3], [0.9, -0.5, 0.42, 0.86, -0.05, 2.5], [0, -0.51, 0.43, 0.88, -0.05, 2.6], [-1, -0.44, 0.38, 0.82, -0.05, 2.4], [-1.8, -0.28, 0.2, 0.54, -0.04], [-2.4, -0.1, 0.05, 0.16]], nacelleColor: '#fbfaf7',
  edges: { wing: 'boot', tail: 'boot', depth: 0.05 }, dorsal: { from: 9.4, up: 0.28 }, flaps: { u: 0.74, cuts: [0.38] },
  fairings: [{ at: [4.5, 2.79, 0], size: [0.3, 0.16, 0.03] }, { at: [12.2, 1.82, 0], size: [1.7, 0.5, 0.05] }],
};
