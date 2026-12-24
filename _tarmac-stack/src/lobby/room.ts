import { BAY, bayCorners } from '../render/bay.ts';
import { Build, type Hole, type V3 } from './build.ts';

/**
 * Inside Jacob's Jet Center: the lobby with a kitchen behind it, and the line room where the linemen sit. x is west, y up and z north,
 * in metres, in the frame of the airport (render/billings.ts), so the windows line up with the ones outside.
 *
 * The lobby follows a photo that looks west to the main door: ramp and reception on the right, fireplace at the far end. Sizes are scaled from it
 * and from the outside of the building. The east end follows a second photo, taken from the front desk towards the wall map and the kitchen, and what the
 * player says of the place: stairs past the ramp door, and a door to the maintenance hangar. The line room, the stairs and the corridor follow the player's drawing and corrections. After a change, run
 * scripts/run-ts.sh tools/lobby/bake.ts to work out the light again.
 */
export const N = -14.95, /** East end of the lobby, by the snack machine. */ E = -17.6, /** Further north it goes on to here, along the office, up to the staff door. */ E2 = -20.2, W = 7.45, /** The back wall: one straight wall, about 15 ft from the front desk by the two photos (give or take 2 ft). To move it, change this. */ S1 = -22.75, /** Edge of the low ceiling along the back wall, and where that open strip starts. */ LIP = S1 + 1.35, STEP = -8.8, LOW = 3.05, HIGH = 5.3;
/** The line crew's building, joined to the east end of the main one: their room, then the lockers behind it. */
export const LINE = { x0: -30.1, x1: -24.32, z0: -21.6, z1: N, h: 2.75 }, LOCKERS = { z0: -28.4, z1: -21.75, h: 2.6, door: [-29.95, -28.95, 0, 2.12] as Hole, /** To the outside, in the east wall. */ out: [-23.35, -22.4, 0, 2.15] as Hole },
  /** Opening from the lobby to the staff corridor. */ GAP = { z0: -20.75, z1: -19.75, h: 2.2 },
  /** The staff corridor: straight, a little askew, from `x1` to `x0`. North and south wall where they meet the lobby (`near`) and the line room (`far`). Where it sits is from the player's marks on a plan; its length is a guess. */
  HALL = { x0: -24.1, x1: E2 - 0.12, near: [-20.86, -19.66], far: [-20.5, -19.3], h: 2.6, door: [-20.35, -19.35, 0, 2.12] as Hole },
  /** South wall of the lobby between E2 and E, in line with that of the corridor: its z at both ends. */ SOUTH = [-20.87, -21.11],
  /** Bar and training desk in the line room, from the player's drawing. */ BAR = { x0: -26.63, x1: -25.98, z0: -17.85, h: 1.06 }, DESK = { x0: -30.07, x1: -29.2, z0: -19.95, z1: -18.25 },
  /** The line manager's office, towards the shack. You go in from the lobby, through its south wall, next to the staff door. It has the first big window from the shack, where a photo at dusk shows a desk and papers on a wall, and runs on behind the plain metal wall, which has no window. `side` and `back` are its walls as the lobby sees them. */ OFFICE = { x0: -20.2, x1: -14.42, z0: -17.88, z1: N, h: 2.75, side: -14.3, back: -18.1, door: [-19.9, -19, 0, 2.1] as Hole },
  /** Coffee and ice: one rectangle, behind the map wall. */ KITCHEN = { x0: -17.5, x1: -11.25, z0: S1 - 3, z1: S1 - 0.2, h: 2.7, door: [-16.5, -14.55, 0, 2.12] as Hole }, /** Two flights side by side, with a landing at the ramp wall. The lower one is to the west and comes down facing the map wall. `head` is the end of the well upstairs. */ STAIRS = { x0: -13.25, x1: -10.65, wide: 1.23, run: 0.28, low: 9, high: 8, rise: 3.4 / 19, edge: N - 1.15, head: -19.4, top: 5.9 }, MX = { x0: -10.95, x1: -10, h: 2.1 }, PORCH = { x0: -10.95, x1: -7.68, z1: -13.05, h: 2.95 };
const px = (p: number) => -24.1 + (p - 255) * 31.8 / 1430;
/** Ground-floor windows to the ramp, the same as outside: from, to, panes. */
export const RAMP_WINDOWS: [number, number, number][] = [[562, 684, 2], [710, 824, 2], [1012, 1112, 2], [1138, 1252, 2], [1282, 1392, 2], [1424, 1530, 2], [1560, 1604, 1]].map(([a, b, n]) => [px(a), px(b), n]);
export const PORCH_WINDOW: [number, number] = [px(886), px(946)];
/** Light sources. `kind`: 0 warm downlight, 1 cool ceiling panel, 2 the fire. */
export const LAMPS: { at: V3; kind: 0 | 1 | 2; power: number }[] = [
  ...[[-9.7, -17.2], [-13.78, -16.6], [-15.6, -19.1], [-18.9, -19.5], [-16.2, -20.6], [-13.3, -20.4]].map(([x, z]) => ({ at: [x, LOW - 0.02, z] as V3, kind: 0 as const, power: 3.1 })), { at: [-22.2, HALL.h - 0.02, -20.08] as V3, kind: 0 as const, power: 2.2 }, ...[-9, -6, -3, 0, 3, 6].flatMap(x => [-18.7, -20.9].map(z => ({ at: [x, LOW - 0.02, z] as V3, kind: 0 as const, power: 2.5 }))), ...[-1.5, 1.5, 4.5].map(x => ({ at: [x, LOW - 0.02, -16.3] as V3, kind: 0 as const, power: 2.2 })),
  ...[-7.6, -6.7, -5.8, -4.9].map(x => ({ at: [x, 2.78, -17.1] as V3, kind: 0 as const, power: 1.3 })), ...[-6, 0, 5].map(x => ({ at: [x, HIGH - 0.02, -22.1] as V3, kind: 0 as const, power: 2.6 })), { at: [-9.3, 2.9, -14], kind: 0, power: 1.5 }, ...[[-16.2, S1 - 1.3], [-14.2, S1 - 1.7], [-12.5, S1 - 1.3]].map(([x, z]) => ({ at: [x, 2.68, z] as V3, kind: 0 as const, power: 2.4 })), { at: [-11.95, 5.88, -16.8], kind: 0, power: 3 }, ...[-16.9, -19.7].map(z => ({ at: [-27.3, 2.72, z] as V3, kind: 1 as const, power: 3.8 })), ...[-23.1, -25.25, -27.5].map(z => ({ at: [-27.7, 2.57, z] as V3, kind: 1 as const, power: 2.6 })), { at: [-16.2, 2.72, -16.5], kind: 1, power: 2 }, { at: [-18.8, 2.72, -16.4], kind: 1, power: 1.5 }, { at: [6.75, 0.62, -18.05], kind: 2, power: 1.5 },
];
/** Openings that let daylight in: corner and two sides. */ export const DAY: { o: V3; u: V3; v: V3 }[] = [];

/** Middle of each mat, and the way it runs. */ export const MATS: [number, number, number, number][] = [[-9.72, -17.35, 0, -1], [-6.8, -18.78, -1, 0], [-3.42, -19.97, -0.87, 0.49], [-0.12, -21.0, -1, 0], [3.02, -21.0, -1, 0]];
/** Things that stop a walker: a box on the floor, or a round one with `r`. */
export type Block = { x0: number; x1: number; z0: number; z1: number } | { x: number; z: number; r: number };
export const BLOCKS: Block[] = [];
/** Places to do something: how near to stand, and where to look. */
export interface Spot { id: 'board' | 'training' | 'ramp' | 'ramp-west' | 'line-door' | 'main-door' | 'locker-door' | 'sofa' | 'rocker' | 'chair' | 'sill' | 'radar' | 'hangar'; label: string; x: number; z: number; reach: number; y: number; /** Seat: eye height and heading (0 faces west, a quarter turn faces south). */ seat?: { x: number; y: number; z: number; yaw: number } }
export const SPOTS: Spot[] = [
  { id: 'ramp', label: 'Out to the ramp', x: PORCH.x0, z: -14, y: 1.3, reach: 1.7 }, { id: 'ramp-west', label: 'Out to the ramp', x: PORCH.x1, z: -14, y: 1.3, reach: 1.7 }, { id: 'main-door', label: 'Out by the car park', x: W, z: -21.08, y: 1.3, reach: 1.7 }, { id: 'line-door', label: 'Out to the ramp', x: -25.47, z: N, y: 1.3, reach: 1.6 }, { id: 'locker-door', label: 'Go outside', x: LINE.x0, z: -22.88, y: 1.3, reach: 1.5 },
  { id: 'board', label: 'Pick a job', x: DESK.x0 + 0.4, z: (DESK.z0 + DESK.z1) / 2 - 0.36, y: 1, reach: 1.9 },
  /* The left screen has the training on it, and is read from the desk chair. */ { id: 'training', label: 'Sit down: training', x: DESK.x0 + 0.4, z: (DESK.z0 + DESK.z1) / 2 + 0.36, y: 1, reach: 1.9, seat: { x: DESK.x1 + 0.4, y: 1.08, z: (DESK.z0 + DESK.z1) / 2, yaw: Math.PI } },
  { id: 'sofa', label: 'Sit down', x: 2.3, z: -19.1, y: 0.5, reach: 1.9, seat: { x: 2.55, y: 1.08, z: -18.9, yaw: -0.06 } },
  { id: 'rocker', label: 'Sit down', x: -3.1, z: -22.0, y: 0.5, reach: 1.5, seat: { x: -3.1, y: 1.1, z: -21.95, yaw: -0.75 } }, { id: 'sill', label: 'Sit in the window', x: -28.28, z: -15.1, y: 0.7, reach: 1.2, seat: { x: -28.28, y: 1.4, z: -14.92, yaw: -1.5 } }, { id: 'radar', label: 'Look at the radar', x: -26.47, z: -15.2, y: 1.72, reach: 1.9, seat: { x: -26.47, y: 1.72, z: -16.09, yaw: -Math.PI / 2 } }, { id: 'hangar', label: 'Try the door', x: -10.47, z: S1, y: 1.1, reach: 1.35 }, { id: 'chair', label: 'Sit down', x: -26.98, z: -17.45, y: 0.5, reach: 1.4, seat: { x: -27.04, y: 1.15, z: -17.41, yaw: -2.52 } },
];
/** Today's planes, on a screen of the training computer: its width and height. */ export const BOARD = { w: 0.62, h: 0.4 };
/** The four chairs in the line room, turned to its middle. `yaw` is where somebody in one looks: 0 west, a quarter turn south. The pad is `SEAT` high. */ export const SEAT = 0.5, CHAIRS = [[-26.98, -15.58], [-29.76, -15.62], [-26.98, -17.45], [-29.76, -17.5]].map(([x, z]) => ({ x, z, yaw: Math.atan2(z + 16.54, -28.37 - x) })),
  /** This one is Male Dartin's: it sees the ramp door and the window. */ DARTINS = CHAIRS[3], /** And this one is for the player. */ FREE = CHAIRS[2];
/** The flight map on the ramp wall of the line room, between the door and the bay window: its middle and size. */ export const RADAR = { x: -26.47, y: 1.72, z: N, w: 0.76, h: 0.475 };
/** The cabinet with a model of every parked aircraft. */
export const CABINET = { x0: -6.6, x1: -5.36, z0: S1 + 0.03, z1: S1 + 0.5, shelves: [0.62, 0.98, 1.34, 1.7], h: 2.12 };
/** Pictures in the art texture: left, bottom, right, top. */
/** Cells given in pixels from the top left of the 1024 by 1024 sheet. */
function cells<T extends Record<string, readonly number[]>>(c: T) { return Object.fromEntries(Object.entries(c).map(([k, [x, y, w, h]]) => [k, [(x + 2) / 1024, 1 - (y + h - 2) / 1024, (x + w - 2) / 1024, 1 - (y + 2) / 1024]])) as unknown as { [K in keyof T]: [number, number, number, number] }; }
const half = <T extends Record<string, readonly number[]>>(cells: T) => Object.fromEntries(Object.entries(cells).map(([k, [a, b, c, d]]) => [k, [a, 0.5 + b / 2, c, 0.5 + d / 2]])) as unknown as { [K in keyof T]: [number, number, number, number] };
const ART = { ...half({ vista: [0, 0.5, 0.5, 1], jet: [0.5, 0.5, 0.75, 1], emblem: [0.75, 0.5, 1, 1], welcome: [0, 0, 0.25, 0.5], exit: [0.25, 0.375, 0.5, 0.5], crew: [0.25, 0.25, 0.5, 0.375], map: [0.5, 0, 0.75, 0.5], calendar: [0.75, 0, 0.875, 0.5], clock: [0.875, 0.25, 1, 0.5], screen: [0.25, 0, 0.5, 0.25] }),
  ...cells({ rug: [0, 512, 256, 256], chart: [256, 512, 512, 288], snacks: [768, 512, 128, 256], drinks: [896, 512, 128, 256], coffee: [0, 768, 256, 48], hangar: [0, 816, 256, 48], atis: [0, 864, 128, 64], wings: [256, 800, 320, 96], sheet: [576, 800, 192, 112], tv: [768, 768, 256, 144], lesson: [256, 912, 192, 108] }) };

const CREAM = '#c9b994', TAN = '#b39c6e', PLASTER = '#d8cdb4', BLACK = '#15130f', BURGUNDY = '#4a1f1c', CHERRY = '#6e2f1b', PINE = '#c2935a', OAK = '#7d5230', GREEN = '#24482f', LEATHER = '#2c1c17', STEEL = '#8b9094', FERN = ['#3f6a2c', '#345c2a', '#4c7a33'];
const solid = (x0: number, z0: number, x1: number, z1: number) => { BLOCKS.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) }); };

/** How deep the holes of the ramp windows are, and how far out their frame sits: right behind the frame drawn on the outside, so that from the ramp the two are one, with no gap to look through. */
const RECESS = 0.36, PANE = 0.325;
/** Black frame, middle bars and a pane, in a hole of a wall. */
function glazing(b: Build, axis: 'x' | 'z', at: number, a: number, c: number, lo: number, hi: number, panes: number, sky = true, bar = 0.055, lap = sky ? 0.05 : 0) {
  // The outer bars reach a little into the wall all round (`lap`): the opening drawn from outside is a touch larger than the hole, and lit wall would show there as a thin line.
  const t = 0.05, y0 = lo - lap, y1 = hi + lap, s0 = a - lap, s1 = c + lap;
  const post = (p: number, q: number) => (axis === 'x' ? b.box('plain', p, y0, at - t, q, y1, at + t, BLACK, 'yY', 1) : b.box('plain', at - t, y0, p, at + t, y1, q, BLACK, 'yY', 1));
  const rail = (p: number, q: number) => (axis === 'x' ? b.box('plain', s0, p, at - t, s1, q, at + t, BLACK, 'xX', 1) : b.box('plain', at - t, p, s0, at + t, q, s1, BLACK, 'zZ', 1));
  post(s0, a + bar); post(c - bar, s1); for (let i = 1; i < panes; i++) { const m = a + (c - a) * i / panes; post(m - bar / 2, m + bar / 2); } rail(y0, lo + bar); rail(hi - bar, y1);
  if (axis === 'x') b.flat('glass', [a, lo, at], [c - a, 0, 0], [0, hi - lo, 0], '#8fa0a4', 9); else b.flat('glass', [at, lo, a], [0, 0, c - a], [0, hi - lo, 0], '#8fa0a4', 9);
  if (sky) DAY.push(axis === 'x' ? { o: [a, lo, at], u: [c - a, 0, 0], v: [0, hi - lo, 0] } : { o: [at, lo, a], u: [0, 0, c - a], v: [0, hi - lo, 0] });
}
/** Downlight: a bright disc in a dark ring. */
const downlight = (b: Build, [x, y, z]: V3, r = 0.085) => { b.rod('plain', [x, y - 0.012, z], [x, y + 0.02, z], r * 1.35, r * 1.35, '#d9cfb8', 14, false); b.rod('glow', [x, y - 0.016, z], [x, y - 0.012, z], r, r, '#ffd9a0', 14); };
/** Plant: arching blades from a pot. */
function plant(b: Build, x: number, z: number, high: number, wide: number, pot: string, seed: number, y = 0, stand = true) {
  let s = seed * 7919 + 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, r = Math.min(0.2, wide * 0.32), ph = Math.min(0.34, high * 0.28); b.rod('plain', [x, y, z], [x, y + ph, z], r * 0.75, r, pot, 12); if (stand) BLOCKS.push({ x, z, r: r + 0.05 });
  const stems = high > 1 ? 5 : 1; for (let k = 0; k < stems; k++) { const a0 = rnd() * 6.3, lean = stems > 1 ? 0.08 + rnd() * 0.12 : 0, h = high * (0.55 + rnd() * 0.35), top: V3 = [x + Math.cos(a0) * lean, y + ph + (stems > 1 ? h - ph : 0), z + Math.sin(a0) * lean]; if (stems > 1) b.rod('leaf', [x + Math.cos(a0) * 0.04, y + ph, z + Math.sin(a0) * 0.04], top, 0.012, 0.007, '#5b6b34', 5, false);
    const n = stems > 1 ? 15 : 26; for (let i = 0; i < n; i++) { const a = a0 + i * 2.4 + rnd() * 0.5, t = i / n, l = wide * (0.45 + rnd() * 0.45), q = stems > 1 ? [top[0], y + ph + (top[1] - y - ph) * (0.35 + 0.65 * t), top[2]] as V3 : [x, y + ph, z] as V3, up = stems > 1 ? 0.15 + rnd() * 0.2 : (high - ph) * (0.35 + rnd() * 0.75); b.blade(q, [Math.cos(a) * l, up, Math.sin(a) * l], wide * (stems > 1 ? 0.13 : 0.1), 0.18 + rnd() * 0.3 * wide, FERN[i % 3]); } }
}
/** Framed picture on a wall whose room side is `yaw` (0 faces north). */
function picture(b: Build, x: number, y: number, z: number, yaw: number, w: number, h: number, cell: readonly number[], frame = OAK, edge = 0.05) { b.at(x, y, z, yaw, () => { if (edge) b.box('wood', -w / 2 - edge, -h / 2 - edge, 0, w / 2 + edge, h / 2 + edge, 0.03, frame, 'z', 1); b.flat('art', [-w / 2, -h / 2, 0.036], [w, 0, 0], [0, h, 0], '#ffffff', 0.4, cell as [number, number, number, number]); }); }

function shell(b: Build) {
  // Carpet by the ramp door, polished tile for the rest.
  const EDGE = -8.95; b.flat('carpet', [OFFICE.side, 0.04, N], [EDGE - OFFICE.side, 0, 0], [0, 0, S1 - N], '#66644f', 0.25); b.flat('carpet', [E, 0.04, OFFICE.back], [OFFICE.side - E, 0, 0], [0, 0, S1 - OFFICE.back], '#66644f', 0.25); b.flat('carpet', [E2, 0.04, OFFICE.back], [E - E2, 0, 0], [0, 0, SOUTH[1] - OFFICE.back], '#66644f', 0.25); b.flat('tile', [EDGE, 0.04, N], [W - EDGE, 0, 0], [0, 0, S1 - N], '#cbbb98', 0.25); b.box('plain', EDGE - 0.03, 0.04, S1, EDGE + 0.02, 0.052, N, '#8a7a58', 'yzZ', 1);
  // Every one has the emblem in the middle, the right way up for somebody coming in from the ramp.
  // Mats, measured from the photo: five of about 3 by 10 ft. One comes in from the ramp door, one lies along the front desk, one turns towards the
  // main door and two lie end to end up to it. (x, z) is the middle, (dx, dz) the way they run, which is also up for the emblem: it reads right as you come in.
  for (const [x, z, dx, dz] of MATS) b.at(x, 0, z, Math.atan2(-dz, dx), () => { const l = 1.525, w = 0.46, e = 0.37; b.flat('art', [-e, 0.06, -e], [0, 0, 2 * e], [2 * e, 0, 0], '#ffffff', 0.3, ART.rug); b.flat('runner', [-l, 0.052, w], [2 * l, 0, 0], [0, 0, -2 * w], '#2f5136', 0.3); for (const s of [-w, w]) b.box('plain', -l, 0.042, s - 0.025, l, 0.054, s + 0.025, '#1d3324', 'y', 1); for (const s of [-l, l]) b.box('plain', s - 0.025, 0.042, -w, s + 0.025, 0.054, w, '#1d3324', 'y', 1); });
  // Walls. North is the ramp side.
  const win: Hole[] = RAMP_WINDOWS.filter(q => q[0] > OFFICE.side).map(([a, c]) => [a, c, 0.75, 2.75]); { const door = -10.42; b.wall('x', N, OFFICE.side, door, 0, LOW, -1, CREAM, win.filter(q => q[0] < door), RECESS); b.wall('x', N, door, -8.33, 0, LOW, -1, CREAM, [[-10.4, -8.35, 0, 2.5]]); b.wall('x', N, -8.33, W, 0, LOW, -1, CREAM, win.filter(q => q[0] > door), RECESS); } b.wall('x', OFFICE.back, E2, OFFICE.side, 0, LOW, -1, CREAM, [OFFICE.door], 0.11); b.wall('z', OFFICE.side, OFFICE.back, N, 0, LOW, 1, CREAM); { const [a, c, , top] = OFFICE.door, k = '#4a3626'; for (const [z, f] of [[OFFICE.back - 0.02, 'Z'], [OFFICE.z0, 'z']] as const) { for (const x of [a - 0.07, c]) b.box('wood', x, 0.04, z, x + 0.07, top + 0.07, z + 0.02, k, f + 'y'); b.box('wood', a, top, z, c, top + 0.07, z + 0.02, k, f + 'xX'); } b.flat('carpet', [a, 0.041, OFFICE.z0], [c - a, 0, 0], [0, 0, OFFICE.back - OFFICE.z0], '#66644f', 0.3); } for (const [a, c, n] of RAMP_WINDOWS) if (a > OFFICE.side) glazing(b, 'x', N + PANE, a, c, 0.75, 2.75, n);
  for (const x of [-14.13, -11.2, -7.72, -4.75, -1.6, 1.54, 4.58]) b.box(x === -7.72 || x === -4.75 ? 'stone' : 'wall', x - 0.16, 0, N - 0.13, x + 0.16, LOW, N, TAN, 'yYZ');
  hall(b); office(b); b.wall('x', S1, E, STEP, 0, LOW, 1, TAN, [KITCHEN.door], 0.2); b.wall('x', S1, STEP, W, 0, HIGH, 1, TAN); b.wall('z', STEP, S1, LIP, LOW, HIGH, 1, TAN);
  const far: Hole[] = [[-22.62, -21.83, 0.43, 2.62], [-21.6, -20.55, 0, 2.35], [-20.21, -19.42, 0.43, 2.62], [-16.55, -15.76, 0.43, 2.62]], [, [d0, d1]] = far; b.wall('z', W, S1, N, 0, LOW, -1, CREAM, far, 0.455); b.wall('z', W, S1, LIP, LOW, HIGH, -1, CREAM, [[S1 + 0.2, LIP - 0.2, 4.15, 5.2]]);
  for (const [a, c, lo, hi] of [far[0], far[2], far[3]]) glazing(b, 'z', W + 0.41, a, c, lo, hi, 1); glazing(b, 'z', W + 0.16, S1 + 0.2, LIP - 0.2, 4.15, 5.2, 1);
  // Round the main door. The leaves of all doors are in leaves.ts.
  b.box('plain', W + 0.21, 0.04, d0 - 0.03, W + 0.47, 2.36, d0 + 0.015, BLACK, 'xXzyY', 1); b.box('plain', W + 0.21, 0.04, d1 - 0.015, W + 0.47, 2.36, d1 + 0.03, BLACK, 'xXZyY', 1); b.box('plain', W + 0.21, 2.34, d0, W + 0.47, 2.36, d1, BLACK, 'xXY', 1); b.flat('tile', [W, 0.04, d1], [0.47, 0, 0], [0, 0, d0 - d1], '#8a7d64', 1);
  // Ceilings: low over the lobby, open to the roof along the south side.
  { const { x0, x1, edge, high, run } = STAIRS, z = edge - high * run; b.flat('ceiling', [E2, LOW, SOUTH[1]], [E - E2, 0, 0], [0, 0, OFFICE.back - SOUTH[1]], PLASTER, 0.45); b.flat('ceiling', [E, LOW, S1], [STEP - E, 0, 0], [0, 0, z - S1], PLASTER, 0.45); b.flat('ceiling', [E, LOW, z], [x0 - E, 0, 0], [0, 0, OFFICE.back - z], PLASTER, 0.45); b.flat('ceiling', [OFFICE.side, LOW, OFFICE.back], [x0 - OFFICE.side, 0, 0], [0, 0, N - OFFICE.back], PLASTER, 0.45); b.flat('ceiling', [x1, LOW, z], [STEP - x1, 0, 0], [0, 0, N - z], PLASTER, 0.45); } b.flat('ceiling', [STEP, LOW, LIP], [W - STEP, 0, 0], [0, 0, N - LIP], PLASTER, 0.45); b.flat('wood', [STEP, HIGH, S1], [W - STEP, 0, 0], [0, 0, LIP - S1], '#4a3222', 0.6); b.wall('x', LIP, STEP, W, LOW, HIGH, -1, '#5b3f2c', [], 0.2, 'wood');
  // Dark red steel: one beam across the room with a cable duct on it, one along the edge of the low ceiling, and rafters up in the open part.
  const beam = (x0: number, z0: number, x1: number, z1: number, lo: number, hi: number, skip: string) => b.box('plain', x0, lo, z0, x1, hi, z1, BURGUNDY, skip, 0.4); beam(-10.56, S1, -10.3, N, 2.6, LOW, 'YzZ'); beam(-10.62, S1, -10.24, N, 2.56, 2.61, 'zZ'); b.box('plain', -10.22, 2.92, S1, -10.13, 2.99, N, '#d9d2c0', 'zZX', 0.6);
  beam(STEP, LIP - 0.24, W, LIP + 0.02, 2.62, LOW + 0.25, 'xX'); for (const x of [-7, -3.7, -0.5, 3, 6]) { b.box('plain', x - 0.1, HIGH - 0.42, S1, x + 0.1, HIGH, LIP - 0.02, BURGUNDY, 'YzZ', 0.6); b.box('plain', x - 0.09, LOW, LIP - 0.2, x + 0.09, HIGH - 0.4, LIP - 0.02, BURGUNDY, 'yYZ', 0.6); }
  for (const l of LAMPS) if (l.kind === 0 && l.power !== 1.3) downlight(b, l.at); b.box('plain', -10.4, LOW - 0.02, -21.9, -9.3, LOW - 0.004, -21.6, '#8f8568', 'Y', 1);
  // Skirting.
  for (const [x0, x1, z, s] of [[E, KITCHEN.door[0], S1, 1], [KITCHEN.door[1], MX.x0 - 0.08, S1, 1], [MX.x1 + 0.08, W, S1, 1]] as const) b.box('plain', x0, 0.04, z, x1, 0.14, z + 0.015 * s, '#2b221b', 'yxXz', 1); for (const [z0, z1, x] of [[S1, -21.62, W], [-20.53, -19.15, W], [-16.95, N, W]] as const) b.box('plain', x - 0.015, 0.04, z0, x, 0.14, z1, '#2b221b', 'yXzZ', 1);
}

/** The porch: a glass door to the ramp on its east and its west side, and one into the lobby. */
function porch(b: Build) {
  const { x0, x1, z1, h } = PORCH, z0 = N + 0.22; b.flat('carpet', [x0, 0.04, z1], [x1 - x0, 0, 0], [0, 0, N - z1], '#574a3c', 0.3); b.flat('ceiling', [x0, h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], PLASTER, 0.5);
  b.wall('x', z1, x0, x1, 0, h, -1, CREAM, [[PORCH_WINDOW[0], PORCH_WINDOW[1], 0.93, 2.42]], 0.24); glazing(b, 'x', z1 + 0.2, PORCH_WINDOW[0], PORCH_WINDOW[1], 0.93, 2.42, 1);
  for (const [x, o] of [[x0, -1], [x1, 1]] as const) {
    const box = (p: number, q: number, y0: number, za: number, y1: number, zb: number, skip: string) => b.box('plain', Math.min(x + o * p, x + o * q), y0, za, Math.max(x + o * p, x + o * q), y1, zb, BLACK, skip, 1); b.wall('z', x, z0, z1, 0, h, -o as 1 | -1, CREAM, [[-14.6, -13.4, 0, 2.75]], 0.12); DAY.push(o < 0 ? { o: [x - 0.1, 0.1, -14.55], u: [0, 0, 1.1], v: [0, 2.6, 0] } : { o: [x + 0.1, 0.1, -13.45], u: [0, 0, -1.1], v: [0, 2.6, 0] });
    for (const [a, c, k] of [[-14.62, -14.555, 'z'], [-13.445, -13.38, 'Z']] as const) box(0.1, 0.33, 0.04, a, 2.77, c, 'xXyY' + k); box(0.1, 0.33, 2.7, -14.6, 2.77, -13.4, 'xXY'); /* A small window over the door. */ box(0.22, 0.33, 2.14, -14.6, 2.2, -13.4, 'zZ'); b.flat('glass', [x + o * 0.28, 2.2, -14.555], [0, 0, 1.11], [0, 0.5, 0], '#8fa0a4', 9); b.flat('carpet', [o < 0 ? x - 0.32 : x, 0.04, -13.4], [0.32, 0, 0], [0, 0, -1.2], '#574a3c', 1);
  }
  b.wall('x', z0, x0, x1, 0, h, 1, CREAM, [[-10.4, -8.35, 0, 2.5]], 0.001);
  // Inner door: a side pane, and the frame of the leaf.
  glazing(b, 'x', N + 0.1, -10.4, -9.8, 0.04, 2.5, 1, false, 0.07); b.box('plain', -10.4, 2.43, N + 0.05, -8.35, 2.5, N + 0.15, BLACK, 'Y', 1); b.box('plain', -8.42, 0.04, N + 0.05, -8.35, 2.5, N + 0.15, BLACK, 'yYX', 1);
}

/** The front desk: tan panels in black frames with frosted glass above, on two sides of a corner. */
function desk(b: Build) {
  const x0 = -8.15, x1 = -3.3, z = -17.75, back = -15.65, h = 1.1, t = 0.1, side = (n: number, l: number) => { const w = l / n; for (let i = 0; i < n; i++) { const a = i * w + 0.03, c = (i + 1) * w - 0.03; b.flat('plain', [a, 0.14, 0.012], [c - a, 0, 0], [0, 0.6, 0], '#bda883', 0.3); b.flat('plain', [a, 0.8, 0.012], [c - a, 0, 0], [0, 0.24, 0], '#aab3a6', 0.3); } b.box('plain', 0, 0.04, -t, l, h - 0.03, 0.005, BLACK, 'yY', 0.5); for (let i = 0; i <= n; i++) b.box('plain', i * w - 0.03, 0.04, 0, i * w + 0.03, h - 0.03, 0.025, BLACK, 'zyY', 1); for (const [lo, hi] of [[0.04, 0.14], [0.74, 0.8], [1.03, h - 0.03]]) b.box('plain', 0, lo, 0, l, hi, 0.028, BLACK, 'z', 1); };
  b.at(x1, 0, z, Math.PI, () => side(5, x1 - x0)); b.at(x0, 0, z, -Math.PI / 2, () => side(2, back - z)); b.at(x1, 0, -16.6, Math.PI / 2, () => side(1, -16.6 - z));
  /* The counter stands out over the visitors' side like a bar. */ const out = 0.34; counter(b, x0 - out, x1 + 0.05, x0 + 0.3, z - out, z + 0.3, back, h + 0.012);
  // Work top inside, then what is on it.
  b.box('wood', x0 + 0.1, 0.72, z + 0.1, x1, 0.76, z + 0.85, '#8a6a45', '', 0.4); b.box('wood', x0 + 0.1, 0.72, z + 0.85, x0 + 0.85, 0.76, back, '#8a6a45', 'z', 0.4); solid(x0 - out, z - out, x1 + 0.05, z + 0.85); solid(x0 - out, z, x0 + 0.85, back); solid(x1 - 0.1, z, x1, -16.6);
  for (const x of [-6.9, -5.1]) b.at(x, 0.76, z + 0.5, Math.PI + 0.15, () => { b.box('plain', -0.27, 0.12, -0.02, 0.27, 0.46, 0.02, '#17191b', '', 1); b.rod('plain', [0, 0, 0.05], [0, 0.14, 0.03], 0.03, 0.02, '#17191b', 6); b.flat('art', [0.25, 0.14, -0.022], [-0.5, 0, 0], [0, 0.3, 0], '#ffffff', 1, ART.screen); b.box('plain', -0.22, 0, -0.32, 0.22, 0.02, -0.18, '#202224', 'y', 1); });
  /* A lamp on the desk behind the counter. */ { const x = -4.2, y = 0.76, q = z + 0.5; b.rod('plain', [x, y, q], [x, y + 0.04, q], 0.075, 0.06, '#7a5a34', 10); b.rod('plain', [x, y + 0.04, q], [x, y + 0.3, q], 0.03, 0.014, '#b08a4a', 8); b.rod('glow', [x, y + 0.27, q], [x, y + 0.47, q], 0.15, 0.09, '#e8b878', 14, false); }
  for (const [x, w, c] of [[-7.7, 0.22, '#e9e4d6'], [-7.35, 0.21, '#3b5f86'], [-6.3, 0.3, '#e9e4d6'], [-5.6, 0.2, '#a53b2a'], [-3.9, 0.24, '#e4dfcf']] as const) b.at(x, h + 0.012, z + 0.12, 0.1 + x, () => b.box('plain', -w / 2, 0, -0.14, w / 2, 0.012 + w * 0.05, 0.14, c, 'y', 1));
  for (let i = 0; i < 4; i++) b.at(x0 + 0.12, h + 0.012, z + 0.75 + i * 0.13, -Math.PI / 2, () => { b.box('plain', -0.05, 0, -0.05, 0.05, 0.05, 0.05, '#3a332b', 'y', 1); b.box('plain', -0.045, 0.02, -0.012, 0.045, 0.2, 0.004, ['#2f5a86', '#d9cda6', '#a8432f', '#3c6b43'][i], '', 1); }); { const y = h + 0.012, x = -5.95, q = z + 0.05; b.rod('plain', [x, y, q], [x, y + 0.05, q], 0.045, 0.015, '#c9a94e', 10); }
  // Black drawers under the window, with a tray on top.
  { const a = -6.95, c = -5.35, f = -15.5, k = '#141414', n = 3, w = (c - a) / n; b.box('wood', a, 0.04, f, c, 0.7, N, k, 'yZ', 0.4); b.box('wood', a - 0.02, 0.7, f - 0.03, c + 0.02, 0.735, N, '#0e0e0e', 'Z', 0.4); for (let i = 0; i < n; i++) for (const [lo, hi] of [[0.1, 0.4], [0.42, 0.67]]) { const x = a + i * w; b.box('wood', x + 0.015, lo, f - 0.016, x + w - 0.015, hi, f, '#1b1a19', 'Z', 0.5); const m = x + w / 2, y = hi - 0.07; b.rod('plain', [m - 0.07, y, f - 0.018], [m, y - 0.012, f - 0.045], 0.006, 0.006, STEEL, 5); b.rod('plain', [m, y - 0.012, f - 0.045], [m + 0.07, y, f - 0.018], 0.006, 0.006, STEEL, 5); } b.box('wood', -6.6, 0.735, -15.4, -6.2, 0.75, -15.1, '#c79a5c', 'y', 1); for (const [p, q, g, l] of [[-6.6, -6.585, -15.4, -15.1], [-6.215, -6.2, -15.4, -15.1], [-6.6, -6.2, -15.115, -15.1]]) b.box('wood', p, 0.75, g, q, 0.8, l, '#c79a5c', 'y', 1); solid(a, f, c, N); }
  plant(b, -3.45, z + 0.12, 0.34, 0.3, '#5a4a38', 5, h + 0.012, false); for (const x of [-6.9, -5]) chair(b, x, -16.4, x * 1.3);
  // Spots on a rail over the desk.
  b.box('plain', -7.9, LOW - 0.05, -17.12, -4.6, LOW - 0.01, -17.07, BLACK, '', 1); for (const l of LAMPS) if (l.power === 1.3) { const [x, y, q] = l.at; b.rod('plain', [x, LOW - 0.05, q], [x, y + 0.12, q], 0.012, 0.012, BLACK, 5); b.rod('plain', [x, y + 0.14, q + 0.04], [x, y, q - 0.02], 0.04, 0.06, BLACK, 10); b.rod('glow', [x, y, q - 0.02], [x, y - 0.004, q - 0.022], 0.05, 0.05, '#ffe2b0', 10); }
}
/** The desk's top: one thick slab of polished black stone round the corner, every edge and corner rounded. The leg along x `X0` to `XL` runs back to the wall. */
function counter(b: Build, X0: number, X1: number, XL: number, Z0: number, Z1: number, back: number, top: number) {
  const c = '#0b0a08', r = 0.034, R = 0.17, step = 0.2, [x0, x1, xl, z0, z1] = [X0 + r, X1 - r, XL - r, Z0 + r, Z1 - r], path: [number, number, number, number][] = [];
  const line = (a: [number, number], q: [number, number], nx: number, nz: number) => { const n = Math.max(1, Math.round(Math.hypot(q[0] - a[0], q[1] - a[1]) / step)); for (let i = 0; i <= n; i++) path.push([a[0] + (q[0] - a[0]) * i / n, a[1] + (q[1] - a[1]) * i / n, nx, nz]); }, arc = (x: number, z: number, from: number, k: number) => { for (let i = 1; i < 8; i++) { const t = from + i / 8 * Math.PI / 2; path.push([x + Math.cos(t) * k, z + Math.sin(t) * k, Math.cos(t), Math.sin(t)]); } };
  line([x0, back], [x0, z0 + R], -1, 0); arc(x0 + R, z0 + R, Math.PI, R); line([x0 + R, z0], [x1 - R, z0], 0, -1); arc(x1 - R, z0 + R, Math.PI * 1.5, R); line([x1, z0 + R], [x1, z1], 1, 0); arc(x1, z1, 0, 0); line([x1, z1], [xl, z1], 0, 1); line([xl, z1], [xl, back], 1, 0); b.nose('granite', path, top - r, r, c);
  for (const up of [true, false]) { const y = up ? top : top - 2 * r, rect = (a: number, q: number, f: number, g: number) => (up ? b.flat('granite', [a, y, g], [q - a, 0, 0], [0, 0, f - g], c, step) : b.flat('granite', [a, y, f], [q - a, 0, 0], [0, 0, g - f], c, 0.4)); rect(x0 + R, x1 - R, z0, z0 + R); rect(x0, x1, z0 + R, z1); rect(x0, xl, z1, back); b.fan('granite', [x0 + R, y, z0 + R], R, Math.PI, up, c); b.fan('granite', [x1 - R, y, z0 + R], R, Math.PI * 1.5, up, c); }
}
function chair(b: Build, x: number, z: number, yaw: number) {
  b.at(x, 0, z, yaw, () => {
    const F = '#1d1f21', D = '#121314', K = '#2b2e31'; for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3, c = Math.cos(a), s = Math.sin(a); b.rod('plain', [0, 0.13, 0], [c * 0.3, 0.095, s * 0.3], 0.028, 0.017, F, 6); b.rod('plain', [c * 0.3 - s * 0.022, 0.067, s * 0.3 + c * 0.022], [c * 0.3 + s * 0.022, 0.067, s * 0.3 - c * 0.022], 0.028, 0.028, D, 8); } b.rod('plain', [0, 0.1, 0], [0, 0.4, 0], 0.028, 0.022, '#8b9094', 8); b.box('plain', -0.11, 0.39, -0.12, 0.11, 0.43, 0.14, F, 'Y', 0.5);
    // Seat: a thick pad, rounded off at the front.
    b.box('leather', -0.25, 0.43, -0.19, 0.25, 0.51, 0.23, K, 'z', 0.2); for (const [y0, z0, y1, z1] of [[0.51, -0.19, 0.495, -0.235], [0.495, -0.235, 0.465, -0.25], [0.465, -0.25, 0.43, -0.225]]) b.flat('leather', [-0.25, y0, z0], [0.5, 0, 0], [0, y1 - y0, z1 - z0].map(v => -v) as V3, K, 0.2); for (const e of [-0.25, 0.25]) b.prism('leather', e < 0 ? [[e, -0.19], [e + 0.012, -0.24], [e + 0.012, -0.19]] : [[e - 0.012, -0.24], [e, -0.19], [e - 0.012, -0.19]], 0.43, 0.505, K);
    // Back: a frame with mesh stretched in it, bent round the sitter and out at the small of the back.
    const rows: [number, number, number][] = [[0.6, 0.235, 0.2], [0.72, 0.215, 0.225], [0.86, 0.235, 0.235], [1, 0.275, 0.225], [1.1, 0.31, 0.19]], cols = [-1, -0.55, 0, 0.55, 1], at = (i: number, j: number): V3 => { const [y, q, w] = rows[i], u = cols[j]; return [u * w, y, q - 0.05 * u * u]; };
    for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) { const p = at(i, j), q = at(i, j + 1), t = at(i + 1, j); b.flat('mesh', p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], [t[0] - p[0], t[1] - p[1], t[2] - p[2]], '#3a3d41', 1); } for (const j of [0, 4]) b.rod('plain', at(i, j), at(i + 1, j), 0.014, 0.014, F, 6); } for (const i of [0, 4]) for (let j = 0; j < 4; j++) b.rod('plain', at(i, j), at(i, j + 1), 0.014, 0.014, F, 6);
    b.rod('plain', [0, 0.41, 0.12], [0, 0.5, 0.29], 0.024, 0.022, F, 6); b.rod('plain', [0, 0.5, 0.29], [0, 0.78, 0.262], 0.022, 0.016, F, 6); b.box('plain', -0.17, 0.75, 0.235, 0.17, 0.8, 0.25, F, '', 1);
    for (const e of [-1, 1]) { b.rod('plain', [e * 0.2, 0.42, 0.06], [e * 0.3, 0.44, 0.06], 0.014, 0.014, F, 6); b.rod('plain', [e * 0.3, 0.44, 0.06], [e * 0.3, 0.68, 0.04], 0.016, 0.016, F, 6); b.box('leather', e * 0.3 - 0.04, 0.68, -0.12, e * 0.3 + 0.04, 0.705, 0.15, D, '', 0.5); }
  }); BLOCKS.push({ x, z, r: 0.28 });
}
/** Upholstered seat, `w` wide, facing the way `yaw` says (0 faces west). */
function sofa(b: Build, x: number, z: number, yaw: number, w: number, cushions: number, c: string) {
  b.at(x, 0, z, yaw, () => { const l = w / 2; b.box('leather', -0.45, 0.12, -l, 0.42, 0.34, l, c, 'y', 0.3); for (const e of [-1, 1]) { const a = e * l, q = e * (l - 0.2); b.box('leather', -0.45, 0.3, Math.min(a, q), 0.44, 0.62, Math.max(a, q), c, 'y', 0.3); b.rod('leather', [-0.45, 0.62, (a + q) / 2], [0.45, 0.62, (a + q) / 2], 0.115, 0.115, c, 10); for (const f of [-0.38, 0.36]) b.box('wood', f - 0.03, 0.04, a - e * 0.09 - 0.03, f + 0.03, 0.13, a - e * 0.09 + 0.03, '#2c1a10', 'yY', 1); }
    b.box('leather', -0.47, 0.3, -l + 0.02, -0.24, 0.84, l - 0.02, c, 'y', 0.3); b.rod('leather', [-0.36, 0.83, -l + 0.02], [-0.36, 0.83, l - 0.02], 0.125, 0.125, c, 10); const in0 = l - 0.21, s = in0 * 2 / cushions; for (let i = 0; i < cushions; i++) { const a = -in0 + i * s + 0.012, d = a + s - 0.024; b.box('leather', -0.22, 0.34, a, 0.46, 0.47, d, c, 'y', 0.25); b.box('leather', -0.24, 0.47, a, -0.1, 0.8, d, c, 'xy', 0.25); } });
  const c0 = Math.abs(Math.cos(yaw)), s0 = Math.abs(Math.sin(yaw)), hx = 0.45 * c0 + w / 2 * s0, hz = 0.45 * s0 + w / 2 * c0; if (Math.min(c0, s0) < 0.2) solid(x - hx, z - hz, x + hx, z + hz); else BLOCKS.push({ x, z, r: Math.max(0.5, w * 0.48) });
}
const table = (b: Build, x: number, z: number, r: number, h: number, c: string) => { b.rod('wood', [x, h - 0.04, z], [x, h, z], r, r, c, 20); b.rod('wood', [x, 0.08, z], [x, h - 0.04, z], 0.05, 0.035, c, 8); b.rod('wood', [x, 0.04, z], [x, 0.08, z], r * 0.6, r * 0.5, c, 14); BLOCKS.push({ x, z, r }); };

/** Fireplace, sofa and chairs at the far end. */
function lounge(b: Build) {
  const z0 = -19.1, z1 = -17, F = 6.85, a = -18.5, c = -17.6, lo = 0.38, hi = 1.06, top = 1.36; b.box('stone', F, 0.04, z0, W, top, a, '#a08a63', 'XyY'); b.box('stone', F, 0.04, c, W, top, z1, '#a08a63', 'XyY'); b.box('stone', F, 0.04, a, W, lo, c, '#a08a63', 'XyzZ'); b.box('stone', F, hi, a, W, top, c, '#a08a63', 'XYzZ'); b.flat('plain', [W - 0.12, lo, a], [0, 0, c - a], [0, hi - lo, 0], '#1b1511', 0.2); b.flat('plain', [W - 0.12, lo, a], [F - W + 0.12, 0, 0], [0, hi - lo, 0], '#1b1511', 0.2); b.flat('plain', [F, lo, c], [W - 0.12 - F, 0, 0], [0, hi - lo, 0], '#1b1511', 0.2);
  b.box('stone', F - 0.42, 0.04, z0, F, 0.3, z1, '#8d7a5a', 'Xy', 0.25); b.box('wood', F - 0.16, top, z0 - 0.12, W, top + 0.16, z1 + 0.12, '#a86f38', 'X', 0.3); b.box('wall', W - 0.25, top + 0.16, z0 + 0.15, W, LOW, z1 - 0.15, CREAM, 'XyY'); picture(b, W - 0.26, 2.12, (z0 + z1) / 2, -Math.PI / 2, 1.05, 0.7, ART.vista, '#5a3a20', 0.07); solid(F - 0.42, z0 - 0.05, W, z1 + 0.05);
  for (const [z, e] of [[-18.25, 0.05], [-17.95, -0.04], [-18.08, 0.02]]) b.rod('wood', [F + 0.14 + e, lo + 0.07 + Math.abs(e), z - 0.22], [F + 0.2 - e, lo + 0.09 + Math.abs(e), z + 0.2], 0.05, 0.045, '#33211a', 7); for (const z of [a, c]) b.box('plain', F - 0.02, lo, z - 0.025, F + 0.01, hi, z + 0.025, BLACK, '', 1); b.box('plain', F - 0.02, hi - 0.03, a, F + 0.01, hi + 0.03, c, BLACK, '', 1);
  { const x = F + 0.05, z = z0 + 0.35; b.rod('plain', [x, top + 0.16, z], [x, top + 0.36, z], 0.05, 0.035, '#9a5a2a', 10); b.box('plain', x - 0.05, top + 0.16, z1 - 0.5, x + 0.05, top + 0.4, z1 - 0.26, '#c9a86a', 'y', 1); }
  sofa(b, 2.4, -19.1, 0, 2.3, 3, LEATHER); sofa(b, 5.7, -15.95, 2.45, 1, 1, LEATHER); sofa(b, 4.95, -20.05, -2.35, 1, 1, LEATHER); table(b, 2.3, -17.35, 0.36, 0.6, '#3a2015'); table(b, 4.5, -18.9, 0.5, 0.42, '#3a2015');
  for (const [i, c0] of ['#2f5a86', '#d8d2c0', '#a8432f'].entries()) b.at(4.4 + i * 0.13, 0.42 + i * 0.008, -18.95 + i * 0.1, i * 0.8, () => b.box('plain', -0.1, 0, -0.14, 0.1, 0.008, 0.14, c0, 'y', 1)); { const x = 2.3, z = -17.35; b.rod('plain', [x, 0.6, z], [x, 0.86, z], 0.07, 0.02, '#8d6a34', 10); b.rod('glow', [x, 0.84, z], [x, 1.08, z], 0.18, 0.11, '#e8b878', 14, false); }
  // Only the plants a photo shows: a barrel by the windows, a fern left of the fire, a palm by the ramp door, and in `south` one by the cabinet and one on it.
  plant(b, 6.95, -19.6, 0.95, 0.75, '#46382b', 9); { const x = 3.6, z = -15.95; b.rod('wood', [x, 0.04, z], [x, 0.5, z], 0.27, 0.29, '#6e4a2a', 14); for (const y of [0.12, 0.38]) b.rod('plain', [x, y, z], [x, y + 0.05, z], 0.287, 0.292, BLACK, 14, false); plant(b, x, z, 0.85, 0.75, '#46382b', 3, 0.42); }
  plant(b, -8.12, -15.3, 1.25, 0.62, '#8a4f28', 1);
}

/** South side: high table, china cabinet with the models, pine cabinet, rocking chair. */
function south(b: Build) {
  { /* Well clear of the hangar door, next to the cabinet. */ const x = -7.7, z = S1 + 0.5; b.box('wood', x - 0.5, 1.04, z - 0.42, x + 0.5, 1.09, z + 0.36, '#1f5a40', '', 0.25); b.box('wood', x - 0.52, 1.03, z - 0.44, x + 0.52, 1.085, z + 0.38, '#a8672f', 'Y', 1); b.rod('plain', [x, 0.08, z], [x, 1.04, z], 0.045, 0.045, GREEN, 10); b.rod('plain', [x, 0.04, z], [x, 0.1, z], 0.34, 0.08, GREEN, 18); solid(x - 0.48, S1, x + 0.48, z + 0.3); stool(b, x - 0.62, z + 0.42); stool(b, x + 0.35, z + 0.72); }
  picture(b, -7.6, 1.75, S1, 0, 0.75, 0.75, ART.map, '#1c1815'); 
  const { x0, x1, z0, z1, shelves, h } = CABINET, m = (x0 + x1) / 2; b.box('wood', x0, 0.04, z0, x1, 0.56, z1, CHERRY, 'yz'); for (const s of [x0, m]) b.box('wood', s + 0.06, 0.12, z1, s + (m - x0) - 0.06, 0.5, z1 + 0.018, '#7b3720', 'z', 1); b.flat('wood', [x0, 0.56, z0 + 0.01], [x1 - x0, 0, 0], [0, h - 0.56, 0], '#54200f', 0.3); for (const y of [...shelves.map(s => s - 0.02), h - 0.02]) b.box('wood', x0, y - 0.02, z0, x1, y, z1 - 0.02, CHERRY, 'z', 0.35); for (const x of [x0, x1 - 0.05, m - 0.025]) b.box('wood', x, 0.56, z1 - 0.05, x + 0.05, h, z1, CHERRY, 'yY', 0.5); b.box('wood', x0 - 0.05, h, z0, x1 + 0.05, h + 0.1, z1 + 0.05, CHERRY, 'z', 0.4);
  b.flat('glass', [x0, 0.56, z1 - 0.02], [x1 - x0, 0, 0], [0, h - 0.56, 0], '#8fa0a4', 9); for (const x of [x0 + 0.02, x1 - 0.02]) b.flat('glass', [x, 0.56, z0], [0, 0, z1 - z0], [0, h - 0.56, 0], '#8fa0a4', 9); b.box('glow', x0 + 0.1, h - 0.045, z1 - 0.12, x1 - 0.1, h - 0.035, z1 - 0.08, '#ffe2b0', 'Y', 1); solid(x0, S1, x1, z1); plant(b, m, z0 + 0.22, 0.55, 0.75, '#46382b', 4, h + 0.1, false);
  const pine = (x: number, w: number, ph: number) => { b.box('wood', x - w / 2, 0.04, S1, x + w / 2, ph, S1 + 0.5, PINE, 'yz'); b.box('wood', x - w / 2 - 0.05, ph, S1, x + w / 2 + 0.05, ph + 0.07, S1 + 0.56, PINE, 'z'); for (const e of [-1, 1]) { b.box('wood', x + e * w / 4 - w / 4 + 0.05, 0.16, S1 + 0.5, x + e * w / 4 + w / 4 - 0.05, ph - 0.1, S1 + 0.52, '#cfa068', 'z', 0.5); b.rod('plain', [x + e * 0.06, ph * 0.55, S1 + 0.52], [x + e * 0.06, ph * 0.55, S1 + 0.55], 0.018, 0.018, BLACK, 8); } solid(x - w / 2, S1, x + w / 2, S1 + 0.52); }; pine(-0.7, 1, 1.75); 
  { const x = 1.6; b.box('wood', x - 0.75, 0.42, S1 + 0.05, x + 0.75, 0.47, S1 + 0.5, PINE); b.box('wood', x - 0.75, 0.47, S1 + 0.04, x + 0.75, 0.95, S1 + 0.09, PINE, 'z'); for (const e of [-0.7, 0.66]) b.box('wood', x + e, 0.04, S1 + 0.08, x + e + 0.05, 0.62, S1 + 0.48, PINE); solid(x - 0.75, S1, x + 0.75, S1 + 0.5); } picture(b, 1.6, 1.75, S1, 0, 1.2, 0.75, ART.vista, '#5a3a20'); picture(b, 4.3, 1.75, S1, 0, 0.7, 0.7, ART.jet, '#1c1815');
  plant(b, -4.75, S1 + 0.45, 1.6, 0.95, '#3c3026', 8);
  // Rocking chair.
  b.at(-3.1, 0, -22.0, -0.75, () => { const c = '#6a3a1e'; for (const e of [-0.26, 0.26]) { let p: V3 = [-0.45, 0.13, e]; for (let i = 1; i <= 6; i++) { const t = i / 6 * 2 - 1, q: V3 = [t * 0.45, 0.06 + t * t * 0.07, e]; b.rod('wood', p, q, 0.018, 0.018, c, 5, false); p = q; } for (const x of [-0.2, 0.22]) b.rod('wood', [x, 0.08, e], [x * 0.95, x > 0 ? 0.66 : 0.44, e * 0.95], 0.02, 0.018, c, 6); b.rod('wood', [-0.24, 0.66, e * 1.02], [0.28, 0.66, e * 1.02], 0.025, 0.025, c, 6); } b.box('wood', -0.24, 0.42, -0.26, 0.26, 0.46, 0.26, c); for (let i = 0; i < 6; i++) { const z = -0.22 + i * 0.088; b.rod('wood', [-0.22, 0.46, z], [-0.4, 1.12, z], 0.013, 0.011, c, 5, false); } b.rod('wood', [-0.4, 1.13, -0.27], [-0.4, 1.13, 0.27], 0.035, 0.035, c, 8); }); BLOCKS.push({ x: -3.1, z: -22.0, r: 0.42 });
  // Welcome sign on an easel, facing people who come in from the ramp.
  b.at(-12.62, 0, -18.95, 0.75, () => { for (const e of [-0.32, 0.32]) b.rod('wood', [e, 0.04, 0.16], [e * 0.35, 1.72, -0.06], 0.016, 0.014, PINE, 6); b.rod('wood', [0, 0.04, -0.5], [0, 1.65, -0.06], 0.016, 0.014, PINE, 6); b.box('wood', -0.36, 0.72, 0.06, 0.36, 0.75, 0.13, PINE, '', 1); const lean: V3 = [0, 0.86, -0.1]; b.flat('art', [-0.32, 0.76, 0.1], [0.64, 0, 0], lean, '#ffffff', 0.3, ART.welcome); b.flat('plain', [0.32, 0.76, 0.095], [-0.64, 0, 0], lean, '#1c1815', 0.5); }); BLOCKS.push({ x: -12.62, z: -18.95, r: 0.36 });
  picture(b, -7.72, 2.45, N - 0.14, Math.PI, 0.34, 0.17, ART.exit, BLACK, 0.01); picture(b, W - 0.01, 2.62, -21.08, -Math.PI / 2, 0.34, 0.17, ART.exit, BLACK, 0.01);
}
function stool(b: Build, x: number, z: number, legs = PINE) { b.rod('wood', [x, 0.72, z], [x, 0.76, z], 0.17, 0.17, PINE, 16); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78, c = Math.cos(a), s = Math.sin(a); b.rod('wood', [x + c * 0.21, 0.04, z + s * 0.21], [x + c * 0.12, 0.73, z + s * 0.12], 0.018, 0.018, legs, 6, false); for (const [y, r] of [[0.25, 0.19], [0.46, 0.16]]) { const d = a + Math.PI / 2; b.rod('wood', [x + c * r, y, z + s * r], [x + Math.cos(d) * r, y, z + Math.sin(d) * r], 0.011, 0.011, legs, 5, false); } } BLOCKS.push({ x, z, r: 0.2 }); }

/** Wooden frame round an opening in a wall that faces `out` along x. */
function trim(b: Build, x: number, out: number, z0: number, z1: number, h: number) { const a = Math.min(x, x + out * 0.02), c = Math.max(x, x + out * 0.02), k = '#4a3626', f = out > 0 ? 'x' : 'X'; b.box('wood', a, 0.04, z1, c, h + 0.07, z1 + 0.07, k, f + 'y'); b.box('wood', a, 0.04, z0 - 0.07, c, h + 0.07, z0, k, f + 'y'); b.box('wood', a, h, z0, c, h + 0.07, z1, k, f + 'zZ'); }
/** Wall clocks, facing `yaw` as pictures do. Their hands show the game's time: see mesh.ts. */
export const CLOCKS = [{ x: -3.7, y: 2.2, z: S1, yaw: 0, r: 0.24 }, { x: (LINE.x0 + LINE.x1) / 2 + 0.25, y: 2.52, z: N, yaw: Math.PI, r: 0.17 }];
const clock = (b: Build, { x, y, z, yaw, r }: (typeof CLOCKS)[number]) => picture(b, x, y, z, yaw, 2 * r, 2 * r, ART.clock, BLACK, 0);
/** The staff corridor from the lobby to the line room. */
function hall(b: Build) {
  const { x0, x1, near, far, h, door } = HALL, l = x1 - x0, slant = near[1] - far[1], w = near[1] - near[0], yaw = Math.atan2(-slant, l), long = Math.hypot(l, slant), wall = '#c6b78f';
  b.flat('carpet', [x0, 0.04, far[1]], [l, 0, slant], [0, 0, -w], '#66644f', 0.25); b.flat('ceiling', [x0, h, far[0]], [l, 0, slant], [0, 0, w], PLASTER, 0.45);
  b.at(x0, 0, far[1], yaw, () => { b.wall('x', 0, 0, long, 0, h, -1, wall); b.box('plain', 0, 0.04, -0.015, long, 0.14, 0, '#2b221b', 'yxXZ', 1); picture(b, long * 0.3, 1.62, 0, Math.PI, 0.7, 0.7, ART.jet, '#1c1815', 0.03); picture(b, long * 0.6, 1.62, 0, Math.PI, 0.7, 0.7, ART.emblem, '#1c1815', 0.03); }); b.at(x0, 0, far[0], yaw, () => { b.wall('x', 0, 0, long, 0, h, 1, wall); b.box('plain', 0, 0.04, 0, long, 0.14, 0.015, '#2b221b', 'yxXz', 1); });
  // The lobby's east wall with the opening, and the far end with the door.
  const gap: Hole = [GAP.z0, GAP.z1, 0, GAP.h]; b.wall('z', E, S1, SOUTH[1], 0, LOW, 1, CREAM); { const l = E - E2, d = SOUTH[0] - SOUTH[1]; b.at(E2, 0, SOUTH[0], Math.atan2(d, l), () => { b.wall('x', 0, 0, Math.hypot(l, d), 0, LOW, 1, CREAM); picture(b, 1.35, 1.62, 0, 0, 0.9, 0.56, ART.vista, '#5a3a20'); }); } b.wall('z', E2, SOUTH[0], OFFICE.back, 0, LOW, 1, CREAM, [gap], 0.06); b.wall('z', x1, near[0], near[1], 0, h, -1, wall, [gap], 0.06); b.wall('z', x0, far[0], far[1], 0, h, 1, wall, [door], 0.11);
  b.flat('carpet', [x1, 0.04, GAP.z1], [E2 - x1, 0, 0], [0, 0, GAP.z0 - GAP.z1], '#66644f', 0.3); b.flat('carpet', [LINE.x1, 0.04, door[1]], [x0 - LINE.x1, 0, 0], [0, 0, door[0] - door[1]], '#66644f', 0.3);
  trim(b, E2, 1, GAP.z0, GAP.z1, GAP.h); trim(b, LINE.x1, -1, door[0], door[1], door[3]); picture(b, E2, 2.49, (GAP.z0 + GAP.z1) / 2, Math.PI / 2, 0.96, 0.24, ART.crew, BLACK, 0.01);
}

/** The line manager's office: a desk that looks out at the ramp. What is in it is a guess. */
function office(b: Build) {
  const { x0, x1, z0, z1, h, door } = OFFICE, wall = '#c9c3ae', [, , lo, hi] = [0, 0, 0.75, 2.75], [a, c, n] = RAMP_WINDOWS[0]; b.flat('carpet', [x0, 0.04, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], '#565c62', 0.25); b.flat('ceiling', [x0, h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], PLASTER, 0.45);
  b.wall('x', z1, x0, x1, 0, h, -1, wall, [[a, c, lo, hi]], RECESS); b.wall('x', z0, x0, x1, 0, h, 1, wall, [door], 0.11); b.wall('z', x0, z0, z1, 0, h, 1, wall); b.wall('z', x1, z0, z1, 0, h, -1, wall); glazing(b, 'x', z1 + PANE, a, c, lo, hi, n);
  // The desk, with a screen to one side so that the window stays free.
  { const l = -17.3, e = -15.5, k = -16.55, g = -15.75, top = 0.76; b.box('wood', l, top - 0.04, k, e, top, g, '#8a5a34', '', 0.4); b.box('wood', l + 0.04, 0.04, k + 0.04, l + 0.5, top - 0.04, g - 0.04, '#7a4a2a', 'yY', 0.4); b.box('wood', e - 0.08, 0.04, k + 0.04, e - 0.04, top - 0.04, g - 0.04, '#7a4a2a', 'yY', 0.4); b.box('wood', l + 0.5, 0.3, g - 0.1, e - 0.08, top - 0.04, g - 0.07, '#7a4a2a', 'xXY', 0.4); solid(l, k, e, g); chair(b, -16.35, -17.02, Math.PI);
    b.at(-15.85, top, -16.05, -0.35, () => { b.box('plain', -0.27, 0.1, -0.015, 0.27, 0.44, 0.015, '#17191b', '', 1); b.flat('art', [0.25, 0.12, -0.017], [-0.5, 0, 0], [0, 0.3, 0], '#ffffff', 1, ART.lesson); b.box('plain', -0.1, 0, -0.08, 0.1, 0.012, 0.08, '#17191b', 'y', 1); b.rod('plain', [0, 0, 0.03], [0, 0.16, 0.02], 0.022, 0.018, '#17191b', 6); });
    b.box('plain', -16.55, top, -16.45, -16.13, top + 0.018, -16.3, '#202224', 'y', 1); b.flat('plain', [-17.05, top + 0.004, -16.1], [0.3, 0, 0], [0, 0, -0.21], '#eeece4', 1); b.box('plain', -17.23, top, -15.98, -17.01, top + 0.06, -15.82, '#2a2d30', 'y', 1); b.rod('plain', [-16.7, top, -16.0], [-16.7, top + 0.095, -16.0], 0.037, 0.04, '#24482f', 10); }
  // Shelves on the end wall, a seat for a visitor, a map and a plant.
  { const x = x0, k = -16.9, g = -15.5, q = x + 0.32; for (const z of [k, g - 0.03]) b.box('wood', x, 0.04, z, q, 1.9, z + 0.03, '#7a4a2a', 'xy', 0.4); for (const y of [0.1, 0.52, 0.94, 1.36, 1.87]) b.box('wood', x, y, k + 0.03, q, y + 0.03, g - 0.03, '#8a5a34', 'xzZ', 0.4); const ink = ['#24482f', '#9a3a2a', '#e6e2d6', '#2f5a86', '#c9a13a', '#3a3d40']; for (const [i, y] of [0.55, 0.97, 1.39].entries()) for (let j = 0; j < 14 - i * 3; j++) { const z = k + 0.06 + j * 0.075, t = 0.27 + ((j * 7 + i * 3) % 4) * 0.02; b.box('plain', x + 0.03, y, z, x + 0.27, y + t, z + 0.066, ink[(j * 5 + i * 2) % 6], 'xy', 0.6); } solid(x, k, q, g); }
  // Papers on the wall, a table to talk at, and two seats.
  for (const [z, y, w, h, c] of [[-16.5, 1.5, 0.21, 0.28, '#f1efe6'], [-16.22, 1.46, 0.21, 0.28, '#e9e4cf'], [-16.46, 1.15, 0.28, 0.21, '#f1efe6'], [-16.1, 1.12, 0.21, 0.28, '#dfe7ee']] as const) b.flat('plain', [x1 - 0.012, y, z], [0, 0, w], [0, h, 0], c, 1);
  table(b, -18.75, -16.3, 0.42, 0.72, '#8a5a34'); seat(b, -18.75, -15.45, 0, '#3f5a4c'); seat(b, -17.9, -16.3, Math.PI / 2, '#3f5a4c'); picture(b, -16.9, 1.6, z0, 0, 0.8, 0.8, ART.map, '#1c1815'); plant(b, -14.95, -17.35, 1.1, 0.55, '#46382b', 5);
}

/** The east end, from a photo and what the player remembers: wall map over a counter, kitchen, snack machine, stairs, and the door to the maintenance hangar. */
function east(b: Build) {
  b.box('plain', E, 2.72, S1, STEP, LOW, S1 + 0.16, BURGUNDY, 'xYz', 0.4);
  // Door to the maintenance hangar: steel, shut, with a small pane.
  { const { x0, x1, h } = MX, z = S1; for (const x of [x0 - 0.07, x1]) b.box('plain', x, 0.04, z, x + 0.07, h + 0.07, z + 0.03, '#2b2723', 'yz', 1); b.box('plain', x0, h, z, x1, h + 0.07, z + 0.03, '#2b2723', 'z', 1); b.box('plain', x0, 0.04, z, x1, h, z + 0.004, '#3a3832', 'yz', 0.4); b.box('plain', x1 + 0.13, 1.12, z, x1 + 0.23, 1.28, z + 0.03, '#26292b', 'z', 1); b.box('glow', x1 + 0.17, 1.245, z + 0.03, x1 + 0.19, 1.255, z + 0.033, '#ff4a3a', 'z', 1); for (let i = 0; i < 9; i++) b.box('plain', x1 + 0.148 + (i % 3) * 0.024, 1.14 + Math.floor(i / 3) * 0.028, z + 0.03, x1 + 0.166 + (i % 3) * 0.024, 1.16 + Math.floor(i / 3) * 0.028, z + 0.034, '#b9bdbf', 'z', 1); picture(b, (x0 + x1) / 2, h + 0.23, z, 0, 0.96, 0.18, ART.hangar, BLACK, 0.01); }
  // The counter under the wall map: cherry panels, a green top with a wooden edge and cut corners.
  { const a = -14.15, c = -11.55, z = S1, out = 0.75, k = 0.38, shape = (g: number): [number, number][] => [[a + g, z], [a + g, z + out - k - g * 0.4], [a + k + g * 0.6, z + out - g], [c - k - g * 0.6, z + out - g], [c - g, z + out - k - g * 0.4], [c - g, z]]; b.prism('wood', shape(0.13), 0.12, 0.98, '#7a3a20'); b.prism('plain', shape(0.17), 0.04, 0.12, '#3a1c10'); b.prism('wood', shape(0), 0.98, 1.035, '#a8672f'); b.prism('plain', shape(0.035), 1.03, 1.041, '#1f5a40', '#1f5a40'); b.box('wood', a + 0.02, 1.04, z, c - 0.02, 1.11, z + 0.03, '#a8672f', 'yz');
    for (let i = 0; i < 3; i++) { const w = 0.56, x = a + 0.4 + i * 0.62; b.box('wood', x, 0.2, z + out - 0.13, x + w - 0.04, 0.9, z + out - 0.112, '#8a4526', 'z', 0.4); b.box('wood', x + 0.07, 0.28, z + out - 0.112, x + w - 0.11, 0.82, z + out - 0.106, '#6e311a', 'z', 0.5); } solid(a + 0.05, z, c - 0.05, z + out - 0.02);
    b.flat('art', [-13.55, 1.046, z + 0.62], [1.05, 0, 0], [0, 0, -0.5], '#ffffff', 0.3, ART.sheet); for (const x of [-12.14, -11.92]) { b.box('wood', x - 0.1, 1.04, z + 0.12, x + 0.1, 1.09, z + 0.34, '#a8672f', 'y', 1); b.flat('plain', [x - 0.08, 1.093, z + 0.32], [0.16, 0, 0], [0, 0, -0.18], '#e9e4d6', 1); }
    stool(b, -13.6, z + 1.1, GREEN); stool(b, -12.2, z + 1.05, GREEN); picture(b, -12.85, 1.76, z, 0, 2.3, 1.29, ART.chart, '#a8672f', 0.045); b.flat('art', [-13.41, 2.47, z + 0.17], [1.12, 0, 0], [0, 0.25, 0], '#ffffff', 0.4, ART.wings); }
  clock(b, CLOCKS[0]);
  // By the map: the telephone for the recorded weather, and a television up under the beam.
  { const x = -11.27; picture(b, x, 1.83, S1, 0, 0.26, 0.13, ART.atis, BLACK, 0.008); b.box('plain', x - 0.09, 1.38, S1, x + 0.09, 1.66, S1 + 0.05, '#1b1c1e', 'z', 1); b.box('plain', x - 0.075, 1.4, S1 + 0.05, x - 0.03, 1.65, S1 + 0.09, '#26282a', 'z', 1); b.box('plain', x + 0.0, 1.45, S1 + 0.05, x + 0.07, 1.58, S1 + 0.055, '#c9c9c0', 'z', 1); let p: V3 = [x - 0.05, 1.4, S1 + 0.06]; for (let i = 1; i <= 6; i++) { const t = i / 6, q: V3 = [x - 0.05 + 0.08 * t, 1.4 - Math.sin(t * Math.PI) * 0.22, S1 + 0.06]; b.rod('plain', p, q, 0.007, 0.007, '#1b1c1e', 5, false); p = q; } }
  b.at(-11.78, 2.45, S1 + 0.4, 0.2, () => { b.box('plain', -0.5, -0.29, -0.05, 0.5, 0.29, 0.02, '#141516', '', 0.5); b.flat('art', [-0.46, -0.25, 0.024], [0.92, 0, 0], [0, 0.51, 0], '#ffffff', 0.4, ART.tv); b.rod('plain', [0, 0.1, -0.05], [0, 0.3, -0.38], 0.025, 0.025, BLACK, 6); });
  // The snack machine, its back to the east wall.
  { const x = E + 0.02, d = 0.86, z = S1 + 0.18, w = 0.92, h = 1.83; b.box('plain', x, 0.08, z, x + d, h, z + w, '#1d1e20', 'xy', 0.35); b.box('plain', x + d, 0.08, z, x + d + 0.03, h, z + w, '#d9d9d2', 'xy', 0.35); b.flat('art', [x + d + 0.034, 0.12, z + w - 0.02], [0, 0, -w + 0.04], [0, h - 0.16, 0], '#ffffff', 0.35, ART.snacks); for (const e of [0.06, w - 0.12]) b.box('plain', x + 0.05, 0.04, z + e, x + d, 0.08, z + e + 0.06, BLACK, 'yY', 1); solid(x, z, x + d + 0.03, z + w); }
  kitchen(b); stairs(b);
}

/** Coffee, ice and cold drinks. */
function kitchen(b: Build) {
  const { x0, x1, z0, z1, h, door } = KITCHEN, wall = '#c6b88f', white = '#e4e2da'; b.flat('wood', [door[0], 0.041, S1], [door[1] - door[0], 0, 0], [0, 0, z1 - S1], '#c08a4c', 0.25); b.flat('wood', [x0, 0.041, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], '#c08a4c', 0.25); b.flat('ceiling', [x0, h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], PLASTER, 0.45);
  b.wall('x', z1, x0, x1, 0, h, -1, wall, [door], 0.001); b.wall('x', z0, x0, x1, 0, h, 1, wall); b.wall('z', x0, z0, z1, 0, h, 1, wall); b.wall('z', x1, z0, z1, 0, h, -1, wall); picture(b, (door[0] + door[1]) / 2, 2.32, S1, 0, 1.05, 0.197, ART.coffee, BLACK, 0.01);
  // White cupboards down the east side, with a green top.
  const a = z0 + 0.95, c = z1 - 0.25, d = x0 + 0.6; b.box('plain', x0, 0.14, a, d, 0.88, c, white, 'xy', 0.3); b.box('plain', x0, 0.04, a, d - 0.06, 0.14, c, '#4a463e', 'xyY', 0.6); b.box('plain', x0, 0.88, a - 0.02, d + 0.03, 0.925, c + 0.02, '#1f5a40', 'x', 0.3); b.box('wood', d + 0.03, 0.88, a - 0.02, d + 0.045, 0.923, c + 0.02, '#a8672f', 'x', 0.5); const n = 4, w = (c - a) / n; for (let i = 0; i < n; i++) { b.box('plain', d, 0.18, a + i * w + 0.015, d + 0.014, 0.68, a + (i + 1) * w - 0.015, '#efeee8', 'x', 0.4); b.box('plain', d, 0.7, a + i * w + 0.015, d + 0.014, 0.86, a + (i + 1) * w - 0.015, '#efeee8', 'x', 0.4); }
  b.box('plain', x0, 1.45, a + 0.9, x0 + 0.34, 2.2, c, white, 'x', 0.3); for (let i = 0; i < 3; i++) { const v = (c - a - 0.9) / 3; b.box('plain', x0 + 0.34, 1.47, a + 0.9 + i * v + 0.012, x0 + 0.352, 2.18, a + 0.9 + (i + 1) * v - 0.012, '#efeee8', 'x', 0.4); } solid(x0, a, d + 0.03, c);
  const y = 0.925; for (let i = 0; i < 4; i++) { const z = c - 0.4 - i * 0.165, x = x0 + 0.3; b.rod('plain', [x, y, z], [x, y + 0.27, z], 0.075, 0.075, i % 2 ? '#2a2c2e' : STEEL, 12); b.rod('plain', [x, y + 0.27, z], [x, y + 0.33, z], 0.06, 0.03, BLACK, 10); b.rod('plain', [x + 0.05, y + 0.25, z], [x + 0.13, y + 0.23, z], 0.014, 0.012, BLACK, 6); }
  b.box('plain', x0 + 0.08, y, a + 0.1, x0 + 0.5, y + 0.5, a + 0.62, '#54585b', 'y', 0.3); b.box('plain', x0 + 0.5, y + 0.3, a + 0.14, x0 + 0.51, y + 0.46, a + 0.58, '#16181a', 'x', 1); b.rod('plain', [x0 + 0.42, y + 0.01, a + 0.36], [x0 + 0.42, y + 0.17, a + 0.36], 0.07, 0.055, '#3b2113', 12); for (let i = 0; i < 2; i++) b.rod('plain', [x0 + 0.2, y, c - 0.09 - i * 0.11], [x0 + 0.2, y + 0.16 + i * 0.03, c - 0.09 - i * 0.11], 0.04, 0.045, '#ece9df', 10);
  // Ice machine in the far corner, drinks beside it, and a bin.
  { const q = z0 + 0.06; b.box('plain', x0 + 0.45, 0.1, q, x0 + 1.2, 1.05, q + 0.78, '#8f9496', 'yz', 0.3); b.box('plain', x0 + 0.45, 1.05, q, x0 + 1.2, 1.8, q + 0.62, '#7a7f82', 'yz', 0.3); b.box('plain', x0 + 0.52, 0.78, q + 0.78, x0 + 1.13, 1.02, q + 0.81, '#3c4042', 'z', 1); solid(x0, z0, x0 + 1.22, q + 0.8); }
  { const p = x0 + 1.42, q = z0 + 0.62; b.box('plain', p, 0.08, z0, p + 0.7, 1.86, q, '#17181a', 'zy', 0.4); b.flat('art', [p + 0.03, 0.3, q + 0.005], [0.64, 0, 0], [0, 1.5, 0], '#ffffff', 0.35, ART.drinks); solid(p, z0, p + 0.7, q + 0.02); }
  // Behind the map: a sink under more cupboards, and a small table with two chairs.
  { const l = x1 - 2.9, e = x1, k = z0, d2 = k + 0.6, m = (l + e) / 2, n2 = 4, w2 = (e - l) / n2; b.box('plain', l, 0.14, k, e, 0.88, d2, white, 'yz', 0.3); b.box('plain', l, 0.04, k, e, 0.14, d2 - 0.06, '#4a463e', 'yYz', 0.6); b.box('plain', l - 0.02, 0.88, k, e, 0.925, d2 + 0.03, '#1f5a40', 'z', 0.3); b.box('wood', l - 0.02, 0.88, d2 + 0.03, e, 0.923, d2 + 0.045, '#a8672f', 'z', 0.5);
    for (let i = 0; i < n2; i++) { b.box('plain', l + i * w2 + 0.015, 0.18, d2, l + (i + 1) * w2 - 0.015, 0.86, d2 + 0.014, '#efeee8', 'z', 0.4); b.box('plain', l + i * w2 + 0.012, 1.47, k + 0.34, l + (i + 1) * w2 - 0.012, 2.18, k + 0.352, '#efeee8', 'z', 0.4); } b.box('plain', l, 1.45, k, e, 2.2, k + 0.34, white, 'z', 0.3); b.box('plain', m - 0.36, 0.925, k + 0.12, m + 0.36, 0.935, k + 0.52, STEEL, 'y', 1); b.box('plain', m - 0.31, 0.936, k + 0.16, m + 0.31, 0.937, k + 0.48, '#4d5356', 'yxXzZ', 1); b.rod('plain', [m, 0.925, k + 0.1], [m, 1.2, k + 0.1], 0.014, 0.014, STEEL, 6); b.rod('plain', [m, 1.2, k + 0.1], [m, 1.17, k + 0.28], 0.013, 0.011, STEEL, 6); solid(l - 0.02, k, e, d2 + 0.03); table(b, e - 0.62, z1 - 0.62, 0.42, 0.72, '#8a5a34'); seat(b, e - 1.5, z1 - 0.62, -Math.PI / 2, '#3f5a4c'); }
  { const x = x0 + 2.72, z = z0 + 0.28; b.rod('plain', [x, 0.04, z], [x, 0.62, z], 0.17, 0.2, '#3a4a42', 14); BLOCKS.push({ x, z, r: 0.2 }); }
}

/** Black steps on black steel beams, with black rails: up to a landing at the ramp wall, round, and back over the hall. They disappear through the ceiling: nothing is built upstairs. */
function stairs(b: Build) {
  const { x0, x1, wide, run, low, high, rise, edge, head, top } = STAIRS, F = 0.04, foot = edge - low * run, end = edge - high * run, land = F + (low + 1) * rise, up = land + (high + 1) * rise, a1 = x1 - wide, a0 = x0 + wide, STONE = '#101113', IRON = '#0c0d0e', RAIL = '#121315';
  for (let i = 1; i <= low; i++) b.box('lino', a1, F + i * rise - 0.075, foot + (i - 1) * run, x1, F + i * rise, foot + i * run + 0.02, STONE, '', 0.32);
  for (let i = 1; i <= high; i++) b.box('lino', x0, land + i * rise - 0.075, edge - i * run, a0, land + i * rise, edge - (i - 1) * run + 0.02, STONE, '', 0.32);
  b.box('lino', x0, land - 0.1, edge, x1, land, N, STONE, 'Z', 0.35); b.flat('lino', [x0, up, end], [x1 - x0, 0, 0], [0, 0, head - end], STONE, 0.35); b.wall('x', end, x0, x1, LOW, up, 1, STONE);
  // Two beams under each flight. Each runs from its end `z`, `y` toward the ramp wall.
  const beam = (x: number, z: number, y: number, q: number, w: number) => { const t = 0.06, d = 0.26, u: V3 = [0, w - y, q - z]; b.flat('plain', [x + t, y, z], [0, d, 0], u, IRON, 0.5); b.flat('plain', [x, y, z], u, [0, d, 0], IRON, 0.5); b.flat('plain', [x, y, z], [t, 0, 0], u, IRON, 0.5); b.flat('plain', [x, y + d, z], u, [t, 0, 0], IRON, 0.5); };
  for (const x of [a1 + 0.1, x1 - 0.16]) beam(x, foot, F - 0.14, edge, land - 0.34); for (const x of [x0 + 0.1, a0 - 0.16]) beam(x, end, up - 0.34, edge, land - 0.14 - 0.12);
  // The landing stands on a steel frame with two posts.
  b.box('plain', x0, land - 0.36, edge, x1, land - 0.1, edge + 0.08, IRON, 'Y', 0.5); for (const x of [x0, x1 - 0.08]) { b.box('plain', x, land - 0.36, edge + 0.08, x + 0.08, land - 0.1, N, IRON, 'YzZ', 0.5); b.box('plain', x, F, edge, x + 0.08, land - 0.36, edge + 0.1, IRON, 'yY', 0.5); }
  // Rails: a hand rail and two thinner ones along `line`, with posts where `line` marks them.
  const rail = (x: number, line: [number, number, boolean][]) => { for (const [k, [z, y, post]] of line.entries()) { if (post) b.rod('plain', [x, y, z], [x, y + 0.95, z], 0.02, 0.02, RAIL, 8); if (k) for (const [h, r] of [[0.95, 0.024], [0.63, 0.012], [0.32, 0.012]]) b.rod('plain', [x, line[k - 1][1] + h, line[k - 1][0]], [x, y + h, z], r, r, RAIL, 8); } };
  const A = (i: number, post = true): [number, number, boolean] => [foot + (i - 0.5) * run, F + i * rise, post], B = (i: number, post = true): [number, number, boolean] => [edge - (i - 0.5) * run, land + i * rise, post], flat = (z: number, y = land): [number, number, boolean] => [z, y, true];
  rail(x1 - 0.05, [A(1), A(4), A(7), A(low + 1), flat(N - 0.06)]); rail(a1 + 0.05, [A(1), A(4), A(7), A(low + 1)]); rail(a0 - 0.05, [B(0), B(3), B(6), B(high + 1)]); rail(x0 + 0.05, [flat(N - 0.06), B(0), B(3), B(6), B(high + 1)]);
  for (const [h, r] of [[0.95, 0.024], [0.63, 0.012], [0.32, 0.012]]) { const z = edge + run / 2; b.rod('plain', [a0 - 0.05, land + h, z], [a1 + 0.05, land + h, z], r, r, RAIL, 8); b.rod('plain', [a0 - 0.05, up + h, end - run / 2], [x1 - 0.03, up + h, end - run / 2], r, r, RAIL, 8); }
  // The well up to the next floor.
  b.wall('x', N, x0, x1, LOW, top, -1, CREAM); b.wall('x', head, x0, x1, up, top, 1, CREAM); b.wall('z', x0, head, N, LOW, top, 1, CREAM); b.wall('z', x1, head, N, LOW, top, -1, CREAM); b.flat('ceiling', [x0, top, head], [x1 - x0, 0, 0], [0, 0, N - head], PLASTER, 0.45);
  solid(x0, foot, x1, N);
}

/** The bay window from inside: three glazed sides, a head, and a deep sill that reaches a little into the room. */
const SILL_AT = 0.5;
function bay(b: Build) {
  const c = bayCorners(), { lo, hi, z } = BAY, SILL = '#e4dfd0', l = c[0][0], r = c[3][0], s = SILL_AT; b.prism('wood', [[l - 0.03, N - 0.34], [r + 0.03, N - 0.34], [r + 0.03, N - 0.005], [r, z], c[2], c[1], [l, z], [l - 0.03, N - 0.005]], s - 0.045, s, SILL, SILL, 0.2);
  // A window seat: a bench under the sill, plain wall from there up to the glass, a cushion and two pillows to lean on.
  b.box('wood', l, 0.04, N - 0.3, r, s - 0.045, N, '#cfcab9', 'yYZ', 0.3); for (let i = 0; i < 3; i++) { const w = (r - l) / 3; b.box('wood', l + i * w + 0.06, 0.12, N - 0.315, l + (i + 1) * w - 0.06, s - 0.1, N - 0.3, '#dcd7c7', 'Z', 0.4); } solid(l - 0.03, N - 0.34, r + 0.03, N);
  for (let i = 0; i < 3; i++) { const [p, q] = [c[i], c[i + 1]]; b.flat('wall', [q[0], s, q[1]], [p[0] - q[0], 0, p[1] - q[1]], [0, lo - s, 0], '#b9bcae', 0.3); }
  b.prism('leather', [[l + 0.07, N - 0.3], [r - 0.07, N - 0.3], [r - 0.07, z], [c[2][0] - 0.05, c[2][1] - 0.05], [c[1][0] + 0.05, c[1][1] - 0.05], [l + 0.07, z]], s, s + 0.09, '#35574a', '#3d6353', 0.25);
  for (const [x, t, k] of [[l + 0.24, 0.32, '#c9a13a'], [r - 0.24, -0.32, '#b9bfb4']] as const) b.at(x, s + 0.09, N - 0.03, Math.PI / 2 + t, () => { b.box('leather', -0.2, 0, -0.06, 0.2, 0.36, 0.06, k, 'y', 0.2); });
  b.lid('wall', [[l, z], c[1], c[2], [r, z]], hi, '#b9bcae');
  for (let i = 0; i < 3; i++) { const [p, q] = [c[i], c[i + 1]], dx = q[0] - p[0], dz = q[1] - p[1], w = Math.hypot(dx, dz), e = 0.05; b.at(p[0], lo, p[1], Math.atan2(-dz, dx), () => { const h = hi - lo; b.box('plain', 0, 0, -0.03, e, h, 0.03, BLACK, 'yY', 1); b.box('plain', w - e, 0, -0.03, w, h, 0.03, BLACK, 'yY', 1); b.box('plain', e, 0, -0.03, w - e, e, 0.03, BLACK, 'xXy', 1); b.box('plain', e, h - e, -0.03, w - e, h, 0.03, BLACK, 'xXY', 1); for (const y of [-0.05, h]) b.box('plain', 0, y, 0.004, w, y + 0.05, 0.03, BLACK, '', 1); b.flat('glass', [0, 0, 0], [w, 0, 0], [0, h, 0], '#8fa0a4', 9); }); DAY.push({ o: [p[0], lo, p[1]], u: [dx, 0, dz], v: [0, hi - lo, 0] }); }
}
/** Behind the line room: rows of steel lockers, and a door to the outside, from the player's marks on a plan. Its depth, the bench and the fridge are guesses. */
function lockers(b: Build) {
  const { x0, x1 } = LINE, { z0, z1, h } = LOCKERS, wall = '#b7bab0'; b.flat('vinyl', [x0, 0.04, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], '#a9a596', 0.3); b.flat('vinyl', [LOCKERS.door[0], 0.04, LINE.z0], [LOCKERS.door[1] - LOCKERS.door[0], 0, 0], [0, 0, z1 - LINE.z0], '#a9a596', 0.3); b.flat('ceiling', [x0, h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], '#d9d9d0', 0.45);
  b.wall('x', z1, x0, x1, 0, h, -1, wall, [LOCKERS.door], 0.075); b.wall('x', z0, x0, x1, 0, h, 1, wall); b.wall('z', x0, z0, z1, 0, h, 1, wall, [LOCKERS.out], 0.25); b.wall('z', x1, z0, z1, 0, h, -1, wall);
  { const [a, c, , top] = LOCKERS.door, z = LINE.z0, k = '#4a4f4c'; for (const x of [a - 0.06, c]) b.box('plain', x, 0.04, z, x + 0.06, top + 0.06, z + 0.02, k, 'yz', 1); b.box('plain', a, top, z, c, top + 0.06, z + 0.02, k, 'zxX', 1); }
  { const [a, c, , top] = LOCKERS.out, k = '#2b2f31'; b.flat('vinyl', [x0 - 0.25, 0.04, c], [0.25, 0, 0], [0, 0, a - c], '#a9a596', 0.3); for (const z of [a - 0.06, c]) b.box('plain', x0, 0.04, z, x0 + 0.02, top + 0.06, z + 0.06, k, 'xy', 1); b.box('plain', x0, top, a, x0 + 0.02, top + 0.06, c, k, 'xzZ', 1); }
  // A long run down the west wall, and three rows that stand out from it: the first against the wall to the line room, the others back to back.
  const D = 0.42, end = x1 - D, w = 0.45, n = 6, from = end - n * w, rows = [z1 - D / 2, -24.1, -26.35];
  /** Lockers side by side, their backs at `x`, `z`, that look the way of `yaw`: 0 is north, a quarter turn back is east. */
  const bank = (x: number, z: number, yaw: number, n: number, w: number) => b.at(x, 0, z, yaw, () => {
    b.box('plain', 0, 0.04, 0, n * w, 0.1, D - 0.03, '#1c211e', 'yYz', 1); b.box('plain', 0, 0.1, 0, n * w, 1.85, D - 0.015, '#33493e', 'yz', 0.5);
    for (let i = 0; i < n; i++) { const a = i * w; b.box('plain', a + 0.012, 0.14, D - 0.015, a + w - 0.012, 1.82, D, '#4a6a59', 'zxXyY', 0.5); for (let k = 0; k < 3; k++) b.box('plain', a + 0.12, 1.6 + k * 0.045, D, a + w - 0.12, 1.614 + k * 0.045, D + 0.002, '#22332a', 'zxXyY', 1); b.box('plain', a + w - 0.09, 0.95, D, a + w - 0.06, 1.08, D + 0.015, STEEL, 'z', 1); }
  });
  bank(end, z1, Math.PI, n, w); for (const z of rows.slice(1)) { bank(from, z, 0, n, w); bank(end, z, Math.PI, n, w); }
  for (const [a, c, n] of [[z0, rows[2] - D, 4], [rows[2] + D, rows[1] - D, 3], [rows[1] + D, z1 - D, 3]]) bank(x1, a, -Math.PI / 2, n, (c - a) / n);
  solid(end, z0, x1, z1); solid(from, z1 - D - 0.02, end, z1); for (const z of rows.slice(1)) solid(from - 0.01, z - D - 0.02, end, z + D + 0.02);
  // Hard hats on top, a bench by the wall across, and the fridge.
  for (const [x, z, k] of [[-25.6, -23.9, '#e8862a'], [-26.7, -24.3, '#c9d23a'], [-26.1, -26.15, '#d9d2c0'], [-25.3, -22.0, '#c9d23a']] as const) { b.rod('plain', [x, 1.85, z], [x, 1.865, z], 0.16, 0.15, k, 14); b.rod('plain', [x, 1.865, z], [x, 1.94, z], 0.125, 0.105, k, 14, false); b.rod('plain', [x, 1.94, z], [x, 1.985, z], 0.105, 0.045, k, 14); }
  { const a = x0 + 0.06, c = a + 0.32, l = -26.9, q = -24.6; b.box('wood', a, 0.44, l, c, 0.48, q, OAK, '', 0.4); for (const z of [l + 0.2, q - 0.26]) b.box('plain', a + 0.04, 0.04, z, c - 0.04, 0.44, z + 0.06, BLACK, 'yY', 1); solid(x0, l, c, q); }
  { const a = x0 + 0.25, c = a + 0.62, z = z0 + 0.62; b.box('plain', a, 0.05, z0 + 0.02, c, 1.55, z, '#d3d4cd', 'yz', 0.3); b.box('plain', a + 0.01, 1.05, z, c - 0.01, 1.065, z + 0.01, '#74776f', 'z', 1); b.box('plain', a + 0.06, 0.7, z, a + 0.09, 1, z + 0.03, STEEL, 'z', 1); solid(a, z0, c, z); }
}
/** Plain padded chair on a steel frame. It faces like `chair`: 0 faces south, a quarter turn east. */
function seat(b: Build, x: number, z: number, yaw: number, c: string) {
  b.at(x, 0, z, yaw, () => { for (const e of [-0.22, 0.22]) { b.rod('plain', [e, 0.04, -0.2], [e, 0.43, -0.2], 0.012, 0.012, BLACK, 6, false); b.rod('plain', [e, 0.04, 0.24], [e, 0.43, 0.2], 0.012, 0.012, BLACK, 6, false); b.rod('plain', [e, 0.43, 0.2], [e, 0.86, 0.27], 0.012, 0.012, BLACK, 6); b.rod('plain', [e, 0.42, -0.21], [e, 0.42, 0.21], 0.012, 0.012, BLACK, 6); }
    b.box('leather', -0.235, 0.43, -0.23, 0.235, 0.5, 0.21, c, '', 0.25); b.box('leather', -0.225, 0.6, 0.215, 0.225, 0.89, 0.262, c, '', 0.25); }); BLOCKS.push({ x, z, r: 0.24 });
}
/** Where the linemen sit. The bar, the chairs, the training desk and the door are from the player's drawing. The small things are invented. */
function line(b: Build) {
  const { x0, x1, z0, z1, h } = LINE, wall = '#b9bcae', mid = (x0 + x1) / 2; b.flat('vinyl', [x0, 0.04, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], '#a9a596', 0.25); b.flat('ceiling', [x0, h, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], '#d9d9d0', 0.45);
  b.wall('x', z1, x0, x1, 0, h, -1, wall, [[BAY.x[0] + 0.06, BAY.x[3] - 0.06, SILL_AT, BAY.hi], [-25.95, -25, 0, 2.15]], BAY.z - z1); bay(b); b.wall('x', z0, x0, x1, 0, h, 1, wall, [LOCKERS.door], z0 - LOCKERS.z1); b.wall('z', x0, z0, z1, 0, h, 1, wall); b.wall('z', x1, z0, z1, 0, h, -1, wall, [HALL.door], 0.11);
  for (const [a, c, k] of [[-25.97, -25.94, 'x'], [-25.01, -24.98, 'X']] as const) b.box('plain', a, 0.04, z1 + 0.24, c, 2.17, z1 + 0.42, '#7c2f28', 'zZyY' + k, 1); b.box('plain', -25.95, 2.15, z1 + 0.24, -25, 2.17, z1 + 0.42, '#7c2f28', 'zZY', 1); b.flat('lino', [-25.95, 0.04, z1 + 0.42], [0.95, 0, 0], [0, 0, -0.42], '#4c4e48', 1); DAY.push({ o: [-25.72, 1.15, z1 + 0.3], u: [0.5, 0, 0], v: [0, 0.8, 0] });
  for (const l of LAMPS) if (l.kind === 1) { const [x, y, z] = l.at; b.box('plain', x - 0.62, y - 0.02, z - 0.32, x + 0.62, y + 0.03, z + 0.32, '#e6e6e0', 'yY', 1); b.flat('glow', [x - 0.58, y - 0.015, z - 0.28], [1.16, 0, 0], [0, 0, 0.56], '#eaf2ff', 1); } b.box('plain', BAR.x1, 0.042, -16, -24.85, 0.055, z1 - 0.02, '#26282a', 'y', 0.5);
  b.flat('art', [-25.475 + 0.32, 0.062, -15.5 - 0.32 + 0.02], [-0.64, 0, 0], [0, 0, 0.64], '#ffffff', 0.3, ART.rug);
  lockers(b);
  // The bar: panels toward the door, room for knees on the window side, a thick top with a rounded edge. Nothing stands on it: the player wants it empty.
  { const { x0: a, x1: c, z0: q, h: top } = BAR, r = 0.025, f = a + 0.26, WOOD = '#8a5a34'; b.box('wood', f, 0.14, q + 0.04, c - 0.03, top - 2 * r, z1, '#5d4632', 'yYZ', 0.35); b.box('plain', f + 0.04, 0.04, q + 0.08, c - 0.07, 0.14, z1, '#1d1b19', 'yYZ', 0.5);
    for (let i = 0; i < 4; i++) { const z = q + 0.12 + i * 0.69; b.box('wood', c - 0.03, 0.24, z, c - 0.018, top - 0.14, z + 0.6, '#7a5a3e', 'x', 0.4); b.box('wood', f - 0.012, 0.24, z, f, top - 0.14, z + 0.6, '#7a5a3e', 'X', 0.4); }
    b.nose('wood', [[a + r, z1, -1, 0], [a + r, q + r, -1, 0], [a + r, q + r, -0.7071, -0.7071], [a + r, q + r, 0, -1], [c - r, q + r, 0, -1], [c - r, q + r, 0.7071, -0.7071], [c - r, q + r, 1, 0], [c - r, z1, 1, 0]], top - r, r, WOOD); b.flat('wood', [a + r, top, z1], [c - a - 2 * r, 0, 0], [0, 0, q + r - z1], WOOD, 0.3); b.flat('wood', [a + r, top - 2 * r, q + r], [c - a - 2 * r, 0, 0], [0, 0, z1 - q - r], WOOD, 0.4);
    for (const z of [q + 0.35, -16.3, z1 - 0.35]) b.rod('plain', [f, 0.24, z], [f - 0.11, 0.24, z], 0.012, 0.012, STEEL, 6); b.rod('plain', [f - 0.11, 0.24, q + 0.1], [f - 0.11, 0.24, z1 - 0.02], 0.02, 0.02, STEEL, 8); solid(a + 0.06, q, c, z1);
  }
  // The radar on the ramp wall, above the end of the bar: a flat screen on a bracket, seen from every chair.
  b.at(RADAR.x, RADAR.y, N, Math.PI, () => { const { w, h: tall } = RADAR; b.box('plain', -0.14, -0.1, 0, 0.14, 0.1, 0.035, '#2a2d30', 'z', 1); b.box('plain', -w / 2 - 0.014, -tall / 2 - 0.02, 0.035, w / 2 + 0.014, tall / 2 + 0.014, 0.07, '#17191b', '', 1); b.flat('radar', [-w / 2, -tall / 2, 0.072], [w, 0, 0], [0, tall, 0], '#ffffff', 1, [0, 0, 1, 1]); });
  { /* Spread out, turned to the middle to talk. */ const c = '#3f4a5a'; for (const q of CHAIRS) seat(b, q.x, q.z, q.yaw - Math.PI / 2, c); }
  // Computer training: a desk against the outer wall, a screen with today's lesson, and a chair in front.
  { const { x0: a, x1: c, z0: q, z1: e } = DESK, top = 0.76, m = (q + e) / 2; b.box('wood', a, top - 0.035, q, c, top, e, '#a07c50', 'x', 0.3); for (const z of [q + 0.02, e - 0.05]) b.box('plain', a + 0.04, 0.04, z, c - 0.05, top - 0.035, z + 0.03, '#4c5052', 'yY', 0.4); b.box('plain', a + 0.06, 0.3, q + 0.05, a + 0.08, top - 0.035, e - 0.05, '#4c5052', 'xyYzZ', 0.5); solid(a, q, c, e);
    // Two screens: the lesson, and today's planes.
    for (const [k, turn] of [[0.36, -0.12], [-0.36, 0.12]]) b.at(a + 0.3, top, m + k, -Math.PI / 2 + turn, () => { b.box('plain', -0.335, 0.1, -0.02, 0.335, 0.55, 0.02, '#17191b', '', 1); b.box('plain', -0.12, 0, -0.08, 0.12, 0.012, 0.1, '#17191b', 'y', 1); b.rod('plain', [0, 0, 0.05], [0, 0.2, 0.03], 0.03, 0.02, '#17191b', 6); const { w, h: tall } = BOARD; b.flat(k > 0 ? 'art' : 'board', [w / 2, 0.125, -0.022], [-w, 0, 0], [0, tall, 0], '#ffffff', 1, k > 0 ? ART.lesson : [0, 0, 1, 1]); });
    b.at(a + 0.3, top, m - 0.1, -Math.PI / 2, () => { b.box('plain', -0.22, 0, -0.44, 0.22, 0.02, -0.3, '#202224', 'y', 1); b.box('plain', 0.29, 0, -0.42, 0.35, 0.025, -0.32, '#202224', 'y', 1); });
    b.box('plain', a + 0.08, 0.04, q + 0.12, a + 0.52, 0.48, q + 0.32, '#202326', 'y', 0.5); b.box('glow', a + 0.52, 0.4, q + 0.2, a + 0.523, 0.41, q + 0.21, '#59e07a', 'x', 1); for (const [i, k] of ['#2c5f9e', '#e8e2d2', '#a8432f'].entries()) b.box('plain', a + 0.06, top, q + 0.05 + i * 0.05, a + 0.24, top + 0.27, q + 0.09 + i * 0.05, k, 'xy', 1);
    chair(b, -28.8, m, Math.PI / 2); }
  // Hooks with vests, ear defenders and wands.
  b.box('wood', x1 - 0.03, 1.72, -16.42, x1, 1.82, -15.18, OAK, 'X', 1); for (let i = 0; i < 5; i++) { const z = -16.28 + i * 0.24; b.rod('plain', [x1 - 0.03, 1.77, z], [x1 - 0.11, 1.79, z], 0.01, 0.01, BLACK, 5); if (i === 1 || i === 3) { const k = i === 1 ? '#d8e03a' : '#ee7a22'; b.box('leather', x1 - 0.13, 1.08, z - 0.2, x1 - 0.05, 1.72, z + 0.2, k, 'X', 0.3); for (const v of [1.22, 1.42]) b.box('plain', x1 - 0.135, v, z - 0.202, x1 - 0.05, v + 0.05, z + 0.202, '#dfe3e2', 'X', 1); } if (i === 0 || i === 4) { for (const e of [-0.08, 0.08]) b.rod('plain', [x1 - 0.1, 1.58, z + e - 0.03], [x1 - 0.1, 1.58, z + e + 0.03], 0.045, 0.045, '#2c6a3f', 10); b.rod('plain', [x1 - 0.1, 1.6, z - 0.08], [x1 - 0.1, 1.76, z], 0.01, 0.01, BLACK, 5, false); b.rod('plain', [x1 - 0.1, 1.76, z], [x1 - 0.1, 1.6, z + 0.08], 0.01, 0.01, BLACK, 5, false); } if (i === 2) for (const e of [-0.05, 0.05]) { b.rod('plain', [x1 - 0.08, 1.72, z + e], [x1 - 0.08, 1.52, z + e], 0.02, 0.022, BLACK, 8); b.rod('plain', [x1 - 0.08, 1.52, z + e], [x1 - 0.08, 1.2, z + e], 0.026, 0.02, '#ff7a2a', 8); } }
  // Map, calendar and clock.
  picture(b, x0, 1.98, -19.1, Math.PI / 2, 1.05, 1.05, ART.map, '#1c1815', 0.02); picture(b, x0, 1.7, -17.75, Math.PI / 2, 0.36, 0.72, ART.calendar, BLACK, 0); clock(b, CLOCKS[1]); { const x = x1 - 0.35, z = z0 + 0.35; b.rod('plain', [x, 0.04, z], [x, 0.62, z], 0.17, 0.2, '#3a4a42', 14); BLOCKS.push({ x, z, r: 0.2 }); }
}

let built: Build | null = null;
/** The whole inside. Built once; the order of the points must stay the same as when the light was baked. */
export function room() { if (built) return built; const b = built = new Build(); shell(b); porch(b); desk(b); lounge(b); south(b); east(b); line(b); return b; }

/** The slanting corridor as a row of short boxes. */
function hallBoxes() { const { x0, x1, near, far } = HALL, n = 24, d = (x1 - x0) / n; return Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n, z = far.map((q, k) => q + (near[k] - q) * t); return [x0 + i * d - 0.32, z[0], x0 + (i + 1) * d + 0.32, z[1]]; }); }
/** Where a walker of radius `r` may stand. Rooms are boxes joined by doorways; furniture then pushes the walker out. */
const ROOMS = [[E, S1, W, OFFICE.back], [OFFICE.side, S1, W, N], [OFFICE.x0, OFFICE.z0, OFFICE.x1, OFFICE.z1], [OFFICE.door[0], OFFICE.back - 0.6, OFFICE.door[1], OFFICE.z0 + 0.6], [LINE.x0, LINE.z0, LINE.x1, LINE.z1], [HALL.x1 - 1, GAP.z0, E2 + 1, GAP.z1], [E2, SOUTH[0] - 0.1, E + 1, OFFICE.back], [LINE.x1 - 1, HALL.far[0] - 0.02, HALL.x0 + 1, HALL.far[1] + 0.02], [LINE.x0, LOCKERS.z0, LINE.x1, LOCKERS.z1], [LOCKERS.door[0], LOCKERS.z1 - 1, LOCKERS.door[1], LINE.z0 + 1], ...hallBoxes(), [KITCHEN.x0, KITCHEN.z0, KITCHEN.x1, KITCHEN.z1], [KITCHEN.door[0], KITCHEN.z1 - 1, KITCHEN.door[1], S1 + 1], [PORCH.x0, N - 0.1, PORCH.x1, PORCH.z1], [-9.75, N - 1, -8.45, N + 1]];
export function keepIn(x: number, z: number, r = 0.27): { x: number; z: number } {
  room(); for (let k = 0; k < 3; k++) {
    for (const o of BLOCKS) {
      if ('r' in o) { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), m = o.r + r; if (d < m) { const f = d > 1e-5 ? m / d : 0; x = f ? o.x + dx * f : o.x + m; z = f ? o.z + dz * f : o.z; } continue; }
      const nx = Math.max(o.x0, Math.min(o.x1, x)), nz = Math.max(o.z0, Math.min(o.z1, z)), dx = x - nx, dz = z - nz, d = Math.hypot(dx, dz);
      if (d > 1e-6) { if (d < r) { x = nx + dx / d * r; z = nz + dz / d * r; } } else { const e = [x - o.x0, o.x1 - x, z - o.z0, o.z1 - z], m = Math.min(...e), i = e.indexOf(m); if (i === 0) x = o.x0 - r; else if (i === 1) x = o.x1 + r; else if (i === 2) z = o.z0 - r; else z = o.z1 + r; }
    }
    // Nearest point of the rooms, each shrunk by the walker's radius.
    let best = Infinity, bx = x, bz = z; for (const [x0, z0, x1, z1] of ROOMS) { const qx = Math.max(x0 + r, Math.min(x1 - r, x)), qz = Math.max(z0 + r, Math.min(z1 - r, z)), d = Math.hypot(qx - x, qz - z); if (d < best) { best = d; bx = qx; bz = qz; } } x = bx; z = bz;
  } return { x, z };
}
