import * as THREE from 'three';
import { plowFittings } from '../render/fittings.ts';
import { PRESS } from '../render/contact.ts';
import type { Tug } from '../engine/index.ts';
import { std } from '../render/aircraft-mesh.ts';
import { Dash } from '../render/dash.ts';
import { DriverMesh } from '../render/driver.ts';
import { Kit, tag } from '../render/tug-mesh.ts';
import { BLADE, LOADER, type Digger } from './digger.ts';
import { Road, rough } from '../walk/springs.ts';

type P = [number, number];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const YELLOW = tag(std('#e9ab12', 0.42, 0.05), 'paint'), FADED = tag(std('#cf8a4e', 0.7, 0.02), 'paint'), BLACK = tag(std('#17181a', 0.5, 0.1), 'plain'), RUBBER = tag(std('#141414', 0.95), 'rubber'), RIM = tag(std('#d99f14', 0.5, 0.1), 'paint'), STEEL = tag(std('#b9bdc0', 0.35, 0.7), 'metal'), IRON = tag(std('#3a3d40', 0.7, 0.3), 'plain'), CHAR = tag(std('#2b2f33', 0.42, 0.05), 'paint'), WHITE = tag(std('#dfe1df', 0.4), 'paint'), FLAG = tag(std('#c22a1c', 0.4), 'paint'), WORN = tag(std('#8e9396', 0.4, 0.6), 'metal'), SEALED = tag(std('#26313a', 0.15, 0.2), 'plain');
const LAMP = tag(new THREE.MeshBasicMaterial({ color: '#fff3d2' }), 'glass'), RED = tag(new THREE.MeshBasicMaterial({ color: '#b3141a' }), 'glass');
/** The plows by the gate stand in the open and get snow worked into their materials, and what is hooked like that can no longer be joined into few drawings. So the one that is driven has materials of its own. */
const OWN = new Map([YELLOW, FADED, BLACK, RUBBER, RIM, STEEL, IRON, CHAR, WHITE, FLAG, WORN, SEALED, LAMP, RED].map((m): [THREE.Material, THREE.Material] => [m, m.clone()]));
const H = LOADER.hinge!, HB = LOADER.wheelbase / 2, TR = LOADER.track / 2, WR = LOADER.wheelR, WW = 0.6;
/** Mouth of the upright exhaust, in the machine's own frame. */ export const STACK = V(-2.05, 3.0, 0.42);
/** Where the lift arms turn, and where the blade hangs, measured from the hinge. */ const TOWER = V(0.75, 1.62, 0), PIN = V(BLADE.reach - H - 0.42, 0.42, 0);

/** Earthmover tyre lying across z: a fat carcass with slanted lugs, and a dished yellow rim with a dark hub. `chains` are for snow. */
function bigWheel(r: number, w: number, out: number, chains = false) {
  const g = new THREE.Group(), k = new Kit(), h = w / 2, rim = r * 0.56, turn = (p: P[], n: number) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n).rotateX(out * Math.PI / 2);
  k.add(RUBBER, turn([[rim, -h * 0.8], [rim * 1.15, -h * 0.98], [r * 0.8, -h], [r * 0.92, -h * 0.88], [r * 0.955, -h * 0.5], [r * 0.955, h * 0.5], [r * 0.92, h * 0.88], [r * 0.8, h], [rim * 1.15, h * 0.98], [rim, h * 0.8]], 36));
  const n = 18; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? 0.5 : 0)) / n * Math.PI * 2; k.add(RUBBER, new THREE.BoxGeometry(r * 0.06, 0.1, w * 0.5).rotateX(s * 0.45).translate(r * 0.97, 0, s * h * 0.52).rotateZ(a)); }
  k.add(RIM, turn([[rim * 1.03, h * 0.84], [rim * 0.97, h * 0.92], [rim * 0.9, h * 0.86], [rim * 0.86, h * 0.3], [rim * 0.78, h * 0.16], [rim * 0.55, h * 0.1], [rim * 0.5, h * 0.12]], 40)); /* A black lock ring, and the hub with its planet gears under a cover. */ k.add(BLACK, new THREE.TorusGeometry(rim * 1.02, 0.016, 8, 40).translate(0, 0, out * h * 0.9)); k.add(CHAR, turn([[rim * 0.52, h * 0.1], [rim * 0.5, h * 0.42], [rim * 0.44, h * 0.5], [rim * 0.24, h * 0.54], [rim * 0.22, h * 0.66], [rim * 0.18, h * 0.7], [0.001, h * 0.7]], 32)); for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2; k.rod(STEEL, 0.014, V(Math.cos(a) * rim * 0.36, Math.sin(a) * rim * 0.36, out * h * 0.48), V(Math.cos(a) * rim * 0.36, Math.sin(a) * rim * 0.36, out * h * 0.56), 6); } k.rod(BLACK, 0.012, V(rim * 0.8, 0, out * h * 0.16), V(rim * 0.8, 0, out * h * 0.4), 6);
  if (chains) { /* Two rings on each wall, and a ladder of links across the tread. */ const R = r * 0.985, m = 14; for (const s of [-1, 1]) k.add(WORN, new THREE.TorusGeometry(r * 0.84, 0.011, 6, 42).translate(0, 0, s * (h + 0.012))); for (let i = 0; i < m; i++) { const a = (i + 0.25) / m * Math.PI * 2, b = a + 0.5 / m * Math.PI * 2, P = (t: number, q: number, z: number) => V(Math.cos(t) * q, Math.sin(t) * q, z); for (const s of [-1, 1]) { k.rod(WORN, 0.013, P(a, r * 0.84, s * (h + 0.012)), P(a, R + 0.012, s * h * 0.86), 5); k.rod(WORN, 0.015, P(a, R + 0.012, s * h * 0.86), P(b, R + 0.016, 0), 5); } } } k.add(RIM, new THREE.CylinderGeometry(rim, rim, w * 0.7, 24).rotateX(Math.PI / 2).translate(0, 0, -out * h * 0.25));
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, x = Math.cos(a) * rim * 0.66, y = Math.sin(a) * rim * 0.66; k.rod(STEEL, 0.017, V(x, y, out * h * 0.1), V(x, y, out * h * 0.24), 6); }
  k.build(g); return g;
}
/** Arch over a wheel at `x`, open below. */
const arch = (k: Kit, m: THREE.Material, x: number, s: number, a0: number, a1: number) => { const o = (a: number, R: number): P => [x + Math.cos(a) * R, WR + Math.sin(a) * R], n = 8; k.slab(m, [...[...Array(n + 1)].map((_, i) => o(a0 + (a1 - a0) * i / n, WR + 0.17)), ...[...Array(n + 1)].map((_, i) => o(a1 - (a1 - a0) * i / n, WR + 0.11))], s > 0 ? TR - 0.3 : -TR - 0.33, s > 0 ? TR + 0.33 : -TR + 0.3, 0.012); };

/** Back half: frame, engine under a sloping hood, counterweight, steps and cab. `old` is an older cab with sheet-metal sides. */
function back(k: Kit, old: boolean) {
  k.slab(BLACK, [[-2.7, 0.62], [0.0, 0.62], [0.0, 1.2], [-2.7, 1.2]], -0.45, 0.45, 0.03); k.rod(BLACK, 0.2, V(-HB, WR, -TR), V(-HB, WR, TR), 16); k.box(BLACK, -HB - 0.24, -HB + 0.24, WR - 0.24, WR + 0.24, -0.3, 0.3);
  // Hood, with the radiator grille in its tail and louvres in its sides.
  k.slab(YELLOW, [[-2.92, 1.1], [-1.5, 1.1], [-1.5, 2.16], [-2.3, 2.1], [-2.86, 1.92]], -0.68, 0.68, 0.06); for (let i = 0; i < 9; i++) k.box(IRON, -2.945, -2.9, 1.22 + i * 0.07, 1.25 + i * 0.07, -0.52, 0.52); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(BLACK, -2.62 + i * 0.15, -2.54 + i * 0.15, 1.45, 1.86, s * 0.685 - 0.006, s * 0.685 + 0.006);
  // A dark band over the hood with the seams of its panels, grab rails, the filler cap, and the frame round the grille.
  k.slab(CHAR, [[-2.33, 2.104], [-1.52, 2.168], [-1.52, 2.176], [-2.33, 2.112]], -0.3, 0.3, 0.002); for (const s of [-1, 1]) { k.box(CHAR, -2.8, -1.52, 1.27, 1.35, s * 0.685 - 0.005, s * 0.685 + 0.005); k.rod(BLACK, 0.014, V(-2.7, 2.06, s * 0.5), V(-1.7, 2.24, s * 0.5), 8); for (const [x, y] of [[-2.7, 1.98], [-1.7, 2.14]]) k.rod(BLACK, 0.012, V(x, y, s * 0.5), V(x, y + 0.09, s * 0.5), 6); k.box(CHAR, -2.955, -2.88, 1.16, 1.88, s * 0.56 - 0.025, s * 0.56 + 0.025); } for (const y of [1.175, 1.87]) k.box(CHAR, -2.955, -2.88, y - 0.02, y + 0.02, -0.53, 0.53);
  // Red and white boards on the counterweight, a tow pin, and flaps behind the wheels.
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.box(i % 2 ? WHITE : FLAG, -3.006, -2.99, 0.7, 0.82, s * (0.42 + i * 0.13) - 0.063, s * (0.42 + i * 0.13) + 0.063); k.box(IRON, -3.09, -2.98, 0.7, 0.74, -0.1, 0.1); k.box(IRON, -3.09, -2.98, 0.82, 0.86, -0.1, 0.1); k.rod(STEEL, 0.022, V(-3.05, 0.66, 0), V(-3.05, 0.93, 0), 12);
  k.slab(YELLOW, [[-3.0, 0.62], [-2.62, 0.55], [-2.55, 1.16], [-3.0, 1.16]], -1.2, 1.2, 0.07); for (const s of [-1, 1]) { k.box(RED, -3.015, -2.99, 0.92, 1.02, s * 0.98 - 0.12, s * 0.98 + 0.12); arch(k, YELLOW, -HB, s, 0.25, 2.75); k.box(BLACK, -0.75, 0.02, 0.62, 1.3, s * 0.95 - 0.33, s * 0.95 + 0.33); for (let i = 0; i < 3; i++) k.box(IRON, -0.68, -0.1, 0.5 + i * 0.34, 0.54 + i * 0.34, s * 1.16 - 0.16, s * 1.16 + 0.16); k.rod(YELLOW, 0.02, V(-0.72, 1.3, s * 1.2), V(-0.72, 2.2, s * 1.1), 8); k.rod(YELLOW, 0.02, V(-0.72, 2.2, s * 1.1), V(-0.8, 2.2, s * 0.78), 8); }
  k.rod(IRON, 0.08, V(STACK.x, 2.05, STACK.z), V(STACK.x, 2.5, STACK.z), 16); k.rod(STEEL, 0.05, V(STACK.x, 2.5, STACK.z), V(STACK.x, STACK.y - 0.04, STACK.z), 14); k.rod(BLACK, 0.09, V(-1.95, 2.05, -0.4), V(-1.95, 2.42, -0.4), 16); k.rod(BLACK, 0.13, V(-1.95, 2.42, -0.4), V(-1.95, 2.52, -0.4), 16);
  // Cab: narrow front with leaning posts, as on the real one, so the arms and the blade are in plain sight.
  const f = 1.5, y = 3.2, x0 = -1.5, x1 = -0.06, w = 0.74; k.box(BLACK, x0, x1, f - 0.2, f, -w + 0.006, w - 0.006); k.slab(YELLOW, [[x1 - 0.06, f - 0.2], [x1 + 0.02, f - 0.2], [x1, 2.02], [x1 - 0.08, 2.02]], -w, w, 0.02); k.slab(YELLOW, [[x0 - 0.02, f - 0.2], [x0 + 0.07, f - 0.2], [x0 + 0.07, 2.18], [x0 - 0.02, 2.18]], -w, w, 0.02);
  const post = old ? YELLOW : BLACK; for (const s of [-1, 1]) { k.rod(post, 0.045, V(x1 - 0.03, f, s * w), V(x1 - 0.2, y, s * (w - 0.06)), 8); k.rod(post, 0.045, V(x0 + 0.03, f, s * w), V(x0 + 0.03, y, s * (w - 0.06)), 8); k.rod(post, 0.03, V(-0.92, f, s * w), V(-0.92, y, s * (w - 0.06)), 8); k.box(YELLOW, x0, -0.92, f, 2.05, s * w - 0.02, s * w + 0.02);
    k.rod(BLACK, 0.016, V(x1 - 0.12, 2.75, s * w), V(x1 + 0.1, 2.8, s * (w + 0.4)), 6); k.box(BLACK, x1 + 0.07, x1 + 0.13, 2.55, 3.0, s * (w + 0.42) - 0.12, s * (w + 0.42) + 0.12); k.box(LAMP, x1 - 0.12, x1 - 0.08, y + 0.02, y + 0.12, s * 0.5 - 0.1, s * 0.5 + 0.1); if (old) k.box(SEALED, x0 + 0.05, -0.95, 2.05, y - 0.05, s * (w - 0.04) - 0.01, s * (w - 0.04) + 0.01); }
  // Work lamps on the back of the roof, a wiper, a headrest of the seat behind the driver, and an aerial.
  for (const s of [-1, 1]) { k.box(BLACK, x0 - 0.1, x0 - 0.02, y - 0.12, y - 0.01, s * 0.5 - 0.09, s * 0.5 + 0.09); k.box(WHITE, x0 - 0.112, x0 - 0.1, y - 0.11, y - 0.02, s * 0.5 - 0.075, s * 0.5 + 0.075); k.box(FLAG, x1 - 0.025, x1 - 0.015, y + 0.03, y + 0.1, s * 0.25 - 0.05, s * 0.25 + 0.05); } k.rod(BLACK, 0.008, V(x1 + 0.0, 2.05, 0.1), V(x1 - 0.09, 2.6, 0.42), 6); k.rod(BLACK, 0.006, V(x0 + 0.1, y + 0.1, -0.6), V(x0 - 0.05, y + 0.85, -0.62), 5);
  k.slab(old ? YELLOW : BLACK, [[x0 - 0.1, y], [x1 - 0.06, y], [x1 - 0.1, y + 0.13], [x0 - 0.05, y + 0.15]], -w - 0.05, w + 0.05, 0.02);
}
/** Front half, measured from the hinge: frame, axle, arches, arm tower, and lamps on stalks. */
function front(k: Kit) {
  const x = HB - H; k.rod(BLACK, 0.13, V(0, 0.7, 0), V(0, 1.3, 0), 16); k.slab(YELLOW, [[0.05, 0.75], [x + 0.35, 0.6], [x + 0.5, 0.95], [1.15, 1.3], [0.98, 1.78], [0.55, 1.78], [0.35, 1.25], [0.05, 1.15]], -0.42, 0.42, 0.05); k.rod(BLACK, 0.2, V(x, WR, -TR), V(x, WR, TR), 16); k.box(BLACK, x - 0.24, x + 0.24, WR - 0.24, WR + 0.24, -0.3, 0.3);
  // Steering rams on both sides of the hinge, hoses that sag between the halves, and steel lines to the arms.
  for (const s of [-1, 1]) { k.rod(CHAR, 0.06, V(0.62, 0.86, s * 0.47), V(0.22, 0.9, s * 0.46), 14); k.rod(STEEL, 0.03, V(0.24, 0.9, s * 0.46), V(-0.02, 0.92, s * 0.46), 12); const p = [V(0.45, 1.24, s * 0.2), V(0.25, 1.36, s * 0.24), V(0.05, 1.22, s * 0.27), V(-0.06, 1.12, s * 0.27)]; for (let i = 0; i < 3; i++) k.rod(RUBBER, 0.02, p[i], p[i + 1], 8); k.rod(STEEL, 0.012, V(0.6, 1.79, s * 0.2), V(0.95, 1.79, s * 0.2), 6); }
  for (const s of [-1, 1]) { arch(k, YELLOW, x, s, 0.75, 2.75); k.rod(IRON, 0.03, V(0.95, 1.6, s * 0.4), V(1.0, 1.95, s * 0.98), 8); k.box(BLACK, 0.95, 1.06, 1.9, 2.12, s * 1.0 - 0.13, s * 1.0 + 0.13); k.box(LAMP, 1.055, 1.075, 1.93, 2.09, s * 1.0 - 0.1, s * 1.0 + 0.1); }
}
/** Lift arms, from the pivot at the tower to the pin behind the blade. */
function arms(k: Kit) {
  const x = PIN.x - TOWER.x, y = PIN.y - TOWER.y; for (const s of [-1, 1]) { k.slab(YELLOW, [[-0.08, -0.12], [0.65, -0.2], [x + 0.06, y - 0.14], [x + 0.1, y + 0.12], [0.95, 0.16], [0.35, 0.2], [-0.08, 0.13]], s * 0.56 - 0.07, s * 0.56 + 0.07, 0.02); k.rod(CHAR, 0.075, V(0.0, -0.645, s * 0.46), V(0.46, -0.426, s * 0.48), 16); k.rod(STEEL, 0.042, V(0.42, -0.445, s * 0.48), V(0.85, -0.24, s * 0.5), 14); /* Pins at both ends. */ for (const [a, b] of [[0, 0], [x, y]]) k.rod(CHAR, 0.075, V(a, b, s * 0.56 - 0.085), V(a, b, s * 0.56 + 0.085), 18); }
  k.rod(BLACK, 0.1, V(0.98, -0.3, -0.56), V(0.98, -0.3, 0.56), 12); k.slab(YELLOW, [[0.8, 0.2], [0.95, 0.2], [1.12, -0.4], [1.02, -0.75], [0.92, -0.4]], -0.09, 0.09, 0.02); k.rod(CHAR, 0.075, V(0.02, -0.06, 0), V(0.46, 0.05, 0), 16); k.rod(STEEL, 0.042, V(0.42, 0.04, 0), V(0.86, 0.14, 0), 14); k.rod(YELLOW, 0.06, V(1.02, -0.68, 0), V(x + 0.05, y + 0.42, 0), 10);
}
/** A box blade. Origin on the pavement under the cutting edge, x ahead. Curved wall, side plates that taper forward, rubber edge, ribs behind. */
function blade(k: Kit, wide: number, m: THREE.Material, T: number = BLADE.tall) {
  const W = wide / 2, L = BLADE.plate; k.slab(m, [[0.0, 0.12], [-0.08, 0.4], [-0.09, 0.75], [-0.02, 1.02], [0.12, T], [0.08, T + 0.03], [-0.07, 1.04], [-0.14, 0.76], [-0.13, 0.4], [-0.05, 0.1]], -W + 0.01, W - 0.01, 0.008); k.box(RUBBER, -0.06, -0.01, 0.0, 0.2, -W + 0.02, W - 0.02); /* A steel bar with its bolts holds the edge, and above it the snow has rubbed the paint off. */ k.box(WORN, -0.012, 0.012, 0.13, 0.24, -W + 0.06, W - 0.06); for (let i = 0; i < Math.round(wide / 0.32); i++) { const z = (i + 0.5) / Math.round(wide / 0.32) * (wide - 0.2) - W + 0.1; k.rod(IRON, 0.016, V(0.008, 0.185, z), V(0.024, 0.185, z), 6); } k.rod(m, 0.055, V(0.06, T + 0.01, -W + 0.01), V(0.06, T + 0.01, W - 0.01), 10);
  for (const s of [-1, 1]) { k.slab(m, [[-0.12, 0.1], [L - 0.05, 0.1], [L, 0.3], [L - 0.12, 0.92], [0.14, T + 0.04], [-0.12, T]], s > 0 ? W - 0.045 : -W, s > 0 ? W : -W + 0.045, 0.01); k.slab(IRON, [[-0.1, 0.0], [L - 0.02, 0.0], [L + 0.06, 0.12], [-0.1, 0.12]], s > 0 ? W - 0.05 : -W - 0.01, s > 0 ? W + 0.01 : -W + 0.05, 0.008); k.rod(FLAG, 0.018, V(0.05, T, s * (W - 0.05)), V(0.05, T + 0.45, s * (W - 0.05)), 8); k.rod(WHITE, 0.0215, V(0.05, T + 0.2, s * (W - 0.05)), V(0.05, T + 0.3, s * (W - 0.05)), 8); /* Red and white boards on the outside, for whoever comes along the ramp. */ for (let i = 0; i < 4; i++) k.box(i % 2 ? WHITE : FLAG, 0.02 + i * 0.13, 0.15 + i * 0.13, 0.42, 0.56, s * W + (s > 0 ? 0.004 : -0.008), s * W + (s > 0 ? 0.008 : -0.004)); }
  const n = Math.round(wide / 0.75); for (let i = 0; i <= n; i++) { const z = (i / n - 0.5) * (wide - 0.3); k.slab(m, [[-0.1, 0.14], [-0.34, 0.3], [-0.34, 0.62], [-0.1, 1.05]], z - 0.025, z + 0.025, 0.004); } k.box(m, -0.36, -0.24, 0.32, 0.48, -W + 0.12, W - 0.12); for (const s of [-1, 1]) k.box(BLACK, -0.5, -0.26, 0.2, 0.68, s * 0.56 - 0.13, s * 0.56 + 0.13);
}
/** Cast shadows from everything solid. */
const shade = (o: THREE.Object3D) => o.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh && !(m.material as THREE.Material).transparent && !(m.material as THREE.MeshBasicMaterial).isMeshBasicMaterial) m.castShadow = true; });

/** The big yellow snow plow. No maker's name or badge. Same shape of object as `TugMesh`, so the scene drives either. */
export class LoaderMesh {
  readonly root = new THREE.Group(); readonly dash = new Dash(); /** Nobody climbs over it. */ readonly hood = 0.6; readonly driver: DriverMesh; readonly seat = V(-0.98, 1.92, 0); readonly lean = V(-0.3, 2.85, 0); /** The driver's eyes are higher than on a tug, or the blade would hide all that lies before it. */ readonly eyes = 0.32; shake = 0;
  /** See `TugMesh`. */ get hubs() { return this.wheels.map(w => ({ m: w.m.children[0], r: w.r })); }
  readonly wheels: { m: THREE.Group; r: number }[] = []; private roll = 0; private nose = new THREE.Group(); private arms = new THREE.Group(); private blade = new THREE.Group(); private beacon: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  constructor(readonly t: Tug, /** What the blade is doing. */ readonly digger: Digger | null = null) {
    const k = new Kit(); back(k, false); k.build(this.root); const n = new Kit(); front(n); n.build(this.nose); this.nose.position.x = H; this.root.add(this.nose); const a = new Kit(); arms(a); a.build(this.arms); this.arms.position.copy(TOWER); this.nose.add(this.arms); const b = new Kit(); blade(b, BLADE.wide, YELLOW); b.build(this.blade); this.nose.add(this.blade);
    const glass = tag(new THREE.MeshStandardMaterial({ color: '#9fb6bd', transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false, side: THREE.DoubleSide }), 'keep'), pane = (q: THREE.Vector3[]) => { const g = new THREE.BufferGeometry().setFromPoints([q[0], q[1], q[2], q[0], q[2], q[3]]); g.computeVertexNormals(); return g; };
    { const g = new Kit(), w = 0.745, y = 3.2; for (const s of [-1, 1]) g.add(glass, pane([V(-1.47, 2.05, s * w), V(-0.09, 1.5, s * w), V(-0.26, y, s * (w - 0.06)), V(-1.47, y, s * (w - 0.06))])); g.add(glass, pane([V(-1.47, 2.18, -w), V(-1.47, 2.18, w), V(-1.47, y, w - 0.06), V(-1.47, y, -w + 0.06)])); const q = new THREE.Group(); g.build(q); q.traverse(o => { o.castShadow = false; o.renderOrder = 2; }); this.root.add(q); }
    this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.15, 14).translate(-1.2, 3.42, 0.4), tag(new THREE.MeshBasicMaterial({ color: '#ff9a1e' }), 'glass')); this.root.add(this.beacon); shade(this.root);
    this.driver = new DriverMesh(); this.driver.root.position.copy(this.seat); this.root.add(this.driver.root); this.dash.root.position.set(this.seat.x + 0.66, this.seat.y + 0.3, 0); this.dash.root.rotation.z = 0.72; this.dash.root.traverse(q => { const m = (q as THREE.Mesh).material as THREE.Material | undefined; if (m) tag(m, 'keep'); }); this.root.add(this.dash.root);
    // Inside the cab, where no snow lies: not on the floor, the instruments or the wheel either. The mirrors have glass.
    const cab = plowFittings(-1.5, -0.06, 1.5, 0.74, 3.2, this.seat); cab.userData.moves = true; this.root.add(cab); for (const o of [this.dash.root, this.driver.cockpit.root]) o.traverse(q => { const m = (q as THREE.Mesh).material as THREE.Material | undefined; if (m) m.userData.bare = true; }); { const g = new Kit(); for (const e of [-1, 1]) g.box(STEEL, 0.004, 0.0095, 2.58, 2.97, e * 1.16 - 0.1, e * 1.16 + 0.1); g.build(this.root); }
    t.wheels.forEach((_, i) => { const s = i % 2 ? 1 : -1, g = new THREE.Group(), q = bigWheel(WR, WW, s, true); shade(q); g.add(q); g.position.set(i < 2 ? HB - H : -HB, WR * (1 - PRESS), s * TR); (i < 2 ? this.nose : this.root).add(g); this.wheels.push({ m: g, r: WR }); });
    this.root.traverse(o => { const m = o as THREE.Mesh, own = m.isMesh && OWN.get(m.material as THREE.Material); if (own) m.material = own; });
    for (const o of [this.nose, this.arms, this.blade, this.beacon, ...this.wheels.flatMap(w => [w.m, w.m.children[0]])]) o.userData.moves = true;
  }
  wear(_bore: number) { /* Nor a hole that wears. */ }
  pinOut(_end: number) { /* It has no ring. */ }
  /** It has no springs, only its fat tyres, and those rock it over the bumps. With the blade on the ground the blade steadies it. */ private road = new Road(); private calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  place() { const b = this.t.body; this.root.position.set(b.pos.x, b.pos.y + Math.max(0, this.road.up), b.pos.z); this.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); if (this.road.tip) this.root.rotateZ(this.road.tip); this.nose.rotation.y = this.t.steerAngle; this.root.updateMatrixWorld(); }
  update(dt: number, time: number) {
    if (dt > 0 && !this.calm) { const b = this.t.body, c = Math.cos(b.yaw), s = Math.sin(b.yaw), at = (x: number) => rough(b.pos.x + c * x, b.pos.z - s * x); this.road.step(dt, at(HB), at(-HB), this.t.forwardSpeed, HB * 2, this.digger && this.digger.lift < BLADE.carry * 0.5 ? 0.15 : 0.9); }
    this.place(); this.roll -= this.t.forwardSpeed * dt; for (const w of this.wheels) w.m.children[0].rotation.z = this.roll / w.r;
    const lift = this.digger?.lift ?? BLADE.carry; this.blade.position.set(BLADE.reach - H, lift + 0.005, 0); this.arms.rotation.z = Math.asin(Math.max(-1, Math.min(1, (PIN.y + lift - TOWER.y) / Math.hypot(PIN.x - TOWER.x, PIN.y - TOWER.y)))) - Math.atan2(PIN.y - TOWER.y, PIN.x - TOWER.x);
    this.beacon.material.color.setHSL(0.09, 1, 0.32 + 0.4 * Math.max(0, Math.sin(time * 9)) ** 6);
    const c = this.driver.scene; c.steer = this.t.steerAngle; c.drive = this.t.throttle; c.brake = this.t.brake; c.speed = this.t.forwardSpeed; this.driver.update(dt);
  }
}
/** One of the two as it stands by the gate: the big one, or the smaller and older one. */
export function stillPlow(old: boolean) {
  const g = new THREE.Group(), k = new Kit(); back(k, old); k.build(g); const n = new THREE.Group(), q = new Kit(); front(q); q.build(n); const a = new THREE.Group(), r = new Kit(); arms(r); r.build(a); a.position.copy(TOWER); n.add(a); const b = new THREE.Group(), p = new Kit(); if (old) blade(p, 4.1, FADED, 1.5); else blade(p, BLADE.wide, YELLOW); p.build(b); b.position.x = BLADE.reach - H; n.add(b); n.position.x = H; g.add(n);
  for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1, w = bigWheel(WR, WW, s); w.position.set(i < 2 ? HB : -HB, WR, s * TR); g.add(w); } shade(g); if (old) g.scale.setScalar(0.86); return g;
}
