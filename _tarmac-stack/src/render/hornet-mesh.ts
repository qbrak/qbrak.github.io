import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noseX, rad, type AircraftSpec } from '../engine/index.ts';
import { cyl, dark, metal, rubber, std, wheel } from './aircraft-mesh.ts';

/**
 * Two-seat F/A-18 in plain Navy greys. It has too little in common with the tube-and-wing aircraft to share their skin:
 * a flat-sided body, engines inside it, long wing roots, two leaning fins and tanks under the wings.
 * Outline measured off a three-view drawing (getoutlines.com) and scaled to the published length, span and tail span.
 * Tanks, gear legs, cockpit and markings are estimates. `d` is metres aft of the nose tip, `y` height above the ground.
 */
const UPPER = '#78828b', LOWER = '#99a2a8', FAINT = '#59626a';
type Finish = 'paint' | 'glass' | 'metal' | 'rubber' | 'plain';
const tag = <T extends THREE.Material>(m: T, finish: Finish) => { m.userData.finish = finish; return m; };
const smooth = (t: number) => t * t * (3 - 2 * t), mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Values between stations: rows start with the station's own position. */
function at(rows: number[][], d: number) {
  let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < d) i++;
  const a = rows[i], b = rows[i + 1], t = Math.min(1, Math.max(0, (d - a[0]) / (b[0] - a[0]))), m = (j: number, k: number) => { const p = rows[Math.max(0, j - 1)], q = rows[Math.min(rows.length - 1, j + 1)]; return (q[k] - p[k]) / (q[0] - p[0]); };
  return a.map((_, k) => { const h = b[0] - a[0], t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m(i, k) + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * h * m(i + 1, k); });
}
/** Body: aft, bottom, top, half width. */
const BODY = [[0, 1.98, 2.0, 0.012], [0.25, 1.87, 2.13, 0.14], [0.9, 1.73, 2.35, 0.31], [1.8, 1.62, 2.6, 0.43], [2.8, 1.58, 2.77, 0.49], [3.6, 1.56, 2.88, 0.52], [4.6, 1.55, 2.97, 0.55], [6, 1.53, 3.09, 0.58], [7.4, 1.5, 3.21, 0.61], [8.4, 1.48, 3.18, 0.68], [9.9, 1.4, 3.0, 0.8], [11.8, 1.36, 2.82, 0.85], [13.5, 1.34, 2.6, 0.84], [14.7, 1.38, 2.42, 0.78], [15.5, 1.55, 2.28, 0.6], [15.95, 1.68, 2.16, 0.4]];
/** Engine trunk, from the intake back to the nozzle: aft, bottom, top, centre line out, half width. */
const TRUNK = [[8.45, 1.44, 2.16, 0.99, 0.29], [9.2, 1.33, 2.24, 0.93, 0.39], [10.2, 1.26, 2.32, 0.82, 0.46], [12, 1.22, 2.36, 0.67, 0.5], [14, 1.22, 2.33, 0.56, 0.5], [15.2, 1.41, 2.3, 0.48, 0.43], [15.9, 1.51, 2.25, 0.46, 0.37]];
/** Canopy: aft, top, half width. The sill runs under it in a straight line. */
const CANOPY = [[3.62, 2.9, 0.03], [3.95, 3.09, 0.27], [4.5, 3.36, 0.38], [5.4, 3.58, 0.42], [6.2, 3.62, 0.42], [7, 3.5, 0.38], [7.6, 3.34, 0.27], [7.95, 3.24, 0.08]];
const sill = (d: number) => 2.87 + (d - 3.6) * 0.08, BOW = 4.55, HINGE = { d: 7.75, y: 3.2 };
/** Leading edge of the wing root extension: distance out, then aft of the nose. */
const ROOT = [[0.44, 3.35], [0.6, 3.62], [0.8, 4.1], [1, 4.8], [1.16, 5.9], [1.28, 7.2], [1.36, 8.75]];

function geometry(pos: number[], idx: number[], uv?: number[], col?: number[]) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Skins a grid of points given row by row. `flip` turns the faces over, for the mirrored side. */
function skin(rows: THREE.Vector3[][], flip: boolean, uv?: (p: THREE.Vector3) => [number, number]) {
  const n = rows[0].length, pos: number[] = [], idx: number[] = [], t: number[] = [];
  for (const r of rows) for (const p of r) { pos.push(p.x, p.y, p.z); if (uv) t.push(...uv(p)); }
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, e = c + 1; idx.push(...(flip ? [a, c, b, b, c, e] : [a, b, c, b, e, c])); }
  return geometry(pos, idx, uv && t);
}

/** Paint for both sides of the body, seen from the side: right in the lower half of the picture, left in the upper. */
let skinMap: THREE.CanvasTexture | null = null;
const Y0 = 1.1, Y1 = 3.4;
function bodyPaint(length: number) {
  if (skinMap) return skinMap;
  const W = 2048, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!, k = W / length, h = H / 2, X = (d: number) => d * k, Y = (y: number) => h - (y - Y0) / (Y1 - Y0) * h;
  const one = document.createElement('canvas'); one.width = W; one.height = h; const q = one.getContext('2d')!, fade = q.createLinearGradient(0, Y(2.55), 0, Y(2.05));
  fade.addColorStop(0, UPPER); fade.addColorStop(1, LOWER); q.fillStyle = fade; q.fillRect(0, 0, W, h);
  // The radar cover on the nose is a shade warmer, and the skin round the engines is stained.
  q.fillStyle = 'rgba(150,150,143,.55)'; q.fillRect(0, 0, X(1.75), h); const hot = q.createLinearGradient(X(14.4), 0, X(16), 0); hot.addColorStop(0, 'rgba(70,66,62,0)'); hot.addColorStop(1, 'rgba(70,66,62,.5)'); q.fillStyle = hot; q.fillRect(X(14.4), 0, W, h);
  let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 240; i++) { q.fillStyle = `rgba(${rnd() < 0.5 ? '235,240,243' : '60,68,75'},${0.02 + rnd() * 0.04})`; q.fillRect(rnd() * W, rnd() * h, 30 + rnd() * 160, 10 + rnd() * 60); }
  q.strokeStyle = 'rgba(48,55,61,.42)'; q.lineWidth = 1.3; const line = (...p: [number, number][]) => { q.beginPath(); p.forEach(([d, y], i) => (i ? q.lineTo(X(d), Y(y)) : q.moveTo(X(d), Y(y)))); q.stroke(); };
  for (const d of [1.75, 2.6, 3.55, 5.1, 6.6, 7.7, 9.4, 10.6, 11.9, 13.1, 14.2, 15.2]) line([d, Y0], [d, Y1]);
  line([1.75, 2.1], [8.4, 2.2]); line([3.55, 2.62], [8.4, 2.75]); line([8.5, 1.75], [15.2, 1.75]); line([9.4, 2.2], [15.2, 2.1]);
  for (const [d, y, w, t] of [[2, 1.95, 0.45, 0.4], [2.75, 1.72, 0.65, 0.3], [4.1, 1.75, 0.8, 0.3], [5.6, 1.8, 0.8, 0.34], [9.7, 1.4, 0.7, 0.28], [10.9, 1.4, 0.8, 0.28], [12.2, 1.4, 0.7, 0.28], [13.4, 1.82, 0.6, 0.22]]) q.strokeRect(X(d), Y(y + t), w * k, t / (Y1 - Y0) * h);
  // Low-visibility markings: the plain national star and the service name. No numbers and no unit.
  for (const left of [0, 1]) {
    g.save(); g.translate(0, left ? 0 : h); g.drawImage(one, 0, 0);
    const mark = (d: number, y: number, draw: (ky: number) => void) => { const ky = h / (Y1 - Y0); g.save(); g.translate(X(d), Y(y)); g.scale(left ? k : -k, ky); g.fillStyle = FAINT; draw(1); g.restore(); };
    mark(4.2, 2.12, () => { const R = 0.21; g.fillRect(-R * 2, -R * 0.25, R * 4, R * 0.5); g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.fillStyle = '#939ca3'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.382 : R; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill(); });
    mark(12.5, 1.62, () => { g.scale(0.01, 0.01); g.font = '700 38px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N A V Y', 0, 0); });
    g.restore();
  }
  skinMap = new THREE.CanvasTexture(c); skinMap.colorSpace = THREE.SRGBColorSpace; skinMap.anisotropy = 8; return skinMap;
}

/** Joins the meshes under `g` that share a material, leaving the moving parts in `keep` alone: about 180 small parts become some 20. */
function join(g: THREE.Object3D, keep: THREE.Object3D[]) {
  g.updateMatrixWorld(true); const home = g.matrixWorld.clone().invert(), sets = new Map<string, { m: THREE.Material; cast: boolean; geo: THREE.BufferGeometry[] }>(), gone: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => { if (keep.includes(o)) return; if (o instanceof THREE.Mesh) { const m = o.material as THREE.MeshStandardMaterial, k = m.uuid + o.castShadow, q = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(home.clone().multiply(o.matrixWorld)); if (!m.map) q.deleteAttribute('uv'); let e = sets.get(k); if (!e) sets.set(k, e = { m, cast: o.castShadow, geo: [] }); e.geo.push(q); gone.push(o); } o.children.forEach(walk); };
  walk(g); for (const o of gone) o.removeFromParent(); for (const { m, cast, geo } of sets.values()) { const q = new THREE.Mesh(mergeGeometries(geo), m); q.castShadow = cast; q.receiveShadow = true; g.add(q); }
}

export interface Hornet { body: THREE.Group; nose: THREE.Group; wheels: { m: THREE.Object3D; r: number }[]; chocks: THREE.Object3D[]; /** Hinged at the back. Turn it about z to open. */ canopy: THREE.Group }
/** Radians the canopy swings up. */
export const CANOPY_OPEN = 0.62;

export function buildHornet(s: AircraftSpec): Hornet {
  const nx = noseX(s), P = (d: number, y: number, z: number) => new THREE.Vector3(nx - d, y, z), body = new THREE.Group(), nose = new THREE.Group(), canopy = new THREE.Group(), wheels: Hornet['wheels'] = [], chocks: THREE.Object3D[] = [];
  const upper = tag(std(UPPER, 0.55, 0.05), 'paint'), lower = tag(std(LOWER, 0.55, 0.05), 'paint'), hull = tag(std('#ffffff', 0.55, 0.05, { map: bodyPaint(s.length) }), 'paint'), flat = tag(std('#ffffff', 0.55, 0.05, { vertexColors: true }), 'paint'), white = tag(std('#e9ebea', 0.45), 'paint'), black = tag(std('#16181a', 0.8), 'plain'), seam = tag(std('#5c656c', 0.7), 'plain'), hot = tag(std('#55504c', 0.42, 0.75), 'metal');
  const glass = tag(std('#b99b5e', 0.06, 0.1, { transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }), 'glass');
  for (const [m, f] of [[metal, 'metal'], [dark, 'plain'], [rubber, 'rubber']] as const) m.userData.finish ??= f;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = body) => { const q = new THREE.Mesh(geo, m); q.castShadow = m !== glass; q.receiveShadow = true; to.add(q); return q; };
  const uv = (side: number) => (p: THREE.Vector3): [number, number] => [(nx - p.x) / s.length, (Math.min(0.995, Math.max(0.005, (p.y - Y0) / (Y1 - Y0))) + (side < 0 ? 1 : 0)) / 2];
  /** Half an outline, bottom to top, squarer as `e` grows. */
  const half = (d: number, y0: number, y1: number, w: number, e: number, side: number, n = 22) => Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + i / n * Math.PI, c = Math.cos(a), q = Math.sin(a); return P(d, (y0 + y1) / 2 + Math.sign(q) * Math.abs(q) ** (2 / e) * (y1 - y0) / 2, i === 0 || i === n ? 0 : side * c ** (2 / e) * w); });

  // The body, in two halves so that each side has its own paint. A slot is left open for the cockpit.
  const PIT = [3.98, 7.42], cuts = [...Array.from({ length: 64 }, (_, i) => BODY.at(-1)![0] * (i / 63) ** 1.25), PIT[0] - 0.002, PIT[0], PIT[1], PIT[1] + 0.002].sort((a, b) => a - b);
  for (const side of [-1, 1]) {
    const g = skin(cuts.map(d => { const [, y0, y1, w] = at(BODY, d), row = half(d, y0, y1, w, 2 + 0.7 * Math.min(1, d / 5), side); if (d >= PIT[0] && d <= PIT[1]) for (const p of row) if (p.y > 2.4 && Math.abs(p.z) < 0.36) p.y = 2.4; return row; }), side < 0, uv(side));
    // Where the halves meet, both have to shade alike.
    const n = g.attributes.normal, m = 23; for (let j = 0; j < cuts.length; j++) for (const i of [0, m - 1]) { const v = new THREE.Vector3(n.getX(j * m + i), n.getY(j * m + i), 0).normalize(); n.setXYZ(j * m + i, v.x, v.y, 0); }
    add(g, hull);
  }
    { const last = BODY.at(-1)!, r = [...half(last[0], last[1], last[2], last[3], 2.7, 1), ...half(last[0], last[1], last[2], last[3], 2.7, -1).reverse()], c = P(last[0], (last[1] + last[2]) / 2, 0), pos = [c.x, c.y, c.z, ...r.flatMap(p => [p.x, p.y, p.z])], idx: number[] = []; for (let i = 1; i < r.length; i++) idx.push(0, i, i + 1); add(geometry(pos, idx), tag(std('#4b4f52', 0.7, 0, { side: THREE.DoubleSide }), 'plain')); }

  // Cockpit: a dark tub, two panels and two ejection seats.
  const box = (w: number, h: number, t: number, d: number, y: number, z: number, m: THREE.Material, to: THREE.Object3D = body, lean = 0) => { const q = add(new THREE.BoxGeometry(w, h, t), m, to); q.position.copy(P(d, y, z)); q.rotation.z = lean; return q; };
  { const [a, b] = PIT, mid = (a + b) / 2; box(b - a, 0.03, 0.8, mid, 2.43, 0, black); for (const z of [-0.375, 0.375]) box(b - a, 0.52, 0.03, mid, 2.68, z, black); box(0.03, 0.5, 0.72, a + 0.02, 2.65, 0, black); box(0.03, 0.72, 0.72, b - 0.02, 2.78, 0, black); }
  for (const [d, y] of [[5.1, 2.62], [6.75, 2.72]]) {
    box(0.42, 0.14, 0.44, d - 0.2, y, 0, tag(std('#4d5340', 0.9), 'plain')); box(0.13, 0.62, 0.42, d + 0.08, y + 0.3, 0, tag(std('#3c4138', 0.9), 'plain'), body, 0.2); box(0.18, 0.2, 0.3, d + 0.17, y + 0.64, 0, black, body, 0.2);
    for (const z of [-0.06, 0.06]) { const r = add(new THREE.TorusGeometry(0.05, 0.011, 6, 14), tag(std('#e8c22c', 0.6), 'plain')); r.position.copy(P(d + 0.1, y + 0.78, z)); }
    box(0.3, 0.26, 0.62, d - 0.92, y + 0.18, 0, black, body, -0.25); box(0.02, 0.17, 0.2, d - 0.76, y + 0.2, 0, tag(std('#24412f', 0.3), 'plain'), body, -0.25);
  }

  // Glass. The windscreen is fixed, the rest lifts from the back hinge.
  const arch = (d: number, grow = 0) => { const [, top, w] = at(CANOPY, d), y = sill(d); return Array.from({ length: 19 }, (_, i) => { const a = i / 18 * Math.PI; return P(d, y - 0.02 + (top - y + 0.02 + grow) * Math.sin(a) ** 0.85, Math.cos(a) * (w + grow)); }); };
  const span = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), hinge = P(HINGE.d, HINGE.y, 0);
  add(skin(span(3.62, BOW, 12).map(d => arch(d)), false), glass); const lid = new THREE.Group(); lid.position.copy(hinge).negate(); canopy.position.copy(hinge); canopy.add(lid); canopy.userData.moves = true; body.add(canopy);
  add(skin(span(BOW + 0.03, 7.55, 24).map(d => arch(d)), false), glass, lid);
  const two = tag(std(UPPER, 0.55, 0.05, { side: THREE.DoubleSide }), 'paint'), hoop = (a: number, b: number, to: THREE.Object3D) => add(skin(span(a, b, 3).map(d => arch(d, 0.012)), false), two, to);
  hoop(BOW - 0.05, BOW, body); hoop(BOW + 0.02, BOW + 0.09, lid); hoop(5.72, 5.8, lid); hoop(7.42, 7.95, lid);
  for (const z of [-1, 1]) { const rail = (a: number, b: number, to: THREE.Object3D) => { const c = new THREE.CatmullRomCurve3(span(a, b, 12).map(d => P(d, sill(d), z * at(CANOPY, d)[2]))); add(new THREE.TubeGeometry(c, 24, 0.028, 6), two, to); }; rail(3.7, BOW, body); rail(BOW + 0.03, 7.8, lid); }

  // Engine trunks with open intakes, then the nozzles.
  for (const side of [-1, 1]) {
    const ring = (d: number, k = 1) => { const [, y0, y1, c, w] = at(TRUNK, d), e = mix(3.6, 2, smooth(Math.min(1, Math.max(0, (d - 12) / 3.9)))), n = 32; return Array.from({ length: n + 1 }, (_, i) => { const a = -Math.PI / 2 + i / n * Math.PI * 2, p = Math.cos(a), q = Math.sin(a); return P(d, (y0 + y1) / 2 + Math.sign(q) * Math.abs(q) ** (2 / e) * (y1 - y0) / 2 * k, side * (c + Math.sign(p) * Math.abs(p) ** (2 / e) * w * k)); }); };
    add(skin(span(8.45, 15.9, 40).map(d => ring(d)), side < 0, uv(side)), hull); add(skin([ring(8.45), ring(8.43, 0.97), ring(8.45, 0.93)], side > 0, uv(side)), hull);
    add(skin(span(8.45, 9.9, 6).map(d => ring(d, 0.93)), side > 0), white); { const r = ring(9.85, 0.95), c = P(9.85, 1.8, side * 0.86), idx: number[] = []; for (let i = 1; i < r.length; i++) idx.push(0, i, i + 1); add(geometry([c.x, c.y, c.z, ...r.flatMap(p => [p.x, p.y, p.z])], idx), tag(std('#0b0c0d', 0.9, 0, { side: THREE.DoubleSide }), 'plain')); }
    { const q = box(1.1, 0.6, 0.03, 8.72, 1.8, side * 0.69, lower); q.name = 'splitter'; }
    const z = side * 0.46, y = 1.88, lathe = (pts: [number, number][], m: THREE.Material) => { const g = new THREE.LatheGeometry(pts.map(([d, r]) => new THREE.Vector2(r, d)), 32); g.rotateZ(Math.PI / 2); const q = add(g, m); q.position.set(nx, y, z); return q; };
    lathe([[15.82, 0.372], [15.95, 0.385], [16.05, 0.375]], seam); lathe([[16.05, 0.372], [16.35, 0.352], [16.78, 0.29], [16.78, 0.275], [16.35, 0.325], [15.95, 0.33]], hot); lathe([[15.96, 0.33], [15.97, 0.01]], tag(std('#0d0c0b', 0.95, 0, { side: THREE.DoubleSide }), 'plain'));
    for (let i = 0; i < 15; i++) { const a = i / 15 * Math.PI * 2, f = (r: number) => [Math.sin(a) * r, Math.cos(a) * r]; const [a0, b0] = f(0.37), [a1, b1] = f(0.292); body.add(cyl(0.009, P(16.08, y + a0, z + b0), P(16.76, y + a1, z + b1), seam)); }
  }

  /** A thin lifting surface from sections [leading edge d, trailing edge d, y, z], thickness as a share of the chord. */
  const slab = (sec: [number, number, number, number][], thick: number, n = 14, normal = new THREE.Vector3(0, 1, 0), tint: [string, string] = [UPPER, LOWER]) => {
    const pos: number[] = [], col: number[] = [], idx: number[] = [], m = n + 1; let up = false;
    for (const k of [1, -1]) { const c = new THREE.Color(k > 0 ? tint[0] : tint[1]), o = pos.length / 3; for (const [a, b, y, z] of sec) for (let i = 0; i <= n; i++) { const u = (1 - Math.cos(i / n * Math.PI)) / 2, t = thick * (b - a) * 1.6 * Math.sqrt(u) * (1 - u) * 0.85, p = P(a + (b - a) * u, y, z).addScaledVector(normal, k * t); pos.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); }
      up = (sec.at(-1)![3] - sec[0][3]) * normal.y - (sec.at(-1)![2] - sec[0][2]) * normal.z > 0; for (let j = 0; j < sec.length - 1; j++) for (let i = 0; i < n; i++) { const p = o + j * m + i, q = p + 1, r = p + m, w = r + 1; idx.push(...((k > 0) !== up ? [p, r, q, q, r, w] : [p, q, r, q, w, r])); } }
    for (const [j, f] of [[0, 1], [sec.length - 1, -1]]) { const a = j * m, b = sec.length * m + j * m; for (let i = 0; i < n; i++) idx.push(...((f > 0) !== up ? [a + i, a + i + 1, b + i, a + i + 1, b + i + 1, b + i] : [a + i, b + i, a + i + 1, a + i + 1, b + i, b + i + 1])); }
    return add(geometry(pos, idx, undefined, col), flat);
  };
  const groove = (a: THREE.Vector3, b: THREE.Vector3) => { const q = cyl(0.009, a, b, seam); q.castShadow = false; body.add(q); };
  const w = s.wing, tipZ = s.span / 2 - 0.07, drop = Math.tan(rad(w.dihedral)), le = (z: number) => nx - w.rootLeX + z * Math.tan(rad(w.sweep)), chord = (z: number) => mix(w.rootChord, w.tipChord, z / (s.span / 2)), wy = (z: number) => w.y + z * drop;
  for (const side of [-1, 1]) {
    // Long wing root, curving out from beside the windscreen. It sinks a little towards the wing.
    { const rows = ROOT.map(([z, d]) => span(0, 1, 26).map(t => { const e = d + (11.6 - d) * t; return { e, y: mix(2.6, w.y + 0.06, Math.min(1, Math.max(0, (e - 3.6) / 6))), z: side * z, h: 0.055 * Math.min(1, t * 9) }; })); for (const k of [1, -1]) add(skin(rows.map(r => r.map(p => P(p.e, p.y + k * p.h, p.z))), (side < 0) === (k > 0)), k > 0 ? upper : lower); const edge = new THREE.CatmullRomCurve3(rows.map(r => P(r[0].e, r[0].y, r[0].z))); add(new THREE.TubeGeometry(edge, 40, 0.012, 6), upper); }
    slab(span(0.9, tipZ, 6).map(z => [le(z), le(z) + chord(z), wy(z), side * z]), 0.05);
    // Flap, aileron and slat lines on top, a hair above the skin.
    { const on = (z: number, u: number) => P(le(z) + chord(z) * u, wy(z) + 0.05 * chord(z) * 1.6 * Math.sqrt(u) * (1 - u) * 0.85 + 0.002, side * z); groove(on(1.4, 0.74), on(tipZ, 0.74)); groove(on(1.5, 0.13), on(tipZ, 0.17)); groove(on(3.75, 0.74), on(3.75, 0.98)); groove(on(4.05, 0.1), on(4.05, 0.74)); }
    // Launch rail on the wingtip, empty.
    { const y = wy(tipZ), q = box(2.5, 0.1, 0.09, 11.35, y, side * tipZ, lower); q.name = 'rail'; const c = add(new THREE.ConeGeometry(0.055, 0.35, 10), lower); c.rotation.z = -Math.PI / 2; c.position.copy(P(9.93, y, side * tipZ)); const lamp = add(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: side < 0 ? '#ff3b30' : '#2ee86b' })); lamp.position.copy(P(10.5, y + 0.07, side * tipZ)); }
    const t = s.stab, sh = t.span / 2, ty = (z: number) => t.y + z * Math.tan(rad(t.dihedral ?? 0)), tl = (z: number) => t.rootAt! + z * Math.tan(rad(t.sweep)), tt = (z: number) => tl(z) + mix(t.rootChord, t.tipChord, z / sh);
    slab([[tl(0.88), tt(0.88), ty(0.88), side * 0.88], ...span(1.2, sh - 0.25, 3).map(z => [tl(z), tt(z), ty(z), side * z] as [number, number, number, number]), [tl(sh) + 0.12, tt(sh) - 0.12, ty(sh), side * sh]], 0.035);
    // Leaning fin with its rudder.
    const f = s.fin, pair = f.pair!, lean = rad(pair.cant), H = s.height - pair.base, n = new THREE.Vector3(0, -side * Math.sin(lean), Math.cos(lean)), fin = (u: number): [number, number, number, number] => { const a = mix(pair.rootAt, f.tipAt!, u), y = pair.base + H * u; return [a, a + mix(f.rootChord, f.tipChord, u), y, side * (pair.z + H * u * Math.tan(lean))]; };
    slab([fin(-0.06), ...span(0.15, 0.95, 4).map(fin), [fin(1)[0] + 0.12, fin(1)[1] - 0.03, fin(1)[2], fin(1)[3]]], 0.04, 14, n, [UPPER, UPPER]);
    for (const k of [1, -1]) { const on = (u: number, c: number) => { const [a, b, y, z] = fin(u); return P(a + (b - a) * c, y, z).addScaledVector(n, k * (0.04 * (b - a) * 1.36 * Math.sqrt(c) * (1 - c) + 0.002)); }; groove(on(0.06, 0.76), on(0.68, 0.7)); groove(on(0.68, 0.7), on(0.68, 0.98)); groove(on(0.86, 0.04), on(0.86, 0.98)); }
  }

  // Fuel tanks on their pylons.
  for (const p of s.pods ?? []) {
    const L = p.length / 2, pts = span(-1, 1, 28).map(u => new THREE.Vector2(Math.max(0.004, p.r * (1 - Math.abs(u) ** (u < 0 ? 3.2 : 2.6)) ** 0.62), u * L)), g = new THREE.LatheGeometry(pts, 28); g.rotateZ(-Math.PI / 2);
    for (const side of p.z ? [-1, 1] : [1]) {
      const c = new THREE.Vector3(p.x, p.y, side * p.z), q = add(g, lower); q.position.copy(c); const roof = p.z ? wy(p.z) : at(BODY, nx - p.x)[1] + 0.05, h = Math.max(0.05, roof - p.y - p.r * 0.85);
      const y = add(new THREE.BoxGeometry(p.length * 0.42, h, 0.09), lower); y.position.set(c.x - 0.1, p.y + p.r * 0.85 + h / 2, c.z);
      for (const o of [-0.32, 0.3]) { const b = add(new THREE.TorusGeometry(p.r * (o > 0 ? 0.985 : 0.98), 0.006, 5, 36), seam); b.rotation.y = Math.PI / 2; b.position.set(c.x + o * p.length * 0.6, c.y, c.z); }
    }
  }
  // Tail hook, striped, tucked up between the engines.
  { const a = P(13.3, 1.27, 0), b = P(16.1, 1.36, 0); for (let i = 0; i < 8; i++) body.add(cyl(0.035, a.clone().lerp(b, i / 8), a.clone().lerp(b, (i + 1) / 8), i % 2 ? black : white)); box(0.16, 0.12, 0.09, 16.15, 1.33, 0, metal); }
  // Aerials, air data probes and the nose lamp.
  box(0.24, 0.17, 0.025, 9.1, 3.17, 0, upper); box(0.2, 0.15, 0.02, 3, 1.52, 0, lower); for (const side of [-1, 1]) body.add(cyl(0.012, P(2.5, 1.68, side * 0.4), P(2.2, 1.62, side * 0.5), metal));

  // Main gear: a leg out from the body to a knee, a trailing arm back to the wheel, a shock strut between.
  const G = s.gear;
  for (const side of [-1, 1]) {
    const z = side * s.track / 2, hip = P(10.5, 1.42, side * 0.75), knee = P(10.62, 0.72, z * 0.9), axle = new THREE.Vector3(0, G.mainR, z * 0.9); body.add(cyl(0.085, hip, knee, white), cyl(0.07, knee, axle, white), cyl(0.045, axle.clone().lerp(knee, 0.25), P(11.3, 1.4, side * 0.85), metal), cyl(0.05, axle, new THREE.Vector3(0, G.mainR, z), metal), cyl(0.03, P(10.62, 0.95, side * 1.2), P(9.9, 1.4, side * 0.7), white));
    const q = wheel(G.mainR, 0.28); q.position.set(0, G.mainR, z); body.add(q); wheels.push({ m: q, r: G.mainR });
    const door = box(1.15, 0.62, 0.025, 10.6, 1.12, side * 1.16, lower); door.rotation.x = side * 0.28; const well = box(1.3, 0.02, 0.5, 10.75, 1.235, side * 0.72, black); well.castShadow = false;
    for (const k of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(G.mainR * 0.42, G.mainR * 0.42, 0.5, 3), std('#f2c21a', 0.8)); c.rotation.set(Math.PI / 2, 0, 0); c.rotation.order = 'YXZ'; c.position.set(k * G.mainR * 1.12, G.mainR * 0.2, z); c.castShadow = true; chocks.push(c); }
  }
  // Nose gear, built round its own axle since it steers. The launch bar is folded up in front, clear of the towbar.
  { const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), r = G.noseR; nose.add(cyl(0.075, v(0.02, 0.62, 0), v(0.1, 1.62, 0), white), cyl(0.05, v(0, r, 0), v(0.02, 0.66, 0), metal), cyl(0.035, v(0, r, -0.23), v(0, r, 0.23), metal), cyl(0.03, v(0.09, 0.68, -0.07), v(0.34, 1.1, -0.05), white), cyl(0.03, v(0.09, 0.68, 0.07), v(0.34, 1.1, 0.05), white), cyl(0.025, v(-0.05, 0.5, 0), v(-0.17, 0.72, 0), metal), cyl(0.025, v(-0.17, 0.72, 0), v(0, 0.95, 0), metal));
    for (const o of [-1, 1]) { const q = wheel(r, 0.16); q.position.set(0, r, o * 0.17); nose.add(q); wheels.push({ m: q, r }); } const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.07, 16), tag(std('#f4f2e6', 0.15, 0, { emissive: '#99917a', emissiveIntensity: 0.4 }), 'glass')); lamp.rotation.z = -Math.PI / 2; lamp.position.set(0.13, 1.18, 0); nose.add(lamp); }
  for (const side of [-1, 1]) { const q = box(0.8, 0.28, 0.02, 6.05, 1.45, side * 0.3, lower); q.rotation.x = side * 0.15; } box(1.5, 0.02, 0.5, 5.6, 1.532, 0, black).castShadow = false; body.add(cyl(0.04, P(5.45, 1.05, 0), P(6.5, 1.55, 0), white));
  join(body, [canopy, ...wheels.map(w => w.m)]); join(nose, wheels.map(w => w.m)); join(lid, []);
  return { body, nose, wheels, chocks, canopy };
}
