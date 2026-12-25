import { AIRCRAFT, toWorld, wrap, type Pose, type Zone } from '../engine/index.ts';
import type { Level } from './levels.ts';

/**
 * Jobs that end on the painted tie-downs of the ramp. There the aircraft stand wing to wing with their noses west, so a job that was laid out north
 * to south is turned to face west and moved, with everything in it, until its aircraft stands over the three spots: the wings over the outer two, the tail over the one behind.
 * The spot itself is the job's zero, and `SITES` in render/billings.ts says where on the airport that is. Spots of the row lie along z.
 */
export const ROWS = {
  /** Small aircraft, right in front of the building. */ small: { pitch: 12.6, wing: 2.74, ahead: 0.3, tail: 4.7 },
  /** King Airs, the PC-12, Citations of the 560's size and the like, one row further east. */ king: { pitch: 19.5, wing: 3.7, ahead: 0.3, tail: 7.2 },
  /** The third line, at the back to the east: the working airplanes. The spots are the small ones, so an Air Tractor takes two of them, and so does the Hornet. */ back: { pitch: 12.6, wing: 2.74, ahead: 0.3, tail: 4.7 },
};
export type Row = keyof typeof ROWS;
/** The one rule for the ramp, by the people who work there: which aircraft stand on which line. What is on no list, the big jets and airliners, stands on the open ramp west of the lines. Jobs and parked scenery both follow it, and the tests check them. */
export const LINES: Record<Row, readonly string[]> = { small: ['v35', 'ttx', 'g58', 'c172', 'p28a'], king: ['c90', 'b350', 'pc12', 'c208', 'p180', 'c560', 'c56e'], back: ['at8t', 'f18'] };
/** The line where a type of aircraft belongs, or the open ramp. */
export const lineOf = (type: string): Row | 'apron' => (Object.keys(LINES) as Row[]).find(r => LINES[r].includes(type)) ?? 'apron';
/** Main wheels ahead of the middle of the spot, metres, where the ropes from both wings and the tail come out equally steep: worked out by the tie-down prototype from the wing and tail rings (estimates). */
const AHEAD: Record<Row, Record<string, number>> = { small: { v35: 0.18, ttx: -0.19, g58: 0.21 }, king: { c90: -0.43, b350: 0.35, pc12: 0.28, c208: -0.16, p180: -0.17, g58: -0.9, c560: -0.35, c56e: -0.69 }, back: { at8t: 1.5 } };
/** An aircraft tied down at spot `i` of a row, counted north from the job's own. */
export const tied = (row: Row, type: string, i = 0): Pose => ({ x: AHEAD[row][type] ?? 0, z: i * ROWS[row].pitch, yaw: 0 });
/** Middle of an aircraft that faces west, seen from its main wheels. */
const middle = (type: string) => { const s = AIRCRAFT[type]; return s.noseOverhang + (s.taildragger ? 0 : s.wheelbase) - s.length / 2; };
const flat = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);

interface Box { x: number; z: number; w: number; d: number }
/** Turn a job with one aircraft onto a tie-down spot. `beside` are the aircraft next to it, by spot. `wide` caps the box, so that it ends short of their wings. */
export function onSpot(l: Level, row: Row, beside: [string, number][] = [], wide = Infinity): Level {
  const type = l.aircraft[0].type, from = l.plan[0], to = tied(row, type), a = to.yaw - from.yaw, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  const at = <T extends { x: number; z: number }>(p: T): T => { const x = p.x - from.x, z = p.z - from.z; return { ...p, x: flat(to.x + x * c + z * s), z: flat(to.z - x * s + z * c) }; };
  const pose = <T extends Pose>(p: T): T => ({ ...at(p), yaw: flat(wrap(p.yaw + a)) }), box = <T extends Box>(b: T): T => ({ ...at(b), w: b.d, d: b.w }), J = l.snow;
  const zone: Zone = { x: to.x + middle(type), z: 0, w: l.zone.d, d: Math.min(l.zone.w, wide) };
  return { ...l, site: row, zone, plan: [to], aircraft: l.aircraft.map(q => ({ ...q, pose: pose(q.pose) })), parked: beside.length ? beside.map(([t, i]) => ({ id: `parked-${t}-${i}`, type: t, pose: tied(row, t, i) })) : undefined,
    ...(J ? { snow: { ...J, area: box(J.area), clear: J.clear.map(box), pile: J.pile.map(box), tracks: J.tracks?.map(q => ({ ...q, from: at(q.from), to: at(q.to) })), plow: pose(J.plow), park: pose(J.park), patches: J.patches?.map(([m, p]): [typeof m, typeof p] => [m, { ...at(p), yaw: (p.yaw ?? 0) + a }]) } } : {}) };
}
/** The same job seen in a mirror: the aircraft comes along the lane from the north instead of from the south. */
export const fromNorth = (l: Level): Level => ({ ...l, aircraft: l.aircraft.map(q => ({ ...q, pose: { x: q.pose.x, z: flat(-q.pose.z), yaw: flat(-q.pose.yaw) } })), hookup: l.hookup && { back: l.hookup.back, side: -l.hookup.side, yaw: -l.hookup.yaw, bar: -l.hookup.bar } });
/** The same job on bare pavement, away from every tie-down: only a painted box. */
export const inBox = (l: Level): Level => ({ ...l, site: 'open' });
/** Whether a job stands on the tie-downs or on the bare pavement beside them, where a space opens to the west and not to the north. */
export const faceWest = (site?: string): boolean => !!site && (site in ROWS || site === 'open' || site === 'stand');
/** Room for the wings in a job's space, metres. */
export const across = (l: Level) => (faceWest(l.site) ? l.zone.d : l.zone.w);

/** Metres that each wing and the tail may be off its tie-down in a job that ends on them, and degrees that the aircraft may be crooked. */
export const NEAR = 0.6, TRUE = 5;
/** The three points of an aircraft that belong over the holes of a spot, wings first, in its own frame. */
const points = (row: Row, type: string) => { const r = ROWS[row], a = AHEAD[row][type] ?? 0; return [{ part: 'left wing', x: r.ahead - a, z: -r.wing }, { part: 'right wing', x: r.ahead - a, z: r.wing }, { part: 'tail', x: r.ahead - r.tail - a, z: 0 }]; };
/** The same job, but it only counts on the tie-downs themselves, and straight. */
export const onTies = (l: Level): Level => ({ ...l, zone: { ...l.zone, ties: l.plan.map((p, i) => points(l.site as Row, l.aircraft[i].type).map(q => { const { x, z } = toWorld(q, p); return { x, z }; })) } });
export interface Tied { ok: boolean; /** Where its three points are now, and whether each is close enough. */ at: { x: number; z: number; part: string; off: number; ok: boolean }[]; /** Metres still to go, nose first. */ ahead: number; /** Degrees off straight. */ turn: number; /** What is wrong, worst thing first, or null. */ worst: 'ahead' | 'turn' | { part: string; off: number } | null }
/** How an aircraft stands on the tie-downs of a job, at the spot nearest to it. Null for a job that has a box. */
export function tiesOf(l: Level, type: string, pose: Pose): Tied | null {
  const T = l.zone.ties; if (!T) return null; const row = l.site as Row, mine = points(row, type).map(q => ({ part: q.part, ...toWorld(q, pose) })), far = (s: { x: number; z: number }[]) => Math.max(...mine.map((q, i) => Math.hypot(q.x - s[i].x, q.z - s[i].z))), spot = T.reduce((a, b) => (far(b) < far(a) ? b : a));
  const at = mine.map((q, i) => { const off = Math.hypot(q.x - spot[i].x, q.z - spot[i].z); return { part: q.part, x: q.x, z: q.z, off, ok: off <= NEAR }; }), turn = Math.abs(wrap(pose.yaw)) * 180 / Math.PI, ahead = (spot[0].x + spot[1].x) / 2 - (at[0].x + at[1].x) / 2, bad = at.reduce((a, b) => (b.off > a.off ? b : a)), ok = at.every(q => q.ok) && turn <= TRUE;
  return { ok, at, ahead, turn, worst: ok ? null : Math.abs(ahead) > NEAR * 0.7 ? 'ahead' : turn > TRUE ? 'turn' : { part: bad.part, off: bad.off } };
}
