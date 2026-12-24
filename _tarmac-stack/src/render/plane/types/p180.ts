import type { Look } from '../looks.ts';

export const p180: Look = {
  source: 'No drawing was available. Length, spans, height, propeller (EASA type certificate), twin nose wheels, tyres and which gear doors stay open (P.180 hydraulics manual) are published; body curves, windows, nacelles and tail are estimates.',
  base: '#f4f5f6', belly: '#1f3f6e', stripe: '#1f3f6e', tail: '#1f3f6e', stabColor: '#f4f5f6', bellyLine: { y: 1.02, from: 0.6, full: 4.5 },
  stripes: [{ color: '#d2542c', from: 0.9, to: 12.5, y: [0.98, 1.95], h: [0.025, 0.06], ease: 2.6 }],
  rim: '#33373b', frame: '#cfd3d6',
  panes: [
    { at: [[2.28, 0.025, 'top'], [3.2, 0.025, 'top'], [3.28, 0.45, 'top'], [3.22, 2.12], [2.62, 1.72]], round: 0.08, rim: 0.02 },
    { at: [[2.78, 1.74], [3.3, 2.08], [3.62, 2.06], [3.62, 1.76]], round: 0.09, rim: 0.02 },
  ],
  cabin: [{ from: 4.15, to: 7.35, pitch: 0.64, w: 0.33, h: 0.38, y: 1.94, round: 1, smooth: true, domed: true }],
  doors: [{ d: 4.15, y: 1.62, w: 0.64, h: 1.28, side: -1, round: 0.18 }, { d: 9.7, y: 1.75, w: 0.62, h: 0.6, side: -1 }],
  nose: { type: 'twin', rake: 0.08, brace: 'none', bay: [1.8, 2.1, 0.24], r: 0.045, links: 'aft' },
  main: { top: [0.1, 1.05, 0.72], trail: -0.14, r: 0.06 },
  prop: { feathered: true, chord: 0.085, belly: 0.6, tip: 0.7, sweep: 0.015, color: '#24272b', tips: '#f2f2ec', spinner: [0.2, 0.42], park: 0 },
  nacelle: [[1.62, -0.05, 0.05, 0.1], [1.52, -0.14, 0.13, 0.28], [1.2, -0.25, 0.24, 0.5], [0.6, -0.34, 0.32, 0.68], [-0.2, -0.37, 0.34, 0.74], [-0.9, -0.33, 0.32, 0.68], [-1.35, -0.26, 0.26, 0.54], [-1.55, -0.21, 0.21, 0.43]],
  edges: { wing: 'metal', tail: 'metal', depth: 0.045 }, dorsal: { from: 9.2, up: 0.25 }, flaps: { u: 0.74, cuts: [0.32, 0.6] },
  fairings: [{ at: [2.11, 0.47, 0], size: [0.04, 0.27, 0.27] }, { at: [13.0, 3.9, 0], size: [2.1, 0.2, 0.22], color: '#f4f5f6' }, { at: [11.6, 1.35, 0.22], size: [1.7, 0.42, 0.045], both: true, tilt: 14 }],
};
