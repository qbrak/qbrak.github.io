import type { Look } from '../looks.ts';

export const c90: Look = {
  source: 'Nose, windshield, body section and nacelle shape: the B200 three-view, since both share them. Length, span, height, wheelbase, track, tail span, propeller (flyradius.com) and tyre sizes (vseaviation.com) are published. Tail cone, fin, engine position, windows and gear doors are estimates, checked against King Airs in the back of one photo.',
  base: '#f7f6f1', belly: '#8f1f2b', stripe: '#b9a27a', tail: '#8f1f2b', stabColor: '#f7f6f1', bellyLine: { y: 1.22, from: 0.3, full: 2.6 },
  stripes: [{ color: '#b9a27a', from: 0.9, to: 10.2, y: [1.42, 2.02], h: [0.03, 0.05], ease: 3 }, { color: '#8f1f2b', from: 1.2, to: 10.2, y: [1.34, 1.92], h: [0.02, 0.1], ease: 3 }],
  rim: '#3a3e42', frame: '#d8dadb',
  panes: [
    { at: [[2.16, 0.03, 'top'], [2.68, 0.03, 'top'], [2.76, 0.46, 'top'], [2.32, 0.6, 'top']], round: 0.05, rim: 0.018 },
    { at: [[2.48, 2.18], [2.72, 2.42], [2.76, 2.17]], round: 0.04, rim: 0.018 },
    { at: [[2.84, 2.15], [2.84, 2.49], [3.14, 2.49], [3.27, 2.38], [3.27, 2.25], [3.14, 2.15]], round: 0.08, rim: 0.018 },
  ],
  cabin: [{ from: 4.05, to: 5.7, pitch: 0.55, w: 0.34, h: 0.35, y: 2.27, round: 1, smooth: true }, { from: 7.05, to: 7.05, pitch: 1, w: 0.26, h: 0.26, y: 2.18, round: 1, smooth: true }],
  doors: [{ d: 6.35, y: 1.86, w: 0.68, h: 1.26, side: -1, round: 0.1 }, { d: 1.36, y: 1.62, w: 0.62, h: 0.34, round: 0.05 }], seams: [0.57, 2.1, 3.8, 5.95, 7.0, 8.2, 9.4],
  nose: { type: 'fork', rake: 0.1, brace: 'aft', bay: [0.46, 1.9, 0.34], doors: [{ from: 0.55, to: 1.9, drop: 0.23, taper: 0.72, lean: 6 }], lights: { n: 1, y: 0.97, r: 0.06 }, links: 'forward' },
  main: { top: [0.02, 1.2, 1.945], trail: 0, brace: [0.7, 1.12, 1.945], flaps: { from: 0.75, to: -0.35, y: 1.0, half: 0.3, drop: 0.24, lean: 4 } },
  prop: { feathered: true, chord: 0.085, belly: 0.55, tip: 0.78, color: '#24272b', tips: '#f2f2ec', bands: [[0.86, 0.885], [0.91, 0.935]], spinner: [0.2, 0.5], pointed: true, park: 10 },
  nacelle: [[2.12, -0.21, 0.21, 0.46, 0, 2.1], [2.0, -0.26, 0.24, 0.55, -0.01, 2.2], [1.86, -0.43, 0.28, 0.64, -0.05, 2.4], [1.6, -0.52, 0.31, 0.7, -0.08, 2.6], [1.1, -0.56, 0.32, 0.72, -0.1, 2.7], [0.4, -0.59, 0.27, 0.72, -0.12, 2.8], [-0.3, -0.59, 0.16, 0.7, -0.15, 2.8], [-1.1, -0.56, -0.05, 0.62, -0.25, 2.6], [-1.7, -0.5, -0.26, 0.42, -0.38, 2.3], [-2.15, -0.43, -0.39, 0.08, -0.41]], nacelleTop: { color: '#8f1f2b', y: [-0.1, 0.05], line: '#b9a27a' },
  edges: { wing: 'boot', tail: 'boot', depth: 0.05 }, dorsal: { from: 7.0, up: 0.17, ease: 1.3 }, flaps: { u: 0.74, cuts: [0.42] },
  details: { roof: [4.6, 6.2], belly: [5.9, 7.4], gps: [3.9], beacon: { fin: true, belly: 5 }, pitot: [[0.75, 1.24]], caps: [0.36, 0.72], wipers: [[2.17, 0.12], [2.55, 0.32]] },
  schemes: [{ '#8f1f2b': '#21466f', '#b9a27a': '#8fb0c6' }, { '#8f1f2b': '#2f5a43', '#b9a27a': '#cdb25c' }],
};
