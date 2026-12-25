import * as THREE from 'three';
import { Soup, type Cell, type P3 } from '../render/soup.ts';

/**
 * The airport's rotary snow blower: an invented make, the Boreas 900. Laid out like the real ones: a low cab right behind the head, a long
 * engine box, all wheels driven, and lime yellow, the colour that fire crews' vehicles have on airports. Sizes are near published ones for
 * the largest class (about 3.1 m wide and 3.4 m tall, cutters 1.4 m across, thrown up to 45 m); the shape is made up.
 * x is forward, y up, z to the right, metres. The origin is on the ground in the middle of the truck.
 */
const LIME = '#c9d62a', DEEP = '#a9b51c', BLACK = '#17191a', GREY = '#4a4e50', STEEL = '#9ba1a4', RED = '#c6301f', WHITE = '#f1f2ee', GLASS = '#1d2a33';
/** Half the width of the head, height of the cutters' shaft, and how far ahead it is. */ export const HEAD = { half: 1.78, y: 0.96, x: 4.85, r: 0.86 };
/** Foot of the chute, where it turns, and its height. */ export const CHUTE = { x: 3.62, y: 1.95, z: -0.62, tall: 1.6 };
/** The driver's eyes. */ export const EYES = { x: 2.55, y: 2.72, z: 0.42 };
/** Axles and tyres. */ export const WHEELS = { x: [1.95, -3.35], z: 1.18, r: 0.66, w: 0.42 };
export const BEACONS: P3[] = [[2.2, 3.62, -0.95], [2.2, 3.62, 0.95], [-4.9, 2.72, -1.05], [-4.9, 2.72, 1.05]];
export const LAMPS: P3[] = [[3.05, 3.42, -0.9], [3.05, 3.42, -0.45], [3.05, 3.42, 0.45], [3.05, 3.42, 0.9]];

/** Letters and stripes, one small picture for all trucks. */
let art: THREE.CanvasTexture | null = null; const W = 512, H = 256;
const cell = (x: number, y: number, w: number, h: number): Cell => [(x + 1) / W, 1 - (y + h - 1) / H, (x + w - 1) / W, 1 - (y + 1) / H], PLAIN = cell(4, 4, 8, 8), NAME = cell(0, 32, 512, 80), NUMBER = [0, 1, 2].map(i => cell(i * 100, 120, 96, 96)), HATCH = cell(310, 120, 200, 60), GRILLE = cell(310, 186, 200, 66);
function picture() {
  if (art) return art; const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.fillStyle = LIME; g.fillRect(0, 32, 512, 80); g.fillStyle = '#1c2321'; g.font = 'italic 900 64px "Arial Narrow",Arial,sans-serif'; g.textBaseline = 'middle'; g.fillText('BOREAS', 12, 74, 300); g.font = 'italic 900 64px Arial,sans-serif'; g.fillStyle = RED; g.fillText('900', 350, 74, 150);
  [1, 2, 3].forEach((n, i) => { g.fillStyle = WHITE; g.fillRect(i * 100, 120, 96, 96); g.fillStyle = '#1c2321'; g.textAlign = 'center'; g.font = '900 24px Arial,sans-serif'; g.fillText('SNOW', i * 100 + 48, 137, 80); g.font = '900 68px Arial,sans-serif'; g.fillText(String(n), i * 100 + 48, 184); });
  g.save(); g.beginPath(); g.rect(310, 120, 200, 60); g.clip(); g.fillStyle = WHITE; g.fillRect(310, 120, 200, 60); g.fillStyle = RED; for (let x = 250; x < 560; x += 44) { g.beginPath(); g.moveTo(x, 180); g.lineTo(x + 22, 180); g.lineTo(x + 82, 120); g.lineTo(x + 60, 120); g.fill(); } g.restore();
  g.fillStyle = '#26292a'; g.fillRect(310, 186, 200, 66); g.fillStyle = '#0c0d0e'; for (let y = 190; y < 250; y += 8) g.fillRect(314, y, 192, 4);
  art = new THREE.CanvasTexture(c); art.colorSpace = THREE.SRGBColorSpace; art.anisotropy = 4; return art;
}
let paint: THREE.MeshStandardMaterial | null = null;
export const truckPaint = () => paint ??= new THREE.MeshStandardMaterial({ map: picture(), vertexColors: true, roughness: 0.42, metalness: 0.05, side: THREE.DoubleSide, envMapIntensity: 0.7 });

/** A tube along z, or along x. */
const tube = (s: Soup, r: number, a: number, b: number, x: number, y: number, col: string, n = 14, r2 = r) => s.add(new THREE.CylinderGeometry(r2, r, b - a, n), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, y, (a + b) / 2), col);

/** Everything that does not turn. `far` leaves out what nobody sees from across the airfield. */
export function body(number: 0 | 1 | 2, far: boolean) {
  const s = new Soup(PLAIN), q = (a: P3, b: P3, c: P3, d: P3, col: string, u: Cell = PLAIN) => s.quad(a, b, c, d, col, u);
  // Frame and mudguards.
  s.box(-5.1, 0.72, -0.62, 3.3, 1.12, 0.62, BLACK, 'Y'); for (const x of WHEELS.x) for (const k of [-1, 1]) { const z0 = k > 0 ? 0.92 : -1.52, z1 = k > 0 ? 1.52 : -0.92; s.box(x - 0.86, 1.36, z0, x + 0.86, 1.46, z1, BLACK); s.box(x - 0.94, 0.95, z0, x - 0.86, 1.46, z1, BLACK); s.box(x + 0.86, 1.02, z0, x + 0.94, 1.46, z1, BLACK); }
  if (far) for (const x of WHEELS.x) for (const k of [-1, 1]) wheel(s, x, k, 12);
  // Engine box: two engines, side covers with grilles, a rounded top edge.
  const e0 = -5.15, e1 = 0.72, y0 = 1.12, y1 = 2.42, z = 1.42, in_ = 0.2; for (const k of [-1, 1]) {
    const side = (x0: number, x1: number, a: number, b: number, col: string, u?: Cell, o = 0) => k > 0 ? q([x0, a, z + o], [x1, a, z + o], [x1, b, z + o], [x0, b, z + o], col, u) : q([x1, a, -z - o], [x0, a, -z - o], [x0, b, -z - o], [x1, b, -z - o], col, u);
    side(e0, e1, y0, y1 - in_, LIME); side(-3.6, -0.75, 1.66, 2.1, WHITE, NAME, 0.012); side(e0 + 0.15, -3.75, 1.3, 2.12, WHITE, GRILLE, 0.012); side(-0.6, 0.55, 1.3, 2.12, WHITE, GRILLE, 0.012); side(-3.6, -0.75, 1.24, 1.46, WHITE, HATCH, 0.012);
    if (!far) { for (const x of [-3.68, -2.18, -0.68]) side(x - 0.012, x + 0.012, y0, y1 - in_, BLACK, undefined, 0.014); for (const x of [-2.9, -1.4]) side(x - 0.12, x + 0.12, 1.52, 1.58, BLACK, undefined, 0.016); s.box(e0 + 0.3, 0.62, k > 0 ? 1.12 : -1.44, 0.4, 1.1, k > 0 ? 1.44 : -1.12, GREY); }
    q([e0, y1 - in_, k * z], [e1, y1 - in_, k * z], [e1, y1, k * (z - in_)], [e0, y1, k * (z - in_)], DEEP);
  }
  q([e0, y1, z - in_], [e1, y1, z - in_], [e1, y1, -z + in_], [e0, y1, -z + in_], LIME); for (const [x, u, c] of [[e0, GRILLE, WHITE], [e1, PLAIN, DEEP]] as const) q([x, y0, -z], [x, y0, z], [x, y1 - 0.1, z - 0.1], [x, y1 - 0.1, -z + 0.1], c, u); q([e0 - 0.015, 1.14, -z], [e0 - 0.015, 1.14, z], [e0 - 0.015, 1.5, z], [e0 - 0.015, 1.5, -z], WHITE, HATCH);
  for (const k of [-1, 1]) { s.box(e0 - 0.04, 1.6, k * 1.25 - 0.09, e0, 1.8, k * 1.25 + 0.09, RED); s.add(new THREE.CylinderGeometry(0.085, 0.085, 0.85, 8), new THREE.Matrix4().makeTranslation(-0.2, y1 + 0.42, k * 0.8), STEEL); }
  // Cab: glass nearly to the floor, leaning out over the head at the top so that snow slides off.
  const c0 = 0.98, foot = 2.92, brow = 3.22, b0 = 1.28, sill = 1.92, top = 3.32, w = 1.3, post = 0.09; const xf = (y: number) => foot + (brow - foot) * (y - b0) / (top - b0);
  for (const k of [-1, 1]) { const wall = (x0: number, x1: number, a: number, b: number, u0: number, u1: number, col: string, d: number, u?: Cell) => k > 0 ? q([x0, a, w + d], [x1, a, w + d], [u1, b, w + d], [u0, b, w + d], col, u) : q([x1, a, -w - d], [x0, a, -w - d], [u0, b, -w - d], [u1, b, -w - d], col, u); wall(c0, xf(b0), b0, top, c0, xf(top), LIME, 0); wall(c0 + 0.16, 2.02, sill, top - 0.13, c0 + 0.16, 2.02, GLASS, 0.012); wall(2.14, xf(sill) - post, sill - 0.35, top - 0.13, 2.14, xf(top - 0.13) - post, GLASS, 0.012); wall(1.2, 1.72, 1.34, 1.86, 1.2, 1.72, WHITE, 0.014, NUMBER[number]); }
  q([c0, b0, -w], [c0, b0, w], [c0, top, w], [c0, top, -w], LIME); if (!far) q([c0 - 0.012, sill, -w + 0.15], [c0 - 0.012, sill, w - 0.15], [c0 - 0.012, top - 0.2, w - 0.15], [c0 - 0.012, top - 0.2, -w + 0.15], GLASS);
  q([xf(b0), b0, w], [xf(b0), b0, -w], [xf(top), top, -w], [xf(top), top, w], LIME); for (const [a, b] of [[-w + 0.1, -0.05], [0.05, w - 0.1]]) q([xf(sill - 0.25) + 0.015, sill - 0.25, b], [xf(sill - 0.25) + 0.015, sill - 0.25, a], [xf(top - 0.12) + 0.015, top - 0.12, a], [xf(top - 0.12) + 0.015, top - 0.12, b], GLASS);
  s.box(c0 - 0.08, top, -w - 0.06, brow + 0.14, top + 0.1, w + 0.06, WHITE); s.box(c0, b0 - 0.2, -w, foot, b0, w, BLACK, 'Y'); s.box(2.05, top + 0.1, -1.12, 2.35, top + 0.16, 1.12, BLACK);
  for (const [x, y, d] of BEACONS) s.box(x - 0.1, y - 0.16, d - 0.14, x + 0.1, y + 0.02, d + 0.14, '#ff9a1f'); for (const [x, y, d] of LAMPS) s.box(x + 0.02, y - 0.08, d - 0.1, x + 0.2, y + 0.08, d + 0.1, WHITE);
  if (!far) { for (const k of [-1, 1]) { s.box(2.95, 2.2, k * 1.72 - 0.13, 3.0, 2.75, k * 1.72 + 0.13, BLACK); s.box(2.955, 2.72, Math.min(k * 1.3, k * 1.72), 2.995, 2.76, Math.max(k * 1.3, k * 1.72), BLACK); s.box(1.25, 0.5, k > 0 ? 1.28 : -1.4, 1.75, 0.56, k > 0 ? 1.4 : -1.28, STEEL); s.box(1.05, 1.9, k * 1.36 - 0.02, 1.09, 2.7, k * 1.36 + 0.02, STEEL); } }
  head(s, far); return s.geometry();
}
function wheel(s: Soup, x: number, k: number, n: number) { const z = k * WHEELS.z, w = WHEELS.w / 2; tube(s, WHEELS.r, z - w, z + w, x, WHEELS.r, '#1b1c1d', n); tube(s, WHEELS.r * 0.56, z + (k > 0 ? w - 0.05 : -w - 0.012), z + (k > 0 ? w + 0.012 : -w + 0.05), x, WHEELS.r, WHITE, n); tube(s, 0.13, z + (k > 0 ? w : -w - 0.07), z + (k > 0 ? w + 0.07 : -w), x, WHEELS.r, RED, 8); }
/** The housing round the cutters: open to the front, side plates with cutting edges, and the round fan case behind. */
function head(s: Soup, far: boolean) {
  const { half: h, x, y, r } = HEAD, back = x - 0.8, front = x + 0.5, topY = 2.02, n = far ? 5 : 9; const arc = Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 - (i / n) * Math.PI * 1.06; return [x + Math.cos(a) * (r + 0.09), y + Math.sin(a) * (r + 0.09)] as const; });
  for (let i = 0; i < n; i++) { const [ax, ay] = arc[i], [bx, by] = arc[i + 1]; s.quad([ax, ay, h], [ax, ay, -h], [bx, by, -h], [bx, by, h], '#5d2a1f'); s.quad([ax - 0.02, ay, -h], [ax - 0.02, ay, h], [bx - 0.02, by + 0.02, h], [bx - 0.02, by + 0.02, -h], LIME); }
  for (const k of [-1, 1]) { s.box(back - 0.1, 0.06, k * h - 0.03, front, topY, k * h + 0.03, LIME); s.box(front - 0.02, 0.04, k * h - 0.045, front + 0.09, topY + 0.06, k * h + 0.045, STEEL); s.box(back + 0.1, 0.02, k * h - 0.09, front - 0.1, 0.1, k * h + 0.09, BLACK); s.quad([back, 1.1, k * (h + 0.045)], [front - 0.04, 1.1, k * (h + 0.045)], [front - 0.04, 1.4, k * (h + 0.045)], [back, 1.4, k * (h + 0.045)], WHITE, HATCH); }
  s.box(back + 0.2, topY - 0.12, -h, front - 0.12, topY - 0.02, h, LIME); s.box(front - 0.14, topY - 0.09, -h, front - 0.06, topY - 0.01, h, RED); s.box(x - 0.55, 0.03, -h, x + 0.2, 0.07, h, STEEL);
  s.add(new THREE.CylinderGeometry(1.0, 1.0, 0.7, far ? 12 : 20), new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(CHUTE.x + 0.06, 1.12, -0.1), DEEP); for (const k of [-1, 1]) s.box(2.6, 0.5, k * 0.5 - 0.1, back, 0.72, k * 0.5 + 0.1, BLACK);
  s.add(new THREE.CylinderGeometry(0.34, 0.4, 0.3, 12), new THREE.Matrix4().makeTranslation(CHUTE.x, CHUTE.y, CHUTE.z), BLACK); if (!far) for (const k of [-1, 1]) s.add(new THREE.CylinderGeometry(0.018, 0.018, 1.2, 6), new THREE.Matrix4().makeTranslation(front - 0.05, topY + 0.6, k * h), '#ff7a1a');
}
/** The cutters: ribbons wound from both ends towards the fan in the middle. Turns about z; origin on the shaft. */
export function cutters(far: boolean) {
  const s = new Soup(PLAIN), { half, r } = HEAD, n = far ? 9 : 22, starts = 3; tube(s, 0.13, -half + 0.03, half - 0.03, 0, 0, BLACK, 8);
  for (const k of [-1, 1]) for (let j = 0; j < starts; j++) { const p = (i: number, d: number): P3 => { const a = j / starts * 2 * Math.PI + k * i / n * Math.PI * 1.35; return [Math.cos(a) * d, Math.sin(a) * d, k * (0.1 + (half - 0.16) * i / n)]; }; for (let i = 0; i < n; i++) { const tooth = !far && i % 2 ? 0.07 : 0; s.quad(p(i, r * 0.6), p(i + 1, r * 0.6), p(i + 1, r - tooth), p(i, r), RED); if (i % (far ? 4 : 5) === 2) { const a = p(i, 0.1), b = p(i, r * 0.62), t = 0.035; s.quad([a[0], a[1], a[2] - t], [a[0], a[1], a[2] + t], [b[0], b[1], b[2] + t], [b[0], b[1], b[2] - t], GREY); } } }
  return s.geometry();
}
/** The chute, pointing along +x and leaning up. Turns about y at its foot. */
export function chute() {
  const s = new Soup(PLAIN), P: [number, number, number][] = [[-0.02, 0, 0.3], [-0.06, 0.6, 0.27], [-0.02, 1.15, 0.25], [0.18, CHUTE.tall - 0.12, 0.25], [0.62, CHUTE.tall + 0.12, 0.26]]; const ring = (i: number): P3[] => { const [x, y, w] = P[i], n = P[Math.min(i + 1, P.length - 1)], m = P[Math.max(i - 1, 0)], dx = n[0] - m[0], dy = n[1] - m[1], l = Math.hypot(dx, dy), ux = dy / l * w * 0.8, uy = -dx / l * w * 0.8; return [[x - ux, y - uy, -w], [x - ux, y - uy, w], [x + ux, y + uy, w], [x + ux, y + uy, -w]]; };
  for (let i = 0; i < P.length - 1; i++) { const a = ring(i), b = ring(i + 1); for (let j = 0; j < 4; j++) { if (j === 2 && i === P.length - 2) continue; s.quad(a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j], i === P.length - 2 ? RED : j % 2 ? DEEP : LIME); } } return s.geometry();
}
/** Where snow leaves the chute, for a truck at the origin with the chute turned by `turn` (left is positive). */
export const muzzle = (turn: number): P3 => [CHUTE.x + Math.cos(turn) * 0.62, CHUTE.y + CHUTE.tall + 0.1, CHUTE.z - Math.sin(turn) * 0.62];
export function rollers() { const s = new Soup(PLAIN); wheel(s, 0, 1, 20); return s.geometry().translate(0, -WHEELS.r, -WHEELS.z); }
