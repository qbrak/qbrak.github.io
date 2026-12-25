import * as THREE from 'three';
import { mainGearX, type Aircraft } from '../engine/index.ts';
import { chockPair } from '../render/chocks.ts';
import { FLATTEST, NAMES, ringAt, type Rope } from '../tiedown/rules.ts';
import { reaches, type Secure } from './secure.ts';

/** Marks over the three anchors of the spot, chocks on the main wheels and the ropes. The marks are the ones of the tie-down prototype. */
const GOOD = '#5fe08a', NEAR = '#ffc93a', FAR = '#ffffff', WANTS = 30;
const flat = (a: number, b: number) => (a ? new THREE.RingGeometry(a, b, 40) : new THREE.CircleGeometry(b, 40)).rotateX(-Math.PI / 2);
const paint = (opacity: number, color = FAR) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
class Mark {
  readonly root = new THREE.Group(); private tinted: THREE.Mesh[]; private area: THREE.Mesh; private edge: THREE.Mesh; private line: THREE.Mesh; private dot = new THREE.Group();
  constructor() { const add = (g: THREE.BufferGeometry, m: THREE.Material, order: number, to: THREE.Object3D = this.root) => { const q = new THREE.Mesh(g, m); q.renderOrder = order; to.add(q); return q; }; this.area = add(flat(0, 1), paint(0.16), 20); this.edge = add(flat(0.9, 1), paint(0.95), 21); this.line = add(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), paint(0.9), 22); add(flat(0, 1.5), paint(0.9, '#15181a'), 23, this.dot); const core = add(flat(0, 1), paint(1), 24, this.dot); this.root.add(this.dot); this.tinted = [this.area, this.edge, this.line, core]; }
  set(r: Rope, size: number) {
    const c = r.angle <= WANTS ? GOOD : reaches(r) ? NEAR : FAR; for (const m of this.tinted) (m.material as THREE.MeshBasicMaterial).color.set(c); const dx = r.ring.x - r.hole.x, dz = r.ring.z - r.hole.z; this.root.position.set(r.hole.x, 0.03, r.hole.z);
    this.area.scale.setScalar(r.reach); this.edge.scale.setScalar(r.reach); this.dot.visible = r.off < 7; this.dot.position.set(dx, 0, dz); this.dot.scale.setScalar(size); this.line.visible = r.off > size && r.off < 7; this.line.scale.set(r.off, 1, size * 0.45); this.line.rotation.y = Math.atan2(-dz, dx);
  }
}
const yellow = new THREE.MeshStandardMaterial({ color: '#f2c21a', roughness: 0.8 }), rope = new THREE.MeshStandardMaterial({ color: '#e9b92c', roughness: 0.85 }), UP = new THREE.Vector3(0, 1, 0);
/** A rope with a little belly in it, 1 m long along y, bent by the caller's scale. */
const strand = () => new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.018, 0.5, 0), new THREE.Vector3(0, 1, 0)), 10, 0.016, 6);
export class Anchors {
  readonly root = new THREE.Group(); private marks = NAMES.map(() => new Mark()); private guide = new THREE.Group(); private lines: THREE.Mesh[]; private chocks: THREE.Group[];
  constructor(private a: Aircraft) {
    for (const m of this.marks) this.guide.add(m.root); this.root.add(this.guide); this.lines = NAMES.map(() => { const m = new THREE.Mesh(strand(), rope); m.castShadow = true; m.visible = false; this.root.add(m); return m; });
    const s = a.spec, xs = mainGearX(s); this.chocks = [-1, 1].map(k => { const g = new THREE.Group(); chockPair(g, xs.at(-1)!, xs[0], k * s.track / 2, s.gear.mainR, Math.max(0.3, s.gear.mainR * 1.5), yellow); g.visible = false; this.root.add(g); return g; });
  }
  /** `show` draws the marks. `size` is how big the dots are, metres. */
  update(ropes: Rope[], show: boolean, size: number, work: Secure | null) {
    this.guide.visible = show; if (show) ropes.forEach((r, i) => this.marks[i].set(r, size)); const b = this.a.body;
    this.chocks.forEach((g, i) => { const s = work?.steps[i ? 4 : 0]; g.visible = !!s && s.done > 0.6; g.position.set(b.pos.x, 0, b.pos.z); g.rotation.y = b.yaw; });
    NAMES.forEach((name, i) => { const s = work?.steps.find(q => q.rope === name), m = this.lines[i]; m.visible = !!s && !s.short && s.done > 0.25; if (!m.visible) return; const h = ropes[i].hole, t = ringAt(this.a.spec, name, b.pos, b.rot), from = new THREE.Vector3(h.x, 0.02, h.z), to = new THREE.Vector3(t.x, t.y, t.z).sub(from), l = to.length() * Math.min(1, (s!.done - 0.25) / 0.55); m.position.copy(from); m.scale.set(1, l, 1); m.quaternion.setFromUnitVectors(UP, to.normalize()); });
  }
  dispose() { this.root.removeFromParent(); this.root.traverse(o => (o as THREE.Mesh).geometry?.dispose()); }
}
export { FLATTEST };
