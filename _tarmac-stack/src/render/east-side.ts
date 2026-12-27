import * as THREE from 'three';
import type { Car } from './car-park.ts';
import type { Kind } from './cars.ts';
import { underShade } from './slab.ts';
import type { Cell, Soup } from './soup.ts';

/**
 * East across the ramp from the jet center: the long hangar with the avionics shop in its south half, the tan hangar behind it, and the
 * cars parked around them. After a street photo from Aviation Place and a satellite picture, places good to about 2 m, heights to about half a metre.
 * The names on the walls are left out. x is west, z north.
 */
type Bounds = { x0: number; x1: number; z0: number; z1: number }; type Ground = (x: number, z: number) => number;
const TAN = '#d6cab0', TRIM = '#54463a', VENT = '#37332e', PANE = '#2c363c', ROOF = '#e4e5e3', BLUE = '#2d4568', PIPE = '#8d9395';
/** The south half is the tall one. Eaves above the ground, how much higher the ridges are, and how far the roof reaches out. */ export const LONG = { south: 8.9, north: 6.5, rise: 0.95, over: 0.4 };
/** Pavement round the tan hangar, and patches in it and in the road, in the painted picture of the ground. */
export const EAST_LOT = [-182, -72, -240, -72, -240, -153, -236, -172, -184, -162], EAST_PATCHES: [number[], string][] = [[[-190, -128, -199, -127, -200, -138, -191, -139], '#4d4e50'], [[-206, -146, -224, -144, -225, -150, -207, -152], '#aaa69b'], [[-214, -121, -226, -121, -226, -126, -214, -126], '#525254'], [[-66, -156.5, -84, -160, -83.4, -163, -65.4, -159.5], '#454649'], [[-112, -162.6, -126, -165.2, -125.6, -168, -111.6, -165.4], '#a5a196'], [[-60, -140, -72, -139, -72, -134, -61, -134], '#58585a']];
/** A small flat-roofed room on the west wall of the north half. */ const ANNEX = { x: -125.9, z0: -52, z1: -41.2, h: 3 };
/** The watered lawn south of the long hangar, and the strip of grass behind it. */ export const LAWNS = [[-131, -109.4, -156, -109.4, -156, -131, -131, -131], [-152.2, -36, -157.8, -36, -157.8, -66, -152.2, -66]];

/** Metal sheets on a wall that runs along z and faces west, or along x and faces south, about 8 m of them to each piece of the picture. */
const west = (s: Soup, x: number, z0: number, z1: number, y0: number, y1: number, c: string, rib: Cell) => { const n = Math.max(1, Math.round((z1 - z0) / 8)), at = (i: number) => z1 + (z0 - z1) * i / n; for (let i = 0; i < n; i++) s.quad([x, y0, at(i)], [x, y0, at(i + 1)], [x, y1, at(i + 1)], [x, y1, at(i)], c, rib); };
const gable = (s: Soup, x0: number, x1: number, z: number, south: boolean, y0: number, y1: number, rise: number, c: string, rib: Cell) => {
  const n = 2, [a, b] = south ? [x1, x0] : [x0, x1], at = (i: number) => a + (b - a) * i / n; for (let i = 0; i < n; i++) s.quad([at(i), y0, z], [at(i + 1), y0, z], [at(i + 1), y1, z], [at(i), y1, z], c, rib); s.quad([a, y1, z], [b, y1, z], [(a + b) / 2, y1 + rise, z], [(a + b) / 2, y1 + rise, z], c); };
const roof = (s: Soup, x0: number, x1: number, z0: number, z1: number, y: number, rise: number, c: string) => { const e = LONG.over, m = (x0 + x1) / 2, d = rise * e / ((x1 - x0) / 2); s.quad([x1 + e, y - d, z1], [x1 + e, y - d, z0], [m, y + rise, z0], [m, y + rise, z1], c); s.quad([x0 - e, y - d, z0], [x0 - e, y - d, z1], [m, y + rise, z1], [m, y + rise, z0], c); };
/** Something flat on a wall that faces west, or south. */ const onWest = (s: Soup, x: number, z: number, y: number, w: number, h: number, c: string, out = 0.05) => s.box(x, y, z - w / 2, x + out, y + h, z + w / 2, c, 'x'), onSouth = (s: Soup, x: number, z: number, y: number, w: number, h: number, c: string, out = 0.05) => s.box(x - w / 2, y, z - out, x + w / 2, y + h, z, c, 'Z');

export function longHangar(s: Soup, q: Bounds, ground: Ground, rib: Cell) {
  const { x0, x1, z0, z1 } = q, mid = (z0 + z1) / 2, cx = (x0 + x1) / 2, g = ground(x1, mid - 10), south = ground(cx, z0), y0 = Math.min(south, ground(x0, z1), ground(x0, z0), ground(x1, z1)) - 0.3, H = g + LONG.south, L = g + LONG.north, e = LONG.over;
  west(s, x1, z0, mid, y0, H, TAN, rib); west(s, x1, mid, z1, y0, L, TAN, rib); for (const [a, b, h] of [[z0, mid, H], [mid, z1, L]]) s.quad([x0, y0, a], [x0, y0, b], [x0, h, b], [x0, h, a], TAN, rib);
  gable(s, x0, x1, z0, true, y0, H, LONG.rise, TAN, rib); gable(s, x0, x1, mid, false, y0, H, LONG.rise, TAN, rib); gable(s, x0, x1, z1, false, y0, L, LONG.rise, TAN, rib); roof(s, x0, x1, z0 - e, mid + 0.15, H, LONG.rise, ROOF); roof(s, x0, x1, mid, z1 + e, L, LONG.rise, BLUE);
  // Brown trim: gutters, corners, the edge of the roof over the gable, and a line low on the wall.
  for (const [a, b, h] of [[z0 - e, mid + 0.15, H], [mid + 0.16, z1 + e, L]]) s.box(x1 + e - 0.12, h - 0.24, a, x1 + e + 0.04, h - 0.01, b, TRIM); for (const z of [z0 + 0.12, mid - 0.12]) onWest(s, x1, z, y0, 0.24, H - y0 - 0.1, TRIM, 0.07); onSouth(s, x1 - 0.12, z0, y0, 0.2, H - y0 - 0.1, TRIM, 0.07); onSouth(s, x0 + 0.12, z0, y0, 0.2, H - y0 - 0.1, TRIM, 0.07);
  for (const [a, b] of [[x1 + e, cx], [cx, x0 - e]] as const) { const h = (x: number) => H + LONG.rise * (1 - Math.abs(x - cx) / ((x1 - x0) / 2)), z = z0 - e - 0.02; s.quad([a, h(a) - 0.2, z], [b, h(b) - 0.2, z], [b, h(b) + 0.03, z], [a, h(a) + 0.03, z], TRIM); }
  onSouth(s, cx, z0, south + 2, x1 - x0 - 0.8, 0.07, '#b9ab8e', 0.03);
  // Vents under the eaves, all along the shop and on the gable, two small ones lower down, and a floodlight.
  for (let i = 0; i < 7; i++) onWest(s, x1, mid - 2.6 - i * 4.9, H - 1.15, 0.36, 0.55, VENT); for (const t of [0.17, 0.39, 0.61, 0.82]) onSouth(s, x1 + (x0 - x1) * t, z0, H - 0.75 + 0.7 * Math.min(1, (0.5 - Math.abs(t - 0.5)) * 2), 0.42, 0.66, VENT); for (const t of [0.14, 0.85]) onSouth(s, x1 + (x0 - x1) * t, z0, south + 5.1, 0.32, 0.4, VENT); onSouth(s, x1 + (x0 - x1) * 0.53, z0, H - 0.75, 0.4, 0.22, '#4b5053', 0.3);
  // The downpipe at the corner with the box it runs from, a chimney, and vents along the ridge.
  s.box(x1 - 0.95, H - 0.95, z0 - 0.26, x1 - 0.65, H - 0.55, z0, PIPE, 'Z'); s.box(x1 - 0.86, y0, z0 - 0.14, x1 - 0.74, H - 0.95, z0, PIPE, 'Z'); const tube = (x: number, z: number, y: number, h: number, r: number) => s.add(new THREE.CylinderGeometry(r, r, h, 7), new THREE.Matrix4().makeTranslation(x, y + h / 2, z), PIPE); tube(x1 - 1.3, z0 + 1.2, H, 1.7, 0.16); tube(x1 - 1.3, z0 + 1.2, H + 1.7, 0.12, 0.26); for (let i = 0; i < 4; i++) tube(cx + 1.4, z0 + 6 + i * 8, H + 0.6, 0.8, 0.12); for (const z of [mid + 9, mid + 22]) tube(cx + 1.4, z, L + 0.6, 0.7, 0.12); tube(cx - 3, z0 + 4, H + 0.6, 2.6, 0.03);
  // Windows, the brown awning over the shop's door, and the door.
  const pane = (z: number, y: number, w: number, h: number) => { onWest(s, x1, z, g + y - 0.08, w + 0.16, h + 0.16, TRIM, 0.04); onWest(s, x1, z, g + y, w, h, PANE, 0.07); }; for (const [z, y, w, h] of [[-4.3, 4.6, 1.7, 0.95], [-11.5, 0.9, 1.3, 1], [-19, 0.9, 1.3, 1], [-27, 0.9, 1.3, 1], [6, 1, 1.5, 1.1], [10.5, 1, 1.5, 1.1], [31.8, 1, 1.5, 1.1]]) pane(mid + z, y, w, h);
  { const a = mid - 0.6, b = mid - 8, X = x1 + 1.9, lo = g + 2.55, hi = g + 3.25; s.quad([X, lo, a], [X, lo, b], [x1, hi, b], [x1, hi, a], '#7a4434'); s.quad([X, lo - 0.3, a], [X, lo - 0.3, b], [X, lo, b], [X, lo, a], '#6d3b2d'); for (const z of [a, b]) z === a ? s.quad([x1, lo - 0.3, z], [X, lo - 0.3, z], [X, lo, z], [x1, hi, z], '#6d3b2d') : s.quad([X, lo - 0.3, z], [x1, lo - 0.3, z], [x1, hi, z], [X, lo, z], '#6d3b2d'); onWest(s, x1, mid - 3, y0, 1, g + 2.12 - y0, '#5c4a3c', 0.06); onWest(s, x1, mid - 5.6, g + 0.8, 1.9, 1.25, PANE, 0.06); }
  // The room on the west side, and the big door at the north end, which stands open like a canopy.
  { const { x, z0: a, z1: b, h } = ANNEX, y = ground(x, (a + b) / 2) + h; s.box(x1, y0, a, x, y, b, '#eceae2', 'xy'); s.box(x1, y, a - 0.15, x + 0.15, y + 0.16, b + 0.15, '#f3f3f0', 'x'); onWest(s, x, (a + b) / 2 - 2.6, y0, 1, y - 0.85 - y0, '#6d7579'); for (const z of [0.4, 3.4]) onWest(s, x, (a + b) / 2 + z, y - 1.95, 1.4, 1, PANE); }
  { const w = 8.4, y = ground(cx, z1), h = y + 5.1; s.quad([cx - w, y0, z1 + 0.06], [cx + w, y0, z1 + 0.06], [cx + w, h, z1 + 0.06], [cx - w, h, z1 + 0.06], '#24282a'); for (const d of [-w - 0.25, w]) s.box(cx + d, y0, z1, cx + d + 0.25, h, z1 + 0.12, '#f1f1ee', 'z'); s.box(cx - w - 0.25, h, z1, cx + w + 0.25, h + 0.2, z1 + 3.6, '#f1f1ee', 'z'); }
}

/** The walls that the tan hangar behind it turns to the ramp and to the road: trim, vents under the eaves and windows. `top` is its eaves. */
export function tanHangar(s: Soup, q: Bounds, top: number, ground: Ground) {
  const { x1, z0, z1 } = q, g = ground(x1, (z0 + z1) / 2), at = (t: number) => z0 + (z1 - z0) * t; for (const t of [0.004, 0.45, 0.76, 0.996]) onWest(s, x1, at(t), g - 0.3, 0.26, top - g + 0.2, TRIM, 0.07); for (const t of [0.09, 0.22, 0.36, 0.5, 0.62, 0.71, 0.83, 0.91]) onWest(s, x1, at(t), top - 1.05, 0.34, 0.45, VENT);
  for (const t of [0.055, 0.18]) { onWest(s, x1, at(t), g + 4, 2, 1.25, TRIM, 0.04); onWest(s, x1, at(t), g + 4.1, 1.8, 1.05, PANE, 0.07); } for (const t of [0.52, 0.64, 0.83, 0.91]) { onWest(s, x1, at(t), g + 0.95, 1.3, 1.15, TRIM, 0.04); onWest(s, x1, at(t), g + 1.05, 1.1, 0.95, PANE, 0.07); }
  s.box(x1, top - 0.2, z0, x1 + 0.12, top - 0.02, z1, TRIM, 'x');
}

const WHITE = '#e9ebea', SILVER = '#aeb3b5', BLACK = '#1d2023', NAVY = '#222c40', GREY = '#4b5158', RED = '#7e2028', EAST = Math.PI;
/** Nose to the long hangar and to the lawn, then the lot on the ramp in two rows, then two pickups on the gravel. */
export const EAST_CARS: Car[] = ([
  [-124.6, -54.6, EAST, 'suv', GREY], [-124.4, -57.9, EAST, 'sedan', RED], [-124.7, -61.2, EAST, 'suv', NAVY], [-124.5, -64.6, EAST, 'sedan', BLACK], [-124.3, -81.2, EAST, 'sedan', WHITE], [-124.6, -84.6, EAST, 'suv', SILVER],
  [-124.2, -92.4, EAST, 'pickup', BLACK], [-124.5, -95.9, EAST, 'suv', GREY], [-124.2, -99.4, EAST, 'pickup', WHITE], [-124.4, -102.9, EAST, 'pickup', SILVER], [-124.3, -111.6, EAST, 'pickup', WHITE], [-124.7, -114.9, EAST, 'suv', '#2b4680'], [-124.6, -118.2, EAST, 'sedan', RED], [-124.5, -125.4, EAST, 'sedan', NAVY], [-124.3, -128.7, EAST, 'suv', WHITE],
  [-94.6, -111.6, 0, 'suv', GREY], [-94.8, -114.9, 0, 'sedan', BLACK], [-94.5, -118.3, 0, 'pickup', NAVY], [-94.7, -121.6, 0, 'suv', WHITE], [-94.8, -124.9, 0, 'sedan', WHITE], [-94.6, -128.3, 0, 'sedan', RED], [-94.7, -131.6, 0, 'suv', BLACK], [-94.6, -135, 0, 'sedan', WHITE],
  [-101.6, -118.2, EAST, 'suv', BLACK], [-101.8, -121.5, EAST, 'pickup', WHITE], [-101.7, -124.8, EAST, 'sedan', SILVER], [-101.6, -128.2, EAST, 'suv', NAVY], [-134.6, -143.4, 1.5, 'pickup', WHITE], [-138.4, -144.4, 1.45, 'pickup', SILVER],
  // South of the tan hangar: a row along the edge, one in the middle and one below the airplanes.
  [-186.6, -123.8, 0, 'pickup', WHITE], [-186.8, -127.2, 0, 'sedan', GREY], [-186.5, -133.9, 0, 'suv', BLACK], [-186.7, -137.2, 0, 'pickup', SILVER], [-186.6, -143.9, 0, 'suv', RED], [-186.8, -150.4, 0, 'sedan', WHITE], [-198.4, -133.6, EAST, 'suv', NAVY], [-198.2, -140.2, EAST, 'pickup', BLACK],
  [-217.6, -130.6, 0, 'pickup', NAVY], [-217.8, -134, 0, 'suv', WHITE], [-217.5, -140.6, 0, 'sedan', SILVER], [-231.6, -119.4, 0, 'sedan', RED], [-231.8, -122.8, 0, 'suv', GREY], [-231.5, -129.4, 0, 'pickup', WHITE], [-231.7, -132.8, 0, 'suv', BLACK], [-231.6, -142.6, 0, 'sedan', WHITE]
] as [number, number, number, Kind, string][]).map(([x, z, yaw, kind, paint]) => ({ x, z, yaw, kind, paint }));
/** A white fuel tank lying behind the barriers. */ export const DRUM = { x: -104.6, z: -154.9, yaw: 0.18, l: 3, r: 0.72 };
/** What somebody on foot walks round here, with its length and width on the ground. The cars are in west-ramp.ts with all the others. */
export const EAST_SOLIDS = [{ x: DRUM.x, z: DRUM.z, yaw: DRUM.yaw, l: DRUM.l, w: DRUM.r * 2 }, { x: (ANNEX.x - 129.8) / 2, z: (ANNEX.z0 + ANNEX.z1) / 2, yaw: 0, l: 3.9, w: ANNEX.z1 - ANNEX.z0 }];

/** The tank goes into `s`, the shade under it into `under` and `alpha`. */
export function drum(s: Soup, ground: Ground, under: Soup, alpha: number[]) {
  const { x, z, yaw, l, r } = DRUM, m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, ground(x, z), z), put = (g: THREE.BufferGeometry, u: number, y: number, c: string) => s.add(g, new THREE.Matrix4().makeTranslation(u, y, 0).premultiply(m), c);
  put(new THREE.CylinderGeometry(r, r, l, 20).rotateZ(Math.PI / 2), 0, r + 0.22, '#f0f0ec'); for (const u of [-1, 1]) put(new THREE.BoxGeometry(0.18, 0.5, 1.1), u, 0.25, '#6f7476'); put(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 6), 0.3, r * 2 + 0.35, PIPE); put(new THREE.BoxGeometry(0.42, 0.34, 0.34), 1.05, r * 2 + 0.38, '#a5291f'); underShade(under, alpha, l, r * 1.6, m, 0.5);
}
/** A concrete barrier, wide at the foot and narrow on top, `l` long. */
export function barrier(l: number) { const p = new THREE.Shape([[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.13, 0.34], [0.08, 0.82], [-0.08, 0.82], [-0.13, 0.34], [-0.3, 0.08]].map(([x, y]) => new THREE.Vector2(x, y))); return new THREE.ExtrudeGeometry(p, { depth: l, bevelEnabled: false }).translate(0, 0, -l / 2).rotateY(Math.PI / 2); }
