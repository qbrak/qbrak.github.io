import { expect, test } from 'vitest';
import * as THREE from 'three';
import { fuse, weld } from '../src/render/lean.ts';

const corners = (g: THREE.BufferGeometry) => { const p = g.attributes.position, n = g.attributes.normal, o: string[] = []; for (let i = 0; i < (g.index?.count ?? p.count); i++) { const v = g.index ? g.index.getX(i) : i; o.push([p.getX(v), p.getY(v), p.getZ(v), n.getX(v), n.getY(v), n.getZ(v)].map(x => x.toFixed(5)).join()); } return o; };
test('welding keeps every triangle and drops the repeated corners', () => {
  const g = new THREE.SphereGeometry(1, 24, 16).toNonIndexed(), before = corners(g), n = g.attributes.position.count; expect(weld(g)).toBe(true);
  expect(corners(g)).toEqual(before); expect(g.attributes.position.count).toBeLessThan(n / 4); expect(weld(g)).toBe(false);
});
test('fusing leaves the named parts and one mesh for each material, in place', () => {
  const g = new THREE.Group(), a = new THREE.MeshBasicMaterial(), b = new THREE.MeshBasicMaterial(), add = (m: THREE.Material, x: number) => { const q = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); q.position.x = x; g.add(q); return q; };
  add(a, 0); add(a, 4); add(b, 1); const keep = add(a, 9); fuse(g, [keep]); expect(g.children.length).toBe(3); expect(g.children).toContain(keep);
  const box = new THREE.Box3().setFromObject(g.children.find(o => o !== keep && (o as THREE.Mesh).material === a)!); expect(box.min.x).toBeCloseTo(-0.5); expect(box.max.x).toBeCloseTo(4.5);
});
