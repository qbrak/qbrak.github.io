import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function loftIndex(rings: number, seg: number, base: number, idx: number[]) {
  const m = seg + 1;
  for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * m + i, c = a + m; idx.push(a, a + 1, c, c, a + 1, c + 1); }
}
/** A hose or cable: a tube laid through points, filled in place so that it can move every frame. */
export class Rope {
  readonly mesh: THREE.Mesh; private pos: Float32Array; private nor: Float32Array; private g = new THREE.BufferGeometry(); private n: number; private static S = 8;
  private p = V(); private q = V(); private d = V(); private u = V(); private v = V();
  constructor(private radius: number, color: string, max = 100) {
    const n = this.n = Math.max(2, max), S = Rope.S, m = S + 1; this.pos = new Float32Array(n * m * 3); this.nor = new Float32Array(n * m * 3); const idx: number[] = []; loftIndex(n, S, 0, idx);
    this.g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setIndex(idx);
    this.mesh = new THREE.Mesh(this.g, new THREE.MeshStandardMaterial({ color, roughness: 0.62 })); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  /** Uniform Catmull-Rom with reflected end points, so the rope starts and ends exactly on the path. */
  private sample(k: THREE.Vector3[], s: number, o: THREE.Vector3) {
    const last = k.length - 1, i = Math.min(last - 1, Math.floor(s)), t = s - i, b = k[i], c = k[i + 1], a = i > 0 ? k[i - 1] : null, d = i + 2 <= last ? k[i + 2] : null, t2 = t * t, t3 = t2 * t;
    const f = (b: number, c: number, a: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
    o.x = f(b.x, c.x, a ? a.x : 2 * b.x - c.x, d ? d.x : 2 * c.x - b.x); o.y = f(b.y, c.y, a ? a.y : 2 * b.y - c.y, d ? d.y : 2 * c.y - b.y); o.z = f(b.z, c.z, a ? a.z : 2 * b.z - c.z, d ? d.z : 2 * c.z - b.z); return o;
  }
  set(points: THREE.Vector3[]) {
    this.mesh.visible = points.length > 1; if (points.length < 2) return;
    const { n, p, q, d, u, v, pos, nor } = this, S = Rope.S, r = this.radius, L = points.length - 1; let o = 0; this.sample(points, 0, p);
    for (let j = 0; j < n; j++) {
      if (j < n - 1) { this.sample(points, ((j + 1) / (n - 1)) * L, q); if (q.distanceToSquared(p) > 1e-12) d.copy(q).sub(p).normalize(); }
      if (!j) u.set(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0);
      u.addScaledVector(d, -u.dot(d)).normalize(); v.crossVectors(d, u); // carried along, so it does not twist
      for (let i = 0; i <= S; i++) { const a = (i / S) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = u.x * c + v.x * s, y = u.y * c + v.y * s, z = u.z * c + v.z * s; nor[o] = x; nor[o + 1] = y; nor[o + 2] = z; pos[o] = p.x + x * r; pos[o + 1] = p.y + y * r; pos[o + 2] = p.z + z * r; o += 3; }
      p.copy(q);
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
  dispose() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
