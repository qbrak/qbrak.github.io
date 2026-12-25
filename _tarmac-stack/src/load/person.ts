import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** What the arms say. `idle` lets the wands hang. */
export type Pose = 'idle' | 'clear' | 'slow' | 'stop' | 'lift';
export interface PersonLook { trousers: string; skin: string; cap: string; height: number }
const mat = (color: string, roughness = 0.8) => new THREE.MeshStandardMaterial({ color, roughness });

/** Shoulder raise out to the side, shoulder swing forward, elbow bend: radians, for the left and right arm. */
interface Arms { l: [number, number, number]; r: [number, number, number] }
const POSES: Record<Pose, (t: number) => Arms> = {
  idle: () => ({ l: [0.12, 0.05, 0.15], r: [0.12, 0.05, 0.15] }),
  // One wand straight up, the other low: come on.
  clear: t => ({ l: [0.14, 0.1, 0.2], r: [2.95 + 0.06 * Math.sin(t * 2.2), 0, 0.05] }),
  // Both arms out and patting down, from the waist to the knees.
  slow: t => { const p = 0.5 + 0.5 * Math.sin(t * 5.2); return { l: [1.35 - 0.75 * p, 0.25, 0.1], r: [1.35 - 0.75 * p, 0.25, 0.1] }; },
  // Both hands forward, on a bag.
  lift: () => ({ l: [0.1, 0.95, 0.35], r: [0.1, 0.95, 0.35] }),
  // Wands crossed above the head.
  stop: () => ({ l: [2.72, 0.12, 0.75], r: [2.72, 0.12, 0.75] }),
};

/**
 * A ramp worker on foot with a wand in each hand, built from simple shapes. Faces +X with the origin between the feet, metres.
 * Set `pose`, `speed` and `glow`, then call `update(dt)`. The arms swing over between poses instead of jumping.
 */
export class CrewPerson {
  readonly root = new THREE.Group(); pose: Pose = 'idle'; /** Walking speed over the ground, m/s; negative walks backwards. */ speed = 0; /** Head turn from straight ahead, radians, positive left. */ look = 0;
  private hips = new THREE.Group(); private chest = new THREE.Group(); private head = new THREE.Group(); private arms: { up: THREE.Group; low: THREE.Group; now: [number, number, number] }[] = []; private legs: { up: THREE.Group; low: THREE.Group }[] = []; private wandMat: THREE.MeshStandardMaterial; private time = Math.random() * 9; private stride = 0; private hop = 0;
  /** `empty` leaves the wands out of the hands. */
  constructor(look: PersonLook, empty = false) {
    const legM = mat(look.trousers), skin = mat(look.skin, 0.65), vest = mat('#e4f222', 0.7), tape = mat('#eef1f0', 0.3), sleeve = mat('#2d3b4a'), boot = mat('#23211f'), cap = mat(look.cap), ear = mat('#d8402c', 0.5); vest.emissive.set('#5d6400'); this.wandMat = mat('#ff6a1a', 0.4); this.wandMat.emissive.set('#ff4a00'); this.wandMat.emissiveIntensity = 0.55;
    const add = (to: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = true; to.add(q); return q; };
    const limb = (r1: number, r2: number, l: number) => { const g = new THREE.CapsuleGeometry(1, l - r1 - r2, 4, 10); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = THREE.MathUtils.clamp(y / (l - r1 - r2) + 0.5, 0, 1), r = r2 + (r1 - r2) * t; const e = Math.max(0, Math.abs(y) - (l - r1 - r2) / 2); p.setXYZ(i, p.getX(i) * r, Math.sign(y) * (Math.abs(y) - e + e * r), p.getZ(i) * r); } g.computeVertexNormals(); return g; };
    this.root.add(this.hips); this.root.scale.setScalar(look.height / 1.78); this.hips.position.y = 0.92;
    const body = (r: number, h: number, sx: number, sz: number, top = 0.86) => { const g = new THREE.CylinderGeometry(r * top, r, h, 18, 1); g.scale(sx, 1, sz); return g; };
    add(this.hips, body(0.165, 0.2, 0.78, 1.05, 1), legM, 0, 0, 0); this.hips.add(this.chest); this.chest.position.y = 0.08;
    add(this.chest, body(0.185, 0.5, 0.72, 1.08, 1.02), vest, 0, 0.24, 0); const yoke = add(this.chest, new THREE.SphereGeometry(0.19, 18, 10), vest, 0, 0.47, 0); yoke.scale.set(0.7, 0.42, 1.1);
    add(this.chest, body(0.189, 0.055, 0.72, 1.08, 1), tape, 0, 0.12, 0); for (const z of [-0.1, 0.1]) for (const x of [-1, 1]) add(this.chest, new THREE.BoxGeometry(0.012, 0.36, 0.05), tape, x * 0.131, 0.32, z);
    this.chest.add(this.head); this.head.position.y = 0.55; add(this.head, new THREE.CylinderGeometry(0.052, 0.06, 0.12, 12), skin, 0, 0.02, 0);
    const skull = add(this.head, new THREE.SphereGeometry(0.112, 20, 16), skin, 0.012, 0.17, 0); skull.scale.set(1, 1.18, 0.86); const hat = add(this.head, new THREE.SphereGeometry(0.12, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), cap, 0.005, 0.2, 0); hat.scale.set(1.02, 0.95, 0.9); add(this.head, new THREE.CylinderGeometry(0.085, 0.085, 0.012, 18), cap, 0.1, 0.205, 0).scale.set(1, 1, 0.9);
    for (const z of [-1, 1]) { const e = add(this.head, new THREE.CylinderGeometry(0.043, 0.043, 0.035, 14), ear, 0, 0.17, z * 0.108); e.rotation.x = Math.PI / 2; } add(this.head, new THREE.SphereGeometry(0.02, 8, 6), skin, 0.122, 0.155, 0);
    for (const z of [-1, 1]) {
      const up = new THREE.Group(), low = new THREE.Group(); up.position.set(0, 0.45, z * 0.225); add(up, limb(0.056, 0.045, 0.32), sleeve, 0, -0.14, 0); low.position.y = -0.29; up.add(low); add(low, limb(0.045, 0.036, 0.28), sleeve, 0, -0.12, 0); add(low, new THREE.SphereGeometry(0.046, 12, 8), skin, 0, -0.275, 0);
      if (!empty) { add(low, new THREE.CylinderGeometry(0.017, 0.017, 0.14, 10), boot, 0, -0.3, 0); add(low, new THREE.CylinderGeometry(0.034, 0.027, 0.38, 14), this.wandMat, 0, -0.55, 0); } this.chest.add(up); this.arms.push({ up, low, now: [0.12, 0.05, 0.15] });
      const leg = new THREE.Group(), shin = new THREE.Group(); leg.position.set(0, -0.04, z * 0.095); add(leg, limb(0.088, 0.062, 0.48), legM, 0, -0.2, 0); shin.position.y = -0.42; leg.add(shin); add(shin, limb(0.062, 0.048, 0.44), legM, 0, -0.18, 0); add(shin, new THREE.BoxGeometry(0.27, 0.09, 0.1), boot, 0.055, -0.415, 0); this.hips.add(leg); this.legs.push({ up: leg, low: shin });
    }
    this.join();
  }
  /** One mesh for each limb, with its colours held per corner. The wands keep a paint of their own, because they glow. */
  private join() {
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), groups: THREE.Object3D[] = []; this.root.traverse(o => { if (!(o as THREE.Mesh).isMesh) groups.push(o); });
    for (const g of groups) { const l = g.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).material !== this.wandMat); if (!l.length) continue;
      const m = new THREE.Mesh(mergeGeometries(l.map(o => { o.updateMatrix(); const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix), k = o.material as THREE.MeshStandardMaterial, c = k.color.clone().add(k.emissive.clone().multiplyScalar(0.35)), n = q.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); return q; }))!, paint); m.castShadow = true; for (const o of l) { o.removeFromParent(); o.geometry.dispose(); } g.add(m); }
  }
  /** Somebody else draws this person from now on, at the place and in the pose set here. */ bare() { this.root.clear(); }
  /** Lit wands for the night, 0..1. */ set glow(v: number) { this.wandMat.emissiveIntensity = 0.55 + v * 4; }
  /** Something went wrong in front of them. */ flinch() { this.hop = 1; }
  update(dt: number) {
    this.time += dt; this.hop = Math.max(0, this.hop - dt * 1.6); const walk = Math.min(1, Math.abs(this.speed) / 1.2), k = 1 - Math.exp(-dt * 9); this.stride += this.speed * dt * 4.1; const s = Math.sin(this.stride);
    this.legs.forEach((l, i) => { const q = i ? -s : s, c = Math.cos(this.stride) * (i ? -1 : 1); l.up.rotation.z = q * 0.48 * walk; l.low.rotation.z = -Math.max(0, c) * 0.75 * walk - 0.03; }); this.hips.position.y = 0.92 - 0.03 * walk * Math.abs(s) - this.hop * 0.06;
    const a = POSES[this.pose](this.time); this.arms.forEach((m, i) => {
      const side = i ? 1 : -1, to = i ? a.r : a.l; for (let j = 0; j < 3; j++) m.now[j] += (to[j] - m.now[j]) * k; const [out, fore, bend] = m.now, swing = this.pose === 'idle' || this.pose === 'clear' && !i ? (i ? s : -s) * 0.35 * walk : 0;
      m.up.rotation.set(-side * out, 0, fore + swing); m.low.rotation.set(-side * bend * (out > 1.8 ? 1 : 0.15), 0, out > 1.8 ? 0 : bend);
    });
    this.head.rotation.y += (THREE.MathUtils.clamp(this.look, -1.2, 1.2) - this.head.rotation.y) * k; this.chest.rotation.z = -0.05 * walk * Math.sign(this.speed) - this.hop * 0.12;
  }
  dispose() { this.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
}
