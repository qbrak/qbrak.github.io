import * as THREE from 'three';
import { foil, type Panel, type Section } from '../../engine/index.ts';

/** Building blocks shared by every aircraft: paints, skins, tubes, aerofoils, and joining it all into a few meshes. */
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export const std = (color: THREE.ColorRepresentation, roughness = 0.4, metalness = 0, extra: object = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

/** Says what a surface is made of, for the renderer. */
export const finish = <T extends THREE.Material>(m: T, f: 'paint' | 'glass' | 'metal' | 'rubber' | 'plain' | 'worn' | 'keep') => { m.userData.finish = f; return m; };

const paints = new Map<string, THREE.MeshStandardMaterial>();
/** One shared material per colour and finish, so that parts can be joined. Never change one after creating it; use `std` for that. */
export function paint(color: string, roughness = 0.35, metalness = 0.05) {
  const k = `${color}|${roughness}|${metalness}`; let m = paints.get(k); if (!m) paints.set(k, m = finish(std(color, roughness, metalness), 'paint')); return m;
}
export const rubber = finish(std('#17181a', 0.9), 'rubber'), metal = finish(std('#b9bec4', 0.35, 0.8), 'metal'), dark = finish(std('#0d0f12', 0.7), 'plain');
export const chrome = finish(std('#e8ecef', 0.12, 1), 'metal'), lip = finish(std('#d7dadd', 0.2, 0.9), 'metal'), boot = finish(std('#1c1e21', 0.75), 'rubber'), hub = finish(std('#c9cdd1', 0.45, 0.35), 'paint'), line = finish(std('#5d6369', 0.8), 'plain'), seal = finish(std('#2a2d31', 0.7), 'plain'), legPaint = finish(std('#e4e7e9', 0.45, 0.1), 'paint'), red = finish(std('#c8281e', 0.5), 'plain');
/** Windows: dark, smooth and reflecting the sky. */
export const glass = finish(std('#0e1a24', 0.06, 0.35, { envMapIntensity: 2.2 }), 'glass');

/** A lamp that shows by day without lighting anything. */
export const glow = (color: string, light: string, k: number) => finish(std(color, 0.25, 0, { emissive: new THREE.Color(light), emissiveIntensity: k }), 'plain');

export type Curve = [x: number, r: number][];
/** Points run front to back along the outside, then forward again along any inside face, or the surface comes out inside out. */
export function lathe(points: Curve, seg = 28) {
  const g = new THREE.LatheGeometry(points.map(([x, r]) => new THREE.Vector2(r, -x)), seg); g.rotateZ(Math.PI / 2); return g;
}
export function surface(pos: number[], idx: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Skins closed rings of points. The faces always end up pointing outward, whichever way the rings run. */
export function loft(rings: THREE.Vector3[][], caps: 'both' | 'last' | 'none' = 'last') {
  const n = rings[0].length, pos: number[] = [], idx: number[] = [], m = n + 1;
  for (const r of rings) for (let i = 0; i < m; i++) { const p = r[i % n]; pos.push(p.x, p.y, p.z); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d); }
  if (caps !== 'none') for (let i = 1; i < n - 1; i++) { const l = (rings.length - 1) * m; idx.push(l, l + i + 1, l + i); if (caps === 'both') idx.push(0, i, i + 1); }
  // Its enclosed volume must be positive.
  const c = [0, 1, 2].map(k => pos.reduce((a, v, i) => (i % 3 === k ? a + v : a), 0) / (pos.length / 3)), at = (i: number, k: number) => pos[i * 3 + k] - c[k]; let vol = 0;
  for (let i = 0; i < idx.length; i += 3) { const [p, q, r] = [idx[i], idx[i + 1], idx[i + 2]]; vol += at(p, 0) * (at(q, 1) * at(r, 2) - at(q, 2) * at(r, 1)) + at(p, 1) * (at(q, 2) * at(r, 0) - at(q, 0) * at(r, 2)) + at(p, 2) * (at(q, 0) * at(r, 1) - at(q, 1) * at(r, 0)); }
  if (vol < 0) idx.reverse();
  return surface(pos, idx);
}
export function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, at?: THREE.Vector3) {
  const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; if (at) m.position.copy(at); return m;
}
/** Round bar from a to b. */
export const cyl = (r: number, a: THREE.Vector3, b: THREE.Vector3, mat: THREE.Material, seg = 10, r2 = r) => {
  const d = b.clone().sub(a), m = mesh(new THREE.CylinderGeometry(r2, r, d.length(), seg), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m;
};
/** Flat bar from a to b, `w` wide across and `t` thick. */
export function bar(a: THREE.Vector3, b: THREE.Vector3, w: number, t: number, mat: THREE.Material) {
  const d = b.clone().sub(a), m = mesh(new THREE.BoxGeometry(t, d.length(), w), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return m;
}
export const box = (l: number, h: number, w: number, at: THREE.Vector3, mat: THREE.Material) => mesh(new THREE.BoxGeometry(l, h, w), mat, at);
/** Smooth egg: fairings, bullets, pods and beacons. */
export function blob(at: THREE.Vector3, l: number, h: number, w: number, mat: THREE.Material, seg = 20, square = 2) {
  const g = new THREE.SphereGeometry(0.5, seg, Math.max(8, Math.round(seg * 0.6))); g.rotateZ(Math.PI / 2); if (square !== 2) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i), r = Math.hypot(y, z), k = r > 1e-6 ? r / (Math.abs(y) ** square + Math.abs(z) ** square) ** (1 / square) : 1; p.setY(i, y * k); p.setZ(i, z * k); } } g.scale(l, h, w); g.computeVertexNormals(); return mesh(g, mat, at);
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sectionAt = (p: Panel, t: number): Section => ({ le: { x: lerp(p.root.le.x, p.tip.le.x, t), y: lerp(p.root.le.y, p.tip.le.y, t), z: lerp(p.root.le.z, p.tip.le.z, t) }, chord: lerp(p.root.chord, p.tip.chord, t), thick: lerp(p.root.thick, p.tip.thick, t), up: t < 0.5 ? p.root.up : p.tip.up });
/** Point on the skin of a wing or tail: `t` along the span, `u` along the chord, k = 1 top or -1 bottom, `off` metres proud. */
export function wingPoint(p: Panel, t: number, u: number, k: 1 | -1, off = 0) {
  const s = sectionAt(p, t), /* As the skin runs, straight from root to tip. */ deep = lerp(p.root.thick * p.root.chord, p.tip.thick * p.tip.chord, t), h = (deep * foil(u) * (k > 0 ? 1.15 : 0.85) + off) * k; return V(s.le.x - u * s.chord, s.le.y + s.up.y * h, s.le.z + s.up.z * h);
}
const two = (mat: THREE.MeshStandardMaterial) => { const m = mat.clone(); m.side = THREE.DoubleSide; return m; };
const lineTwo = two(line);
/** De-icing boot or bare metal along the leading edge. */
export function edge(p: Panel, mat: THREE.Material, from = 0, to = 1, depth = 0.06) {
  const n = 7, off = Math.max(0.004, p.root.chord * 0.002), ring = (t: number) => [...Array.from({ length: n }, (_, i) => wingPoint(p, t, depth * (1 - i / n) ** 2, 1, off)), V(sectionAt(p, t).le.x + off + 0.001, sectionAt(p, t).le.y, sectionAt(p, t).le.z), ...Array.from({ length: n }, (_, i) => wingPoint(p, t, depth * ((i + 1) / n) ** 2, -1, off))];
  return mesh(loft([ring(from), ring(to)], 'both'), mat);
}
/** Thin dark lines where flaps, ailerons, rudder and elevators meet the wing, and the cuts between them. `cuts` are shares of the span. */
export function hinge(p: Panel, u = 0.72, from = 0.12, to = 0.97, cuts: number[] = [], width = 0.012) {
  const pos: number[] = [], idx: number[] = [], quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => { const i = pos.length / 3; for (const q of [a, b, c, d]) pos.push(q.x, q.y, q.z); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  for (const k of [1, -1] as const) {
    const at = (t: number, v: number, dx = 0) => { const q = wingPoint(p, t, v, k, 0.004); q.x += dx; return q; };
    quad(at(from, u, width), at(to, u, width), at(to, u, -width), at(from, u, -width));
    for (const c of [from, ...cuts, to]) { const w = width / Math.max(0.5, Math.hypot(p.tip.le.y - p.root.le.y, p.tip.le.z - p.root.le.z)); for (let i = 0; i < 5; i++) { const a = lerp(u, 0.99, i / 5), b = lerp(u, 0.99, (i + 1) / 5); quad(at(c - w, a), at(c + w, a), at(c + w, b), at(c - w, b)); } }
  }
  const m = mesh(surface(pos, idx), lineTwo); m.castShadow = false; return m;
}

/**
 * Joins everything under `g` that does not move into one mesh per material, which is what keeps a full hangar smooth.
 * Groups in `keep` stay as they are. Textured meshes stay separate.
 */
export function join(g: THREE.Group, keep: THREE.Object3D[] = []) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), sets = new Map<string, { mat: THREE.Material; cast: boolean; list: THREE.Mesh[] }>();
  const walk = (o: THREE.Object3D) => { for (const c of o.children) { if (keep.includes(c)) continue; const m = c as THREE.Mesh; if (m.isMesh && !(m.material as THREE.MeshStandardMaterial).map) { const mat = m.material as THREE.Material, k = `${mat.uuid}${m.castShadow}`; let s = sets.get(k); if (!s) sets.set(k, s = { mat, cast: m.castShadow, list: [] }); s.list.push(m); } walk(c); } };
  walk(g);
  for (const s of sets.values()) {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], v = new THREE.Vector3(), nm = new THREE.Matrix3(), at = new THREE.Matrix4();
    for (const m of s.list) {
      at.multiplyMatrices(inv, m.matrixWorld); nm.getNormalMatrix(at); const p = m.geometry.attributes.position, n = m.geometry.attributes.normal, i0 = pos.length / 3, flip = at.determinant() < 0;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(at); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); }
      const ix = m.geometry.index, cnt = ix ? ix.count : p.count, q = (i: number) => i0 + (ix ? ix.getX(i) : i); for (let i = 0; i < cnt; i += 3) flip ? idx.push(q(i), q(i + 2), q(i + 1)) : idx.push(q(i), q(i + 1), q(i + 2));
      m.removeFromParent(); m.geometry.dispose();
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, s.mat); m.castShadow = s.cast; m.receiveShadow = true; g.add(m);
  }
  const empty = (o: THREE.Object3D) => { for (const c of [...o.children]) { if (keep.includes(c) || (c as THREE.Mesh).isMesh) continue; empty(c); if (!c.children.length) c.removeFromParent(); } }; empty(g);
}
