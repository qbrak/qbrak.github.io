import { describe, expect, it } from 'vitest';
import { AIRCRAFT, SLOPED, TowWorld, along, pullOf, tugFor, tugPoseFor } from '../src/engine/index.ts';

const STEPS = 240, W = 0, E = Math.PI, N = -Math.PI / 2;
/** One aircraft on a slope with its brakes on, and its tug hooked up in front of it or far away. */
async function stand(type: string, yaw: number, site = 'ramp', tug = false) {
  const w = await TowWorld.create(), p = { x: 0, z: 60, yaw }, t = tugFor(AIRCRAFT[type]); w.slope = pullOf(site); w.setTug(t.id, tug ? tugPoseFor(AIRCRAFT[type], t, p, 0, 1) : { x: 0, z: 3000, yaw: 0 }); const a = w.addAircraft('a', type, p);
  const run = (s: number) => { const { x, z } = a.body.pos; for (let i = 0; i < s * STEPS; i++) w.step(); return Math.hypot(a.body.pos.x - x, a.body.pos.z - z); }; run(1); return { w, a, run };
}

describe.skipIf(!SLOPED)('the slope of the ramp', () => {
  it('leaves an aircraft where it is with its brakes or chocks on, and lets it go without', async () => {
    for (const type of ['v35', 'q400', 'b77w']) {
      const { w, a, run } = await stand(type, E); expect(run(20), type).toBeLessThan(0.005); a.parkingBrake = false; expect(run(8), type).toBeGreaterThan(1); expect(a.body.vel.x, 'downhill is east').toBeLessThan(0);
      a.parkingBrake = true; run(4); expect(run(10), `${type}, caught`).toBeLessThan(0.005); w.dispose();
    }
  });
  it('rolls a Q400 as fast as the one that got away on just under 1 degree in the AAIB report: 70 m in about 65 s, 5 kt', async () => {
    const { w, a, run } = await stand('q400', E), k = Math.tan(0.95 * Math.PI / 180) / 0.022, f = w.slope!; w.slope = (x, z) => { const p = f(x, z); return { x: p.x * k, z: p.z * k }; };
    a.parkingBrake = false; const from = a.body.pos.x; let t = 0; while (from - a.body.pos.x < 70 && t < 120) { run(1); t++; } expect(t).toBeGreaterThan(45); expect(t).toBeLessThan(85); expect(a.speed / 0.5144).toBeGreaterThan(3.7); expect(a.speed / 0.5144).toBeLessThan(6.5); w.dispose();
  });
  it('holds an aircraft that stands across it, and one in front of the first big hangar, where it is gentle', async () => {
    for (const [yaw, site] of [[N, 'ramp'], [N, 'east1']] as const) { const { w, a, run } = await stand('pc12', yaw, site); a.parkingBrake = false; expect(run(20), site).toBeLessThan(0.02); w.dispose(); }
    const { w, a, run } = await stand('pc12', N, 'east2'); a.parkingBrake = false; expect(run(20)).toBeGreaterThan(1); w.dispose();
  });
  it('lets a standing tug hold its aircraft, and makes stopping take longer downhill', async () => {
    for (const type of ['v35', 'q400', 'b77w']) {
      const stop: number[] = []; for (const yaw of [E, W]) { const { w, a, run } = await stand(type, yaw, 'ramp', true); expect(w.hook()).toBe(true); a.parkingBrake = false; expect(run(20), type).toBeLessThan(0.05); w.tug.throttle = -1; run(10); w.tug.throttle = 0; stop.push(run(15)); w.dispose(); }
      expect(stop[0], type).toBeGreaterThan(stop[1] * 1.2);
    }
  }, 120000);
  it('keeps a hangar floor level, and slopes the ground outside gradually', () => {
    const f = pullOf('east2', 0); expect(Math.abs(along(f(0, -5), N))).toBe(0); let was = 0; for (let z = 0; z <= 12; z++) { const s = Math.abs(along(f(0, z), N)); expect(s).toBeGreaterThanOrEqual(was); was = s; } expect(was).toBeCloseTo(0.016, 3);
  });
});
