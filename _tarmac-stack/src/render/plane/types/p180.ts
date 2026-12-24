import type { Look } from '../looks.ts';

export const p180: Look = {
  source: 'Length, spans, height, wheelbase, track, propeller (EASA type certificate), tyres and which gear doors stay open (P.180 hydraulics manual) are published. Body, windshield, windows, door, wing, foreplane, nacelles, tail and strakes were measured from a community model (FlightGear P180) that agrees with the published sizes. The post between windshield and side window, paint and small fittings are estimates.',
  base: '#f4f5f6', belly: '#1f3f6e', stripe: '#1f3f6e', tail: '#1f3f6e', stabColor: '#f4f5f6', bellyLine: { y: 0.84, from: 0.6, full: 4.5 },
  stripes: [{ color: '#d2542c', from: 0.4, to: 12.3, y: [0.84, 1.5], h: [0.025, 0.06], ease: 2.2 }],
  rim: '#33373b', frame: '#cfd3d6',
  panes: [
    { at: [[1.46, 0.025, 'top'], [2.29, 0.025, 'top'], [2.44, 0.36, 'top'], [2.16, 1.51], [1.76, 1.47], [1.57, 0.43, 'top']], round: 0.06, rim: 0.02 },
    { at: [[2.24, 1.51], [2.53, 1.91], [2.86, 1.88], [2.8, 1.56]], round: 0.07, rim: 0.02 }, { one: true, round: 0.1, rim: 0.02, at: [[3.36, 1.54], [3.36, 1.88], [3.6, 1.88], [3.6, 1.54]] },
  ],
  cabin: [{ from: 4.13, to: 7.2, pitch: 0.614, w: 0.25, h: 0.35, y: 1.71, round: 0.75, smooth: true }],
  doors: [{ d: 3.52, y: 1.3, w: 0.61, h: 1.36, side: -1, round: 0.1 }, { d: 8.7, y: 1.36, w: 0.7, h: 0.62, side: -1 }],
  nose: { type: 'twin', rake: 0.08, brace: 'none', bay: [1.5, 1.95, 0.24], r: 0.045, links: 'aft' },
  main: { top: [0.1, 0.95, 0.6], trail: -0.14, r: 0.06 },
  prop: { feathered: true, chord: 0.085, belly: 0.6, tip: 0.7, sweep: 0.015, color: '#24272b', tips: '#f2f2ec', spinner: [0.23, 0.78], pointed: true, park: 0 },
  nacelle: [[1.685, -0.17, 0.01, 0.36, -0.08], [1.665, -0.187, 0.029, 0.407, -0.079], [1.585, -0.22, 0.068, 0.495, -0.076], [1.435, -0.259, 0.12, 0.595, -0.069], [1.185, -0.316, 0.191, 0.661, -0.062], [0.785, -0.368, 0.249, 0.737, -0.06], [0.285, -0.396, 0.303, 0.75, -0.048], [-0.215, -0.406, 0.336, 0.782, -0.032], [-0.715, -0.372, 0.33, 0.84, -0.022], [-1.115, -0.335, 0.301, 0.8, -0.017], [-1.415, -0.303, 0.276, 0.7, -0.01], [-1.615, -0.281, 0.256, 0.6, -0.007], [-1.715, -0.24, 0.22, 0.48, -0.009]],
  edges: { wing: 'metal', tail: 'metal', depth: 0.045 }, dorsal: { from: 9.4, up: 0.12 }, flaps: { u: 0.74, cuts: [0.25, 0.7] },
  fairings: [{ at: [1.8, 0.44, 0], size: [0.04, 0.22, 0.24] }, { at: [13.02, 3.76, 0], size: [2.74, 0.4, 0.2], color: '#f4f5f6' }, { at: [9.1, 1.52, 3.02], size: [0.85, 0.2, 0.1], both: true }, { at: [8.85, 1.58, 4.55], size: [0.7, 0.18, 0.09], both: true }],
  details: { roof: [4.5, 7.05], belly: [9.0], gps: [5.6], beacon: { belly: 6.6 }, pitot: [[0.75, 1.1]] },
  plates: [{ at: [[9.95, 1.2, 0.3], [11.1, 0.86, 0.5], [12.25, 0.95, 0.44], [12.3, 1.3, 0.16]], t: 0.035, both: true, color: '#1f3f6e' }],
  schemes: [{ '#1f3f6e': '#8a1f28', '#d2542c': '#2f3338' }, { '#1f3f6e': '#2b2f35', '#d2542c': '#c9a24a' }, { '#1f3f6e': '#17595c', '#d2542c': '#e0b04a' }],
};
