import * as THREE from 'three';
import { car, SIZE, type Kind } from './car-park.ts';
import { EAST_CARS } from './east-side.ts';
import { fenceBay, LINK } from './fence.ts';
import { fuelTruck } from './fuel-truck.ts';
import { dockFront, publicLines, publicPavement, PUBLIC_CARS, PUBLIC_SOLIDS, publicThings, roundFront } from './post-office.ts';
import { boxTruck, cartTug, semiTrailer } from './freight-truck.ts';
import { gateSlider } from './roadside.ts';
import { underShade } from './slab.ts';
import { Soup, type Cell, type P3 } from './soup.ts';

/**
 * The west side of the ramp, towards the terminal: the flight school's asphalt with its yellow lines, the freight building with its
 * containers, trucks and trailers, two pale concrete pads, the terminal's car park, and the fence that keeps the public off the ramp. Places are read off an aerial picture.
 * The airplanes themselves are in parked-planes.ts. No names, logos or plates. x is west, z north.
 */
type Ground = (x: number, z: number) => number;
type P2 = [number, number];

// ---- On the ground ---------------------------------------------------------------------------------------------------------------

/** Dark, cracked asphalt of the flight school. */ const ASPHALT: P2[] = [[160.5, 38.6], [246, 38.6], [246, -88.6], [158.8, -88.6], [158.8, -60], [193, -60], [193, -16], [160.5, -14]];
/** Paved yard behind the freight building. */ const YARD: P2[] = [[62, -10], [160, -10], [158, -68], [156, -103], [62, -103]];
/** Two slabs of paler, newer concrete. */ const PADS: P2[][] = [[[155, 54], [139, 86.5], [122.5, 79], [139, 47]], [[116, 58], [93, 87], [77, 77.5], [101, 47]]];
/** Where the school's airplanes stand, south to north, noses west. The last is the Cessna. */ export const ROW = { x: 222, z: [-54.5, -42.3, -30, -17.5, -2.2, 12.7, 28] };
/** The two lines along the row. */ const EAST = 206.5, WEST = 236.5;

/** Pavement for the painted ground picture. */
export function westPavement(fill: (a: number[], colour: string) => void) { fill(YARD.flat(), '#949086'); publicPavement(fill); fill(ASPHALT.flat(), '#47494d'); for (const p of PADS) fill(p.flat(), '#cbc7ba'); }

/** Painted lines and the joints of the pads. */
export function westLines(strip: (p: P2[], w: number, colour: string) => void) {
  const Y = '#d9a92c', W = 0.16, bend = (x: number, z: number, r: number, from: number, to: number): P2[] => Array.from({ length: 9 }, (_, i) => { const a = from + (to - from) * i / 8; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; }), q = Math.PI / 2, r = 5.6;
  strip([[EAST, 38.4], [EAST, -62], /* Round the corner of the hangar to its door on the road side. */ ...bend(EAST - 15.5, -66.5, 15.5, 0, -2 * q)], W, Y); publicLines(strip); strip([[WEST, 38.4], [WEST, -52], ...bend(WEST - 14, -52, 14, 0, -q * 0.8).slice(1)], W, Y);
  // Off the east line, over the spot, and out to the west line.
  for (const z of ROW.z) strip([...bend(EAST + r, z + r, r, -2 * q, -q), ...bend(WEST - r, z + r, r, -q, 0)], W, Y);
  // The way out to the ramp.
  strip([[EAST + r, ROW.z[4]], ...bend(178.1, ROW.z[4] + r, r, -q, -2 * q), [172.5, 38.4]], W, Y);
  const pale = '#dcd9cd', seam = '#7a766c'; strip([[241, 90.5], [89, 94]], 0.15, pale); strip([[72.8, 2.6], [89, 1.7]], 0.15, pale);
  for (const [a, b, c, d] of PADS) {
    strip([a, b, c, d, a], 0.09, seam); const mid = (p: P2, o: P2, t: number): P2 => [p[0] + (o[0] - p[0]) * t, p[1] + (o[1] - p[1]) * t], joint = (p: P2, o: P2) => strip([mid(p, o, 0.006), mid(p, o, 0.994)], 0.04, '#a39f93');
    for (let i = 1; i < 6; i++) joint(mid(a, b, i / 6), mid(d, c, i / 6)); for (let i = 1; i < 3; i++) joint(mid(a, d, i / 3), mid(b, c, i / 3));
  }
}

// ---- What stands there -----------------------------------------------------------------------------------------------------------

type Shape = 'dome' | 'crate' | 'pair' | 'cart' | 'pallet' | 'deck' | 'truck' | 'trailer' | 'tug' | Kind;
interface Thing { shape: Shape; x: number; z: number; /** 0 points west. */ yaw: number; paint: string; /** Drawn with fewer faces. */ far?: boolean }
const NORTH = -Math.PI / 2, WHITE = '#e9ebea', METAL = '#b4bbc0', GREY = '#7f868b', DARK = '#1b1d1f';
/** Length, width and height. */
const BULK: Record<Exclude<Shape, Kind>, [number, number, number]> = { dome: [3.1, 3.2, 2.45], crate: [3, 2.2, 2.3], pair: [1.6, 3.3, 1.6], cart: [1.6, 2, 1.25], pallet: [2.4, 3.2, 0.2], deck: [7.4, 25.6, 0.5], truck: [9.6, 2.5, 3.6], trailer: [8.8, 2.5, 3.7], tug: [2.9, 1.5, 1.6] };
const some = (shape: Shape, paint: string | string[], at: number[][], yaw = 0): Thing[] => at.map(([x, z, turn = 0], i) => ({ shape, x, z, yaw: yaw + turn, paint: typeof paint === 'string' ? paint : paint[i % paint.length] }));
const freight: Thing[] = [
  // North of the freight building: two rows of silver containers, small ones in front of them, and trucks.
  ...some('dome', [METAL, '#a9b1b7', '#bcc2c5'], [[152.3, 13, 0.03], [152.4, 17.5, -0.02], [152.5, 22.1], [152.2, 26.8, 0.04], [145.6, 13.1], [145.7, 17.6, 0.03], [145.8, 22.2, -0.03], [145.6, 26.9]]),
  ...some('pair', [WHITE, '#c9cecf'], [[141, 14.3, 0.04], [141.1, 18.3], [141.2, 22.6, -0.05], [141, 27.1]]), ...some('truck', WHITE, [[135.8, 11.4], [131.8, 25.4, 0.02], [150.4, 4.4, Math.PI / 2 - 0.1]], NORTH), ...some('suv', WHITE, [[145.6, 2.6, 0.04]], NORTH),
  ...some('crate', GREY, [[128.7, 13.6], [128.8, 17.8, 0.1]]), ...some('tug', WHITE, [[128.9, 8.6], [131.6, 7.9, 0.3]]),
  // East of it: grey containers in rows, small white carts and empty pallets.
  ...some('pair', '#a3a9ac', [[100.8, -30.8], [101, -26.3, 0.04], [100.9, -21.6], [101, -17.1, -0.04]]), ...some('crate', [GREY, '#8c9296'], [[95.6, -25.9, 0.05], [96, -21.4], [95.8, -17, -0.04], [90.4, -20.1], [90.6, -15.7, 0.05], [83.6, -18.1, -0.05], [84.3, -13.2, 0.08], [80.3, -13.8]]),
  ...some('cart', WHITE, [[82.6, -31, 0.3], [81.9, -25.6], [81.3, -21.6, -0.2], [77.1, -30, 0.1], [77.2, -25.4, 0.4], [77.6, -21.1], [77, -13.6, -0.2]]), ...some('pallet', '#c4c8c7', [[94.6, -30.4, 0.05], [80.3, -18.4, 0.1], [73.7, -28.8], [74.6, -23, 0.05], [74.7, -18.6]]), ...some('deck', WHITE, [[108.8, -30.4]]),
  // Two trains of silver containers on low trailers, a truck, and white semi-trailers behind the building.
  ...[-44.6, -40.9].flatMap(z => some('dome', [METAL, '#a7afb5', '#b9c0c4'], [0, 1, 2, 3, 4, 5].map(i => [80.4 + i * 3.35, z]))), ...some('truck', WHITE, [[89.6, -51.2]]), ...some('trailer', ['#eceeed', '#dfe2e1'], [[100.2, -64.4], [100.4, -53.4], [107.4, -65.6], [107.6, -53.2]], NORTH),
  // Carts and tugs along the north wall.
  ...some('tug', ['#e4e6e4', '#2f5f86', '#3d4348'], [[112.7, -7.7], [115.4, -7.6], [118.1, -7.7], [120.8, -7.5]], NORTH), ...some('cart', ['#5b6973', '#aab1b4', '#3e6c93'], [[123.6, -7.6], [126.2, -7.7], [128.8, -7.6], [131.4, -7.7], [134, -7.6], [136.6, -7.7]])
];
const CAR = ['#e9ebea', '#a9afb2', '#1d2023', '#222c40', '#4b5158', '#8f1f2b', '#c3c7c8', '#e9ebea', '#33414a', '#6d5a45'], KINDS: Kind[] = ['suv', 'pickup', 'sedan', 'suv', 'pickup'];
/** Cars of the school's people beside its hangar. */
const school: Thing[] = ([[183, -12.6, 'suv', '#e9ebea', 0.2], [176, -11.4, 'suv', '#33414a', 0.3], [183.2, -8.8, 'sedan', '#dfe2e1', 0.25], [176.6, -7.8, 'sedan', '#e9ebea', 0.3], [183.6, -5.2, 'suv', '#e6e8e6', 0.1], [167.4, 2, 'pickup', '#1f2a38', 0], [167.2, 6, 'sedan', '#2b4a63', 0.05], [166.8, 10.6, 'suv', '#27405a', 0], [167, 15, 'pickup', '#96222e', 0.06]] as [number, number, Kind, string, number][]).map(([x, z, shape, paint, yaw]) => ({ shape, x, z, yaw, paint }));
/** The freight people's cars, and five double rows at the terminal, with gaps. */
const lots: Thing[] = [...[[90.4, -58.6], [88, -72], [87.8, -78.6]].map(([x, z], i) => ({ x, z, i })), ...[254.5, 265.6, 271.4, 283.4, 289.2, 301.8].flatMap((x, c) => Array.from({ length: 34 }, (_, k) => ({ x, z: 26 - k * 2.85, i: c * 34 + k })).filter(({ i }) => (i * 7919 + (i >> 2) * 104729) % 97 > 44))].map(({ x, z, i }) => ({ shape: KINDS[(i * 13 + (i >> 1)) % 5], x: x + (i * 37 % 11 - 5) * 0.05, z, yaw: (i % 3 ? 0 : Math.PI) + (i * 17 % 7 - 3) * 0.012, paint: CAR[(i * 31 + (i >> 2)) % 10], far: true }));
const THINGS = [...freight, ...school, ...lots, /* The cars at the other end of the ramp are drawn the same way. */ ...[...PUBLIC_CARS, ...EAST_CARS].map(({ kind, ...c }): Thing => ({ shape: kind, ...c, far: true }))];
/** Tall lamps on the edge of the asphalt. */ const POLES: P2[] = [[248.4, -56], [248.4, -8], [196, -14], [159, 36]];
/** Clipped trees between the freight building and the hangar. */ const TREES: P2[] = [[156.3, -24.5], [156.4, -28.2], [156.3, -31.9]];
/** The school's own small fuel truck, by the fence behind its hangar. */ const TANKER = { x: 184.5, z: -86.4, yaw: Math.PI, l: 8.2, w: 2.4 };
const sizeOf = (s: Shape): readonly [number, number] => s in SIZE ? SIZE[s as Kind] : BULK[s as Exclude<Shape, Kind>] as unknown as [number, number];
/** Footprints of all of it for people and vehicles: middle, length, width, yaw. */
export const WEST_SOLIDS: { x: number; z: number; l: number; w: number; yaw: number }[] = [...THINGS.filter(t => t.shape !== 'pallet').map(t => { const [l, w] = sizeOf(t.shape); return { x: t.x, z: t.z, l, w, yaw: t.yaw }; }), ...POLES.map(([x, z]) => ({ x, z, l: 0.8, w: 0.8, yaw: 0 })), ...TREES.map(([x, z]) => ({ x, z, l: 1.6, w: 1.6, yaw: 0 })), TANKER, ...PUBLIC_SOLIDS];

/** Flat on ground that slopes. */
function lying(ground: Ground, x: number, z: number, yaw: number, l: number, w: number) {
  const c = Math.cos(yaw), s = Math.sin(yaw), y = (i: number, j: number) => ground(x + i * c + j * s, z - i * s + j * c), a = l * 0.35, b = w * 0.4, u = new THREE.Vector3(c * 2 * a, y(a, 0) - y(-a, 0), -s * 2 * a).normalize(), v = new THREE.Vector3(s * 2 * b, y(0, b) - y(0, -b), c * 2 * b), up = v.cross(u).normalize();
  return new THREE.Matrix4().makeBasis(u, up, u.clone().cross(up)).setPosition(x, (y(a, 0) + y(-a, 0)) / 2, z);
}
/** A small soup in a thing's own frame: x forward, y up. */
class Part {
  constructor(private s: Soup, private m: THREE.Matrix4) {}
  private p(x: number, y: number, z: number): P3 { const v = new THREE.Vector3(x, y, z).applyMatrix4(this.m); return [v.x, v.y, v.z]; }
  quad(a: P3, b: P3, c: P3, d: P3, colour: string) { this.s.quad(this.p(...a), this.p(...b), this.p(...c), this.p(...d), colour); }
  /** `skip` as in `Soup.box`. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string, skip = 'y') { this.prism([[x0, x1, y0, z0, z1], [x0, x1, y1, z0, z1]], c, skip); }
  /** Levels from the bottom up, each a rectangle, with flat sides between them. */
  prism(rows: [x0: number, x1: number, y: number, z0: number, z1: number][], c: string, skip = 'y') {
    for (let i = 1; i < rows.length; i++) { const [a0, a1, y0, c0, c1] = rows[i - 1], [b0, b1, y1, d0, d1] = rows[i]; if (!skip.includes('Z')) this.quad([a0, y0, c1], [a1, y0, c1], [b1, y1, d1], [b0, y1, d1], c); if (!skip.includes('z')) this.quad([a1, y0, c0], [a0, y0, c0], [b0, y1, d0], [b1, y1, d0], c); if (!skip.includes('X')) this.quad([a1, y0, c1], [a1, y0, c0], [b1, y1, d0], [b1, y1, d1], c); if (!skip.includes('x')) this.quad([a0, y0, c0], [a0, y0, c1], [b0, y1, d1], [b0, y1, d0], c); }
    const [x0, x1, y, z0, z1] = rows[rows.length - 1]; if (!skip.includes('Y')) this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], c);
  }
  /** Outline in x and y, drawn out sideways: anticlockwise as seen from +z. */
  slab(p: P2[], w: number, c: string, ends = c) { const h = w / 2; for (let i = 0; i < p.length; i++) { const [a, b] = p[i], [u, v] = p[(i + 1) % p.length]; this.quad([a, b, h], [a, b, -h], [u, v, -h], [u, v, h], c); } for (let i = 1; i < p.length - 1; i += 2) { const o = p[0], q = p[i], r = p[i + 1], t = p[Math.min(i + 2, p.length - 1)]; this.quad([...o, h], [...q, h], [...r, h], [...t, h], ends); this.quad([...t, -h], [...r, -h], [...q, -h], [...o, -h], ends); } }
  wheels(xs: number[], r: number, half: number, n = 8) { for (const x of xs) for (const e of [-1, 1]) { const z = e * (half - 0.13); this.s.add(new THREE.CylinderGeometry(r, r, 0.26, n).rotateX(Math.PI / 2).translate(x, r, z), this.m, '#17191a'); } }
}
/** A car as seen from across a car park. */
function farCar(q: Part, kind: Kind, paint: string) {
  const [l, w] = SIZE[kind], a = l / 2, b = w / 2, high = kind === 'sedan' ? 0.92 : 1.08, roof = kind === 'sedan' ? 1.42 : kind === 'suv' ? 1.74 : 1.82, [f, r] = kind === 'pickup' ? [1.4, -0.95] : kind === 'suv' ? [1.1, -2.25] : [1.05, -1.75];
  q.prism([[-a, a, 0.3, -b, b], [-a, a, 0.72, -b, b], [-a + 0.08, a - 0.14, high, -b + 0.06, b - 0.06]], paint); q.prism([[r, f, high, -b + 0.12, b - 0.12], [r + 0.22, f - 0.65, roof - 0.07, -b + 0.27, b - 0.27]], '#1d242a', 'yY'); q.box(r + 0.2, roof - 0.07, -b + 0.25, f - 0.62, roof, b - 0.25, paint, '');
  if (kind === 'pickup') q.quad([-a + 0.2, high + 0.012, b - 0.22], [r - 0.08, high + 0.012, b - 0.22], [r - 0.08, high + 0.012, -b + 0.22], [-a + 0.2, high + 0.012, -b + 0.22], '#2b2e30');
  for (const x of [a * 0.6, -a * 0.6]) for (const e of [-1, 1]) q.box(x - 0.34, 0, e > 0 ? b - 0.2 : -b - 0.012, x + 0.34, 0.66, e > 0 ? b + 0.012 : -b + 0.2, '#17191a', 'yY'); for (const e of [-1, 1]) q.quad([-a - 0.012, 0.62, e * (b - 0.2) - 0.14], [-a - 0.012, 0.62, e * (b - 0.2) + 0.14], [-a - 0.012, 0.76, e * (b - 0.2) + 0.14], [-a - 0.012, 0.76, e * (b - 0.2) - 0.14], '#8e1c1a');
}
function draw(s: Soup, m: THREE.Matrix4, t: Thing) {
  const q = new Part(s, m), c = t.paint; if (t.shape in SIZE) { if (t.far) farCar(q, t.shape as Kind, c); else car(s, m, t.shape as Kind, c); return; } const [l, w, h] = BULK[t.shape as Exclude<Shape, Kind>], a = l / 2, b = w / 2;
  const dolly = () => { q.box(-a + 0.06, 0.34, -b + 0.06, a - 0.06, 0.46, b - 0.06, '#4b5054', ''); for (const x of [-a + 0.5, a - 0.5]) for (const e of [-1, 1]) q.box(x - 0.2, 0, e * (b - 0.4) - 0.09, x + 0.2, 0.34, e * (b - 0.4) + 0.09, DARK, 'yY'); };
  if (t.shape === 'dome') { // Follows the inside of a freighter: straight below, round above. Shut with a grey door on one side.
    dolly(); const top = Array.from({ length: 7 }, (_, i): P2 => { const r = i / 6 * Math.PI; return [Math.cos(r) * a * 0.97, 1.35 + Math.sin(r) * (h - 1.35)]; }); q.slab([[-a * 0.97, 0.5], [a * 0.97, 0.5], ...top], w - 0.1, c, '#9aa2a8');
    for (const e of [-1, 1]) { const z = e * (b - 0.03), f = e > 0 ? [-1, 1] : [1, -1]; q.quad([f[0] * a * 0.82, 0.62, z], [f[1] * a * 0.82, 0.62, z], [f[1] * a * 0.7, 1.9, z], [f[0] * a * 0.7, 1.9, z], '#c7cccf'); }
  }
  else if (t.shape === 'crate') { dolly(); q.prism([[-a * 0.72, a * 0.72, 0.5, -b + 0.04, b - 0.04], [-a + 0.04, a - 0.04, 1.05, -b + 0.04, b - 0.04], [-a + 0.04, a - 0.04, h, -b + 0.04, b - 0.04]], c); q.quad([-a + 0.3, 1.1, b - 0.02], [a - 0.3, 1.1, b - 0.02], [a - 0.3, h - 0.16, b - 0.02], [-a + 0.3, h - 0.16, b - 0.02], '#5c6469'); }
  else if (t.shape === 'pair') { dolly(); for (const e of [-1, 1]) q.box(-a + 0.05, 0.5, e * b * 0.5 - b * 0.46, a - 0.05, h, e * b * 0.5 + b * 0.46, c); }
  else if (t.shape === 'cart') { dolly(); q.box(-a + 0.1, 0.5, -b + 0.1, a - 0.1, h, b - 0.1, c); q.box(a - 0.02, 0.4, -0.04, a + 0.9, 0.46, 0.04, '#4b5054', ''); }
  else if (t.shape === 'pallet') { q.box(-a, 0.03, -b, a, h - 0.06, b, '#6f7679'); for (let i = 0; i < 5; i++) q.box(-a, h - 0.06, -b + i * (w - 0.24) / 4, a, h, -b + i * (w - 0.24) / 4 + 0.24, c); }
  else if (t.shape === 'deck') { // Rollers in frames, for pushing containers about by hand.
    q.box(-a, 0.05, -b, a, h - 0.14, b, '#363b3f'); for (let i = 0; i <= 5; i++) q.box(-a + i * (l - 0.14) / 5, h - 0.14, -b, -a + i * (l - 0.14) / 5 + 0.14, h, b, c); for (let i = 0; i <= 16; i++) q.box(-a + 0.02, h - 0.14, -b + 0.02 + i * (w - 0.18) / 16, a - 0.02, h - 0.03, -b + 0.02 + i * (w - 0.18) / 16 + 0.14, '#cfd3d3'); }
  // Trucks as seen from across the airport. Up close they come from freight-truck.ts.
  else if (t.shape === 'tug') { q.box(-a, 0.28, -b + 0.05, a, 0.86, b - 0.05, c); q.prism([[-0.5, 0.75, 0.86, -b + 0.14, b - 0.14], [-0.45, 0.5, h - 0.08, -b + 0.18, b - 0.18]], '#20282e', 'yY'); q.box(-0.55, h - 0.08, -b + 0.1, 0.6, h, b - 0.1, c, ''); q.box(-a - 0.1, 0.32, -b + 0.12, a + 0.1, 0.5, b - 0.12, '#2b2e30'); q.wheels([a - 0.6, -a + 0.6], 0.34, b); }
  else if (t.shape === 'truck') {
    q.box(-a, 0.62, -0.5, a - 0.5, 0.9, 0.5, '#2b2e31', ''); q.box(-a, 0.95, -b, a - 3, h, b, c, ''); q.box(-a - 0.02, 1.05, -b + 0.12, -a, h - 0.15, b - 0.12, '#c9cecf', 'X'); for (const e of [-1, 1]) { const z = e * (b + 0.012), f = e > 0 ? [-a + 0.5, a - 3.4] : [a - 3.4, -a + 0.5]; for (const [y0, y1, k] of [[1.35, 1.6, '#2f6f7d'], [1.72, 1.8, '#d08f3c']] as const) q.quad([f[0], y0, z], [f[1], y0, z], [f[1], y1, z], [f[0], y1, z], k); }
    q.prism([[a - 2.85, a - 1.15, 0.6, -b + 0.12, b - 0.12], [a - 2.85, a - 1.15, 1.6, -b + 0.12, b - 0.12]], c); q.prism([[a - 2.85, a - 1.17, 1.6, -b + 0.16, b - 0.16], [a - 2.8, a - 1.65, 2.35, -b + 0.24, b - 0.24]], '#20282e', 'yY'); q.box(a - 2.85, 2.35, -b + 0.2, a - 1.6, 2.46, b - 0.2, c, ''); q.prism([[a - 1.15, a, 0.6, -b + 0.35, b - 0.35], [a - 1.15, a, 1.2, -b + 0.35, b - 0.35], [a - 1.15, a - 0.2, 1.5, -b + 0.4, b - 0.4]], c, 'yx'); q.quad([a + 0.012, 0.8, 0.55], [a + 0.012, 0.8, -0.55], [a + 0.012, 1.18, -0.55], [a + 0.012, 1.18, 0.55], '#33383b'); q.wheels([a - 1.2, -a + 1.9], 0.46, b);
  }
  else { q.box(-a, 1.05, -b, a, h, b, c, ''); q.box(-a + 0.3, 0.8, -0.5, a - 0.3, 1.05, 0.5, '#2b2e31', 'Y'); q.box(-a - 0.02, 1.15, -b + 0.12, -a, h - 0.15, b - 0.12, '#c3c8c9', 'X'); q.wheels([-a + 1.1, -a + 2.2], 0.5, b); for (const e of [-1, 1]) q.box(a - 2.2, 0, e * 0.8 - 0.07, a - 2.05, 0.8, e * 0.8 + 0.07, '#4b5054', 'yY'); }
}
// ---- The fence -------------------------------------------------------------------------------------------------------------------

/** Between the ramp and the public side, along the edge of the ramp on the map: behind the freight building's containers, from building to building, around the car park and up to the terminal. It goes on from the one at the jet center's car park. */
export const WEST_FENCE: P2[][] = [[[71, -47.4], [72.8, -47.4]], /* Round the trailers, and back to the building beside its docks. */ [[81.6, -47.4], [95, -47.4], [95, -73], [113.3, -73], [113.3, -42.1]], [[154.4, -18.4], [158, -17]], /* From the corner of the school's hangar along the rocks, then west between its asphalt and the public car park. */ [[159.4, -65], [158, -66], [158, -74], [158.8, -75], [158.8, -88.8], [200, -88.8]], [[221.5, -88.8], [231.6, -88.8]], [[240.4, -88.8], [249.2, -88.8], [249.2, 31.2], [307.3, 33], [377.8, 31.5], [381.9, 34], [381.9, 65], [392.2, 65]]];
/** Sliding gates for vehicles, shut: to the freight yard, and by the hangar where the fuel trucks spend the night. */ export const WEST_GATES = [{ x: 77.2, z: -47.4, w: 8.4 }, { x: 236, z: -88.8, w: 8.4 }];
/** Straight pieces of it, 3 m or a little less, from post to post. */
const spans = () => WEST_FENCE.flatMap(l => l.slice(1).flatMap((b, i) => { const a = l[i], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3)); return Array.from({ length: n }, (_, k) => [k / n, (k + 1) / n].map((t): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]) as [P2, P2]); }));
/** Posts, rail, barbed wire and gates go into `s`. The wire mesh between them comes back, 2.1 m high, for the material of the airport's other fences. */
export function westFence(s: Soup, ground: Ground) {
  const pos: number[] = [], uv: number[] = [], ends = new Set(WEST_FENCE.map(l => l[l.length - 1].join()));
  for (const [a, b] of spans()) {
    fenceBay(s, ground, a, b, false, ends.has(b.join())); const y0 = ground(...a), y1 = ground(...b), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const p: P3[] = [[a[0], y0, a[1]], [b[0], y1, b[1]], [b[0], y1 + 2.1, b[1]], [a[0], y0 + 2.1, a[1]]], t: P2[] = [[0, 0], [l / LINK, 0], [l / LINK, 1], [0, 1]]; for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); uv.push(...t[i]); }
  }
  for (const g of WEST_GATES) { gateSlider(s, /* Its rail must not sink in where the ground leans. */ (x, z) => ground(x, z) + 0.03, g); const p: P3[] = ([[-1, 0.16], [1, 0.16], [1, 2.2], [-1, 2.2]] as const).map(([e, h]) => [g.x + e * g.w / 2, ground(g.x, g.z) + h, g.z]); for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); uv.push(i % 3 ? g.w / LINK : 0, i > 1 ? 1 : 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}

/** Everything in one soup, with the shade under it in `under` and `alpha`. What one can walk up to is apart, in groups: `near` in full, and `far` with few faces for when the camera is further than `d` from the middle. */
export function westRamp(ground: Ground, under: Soup, alpha: number[]) {
  const s = new Soup(), groups = [{ x: 115, z: -20, d: 100, near: new Soup(), far: new Soup() }, { x: 258, z: -20, d: 85, near: new Soup(), far: new Soup() }, /* The public car parks. */ { x: 145, z: -95, d: 85, near: new Soup(), far: new Soup() }, /* East of the ramp, and round the hangar behind that. */ { x: -112, z: -95, d: 75, near: new Soup(), far: new Soup() }, { x: -209, z: -135, d: 65, near: new Soup(), far: new Soup() }], full: Partial<Record<Shape, typeof boxTruck>> = { truck: boxTruck, trailer: semiTrailer, tug: cartTug }; for (const t of THINGS) { const [l, w] = sizeOf(t.shape), m = lying(ground, t.x, t.z, t.yaw, l, w), fine = full[t.shape] ?? (t.far && t.x < 268 ? (q: Soup, at: THREE.Matrix4, c: string) => car(q, at, t.shape as Kind, c) : undefined), g = groups[t.x > 249 ? 1 : t.x < -160 ? 4 : t.x < 0 ? 3 : t.z < -50 ? 2 : 0]; if (fine) fine(g.near, m, t.paint); draw(fine ? g.far : s, m, t); if (t.shape !== 'pallet' && t.x < 268) underShade(under, alpha, l - 0.1, w - 0.1, m, 0.5); }
  publicThings(s, ground); fuelTruck(s, lying(ground, TANKER.x, TANKER.z, TANKER.yaw, 7, 2)); underShade(under, alpha, 8, 2.2, lying(ground, TANKER.x, TANKER.z, TANKER.yaw, 7, 2), 0.5);
  const at = (x: number, z: number, up: number) => new THREE.Matrix4().makeTranslation(x, ground(x, z) + up, z);
  for (const [x, z] of POLES) { s.add(new THREE.CylinderGeometry(0.3, 0.3, 0.8, 8), at(x, z, 0.4), '#b9b5aa'); s.add(new THREE.CylinderGeometry(0.08, 0.14, 11, 6), at(x, z, 6.2), '#8b9195'); for (const e of [-0.7, 0.7]) s.add(new THREE.BoxGeometry(0.4, 0.14, 0.8), at(x, z + e, 11.7), '#4a4f53'); }
  for (const [x, z] of TREES) { const h = 4.6 + (z * 7 % 1) * 0.6; s.add(new THREE.CylinderGeometry(0.75, 1.02, h * 0.5, 9), at(x, z, h * 0.25), '#2f4a2c'); s.add(new THREE.ConeGeometry(0.75, h * 0.5, 9), at(x, z, h * 0.75), '#365431'); }
  // A low curb between the asphalt and the terminal's car park, under the fence.
  for (let z = -88; z < 32; z += 12) { const y = Math.min(ground(249.3, z), ground(249.3, z + 12)); s.box(249, y - 0.3, z, 249.4, y + 0.3, z + 12, '#a7a398', z > -88 && z < 20 ? 'yzZ' : 'y'); }
  return { still: s, groups };
}

// ---- Three buildings -------------------------------------------------------------------------------------------------------------

/** Their ids on the map: the freight building, the flight school's hangar, and the small one with a round roof, where the fuel trucks spend the night. */ export const WEST_TALL: Record<number, number> = { 1157: 7.6, 1642: 8.2, 383: 5.6 };
/** Into the buildings' soup. `rib` and `door` are ribbed metal and a hangar door in its picture. `o` runs so that walls face out in the order its corners come. */
export function westBuilding(s: Soup, id: number, o: { x: number; z: number }[], ground: Ground, rib: Cell, door: Cell) {
  const xs = o.map(p => p.x), zs = o.map(p => p.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, low = Math.min(...o.map(p => ground(p.x, p.z))) - 0.3, floor = ground(cx, cz), top = floor + WEST_TALL[id];
  const wall = (p: P2, q: P2, y0: number, y1: number, c: string, cell?: Cell, out = 0) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = (q[1] - p[1]) / l * -out, nz = (q[0] - p[0]) / l * out; s.quad([p[0] + nx, y0, p[1] + nz], [q[0] + nx, y0, q[1] + nz], [q[0] + nx, y1, q[1] + nz], [p[0] + nx, y1, p[1] + nz], c, cell); };
  if (id === 1157) { // Flat roof, tan brick with two dark red bands, a blue edge, and blue-grey doors.
    for (let i = 0; i < o.length; i++) { const p: P2 = [o[i].x, o[i].z], q: P2 = [o[(i + 1) % o.length].x, o[(i + 1) % o.length].z]; wall(p, q, low, top, '#bdae96'); for (const [a, b, c, out] of [[top - 2.1, top - 1.6, '#6b3029', 0.03], [top - 0.75, top - 0.45, '#6b3029', 0.03], [top - 0.22, top + 0.24, '#5c9cc4', 0.1]] as const) wall(p, q, a, b, c, undefined, out);
      /* The back of the edge, seen from above. */ const l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l; s.quad([p[0] + nx * 0.1, top + 0.24, p[1] + nz * 0.1], [q[0] + nx * 0.1, top + 0.24, q[1] + nz * 0.1], [q[0] - nx * 0.25, top + 0.24, q[1] - nz * 0.25], [p[0] - nx * 0.25, top + 0.24, p[1] - nz * 0.25], '#77b2d6'); }
    s.lid(o, top + 0.12, '#3a3d44'); for (const [x, z, w, d, h] of [[124, -34, 3, 2.4, 1.3], [127, -22, 3, 2.4, 1.3], [144, -32, 2.4, 2, 1.1], [147, -34.6, 2, 2, 0.9]]) s.box(x - w / 2, top + 0.12, z - d / 2, x + w / 2, top + 0.12 + h, z + d / 2, '#d6d8d5', 'y');
    // Doors: one to the north, one to the east by the containers, a small one with an awning, and a light panel by the corner.
    { const g = ground(126, z1); s.box(122, low, -10.62, 128, g + 5.2, -10.28, '#4f6e88', 'yz'); for (let i = 1; i < 5; i++) s.box(122.1, g + i * 1.04 - 0.02, -10.28, 127.9, g + i * 1.04 + 0.02, -10.262, '#3c566b', 'z'); s.box(133.4, low, -10.62, 134.5, g + 2.2, -10.52, '#3f6580', 'yz'); s.box(131, g + 3, -10.62, 132.6, g + 4, -10.52, '#c9dbe6', 'z'); }
    { const g = ground(114, -16), X = 114.3; s.box(X - 0.12, low, -18.4, X + 0.2, g + 4.4, -13.6, '#4f6e88', 'yX'); s.box(X - 0.16, low, -28.6, X + 0.2, g + 2.2, -27.5, '#3f6580', 'yX'); s.quad([X - 1.4, g + 2.5, -28.9], [X - 1.4, g + 2.5, -27.2], [X - 0.1, g + 3.1, -27.2], [X - 0.1, g + 3.1, -28.9], '#2f6fae'); }
    dockFront(s, ground); return;
  }
  if (id === 1642) { // Two halves of grey ribbed metal: the front one towards the asphalt a little lower, with a folding door that takes up most of its face.
    const W = '#c9cdcf', X0 = 158, X1 = 191.8, mid = -40, hi = top + 1.3, Z1 = -15.7, Z0 = -66, over = 0.5, ridge = 1.15;
    const half = (a: number, b: number, h: number, back: boolean) => {
      for (let i = 0; i < 3; i++) { const u = b - (b - a) * i / 3, v = b - (b - a) * (i + 1) / 3; wall([X1, u], [X1, v], low, h, W, rib); wall([X0, v], [X0, u], low, h, W, rib); }
      const end = (z: number, f: number, y0: number) => { const p = (x: number, y: number): P3 => [x, y, z]; for (let i = 0; i < 4; i++) { const u = X0 + (X1 - X0) * i / 4, v = X0 + (X1 - X0) * (i + 1) / 4, [l, r] = f > 0 ? [u, v] : [v, u]; s.quad(p(l, y0), p(r, y0), p(r, h), p(l, h), W, rib); } const m = p(cx, h + ridge); f > 0 ? s.quad(p(X0, h), p(X1, h), m, m, W) : s.quad(p(X1, h), p(X0, h), m, m, W); };
      if (back) { end(a, -1, low); end(b, 1, top - 0.5); } else end(b, 1, low);
      // Old roof sheets: pale, with rusty ones among them.
      const n = 12; for (let i = 0; i < n; i++) { const A = back ? a - over : a, B = back ? b + 0.15 : b + over, u = A + (B - A) * i / n, v = A + (B - A) * (i + 1) / n; for (const f of [-1, 1]) { const k = i * 5 + (f > 0 ? 3 : 0) + (back ? 7 : 0), c = ['#d5d6d3', '#c9bdb1', '#dcdcd8', '#b99a86', '#d2d0ca', '#cfcac2', '#c0a897'][k % 7], e = f > 0 ? X1 + over : X0 - over; f > 0 ? s.quad([e, h, v], [e, h, u], [cx, h + ridge, u], [cx, h + ridge, v], c) : s.quad([e, h, u], [e, h, v], [cx, h + ridge, v], [cx, h + ridge, u], c); } }
    };
    half(mid, Z1, top, false); half(Z0, mid, hi, true);
    const g = ground(cx, Z1); s.quad([X0 + 5, low, Z1 + 0.09], [X1 - 5, low, Z1 + 0.09], [X1 - 5, g + 6.6, Z1 + 0.09], [X0 + 5, g + 6.6, Z1 + 0.09], '#e2e5e6', door); s.box(X0 + 4.7, low, Z1, X0 + 5, g + 6.9, Z1 + 0.14, '#5a6166', 'yz'); s.box(X1 - 5, low, Z1, X1 - 4.7, g + 6.9, Z1 + 0.14, '#5a6166', 'yz'); s.box(X0 + 5, g + 6.6, Z1, X1 - 5, g + 6.9, Z1 + 0.14, '#5a6166', 'zxX');
    s.box(X1 - 3, low, Z1, X1 - 2, g + 2.15, Z1 + 0.08, '#1f4a39', 'yz'); s.box(X0 + 1.2, g + 1.1, Z1, X0 + 3.4, g + 2.3, Z1 + 0.08, '#28333b', 'z'); s.box(X1 - 3.4, g + 2.6, Z1, X1 - 1.6, g + 3.4, Z1 + 0.1, '#1f4a39', 'z');
    // The end towards the road is one big folding door, shut, with small windows low down, a seam where it folds and a rail over it.
    { const z = Z0, y = ground(cx, z), a = X0 + 1.4, b = X1 - 4.4, w = '#d3cbb6', n = 4; for (let i = 0; i < n; i++) { const u = b + (a - b) * i / n, v = b + (a - b) * (i + 1) / n; s.quad([u, low, z - 0.16], [v, low, z - 0.16], [v, y + 7.4, z - 0.16], [u, y + 7.4, z - 0.16], w, rib); } for (const x of [a, b]) s.box(x - 0.14, low, z - 0.24, x + 0.14, y + 7.4, z, '#a49c88', 'ZyY'); s.box(a - 0.17, y + 7.4, z - 0.3, b + 0.17, y + 7.66, z, '#e2ddcc', 'Z'); s.box(a + 0.15, y + 3.6, z - 0.21, b - 0.15, y + 3.72, z - 0.16, '#a49c88', 'Z');
      for (let i = 0; i < 5; i++) { const x = a + 4 + i * 4.7; s.box(x - 0.85, y + 1.25, z - 0.2, x + 0.85, y + 2.2, z - 0.16, '#ece8dc', 'Z'); s.box(x - 0.75, y + 1.35, z - 0.22, x + 0.75, y + 2.1, z - 0.16, '#2a343b', 'Z'); s.box(x - 0.03, y + 1.36, z - 0.24, x + 0.03, y + 2.09, z - 0.16, '#ece8dc', 'Z'); } s.box(b + 0.9, low, z - 0.06, b + 1.9, y + 2.15, z, '#e6e6e0', 'Z'); for (const x of [a + 9, a + 17]) s.box(x, y + 7.66, z - 0.9, x + 0.35, y + 7.9, z - 0.2, '#4a4f53'); }
    return;
  }
  // Grey walls under a roof like a barrel, cream with black trim, and four windows on the long side.
  const span = z1 - z0, n = 10, base = floor + 3.2, arch = (t: number): P2 => [z0 + span * t, base + Math.sin(t * Math.PI) ** 0.8 * 3.5], B = '#23272a';
  wall([x0, z1], [x1, z1], low, base, '#b9bfc2', rib); wall([x1, z0], [x0, z0], low, base, '#b9bfc2', rib); wall([x1, z1], [x1, z0], low, base, '#b9bfc2', rib); wall([x0, z0], [x0, z1], low, base, '#eeeeea'); roundFront(s, ground);
  for (let i = 0; i < n; i++) { const [u, a] = arch(i / n), [v, b] = arch((i + 1) / n); s.quad([x1 + 0.3, b, v], [x1 + 0.3, a, u], [x0 - 0.3, a, u], [x0 - 0.3, b, v], '#e8e2d0'); for (const [x, f] of [[x0, -1], [x1, 1]]) { f > 0 ? s.quad([x, base, v], [x, base, u], [x, a, u], [x, b, v], '#d9d6c9') : s.quad([x, base, u], [x, base, v], [x, b, v], [x, a, u], '#eeeeea'); const e = x + f * 0.31; f > 0 ? s.quad([e, b - 0.28, v], [e, a - 0.28, u], [e, a, u], [e, b, v], B) : s.quad([e, a - 0.28, u], [e, b - 0.28, v], [e, b, v], [e, a, u], B); } }
  s.box(x0 - 0.05, base - 0.2, z1, x1 + 0.05, base, z1 + 0.09, B, 'z'); const g = ground(cx, z1); for (let i = 0; i < 4; i++) { const x = x0 + 3 + i * 4.6; s.box(x, g + 1, z1, x + 2.6, g + 2.6, z1 + 0.06, B, 'z'); for (let j = 0; j < 3; j++) s.quad([x + 0.08 + j * 0.84, g + 1.08, z1 + 0.075], [x + 0.84 + j * 0.84, g + 1.08, z1 + 0.075], [x + 0.84 + j * 0.84, g + 2.52, z1 + 0.075], [x + 0.08 + j * 0.84, g + 2.52, z1 + 0.075], '#3a4a55'); }
}

// ---- After dark ------------------------------------------------------------------------------------------------------------------

/** Lamps: place, height, colour, size, and how strong a streak they leave on wet ground. */
export const WEST_LIGHTS: [number, number, number, string, number, number][] = [...POLES.map(([x, z]): [number, number, number, string, number, number] => [x, 11.5, z, '#ffe2b4', 3.6, 0.9]), [175, 7.8, -15.3, '#eaf4ff', 3.4, 0.9], [188.9, 3.5, -15.3, '#ffd98a', 1.2, 0], [211, 4, -88.6, '#ffd98a', 1.8, 0], [134, 5.4, -10.2, '#d8fff2', 3, 0.8]];
/** Light that the lamps throw on the pavement, and lit windows, to be added to what is behind them. */
export function westGlow(ground: Ground, on: { value: number }) {
  const s = new Soup(), pool = (x: number, z: number, r: number, c: string, k: number, from = 0, to = Math.PI * 2) => { const n = 20, y = (u: number, v: number) => ground(u, v) + 0.06, f = [0, 0.18, 0.42, 0.7, 1], b = f.map(t => k * (1 - t * t) ** 2); for (let i = 0; i < n; i++) { const a = from + (to - from) * i / n, e = from + (to - from) * (i + 1) / n; for (let j = 1; j < f.length; j++) { const P = (t: number, w: number): P3 => { const u = x + Math.cos(w) * r * t, v = z + Math.sin(w) * r * t; return [u, y(u, v), v]; }; s.quad(P(f[j - 1], a), P(f[j - 1], e), P(f[j], e), P(f[j], a), c, undefined, [b[j - 1], b[j - 1], b[j], b[j]]); } } };
  for (const [x, z] of POLES) pool(x - (x > 240 ? 6 : 0), z, 30, '#ffdca8', 0.035); pool(175, -15.5, 24, '#dfeeff', 0.05, 0, Math.PI); pool(134, -10.4, 18, '#d8fff2', 0.04, 0, Math.PI);
  { const z = -88.9 + 0.1, g = ground(210.7, -89); for (const i of [0, 1, 3]) { const x = 200 + 3 + i * 4.6; s.quad([x + 0.08, g + 1.08, z], [x + 2.52, g + 1.08, z], [x + 2.52, g + 2.52, z], [x + 0.08, g + 2.52, z], '#ffcf85', undefined, [0.8, 0.7, 0.9, 1]); } }
  const m = new THREE.Mesh(s.geometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: true, uniforms: { on }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -20, vertexShader: 'varying vec3 c;uniform float on;void main(){c=color*on;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 c;void main(){gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); m.renderOrder = 2; m.name = 'west glow'; return m;
}
