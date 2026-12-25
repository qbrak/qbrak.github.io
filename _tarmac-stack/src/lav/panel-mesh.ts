import * as THREE from 'three';
import { Bag, label, std } from './bag.ts';
import type { Cap } from './plumbing.ts';

/** Size of the panel, m. */ export const PANEL = { w: 0.62, h: 0.44 };
/** The drain, the T-handle and the fill fitting, from the middle of the panel; z is out of the airplane. */
export const DRAIN = { x: -0.03, y: -0.05, z: 0.1 }, HANDLE = { x: 0.2, y: 0.03, z: 0.05 }, FILL = { x: -0.22, y: 0.07, z: 0.06 };

/** What is behind the little door: drain with its cap, the T-handle that opens the airplane's valve, and the fitting for the fill line. Faces +z. */
export class PanelMesh {
  readonly root = new THREE.Group(); private door = new THREE.Group(); private inner = new THREE.Group(); private cap = new THREE.Group(); private tee = new THREE.Group(); private donut = new THREE.Group(); private ring = new THREE.Group(); private fluid: THREE.MeshStandardMaterial; private sight = new THREE.Group(); private coupling = new THREE.Group(); private quick = new THREE.Group(); private frost: THREE.Mesh;
  private o = { door: 0, cap: 0, tee: 0 };
  constructor(placard: string) {
    const { w, h } = PANEL, b = new Bag(), steel = std('#c6cbce', 0.28, 0.8), dull = std('#8f979a', 0.5, 0.5), dark = std('#4b5254', 0.8), white = std('#f0f0ec', 0.35), red = std('#cf2e1d', 0.42), orange = std('#e9731d', 0.7), rubber = std('#1a1b1d', 0.9);
    b.box(dark, w, h, 0.012, [0, 0, 0.006]); for (const s of [-1, 1]) { b.box(white, 0.022, h + 0.044, 0.1, [s * (w / 2 + 0.011), 0, -0.02]); b.box(white, w + 0.044, 0.022, 0.1, [0, s * (h / 2 + 0.011), -0.02]); }
    const D = DRAIN, F = FILL, H = HANDLE; b.add(steel, new THREE.CylinderGeometry(0.09, 0.09, 0.012, 32).rotateX(Math.PI / 2).translate(D.x, D.y, 0.02)); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; b.rod(dull, 0.007, [D.x + Math.cos(a) * 0.076, D.y + Math.sin(a) * 0.076, 0.024], [D.x + Math.cos(a) * 0.076, D.y + Math.sin(a) * 0.076, 0.034], 6); }
    b.add(std('#aeb4b7', 0.35, 0.75, { side: THREE.DoubleSide }), new THREE.CylinderGeometry(0.052, 0.052, 0.08, 32, 1, true).rotateX(Math.PI / 2).translate(D.x, D.y, 0.06)); b.rod(std('#0d0e0f', 1), 0.05, [D.x, D.y, 0.026], [D.x, D.y, 0.03], 28); for (const s of [-1, 1]) b.box(steel, 0.02, 0.018, 0.014, [D.x + s * 0.06, D.y, 0.085]);
    b.rod(dull, 0.028, [H.x, H.y, 0.012], [H.x, H.y, 0.032], 20); b.rod(steel, 0.02, [F.x, F.y, 0.012], [F.x, F.y, F.z], 16); b.rod(dull, 0.03, [F.x, F.y, 0.012], [F.x, F.y, 0.02], 20); b.into(this.inner);
    const put = (m: THREE.Mesh, x: number, y: number) => { m.position.set(x, y, 0.016); this.inner.add(m); }; put(label(['LAV SERVICE'], 0.24, 0.036, '#ffffff', '#2f6fb8'), 0, 0.185); put(label(['PULL TO DRAIN'], 0.15, 0.026, '#ffffff', '#b32718'), H.x, H.y + 0.085); put(label(['FILL', placard], 0.14, 0.05), F.x - 0.005, F.y - 0.075); put(label(['DRAIN'], 0.09, 0.026), D.x, D.y - 0.115); this.root.add(this.inner);
    // Door, hinged along its top edge.
    const d = new Bag(); d.box(white, w + 0.03, h + 0.03, 0.012, [0, -(h + 0.03) / 2, 0.006], 0.005); d.box(dull, 0.07, 0.022, 0.006, [-0.18, -h - 0.004, 0.014]); d.box(dull, 0.07, 0.022, 0.006, [0.18, -h - 0.004, 0.014]); d.into(this.door); const t = label(['LAVATORY SERVICE'], 0.4, 0.05, '#2b3032', '#e4e4df'); t.position.set(0, -h * 0.42, 0.014); this.door.add(t); this.door.position.set(0, h / 2 + 0.015, 0.03); this.root.add(this.door);
    // Cap with its lever, hinged above the pipe.
    const c = new Bag(); c.rod(steel, 0.06, [0, -0.062, 0], [0, -0.062, 0.022], 32); c.rod(dull, 0.045, [0, -0.062, 0.022], [0, -0.062, 0.03], 28); c.box(red, 0.026, 0.12, 0.014, [0, -0.075, 0.038], 0.005); c.into(this.cap); this.cap.position.set(D.x, D.y + 0.062, D.z); this.inner.add(this.cap);
    const n = new Bag(); n.rod(orange, 0.049, [0, 0, 0], [0, 0, 0.022], 28); n.add(dull, new THREE.TorusGeometry(0.016, 0.004, 8, 20).translate(0, 0, 0.028)); n.into(this.donut); this.donut.position.set(D.x, D.y, 0.055); this.inner.add(this.donut);
    const e = new Bag(); e.rod(steel, 0.009, [0, 0, -0.14], [0, 0, 0.03], 12); e.rod(red, 0.014, [-0.05, 0, 0.034], [0.05, 0, 0.034], 14); e.into(this.tee); this.tee.position.set(H.x, H.y, H.z); this.inner.add(this.tee);
    // The hose's end: coupling with two ears that turns to lock, then a clear length to see what is coming.
    const q = new Bag(); q.rod(steel, 0.066, [0, 0, -0.03], [0, 0, 0.05], 32); q.rod(dull, 0.07, [0, 0, 0.002], [0, 0, 0.018], 32); for (const s of [-1, 1]) q.box(red, 0.07, 0.026, 0.02, [s * 0.098, 0, 0.022], 0.006); q.into(this.ring); this.coupling.add(this.ring);
    this.fluid = std('#5d6b38', 0.3, 0, { transparent: true, opacity: 0.2 }); const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.15, 28, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.125), std('#dfeaf0', 0.08, 0, { transparent: true, opacity: 0.3, depthWrite: false })), core = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.15, 24).rotateX(Math.PI / 2).translate(0, 0, 0.125), this.fluid); core.renderOrder = 1; glass.renderOrder = 2; this.sight.add(core, glass); this.coupling.add(this.sight); const end = new Bag(); end.rod(steel, 0.058, [0, 0, 0.2], [0, 0, 0.23], 28); end.into(this.coupling); this.coupling.position.set(D.x, D.y, D.z); this.inner.add(this.coupling);
    this.frost = new THREE.Mesh(new THREE.SphereGeometry(0.047, 16, 12).translate(0, 0, 0.17), std('#eef7ff', 0.25)); this.coupling.add(this.frost);
    const k = new Bag(); k.rod(std('#caa53a', 0.3, 0.8), 0.026, [0, 0, -0.02], [0, 0, 0.05], 20); k.rod(rubber, 0.018, [0, 0, 0.05], [0, 0, 0.08], 14); k.into(this.quick); this.quick.position.set(F.x, F.y, F.z); this.inner.add(this.quick);
  }
  world(p: { x: number; y: number; z: number }) { this.root.updateWorldMatrix(true, false); return this.root.localToWorld(new THREE.Vector3(p.x, p.y, p.z)); }
  /** Where the two hoses begin, in the world. */ get hoseEnd() { return this.world({ x: DRAIN.x, y: DRAIN.y, z: DRAIN.z + 0.23 }); } get fillEnd() { return this.world({ x: FILL.x, y: FILL.y, z: FILL.z + 0.08 }); }
  update(dt: number, s: { panel: boolean; cap: Cap; handle: number; plug: boolean; hose: boolean; twist: number; fill: boolean; flow: number; dirt: number; full: number; ice: boolean }, colour: THREE.Color) {
    const o = this.o, k = 1 - Math.exp(-dt * 10); o.door += ((s.panel ? 1 : 0) - o.door) * k; o.cap += ((s.cap === 'off' ? 1 : s.cap === 'cracked' ? 0.09 : 0) - o.cap) * k; o.tee += (s.handle - o.tee) * (1 - Math.exp(-dt * 20)); this.door.rotation.x = -o.door * 2.75; this.inner.visible = o.door > 0.02; this.cap.rotation.x = -o.cap * 2.3; this.tee.position.z = HANDLE.z + o.tee * 0.11; this.donut.visible = s.plug && s.cap === 'off' && !s.hose; this.coupling.visible = s.hose; this.ring.rotation.z = (1 - s.twist) * 0.9; this.quick.visible = s.fill; this.frost.visible = s.ice;
    this.fluid.color.copy(colour); const goal = Math.min(0.95, Math.max(s.full, s.flow > 0.02 ? 0.85 : 0)); this.fluid.opacity += (goal - this.fluid.opacity) * k;
  }
}
