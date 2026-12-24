import type { Look } from '../looks.ts';

export const glex: Look = {
  source: 'Nose, windshield, cross-section, wing and tail shape measured off a three-view of the Global 7500, a longer sister, then shortened and scaled to the Global Express. Nose tyre size from the type certificate. Height on the gear from a photo. Engine size, gear details and paint are estimates.',
  base: '#fbfaf6', belly: '#19324f', stripe: '#bf9b52', tail: '#19324f', bellyLine: { y: 1.8, from: 7.2, full: 13 },
  stripes: [{ color: '#bf9b52', from: 5.4, to: 26, y: [1.92, 3.02], h: [0.03, 0.09], ease: 2.4 }, { color: '#19324f', from: 6, to: 26.2, y: [1.78, 2.86], h: [0.04, 0.2], ease: 2.4 }],
  panes: [
    { at: [[1.66, 0.045, 'top'], [2.25, 0.045, 'top'], [2.36, 0.34, 'top'], [2.62, 3.6], [2.29, 3.12], [1.93, 0.56, 'top']], round: 0.06, rim: 0.035 },
    { at: [[2.38, 3.12], [2.7, 3.6], [3.34, 3.6], [3.24, 3.12]], round: 0.06, rim: 0.035 },
  ],
  cabin: [{ from: 6.05, to: 17.03, pitch: 0.915, w: 0.36, h: 0.5, y: 3.14, round: 0.55 }],
  doors: [{ d: 4.71, y: 2.8, w: 0.94, h: 2.06, side: -1, round: 0.12 }, { d: 11.5, y: 3.14, w: 0.6, h: 0.86, side: 1, round: 0.1 }],
  nose: { type: 'twin', rake: 0, bay: [1.9, 2.95, 0.48], backDoor: { d: 2.86, w: 0.42, h: 0.82, lean: 20 }, lights: { n: 2, y: 0.8, r: 0.085 }, links: 'aft', brace: 'forward', r: 0.075, chrome: 0.35 },
  main: { top: [0, 1.95, 1.98], brace: [0.05, 1.3, 1.3], r: 0.1, door: { l: 0.7, top: 1.9, bottom: 1.05, out: 0.5 } },
  fan: { cowl: [[0.95, 0.955], [0.86, 0.99], [0.5, 1.03], [0.05, 1.03], [-0.4, 0.95], [-0.72, 0.84], [-0.98, 0.7]], nozzle: [[-0.7, 0.66], [-0.92, 0.62], [-1.0, 0.6], [-0.97, 0.56], [-0.8, 0.56]], plug: [[-0.7, 0.32], [-0.85, 0.22], [-0.98, 0.005]], pylon: { l: 3.9, t: 0.4, x: -0.3 } },
  edges: { wing: 'metal', tail: 'metal', depth: 0.04 }, flaps: { from: 0.1, u: 0.78, cuts: [0.02, 0.62] },
  dorsal: { from: 20.4, up: 0.42, color: '#19324f' },
  fairings: [{ at: [26.75, 7.17, 0], size: [3.7, 0.78, 0.46], tilt: 3, color: '#19324f' }],
  schemes: [{ '#19324f': '#2b2d31', '#bf9b52': '#a8272f' }, { '#19324f': '#5a2028', '#bf9b52': '#c3b08a' }],
};
