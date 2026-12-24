import { describe, expect, it } from 'vitest';
import { AIRCRAFT, furthestOut, overhang } from '../src/engine/index.ts';

const zone = { x: 0, z: 0, w: 14, d: 13 }, spec = AIRCRAFT.v35, mid = spec.noseOverhang + spec.wheelbase - spec.length / 2;
/** Nose towards -z, centred, then moved by (x, z). */ const at = (x: number, z: number) => ({ x, z: z - mid * -1, yaw: Math.PI / 2 });
describe('which end is outside', () => {
  it('names the end and agrees with overhang', () => {
    for (const [x, z, part] of [[0, 4, 'tail'], [0, -4, 'nose'], [4, 0, 'right wing'], [-4, 0, 'left wing']] as const) {
      const p = at(x, z), o = furthestOut(spec, p, zone); expect(o.out).toBeCloseTo(overhang(spec, p, zone), 9); expect(o.out).toBeGreaterThan(0); expect(o.part).toBe(part);
    }
  });
  it('is not positive when all of it is inside', () => { expect(furthestOut(spec, at(0, 0), zone).out).toBeLessThanOrEqual(0); });
  it('covers every aircraft', () => { for (const s of Object.values(AIRCRAFT)) expect(['nose', 'tail', 'left wing', 'right wing']).toContain(furthestOut(s, { x: 50, z: 0, yaw: 0 }, zone).part); });
});
