import { expect, test } from 'vitest';
import * as THREE from 'three';
import { tile } from '../src/render/tiles.ts';

/** Every triangle of a model and its pieces, as text. */
const triangles = (m: THREE.Mesh) => { const all: string[] = []; for (const q of [m, ...m.children] as THREE.Mesh[]) { const g = q.geometry, p = g.attributes.position, n = (g.index ?? p).count; for (let i = 0; i < n; i += 3) all.push([0, 1, 2].map(k => { const v = g.index?.getX(i + k) ?? i + k; return [p.getX(v), p.getY(v), p.getZ(v)].map(x => x.toFixed(3)).join(); }).join(' ')); } return all.sort(); };

for (const kind of ['indexed', 'plain']) test(`cutting a wide model into pieces loses no triangle and adds none (${kind})`, () => {
  const whole = new THREE.PlaneGeometry(300, 100, 60, 20).rotateX(-Math.PI / 2), g = kind === 'plain' ? whole.toNonIndexed() : whole, before = triangles(new THREE.Mesh(g.clone())), m = tile(new THREE.Mesh(g), 500, 3);
  expect(triangles(m)).toEqual(before); expect(m.children.length).toBeGreaterThan(3);
  for (const q of [m, ...m.children] as THREE.Mesh[]) { expect(q.geometry.index!.count / 3).toBeLessThanOrEqual(500); expect(q.geometry.boundingBox!.max.y).toBeCloseTo(3); expect(q.geometry.boundingSphere!.radius).toBeLessThan(80); }
});

test('the pieces follow the model they were cut from', () => {
  const m = tile(new THREE.Mesh(new THREE.PlaneGeometry(10, 10, 40, 40)), 500), other = new THREE.MeshBasicMaterial(); m.material = other; m.castShadow = true;
  for (const q of m.children as THREE.Mesh[]) { expect(q.material).toBe(other); expect(q.castShadow).toBe(true); }
});
