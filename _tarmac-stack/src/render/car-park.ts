import * as THREE from 'three';
import { arc, slab, underShade, type P2 } from './slab.ts';
import { Soup } from './soup.ts';

/**
 * The customers' car park between the jet center, the workshop and the airport fence, read off a satellite picture: painted lines, lamps and parked cars.
 * x is west, z north. Cars are drawn simply, all in one mesh. No make, badge or plate.
 */
type Kind = 'sedan' | 'suv' | 'wagon' | 'pickup';
export interface Car { x: number; z: number; yaw: number; kind: Kind; paint: string }
/** Length and width of each kind. */ export const SIZE: Record<Kind, [number, number]> = { sedan: [4.7, 1.82], suv: [4.8, 1.92], wagon: [4.75, 1.8], pickup: [5.75, 2] };
/** Which way the spots lie: along the building, in the middle block and in the block towards the west. */ const WALL = 0.46, MID = -0.33, LOW = 0.29, BACK = Math.PI;
const WHITE = '#e9ebea', SILVER = '#a9afb2', BLACK = '#1d2023', NAVY = '#222c40', GREY = '#4b5158';
export const CARS: Car[] = ([
  [13.2, -29.3, WALL + BACK, 'suv', WHITE], [13.4, -45.6, WALL + BACK, 'suv', WHITE], [13.4, -52.4, WALL + BACK, 'pickup', NAVY],
  [25.7, -28.1, MID, 'sedan', BLACK], [26.6, -31.4, MID, 'sedan', '#8f1f2b'], [26, -38.3, MID, 'suv', SILVER], [26, -41.6, MID, 'pickup', BLACK], [26.3, -45, MID, 'suv', '#c3c7c8'],
  [31.9, -25.9, MID + BACK, 'sedan', GREY], [32, -32.8, MID + BACK, 'pickup', WHITE], [32.4, -39.5, MID + BACK, 'pickup', WHITE], [32.1, -50, MID + BACK, 'pickup', WHITE],
  [44.6, -25.9, LOW, 'sedan', WHITE], [44.6, -29.3, LOW, 'pickup', WHITE], [45, -36.2, LOW, 'sedan', WHITE],
  [50.5, -30.9, LOW + BACK, 'suv', SILVER], [50.7, -34.4, LOW + BACK, 'suv', NAVY], [50.6, -37.7, LOW + BACK, 'suv', '#252b38'], [50.8, -41.1, LOW + BACK, 'suv', NAVY], [51, -44.6, LOW + BACK, 'suv', WHITE],
  /* The crew's wagon: behind the spare tugs, along the shack's side wall, nose to the ramp like them. The player asked for it there. */ [-33.35, -22.4, -Math.PI / 2, 'wagon', '#23493a']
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

const PROFILE: Record<Kind, { axles: [number, number]; r: number; body: P2[]; glass: P2[]; roof: P2[]; posts: number[] }> = {
  sedan: { axles: [1.42, -1.38], r: 0.33, body: [[2.32, 0.3], [2.35, 0.55], [2.24, 0.72], [1.05, 0.93], [-1.55, 1], [-2.24, 0.96], [-2.35, 0.7], [-2.3, 0.3]], glass: [[1.02, 0.9], [0.2, 1.37], [-0.95, 1.38], [-1.8, 0.97]], roof: [[0.248, 1.362], [0.126, 1.43], [-0.85, 1.43], [-1.02, 1.36]], posts: [-0.35] },
  suv: { axles: [1.45, -1.42], r: 0.37, body: [[2.36, 0.38], [2.4, 0.72], [2.26, 0.95], [1.1, 1.08], [-2.3, 1.1], [-2.4, 0.8], [-2.36, 0.38]], glass: [[1.08, 1.05], [0.35, 1.66], [-2, 1.68], [-2.28, 1.08]], roof: [[0.4, 1.63], [0.28, 1.74], [-1.95, 1.76], [-2.1, 1.66]], posts: [-0.3, -1.35] },
  wagon: { axles: [1.36, -1.29], r: 0.35, body: [[2.3, 0.36], [2.36, 0.6], [2.26, 0.8], [1.02, 1], [-2.26, 1.04], [-2.36, 0.75], [-2.32, 0.36]], glass: [[1, 0.97], [0.2, 1.46], [-1.8, 1.48], [-2.2, 1.02]], roof: [[0.25, 1.44], [0.12, 1.53], [-1.74, 1.55], [-1.92, 1.47]], posts: [-0.3, -1.3] },
  pickup: { axles: [1.85, -1.8], r: 0.4, body: [[2.8, 0.42], [2.86, 0.8], [2.76, 1.05], [1.45, 1.16], [-2.8, 1.18], [-2.87, 0.8], [-2.8, 0.45]], glass: [[1.42, 1.12], [0.72, 1.74], [-0.72, 1.76], [-0.92, 1.14]], roof: [[0.78, 1.7], [0.64, 1.83], [-0.7, 1.84], [-0.82, 1.72]], posts: [-0.1] }
};
function car(s: Soup, m: THREE.Matrix4, kind: Kind, paint: string) {
  const { axles: [f, b], r, body, glass, roof, posts } = PROFILE[kind], w = SIZE[kind][1], half = SIZE[kind][0] / 2, belt = glass[0][1], /* Windows lean in towards the roof, and the corners of the body are drawn in. */ add = (g: THREE.BufferGeometry, c: string, x = 0, y = 0, z = 0) => { g.translate(x, y, z); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (1 - 0.32 * Math.max(0, p.getY(i) - belt)) * (1 - 0.13 * Math.min(1, Math.abs(p.getX(i)) / half) ** 5)); s.add(g, m, c); g.dispose(); }, box = (x: number, y: number, z: number, l: number, h: number, d: number, c: string) => add(new THREE.BoxGeometry(l, h, d), c, x, y, z), rear = body[body.length - 1][0], front = body[0][0];
  // The body goes along the bottom from tail to nose around both wheels, then back over the top.
  add(slab([...arc(b, r, r + 0.07, 172, 8, 6), ...arc(f, r, r + 0.07, 172, 8, 6), ...body], w, 0.07, 1), paint);
  add(slab(glass, w - 0.24, 0.05, 1), '#1b2228'); add(slab(roof, w - 0.34, 0.04, 1), paint); for (const x of posts) box(x, (glass[0][1] + roof[0][1]) / 2, 0, 0.09, roof[0][1] - glass[0][1], w - 0.22, paint);
  for (const x of [f, b]) for (const e of [-1, 1]) { const t = new THREE.CylinderGeometry(r, r, 0.22, 12); t.rotateX(Math.PI / 2); add(t, '#17191a', x, r, e * (w / 2 - 0.13)); const h = new THREE.CircleGeometry(r * 0.62, 10); if (e < 0) h.rotateY(Math.PI); add(h, '#9da3a6', x, r, e * (w / 2 - 0.012)); }
  const y = kind === 'sedan' ? 0.68 : 0.88; for (const e of [-1, 1]) { box(front, y - 0.02, e * (w / 2 - 0.3), 0.1, 0.14, 0.36, '#dfe4e4'); box(rear - 0.02, y + 0.04, e * (w / 2 - 0.22), 0.1, 0.2, 0.26, '#8e1c1a'); box(glass[0][0] - 0.25, glass[0][1] + 0.06, e * (w / 2 + 0.06), 0.1, 0.13, 0.18, paint); }
  box(front + 0.02, y - 0.05, 0, 0.09, 0.2, w - 1.1, '#24282b'); box(front - 0.01, 0.46, 0, 0.12, 0.14, w - 0.3, '#3a3e41'); box(rear + 0.01, 0.5, 0, 0.12, 0.14, w - 0.3, '#3a3e41');
  /* Lower doors and sills in a second tone, and rails on the roof. */ if (kind === 'wagon') for (const e of [-1, 1]) { box((f + b) / 2, 0.5, e * w / 2, f - b - 2 * r - 0.2, 0.26, 0.03, '#a59c86'); box(-0.8, 1.6, e * (w / 2 - 0.3), 1.7, 0.035, 0.04, '#2a2d2f'); for (const x of [-1.6, -0.8, 0]) box(x, 1.565, e * (w / 2 - 0.3), 0.08, 0.07, 0.04, '#2a2d2f'); }
  if (kind === 'pickup') { box(-1.88, 1.19, 0, 1.75, 0.02, w - 0.36, '#2a2d2f'); }
}
/** On all four wheels, also where the ground slopes. */
function standing(ground: (x: number, z: number) => number, { x, z, yaw, kind }: Car) {
  const [f, b] = PROFILE[kind].axles, t = SIZE[kind][1] / 2, c = Math.cos(yaw), s = Math.sin(yaw), y = (i: number, j: number) => ground(x + i * c + j * s, z - i * s + j * c), h = (y(f, 0) + y(b, 0)) / 2, u = new THREE.Vector3(c * (f - b), y(f, 0) - y(b, 0), -s * (f - b)).normalize(), w = new THREE.Vector3(s * 2 * t, y(0, t) - y(0, -t), c * 2 * t), up = w.cross(u).normalize();
  return new THREE.Matrix4().makeBasis(u, up, u.clone().cross(up)).setPosition(x, h, z);
}
/** Cars and lamps go into the soup that comes back, and the shade under the cars into `under` and `alpha`. */
export function carPark(ground: (x: number, z: number) => number, under: Soup, alpha: number[]) {
  const s = new Soup(); for (const c of CARS) { const m = standing(ground, c); car(s, m, c.kind, c.paint); underShade(under, alpha, SIZE[c.kind][0] - 0.2, SIZE[c.kind][1] - 0.2, m, 0.55); }
  for (const [x, z] of PARK_LAMPS) { const y = ground(x, z), at = (h: number, d = 0) => new THREE.Matrix4().makeTranslation(x + d, y + h, z); s.add(new THREE.CylinderGeometry(0.28, 0.28, 0.7, 10), at(0.35), '#b9b5aa'); s.add(new THREE.CylinderGeometry(0.06, 0.09, 7.4, 6), at(4.3), '#3c4044'); for (const e of [-0.55, 0.55]) s.add(new THREE.BoxGeometry(0.7, 0.1, 0.3), at(8, e), '#3c4044'); }
  return s;
}
