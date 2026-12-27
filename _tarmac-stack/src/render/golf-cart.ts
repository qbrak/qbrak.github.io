import { lay } from './stoop.ts';
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { arc, clearMesh, pad, slab, underShade, type P2 } from './slab.ts';
import { Soup, type P3 } from './soup.ts';
import { finish, tinted } from './gfx/finish.ts';
import { cartFittings } from './fittings.ts';

/** Where the line crew's golf cart stands: at the metal wall between the shack and the entry, nose west. `l` and `w` are for walking round it. */
export const CART = { x: -20.3, z: -12.75, l: 2.8, w: 1.25 };
/** Its axles, ahead of its middle. */ export const CART_AXLES = [0.79, -0.91] as const;

const RED = '#b01c1e', RUBBER = '#212427', SEAT = '#a89a7d', PIPING = '#2a2c2f', LAMP = '#eef1ea', TAIL = '#b8261a', AMBER = '#d9822b', ROOF = '#e4e5e1', CHOCK = '#d8a512', COOL = '#1f5e4a', CREAM = '#ece6cf', DARK = '#1b1d1f', FRAME = '#2a2d30', METAL = '#a9aeb1', AXLES = [-0.2, 1.5], /** The middle of the cart, which `CART` gives the place of. */ MIDDLE = 0.71, TYRE = 0.245, SIDE = 0.51;
/** Middle of the steering wheel with somebody at it, in the frame of the whole cart: a little higher and nearer than it looks without. */ export const HELM = new THREE.Vector3(0.14, 1.12, -0.27);

/** What each colour is made of. */ const MADE = { [RED]: 'paint', [ROOF]: 'paint', [COOL]: 'paint', [CREAM]: 'paint', [RUBBER]: 'plain', '#191b1c': 'rubber', '#33363a': 'rubber', '#0f1011': 'rubber', [LAMP]: 'glass', [TAIL]: 'glass', [AMBER]: 'glass', [METAL]: 'metal', [CHOCK]: 'worn', '#c9d0d0': 'metal' } as const;
/** Snow lies only on the one that is parked, so the two do not share a material. */ const PARKED = {}, DRIVEN = {};
/** The jet center's diamond on both sides, under the bench, cut out as shapes, so that it costs no drawing of its own. The same emblem as `drawEmblem`, a hundred units from the middle to a corner. */
function badges(put: (g: THREE.BufferGeometry, color: string) => void) {
  const J: [number, number][] = [[3, 47.5], [27, 47.5], [27, -12]]; for (let i = 1; i <= 10; i++) { const a = -Math.PI * i / 10; J.push([-2 + 29 * Math.cos(a), -12 + 29 * Math.sin(a)]); } J.push([-31, -6], [-42, -6], [-23.5, 22], [-5, -6], [-16, -6]); for (let i = 10; i >= 0; i--) { const a = -Math.PI * i / 10; J.push([-2 + 14 * Math.cos(a), -12 + 14 * Math.sin(a)]); } J.push([12, 32.5], [3, 32.5]);
  const mark = new THREE.Shape(J.map(([x, y]) => new THREE.Vector2(x, y))), field = new THREE.Shape([[83, 0], [0, 83], [-83, 0], [0, -83]].map(([x, y]) => new THREE.Vector2(x, y))); field.holes.push(mark);
  /* Side by side in one plane, so that nothing lies on top of anything and flickers. */ const parts = [[() => new THREE.RingGeometry(83, 95, 4, 1), CREAM], [() => new THREE.ShapeGeometry(field), COOL], [() => new THREE.ShapeGeometry(mark), CREAM]] as const;
  for (const turn of [0, Math.PI]) for (const [make, color] of parts) put(make().scale(0.001, 0.001, 0.001).translate(0, 0, 0.5965).rotateY(turn).translate(0.31, 0.5, 0), color);
}

/**
 * The line crew's golf cart, for two people, about 2.8 m long: one bench, a shallow tray for bags behind it, a red body and a white roof on thin posts.
 * Two draw calls: everything solid in one mesh, and the windshield with the soft shade on the ground in another.
 * Its own frame has the nose along +x, the driver at -z and the ground at y = 0.
 * With `apart` it is made for driving: the wheels are groups of their own in `userData.wheels`, and the steering wheel is left out for the driver to bring. `helm` is where the middle of that goes.
 */
export function golfCart(apart = false): THREE.Mesh {
  const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), wheels: { m: THREE.Group; r: number }[] = [], under = new Soup(), s = new Soup(), glass = new Soup(), I = new THREE.Matrix4(), put = (g: THREE.BufferGeometry, c: string, m = I) => { s.add(g, m, c); g.dispose(); };
  const tube = (a: P3, b: P3, r: number, c: string, n = 6) => { const u = new THREE.Vector3(...a), v = new THREE.Vector3(...b), d = v.clone().sub(u), l = d.length(); put(new THREE.CylinderGeometry(r, r, l, n, 1, true), c, new THREE.Matrix4().compose(u.add(v).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); };
  const run = (p: P3[], r: number, c: string) => { for (let i = 1; i < p.length; i++) tube(p[i - 1], p[i], r, c); };

  // The nose, after a photo of a real fleet cart: a rounded hood, narrower than the wheels, sitting on a thick black rim.
  const smooth = (g: Soup, c: string, crease = 0.7) => { const q = g.geometry(); put(toCreasedNormals(q, crease), c); q.dispose(); };
  const hood = (rows: [number, number, number][], c: string, base = 0.58) => { const g = new Soup(), N = 22, at = ([x, w, top]: [number, number, number], i: number): P3 => { const a = i / N * Math.PI, k = Math.cos(a); return [x, base + (top - base) * Math.sin(a) ** 0.62, Math.sign(k) * w * Math.abs(k) ** 0.62]; }; for (let r = 1; r < rows.length; r++) for (let i = 0; i < N; i++) g.quad(at(rows[r - 1], i), at(rows[r], i), at(rows[r], i + 1), at(rows[r - 1], i + 1)); smooth(g, c); };
  hood([[1.29, 0.525, 0.955], [1.42, 0.535, 0.95], [1.56, 0.538, 0.92], [1.7, 0.53, 0.872], [1.82, 0.508, 0.815], [1.91, 0.47, 0.755], [1.97, 0.42, 0.695], [2.0, 0.36, 0.64], [2.005, 0.3, 0.581]], RED);
  // The rim runs from the sill up over one front wheel, round the nose as the bumper, and down the other side.
  { const half: P3[] = [[1.1, 0.27, 0.565], [1.14, 0.36, 0.57], [1.19, 0.47, 0.58], [1.27, 0.545, 0.59], [1.38, 0.578, 0.598], [1.55, 0.585, 0.602], [1.72, 0.582, 0.598], [1.86, 0.578, 0.575], [1.965, 0.572, 0.52], [2.035, 0.567, 0.42], [2.068, 0.564, 0.28], [2.08, 0.563, 0.12]], line = [...half, ...half.map(([x, y, z]): P3 => [x, y, -z]).reverse()], lip: P2[] = [[-0.17, 0.035], [-0.045, 0.045], [-0.012, 0.03], [0.004, 0], [-0.004, -0.035], [-0.035, -0.052], [-0.17, -0.045]], g = new Soup(), v = new THREE.Vector3();
    const rings = line.map((c, i) => { const a = new THREE.Vector3(...line[Math.max(0, i - 1)]), d = new THREE.Vector3(...line[Math.min(line.length - 1, i + 1)]).sub(a).normalize(), out = new THREE.Vector3(-d.z, 0, d.x); if (out.lengthSq() < 0.01) out.set(0, 0, 1); /* On the legs the way out is sideways, whichever way the rim climbs. */ if (i < 5) out.set(0, 0, 1); if (i > line.length - 6) out.set(0, 0, -1); out.normalize(); const up = d.clone().cross(out).normalize(); if (up.y < 0 || (Math.abs(up.y) < 0.6 && up.x > 0)) up.negate(); return lip.map(([o, u]): P3 => { v.set(...c).addScaledVector(out, o).addScaledVector(up, u); return [v.x, v.y, v.z]; }); });
    for (let r = 1; r < rings.length; r++) for (let i = 1; i < lip.length; i++) g.quad(rings[r - 1][i], rings[r][i], rings[r][i - 1], rings[r - 1][i - 1]); smooth(g, RUBBER, 0.9); }
  // Under the rim, between the wheels: the dark front of the frame with a ribbed grille.
  put(slab([[1.16, 0.28], [1.84, 0.28], [1.86, 0.55], [1.32, 0.6], [1.27, 0.6]], 0.72, 0.02, 1), DARK); put(slab([[1.8, 0.29], [1.95, 0.3], [2.0, 0.36], [2.005, 0.54], [1.8, 0.55]], 0.56, 0.05, 2), RUBBER); for (const y of [0.35, 0.4, 0.45, 0.5]) s.box(1.99, y, -0.22, 2.018, y + 0.022, 0.22, '#43474b');
  // Slim headlights let into the rim.
  for (const e of [-1, 1]) { for (const [c, k, o] of [['#0d0e0f', 1.12, 0], [METAL, 1, 0.006], [LAMP, 0.84, 0.014]] as const) put(new THREE.SphereGeometry(1, 16, 8), c, new THREE.Matrix4().makeRotationY(-e * 0.22).multiply(new THREE.Matrix4().makeScale(0.024, 0.038 * k, 0.1 * k)).setPosition(2.05 + o, 0.57, e * 0.32)); put(new THREE.SphereGeometry(1, 10, 6), AMBER, new THREE.Matrix4().makeRotationY(-e * 0.9).multiply(new THREE.Matrix4().makeScale(0.016, 0.022, 0.045)).setPosition(1.996, 0.572, e * 0.497)); }
  // A bright strip along the foot of the hood.
  run([[1.98, 0.612, -0.36], [2.018, 0.606, -0.18], [2.026, 0.604, 0], [2.018, 0.606, 0.18], [1.98, 0.612, 0.36]], 0.007, METAL);
  // The dash: a black hood over it, two open bins and a key switch, facing the bench.
  hood([[1.16, 0.505, 0.95], [1.18, 0.525, 0.975], [1.25, 0.535, 0.985], [1.3, 0.535, 0.972], [1.33, 0.525, 0.945]], DARK, 0.6); put(slab([[1.175, 0.6], [1.2, 0.6], [1.2, 0.9], [1.175, 0.9]], 0.94, 0.01, 1), '#2b2e31'); for (const [a, b] of [[-0.44, -0.37], [-0.17, 0.08], [0.14, 0.42]]) s.box(1.168, 0.72, a, 1.176, 0.84, b, '#0e0f10', 'x'); put(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8), METAL, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(1.165, 0.67, -0.12));
  // The floor and the sills along it, dark where the feet go.
  s.box(-0.62, 0.25, -0.42, 1.3, 0.31, 0.42, FRAME); for (const e of [-1, 1]) { const z = e * 0.55; s.box(0.13, 0.24, z - 0.035, 1.18, 0.33, z + 0.035, DARK); } s.box(0.6, 0.31, -0.52, 1.28, 0.325, 0.52, '#33363a', 'y');
  for (const [z, w] of [[-0.3, 0.09], [-0.15, 0.06]]) s.quad([1.2, 0.36, z + w / 2], [1.2, 0.36, z - w / 2], [1.27, 0.48, z - w / 2], [1.27, 0.48, z + w / 2], '#0f1011'), s.quad([1.2, 0.36, z - w / 2], [1.2, 0.36, z + w / 2], [1.27, 0.48, z + w / 2], [1.27, 0.48, z - w / 2], '#0f1011');
  // The red body behind: a box under the bench that runs back over the rear wheels, with a dark tray for bags on top.
  put(slab([[0.13, 0.3], [0.62, 0.32], [0.6, 0.62], [0.55, 0.67], [0.06, 0.68], [-0.48, 0.7], [-0.6, 0.67], [-0.64, 0.58], [-0.62, 0.4], [-0.57, 0.34], ...arc(-0.2, TYRE, 0.32, 170, 10, 8)], 1.18, 0.04, 3), RED); s.box(-0.56, 0.69, -0.46, -0.03, 0.715, 0.46, DARK, 'y');
  for (const e of [-1, 1]) for (const [c, k, o] of [[DARK, 1.35, 0], [METAL, 1.16, 0.005], [TAIL, 1, 0.01]] as const) put(new THREE.SphereGeometry(1, 14, 6), c, new THREE.Matrix4().makeScale(0.025, 0.05 * k, 0.05 * k).setPosition(-0.635 - o, 0.55, e * 0.47));
  badges((g, c) => put(g, c));
  // Black lips round the rear wheels, a pale line along the side, and a bar across the back.
  for (const e of [-1, 1]) { put(new THREE.TorusGeometry(0.322, 0.016, 6, 18, Math.PI * 160 / 180).rotateZ(Math.PI * 10 / 180), RUBBER, new THREE.Matrix4().makeTranslation(-0.2, TYRE, e * 0.585)); s.box(0.05, 0.632, e * 0.5925 - 0.0015, 0.56, 0.644, e * 0.5925 + 0.0015, ROOF); } run([[-0.6, 0.36, -0.44], [-0.69, 0.36, -0.4], [-0.69, 0.36, 0.4], [-0.6, 0.36, 0.44]], 0.02, RUBBER);
  // What the line crew carries about: a cool box and a pair of chocks.
  put(slab([[-0.4, 0.716], [-0.1, 0.716], [-0.1, 0.92], [-0.4, 0.92]], 0.42, 0.02, 1).translate(0, 0, 0.2), COOL); put(slab([[-0.41, 0.922], [-0.09, 0.922], [-0.1, 0.965], [-0.4, 0.965]], 0.44, 0.014, 1).translate(0, 0, 0.2), ROOF); for (const x of [-0.36, -0.2]) put(slab([[x - 0.07, 0.716], [x + 0.07, 0.716], [x + 0.02, 0.8], [x - 0.02, 0.8]], 0.26, 0.008, 1).translate(0, 0, -0.24), CHOCK);
  // The bench: a cushion, a leaning back on two brackets, and a rail at either end.
  {
    const x = 0.4;
    const back = x - 0.31; put(slab(pad(x, 0.735, 0.54, 0.13, 0.05), 1.1, 0.045, 3), SEAT); put(slab(pad(back - 0.03, 1.04, 0.09, 0.4, 0.17, 0.04), 1.08, 0.035, 3), SEAT);
    /* Dark piping along the cushion, and a cup of coffee in a holder on the dash. */ s.box(x + 0.262, 0.735, -0.5, x + 0.275, 0.747, 0.5, PIPING); put(new THREE.TorusGeometry(0.04, 0.007, 6, 16).rotateX(Math.PI / 2), DARK, new THREE.Matrix4().makeTranslation(1.12, 0.89, -0.02)); put(new THREE.CylinderGeometry(0.038, 0.029, 0.11, 16), ROOF, new THREE.Matrix4().makeTranslation(1.12, 0.905, -0.02)); put(new THREE.CylinderGeometry(0.0375, 0.034, 0.035, 16, 1, true), COOL, new THREE.Matrix4().makeTranslation(1.1195, 0.912, -0.02)); put(new THREE.CylinderGeometry(0.036, 0.041, 0.014, 16), DARK, new THREE.Matrix4().makeTranslation(1.12, 0.966, -0.02));
    /* The seam across the back. */ s.box(back - 0.03 + 0.018 - 0.026, 0.9, -0.012, back - 0.03 + 0.018 + 0.026, 1.17, 0.012, PIPING, 'yY');
    for (const e of [-1, 1]) { const z = e * 0.575; run([[x - 0.2, 0.68, z], [x - 0.22, 0.88, z], [x - 0.14, 0.93, z], [x + 0.05, 0.92, z], [x + 0.1, 0.86, z], [x + 0.09, 0.68, z]], 0.013, DARK); }
    for (const z of [-0.36, 0.36]) tube([back + 0.04, 0.68, z], [back - 0.09, 1.1, z], 0.016, FRAME, 5);
  }
  // A low rail round the tray.
  run([[-0.05, 0.7, -0.48], [-0.05, 0.86, -0.48], [-0.58, 0.86, -0.48], [-0.58, 0.86, 0.48], [-0.05, 0.86, 0.48], [-0.05, 0.7, 0.48]], 0.013, FRAME); for (const e of [-0.48, 0.48]) tube([-0.58, 0.68, e], [-0.58, 0.86, e], 0.013, FRAME);
  // The steering wheel on its column, in front of the driver.
  { const hub = apart ? HELM.clone().add(new THREE.Vector3(MIDDLE, 0, 0)) : new THREE.Vector3(1.0, 1.0, -0.27), dir = new THREE.Vector3(-0.62, 0.78, 0), m = new THREE.Matrix4().compose(hub, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir), new THREE.Vector3(1, 1, 1)); if (apart) hub.y -= 0.02; else { put(new THREE.TorusGeometry(0.17, 0.014, 6, 20), DARK, m); put(new THREE.CylinderGeometry(0.04, 0.05, 0.05, 10), DARK, m.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2))); for (const a of [90, 210, 330]) { const q = new THREE.Vector3(Math.cos(a * Math.PI / 180) * 0.165, Math.sin(a * Math.PI / 180) * 0.165, 0).applyMatrix4(m); tube([hub.x, hub.y, hub.z], [q.x, q.y, q.z], 0.011, DARK, 4); } } tube([hub.x, hub.y, hub.z], [1.34, 0.57, -0.27], 0.022, DARK); }
  // Wheels: a rounded tyre, an alloy rim with seven spokes, and a hub.
  const T = TYRE, tyre: P2[] = [[0.12, -0.075], [T - 0.05, -0.098], [T - 0.015, -0.085], [T, -0.055], [T, 0.055], [T - 0.015, 0.085], [T - 0.05, 0.098], [0.13, 0.08]];
  for (const x of AXLES) { s.box(x - 0.03, T - 0.03, -0.45, x + 0.03, T + 0.03, 0.45, DARK, 'zZ'); for (const e of [-1, 1]) {
    const own = apart ? new Soup() : s, put = (g: THREE.BufferGeometry, c: string, m: THREE.Matrix4) => { own.add(g, m, c); g.dispose(); }, m = new THREE.Matrix4().makeRotationX(e * Math.PI / 2).setPosition(x, T, e * SIDE), lathe = (p: P2[], n: number) => toCreasedNormals(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n), 0.7); put(lathe(tyre, 20), '#191b1c', m); put(lathe([[0.145, 0.078], [0.138, 0.09], [0.115, 0.07], [0.05, 0.088], [0.04, 0.1], [0.001, 0.102]], 20), METAL, m);
    /* Seven spokes: the dark gaps between them. */ for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.3, d = e * (SIDE + 0.093), at = (r: number, o: number): P3 => [x + Math.cos(a + o) * r, T + Math.sin(a + o) * r, d], q: [P3, P3, P3, P3] = [at(0.056, -0.2), at(0.118, -0.31), at(0.118, 0.31), at(0.056, 0.2)]; if (e < 0) q.reverse(); own.quad(...q, '#26292b'); }
    if (apart) { const g = own.geometry(), hub = new THREE.Group(), roll = tinted(new THREE.Mesh(g, paint), MADE, DRIVEN); g.translate(-x, -T, -e * SIDE); roll.castShadow = roll.receiveShadow = true; hub.position.set(x - MIDDLE, T, e * SIDE); hub.add(roll); wheels.push({ m: hub, r: T }); }
  } }
  // The roof, slightly crowned, on four thin posts; the front pair leans back with the windshield.
  { const L = 2.06, W = 1.24, cx = 0.54, y = 1.98, ring = (i: number, up: number): P3[] => ([[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]] as const).flatMap(([u, v, a]) => arc(cx + u * (L / 2 - 0.16), v * (W / 2 - 0.16), 0.16 - i, a, a + 90, 4)).map(([x, z]) => [x, y + up, z]), rings = [ring(0.05, 0.012), ring(0, 0), ring(0, 0.035), ring(0.03, 0.062), ring(0.1, 0.075)], n = rings[0].length; const g = new Soup();
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.quad(rings[k - 1][j], rings[k - 1][i], rings[k][i], rings[k][j]); }
    const top = rings[4], low = rings[0]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.quad(top[j], top[i], [cx + (top[i][0] - cx) * 0.7, y + 0.095, 0], [cx + (top[j][0] - cx) * 0.7, y + 0.095, 0]); g.quad(low[i], low[j], [cx + (low[j][0] - cx) * 0.7, y + 0.03, 0], [cx + (low[i][0] - cx) * 0.7, y + 0.03, 0]); }
    const q = g.geometry(), c = toCreasedNormals(q, 0.6); put(c, ROOF); q.dispose(); }
  for (const e of [-0.53, 0.53]) { tube([-0.1, 0.66, e], [-0.3, 1.99, e], 0.018, FRAME, 8); run([[-0.147, 0.97, e], [-0.12, 1.0, e * 1.1], [-0.17, 1.33, e * 1.1], [-0.206, 1.36, e]], 0.011, METAL); }
  // The front posts stand on the sills, lean forward to the dash and then back to the roof.
  for (const e of [-1, 1]) run([[1.13, 0.36, e * 0.592], [1.33, 0.82, e * 0.578], [1.365, 0.98, e * 0.56], [1.1, 1.99, e * 0.545]], 0.024, RUBBER);
  // The windshield: two panes with a fold between them, seen from both sides.
  { const at = (t: number, z: number): P3 => [1.372 - 0.262 * t, 0.985 + 0.98 * t, z]; for (const [a, b] of [[0, 0.5], [0.52, 0.99]]) { const q: [P3, P3, P3, P3] = [at(a, 0.51), at(a, -0.51), at(b, -0.51), at(b, 0.51)]; glass.quad(...q, '#c4d6da'); glass.quad(q[1], q[0], q[3], q[2], '#c4d6da'); } /* Thinner for whoever sits right behind it, or it hides the way ahead. */ tube(at(0.51, -0.52), at(0.51, 0.52), apart ? 0.006 : 0.013, '#c9d0d0', 4); for (const e of [-0.4, 0.4]) s.box(1.34, 0.95, e - 0.035, 1.385, 1.01, e + 0.035, DARK); }
  // The mirror under the roof.
  s.box(1.0, 1.84, -0.16, 1.03, 1.92, 0.16, DARK);

  const shade: number[] = []; underShade(under, shade, 2.6, 1.1, new THREE.Matrix4().makeTranslation(MIDDLE, 0, 0));
  const m = tinted(new THREE.Mesh(s.geometry(), paint), MADE, apart ? DRIVEN : PARKED), panes = clearMesh([[under, shade], [glass, 0.2]]);
  for (const q of [m, panes]) q.geometry.translate(-MIDDLE, 0, 0); m.name = 'golf-cart'; m.castShadow = m.receiveShadow = true; m.position.set(CART.x, lay(CART.x, CART.z), CART.z); m.add(panes); if (apart) { const f = cartFittings(); f.position.x = -MIDDLE; m.add(f); } for (const w of wheels) m.add(w.m); m.userData.wheels = wheels; return m;
}
