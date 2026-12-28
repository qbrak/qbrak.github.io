import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Edge, SnowLayer } from './layer.ts';

/** Lumps at most. The oldest go first. */ const MANY = 380;
/** Friction of a lump that slides over snow, m/s², and how much of a fall comes back as a hop. */ const DRAG = 3.4, HOP = 0.16;
const FREE = 0, FLYING = 1, LYING = 2;
/**
 * Broken lumps of snow, as solid things: they come up over the pile on the blade, fall off past its ends and over its top, and stay lying on the ridges.
 * One draw call. They only ever lie on a `SnowLayer` and weigh nothing in it.
 */
export class Crumbs {
  readonly mesh: THREE.InstancedMesh; private p = new Float32Array(MANY * 3); private v = new Float32Array(MANY * 3); private size = new Float32Array(MANY); private turn = new Float32Array(MANY * 4); private state = new Uint8Array(MANY); private next = 0; private look = 0; private live = 0; private owed = 0;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private at = new THREE.Vector3(); private wide = new THREE.Vector3(); private axis = new THREE.Vector3();
  constructor(mat: THREE.Material, private ground: (x: number, z: number) => number) {
    const g = mergeVertices(new THREE.IcosahedronGeometry(1, 1).deleteAttribute('uv').deleteAttribute('normal')), a = g.attributes.position; /* The same corner moves the same way in every face, so no gaps open. */ for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 0.84 + 0.26 * Math.abs(Math.sin(x * 9.1 + y * 5.3 + z * 7.7)); a.setXYZ(i, x * k, y * k * 0.7, z * k); } g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, mat, MANY); this.mesh.name = 'snow lumps'; this.mesh.userData.moves = true; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.raycast = () => {}; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.m.makeScale(0, 0, 0); for (let i = 0; i < MANY; i++) this.mesh.setMatrixAt(i, this.m); this.mesh.visible = false;
  }
  /** One lump, `size` metres across, from there with that speed. */
  drop(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number) {
    const i = this.next, r = () => Math.random() - 0.5; this.next = (i + 1) % MANY; this.live = Math.max(this.live, i + 1); this.p.set([x, y, z], i * 3); this.v.set([vx, vy, vz], i * 3); this.size[i] = size / 2; const l = Math.hypot(1, 1) || 1; this.turn.set([r() / l, r() / l, r() / l, 1], i * 4); this.state[i] = FLYING; this.mesh.visible = true;
  }
  /** What the blade does: while it fills, lumps come up over the pile and roll down in front. Once it is full they run over the side plates and over the top, and stay behind. */
  shove(dt: number, e: Edge, speed: number, full: number, s: SnowLayer) {
    const c = Math.cos(e.yaw), n = -Math.sin(e.yaw), r = Math.random;
    for (let i = 0; i < this.live; i++) { if (!this.state[i]) continue; const o = i * 3, x = this.p[o] - e.x, z = this.p[o + 2] - e.z, u = x * c + z * n, w = -x * n + z * c; if (u > -0.7 && u < 0.25 && Math.abs(w) < e.half && this.p[o + 1] < e.bottom + (u > 0 ? e.tall : 0.5)) { /* It is taken along, on top of what is being pushed. */ const f = 0.4 + r() * 1.2, X = e.x + c * f - n * w, Z = e.z + n * f + c * w; this.p[o] = X; this.p[o + 2] = Z; this.p[o + 1] = this.top(X, Z, s) + this.size[i]; this.v[o] = c * speed * 1.2; this.v[o + 1] = 0.5; this.v[o + 2] = n * speed * 1.2; this.state[i] = FLYING; } }
    if (speed < 0.3 || full < 0.12) return; this.owed += Math.min(46, speed * (6 + 14 * full)) * dt; let many = Math.min(5, Math.floor(this.owed)); this.owed -= Math.floor(this.owed);
    for (; many > 0; many--) { const run = Math.min(1, Math.max(0, full - 0.6) / 0.25), end = r() < 0.4 + 0.35 * run, side = r() < 0.5 ? -1 : 1; if (!end && r() < run) { /* Over the top, a little slower than the blade, so it goes by under them. */ const w = side * e.half * (0.5 + 0.48 * r()), u = -0.18, go = speed * 0.25; this.drop(e.x + c * u - n * w, e.bottom + e.tall + 0.1, e.z + n * u + c * w, c * go, 0.3 + r() * 0.5, n * go, 0.07 + 0.3 * r() ** 2.4); continue; }
      const w = end ? side * (e.half - 0.5 + r() * 0.9) : (r() * 2 - 1) * (e.half - 0.4), u = 0.35 + r() * (end ? 1.2 : 0.8), x = e.x + c * u - n * w, z = e.z + n * u + c * w, out = end ? side * (0.5 + r() + 0.7 * run) : (r() - 0.5) * 0.6, go = speed * (0.9 + 0.45 * r()) * (end ? 1 - 0.6 * run : 1); this.drop(x, this.top(x, z, s) + 0.08, z, c * go - n * out, 0.5 + r() * 0.9, n * go + c * out, 0.04 + 0.17 * r() ** 2.6 * (0.5 + full * 0.7)); }
  }
  private top(x: number, z: number, s: SnowLayer) { return this.ground(x, z) + s.depthAt(x, z); }
  update(dt: number, s: SnowLayer) {
    if (!this.mesh.visible || dt <= 0) return; dt = Math.min(dt, 0.05); const { p, v, state, turn, size } = this; let moved = false;
    for (let i = 0; i < this.live; i++) {
      const o = i * 3; if (state[i] === FREE) continue;
      if (state[i] === LYING) { /* The snow under it may have been taken away or piled up. A few are looked at in each frame. */ if ((i + this.look) % 8) continue; const y = this.top(p[o], p[o + 2], s), off = p[o + 1] - y; if (off > size[i] * 0.4 + 0.05) { state[i] = FLYING; v[o] = v[o + 1] = v[o + 2] = 0; } else if (off < size[i] * 0.05) { p[o + 1] = y + size[i] * 0.2; this.put(i); moved = true; } continue; }
      v[o + 1] -= 9.81 * dt; p[o] += v[o] * dt; p[o + 1] += v[o + 1] * dt; p[o + 2] += v[o + 2] * dt; const R = size[i], y = this.top(p[o], p[o + 2], s) + R * 0.2, l = Math.hypot(v[o], v[o + 2]);
      if (p[o + 1] <= y) {
        const e = 0.25, hx = this.top(p[o] + e, p[o + 2], s) - this.top(p[o] - e, p[o + 2], s), hz = this.top(p[o], p[o + 2] + e, s) - this.top(p[o], p[o + 2] - e, s), k = Math.max(0, 1 - DRAG * dt / Math.max(l, 0.05)); p[o + 1] = y; v[o + 1] = v[o + 1] < -1 ? -v[o + 1] * HOP : 0; v[o] = v[o] * k - hx / (2 * e) * 7 * dt; v[o + 2] = v[o + 2] * k - hz / (2 * e) * 7 * dt; if (l < 0.18 && Math.hypot(hx, hz) < 0.42) state[i] = LYING;
      }
      if (l > 0.05) { this.axis.set(v[o + 2] / l, 0, -v[o] / l); this.q.setFromAxisAngle(this.axis, l / R * dt * 0.7); const t = new THREE.Quaternion(turn[i * 4], turn[i * 4 + 1], turn[i * 4 + 2], turn[i * 4 + 3]).premultiply(this.q).normalize(); turn.set([t.x, t.y, t.z, t.w], i * 4); } this.put(i); moved = true;
    }
    this.look++; this.mesh.count = this.live; if (moved) this.mesh.instanceMatrix.needsUpdate = true;
  }
  private put(i: number) { const o = i * 3, R = this.size[i], t = this.turn; this.at.set(this.p[o], this.p[o + 1], this.p[o + 2]); this.q.set(t[i * 4], t[i * 4 + 1], t[i * 4 + 2], t[i * 4 + 3]).normalize(); this.wide.set(R * (0.8 + (i * 7 % 5) * 0.1), R * (0.7 + (i * 3 % 4) * 0.12), R); this.mesh.setMatrixAt(i, this.m.compose(this.at, this.q, this.wide)); }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}
