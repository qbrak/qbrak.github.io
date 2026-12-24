/** Finds a parking arrangement for each level by simulated annealing on the real collision shapes. Writes src/game/plans.json. */
import { writeFileSync, readFileSync } from 'node:fs';
import { AIRCRAFT, TowWorld, overhang, quatFromYaw, wrap, type Pose } from '../src/engine/index.ts';
import { LEVELS } from '../src/game/levels.ts';
const file = process.argv[2], only = process.argv.slice(3), GAP = 0.9;
const plans = JSON.parse(readFileSync(file, 'utf8')); let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32), g = () => rnd() + rnd() + rnd() - 1.5;
for (const L of LEVELS) {
  if (L.parked || only.length && !only.includes(L.id)) continue;
  const w = await TowWorld.create(); w.setTug('open5', { x: 900, z: 900, yaw: 0 }); L.obstacles?.forEach(o => w.addObstacle(o));
  const as = L.aircraft.map(a => w.addAircraft(a.id, a.type, a.pose)), z = L.zone, t0 = Date.now(); let best: Pose[] = [], bestC = Infinity;
  const place = (i: number, p: Pose) => { const b = as[i].body.rb; b.setTranslation({ x: p.x, y: 0, z: p.z }, true); b.setRotation(quatFromYaw(p.yaw), true); as[i].body.load(); };
  const cost = (ps: Pose[], stop = 1e9) => {
    let c = 0; ps.forEach((p, i) => { c += 4 * Math.max(0, overhang(as[i].spec, p, z) + 0.15) + (L.obstacles ? 4 * Math.max(0, Math.abs(wrap(p.yaw + Math.PI / 2)) - 0.7) : 0); }); if (c > stop) return c;
    w.physics.propagateModifiedBodyPositionsToColliders();
    for (let i = 0; i < as.length; i++) for (let j = 0; j < i || (j === i && L.obstacles); j++) {
      const r = w.clearance(as[i], GAP, j === i ? [] : [as[j]]); if (r) c += GAP - r.distance + (r.distance < 0.02 ? 1 + overlap(ps[i], ps[j]) : 0); if (c > stop) return c;
    } return c;
  };
  const overlap = (a: Pose, b: Pose) => Math.max(0, 8 - Math.hypot(a.x - b.x, a.z - b.z)) * 0.3;
  for (let run = 0; run < 12 && bestC > 0; run++) {
    let ps: Pose[] = as.map(() => ({ x: z.x + g() * z.w / 3, z: z.z + g() * z.d / 3, yaw: L.obstacles ? -Math.PI / 2 : Math.floor(rnd() * 4) * Math.PI / 2 + g() * 0.3 })); ps.forEach((p, i) => place(i, p)); let c = cost(ps);
    for (let it = 0; it < 5000 && bestC > 0; it++) {
      const T = 0.8 * (1 - it / 5000) ** 2 + 0.004, i = Math.floor(rnd() * as.length), s = 0.15 + 5 * T, o = ps[i];
      const p = { x: o.x + g() * s, z: o.z + g() * s, yaw: rnd() < 0.05 ? o.yaw + Math.PI / 2 * (rnd() < 0.5 ? 1 : 2) : o.yaw + g() * 0.15 * s };
      const q = ps.slice(); q[i] = p; place(i, p); const n = cost(q, c - T * Math.log(rnd() + 1e-9));
      if (n <= c - T * Math.log(rnd() + 1e-9)) { ps = q; c = n; if (c < bestC) { bestC = c; best = ps; } } else place(i, o);
    }
    if (Date.now() - t0 > 60000) break;
  }
  console.log(L.id, 'cost', bestC.toFixed(3), ((Date.now() - t0) / 1000).toFixed(0) + 's', best.map((p, i) => overhang(AIRCRAFT[as[i].spec.id], p, z).toFixed(2)).join(' '));
  plans[L.id] = best.map(p => ({ x: +p.x.toFixed(3), z: +p.z.toFixed(3), yaw: +wrap(p.yaw).toFixed(4) })); writeFileSync(file, JSON.stringify(plans, null, 1)); w.dispose();
}
