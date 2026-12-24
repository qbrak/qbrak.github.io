import type { Look } from '../looks.ts';

export const v35: Look = {
  source: 'No V35B drawing could be measured. Windshield, side windows, cabin, rear body and wing panels come from the owner\'s manual three-view of the Baron D55, which grew out of the Bonanza and has the same cabin section. Length, span, height, track, tail span and propeller are published; cowling, nose gear position and tail chords are estimates.',
  base: '#f5f2ea', belly: '#20486b', stripe: '#c99a3b', tail: '#f5f2ea', rim: '#3a3d41',
  bellyLine: { y: 0.98, from: 0.55, full: 2.2 },
  stripes: [{ color: '#c99a3b', from: 0.62, to: 7.7, y: [1.06, 1.27], h: [0.025, 0.035], ease: 2.4 }, { color: '#20486b', from: 0.62, to: 7.7, y: [1, 1.215], h: [0.06, 0.05], ease: 2.4 }],
  panes: [
    { at: [[2.04, 0.022, 'top'], [2.06, 0.25, 'top'], [2.12, 0.46, 'top'], [2.21, 0.53, 'top'], [2.41, 0.48, 'top'], [2.61, 0.35, 'top'], [2.63, 0.022, 'top']], round: 0.05, rim: 0.015 },
    { at: [[2.27, 1.48], [2.29, 1.57], [2.36, 1.64], [2.55, 1.63], [2.57, 1.47]], round: 0.05, rim: 0.015 },
    { at: [[2.4, 1.69], [2.55, 1.84], [2.7, 1.93], [2.9, 1.95], [3.18, 1.92], [3.15, 1.44], [2.63, 1.46], [2.62, 1.66]], round: 0.06 },
    { at: [[3.26, 1.9], [3.81, 1.85], [3.8, 1.41], [3.24, 1.43]], round: 0.09 },
    { at: [[3.93, 1.8], [4.72, 1.61], [4.81, 1.55], [4.7, 1.39], [3.92, 1.41]], round: 0.07 },
  ],
  doors: [{ d: 3.0, y: 1.38, w: 0.95, h: 1.06, side: 1 }, { d: 4.35, y: 1.12, w: 0.6, h: 0.5, side: 1 }],
  nose: { type: 'fork', rake: 0.07, r: 0.033, chrome: 0.4, brace: 'aft', links: 'aft', bay: [0.64, 1.6, 0.24], doors: [{ from: 0.67, to: 1.58, drop: 0.14, lean: 8 }], lights: { n: 1, y: 0.53, r: 0.055 } },
  main: { top: [0.02, 0.82, 1.6], r: 0.038, outboard: true, brace: [0, 0.78, 1.2], door: { l: 0.56, top: 0.76, bottom: 0.3, out: 0.15 } },
  prop: { chord: 0.075, belly: 0.5, tip: 0.6, color: '#23262a', tips: '#f0efe8', spinner: [0.175, 0.4], pointed: true, park: 64 },
  flaps: { u: 0.76, from: 0.12, cuts: [0.42, 0.95] },
  fairings: [{ at: [3.35, 2.02, 0], size: [0.24, 0.09, 0.1], color: '#c33a2e' }],
};
