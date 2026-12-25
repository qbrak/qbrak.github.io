/** Finds an arrangement and an order for each hangar in STACKS. Usage: scripts/run-ts.sh scripts/stack.ts out.json [id] [scale] [room on the way in] [seed] */
import { readFileSync, writeFileSync } from 'node:fs';
import { Stacker, patchesAt, patchesHit, wrap, type Pose } from '../src/engine/index.ts';
import { STACKS } from '../src/game/levels.ts';
const [file, only, scale = '1', way = '0.3', start = '11'] = process.argv.slice(2), GAP = 0.6, k = +scale;
let seed = +start; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32), g = () => rnd() + rnd() + rnd() - 1.5;
for (const L of STACKS) {
  if (only && only !== 'all' && L.id !== only) continue;
  const z = { ...L.zone, w: L.zone.w * k, d: L.zone.d * k }, n = L.aircraft.length, S = await Stacker.create(L.aircraft, z, L.obstacles), t0 = Date.now(); let found: { ps: Pose[]; order: number[] } | null = null, best = Infinity;
  const cost = (ps: Pose[], stop: number) => { let c = 0; for (let i = 0; i < n; i++) c += 4 * Math.max(0, S.out(i) + 0.15) + 8 * Math.max(0, Math.abs(wrap(ps[i].yaw - L.aircraft[i].pose.yaw)) - 0.05); if (c > stop) return c;
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { const r = S.gap(i, GAP, [S.planes[j]]); if (r) c += GAP - r.distance + (r.distance < 0.02 ? 1 + 0.3 * Math.max(0, 8 - Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z)) : 0); if (c > stop) return c; } return c; };
  for (let run = 0; !found && Date.now() - t0 < 100000; run++) {
    let ps: Pose[] = L.aircraft.map((_, i) => ({ x: z.x + g() * z.w / 3, z: z.z + g() * z.d / 3, yaw: L.aircraft[i].pose.yaw + g() * 0.08 })); ps.forEach((p, i) => S.place(i, p)); let c = cost(ps, 1e9);
    for (let it = 0; it < 6000; it++) {
      const T = 0.9 * (1 - it / 6000) ** 2 + 0.004, i = Math.floor(rnd() * n), s = 0.15 + 5 * T, q = ps.slice(), lim = c - T * Math.log(rnd() + 1e-9), o = ps[i];
      if (rnd() < 0.06 && n > 1) { const j = (i + 1 + Math.floor(rnd() * (n - 1))) % n; q[i] = { ...ps[j], yaw: ps[i].yaw }; q[j] = { ...ps[i], yaw: ps[j].yaw }; S.place(i, q[i]); S.place(j, q[j]); const m = cost(q, lim); if (m <= lim) { ps = q; c = m; } else { S.place(i, ps[i]); S.place(j, ps[j]); } }
      else { q[i] = { x: o.x + g() * s, z: o.z + g() * s, yaw: o.yaw + g() * 0.05 * s }; S.place(i, q[i]); const m = cost(q, lim); if (m <= lim) { ps = q; c = m; } else S.place(i, o); }
      best = Math.min(best, c); if (c === 0) { const order = S.order(+way); if (order && ps.every((_, i) => S.fits(i, 0.5))) { found = { ps, order }; break; } if (it % 40) continue; }
    }
  }
  const nested = found ? L.aircraft.flatMap((_, i) => L.aircraft.slice(0, i).map((_, j) => [i, j])).filter(([i, j]) => { const flat = (m: number) => patchesAt(S.planes[m].spec, found!.ps[m]).map(p => ({ ...p, lo: 0, hi: 1 })); return patchesHit(flat(i), flat(j)); }).map(([i, j]) => `${L.aircraft[i].type}/${L.aircraft[j].type}`) : [];
  console.log(L.id, `x${k}`, `${z.w.toFixed(1)}x${z.d.toFixed(1)}`, found ? 'solved' : `NO, best ${best.toFixed(2)}`, `${((Date.now() - t0) / 1000).toFixed(0)}s`, 'order', found?.order.map(i => L.aircraft[i].type).join(' '), 'over/under', nested.join(' '));
  if (found && file !== '-') { const all = JSON.parse(readFileSync(file, 'utf8')); all[L.id] = { plan: found.ps.map(p => ({ x: +p.x.toFixed(3), z: +p.z.toFixed(3), yaw: +wrap(p.yaw).toFixed(4) })), order: found.order }; writeFileSync(file, JSON.stringify(all, null, 1)); }
  S.dispose();
}
