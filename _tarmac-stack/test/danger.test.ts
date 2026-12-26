import { describe, expect, it } from 'vitest';
import { AIRCRAFT, toWorld } from '../src/engine/index.ts';
import { Caution, dangers, INTAKE, keepOff, nearest, running } from '../src/walk/danger.ts';
import { free, GIRTH, hits, stride, survey } from '../src/walk/place.ts';
import { keepIn } from '../src/render/billings.ts';
import { PARKED, specOf } from '../src/render/parked-planes.ts';
import { caller, DANGER } from '../src/game/people/danger.ts';

const keepsIn = (p: { x: number; z: number }) => { const q = keepIn(p.x, p.z); return q.x === p.x && q.z === p.z; };
const home = { x: 0, z: 0, yaw: 0 };
describe('running engines', () => {
  it('a propeller is dangerous in its circle, and not behind the wing or past the tips', () => {
    const s = AIRCRAFT.b350, d = dangers(s)[1]; expect(dangers(s).length).toBe(2); expect(nearest(s, home, { x: d.x, z: d.z })!).toEqual({ kind: 'propeller', gap: 0 }); expect(nearest(s, home, { x: d.x + 2, z: d.z })!.gap).toBeCloseTo(2 - 0.12 - GIRTH); expect(nearest(s, home, { x: d.x, z: d.z + 3 })!.gap).toBeGreaterThan(1); expect(nearest(s, home, { x: -4, z: 5 })!.gap).toBeGreaterThan(5);
  });
  it('a 737 breathes in ahead of its engines, within the distance Boeing gives', () => {
    const s = AIRCRAFT.b738, d = dangers(s)[0]; expect(dangers(s).map(q => q.kind)).toEqual(['intake', 'intake']); expect(nearest(s, home, { x: d.x + INTAKE.r - 0.1, z: d.z })!.gap).toBe(0); expect(nearest(s, home, { x: d.x + INTAKE.r + 1, z: d.z })!.gap).toBeCloseTo(1); expect(nearest(s, home, { x: d.x - 3, z: d.z - 1.6 })!.gap).toBeGreaterThan(1);
  });
  it('engines on the tail are out of reach', () => { for (const t of ['c560', 'c750', 'c56e', 'glex', 'f900']) expect(dangers(AIRCRAFT[t]), t).toEqual([]); });
  it('turns with the airplane', () => { const s = AIRCRAFT.b738, pose = { x: 40, z: -7, yaw: 2.1 }, d = dangers(s)[1]; expect(nearest(s, pose, toWorld({ x: d.x + 1, z: d.z }, pose))!.gap).toBe(0); expect(hits(toWorld({ x: d.x + 1, z: d.z }, pose), keepOff(s, pose), 0)).toBe(true); });
  it('one propeller airplane and one jet wait with their engines running, and one can walk into both', () => {
    const on = running(PARKED); expect(on.map(p => p.type)).toEqual(['b350', 'b738']); const all = survey([], null, home, PARKED);
    for (const p of on) { expect(p.covers || p.ropes || p.cloth || p.cones, p.type).toBeFalsy(); for (const d of dangers(specOf(p.type))) { const from = toWorld({ x: d.x + 14, z: d.z }, p), to = toWorld({ x: d.x + (d.kind === 'intake' ? 1.5 : 0), z: d.z }, p); expect(free(from, all), 'room to start').toBe(true); expect(keepsIn(to)).toBe(true); expect(nearest(specOf(p.type), p, stride(from, to, all))!.gap, p.type).toBe(0); } }
  });
  it('nothing runs that a job has cleared away', () => { expect(running(PARKED.filter(p => !p.runs))).toEqual([]); });
});
describe('the calls before it', () => {
  const walk = (v: number) => { const c = new Caution(), out: [number, number][] = []; for (let gap = 20; gap > 0; gap -= v / 60) { const q = c.step(1 / 60, gap); if (q) out.push([q, gap / v]); } return out; };
  it.each([1, 3.3, 5.4, 7.5])('come twice at %s m/s, the first with time to stop', v => { const q = walk(v); expect(q.map(x => x[0])).toEqual([1, 2]); expect(q[0][1]).toBeGreaterThan(1.8); expect(q[1][1]).toBeGreaterThan(0.6); });
  it('come again only after going well away', () => { const c = new Caution(); expect(c.step(0, 4)).toBe(1); expect(c.step(0, 8)).toBe(0); expect(c.step(0, 4)).toBe(0); c.step(0, 20); expect(c.step(0, 4.9)).toBe(1); });
  it('come from whoever is near, or from Lou', () => { expect(caller('propeller', false, ['walt', 'roz']).who).toBe('roz'); expect(caller('intake', true, []).who).toBe('lou'); for (const k of Object.values(DANGER)) for (const l of k) expect(l[0].who).toBe('lou'); });
});
