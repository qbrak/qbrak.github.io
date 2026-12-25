import { describe, expect, it } from 'vitest';
import { AIRCRAFT } from '../src/engine/index.ts';
import { fillersOf, gradeFor } from '../src/fuel/fillers.ts';
import { JOBS } from '../src/fuel/jobs.ts';
import { Field, apart, blocksOf, boxAt, lengthOf, roll, wayOut } from '../src/truck/nav.ts';
import { KEEP_OFF, gradeOf, planJob } from '../src/fuel/plan.ts';
import { Pump, judge, type Tank } from '../src/fuel/pump.ts';
import { TRUCKS } from '../src/fuel/trucks.ts';

const at = (x: number, z: number, yaw = 0) => ({ x, z, yaw });
describe('fuel: caps and grades', () => {
  it('gives pistons avgas and turbines Jet A', () => { expect(['v35', 'ttx', 'g58'].map(gradeFor)).toEqual(['100LL', '100LL', '100LL']); expect(['c90', 'b350', 'pc12', 'c208', 'p180'].map(gradeFor)).toEqual(Array(5).fill('JET A')); });
  it('puts one cap on each wing, mirrored, and a single one on the Avanti', () => { const [l, r] = fillersOf(AIRCRAFT.g58); expect(l.at.z).toBeCloseTo(-r.at.z); expect(l.at.y).toBeCloseTo(r.at.y); expect(l.roll).toBeCloseTo(-r.roll); expect(fillersOf(AIRCRAFT.p180).map(f => f.key)).toEqual(['T']); });
  it('asks for no more than fits', () => { for (const j of JOBS) for (const o of j.orders) for (const f of fillersOf(AIRCRAFT[j.planes.find(q => q.id === o.plane)!.type])) { const w = o.want[f.key]; expect(o.has[f.key]).toBeLessThan(f.cap); if (w !== 'top') expect(o.has[f.key] + w).toBeLessThanOrEqual(f.cap); } });
});
describe('fuel: hose and truck', () => {
  it('measures the ground between outlines', () => { expect(apart(boxAt(at(0, 0), 2, 2), boxAt(at(5, 0), 2, 2))).toBeCloseTo(3); expect(apart(boxAt(at(0, 0), 2, 2), boxAt(at(1, 0), 2, 2))).toBe(0); });
  it('takes the hose round a wall, not through it', () => { const wall = blocksOf([], [{ name: 'w', x: 0, z: 0, w: 0.4, d: 8, h: 3 }]), p = new Field({ x: -3, z: 0 }, wall, 12).path({ x: 3, z: 0 })!; expect(lengthOf(p)).toBeGreaterThan(9.5); expect(lengthOf(p)).toBeLessThan(12); });
  it('turns left for a positive wheel angle', () => { let p = at(0, 0); for (let i = 0; i < 10; i++) p = roll(TRUCKS['100LL'], p, 0.4, 0.5); expect(p.yaw).toBeGreaterThan(0.3); expect(p.z).toBeLessThan(-0.5); });
  it('knows when it is boxed in', () => { const w = (x: number, z: number, a: number, b: number) => ({ name: 'w', x, z, w: a, d: b, h: 3 }); expect(wayOut(TRUCKS['JET A'], at(0, 0), blocksOf([], [w(8, 0, 1, 40)]))).toBeNull(); expect(wayOut(TRUCKS['JET A'], at(0, 0), [])).not.toBeNull(); });
});
describe('fuel: the nozzle', () => {
  const tank = (): Tank => ({ cap: 40, start: 10, gal: 10, spilt: 0 });
  it('runs on a little after the trigger is let go', () => { const p = new Pump(tank(), 20); for (let i = 0; i < 120; i++) p.step(1 / 60, 1); const v = p.added; for (let i = 0; i < 120; i++) p.step(1 / 60, 0); expect(p.added).toBeGreaterThan(v + 0.2); expect(p.added).toBeLessThan(v + 2); expect(p.flow).toBe(0); });
  it('puts what does not fit on the wing', () => { const p = new Pump(tank(), 20); for (let i = 0; i < 900; i++) p.step(1 / 60, 1); expect(p.tank.gal).toBeLessThanOrEqual(40); expect(p.tank.spilt).toBeGreaterThan(5); expect(judge('Left wing', p.tank, 'top').spilt).toBeGreaterThan(5); });
});
describe('fuel: every job can be done in one clean pass', () => {
  for (const j of JOBS) for (const [i, o] of j.orders.entries()) it(`${j.id}, slip ${i + 1}`, () => {
    const r = planJob(j, i)!, g = gradeOf(j.planes.find(q => q.id === o.plane)!); expect(r).not.toBeNull(); expect(r.gap).toBeGreaterThanOrEqual(KEEP_OFF); expect(r.squeeze).toBeGreaterThan(1); for (const v of Object.values(r.hose)) expect(v).toBeLessThanOrEqual(TRUCKS[g].hose);
  }, 90000);
});
