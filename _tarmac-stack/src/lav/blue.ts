import * as THREE from 'three';

/** Colour of the fluid: `dirt` 0 is fresh blue, 1 is what comes out first. Kept decent: a murky green, never brown. */
const FRESH = new THREE.Color('#1666e0'), FOUL = new THREE.Color('#5f6d35');
export const tint = (dirt: number, out = new THREE.Color()) => out.copy(FRESH).lerp(FOUL, Math.min(1, Math.max(0, dirt)));

const N = 260;
/** Drops flying about. One draw call, and none at all while nothing falls. */
export class Drops {
  readonly mesh: THREE.InstancedMesh; private p = Array.from({ length: N }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), r: 0, t: 0 })); private next = 0; private owed = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); readonly mat = new THREE.MeshStandardMaterial({ color: '#1666e0', roughness: 0.15 });
  constructor() { this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), this.mat, N); this.mesh.frustumCulled = false; this.mesh.visible = false; }
  throw(at: THREE.Vector3, dir: THREE.Vector3, speed: number, wide: number, size = 1) { const d = this.p[this.next++ % N], r = () => (Math.random() - 0.5) * 2; d.at.copy(at).addScaledVector(dir, Math.random() * 0.03); d.v.copy(dir).multiplyScalar(speed * (0.6 + Math.random() * 0.7)).add(this.s.set(r(), r(), r()).multiplyScalar(wide)); d.r = (0.006 + Math.random() * 0.014) * size; d.t = 1.4; }
  /** Keep it running: `rate` in drops a second. */
  pour(dt: number, rate: number, at: THREE.Vector3, dir: THREE.Vector3, speed: number, wide: number, size = 1) { this.owed += rate * dt; while (this.owed >= 1) { this.owed--; this.throw(at, dir, speed, wide, size); } }
  /** Drops end here: the ramp, or a bucket. */ floor = 0.02;
  clear() { for (const d of this.p) d.t = 0; }
  update(dt: number) {
    let n = 0; for (const d of this.p) { if (d.t <= 0) continue; d.t -= dt; d.v.y -= 9.8 * dt; d.at.addScaledVector(d.v, dt); if (d.at.y < this.floor) { d.t = 0; continue; } const long = Math.min(3, 1 + d.v.length() * 0.35); this.q.setFromUnitVectors(this.s.set(0, 1, 0), d.v.clone().normalize()); this.m.compose(d.at, this.q, this.s.set(d.r, d.r * long, d.r)); this.mesh.setMatrixAt(n++, this.m); }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
/** What has landed, spreading on the concrete. */
export class Puddle {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>; private size = 0;
  constructor() {
    const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!; g.fillStyle = '#fff'; let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2, q = n * (0.33 + 0.05 * Math.sin(a * 3 + 1) + 0.035 * Math.sin(a * 5 + 4) + 0.02 * Math.sin(a * 11)); g.lineTo(n / 2 + Math.cos(a) * q, n / 2 + Math.sin(a) * q); } g.fill(); for (let i = 0; i < 40; i++) { const a = r() * 7, q = n * (0.38 + r() * 0.09); g.beginPath(); g.arc(n / 2 + Math.cos(a) * q, n / 2 + Math.sin(a) * q, 1 + r() * 4, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#174fae', alphaMap: t, transparent: true, opacity: 0.8, roughness: 0.12, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.mesh.position.y = 0.022; this.mesh.visible = false; this.mesh.receiveShadow = true;
  }
  /** A gallon spreads to about a metre and a half across. */
  update(dt: number, gallons: number) { const goal = gallons > 0.004 ? 1.7 * Math.sqrt(gallons) + 0.15 : 0; this.size += (goal - this.size) * (1 - Math.exp(-dt * 2.2)); this.mesh.visible = this.size > 0.05; this.mesh.scale.setScalar(Math.max(0.05, this.size)); }
}
