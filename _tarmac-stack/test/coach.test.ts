import { describe, expect, test } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, overhang, predictPath, rad, styledTug, tugPoseFor, type RigState } from '../src/engine/index.ts';
import { LEVELS, SHIFT, STACKS } from '../src/game/levels.ts';
import { Pilot } from '../src/training/pilot.ts';
import { School } from '../src/training/school.ts';
import { Coach, LESSONS, Lessons, say } from '../src/game/coach.ts';

const pushes = [...SHIFT, ...LEVELS.filter(l => ['slot', 'laststand'].includes(l.id))].filter(l => Coach.off(l.aircraft[0].pose, l.plan[0]).front > 0 && !/at8t/.test(l.id));
describe('wheel hint', () => {
  test('covers every shift job that is a push', () => { expect(pushes.length).toBe(12); });
  test.each(pushes.map(l => [l.id, l] as const))('%s: a driver who follows it late still parks inside the box', async (_, L) => {
    const a = L.aircraft[0], s = AIRCRAFT[a.type], w = await TowWorld.create(), spec = styledTug(TUGS[L.tug], 'burgundy'); w.setTug(spec, tugPoseFor(s, spec, a.pose, 0, 1)); w.addAircraft('p', a.type, a.pose); for (let i = 0; i < 60; i++) w.step(); w.hook();
    const bar = w.bars.get('p')!; let q: RigState = { aircraft: a.pose, steer: 0, tugYaw: w.tug.body.yaw }, act = 0, top = 0; const asked: number[] = [];
    // The wheel turns no faster than a hand does, and follows the hint half a metre late.
    for (let m = 0; m < 130 && Coach.off(q.aircraft, L.plan[0]).front > 0.05; m += 0.1) {
      asked.push(Coach.wheel(bar, predictPath(bar, rad(spec.maxSteer) * act, 1, 0.3, 0.1, true, q).at(-1)!, L.plan[0])); const ask = asked[Math.max(0, asked.length - 6)];
      act += Math.max(-0.3, Math.min(0.3, ask - act)); q = predictPath(bar, rad(spec.maxSteer) * act, 1, 0.1, 0.1, true, q).at(-1)!; top = Math.max(top, Math.abs(q.steer));
    }
    expect(top).toBeLessThan(bar.limit.max); expect(overhang(s, q.aircraft, L.zone)).toBeLessThanOrEqual(0); expect(Math.abs(Coach.off(q.aircraft, L.plan[0]).turn)).toBeLessThan(rad(8)); w.dispose();
  });
  test.each(STACKS.flatMap(L => L.aircraft.map((a, i) => [L.id, a.type, L, i] as const).filter(q => Coach.off(L.aircraft[q[3]].pose, L.plan[q[3]]).front > 0)))('%s, %s: it leads to the place in the plan without a swing', async (_, type, L, i) => {
    const a = L.aircraft[i], s = AIRCRAFT[type], w = await TowWorld.create(), spec = styledTug(TUGS[L.tug], 'burgundy'), to = L.plan[i]; w.setTug(spec, tugPoseFor(s, spec, a.pose, 0, 1)); w.addAircraft('p', type, a.pose); for (let k = 0; k < 60; k++) w.step(); w.hook();
    const bar = w.bars.get('p')!; let q: RigState = { aircraft: a.pose, steer: 0, tugYaw: w.tug.body.yaw }, act = 0, top = 0, wave = 0; const asked: number[] = [];
    for (let m = 0; m < 200 && Coach.off(q.aircraft, to).front > 0.05; m += 0.1) {
      asked.push(Coach.wheel(bar, predictPath(bar, rad(spec.maxSteer) * act, 1, 0.3, 0.1, true, q).at(-1)!, to)); const ask = asked[Math.max(0, asked.length - 4)];
      act += Math.max(-0.3, Math.min(0.3, ask - act)); q = predictPath(bar, rad(spec.maxSteer) * act, 1, 0.1, 0.1, true, q).at(-1)!; top = Math.max(top, Math.abs(q.steer)); const o = Coach.off(q.aircraft, to); if (o.front < 12) wave = Math.max(wave, Math.abs(o.turn));
    }
    const e = Coach.off(q.aircraft, to); expect(e.front).toBeLessThan(0.06); expect(top).toBeLessThan(bar.limit.max); expect(Math.abs(e.left)).toBeLessThan(0.3); expect(wave).toBeLessThan(rad(6)); w.dispose();
  });
  test.each([...SHIFT, ...STACKS].flatMap(L => L.aircraft.flatMap((a, i) => a.type === 'q400' ? [[L.id, L, i] as const] : [])))('%s: the words that lead a long pull bring the Q400 in straight, with floor ahead for the tug', async (_, L, i) => {
    const a = L.aircraft[i], s = AIRCRAFT.q400, w = await TowWorld.create(), spec = styledTug(TUGS[L.tug], 'burgundy'), to = L.plan[i]; L.obstacles!.forEach(o => w.addObstacle(o)); w.setTug(spec, tugPoseFor(s, spec, a.pose, 0, 1)); const q = w.addAircraft('p', 'q400', a.pose); q.parkingBrake = false; for (let k = 0; k < 60; k++) w.step(); w.hook();
    const p = new Pilot(w); let told = 0, near = Infinity; for (let t = 0; t < 240 * 150; t++) { if (t % 24 === 0) { const v = p.advise(to); /* The words change only when it matters, and the driver keeps to them. */ if (Math.abs(v.wheel - told) > 0.12) told = v.wheel; if (v.left < 0.2) break; p.speed(-Math.min(0.9, 0.15 + v.left * 0.3)); near = Math.min(near, w.clearance(q, 3)?.distance ?? 3); } w.tug.steer += Math.max(-0.006, Math.min(0.006, told - w.tug.steer)); w.step(); }
    const e = Coach.off(q.pose, to); expect(Math.abs(e.front)).toBeLessThan(0.4); expect(overhang(s, q.pose, L.zone)).toBeLessThanOrEqual(0); expect(Math.abs(e.turn)).toBeLessThan(rad(8)); expect(near).toBeGreaterThan(1.5); expect(w.tug.body.pos.z - spec.length / 2 - (L.zone.z - L.zone.d / 2)).toBeGreaterThan(4); w.dispose();
  });
  // The first thing anybody does in the game. Three test players did what it said and ended beside the box.
  test.each(['words', 'frame'].flatMap(by => [0.3, 0.9].flatMap(late => [0.5, 1.3, 2.4].map(v => [by, late, v] as const))))('first tow: a driver who follows the %s %f s late at %f m/s ends well inside the box', async (by, late, v) => {
    const L = SHIFT.find(l => l.id === 'shift-g36')!, a = L.aircraft[0], s = AIRCRAFT[a.type], w = await TowWorld.create(), spec = styledTug(TUGS[L.tug], 'burgundy'); w.setTug(spec, tugPoseFor(s, spec, a.pose, 0, 1)); const q = w.addAircraft('p', a.type, a.pose); q.parkingBrake = false; for (let k = 0; k < 60; k++) w.step(); w.hook();
    const school = new School({ world: w, level: L } as never), p = new Pilot(w), heard: number[] = []; let swing = 0, nose = 0;
    for (let t = 0; t < 240 * 200; t++) {
      if (t % 24 === 0) { const say = school.lead(q, L.plan[0]), at = /straight/.test(say) ? 0 : (/little/.test(say) ? 0.35 : /hard/.test(say) ? 0.95 : 0.68); heard.push(by === 'frame' ? school.aim!.wheel : at ? (at - 0.06) ** 1.9 * (/left/.test(say) ? 1 : -1) : 0); const left = p.advise(L.plan[0]).left; if (left < 0.2) break; p.speed(-Math.min(v, 0.15 + left * 0.8)); }
      const ask = heard[Math.max(0, heard.length - 1 - Math.round(late * 10))]; w.tug.steer += Math.max(-0.006, Math.min(0.006, ask - w.tug.steer)); w.step(); swing = Math.max(swing, Math.abs(Coach.off(q.pose, L.plan[0]).turn)); nose = Math.max(nose, Math.abs(q.steer));
    }
    expect(overhang(s, q.pose, L.zone)).toBeLessThan(-0.8); expect(swing).toBeLessThan(rad(12)); /* The panel says "almost at its limit" at 80% of it, and takes the hint away. */ expect(nose).toBeLessThan(rad(s.maxTowAngle) * 0.6); w.dispose();
  }, 30000);
  test('sent back to straighten out, the driver hears "push" until they have tried', async () => {
    const L = pushes.find(l => l.id === 'shift-c90')!, a = L.aircraft[0], s = AIRCRAFT[a.type], w = await TowWorld.create(), spec = styledTug(TUGS[L.tug], 'burgundy'), to = L.plan[0], c = Math.cos(to.yaw), n = -Math.sin(to.yaw), at = { x: to.x + 5 * c - 4 * n, z: to.z + 5 * n + 4 * c, yaw: to.yaw }; w.setTug(spec, tugPoseFor(s, spec, at, 0, 1)); const q = w.addAircraft('p', a.type, at); q.parkingBrake = false; for (let k = 0; k < 60; k++) w.step(); w.hook();
    const coach = new Coach(), bar = w.hooked!, said: boolean[] = []; for (let t = 0; t < 240 * 60; t++) { w.tug.throttle = -0.4; w.tug.speedLimit = 0.8; w.tug.steer = 0; w.step(); if (t % 38 === 0) { const r = coach.advise(bar, to, 1, 0.16); if (r && r.pull !== said.at(-1)) said.push(r.pull); } }
    expect(said).toEqual([false, true, false]); w.dispose();
  });
  test('words', () => { expect([0.01, 0.1, -0.5, 1].map(say)).toEqual(['Wheel straight', 'Wheel a little left', 'Wheel right', 'Wheel hard left']); });
});

describe('when the hint is on', () => {
  const box = (v: Record<string, string> = {}) => ({ v, getItem: (k: string) => v[k] ?? null, setItem: (k: string, x: string) => { v[k] = x; } });
  test('for the first pushes, over several visits, and then off', () => {
    const b = box(); for (let i = 0; i < LESSONS; i++) { const q = new Lessons(() => b); expect(q.on).toBe(true); q.parked(); expect(q.on).toBe(i < LESSONS - 1); }
    const later = new Lessons(() => b); expect([later.on, later.over]).toEqual([false, true]);
  });
  test('the driver has the last word', () => {
    const b = box({ 'tarmac-coach-pushes': '3' }), q = new Lessons(() => b); q.choose(true); for (let i = 0; i < 5; i++) q.parked(); expect([q.on, new Lessons(() => b).on]).toEqual([true, true]);
    q.choose(false); expect([q.on, q.over, new Lessons(() => b).on]).toEqual([false, false, false]);
  });
  test('without storage it still counts', () => { const q = new Lessons(() => { throw new Error('refused'); }); expect(q.on).toBe(true); for (let i = 0; i < LESSONS; i++) q.parked(); expect(q.on).toBe(false); });
});
