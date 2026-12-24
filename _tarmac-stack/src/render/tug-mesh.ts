import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Tug, TugSpec, TugStyle } from '../engine/index.ts';
import { Dash } from './dash.ts';
import { DriverMesh } from './driver.ts';
import { std } from './aircraft-mesh.ts';

/**
 * The tug: an open, slab-sided tractor with a flat nose and tail, sprayed in a coarse truck-bed liner, or in the white one's case just painted.
 * Everything is sized from the spec, and joined into one mesh per material so it costs few draw calls.
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A corner of an outline. A third value of 1 keeps it sharp, where another piece carries on from it. */
type P = [x: number, y: number, sharp?: number];
/** Radius of the softened edges of the bodywork. */
const SOFT = 0.018;
/** Metres of bodywork covered by one repeat of the liner texture. */
const TILE = 0.4;
/** What a surface is made of, for code that restyles materials. The liner is 'keep': it is finished as it is. */
const tag = <T extends THREE.Material>(m: T, finish: 'keep' | 'metal' | 'rubber' | 'glass' | 'plain' | 'paint') => { m.userData.finish = finish; return m; };
const YELLOW = tag(std('#f2c012', 0.45, 0.1), 'paint'), BLACK = tag(std('#131416', 0.32, 0.2), 'paint'), TYRE = tag(std('#1b1b1c', 0.92), 'rubber'), STEEL = tag(std('#c9cdd0', 0.3, 0.7), 'metal'), dark = tag(std('#2a2d30', 0.6, 0.3), 'plain');

/** Sprayed liner: rounded grains with pits between them, as a normal map and a matching tint. Tiles in both directions. */
const COLOURS: Record<TugStyle, string> = { burgundy: '#4e0f1e', green: '#1c2a19', white: '#f6f7f6' };
let coats: Record<TugStyle, THREE.MeshStandardMaterial> | null = null;
function liner(style: TugStyle = 'burgundy') {
  if (coats) return coats[style];
  const n = 512, h = new Float32Array(n * n); let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 15000; i++) {
    const cx = r() * n, cy = r() * n, q = 2.6 + r() * r() * 5.5, up = 0.45 + r() * 0.55;
    for (let y = Math.floor(cy - q); y <= cy + q; y++) for (let x = Math.floor(cx - q); x <= cx + q; x++) { const d = ((x - cx) ** 2 + (y - cy) ** 2) / (q * q); if (d >= 1) continue; const k = ((y + n) % n) * n + (x + n) % n; h[k] = Math.max(h[k], up * Math.sqrt(1 - d) * q / 6); }
  }
  const paint = (f: (i: number, x: number, y: number) => [number, number, number]) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, d = g.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; d.data.set([...f(i, x, y), 255], i * 4); } g.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };
  const at = (x: number, y: number) => h[((y + n) % n) * n + (x + n) % n];
  const normalMap = paint((_, x, y) => { const a = (at(x - 1, y) - at(x + 1, y)) * 1.25, b = (at(x, y + 1) - at(x, y - 1)) * 1.25, l = Math.hypot(a, b, 1); return [127.5 + 127.5 * a / l, 127.5 + 127.5 * b / l, 127.5 + 127.5 / l]; });
  const map = paint(i => { const v = 196 + Math.min(1, h[i]) * 59; return [v, v, v]; }); map.colorSpace = THREE.SRGBColorSpace;
  const coat = (color: string) => tag(new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, map, normalMap }), 'keep');
  coats = { burgundy: coat(COLOURS.burgundy), green: coat(COLOURS.green), /* Plain smooth paint, no liner. */ white: tag(new THREE.MeshStandardMaterial({ color: COLOURS.white, roughness: 0.34, metalness: 0 }), 'keep') }; return coats[style];
}
/** Lay the liner on flat from whichever side each face looks, so the grain is the same size everywhere. */
function wrap(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), uv = new Float32Array(p.count * 2), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0);
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); const x = Math.abs(b.x), y = Math.abs(b.y), z = Math.abs(b.z);
    for (let k = i; k < i + 3; k++) { const X = p.getX(k), Y = p.getY(k), Z = p.getZ(k), [u, v] = y >= x && y >= z ? [X, Z] : x >= z ? [Z, Y] : [X, Y]; uv[k * 2] = u / TILE; uv[k * 2 + 1] = v / TILE; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
/** An outline with its corners rounded off. */
function outline(pts: P[], r: number) {
  const s = new THREE.Shape(), n = pts.length, v = pts.map(p => new THREE.Vector2(p[0], p[1]));
  v.forEach((p, i) => {
    const a = v[(i + n - 1) % n].clone().sub(p), b = v[(i + 1) % n].clone().sub(p), q = pts[i][2] ? 0 : Math.min(r, a.length() * 0.45, b.length() * 0.45), from = p.clone().addScaledVector(a.normalize(), q), to = p.clone().addScaledVector(b.normalize(), q);
    if (i) s.lineTo(from.x, from.y); else s.moveTo(from.x, from.y); if (q) s.quadraticCurveTo(p.x, p.y, to.x, to.y);
  });
  s.closePath(); return s;
}
/** Collects shapes by material and joins them at the end. */
class Kit {
  private lots = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(m: THREE.Material, g: THREE.BufferGeometry) { const q = g.index ? g.toNonIndexed() : g; if (q !== g) g.dispose(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); (this.lots.get(m) ?? this.lots.set(m, []).get(m)!).push(q); }
  box(m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) { this.add(m, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); }
  private thick(s: THREE.Shape, depth: number, soft: number) { const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * soft, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 3, curveSegments: 4 }), q = toCreasedNormals(g, 0.6); if (q !== g) g.dispose(); return q; }
  /** A side profile (x, y) given thickness from z0 to z1, with softened edges. */
  slab(m: THREE.Material, pts: P[], z0: number, z1: number, soft = SOFT) { this.add(m, this.thick(outline(pts, soft * 1.4), z1 - z0, soft).translate(0, 0, z0 + soft)); }
  /** A front view (z, y), with holes, given thickness from x0 to x1. */
  face(m: THREE.Material, s: THREE.Shape, x0: number, x1: number, soft = SOFT) { this.add(m, this.thick(s, x1 - x0, soft).applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0))).translate(x1 - soft, 0, 0)); }
  rod(m: THREE.Material, r: number, a: THREE.Vector3, b: THREE.Vector3, seg = 14, r2 = r) { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); const c = a.clone().addScaledVector(d, 0.5); this.add(m, g.translate(c.x, c.y, c.z)); }
  build(root: THREE.Object3D, coat?: THREE.Material) { for (const [m, l] of this.lots) { const g = mergeGeometries(l)!; l.forEach(q => q.dispose()); if (m === coat) wrap(g); const q = new THREE.Mesh(g, m); q.receiveShadow = !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial; /* Small fittings are left out of the shadow pass. */ q.castShadow = m === coat || m === BLACK || m === TYRE; root.add(q); } }
}
/** The hitch pin: steel shank, yellow collar and a ring to pull it by. The shank is centred on the rings when it is home. */
export function hitchPin(radius: number) {
  const g = new THREE.Group(), k = new Kit(); k.rod(STEEL, radius, V(0, -0.09, 0), V(0, 0.07, 0), 40); k.rod(YELLOW, radius * 1.12, V(0, 0.07, 0), V(0, 0.09, 0), 40); k.rod(YELLOW, 0.011, V(0, 0.09, 0), V(0, 0.16, 0), 12);
  k.add(YELLOW, new THREE.TorusGeometry(0.05, 0.007, 10, 36).rotateY(Math.PI / 2).translate(0, 0.21, 0)); k.build(g); return g;
}
/** Road wheel lying across z: rounded tyre with tread blocks, black steel rim and hub. `out` is the side the hub faces. */
function roadWheel(r: number, w: number, out: number) {
  const g = new THREE.Group(), k = new Kit(), h = w / 2, rim = r * 0.6, turn = (pts: [number, number][], seg: number) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg).rotateX(out * Math.PI / 2);
  k.add(TYRE, turn([[rim, -h * 0.8], [rim * 1.12, -h * 0.96], [r * 0.86, -h], [r * 0.955, -h * 0.84], [r * 0.975, -h * 0.6], [r * 0.975, h * 0.6], [r * 0.955, h * 0.84], [r * 0.86, h], [rim * 1.12, h * 0.96], [rim, h * 0.8]], 40));
  const n = 30; for (let i = 0; i < n; i++) for (const [z, d, o] of [[-0.62, 0.42, 0], [0, 0.5, 0.5], [0.62, 0.42, 0]]) { const a = (i + o) / n * Math.PI * 2; k.add(TYRE, new THREE.BoxGeometry(r * 0.05, r * 2 * Math.PI / n * 0.72, d * w * 0.9).translate(r * 0.975, 0, z * h).rotateZ(a)); }
  k.add(BLACK, turn([[rim * 1.02, h * 0.82], [rim * 0.93, h * 0.86], [rim * 0.88, h * 0.35], [rim * 0.62, h * 0.2], [rim * 0.5, h * 0.5], [rim * 0.28, h * 0.52], [rim * 0.25, h * 0.85], [0.001, h * 0.88]], 32)); k.add(BLACK, new THREE.CylinderGeometry(rim, rim, w * 0.7, 24).rotateX(Math.PI / 2).translate(0, 0, -out * h * 0.2));
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = Math.cos(a) * rim * 0.4, y = Math.sin(a) * rim * 0.4; k.rod(STEEL, r * 0.03, V(x, y, out * h * 0.45), V(x, y, out * h * 0.62), 6); }
  k.build(g); return g;
}
/** Where things go on a tug of this size, in its own frame: x ahead, y up, z right. */
export function tugLayout(s: TugSpec) {
  const deck = s.height * 0.77, wb = s.wheelbase / 2, r = s.wheelR, tyre = r * 0.62, gap = r + 0.045, back = -(wb - gap - 0.015), front = Math.min(-back, back + 1.3), a = s.maxSteer * Math.PI / 180;
  /** Half width of the hull that clears a front tyre at full lock. */ const hull = s.track / 2 - r * Math.sin(a) - tyre / 2 * Math.cos(a) - 0.02;
  return { deck, tyre, gap, back, front, hull, slot: Math.min(0.2, s.width * 0.13), arch: r * 2 + 0.05, seat: V(back + 0.31, deck - 0.22, -(s.width / 2 - 0.47)), /** Eye of a driver leaning out over the front ring, clear of the nose. */ lean: V(s.length / 2 - 0.05, deck + 1.02, 0) };
}

/** End of the exhaust, below the right side ahead of the back wheel. */
export const tailpipe = (s: TugSpec) => { const o = tugLayout(s); return V(o.back + 0.12, 0.17, s.width / 2 - 0.02); };

export class TugMesh {
  root = new THREE.Group(); private wheels: { m: THREE.Group; front: number; r: number }[] = []; private pins = new Map<number, THREE.Object3D>(); private roll = 0; /** The engine is shaking itself: 0 to 1. */ shake = 0;
  readonly dash = new Dash(); readonly driver: DriverMesh; readonly seat: THREE.Vector3; readonly lean: THREE.Vector3;
  constructor(readonly t: Tug) {
    const s = t.spec, k = new Kit(), body = liner(s.style), o = tugLayout(s), { deck, gap, back, front, hull, slot, arch } = o, X = s.length / 2, Z = s.width / 2, wb = s.wheelbase / 2, low = 0.25, lip = Math.min(0.32, s.hitchHeight - 0.12), skin = 0.08, floor = o.seat.y - 0.3;
    const shoulder = gap * 0.36, face = X - skin;
    // Wheel arch, cut straight through a side: upright, a slanted shoulder, a flat top.
    const cut = (x: number, foot0: number, foot1: number): P[] => [[x - gap, foot0], [x - gap, arch - shoulder], [x - gap + shoulder * 0.8, arch], [x + gap - shoulder * 0.8, arch], [x + gap, arch - shoulder], [x + gap, foot1]];
    // Sides. The left one stops for the driver; the right one runs the whole length as one slab.
    k.slab(body, [[front, low], ...cut(wb, low, lip + 0.06), [face, lip + 0.06, 1], [face, deck, 1], [front, deck]], -Z, -slot);
    k.slab(body, [[-face, lip + 0.06, 1], ...cut(-wb, lip + 0.06, low), ...cut(wb, low, lip + 0.06), [face, lip + 0.06, 1], [face, deck, 1], [-face, deck, 1]], slot, Z);
    k.slab(body, [[-face, lip + 0.06, 1], ...cut(-wb, lip + 0.06, low), [back, low], [back, deck], [-face, deck, 1]], -Z, slot);
    // Hull between the wheels, floor, and the hood beside and ahead of the driver.
    for (const [x0, x1, y] of [[front, wb, low], [wb, face, lip + 0.02], [-wb, back, low], [-face, -wb, lip + 0.02]]) k.box(body, x0, x1, y, arch + 0.01, -hull, hull); k.slab(body, [[back, low], [front, low], [front, floor], [back, floor]], -Z + 0.01, slot);
    const hood = o.seat.z + 0.45, rear = X - Math.max(0.55, s.length * 0.17), foot = s.hitchHeight + 0.11; if (slot - hood > 0.08) k.slab(body, [[back, floor], [front, floor], [front, deck], [back, deck]], hood, slot);
    k.slab(body, [[front, lip], [X, lip], [X, foot], [rear, deck], [front, deck]], -slot, slot);
    // Tread plate, and the shelf the gear lever stands on.
    for (let x = back + 0.36; x < front - 0.03; x += 0.065) for (let z = -Z + 0.05, i = 0; z < o.seat.z + 0.24; z += 0.065, i++) k.add(body, new THREE.BoxGeometry(0.03, 0.004, 0.008).rotateY((i + Math.round(x / 0.065)) % 2 ? 0.8 : -0.8).translate(x, floor + 0.002, z));
    // Louvres down the slope between the front halves.
    const run = Math.hypot(X - rear, deck - foot), tilt = Math.atan2(deck - foot, X - rear), slats = Math.round(run / 0.085), nx = Math.sin(tilt), ny = Math.cos(tilt); k.add(dark, new THREE.BoxGeometry(run * 0.96, 0.012, slot * 1.86).rotateZ(-tilt).translate((X + rear) / 2 + nx * 0.004, (deck + foot) / 2 + ny * 0.004, 0));
    for (let i = 0; i < slats; i++) { const u = (i + 0.5) / slats; k.add(body, new THREE.BoxGeometry(0.075, 0.009, slot * 1.96).rotateZ(-tilt + 0.5).translate(rear + (X - rear) * u + nx * 0.026, deck + (foot - deck) * u + ny * 0.026, 0)); }
    // Flat ends. Square lamps sit back in the front ones; the outer lower corners are rounded.
    const lamp = tag(new THREE.MeshBasicMaterial({ color: '#fff3d2' }), 'glass'), red = tag(new THREE.MeshBasicMaterial({ color: '#b3141a' }), 'glass'), lw = Math.min(0.2, s.width * 0.125), lh = lw * 0.86, lz = slot + (Z - slot) * 0.5, ly = deck - 0.06 - lh / 2, q = 0.1;
    const panel = (side: number, x0: number, x1: number, hole: boolean) => { const S = (z: number) => side * z, f = outline([[S(slot), lip], ...[0, 0.25, 0.5, 0.75, 1].map((u): P => [S(Z - q + q * Math.sin(u * Math.PI / 2)), lip + q - q * Math.cos(u * Math.PI / 2), 1]), [S(Z), deck], [S(slot), deck]], SOFT * 1.4); if (hole) { const c = new THREE.Path(); c.moveTo(S(lz - lw / 2), ly - lh / 2); c.lineTo(S(lz - lw / 2), ly + lh / 2); c.lineTo(S(lz + lw / 2), ly + lh / 2); c.lineTo(S(lz + lw / 2), ly - lh / 2); c.closePath(); f.holes.push(c); } k.face(body, f, x0, x1); };
    for (const z of [-1, 1]) {
      panel(z, face - 2 * SOFT, X, true); panel(z, -X, -face + 2 * SOFT, false); k.box(dark, face, face + 0.012, ly - lh / 2 - 0.01, ly + lh / 2 + 0.01, z * lz - lw / 2 - 0.01, z * lz + lw / 2 + 0.01);
      k.box(BLACK, face + 0.01, face + 0.04, ly - lh * 0.4, ly + lh * 0.32, z * lz - lw * 0.36, z * lz + lw * 0.36); k.box(lamp, face + 0.04, face + 0.046, ly - lh * 0.33, ly + lh * 0.25, z * lz - lw * 0.29, z * lz + lw * 0.29); k.box(red, -X - 0.012, -X + 0.01, deck - 0.17, deck - 0.09, z * (Z - 0.16) - 0.06, z * (Z - 0.16) + 0.06);
      const axle = z > 0 ? hull + 0.03 : s.track / 2; k.rod(dark, 0.045, V(z * wb, s.wheelR, -axle), V(z * wb, s.wheelR, axle), 10);
    }
    k.slab(body, [[-X, lip], [-face + 0.04, lip], [-face + 0.04, deck, 1], [-X, deck]], -slot, slot);
    // Air filter lying between the front halves, with its rain cap and the hose back under the hood.
    const fy = deck + 0.02, fz = slot * 0.28, fr = slot * 0.5, fx = X - 0.15; k.rod(BLACK, fr, V(fx, fy - 0.03, fz), V(fx - 0.27, fy + 0.01, fz), 28); for (const d of [0.012, 0.2]) k.rod(BLACK, fr * 1.07, V(fx - d, fy - 0.03 + d * 0.15, fz), V(fx - d - 0.022, fy - 0.027 + d * 0.15, fz), 28); k.rod(dark, fr * 0.6, V(fx + 0.012, fy - 0.032, fz), V(fx - 0.01, fy - 0.03, fz), 24);
    k.rod(BLACK, 0.035, V(fx - 0.13, fy, fz), V(fx - 0.13, fy + fr + 0.045, fz), 18); k.rod(BLACK, 0.075, V(fx - 0.13, fy + fr + 0.04, fz), V(fx - 0.13, fy + fr + 0.065, fz), 28); k.rod(BLACK, 0.075, V(fx - 0.13, fy + fr + 0.065, fz), V(fx - 0.13, fy + fr + 0.09, fz), 28, 0.03);
    k.add(BLACK, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(fx - 0.26, fy + 0.01, fz), V(fx - 0.36, fy + 0.03, fz * 0.6), V(rear - 0.08, deck + 0.035, -fz * 0.4), V(rear - 0.2, deck - 0.04, -fz)]), 20, 0.034, 12)); k.rod(STEEL, 0.037, V(fx - 0.3, fy + 0.018, fz * 0.85), V(fx - 0.315, fy + 0.021, fz * 0.8), 16);
    // Rubber chocks across the right side, hood catches, and a grab strip.
    const cz = slot + (Z - slot) / 2, cl = Math.min(0.46, (Z - slot) * 0.8); for (const x of [wb + 0.05, -wb - 0.05]) { k.slab(TYRE, [[x - 0.075, deck], [x + 0.075, deck], [x + 0.045, deck + 0.075], [x + 0.012, deck + 0.09], [x - 0.012, deck + 0.09], [x - 0.045, deck + 0.075]], cz - cl / 2, cz + cl / 2, 0.006); for (let i = -2; i <= 2; i++) k.box(TYRE, x - 0.02, x + 0.02, deck + 0.085, deck + 0.1, cz + i * cl * 0.19 - cl * 0.06, cz + i * cl * 0.19 + cl * 0.06); }
    for (const x of [back + 0.15, front - 0.12]) k.box(STEEL, x - 0.035, x + 0.035, deck, deck + 0.012, slot + 0.05, slot + 0.075);
    // Hitches. The ring is where the physics has it. The spring-loaded pin waits behind it, so the holes stay in plain sight.
    const h = s.hitchHeight, rr = s.ringBore / 2 + 0.015;
    for (const e of [1, -1]) {
      const B = (x0: number, x1: number, y0: number, y1: number, w: number) => k.box(YELLOW, Math.min(e * x0, e * x1), Math.max(e * x0, e * x1), y0, y1, -w, w); k.add(YELLOW, new THREE.TorusGeometry(rr, 0.015, 12, 48).rotateX(Math.PI / 2).translate(e * (X + 0.12), h, 0));
      B(X - 0.01, X + 0.012, h - 0.09, h + 0.27, 0.075); B(X, X + 0.12 - rr, h - 0.015, h + 0.015, 0.035); for (const y of [h + 0.07, h + 0.2]) B(X, X + 0.055, y, y + 0.018, 0.045); for (const z of [-0.055, 0.055]) for (const y of [h - 0.06, h + 0.24]) k.rod(dark, 0.009, V(e * (X + 0.01), y, z), V(e * (X + 0.02), y, z), 6);
      const coil: THREE.Vector3[] = []; for (let i = 0; i <= 72; i++) { const a = i / 12 * Math.PI * 2; coil.push(V(e * (X + 0.029) + Math.cos(a) * 0.0285, h + 0.092 + i / 72 * 0.104, Math.sin(a) * 0.0285)); } k.add(dark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 90, 0.0028, 5));
      const pin = hitchPin(s.pintle / 2); pin.position.set(e * (X + 0.029), h + 0.15, 0); pin.userData.moves = true; this.pins.set(e, pin); this.root.add(pin);
    }
    { const p = tailpipe(s); k.rod(dark, 0.055, V(p.x + 0.55, p.y + 0.09, p.z - 0.1), V(p.x + 0.16, p.y + 0.09, p.z - 0.1), 16); k.add(STEEL, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(p.x + 0.2, p.y + 0.09, p.z - 0.1), V(p.x + 0.06, p.y + 0.09, p.z - 0.08), V(p.x, p.y + 0.06, p.z - 0.03), p]), 16, 0.026, 12)); }
    k.build(this.root, body);
    this.seat = o.seat; this.lean = o.lean; this.driver = new DriverMesh(); this.driver.root.position.copy(this.seat); this.root.add(this.driver.root);
    // Instruments on the edge of the hood ahead of the wheel, and the tailpipe turned down under the right side.
    this.dash.root.position.set(front - 0.035, deck + 0.035, o.seat.z); this.dash.root.rotation.z = 0.72; this.dash.root.traverse(q => { const m = (q as THREE.Mesh).material as THREE.Material | undefined; if (m) tag(m, 'keep'); }); this.root.add(this.dash.root);
    for (const [i, w] of t.wheels.entries()) { const g = new THREE.Group(); g.userData.moves = true; const q = roadWheel(s.wheelR, o.tyre, Math.sign(w.at.z)); q.userData.moves = true; g.add(q); g.position.set(w.at.x, s.wheelR, w.at.z); this.root.add(g); this.wheels.push({ m: g, front: i, r: s.wheelR }); }
  }
  /** The pin of one end is in the rings, or on its way there. 0 puts both back. */
  pinOut(end: number) { for (const [e, p] of this.pins) p.visible = e !== end; }
  place() { const b = this.t.body; this.root.position.set(b.pos.x, b.pos.y, b.pos.z); this.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); this.root.updateMatrixWorld(); }
  update(dt: number, time: number) {
    this.place(); if (this.shake) { this.root.rotateX(Math.sin(time * 61) * 0.007 * this.shake); this.root.rotateZ(Math.sin(time * 47) * 0.004 * this.shake); } this.roll -= this.t.forwardSpeed * dt;
    for (const w of this.wheels) { w.m.rotation.y = this.t.wheels[w.front].steer; w.m.children[0].rotation.z = this.roll / w.r; } const c = this.driver.scene; c.steer = this.t.steerAngle; c.drive = this.t.throttle; c.brake = this.t.brake; c.speed = this.t.forwardSpeed; this.driver.update(dt);
  }
}
