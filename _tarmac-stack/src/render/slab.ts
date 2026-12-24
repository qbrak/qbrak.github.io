import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Soup, type P3 } from './soup.ts';

/** Bodywork for vehicles, cut from profiles seen from the side. */
export type P2 = [number, number];
/** A profile seen from the side (x forward, y up), `w` wide around the middle, with rounded edges. `arch` lists wheels to cut out of its bottom edge. */
export function slab(p: P2[], w: number, round = 0.03, steps = 2) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(p.map(q => new THREE.Vector2(...q))), { depth: w - round * 2, bevelEnabled: true, bevelSize: round, bevelThickness: round, bevelOffset: -round, bevelSegments: steps, curveSegments: 1 });
  g.translate(0, 0, -(w / 2 - round)); return toCreasedNormals(g, 0.65);
}
/** Points along a quarter or more of a circle, for wheel arches and rounded corners. */
export const arc = (x: number, y: number, r: number, from: number, to: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = (from + (to - from) * i / n) * Math.PI / 180; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
/** A cushion's outline: a box with round corners, tipped by `tip` radians around its middle. */
export const pad = (x: number, y: number, l: number, h: number, tip = 0, r = 0.05): P2[] => ([[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]] as const).flatMap(([i, j, a]) => arc(i * (l / 2 - r), j * (h / 2 - r), r, a, a + 90, 3)).map(([u, v]) => [x + u * Math.cos(tip) - v * Math.sin(tip), y + u * Math.sin(tip) + v * Math.cos(tip)]);

/** Soft shade on the ground under a vehicle, `l` long and `w` wide, dark in the middle and nothing at the rim. Black goes into `s`, and how dark each corner is into `alpha`. */
export function underShade(s: Soup, alpha: number[], l: number, w: number, m = new THREE.Matrix4(), dark = 0.62) {
  const X = l / 2, D = w / 2, rim = 0.35, xs = [-X - rim, -X + 0.1, X - 0.1, X + rim], zs = [-D - rim, -D + 0.1, D - 0.1, D + rim], dim = (i: number, j: number) => i % 3 && j % 3 ? dark : 0, v = new THREE.Vector3();
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { /* Corners split so that the clear one is not on the diagonal. */ const c: [number, number][] = [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]], k = i === j ? 1 : 0, o = [0, 1, 2, 3].map(n => c[(n + k) % 4]); s.quad(...o.map(([a, b]) => { v.set(xs[a], 0.03, zs[b]).applyMatrix4(m); return [v.x, v.y, v.z]; }) as [P3, P3, P3, P3], '#000'); for (const n of [0, 1, 2, 0, 2, 3]) alpha.push(dim(...o[n])); }
}
/** See-through parts in one mesh, drawn in the order given. The colours get a fourth number for how solid they are. No shine: it would show shade as a pale patch. */
export function clearMesh(parts: [Soup, number | number[]][]) {
  const gs = parts.map(([q]) => q.geometry()), g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.Float32BufferAttribute(gs.flatMap(q => [...q.attributes[k].array]), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(gs.flatMap((q, p) => { const c = q.attributes.color, a = parts[p][1]; return Array.from({ length: c.count }, (_, n) => [c.getX(n), c.getY(n), c.getZ(n), typeof a === 'number' ? a : a[n]]).flat(); }), 4)); for (const q of gs) q.dispose();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
}
