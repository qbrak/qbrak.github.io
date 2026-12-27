import * as THREE from 'three';
import { Bag, label, std } from './bag.ts';
import { CART, OUTLET, type Trailer } from './trailer.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The hand pump's pivot and the waste valve, in the cart's frame. */
export const PUMP = { x: -0.05, y: 0.98, z: 0 }, VALVE = { x: -0.93, y: 0.46, z: 0 };

const as = (m: THREE.MeshStandardMaterial, finish: string) => { m.userData.finish = finish; return m; };

/** The lav cart: a white waste tank at the back, a blue tank in front, a hand pump between them, and a cradle for the hose. */
export class CartMesh {
  readonly root = new THREE.Group(); private front = new THREE.Group(); private wheels: THREE.Object3D[] = []; private lever = new THREE.Group(); private tap = new THREE.Group(); private coil = new THREE.Group(); private level: THREE.Mesh; private blue: THREE.Mesh; readonly bucket = new THREE.Group();
  /** Pump handle, 0 up to 1 down, and the valve's handle, 0 shut to 1 open. */ pump = 0; valve = 0;
  constructor() {
    const b = new Bag(), frame = std('#33383a', 0.6, 0.3), tank = as(std('#d9d6c9', 0.5), 'plain'), blueTank = as(std('#2a63ad', 0.45), 'plain'), steel = std('#c4c9cc', 0.3, 0.75), rubber = std('#17181a', 0.9), red = as(std('#c5301f', 0.5), 'paint'), yellow = as(std('#e0ad12', 0.5), 'paint'), black = std('#1d2022', 0.7), L = CART.length, W = CART.width, r = CART.wheelR;
    // Frame, deck and a bumper all round at the height of a shin.
    for (const z of [-0.42, 0.42]) b.box(frame, L, 0.08, 0.06, [0, 0.34, z]); for (const x of [-L / 2 + 0.03, -0.3, 0.35, L / 2 - 0.03]) b.box(frame, 0.06, 0.08, 0.9, [x, 0.34, 0]); b.box(frame, L, 0.03, W * 0.9, [0, 0.39, 0]); for (const z of [-1, 1]) b.box(yellow, L, 0.05, 0.03, [0, 0.38, z * W / 2 - z * 0.015]);
    // Tanks of moulded plastic, with ribs, lids and steel straps.
    b.box(tank, 0.98, 0.66, 1.0, [-0.46, 0.75, 0], 0.09); b.box(blueTank, 0.62, 0.56, 1.0, [0.62, 0.7, 0], 0.08); /* Ribs stiffen the walls, and a step runs round the foot. */
    b.box(tank, 1.0, 0.05, 1.02, [-0.46, 0.452, 0], 0.02); b.box(blueTank, 0.64, 0.05, 1.02, [0.62, 0.448, 0], 0.02); for (const y of [0.56, 0.68, 0.8, 0.92]) b.box(tank, 0.05, 0.035, 0.74, [-0.945, y, 0], 0.015); for (const y of [0.54, 0.66, 0.78, 0.88]) b.box(blueTank, 0.05, 0.035, 0.74, [0.925, y, 0], 0.015); for (const z of [-0.32, 0, 0.32]) b.box(blueTank, 0.44, 0.03, 0.05, [0.62, 0.984, z], 0.012); for (const x of [-0.72, -0.2]) { b.box(steel, 0.05, 0.012, 1.02, [x, 1.084, 0]); for (const z of [-1, 1]) b.box(steel, 0.05, 0.66, 0.01, [x, 0.75, z * 0.505]); }
    b.rod(red, 0.12, [-0.46, 1.07, 0.2], [-0.46, 1.12, 0.2], 24); b.rod(black, 0.09, [0.68, 0.97, 0.16], [0.68, 1.025, 0.16], 24); b.rod(black, 0.03, [0.68, 1.02, 0.16], [0.68, 1.045, 0.16], 12); b.box(red, 0.18, 0.03, 0.03, [-0.46, 1.135, 0.2]);
    // Lamps, reflectors and black and yellow boards at the back, a hand rail over the front tank, and a grey hose from the pump into the blue one.
    for (const z of [-1, 1]) { b.box(red, 0.02, 0.06, 0.1, [-L / 2 - 0.012, 0.345, z * 0.4], 0.008); for (const x of [-0.95, 0.95]) b.rod(as(std('#d9822b', 0.3), 'paint'), 0.022, [x, 0.34, z * 0.448], [x, 0.34, z * 0.458], 14); b.rod(steel, 0.012, [0.4, 0.94, z * 0.42], [0.4, 1.1, z * 0.42]); b.rod(steel, 0.012, [0.86, 0.94, z * 0.42], [0.86, 1.1, z * 0.42]); b.rod(steel, 0.012, [0.388, 1.1, z * 0.42], [0.872, 1.1, z * 0.42]); }
    b.add(rubber, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(PUMP.x + 0.15, 0.9, 0.05), V(PUMP.x + 0.2, 0.96, 0.2), V(0.3, 1.08, 0.3), V(0.42, 1.07, 0.3), V(0.45, 0.97, 0.3)]), 20, 0.022, 10));
    // Pump body between the tanks, and the fill line's reel of loops on the near side.
    b.rod(steel, 0.06, [PUMP.x + 0.15, 0.4, 0], [PUMP.x + 0.15, 0.96, 0], 20); b.box(steel, 0.12, 0.1, 0.1, [PUMP.x + 0.15, 0.98, 0]);
    // Outlet at the back: pipe, gate valve and the end that takes the hose.
    b.rod(steel, 0.055, [-0.9, OUTLET.y, 0], [OUTLET.x, OUTLET.y, 0], 20); b.box(red, 0.07, 0.15, 0.15, [VALVE.x, OUTLET.y, 0], 0.012); b.rod(steel, 0.068, [OUTLET.x + 0.04, OUTLET.y, 0], [OUTLET.x, OUTLET.y, 0], 24);
    // Cradle for the hose along the top.
    for (const x of [-0.85, -0.1]) { b.rod(steel, 0.013, [x, 1.08, -0.44], [x, 1.26, -0.44]); b.rod(steel, 0.013, [x, 1.08, -0.16], [x, 1.26, -0.16]); }
    for (const x of [-CART.wheelbase / 2]) b.rod(frame, 0.025, [x, r, -CART.track / 2], [x, r, CART.track / 2]);
    // How full the waste tank is shows through its side.
    for (const [x, h] of [[-0.9, 0.56], [0.85, 0.44]]) for (const z of [-1, 1]) { b.box(black, 0.07, h + 0.05, 0.006, [x, 0.46 + h / 2, z * 0.5025]); for (const y of [0.445, 0.475 + h]) b.box(steel, 0.075, 0.02, 0.016, [x, y, z * 0.506]); }
    b.into(this.root); const strip = (x: number, h: number, c: string) => { const g = new THREE.BoxGeometry(0.032, h, 1.017); g.translate(0, h / 2, 0); const m = new THREE.Mesh(g, std(c, 0.35)); m.position.set(x, 0.46, 0); this.root.add(m); return m; }; this.level = strip(-0.9, 0.56, '#5b6a3c'); this.blue = strip(0.85, 0.44, '#0d3f94');
    for (const z of [-1, 1]) { const a = label(['LAV 1'], 0.36, 0.15, '#c5301f', '#d9d6c9'), c = label(['WASTE', 'not your lunch'], 0.44, 0.17), d = label(['BLUE JUICE', 'do not drink'], 0.42, 0.17, '#ffffff', '#1d57a6'); a.position.set(-0.46, 0.93, z * 0.512); c.position.set(-0.46, 0.68, z * 0.512); d.position.set(0.58, 0.74, z * 0.503); for (const q of [a, c, d]) { if (z < 0) q.rotation.y = Math.PI; this.root.add(q); } }
    // Pump handle: a long bar with a grip.
    const h = new Bag(); h.rod(steel, 0.016, [0.14, 0, 0], [-0.42, 0.14, 0]); h.rod(rubber, 0.024, [-0.3, 0.11, 0], [-0.44, 0.145, 0]); h.into(this.lever); this.lever.position.set(PUMP.x + 0.02, PUMP.y + 0.09, 0); this.root.add(this.lever);
    const t = new Bag(); t.rod(steel, 0.012, [0, 0, 0], [0, 0.1, 0]); t.rod(red, 0.02, [0, 0.1, -0.07], [0, 0.1, 0.07]); t.into(this.tap); this.tap.position.set(VALVE.x, OUTLET.y + 0.08, 0); this.root.add(this.tap);
    const c = new Bag(); for (let i = 0; i < 3; i++) c.rod(rubber, 0.045, [-0.98, 1.13 + (i === 2 ? 0.085 : 0), -0.36 + (i % 2) * 0.1 + (i === 2 ? 0.05 : 0)], [0.1, 1.13 + (i === 2 ? 0.085 : 0), -0.36 + (i % 2) * 0.1 + (i === 2 ? 0.05 : 0)], 14); c.rod(steel, 0.062, [0.1, 1.13, -0.36], [0.22, 1.13, -0.36], 24); c.into(this.coil); this.root.add(this.coil);
    // Drawbar and front axle turn together.
    const f = new Bag(); f.rod(frame, 0.025, [0, r, -CART.track / 2], [0, r, CART.track / 2]); f.box(frame, 0.12, 0.12, 0.3, [0, 0.27, 0]); for (const z of [-0.2, 0.2]) f.rod(frame, 0.02, [0.02, r + 0.03, z], [0.6, 0.36, 0]); f.rod(frame, 0.022, [0.58, 0.355, 0], [CART.bar - 0.05, 0.45, 0]); f.add(steel, new THREE.TorusGeometry(0.045, 0.014, 10, 28).rotateX(Math.PI / 2).translate(CART.bar, 0.45, 0)); f.into(this.front); this.front.position.x = CART.wheelbase / 2; this.root.add(this.front);
    for (const x of [0, 1]) for (const z of [-1, 1]) { const w = new Bag(), g = new THREE.Group(); w.add(rubber, new THREE.LatheGeometry([[0.5, -0.05], [0.93, -0.056], [0.985, -0.048], [1, -0.034], [1, 0.034], [0.985, 0.048], [0.93, 0.056], [0.5, 0.05]].map(([q, y]) => new THREE.Vector2(q * r, y)), 32).rotateX(Math.PI / 2)); /* A pressed yellow rim with a dished face, five bolts and a cap. */ for (const e of [-1, 1]) { w.add(yellow, new THREE.LatheGeometry([[0.001, 0.036], [0.16, 0.036], [0.2, 0.026], [0.42, 0.026], [0.5, 0.05], [0.56, 0.058], [0.6, 0.055]].map(([q, y]) => new THREE.Vector2(q * r, y)).reverse(), 28).rotateX(e * Math.PI / 2)); w.rod(steel, 0.024, [0, 0, e * 0.03], [0, 0, e * 0.066], 14); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; w.rod(steel, 0.007, [Math.cos(a) * r * 0.31, Math.sin(a) * r * 0.31, e * 0.02], [Math.cos(a) * r * 0.31, Math.sin(a) * r * 0.31, e * 0.036], 6); } } w.into(g); g.position.set(x ? 0 : -CART.wheelbase / 2, r, z * CART.track / 2); (x ? this.front : this.root).add(g); this.wheels.push(g); }
    const k = new Bag(); k.add(std('#d2482f', 0.6, 0, { side: THREE.DoubleSide }), new THREE.CylinderGeometry(0.16, 0.12, 0.26, 24, 1, true).translate(0, 0.13, 0)); k.rod(std('#a53422'), 0.12, [0, 0.004, 0], [0, 0.012, 0], 24); k.add(steel, new THREE.TorusGeometry(0.16, 0.006, 8, 28, Math.PI).translate(0, 0.25, 0)); k.into(this.bucket); this.bucket.visible = false;
    /* These move by themselves, so nobody may join them to the rest. */ for (const o of [this.front, this.lever, this.tap, this.coil, this.level, this.blue, ...this.wheels]) o.userData.moves = true;
  }
  /** The hose is out of its cradle. */ set hoseOut(on: boolean) { this.coil.visible = !on; }
  at(p: { x: number; y: number; z: number }) { this.root.updateMatrixWorld(); return this.root.localToWorld(V(p.x, p.y, p.z)); }
  /** Draw it where the cart is. */
  place(t: Trailer) { const p = t.pose; this.root.position.set(p.x, 0, p.z); this.root.rotation.y = p.yaw; this.front.rotation.y = t.steer; for (const w of this.wheels) w.rotation.z = -t.rolled / CART.wheelR; }
  update(t: Trailer, waste: number, blue: number, dt: number) {
    this.place(t);
    this.level.scale.y = Math.max(0.01, Math.min(1, waste / CART.holds)); this.blue.scale.y = Math.max(0.01, Math.min(1, blue / CART.blue)); const k = 1 - Math.exp(-dt * 14); this.lever.rotation.z += (0.5 * this.pump - 0.25 - this.lever.rotation.z) * k; this.tap.rotation.y += (this.valve * Math.PI / 2 - this.tap.rotation.y) * k;
  }
}
