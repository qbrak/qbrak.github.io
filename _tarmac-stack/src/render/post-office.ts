import * as THREE from 'three';
import type { Car, Kind } from './car-park.ts';
import { bar } from './fence.ts';
import type { Soup } from './soup.ts';

/**
 * The public side south of the freight building and the flight school's hangar, after street photos and a satellite picture: the freight building's
 * long front with its blue awnings and two loading docks, the car parks in front of it, the bank of rocks beside the hangar, and the east
 * end of the hangar with the round roof. No name, flag or number is on any of it. x is west, z north.
 */
type Ground = (x: number, z: number) => number; type P2 = [number, number];
const BLUE = '#2f62a8', FRAME = '#e6e3da', DOOR = '#d8c9aa', PANE = '#2c363c', RUBBER = '#1b1d1f', STONE = '#b9b3a5', GREEN = '#2c5a45';
/** South wall of the freight building, and its middle for the height of the floor. */ const Z = -42.5, FLOOR: P2 = [140, -44];
/** Concrete in front of the docks, and the path that climbs beside it. */ const APRON = { x0: 114.4, x1: 128.8, z0: -65.5 }, PATH = { x0: 129, x1: 131.2, z0: -64, up: 1.05 };
const LAMP: P2[] = [[153.4, -57], [112.4, -60]], POLE: P2 = [138.9, -46], BIN = { x: 154.6, z: -77.6 }, BANK = { x0: 153.2, x1: 157.6, z0: -72.6, z1: -54.5 };
/** Dark bushes and small trees between the two buildings: middle, radius and height. */ const BUSHES: [number, number, number, number][] = [[156, -38, 1.5, 4], [156.1, -41.6, 1.7, 4.8], [155.6, -45.2, 2, 5.2], [155.8, -49.4, 1.8, 4.4], [156, -52.6, 1.3, 3]];

const CAR = ['#e9ebea', '#a9afb2', '#1d2023', '#222c40', '#4b5158', '#c3c7c8', '#7e2028', '#e9ebea', '#33414a', '#8d8672'], KINDS: Kind[] = ['pickup', 'suv', 'sedan', 'pickup', 'suv'];
/** Cars facing the fence inside it, those outside the post office, and the rows by the road. */
export const PUBLIC_CARS: Car[] = [...([
  [163, -69.4, Math.PI, 'pickup', '#e9ebea'], [162.8, -72.8, Math.PI, 'pickup', '#1d2023'], [163, -79.6, Math.PI, 'suv', '#a9afb2'], [162.9, -83, Math.PI, 'pickup', '#8d8672'], [148, -70.6, 0, 'pickup', '#7e2028'], [148.2, -52.4, 0, 'suv', '#33414a'], [148.1, -55.8, 0, 'sedan', '#c3c7c8'], [195.6, -93.6, 0, 'pickup', '#b3a98f']
] as [number, number, number, Kind, string][]).map(([x, z, yaw, kind, paint]) => ({ x, z, yaw, kind, paint })), ...[181.5, 174.8, 161.7, 155.4, 142, 135.8, 116.4, 102.4, 95.9].flatMap((x, c) => Array.from({ length: 7 }, (_, k) => ({ x, z: -91.9 - k * 3.05, i: c * 7 + k }))).filter(({ i }) => (i * 7919 + (i >> 2) * 104729) % 97 > (i > 27 && i < 42 ? 70 : 36)).map(({ x, z, i }): Car => ({ x: x + (i * 37 % 11 - 5) * 0.05, z, yaw: (i % 2 ? 0 : Math.PI) + (i * 17 % 7 - 3) * 0.012, kind: KINDS[(i * 13 + (i >> 1)) % 5], paint: CAR[(i * 31 + (i >> 2)) % 10] }))];
/** What somebody on foot walks round, apart from the cars. */
export const PUBLIC_SOLIDS = [...LAMP.map(([x, z]) => ({ x, z, l: 0.7, w: 0.7, yaw: 0 })), { x: POLE[0], z: POLE[1], l: 0.4, w: 0.4, yaw: 0 }, { x: BIN.x, z: BIN.z, l: 1.5, w: 2.2, yaw: 0 }, { x: (BANK.x0 + BANK.x1) / 2, z: (BANK.z0 + BANK.z1) / 2, l: BANK.x1 - BANK.x0, w: BANK.z1 - BANK.z0, yaw: 0 }, { x: 134.7, z: Z - 0.7, l: 2, w: 1.4, yaw: 0 }, { x: (PATH.x0 + PATH.x1) / 2, z: (PATH.z0 + Z) / 2, l: PATH.x1 - PATH.x0, w: Z - PATH.z0, yaw: 0 }, ...BUSHES.map(([x, z, r]) => ({ x, z, l: r * 1.4, w: r * 1.4, yaw: 0 }))];

/** Car parks and the docks' concrete, in the painted picture of the ground. */
export function publicPavement(fill: (a: number[], colour: string) => void) {
  fill([153.4, -43, 153.4, -88, 88, -88, 88, -114, 199, -114, 199, -89, 153.4, -89], '#84817a'); fill([62, -80, 154, -80, 154, -89, 62, -89], '#7f7c75'); fill([176, -92, 190, -92, 194, -104, 184, -113, 172, -108], '#6c6a66'); fill([140, -62, 151, -60, 150, -76, 137, -78], '#7a776f');
  fill([PATH.x0, Z, PATH.x1, Z, PATH.x1, PATH.z0 - 2.5, PATH.x0, PATH.z0 - 2.5], '#c4beae'); fill([APRON.x0, Z, APRON.x1, Z, APRON.x1, APRON.z0, APRON.x0, APRON.z0], '#bfb8a6'); fill([153.4, -42.6, 131.2, -42.6, 131.2, -45.2, 153.4, -45.2], '#c4beae'); fill([153.3, -43, 158, -43, 158, -73.5, 153.3, -73.5], '#8a7f66');
}
/** Painted places to park, and grass in the joints of the old asphalt. */
export function publicLines(strip: (p: P2[], w: number, colour: string) => void) {
  const Y = '#c9a24a', G = '#66693f'; for (let i = 0; i < 9; i++) { strip([[152.6, -50.5 - i * 3.4], [147, -51.3 - i * 3.4]], 0.09, Y); if (i > 3) strip([[136.8, -46 - i * 3.4], [131.8, -46 - i * 3.4]], 0.09, Y); }
  for (const x of [178.2, 158.6, 138.8, 99.1]) { strip([[x, -90.4], [x, -112]], 0.09, Y); for (let i = 0; i < 8; i++) strip([[x - 5.4, -90.4 - i * 3.05], [x + 5.4, -90.4 - i * 3.05]], 0.08, Y); }
  const joint = (a: P2, b: P2, w: number) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.6), nx = (b[1] - a[1]), nz = a[0] - b[0], l = Math.hypot(nx, nz); const at = (i: number): P2 => { const k = i / n, e = Math.sin(i * 12.9 + a[0]) * 0.13 / l; return [a[0] + (b[0] - a[0]) * k + nx * e, a[1] + (b[1] - a[1]) * k + nz * e]; }; /* In tufts, with gaps between them. */ for (let i = 0; i < n; i++) { const q = Math.abs(Math.sin(i * 5.3 + a[1])); if (q > 0.25) strip([at(i), at(i + 1)], w * (0.25 + 0.5 * q), i % 3 ? G : '#7d7b4c'); } };
  joint([146, -87.4], [146.1, -79.6], 0.13); joint([146.1, -78.6], [146.6, -66], 0.13); joint([152.8, -79.4], [133, -78.6], 0.1); joint([146.8, -70.4], [152.6, -70], 0.09); joint([133, -87], [129.4, -66.8], 0.12); joint([129, -66.4], [114.4, -66], 0.12); joint([152.9, -73.8], [152.9, -87], 0.14);
  for (const z of [-71, -81.3]) strip([[160, z - 4], [160, z + 4]], 0.22, '#d9a32a');
}

/** The front of the freight building towards the road. */
export function dockFront(s: Soup, ground: Ground) {
  const g = ground(...FLOOR), low = Math.min(g, ground(114, Z)) - 0.3, flat = (x0: number, x1: number, y0: number, y1: number, c: string, out = 0.05) => s.box(x0, y0, Z - out, x1, y1, Z + 0.1, c, 'Z');
  const pane = (x0: number, x1: number, y0: number, y1: number, bars: number) => { flat(x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, FRAME); flat(x0, x1, y0, y1, PANE, 0.08); for (let i = 1; i < bars; i++) { const x = x0 + (x1 - x0) * i / bars; flat(x - 0.03, x + 0.03, y0 + 0.01, y1 - 0.01, FRAME, 0.1); } };
  /** Ribbed blue metal on brackets, `deep` in front of the wall. */
  const awning = (x0: number, x1: number, y0: number, y1: number, deep: number) => { const z = Z - deep; s.quad([x1, y0, z], [x0, y0, z], [x0, y1, Z], [x1, y1, Z], BLUE); s.quad([x1, y0 - 0.16, z], [x0, y0 - 0.16, z], [x0, y0, z], [x1, y0, z], '#24508c'); s.quad([x0, y0 - 0.16, z], [x1, y0 - 0.16, z], [x1, y1 - 0.12, Z], [x0, y1 - 0.12, Z], '#1f3f6c'); for (const x of [x0, x1]) x === x0 ? s.quad([x, y0 - 0.16, z], [x, y1 - 0.12, Z], [x, y1, Z], [x, y0, z], '#24508c') : s.quad([x, y1 - 0.12, Z], [x, y0 - 0.16, z], [x, y0, z], [x, y1, Z], '#24508c'); const n = Math.round((x1 - x0) / 0.55), up = 0.035; for (let i = 0; i <= n; i++) { const x = Math.min(x1 - 0.05, x0 + (x1 - x0) * i / n); s.quad([x + 0.05, y0 + up, z], [x, y0 + up, z], [x, y1 + up, Z], [x + 0.05, y1 + up, Z], '#5585c6'); } };
  const door = (x: number, w: number, y = g) => { flat(x - w / 2 - 0.08, x + w / 2 + 0.08, y - 0.1, y + 2.23, '#8f8468'); flat(x - w / 2, x + w / 2, y, y + 2.15, DOOR, 0.08); flat(x + w / 2 - 0.2, x + w / 2 - 0.1, y + 1, y + 1.12, RUBBER, 0.13); };
  flat(114.05, 154.15, low, g + 0.45, '#a9a291', 0.03); pane(151.7, 153.2, g + 0.9, g + 1.9, 2); awning(146.7, 150.9, g + 2.65, g + 3.6, 1.6); door(148.8, 1); door(147.5, 0.95); awning(138.8, 145.9, g + 2.65, g + 3.6, 1.6); door(144.2, 1.6); door(140.2, 1); pane(135.5, 137.2, g + 2.9, g + 4, 3); pane(133.3, 135, g + 2.9, g + 4, 3); awning(128.95, 131.1, g + 3.7, g + 4.6, 1.5); door(130, 1, g + PATH.up);
  /* A plain board where the real one has a name. */ flat(133.4, 137.4, g + 4.42, g + 5.25, '#eceeec', 0.1); flat(133.42, 137.38, g + 4.44, g + 4.6, BLUE, 0.12); s.box(133.9, low, Z - 1.4, 135.6, g + 1.15, Z - 0.3, '#5c7a5f', 'y'); s.box(137.9, g + 0.6, Z - 0.3, 138.6, g + 1.8, Z, '#a4a8a4', 'Z');
  // Two docks a truck's floor above the ground: the door, a thick black cushion around it, a bumper, and one long awning over both.
  awning(117.4, 128.2, g + 4.45, g + 5.5, 1.5); for (const x of [126, 120.4]) { const y = g + 1.1; flat(x - 1.75, x + 1.75, y - 0.1, y + 3.1, RUBBER, 0.35); flat(x - 1.25, x + 1.25, y + 0.02, y + 2.6, '#e3e2dc', 0.37); for (const h of [0.55, 1.1, 1.65, 2.2]) flat(x - 1.23, x + 1.23, y + h, y + h + 0.03, '#b9b8b0', 0.385); flat(x - 1.5, x + 1.5, y - 0.5, y - 0.12, '#33363a', 0.22); }
  // The path up to the door by the docks: a wedge of concrete with a railing, and brown steps down to the apron.
  { const { x0, x1, z0, up } = PATH, b = ground((x0 + x1) / 2, z0), y1 = g + up; s.quad([x1, b + 0.02, z0], [x0, b + 0.02, z0], [x0, y1, Z - 2], [x1, y1, Z - 2], STONE); s.quad([x1, y1, Z - 2], [x0, y1, Z - 2], [x0, y1, Z], [x1, y1, Z], STONE); for (const [x, f] of [[x0, -1], [x1, 1]] as const) { const p: [number, number, number][] = [[x, b - 0.4, z0], [x, b + 0.02, z0], [x, y1, Z - 2], [x, low, Z - 2]]; f > 0 ? s.quad(p[3], p[0], p[1], p[2], '#a59f90') : s.quad(p[0], p[3], p[2], p[1], '#a59f90'); f > 0 ? s.quad([x, low, Z], [x, low, Z - 2], [x, y1, Z - 2], [x, y1, Z], '#a59f90') : s.quad([x, low, Z - 2], [x, low, Z], [x, y1, Z], [x, y1, Z - 2], '#a59f90'); }
    const V = (z: number, h: number) => { const k = Math.min(1, (z - z0) / (Z - 2 - z0)); return new THREE.Vector3(x0 + 0.1, b + 0.02 + (y1 - b - 0.02) * k + h, z); }; for (const h of [0.5, 1]) bar(s, V(-55, h), V(Z - 2, h), 0.025, 5, '#3d4a55'); for (let i = 0; i <= 7; i++) { const z = -55 + i * (Z - 2 + 55) / 7; bar(s, V(z, 0), V(z, 1), 0.02, 4, '#3d4a55'); } for (let i = 0; i < 5; i++) s.box(x0 - 0.3 * (5 - i), low, Z - 1.5, x0, g + up * (i + 1) / 6, Z - 0.4 + i * 0.001, '#6b4a38', 'y'); }
}
/** Lamps, the pole, the bin, the rocks and the bushes. */
export function publicThings(s: Soup, ground: Ground) {
  const at = (x: number, z: number, up = 0) => new THREE.Matrix4().makeTranslation(x, ground(x, z) + up, z), box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) => s.add(new THREE.BoxGeometry(w, h, d), at(x, z, y), c);
  for (const [x, z] of LAMP) { box(x, 0.3, z, 0.5, 0.8, 0.5, STONE); s.add(new THREE.CylinderGeometry(0.07, 0.09, 8.6, 6), at(x, z, 4.8), '#55534e'); box(x - 0.55, 9.05, z, 1.2, 0.12, 0.3, '#4a4a47'); } s.add(new THREE.CylinderGeometry(0.035, 0.06, 8, 7), at(...POLE, 4), '#dfe2e2'); s.add(new THREE.SphereGeometry(0.09, 8, 6), at(...POLE, 8.05), '#c9a24a');
  { const { x, z } = BIN; box(x, 0.8, z, 1.3, 1.3, 1.9, '#5e3524'); for (const e of [-1, 1]) box(x, 0.95, z + e * 1, 0.5, 0.12, 0.14, '#4a2a1c'); box(x, 1.5, z, 1.36, 0.1, 1.96, '#2b2d2f'); for (const e of [-0.7, -0.25, 0.25, 0.7]) box(x, 1.565, z + e, 1.3, 0.05, 0.16, '#3a3d40'); }
  { const { x0, x1, z0, z1 } = BANK, h = (t: number) => 0.12 + t * 0.85; const y = (x: number, z: number) => ground(x, z) + h((x - x0) / (x1 - x0)); for (let i = 0; i < 6; i++) { const a = z0 + (z1 - z0) * i / 6, b = z0 + (z1 - z0) * (i + 1) / 6; s.quad([x0, y(x0, b) - 0.15, b], [x0, y(x0, a) - 0.15, a], [x1, y(x1, a) - 0.15, a], [x1, y(x1, b) - 0.15, b], '#8c8069'); }
    let n = 7; const r = () => (n = n * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 170; i++) { const x = x0 + 0.2 + r() * (x1 - x0 - 0.3), z = z0 + 0.2 + r() * (z1 - z0 - 0.4), q = 0.13 + r() * 0.17; s.add(new THREE.IcosahedronGeometry(q, 0), new THREE.Matrix4().compose(new THREE.Vector3(x, y(x, z) - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), new THREE.Vector3(1.25, 0.75, 1)), ['#a89c86', '#b8ad98', '#948a77', '#c3baa8', '#a08f78'][i % 5]); }
    for (let i = 0; i < 8; i++) box(x0 - 0.1, 0.02, z0 + 1.15 + i * 2.26, 0.18, 0.3, 2.2, '#b5afa1'); }
  let k = 0; for (const [x, z, r, h] of BUSHES) for (const [u, v, w, q] of [[0, 0.36, 0, 1], [0.45, 0.55, 0.4, 0.75], [-0.4, 0.62, -0.35, 0.72], [0.05, 0.82, 0.1, 0.6]]) { const g = new THREE.IcosahedronGeometry(r * q, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const e = 1 + 0.14 * Math.sin(p.getX(i) * 7 + k) * Math.cos(p.getZ(i) * 6 - p.getY(i) * 5); p.setXYZ(i, p.getX(i) * e, p.getY(i) * e * 0.9, p.getZ(i) * e); } g.computeVertexNormals(); s.add(g, at(x + u * r, z + w * r, v * h), ['#33472a', '#3d5430', '#2c4026', '#48603a'][k++ % 4]); }
}
/** East wall of the round-roofed hangar towards the car park, white, with two tall windows of many panes under the sign, small green plates low down, and two lamps on arms above it all. `x` is the wall. */
export const ROUND = { x: 200.3, z: -98.2, floor: [210.9, -98.2] as P2, name: { w: 5.4, y: 5.02 }, board: { w: 5.6, y: 3.98, h: 1 } };
export function roundFront(s: Soup, ground: Ground) {
  const { x, z } = ROUND, g = ground(...ROUND.floor), low = ground(x - 0.5, z) - 0.3, flat = (at: number, w: number, y0: number, y1: number, c: string, out: number) => s.box(x - out, y0, z + at - w / 2, x, y1, z + at + w / 2, c, 'X');
  for (const e of [-2.5, 2.5]) { flat(e, 2, g + 1.2, g + 3.75, '#e9e6d6', 0.04); flat(e, 1.84, g + 1.28, g + 3.67, '#27323a', 0.06); for (let i = 1; i < 4; i++) flat(e - 0.92 + i * 0.46, 0.04, g + 1.3, g + 3.65, '#cfc6a6', 0.08); for (let i = 1; i < 6; i++) flat(e, 1.8, g + 1.28 + i * 0.4, g + 1.32 + i * 0.4, '#cfc6a6', 0.076); flat(e, 2.1, g + 1.06, g + 1.18, GREEN, 0.14); }
  for (const e of [-7.6, -4.6, 0, 4.6, 7.6]) flat(e, 0.4, g + 0.55, g + 0.85, GREEN, 0.04); for (const e of [-1, 1]) for (const i of [0, 1, 2]) flat(e * (3.5 + i * 0.42), 0.16, g + 4.2, g + 4.38, '#3b5a4b', 0.04); flat(7.6, 1, low, g + 2.1, '#dfe0da', 0.05); flat(7.6, 0.5, g + 1.2, g + 1.8, PANE, 0.07);
  for (const e of [-1.5, 1.7]) { const y = g + 6.75; bar(s, new THREE.Vector3(x, y - 0.25, z + e), new THREE.Vector3(x - 1.5, y, z + e), 0.03, 5, '#5c6164'); s.box(x - 1.85, y - 0.16, z + e - 0.22, x - 1.4, y + 0.1, z + e + 0.22, '#8d9294'); }
}
