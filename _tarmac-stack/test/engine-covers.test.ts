import { expect, test } from 'vitest';
import * as THREE from 'three';
import { nacelle, nacelleTwo } from '../src/render/plane/engines.ts';
import { paint } from '../src/render/plane/parts.ts';
import { LOOKS } from '../src/render/plane/types/index.ts';

const area = (o: THREE.Object3D) => { let sum = 0; o.traverse(q => { const g = (q as THREE.Mesh).geometry; if (!g) return; const p = g.attributes.position, i = g.index!, at = (k: number) => new THREE.Vector3().fromBufferAttribute(p, i.getX(k)); for (let k = 0; k < i.count; k += 3) { const a = at(k); sum += at(k + 1).sub(a).cross(at(k + 2).sub(a)).length() / 2; } }); return sum; };
test('an engine cover in two colors is one skin, so that neither color can show through the other', () => {
  const two = Object.entries(LOOKS).filter(([, l]) => l.nacelle && l.nacelleTop); expect(two.length).toBeGreaterThan(0);
  for (const [id, l] of two) {
    const q = nacelleTwo(l.nacelle!, l.nacelleTop!, paint(l.base)), whole = area(nacelle(l.nacelle!, paint(l.base))); expect(area(q) / whole, id).toBeGreaterThan(0.98); expect(area(q) / whole, id).toBeLessThan(1.03);
    q.traverse(o => { const g = (o as THREE.Mesh).geometry; if (g) for (const k of ['position', 'normal']) expect([...g.attributes[k].array].every(Number.isFinite), id).toBe(true); });
  }
});
