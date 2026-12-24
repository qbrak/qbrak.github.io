import type { Look } from '../looks.ts';

const wing = '#c3c9cf', belly = '#d0d5da';
export const a20n: Look = {
  source: 'Outline, windshield panes, doors, cabin windows, wing and tail measured from a small A320 three-view (the-blueprints.com, about 0.1 m at best). Third pane\'s cut corner, cargo doors, gear doors, lights, LEAP-1A nacelle and sharklets are estimates. Paint invented.',
  base: '#f8f8f8', belly, stripe: '#13407d', tail: '#13407d', bellyLine: { y: 2.3, from: 6, full: 12, to: 33 },
  stripes: [{ color: '#13407d', from: 25.5, to: 37.6, y: [1.6, 4.6], h: [0.1, 3.2], ease: 1.1 }, { color: '#45a5d9', from: 24, to: 37.6, y: [2.1, 6.3], h: [0.08, 0.6], ease: 1.2 }],
  cabin: [{ from: 6.2, to: 13.75, pitch: 0.539, w: 0.23, h: 0.33, y: 4.42 }, { from: 14.5, to: 15.33, pitch: 0.83, w: 0.23, h: 0.33, y: 4.42 }, { from: 15.9, to: 27.7, pitch: 0.536, w: 0.23, h: 0.33, y: 4.42 }],
  // The third pane has its top rear corner cut off: the Airbus notch.
  panes: [
    { at: [[1.36, 0.05, 'top'], [1.86, 1.03, 'top'], [2.24, 0.83, 'top'], [1.87, 0.045, 'top']], round: 0.05, rim: 0.035 },
    { at: [[1.95, 1.1, 'top'], [2.33, 0.92, 'top'], [2.72, 4.75], [2.72, 4.12], [2.25, 4.1]], round: 0.05, rim: 0.035 },
    { at: [[2.82, 4.75], [3.06, 4.75], [3.34, 4.49], [3.34, 4.2], [2.82, 4.13]], round: 0.05, rim: 0.035 },
  ],
  doors: [{ d: 5.13, y: 4.35, w: 0.83, h: 1.9, round: 0.17 }, { d: 29.6, y: 4.38, w: 0.83, h: 1.9, round: 0.17 }, { d: 14.5, y: 4.36, w: 0.51, h: 1.04 }, { d: 15.33, y: 4.36, w: 0.51, h: 1.04 }, { d: 8.9, y: 2.6, w: 1.82, h: 1.24, side: 1 }, { d: 24.7, y: 2.62, w: 1.82, h: 1.24, side: 1 }],
  nose: { type: 'twin', w: 0.22, brace: 'forward', bay: [4.75, 5.75, 0.62], doors: [{ from: 5, to: 5.7, drop: 0.6, lean: 5 }], legDoor: { w: 0.34, h: 0.3, y: 1.62 }, lights: { n: 2, y: 1.3, r: 0.1 }, links: 'aft' },
  main: { w: 0.43, pair: 0.46, top: [0.12, 2.6, 3.7], brace: [0, 2.4, 2.2], door: { l: 0.95, top: 2.5, bottom: 1.2, out: 0.3 } },
  fan: { blades: 18, carbon: true, cowl: [[0.94, 0.96], [0.86, 0.985], [0.7, 1.01], [0.45, 1.02], [0.15, 1.0], [-0.1, 0.95], [-0.3, 0.875], [-0.44, 0.81]], nozzle: [[-0.38, 0.6], [-0.6, 0.55], [-0.82, 0.44], [-0.94, 0.37], [-0.92, 0.34], [-0.75, 0.35]], plug: [[-0.7, 0.26], [-0.92, 0.22], [-1.12, 0.005]], pylon: { l: 6, t: 0.55, x: -1.75 } },
  edges: { wing: 'metal' }, dorsal: { from: 28.7, up: 0.3, ease: 1.5, color: '#13407d' }, flaps: { cuts: [0.62] }, stabColor: wing,
  fairings: [{ at: [16.3, 2.42, 0], size: [11.4, 1.98, 4.0], square: 3, color: belly }, { at: [19.9, 3.22, 11.9], size: [3, 0.42, 0.38], color: wing, both: true }, { at: [18.9, 2.85, 8.3], size: [3.2, 0.46, 0.42], color: wing, both: true }, { at: [18.3, 2.55, 4.87], size: [3.1, 0.46, 0.42], color: wing, both: true }],
  schemes: [{ '#13407d': '#0f5b4f', '#45a5d9': '#e3b23c' }, { '#13407d': '#5b2a73', '#45a5d9': '#e87a5d' }],
};
