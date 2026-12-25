/**
 * What hands do, told for the right one; the left is mirrored. `at` is the wrist from the shoulder in arm lengths, seen from
 * the chest: x ahead, y up, z out to the side. `point` is where the fingers go, `palm` what the palm faces, `elbow` which way
 * the elbow hangs, `curl` 0 open to 1 fist.
 */
export interface Hold { at: V; point: V; palm: V; elbow: V; curl: number; thumb?: number; /** Shoulder lifted, 0 to 1. */ up?: number }
type V = [number, number, number];
export type Prop = 'mug' | 'board' | 'radio' | 'phone' | 'meat' | 'chocks' | 'nozzle' | 'jar';
/** `r` and `l` may move: `t` counts seconds since the pose began. */
export interface Pose { r: Hold | ((t: number) => Hold); l: Hold | ((t: number) => Hold); /** Right hand, left hand. */ props?: [Prop | null, Prop | null]; /** Lean ahead, radians. */ lean?: number; /** Head up, radians. */ nod?: number; /** Which leg carries the weight: -1 left to 1 right. */ hip?: number; /** On a chair: 0 upright, 1 slid down with the legs out, below 0 bent forward. */ slouch?: number; /** Asleep. */ doze?: boolean; /** Down on one knee. */ kneel?: boolean; /** Back or hip against something, one ankle over the other. */ prop?: boolean; /** Seconds, for one that ends by itself. */ lasts?: number }
const h = (at: V, point: V, palm: V, elbow: V, curl: number, more: Partial<Hold> = {}): Hold => ({ at, point, palm, elbow, curl, ...more });
const HANG = h([0.05, -0.965, 0.16], [0.16, -1, 0.02], [0.12, 0, -1], [-1, 0, 0.35], 0.38), POCKET = h([0.1, -0.83, 0.03], [0.35, -1, -0.12], [0, 0, -1], [-0.8, 0, 0.7], 0.3), AKIMBO = h([0.04, -0.70, 0.12], [0.7, -0.62, -0.5], [-0.35, 0.1, -1], [-0.35, 0, 1], 0.3);
const FOLD_R = h([0.40, -0.40, -0.44], [0.12, 0.22, -1], [-1, 0, 0], [0.1, -1, 0.45], 0.46), FOLD_L = h([0.32, -0.47, -0.40], [0.1, 0.1, -1], [-1, 0, -0.1], [0.0, -1, 0.5], 0.5);
const MUG = h([0.50, -0.45, 0.02], [0.92, 0.12, -0.42], [-0.3, 0, -1], [-0.3, -1, 0.35], 0.62), BOARD = h([0.42, -0.52, -0.16], [0.75, 0.1, -0.66], [-0.1, 1, 0], [-0.3, -1, 0.4], 0.3), TALK = h([0.36, 0.05, -0.20], [-0.12, 1, -0.35], [-0.5, 0, -1], [0.2, -1, 0.45], 0.66), LAP = h([0.52, -0.62, -0.02], [1, -0.32, -0.25], [0, -1, 0], [-0.6, -0.2, 1], 0.3), LAP_MUG = h([0.55, -0.50, -0.10], [0.95, 0.1, -0.35], [-0.2, 0, -1], [-0.4, -0.7, 0.8], 0.62);
const mix = (a: Hold, b: Hold, k: number): Hold => { const m = (p: V, q: V) => p.map((v, i) => v + (q[i] - v) * k) as V; return { at: m(a.at, b.at), point: m(a.point, b.point), palm: m(a.palm, b.palm), elbow: m(a.elbow, b.elbow), curl: a.curl + (b.curl - a.curl) * k, thumb: (a.thumb ?? 0) + ((b.thumb ?? 0) - (a.thumb ?? 0)) * k, up: (a.up ?? 0) + ((b.up ?? 0) - (a.up ?? 0)) * k }; };
const SIP = h([0.42, 0.10, -0.26], [0.35, 0.5, -0.8], [-0.7, 0.1, -0.6], [0.15, -1, 0.5], 0.62);
/** Up and down again within `n` seconds. */ const swell = (t: number, a: number, b: number, c: number, d: number) => { const s = (u: number) => { const k = Math.min(1, Math.max(0, u)); return k * k * (3 - 2 * k); }; return s((t - a) / (b - a)) * (1 - s((t - c) / (d - c))); };
/** For somebody who lives in a chair. The hands rest on the belly, one over the other. */
const BELLY_R = h([0.325, -0.60, -0.29], [0.10, -0.05, -1], [-1, 0.25, -0.1], [-0.35, -0.5, 1], 0.12), BELLY_L = h([0.27, -0.66, -0.23], [0.12, -0.12, -1], [-1, 0.25, -0.1], [-0.35, -0.5, 1], 0.12), THIGH = h([0.50, -0.74, 0.02], [1, -0.30, -0.35], [0, -1, 0], [-0.7, -0.2, 0.9], 0.34);
/** At a desk: one hand writes, the other holds the paper. */
const PEN = h([0.67, -0.455, -0.20], [0.72, -0.35, -0.6], [-0.35, -0.85, -0.3], [-0.2, -0.7, 0.9], 0.72), PAPER = h([0.67, -0.49, -0.02], [0.85, -0.12, -0.55], [0, -1, 0], [-0.2, -0.5, 1], 0.14);
/** Two hands low in front, for work beside a wheel. */
const LOW = h([0.82, -0.42, -0.08], [0.93, -0.32, -0.2], [-0.1, -0.55, -0.8], [-0.3, -0.4, 1], 0.3), KNEE = h([0.60, -0.52, 0.04], [0.92, -0.35, -0.2], [0, -1, 0], [-0.4, -0.3, 1], 0.32), CARRY = h([0.06, -0.955, 0.17], [0.16, -1, 0.0], [0.1, 0, -1], [-1, 0, 0.3], 0.86);
const FILL = h([0.66, -0.36, -0.12], [0.96, -0.18, -0.2], [-0.15, -0.1, -1], [-0.3, -0.9, 0.6], 0.72), REST = h([0.60, -0.44, 0.06], [0.95, -0.2, -0.3], [0, -1, 0], [-0.3, -0.7, 0.9], 0.1);
/** Leaning on something with a hand on it. */ const EDGE = h([-0.12, -0.72, 0.30], [0.1, -0.5, 0.6], [-0.2, -1, 0], [-1, 0, 0.4], 0.2), WARM = (t: number, s: number): Hold => h([0.50, -0.33 + s * 0.02 * Math.sin(t * 13), -0.30], [0.62, 0.62, -0.30], [0, 0, -1], [-0.2, -1, 0.7], 0.12);
export const POSES = {
  carry: { r: CARRY, l: HANG, props: ['chocks', null], hip: 0.5 }, haul: { r: h([0.24, -0.86, 0.13], [0.6, -0.8, -0.05], [-0.1, 0, -1], [-1, -0.1, 0.4], 0.8), l: HANG, props: ['nozzle', null] },
  chock: { r: t => mix(LOW, h([0.94, -0.28, -0.12], [0.97, -0.2, -0.2], [-0.1, -0.55, -0.8], [-0.3, -0.4, 1], 0.4), 0.5 + 0.5 * Math.sin(t * 2.6)), l: t => mix(LOW, h([0.90, -0.34, -0.08], [0.97, -0.2, -0.2], [-0.1, -0.55, -0.8], [-0.3, -0.4, 1], 0.4), 0.5 + 0.5 * Math.sin(t * 2.6 + 0.5)), kneel: true, lean: 0.86, nod: -0.2 },
  kneel: { r: LOW, l: KNEE, kneel: true, lean: 0.34, nod: -0.2 }, drain: { r: t => mix(LOW, h([0.70, -0.46, -0.05], [0.9, 0.1, -0.2], [0, 0.2, -1], [-0.3, -0.8, 0.7], 0.5), 0.5), l: KNEE, props: ['jar', null], kneel: true, lean: 0.22 },
  sample: { r: h([0.60, 0.10, -0.16], [0.35, 0.9, -0.25], [-0.2, 0.1, -1], [0, -1, 0.4], 0.55), l: POCKET, props: ['jar', null], nod: 0.22, hip: 0.4 },
  fill: { r: FILL, l: REST, props: ['nozzle', null], lean: 0.20, nod: -0.3, hip: 0.3 },
  touch: { r: t => h([0.72, -0.10 + 0.05 * Math.sin(t * 0.9), 0.02 + 0.16 * Math.sin(t * 0.7)], [0.95, 0.3, 0], [0.35, -0.9, 0], [-0.1, -1, 0.5], 0.08), l: HANG, hip: 0.5 }, rub: { r: t => WARM(t, 1), l: t => WARM(t, -1), hip: 0.4, lasts: 3.4 },
  leanfold: { r: FOLD_R, l: FOLD_L, prop: true }, leanmug: { r: MUG, l: EDGE, props: ['mug', null], prop: true }, leansip: { r: t => mix(MUG, SIP, swell(t, 0, 0.8, 2, 2.9)), l: EDGE, props: ['mug', null], prop: true, lasts: 3 }, leanphone: { r: h([0.40, -0.30, -0.18], [0.45, 0.75, -0.5], [-0.8, 0.5, 0.1], [-0.1, -1, 0.35], 0.5), l: EDGE, props: ['phone', null], nod: -0.5, prop: true }, leanhands: { r: EDGE, l: EDGE, prop: true },
  paperwork: { r: t => { const w = Math.sin(t * 0.9) > -0.5 ? 1 : 0.1; return { ...PEN, at: [0.67 + 0.010 * Math.sin(t * 10) * w, -0.455, -0.20 + 0.03 * Math.sin(t * 0.8) + 0.010 * Math.cos(t * 8.3) * w] }; }, l: PAPER, nod: -0.42, slouch: -0.32 },
  sitdesk: { r: PEN, l: PAPER, slouch: -0.12 },
  sitwave: { r: t => mix(PEN, h([0.52, 0.10, 0.26 + 0.035 * Math.sin(t * 10)], [-0.05, 1, 0.12 + 0.22 * Math.sin(t * 10)], [1, 0, -0.1], [-0.1, -1, 0.45], 0.08), swell(t, 0, 0.4, 1.4, 1.95)), l: PAPER, slouch: -0.1, lasts: 2 },
  slump: { r: BELLY_R, l: BELLY_L, slouch: 1 }, doze: { r: BELLY_R, l: BELLY_L, slouch: 1.12, nod: -0.62, doze: true },
  scratch: { r: t => { const k = swell(t, 0, 0.5, 2.4, 2.9); return mix(BELLY_R, h([0.36, -0.60 + 0.035 * Math.sin(t * 13) * k, -0.22], [0.25, -0.35, -1], [-1, -0.2, 0], [-0.3, -0.6, 1], 0.55), k); }, l: BELLY_L, slouch: 1, lasts: 3 },
  stroke: { r: t => { const k = swell(t, 0, 0.7, 2.6, 3.3); return mix(BELLY_R, h([0.34, 0.215 - 0.03 * Math.sin(t * 4.2), -0.335 + 0.03 * Math.sin(t * 4.2)], [-0.25, 0.75, -0.6], [-0.95, 0.1, 0.1], [0.3, -1, 0.5], 0.5), k); }, l: BELLY_L, slouch: 0.85, lasts: 3.4 },
  shoo: { r: t => { const k = swell(t, 0, 0.35, 1.7, 2.2), f = Math.sin(t * 11); return mix(BELLY_R, h([0.62, -0.02 + 0.03 * f, 0.06], [0.75, 0.35 + 0.65 * f, 0.1], [0.45, -1, 0], [0, -1, 0.55], 0.14), k); }, l: BELLY_L, slouch: 0.8, lasts: 2.3 },
  fish: { r: t => mix(BELLY_R, h([0.56, -0.24 + 0.02 * Math.sin(t * 6), 0.12 + 0.10 * swell(t, 1.1, 1.5, 9, 10)], [1, 0.12, 0.05], [0, 0, -1], [-0.3, -1, 0.6], 0.08), swell(t, 0, 0.5, 3.1, 3.7)), l: t => mix(BELLY_L, h([0.56, -0.24 + 0.02 * Math.sin(t * 6), 0.12 + 0.10 * swell(t, 1.1, 1.5, 9, 10)], [1, 0.12, 0.05], [0, 0, -1], [-0.3, -1, 0.6], 0.08), swell(t, 0, 0.5, 3.1, 3.7)), slouch: 0.45, lasts: 3.8 },
  offer: { r: t => mix(THIGH, h([0.80, -0.30, -0.10], [0.95, 0.12, -0.2], [0.05, 1, -0.1], [-0.2, -1, 0.35], 0.42), swell(t, 0, 0.7, 3.3, 4)), l: THIGH, props: ['meat', null], slouch: -0.25, lasts: 4.1 },
  out: { r: t => mix(THIGH, h([0.90, 0.04 + 0.05 * Math.sin(t * 9), 0.22], [1, 0.05 + 0.2 * Math.sin(t * 9), 0.25], [0, -0.8, -0.6], [0, -1, 0.4], 0.3), swell(t, 0, 0.25, 3, 3.6)), l: THIGH, slouch: -0.6, lasts: 3.7 },
  palms: { r: t => mix(BELLY_R, h([0.44, -0.46, 0.34], [0.72, 0.12, 0.7], [0, 1, 0.1], [-0.5, -1, 0.1], 0.14, { up: 0.7 }), swell(t, 0, 0.4, 1.9, 2.5)), l: t => mix(BELLY_L, h([0.44, -0.46, 0.34], [0.72, 0.12, 0.7], [0, 1, 0.1], [-0.5, -1, 0.1], 0.14, { up: 0.7 }), swell(t, 0, 0.4, 1.9, 2.5)), slouch: 0.6, lasts: 2.6 },
  stand: { r: HANG, l: HANG, hip: 0.6 }, pockets: { r: POCKET, l: POCKET, hip: -0.7 }, hips: { r: AKIMBO, l: AKIMBO, hip: 0.5 }, onehip: { r: AKIMBO, l: HANG, hip: 0.9 }, folded: { r: FOLD_R, l: FOLD_L, hip: 0.4 },
  mug: { r: MUG, l: POCKET, props: ['mug', null], hip: -0.6 }, sip: { r: t => mix(MUG, SIP, swell(t, 0, 0.8, 2, 2.9)), l: POCKET, props: ['mug', null], hip: -0.6, lasts: 3 },
  board: { r: HANG, l: BOARD, props: [null, 'board'], hip: 0.4 }, write: { r: t => h([0.47 + 0.012 * Math.sin(t * 9), -0.41, -0.33 + 0.03 * Math.sin(t * 3.1) + 0.012 * Math.cos(t * 9)], [0.55, -0.5, -0.7], [-0.4, -0.8, -0.4], [-0.1, -1, 0.7], 0.75), l: BOARD, props: [null, 'board'], nod: -0.45, hip: 0.4 },
  radio: { r: TALK, l: HANG, props: ['radio', null], hip: 0.5 }, phone: { r: h([0.40, -0.30, -0.18], [0.45, 0.75, -0.5], [-0.8, 0.5, 0.1], [-0.1, -1, 0.35], 0.5), l: POCKET, props: ['phone', null], nod: -0.5, hip: 0.7 },
  sit: { r: LAP, l: LAP }, sitmug: { r: LAP_MUG, l: LAP, props: ['mug', null] }, sitsip: { r: t => mix(LAP_MUG, SIP, swell(t, 0, 0.9, 2.1, 3)), l: LAP, props: ['mug', null], lasts: 3.1 }, sitfold: { r: FOLD_R, l: FOLD_L },
  wave: { r: t => h([0.22, 0.42, 0.42], [0.05, 1, 0.42 * Math.sin(t * 9)], [1, 0, 0.1], [0, -1, 0.6], 0.06, { up: 0.3 }), l: HANG, lasts: 2.2 },
  thumb: { r: h([0.62, -0.18, 0.08], [0.55, 0.1, -0.85], [-0.75, 0, -0.65], [-0.2, -1, 0.4], 1, { thumb: 1 }), l: HANG, lasts: 2.4 },
  point: { r: h([0.93, -0.08, 0.10], [1, -0.05, 0.02], [0, -0.6, -0.8], [0, -1, 0.3], 0.35), l: AKIMBO, lasts: 2.2 },
  shrug: { r: h([0.38, -0.44, 0.42], [0.62, 0.1, 0.8], [0, 1, 0.1], [-0.5, -1, 0.1], 0.12, { up: 1 }), l: h([0.38, -0.44, 0.42], [0.62, 0.1, 0.8], [0, 1, 0.1], [-0.5, -1, 0.1], 0.12, { up: 1 }), lasts: 1.9 },
  facepalm: { r: h([0.37, 0.33, -0.30], [-0.35, 0.72, -0.6], [-0.95, -0.1, -0.2], [0.4, -1, 0.5], 0.16), l: AKIMBO, lean: 0.1, nod: -0.42, lasts: 2.6 },
  heads: { r: h([0.12, 0.50, 0.02], [-0.45, 0.55, -0.7], [-0.4, -0.2, -0.9], [0.1, -0.1, 1], 0.2, { up: 0.6 }), l: h([0.12, 0.50, 0.02], [-0.45, 0.55, -0.7], [-0.4, -0.2, -0.9], [0.1, -0.1, 1], 0.2, { up: 0.6 }), lasts: 2.6 },
  clap: { r: t => h([0.52, -0.30, -0.20 + 0.11 * Math.max(0, Math.sin(t * 11))], [0.7, 0.65, -0.3], [0.1, 0.1, -1], [-0.2, -1, 0.8], 0.1), l: t => h([0.52, -0.30, -0.20 + 0.11 * Math.max(0, Math.sin(t * 11))], [0.7, 0.65, -0.3], [0.1, 0.1, -1], [-0.2, -1, 0.8], 0.1), lasts: 2.6 },
  stop: { r: h([0.10, 0.90, -0.28], [0.1, 1, -0.45], [1, 0, 0], [0.1, 0, 1], 0.06, { up: 1 }), l: h([0.18, 0.90, -0.28], [0.1, 1, -0.45], [1, 0, 0], [0.1, 0, 1], 0.06, { up: 1 }), lasts: 2.2 },
  watch: { r: HANG, l: h([0.42, -0.22, -0.30], [0.1, 0.1, -1], [-0.2, -1, 0], [0.2, -1, 0.7], 0.45), nod: -0.35, lasts: 2.4 },
} satisfies Record<string, Pose>;
export type PoseName = keyof typeof POSES;
export type Feeling = 'plain' | 'smile' | 'grin' | 'worry' | 'wince' | 'stern' | 'bored' | 'surprise';
export const FEELINGS: Record<Feeling, Record<string, number>> = {
  plain: { smile: 0.12, browUp: 0.05 }, smile: { smile: 0.55, squint: 0.2, browUp: 0.12 }, grin: { smile: 1, squint: 0.35, browUp: 0.3, jaw: 0.12 }, worry: { browUp: 0.75, browDown: 0.2, press: 0.45 }, wince: { smile: 0.3, squint: 1, browDown: 0.9, jaw: 0.18 },
  stern: { browDown: 0.75, press: 0.4, squint: 0.35 }, bored: { press: 0.12, blink: 0.28, browUp: 0.2 }, surprise: { browUp: 1, jaw: 0.42 },
};
