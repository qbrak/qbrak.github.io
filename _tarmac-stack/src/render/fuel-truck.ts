import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { arc, slab, type P2 } from './slab.ts';
import type { P3, Soup } from './soup.ts';

/** Length and width, for walking round one. */ export const TANKER = { l: 8.9, w: 2.35 };
/** Middle of the tank's side, its height and how far out it is: where the emblem and the labels go. */ export const TANK = { x: -0.1, y: 1.93, out: 1.075, front: 1.95, back: -2.2, ry: 0.68 };

/** Where the axles are, and the size of the wheels. */ export const AXLE = { front: 3.65, rear: -1.25, r: 0.5 }; /** Colour of its painted windows. */ export const GLASS = '#25313a'; const DARK = '#1c1e20', BLACK = '#141517', STEEL = '#a7adb0', RED = '#a3231d';
const crease = (g: THREE.BufferGeometry, a = 0.6) => { const q = toCreasedNormals(g, a); if (q !== g) g.dispose(); return q; };
const lathe = (p: P2[], n: number) => crease(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n));

/** One wheel round its own hub, moved by `at`. `e` is the side it is on, and a twin has its face sunk in. */
export function truckWheel(put: (g: THREE.BufferGeometry, c: string, t: THREE.Matrix4) => void, e: number, twin: boolean, at: THREE.Matrix4) {
  const t = at.clone().multiply(new THREE.Matrix4().makeRotationX(e * Math.PI / 2)), r = AXLE.r; put(lathe([[0.28, -0.13], [r - 0.06, -0.14], [r - 0.01, -0.11], [r, -0.07], [r, 0.07], [r - 0.01, 0.11], [r - 0.06, 0.14], [0.29, 0.12]], 18), '#1a1c1d', t.clone()); put(lathe(twin ? [[0.29, 0.12], [0.26, 0.1], [0.23, -0.04], [0.12, -0.05], [0.11, 0.06], [0.001, 0.07]] : [[0.29, 0.12], [0.27, 0.12], [0.22, 0.07], [0.13, 0.13], [0.1, 0.17], [0.001, 0.18]], 12), '#dfe1df', t);
}

/**
 * A fuel truck after a photo of one on this ramp: a bonneted cab, an oval tank, tool boxes under it, twin rear wheels, and the pump, hose reel and ladder on a deck behind.
 * Added to `s` through `m`. Its own frame has the nose along +x and the ground at y = 0. A truck that drives brings its own wheels, so `wheels` leaves them off.
 */
export function fuelTruck(s: Soup, m: THREE.Matrix4, tank = '#eef0ee', cab = '#f0f1ef', wheels = true) {
  const put = (g: THREE.BufferGeometry, c: string, t?: THREE.Matrix4) => { s.add(g, t ? t.premultiply(m) : m, c); g.dispose(); }, box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: string) => put(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), c, new THREE.Matrix4().makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  const tube = (a: P3, b: P3, r: number, c: string, n = 5) => { const u = new THREE.Vector3(...a), v = new THREE.Vector3(...b), d = v.clone().sub(u), l = d.length(); put(new THREE.CylinderGeometry(r, r, l, n, 1, true), c, new THREE.Matrix4().compose(u.add(v).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };
  const both = (f: (e: 1 | -1) => void) => { f(1); f(-1); };

  // Frame rails, and the front bumper.
  both(e => box(-4.25, 4.1, 0.66, 0.88, e * 0.42 - 0.05, e * 0.42 + 0.05, DARK)); put(slab([[4.28, 0.5], [4.42, 0.52], [4.44, 0.78], [4.28, 0.8]], 2.3, 0.02, 1), '#d9dcda');
  // The bonnet between two round wings, with a grille and square lamps.
  put(slab([[2.9, 0.95], [4.27, 0.92], [4.3, 1.5], [4.2, 1.62], [2.9, 1.78]], 1.5, 0.07, 3), cab);
  both(e => { const g = slab([[4.32, 0.82], [4.33, 1.24], [4.2, 1.36], ...arc(AXLE.front, 0.5, 0.92, 62, 118, 5), [3.02, 1.24], [2.95, 0.72], [3.06, 0.62], ...arc(AXLE.front, 0.5, 0.62, 170, 28, 9)], 0.5, 0.05, 2); g.translate(0, 0, e * 0.88); put(g, cab); });
  box(4.28, 4.33, 0.95, 1.44, -0.52, 0.52, '#2a2d30'); for (let i = 0; i < 5; i++) box(4.32, 4.345, 1.0 + i * 0.09, 1.03 + i * 0.09, -0.5, 0.5, STEEL); both(e => { box(4.31, 4.35, 1.0, 1.22, e * 0.8 - 0.15, e * 0.8 + 0.15, '#2f3235'); box(4.34, 4.36, 1.03, 1.19, e * 0.8 - 0.1, e * 0.8 + 0.1, '#e4e8e6'); box(4.31, 4.35, 0.88, 0.95, e * 0.8 - 0.13, e * 0.8 + 0.13, '#d08327'); });
  // The cab: doors, a raked windshield, side and rear glass, steps, mirrors and roof lamps.
  put(slab([[2.02, 0.86], [3.02, 0.86], [3.04, 1.7], [2.78, 2.36], [2.66, 2.42], [2.1, 2.42], [2.02, 2.34]], 2.02, 0.06, 3), cab);
  { const lo: [number, number] = [3.085, 1.74], hi: [number, number] = [2.845, 2.33], n = new THREE.Vector3(hi[1] - lo[1], lo[0] - hi[0], 0).normalize().multiplyScalar(0.008), v = (p: [number, number], z: number): P3 => { const q = new THREE.Vector3(p[0] + n.x, p[1] + n.y, z).applyMatrix4(m); return [q.x, q.y, q.z]; }; s.quad(v(lo, 0.86), v(lo, -0.86), v(hi, -0.8), v(hi, 0.8), GLASS); }
  both(e => {
    const w = (p: P2[], out: number, c: string) => { const q = p.map(([x, y]) => { const a = new THREE.Vector3(x, y, e * out).applyMatrix4(m); return [a.x, a.y, a.z] as P3; }); if (e < 0) q.reverse(); s.quad(q[0], q[1], q[2], q[3], c); };
    w([[2.18, 1.72], [2.94, 1.72], [2.72, 2.28], [2.18, 2.28]], 1.018, '#3a3d3f'); w([[2.22, 1.76], [2.87, 1.76], [2.69, 2.24], [2.22, 2.24]], 1.024, GLASS);
    for (const x of [2.13, 3.0]) w([[x, 0.92], [x + 0.015, 0.92], [x + 0.015, 1.72], [x, 1.72]], 1.017, '#8d9292'); w([[2.2, 1.5], [2.36, 1.5], [2.36, 1.55], [2.2, 1.55]], 1.024, '#3a3d3f');
    tube([2.95, 1.75, e * 1.0], [3.0, 1.8, e * 1.24], 0.015, DARK); tube([2.95, 2.25, e * 1.0], [3.0, 2.2, e * 1.24], 0.015, DARK); box(2.98, 3.03, 1.72, 2.28, e * 1.24 - 0.09, e * 1.24 + 0.09, DARK);
    // Its own fuel tank under the door, a step, and tool boxes under the big tank.
    put(new THREE.CylinderGeometry(0.27, 0.27, 0.85, 12), '#d5d8d7', new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(2.45, 0.6, e * 0.82)); box(2.1, 2.8, 0.28, 0.32, e * 0.98 - 0.12, e * 0.98 + 0.12, STEEL);
    box(0.3, 1.35, 0.5, 1.02, e * 0.86 - 0.22, e * 0.86 + 0.22, '#e4e6e4'); w([[0.36, 0.56], [1.29, 0.56], [1.29, 0.96], [0.36, 0.96]], 1.086, '#d3d6d4'); w([[0.78, 0.72], [0.87, 0.72], [0.87, 0.78], [0.78, 0.78]], 1.094, DARK); /* Fire extinguisher. */ put(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 8), RED, new THREE.Matrix4().makeTranslation(1.55, 0.86, e * 0.95));
  });
  for (let i = -2; i <= 2; i++) box(2.66, 2.72, 2.42, 2.46, i * 0.36 - 0.05, i * 0.36 + 0.05, '#c98436');

  // The tank: oval, with domed ends, resting on saddles over a skirt, a walkway with hatches on top, and an amber beacon.
  { const { front: a, back: b, ry, y, out } = TANK, dome: P2[] = [[0.001, 0.2], [0.45, 0.17], [0.8, 0.1], [0.95, 0.04], [1, 0]], prof: P2[] = [...dome.map(([r, d]): P2 => [r, a + d]), ...[...dome].reverse().map(([r, d]): P2 => [r, b - d])]; const g = lathe(prof.reverse(), 28); g.scale(ry, 1, out - 0.005); put(g, tank, new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(0, y, 0));
    for (const x of [-2.05, -0.75, 0.65, 1.85]) { const r = lathe([[1.0, -0.03], [1.012, -0.03], [1.012, 0.03], [1.0, 0.03]], 28); r.scale(ry, 1, out - 0.005); put(r, STEEL, new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(x, y, 0)); }
    box(b + 0.05, a - 0.05, 0.88, 1.36, -0.62, 0.62, '#c9cdcc'); box(b + 0.2, a - 0.2, y + ry - 0.03, y + ry + 0.05, -0.24, 0.24, '#8b9093'); for (const x of [-1.2, 0.7]) put(new THREE.CylinderGeometry(0.22, 0.24, 0.13, 12), STEEL, new THREE.Matrix4().makeTranslation(x, y + ry + 0.1, 0)); put(new THREE.CylinderGeometry(0.07, 0.08, 0.13, 8), '#d9641f', new THREE.Matrix4().makeTranslation(a - 0.12, y + ry + 0.1, 0.12)); }
  // Wheels: single in front, twin behind under square mudguards with flaps.
  const wheel = (x: number, z: number, e: number, twin: boolean) => truckWheel(put, e, twin, new THREE.Matrix4().makeTranslation(x, AXLE.r, z));
  both(e => { if (wheels) { wheel(AXLE.front, e * 0.94, e, false); wheel(AXLE.rear, e * 0.94, e, true); wheel(AXLE.rear, e * 0.64, e, true); }
    const x = AXLE.rear, g = slab([[x - 0.78, 0.86], [x - 0.56, 1.14], [x + 0.56, 1.14], [x + 0.78, 0.86], [x + 0.74, 0.84], [x + 0.54, 1.1], [x - 0.54, 1.1], [x - 0.74, 0.84]], 0.62, 0.008, 1); g.translate(0, 0, e * 0.8); put(g, '#e4e6e4'); box(x - 0.8, x - 0.77, 0.28, 0.88, e * 0.8 - 0.3, e * 0.8 + 0.3, BLACK); });
  box(AXLE.rear - 0.06, AXLE.rear + 0.06, 0.42, 0.56, -0.5, 0.5, DARK); box(AXLE.front - 0.05, AXLE.front + 0.05, 0.4, 0.5, -0.8, 0.8, DARK);

  // The deck behind: pump and filter, a hose reel, pipes, a rack over it all, and the tail bar with its lamps.
  box(-4.3, -2.3, 0.86, 0.94, -1.08, 1.08, '#cfd2d0'); box(-4.42, -4.3, 0.56, 0.84, -1.1, 1.1, '#e9ebe9'); both(e => { for (const [z, c] of [[0.98, RED], [0.83, RED], [0.68, '#d9d6c8']] as const) put(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10), c, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-4.43, 0.7, e * z)); });
  put(new THREE.CylinderGeometry(0.27, 0.27, 0.95, 14), '#e6e8e6', new THREE.Matrix4().makeTranslation(-2.85, 1.42, -0.55)); put(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14), STEEL, new THREE.Matrix4().makeTranslation(-2.85, 1.72, -0.55)); box(-3.4, -2.55, 0.94, 1.35, -0.05, 0.55, '#d7dad8');
  { const at = (z: number) => new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-3.75, 1.42, z); put(new THREE.CylinderGeometry(0.36, 0.36, 0.7, 16), '#202325', at(0.25)); for (const z of [-0.13, 0.63]) put(new THREE.CylinderGeometry(0.46, 0.46, 0.035, 18), '#b8322a', at(z)); for (const x of [-3.98, -3.52]) box(x - 0.03, x + 0.03, 0.94, 1.45, 0.65, 0.7, STEEL); }
  tube([-2.85, 1.1, -0.28], [-2.85, 1.1, 0.1], 0.06, STEEL, 8); tube([-3.4, 1.15, 0.25], [-3.75, 1.15, 0.25], 0.05, STEEL, 8); box(-3.45, -3.4, 1.35, 1.75, -0.95, -0.55, '#e0e2e0'); box(-3.46, -3.45, 1.45, 1.68, -0.88, -0.62, '#2b3034');
  both(e => { const z = e * 1.02; tube([-2.45, 0.94, z], [-2.45, 2.3, z], 0.03, '#dcdfdd'); tube([-3.5, 0.94, z], [-3.5, 2.3, z], 0.03, '#dcdfdd'); tube([-2.3, 2.3, z], [-4.35, 2.3, z], 0.035, '#dcdfdd'); tube([-3.5, 1.75, z], [-4.2, 2.3, z], 0.025, '#dcdfdd'); }); for (const x of [-2.45, -3.1, -3.75, -4.35]) tube([x, 2.31, -1.02], [x, 2.31, 1.02], 0.025, '#dcdfdd');
  // A ladder up the side of the tank, and a green step ladder hung behind it.
  for (const x of [-2.28, -1.88]) tube([x, 0.75, 1.12], [x, 2.72, 1.12], 0.022, '#e6e8e6'); for (let i = 0; i < 7; i++) tube([-2.28, 0.85 + i * 0.28, 1.12], [-1.88, 0.85 + i * 0.28, 1.12], 0.016, '#e6e8e6', 4);
  for (const x of [-3.05, -2.7]) tube([x, 0.75, 1.17], [x + (x < -3 ? 0.08 : -0.02), 2.4, 1.1], 0.028, '#1f6a4c'); for (let i = 0; i < 5; i++) tube([-3.02, 0.95 + i * 0.3, 1.15], [-2.71, 0.95 + i * 0.3, 1.15], 0.02, '#1f6a4c', 4);
}
