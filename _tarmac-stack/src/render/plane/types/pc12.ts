import type { Look } from '../looks.ts';
import type { Pane } from '../skin.ts';

/** Cabin windows on the right only: the airstair door takes their place on the left. */
const right = (d: number): Pane => ({ one: true, round: 0.13, at: [[d - 0.16, 2.0], [d - 0.16, 2.44], [d + 0.16, 2.44], [d + 0.16, 2.0]] });
export const pc12: Look = {
  source: 'Length, span, height, track, tail span, wing area, cabin and door sizes, tyres, propeller and its ground clearance are published by Pilatus and in the type certificate. No drawing or close photo could be had, so the outline, window corners, nose gear position and gear doors are estimated.',
  base: '#f7f7f5', belly: '#23635c', stripe: '#23635c', tail: '#23635c', wingColor: '#f1f1ee',
  bellyLine: { y: 1.3, from: 2.4, full: 4.4 }, stripes: [{ color: '#c9a24a', from: 1.3, to: 13.6, y: [1.36, 2.42], h: [0.045, 0.07], ease: 3.4 }],
  glare: { from: 0.7, to: 3.44, w: 0.5 },
  panes: [
    { at: [[3.46, 0.03, 'top'], [4.3, 0.03, 'top'], [4.27, 0.4, 'top'], [4.16, 2.46], [3.72, 2.14], [3.56, 0.5, 'top']], round: 0.07 },
    { at: [[3.86, 2.11], [4.26, 2.44], [4.5, 2.45], [4.72, 2.36], [4.72, 2.08]], round: 0.08 }, right(5.25),
  ],
  cabin: [{ from: 6.15, to: 8.85, pitch: 0.9, w: 0.32, h: 0.44, y: 2.22, round: 0.8 }], frame: '#d9dbd9',
  doors: [
    { d: 0, y: 0, w: 0, h: 0, side: -1, round: 0.14, at: [[4.95, 1.2], [4.95, 2.54], [5.56, 2.54], [5.56, 1.2]] },
    { d: 0, y: 0, w: 0, h: 0, side: -1, round: 0.14, at: [[7.66, 1.22], [7.66, 2.54], [9.01, 2.54], [9.01, 1.22]] },
    { d: 0, y: 0, w: 0, h: 0, side: 1, round: 0.12, at: [[6.8, 1.75], [6.8, 2.54], [7.3, 2.54], [7.3, 1.75]] },
    { d: 0, y: 0, w: 0, h: 0, round: 0.06, at: [[0.95, 1.38], [0.95, 1.86], [2.15, 2], [2.15, 1.38]] },
  ],
  nose: { type: 'fork', rake: 0.04, r: 0.056, bay: [2.15, 3.3, 0.36], doors: [{ from: 2.45, to: 3.25, drop: 0.3, lean: 14, color: '#f7f7f5' }], links: 'forward', lights: { n: 1, y: 0.82, r: 0.065 }, brace: 'aft' },
  main: { top: [0.3, 1.3, 2.24], trail: 0.3, r: 0.06, door: { l: 0.34, top: 1.28, bottom: 0.62, out: 0.16 } },
  prop: { chord: 0.062, belly: 0.62, tip: 0.5, sweep: 0.035, spinner: [0.255, 0.65], feathered: true, color: '#1f2226', tips: '#eeeee8' },
  edges: { wing: 'boot', tail: 'boot', depth: 0.045 }, dorsal: { from: 10.1, up: 0.3 }, flaps: { cuts: [0.66] },
  fairings: [
    { at: [13.4, 4.17, 0], size: [2, 0.24, 0.26] }, { at: [5.75, 1.12, 0], size: [4, 0.5, 1.5], color: '#23635c' },
    { at: [12.2, 1.72, 0.2], size: [1.6, 0.36, 0.035], both: true, tilt: -15 }, { at: [6.6, 2.88, 0], size: [0.32, 0.16, 0.03] },
  ],
};
