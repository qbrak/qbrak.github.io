import * as THREE from 'three';
import type { Tug } from '../engine/index.ts';
import type { SnowLayer } from './layer.ts';
import type { Crumbs } from './crumbs.ts';
import type { Powder } from './powder.ts';

/** Lumps on one wheel. */ const LUMPS = 22;
/** Snow that cakes on the wheels in deep powder, turns with them, and drops off in lumps on hard ground or when a wheel spins. */
export class WheelSnow {
  /** How caked each wheel is, 0 to 1. */ readonly caked = [0, 0, 0, 0]; private shown = [-1, -1, -1, -1]; private sets: THREE.InstancedMesh[] = []; private size: number[] = [];
  constructor(private tug: Tug, hubs: { m: THREE.Object3D; r: number }[], private snow: SnowLayer, private crumbs: Crumbs | null = null) {
    const g = new THREE.SphereGeometry(1, 10, 7), m = new THREE.MeshStandardMaterial({ color: '#e9eef4', roughness: 0.95 }), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * Math.sin(x * 7 + z * 3) + 0.12 * Math.sin(y * 9 + x * 4); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals();
    hubs.forEach((h, i) => { const s = new THREE.InstancedMesh(g, m, LUMPS); s.name = 'wheel snow'; s.userData.moves = true; s.castShadow = false; s.receiveShadow = true; s.frustumCulled = false; s.raycast = () => {}; h.m.add(s); this.sets.push(s); this.size.push(h.r); this.place(i); });
  }
  private place(i: number) {
    const s = this.sets[i], r = this.size[i], out = Math.sign(this.tug.wheels[i].at.z) || 1, c = this.caked[i], M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); if (Math.abs(c - this.shown[i]) < 0.03 && (c > 0) === (this.shown[i] > 0)) return; this.shown[i] = c; s.visible = c > 0.02;
    for (let k = 0; k < LUMPS; k++) { const f = (n: number) => { const v = Math.sin((k + 1) * n + i * 5.1) * 43758.5; return v - Math.floor(v); }, a = (k + f(12.9) * 0.8) / LUMPS * Math.PI * 2, face = k % 2 === 0, big = Math.max(0, Math.min(1, c * 1.5 - f(4.4) * 0.5)), w = r * (0.13 + 0.12 * f(7.7)) * big, R = face ? r * (0.6 + 0.24 * f(3.3)) : r * 0.97;
      // On the outer face it lies flat against the rim; on the tread it is a flat pad.
      e.set(0, 0, a); q.setFromEuler(e); M.compose(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, face ? out * r * 0.3 : (f(9.1) - 0.5) * r * 0.4), q, new THREE.Vector3(face ? w : w * 0.32, w * 1.3 + 1e-5, (face ? w * 0.35 : w) + 1e-5)); s.setMatrixAt(k, M); }
    s.instanceMatrix.needsUpdate = true;
  }
  /** Once a frame. */
  step(dt: number, air: Powder) {
    if (dt <= 0) return; const t = this.tug, v = Math.abs(t.forwardSpeed), yaw = t.body.yaw, c = Math.cos(yaw), s = -Math.sin(yaw), way = Math.sign(t.forwardSpeed) || 1;
    t.wheels.forEach((w, i) => {
      const p = t.body.world(w.at), ahead = this.size[i] * 0.95 * way, side = Math.sign(w.at.z) * 0.35, /* Under the tyre it is pressed already. */ deep = Math.max(this.snow.depthAt(p.x, p.z), this.snow.depthAt(p.x + c * ahead, p.z + s * ahead), /* In a rut the sides still rub. */ 0.35 * this.snow.depthAt(p.x - s * side, p.z + c * side)), spin = w.slip > 0.98 && Math.abs(t.throttle) > 0.3 ? 1 : 0, roll = v + spin; let q = this.caked[i];
      if (deep > 0.03) q += Math.min(1, deep / 0.15) * roll * 0.17 * dt * (1 - q);
      // Hard ground knocks it off, a lump at a time.
      else if (q > 0.04 && Math.random() < roll * 0.8 * dt) { const lost = Math.min(q, 0.12 + 0.2 * Math.random()), r = this.size[i]; q -= lost; air.clumps(3 + Math.round(lost * 22), p.x - c * way * r * 0.6, r * 0.7, p.z - s * way * r * 0.6, c * v * way * 0.7, 0.4, s * v * way * 0.7, r * 0.6, 0.9); if (this.crumbs) for (let n = 1 + Math.round(lost * 9); n > 0; n--) this.crumbs.drop(p.x - c * way * r * 0.6 + (Math.random() - 0.5) * r, r * 0.6, p.z - s * way * r * 0.6 + (Math.random() - 0.5) * r, c * v * way * 0.5, 0.3, s * v * way * 0.5, r * (0.08 + 0.14 * Math.random())); }
      this.caked[i] = Math.min(1, Math.max(0, q < 0.02 && deep <= 0.03 ? 0 : q)); this.place(i);
    });
  }
}
