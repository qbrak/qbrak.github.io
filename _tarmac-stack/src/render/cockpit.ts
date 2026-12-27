import * as THREE from 'three';
import { fuse } from './lean.ts';
/** Steering wheel sizes in metres. `ratio` is wheel turn per road wheel turn. */
export const WHEEL = { radius: 0.185, rim: 0.0135, ratio: 4.4 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Tilt of the shift lever in each place, radians, forward positive. In one line, as in a car: reverse furthest from the driver, then a gap for neutral, third, second and first. */
export const LEVER = { R: 0.3, 3: 0.04, 2: -0.12, 1: -0.28 };
/** Seat, wheel, column, pedals and gear lever, sized to the driver. Origin on the seat cushion, floor 0.3 m below it. */
export class Cockpit {
  readonly root = new THREE.Group(); /** Where the feet are. In something other than a tug it lies elsewhere. */ floor = -0.3; readonly centre = V(0.45, 0.335, 0); /** Out of the wheel, towards the driver. */ readonly axis = V(-Math.sin(0.72), Math.cos(0.72), 0); readonly right = V(0, 0, 1); readonly up = V(Math.cos(0.72), Math.sin(0.72), 0); readonly knob = V(0.4, 0.2, 0.33); /** Where the shift lever stands, radians forward of upright-as-built. */ private tilt = LEVER[1]; private readonly rest = V(0.4, 0.2, 0.33);
  /** The horn button on the wheel, yellow on a tug. */ private button = new THREE.MeshStandardMaterial({ color: '#d9a514', roughness: 0.5 }); private hold!: THREE.Group; /** Leave only the steering wheel, for something that has a seat and pedals of its own. */ bare() { this.button.color.set('#26292c'); for (const c of this.root.children) if (c !== this.hold) c.visible = false; }
  /** Turn another steering wheel in place of this one: made facing +z, with its top at +y. */ wear(o: THREE.Object3D) { for (const c of this.wheel.children) c.visible = false; o.position.set(0, 0, 0); o.rotation.set(-Math.PI / 2, 0, 0); this.wheel.add(o); }
  /** Put the steering wheel elsewhere: its middle, seen from the seat, and how far it is tipped up from lying flat, radians. */ reach(x: number, y: number, tip: number) { this.centre.set(x, y, 0); this.axis.set(-Math.sin(tip), Math.cos(tip), 0); this.up.set(Math.cos(tip), Math.sin(tip), 0); this.hold.position.copy(this.centre); this.hold.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(this.right, this.axis, this.right.clone().cross(this.axis))); }
  private wheel = new THREE.Group(); private go: THREE.Group; private stop: THREE.Group; private lever = new THREE.Group();
  constructor() {
    const std = (color: string, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness }), rubber = std('#17191b', 0.62), vinyl = std('#212427', 0.55), steel = std('#8d9296', 0.4, 0.7), dark = std('#2a2d30', 0.6, 0.3);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = this.root) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; to.add(q); return q; };
    const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, to: THREE.Object3D = this.root) => { const q = add(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 16), m, to); q.position.copy(a).add(b).multiplyScalar(0.5); q.quaternion.setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()); return q; };
    // Wheel: built flat with its face along +Y, then tilted. Its local x is the driver's right.
    const w = this.wheel, basis = new THREE.Matrix4().makeBasis(this.right, this.axis, this.right.clone().cross(this.axis)); const hold = this.hold = new THREE.Group(); hold.position.copy(this.centre); hold.quaternion.setFromRotationMatrix(basis); hold.add(w); this.root.add(hold);
    const rim = add(new THREE.TorusGeometry(WHEEL.radius, WHEEL.rim, 16, 72), rubber, w); rim.rotation.x = Math.PI / 2; for (const a of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) { /* Broad flat spokes, dished towards the hub. */ const l = WHEEL.radius - 0.03, m = add(new THREE.BoxGeometry(l, 0.009, 0.034), rubber, w); m.position.set(Math.cos(a) * (0.03 + l / 2), -0.011, Math.sin(a) * (0.03 + l / 2)); m.rotation.set(0, -a, 0.12, 'YXZ'); }
    add(new THREE.CylinderGeometry(0.036, 0.044, 0.034, 32), rubber, w).position.y = -0.016; add(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 24), this.button, w).position.y = 0.003;
    const foot = this.centre.clone().addScaledVector(this.axis, -0.62); foot.y = Math.max(foot.y, this.floor); rod(this.centre.clone().addScaledVector(this.axis, -0.03), foot, 0.021, dark); rod(this.centre.clone().addScaledVector(this.axis, -0.16), this.centre.clone().addScaledVector(this.axis, -0.34), 0.036, rubber);
    // Seat: cushion and back with rolled edges.
    const slab = (sx: number, sy: number, r: number, depth: number) => { const s = new THREE.Shape(), x = sx / 2 - r, y = sy / 2 - r; s.absarc(x, y, r, 0, Math.PI / 2, false); s.absarc(-x, y, r, Math.PI / 2, Math.PI, false); s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5, false); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2, false); const g = new THREE.ExtrudeGeometry(s, { depth: depth - 0.05, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.022, bevelSegments: 5, curveSegments: 8 }); g.translate(0, 0, -(depth - 0.05) / 2); return g; };
    const pan = add(slab(0.42, 0.46, 0.08, 0.1), vinyl); pan.rotation.x = Math.PI / 2; pan.position.set(0.02, -0.045, 0); const back = add(slab(0.43, 0.5, 0.1, 0.08), vinyl); back.rotation.set(0, Math.PI / 2, 0); const bg = new THREE.Group(); bg.add(back); bg.position.set(-0.2, 0.285, 0); bg.rotation.z = 0.16; this.root.add(bg);
    /* Pad at the open side, which keeps the driver on the seat. */ add(new THREE.CapsuleGeometry(0.045, 0.1, 6, 16).rotateZ(Math.PI / 2), vinyl).position.set(-0.08, 0.05, -0.29); rod(V(-0.08, -0.06, -0.26), V(-0.08, 0.03, -0.29), 0.012, dark);
    const base = add(new THREE.BoxGeometry(0.34, 0.2, 0.36), dark); base.position.set(0, -0.2, 0);
    const ribs = (g: THREE.Group, w: number, h: number, y: number) => { for (let i = 0; i < 5; i++) add(new THREE.BoxGeometry(0.004, h * 0.07, w * 0.92), dark, g).position.set(-0.008, y + (i - 2) * h * 0.18, 0); };
    // The brake hangs from above on a cranked arm, with a wide ribbed pad.
    const hung = (z: number, width: number, h: number) => { const g = new THREE.Group(), y = 0.075; g.position.set(0.7, this.floor + 0.03, z); add(new THREE.BoxGeometry(0.012, h, width), rubber, g).position.y = y; ribs(g, width, h, y); rod(V(0.008, y, 0), V(0.05, 0.17, 0), 0.008, dark, g); rod(V(0.05, 0.17, 0), V(0.1, 0.36, 0), 0.008, dark, g); this.root.add(g); return g; };
    const pedal = (z: number, width: number, h: number) => { const g = new THREE.Group(); g.position.set(0.7, this.floor + 0.03, z); const p = add(new THREE.BoxGeometry(0.012, h, width), rubber, g); p.position.y = h / 2 + 0.03; ribs(g, width, h, h / 2 + 0.03); rod(V(0.02, 0, 0), V(0.012, h * 0.7, 0), 0.007, steel, g); this.root.add(g); return g; };
    this.go = pedal(0.16, 0.06, 0.17); this.stop = hung(0.05, 0.09, 0.06); this.lever.position.set(0.47, -0.08, 0.32); rod(V(), this.knob.clone().sub(this.lever.position), 0.007, steel, this.lever); { /* Shift lever with a T handle, as in a car with an automatic, standing in a slotted plate. */ const t = add(new THREE.CapsuleGeometry(0.0145, 0.05, 6, 16).rotateX(Math.PI / 2), rubber, this.lever); t.position.copy(this.knob).sub(this.lever.position); add(new THREE.BoxGeometry(0.15, 0.008, 0.1), steel).position.set(0.48, -0.077, 0.32); add(new THREE.BoxGeometry(0.11, 0.004, 0.018), rubber).position.set(0.48, -0.0715, 0.32); }
    // Hand brake beside the seat: a bar with a knurled grip.
    { const a = V(0.12, -0.2, 0.27), b = V(0.27, 0.0, 0.27); rod(a, b, 0.009, steel); rod(b.clone().lerp(a, 0.32), b, 0.0145, rubber); add(new THREE.BoxGeometry(0.14, 0.07, 0.03), dark).position.set(0.12, -0.2, 0.27); }
    add(new THREE.BoxGeometry(0.12, 0.22, 0.08), dark).position.set(0.48, -0.19, 0.32); this.root.add(this.lever);
    for (const g of [this.root, this.wheel, this.go, this.stop, this.lever]) fuse(g);
  }
  /** Set the lever, and with it the knob that the hand holds. */
  setLever(tilt: number) { if (tilt === this.tilt && this.lever.rotation.z === -tilt) return; this.tilt = tilt; this.lever.rotation.z = -tilt; const p = this.lever.position, x = this.rest.x - p.x, y = this.rest.y - p.y, c = Math.cos(tilt), s = Math.sin(tilt); this.knob.set(p.x + x * c + y * s, p.y - x * s + y * c, this.rest.z); }
  get leverTilt() { return this.tilt; }
  update(turn: number, s: { drive: number; brake: number }) { this.wheel.rotation.y = turn; this.go.rotation.z = -0.62 + 0.3 * Math.abs(s.drive) + 0.32; this.stop.rotation.z = -0.35 - s.brake * 0.2; }
}
