import { describe, expect, it } from 'vitest';
import { pastEaves } from '../src/render/eaves.ts';

const o = { x: 0, z: -25 }, front = -37.6, tug = { x: 8, y: 0, z: -31.9 };
describe('the camera behind the tug and the jet center', () => {
  it('comes out of the building when the tug stands close to it', () => { const cam = { x: 8, y: 9.3, z: -42.6 }; expect(cam.z + pastEaves(cam, tug, o)).toBeGreaterThan(front); });
  it('leaves an open view alone', () => {
    expect(pastEaves({ x: 8, y: 9.3, z: -20 }, tug, o)).toBe(0); // on the ramp
    expect(pastEaves({ x: 40, y: 9.3, z: -42.6 }, { ...tug, x: 40 }, o)).toBe(0); // beside the building
    expect(pastEaves({ x: 8, y: 60, z: -42.6 }, tug, o)).toBe(0); // high above the roof
  });
  it('never jumps while the camera moves', () => {
    for (const x of [-37, -20, 8, 16, 18]) for (const y of [6, 9, 14, 22, 30]) { let was = 0; for (let z = -30; z > -75; z -= 0.02) { const q = pastEaves({ x, y, z }, { ...tug, x }, o); expect(Math.abs(q - was)).toBeLessThan(0.15); was = q; } }
  });
});
