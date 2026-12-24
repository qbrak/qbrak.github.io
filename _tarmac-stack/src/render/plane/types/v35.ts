import type { Look } from '../looks.ts';

export const v35: Look = {
  source: 'Body, windows, one-piece windshield, wing, V-tail, wheels, intakes and exhausts traced from a V35B three-view (Wikimedia Commons). Length, span, height, track, tail span, cabin door and propeller are published. Body height on its wheels is set so that the tail meets the published height. Baggage door, gear doors and paint are estimates.',
  base: '#f5f2ea', belly: '#20486b', stripe: '#c99a3b', tail: '#f5f2ea', rim: '#3a3d41',
  bellyLine: { y: 0.84, from: 0.5, full: 2.2 },
  stripes: [{ color: '#c99a3b', from: 0.6, to: 7.7, y: [0.985, 1.09], h: [0.025, 0.03], ease: 2.4 }, { color: '#20486b', from: 0.6, to: 7.7, y: [0.92, 1.035], h: [0.06, 0.05], ease: 2.4 }],
  panes: [
    { at: [[1.55, 0, 'top'], [1.57, 0.26, 'top'], [1.68, 0.44, 'top'], [1.88, 0.53, 'top'], [2.31, 0.39, 'top'], [2.34, 0, 'top'], [2.31, -0.39, 'top'], [1.88, -0.53, 'top'], [1.68, -0.44, 'top'], [1.57, -0.26, 'top']], one: true, round: 0.05 },
    { at: [[1.97, 1.4], [2.1, 1.54], [2.35, 1.54], [2.35, 1.375]], round: 0.03, rim: 0.015 },
    { at: [[2.12, 1.58], [2.42, 1.82], [2.92, 1.79], [2.92, 1.33], [2.39, 1.36], [2.39, 1.58]], round: 0.06 },
    { at: [[3.0, 1.775], [3.6, 1.71], [3.6, 1.3], [3.0, 1.32]], round: 0.07 },
    { at: [[3.68, 1.7], [4.25, 1.61], [4.66, 1.43], [4.56, 1.26], [3.68, 1.29]], round: 0.07 },
  ],
  doors: [{ d: 2.5, y: 1.39, w: 0.94, h: 0.92, side: 1 }, { d: 3.95, y: 0.98, w: 0.6, h: 0.48, side: 1 }, { d: 0.98, y: 1.25, w: 0.96, h: 0.36, round: 0.02 }, { d: 0.81, y: 0.87, w: 0.46, h: 0.22, round: 0.05 }],
  nose: { type: 'fork', rake: 0.07, r: 0.033, chrome: 0.4, brace: 'aft', links: 'aft', bay: [0.54, 1.4, 0.26], doors: [{ from: 0.58, to: 1.38, drop: 0.12, lean: 8 }], lights: { n: 1, y: 0.47, r: 0.055 } },
  main: { top: [0.02, 0.8, 1.6], r: 0.038, outboard: true, brace: [0, 0.78, 1.2], door: { l: 0.56, top: 0.76, bottom: 0.3, out: 0.15 } },
  prop: { chord: 0.075, belly: 0.5, tip: 0.6, color: '#23262a', tips: '#f0efe8', spinner: [0.155, 0.4], pointed: true, park: 64 },
  flaps: { u: 0.76, from: 0.12, cuts: [0.42, 0.95] },
  // Wing root fillets, the beacon on the roof and the cabin air scoop ahead of the tail.
  fairings: [{ at: [3.6, 0.66, 0.5], size: [1.15, 0.2, 0.26], color: '#20486b', both: true }, { at: [3.18, 1.86, 0], size: [0.16, 0.1, 0.12], color: '#c33a2e' }, { at: [6.3, 1.4, 0], size: [0.26, 0.1, 0.13] }],
  details: { beacon: { belly: 4.6 }, roof: [4.4], belly: [4.1] },
  schemes: [{ '#20486b': '#7a2a2a', '#c99a3b': '#c8b38a' }, { '#20486b': '#35583f', '#c99a3b': '#d3a63c' }, { '#20486b': '#8a5a2b', '#c99a3b': '#2f3b45' }],
};
