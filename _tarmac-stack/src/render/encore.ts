import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fuselageRings, noseX, panels, rad, sectionPoints, type AircraftSpec, type Panel, type Section } from '../engine/index.ts';
import { drawEmblem } from './sign.ts';

/**
 * The Citation Encore in the colours of Jacob's Jet Center. Overall size, wings, tail, engines and wheels come from the spec, so the
 * picture matches what the physics touches. Window shapes, the door, gear legs and doors are fitted by eye.
 *
 * Tags for the renderer: `material.userData.finish` says what a surface is made of, `object.userData.moves` marks what turns by itself.
 */
export interface OwnModel { /** Fixed to the airframe. */ body: THREE.Group; /** Turns with the nose gear; origin on the ground under it. */ noseGear: THREE.Group; wheels: { m: THREE.Object3D; r: number }[] }
type P2 = [number, number];
type Finish = 'paint' | 'glass' | 'metal' | 'rubber' | 'plain';

const WHITE = '#f7f7f4', GREEN = '#0f6446', GOLD = '#b98a3a', LINE = '#1c1f22';
const mat = (color: string, finish: Finish, roughness: number, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra }); m.userData.finish = finish; return m; };
const white = mat(WHITE, 'paint', 0.3, 0.03), green = mat(GREEN, 'paint', 0.3, 0.03), chrome = mat('#dfe2e4', 'metal', 0.16, 0.95), alloy = mat('#aeb4b9', 'metal', 0.38, 0.8), hot = mat('#8d857c', 'metal', 0.42, 0.85, { side: THREE.DoubleSide });
const boot = mat('#15171a', 'rubber', 0.55), tyre = mat('#17181a', 'rubber', 0.9), hole = mat('#08090b', 'plain', 0.9), seal = mat('#8f9498', 'metal', 0.5, 0.5, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
const glass = mat('#0c151d', 'glass', 0.07, 0.1, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), red = mat('#b3231d', 'glass', 0.3);

/** Smooth curve through points, flat beyond both ends. */
function curve(p: P2[]) {
  return (x: number) => {
    if (x <= p[0][0]) return p[0][1]; const n = p.length - 1; if (x >= p[n][0]) return p[n][1]; let i = 0; while (p[i + 1][0] < x) i++;
    const m = (k: number) => { const a = p[Math.max(0, k - 1)], b = p[Math.min(n, k + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); }, h = p[i + 1][0] - p[i][0], u = (x - p[i][0]) / h, v = u * u, w = v * u;
    return (2 * w - 3 * v + 1) * p[i][1] + (w - 2 * v + u) * h * m(i) + (3 * v - 2 * w) * p[i + 1][1] + (w - v) * h * m(i + 1);
  };
}
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const texture = (c: HTMLCanvasElement, wrap = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const painted = (map: THREE.Texture) => { const m = mat('#ffffff', 'paint', 0.3, 0.03); m.map = map; return m; };
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; return q; };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Skin over rows of points, one row per ring. Faces are turned outwards, away from the middle of the rows. */
function skin(rows: THREE.Vector3[][], uv?: (j: number, i: number) => P2, caps = false) {
  const n = rows[0].length, pos: number[] = [], map: number[] = [], idx: number[] = [];
  rows.forEach((r, j) => r.forEach((p, i) => { pos.push(p.x, p.y, p.z); if (uv) map.push(...uv(j, i)); }));
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, c = a + n; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  if (caps) { const j = (rows.length - 1) * n; for (let i = 1; i < n - 2; i++) idx.push(j, j + i + 1, j + i); }
  const mid = V(0, 0, 0); for (const r of rows) for (const p of r) mid.addScaledVector(p, 1 / (rows.length * n)); let vol = 0; const a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0);
  for (let i = 0; i < idx.length; i += 3) vol += a.fromArray(pos, idx[i] * 3).sub(mid).dot(b.fromArray(pos, idx[i + 1] * 3).sub(mid).cross(c.fromArray(pos, idx[i + 2] * 3).sub(mid)));
  if (vol < 0) idx.reverse();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(map, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Turned shape along x. Points run front to back on an outside face and back to front on an inside face. */
function turned(points: P2[], seg = 40) { const g = new THREE.LatheGeometry(points.map(([x, r]) => new THREE.Vector2(r, -x)), seg); g.rotateZ(Math.PI / 2); return g; }
function rod(r: number, a: THREE.Vector3, b: THREE.Vector3, m: THREE.Material, r2 = r) { const d = b.clone().sub(a), q = mesh(new THREE.CylinderGeometry(r2, r, d.length(), 14), m); q.position.copy(a).addScaledVector(d, 0.5); q.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); return q; }
/** Joins everything fixed inside a group into one mesh per material, so that a parked aircraft costs few draw calls. */
function join(root: THREE.Group) {
  root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), sets = new Map<string, { m: THREE.Material; cast: boolean; g: THREE.BufferGeometry[] }>(), gone: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => { if (o !== root && o.userData.moves) return; if (o instanceof THREE.Mesh) { const m = o.material as THREE.MeshStandardMaterial, g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()) as THREE.BufferGeometry; if (!m.map) g.deleteAttribute('uv'); g.applyMatrix4(back.clone().multiply(o.matrixWorld)); const key = m.uuid + o.castShadow, e = sets.get(key) ?? { m, cast: o.castShadow, g: [] }; e.g.push(g); sets.set(key, e); gone.push(o); } o.children.forEach(walk); };
  walk(root); for (const o of gone) { o.removeFromParent(); o.geometry.dispose(); } for (const e of sets.values()) { const q = new THREE.Mesh(mergeGeometries(e.g), e.m); q.castShadow = e.cast; q.receiveShadow = true; root.add(q); } return root;
}
/** Thin flat plate through four corners. */
function plate(c: THREE.Vector3[], thick: number, m: THREE.Material) { const n = c[1].clone().sub(c[0]).cross(c[2].clone().sub(c[0])).normalize().multiplyScalar(thick / 2), rows = [-1, 1].map(k => [...c, c[0]].map(p => p.clone().addScaledVector(n, k))), g = skin(rows, undefined, true).toNonIndexed(), lid = skin([...rows].reverse(), undefined, true).toNonIndexed(); g.computeVertexNormals(); lid.computeVertexNormals(); const q = mesh(g, m); q.add(mesh(lid, m)); return q; }

// ---- Fuselage -------------------------------------------------------------------------------------------------------------------

class Hull {
  readonly rings; readonly nx: number;
  constructor(readonly s: AircraftSpec) { this.rings = fuselageRings(s); this.nx = noseX(s); }
  at(d: number) { const r = this.rings, x = this.nx - d; let i = 0; while (i < r.length - 2 && r[i + 1].x > x) i++; const a = r[i], b = r[i + 1], t = Math.min(1, Math.max(0, (a.x - x) / (a.x - b.x))), m = (p: number, q: number) => p + (q - p) * t; return { y: m(a.y, b.y), ry: m(a.ry, b.ry), rz: m(a.rz, b.rz) }; }
  /** Point on the skin: metres aft of the nose, then degrees above the widest line, on the right (1) or left (-1). */
  point(d: number, deg: number, side: number, off = 0) { const r = this.at(d), a = rad(deg), n = V(0, Math.sin(a) / r.ry, Math.cos(a) * side / r.rz).normalize(); return V(this.nx - d, r.y + Math.sin(a) * r.ry, side * Math.cos(a) * r.rz).addScaledVector(n, off); }
  /** How many degrees up a height is. */
  deg(d: number, y: number) { const r = this.at(d); return Math.asin(Math.max(-1, Math.min(1, (y - r.y) / r.ry))) * 180 / Math.PI; }
}
/** Rounds the corners of an outline. */
const soften = (p: P2[], times = 3): P2[] => times ? soften(p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * 0.8 + b[0] * 0.2, a[1] * 0.8 + b[1] * 0.2], [a[0] * 0.2 + b[0] * 0.8, a[1] * 0.2 + b[1] * 0.8]] as P2[]; }), times - 1) : p;
/** A pane lying on the skin, `off` metres proud of it. */
function pane(h: Hull, outline: P2[], side: number, off: number, m: THREE.Material) {
  let tri = THREE.ShapeUtils.triangulateShape(outline.map(([x, y]) => new THREE.Vector2(x, y / 60)), []).map(t => t.map(i => outline[i]));
  const half = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  for (let k = 0; k < 3; k++) tri = tri.flatMap(([a, b, c]) => { const p = half(a, b), q = half(b, c), r = half(c, a); return [[a, p, r], [p, b, q], [r, q, c], [p, q, r]]; });
  const pos: number[] = [], nor: number[] = [];
  for (const t of tri) {
    const p = t.map(([d, a]) => h.point(d, a, side, off)), out = t.map(([d, a]) => { const e = 0.03, u = h.point(d + e, a, side).sub(h.point(d - e, a, side)), v = h.point(d, a + 2, side).sub(h.point(d, a - 2, side)); return u.cross(v).multiplyScalar(-side).normalize(); });
    const flip = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).dot(out[0]) < 0; for (const i of flip ? [0, 2, 1] : [0, 1, 2]) { pos.push(...p[i].toArray()); nor.push(...out[i].toArray()); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); const q = new THREE.Mesh(g, m); q.receiveShadow = true; return q;
}
/** The same outline, `by` metres larger all round. */
function grow(p: P2[], by: number): P2[] {
  const n = p.length, k = 70; let area = 0; p.forEach((a, i) => { const b = p[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }); const s = Math.sign(area);
  return p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], dx = b[0] - a[0], dy = (b[1] - a[1]) / k, l = Math.hypot(dx, dy) || 1; return [q[0] + s * dy / l * by, q[1] - s * dx / l * by * k]; });
}

// Metres aft of the nose, then degrees up the side.
const SCREEN: P2[] = [[2.44, 86.5], [2.52, 66], [2.68, 45], [2.88, 31], [3.06, 24], [3.21, 23.5], [3.3, 33], [3.36, 48], [3.36, 62], [3.27, 74], [3.16, 86.5]], QUARTER: P2[] = [[3.32, 21.5], [3.57, 21.5], [3.4, 42], [3.37, 42]], SIDE: P2[] = [[3.45, 58], [3.62, 56], [3.78, 47], [3.87, 35], [3.86, 23], [3.76, 18.5], [3.66, 20.5], [3.54, 36]];
const DOOR = 4.32, CABIN = [DOOR, 4.95, 5.57, 6.19, 6.81, 7.43, 8.05], CABIN_Y = 1.72;
const oval = (h: Hull, d: number): P2[] => Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = (v: number, w: number) => Math.sign(v) * Math.abs(v) ** 0.8 * w; return [d + e(c, 0.145), h.deg(d, CABIN_Y + e(s, 0.19))]; });

/** Heights of the black line, the gold line and the top of the green, by metres aft of the nose. The green sweeps up from the belly. */
const black = curve([[0.3, 0.86], [1.2, 0.75], [2.5, 0.81], [4.3, 0.96], [6.1, 1.11], [8, 1.33], [9.2, 1.53], [10.6, 1.74], [12.7, 1.96], [14.9, 2.1]]), gold = (d: number) => black(d) - 0.06 - 0.016 * Math.max(0, d - 4.3), sweep = curve([[2.9, 0.5], [3.6, 0.7], [4.4, 0.83], [6.1, 1.0], [8, 1.23], [9.2, 1.44], [10.6, 1.64], [12.7, 1.86], [14.9, 2.09]]);

function livery(h: Hull) {
  const W = 2048, H = 1024, c = canvas(W, H), g = c.getContext('2d')!, img = g.createImageData(W, H), rgb = (s: string) => { const n = parseInt(s.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, base = rgb(WHITE), G = rgb(GREEN), B = rgb(LINE), O = rgb(GOLD), L = h.s.length;
  const sin = Array.from({ length: H }, (_, j) => Math.sin(j / H * Math.PI * 2)), clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
  for (let i = 0; i < W; i++) {
    const d = (i + 0.5) / W * L, r = h.at(d), yb = black(d), yo = gold(d), yg = sweep(d), px = Math.max(0.004, r.ry * Math.PI * 2 / H), start = clamp((d - 0.45) * 6), seam = Math.abs(d - 0.78) < 0.006 || Math.abs(d - 9.55) < 0.006 || Math.abs(d - 11.6) < 0.006 ? 0.88 : 1;
    for (let j = 0; j < H; j++) {
      const y = r.y + r.ry * sin[j], a = clamp((yg - y) / px + 0.5), o = clamp((0.013 - Math.abs(y - yo)) / px + 0.5) * start, k = clamp((0.017 - Math.abs(y - yb)) / px + 0.5) * start, at = (j * W + i) * 4;
      for (let q = 0; q < 3; q++) { let v = base[q] + (G[q] - base[q]) * a; v += (O[q] - v) * o; v += (B[q] - v) * k; img.data[at + q] = v * seam; } img.data[at + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // Outlines: the cabin door on the left, and the nose baggage doors on both sides.
  const X = (d: number) => d / L * W, row = (d: number, y: number, side: number) => { const a = h.deg(d, y) / 360; return ((side > 0 ? a : 0.5 - a) + 1) % 1 * H; };
  const outline = (p: P2[], side: number, color: string, w: number) => { g.strokeStyle = color; g.lineWidth = w; const q = soften(p, 2), v = q.map(([d, y]) => row(d, y, side)), wraps = Math.max(...v) - Math.min(...v) > H / 2; for (const up of wraps ? [0, H] : [0]) { g.beginPath(); q.forEach(([d], i) => g.lineTo(X(d), (wraps && v[i] > H / 2 ? v[i] - H : v[i]) + up)); g.closePath(); g.stroke(); } };
  const box = (a: number, b: number, lo: number, hi: number, n = 6): P2[] => [...Array.from({ length: n }, (_, i): P2 => [a, lo + (hi - lo) * i / (n - 1)]), ...Array.from({ length: n }, (_, i): P2 => [b, hi + (lo - hi) * i / (n - 1)])];
  outline(box(DOOR - 0.31, DOOR + 0.31, 0.74, 2.1), -1, 'rgba(70,76,82,.75)', 2.5); for (const side of [-1, 1]) outline(box(1.25, 1.95, 0.98, 1.42), side, 'rgba(60,66,72,.4)', 1.5);
  g.fillStyle = '#9ba1a6'; g.fillRect(X(DOOR + 0.2), row(DOOR + 0.24, 1.36, -1), 12, 5);
  return texture(c, true);
}
function fuselage(h: Hull) {
  const seg = 64, L = h.s.length, rows = h.rings.map(r => Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * Math.PI * 2; return V(r.x, r.y + Math.sin(a) * r.ry, Math.cos(a) * r.rz); }));
  // Close the nose with a small dome.
  const f = h.rings[0]; rows.unshift(...[0.02, 0.55, 0.85].map((k, i) => Array.from({ length: seg + 1 }, (_, j) => { const a = j / seg * Math.PI * 2; return V(f.x + [0.001, 0.001, 0.0005][i], f.y + Math.sin(a) * f.ry * k, Math.cos(a) * f.rz * k); })));
  const g = skin(rows, (j, i) => [Math.max(0, (h.nx - rows[j][i].x) / L), i / seg]), n = g.attributes.normal, m = seg + 1;
  for (let j = 0; j < rows.length; j++) { const a = j * m, b = a + seg, v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  return mesh(g, painted(livery(h)));
}

// ---- Wings and tail --------------------------------------------------------------------------------------------------------------

const N = 14, lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const cut = (p: Panel, t: number): Section => ({ le: { x: lerp(p.root.le.x, p.tip.le.x, t), y: lerp(p.root.le.y, p.tip.le.y, t), z: lerp(p.root.le.z, p.tip.le.z, t) }, chord: lerp(p.root.chord, p.tip.chord, t), thick: lerp(p.root.thick, p.tip.thick, t), up: p.root.up });
/** Chord fraction of each point of an engine section: trailing edge, over the top to the leading edge, and back underneath. */
const chordAt = (i: number) => (1 - Math.cos((i <= N ? N - i : i - N) / N * Math.PI)) / 2;
/** A wing or tail surface with a rounded tip, painted by chord and span. */
function blade(p: Panel, paint: THREE.Material) {
  const ts = [0, 0.25, 0.5, 0.75, 1], rows = ts.map(t => sectionPoints(cut(p, t), N).map(q => V(q.x, q.y, q.z))), end = rows.at(-1)!, o = V(p.tip.le.x - p.root.le.x, p.tip.le.y - p.root.le.y, p.tip.le.z - p.root.le.z).setX(0).normalize(), mid = end.reduce((a, q) => a.addScaledVector(q, 1 / end.length), V(0, 0, 0));
  for (const [k, w] of [[0.88, 0.022], [0.6, 0.036]]) { rows.push(end.map(q => V(lerp(mid.x, q.x, lerp(1, k, 0.25)), lerp(mid.y, q.y, k), lerp(mid.z, q.z, k)).addScaledVector(o, w))); ts.push(1); }
  for (const r of rows) r.push(r[0].clone()); return mesh(skin(rows, (j, i) => [chordAt(i), ts[j]], true), paint);
}
/** A sheath on the leading edge between two span fractions: rubber de-icing boot or polished metal. */
function sheath(p: Panel, t0: number, t1: number, depth: number, m: THREE.Material) {
  const pick = Array.from({ length: 2 * N }, (_, i) => i).filter(i => chordAt(i) < depth), rows = [0, 1, 2, 3, 4].map(k => { const c = cut(p, lerp(t0, t1, k / 4)), q = sectionPoints(c, N), at = V(c.le.x - c.chord * 0.12, c.le.y, c.le.z); return pick.map(i => { const v = V(q[i].x, q[i].y, q[i].z); return v.addScaledVector(v.clone().sub(at).normalize(), 0.005); }); });
  const g = skin(rows); return mesh(g, m);
}
/** Control surface gaps, drawn on chord (across) and span (down). Each is [chord, from, to]. */
function gaps(lines: [number, number, number][], more?: (g: CanvasRenderingContext2D, W: number, H: number) => void) {
  const W = 512, H = 1024, c = canvas(W, H), g = c.getContext('2d')!; g.fillStyle = WHITE; g.fillRect(0, 0, W, H); more?.(g, W, H); g.strokeStyle = 'rgba(50,56,62,.6)'; g.lineWidth = 3;
  for (const [u, a, b] of lines) { g.beginPath(); g.moveTo(W, a * H); g.lineTo(u * W, a * H); g.lineTo(u * W, b * H); g.lineTo(W, b * H); g.stroke(); } return painted(texture(c));
}
/** The Jacob's emblem, as on the jet center's sign. */
function emblem() { const c = canvas(256, 256); drawEmblem(c.getContext('2d')!, 128, 128, 126); return texture(c); }
function fin(p: Panel, h: Hull, f: THREE.Group) {
  f.add(blade(p, gaps([[0.7, 0.1, 0.93]], (g, W, H) => {
    // Green tip with a gold edge that curves down towards the back, and green at the foot of the rudder.
    const cap = (y: number, color: string) => { g.fillStyle = color; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * (y - 0.05)); g.quadraticCurveTo(W * 0.35, H * (y + 0.035), W, H * (y + 0.03)); g.lineTo(W, H); g.fill(); }; cap(0.85, GOLD); cap(0.862, WHITE); cap(0.87, GREEN);
    g.fillStyle = GREEN; g.fillRect(W * 0.7, 0, W * 0.3, H * 0.13);
  })));
  // The fairing that runs forward from the fin along the roof.
  const t = 0.36, c = cut(p, t), foot = 9.4, base = V(h.nx - foot, h.at(foot).y + h.at(foot).ry - 0.02, 0), top = V(c.le.x - 0.12, c.le.y, 0), rows = Array.from({ length: 13 }, (_, i) => { const u = i / 12, d = foot + (h.nx - top.x - foot) * u, r = h.at(d), lo = r.y + r.ry - 0.12, hi = lerp(base.y, top.y, 0.45 * u + 0.55 * u ** 3.2), w = 0.02 + 0.075 * Math.sqrt(u); return Array.from({ length: 13 }, (_, j) => { const a = j / 12 * Math.PI; return V(h.nx - d, lo + (hi - lo) * Math.sin(a) ** 0.6, Math.cos(a) * w * (1.5 - 0.5 * Math.sin(a))); }); });
  f.add(mesh(skin(rows), white));
  // The emblem follows the curve of the fin on both sides.
  const map = emblem(), m = new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.userData.finish = 'paint'; const S = 0.3, mid = cut(p, 0.63), cx = mid.le.x - mid.chord * 0.42, cy = mid.le.y;
  for (const side of [-1, 1]) {
    const g = new THREE.PlaneGeometry(2 * S, 2 * S, 10, 10), q = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < q.count; i++) { const x = cx + side * q.getX(i), y = cy + q.getY(i), s = cut(p, (y - p.root.le.y) / (p.tip.le.y - p.root.le.y)), u = Math.min(0.98, Math.max(0.01, (s.le.x - x) / s.chord)), th = 5 * s.thick * s.chord * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4); q.setXYZ(i, x, y, side * (th * (side > 0 ? 1.15 : 0.85) + 0.006)); uv.setY(i, 1 - uv.getY(i)); }
    g.computeVertexNormals(); const d = new THREE.Mesh(g, m); d.receiveShadow = true; f.add(d);
  }
}

// ---- Engines and gear -----------------------------------------------------------------------------------------------------------

function engine(s: AircraftSpec, side: number, paint: THREE.Material) {
  const e = s.engines, g = new THREE.Group(), L = e.length / 2, r = e.r, add = (q: THREE.BufferGeometry, m: THREE.Material, seg = true) => { const k = mesh(q, m); k.castShadow = seg; g.add(k); return k; }; g.position.set(e.x, e.y, side * e.z);
  add(turned([[L * 0.93, r * 0.93], [L * 0.8, r * 0.985], [L * 0.45, r], [0, r], [-L * 0.35, r * 0.97], [-L * 0.62, r * 0.88], [-L * 0.8, r * 0.76]]), paint);
  add(turned([[L * 0.45, r * 0.7], [L * 0.8, r * 0.73], [L * 0.94, r * 0.77], [L * 0.985, r * 0.81], [L, r * 0.86], [L * 0.985, r * 0.905], [L * 0.93, r * 0.932]]), chrome);
  add(turned([[-L * 0.55, r * 0.7], [-L * 0.8, r * 0.74], [-L * 0.8, r * 0.762]]), alloy); add(turned([[-L * 0.62, r * 0.66], [-L * 0.88, r * 0.6], [-L, r * 0.55]]), hot); add(turned([[-L * 0.7, r * 0.3], [-L * 0.95, r * 0.22], [-L * 1.12, 0.004]]), hot);
  for (const [x, q, k] of [[L * 0.45, r * 0.72, 1], [-L * 0.7, r * 0.66, -1]]) { const d = add(new THREE.CircleGeometry(q, 32), hole, false); d.rotation.y = k * Math.PI / 2; d.position.x = x; }
  for (let i = 0; i < 20; i++) { const vane = new THREE.PlaneGeometry(r * 0.17, r * 0.54); vane.rotateY(Math.PI / 2 - 0.6); vane.translate(L * 0.48, r * 0.45, 0); vane.rotateX(i / 20 * Math.PI * 2); add(vane, alloy, false); }
  add(turned([[L * 0.66, 0.004], [L * 0.58, r * 0.11], [L * 0.47, r * 0.2]], 24), alloy); return g;
}
function enginePaint(s: AircraftSpec) {
  // Across is once round, starting level on the right and going up; down is front to back. The black line carries on from the fuselage.
  const W = 512, H = 128, c = canvas(W, H), g = c.getContext('2d')!; g.fillStyle = WHITE; g.fillRect(0, 0, W, H); const r = s.engines.r;
  const band = (lo: number, hi: number, color: string) => { g.fillStyle = color; for (let j = 0; j < H; j++) { const rise = (j / H - 0.4) * 0.12, a = Math.asin(Math.max(-1, (lo + rise) / r)), b = Math.asin(Math.min(1, (hi + rise) / r)), k = W / (2 * Math.PI); g.fillRect((Math.PI - b) * k, j, (b - a) * k, 1); g.fillRect(((a + 2 * Math.PI) % (2 * Math.PI)) * k, j, Math.min((b - a) * k, W), 1); if (a < 0 && b > 0) g.fillRect(0, j, b * k, 1); } };
  band(-r, -0.2, GREEN); band(-0.2, -0.175, GOLD); band(-0.07, -0.037, LINE); return painted(texture(c));
}
function wheel(r: number, w: number) {
  const g = new THREE.Group(), h = w / 2, a = mesh(turned([[h * 0.72, r * 0.56], [h * 0.95, r * 0.68], [h, r * 0.82], [h * 0.86, r * 0.94], [h * 0.5, r * 0.995], [-h * 0.5, r * 0.995], [-h * 0.86, r * 0.94], [-h, r * 0.82], [-h * 0.95, r * 0.68], [-h * 0.72, r * 0.56]], 36), tyre); g.add(a);
  for (const k of [-1, 1]) { const p: P2[] = [[h * 0.78, 0.004], [h * 0.78, r * 0.16], [h * 0.35, r * 0.24], [h * 0.3, r * 0.42], [h * 0.74, r * 0.52], [h * 0.76, r * 0.57]], d = mesh(turned(p, 28), alloy); if (k < 0) d.rotation.y = Math.PI; g.add(d); for (let i = 0; i < 8; i++) { const o = i / 8 * Math.PI * 2, b = new THREE.Mesh(new THREE.CircleGeometry(r * 0.055, 10), hole); b.position.set(k * h * 0.36, Math.cos(o) * r * 0.33, Math.sin(o) * r * 0.33); b.rotation.y = k * Math.PI / 2; g.add(b); } }
  // Turned about x, but it rolls about z.
  const turn = new THREE.Group(); g.rotation.y = Math.PI / 2; turn.add(g); join(turn); turn.userData.moves = true; return turn;
}
function noseLeg(s: AircraftSpec) {
  const g = new THREE.Group(), r = s.gear.noseR, w = wheel(r, 0.112); g.userData.moves = true; w.position.set(0, r, 0); g.add(w);
  for (const k of [-1, 1]) { g.add(rod(0.02, V(0, r, k * 0.088), V(0.02, r + 0.25, k * 0.078), white, 0.026), rod(0.026, V(0, r, k * 0.07), V(0, r, k * 0.125), alloy)); }
  g.add(rod(0.032, V(0.02, r + 0.245, -0.09), V(0.02, r + 0.245, 0.09), white), rod(0.03, V(0.02, r + 0.25, 0), V(0.045, 0.66, 0), chrome), rod(0.045, V(0.035, 0.56, 0), V(0.05, 0.8, 0), white));
  g.add(rod(0.012, V(-0.02, r + 0.25, 0), V(-0.12, 0.54, 0), alloy), rod(0.012, V(-0.12, 0.54, 0), V(-0.01, 0.6, 0), alloy)); return { g, w: { m: w, r } };
}
function mainLeg(s: AircraftSpec, side: number, under: number) {
  const g = new THREE.Group(), r = s.gear.mainR, z = side * s.track / 2, inb = z - side * 0.15, w = wheel(r, 0.2); w.position.set(0, r, z); g.add(w);
  // Trailing link: a leg down from the wing, an arm back from its foot to the axle, and the shock strut between the arm and the wing.
  g.add(rod(0.05, V(0.36, 0.42, inb), V(0.3, under, inb), white), rod(0.045, V(0.36, 0.42, inb - side * 0.05), V(0.36, 0.42, inb + side * 0.05), alloy), rod(0.036, V(0.36, 0.42, inb), V(0, r, inb), white, 0.046), rod(0.03, V(0, r, inb - side * 0.03), V(0, r, z), alloy), rod(0.022, V(0.1, 0.34, inb), V(0.15, 0.6, inb), chrome), rod(0.036, V(0.14, 0.55, inb), V(0.2, under, inb), alloy));
  const o = z + side * 0.13; g.add(plate([V(0.5, under + 0.02, o), V(0.1, under + 0.02, o), V(0.16, 0.5, o + side * 0.1), V(0.42, 0.5, o + side * 0.1)], 0.018, white)); return { g, w: { m: w, r } };
}

export function buildEncore(s: AircraftSpec): OwnModel {
  const f = new THREE.Group(), h = new Hull(s), flat = panels(s), by = (n: string) => flat.find(p => p.name === n)!, wheels: OwnModel['wheels'] = [];
  f.add(fuselage(h));
  for (const side of [-1, 1]) {
    for (const o of [SCREEN, QUARTER, SIDE]) { const p = soften(o); f.add(pane(h, grow(p, 0.016), side, 0.003, seal), pane(h, p, side, 0.007, glass)); }
    for (const d of CABIN) { const p = oval(h, d); f.add(pane(h, grow(p, 0.014), side, 0.003, seal), pane(h, p, side, 0.007, glass)); }
  }
  const wingMap = gaps([[0.72, 0.11, 0.56], [0.74, 0.57, 0.95]]), stabMap = gaps([[0.66, 0.08, 0.97]]), pod = enginePaint(s), tag = (side: number) => (side < 0 ? 'left' : 'right');
  for (const side of [-1, 1]) {
    const w = by(`${tag(side)} wing`), t = by(`${tag(side)} tailplane`); f.add(blade(w, wingMap), sheath(w, 0.08, 0.32, 0.07, chrome), sheath(w, 0.32, 0.985, 0.06, boot), blade(t, stabMap), sheath(t, 0.06, 0.98, 0.07, boot));
    const e = s.engines, stub: Panel = { name: 'stub', root: { le: { x: e.x + 0.75, y: e.y - 0.06, z: side * 0.45 }, chord: 1.75, thick: 0.13, up: { x: 0, y: 1, z: 0 } }, tip: { le: { x: e.x + 0.6, y: e.y - 0.02, z: side * (e.z - e.r * 0.85) }, chord: 1.5, thick: 0.13, up: { x: 0, y: 1, z: 0 } } }; f.add(blade(stub, white)); f.add(engine(s, side, pod));
    const y = w.root.le.y + s.track / 2 * Math.tan(rad(s.wing.dihedral)), leg = mainLeg(s, side, y); f.add(leg.g); wheels.push(leg.w);
    // Static wicks on the trailing edges.
    for (const [p, ts] of [[w, [0.72, 0.84, 0.95]], [t, [0.7, 0.92]]] as const) for (const q of ts) { const c = cut(p, q), x = c.le.x - c.chord; f.add(rod(0.004, V(x, c.le.y, c.le.z), V(x - 0.1, c.le.y, c.le.z), hole)); }
    // Probe under the chin, nose gear door.
    const p = h.point(0.95, -62, side); f.add(rod(0.014, p, p.clone().add(V(-0.02, -0.09, side * 0.01)), alloy), rod(0.009, p.clone().add(V(-0.03, -0.09, side * 0.01)), p.clone().add(V(0.12, -0.09, side * 0.01)), alloy));
    const x = s.wheelbase; f.add(plate([V(x - 0.42, 0.63, side * 0.13), V(x + 0.1, 0.63, side * 0.13), V(x + 0.04, 0.43, side * 0.23), V(x - 0.38, 0.43, side * 0.23)], 0.014, white));
  }
  fin(by('fin'), h, f);
  // Fairing where the wing passes under the cabin.
  { const a = 5.65, b = 9.75, rows = Array.from({ length: 25 }, (_, i) => { const u = i / 24, k = Math.max(0.01, Math.sin(u * Math.PI) ** 0.42); return Array.from({ length: 33 }, (_, j) => { const o = j / 32 * Math.PI * 2; return V(h.nx - lerp(a, b, u), 0.82 + Math.sin(o) * 0.25 * k, Math.cos(o) * 0.98 * k); }); }); f.add(mesh(skin(rows), green)); }
  // Aerials on the roof and belly, and the red beacon on the fin.
  for (const [d, k, l] of [[4.9, 1, 0.24], [7.2, 1, 0.17], [5.2, -1, 0.16]]) { const r = h.at(d), y = r.y + k * (r.ry - 0.01), x = h.nx - d; f.add(plate([V(x + 0.09, y, 0), V(x - 0.13, y, 0), V(x - 0.16, y + k * l, 0), V(x - 0.06, y + k * l, 0)], 0.018, white)); }
  { const p = by('fin').tip, q = mesh(new THREE.SphereGeometry(0.05, 14, 8), red); q.position.set(p.le.x - p.chord * 0.4, p.le.y + 0.05, 0); f.add(q); }
  const nose = noseLeg(s); wheels.push(nose.w); return { body: join(f), noseGear: join(nose.g), wheels };
}
