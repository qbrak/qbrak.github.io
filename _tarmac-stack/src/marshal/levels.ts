import { AIRCRAFT, noseX, rad, type Pose } from '../engine/index.ts';
import { bestPose, LANES, ropes, type Rope, type Spot } from '../tiedown/rules.ts';
import '../tiedown/planes.ts';
import { lineOf } from '../game/tie-spots.ts';
import type { PILOTS } from './pilot.ts';
import type { Kind } from './signals.ts';

/**
 * The stand is the same everywhere: the nose wheel stops at 0, 0 with the aircraft facing +X, and the marshaller stands
 * further along +X, looking back at it. The marshaller's right is -Z, which is the pilot's left once the aircraft faces them.
 */
export type Sky = 'day' | 'dusk' | 'night' | 'rain' | 'snow' | 'wind' | 'flurries';
/** Length, height, width in metres. */
export const THINGS = { fueltruck: [7.6, 2.9, 2.4], gpu: [2.7, 1.5, 1.4], cone: [0.38, 0.7, 0.38], cart: [3.4, 1.7, 1.5], van: [4.9, 2.0, 1.95] } as const;
export type Thing = keyof typeof THINGS;
/** Airport coordinates of the nose wheel mark for jobs that do not end on a tie-down. */ export const MARKS = { /** On the King Air line, for the smaller Citations. */ king: { x: -26, z: 52 }, /** The open ramp west of the lines, for the big jets and the Hornet when it only stops for fuel. */ stand: { x: 116, z: 80 } };
/** Where a job stands on the airport, by the same rule as every tow job. */
export const siteOf = (job: Job): Row | 'stand' => { const l = lineOf(job.type); return l === 'small' || l === 'king' ? l : 'stand'; };
/** The rows of painted tie-downs, in airport coordinates: x west, z north. Every aircraft on them faces west. Places are estimates from photos and satellite. */
export const ROWS = { small: { x: 4, z: -0.4, lane: LANES.small, /** Middle of the lane behind the row. */ behind: -11 }, king: { x: -30, z: 11, lane: LANES.wide, behind: -53 } } as const;
export type Row = keyof typeof ROWS;
export interface Job {
  /** Where the nose wheel mark is on the airport. Without it, the one in `MARKS`. */ at?: { x: number; z: number }; /** Set when the aircraft ends on a tie-down: the middle of that spot, in the job's own frame. */ spot?: Spot;
  id: string; name: string; brief: string; type: string; pilot: keyof typeof PILOTS; start: Pose; sky: Sky; /** x of the taxilane, when the aircraft comes in along it. */ lane?: number;
  parked: { type: string; pose: Pose }[]; things: { kind: Thing; x: number; z: number; yaw?: number }[];
  /** A fuel truck that drives across in front of the aircraft without looking. x is where it crosses. */ truck?: { x: number; from: 1 | -1; when: number };
  /** Signals to show, in order, the first time. */ teach: Kind[];
}
const beside = (type: string, z: number, nose = 0, yaw = 0) => ({ type, pose: { x: nose - noseX(AIRCRAFT[type]), z, yaw: rad(yaw) } });
/** Beside `a`, on side `k`, wingtip level with wingtip and `gap` metres between them. */
const tipX = (t: string) => { const s = AIRCRAFT[t]; return s.wing.rootLeX - s.span / 2 * Math.tan(rad(s.wing.sweep)); };
const abreast = (a: string, b: string, k: 1 | -1, gap: number) => ({ type: b, pose: { x: tipX(a) - AIRCRAFT[a].wheelbase - tipX(b), z: k * next(a, b, gap), yaw: 0 } });
/** Room between two wingtips when `a` is on the stand and `b` is parked `gap` metres away. */
const next = (a: string, b: string, gap: number) => AIRCRAFT[a].span / 2 + AIRCRAFT[b].span / 2 + gap;
/** Everything a job on a tie-down needs: `i` counts the spots of the row north from the first one, `beside` names the neighbours by how many spots away they stand. */
export function tieDown(row: Row, i: number, type: string, beside: [string, number][]): Pick<Job, 'at' | 'spot' | 'parked' | 'type'> & { lane: number } {
  const r = ROWS[row], w = AIRCRAFT[type].wheelbase, ahead = bestPose(type, { x: 0, z: 0, lane: r.lane }).x, spot: Spot = { x: -w - ahead, z: 0, lane: r.lane }, at = { x: r.x + ahead + w, z: r.z + i * r.lane.pitch };
  return { type, at, spot, lane: r.behind - at.x, parked: beside.map(([t, k]) => ({ type: t, pose: bestPose(t, { ...spot, z: k * r.lane.pitch }) })) };
}
/** Ropes of a small aircraft that comes in on its own power and is tied down after. */ export const tieRopes = (job: Job, pose: Pose): Rope[] => (job.spot ? ropes(AIRCRAFT[job.type], pose, job.spot) : []);
const SMALL = tieDown('small', 4, 'v35', [['c172', 1], ['p28a', -1], ['ttx', 2], ['g58', -2]]), SKY = tieDown('small', 2, 'c172', [['v35', 1], ['p28a', -1], ['g58', 2]]), KING = tieDown('king', 2, 'c90', [['b350', 1], ['pc12', -1]]), BARON = tieDown('small', 5, 'g58', [['c172', -1], ['v35', 1], ['p28a', 2], ['ttx', -2]]);
const cones = (z: number, ...xs: number[]) => xs.map(x => ({ kind: 'cone' as const, x, z }));

export const JOBS: Job[] = [
  { ...SMALL, lane: undefined, id: 'bonanza', name: 'Bonanza on the ropes', brief: 'A Bonanza is staying the night. Bring it straight in between the Archer and the Skyhawk, wings over the two anchors, then tie it down.', pilot: 'ruth', start: { x: -31, z: 0.3, yaw: 0 }, sky: 'day', things: [], teach: ['gate', 'ahead', 'slow', 'stop'] },
  { ...SKY, id: 'skyhawk', name: 'Student in a Skyhawk', brief: 'A student pilot, first time in Billings, comes down the lane behind the row. Turn the Skyhawk into the empty tie-down.', pilot: 'lena', start: { x: SKY.lane, z: 27, yaw: rad(90) }, sky: 'day', things: [], teach: ['ahead', 'right', 'slow', 'stop'] },
  { ...KING, id: 'kingair', name: 'King Air for the night', brief: 'A King Air 90 comes up behind the big row. It goes between two others, and the anchors are farther apart here.', pilot: 'marv', start: { x: KING.lane, z: -30, yaw: rad(-90) }, sky: 'dusk', things: [], teach: ['ahead', 'left', 'slow', 'stop'] },
  { ...BARON, id: 'baron', name: 'Baron after dark', brief: 'A Baron lands late, and the ramp is dark and wet. Bring it into the row by wand light and tie it down before you go home.', pilot: 'june', start: { x: BARON.lane, z: 27, yaw: rad(90) }, sky: 'night', things: [], teach: [] },
  { id: 'first', name: 'The house jet', brief: 'Our own Encore is home, straight in. Beat both wands to bring it forward, then cross them when the nose wheel reaches the T.', type: 'c56e', pilot: 'ruth', start: { x: -36, z: 0.4, yaw: 0 }, sky: 'day', parked: [beside('b350', -next('c56e', 'b350', 4.5), 1), beside('c90', next('c56e', 'c90', 4.5), 0)], things: [{ kind: 'gpu', x: 7, z: -10 }], teach: ['gate', 'ahead', 'slow', 'stop'] },
  { id: 'turn', name: 'Off the taxilane', brief: 'A Citation 560 comes along the taxilane. Turn it onto the yellow line and bring it to you.', type: 'c560', pilot: 'theo', lane: -44, start: { x: -44, z: 27, yaw: rad(90) }, sky: 'day', parked: [beside('b350', -next('c560', 'b350', 3.6), 2), beside('pc12', next('c560', 'pc12', 3.6), 2)], things: [...cones(-9.8, -2, 3), ...cones(9.8, -2, 3)], teach: ['ahead', 'right'] },
  { id: 'between', name: 'Late for a meeting', brief: 'A Citation X in a hurry, with seven feet at each wingtip. Slow it down early.', type: 'c750', pilot: 'cass', lane: -50, start: { x: -50, z: -28, yaw: rad(-90) }, sky: 'dusk', parked: [abreast('c750', 'c560', -1, 2.1), abreast('c750', 'b350', 1, 2.1)], things: [{ kind: 'gpu', x: 9, z: 11 }], teach: ['left'] },
  { id: 'truck', name: 'The fuel truck', brief: 'A Falcon with the boss on board. The fuel truck driver is not looking. Snap the wands across if you need it stopped now.', type: 'f900', pilot: 'marv', lane: -50, start: { x: -50, z: 28, yaw: rad(90) }, sky: 'day', parked: [beside('b350', -next('f900', 'b350', 3), 3.5), beside('c56e', next('f900', 'c56e', 3), 3.5)], things: [{ kind: 'cart', x: 9, z: -10, yaw: 90 }], truck: { x: -14, from: 1, when: -34 }, teach: ['estop'] },
  { id: 'night', name: 'Night charter', brief: 'The rain has gone and the ramp is dark and wet. Only the wands and the lights to go by, and a van left off the left wing.', type: 'c56e', pilot: 'june', lane: -42, start: { x: -42, z: -26, yaw: rad(-90) }, sky: 'night', parked: [beside('c750', next('c56e', 'c750', 1.8), 1)], things: [{ kind: 'van', x: -3.4, z: -11.5, yaw: 90 }, ...cones(-9.7, -9, 2)], teach: [] },
  { id: 'navy', name: 'Navy visitor', brief: 'A Hornet stops for fuel. The pilot is quick on everything, and the nose sits a long way ahead of the wheel.', type: 'f18', pilot: 'boone', lane: -42, start: { x: -42, z: 28, yaw: rad(90) }, sky: 'day', parked: [beside('c90', -next('f18', 'c90', 2.6), 2), beside('ttx', next('f18', 'ttx', 2.6), 1)], things: [{ kind: 'gpu', x: 9, z: 9 }], teach: [] },
  { id: 'snow', name: 'Snow on the ramp', brief: 'Packed snow. Everything takes longer to stop and the nose wheel slides, so ask early.', type: 'c560', pilot: 'theo', lane: -46, start: { x: -46, z: 27, yaw: rad(90) }, sky: 'snow', parked: [beside('b350', -next('c560', 'b350', 2.4), 1), beside('c56e', next('c560', 'c56e', 2.4), 1)], things: [{ kind: 'gpu', x: 8, z: -9 }], teach: [] },
  { id: 'global', /** Four metres on from the usual mark, so that it does not come in from where the fuel trucks drive out. */ at: { x: 116, z: 84 }, name: 'Between two Falcons', brief: 'A Global Express between two Falcons at sunset. Two wing walkers walk it in with you. If one crosses the wands, stop it at once.', type: 'glex', pilot: 'marv', lane: -86, start: { x: -86, z: -30, yaw: rad(-90) }, sky: 'dusk', parked: [abreast('glex', 'f900', -1, 1.25), abreast('glex', 'f900', 1, 1.25)], things: [{ kind: 'gpu', x: 9, z: 12 }], teach: [] },
];
/** What the ground is like and how the wind pushes the nose wheel off, degrees at most. */ export const GUST: Partial<Record<Sky, number>> = { wind: 3.2, rain: 0.8 };
/** Where the marshaller stands: ahead of the nose, a little to the captain's side, and farther out from a propeller. */
export const spot = (type: string) => { const s = AIRCRAFT[type]; return { x: s.noseOverhang + 5.5 + s.length * 0.14 + (s.engines.prop ? 1.5 : 0), z: -Math.min(1.6, 0.5 + s.length * 0.04) }; };

export interface Result { along: number; across: number; crooked: number; gap: number; touched: string | null; jolts: number; lost: number; needed: boolean; seconds: number; /** Ropes that will not reach their anchors. */ short?: number; /** Stops from the wing walkers that took too long. */ ignored?: number }
/** 0 to 100, and up to three wands. */
export function grade(r: Result) {
  const ease = (x: number, good: number, bad: number) => Math.min(1, Math.max(0, (bad - Math.abs(x)) / (bad - good)));
  let s = 40 * ease(r.across, 0.25, 2) + 30 * ease(r.along, 0.4, 3) + 20 * ease(r.crooked, 2, 14) + 10; const jolts = Math.max(0, r.jolts - (r.needed ? 1 : 0)); s -= 8 * jolts; if (r.lost) s -= 6 * r.lost; if (r.gap < 0.6) s -= 10; if (r.ignored) s -= 12 * r.ignored; if (r.touched) s = 0; s = Math.max(0, Math.round(s));
  // A good number cannot make up for being nowhere near the mark.
  const a = Math.abs(r.along), c = Math.abs(r.across), k = Math.abs(r.crooked), cap = r.touched || a > 4 || c > 2.5 ? 0 : a > 1.8 || c > 1.25 || k > 10 || r.short ? 1 : a > 0.65 || c > 0.35 || k > 5 || jolts ? 2 : 3;
  return { score: s, wands: Math.min(cap, s >= 82 ? 3 : s >= 55 ? 2 : s >= 25 ? 1 : 0) };
}
