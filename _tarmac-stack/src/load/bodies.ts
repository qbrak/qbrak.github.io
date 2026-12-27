import * as THREE from 'three';
import { Cockpit } from '../render/cockpit.ts';
import { Dash } from '../render/dash.ts';
import { LENS } from '../render/headlights.ts';
import { std } from '../render/aircraft-mesh.ts';
import { BLACK, Kit, STEEL, TYRE, V, YELLOW, dark, tag } from '../render/tug-mesh.ts';
import { arc, type P2 } from '../render/slab.ts';
import { BELT, SPECS } from './gear.ts';
import { CART } from './train.ts';

/** Bodywork of the belt loader, the bag tug and the catering truck: x ahead, y up, z right, metres, origin on the ground at the middle. What moves by itself is in `mesh.ts`. */
export const WHITE = tag(std('#e9e8e2', 0.4), 'paint'), WINE = tag(std('#6b1f2c', 0.4), 'paint'), GREY = tag(std('#7d8385', 0.6), 'plain'), DECK = tag(std('#3f4446', 0.8), 'plain'), TRIM = tag(std('#b7bbb8', 0.7), 'plain');
export const AMBER = tag(std('#d9690c', 0.3), 'plain'), RED = tag(std('#a01812', 0.3), 'plain');
type M = THREE.Material;
/** The big panels throw a shadow on the ground as well, not only the black parts. */ const whole = (k: Kit, g: THREE.Group) => { k.build(g); for (const o of g.children as THREE.Mesh[]) if (BIG.has(o.material as M)) o.castShadow = true; return g; };
/** One side of a body, seen from the side, with openings cut through it. */
export function sheet(k: Kit, m: M, pts: P2[], z0: number, z1: number, holes: P2[][] = [], soft = 0.014) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(...p)))); k.add(m, new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * soft, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 2, curveSegments: 4 }).translate(0, 0, z0 + soft));
}
/** The same on both sides. */ export const pair = (f: (e: 1 | -1, z: (a: number, b: number) => [number, number]) => void) => { for (const e of [1, -1] as const) f(e, (a, b) => e > 0 ? [a, b] : [-b, -a]); };
/** Wheel arch in a bottom edge, from the back to the front. */ export const arch = (x: number, y: number, r: number, foot: number) => { const a = Math.asin((foot - y) / r) * 180 / Math.PI; return arc(x, y, r, 180 - a, a, 14); };
/** A line of thin black rod: seams, window rubbers and cables. */ export const line = (k: Kit, m: M, r: number, pts: THREE.Vector3[], close = false) => { for (let i = 0; i < pts.length - (close ? 0 : 1); i++) k.rod(m, r, pts[i], pts[(i + 1) % pts.length], 6); };
/** Round headlamp that looks ahead: black tub, bright ring, glass. */ const lamp = (k: Kit, x: number, y: number, z: number, r: number) => { k.rod(BLACK, r * 1.3, V(x - 0.05, y, z), V(x, y, z), 24); k.rod(STEEL, r * 1.12, V(x, y, z), V(x + 0.008, y, z), 24); k.rod(LENS.front, r, V(x + 0.008, y, z), V(x + 0.014, y, z), 24, r * 0.9); };
const beacon = (k: Kit, x: number, y: number, z: number, foot: number) => { k.rod(dark, 0.016, V(x, foot, z), V(x, y, z), 10); k.rod(BLACK, 0.05, V(x, y, z), V(x, y + 0.03, z), 18); k.rod(AMBER, 0.044, V(x, y + 0.03, z), V(x, y + 0.13, z), 18, 0.036); };
/** Slats of a grille or a louvre, across z, one above the other. */ export const slats = (k: Kit, m: M, x: number, y0: number, y1: number, z0: number, z1: number, n: number) => { for (let i = 0; i < n; i++) k.add(m, new THREE.BoxGeometry(0.03, 0.008, z1 - z0).rotateZ(0.5).translate(x, y0 + (i + 0.5) / n * (y1 - y0), (z0 + z1) / 2)); };
/** Black and yellow boards on a flat end that faces `e`. */ export const stripes = (k: Kit, x: number, e: 1 | -1, y0: number, y1: number, z0: number, z1: number) => { k.box(BLACK, Math.min(x, x + e * 0.004), Math.max(x, x + e * 0.004), y0, y1, z0, z1); const n = Math.round((z1 - z0) / 0.2), s = (z1 - z0) / n, h = y1 - y0; for (let i = 0; i < n; i++) { const a = z0 + i * s, g = new THREE.BoxGeometry(0.004, h, s * 0.5); const p = g.attributes.position; for (let j = 0; j < p.count; j++) p.setZ(j, p.getZ(j) + p.getY(j) / h * s * 0.45); g.computeVertexNormals(); k.add(YELLOW, g.translate(x + e * 0.0065, (y0 + y1) / 2, a + s * 0.5)); } };

/** Seat, wheel, pedals and lever, with the instruments ahead of them. The person who drives sits down in it. */
export class Post {
  readonly cockpit = new Cockpit(); readonly dash = new Dash(); private revs = 0;
  /** `plate` is the middle of the instruments, `tip` how far they stand up. */
  constructor(root: THREE.Object3D, seat: THREE.Vector3, plate: THREE.Vector3, tip: number) {
    this.cockpit.root.position.copy(seat); this.dash.root.position.copy(plate); this.dash.root.rotation.z = tip; this.dash.root.userData.moves = true; root.add(this.cockpit.root);
    /* What turns stays apart when the rest is joined. */ for (const o of this.cockpit.root.children) if (o.type === 'Group') { o.userData.moves = true; for (const q of o.children) if (q.type === 'Group') q.userData.moves = true; }
    /* From further off only the seat is drawn, and small parts throw no shadow. */ const near = new THREE.Group(), lod = new THREE.LOD(); near.add(this.dash.root); const hands = new THREE.Group(); hands.position.copy(seat); for (const o of this.cockpit.root.children.filter(q => q.type === 'Group')) hands.add(o); near.add(hands); near.traverse(q => { q.castShadow = false; }); lod.addLevel(near, 0).addLevel(new THREE.Object3D(), 22, 0.1); for (const o of [lod, near]) o.userData.moves = true; root.add(lod);
  }
  update(dt: number, steer: number, brake: boolean, rpm: number) { this.revs += (rpm - this.revs) * Math.min(1, dt * 6); this.cockpit.update(steer * 4.4, { drive: 0, brake: brake ? 1 : 0 }); this.dash.update(dt, { rpm, heat: 0.45, warn: false }); }
}

/** The belt loader without its belt: a low deck on four wheels, the engine at the back left and the driver ahead of it. */
export function loaderBody() {
  const k = new Kit(), g = new THREE.Group(), s = SPECS.loader, a = s.wheelbase / 2, top = 0.64, R = 0.42;
  k.box(dark, -2.9, 2.9, 0.34, 0.5, -0.42, 0.42); k.box(WHITE, -3.02, 3.0, 0.5, top, -0.72, 0.72); for (const x of [-a, a]) k.rod(dark, 0.05, V(x, s.wheelR, -0.8), V(x, s.wheelR, 0.8), 12);
  // Side skirts that rise over the wheels.
  pair((e, z) => { sheet(k, WHITE, [[-3.04, 0.36], [-a - R - 0.02, 0.3], ...arch(-a, s.wheelR, R, 0.3), ...arch(a, s.wheelR, R, 0.3), [3.0, 0.36], [3.05, 0.46], [3.0, top], [a + 0.56, top], [a + 0.42, 0.79], [a - 0.42, 0.79], [a - 0.56, top], [-a + 0.56, top], [-a + 0.42, 0.79], [-a - 0.42, 0.79], [-a - 0.56, top], [-3.04, top]], ...z(0.7, 0.98));
    // Black lip round each arch, and a wine line along the skirt.
    for (const x of [-a, a]) sheet(k, BLACK, [...arc(x, s.wheelR, R + 0.03, 176, 4, 16), ...arc(x, s.wheelR, R - 0.012, 4, 176, 16)], ...z(0.95, 1.0), [], 0.006); k.box(WINE, -0.78, 0.78, 0.5, 0.55, ...z(0.978, 0.983));
    // Tread to step on, and lamps.
    k.box(TYRE, -0.8, 0.8, top, top + 0.006, ...z(0.74, 0.95)); for (let x = -0.76; x < 0.8; x += 0.08) k.box(TYRE, x - 0.012, x + 0.012, top + 0.006, top + 0.011, ...z(0.76, 0.93)); lamp(k, 3.045, 0.5, e * 0.83, 0.062); k.box(AMBER, 2.86, 2.94, 0.52, 0.56, ...z(0.978, 0.99)); k.box(RED, -3.06, -3.035, 0.46, 0.56, ...z(0.72, 0.9)); });
  k.slab(TYRE, [[3.02, 0.3], [3.1, 0.3], [3.1, 0.42], [3.02, 0.42]], -0.98, 0.98, 0.016); stripes(k, -3.022, -1, 0.5, 0.62, -0.7, 0.7);
  // Engine under a hood with louvres, a seam and latches, and an exhaust that points away.
  k.slab(WHITE, [[-2.74, top], [-0.8, top], [-0.8, 1.0], [-0.92, 1.1], [-2.6, 1.1], [-2.74, 1.02]], -0.99, -0.31); for (const z of [-0.994, -0.306]) { const o = z < -0.6 ? -1 : 1; k.box(dark, -2.5, -1.95, 0.72, 0.9, Math.min(z, z + o * 0.003), Math.max(z, z + o * 0.003)); for (let i = 0; i < 7; i++) k.box(WHITE, -2.49, -1.96, 0.727 + i * 0.025, 0.739 + i * 0.025, Math.min(z, z + o * 0.018), Math.max(z, z + o * 0.018)); k.box(dark, -2.73, -0.81, 0.955, 0.96, Math.min(z, z + o * 0.002), Math.max(z, z + o * 0.002)); for (const x of [-2.2, -1.2]) k.box(BLACK, x - 0.03, x + 0.03, 0.93, 0.985, Math.min(z, z + o * 0.016), Math.max(z, z + o * 0.016)); }
  k.box(dark, -2.35, -1.75, 1.1, 1.103, -0.88, -0.42); for (let i = 0; i < 9; i++) k.add(WHITE, new THREE.BoxGeometry(0.045, 0.006, 0.46).rotateZ(0.5).translate(-2.32 + i * 0.065, 1.112, -0.65)); k.box(dark, -2.746, -2.74, 0.7, 0.95, -0.9, -0.4); slats(k, WHITE, -2.75, 0.71, 0.94, -0.906, -0.394, 7);
  k.rod(dark, 0.035, V(-2.62, 1.08, -0.44), V(-2.62, 1.38, -0.44), 14); k.rod(STEEL, 0.05, V(-2.62, 1.14, -0.44), V(-2.62, 1.34, -0.44), 16); beacon(k, -0.92, 1.72, -0.93, 1.05);
  // Cowl ahead of the driver, open below for the feet. Behind it a locker with a lid.
  k.slab(WHITE, [[1.36, top], [1.66, top], [1.66, 1.0], [1.54, 1.17], [1.4, 1.23], [1.19, 0.99], [1.25, 0.93], [1.36, 0.93]], -0.97, -0.33, 0.014); k.slab(WHITE, [[1.95, top], [2.95, top], [2.98, 0.72], [2.86, 0.88], [1.95, 0.88]], -0.97, -0.33); k.box(dark, 1.97, 2.84, 0.835, 0.84, -0.973, -0.97); for (const z of [-0.8, -0.5]) k.box(BLACK, 2.9, 2.94, 0.79, 0.83, z - 0.04, z + 0.04);
  // Levers for the belt, a fire extinguisher and a rail to climb on by.
  for (const [i, m] of [WINE, YELLOW, BLACK].entries()) { const z = -0.42 + i * 0.045; k.rod(STEEL, 0.006, V(1.5, 1.18, z), V(1.42, 1.32, z), 8); k.rod(m, 0.013, V(1.424, 1.312, z), V(1.405, 1.345, z), 10); } k.rod(RED, 0.06, V(1.8, top, -0.84), V(1.8, 0.98, -0.84), 20); k.rod(BLACK, 0.03, V(1.8, 0.98, -0.84), V(1.8, 1.05, -0.84), 12); k.box(BLACK, 1.73, 1.87, 0.78, 0.8, -0.91, -0.77);
  line(k, YELLOW, 0.016, [V(-0.7, 1.0, -0.93), V(-0.5, 1.3, -0.93), V(-0.5, 1.3, -0.4), V(-0.7, 1.0, -0.4)]); k.box(TYRE, 0.0, 1.3, top, top + 0.006, -0.95, -0.35); for (let x = 0.05; x < 1.3; x += 0.08) k.box(TYRE, x - 0.01, x + 0.01, top + 0.006, top + 0.011, -0.93, -0.37);
  // The belt lies on this when it is down.
  k.box(dark, 2.7, 2.78, top, 0.82, 0.05, 0.55); for (const z of [0, 0.6]) k.box(dark, -0.72, -0.48, 0.5, 0.72, z - 0.05, z + 0.05); return whole(k, g);
}
/** The belt's frame, from its foot along +x: two channels with rollers between them. */
export function boomFrame() {
  const k = new Kit(), g = new THREE.Group(), L = BELT.length, w = BELT.frame / 2;
  pair((_, z) => { k.box(WHITE, 0.02, L - 0.03, -0.17, -0.01, ...z(w - 0.03, w)); for (const y of [-0.185, -0.01]) k.box(WHITE, 0.02, L - 0.03, y, y + 0.015, ...z(w - 0.1, w + 0.012)); k.box(STEEL, 0.1, L - 0.1, 0.005, 0.045, ...z(w - 0.09, w - 0.06)); k.box(WINE, 1.2, L - 1.6, -0.125, -0.075, ...z(w, w + 0.003)); for (let x = 0.7; x < L - 0.3; x += 0.95) { k.box(WHITE, x - 0.02, x + 0.02, -0.17, -0.01, ...z(w - 0.001, w + 0.011)); k.rod(dark, 0.012, V(x + 0.3, -0.03, z(w, w + 0.01)[0]), V(x + 0.3, -0.03, z(w, w + 0.01)[1]), 6); } });
  for (let x = 0.7; x < L - 0.3; x += 0.95) k.box(dark, x - 0.03, x + 0.03, -0.17, -0.1, -w + 0.03, w - 0.03); k.box(DECK, 0.1, L - 0.12, -0.05, -0.02, -w + 0.1, w - 0.1); for (const x of [0.06, L - 0.09]) k.rod(STEEL, 0.05, V(x, -0.03, -BELT.width / 2), V(x, -0.03, BELT.width / 2), 18);
  // A soft roll that may touch the aircraft, and a lamp that lights the door.
  k.rod(TYRE, 0.075, V(L + 0.0, -0.1, -w - 0.02), V(L + 0.0, -0.1, w + 0.02), 18); k.slab(BLACK, [[-0.02, -0.19], [0.05, -0.19], [0.05, 0.0], [-0.02, 0.0]], -w - 0.004, w + 0.004, 0.01); k.box(BLACK, L - 0.62, L - 0.5, -0.29, -0.2, w - 0.16, w - 0.04); k.box(LENS.front, L - 0.5, L - 0.496, -0.28, -0.21, w - 0.15, w - 0.05); return whole(k, g);
}

/** The bag tug: a short steel tractor with one seat, a bench of ballast behind it and a pin to tow with. */
export function tugBody() {
  const k = new Kit(), g = new THREE.Group(), s = SPECS.tug, a = s.wheelbase / 2, r = s.wheelR, R = 0.39, X = 1.46;
  k.box(dark, -1.4, 1.4, 0.26, 0.42, -0.4, 0.4); for (const x of [-a, a]) k.rod(dark, 0.045, V(x, r, -0.6), V(x, r, 0.6), 12);
  // Side pods with the arches cut in, low in the middle to step over.
  pair((e, z) => { sheet(k, WINE, [[-X, 0.36], [-a - R, 0.33], ...arch(-a, r, R, 0.33), ...arch(a, r, R, 0.33), [X - 0.05, 0.36], [X, 0.46], [X, 0.84], [X - 0.08, 0.88], [0.46, 0.93], [0.36, 0.86], [0.3, 0.46], [-0.3, 0.46], [-0.36, 0.78], [-0.42, 0.82], [-X, 0.82]], ...z(0.44, 0.77), [], 0.022);
    for (const x of [-a, a]) sheet(k, BLACK, [...arc(x, r, R + 0.028, 172, 8, 16), ...arc(x, r, R - 0.012, 8, 172, 16)], ...z(0.74, 0.785), [], 0.006); k.box(TYRE, -0.27, 0.27, 0.46, 0.468, ...z(0.47, 0.74)); for (let x = -0.24; x < 0.27; x += 0.06) k.box(TYRE, x - 0.01, x + 0.01, 0.468, 0.474, ...z(0.49, 0.72));
    // Round lamps in the front of the pods, blinkers beside them, and the tail lamps.
    lamp(k, X + 0.01, 0.68, e * 0.61, 0.075); k.box(AMBER, X - 0.01, X + 0.012, 0.52, 0.565, ...z(0.54, 0.68)); k.box(BLACK, -X - 0.012, -X + 0.01, 0.6, 0.76, ...z(0.53, 0.69)); k.rod(RED, 0.034, V(-X - 0.024, 0.715, e * 0.61), V(-X - 0.012, 0.715, e * 0.61), 16); k.rod(AMBER, 0.026, V(-X - 0.022, 0.64, e * 0.61), V(-X - 0.012, 0.64, e * 0.61), 16);
    // Louvres in the side of the hood.
    for (let i = 0; i < 6; i++) k.add(BLACK, new THREE.BoxGeometry(0.05, 0.075, 0.006).translate(0.66 + i * 0.1, 0.955, e * 0.4215)); });
  // Hood, with a lid that opens, its catches, and the grille in front of the radiator.
  k.slab(WINE, [[0.36, 0.42], [X - 0.02, 0.42], [X - 0.02, 0.93], [X - 0.12, 1.0], [0.44, 1.05], [0.36, 1.02]], -0.42, 0.42, 0.024); k.box(BLACK, X - 0.03, X - 0.016, 0.52, 0.9, -0.33, 0.33); slats(k, STEEL, X - 0.008, 0.54, 0.89, -0.31, 0.31, 9); k.box(BLACK, X - 0.016, X + 0.006, 0.52, 0.9, -0.012, 0.012); { const lid = Math.atan2(0.05, X - 0.56); for (const z of [-0.36, 0.36]) k.add(BLACK, new THREE.BoxGeometry(0.84, 0.004, 0.006).rotateZ(-lid).translate(0.91, 1.0275, z)); }
  // Bed over the back axle: tread plate, the bar along its edge, and concrete under it.
  k.slab(WINE, [[-X, 0.44], [-0.38, 0.44], [-0.38, 0.81], [-X, 0.81]], -0.46, 0.46, 0.02); k.box(DECK, -X + 0.08, -0.66, 0.822, 0.828, -0.7, 0.7); for (let x = -X + 0.13, i = 0; x < -0.68; x += 0.075, i++) for (let z = -0.66; z < 0.68; z += 0.11) k.add(DECK, new THREE.BoxGeometry(0.045, 0.004, 0.01).rotateY(i % 2 ? 0.8 : -0.8).translate(x, 0.83, z)); line(k, BLACK, 0.016, [V(-X + 0.05, 0.82, -0.7), V(-X + 0.05, 1.0, -0.7), V(-X + 0.05, 1.0, 0.7), V(-X + 0.05, 0.82, 0.7)]); k.rod(BLACK, 0.014, V(-X + 0.05, 0.82, 0), V(-X + 0.05, 1.0, 0), 8);
  // Floor, and the cowl that carries the instruments.
  k.box(DECK, -0.4, 0.38, 0.42, 0.63, -0.44, 0.44); k.slab(WINE, [[0.36, 0.95], [0.6, 1.0], [0.54, 1.12], [0.4, 1.2], [0.2, 0.99], [0.26, 0.94]], -0.34, 0.3, 0.014);
  // Bumpers with rubber on them.
  k.slab(BLACK, [[1.4, 0.24], [1.49, 0.24], [1.49, 0.42], [1.4, 0.42]], -0.76, 0.76, 0.02); k.slab(BLACK, [[-1.49, 0.24], [-1.4, 0.24], [-1.4, 0.44], [-1.49, 0.44]], -0.76, 0.76, 0.02); for (const z of [-0.5, 0.5]) k.box(TYRE, 1.488, 1.505, 0.27, 0.39, z - 0.09, z + 0.09); for (const z of [-0.33, 0.33]) k.add(STEEL, new THREE.TorusGeometry(0.034, 0.009, 8, 18, Math.PI).rotateZ(-Math.PI / 2).rotateX(Math.PI / 2).translate(1.488, 0.33, z));
  // The jaw the carts hang in, and its pin.
  for (const y of [0.32, 0.41]) k.box(STEEL, -1.63, -1.48, y, y + 0.02, -0.07, 0.07); k.rod(STEEL, 0.017, V(-1.58, 0.29, 0), V(-1.58, 0.5, 0), 12); k.add(YELLOW, new THREE.TorusGeometry(0.03, 0.007, 8, 18).translate(-1.58, 0.53, 0)); beacon(k, -1.2, 1.44, -0.66, 0.82);
  k.rod(dark, 0.028, V(0.52, 0.3, 0.42), V(-0.3, 0.28, 0.42), 12); return whole(k, g);
}

/** Chassis of the catering truck, which stands still while the box goes up. */
export function truckFrame() {
  const k = new Kit(), g = new THREE.Group(), s = SPECS.cater, back = s.axle! - s.wheelbase / 2, r = s.wheelR;
  for (const z of [-0.4, 0.4]) { k.box(dark, -3.95, 3.6, 0.62, 0.86, z - 0.012, z + 0.012); for (const y of [0.62, 0.845]) k.box(dark, -3.95, 3.6, y, y + 0.015, z - 0.05, z + 0.05); } for (let x = -3.8; x < 2.2; x += 0.85) k.box(dark, x - 0.04, x + 0.04, 0.66, 0.82, -0.4, 0.4); k.box(GREY, -3.85, 2.05, 0.9, 1.0, -0.56, 0.56); k.rod(dark, 0.05, V(-1.4, 0.62, 0), V(2.4, 0.66, 0), 12);
  k.rod(dark, 0.09, V(back, r, -0.7), V(back, r, 0.7), 14); k.add(dark, new THREE.SphereGeometry(0.2, 18, 12).translate(back, r, 0)); k.rod(dark, 0.055, V(back + s.wheelbase, r - 0.04, -0.8), V(back + s.wheelbase, r - 0.04, 0.8), 12);
  // Tank on the left, batteries and air on the right.
  k.rod(STEEL, 0.25, V(-0.28, 0.63, -0.86), V(0.92, 0.63, -0.86), 28); for (const x of [0.0, 0.64]) k.rod(BLACK, 0.257, V(x - 0.025, 0.63, -0.86), V(x + 0.025, 0.63, -0.86), 28); k.rod(BLACK, 0.05, V(0.75, 0.82, -1.0), V(0.75, 0.9, -1.04), 14); k.slab(BLACK, [[0.3, 0.42], [0.92, 0.42], [0.92, 0.84], [0.3, 0.84]], 0.62, 1.08, 0.02); k.box(GREY, 0.36, 0.86, 0.5, 0.76, 1.079, 1.085); for (const z of [0.72, 0.96]) k.rod(GREY, 0.105, V(-0.5, 0.68, z), V(0.16, 0.68, z), 20);
  pair((e, z) => { /* Mudguards over the double wheels, with flaps. */ sheet(k, BLACK, [...arc(back, r, r + 0.12, 172, 8, 18), ...arc(back, r, r + 0.098, 8, 172, 18)], ...z(0.5, 1.13), [], 0.008); k.box(TYRE, back - r - 0.13, back - r - 0.118, 0.2, 0.56, ...z(0.52, 1.12));
    // Rail against running under it, and the housings of the four legs.
    if (e) for (const y of [0.5, 0.68]) k.box(STEEL, -3.25, -2.15, y, y + 0.05, ...z(1.1, 1.13)); for (const x of [-3.4, 1.95]) k.box(YELLOW, x - 0.065, x + 0.065, 0.52, 1.0, ...z(1.015, 1.145));
    // Lamps at the back.
    k.box(BLACK, -3.99, -3.95, 0.72, 0.86, ...z(0.68, 1.1)); for (const [at, m] of [[1.03, RED], [0.89, AMBER], [0.75, RED]] as const) k.rod(m, 0.05, V(-4.0, 0.79, e * at), V(-3.985, 0.79, e * at), 18); for (const x of [-3.0, -0.4, 1.4]) k.box(AMBER, x - 0.05, x + 0.05, 0.93, 0.97, ...z(0.56, 0.575)); });
  k.box(dark, -3.96, -3.9, 0.62, 0.92, -0.62, 0.62); k.slab(BLACK, [[-4.0, 0.42], [-3.9, 0.42], [-3.9, 0.56], [-4.0, 0.56]], -1.12, 1.12, 0.014); stripes(k, -4.0, -1, 0.44, 0.54, -1.08, 1.08); for (const z of [-0.5, 0.5]) k.box(dark, -3.94, -3.88, 0.54, 0.66, z - 0.04, z + 0.04); return whole(k, g);
}
/** The low cab of the catering truck. The platform passes over its roof. */
export function truckCab() {
  const k = new Kit(), g = new THREE.Group(), s = SPECS.cater, x = s.axle! + s.wheelbase / 2, r = s.wheelR, W = 1.17, sill = 1.24, head = 2.07;
  const pane: P2[] = [[2.62, sill], [3.79, sill], [3.6, head], [2.62, head]];
  pair((e, z) => {
    sheet(k, WHITE, [[2.27, 0.52], ...arch(x, r, 0.55, 0.52), [3.86, 0.5], [3.93, 0.6], [3.93, 1.18], [3.71, 2.17], [2.27, 2.17]], ...z(W - 0.07, W), [pane], 0.016);
    const at = (p: P2[], o: number) => p.map(([u, v]) => V(u, v, e * o)); line(k, BLACK, 0.013, at(pane, W - 0.012), true); k.rod(BLACK, 0.012, V(3.4, sill, e * (W - 0.03)), V(3.4, head, e * (W - 0.03)), 8);
    // The door: a thin dark gap round it, a handle and hinges.
    line(k, dark, 0.005, at([[2.52, 1.03], [2.52, 2.13], [3.67, 2.13], [3.87, sill - 0.02], [3.87, 1.03], [2.52, 1.03]], W)); k.box(BLACK, 2.58, 2.72, 1.12, 1.15, ...z(W, W + 0.022)); k.box(BLACK, 2.57, 2.73, 1.1, 1.17, ...z(W, W + 0.004));
    sheet(k, BLACK, [...arc(x, r, 0.585, 172, 8, 18), ...arc(x, r, 0.538, 8, 172, 18)], ...z(W - 0.09, W + 0.018), [], 0.007);
    // Step behind the wheel, mirrors on a bracket, lamps in the front.
    k.box(BLACK, 2.27, 2.47, 0.36, 0.4, ...z(0.9, 1.15)); k.box(dark, 2.3, 2.44, 0.4, 0.54, ...z(1.0, 1.02)); line(k, BLACK, 0.012, [V(3.72, 1.98, e * 1.16), V(3.86, 1.96, e * 1.36), V(3.9, 1.36, e * 1.36), V(3.87, 1.3, e * 1.16)]); k.slab(BLACK, [[3.86, 1.5], [3.93, 1.5], [3.92, 1.9], [3.85, 1.9]], ...z(1.24, 1.46), 0.018); k.box(STEEL, 3.842, 3.85, 1.53, 1.87, ...z(1.265, 1.435));
    k.box(BLACK, 3.93, 3.956, 0.68, 0.9, ...z(0.66, 1.1)); k.box(STEEL, 3.956, 3.962, 0.7, 0.88, ...z(0.68, 0.93)); k.box(LENS.front, 3.962, 3.966, 0.715, 0.865, ...z(0.695, 0.915)); k.box(AMBER, 3.956, 3.964, 0.71, 0.87, ...z(0.96, 1.08)); k.box(AMBER, 3.66, 3.72, 2.24, 2.275, ...z(0.86, 0.96));
  });
  // Front: a panel that rolls over at the top, the grille, a bumper with a step, and the air intake under the screen.
  k.slab(WHITE, [[3.78, 0.5], [3.9, 0.5], [3.95, 0.58], [3.95, 1.12], [3.92, 1.2], [3.78, 1.2]], -W + 0.03, W - 0.03, 0.02); k.box(BLACK, 3.945, 3.953, 0.66, 0.92, -0.6, 0.6); slats(k, STEEL, 3.955, 0.68, 0.91, -0.58, 0.58, 6); k.box(BLACK, 3.945, 3.954, 1.06, 1.13, -0.95, 0.95); k.slab(dark, [[3.86, 0.3], [3.98, 0.3], [4.0, 0.36], [4.0, 0.54], [3.86, 0.56]], -W, W, 0.02); k.box(TYRE, 3.88, 3.98, 0.556, 0.562, -0.7, 0.7); for (const z of [-0.85, 0.85]) { k.box(BLACK, 3.998, 4.004, 0.4, 0.49, z - 0.09, z + 0.09); k.box(LENS.front, 4.004, 4.007, 0.415, 0.475, z - 0.07, z + 0.07); }
  k.slab(WHITE, [[2.25, 2.13], [3.7, 2.13], [3.77, 2.17], [3.62, 2.262], [2.34, 2.262], [2.25, 2.22]], -W - 0.006, W + 0.006, 0.012); k.box(BLACK, 3.69, 3.72, 2.1, 2.135, -1.08, 1.08); k.box(WHITE, 2.27, 2.31, 0.52, 2.16, -W + 0.04, W - 0.04); k.rod(BLACK, 0.012, V(3.92, 1.205, -1.09), V(3.92, 1.205, 1.09), 8);
  for (const [z, l] of [[-0.75, 0.62], [0.15, 0.62]] as const) { k.rod(BLACK, 0.008, V(3.94, 1.2, z), V(3.94 - l * 0.13, 1.2 + l * 0.6, z + l * 0.62), 6); k.rod(BLACK, 0.011, V(3.94 - 0.036, 1.37, z + 0.16), V(3.94 - l * 0.185, 1.2 + l * 0.86, z + l * 0.86), 6); }
  // Inside: floor, the lid over the engine, a second seat, the dash with the instruments ahead of the wheel, sun visors.
  k.box(DECK, 2.31, 3.8, 0.74, 0.82, -0.82, 0.82); for (const e of [-1, 1]) k.box(DECK, 2.31, 3.8, 0.98, 1.02, Math.min(e * 0.8, e * 1.1), Math.max(e * 0.8, e * 1.1)); k.slab(DECK, [[2.31, 0.82], [3.5, 0.82], [3.4, 1.04], [2.31, 1.08]], -0.27, 0.27, 0.03); k.slab(BLACK, [[2.72, 0.98], [3.22, 0.98], [3.22, 1.08], [2.72, 1.08]], 0.374, 0.846, 0.02); k.slab(BLACK, [[2.6, 1.08], [2.74, 1.08], [2.66, 1.62], [2.54, 1.62]], 0.38, 0.84, 0.03); k.box(dark, 2.76, 3.14, 0.82, 0.98, 0.44, 0.78);
  k.slab(BLACK, [[3.62, 1.02], [3.91, 1.02], [3.91, 1.21], [3.66, 1.25], [3.58, 1.17]], -W + 0.08, W - 0.08, 0.02); k.slab(BLACK, [[3.5, 1.14], [3.9, 1.14], [3.88, 1.24], [3.74, 1.42], [3.66, 1.42], [3.52, 1.19]], -0.92, -0.28, 0.014); k.box(dark, 3.57, 3.585, 1.08, 1.16, 0.3, 0.8); for (const z of [-1.0, -0.15, 0.95]) k.add(dark, new THREE.BoxGeometry(0.01, 0.06, 0.12).rotateZ(0.35).translate(3.606, 1.2, z)); for (const z of [-0.6, 0.6]) k.add(TRIM, new THREE.BoxGeometry(0.02, 0.15, 0.5).rotateZ(-0.35).translate(3.62, 2.06, z)); k.box(TRIM, 2.31, 3.7, 2.115, 2.13, -W + 0.08, W - 0.08);
  return whole(k, g);
}
/** All the glass of the cab in one mesh that is seen through. */
export function truckGlass() {
  const m = new THREE.MeshStandardMaterial({ color: '#0e1a20', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }), p: number[] = [], quad = (...q: [number, number, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) p.push(...q[i]); };
  quad([3.925, 1.21, -1.09], [3.925, 1.21, 1.09], [3.715, 2.12, 1.08], [3.715, 2.12, -1.08]); for (const e of [-1, 1]) quad([2.62, 1.24, e * 1.135], [3.79, 1.24, e * 1.135], [3.6, 2.07, e * 1.135], [2.62, 2.07, e * 1.135]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const q = new THREE.Mesh(g, m); q.renderOrder = 1; return q;
}
/** The box: aluminium frame, smooth panels in lengths, and a door at the back that rolls up. Its floor is at 0. */
export function truckBox() {
  const k = new Kit(), g = new THREE.Group(), W = 1.2, x0 = -4.0, x1 = 2.1;
  k.box(GREY, x0 + 0.04, x1, 0, 0.11, -W + 0.05, W - 0.05); k.box(DECK, x0 + 0.06, x1, 0.11, 0.135, -W + 0.08, W - 0.08); k.slab(WHITE, [[x0 + 0.026, 2.3], [x1 - 0.005, 2.3], [x1 - 0.005, 2.37], [x0 + 0.026, 2.37]], -W + 0.02, W - 0.02, 0.012);
  pair((_, z) => { k.box(WHITE, x0 + 0.05, x1 - 0.05, 0.12, 2.3, ...z(W - 0.05, W - 0.008)); for (const y of [0, 2.28]) k.box(STEEL, x0 + 0.02, x1, y, y + 0.12, ...z(W - 0.045, W)); for (const x of [x0 + 0.05, x1 - 0.03]) k.box(STEEL, x - 0.04, x + 0.03, 0.1, 2.3, ...z(W - 0.054, W - 0.001)); for (let x = x0 + 1.22; x < x1 - 0.3; x += 1.19) k.box(TRIM, x - 0.02, x + 0.02, 0.12, 2.28, ...z(W - 0.008, W - 0.004)); k.box(WINE, x0 + 0.1, x1 - 0.08, 0.2, 0.32, ...z(W - 0.008, W - 0.0018));
    for (let i = 0; i < 12; i++) k.box(i % 2 ? TRIM : RED, x0 + 0.3 + i * 0.48, x0 + 0.6 + i * 0.48, 0.04, 0.075, ...z(W, W + 0.003)); /* Beside the way out in front. */ k.box(WHITE, x1 - 0.05, x1 - 0.005, 0.11, 2.3, ...z(0.68, W - 0.04)); });
  k.box(WHITE, x1 - 0.05, x1 - 0.005, 2.02, 2.3, -0.68, 0.68); k.box(TRIM, x0 + 0.03, x0 + 0.05, 0.11, 2.1, -W + 0.12, W - 0.12); for (let i = 0; i < 11; i++) k.slab(WHITE, [[x0 + 0.012, 0.13 + i * 0.18], [x0 + 0.03, 0.13 + i * 0.18], [x0 + 0.03, 0.3 + i * 0.18], [x0 + 0.012, 0.3 + i * 0.18]], -W + 0.13, W - 0.13, 0.006); for (const [y0, y1] of [[2.1, 2.3], [0.02, 0.12]]) k.box(WHITE, x0 + 0.004, x0 + 0.05, y0, y1, -W + 0.05, W - 0.05); k.box(BLACK, x0, x0 + 0.014, 0.2, 0.26, -0.18, 0.18); for (const z of [-0.9, 0.9]) k.box(RED, x0, x0 + 0.006, 2.18, 2.22, z - 0.05, z + 0.05); return whole(k, g);
}
/** The caterer's name under the cliffs it is called after. */
export function livery(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); const g = c.getContext('2d')!, H = c.height; g.lineJoin = 'round'; g.fillStyle = '#6b1f2c'; g.beginPath(); g.moveTo(20, H * 0.46);
  for (const [x, y] of [[60, 0.4], [96, 0.22], [120, 0.2], [150, 0.13], [300, 0.1], [330, 0.16], [352, 0.17], [372, 0.3], [430, 0.31], [452, 0.2], [610, 0.17], [634, 0.24], [660, 0.25], [690, 0.36], [770, 0.37], [790, 0.27], [905, 0.25], [930, 0.35], [1004, 0.46]]) g.lineTo(x, H * y); g.closePath(); g.fill();
  g.strokeStyle = '#e9e8e2'; g.lineWidth = 3; for (const [x, y] of [[128, 0.24], [176, 0.2], [232, 0.2], [284, 0.2], [468, 0.28], [520, 0.27], [574, 0.27], [806, 0.34], [858, 0.34]]) { g.beginPath(); g.moveTo(x, H * y); g.lineTo(x - 5, H * (y + 0.1)); g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${Math.round(H * 0.34)}px "B612","Segoe UI",sans-serif`; g.fillText('RIMROCK CATERING', 512, H * 0.74, 980); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const CLOTH = [tag(std('#a5392a', 0.9), 'plain'), tag(std('#8c2f22', 0.9), 'plain')], NAVY = tag(std('#26394a', 0.75), 'plain');
const BIG = new Set<M>([WHITE, WINE, GREY, DECK, NAVY, ...CLOTH]);
/** A bag cart: a flat bed on four wheels under a bowed roof, with solid ends and curtains drawn back to the corners. */
export function cartBody() {
  const k = new Kit(), g = new THREE.Group(), l = CART.length / 2, w = CART.width / 2, f = CART.floor, H = CART.height, a = CART.base / 2;
  // Bed: a steel tray with a lip, on two rails and two axles.
  k.box(GREY, -l + 0.03, l - 0.03, f - 0.06, f - 0.004, -w + 0.05, w - 0.05); k.box(DECK, -l + 0.06, l - 0.06, f - 0.004, f, -w + 0.07, w - 0.07); pair((_, z) => { k.slab(GREY, [[-l, f - 0.1], [l, f - 0.1], [l, f + 0.035], [-l, f + 0.035]], ...z(w - 0.045, w), 0.008); k.box(dark, -l + 0.2, l - 0.2, f - 0.17, f - 0.06, ...z(0.26, 0.34)); for (const x of [-l + 0.28, 0, l - 0.28]) k.box(x > 0 ? AMBER : x ? RED : AMBER, x - 0.055, x + 0.055, f - 0.06, f - 0.015, ...z(w - 0.001, w + 0.004)); });
  for (const e of [1, -1]) { k.slab(GREY, [[-0.022, f - 0.1], [0.022, f - 0.1], [0.022, f + 0.035], [-0.022, f + 0.035]].map(([x, y]) => [x + e * (l - 0.022), y] as P2), -w + 0.05, w - 0.05, 0.008); k.rod(dark, 0.032, V(e * a, 0.2, -w + 0.2), V(e * a, 0.2, w - 0.2), 12); k.box(dark, e * a - 0.05, e * a + 0.05, 0.2, f - 0.1, -0.3, 0.3); }
  // Corner posts, solid ends with a frame round them, and a rail under the roof on each side.
  const eave = H - 0.13; for (const e of [1, -1]) { k.box(NAVY, ...(e > 0 ? [l - 0.05, l - 0.03] : [-l + 0.03, -l + 0.05]) as [number, number], f + 0.03, eave + 0.02, -w + 0.07, w - 0.07); for (const y of [0.98, 1.38]) k.box(NAVY, ...(e > 0 ? [l - 0.032, l - 0.018] : [-l + 0.018, -l + 0.032]) as [number, number], y - 0.02, y + 0.02, -w + 0.07, w - 0.07); for (const q of [1, -1]) k.rod(STEEL, 0.028, V(e * (l - 0.04), f, q * (w - 0.045)), V(e * (l - 0.04), eave + 0.02, q * (w - 0.045)), 14); }
  pair((_, z) => { const c = (z(w - 0.045, w - 0.045))[0]; k.rod(STEEL, 0.016, V(-l + 0.04, eave - 0.05, c), V(l - 0.04, eave - 0.05, c), 10);
    // Each curtain hangs from the rail in folds, held back by a strap.
    for (const e of [1, -1]) for (let i = 0; i < 6; i++) { const x = e * (l - 0.1 - i * 0.042), d = c + (i % 2 ? 0.017 : -0.017); k.rod(CLOTH[i % 2], 0.03, V(x, f + 0.06, d), V(x - e * 0.004 * i, 0.98, d), 10, 0.022); k.rod(CLOTH[i % 2], 0.022, V(x - e * 0.004 * i, 0.98, d), V(x, eave - 0.04, d), 10, 0.027); }
    for (const e of [1, -1]) k.box(BLACK, ...(e > 0 ? [l - 0.345, l - 0.07] : [-l + 0.07, -l + 0.345]) as [number, number], 0.965, 0.995, ...z(w - 0.092, w + 0.002)); });
  // The roof is bowed so that rain and snow run off.
  { const n = 14, rise = (i: number): [number, number] => { const z = -w - 0.02 + (2 * w + 0.04) * i / n; return [z, H - 0.02 - 0.085 * (z / w) ** 2]; }, top = Array.from({ length: n + 1 }, (_, i) => rise(i)), s = new THREE.Shape([...top, ...[...top].reverse().map(([z, y]) => [z, y - 0.03])].map(p => new THREE.Vector2(...p as P2))); k.face(WHITE, s, -l - 0.03, l + 0.03, 0.006); }
  pair((_, z) => k.box(WHITE, -l - 0.02, l + 0.02, eave - 0.05, eave + 0.02, ...z(w - 0.005, w + 0.015))); for (const x of [-a, a]) k.box(STEEL, x - 0.02, x + 0.02, H - 0.085, H - 0.05, -0.35, 0.35);
  // Tow hook at the back.
  k.box(dark, -CART.base / 2 - CART.hitch - 0.03, -l + 0.02, 0.36, 0.4, -0.06, 0.06); k.rod(STEEL, 0.018, V(-a - CART.hitch, 0.34, 0), V(-a - CART.hitch, 0.46, 0), 12); return whole(k, g);
}
/** The two front wheels or the two back ones, between them the middle of the axle. */
export function cartWheels() { const k = new Kit(), g = new THREE.Group(), z = CART.width / 2 - 0.16; for (const e of [1, -1]) { k.rod(TYRE, 0.172, V(0, 0, e * z - 0.06), V(0, 0, e * z + 0.06), 28); k.rod(TYRE, 0.2, V(0, 0, e * z - 0.045), V(0, 0, e * z + 0.045), 28); k.rod(WHITE, 0.115, V(0, 0, e * z - 0.064), V(0, 0, e * z + 0.064), 24); k.rod(dark, 0.045, V(0, 0, e * z - 0.075), V(0, 0, e * z + 0.075), 14); } return whole(k, g); }
/** Drawbar with the eye that drops over the pin ahead. */
export function cartTongue() { const k = new Kit(), g = new THREE.Group(), x = CART.tongue; for (const e of [1, -1]) { k.rod(YELLOW, 0.026, V(0.02, 0.27, e * 0.25), V(x - 0.12, 0.385, e * 0.02), 12); k.rod(dark, 0.034, V(0.02, 0.27, e * 0.25 - 0.05), V(0.02, 0.27, e * 0.25 + 0.05), 12); } k.rod(YELLOW, 0.018, V(0.42, 0.316, -0.15), V(0.42, 0.316, 0.15), 10); k.box(STEEL, x - 0.2, x - 0.06, 0.365, 0.405, -0.035, 0.035); k.add(STEEL, new THREE.TorusGeometry(0.05, 0.016, 10, 24).rotateX(Math.PI / 2).translate(x - 0.01, 0.385, 0)); return whole(k, g); }
