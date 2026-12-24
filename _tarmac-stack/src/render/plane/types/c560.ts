import type { Look } from '../looks.ts';

export const c560: Look = {
  source: 'Nose, wrap-round windshield, side windows, cabin windows, wing, tail and thrust reversers measured off a photo of a Citation V in flight, corrected for a view from 23 degrees below. Width of the nose from above comes from a simulator model of the related Citation Bravo, and matches the same photo. Wheelbase, height on the gear, nose gear and doors are estimates.',
  base: '#f8f8f6', belly: '#2e5a88', stripe: '#2e5a88', tail: '#f8f8f6', bellyLine: { y: 0.98, from: 3.2, full: 7 },
  stripes: [{ color: '#2e5a88', from: 0.9, to: 14, y: [1.24, 1.86], h: [0.05, 0.2], ease: 1.9 }, { color: '#8fa9bf', from: 1.2, to: 14, y: [1.13, 1.68], h: [0.025, 0.06], ease: 1.9 }],
  panes: [
    { at: [[2.13, 0.03, 'top'], [2.62, 0.03, 'top'], [2.78, 0.28, 'top'], [2.88, 2.17], [2.64, 1.64], [2.42, 1.73], [2.22, 0.4, 'top']], round: 0.05, rim: 0.035 },
    { at: [[2.73, 1.62], [2.96, 2.17], [3.27, 2.19], [3.38, 2.08], [3.38, 1.75], [3.22, 1.6]], round: 0.07, rim: 0.035 },
  ],
  cabin: [{ from: 4.52, to: 7.64, pitch: 0.52, w: 0.27, h: 0.36, y: 1.89, round: 0.75 }],
  doors: [{ d: 4.53, y: 1.55, w: 0.62, h: 1.2, side: -1 }, { d: 1.35, y: 1.36, w: 0.7, h: 0.4, round: 0.06 }],
  nose: { type: 'fork', rake: 0.03, bay: [1.05, 2.0, 0.34], doors: [{ from: 1.1, to: 1.7, drop: 0.2, lean: 10 }], brace: 'forward', links: 'aft', r: 0.045 },
  main: { top: [0, 1.05, 2.5], trail: 0.16, r: 0.05, door: { l: 0.34, top: 1.0, bottom: 0.45 } },
  fan: { cowl: [[0.95, 0.955], [0.85, 0.99], [0.45, 1.02], [0.1, 1.01], [-0.4, 0.97], [-0.42, 0.96]], nozzle: [[-0.4, 0.975], [-0.6, 0.91], [-0.8, 0.79], [-0.98, 0.64], [-0.96, 0.6], [-0.75, 0.62]], plug: [[-0.6, 0.3], [-0.85, 0.2], [-1.05, 0.005]], pylon: { l: 1.7, t: 0.2, x: -0.25 } },
  edges: { wing: 'boot', tail: 'boot', from: 0.985, depth: 0.05 }, flaps: { from: 0.4, u: 0.76, cuts: [0.28] },
  dorsal: { from: 10.6, up: 0.36 },
  fairings: [],
  schemes: [{ '#2e5a88': '#6f2232', '#8fa9bf': '#c2a878' }, { '#2e5a88': '#2b2f35', '#8fa9bf': '#b98f3c' }, { '#f8f8f6': '#e8e3d6', '#2e5a88': '#2f4a40', '#8fa9bf': '#b5a26a' }],
};
