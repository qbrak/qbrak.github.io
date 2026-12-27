import * as THREE from 'three';
import { axlesOf, bodyAt, drawCar, lodOf, SIZE, type Kind } from './cars.ts';
import { underShade } from './slab.ts';
import { Soup } from './soup.ts';

/**
 * The customers' car park between the jet center, the workshop and the airport fence, read off a satellite picture: painted lines, lamps and parked cars.
 * x is west, z north. The cars themselves are in cars.ts.
 */
export interface Car { x: number; z: number; yaw: number; kind: Kind; paint: string }
/** Which way the spots lie: along the building, in the middle block and in the block towards the west. */ const WALL = 0.46, MID = -0.33, LOW = 0.29, BACK = Math.PI;
const WHITE = '#e9ebea', SILVER = '#a9afb2', BLACK = '#1d2023', NAVY = '#222c40', GREY = '#4b5158';
export const CARS: Car[] = ([
  [13.2, -29.3, WALL + BACK, 'suv', WHITE], [13.4, -45.6, WALL + BACK, 'suv', WHITE], [13.4, -52.4, WALL + BACK, 'pickup', NAVY],
  [25.7, -28.1, MID, 'sedan', BLACK], [26.6, -31.4, MID, 'sedan', '#8f1f2b'], [26, -38.3, MID, 'suv', SILVER], [26, -41.6, MID, 'pickup', BLACK], [26.3, -45, MID, 'suv', '#c3c7c8'],
  [31.9, -25.9, MID + BACK, 'sedan', GREY], [32, -32.8, MID + BACK, 'pickup', WHITE], [32.4, -39.5, MID + BACK, 'pickup', WHITE], [32.1, -50, MID + BACK, 'pickup', WHITE],
  [44.6, -25.9, LOW, 'sedan', WHITE], [44.6, -29.3, LOW, 'pickup', WHITE], [45, -36.2, LOW, 'sedan', WHITE],
  [50.5, -30.9, LOW + BACK, 'suv', SILVER], [50.7, -34.4, LOW + BACK, 'suv', NAVY], [50.6, -37.7, LOW + BACK, 'suv', '#252b38'], [50.8, -41.1, LOW + BACK, 'suv', NAVY], [51, -44.6, LOW + BACK, 'suv', WHITE]
] as [number, number, number, Kind, string][]).map(([x, z, yaw, kind, paint]) => ({ x, z, yaw, kind, paint }));
/** Lamps, at the ends of the two blocks. */ export const PARK_LAMPS: [number, number][] = [[28.4, -51.9], [28.3, -23.1], [47.3, -21.6], [47.3, -49.3]];

/** The painted lines, each a run of points. */
export const PAINT: [number, number][][] = [
  // The lane that is kept clear along the fence, and the spots along the building.
  [[9.4, -17.6], [29.7, -17.6], [29.7, -16.6]], ...[-29.6, -33.1, -36.6, -39.9, -43.2, -46.6, -50].map((z): [number, number][] => [[10.7, z], [16.1, z - 2.6]]),
  // The middle block: its spine, its spots, and hatched ends.
  [[28.8, -25.8], [29.3, -52.7]], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): [number, number][] => [[23.5, -27.3 - i * 3.37], [34.7, -23.7 - i * 3.37]]), [[23.5, -27.3], [23.4, -25], [34.7, -23.7]], [[24, -50.9], [24.1, -54.4], [34.7, -54.2], [34.7, -47.3]], ...[1, 2, 3].map((i): [number, number][] => [[23.5 + i * 2.4, -27.3 + i * 0.77], [23.4 + i * 2.4, -25 + i * 0.28]]), ...[1, 2, 3, 4, 5].map((i): [number, number][] => [[24 + i * 1.8, -50.9 + i * 0.6], [24.1 + i * 1.8, -54.4]]),
  // The block to the west, the same way.
  [[47.9, -22.4], [47.9, -48.7]], ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): [number, number][] => [[42.4, -23.8 - i * 3.38], [53.5, -27.2 - i * 3.38]]), [[42.4, -20.4], [52.9, -21.9], [53.2, -23.7], [42.4, -20.4]], [[42.5, -47.5], [42.5, -48.9], [47.6, -49]], ...[4, 5, 6, 7, 8].map((i): [number, number][] => [[42.4 + i * 1.2, -20.4 - i * 0.17], [42.4 + i * 1.2, -20.4 - i * 0.37]])
];

/** On all four wheels, also where the ground slopes. */
export function standing(ground: (x: number, z: number) => number, { x, z, yaw, kind }: Car) {
  const [f, b] = axlesOf(bodyAt(kind, x, z)), t = SIZE[kind][1] / 2, c = Math.cos(yaw), s = Math.sin(yaw), y = (i: number, j: number) => ground(x + i * c + j * s, z - i * s + j * c), h = (y(f, 0) + y(b, 0)) / 2, u = new THREE.Vector3(c * (f - b), y(f, 0) - y(b, 0), -s * (f - b)).normalize(), w = new THREE.Vector3(s * 2 * t, y(0, t) - y(0, -t), c * 2 * t), up = w.cross(u).normalize();
  return new THREE.Matrix4().makeBasis(u, up, u.clone().cross(up)).setPosition(x, h, z);
}
/** A lot full of cars, and the shade under them into `under` and `alpha`. */
export function lot(ground: (x: number, z: number) => number, cars: readonly Car[], d: number, under?: Soup, alpha: number[] = []) {
  const near = new Soup(), panes = new Soup(), far = new Soup(), mid = (k: 'x' | 'z') => cars.reduce((a, c) => a + c[k], 0) / cars.length;
  for (const c of cars) { const m = standing(ground, c), name = bodyAt(c.kind, c.x, c.z); drawCar(near, m, name, c.paint, 1, panes); drawCar(far, m, name, c.paint, 0); if (under) underShade(under, alpha, SIZE[c.kind][0] - 0.2, SIZE[c.kind][1] - 0.2, m, 0.55); }
  const m = lodOf(mid('x'), mid('z'), d, near, panes, far); for (const l of m.levels) l.object.castShadow = true; return m;
}
/** The lamps of the car park. */
export function parkLamps(ground: (x: number, z: number) => number) {
  const s = new Soup();
  for (const [x, z] of PARK_LAMPS) { const y = ground(x, z), at = (h: number, d = 0) => new THREE.Matrix4().makeTranslation(x + d, y + h, z); s.add(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 10), at(0.35), '#b9b5aa'); s.add(new THREE.CylinderGeometry(0.06, 0.09, 7.4, 6), at(4.3), '#3c4044'); for (const e of [-0.55, 0.55]) s.add(new THREE.BoxGeometry(0.7, 0.1, 0.3), at(8, e), '#3c4044'); }
  return s;
}
