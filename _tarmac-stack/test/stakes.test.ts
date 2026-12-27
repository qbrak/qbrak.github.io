import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SNOWS } from '../src/snow/jobs.ts';
import { layout, Stakes, type Stake } from '../src/snow/stakes.ts';

type Box = { x: number; z: number; w: number; d: number };
const inside = (p: Stake, b: Box, more = 0) => Math.abs(p.x - b.x) < b.w / 2 + more && Math.abs(p.z - b.z) < b.d / 2 + more;

describe('stakes of a snow job', () => {
  it('stand all round the ground to clear, and the green ones never in it', () => {
    for (const l of SNOWS) {
      const J = l.snow!, o = layout(J.clear, J.pile); for (const b of J.clear) for (const x of [-1, 1]) for (const z of [-1, 1]) expect(o.orange.some(p => Math.hypot(p.x - b.x - x * b.w / 2, p.z - b.z - z * b.d / 2) < 0.01), l.id).toBe(true);
      expect(o.green.length, l.id).toBeGreaterThan(6); expect(o.green.some(p => J.clear.some(b => inside(p, b, 1))), l.id).toBe(false);
    }
  });
  it('leave room for what is parked', () => { const b = { x: 0, z: 0, w: 12, d: 12 }, all = layout([b], []).orange, some = layout([b], [], [{ x: 6, z: 6 }]).orange; expect(all.length - some.length).toBe(1); });
  it('bend under the plow, come up again, and always show above the snow', () => {
    const s = new Stakes({ orange: [{ x: 0, z: 0 }], green: [] }), m = new THREE.Matrix4(), top = () => { (s.root.children[0] as THREE.InstancedMesh).getMatrixAt(0, m); return new THREE.Vector3(0, 1.8, 0).applyMatrix4(m); }, run = (by: Parameters<Stakes['update']>[1], snow = 0) => { for (let i = 0; i < 60; i++) s.update(1 / 30, by, () => snow); }, over = { at: { x: 0, z: 0, yaw: 0 }, ahead: 3, astern: 3, half: 2, speed: 2 };
    run(null); expect(top().y).toBeCloseTo(1.8); run(over); expect(top().y).toBeLessThan(0.3); expect(top().x).toBeGreaterThan(1.5); run(null); expect(top().y).toBeCloseTo(1.8); run(null, 1.9); expect(top().y).toBeGreaterThan(2.9);
  });
});
