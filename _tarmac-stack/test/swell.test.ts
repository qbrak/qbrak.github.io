import { Group, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ground, keepIn } from '../src/render/billings.ts';
import { RUNWAYS } from '../src/render/runways.ts';
import { layAt, layBoth, Laid } from '../src/render/swell.ts';

describe('the job on real ground', () => {
  const hill = (x: number, z: number) => 1.5 + 0.009 * x - 0.004 * z, at = (m: ReturnType<typeof layAt>, x: number, z: number, y = 0) => new Vector3(x, y, z).applyMatrix4(m!);
  it('leaves flat ground alone', () => { expect(layAt(() => 0, { x: 5, z: 9 })).toBeNull(); expect(layBoth(() => 0, { x: 5, z: 9 }, { x: 15, z: 3 })).toBeNull(); });
  it('sets wheels down on a slope, above it or below', () => { for (const s of [1, -1]) { const h = (x: number, z: number) => s * hill(x, z), p = { x: 200, z: 300 }, m = layAt(h, p); for (const [i, j] of [[0, 0], [1.2, 0.7], [-1.2, -0.7]]) { const q = at(m, p.x + i, p.z + j); expect(q.y).toBeCloseTo(h(q.x, q.z), 6); } } });
  it('moves a tug and what it tows as one piece, each on its own ground', () => { const bumpy = (x: number, z: number) => hill(x, z) - 0.8 * Math.sin(x / 9), a = { x: 200, z: 300 }, b = { x: 212, z: 306 }, m = layBoth(bumpy, a, b); expect(at(m, a.x, a.z).y).toBeCloseTo(bumpy(a.x, a.z), 1); expect(at(m, b.x, b.z).y).toBeCloseTo(bumpy(b.x, b.z), 1); const p = at(m, 204, 302, 0.4), q = at(m, 206, 303, 0.4); expect(p.distanceTo(q)).toBeCloseTo(Math.hypot(2, 1), 6); });
  it('puts everything back after the picture', () => { const g = new Group(), o = new Object3D(); g.add(o); o.position.set(200, 0, 300); o.rotation.y = 1; const l = new Laid(), q = o.quaternion.clone(); l.put(o, layAt(hill, { x: 200, z: 300 })); expect(o.position.y).toBeGreaterThan(1); expect(l.some).toBe(true); l.back(); expect(o.position.toArray()).toEqual([200, 0, 300]); expect(o.quaternion.equals(q)).toBe(true); expect(l.some).toBe(false); });
  it('is needed: the main runway climbs well above the ramp, and one can get off there', () => { const r = RUNWAYS[0], on = (x: number) => r.a[1] + (x - r.a[0]) * (r.b[1] - r.a[1]) / (r.b[0] - r.a[0]); expect(ground(200, on(200))).toBeGreaterThan(1); expect(ground(-300, on(-300))).toBeLessThan(-1); for (const x of [-900, -100, 0, 200, 900]) expect(keepIn(x, on(x))).toEqual({ x, z: on(x) }); });
});
