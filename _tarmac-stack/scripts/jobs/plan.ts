/**
 * Path planning for the rush call solver: a lattice search over the towed rig (aircraft pose and nose wheel angle) and over the
 * bare tug, against the same height-aware outlines the game uses. Runs in Node only; nothing here ships in the page.
 */
import { AIRCRAFT, TUGS, headX, patches, rad, wrap, type AircraftSpec, type Obstacle, type Pose, type TugSpec, type Zone } from '../../src/engine/index.ts';

type P2 = { x: number; z: number };
export interface Poly { p: Float64Array; lo: number; hi: number; cx: number; cz: number; r: number }
const AIR = 0.12;
const poly = (pts: P2[], lo: number, hi: number, grow = 0): Poly => {
  let cx = 0, cz = 0; for (const q of pts) { cx += q.x; cz += q.z; } cx /= pts.length; cz /= pts.length; const p = new Float64Array(pts.length * 2); let r = 0;
  pts.forEach((q, i) => { const d = Math.hypot(q.x - cx, q.z - cz) || 1; p[2 * i] = q.x + (q.x - cx) / d * grow; p[2 * i + 1] = q.z + (q.z - cz) / d * grow; r = Math.max(r, Math.hypot(p[2 * i] - cx, p[2 * i + 1] - cz)); });
  return { p, lo: lo - (grow ? AIR : 0), hi: hi + (grow ? AIR : 0), cx, cz, r };
};
/** Grows a convex outline by `m` on every side (corner offset, so thin wings really gain width). */
function inflate(pts: P2[], m: number): P2[] { if (!m) return pts; const out: P2[] = []; for (const q of pts) for (let k = 0; k < 8; k++) out.push({ x: q.x + Math.cos(k * Math.PI / 4) * m, z: q.z + Math.sin(k * Math.PI / 4) * m }); return hull(out); }
function hull(pts: P2[]): P2[] {
  const s = [...pts].sort((a, b) => a.x - b.x || a.z - b.z), half = (l: P2[]) => { const o: P2[] = []; for (const p of l) { while (o.length > 1 && (o[o.length - 1].x - o[o.length - 2].x) * (p.z - o[o.length - 2].z) - (o[o.length - 1].z - o[o.length - 2].z) * (p.x - o[o.length - 2].x) <= 1e-9) o.pop(); o.push(p); } o.pop(); return o; };
  return [...half(s), ...half([...s].reverse())];
}
const cross = (a: Float64Array, b: Float64Array) => {
  const n = a.length; for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n, nx = a[j + 1] - a[i + 1], nz = a[i] - a[j]; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (let k = 0; k < n; k += 2) { const d = a[k] * nx + a[k + 1] * nz; if (d < a0) a0 = d; if (d > a1) a1 = d; } for (let k = 0; k < b.length; k += 2) { const d = b[k] * nx + b[k + 1] * nz; if (d < b0) b0 = d; if (d > b1) b1 = d; }
    if (a1 < b0 || b1 < a0) return true;
  } return false;
};
export const hits = (a: Poly, b: Poly) => a.lo < b.hi && b.lo < a.hi && (a.cx - b.cx) ** 2 + (a.cz - b.cz) ** 2 < (a.r + b.r) ** 2 && !cross(a.p, b.p) && !cross(b.p, a.p);
export const anyHit = (a: Poly[], b: Poly[]) => { for (const p of a) for (const q of b) if (hits(p, q)) return true; return false; };
export const move = (s: Poly[], o: Pose): Poly[] => { const c = Math.cos(o.yaw), k = -Math.sin(o.yaw); return s.map(q => { const p = new Float64Array(q.p.length); for (let i = 0; i < p.length; i += 2) { p[i] = o.x + c * q.p[i] - k * q.p[i + 1]; p[i + 1] = o.z + k * q.p[i] + c * q.p[i + 1]; } return { p, lo: q.lo, hi: q.hi, cx: o.x + c * q.cx - k * q.cz, cz: o.z + k * q.cx + c * q.cz, r: q.r }; }); };
const shapes = new Map<string, Poly[]>();
/** An aircraft's pieces in its own frame, grown sideways by `m`. */
export const shape = (type: string, m = 0) => { const k = `${type} ${m}`; let s = shapes.get(k); if (!s) shapes.set(k, s = patches(AIRCRAFT[type]).map(p => poly(inflate(p.pts, m), p.lo - (m ? AIR : 0), p.hi + (m ? AIR : 0)))); return s; };
export const tugShape = (t: TugSpec, m = 0) => { const a = t.length / 2 + 0.15, b = t.width / 2; return [poly(inflate([{ x: -a, z: -b }, { x: a, z: -b }, { x: a, z: b }, { x: -a, z: b }], m), 0.3, t.height + AIR)]; };
export const wallPoly = (o: Obstacle): Poly => { const c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0); return poly([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: o.x + i * o.w / 2 * c + j * o.d / 2 * s, z: o.z - i * o.w / 2 * s + j * o.d / 2 * c })), o.lo ?? 0, o.h); };
export const at = (type: string, p: Pose, m = 0) => move(shape(type, m), p);

export interface Node { x: number; z: number; yaw: number; /** Nose wheel (rig) or front wheel (tug). */ d: number; /** Direction of the move that led here: 1 nose first. */ dir: number }
export interface Bounds { x0: number; x1: number; z0: number; z1: number }
interface Cfg { L: number; max: number; levels: number; step: number; polys: (n: Node) => Poly[]; /** One rough outline round all of them, to skip most of the work. */ rough?: (n: Node) => Poly[]; flip: number; turn: number; lead?: number }
class Heap { private a: number[] = []; constructor(private k: Float64Array) {} get size() { return this.a.length; }
  push(i: number) { const { a, k } = this; a.push(i); let c = a.length - 1; while (c) { const p = (c - 1) >> 1; if (k[a[p]] <= k[a[c]]) break; [a[p], a[c]] = [a[c], a[p]]; c = p; } }
  pop() { const { a, k } = this, t = a[0], e = a.pop()!; if (a.length) { a[0] = e; let p = 0; for (;;) { let c = 2 * p + 1; if (c >= a.length) break; if (c + 1 < a.length && k[a[c + 1]] < k[a[c]]) c++; if (k[a[p]] <= k[a[c]]) break; [a[p], a[c]] = [a[c], a[p]]; p = c; } } return t; } }
const CELL = 0.7, TURN = rad(6);
function search(c: Cfg, from: Pose & { d?: number }, goal: (n: Node) => boolean, h: (n: Node) => number, solid: Poly[], b: Bounds, dirs: number[], cap: number): Node[] | null {
  const N = cap * 2 + 16, g = new Float64Array(N), f = new Float64Array(N), nodes: Node[] = [], from_: number[] = [], heap = new Heap(f), seen = new Map<number, number>(), shut = new Uint8Array(N), dl = c.max / c.levels;
  const key = (n: Node) => (((Math.round((n.x - b.x0) / CELL) * 4001 + Math.round((n.z - b.z0) / CELL)) * 64 + ((Math.round(n.yaw / TURN) % 60) + 60) % 60) * 16 + Math.round(n.d / dl) + c.levels) * 3 + n.dir + 1;
  const add = (n: Node, cost: number, p: number) => { const k = key(n), o = seen.get(k); if (o !== undefined && (shut[o] || g[o] <= cost)) return; if (nodes.length >= N - 1) return; const i = nodes.length; nodes.push(n); from_.push(p); g[i] = cost; f[i] = cost + 1.2 * h(n); seen.set(k, i); heap.push(i); };
  const blocked = (n: Node) => { if (!c.rough) return anyHit(c.polys(n), solid); const r = c.rough(n), near = solid.filter(q => r.some(p => hits(p, q))); return near.length > 0 && anyHit(c.polys(n), near); };
  add({ x: from.x, z: from.z, yaw: from.yaw, d: Math.round((from.d ?? 0) / dl) * dl, dir: 0 }, 0, -1); let done = 0;
  while (heap.size && done < cap) {
    const i = heap.pop(); if (shut[i]) continue; const n = nodes[i]; if (seen.get(key(n)) !== i) continue; shut[i] = 1; done++;
    if (goal(n)) { const out: Node[] = []; for (let j = i; j >= 0; j = from_[j]) out.push(nodes[j]); return out.reverse(); }
    for (const dir of dirs) for (let q = -1; q <= 1; q++) {
      const d = n.d + q * dl; if (Math.abs(d) > c.max + 1e-6 || q && c.lead && (g[i] < c.lead || n.dir !== dir)) continue; // Straight for a moment after setting off or turning back: the tug has to get to the side of the bar first.
      let { x, z, yaw } = n, ok = true; const M = 3, s = c.step / M;
      for (let m = 1; m <= M && ok; m++) { const e = n.d + (d - n.d) * (m - 0.5) / M, ds = s * dir, w = Math.tan(e) / c.L * ds; x += Math.cos(yaw + w / 2) * ds; z -= Math.sin(yaw + w / 2) * ds; yaw += w; if (m === 2) continue; if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1 || blocked({ x, z, yaw, d: e, dir })) ok = false; }
      if (ok) add({ x, z, yaw, d, dir }, g[i] + c.step * (1 + 0.25 * Math.abs(d) / c.max) + c.turn * Math.abs(q) + (n.dir && n.dir !== dir ? c.flip : 0), i);
    }
  }
  spent.nodes = done; return null;
}
/** How far the last search that found nothing got. */ export const spent = { nodes: 0 };
/** The aircraft with a tug on its bar. Direction 1 is nose first, which is the tug pulling. */
export function rigPath(type: string, tug: TugSpec, from: Pose & { d?: number }, goal: (n: Node, body: () => Poly[]) => boolean, h: (n: Node) => number, solid: Poly[], b: Bounds, o: { margin?: number; dirs?: number[]; cap?: number; /** Share of the tow limit the path may use. */ share?: number } = {}) {
  const s = AIRCRAFT[type], m = o.margin ?? 0.3, body = shape(type, m), t = tugShape(tug, 0.25), far = s.towbar.length + tug.length / 2 + 0.12, H = headX(s), tri = !!s.taildragger;
  if (tri) throw new Error('Taildraggers are not planned for');
  const max = Math.min(rad(s.maxTowAngle) * (o.share ?? 0.62), rad(33)), levels = Math.max(1, Math.round(max / rad(5.5)));
  const polys = (n: Node) => { const w = n.yaw + n.d; return [...move(body, n), ...move(t, { x: n.x + Math.cos(n.yaw) * H + Math.cos(w) * far, z: n.z - Math.sin(n.yaw) * H - Math.sin(w) * far, yaw: w })]; };
  const all = body.flatMap(q => Array.from({ length: q.p.length / 2 }, (_, i) => ({ x: q.p[2 * i], z: q.p[2 * i + 1] }))), shell = [poly(hull(all), Math.min(...body.map(q => q.lo)), Math.max(...body.map(q => q.hi)))];
  const rough = (n: Node) => { const w = n.yaw + n.d; return [...move(shell, n), ...move(t, { x: n.x + Math.cos(n.yaw) * H + Math.cos(w) * far, z: n.z - Math.sin(n.yaw) * H - Math.sin(w) * far, yaw: w })]; };
  return search({ L: s.wheelbase, max, levels, step: 1.1, polys, rough, flip: 6, turn: 0.35, lead: 2.5 }, from, n => goal(n, () => move(body, n)), h, solid, b, o.dirs ?? [1, -1], o.cap ?? 60000);
}
export const rigSweep = (type: string, tug: TugSpec, path: Node[], m = 0.3): Poly[] => { const s = AIRCRAFT[type], far = s.towbar.length + tug.length / 2 + 0.12, H = headX(s), t = tugShape(tug, m); return path.flatMap(n => { const w = n.yaw + n.d; return [...move(shape(type, m), n), ...move(t, { x: n.x + Math.cos(n.yaw) * H + Math.cos(w) * far, z: n.z - Math.sin(n.yaw) * H - Math.sin(w) * far, yaw: w })]; }); };
/** The tug on its own. The pose is its middle; turning is about the rear axle. */
export function tugPath(tug: TugSpec, from: Pose, to: Pose, solid: Poly[], b: Bounds, cap = 90000, margin = 0.25) {
  const s = tugShape(tug, margin), back = tug.wheelbase / 2, polys = (n: Node) => move(s, { x: n.x + Math.cos(n.yaw) * back, z: n.z - Math.sin(n.yaw) * back, yaw: n.yaw }), rear = (p: Pose) => ({ x: p.x - Math.cos(p.yaw) * back, z: p.z + Math.sin(p.yaw) * back, yaw: p.yaw }), e = rear(to);
  const p = search({ L: tug.wheelbase, max: rad(30), levels: 2, step: 0.9, polys, flip: 4, turn: 0.2 }, rear(from), n => Math.hypot(n.x - e.x, n.z - e.z) < 0.75 && Math.abs(wrap(n.yaw - e.yaw)) < rad(7), n => Math.hypot(n.x - e.x, n.z - e.z) * 1.15 + Math.abs(wrap(n.yaw - e.yaw)) * 1.2, solid, b, [1, -1], cap);
  return p?.map(n => ({ ...n, x: n.x + Math.cos(n.yaw) * back, z: n.z - Math.sin(n.yaw) * back })) ?? null;
}
/** The bar left lying in front of a parked aircraft. */
export const barPoly = (type: string, p: Pose, steer: number): Poly => { const s = AIRCRAFT[type], H = headX(s), w = p.yaw + steer, x = p.x + Math.cos(p.yaw) * H, z = p.z - Math.sin(p.yaw) * H, L = s.towbar.length, c = Math.cos(w), k = -Math.sin(w); return poly([[0, -0.1], [L + 0.1, -0.1], [L + 0.1, 0.1], [0, 0.1]].map(([u, v]) => ({ x: x + c * u - k * v, z: z + k * u + c * v })), 0, 1); };
/** Ground to keep off while a plane waits there, whatever the heights. */
export const footprint = (type: string, p: Pose, m = 0.8): Poly[] => at(type, p, m).filter(q => q.r > 0.4).map(q => ({ ...q, lo: 0, hi: 20 }));
export const outside = (polys: Poly[], z: number) => polys.every(q => { for (let i = 1; i < q.p.length; i += 2) if (q.p[i] < z) return false; return true; });
export const within = (polys: Poly[], z: Zone, slack = 0) => polys.every(q => { for (let i = 0; i < q.p.length; i += 2) if (Math.abs(q.p[i] - z.x) > z.w / 2 - slack || Math.abs(q.p[i + 1] - z.z) > z.d / 2 - slack) return false; return true; });
export { TUGS };
export type { AircraftSpec };
