import * as THREE from 'three';
import { OUTLET, type Aircraft } from '../engine/index.ts';
import { std } from './aircraft-mesh.ts';
import { Kit, V, roadWheel, tag } from './tug-mesh.ts';
import { drawEmblem } from './sign.ts';

const WHITE = tag(std('#eceeed', 0.42, 0.05), 'paint'), DARK = tag(std('#25282b', 0.6, 0.25), 'plain'), RED = tag(std('#c8321f', 0.5), 'paint'), STEEL = tag(std('#c2c7ca', 0.32, 0.7), 'metal'), RUBBER = tag(std('#161718', 0.9), 'rubber'), BLUE = tag(std('#1559b8', 0.4, 0.08), 'paint'), EDGE = tag(std('#0e4391', 0.5, 0.05), 'paint'), LABEL = tag(std('#e9ecee', 0.6), 'paint');
/** Reflectors, not lamps: they join the rest. */ const AMBER = tag(std('#e58a18', 0.3), 'paint'), TAIL = tag(std('#b3141a', 0.3), 'paint'), YELLOW = tag(std('#e0ad12', 0.5), 'paint');
/** Where the words are in the picture: the big plate, the warning, and the strip over the dials. In its pixels, from the top left. */ const PLATE = [0, 0, 512, 205], WARN = [0, 212, 280, 432], STRIP = [0, 440, 512, 508]; let art: THREE.MeshStandardMaterial | null = null;
function words() {
  if (art) return art; art = tag(std('#ffffff', 0.45), 'paint'); if (typeof document === 'undefined') return art; const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!, say = (t: string, x: number, y: number, size: number, w: number, color = '#1b2320') => { g.fillStyle = color; g.font = `bold ${size}px Arial, sans-serif`; g.fillText(t, x, y, w); }; g.textAlign = 'center';
  g.fillStyle = '#e9ecee'; g.fillRect(0, 0, 512, 212); drawEmblem(g, 98, 102, 88); say('POWER 1', 348, 90, 72, 300, '#0e4391'); say('28 V DC', 348, 140, 40, 300); say('115 V 400 Hz', 348, 184, 40, 300);
  g.fillStyle = '#e0ad12'; g.fillRect(0, 212, 280, 228); g.fillStyle = '#1b2320'; g.beginPath(); g.moveTo(140, 226); g.lineTo(222, 360); g.lineTo(58, 360); g.fill(); g.fillStyle = '#e0ad12'; g.beginPath(); g.moveTo(150, 254); g.lineTo(116, 312); g.lineTo(138, 312); g.lineTo(124, 350); g.lineTo(166, 296); g.lineTo(143, 296); g.fill(); say('HIGH CURRENT', 140, 392, 32, 256); say('switch off first', 140, 422, 27, 256);
  g.fillStyle = '#0e4391'; g.fillRect(0, 440, 512, 72); say('VOLTS', 98, 492, 44, 150, '#e9ecee'); say('HERTZ', 256, 492, 44, 150, '#e9ecee'); say('AMPS', 414, 492, 44, 150, '#e9ecee'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; art.map = t; return art;
}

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
      /* A pale line along the foot, hinges, and pockets in the frame for a fork lift. */ at(LABEL, x0 + 0.03, x1 - 0.03, 0.735, 0.76, 0.003); for (const x of [0.385, 1.085]) for (const y of [0.88, 1.36]) k.rod(STEEL, 0.011, V(x, y, e * (z + 0.008)), V(x, y + 0.09, e * (z + 0.008)), 10); for (const x of [0.62, 1.0]) { k.box(YELLOW, x - 0.09, x + 0.09, 0.448, 0.552, e * 0.5535 - 0.0035, e * 0.5535 + 0.0035); k.box(RUBBER, x - 0.07, x + 0.07, 0.466, 0.534, e * 0.559 - 0.003, e * 0.559 + 0.003); }
      /* A mudguard over every wheel. */ for (const x of [0, s.wheelbase]) { const o = (a: number, R: number): [number, number] => [x + Math.cos(a) * R, r + Math.sin(a) * R], w = [...Array(9)].map((_, i) => 0.62 + i * (Math.PI - 1.24) / 8); k.slab(DARK, [...w.map(a => o(a, r + 0.06)), ...w.reverse().map(a => o(a, r + 0.045))], e * s.track / 2 - 0.1, e * s.track / 2 + 0.1, 0.004); } for (const x of [x0 + 0.09, x1 - 0.09]) at(AMBER, x - 0.05, x + 0.05, y1 - 0.09, y1 - 0.04, 0.014); at(AMBER, 2.02, 2.12, 0.47, 0.52, -0.5); k.box(AMBER, 2.02, 2.12, 0.475, 0.52, e * 0.553 - 0.006, e * 0.553 + 0.006); k.box(TAIL, -0.515, -0.5, 0.47, 0.53, e * 0.5 - 0.05, e * 0.5 + 0.05);
    }
    for (let i = 0; i < 9; i++) k.add(EDGE, new THREE.BoxGeometry(0.05, 0.012, 0.82).rotateZ(-0.6).translate(x1 + 0.004, 0.8 + i * 0.095, 0));
    // A frame round the louvres at the engine end, and corner posts of bent steel.
    for (const e of [-1, 1]) { k.box(EDGE, x1 - 0.002, x1 + 0.012, 0.76, 1.64, e * 0.44 - 0.012, e * 0.44 + 0.012); for (const x of [x0, x1]) k.rod(EDGE, 0.016, V(x + (x < 0 ? 0.008 : -0.008), y0 + 0.08, e * (z - 0.008)), V(x + (x < 0 ? 0.008 : -0.008), y1 - 0.025, e * (z - 0.008)), 10); } for (const y of [0.76, 1.64]) k.box(EDGE, x1 - 0.002, x1 + 0.012, y - 0.012, y + 0.012, -0.43, 0.43);
    // The filler cap, a rain flap on the exhaust, and the big red button beside the dials.
    k.rod(STEEL, 0.05, V(0.05, y1 + 0.02, -0.3), V(0.05, y1 + 0.05, -0.3), 20); k.rod(DARK, 0.032, V(0.05, y1 + 0.05, -0.3), V(0.05, y1 + 0.07, -0.3), 16); k.box(YELLOW, x0 - 0.008, x0 + 0.01, 1.2, 1.33, 0.385, 0.49); k.rod(STEEL, 0.018, V(x0 - 0.006, 1.265, 0.4375), V(x0 - 0.03, 1.265, 0.4375), 12); k.rod(RED, 0.034, V(x0 - 0.028, 1.265, 0.4375), V(x0 - 0.045, 1.265, 0.4375), 20);
    // Roof: lifting eye and exhaust. Back: control panel and the hooks for the cable.
    k.box(STEEL, 0.72, 0.88, y1 + 0.02, y1 + 0.035, -0.06, 0.06); k.add(STEEL, new THREE.TorusGeometry(0.045, 0.011, 8, 20).translate(0.8, y1 + 0.075, 0)); k.rod(DARK, 0.035, V(1.72, y1, 0.3), V(1.72, y1 + 0.17, 0.3), 14); k.rod(DARK, 0.045, V(1.72, y1 + 0.17, 0.3), V(1.68, y1 + 0.21, 0.3), 14);
    k.box(DARK, x0 - 0.02, x0 + 0.01, 1.18, 1.58, -0.36, 0.36); for (const q of [-0.22, 0, 0.22]) { k.rod(STEEL, 0.068, V(x0 - 0.015, 1.44, q), V(x0 - 0.028, 1.44, q), 24); k.rod(LABEL, 0.058, V(x0 - 0.02, 1.44, q), V(x0 - 0.031, 1.44, q), 24); const n = new THREE.Group(); n.position.set(x0 - 0.032, 1.44, q); const b = new Kit(); b.box(RED, -0.002, 0.002, -0.008, 0.046, -0.004, 0.004); b.build(n); n.userData.moves = true; n.rotation.x = -1.1; this.root.add(n); this.needles.push(n); } for (const q of [-0.2, -0.07, 0.06]) k.rod(RED, 0.016, V(x0 - 0.01, 1.27, q), V(x0 - 0.035, 1.27, q), 12);
    k.rod(this.lamp, 0.024, V(x0 - 0.01, 1.27, 0.2), V(x0 - 0.036, 1.27, 0.2), 14); k.rod(DARK, 0.05, V(x0, OUTLET.y, OUTLET.z), V(x0 - 0.07, OUTLET.y, OUTLET.z), 16); for (const q of [-0.3, 0.3]) k.rod(STEEL, 0.012, V(x0, 1.06, q), V(x0 - 0.12, 1.08, q), 8);
    k.build(this.root); { const pos: number[] = [], uv: number[] = [], sign = (a: THREE.Vector3, b: THREE.Vector3, h: number, [u0, v0, u1, v1]: number[]) => { const p = [a, b, b.clone().setY(b.y + h), a.clone().setY(a.y + h)], t = [[u0, v1], [u1, v1], [u1, v0], [u0, v0]]; for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i].toArray()); uv.push(t[i][0] / 512, 1 - t[i][1] / 512); } };
      for (const e of [-1, 1]) { const Z = e * (z + 0.008); sign(V(0.71 - e * 0.28, 1.42, Z), V(0.71 + e * 0.28, 1.42, Z), 0.224, PLATE); sign(V(-0.1 - e * 0.14, 1.3, Z), V(-0.1 + e * 0.14, 1.3, Z), 0.22, WARN); } sign(V(x0 - 0.008, 1.61, -0.33), V(x0 - 0.008, 1.61, 0.33), 0.0877, STRIP); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); const m = new THREE.Mesh(g, words()); m.name = 'cart words'; m.receiveShadow = true; this.root.add(m); }
    // Cable hung in loops while it is not in use.
    const c = new Kit(); for (const q of [-0.3, 0.3]) for (let i = 0; i < 4; i++) c.add(RUBBER, new THREE.TorusGeometry(0.16 + i * 0.008, 0.017, 8, 28).scale(0.72, 1.15, 1).rotateY(Math.PI / 2 + (i - 1.5) * 0.05).translate(x0 - 0.045 - i * 0.022, 0.9, q)); c.build(this.coil); this.coil.userData.moves = true; this.root.add(this.coil);
    this.front.position.set(s.wheelbase, 0, 0); this.root.add(this.front); const f = new Kit(); f.rod(DARK, 0.035, V(0, r, -s.track / 2), V(0, r, s.track / 2), 10); f.box(DARK, -0.07, 0.07, r, 0.38, -0.16, 0.16); for (const e of [-1, 1]) f.rod(DARK, 0.022, V(0, r, e * 0.3), V(0.42, r, 0), 10); f.build(this.front);
    for (const x of [0, 1]) for (const e of [-1, 1]) { const w = roadWheel(r, 0.17, e, WHITE); w.userData.moves = true; w.position.set(0, r, e * s.track / 2); (x ? this.front : this.root).add(w); this.wheels.push({ m: w, r }); } this.front.userData.moves = true;
    this.last = { x: a.pose.x, z: a.pose.z };
  }
  /** The set is running, and its cable is off the hooks. */ set live(on: boolean) { this.lamp.color.set(on ? '#3dff7a' : '#3a1512'); }
  /** The three dials, 0 to 1: volts, hertz and amps, as the strip over them says. */ gauges(...v: number[]) { this.needles.forEach((n, i) => { n.rotation.x = -1.1 + 2.2 * Math.min(1, Math.max(0, v[i] ?? 0)); }); }
  set cable(out: boolean) { this.coil.visible = !out; }
  update(_caster = 0) {
    const b = this.a.body, p = this.a.pose, d = (p.x - this.last.x) * Math.cos(p.yaw) - (p.z - this.last.z) * Math.sin(p.yaw); this.last = { x: p.x, z: p.z }; this.roll -= d / this.a.spec.gear.mainR;
    this.root.position.set(b.pos.x, b.pos.y, b.pos.z); this.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); this.front.rotation.y = this.a.steer; for (const w of this.wheels) w.m.rotation.z = this.roll;
  }
}
