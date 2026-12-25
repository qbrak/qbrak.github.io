import type { Look } from '../looks.ts';
import type { Pane } from '../skin.ts';

/** An oval cabin window. The two sides are not quite opposite, because of the doors: shared ones sit halfway, up to 0.17 m off. `one` is on the right only. */
const port = (d: number, one = false): Pane => ({ one, round: 0.15, rim: 0.03, at: [[d - 0.165, 2.015], [d - 0.165, 2.385], [d + 0.165, 2.385], [d + 0.165, 2.015]] });
export const pc12: Look = {
  source: 'Length, span, height, track, tail span, tyres, propeller and its ground clearance are published by Pilatus and in the type certificate. Body, windshield, windows, doors, exhausts, wing, tail and nose gear position were measured from a community model (FlightGear Pilatus PC-12) that agrees with the published sizes. Service hatches, gear doors and paint are estimates.',
  base: '#f7f7f5', belly: '#23635c', stripe: '#23635c', tail: '#23635c', wingColor: '#f1f1ee',
  bellyLine: { y: 1.28, from: 1.6, full: 3.8 }, stripes: [{ color: '#c9a24a', from: 0.9, to: 12.9, y: [1.36, 2.1], h: [0.045, 0.07], ease: 3.4 }],
  glare: { from: 0.7, to: 2.8, w: 0.46 },
  panes: [
    { at: [[2.83, 0.04, 'top'], [3.42, 0.04, 'top'], [3.54, 0.48, 'top'], [3.1, 0.68, 'top'], [2.9, 0.4, 'top']], round: 0.06 },
    { at: [[3.07, 2.12], [3.36, 2.27], [3.36, 2.12]], round: 0.04 }, { at: [[3.43, 2.11], [3.4, 2.32], [3.62, 2.53], [3.82, 2.53], [3.9, 2.42], [3.9, 2.11]], round: 0.07 },
    port(5.04), port(5.79), port(6.55), port(7.43), port(8.06, true),
  ],
  doors: [
    { d: 4.525, y: 1.96, w: 0.63, h: 1.4, side: -1, round: 0.12 }, { d: 7.775, y: 1.94, w: 1.39, h: 1.44, side: -1, round: 0.12 },
    { d: 0, y: 0, w: 0, h: 0, side: 1, round: 0.12, at: [[5.45, 1.68], [5.45, 2.52], [6.12, 2.52], [6.12, 1.68]] },
    { d: 0, y: 0, w: 0, h: 0, round: 0.06, at: [[1.0, 1.36], [1.0, 1.84], [2.2, 1.94], [2.2, 1.36]] },
  ],
  nose: { type: 'fork', rake: 0.04, r: 0.056, bay: [2.3, 3.45, 0.36], doors: [{ from: 2.65, to: 3.4, drop: 0.3, lean: 14, color: '#f7f7f5' }], links: 'forward', lights: { n: 1, y: 0.82, r: 0.065 }, brace: 'aft' },
  main: { top: [0.3, 1.3, 2.24], trail: 0.3, r: 0.06, door: { l: 0.34, top: 1.28, bottom: 0.62, out: 0.16 } },
  prop: { chord: 0.062, belly: 0.62, tip: 0.5, sweep: 0.035, spinner: [0.255, 0.65], feathered: true, color: '#1f2226', tips: '#eeeee8' },
  edges: { wing: 'boot', tail: 'boot', depth: 0.045 }, dorsal: { from: 8.5, up: 0.3, line: [[8.5, 2.79], [10.2, 3.0], [11.8, 3.19], [12.02, 3.28], [12.25, 3.52]] }, flaps: { cuts: [0.66] },
  fairings: [
    { at: [13.25, 4.14, 0], size: [2.27, 0.24, 0.3] }, { at: [6.05, 1.0, 0], size: [2.7, 0.3, 1.9], color: '#23635c' },
    { at: [6.55, 1.06, 3.1], size: [0.95, 0.24, 0.13], both: true }, { at: [6.55, 1.32, 4.9], size: [0.85, 0.2, 0.12], both: true },
    { at: [4.95, 1.77, 7.62], size: [1.2, 0.33, 0.31] },
  ],
  details: { roof: [8.2], belly: [4.1, 7.6], gps: [5.6, 6.5], beacon: { belly: 7.0 }, caps: [0.6] },
  plates: [{ at: [[9.4, 1.55, 0.36], [10.4, 1.36, 0.5], [11.7, 1.5, 0.42], [11.75, 1.78, 0.2]], t: 0.03, both: true }],
  soot: [{ d: 1.5, len: 2.6, y: 1.75, h: 0.2, rise: 0.06 }],
  schemes: [{ '#23635c': '#23406e', '#c9a24a': '#b8c4cf' }, { '#23635c': '#7a2530', '#c9a24a': '#8d949c' }, { '#23635c': '#33373d', '#c9a24a': '#d1702c' }],
};
