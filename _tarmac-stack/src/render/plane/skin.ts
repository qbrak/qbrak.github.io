import * as THREE from 'three';
import { fuselageRings, noseX, ringAngle, ringPoint, type AircraftSpec, type Ring } from '../../engine/index.ts';
import { V, dark, finish, glass, mesh, metal, seal, std, surface } from './parts.ts';

/**
 * A corner of a window, measured off a drawing. d is metres aft of the nose tip.
 * [d, y] reads a side view: y is the height above the ground.
 * [d, z, 'top'] reads a top view or, near the centre line, a front view: z is the distance from the centre line, on the upper skin.
 */
export type Corner = [d: number, y: number] | [d: number, z: number, from: 'top'];
/** One window pane, three corners or more, going round. It is mirrored to the other side unless `one` is set. */
export interface Pane { at: Corner[]; /** Corner radius, metres. */ round?: number; /** Width of the dark seal round it. */ rim?: number; one?: boolean }

/** The outside of a body made of rings: finds points on it, so that windows, doors and gear bays follow its curve. */
export class Skin {
  constructor(readonly rings: Ring[], readonly nose: number) {}
  static of(s: AircraftSpec) { return new Skin(fuselageRings(s, 22, 8), noseX(s)); }
  at(d: number): Ring {
    const x = this.nose - d, r = this.rings; let i = 0; while (i < r.length - 2 && r[i + 1].x > x) i++;
    const a = r[i], b = r[i + 1], t = Math.min(1, Math.max(0, (a.x - x) / Math.max(1e-6, a.x - b.x))), mix = (p = 0, q = 0) => p + (q - p) * t;
    return { x, y: mix(a.y, b.y), ry: mix(a.ry, b.ry), rz: mix(a.rz, b.rz), bulge: mix(a.bulge, b.bulge), square: mix(a.square ?? 2, b.square ?? 2), crown: mix(a.crown ?? a.square ?? 2, b.crown ?? b.square ?? 2) };
  }
  top(d: number) { const r = this.at(d); return r.y + r.ry; }
  bottom(d: number) { const r = this.at(d); return r.y - r.ry; }
  /** Point on the skin at an angle round the ring, `off` metres proud of it. */
  point(d: number, a: number, off = 0) {
    const at = (e: number, b: number) => { const r = this.at(e), p = ringPoint(r, b); return V(this.nose - e, p.y, p.z); }, p = at(d, a); if (!off) return p;
    const h = 0.03, k = 0.03, n = at(d + h, a).sub(at(d - h, a)).cross(at(d, a + k).sub(at(d, a - k))).normalize(); const r = this.at(d); if (n.dot(V(0, p.y - r.y, p.z)) < 0) n.negate(); return p.addScaledVector(n, off);
  }
  angle(c: Corner) { const r = this.at(c[0]); return c.length === 3 ? Math.acos(Math.max(-1, Math.min(1, Math.sign(c[1]) * Math.abs(c[1] / r.rz) ** ((r.crown ?? r.square ?? 2) / 2)))) : ringAngle(r, c[1]); }
  corner(c: Corner) { return this.point(c[0], this.angle(c)); }
  /** Nearest skin point to a point that is roughly on it, keeping its distance from the nose. */
  snap(p: THREE.Vector3, off: number) {
    const d = this.nose - p.x, r = this.at(d), b = r.y + (r.bulge ?? 0) * r.ry, up = p.y > b ? 1 - (r.bulge ?? 0) : 1 + (r.bulge ?? 0), e = ((p.y > b ? r.crown : undefined) ?? r.square ?? 2) / 2, s = (v: number) => Math.sign(v) * Math.abs(v) ** e;
    return this.point(d, Math.atan2(s((p.y - b) / (r.ry * up)), s(p.z / r.rz)), off);
  }
}

/** A closed outline with its corners rounded off. `grow` pushes every edge outward. */
function outline(c: THREE.Vector3[], round: number, grow: number) {
  const n = c.length, mid = c.reduce((a, p) => a.add(p), V(0, 0, 0)).divideScalar(n), nor = V(0, 0, 0); for (let i = 0; i < n; i++) nor.add(c[i].clone().sub(mid).cross(c[(i + 1) % n].clone().sub(mid))); nor.normalize();
  const out = c.map((p, i) => { const a = p.clone().sub(c[(i + n - 1) % n]).normalize(), b = c[(i + 1) % n].clone().sub(p).normalize(), na = a.clone().cross(nor), nb = b.clone().cross(nor), m = na.clone().add(nb), k = grow / Math.max(0.35, (1 + na.dot(nb)) / 1); return p.clone().addScaledVector(m, k); });
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const p = out[i], a = out[(i + n - 1) % n], b = out[(i + 1) % n], la = p.distanceTo(a), lb = p.distanceTo(b), r = Math.min(round + grow, la * 0.45, lb * 0.45), s = p.clone().lerp(a, r / la), e = p.clone().lerp(b, r / lb);
    for (let j = 0; j <= 4; j++) { const t = j / 4; pts.push(s.clone().multiplyScalar((1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(e, t * t)); }
    /* Counted on the outline as given, so that a grown one and a shrunk one have the same points and `patch` can join them. */ const L = c[i].distanceTo(c[(i + 1) % n]), m = Math.ceil(Math.max(0, L - 2 * Math.min(round, c[i].distanceTo(c[(i + n - 1) % n]) * 0.45, L * 0.45)) / 0.15), nx = b.clone().lerp(p, Math.min(round + grow, lb * 0.45) / lb); for (let j = 1; j < m; j++) pts.push(e.clone().lerp(nx, j / m));
  }
  return pts;
}
/** A patch of skin inside an outline, standing `off` metres proud. `inner` cuts a hole, leaving a band. */
export function patch(skin: Skin, line: THREE.Vector3[], off: number, inner?: THREE.Vector3[], step = 0.15) {
  const pos: number[] = [], idx: number[] = [], n = line.length, mid = line.reduce((a, p) => a.add(p), V(0, 0, 0)).divideScalar(n), put = (p: THREE.Vector3) => { const q = skin.snap(p, off); pos.push(q.x, q.y, q.z); };
  const size = Math.max(...line.map(p => p.distanceTo(mid))), rings = inner ? 1 : Math.max(1, Math.ceil(size / step));
  if (inner) { line.forEach(put); inner.forEach(put); } else { for (let j = rings; j > 0; j--) for (const p of line) put(mid.clone().lerp(p, j / rings)); put(mid); }
  for (let j = 0; j < (inner ? 1 : rings - 1); j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, b, a + n, b, b + n, a + n); }
  if (!inner) for (let i = 0; i < n; i++) idx.push((rings - 1) * n + i, (rings - 1) * n + (i + 1) % n, rings * n);
  // Face outward.
  const at = (i: number) => V(pos[idx[i] * 3], pos[idx[i] * 3 + 1], pos[idx[i] * 3 + 2]), f = V(0, 0, 0); for (let i = 0; i < idx.length; i += 3) f.add(at(i + 1).sub(at(i)).cross(at(i + 2).sub(at(i))));
  const r = skin.at(skin.nose - mid.x); if (f.dot(skin.snap(mid, 0.5).sub(skin.snap(mid, 0))) < 0) idx.reverse(); void r;
  return surface(pos, idx);
}
const flip = (l: THREE.Vector3[]) => l.map(p => V(p.x, p.y, -p.z));
/** Glass panes with a dark seal round each. */
export function panes(skin: Skin, list: Pane[], rimMat: THREE.Material = seal, clear: THREE.Material = glass) {
  const g = new THREE.Group();
  for (const p of list) {
    const c = p.at.map(q => skin.corner(q)), rim = p.rim ?? 0.02, a = outline(c, p.round ?? 0.05, 0), b = outline(c, p.round ?? 0.05, rim);
    for (const k of p.one ? [1] : [1, -1]) { const f = k > 0 ? (l: THREE.Vector3[]) => l : flip, q = mesh(patch(skin, f(a), 0.012), clear), r = mesh(patch(skin, f(b), 0.007), rimMat); q.castShadow = r.castShadow = false; g.add(r, q); }
  }
  return g;
}
/** Rounded rectangle on the side of the body: centre, width along the body, height. `one`: 1 is right, -1 is left. `cuts` splits the long edges so that a big door follows the curve of the body. */
function rect(skin: Skin, d: number, y: number, w: number, h: number, round: number, side: 1 | -1, corners = 2, cuts = 1) {
  const pts: THREE.Vector3[] = [], r = Math.min(round, w / 2, h / 2);
  const put = (e: number, v: number) => { const q = skin.corner([e, v]); q.z *= side; pts.push(q); };
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) { for (let j = 0; j <= corners; j++) { const a = (a0 + j / corners) * Math.PI / 2; put(d + sx * (w / 2 - r) + Math.cos(a) * r, y + sy * (h / 2 - r) + Math.sin(a) * r); } for (let j = 1; j < cuts; j++) { const t = 1 - 2 * j / cuts; if (sx === sy) put(d + sx * (w / 2 - r) * t, y + sy * h / 2); else put(d + sx * w / 2, y + sy * (h / 2 - r) * t); } }
  return pts;
}
export interface Row { from: number; to: number; pitch: number; w: number; h: number; y: number; /** Shares of a full circle: 1 is oval, 0.4 a rounded rectangle. */ round?: number; /** Window numbers left out, counted from 0. */ skip?: number[]; /** Height change per metre aft, for a cabin that is not level. */ rise?: number; /** Finer corners, for round portholes. */ smooth?: boolean; /** Bends the panes to a tightly curved body, which would poke through flat ones. */ domed?: boolean }
/** A row of cabin windows, each a pane in a pale frame. */
export function windows(skin: Skin, row: Row, frame: THREE.Material, clear: THREE.Material = glass) {
  const g = new THREE.Group(), n = Math.round((row.to - row.from) / row.pitch);
  for (let i = 0; i <= n; i++) {
    if (row.skip?.includes(i)) continue; const d = row.from + i * row.pitch, y = row.y + (row.rise ?? 0) * (d - row.from), r = (row.round ?? 0.9) * Math.min(row.w, row.h) / 2, e = Math.max(0.015, row.w * 0.1);
    for (const side of [1, -1] as const) { const q = mesh(patch(skin, rect(skin, d, y, row.w, row.h, r, side, row.smooth ? 4 : 2), 0.010, undefined, row.domed ? 0.1 : undefined), clear), f = mesh(patch(skin, rect(skin, d, y, row.w + 2 * e, row.h + 2 * e, r + e, side, row.smooth ? 4 : 2), 0.005, undefined, row.domed ? 0.1 : undefined), frame); q.castShadow = f.castShadow = false; g.add(f, q); }
  }
  return g;
}
export interface Door { d: number; y: number; w: number; h: number; round?: number; side?: 1 | -1; /** Corners, for a door that is not a rectangle. d, y, w and h are then not used. */ at?: Corner[] }
/** Width of the gap round a door, m. */ const GAP = 0.008; /** Half shade: seen from afar the slots blend into the paint. */ const slot = finish(std('#5d6165', 0.8), 'plain');
/** Upright cooling slots pressed into both sides of the nose: centre, how many, the space between them, and their height. */
export interface Louvres { d: number; y: number; n: number; pitch: number; h: number }
export function louvres(skin: Skin, q: Louvres) {
  const g = new THREE.Group(); for (const side of [1, -1] as const) for (let i = 0; i < q.n; i++) { const d = q.d + (i - (q.n - 1) / 2) * q.pitch; for (const [e, w, off, mat] of [[d, q.pitch * 0.4, 0.0085, slot]] as const) { const m = mesh(patch(skin, rect(skin, e, q.y, w, q.h, w * 0.45, side, 1, 4), off), mat); m.castShadow = false; g.add(m); } }
  return g;
}
/** The gap round a door or hatch: d and y are its centre. */
export function door(skin: Skin, q: Door, mat: THREE.Material) {
  if (q.at) { const c = q.at.map(p => skin.corner(p)), g = new THREE.Group(); for (const side of q.side ? [q.side] : [1, -1]) { const f = side > 0 ? (l: THREE.Vector3[]) => l : flip, m = mesh(patch(skin, f(outline(c, q.round ?? 0.1, 0)), 0.0063, f(outline(c, q.round ?? 0.1, -GAP))), mat); m.castShadow = false; g.add(m); } return g; }
  const g = new THREE.Group(), r = q.round ?? 0.12, cuts = Math.max(1, Math.ceil(Math.max(q.w, q.h) / 0.2)); for (const side of q.side ? [q.side] : [1, -1] as const) { const m = mesh(patch(skin, rect(skin, q.d, q.y, q.w, q.h, r, side, 3, cuts), 0.0063, rect(skin, q.d, q.y, q.w - 2 * GAP, q.h - 2 * GAP, r - GAP, side, 3, cuts)), mat); m.castShadow = false; g.add(m); } return g;
}
/** A dark opening in the belly, from d0 to d1 and w wide. */
export function bay(skin: Skin, d0: number, d1: number, w: number, mat: THREE.Material) {
  const line: THREE.Vector3[] = [], n = 8, low = (d: number, z: number) => { const r = skin.at(d), b = Math.acos(Math.min(1, Math.abs(z) / r.rz)); return skin.point(d, z < 0 ? -(Math.PI - b) : -b); };
  for (let i = 0; i <= n; i++) line.push(low(d0 + (d1 - d0) * i / n, w / 2)); for (let i = n; i >= 0; i--) line.push(low(d0 + (d1 - d0) * i / n, -w / 2));
  const m = mesh(patch(skin, line, 0.006), mat); m.castShadow = false; return m;
}
/** Handle of a door: a dish let into the skin with a lever in it. Hatches get a row of flush latches instead. */
export function handle(skin: Skin, q: Door) {
  const g = new THREE.Group(); if (q.at) return g; const small = q.h < 0.6, tall = q.h > 0.9;
  const pad = (d: number, y: number, w: number, h: number, side: 1 | -1, off: number, mat: THREE.Material) => { const m = mesh(patch(skin, rect(skin, d, y, w, h, Math.min(w, h) * 0.4, side), off), mat); m.castShadow = false; g.add(m); };
  for (const side of q.side ? [q.side] : [1, -1] as const) {
    if (small) for (const k of [-0.3, 0.3]) pad(q.d + k * q.w, q.y - q.h * 0.4, 0.07, 0.03, side, 0.007, metal);
    else { const d = q.d + q.w / 2 - 0.16, y = q.y - (q.h > 1.2 ? 0.02 : q.h * 0.27); pad(d, y, 0.2, 0.085, side, 0.006, dark); pad(d - 0.01, y, 0.15, 0.032, side, 0.014, metal); for (const k of tall ? [-0.32, 0.32] : [-0.25, 0.25]) pad(q.d - q.w / 2 - 0.012, q.y + k * q.h, 0.03, 0.09, side, 0.009, metal); }
  }
  return g;
}
