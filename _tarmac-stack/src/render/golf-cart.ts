import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { arc, clearMesh, pad, slab, underShade, type P2 } from './slab.ts';
import { Soup, type P3 } from './soup.ts';

/** Where the line crew's golf cart stands: at the metal wall between the shack and the entry, nose west. `l` and `w` are for walking round it. */
export const CART = { x: -20.3, z: -12.75, l: 2.8, w: 1.25 };

const WHITE = '#eef0ee', SEAT = '#26282b', PIPING = '#4a4d51', DARK = '#1b1d1f', FRAME = '#2a2d30', METAL = '#a9aeb1', AXLES = [-0.2, 1.5], /** The middle of the cart, which `CART` gives the place of. */ MIDDLE = 0.71, TYRE = 0.245, SIDE = 0.51;

/**
 * The line crew's golf cart, for two people, about 2.8 m long: one bench, a shallow tray for bags behind it, and a white roof on thin posts.
 * Two draw calls: everything solid in one mesh, and the windshield with the soft shade on the ground in another.
 * Its own frame has the nose along +x, the driver at -z and the ground at y = 0.
 */
export function golfCart(): THREE.Mesh {
  const under = new Soup(), s = new Soup(), glass = new Soup(), I = new THREE.Matrix4(), put = (g: THREE.BufferGeometry, c: string, m = I) => { s.add(g, m, c); g.dispose(); };
  const tube = (a: P3, b: P3, r: number, c: string, n = 6) => { const u = new THREE.Vector3(...a), v = new THREE.Vector3(...b), d = v.clone().sub(u), l = d.length(); put(new THREE.CylinderGeometry(r, r, l, n, 1, true), c, new THREE.Matrix4().compose(u.add(v).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };
  const run = (p: P3[], r: number, c: string) => { for (let i = 1; i < p.length; i++) tube(p[i - 1], p[i], r, c); };

  // The nose: bumper, a sloping hood over the front wheels, the dash, and room for feet under it.
  put(slab([[1.98, 0.3], [2.07, 0.36], [2.09, 0.5], [2.05, 0.62], [1.94, 0.73], [1.72, 0.84], [1.46, 0.93], [1.36, 0.94], [1.32, 0.9], [1.4, 0.74], [1.3, 0.6], [1.16, 0.36], [1.17, 0.3], ...arc(1.5, TYRE, 0.32, 170, 10, 8)], 1.18, 0.05, 3), WHITE);
  put(slab(pad(2.075, 0.38, 0.07, 0.13, 0, 0.03), 1.06, 0.02, 1), DARK); put(slab([[1.31, 0.8], [1.35, 0.955], [1.52, 0.925], [1.5, 0.88]], 1.1, 0.015, 1), DARK);
  for (const e of [-1, 1]) { put(new THREE.SphereGeometry(1, 12, 6), '#3a3d40', new THREE.Matrix4().makeScale(0.045, 0.07, 0.115).setPosition(2.03, 0.61, e * 0.38)); put(new THREE.SphereGeometry(1, 10, 6), '#dfe3df', new THREE.Matrix4().makeScale(0.05, 0.05, 0.09).setPosition(2.038, 0.612, e * 0.38)); put(new THREE.SphereGeometry(1, 8, 5), '#d98a2b', new THREE.Matrix4().makeScale(0.03, 0.03, 0.045).setPosition(2.05, 0.51, e * 0.44)); }
  // The floor and the sills along it, dark where the feet go.
  s.box(-0.62, 0.25, -0.42, 1.3, 0.31, 0.42, FRAME); for (const e of [-1, 1]) { const z = e * 0.55; s.box(0.13, 0.24, z - 0.035, 1.18, 0.33, z + 0.035, DARK); } s.box(0.6, 0.31, -0.52, 1.28, 0.325, 0.52, '#33363a', 'y');
  for (const [z, w] of [[-0.3, 0.09], [-0.15, 0.06]]) s.quad([1.2, 0.36, z + w / 2], [1.2, 0.36, z - w / 2], [1.27, 0.48, z - w / 2], [1.27, 0.48, z + w / 2], '#0f1011'), s.quad([1.2, 0.36, z - w / 2], [1.2, 0.36, z + w / 2], [1.27, 0.48, z + w / 2], [1.27, 0.48, z - w / 2], '#0f1011');
  // The white body behind: a box under the bench that runs back over the rear wheels, with a dark tray for bags on top.
  put(slab([[0.13, 0.3], [0.62, 0.32], [0.6, 0.62], [0.55, 0.67], [0.06, 0.68], [-0.48, 0.7], [-0.6, 0.67], [-0.64, 0.58], [-0.62, 0.4], [-0.57, 0.34], ...arc(-0.2, TYRE, 0.32, 170, 10, 8)], 1.18, 0.04, 3), WHITE); s.box(-0.56, 0.69, -0.46, -0.03, 0.715, 0.46, DARK, 'y');
  for (const e of [-1, 1]) put(new THREE.SphereGeometry(1, 8, 5), '#a3231d', new THREE.Matrix4().makeScale(0.025, 0.05, 0.05).setPosition(-0.635, 0.55, e * 0.47));
  // The bench: a cushion, a leaning back on two brackets, and a rail at either end.
  {
    const x = 0.4;
    const back = x - 0.31; put(slab(pad(x, 0.735, 0.54, 0.13, 0.05), 1.1, 0.045, 3), SEAT); put(slab(pad(back - 0.03, 1.04, 0.09, 0.4, 0.17, 0.04), 1.08, 0.035, 3), SEAT);
    /* The seam across the back. */ s.box(back - 0.03 + 0.018 - 0.026, 0.9, -0.012, back - 0.03 + 0.018 + 0.026, 1.17, 0.012, PIPING, 'yY');
    for (const e of [-1, 1]) { const z = e * 0.575; run([[x - 0.2, 0.68, z], [x - 0.22, 0.88, z], [x - 0.14, 0.93, z], [x + 0.05, 0.92, z], [x + 0.1, 0.86, z], [x + 0.09, 0.68, z]], 0.013, DARK); }
    for (const z of [-0.36, 0.36]) tube([back + 0.04, 0.68, z], [back - 0.09, 1.1, z], 0.016, FRAME, 5);
  }
  // A low rail round the tray.
  run([[-0.05, 0.7, -0.48], [-0.05, 0.86, -0.48], [-0.58, 0.86, -0.48], [-0.58, 0.86, 0.48], [-0.05, 0.86, 0.48], [-0.05, 0.7, 0.48]], 0.013, FRAME); for (const e of [-0.48, 0.48]) tube([-0.58, 0.68, e], [-0.58, 0.86, e], 0.013, FRAME);
  // The steering wheel on its column, in front of the driver.
  { const hub = new THREE.Vector3(1.0, 1.0, -0.27), dir = new THREE.Vector3(-0.62, 0.78, 0), m = new THREE.Matrix4().compose(hub, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir), new THREE.Vector3(1, 1, 1)); put(new THREE.TorusGeometry(0.17, 0.014, 6, 20), DARK, m); put(new THREE.CylinderGeometry(0.04, 0.05, 0.05, 10), DARK, m.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))); for (const a of [90, 210, 330]) { const q = new THREE.Vector3(Math.cos(a * Math.PI / 180) * 0.165, Math.sin(a * Math.PI / 180) * 0.165, 0).applyMatrix4(m); tube([hub.x, hub.y, hub.z], [q.x, q.y, q.z], 0.011, DARK, 4); } tube([hub.x, hub.y, hub.z], [1.34, 0.57, -0.27], 0.022, DARK); }
  // Wheels: a rounded tyre, a pale cover with five slots, and a hub.
  const T = TYRE, tyre: P2[] = [[0.12, -0.075], [T - 0.05, -0.098], [T - 0.015, -0.085], [T, -0.055], [T, 0.055], [T - 0.015, 0.085], [T - 0.05, 0.098], [0.13, 0.08]];
  for (const x of AXLES) { s.box(x - 0.03, T - 0.03, -0.45, x + 0.03, T + 0.03, 0.45, DARK, 'zZ'); for (const e of [-1, 1]) {
    const m = new THREE.Matrix4().makeRotationX(e * Math.PI / 2).setPosition(x, T, e * SIDE), lathe = (p: P2[], n: number) => toCreasedNormals(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n), 0.7); put(lathe(tyre, 20), '#191b1c', m); put(lathe([[0.145, 0.078], [0.138, 0.09], [0.115, 0.07], [0.05, 0.088], [0.04, 0.1], [0.001, 0.102]], 20), METAL, m);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3, d = e * (SIDE + 0.092), at = (r: number, o: number): P3 => [x + Math.cos(a + o) * r, T + Math.sin(a + o) * r, d]; const q: [P3, P3, P3, P3] = [at(0.066, -0.28), at(0.112, -0.26), at(0.112, 0.26), at(0.066, 0.28)]; if (e < 0) q.reverse(); s.quad(...q, '#2c2f31'); }
  } }
  // The roof, slightly crowned, on four thin posts; the front pair leans back with the windshield.
  { const L = 2.06, W = 1.24, cx = 0.54, y = 1.98, ring = (i: number, up: number): P3[] => ([[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]] as const).flatMap(([u, v, a]) => arc(cx + u * (L / 2 - 0.16), v * (W / 2 - 0.16), 0.16 - i, a, a + 90, 4)).map(([x, z]) => [x, y + up, z]), rings = [ring(0.05, 0.012), ring(0, 0), ring(0, 0.035), ring(0.03, 0.062), ring(0.1, 0.075)], n = rings[0].length; const g = new Soup();
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.quad(rings[k - 1][j], rings[k - 1][i], rings[k][i], rings[k][j]); }
    const top = rings[4], low = rings[0]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.quad(top[j], top[i], [cx + (top[i][0] - cx) * 0.7, y + 0.095, 0], [cx + (top[j][0] - cx) * 0.7, y + 0.095, 0]); g.quad(low[i], low[j], [cx + (low[j][0] - cx) * 0.7, y + 0.03, 0], [cx + (low[i][0] - cx) * 0.7, y + 0.03, 0]); }
    const q = g.geometry(), c = toCreasedNormals(q, 0.6); put(c, '#f4f5f3'); q.dispose(); }
  for (const e of [-0.53, 0.53]) { tube([1.42, 0.93, e], [1.12, 1.99, e], 0.018, FRAME); tube([-0.1, 0.66, e], [-0.3, 1.99, e], 0.016, FRAME); }
  // The windshield: two panes with a fold between them, seen from both sides.
  { const at = (t: number, z: number): P3 => [1.425 - 0.3 * t, 0.945 + 1.03 * t, z]; for (const [a, b] of [[0, 0.5], [0.52, 0.99]]) { const q: [P3, P3, P3, P3] = [at(a, 0.51), at(a, -0.51), at(b, -0.51), at(b, 0.51)]; glass.quad(...q, '#c4d6da'); glass.quad(q[1], q[0], q[3], q[2], '#c4d6da'); } tube(at(0.51, -0.52), at(0.51, 0.52), 0.011, DARK, 4); }
  // The mirror under the roof.
  s.box(1.0, 1.84, -0.16, 1.03, 1.92, 0.16, DARK);

  const shade: number[] = []; underShade(under, shade, 2.6, 1.1, new THREE.Matrix4().makeTranslation(MIDDLE, 0, 0));
  const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })), panes = clearMesh([[under, shade], [glass, 0.2]]);
  for (const q of [m, panes]) q.geometry.translate(-MIDDLE, 0, 0); m.name = 'golf-cart'; m.castShadow = m.receiveShadow = true; m.position.set(CART.x, 0, CART.z); m.add(panes); return m;
}
