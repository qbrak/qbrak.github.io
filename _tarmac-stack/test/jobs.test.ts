import { describe, expect, test } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, overhang, patchesAt, patchesHit, tugPoseFor, type Pose } from '../src/engine/index.ts';
import { JOBS, PARTS } from '../src/game/jobs/defs.ts';
import { STACKS } from '../src/game/levels.ts';
import { JOB_LEVELS, PROOFS, blocker, offLine, placeOf, unfinished } from '../src/game/jobs/levels.ts';
import { obstaclePatch } from '../src/engine/index.ts';
import proofs from '../scripts/jobs/proofs.json' with { type: 'json' };
import { driveJob, planJob } from '../scripts/jobs/solve.ts';
import type { Level } from '../src/game/levels.ts';

const world = async (L: Level, at?: Pose[]) => { const w = await TowWorld.create(); L.aircraft.forEach((q, i) => w.addAircraft(q.id, q.type, at?.[i] ?? q.pose)); L.parked?.forEach(q => w.addAircraft(q.id, q.type, q.pose)); L.obstacles?.forEach(o => w.addObstacle(o)); return w; };
/** Names of everything that touches in this arrangement. */
const touching = (L: Level, at: Pose[]) => { const all = [...L.aircraft.map((q, i) => ({ id: q.id, parts: patchesAt(AIRCRAFT[q.type], at[i]) })), ...(L.parked ?? []).map(q => ({ id: q.id, parts: patchesAt(AIRCRAFT[q.type], q.pose) })), ...L.obstacles!.map(o => ({ id: o.name, parts: [obstaclePatch(o)] }))], out: string[] = []; all.forEach((a, i) => all.slice(i + 1).forEach(b => { if (!/wall|beam|fence|mast|door/.test(a.id) && patchesHit(a.parts, b.parts, 0.05)) out.push(`${a.id} / ${b.id}`); })); return out; };

declare const process: { env: Record<string, string | undefined> };
describe('handmade jobs', () => {
  test('fifteen, each with its own name and idea, in four parts that get harder', () => {
    expect(JOBS.length).toBe(15); expect(new Set(JOBS.map(j => j.name)).size).toBe(15); expect(new Set(JOBS.map(j => j.idea)).size).toBe(15); expect(JOBS.map(j => j.part)).toEqual(JOBS.map(j => j.part).sort()); PARTS.forEach((_, i) => expect(JOBS.filter(j => j.part === i + 1).length).toBeGreaterThanOrEqual(2));
    for (const j of JOBS) { expect(PROOFS[j.id], j.id).toBeTruthy(); expect(j.brief.length).toBeLessThan(200); expect(j.how.length).toBeLessThan(170); }
  });
  test.each(JOB_LEVELS.map(l => [l.name, l] as const))('%s: nothing touches at the start or at the end, and the end is a finished job', async (_, L) => {
    expect(touching(L, L.aircraft.map(q => q.pose))).toEqual([]); expect(touching(L, L.plan)).toEqual([]); L.aircraft.forEach((q, i) => expect(overhang(AIRCRAFT[q.type], L.plan[i], placeOf(L, q.id)), q.id).toBeLessThanOrEqual(0));
    expect(L.aircraft.some(q => overhang(AIRCRAFT[q.type], q.pose, placeOf(L, q.id)) > 0)).toBe(true); expect(L.aircraft.some(q => q.id === L.job!.begin)).toBe(true);
    const w = await world(L, L.plan); if (!L.job!.tugOut) expect(unfinished(L, w)).toBe(null); w.dispose();
  });
  test('the one that leaves first is held up by whoever stands in front of it, by name', async () => {
    const L = JOB_LEVELS.find(l => l.id === 'j-six')!, at = L.plan.map(p => ({ ...p })), w = await world(L, at), jet = w.aircraft[0]; expect(blocker(w, jet, L.zone)).toBe(null); w.dispose();
    at[0].z = -24; at[1].x = 90; at[2] = { x: at[0].x, z: -13.5, yaw: at[0].yaw }; const v = await world(L, at); expect(blocker(v, v.aircraft[0], L.zone)).toMatch(/Baron/); expect(unfinished(L, v)).toMatch(/Encore cannot leave first: the Baron/); v.dispose();
  });
  test('a beam stops a tall fin and lets a low tail through', () => {
    const L = JOB_LEVELS.find(l => l.id === 'j-low')!, b = obstaclePatch(L.obstacles!.find(o => o.name === 'low beam')!), under = (t: string) => { for (let z = -30; z < -14; z += 0.2) if (patchesHit(patchesAt(AIRCRAFT[t], { x: 1.5, z, yaw: -Math.PI / 2 }), [b])) return false; return true; }; expect(under('g58')).toBe(true); expect(under('c90')).toBe(false);
  });
  test('either diagonal is straight in Corner to Corner, and only there', () => {
    const q = Math.PI / 4; for (const yaw of [-q, -3 * q, q, 3 * q]) expect(offLine(yaw, -q, true)).toBeCloseTo(0); expect(offLine(-3 * q, -q)).toBeCloseTo(90); expect(offLine(q * 2, -q * 2)).toBeCloseTo(0); expect(offLine(0.1 - q, -q, true)).toBeCloseTo(5.73, 1);
    expect(JOB_LEVELS.filter(l => l.job!.diagonal).map(l => l.id)).toEqual(['j-diamond']);
  });
  test('every hangar has a door that can open all the way at the start, and it stands open when the tug begins inside', async () => {
    for (const L of JOB_LEVELS) { expect(!!L.door, L.id).toBe(L.job!.hall); if (!L.door) continue; const w = await world(L), a = w.aircraft.find(q => q.id === L.job!.begin)!, p = tugPoseFor(a.spec, TUGS[L.tug], a.pose, 0, 1); w.setTug(TUGS[L.tug], p); /* With the tug inside, the door is open already, and only the stack of panels has to stand clear. */ const d = w.addDoor(L.door, { open: L.job!.opened ? 1 : 0, run: 0 }); expect(d.inPath(1), L.id).toBe(null); if (L.job!.opened) expect(Math.min(...d.patches().flatMap(q => q.pts.map(v => Math.hypot(v.x - p.x, v.z - p.z)))), L.id).toBeGreaterThan(TUGS[L.tug].length / 2 + 0.5); expect(L.job!.opened, L.id).toBe(a.pose.z < L.door.z || L.id === 'j-corner'); w.dispose(); }
  });
  // The layouts and ways that ship, not new ones. ALL_JOBS=1 drives every job; do that before a merge.
  const some = ['j-under', 'j-corner', 'j-duck', 'j-diamond', 'j-low', 'j-beside'];
  test.each(process.env.ALL_JOBS ? JOBS.map(j => j.id) : some)('%s can be driven as it ships, with nothing touched and no pin broken', async id => {
    const J = JOBS.find(j => j.id === id)!, tail = AIRCRAFT[J.planes[0].type].taildragger, legs = (proofs as unknown as Record<string, { i: number; path: number[][] }[]>)[id].map(l => ({ i: l.i, path: l.path.map(([x, z, yaw, d, dir]) => ({ x, z, yaw, d, dir })) })), P = tail ? planJob(J)! : { start: PROOFS[id].start, legs };
    const D = await driveJob(J, P); expect(D.why).toBeUndefined(); expect(D.events).toEqual([]);
  }, 60000);
  test.each(Object.values(TUGS).map(t => [t.id, t] as const))('the quick hook-up of %s never breaks the pin of a light aircraft by itself', async (_, spec) => {
    for (const type of ['v35', 'ttx', 'g58']) for (const foot of [0, 0.7]) {
      const w = await TowWorld.create(), a = w.addAircraft('a', type, { x: 0, z: 0, yaw: -Math.PI / 2 }), p = tugPoseFor(AIRCRAFT[type], spec, a.pose, 0, 1); p.x -= Math.cos(p.yaw) * 0.25; p.z += Math.sin(p.yaw) * 0.25; w.setTug(spec, p);
      const go = (s: number) => { for (let i = 0; i < s * 60; i++) { w.tug.throttle = 0; w.tug.brake = foot; w.advance(1 / 60); } }; go(0.5); w.hook(); go(2.5); a.parkingBrake = false; a.body.rb.wakeUp(); go(3);
      expect(w.drainEvents().filter(e => e.type.startsWith('pin')), type).toEqual([]); expect(w.hooked, type).toBeTruthy(); w.dispose();
    }
  }, 60000);
});

test("Jacob's hangar: the Encore half a metre deeper than its plan still counts as in, until it would be in the wall or the door", () => {
  const L = STACKS.find(l => l.id === 'stack-jacob')!, i = L.aircraft.findIndex(a => a.type === 'c56e'), p = L.plan[i], out = (dz: number) => overhang(AIRCRAFT.c56e, { ...p, z: p.z + dz }, placeOf(L, 'c56e-0'));
  expect(out(0)).toBeLessThan(0); expect(overhang(AIRCRAFT.c56e, { ...p, z: p.z - 0.5 }, L.zone)).toBeGreaterThan(0); expect(out(-0.5)).toBeLessThanOrEqual(0); expect(out(-1)).toBeGreaterThan(0); expect(out(20)).toBeGreaterThan(0);
  const z = placeOf(L, 'c56e-0'), wall = L.obstacles!.find(o => /back/.test(o.name))!; expect(z.z - z.d / 2).toBeGreaterThan(wall.z + wall.d / 2); expect(z.z + z.d / 2).toBeCloseTo(L.zone.z + L.zone.d / 2);
});
