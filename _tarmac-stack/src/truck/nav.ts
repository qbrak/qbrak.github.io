import { heading, patchesAt, toWorld, type AircraftSpec, type Obstacle, type Pose, type TugSpec } from '../engine/index.ts';


export interface P2 { x: number; z: number }
/** A convex piece of something standing on the ramp, with the heights it spans. */
export interface Block { pts: P2[]; lo: number; hi: number; id: string }
export interface Standing { id: string; spec: AircraftSpec; pose: Pose }
export const boxAt = (pose: Pose, l: number, w: number): P2[] => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => toWorld({ x: i * l / 2, z: j * w / 2 }, pose));
export function blocksOf(planes: Standing[], obstacles: Obstacle[]): Block[] {
  return [...planes.flatMap(p => patchesAt(p.spec, p.pose).filter(q => q.pts.length > 2).map(q => ({ pts: q.pts, lo: q.lo, hi: q.hi, id: p.id }))),
    ...obstacles.map(o => ({ pts: boxAt({ x: o.x, z: o.z, yaw: o.yaw ?? 0 }, o.w, o.d), lo: 0, hi: o.h, id: o.name }))];
}
const seg = (p: P2, a: P2, b: P2) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t); };
const inside = (p: P2, h: P2[]) => { let s = 0; for (let i = 0; i < h.length; i++) { const a = h[i], b = h[(i + 1) % h.length], c = (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x); if (Math.abs(c) < 1e-9) continue; if (!s) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } return true; };
const cross = (a: P2, b: P2, c: P2, d: P2) => { const o = (p: P2, q: P2, r: P2) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
/** Ground distance between two convex outlines, zero when they overlap. */
export function apart(a: P2[], b: P2[]) {
  if (inside(a[0], b) || inside(b[0], a)) return 0; let d = Infinity;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) { const a2 = a[(i + 1) % a.length], b2 = b[(j + 1) % b.length]; if (cross(a[i], a2, b[j], b2)) return 0; d = Math.min(d, seg(a[i], b[j], b2), seg(b[j], a[i], a2)); }
  return d;
}
/** Closest thing to a truck standing at `pose`. A wing that passes over the roof does not count as near unless it is under `air` metres above it. */
export function truckGap(t: TugSpec, pose: Pose, blocks: Block[], range = 12, only?: string, air = 0.6): { d: number; id: string } {
  const me = boxAt(pose, t.length, t.width), R = Math.hypot(t.length, t.width) / 2; let best = { d: range, id: '' };
  for (const b of blocks) { if (only && b.id !== only || b.lo > t.height + air) continue; let near = Infinity; for (let i = 0; i < b.pts.length; i++) near = Math.min(near, seg(pose, b.pts[i], b.pts[(i + 1) % b.pts.length])); if (near - R > best.d) continue; const d = apart(me, b.pts); if (d < best.d) best = { d, id: b.id }; }
  return best;
}
/** One step of the truck along the ground: rear-axle geometry, `ds` metres forward at a wheel angle. Positive angles turn left. */
export function roll(t: TugSpec, p: Pose, steer: number, ds: number): Pose {
  const k = Math.tan(steer) / t.wheelbase, back = t.wheelbase / 2 - (t.axle ?? 0), h = heading(p.yaw), rx = p.x - h.x * back, rz = p.z - h.z * back, m = heading(p.yaw + k * ds / 2), yaw = p.yaw + k * ds, n = heading(yaw);
  return { x: rx + m.x * ds + n.x * back, z: rz + m.z * ds + n.z * back, yaw };
}
/** Can the truck leave forwards, without backing up? Tries pairs of turns, about 14 m out. Returns the first wheel angle that works best. */
export function wayOut(t: TugSpec, pose: Pose, blocks: Block[], far = 14, room = 0.35): number | null {
  const near = blocks.filter(b => b.lo < t.height + 0.3 && b.pts.some(p => Math.hypot(p.x - pose.x, p.z - pose.z) < far + 16)), fan = [0, 0.25, -0.25, 0.5, -0.5, 0.65, -0.65], step = 0.9; let best: number | null = null, most = 0;
  const go = (p: Pose, s: number, n: number) => { let low = 9; for (let i = 0; i < n && low >= room; i++) { p = roll(t, p, s, step); low = Math.min(low, truckGap(t, p, near, 3, undefined, 0.3).d); } return { p, low }; };
  for (const a of fan) { const u = go(pose, a, 6); if (u.low < room) continue; for (const b of fan) { const v = go(u.p, b, Math.round(far / step) - 6), low = Math.min(u.low, v.low); if (v.low >= room && low > most + 0.3) { best = a; most = low; if (low > 2.5) return best; } } }
  return best;
}

/** Walking and hose distances on the ground from one point, round aircraft, trucks and fences. A person can pass under anything higher than their head. */
export class Field {
  private x0: number; private z0: number; private n: number; private m: number; private d: Float32Array; private from: Int32Array; private shut: Uint8Array;
  constructor(readonly start: P2, blocks: Block[], reach = 24, readonly cell = 0.35, room = 0.28, head = 1.75) {
    const c = cell, n = this.n = this.m = Math.ceil((2 * reach) / c); this.x0 = start.x - reach; this.z0 = start.z - reach; const N = n * n; this.d = new Float32Array(N).fill(Infinity); this.from = new Int32Array(N).fill(-1); this.shut = new Uint8Array(N);
    for (const b of blocks) {
      if (b.lo > head || b.hi < 0.12) continue; const xs = b.pts.map(p => p.x), zs = b.pts.map(p => p.z), i0 = Math.max(0, Math.floor((Math.min(...xs) - room - this.x0) / c)), i1 = Math.min(n - 1, Math.ceil((Math.max(...xs) + room - this.x0) / c)), j0 = Math.max(0, Math.floor((Math.min(...zs) - room - this.z0) / c)), j1 = Math.min(n - 1, Math.ceil((Math.max(...zs) + room - this.z0) / c));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * n + i; if (this.shut[k]) continue; const p = { x: this.x0 + i * c, z: this.z0 + j * c }; let e = inside(p, b.pts) ? 0 : Infinity; for (let q = 0; q < b.pts.length && e > room; q++) e = Math.min(e, seg(p, b.pts[q], b.pts[(q + 1) % b.pts.length])); if (e <= room) this.shut[k] = 1; }
    }
    const s = this.free(start); if (s < 0) return; const wide = c * 1.5, B: number[][] = [[s]]; this.d[s] = 0;
    const N8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
    for (let q = 0; q < B.length; q++) for (const k of B[q] ?? []) { const dk = this.d[k]; if (dk < q * wide - 1e-4) continue; const i = k % n, j = (k - i) / n; for (const [a, b, l] of N8) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= n || z >= n) continue; const t = z * n + x, v = dk + l * c; if (this.shut[t] || v >= this.d[t] - 1e-5) continue; this.d[t] = v; this.from[t] = k; const u = Math.floor(v / wide); (B[u] ??= []).push(t); } }
  }
  private at(k: number): P2 { const i = k % this.n; return { x: this.x0 + i * this.cell, z: this.z0 + ((k - i) / this.n) * this.cell }; }
  /** Nearest open cell. */
  private free(p: P2) { const ci = Math.round((p.x - this.x0) / this.cell), cj = Math.round((p.z - this.z0) / this.cell); let best = -1, bd = Infinity; for (let r = 0; r < 7 && best < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const x = ci + i, z = cj + j; if (Math.max(Math.abs(i), Math.abs(j)) !== r || x < 0 || z < 0 || x >= this.n || z >= this.n || this.shut[z * this.n + x]) continue; const d = i * i + j * j; if (d < bd) { bd = d; best = z * this.n + x; } } return best; }
  private open(a: P2, b: P2) { const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / (this.cell * 0.5)); for (let i = 1; i < n; i++) { const x = Math.round((a.x + (b.x - a.x) * i / n - this.x0) / this.cell), z = Math.round((a.z + (b.z - a.z) * i / n - this.z0) / this.cell); if (this.shut[z * this.n + x]) return false; } return true; }
  /** Way from the start to `p`, pulled tight, or null when there is none. */
  path(p: P2): P2[] | null {
    let k = this.free(p); if (k < 0 || !Number.isFinite(this.d[k])) return null; const raw: P2[] = [p]; while (k >= 0) { raw.push(this.at(k)); k = this.from[k]; } raw.push(this.start); raw.reverse();
    const out = [raw[0]]; let i = 0; while (i < raw.length - 1) { let j = raw.length - 1; while (j > i + 1 && !this.open(raw[i], raw[j])) j = j - i > 24 ? j - 6 : j - 1; out.push(raw[j]); i = j; } return out;
  }
  length(p: P2) { const q = this.path(p); return q ? lengthOf(q) : Infinity; }
}
export const lengthOf = (q: P2[]) => { let l = 0; for (let i = 1; i < q.length; i++) l += Math.hypot(q[i].x - q[i - 1].x, q[i].z - q[i - 1].z); return l; };
/** Point `s` metres along a path, and the direction of travel there. */
export function along(q: P2[], s: number) { for (let i = 1; i < q.length; i++) { const l = Math.hypot(q[i].x - q[i - 1].x, q[i].z - q[i - 1].z); if (s <= l || i === q.length - 1) { const t = l ? Math.min(1, s / l) : 0; return { x: q[i - 1].x + (q[i].x - q[i - 1].x) * t, z: q[i - 1].z + (q[i].z - q[i - 1].z) * t, yaw: Math.atan2(-(q[i].z - q[i - 1].z), q[i].x - q[i - 1].x) }; } s -= l; } return { ...q[0], yaw: 0 }; }
