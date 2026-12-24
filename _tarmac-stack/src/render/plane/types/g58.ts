import type { Look } from '../looks.ts';

export const g58: Look = {
  source: 'Nose, windshield, first windows, nacelles, wing, tail and gear are traced from the Baron D55 owner\'s manual three-view. The 58 is 0.25 m longer behind the windshield; its third and fourth windows, doors and wheelbase are placed from published figures and general knowledge, so estimated.',
  base: '#f4f4f1', belly: '#5b6470', stripe: '#6d1f2f', tail: '#f4f4f1', rim: '#3a3d41',
  bellyLine: { y: 0.86, from: 0.7, full: 2.6 },
  stripes: [{ color: '#6d1f2f', from: 0.3, to: 8.5, y: [1.2, 1.5], h: [0.05, 0.2], ease: 2.6 }, { color: '#b99a5b', from: 0.3, to: 8.5, y: [1.145, 1.34], h: [0.02, 0.05], ease: 2.6 }],
  panes: [
    { at: [[2.25, 0, 'top'], [2.27, 0.25, 'top'], [2.33, 0.46, 'top'], [2.42, 0.53, 'top'], [2.62, 0.48, 'top'], [2.82, 0.35, 'top'], [2.84, 0, 'top'], [2.82, -0.35, 'top'], [2.62, -0.48, 'top'], [2.42, -0.53, 'top'], [2.33, -0.46, 'top'], [2.27, -0.25, 'top']], one: true, round: 0.05 },
    { at: [[2.47, 1.52], [2.49, 1.61], [2.56, 1.68], [2.76, 1.67], [2.78, 1.51]], round: 0.05, rim: 0.015 },
    { at: [[2.6, 1.73], [2.76, 1.88], [2.92, 1.98], [3.12, 2], [3.4, 1.97], [3.37, 1.48], [2.84, 1.5], [2.83, 1.7]], round: 0.06 },
    { at: [[3.48, 1.95], [4.02, 1.9], [4.01, 1.46], [3.46, 1.48]], round: 0.09 },
    { at: [[4.14, 1.89], [4.72, 1.82], [4.71, 1.45], [4.12, 1.46]], round: 0.09 },
    { at: [[4.83, 1.8], [5.26, 1.68], [5.16, 1.45], [4.82, 1.45]], round: 0.08 },
    { at: [[0.19, 1.115], [0.44, 1.105], [0.44, 1.03]], round: 0.015, rim: 0.012 },
  ],
  doors: [{ d: 3.22, y: 1.42, w: 0.95, h: 1.08, side: 1 }, { d: 4.42, y: 1.36, w: 1.12, h: 0.98, side: 1 }],
  nose: { type: 'half', rake: 0.08, r: 0.035, chrome: 0.4, brace: 'aft', links: 'aft', bay: [0.52, 1.57, 0.24], doors: [{ from: 0.55, to: 1.55, drop: 0.14, lean: 8 }], lights: { n: 1, y: 0.56, r: 0.055 } },
  main: { top: [0.02, 0.86, 1.6], r: 0.042, outboard: true, brace: [0, 0.82, 1.2], door: { l: 0.62, top: 0.8, bottom: 0.32, out: 0.16 } },
  prop: { chord: 0.075, belly: 0.5, tip: 0.6, color: '#2a2c2f', tips: '#f0efe8', spinner: [0.155, 0.38], pointed: true, park: 30 },
  nacelle: [[1.235, -0.2, 0.17, 0.78, 0, 4], [1.21, -0.235, 0.21, 0.86, 0, 4], [1.15, -0.255, 0.225, 0.9, 0, 4], [0.73, -0.3, 0.24, 0.91, 0, 4], [0.23, -0.35, 0.2, 0.9, 0, 3.6], [-0.27, -0.3, 0.12, 0.86, -0.05, 3], [-0.77, -0.28, 0.0, 0.72, -0.12, 2.6], [-1.12, -0.25, -0.09, 0.5, -0.17, 2.3], [-1.29, -0.23, -0.16, 0.2]],
  edges: { wing: 'boot', tail: 'boot', from: 0.12, depth: 0.05 }, dorsal: { from: 4.95, up: 0.44, line: [[4.95, 1.88], [5.6, 1.84], [6.4, 1.805], [6.9, 1.79], [7.05, 1.805], [7.2, 1.86], [7.32, 1.94], [7.44, 2.05], [7.72, 2.06]] },
  flaps: { u: 0.76, from: 0.1, cuts: [0.33, 0.78] },
  fairings: [{ at: [4.4, 0.9, 0.5], size: [1.4, 0.2, 0.28], both: true }, { at: [3.65, 2.08, 0], size: [0.3, 0.09, 0.12], color: '#c33a2e' }],
  details: { beacon: { belly: 3.4 } },
  schemes: [{ '#5b6470': '#1f3d66', '#6d1f2f': '#1f3d66', '#b99a5b': '#c9803a' }, { '#5b6470': '#2f5a43', '#6d1f2f': '#2f5a43' }],
};
