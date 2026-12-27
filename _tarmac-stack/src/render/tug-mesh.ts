import * as THREE from 'three';
import { PRESS } from './contact.ts';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { REACH, RIM, v3, type Tug, type TugSpec, type TugStyle } from '../engine/index.ts';
import { Dash } from './dash.ts';
import { tugFittings } from './fittings.ts';
import { LENS } from './headlights.ts';
import { DriverMesh } from './driver.ts';
import { std } from './aircraft-mesh.ts';

/**
 * The tug: an open, slab-sided tractor with a flat nose and tail, sprayed in a coarse truck-bed liner, or in the white one's case just painted.
 * Everything is sized from the spec, and joined into one mesh per material so it costs few draw calls.
 */
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A corner of an outline. A third value of 1 keeps it sharp, where another piece carries on from it. */
type P = [x: number, y: number, sharp?: number];
/** Radius of the softened edges of the bodywork. */
const SOFT = 0.018;
/** Where two pieces of the same colour overlap, one lies this much lower. At exactly the same height a graphics chip picks a winner afresh in every tile of the screen and every frame, and the hood flickers in squares. */
const STEP = 0.002;
/** Metres of bodywork covered by one repeat of the liner texture. */
const TILE = 0.4;
/** What a surface is made of, for code that restyles materials. The liner is 'keep': it is finished as it is. */
export const tag = <T extends THREE.Material>(m: T, finish: 'keep' | 'metal' | 'rubber' | 'glass' | 'plain' | 'paint' | 'worn') => { m.userData.finish = finish; return m; };
export const YELLOW = tag(std('#ecb80f', 0.45, 0.1), 'worn'), BLACK = tag(std('#131416', 0.32, 0.2), 'paint'), TYRE = tag(std('#1b1b1c', 0.92), 'rubber'), STEEL = tag(std('#c9cdd0', 0.3, 0.7), 'metal'), dark = tag(std('#2a2d30', 0.6, 0.3), 'plain');
/** Fittings: amber side lamps, worn paint on the small towbars, the extinguisher and its label. */
const AMBER = tag(std('#d9690c', 0.3), 'keep'), WORN = tag(std('#b99a4a', 0.6, 0.15), 'worn'), RED = tag(std('#b3161b', 0.35), 'paint'), LABEL = tag(std('#dcdcd6', 0.6), 'plain'), WOOD = tag(std('#b8842c', 0.8), 'plain'), CONCRETE = tag(std('#7d7a72', 0.96), 'plain');

/** Sprayed liner: rounded grains with pits between them, as a normal map and a matching tint. Tiles in both directions. */
const COLOURS: Record<TugStyle, string> = { burgundy: '#4e0f1e', green: '#1c2a19', /* Clean paint gives back about four fifths of the light. With more, full sun leaves nothing but a glare. */ white: '#e3e5e2' };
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
  const coat = (color: string) => tag(new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, map, normalMap, normalScale: new THREE.Vector2(0.6, 0.6) }), 'keep');
  coats = { burgundy: coat(COLOURS.burgundy), green: coat(COLOURS.green), /* Plain smooth paint, no liner. */ white: tag(new THREE.MeshStandardMaterial({ color: COLOURS.white, roughness: 0.34, metalness: 0 }), 'keep') }; return coats[style];
}
/** A flat piece from corner to corner, with its picture repeated every `pitch` metres. */
function sheet(x0: number, x1: number, y0: number, y1: number, pitch: number) { const g = new THREE.PlaneGeometry(x1 - x0, y1 - y0), u = g.attributes.uv; g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0); for (let i = 0; i < u.count; i++) u.setXY(i, g.attributes.position.getX(i) / pitch, g.attributes.position.getY(i) / pitch); return g; }
const grates = new Map<TugStyle, THREE.MeshStandardMaterial>();
/**
 * The mesh over the engine's air intake, as a picture. Real strips are thinner than a pixel from the driver's camera, so they came and went as the tug moved,
 * worst in white on black. A picture melts into an even grey instead.
 */
function grate(style: TugStyle = 'burgundy') {
  const had = grates.get(style); if (had) return had; const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!; g.fillStyle = '#17191b'; g.fillRect(0, 0, n, n);
  for (const [w, q, o] of [[24, 'rgba(0,0,0,.45)', 4], [20, COLOURS[style], 0]] as const) { g.strokeStyle = q; g.lineWidth = w; for (const e of [1, -1]) for (const d of [-n, 0, n]) { g.beginPath(); g.moveTo(d - 20, (e > 0 ? -20 : n + 20) + o); g.lineTo(d + n + 20, (e > 0 ? n + 20 : -20) + o); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = tag(new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, metalness: 0 }), 'keep'); grates.set(style, m); return m;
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
export class Kit {
  private lots = new Map<THREE.Material, THREE.BufferGeometry[]>();
  add(m: THREE.Material, g: THREE.BufferGeometry) { const q = g.index ? g.toNonIndexed() : g; if (q !== g) g.dispose(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); (this.lots.get(m) ?? this.lots.set(m, []).get(m)!).push(q); }
  box(m: THREE.Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) { this.add(m, new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)); }
  private thick(s: THREE.Shape, depth: number, soft: number) { const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * soft, bevelEnabled: true, bevelThickness: soft, bevelSize: soft, bevelOffset: -soft, bevelSegments: 3, curveSegments: 4 }), q = toCreasedNormals(g, 0.6); if (q !== g) g.dispose(); return q; }
  /** A side profile (x, y) given thickness from z0 to z1, with softened edges. */
  slab(m: THREE.Material, pts: P[], z0: number, z1: number, soft = SOFT) { this.add(m, this.thick(outline(pts, soft * 1.4), z1 - z0, soft).translate(0, 0, z0 + soft)); }
  /** A front view (z, y), with holes, given thickness from x0 to x1. */
  face(m: THREE.Material, s: THREE.Shape, x0: number, x1: number, soft = SOFT) { this.add(m, this.thick(s, x1 - x0, soft).applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0))).translate(x1 - soft, 0, 0)); }
  rod(m: THREE.Material, r: number, a: THREE.Vector3, b: THREE.Vector3, seg = 14, r2 = r) { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), seg); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); const c = a.clone().addScaledVector(d, 0.5); this.add(m, g.translate(c.x, c.y, c.z)); }
  /** Everything from another kit, moved into place. */
  take(q: Kit, at: THREE.Matrix4) { for (const [m, l] of q.lots) for (const g of l) this.add(m, g.applyMatrix4(at)); }
  build(root: THREE.Object3D, coat?: THREE.Material) { for (const [m, l] of this.lots) { const g = mergeGeometries(l)!; l.forEach(q => q.dispose()); if (m === coat) wrap(g); const q = new THREE.Mesh(g, m); q.receiveShadow = !(m as THREE.MeshBasicMaterial).isMeshBasicMaterial; /* Small fittings are left out of the shadow pass. */ q.castShadow = m === coat || m === BLACK || m === TYRE; root.add(q); } }
}
/** The hitch pin: steel shank, yellow collar and a ring to pull it by. The shank is centred on the rings when it is home. */
export function hitchPin(radius: number) {
  const g = new THREE.Group(), k = new Kit(); k.rod(STEEL, radius, V(0, -0.09, 0), V(0, 0.07, 0), 40); k.rod(YELLOW, radius * 1.12, V(0, 0.07, 0), V(0, 0.09, 0), 40); k.rod(YELLOW, 0.011, V(0, 0.09, 0), V(0, 0.16, 0), 12);
  k.add(YELLOW, new THREE.TorusGeometry(0.05, 0.007, 10, 36).rotateY(Math.PI / 2).translate(0, 0.21, 0)); k.build(g); return g;
}
/** A steel eye lying flat, `inner` and `outer` across its radius and `half` as thick as it is high. A worn eye has a bigger hole, not a bigger outside. */
export const eyeShape = (inner: number, outer: number, half: number) => { const w = (outer - inner) / 2; return new THREE.TorusGeometry((inner + outer) / 2, w, 16, 64).scale(1, 1, half / w).rotateX(Math.PI / 2); };
/** Road wheel lying across z: rounded tyre with tread blocks, black steel rim and hub. `out` is the side the hub faces. */
export function roadWheel(r: number, w: number, out: number, face: THREE.Material = BLACK, /** Rows of tread blocks: a plainer tyre has two, for what is seen from further off. */ rows: 2 | 3 = 3) {
  const g = new THREE.Group(), k = new Kit(), h = w / 2, rim = r * 0.6, turn = (pts: [number, number][], seg: number) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), seg).rotateX(out * Math.PI / 2);
  k.add(TYRE, turn([[rim, -h * 0.8], [rim * 1.12, -h * 0.96], [r * 0.86, -h], [r * 0.955, -h * 0.84], [r * 0.975, -h * 0.6], [r * 0.975, h * 0.6], [r * 0.955, h * 0.84], [r * 0.86, h], [rim * 1.12, h * 0.96], [rim, h * 0.8]], rows > 2 ? 40 : 30));
  const n = rows > 2 ? 30 : 18; for (let i = 0; i < n; i++) for (const [z, d, o] of rows > 2 ? [[-0.62, 0.42, 0], [0, 0.5, 0.5], [0.62, 0.42, 0]] : [[-0.45, 0.8, 0], [0.45, 0.8, 0.5]]) { const a = (i + o) / n * Math.PI * 2; k.add(TYRE, new THREE.BoxGeometry(r * 0.05, r * 2 * Math.PI / n * 0.72, d * w * 0.9).translate(r * 0.975, 0, z * h).rotateZ(a)); }
  k.add(face, turn([[rim * 1.02, h * 0.82], [rim * 0.93, h * 0.86], [rim * 0.88, h * 0.35], [rim * 0.62, h * 0.2], [rim * 0.5, h * 0.5], [rim * 0.28, h * 0.52], [rim * 0.25, h * 0.85], [0.001, h * 0.88]], 32)); k.add(face, new THREE.CylinderGeometry(rim, rim, w * 0.7, 24).rotateX(Math.PI / 2).translate(0, 0, -out * h * 0.2));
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

/** Front lamps, in the tug's own frame: a square white one and an upright amber one beside it, set back in the outer top corner of each front half. `z` is for the right side, the left one is its mirror image. */
export function headlamps(s: TugSpec) {
  const { deck, slot } = tugLayout(s), w = s.width / 2 - slot, size = Math.min(0.19, w * 0.27), tall = Math.min(0.29, w * 0.42), lid = 0.022;
  return { /** Face of the glass. */ x: s.length / 2 - 0.028, y: deck - lid - tall / 2, z: slot + w * 0.62, amber: slot + w * 0.865, size, /** Inner edge of the opening, its height, and the plate over it. */ from: slot + w * 0.41, tall, lid, /** Centre of the tail lamps, just inside the back end. */ backY: deck - 0.05 - size / 2, backZ: s.width / 2 - 0.045 - size / 2 };
}

/** Longer than this it is one of the tugs for airliners, m. */ const BIG = 4;
/** A stripe cut off at the two ends of its board. */
function clipBoard(p: [number, number][], from: number, to: number) { for (const [k, at] of [[1, from], [-1, to]]) { const out: [number, number][] = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length], A = k * (a[0] - at), B = k * (b[0] - at); if (A >= 0) out.push(a); if (A * B < 0) { const u = A / (A - B); out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); } }); p = out; } return p; }

/** What the scene needs from any vehicle the player drives. */
export type Rig = Pick<TugMesh, 'root' | 'dash' | 'driver' | 'seat' | 'lean' | 'shake' | 't' | 'pinOut' | 'wear' | 'place' | 'update' | 'hood' | 'hubs'> & { readonly wheels: { m: THREE.Object3D; r: number }[] };
export class TugMesh {
  root = new THREE.Group(); readonly wheels: { m: THREE.Group; front: number; r: number }[] = []; private pins = new Map<number, THREE.Object3D>(); private roll = [0, 0]; /** The engine is shaking itself: 0 to 1. */ shake = 0;
  readonly dash = new Dash(); readonly driver: DriverMesh; readonly seat: THREE.Vector3; /** Near edge of the hood, ahead of the seat. */ readonly hood: number; readonly lean: THREE.Vector3;
  constructor(readonly t: Tug) {
    const s = t.spec, white = s.style === 'white', k = new Kit(), body = liner(s.style), o = tugLayout(s), { deck, gap, back, front, hull, slot, arch } = o, X = s.length / 2, Z = s.width / 2, wb = s.wheelbase / 2, low = 0.25, lip = Math.min(0.32, s.hitchHeight - 0.12), skin = 0.08, floor = o.seat.y - 0.3;
    const shoulder = gap * 0.36, face = X - skin;
    // Wheel arch, cut straight through a side: upright, a slanted shoulder, a flat top.
    const cut = (x: number, foot0: number, foot1: number): P[] => [[x - gap, foot0], [x - gap, arch - shoulder], [x - gap + shoulder * 0.8, arch], [x + gap - shoulder * 0.8, arch], [x + gap, arch - shoulder], [x + gap, foot1]];
    // Sides. The left one stops for the driver; the right one runs the whole length as one slab.
    k.slab(body, [[front, low], ...cut(wb, low, lip + 0.06), [face, lip + 0.06, 1], [face, deck, 1], [front, deck]], -Z, -slot);
    k.slab(body, [[-face, lip + 0.06, 1], ...cut(-wb, lip + 0.06, low), ...cut(wb, low, lip + 0.06), [face, lip + 0.06, 1], [face, deck, 1], [-face, deck, 1]], slot, Z);
    k.slab(body, [[-face, lip + 0.06, 1], ...cut(-wb, lip + 0.06, low), [back, low], [back, deck], [-face, deck, 1]], -Z, slot);
    // Hull between the wheels, floor, and the hood beside and ahead of the driver.
    for (const [x0, x1, y] of [[front + STEP, wb, low], [wb, face, lip + 0.02], [-wb, back - STEP, low], [-face, -wb, lip + 0.02]]) k.box(body, x0, x1, y, arch + 0.01, -hull, hull); k.slab(body, [[back, low], [front, low], [front, floor], [back, floor]], -Z + 0.01, slot);
    const hood = o.seat.z + 0.45, rear = X - Math.max(0.55, s.length * 0.17), foot = s.hitchHeight + 0.11; if (slot - hood > 0.08) k.slab(body, [[back, floor], [front, floor], [front, deck], [back, deck]], hood, slot);
    // Between the front halves: an upright wall well back on the white one, a slope with louvres on the others.
    k.slab(body, white ? [[front, lip], [X, lip], [X, foot], [X - 0.42, foot], [X - 0.42, deck], [front, deck]] : [[front, lip], [X, lip], [X, foot], [rear, deck], [front, deck]], -slot, slot);
    // Tread plate, and the shelf the gear lever stands on.
    for (let x = back + 0.36; x < front - 0.03; x += 0.065) for (let z = -Z + 0.05, i = 0; z < o.seat.z + 0.24; z += 0.065, i++) k.add(body, new THREE.BoxGeometry(0.03, 0.004, 0.008).rotateY((i + Math.round(x / 0.065)) % 2 ? 0.8 : -0.8).translate(x, floor + 0.002, z));
    // Louvres down the slope between the front halves.
    const run = Math.hypot(X - rear, deck - foot), tilt = Math.atan2(deck - foot, X - rear), slats = Math.round(run / 0.085), nx = Math.sin(tilt), ny = Math.cos(tilt); if (!white) k.add(dark, new THREE.BoxGeometry(run * 0.96, 0.012, slot * 1.86).rotateZ(-tilt).translate((X + rear) / 2 + nx * 0.004, (deck + foot) / 2 + ny * 0.004, 0));
    if (!white) for (let i = 0; i < slats; i++) { const u = (i + 0.5) / slats; k.add(body, new THREE.BoxGeometry(0.075, 0.009, slot * 1.96).rotateZ(-tilt + 0.5).translate(rear + (X - rear) * u + nx * 0.026, deck + (foot - deck) * u + ny * 0.026, 0)); }
    // Flat ends with rounded lower corners. The front ones are cut away at the outer top corner for the lamps, under a thin plate; the back ones have a square hole for the tail lamp.
    const L = headlamps(s), low1 = deck - L.lid - L.tall, q = 0.1, tw = L.size, tz = L.backZ, ty = L.backY;
    const panel = (side: number, x0: number, x1: number, ahead: boolean) => {
      const S = (z: number) => side * z, top: P[] = ahead ? [[S(Z), low1 - 0.03], [S(Z - 0.03), low1], [S(L.from), low1], [S(L.from), deck - STEP], [S(slot), deck - STEP]] : [[S(Z), deck - STEP], [S(slot), deck - STEP]];
      const f = outline([[S(slot), lip], ...[0, 0.25, 0.5, 0.75, 1].map((u): P => [S(Z - q + q * Math.sin(u * Math.PI / 2)), lip + q - q * Math.cos(u * Math.PI / 2), 1]), ...top], SOFT * 1.4);
      if (!ahead) { const c = new THREE.Path(), h = tw / 2; c.moveTo(S(tz - h), ty - h); c.lineTo(S(tz - h), ty + h); c.lineTo(S(tz + h), ty + h); c.lineTo(S(tz + h), ty - h); c.closePath(); f.holes.push(c); } k.face(body, f, x0, x1);
    };
    for (const z of [-1, 1]) {
      panel(z, face - 2 * SOFT, X, true); panel(z, -X, -face + 2 * SOFT, false); const at = (m: THREE.Material, x0: number, x1: number, y: number, h: number, c: number, w: number) => k.box(m, x0, x1, y - h / 2, y + h / 2, z * c - w / 2, z * c + w / 2);
      k.slab(body, [[face - 0.05, deck - L.lid], [X + 0.008, deck - L.lid], [X + 0.008, deck + STEP], [face - 0.05, deck + STEP]], Math.min(z * (L.from - 0.02), z * Z), Math.max(z * (L.from - 0.02), z * Z), 0.006);
      // Four lenses in a black frame on a short foot, and the amber lamp outside it.
      at(BLACK, face + 0.006, L.x - 0.006, L.y, L.size, L.z, L.size); at(STEEL, L.x - 0.006, L.x - 0.003, L.y, L.size * 0.78, L.z, L.size * 0.78); for (const u of [-1, 1]) for (const v of [-1, 1]) at(LENS.front, L.x - 0.003, L.x, L.y + v * L.size * 0.185, L.size * 0.31, L.z + u * L.size * 0.185, L.size * 0.31);
      at(BLACK, face, L.x - 0.02, low1 + 0.02, 0.04, L.z, L.size * 0.4); at(dark, face, face + 0.008, L.y, L.size * 1.02, L.amber, L.size * 0.54); at(AMBER, face + 0.008, face + 0.03, L.y, L.size * 0.92, L.amber, L.size * 0.44);
      // Tail lamp in two halves, and a rubber buffer beside the middle.
      at(dark, -face - 0.012, -face, ty, tw, tz, tw); for (const u of [-1, 1]) at(LENS.back, -face - 0.035, -face - 0.012, ty, tw * 0.84, tz + u * tw * 0.215, tw * 0.4); at(TYRE, -X - 0.03, -X + 0.004, deck - 0.2, 0.3, slot + 0.085, 0.12);
      const axle = z > 0 ? hull + 0.03 : s.track / 2; k.rod(dark, 0.045, V(z * wb, s.wheelR, -axle), V(z * wb, s.wheelR, axle), 10);
    }
    /* The middle of the tail is set back above the hitch. */ { const y = Math.min(deck, s.hitchHeight + 0.3); k.slab(body, [[-X, lip], [-face + 0.04, lip], [-face + 0.04, y], [-X, y]], -slot, slot); }
    // Air cleaner lying between the front halves: a drum with a lid and a strap, a rubber valve that lets the dust out, a rain cap on a stalk, and the hose back under the hood. It lies lower on the white one.
    { const fr = slot * 0.5, fz = slot * 0.28, fx = X - (white ? 0.05 : 0.13), fy = deck + (white ? -0.055 : 0.01), long = 0.33, at = (d: number, up = 0) => V(fx - d, fy - 0.02 + d * 0.13 + up, fz), cap = 0.15;
      k.rod(BLACK, fr, at(0), at(long), 28); k.rod(BLACK, fr * 0.8, at(-0.012), at(0), 28); for (const [d, w] of [[0.015, 0.02], [0.1, 0.022]]) k.rod(BLACK, fr * 1.07, at(d), at(d + w), 28); k.rod(BLACK, fr * 0.6, at(long), at(long + 0.045), 24);
      k.rod(TYRE, 0.03, at(0.05, -fr * 0.9), at(0.05, -fr - 0.035), 16); k.rod(TYRE, 0.03, at(0.05, -fr - 0.035), at(0.05, -fr - 0.09), 16, 0.012);
      k.rod(BLACK, 0.042, at(cap), at(cap, fr + 0.085), 20); k.rod(STEEL, 0.0445, at(cap, fr + 0.05), at(cap, fr + 0.064), 20); k.rod(BLACK, 0.078, at(cap, fr + 0.08), at(cap, fr + 0.1), 28, 0.086); k.rod(BLACK, 0.086, at(cap, fr + 0.1), at(cap, fr + 0.15), 28, 0.034);
      const end = at(long + 0.04), r = 0.046; k.add(BLACK, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([end, V(end.x - 0.09, Math.max(end.y + 0.03, deck + 0.04), fz * 0.8), V(end.x - 0.2, deck + 0.06, fz * 0.3), V(end.x - 0.27, deck + 0.03, 0), V(end.x - 0.29, deck - 0.05, 0)]), 24, r, 14));
      for (const d of [0.012, 0.04]) k.rod(STEEL, r + 0.003, V(end.x - d, end.y + d * 0.33, fz), V(end.x - d - 0.011, end.y + d * 0.33 + 0.003, fz), 18);
      // Gauge on the outlet that shows when the filter is full.
      const g = at(long + 0.02, 0.05); k.rod(BLACK, 0.012, g, V(g.x, g.y + 0.05, g.z), 12); k.rod(RED, 0.02, V(g.x, g.y + 0.05, g.z), V(g.x, g.y + 0.095, g.z), 14); }
    // What lies on the deck. Green keeps rubber chocks; the others carry two small towbars for light aircraft.
    const cz = slot + (Z - slot) / 2, cl = Math.min(0.46, (Z - slot) * 0.8); if (s.style === 'green') for (const x of [wb + 0.05, -wb - 0.05]) { k.slab(TYRE, [[x - 0.075, deck], [x + 0.075, deck], [x + 0.045, deck + 0.075], [x + 0.012, deck + 0.09], [x - 0.012, deck + 0.09], [x - 0.045, deck + 0.075]], cz - cl / 2, cz + cl / 2, 0.006); for (let i = -2; i <= 2; i++) k.box(TYRE, x - 0.02, x + 0.02, deck + 0.085, deck + 0.1, cz + i * cl * 0.19 - cl * 0.06, cz + i * cl * 0.19 + cl * 0.06); }
    else {
      const bar = (x: number, z: number, yaw: number, up: number) => {
        const q = new Kit(), y = deck + 0.028 + up; q.box(WORN, -1.75, -0.36, y - 0.022, y + 0.022, -0.022, 0.022); q.rod(STEEL, 0.03, V(-0.42, y, 0), V(-0.22, y, 0), 16); q.rod(STEEL, 0.024, V(-0.27, y, -0.118), V(-0.27, y, 0.118), 14);
        for (const e of [-1, 1]) { q.box(WORN, -0.27, 0, y - 0.017, y + 0.017, e * 0.105 - 0.015, e * 0.105 + 0.015); q.rod(STEEL, 0.015, V(-0.02, y, e * 0.105), V(0.035, y, e * 0.105), 12); }
        q.rod(STEEL, 0.009, V(-0.33, y, 0), V(-0.33, y + 0.085, 0), 10); q.rod(STEEL, 0.009, V(-0.33, y + 0.085, -0.075), V(-0.33, y + 0.085, 0.075), 10); q.add(BLACK, new THREE.TorusGeometry(0.03, 0.012, 10, 24).rotateX(Math.PI / 2).translate(-1.785, y, 0));
        k.take(q, new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z));
      }, w = Z - slot;
      if (white) { bar(X - 0.42, slot + w * 0.7, 0.03, 0); bar(X - 0.68, slot + w * 0.22, 0.05, 0); } else { bar(X - 0.5, slot + w * 0.38, -0.1, 0); bar(X - 0.62, slot + w * 0.66, 0.09, 0.046); for (const x of [wb - 0.15, -wb + 0.1]) k.slab(body, [[x - 0.025, deck - 0.01], [x + 0.025, deck - 0.01], [x + 0.025, deck + 0.092], [x - 0.025, deck + 0.092]], Z - 0.075, Z - 0.02, 0.008); }
      // Behind the driver: a pair of wooden chocks on the white one, the fire extinguisher in its strap on the burgundy one.
      const x = -X + 0.42, m = o.seat.z;
      if (white) for (const d of [0, 0.16]) k.slab(WOOD, [[x - d - 0.065, deck], [x - d + 0.065, deck], [x - d + 0.02, deck + 0.075], [x - d - 0.02, deck + 0.075]], m - 0.17, m + 0.13, 0.006);
      else { const y = deck + 0.085, r = 0.072; k.rod(RED, r, V(x, y, m - 0.2), V(x, y, m + 0.17), 28); k.rod(RED, r, V(x, y, m + 0.17), V(x, y, m + 0.215), 28, 0.03); k.rod(RED, r * 0.9, V(x, y, m - 0.215), V(x, y, m - 0.2), 28); k.rod(LABEL, r + STEP, V(x, y, m - 0.06), V(x, y, m + 0.07), 28); for (const e of [-0.13, 0.12]) { k.rod(BLACK, r + 0.005, V(x, y, m + e), V(x, y, m + e + 0.024), 28); k.box(BLACK, x - 0.06, x + 0.06, deck, deck + 0.03, m + e + STEP, m + e + 0.024 - STEP); }
        k.rod(STEEL, 0.017, V(x, y, m + 0.21), V(x, y, m + 0.26), 14); k.box(BLACK, x - 0.012, x + 0.012, y + 0.012, y + 0.03, m + 0.2, m + 0.33); k.box(BLACK, x - 0.01, x + 0.01, y - 0.03, y - 0.016, m + 0.23, m + 0.31); k.add(BLACK, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x, y, m + 0.25), V(x + 0.05, y - 0.01, m + 0.28), V(x + 0.09, y - 0.03, m + 0.2), V(x + 0.085, y - 0.04, m - 0.05)]), 20, 0.009, 8)); }
    }
    // Hood over the engine: two dark air slots across it, seams round the lid, and a mesh grille in the right side between the wheels.
    for (const x of [front + 0.02, back - 0.06]) k.box(dark, x - 0.045, x + 0.045, deck, deck + 0.003, slot + 0.05, Z - 0.1);
    { const x0 = back + 0.06, x1 = front - 0.12, y0 = deck - 0.27, y1 = deck - 0.09, z = Z + 0.002; k.box(dark, x0, x1, y0, y1, Z - 0.01, z); k.add(grate(s.style), sheet(x0, x1, y0, y1, 0.045).translate(0, 0, Z + 0.006));
      for (const x of [x0 - 0.03, x1 + 0.03]) k.box(dark, x - 0.002, x + 0.002, low + 0.1, deck - 0.02, Z - 0.01, z); }
    if (s.length > BIG) this.bigDeck(k, body, s, o); else { /* A lid over the battery ahead of the driver: a dark gap round it, two hinges and two catches. */
      const x0 = front + 0.14, x1 = X - 0.3, z0 = -Z + 0.1, z1 = -slot - 0.07, w = 0.004; for (const [a, b, c, d] of [[x0, x0 + w, z0, z1], [x1 - w, x1, z0, z1], [x0, x1, z0, z0 + w], [x0, x1, z1 - w, z1]]) k.box(dark, a, b, deck - 0.004, deck + 0.003, c, d); for (const u of [0.22, 0.78]) { const z = z0 + (z1 - z0) * u; k.rod(STEEL, 0.009, V(x1, deck + 0.007, z - 0.05), V(x1, deck + 0.007, z + 0.05), 10); k.box(BLACK, x0 - 0.035, x0 + 0.045, deck, deck + 0.012, z - 0.016, z + 0.016); k.rod(STEEL, 0.007, V(x0 - 0.02, deck + 0.012, z), V(x0 - 0.02, deck + 0.018, z), 10); } }
    // Choke knob on the hood beside the wheel.
    { const x = front - 0.2, z = Math.min(hood + 0.07, slot); k.rod(BLACK, 0.008, V(x, deck - 0.01, z), V(x, deck + 0.075, z), 10); k.rod(BLACK, 0.018, V(x, deck + 0.07, z), V(x, deck + 0.09, z), 20, 0.03); k.rod(BLACK, 0.03, V(x, deck + 0.09, z), V(x, deck + 0.1, z), 20, 0.024); k.rod(BLACK, 0.02, V(x, deck, z), V(x, deck + 0.012, z), 16); }
    for (const x of [back + 0.15, front - 0.12]) k.box(STEEL, x - 0.035, x + 0.035, deck, deck + 0.012, slot + 0.05, slot + 0.075);
    // Hitches. The ring is where the physics has it. The spring-loaded pin waits on its own plate beside it, on the driver's side: seen from above, nothing covers the ring or what goes round it.
    const h = s.hitchHeight, outer = s.ringBore / 2 + RIM;
    const side = -slot - 0.08; for (const e of [1, -1]) {
      const B = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => k.box(white ? body : YELLOW, Math.min(e * x0, e * x1), Math.max(e * x0, e * x1), y0, y1, z0, z1); { const q = new THREE.Mesh(eyeShape(s.ringBore / 2, outer, 0.015), YELLOW); q.position.set(e * (X + REACH), h, 0); q.userData.moves = true; q.castShadow = q.receiveShadow = true; this.eyes.push(q); this.root.add(q); }
      B(X - 0.01, X + 0.012, h - 0.085, h + 0.085, -0.075, 0.075); B(X - 0.01, X + 0.012, h + 0.055, h + 0.27, side - 0.06, side + 0.06); B(X, X + REACH - outer + 0.012, h - 0.015, h + 0.015, -0.035, 0.035); for (const y of [h + 0.07, h + 0.2]) B(X, X + 0.055, y, y + 0.018, side - 0.04, side + 0.04); /* The bolts stay out of the height at which the bar's rings come past. */ for (const [z, y] of [[-0.055, h - 0.066], [0.055, h - 0.066], [-0.055, h + 0.066], [0.055, h + 0.066], [side - 0.042, h + 0.245], [side + 0.042, h + 0.245], [side - 0.047, h + 0.115], [side + 0.047, h + 0.115]]) k.rod(dark, 0.009, V(e * (X + 0.01), y, z), V(e * (X + 0.02), y, z), 6);
      const coil: THREE.Vector3[] = []; for (let i = 0; i <= 72; i++) { const a = i / 12 * Math.PI * 2; coil.push(V(e * (X + 0.029) + Math.cos(a) * 0.0285, h + 0.092 + i / 72 * 0.104, side + Math.sin(a) * 0.0285)); } k.add(dark, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 90, 0.0028, 5));
      const pin = hitchPin(s.pintle / 2); pin.position.set(e * (X + 0.029), h + 0.15, side); pin.userData.moves = true; this.pins.set(e, pin); this.root.add(pin);
    }
    { const p = tailpipe(s); k.rod(dark, 0.055, V(p.x + 0.55, p.y + 0.09, p.z - 0.1), V(p.x + 0.16, p.y + 0.09, p.z - 0.1), 16); k.add(STEEL, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(p.x + 0.2, p.y + 0.09, p.z - 0.1), V(p.x + 0.06, p.y + 0.09, p.z - 0.08), V(p.x, p.y + 0.06, p.z - 0.03), p]), 16, 0.026, 12)); }
    k.build(this.root, body);
    this.seat = o.seat; this.lean = o.lean; this.driver = new DriverMesh(); this.driver.root.position.copy(this.seat); this.driver.fit(this.seat.y, front - this.seat.x); this.hood = front - this.seat.x; this.root.add(this.driver.root);
    if (white) { /* Painted sleeve round the steering column. */ const c = this.driver.cockpit, a = c.centre.clone().add(this.seat), m = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 20), body); m.position.copy(a).addScaledVector(c.axis, -0.21); m.quaternion.setFromUnitVectors(V(0, 1, 0), c.axis); m.castShadow = m.receiveShadow = true; this.root.add(m); }
    this.root.add(tugFittings(front, back, deck, floor, o.seat.z, hood));
    // Instruments on the edge of the hood ahead of the wheel, and the tailpipe turned down under the right side.
    this.dash.root.position.set(front - 0.035, deck + 0.035, o.seat.z); this.dash.root.rotation.z = 0.72; this.dash.root.traverse(q => { const m = (q as THREE.Mesh).material as THREE.Material | undefined; if (m) tag(m, 'keep'); }); this.root.add(this.dash.root);
    for (const [i, w] of t.wheels.entries()) { const g = new THREE.Group(); g.userData.moves = true; const q = roadWheel(s.wheelR, o.tyre, Math.sign(w.at.z)); q.userData.moves = true; g.add(q); g.position.set(w.at.x, s.wheelR * (1 - PRESS), w.at.z); this.root.add(g); this.wheels.push({ m: g, front: i, r: s.wheelR }); }
  }
  /** The parts that turn with each wheel, in the order of the tug's own wheels, with their radius. */ get hubs() { return this.wheels.map(w => ({ m: w.m.children[0], r: w.r })); }
  /** The tugs for airliners have a deck of several square metres. What breaks it up is what such a machine carries: ballast in steel trays, lids over the engine with their grilles, tread to walk on, eyes to lift it by, and striped boards at both ends. */
  private bigDeck(k: Kit, body: THREE.Material, s: TugSpec, { deck, back, front, slot }: ReturnType<typeof tugLayout>) {
    const X = s.length / 2, Z = s.width / 2, lip = Math.min(0.32, s.hitchHeight - 0.12), y = deck;
    /** A steel frame around an area of the deck. */ const frame = (x0: number, x1: number, z0: number, z1: number, up: number, w = 0.03) => { k.slab(body, [[x0, y - 0.01], [x1, y - 0.01], [x1, y + up], [x0, y + up]], z0, z0 + w, 0.005); k.slab(body, [[x0, y - 0.01], [x1, y - 0.01], [x1, y + up], [x0, y + up]], z1 - w, z1, 0.005); for (const x of [x0, x1 - w]) k.box(body, x + STEP, x + w - STEP, y - 0.01, y + up - STEP, z0 + w * 0.5, z1 - w * 0.5); };
    const tray = (x0: number, x1: number, z0: number, z1: number) => { frame(x0, x1, z0, z1, 0.05); k.box(CONCRETE, x0 + 0.02, x1 - 0.02, y, y + 0.034, z0 + 0.02, z1 - 0.02); };
    const grille = (x0: number, x1: number, z0: number, z1: number) => { frame(x0, x1, z0, z1, 0.03); k.box(dark, x0 + 0.02, x1 - 0.02, y, y + 0.004, z0 + 0.02, z1 - 0.02); const n = Math.round((x1 - x0 - 0.06) / 0.06); for (let i = 0; i < n; i++) k.add(body, new THREE.BoxGeometry(0.045, 0.005, z1 - z0 - 0.04).rotateZ(0.5).translate(x0 + 0.03 + (i + 0.5) / n * (x1 - x0 - 0.06), y + 0.016, (z0 + z1) / 2)); };
    /** A lid with a dark gap round it, two hinges at the back and two catches at the front. */ const lid = (x0: number, x1: number, z0: number, z1: number) => { k.box(dark, x0 - 0.012, x1 + 0.012, y, y + 0.003, z0 - 0.012, z1 + 0.012); k.slab(body, [[x0, y - 0.01], [x1, y - 0.01], [x1, y + 0.02], [x0, y + 0.02]], z0, z1, 0.006); for (const u of [0.2, 0.8]) { const z = z0 + (z1 - z0) * u; k.rod(STEEL, 0.012, V(x0 - 0.006, y + 0.016, z - 0.06), V(x0 - 0.006, y + 0.016, z + 0.06), 10); k.box(BLACK, x1 - 0.09, x1 + 0.03, y + 0.02, y + 0.036, z - 0.018, z + 0.018); } };
    const tread = (x0: number, x1: number, z0: number, z1: number) => { k.box(TYRE, x0, x1, y, y + 0.005, z0, z1); for (let x = x0 + 0.03; x < x1; x += 0.06) k.box(TYRE, x - 0.008, x + 0.008, y + 0.005, y + 0.009, z0 + 0.01, z1 - 0.01); };
    const eye = (x: number, z: number) => { k.box(STEEL, x - 0.07, x + 0.07, y, y + 0.012, z - 0.045, z + 0.045); k.add(STEEL, new THREE.TorusGeometry(0.045, 0.013, 10, 24).translate(x, y + 0.045, z)); };
    // Behind the seat: the ballast, left and right, with room for the extinguisher at the very back.
    const b0 = -X + 0.68, b1 = back - 0.16; if (b1 - b0 > 0.3) { tray(b0, b1, -Z + 0.14, -0.03); tray(b0, b1, slot + 0.12, Z - 0.14); }
    // Ahead of the driver: a strip to walk on along the edge, the grille over the radiator, and the lid over the engine.
    const h0 = front + 0.3, h1 = X - 0.62, mid = h0 + (h1 - h0) * 0.55, inner = -slot - 0.08, edge = -Z + 0.07; tread(h0 - 0.12, h1 + 0.1, edge, edge + 0.2); lid(h0, mid - 0.06, edge + 0.28, inner); grille(mid + 0.06, h1, edge + 0.28, inner);
    k.rod(BLACK, 0.055, V(h1 + 0.17, y, -Z * 0.6), V(h1 + 0.17, y + 0.035, -Z * 0.6), 24); k.rod(STEEL, 0.07, V(h1 + 0.17, y, -Z * 0.6), V(h1 + 0.17, y + 0.008, -Z * 0.6), 24);
    for (const x of [X - 0.2, -X + 0.24]) for (const z of [-1, 1]) eye(x, z * (Z - 0.13));
    // Black and yellow boards low on both ends, slanting down and out as on a road barrier.
    const z0 = slot + 0.24, z1 = Z - 0.16, y0 = lip + 0.07, y1 = y0 + 0.17, step = 0.13, lean = y1 - y0; for (const e of [1, -1]) for (const side of [1, -1]) {
      const x = e * (X + 0.001), at = (d: number) => e > 0 ? [x, x + d] : [x - d, x], S = (z: number) => side * z; k.box(BLACK, at(0.006)[0], at(0.006)[1], y0, y1, Math.min(S(z0), S(z1)), Math.max(S(z0), S(z1)));
      for (let c = z0 - lean; c < z1; c += step * 2) { const q: [number, number][] = [[c, y1], [c + step, y1], [c + step + lean, y0], [c + lean, y0]].map(([z, h]) => [z, h] as [number, number]), poly = clipBoard(q, z0, z1); if (poly.length < 3) continue; const g = new THREE.ShapeGeometry(new THREE.Shape(poly.map(p => new THREE.Vector2(p[0], p[1])))), P = g.getAttribute('position'); g.deleteAttribute('uv'); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(P.count * 2), 2)); for (let i = 0; i < P.count; i++) P.setXYZ(i, e * (X + 0.013), P.getY(i), S(P.getX(i))); if (e * side > 0) { const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } } g.computeVertexNormals(); k.add(YELLOW, g); }
    }
    // White tape along the sides between the wheels, and a step up to the seat.
    k.box(LABEL, back + 0.12, front - 0.12, deck - 0.075, deck - 0.03, Z, Z + 0.003);
  }
  /** The two rings, with their holes as worn as they are. */ private eyes: THREE.Mesh[] = []; private bore = 0;
  wear(bore: number) { if (Math.abs(bore - this.bore) < 1e-5) return; this.bore = bore; for (const q of this.eyes) { q.geometry.dispose(); q.geometry = eyeShape(bore / 2, this.t.spec.ringBore / 2 + RIM, 0.015); } }
  /** The pin of one end is in the rings, or on its way there. 0 puts both back. */
  pinOut(end: number) { for (const [e, p] of this.pins) p.visible = e !== end; }
  place() { const b = this.t.body; this.root.position.set(b.pos.x, b.pos.y, b.pos.z); this.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); this.root.updateMatrixWorld(); }
  update(dt: number, time: number) {
    this.place(); if (this.shake) { this.root.rotateX(Math.sin(time * 61) * 0.007 * this.shake); this.root.rotateZ(Math.sin(time * 47) * 0.004 * this.shake); /* About the height of the hitch, or the rings would rub through each other. */ const h = this.t.spec.hitchHeight, q = this.t.body.world(v3(0, h, 0)), p = this.root.localToWorld(V(0, h, 0)); this.root.position.add(V(q.x - p.x, q.y - p.y, q.z - p.z)); this.root.updateMatrixWorld(); } /* Locked wheels stand still while the tug slides, and spinning ones run ahead of it. */ const treads = this.t.treads; this.roll[0] -= treads[0] * dt; this.roll[1] -= treads[1] * dt;
    for (const w of this.wheels) { w.m.rotation.y = this.t.wheels[w.front].steer; w.m.children[0].rotation.z = this.roll[w.front >> 1] / w.r; } const c = this.driver.scene; c.steer = this.t.steerAngle; c.drive = this.t.throttle; c.brake = this.t.brake; c.speed = this.t.forwardSpeed; this.driver.lever = this.t.lever; this.driver.update(dt);
  }
}
