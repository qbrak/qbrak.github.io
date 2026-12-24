import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Joined geometry repeats every corner for each triangle that touches it. This keeps each different corner once, so a phone works out far fewer of them. Changes the geometry in place. */
export function weld(g: THREE.BufferGeometry) {
  const names = Object.keys(g.attributes), at = names.map(k => g.attributes[k] as THREE.BufferAttribute), n = g.attributes.position?.count ?? 0;
  if (g.index || n < 300 || Object.keys(g.morphAttributes).length || at.some(a => !(a.array instanceof Float32Array) || a.usage !== THREE.StaticDrawUsage || (a as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute)) return false;
  const bits = at.map(a => new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length)), size = at.map(a => a.itemSize), cap = 2 ** Math.ceil(Math.log2(n * 2)), slot = new Int32Array(cap).fill(-1), index = new Uint32Array(n), from = new Uint32Array(n); let m = 0;
  for (let i = 0; i < n; i++) {
    let h = 2166136261; for (let k = 0; k < bits.length; k++) for (let j = 0, s = size[k], b = bits[k], o = i * s; j < s; j++) h = Math.imul(h ^ b[o + j] ^ (b[o + j] >>> 15), 16777619);
    h = (h ^ (h >>> 13)) & (cap - 1);
    for (;;) {
      const v = slot[h]; if (v < 0) { slot[h] = m; from[m] = i; index[i] = m++; break; }
      let same = true; const q = from[v]; for (let k = 0; same && k < bits.length; k++) for (let j = 0, s = size[k], b = bits[k]; j < s; j++) if (b[i * s + j] !== b[q * s + j]) { same = false; break; }
      if (same) { index[i] = v; break; } h = (h + 1) & (cap - 1);
    }
  }
  if (m > n * 0.9) return false; g.dispose();
  names.forEach((k, a) => { const s = size[a], src = at[a].array, out = new Float32Array(m * s); for (let v = 0; v < m; v++) for (let j = 0; j < s; j++) out[v * s + j] = src[from[v] * s + j]; g.setAttribute(k, new THREE.BufferAttribute(out, s, at[a].normalized)); });
  g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(index) : index, 1)); return true;
}

/** Joins the meshes that hang directly from a group into one for each material. The group may turn, but not the meshes on their own: name those in `keep`. */
export function fuse(g: THREE.Object3D, keep: THREE.Object3D[] = []) {
  const lots = new Map<THREE.Material, THREE.Mesh[]>(); for (const o of g.children) if (o instanceof THREE.Mesh && !(o instanceof THREE.SkinnedMesh) && !o.children.length && !keep.includes(o)) { const m = o.material as THREE.Material; (lots.get(m) ?? lots.set(m, []).get(m)!).push(o); }
  for (const [m, l] of lots) {
    if (l.length < 2) continue;
    const q = new THREE.Mesh(mergeGeometries(l.map(o => { o.updateMatrix(); const p = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(k)) p.deleteAttribute(k); return p.applyMatrix4(o.matrix); }))!, m);
    q.castShadow = l.some(o => o.castShadow); q.receiveShadow = l.some(o => o.receiveShadow); for (const o of l) { o.removeFromParent(); o.geometry.dispose(); } g.add(q);
  }
}

/** Parts smaller than this, in metres, leave no shadow that anyone could make out. */ const SPECK = 0.12;
/** Makes everything under `root` cheaper to draw without changing how it looks. */
export function lean(root: THREE.Object3D) {
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return; weld(m.geometry); if (!m.castShadow || (m as THREE.InstancedMesh).isInstancedMesh) return; if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere!.radius < SPECK) m.castShadow = false; });
}
