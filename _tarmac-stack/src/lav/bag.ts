import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type P3 = [number, number, number];
/** Collects simple shapes and joins them into one mesh for each material, to save draw calls. */
export class Bag {
  private by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(m: THREE.Material, g: THREE.BufferGeometry) { const q = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(q.attributes)) if (!/^(position|normal|uv)$/.test(n)) q.deleteAttribute(n); if (!this.by.has(m)) this.by.set(m, []); this.by.get(m)!.push(q); return this; }
  /** Box round a middle, with softened edges when `r` is given. */
  box(m: THREE.Material, w: number, h: number, d: number, at: P3, r = 0) { return this.add(m, (r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d)).translate(...at)); }
  /** Round bar from one point to another. */
  rod(m: THREE.Material, r: number, a: P3, b: P3, seg = 12, r2 = r) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), g = new THREE.CylinderGeometry(r2, r, d.length(), seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); return this.add(m, g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2));
  }
  into(root: THREE.Object3D) { for (const [m, g] of this.by) { const q = new THREE.Mesh(mergeGeometries(g), m); q.castShadow = q.receiveShadow = true; root.add(q); } return root; }
}
export const std = (color: string, roughness = 0.6, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
/** A flat label with words on it. */
export function label(text: string[], w: number, h: number, ink = '#1b1d1c', ground = '#f2efe4', bold = 700) {
  const c = document.createElement('canvas'), k = 512 / Math.max(w, h); c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d')!; g.fillStyle = ground; g.fillRect(0, 0, c.width, c.height); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; const line = c.height / (text.length + 0.35);
  text.forEach((t, i) => { g.font = `${bold} ${line * 0.78}px B612,"Segoe UI",sans-serif`; g.fillText(t, c.width / 2, line * (i + 0.7), c.width * 0.92); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}
