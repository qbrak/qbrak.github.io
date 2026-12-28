import { expect, test } from 'vitest';
import { AIRCRAFT, TowWorld, headX, patchesAt, tugPoseFor, tugFor, type Pose, type Zone } from '../src/engine/index.ts';
import { HOOKUPS, LEVELS, OPENING, SHIFT, freeLevel, hookupLevel, type Level } from '../src/game/levels.ts';
import { JOB_LEVELS } from '../src/game/jobs/levels.ts';
import { ROWS, faceWest } from '../src/game/tie-spots.ts';
import { JOBS as ARRIVING, MARKS, siteOf } from '../src/marshal/levels.ts';
import { FUEL, FUEL_Z, SITES, TRUCK_WAY, frontOf, zeroOf, type Site } from '../src/render/billings.ts';
import { TANKER } from '../src/render/fuel-truck.ts';
import { PARKED, specOf } from '../src/render/parked-planes.ts';
import { SNOWS } from '../src/snow/jobs.ts';
import { LESSONS } from '../src/training/course.ts';
import { TURN } from '../src/turn/level.ts';

/* The rule of the ramp, by the people who work there: no airplane ever stands in front of the fuel trucks or on their way out, or a truck could not leave without hitting it.
   If this fails, move the airplane, the box or the job, not the edges of TRUCK_WAY. */
interface Reach { x0: number; x1: number; z0: number; z1: number }
const around = (p: { x: number; z: number }[]): Reach => ({ x0: Math.min(...p.map(q => q.x)), x1: Math.max(...p.map(q => q.x)), z0: Math.min(...p.map(q => q.z)), z1: Math.max(...p.map(q => q.z)) });
/** All of an aircraft as seen from above, in airport coordinates. A high wing counts too: it would still be in the way of a truck. */
const plane = (type: string, p: Pose, o = { x: 0, z: 0 }) => around(patchesAt(specOf(type), { x: p.x + o.x, z: p.z + o.z, yaw: p.yaw }).flatMap(q => q.pts));
const box = (z: Zone, o: { x: number; z: number }): Reach => ({ x0: o.x + z.x - z.w / 2, x1: o.x + z.x + z.w / 2, z0: o.z + z.z - z.d / 2, z1: o.z + z.z + z.d / 2 });
const W = TRUCK_WAY, inWay = (r: Reach) => r.x1 > W.x0 && r.x0 < W.x1 && r.z1 > W.z0 && r.z0 < W.z1;
const clear = (r: Reach, what: string) => expect(inWay(r), `${what} reaches from x ${r.x0.toFixed(1)} to ${r.x1.toFixed(1)} and z ${r.z0.toFixed(1)} to ${r.z1.toFixed(1)}`).toBe(false);

test('every fuel truck stands in it, with room ahead to drive out and turn either way', () => {
  for (const x of FUEL) { expect(x - TANKER.w / 2).toBeGreaterThan(W.x0 + 10); expect(x + TANKER.w / 2).toBeLessThan(W.x1 - 10); expect(FUEL_Z - TANKER.l / 2).toBeGreaterThan(W.z0); expect(W.z1 - (FUEL_Z + TANKER.l / 2)).toBeGreaterThan(3 * TANKER.l); }
});
test('nothing parked for show stands in it', () => { for (const p of PARKED) clear(plane(p.type, p), `${p.type} at ${p.x}, ${p.z}`); });

const halls = (l: Level) => !!l.obstacles?.some(o => /^hangar/.test(o.name)), jobs = [OPENING, ...LEVELS, ...SHIFT, ...SNOWS, TURN, ...LESSONS.flatMap(l => (l.practice ? [l.practice.level] : [])), ...JOB_LEVELS, ...HOOKUPS.map((_, i) => hookupLevel(i)), ...Object.values(AIRCRAFT).filter(s => !s.cart).map(s => freeLevel(s.id))].filter(l => !halls(l));
test.each(jobs.map((l, i) => [`${l.id} ${l.aircraft[0].type} ${i}`, l] as const))('%s: no aircraft starts, waits or ends in it, and no box is painted there', async (_, l) => {
  const w = await TowWorld.create(), a = l.aircraft[0], tug = tugFor(AIRCRAFT[a.type]); w.addAircraft(a.id, a.type, a.pose); w.setTug(tug, tugPoseFor(AIRCRAFT[a.type], tug, a.pose, 0, 1));
  const site = (l.site ?? 'ramp') as Site, real = l.zone && Math.abs(l.zone.z) < 1000, o = zeroOf(site, l.back ?? frontOf(l.zone, headX(AIRCRAFT[a.type]) + w.bars.get(a.id)!.spec.length + w.tug.spec.length)); w.dispose();
  for (const q of [...l.aircraft, ...l.parked ?? []]) clear(plane(q.type, q.pose, o), `${q.type} at the start`); l.plan.forEach((p, i) => clear(plane(l.aircraft[i].type, p, o), `${l.aircraft[i].type} in its place`)); if (real) clear(box(l.zone, o), 'the box'); if (l.job?.box) clear(box(l.job.box, o), 'the second box');
});
test.each(ARRIVING.map(j => [j.id, j] as const))('waved in, %s: not where it comes from, where it stops or beside it', (_, j) => {
  const s = AIRCRAFT[j.type], site = siteOf(j), o = j.at ?? MARKS[site === 'stand' ? site : 'king'], y = j.start.yaw;
  clear(plane(j.type, { x: j.start.x - Math.cos(y) * s.wheelbase, z: j.start.z + Math.sin(y) * s.wheelbase, yaw: y }, o), 'the start'); clear(plane(j.type, { x: -s.wheelbase, z: 0, yaw: 0 }, o), 'the stand'); for (const p of j.parked) clear(plane(p.type, p.pose, o), `${p.type} beside it`);
});
test('no painted tie-down lies in it', () => { for (const k of ['small', 'king', 'back'] as const) { const r = ROWS[k], s = SITES[k]; expect(faceWest(k)).toBe(true); for (let i = -9; i <= 9; i++) clear({ x0: s.x + r.ahead - r.tail, x1: s.x + r.ahead, z0: s.z + i * r.pitch - r.wing, z1: s.z + i * r.pitch + r.wing }, `spot ${i} of ${k}`); } });
