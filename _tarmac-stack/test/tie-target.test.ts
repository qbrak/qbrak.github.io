import { expect, test } from 'vitest';
import { light, AIRCRAFT, TUGS, TowWorld, predictPath, rad, tugPoseFor } from '../src/engine/index.ts';
import { LEVELS, SHIFT } from '../src/game/levels.ts';
import { SNOWS } from '../src/snow/jobs.ts';
import { ORDERED, inOrder } from '../src/game/one-order.ts';
import { JOB_LEVELS } from '../src/game/jobs/levels.ts';
import { STACKS } from '../src/game/levels.ts';
import { NEAR, tiesOf } from '../src/game/tie-spots.ts';
import { Coach } from '../src/game/coach.ts';
import { Pilot } from '../src/training/pilot.ts';

const all = [...JOB_LEVELS, ...SHIFT, ...STACKS, ...LEVELS, ...SNOWS], strict = all.filter(l => l.zone.ties);
test('the first job has a box, and the small planes after it have the tie-downs', () => {
  expect(ORDERED.slice(0, 3)).toEqual(['shift-g36', 'snow-first', 'shift-g36-tie']); expect(all.find(l => l.id === 'shift-g36')!.zone.ties).toBeUndefined(); expect(strict.map(l => l.id).sort()).toEqual(['pistons', 'shift-g36-tie', 'shift-g58', 'slot', 'snow-first']);
  expect(strict.every(l => l.aircraft.every(a => light(AIRCRAFT[a.type])))).toBe(true);
});
test.each(strict.map(l => [l.id, l] as const))('%s: its plan counts, and off to one side, too far or crooked does not', (_, l) => l.plan.forEach((p, i) => {
  const at = (x: number, z: number, deg: number) => tiesOf(l, l.aircraft[i].type, { x: p.x + x, z: p.z + z, yaw: rad(deg) })!; expect(at(0, 0, 0).ok).toBe(true); expect(at(0.3, 0.3, 2).ok).toBe(true); for (const d of [-1, 1]) { expect(at(0, d * (NEAR + 0.1), 0).ok).toBe(false); expect(at(d * (NEAR + 0.1), 0, 0).worst).toBe('ahead'); expect(at(0, 0, d * 6).worst).toBe('turn'); } expect(at(0, 0, 180).ok).toBe(false); expect(at(-3, 0, 0).ahead).toBeCloseTo(3);
}));
test('jobs done before the extra one keep their marks, and it is simply the next to do', () => { const done: Record<string, number> = { 'shift-g36': 3, 'snow-first': 1, 'shift-at8t': 2, 'shift-c90': 1, /* A job that is gone. */ heavy: 1 }, list = inOrder(all); expect(list.filter(l => done[l.id]).length).toBe(4); expect(list.find(l => !done[l.id])!.id).toBe('shift-g36-tie'); expect(list.some(l => l.id === 'heavy')).toBe(false); expect(ORDERED[ORDERED.indexOf('shift-at8t') + 1]).toBe('shift-c90'); });
/** A crooked Bonanza is pulled out and pushed back in, out with the words of the instructor and in with the wheel hint. */
test('a crooked plane can be put right: out eight metres, then back', async () => {
  const l = SHIFT.find(q => q.id === 'shift-g36-tie')!, to = l.plan[0], w = await TowWorld.create(), s = AIRCRAFT.v35, t = TUGS[l.tug], from = { x: to.x, z: to.z + 0.5, yaw: rad(9) }; w.setTug(t, tugPoseFor(s, t, from, 0, 1)); const a = w.addAircraft('p', 'v35', from); for (let i = 0; i < 60; i++) w.step(); expect(w.hook()).toBeTruthy(); a.parkingBrake = false; expect(tiesOf(l, 'v35', a.pose)!.ok).toBe(false);
  const run = (goal: { x: number; z: number; yaw: number }, dir: 1 | -1) => { for (let n = 0, wheel = 0; n < 120 * 90; n++) { const left = dir * Coach.off(a.pose, goal).front; if (left < 0.05) break; if (n % 30 === 0) wheel = dir < 0 ? new Pilot(w).advise(goal).wheel : Coach.wheel(w.hooked!, predictPath(w.hooked!, w.tug.steerAngle, 1, 0.3, 0.1, true).at(-1)!, goal); w.tug.steer += Math.max(-0.02, Math.min(0.02, wheel - w.tug.steer)); w.tug.throttle = Math.abs(w.tug.forwardSpeed) < Math.min(0.6, 0.15 + left * 0.2) ? 0.4 * dir : 0; w.step(); } w.tug.throttle = 0; w.tug.brake = 1; for (let k = 0; k < 360; k++) w.step(); w.tug.brake = 0; };
  run({ ...to, x: to.x + 8 }, -1); run(to, 1); const end = tiesOf(l, 'v35', a.pose)!; expect(end, JSON.stringify(end)).toMatchObject({ ok: true }); w.dispose();
});
