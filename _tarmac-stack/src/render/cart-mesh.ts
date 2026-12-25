import * as THREE from 'three';
import { OUTLET, type Aircraft } from '../engine/index.ts';
import { std } from './aircraft-mesh.ts';
import { Kit, V, roadWheel, tag } from './tug-mesh.ts';

const WHITE = tag(std('#eceeed', 0.42, 0.05), 'paint'), DARK = tag(std('#25282b', 0.6, 0.25), 'plain'), RED = tag(std('#c8321f', 0.5), 'paint'), STEEL = tag(std('#c2c7ca', 0.32, 0.7), 'metal'), RUBBER = tag(std('#161718', 0.9), 'rubber'), BLUE = tag(std('#1559b8', 0.4, 0.08), 'paint'), EDGE = tag(std('#0e4391', 0.5, 0.05), 'paint'), LABEL = tag(std('#e9ecee', 0.6), 'paint');
const AMBER = tag(new THREE.MeshBasicMaterial({ color: '#ff9f1c' }), 'glass'), TAIL = tag(new THREE.MeshBasicMaterial({ color: '#b3141a' }), 'glass');

/** Blue generator on its trailer. The front axle turns with the drawbar. */
export class CartMesh {
  readonly root = new THREE.Group(); private front = new THREE.Group(); readonly wheels: { m: THREE.Object3D; r: number }[] = []; private roll = 0; private last = { x: 0, z: 0 }; private coil = new THREE.Group(); private needles: THREE.Group[] = []; private lamp = new THREE.MeshBasicMaterial({ color: '#3a1512' });
  /** Not used: a cart has no nose strut that nods. */ nod = 0;
  constructor(readonly a: Aircraft) {
    const s = a.spec, k = new Kit(), r = s.gear.mainR, x0 = -0.36, x1 = 1.96, y0 = 0.62, y1 = 1.72, z = 0.52;
    // Trailer: side rails, cross members and a plate.
    for (const e of [-1, 1]) k.slab(DARK, [[-0.5, 0.44], [2.2, 0.44], [2.2, 0.56], [-0.5, 0.56]], e * 0.5 - 0.05, e * 0.5 + 0.05, 0.008); for (const x of [-0.46, 0.4, 1.2, 2.16]) k.box(DARK, x - 0.04, x + 0.04, 0.45, 0.55, -0.62, 0.62); k.box(DARK, -0.44, 2.14, 0.56, 0.6, -0.56, 0.56); k.box(DARK, -0.14, 0.14, 0.3, 0.45, -0.3, 0.3); k.rod(DARK, 0.035, V(0, r, -s.track / 2), V(0, r, s.track / 2), 10); k.rod(DARK, 0.17, V(s.wheelbase, 0.38, 0), V(s.wheelbase, 0.45, 0), 24);
    // Cabinet: body, darker base and roof lip, doors, louvres at the engine end.
    k.slab(BLUE, [[x0, y0 + 0.07], [x1, y0 + 0.07], [x1, y1], [x0, y1]], -z, z, 0.02); k.box(EDGE, x0 + 0.01, x1 - 0.01, 0.6, y0 + 0.08, -z + 0.01, z - 0.01); k.slab(BLUE, [[x0 - 0.02, y1 - 0.02], [x1 + 0.02, y1 - 0.02], [x1 + 0.02, y1 + 0.025], [x0 - 0.02, y1 + 0.025]], -z - 0.02, z + 0.02, 0.01);
    for (const e of [-1, 1]) {
      const at = (m: THREE.Material, a0: number, a1: number, b0: number, b1: number, out = 0.006) => k.box(m, a0, a1, b0, b1, Math.min(e * (z - 0.01), e * (z + out)), Math.max(e * (z - 0.01), e * (z + out)));
      for (const x of [0.36, 1.06]) at(EDGE, x - 0.006, x + 0.006, y0 + 0.1, y1 - 0.05, 0.002); for (const x of [0.27, 0.97]) { at(STEEL, x - 0.02, x + 0.02, 1.13, 1.25, 0.018); at(DARK, x - 0.03, x + 0.03, 1.1, 1.28, 0.004); }
      for (let i = 0; i < 8; i++) k.add(EDGE, new THREE.BoxGeometry(0.66, 0.012, 0.06).rotateX(e * 0.6).translate(1.5, 0.84 + i * 0.1, e * (z + 0.004)));
      at(LABEL, 0.45, 0.95, 1.48, 1.6); at(LABEL, -0.2, 0.0, 1.3, 1.46); for (const x of [x0 + 0.09, x1 - 0.09]) at(AMBER, x - 0.05, x + 0.05, y1 - 0.09, y1 - 0.04, 0.014); at(AMBER, 2.02, 2.12, 0.47, 0.52, -0.5); k.box(AMBER, 2.02, 2.12, 0.475, 0.52, e * 0.553 - 0.006, e * 0.553 + 0.006); k.box(TAIL, -0.515, -0.5, 0.47, 0.53, e * 0.5 - 0.05, e * 0.5 + 0.05);
    }
    for (let i = 0; i < 9; i++) k.add(EDGE, new THREE.BoxGeometry(0.05, 0.012, 0.82).rotateZ(-0.6).translate(x1 + 0.004, 0.8 + i * 0.095, 0));
    // Roof: lifting eye and exhaust. Back: control panel and the hooks for the cable.
    k.box(STEEL, 0.72, 0.88, y1 + 0.02, y1 + 0.035, -0.06, 0.06); k.add(STEEL, new THREE.TorusGeometry(0.045, 0.011, 8, 20).translate(0.8, y1 + 0.075, 0)); k.rod(DARK, 0.035, V(1.72, y1, 0.3), V(1.72, y1 + 0.17, 0.3), 14); k.rod(DARK, 0.045, V(1.72, y1 + 0.17, 0.3), V(1.68, y1 + 0.21, 0.3), 14);
    k.box(DARK, x0 - 0.02, x0 + 0.01, 1.18, 1.58, -0.36, 0.36); for (const q of [-0.22, 0, 0.22]) { k.rod(STEEL, 0.068, V(x0 - 0.015, 1.44, q), V(x0 - 0.028, 1.44, q), 24); k.rod(LABEL, 0.058, V(x0 - 0.02, 1.44, q), V(x0 - 0.031, 1.44, q), 24); const n = new THREE.Group(); n.position.set(x0 - 0.032, 1.44, q); const b = new Kit(); b.box(RED, -0.002, 0.002, -0.008, 0.046, -0.004, 0.004); b.build(n); n.userData.moves = true; n.rotation.x = -1.1; this.root.add(n); this.needles.push(n); } for (const q of [-0.2, -0.07, 0.06]) k.rod(RED, 0.016, V(x0 - 0.01, 1.27, q), V(x0 - 0.035, 1.27, q), 12);
    k.rod(this.lamp, 0.024, V(x0 - 0.01, 1.27, 0.2), V(x0 - 0.036, 1.27, 0.2), 14); k.rod(DARK, 0.05, V(x0, OUTLET.y, OUTLET.z), V(x0 - 0.07, OUTLET.y, OUTLET.z), 16); for (const q of [-0.3, 0.3]) k.rod(STEEL, 0.012, V(x0, 1.06, q), V(x0 - 0.12, 1.08, q), 8);
    k.build(this.root);
    // Cable hung in loops while it is not in use.
    const c = new Kit(); for (const q of [-0.3, 0.3]) for (let i = 0; i < 4; i++) c.add(RUBBER, new THREE.TorusGeometry(0.16 + i * 0.008, 0.017, 8, 28).scale(0.72, 1.15, 1).rotateY(Math.PI / 2 + (i - 1.5) * 0.05).translate(x0 - 0.045 - i * 0.022, 0.9, q)); c.build(this.coil); this.coil.userData.moves = true; this.root.add(this.coil);
    this.front.position.set(s.wheelbase, 0, 0); this.root.add(this.front); const f = new Kit(); f.rod(DARK, 0.035, V(0, r, -s.track / 2), V(0, r, s.track / 2), 10); f.box(DARK, -0.07, 0.07, r, 0.38, -0.16, 0.16); for (const e of [-1, 1]) f.rod(DARK, 0.022, V(0, r, e * 0.3), V(0.42, r, 0), 10); f.build(this.front);
    for (const x of [0, 1]) for (const e of [-1, 1]) { const w = roadWheel(r, 0.17, e, WHITE); w.userData.moves = true; w.position.set(0, r, e * s.track / 2); (x ? this.front : this.root).add(w); this.wheels.push({ m: w, r }); } this.front.userData.moves = true;
    this.last = { x: a.pose.x, z: a.pose.z };
  }
  /** The set is running, and its cable is off the hooks. */ set live(on: boolean) { this.lamp.color.set(on ? '#3dff7a' : '#3a1512'); }
  /** The three dials, 0 to 1. */ gauges(...v: number[]) { this.needles.forEach((n, i) => { n.rotation.x = -1.1 + 2.2 * Math.min(1, Math.max(0, v[i] ?? 0)); }); }
  set cable(out: boolean) { this.coil.visible = !out; }
  update(_caster = 0) {
    const b = this.a.body, p = this.a.pose, d = (p.x - this.last.x) * Math.cos(p.yaw) - (p.z - this.last.z) * Math.sin(p.yaw); this.last = { x: p.x, z: p.z }; this.roll -= d / this.a.spec.gear.mainR;
    this.root.position.set(b.pos.x, b.pos.y, b.pos.z); this.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); this.front.rotation.y = this.a.steer; for (const w of this.wheels) w.m.rotation.z = this.roll;
  }
}
