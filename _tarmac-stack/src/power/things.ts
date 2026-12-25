import * as THREE from 'three';
import { fuse } from '../render/lean.ts';
import { glove } from '../walk/tools.ts';

/** What the work on foot needs drawn: chocks, the plug and its socket, the cable, the cabin door with its steps, and the beacon. Metres. Sizes are estimates. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const std = (color: string, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const put = (g: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
export function drop(o: THREE.Object3D) { o.removeFromParent(); o.traverse(q => { const m = q as THREE.Mesh; if (!m.geometry) return; m.geometry.dispose(); for (const k of [m.material].flat()) { (k as THREE.MeshBasicMaterial).map?.dispose(); k.dispose(); } }); }

/** Slope of the face towards the tyre, and the size of a chock. */
export const SLOPE = 0.98, CHOCK = { long: 0.2, high: 0.135, wide: 0.34 };
/** A rubber chock. Its low edge is at x = 0 and its slope climbs towards +x, so the tyre belongs on the -x side. */
export function chock() {
  const g = new THREE.Group(), { long: l, high: h, wide: w } = CHOCK, run = h / Math.tan(SLOPE), s = new THREE.Shape([[0, 0.012], [0.012, 0], [l - 0.008, 0], [l, 0.01], [l - 0.012, h * 0.62], [run + 0.045, h], [run, h - 0.006]].map(([x, y]) => new THREE.Vector2(x, y)));
  put(g, new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }).translate(0, 0, -w / 2), std('#e9b916', 0.75)); const black = std('#1c1d1d', 0.9);
  for (const z of [-1, 1]) put(g, new THREE.BoxGeometry(l * 0.8, 0.02, 0.004), black, l * 0.52, 0.035, z * (w / 2 + 0.004)); put(g, new THREE.TorusGeometry(0.016, 0.005, 8, 18), std('#aab0b3', 0.4, 0.7), l * 0.62, 0.075, w / 2 + 0.012); fuse(g); return g;
}
/** The three-pin plug: a flat rubber head with a grip. Its face is at the origin and looks along +x, the cable leaves at -x. */
export function plug() {
  const g = new THREE.Group(), black = std('#1b1c1d', 0.85), head = new THREE.Shape(), w = 0.056, h = 0.024; head.moveTo(-w + h, -h); head.lineTo(w - h, -h); head.absarc(w - h, 0, h, -Math.PI / 2, Math.PI / 2, false); head.lineTo(-w + h, h); head.absarc(-w + h, 0, h, Math.PI / 2, Math.PI * 1.5, false);
  put(g, new THREE.ExtrudeGeometry(head, { depth: 0.13, bevelEnabled: false, curveSegments: 14 }).rotateY(Math.PI / 2).translate(-0.13, 0, 0), black); for (const z of [-0.031, 0.003, 0.034]) put(g, new THREE.CylinderGeometry(z > 0.02 ? 0.006 : 0.0095, z > 0.02 ? 0.006 : 0.0095, 0.004, 14).rotateZ(Math.PI / 2), std('#060606', 1), 0.001, 0, z);
  put(g, new THREE.CylinderGeometry(0.021, 0.03, 0.09, 18).rotateZ(-Math.PI / 2), black, -0.17, 0, 0); put(g, new THREE.TorusGeometry(0.045, 0.009, 10, 24, Math.PI), std('#c8372b', 0.6), -0.075, 0.02, 0).rotation.y = 0; fuse(g); return g;
}
/** The aircraft's socket with its small door open. The hull lies in the plane x = 0 and outside is +x. */
export function socket() {
  const g = new THREE.Group(), dark = std('#191b1d', 0.8), brass = std('#c9a04c', 0.3, 0.8), rim = std('#c4c9cc', 0.35, 0.6); put(g, new THREE.BoxGeometry(0.02, 0.15, 0.2), rim, 0, 0, 0); put(g, new THREE.BoxGeometry(0.01, 0.13, 0.18), dark, 0.0075, 0, 0);
  const well = put(g, new THREE.TorusGeometry(0.036, 0.006, 8, 28).scale(1.7, 0.85, 1).rotateY(Math.PI / 2), std('#33373a', 0.6), 0.013, 0, 0); well.castShadow = false;
  for (const z of [-0.031, 0.003, 0.034]) { const thin = z > 0.02; put(g, new THREE.CylinderGeometry(thin ? 0.0045 : 0.0075, thin ? 0.0045 : 0.0075, thin ? 0.03 : 0.045, 12).rotateZ(Math.PI / 2), brass, thin ? 0.025 : 0.033, 0, z); }
  const leaf = put(g, new THREE.BoxGeometry(0.15, 0.006, 0.2), std('#eceeec', 0.4), 0.075, 0.09, 0); leaf.rotation.z = 0.5; fuse(g); return g;
}
/** Hands in the walker's own view. `hold` is what they carry. */
export function hands(hold: THREE.Object3D) { const g = new THREE.Group(), a = glove(); a.scale.setScalar(1.05); g.add(hold, a); g.traverse(o => { o.castShadow = false; }); return g; }

/** A cable of fixed size whose course can change every frame without new memory. */
export class Cable {
  readonly mesh: THREE.Mesh; private at: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private p = V(); private q = V(); private d = V(); private s = V(); private u = V();
  constructor(private r = 0.021, private n = 56, private m = 7) {
    const g = new THREE.BufferGeometry(), idx: number[] = []; this.at = new THREE.BufferAttribute(new Float32Array((n + 1) * m * 3), 3); this.nor = new THREE.BufferAttribute(new Float32Array((n + 1) * m * 3), 3); g.setAttribute('position', this.at.setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', this.nor.setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; idx.push(a, b, a + m, b, b + m, a + m); } g.setIndex(idx); this.mesh = new THREE.Mesh(g, std('#1a1b1c', 0.85)); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  lay(pts: THREE.Vector3[]) {
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), { n, m, r, p, q, d, s, u } = this; s.set(0, 0, 0);
    for (let i = 0; i <= n; i++) {
      c.getPoint(i / n, p); c.getPoint(Math.min(1, i / n + 0.004), q); d.copy(q).sub(p); if (d.lengthSq() < 1e-10) { c.getPoint(1 - 0.004, q); d.copy(p).sub(q); } d.normalize();
      // Carry the side along, so the skin does not twist where the cable stands upright.
      /* Lie on the concrete, not in it. */ p.y = Math.max(p.y, r + 0.018); if (!i) s.copy(Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP).cross(d).normalize(); else s.addScaledVector(d, -s.dot(d)).normalize(); u.copy(d).cross(s);
      for (let j = 0; j < m; j++) { const a = j / m * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), k = i * m + j, nx = s.x * x + u.x * y, ny = s.y * x + u.y * y, nz = s.z * x + u.z * y; this.at.setXYZ(k, p.x + nx * r, p.y + ny * r, p.z + nz * r); this.nor.setXYZ(k, nx, ny, nz); }
    }
    this.at.needsUpdate = this.nor.needsUpdate = true;
  }
}

/** The cabin door on the left side, open, with its steps down. `skin` gives the hull's half width at a height. In the aircraft's own frame: x forward, left is -z. */
export function airstair(d: { x: number; y0: number; y1: number; w: number }, skin: (y: number) => number) {
  const g = new THREE.Group(), n = 14, pos: number[] = [], idx: number[] = []; for (let i = 0; i <= n; i++) { const y = d.y0 + (d.y1 - d.y0) * i / n, z = -skin(y) - 0.012; pos.push(d.x + d.w / 2, y, z, d.x - d.w / 2, y, z); if (i) { const a = i * 2 - 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  const hole = new THREE.BufferGeometry(); hole.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hole.setIndex(idx); hole.computeVertexNormals(); const q = put(g, hole, new THREE.MeshStandardMaterial({ color: '#2a2219', emissive: '#6b4a22', emissiveIntensity: 0.5, roughness: 0.9, side: THREE.DoubleSide })); q.castShadow = false;
  const a = V(d.x, d.y0 + 0.02, -skin(d.y0) - 0.02), b = V(d.x, 0.2, a.z - (d.y0 - 0.1) * 0.95), l = a.distanceTo(b), leaf = put(g, new THREE.BoxGeometry(d.w, 0.05, l), std('#eceeec', 0.4)), tread = std('#34383a', 0.85), rail = std('#c4c9cc', 0.35, 0.6); leaf.position.copy(a).lerp(b, 0.5); leaf.lookAt(a);
  const steps = Math.max(2, Math.round(d.y0 / 0.3)); for (let i = 1; i <= steps; i++) { const p = a.clone().lerp(b, i / steps - 0.12); put(g, new THREE.BoxGeometry(d.w * 0.86, 0.025, 0.2), tread, p.x, p.y + 0.09, p.z); }
  const top = V(d.x + d.w / 2, d.y0 + 0.75, a.z - 0.02), low = V(d.x + d.w / 2, 0.95, b.z); for (const [p, r] of [[top, low], [low, V(low.x, 0.24, b.z)]]) { const e = r.clone().sub(p), c = put(g, new THREE.CylinderGeometry(0.009, 0.009, e.length(), 8), rail); c.position.copy(p).addScaledVector(e, 0.5); c.quaternion.setFromUnitVectors(UP, e.normalize()); }
  return { root: g, foot: V(d.x, 0, b.z - 0.35), sill: V(d.x, d.y0, a.z + 0.35) };
}
/** Soft round light, for the beacon's flash and the arc at the plug. */
export function glow(color: string, size: number) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!, k = x.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, '#fff'); k.addColorStop(0.2, 'rgba(255,255,255,.55)'); k.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = k; x.fillRect(0, 0, 64, 64); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.setScalar(size); s.visible = false; return s; }
