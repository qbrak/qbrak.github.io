import { AIRCRAFT, CART, wrap, toWorld, type Pose } from '../engine/index.ts';
import { fillersOf, gradeFor } from './fillers.ts';
import { YARDS, type Job } from './jobs.ts';
import { Field, blocksOf, lengthOf, roll, truckGap, wayOut, type Block } from '../truck/nav.ts';
import { TRUCKS, type Grade, type TruckSpec } from './trucks.ts';

/** Hose used from the reel to a cap: along the ground, and up to the wing. */
export const RISE = 1.6;
/** Parked closer than this to any aircraft is too close: 10 ft. */
export const KEEP_OFF = 3;
export const outlet = (t: TruckSpec, p: Pose, end: 'reel' | 'bond' = 'reel') => toWorld({ x: t[end].x - 0.7, z: t[end].z }, p);
export function hoseTo(t: TruckSpec, p: Pose, type: string, plane: Pose, blocks: Block[]) {
  const f = new Field(outlet(t, p), blocks, t.hose + 2); return Object.fromEntries(fillersOf(AIRCRAFT[type]).map(q => { const w = f.path(toWorld(q.stand, plane)); return [q.key, w ? lengthOf(w) + RISE : Infinity]; })) as Record<string, number>;
}
export const gradeOf = (q: Job['planes'][number]): Grade => q.grade ?? gradeFor(q.type);
export const standing = (j: Job) => j.planes.map(q => ({ id: q.id, spec: AIRCRAFT[q.type] ?? CART, pose: q.pose }));
export const truckBox = (g: Grade, p: Pose) => ({ name: TRUCKS[g].name, x: p.x, z: p.z, yaw: p.yaw, w: TRUCKS[g].length, d: TRUCKS[g].width, h: TRUCKS[g].height });
export const fences = () => (Object.values(YARDS)).map(y => ({ name: 'the fence', x: y.fence.x, z: y.fence.z, yaw: y.fence.yaw, w: 0.5, d: y.fence.w, h: 2 }));
/** Search over truck positions with forward moves only. */
export function planJob(job: Job, order: number, start?: Pose, extra: Parameters<typeof blocksOf>[1] = [], squeezeBy = 1.15) {
  const o = job.orders[order], plane = job.planes.find(q => q.id === o.plane)!, g = gradeOf(plane), t = TRUCKS[g], from = start ?? YARDS[g].pose, blocks = blocksOf(standing(job), [...fences(), ...(job.walls ?? []), ...extra]), low = blocks.filter(b => b.lo < t.height + 0.3);
  const room = squeezeBy, step = 0.8, A = 48, key = (p: Pose) => `${Math.round(p.x / 0.8)},${Math.round(p.z / 0.8)},${((Math.round(p.yaw / (2 * Math.PI) * A) % A) + A) % A}`, goal = plane.pose;
  interface Node { p: Pose; g: number; f: number; up: Node | null; s: number; low: number }
  const heap: Node[] = [], put = (n: Node) => { heap.push(n); let i = heap.length - 1; while (i) { const u = (i - 1) >> 1; if (heap[u].f <= heap[i].f) break; [heap[u], heap[i]] = [heap[i], heap[u]]; i = u; } }, get = () => { const r = heap[0], l = heap.pop()!; if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c].f < heap[m].f) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
  const h = (p: Pose) => Math.max(0, Math.hypot(p.x - goal.x, p.z - goal.z) - 9), seen = new Set<string>(); put({ p: from, g: 0, f: h(from), up: null, s: 0, low: 9 });
  for (let n = 0; heap.length && n < 120000; n++) {
    const q = get(), k = key(q.p); if (seen.has(k)) continue; seen.add(k);
    const d = Math.hypot(q.p.x - goal.x, q.p.z - goal.z);
    if (d < t.hose + 6 && truckGap(t, q.p, blocks, 9).d >= KEEP_OFF + 0.35) { const spare = Math.min(...Object.values(hoseTo(t, q.p, plane.type, goal, [...blocks, ...blocksOf([], [truckBox(g, q.p)])])).map(v => t.hose - v)); if (spare > 0.4 && wayOut(t, q.p, blocks) !== null) { const path: Pose[] = []; let squeeze = 9; for (let c: Node | null = q; c; c = c.up) { path.unshift(c.p); squeeze = Math.min(squeeze, c.low); } return { path, spot: q.p, gap: truckGap(t, q.p, blocks, 9).d, hose: hoseTo(t, q.p, plane.type, goal, [...blocks, ...blocksOf([], [truckBox(g, q.p)])]), squeeze }; } }
    for (const s of [0, 0.3, -0.3, 0.6, -0.6]) { const p = roll(t, q.p, s, step); if (Math.abs(p.x) > 60 || Math.abs(p.z) > 60) continue; if (seen.has(key(p))) continue; const c = truckGap(t, p, low, 4, undefined, 0.3).d; if (c < room) continue; const cost = q.g + step + Math.abs(s) * 0.2 + Math.abs(s - q.s) * 0.3 + Math.max(0, 1.6 - c) * 0.8; put({ p: { ...p, yaw: wrap(p.yaw) }, g: cost, f: cost + h(p) * 1.4, up: q, s, low: c }); }
  } return null;
}
