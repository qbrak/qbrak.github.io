/**
 * Works out the light in the lobby and writes src/lobby/light.ts. Run it after every change to src/lobby/room.ts:
 *   scripts/run-ts.sh tools/lobby/bake.ts
 * Each point gets three numbers: lamps, daylight and fire, with two bounces, so the game can mix them for any time of day without lights or shadows.
 */
import { writeFileSync } from 'node:fs';
import { DAY, LAMPS, room } from '../../src/lobby/room.ts';
import { pack } from '../../src/lobby/pack.ts';

const RAYS = 128, b = room(), pos: number[] = [], nor: number[] = [], alb: number[] = [], tri: number[] = [], fine: boolean[] = [];
for (const [m, p] of b.parts) { const o = pos.length / 3, moves = b.flaps.flatMap(f => f.runs.filter(r => r[0] === m)); /* What opens throws no shadow, so that the light behind it is ready for when it does. */ for (const v of p.pos) pos.push(v); for (const v of p.nor) nor.push(v); /* The pale sill right under a window shows every bit of noise. */ for (let i = 0; i < p.pos.length / 3; i++) fine.push(m === 'paint'); for (let i = 0; i < p.col.length; i += 3) alb.push(m === 'art' || m === 'cover' || m === 'board' || m === 'radar' ? 0.5 : p.col[i] * 0.5 + p.col[i + 1] * 0.4 + p.col[i + 2] * 0.1); if (m !== 'glass' && m !== 'glow' && m !== 'leaf' && m !== 'mesh') for (const i of p.idx) if (!moves.some(r => i >= r[1] && i < r[2])) tri.push(o + i); }
const n = pos.length / 3, T = tri.length / 3, order = Uint32Array.from({ length: T }, (_, i) => i), P = Float64Array.from(pos);
// Tree of boxes over the triangles.
const mid = new Float64Array(T * 3), lo = new Float64Array(T * 3), hi = new Float64Array(T * 3); for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const v = [0, 1, 2].map(j => P[tri[t * 3 + j] * 3 + k]); lo[t * 3 + k] = Math.min(...v); hi[t * 3 + k] = Math.max(...v); mid[t * 3 + k] = (lo[t * 3 + k] + hi[t * 3 + k]) / 2; }
const nodes: number[] = []; // x0 y0 z0 x1 y1 z1 first count skip
const grow = (from: number, to: number) => {
  const at = nodes.length, q = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = from; i < to; i++) for (let k = 0; k < 3; k++) { q[k] = Math.min(q[k], lo[order[i] * 3 + k]); q[k + 3] = Math.max(q[k + 3], hi[order[i] * 3 + k]); } nodes.push(...q, from, 0, 0);
  if (to - from <= 4) nodes[at + 7] = to - from; else { const k = [0, 1, 2].reduce((a, c) => (q[c + 3] - q[c] > q[a + 3] - q[a] ? c : a), 0); order.subarray(from, to).sort((x, y) => mid[x * 3 + k] - mid[y * 3 + k]); const h = (from + to) >> 1; grow(from, h); grow(h, to); } nodes[at + 8] = nodes.length;
};
grow(0, T); const B = Float64Array.from(nodes); let hitT = 0, hitU = 0, hitV = 0;
/** Nearest triangle along a ray, or -1. With `any`, the first one found. */
function cast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, far: number, any: boolean) {
  let best = -1, at = 0; const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); hitT = far;
  while (at < B.length) {
    const a = (B[at] - ox) * ix, c = (B[at + 3] - ox) * ix, d = (B[at + 1] - oy) * iy, e = (B[at + 4] - oy) * iy, f = (B[at + 2] - oz) * iz, g = (B[at + 5] - oz) * iz, t0 = Math.max(Math.min(a, c), Math.min(d, e), Math.min(f, g), 0), t1 = Math.min(Math.max(a, c), Math.max(d, e), Math.max(f, g), hitT); if (t0 > t1) { at = B[at + 8]; continue; }
    for (let i = B[at + 6], q = i + B[at + 7]; i < q; i++) {
      const t = order[i], p = tri[t * 3] * 3, r = tri[t * 3 + 1] * 3, s = tri[t * 3 + 2] * 3, ax = P[r] - P[p], ay = P[r + 1] - P[p + 1], az = P[r + 2] - P[p + 2], bx = P[s] - P[p], by = P[s + 1] - P[p + 1], bz = P[s + 2] - P[p + 2], hx = dy * bz - dz * by, hy = dz * bx - dx * bz, hz = dx * by - dy * bx, det = ax * hx + ay * hy + az * hz; if (Math.abs(det) < 1e-12) continue;
      const v = 1 / det, sx = ox - P[p], sy = oy - P[p + 1], sz = oz - P[p + 2], u = (sx * hx + sy * hy + sz * hz) * v; if (u < 0 || u > 1) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, w = (dx * qx + dy * qy + dz * qz) * v; if (w < 0 || u + w > 1) continue; const l = (bx * qx + by * qy + bz * qz) * v; if (l > 1e-4 && l < hitT) { hitT = l; hitU = u; hitV = w; best = t; if (any) return best; }
    } at += 9;
  } return best;
}
let seed = 1; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const direct = new Float64Array(n * 3), total = new Float64Array(n * 3); let last = direct;
/** Points sit just off their surface, and a touch towards the middle of it, or corners would start inside the next wall. */
const start = new Float64Array(n * 3), near = Array.from({ length: n }, () => [0, 0, 0, 0]); { let o = 0; for (const p of b.parts.values()) { for (let i = 0; i < p.idx.length; i += 3) for (const j of [0, 1, 2]) for (const k of [0, 1, 2]) { const a = p.idx[i + j] + o, c = p.idx[i + k] + o, q = near[a]; for (let d = 0; d < 3; d++) q[d] += P[c * 3 + d]; q[3]++; } o += p.pos.length / 3; } }
for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const q = near[i], c = q[3] ? q[k] / q[3] : P[i * 3 + k]; start[i * 3 + k] = P[i * 3 + k] + (c - P[i * 3 + k]) * 0.12 + nor[i * 3 + k] * 0.006; }
for (let i = 0; i < n; i++) {
  const x = start[i * 3], y = start[i * 3 + 1], z = start[i * 3 + 2], nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2];
  for (const l of LAMPS) { const S = 6; let sum = 0; for (let s = 0; s < S; s++) { const a = (s + rnd()) / S * 6.283, r = l.kind === 1 ? 0.45 : l.kind === 2 ? 0.2 : 0.09, dx = l.at[0] + (l.kind === 2 ? 0 : Math.cos(a) * r) - x, dy = l.at[1] - 0.03 + (l.kind === 2 ? Math.sin(a) * r : 0) - y, dz = l.at[2] + (l.kind === 2 ? Math.cos(a) * r : Math.sin(a) * r * (l.kind === 1 ? 0.5 : 1)) - z, d = Math.hypot(dx, dy, dz); if (d > 14) continue; const cos = (nx * dx + ny * dy + nz * dz) / d; if (cos <= 0) continue; const down = l.kind === 2 ? Math.max(0, dx / d) : dy / d; if (down <= 0) continue; const cone = l.kind === 0 ? 0.25 * down + 0.95 * down ** 5 : l.kind === 1 ? down : 0.3 + 0.7 * down; if (cast(x, y, z, dx / d, dy / d, dz / d, d - 0.05, true) < 0) sum += l.power * cone * cos / (d * d + 0.05); } direct[i * 3 + (l.kind === 2 ? 2 : 0)] += sum / S; }
  for (const q of DAY) { const nn = [q.u[1] * q.v[2] - q.u[2] * q.v[1], q.u[2] * q.v[0] - q.u[0] * q.v[2], q.u[0] * q.v[1] - q.u[1] * q.v[0]], A = Math.hypot(...nn), [NA, NC] = fine[i] ? [12, 10] : [3, 2], S = NA * NC; let sum = 0; for (let s = 0; s < S; s++) { const a = ((s % NA) + rnd()) / NA, c = (Math.floor(s / NA) + rnd()) / NC, dx = q.o[0] + q.u[0] * a + q.v[0] * c - x, dy = q.o[1] + q.u[1] * a + q.v[1] * c - y, dz = q.o[2] + q.u[2] * a + q.v[2] * c - z, d = Math.hypot(dx, dy, dz) || 1, cos = (nx * dx + ny * dy + nz * dz) / d; if (cos <= 0) continue; const w = Math.abs(nn[0] * dx + nn[1] * dy + nn[2] * dz) / A / d, sky = dy > 0 ? 0.75 + 0.25 * dy / d : 0.42; if (cast(x, y, z, dx / d, dy / d, dz / d, d - 0.12, true) < 0) sum += cos * w * sky * A / (Math.PI * (d * d + 0.08)); } direct[i * 3 + 1] += sum / S * 3; }
}
total.set(direct); for (let k = 0; k < 2; k++) {
  const next = new Float64Array(n * 3); for (let i = 0; i < n; i++) {
    const nx = nor[i * 3], ny = nor[i * 3 + 1], nz = nor[i * 3 + 2], tx = Math.abs(ny) > 0.9 ? 1 : 0, ty = tx ? 0 : 1, l0 = Math.hypot(ty * nz, -tx * nz, tx * ny - ty * nx) || 1, ax = ty * nz / l0, ay = -tx * nz / l0, az = (tx * ny - ty * nx) / l0, bx = ny * az - nz * ay, by = nz * ax - nx * az, bz = nx * ay - ny * ax, turn = rnd();
    for (let r = 0; r < RAYS; r++) { const u = (r + rnd()) / RAYS, a = (r * 0.618034 + turn) * 6.283185, s = Math.sqrt(u), c = Math.sqrt(1 - u), p = Math.cos(a) * s, q = Math.sin(a) * s, t = cast(start[i * 3], start[i * 3 + 1], start[i * 3 + 2], ax * p + bx * q + nx * c, ay * p + by * q + ny * c, az * p + bz * q + nz * c, 40, false); if (t < 0) continue; const [i0, i1, i2] = [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]], al = Math.min(0.75, alb[i0]); for (let j = 0; j < 3; j++) next[i * 3 + j] += (last[i0 * 3 + j] * (1 - hitU - hitV) + last[i1 * 3 + j] * hitU + last[i2 * 3 + j] * hitV) * al; }
    for (let j = 0; j < 3; j++) { next[i * 3 + j] /= RAYS; total[i * 3 + j] += next[i * 3 + j]; }
  } last = next;
}
// What lies hidden right behind a frame, a skirting board or a mat is as dark as can be, and would draw a shadow far past it. It takes the light of the open surface next to it.
{ let from = 0, count = 0; for (const p of b.parts.values()) { const m = p.pos.length / 3, open: number[] = [], shut: number[] = []; for (let i = from; i < from + m; i++) (cast(start[i * 3], start[i * 3 + 1], start[i * 3 + 2], nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], 0.045, true) >= 0 ? shut : open).push(i);
  for (const i of shut) { const sum = [0, 0, 0]; let all = 0; for (const j of open) { let same = 0, off = 0, far = 0; for (let k = 0; k < 3; k++) { const d = P[j * 3 + k] - P[i * 3 + k]; same += nor[i * 3 + k] * nor[j * 3 + k]; off += d * nor[i * 3 + k]; far += d * d; } if (same < 0.98 || Math.abs(off) > 0.012 || far > 0.36) continue; const w = 1 / (far + 0.0004) ** 2; for (let k = 0; k < 3; k++) sum[k] += total[j * 3 + k] * w; all += w; } if (all) { count++; for (let k = 0; k < 3; k++) total[i * 3 + k] = Math.max(total[i * 3 + k], sum[k] / all); } } from += m; } console.log(`${count} hidden points`); }
// Bounce noise is smoothed between points that share a triangle and a direction.
const bytes = new Uint8Array(n * 3); for (let i = 0; i < n * 3; i++) bytes[i] = Math.round(255 * Math.min(1, Math.sqrt(total[i] / 4)));
const text = pack(bytes); writeFileSync('src/lobby/light.ts', `/** Baked by tools/lobby/bake.ts. Do not edit. */\nexport const POINTS = ${n};\nexport const LIGHT = '${text}';\n`);
console.log(`${n} points, ${T} triangles that block light, ${(text.length / 1000).toFixed(0)} kB`);
