/**
 * Finds arrangements for a job whose planes may stand anywhere inside. Every plane goes straight in, tail first, in some order.
 * Usage: pack.ts id [seconds] [air between planes] [seed] [flat]. With `flat` no wing may pass over another: shows whether a job needs nesting.
 */
import { AIRCRAFT, Stacker, headX, noseX, type Pose } from '../../src/engine/index.ts';
import { JOBS, solids, tugOf } from '../../src/game/jobs/defs.ts';
import { anyHit, at, move, tugShape, wallPoly, type Poly } from './plan.ts';
/** SIZE=27x26 tries another hangar floor. SIZE=27x26x14 also moves the beams to 14 m behind the door. */
const resize = (j: (typeof JOBS)[0]) => { const m = /^([\d.]+)x([\d.]+)(?:x([\d.]+))?$/.exec(process.env.SIZE ?? ''); return m ? { ...j, zone: { ...j.zone, w: +m[1], d: +m[2], z: j.zone.z + j.zone.d / 2 - +m[2] / 2 }, beams: m[3] ? j.beams?.map(b => ({ ...b, z: -10 - +m[3] })) : j.beams } : j; };
const [id, secs = '45', gap0 = '0.4', s0 = '1', flat0 = ''] = process.argv.slice(2), J = resize(JOBS.find(j => j.id === id)!), G = +gap0, z = J.zone, n = J.planes.length, tug = tugOf(J), OUT = -Math.PI / 2;
let seed = +s0 * 7919 + 3; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32), g = () => rnd() + rnd() + rnd() - 1.5;
const T = J.planes.map(q => q.type), fix = J.planes.map(q => (q.goal === 'stay' ? q.at! : null)), free = fix.flatMap((q, i) => (q ? [] : [i])), walls = solids(J).map(wallPoly), beams = walls.filter(w => w.lo > 0), flat = (a: Poly[]) => (flat0 ? a.map(q => ({ ...q, lo: 0, hi: 1 })) : a);
const body = (i: number, p: Pose, m = 0) => at(T[i], p, m), pair = (i: number, a: Pose, j: number, b: Pose) => { const d = Math.hypot(a.x - b.x, a.z - b.z); if (d > AIRCRAFT[T[i]].span / 2 + AIRCRAFT[T[j]].span / 2 + 8 && d > (AIRCRAFT[T[i]].length + AIRCRAFT[T[j]].length) / 2 + 4) return 0; const B = flat(body(j, b)); let c = 0; for (const [m, w] of [[G, 0.5], [G / 2, 0.7], [0.01, 1.5]]) { if (!anyHit(flat(body(i, a, m)), B)) return c; c += w; } return c + 0.25 * Math.max(0, 11 - d); };
const alone = (i: number, p: Pose) => { let c = 0; const b = body(i, p); for (const q of b) for (let k = 0; k < q.p.length; k += 2) c = Math.max(c, 4 * Math.max(0, Math.abs(q.p[k] - z.x) - z.w / 2 + 0.1, Math.abs(q.p[k + 1] - z.z) - z.d / 2 + 0.1)); for (const w of J.beams ?? []) if (!w.slot) for (const q of b) if (q.hi > w.lo - 0.1) for (let k = 1; k < q.p.length; k += 2) c = Math.max(c, 0.6 + 2 * Math.max(0, w.z + 0.4 - q.p[k]) - (q.p[k] > w.z + 0.4 ? 0.6 : 0)); return c + (beams.length && anyHit(body(i, p, 0.2), beams) ? 1.2 : 0); };
function arrange(): Pose[] | null {
  let ps: Pose[] = T.map((_, i) => fix[i] ?? { x: z.x + g() * z.w / 3, z: z.z + g() * z.d / 3, yaw: OUT }), A = ps.map((p, i) => (fix[i] ? 0 : alone(i, p))), P = ps.map((p, i) => ps.map((q, j) => (j < i ? pair(i, p, j, q) : 0))); const sum = () => A.reduce((a, b) => a + b, 0) + P.flat().reduce((a, b) => a + b, 0); let c = sum(); const MAX = 5000;
  for (let it = 0; it < MAX && c > 0; it++) {
    const t = 0.8 * (1 - it / MAX) ** 2 + 0.003, i = free[Math.floor(rnd() * free.length)], s = 0.15 + 5 * t, sw = rnd() < 0.05 ? free[Math.floor(rnd() * free.length)] : i, q = ps.slice(); if (sw !== i) { q[i] = ps[sw]; q[sw] = ps[i]; } else q[i] = { x: ps[i].x + g() * s, z: ps[i].z + g() * s, yaw: OUT };
    const A2 = A.slice(), P2 = P.map(r => r.slice()); for (const k of new Set([i, sw])) { A2[k] = alone(k, q[k]); for (let j = 0; j < n; j++) if (j !== k) P2[Math.max(j, k)][Math.min(j, k)] = pair(Math.max(j, k), q[Math.max(j, k)], Math.min(j, k), q[Math.min(j, k)]); }
    const c2 = A2.reduce((a, b) => a + b, 0) + P2.flat().reduce((a, b) => a + b, 0); if (c2 <= c - t * Math.log(rnd() + 1e-9)) { ps = q; A = A2; P = P2; c = c2; }
  } return c <= 0 ? ps : null;
}
/** Things j that stop i from being pushed straight in, tug and bar included, `room` to spare. */
const blocks = (ps: Pose[], i: number, j: number, room = 0.25) => { const B = flat(body(j, ps[j])), far = z.z + z.d / 2 - ps[i].z + AIRCRAFT[T[i]].length, H = noseX(AIRCRAFT[T[i]]), L = headX(AIRCRAFT[T[i]]) + AIRCRAFT[T[i]].towbar.length + tug.length / 2; void H; for (let s = 0; s < far; s += 0.35) { const p = { ...ps[i], z: ps[i].z + s }; if (anyHit(flat(at(T[i], p, room)), B) || anyHit(move(tugShape(tug, 0.2), { x: p.x, z: p.z + L, yaw: OUT }), B)) return true; } return false; };
const hung = (ps: Pose[], i: number) => { if (!beams.length) return false; for (let s = 0.3; s < z.d + 12; s += 0.35) if (anyHit(at(T[i], { ...ps[i], z: ps[i].z + s }, 0.15), beams)) return true; return false; };
const out: { order: number[]; ps: Pose[]; nest: string[] }[] = [], t0 = Date.now(); let runs = 0, fit = 0, stuck = 0, first = 0; const S = await Stacker.create(T.map((type, i) => ({ id: `${type}-${i}`, type })), z, solids(J));
while (Date.now() - t0 < +secs * 1000) {
  runs++; const ps = arrange(); if (!ps) continue; fit++; if (free.some(i => hung(ps, i))) { stuck++; continue; }
  if (J.first !== undefined && T.some((_, j) => j !== J.first && blocks(ps, J.first!, j, 0.3))) { first++; continue; }
  // j has to wait for i when j, once parked, is in the way of i.
  const order: number[] = fix.flatMap((q, i) => (q ? [i] : [])), wait = T.map((_, j) => free.filter(i => i !== j && blocks(ps, i, j))); if (order.some(j => wait[j].length)) { stuck++; continue; } let ok = true; while (order.length < n && ok) { const k = free.find(j => !order.includes(j) && wait[j].every(i => order.includes(i))); if (k === undefined) ok = false; else order.push(k); } if (!ok) { stuck++; continue; }
  ps.forEach((p, i) => S.place(i, p)); if (!ps.every((_, i) => S.fits(i, 0.05))) continue; const fl = (i: number) => body(i, ps[i]).map(q => ({ ...q, lo: 0, hi: 1 })), nest: string[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (anyHit(fl(i), fl(j))) nest.push(`${T[i]}/${T[j]}`);
  out.push({ order: order.filter(i => !fix[i]), ps, nest });
}
const kinds = new Map<string, { n: number; e: (typeof out)[0] }>(); for (const e of out) { const k = e.order.map(i => T[i]).join(' '), o = kinds.get(k); kinds.set(k, { n: (o?.n ?? 0) + 1, e: o?.e ?? e }); }
console.log(`${id} ${z.w}x${z.d.toFixed(1)}${flat0 ? ' FLAT' : ''} gap ${G}: runs ${runs} fit ${fit} stuck ${stuck} first blocked ${first} good ${out.length}`); for (const [k, { n: m, e }] of [...kinds].sort((a, b) => b[1].n - a[1].n).slice(0, 5)) console.log(`  ${m}x ${k} | ${e.nest} | ${e.ps.map((p, i) => `${T[i]} ${p.x.toFixed(2)},${p.z.toFixed(2)}`).join('  ')}`);
