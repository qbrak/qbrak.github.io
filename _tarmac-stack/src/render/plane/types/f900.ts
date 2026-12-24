import type { Look } from '../looks.ts';

export const f900: Look = {
  source: 'Body, seven windshield panes, door, wing with its kink, tail and three engines measured off the dimensioned four-view drawing of the 900DX at getoutlines.com. Gear doors, leg details and paint are estimates.',
  base: '#f9f9f7', belly: '#27394f', stripe: '#8a2433', tail: '#f9f9f7', bellyLine: { y: 1.55, from: 4.6, full: 8.2 },
  stripes: [{ color: '#8a2433', from: 1.2, to: 18.8, y: [1.86, 2.42], h: [0.04, 0.13], ease: 1.6 }, { color: '#b9a06a', from: 1.4, to: 18.8, y: [1.77, 2.28], h: [0.025, 0.05], ease: 1.6 }],
  panes: [
    { at: [[1.8, -0.19, 'top'], [2.4, -0.17, 'top'], [2.4, 0.17, 'top'], [1.8, 0.19, 'top']], one: true, round: 0.08, rim: 0.025 },
    { at: [[1.86, 0.27, 'top'], [2.41, 0.24, 'top'], [2.58, 0.51, 'top'], [2.17, 0.66, 'top']], round: 0.08, rim: 0.025 },
    { at: [[2.24, 0.72, 'top'], [2.65, 0.57, 'top'], [2.92, 0.78, 'top'], [2.68, 2.63]], round: 0.08, rim: 0.025 },
    { at: [[2.82, 2.64], [3.06, 3.08], [3.27, 3.14], [3.42, 3], [3.44, 2.64]], round: 0.09, rim: 0.025 },
  ],
  cabin: [{ from: 5.98, to: 11.61, pitch: 0.512, w: 0.29, h: 0.42, y: 2.69, round: 1 }],
  doors: [{ d: 4.35, y: 2.27, w: 0.86, h: 1.9, side: -1, round: 0.14 }],
  nose: { type: 'twin', bay: [3.05, 4.2, 0.5], doors: [{ from: 3.55, to: 4.15, drop: 0.42, lean: 8 }], lights: { n: 1, y: 0.86, r: 0.085 }, links: 'aft', brace: 'aft', legDoor: { w: 0.4, h: 0.42, y: 1.05 }, r: 0.062 },
  main: { top: [0.05, 1.28, 1.95], door: { l: 0.75, top: 1.3, bottom: 0.55 } },
  fan: { cowl: [[0.95, 0.955], [0.85, 0.99], [0.45, 1.02], [0.05, 1.0], [-0.4, 0.9], [-0.98, 0.66]], nozzle: [[-0.7, 0.62], [-0.95, 0.6], [-1.02, 0.58], [-0.97, 0.54], [-0.8, 0.54]], plug: [[-0.75, 0.32], [-1.0, 0.24], [-1.38, 0.005]], pylon: { l: 2.5, t: 0.24, x: -0.3 } },
  edges: { wing: 'metal', tail: 'metal', depth: 0.04 }, flaps: { from: 0.13, u: 0.8, cuts: [0.02, 0.5] },
  schemes: [{ '#27394f': '#3a3230', '#8a2433': '#a9834a', '#b9a06a': '#d0c3a4' }, { '#27394f': '#2d5148', '#8a2433': '#2d5148' }],
};
