/**
 * Where can a plane wait so that somebody who simply follows the green frame gets it to its place? Rolls the coach's own advice down the whole way
 * and measures the room beside it. Usage: scripts/run-ts.sh scripts/jobs/frame.ts id [x0 x1 z0 z1]
 */
import { AIRCRAFT, headX, predictPath, rad, tugPoseFor, wrap, type Pose, type RigState, type Towbar } from '../../src/engine/index.ts';
import { Coach } from '../../src/game/coach.ts';
import { JOBS, doorOf, solids, tugOf } from '../../src/game/jobs/defs.ts';
import { PROOFS } from '../../src/game/jobs/levels.ts';
import { panels } from './panels.ts';
import { anyHit, at, barPoly, move, tugShape, wallPoly, type Poly } from './plan.ts';

const [id, ...box] = process.argv.slice(2), J = JOBS.find(j => j.id === id)!, S = PROOFS[id], tug = tugOf(J), T = J.planes.map(q => q.type), door = doorOf(J), walls = [...solids(J), ...panels(J)].map(wallPoly);
const barOf = (type: string) => { const s = AIRCRAFT[type]; return { end: 1, limit: { max: rad(s.maxTowAngle) }, spec: s.towbar, tug: { spec: tug }, aircraft: { spec: s, triangle: s.taildragger } } as unknown as Towbar; };
export interface Way { ok: boolean; why: string; /** Least room on the way, m. */ room: number; /** Largest share of the nose wheel limit used. */ turn: number; miss: number }
/** Follow the frame from `from` to `to`, with an eye on everything that stands there. */
export function follow(type: string, from: Pose, to: Pose, stand: Poly[]): Way {
  const bar = barOf(type), s = AIRCRAFT[type], gate = door ? { front: door.z - to.z, left: door.x + door.w / 2 - to.x, right: door.x - door.w / 2 - to.x } : undefined, max = rad(s.maxTowAngle); let q: RigState = { aircraft: from, steer: 0, tugYaw: tugPoseFor(s, tug, from, 0, 1).yaw }, room = 2, turn = 0;
  const parts = (q: RigState, m: number) => { const t = tugPoseFor(s, tug, q.aircraft, q.steer, 1), e = { x: t.x, z: t.z }; /* The tug hangs on the ring, at its own angle. */ const h = q.aircraft.yaw + q.steer, L = headX(s), nx = q.aircraft.x + Math.cos(q.aircraft.yaw) * L + Math.cos(h) * s.towbar.length, nz = q.aircraft.z - Math.sin(q.aircraft.yaw) * L - Math.sin(h) * s.towbar.length, r = tug.length / 2 + 0.12; e.x = nx - Math.cos(q.tugYaw) * r; e.z = nz + Math.sin(q.tugYaw) * r; return [...at(type, q.aircraft, m), ...move(tugShape(tug, m), { ...e, yaw: q.tugYaw })]; };
  const solid = [...walls, ...stand]; if (anyHit(parts(q, 0.3), solid)) return { ok: false, why: 'start blocked', room: 0, turn: 0, miss: 9 };
  for (let i = 0; i < 300; i++) {
    const o = Coach.off(q.aircraft, to); if (o.front <= 0.1) { const miss = Math.abs(o.left) + Math.abs(o.turn) * s.length / 2; return { ok: miss < 0.35 && room >= 0.4, why: miss < 0.35 ? room < 0.4 ? 'tight' : '' : 'misses', room, turn, miss }; }
    while (room > 0 && anyHit(parts(q, room), solid)) room = +(room - 0.1).toFixed(1); if (room <= 0) return { ok: false, why: `hits at ${q.aircraft.x.toFixed(1)}, ${q.aircraft.z.toFixed(1)}`, room: 0, turn, miss: 9 };
    q = predictPath(bar, rad(tug.maxSteer) * Coach.wheel(bar, q, to, gate), 1, 0.4, 0.2, true, q).at(-1)!; turn = Math.max(turn, Math.abs(q.steer) / max); if (turn > 1) return { ok: false, why: 'folds', room, turn, miss: 9 };
  } return { ok: false, why: 'never arrives', room, turn, miss: 9 };
}
const stay = J.planes.flatMap((q, i) => (q.goal === 'stay' ? at(T[i], S.end[i]) : [])), done: number[] = [];
for (const i of S.tows) {
  const end = S.end[i], others = S.tows.filter(k => k !== i && !done.includes(k)), stand = [...stay, ...done.flatMap(k => [...at(T[k], S.end[k]), barPoly(T[k], S.end[k], 0)]), ...others.flatMap(k => [...at(T[k], S.start[k]), barPoly(T[k], S.start[k], 0)])]; const w = follow(T[i], S.start[i], end, stand); done.push(i);
  console.log(`${T[i]} from ${S.start[i].x}, ${S.start[i].z}: ${w.ok ? 'fine' : w.why} room ${w.room} turn ${w.turn.toFixed(2)} miss ${w.miss.toFixed(2)}`);
  if (box.length === 4 || process.env.SCAN) { const [x0, x1, z0, z1] = box.length === 4 ? box.map(Number) : [end.x - 14, end.x + 14, 0, 24], yaw = S.start[i].yaw; for (let z = z0; z <= z1; z += 2) console.log(String(z).padStart(4), Array.from({ length: Math.floor((x1 - x0) / 1.5) + 1 }, (_, k) => { const v = follow(T[i], { x: x0 + k * 1.5, z, yaw }, end, stand); return v.ok ? String(Math.min(9, Math.round(v.room * 5))) : v.why[0] === 's' ? '#' : v.why[0]; }).join(' ')); console.log(`     x ${x0} to ${x1} in steps of 1.5; digit = room x 5; # blocked, h hits, f folds, m misses, n never, t tight`); }
}
