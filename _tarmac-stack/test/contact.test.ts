import { expect, it } from 'vitest'; import * as THREE from 'three';
import { Contact, PRESS, tyreWidth } from '../src/render/contact.ts'; import { wheel } from '../src/render/plane/gear.ts';
const shape = (c: Contact, i: number) => { const a = c.mesh.geometry.attributes.shape; return [a.getX(i), a.getY(i), a.getZ(i)]; };
it('lies under a tyre that turns with its leg, and fades when the tyre leaves the ground', () => {
  const leg = new THREE.Group(), w = wheel(0.2, 0.12), c = new Contact(), M = new THREE.Matrix4(), P = new THREE.Vector3(); leg.position.set(3, 0, 4); leg.rotation.y = 0.7; leg.add(w); w.position.set(0, 0.2 * (1 - PRESS), 0); w.rotation.z = 2;
  const wide = tyreWidth(w); expect(wide).toBeGreaterThan(0.1); expect(wide).toBeLessThan(0.16); expect(w.parent).toBe(leg); expect(w.rotation.z).toBe(2);
  c.set([{ m: w, r: 0.2, w: wide }]); c.begin(1); c.end(); expect(c.mesh.count).toBe(1); c.mesh.getMatrixAt(0, M); expect(P.setFromMatrixPosition(M).x).toBeCloseTo(3); expect(P.z).toBeCloseTo(4); expect(P.setFromMatrixColumn(M, 0).normalize().x).toBeCloseTo(Math.cos(0.7)); expect(shape(c, 0)[2]).toBe(1);
  w.position.y = 0.24; c.begin(1); expect(shape(c, 0)[2]).toBeLessThan(0.6); w.position.y = 0.4; c.begin(1); c.end(); expect(c.mesh.visible).toBe(false); w.position.y = 0.2; leg.visible = false; c.begin(1); c.end(); expect(c.mesh.count).toBe(0);
});
it('never holds more than it has room for', () => { const c = new Contact(); c.begin(0); for (let i = 0; i < 500; i++) c.put(i, 0, 0, 0.2, 0.1); c.end(); expect(c.mesh.count).toBeLessThan(200); });
