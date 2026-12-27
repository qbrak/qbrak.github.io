import * as THREE from 'three';

/**
 * Cuts a wide still model into pieces, so that only those in view are drawn, and only those near the players cast shadows. The pieces share
 * the corners of the whole, which stay on the graphics chip once, and they follow its material and its switches. The picture does not change.
 * `most` is how many triangles a piece may have, `rise` how many metres a shader may lift its corners.
 */
export function tile(m: THREE.Mesh, most = 10000, rise = 0) {
  const g = m.geometry, at = g.attributes.position, n = (g.index ?? at).count / 3, corner = (i: number) => g.index?.getX(i) ?? i; if (n <= most || Array.isArray(m.material)) return m; const mid = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = corner(i * 3 + k); mid[i * 2] += at.getX(v) / 3; mid[i * 2 + 1] += at.getZ(v) / 3; }
  // Halve the longer way at the middle triangle, until each piece is small enough. Inside a piece the order stays as it was.
  const parts: Uint32Array[] = [], cut = (list: Uint32Array) => {
    if (list.length <= most) { parts.push(list.sort()); return; } const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (const i of list) for (const k of [0, 1]) { lo[k] = Math.min(lo[k], mid[i * 2 + k]); hi[k] = Math.max(hi[k], mid[i * 2 + k]); }
    const k = hi[0] - lo[0] > hi[1] - lo[1] ? 0 : 1; list.sort((a, b) => mid[a * 2 + k] - mid[b * 2 + k] || a - b); const half = list.length >> 1; cut(list.slice(0, half)); cut(list.slice(half));
  };
  cut(Uint32Array.from({ length: n }, (_, i) => i));
  const piece = (list: Uint32Array) => {
    const q = new THREE.BufferGeometry(), wide = at.count > 65535, out = wide ? new Uint32Array(list.length * 3) : new Uint16Array(list.length * 3), box = new THREE.Box3(), p = new THREE.Vector3(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]);
    list.forEach((i, j) => { for (let k = 0; k < 3; k++) box.expandByPoint(p.fromBufferAttribute(at, out[j * 3 + k] = corner(i * 3 + k))); }); q.setIndex(new THREE.BufferAttribute(out, 1)); if (rise) box.max.y += rise; q.boundingBox = box; q.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); return q;
  };
  const [first, ...rest] = parts.map(piece); m.geometry = first; m.frustumCulled = true;
  for (const q of rest) { const o = new THREE.Mesh(q); for (const k of ['material', 'castShadow', 'receiveShadow', 'renderOrder', 'layers'] as const) Object.defineProperty(o, k, { get: () => m[k], set: () => {}, configurable: true, enumerable: true }); o.name = m.name && `${m.name} piece`; m.add(o); }
  return m;
}
