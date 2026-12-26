import { obstaclePatch, patchesAt, patchesHit, type Aircraft, type Pose, type TowWorld, type Zone } from '../../engine/index.ts';
import type { Level } from '../levels.ts';
import { JOBS, doorOf, opened, solids, tugOf, type JobDef } from './defs.ts';
import solved from './jobs.json' with { type: 'json' };

/** What the solver found for a job: where everyone starts and ends, and which aircraft each tow moved. Every one was driven in the real physics. */
export interface Proof { start: Pose[]; end: Pose[]; tows: number[]; time: number; gap: number }
export const PROOFS = solved as Record<string, Proof>;
const idOf = (j: JobDef, i: number) => `${j.planes[i].goal === 'stay' ? 'parked-' : ''}${j.planes[i].type}-${i}`;
function level(j: JobDef, n: number): Level {
  const p = PROOFS[j.id], at = j.planes.map((q, i) => ({ id: idOf(j, i), type: q.type, pose: p.start[i], i })), movers = at.filter(q => j.planes[q.i].goal !== 'stay'), first = at[p.tows[0]].id;
  const order = [...new Set(p.tows)].map(i => movers.findIndex(q => q.i === i)), strip = ({ id, type, pose }: typeof at[number]) => ({ id, type, pose }), stays = at.filter(q => j.planes[q.i].goal === 'stay').map(strip);
  return {
    id: j.id, name: j.name, brief: j.brief, how: j.how, tug: tugOf(j).id, zone: j.zone, aircraft: movers.map(strip), plan: movers.map(q => p.end[q.i]), order, obstacles: solids(j), door: doorOf(j),
    ...(stays.length ? { parked: stays } : {}), site: !j.h ? 'apron' as const : j.zone.d > 25 || j.zone.w > 31 ? 'east2' as const : 'east1' as const, ...(j.h && movers.length > 1 ? { stack: true } : {}),
    job: { part: j.part, idea: j.idea, hall: !!j.h, tows: p.tows.length, begin: first, box: j.box, out: movers.filter(q => j.planes[q.i].goal === 'box').map(q => q.id), first: j.first === undefined ? undefined : idOf(j, j.first), tugOut: j.tugOut, opened: opened(j, p.tows[0]), diagonal: j.diagonal, noHint: j.noHint, told: j.told },
  };
}
export const JOB_LEVELS: Level[] = JOBS.map(level);

/** Degrees between two headings, nose or tail first alike. In a job across the corners, either diagonal will do. */
export function offLine(yaw: number, plan: number, diagonal = false) { const turn = diagonal ? 90 : 180, d = Math.abs((yaw - plan) * 180 / Math.PI) % turn; return Math.min(d, turn - d); }
/** Where this aircraft has to end up. */
export const placeOf = (L: Level, id: string): Zone => (L.job?.box && L.job.out.includes(id) ? L.job.box : L.stack && L.door ? room(L.zone) : L.zone);
/** In a hangar to fill an aircraft is in when the walls and the shut door are clear of it: the painted lines are half a metre short of the walls, and a plane that stands on one is not outside. */
const SPARE = 0.45, room = (z: Zone): Zone => ({ x: z.x, z: z.z - SPARE / 2, w: z.w + 2 * SPARE, d: z.d + SPARE });
const outlines = (w: TowWorld, but: Aircraft) => [...w.aircraft.filter(a => a !== but).map(a => ({ name: a.spec.name, parts: patchesAt(a.spec, a.pose) })), ...w.obstacles.map(o => ({ name: `the ${o.name}`, parts: [obstaclePatch(o)] }))];
/** Pulls an aircraft straight out of the hangar in thought. Says what it would touch, or null when it can leave. */
export function blocker(w: TowWorld, a: Aircraft, zone: Zone): string | null {
  const p = a.pose, c = Math.cos(p.yaw), n = -Math.sin(p.yaw), dir = n >= 0 ? 1 : -1, things = outlines(w, a), door = zone.z + zone.d / 2; if (Math.abs(n) < 0.7) return 'the way it stands';
  for (let s = 0; p.z + dir * n * s < door + a.spec.length; s += 0.3) { const at = patchesAt(a.spec, { x: p.x + dir * c * s, z: p.z + dir * n * s, yaw: p.yaw }), hit = things.find(t => patchesHit(at, t.parts)); if (hit) return hit.name; }
  return null;
}
/** What still stands between "everyone is parked" and "done", for the rules that some jobs have. Null when nothing does. */
export function unfinished(L: Level, w: TowWorld): string | null {
  const J = L.job, short = (s: string) => s.replace(/^(Beechcraft|Cessna|Pilatus|Piaggio|Bombardier) /, '');
  if (J?.first) { const a = w.aircraft.find(q => q.id === J.first)!, by = blocker(w, a, L.zone); if (by) return `The ${short(a.spec.name)} cannot leave first: ${by === 'the way it stands' ? 'it stands sideways' : `${by.startsWith('the ') ? by : `the ${short(by)}`} is in its way`}.`; }
  if (J?.tugOut || L.tugOut) { const t = w.tug, z = L.zone, r = t.spec.length / 2; if (t.body.pos.z - r < z.z + z.d / 2 + 0.5 && Math.abs(t.body.pos.x - z.x) < z.w / 2 + 2) return L.tugOut && t.body.pos.z < Math.max(...w.aircraft.map(a => a.pose.z)) /* Shut in behind an airplane. After a push it already stands at the door. */ ? 'Parked. Now drive your tug out, under the wing and outside the propeller.' : 'Parked. Now get your tug out.'; }
  return null;
}
