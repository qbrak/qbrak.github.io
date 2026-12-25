import * as THREE from 'three';
import type { Figure } from './figure.ts';

const KEEP = 12, LIFE = 0.17;
/** A short streak of light behind each wand, as the eye sees it. Longer the faster the wand goes, and stronger in the dark. */
export class Trail {
  readonly mesh: THREE.Mesh; private pos = new Float32Array(2 * KEEP * 6); private heat = new Float32Array(2 * KEEP * 2); private past: { a: THREE.Vector3; b: THREE.Vector3; t: number }[][] = [[], []]; private power = { value: 0.3 };
  constructor() {
    const g = new THREE.BufferGeometry(), idx: number[] = []; for (let s = 0; s < 2; s++) for (let i = 0; i < KEEP - 1; i++) { const k = (s * KEEP + i) * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('heat', new THREE.BufferAttribute(this.heat, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { power: this.power }, vertexShader: 'attribute float heat; varying float h; void main() { h = heat; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float power; varying float h; void main() { gl_FragColor = vec4(vec3(1., .2, .035) * h * power, 1.); }' })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  clear() { this.past = [[], []]; }
  update(f: Figure, time: number, dark: number) {
    this.power.value = 0.35 + 0.5 * dark;
    (['L', 'R'] as const).forEach((side, s) => {
      const q = this.past[s], b = f.tip(side), a = b.clone().lerp(f.grip(side), 0.72); q.unshift({ a, b, t: time }); while (q.length > KEEP || q.length && time - q[q.length - 1].t > LIFE) q.pop();
      const go = q.length > 1 ? Math.min(1, Math.max(0, b.distanceTo(q[q.length - 1].b) / LIFE - 0.7) / 2.5) : 0;
      for (let i = 0; i < KEEP; i++) { const p = q[Math.min(i, q.length - 1)], k = s * KEEP + i, h = i < q.length ? go * Math.max(0, 1 - (time - p.t) / LIFE) : 0; this.pos.set([p.a.x, p.a.y, p.a.z, p.b.x, p.b.y, p.b.z], k * 6); this.heat[k * 2] = h * 0.15; this.heat[k * 2 + 1] = h; }
    });
    for (const n of ['position', 'heat']) this.mesh.geometry.attributes[n].needsUpdate = true;
  }
}
