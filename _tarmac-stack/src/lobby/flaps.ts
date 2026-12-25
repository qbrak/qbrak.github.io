import * as THREE from 'three';
import type { Flap, Mat } from './build.ts';

/** A cupboard door, a lid or the like, which is part of the big still meshes: opening it moves its points there, so it costs nothing extra to draw. */
export class Opening {
  /** Shut 0, open 1. */ k = 0; private want = 0; private v = 0; private runs: { p: THREE.BufferAttribute; n: THREE.BufferAttribute; from: number; count: number; p0: Float32Array; n0: Float32Array }[]; private q = new THREE.Quaternion(); private axis: THREE.Vector3; private at: THREE.Vector3; private u = new THREE.Vector3();
  constructor(readonly of: Flap, parts: (m: Mat) => THREE.BufferGeometry) {
    this.axis = new THREE.Vector3(...of.axis).normalize(); this.at = new THREE.Vector3(...of.at);
    this.runs = of.runs.map(([m, a, b]) => { const g = parts(m), p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute; p.setUsage(THREE.DynamicDrawUsage); n.setUsage(THREE.DynamicDrawUsage); return { p, n, from: a, count: b - a, p0: (p.array as Float32Array).slice(a * 3, b * 3), n0: (n.array as Float32Array).slice(a * 3, b * 3) }; });
  }
  get open() { return this.want > 0; }
  toggle() { this.want = this.want ? 0 : 1; }
  /** On by `dt`. The answer is true in the moment that it falls shut. */
  step(dt: number) {
    if (this.k === this.want && !this.v) return false; const was = this.k, down = this.of.kind === 'dishwasher', stiff = down ? 16 : 30, drag = down ? 7 : 9; for (let t = dt; t > 0; t -= 0.02) { const h = Math.min(t, 0.02); this.v += ((this.want - this.k) * stiff - this.v * drag) * h; this.k += this.v * h; }
    const shut = !this.want && this.k <= 0.004; if (shut || Math.abs(this.k - this.want) < 0.002 && Math.abs(this.v) < 0.01) { this.k = this.want; this.v = 0; } this.turn(); return shut && was > 0;
  }
  private turn() {
    const { q, u, at } = this; q.setFromAxisAngle(this.axis, this.of.most * this.k);
    for (const r of this.runs) { const P = r.p.array as Float32Array, M = r.n.array as Float32Array; for (let i = 0; i < r.count * 3; i += 3) { u.fromArray(r.p0, i).sub(at).applyQuaternion(q).add(at).toArray(P, r.from * 3 + i); u.fromArray(r.n0, i).applyQuaternion(q).toArray(M, r.from * 3 + i); } for (const a of [r.p, r.n]) { a.addUpdateRange(r.from * 3, r.count * 3); a.needsUpdate = true; } }
  }
}
