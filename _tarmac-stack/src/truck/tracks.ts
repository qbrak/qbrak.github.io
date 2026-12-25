import * as THREE from 'three';
import { heading, type Pose, type TugSpec } from '../engine/index.ts';
import { roll, truckGap, type Block } from './nav.ts';


const N = 12, STEP = 0.75, HALF = 0.09;
/** Where the outside of the truck will go at the current wheel angle, drawn on the ground like the guide lines of a reversing camera. */
export class Tracks {
  readonly mesh: THREE.Mesh; private at = new Float32Array(2 * (N + 1) * 2 * 3); private mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  constructor() {
    const g = new THREE.BufferGeometry(), ix: number[] = []; g.setAttribute('position', new THREE.BufferAttribute(this.at, 3).setUsage(THREE.DynamicDrawUsage)); for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) { const a = (s * (N + 1) + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    g.setIndex(ix); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false;
  }
  /** `back` draws them behind the truck. Red when the truck would touch something on that line. */
  set(t: TugSpec, pose: Pose, steer: number, back: boolean, blocks: Block[]) {
    let p = pose, hit = false; const k = back ? -1 : 1, near = blocks.filter(b => b.pts.some(q => Math.hypot(q.x - pose.x, q.z - pose.z) < 22));
    for (let i = 0; i <= N; i++) { const h = heading(p.yaw), e = t.length / 2 * k; if (i % 2 === 0 && !hit) hit = truckGap(t, p, near, 1, undefined, 0.3).d < 0.15; for (const s of [0, 1]) { const o = (s ? 1 : -1) * t.width / 2, x = p.x + h.x * e - h.z * o, z = p.z + h.z * e + h.x * o, a = (s * (N + 1) + i) * 6; this.at.set([x + h.z * HALF, 0.05, z - h.x * HALF, x - h.z * HALF, 0.05, z + h.x * HALF], a); } p = roll(t, p, steer, STEP * k); }
    this.mesh.geometry.attributes.position.needsUpdate = true; this.mat.color.set(hit ? '#ff5a45' : '#ffffff'); this.mesh.visible = true;
  }
  hide() { this.mesh.visible = false; }
  get warns() { return this.mat.color.g < 0.6; }
}
