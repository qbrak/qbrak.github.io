/**
 * Proves jobs: plans every tow of a recipe, then drives them in the real physics, hookups and all, with nothing touched and no pin broken.
 * prove.ts runs it from the command line.
 */
import { type Surface, AIRCRAFT, TowWorld, overhang, rad, tugPoseFor, wrap, type Pose, type Zone } from '../../src/engine/index.ts';
import { JOBS, doorOf, solids, tugOf, type JobDef } from '../../src/game/jobs/defs.ts';
import { Bot, reversed } from './bot.ts';
import { anyHit, at, barPoly, footprint, move, rigPath, rigSweep, spent, tugPath, wallPoly, type Bounds, type Node, type Poly } from './plan.ts';
import { panels } from './panels.ts';
import { Pilot } from './pilot.ts';
import { RECIPES, type Region } from './recipes.ts';
import { RigModel, type Rig } from './route.ts';

export interface Leg { i: number; path: Node[]; rig?: Rig[] }
export interface Solved { id: string; start: Pose[]; end: Pose[]; legs: Leg[]; /** Places where a plane was put down on the way. */ time: number; gap: number; gapWhere: string; hooks: number }
const r3 = (p: Pose): Pose => ({ x: +p.x.toFixed(3), z: +p.z.toFixed(3), yaw: +p.yaw.toFixed(4) });
const B: Bounds = { x0: -46, x1: 46, z0: -60, z1: 62 };
const inside = (q: Node, r: Region) => Math.abs(q.d) < 1e-6 && q.x >= r.x[0] && q.x <= r.x[1] && q.z >= r.z[0] && q.z <= r.z[1] && Math.abs(wrap(q.yaw - rad(r.yaw ?? -90))) < rad(r.tol ?? 6);
const far = (q: Node, r: Region) => Math.max(0, r.x[0] - q.x, q.x - r.x[1]) * 1.6 + Math.max(0, r.z[0] - q.z, q.z - r.z[1]) + Math.max(0, Math.abs(wrap(q.yaw - rad(r.yaw ?? -90))) - rad(r.tol ?? 6)) * 6;
/** A standing plane with its bar in front of it. */ const stands = (type: string, p: Pose): Poly[] => [...at(type, p), barPoly(type, p, 0)];
/** The triangle has no nose wheel, so a tail dragger gets a gentle S-bend from its place to a spot `side` metres off line, as short as it can be. */
function bend(J: JobDef, end: Pose, side: number): Rig[] | null {
  const m = new RigModel(AIRCRAFT[J.planes[0].type], tugOf(J)), out = J.zone.z + J.zone.d / 2 + 5.5 - end.z; for (let l = 12; l < 50; l += 1) {
    const P: Pose[] = []; for (let a = 0; a <= out + l + 5; a += 0.4) { const u = Math.min(1, Math.max(0, (a - out) / l)), t = side * 30 * u * u * (1 - u) * (1 - u) / l; P.push({ x: end.x + side * u * u * u * (u * (6 * u - 15) + 10), z: end.z + a, yaw: end.yaw + Math.atan(t) }); }
    const r = m.follow(P); if (r.every(q => Math.abs(m.fold(q)) < rad(20))) return r.reverse();
  } return null;
}
export function planJob(J: JobDef, say: (s: string) => void = () => {}): { start: Pose[]; end: Pose[]; legs: Leg[] } | null {
  const R = RECIPES[J.id], tug = tugOf(J), T = J.planes.map(q => q.type), hard = [...solids(J), ...panels(J)].map(wallPoly), start: (Pose | null)[] = J.planes.map(q => q.at ?? null), legs: Leg[] = [];
  const search = (i: number, a: Pose, goal: (n: Node) => boolean, h: (n: Node) => number, others: Poly[], dirs: number[], margin = 0.3, share?: number, cap = 90000) => { let m = margin; for (; m > 0.1; m -= 0.08) { const p = rigPath(T[i], tug, a, goal, h, [...hard, ...others], B, { margin: m, dirs, cap, share }); if (p) { say(`  ${T[i]} ${p.length} steps, margin ${m.toFixed(2)}`); return p; } } say(`  no way for ${T[i]}, ${spent.nodes} places tried`); return null; };
  if (AIRCRAFT[T[0]].taildragger) { const s = R.steps[0], p = bend(J, s.to!, s.side ?? 5); return p && { start: [r3(p[0])], end: [r3(s.to!)], legs: [{ i: 0, path: p.map((q, k) => ({ x: q.x, z: q.z, yaw: q.yaw, d: 0, dir: k ? -1 : 0 })), rig: p }] }; }
  const fill = R.steps.every(s => s.to && s.from);
  if (fill) { // Everyone waits outside. The last one in is planned first, so that the ones before it know where it stands.
    const ends = T.map((_, i) => J.planes[i].at ?? R.steps.find(s => s.i === i)!.to!);
    for (let k = R.steps.length - 1; k >= 0; k--) { const s = R.steps[k], put = [...R.steps.slice(0, k).map(q => q.i), ...J.planes.flatMap((q, i) => (q.goal === 'stay' ? [i] : []))], wait = R.steps.slice(k + 1).map(q => q.i), o = [...put.flatMap(i => stands(T[i], ends[i])), ...wait.flatMap(i => footprint(T[i], start[i]!))];
      const p = search(s.i, s.to!, n => inside(n, s.from!), n => far(n, s.from!), o, s.dirs ?? [1], s.margin, s.share, s.cap); if (!p) return null; start[s.i] = r3(p[p.length - 1]); legs.unshift({ i: s.i, path: reversed(p) }); }
    return { start: start as Pose[], end: ends.map(r3), legs };
  }
  const first = R.steps.find(s => s.from); void first; const now = start.slice();
  // Whoever has no place yet gets one from its own step, planned against how things stand then.
  for (const s of R.steps) {
    const others = T.flatMap((_, i) => (i !== s.i && now[i] ? stands(T[i], now[i]!) : [])), here = now[s.i];
    if (s.back) { const l = legs.filter(q => q.i === s.i).at(-1)!; const p = reversed(l.path); if (rigHit(J, s.i, p, others)) { say(`  ${T[s.i]} cannot go back the way it came`); return null; } now[s.i] = r3(p[p.length - 1]); legs.push({ i: s.i, path: p }); }
    else if (s.out) { const p = search(s.i, here!, n => inside(n, s.out!) && (J.planes[s.i].goal !== 'box' || overhang(AIRCRAFT[T[s.i]], n, J.box!) < -0.8), n => far(n, s.out!), others, s.dirs ?? [1], s.margin, s.share, s.cap); if (!p) return null; now[s.i] = r3(p[p.length - 1]); legs.push({ i: s.i, path: p }); }
    else if (!here) { const p = search(s.i, s.to!, n => inside(n, s.from!), n => far(n, s.from!), others, s.dirs ?? [1], s.margin, s.share, s.cap); if (!p) return null; start[s.i] = r3(p[p.length - 1]); now[s.i] = s.to!; legs.push({ i: s.i, path: reversed(p) }); }
    else { const p = search(s.i, s.to!, n => Math.abs(n.d) < 1e-6 && Math.hypot(n.x - here.x, n.z - here.z) < 0.6 && Math.abs(wrap(n.yaw - here.yaw)) < rad(6), n => Math.max(0, Math.hypot(n.x - here.x, n.z - here.z) * 1.1 + Math.abs(wrap(n.yaw - here.yaw)) * Math.max(2, AIRCRAFT[T[s.i]].wheelbase / Math.tan(Math.min(rad(33), rad(AIRCRAFT[T[s.i]].maxTowAngle * 0.62)))) * 0.6), others, s.dirs ?? [1, -1], s.margin, s.share, s.cap); if (!p) return null; now[s.i] = s.to!; legs.push({ i: s.i, path: reversed(p) }); }
  }
  return { start: start as Pose[], end: now as Pose[], legs };
}
const rigHit = (J: JobDef, i: number, path: Node[], others: Poly[]) => anyHit(rigSweep(J.planes[i].type, tugOf(J), path, 0.12), others);
export const goalZone = (J: JobDef, i: number): Zone => (J.planes[i].goal === 'box' ? J.box! : J.zone);
/** Where the tug waits: a few metres short of the first plane's bar, a little off line, as the game sets it up. */
export function tugStart(J: JobDef, i: number, p: Pose): Pose { const t = tugPoseFor(AIRCRAFT[J.planes[i].type], tugOf(J), p, 0, 1), c = Math.cos(t.yaw), s = Math.sin(t.yaw); return { x: t.x - c * 3 - s * 0.35, z: t.z + s * 3 - c * 0.35, yaw: t.yaw + rad(4) }; }
export async function driveJob(J: JobDef, S: { start: Pose[]; legs: Leg[] }, ground?: Surface): Promise<{ time: number; gap: number; gapWhere: string; end: Pose[]; events: string[]; why?: string }> {
  const tug = tugOf(J), T = J.planes.map(q => q.type), hard = solids(J), w = await TowWorld.create(); if (ground) w.surface = ground; w.setTug(tug, tugStart(J, S.legs[0].i, S.start[S.legs[0].i])); const planes = S.start.map((p, i) => w.addAircraft(`${T[i]}-${i}`, T[i], p)); hard.forEach(o => w.addObstacle(o)); { const d = doorOf(J); if (d) w.addDoor(d, { open: 1, run: 0 }); } J.planes.forEach((q, i) => { if (q.goal === 'stay') w.bars.get(planes[i].id)!.stowed = true; }); for (let i = 0; i < 60; i++) w.step(); w.drainEvents();
  const bot = new Bot(w); let gap = 9, gapWhere = '', n = 0; bot.onStep = () => { const h = w.hooked; if (!h || n++ % 3) return; const c = w.clearance(h.aircraft, Math.min(gap, 3)); if (c && c.distance < gap) { gap = c.distance; gapWhere = `${c.partA} / ${c.partB} ${c.b}`; } };
  const R = RECIPES[J.id], walls = [...hard, ...panels(J)].map(wallPoly), done = (why?: string) => { const e = bot.log.events.filter(q => q.type !== 'clunk' && !(q.type === 'bar-bump' && q.value < 0.12)), out = { time: Math.round(bot.log.time), gap: +gap.toFixed(2), gapWhere, end: planes.map(a => r3(a.pose)), events: e.map(q => JSON.stringify(q)), why }; w.dispose(); return out; };
  const go = (to: Pose, but = -1) => { const b = w.tug.body, stand = (own: boolean) => planes.flatMap((q, i) => (J.planes[i].goal === 'stay' ? at(T[i], q.pose) : [...at(T[i], q.pose), ...(i === but && !own ? [] : [barPoly(T[i], q.pose, q.steer)])])), /* Round the bar that it is after as well, where there is room for that. */ p = [true, false].flatMap(own => [0.7, 0.45, 0.2].map(m => ({ own, m }))).reduce<Node[] | null>((r, { own, m }) => r ?? tugPath(tug, { x: b.pos.x, z: b.pos.z, yaw: b.yaw }, to, [...walls, ...stand(own)], B, 60000, m), null); if (!p) { bot.log.why = 'no way for the tug'; return false; } return bot.drive(p, to); };
  const steer = (a: typeof planes[number], rig: Rig[]) => { const m = new RigModel(a.spec, tug), pilot = new Pilot(m, { path: rig, wheel: [], straight: false }, 0.6); w.tug.speedLimit = 1.2; for (let i = 0; i < 9000; i++) { if (pilot.drive(w)) return true; bot.tick(1 / 30); } bot.log.why = `still going, ${pilot.worst.toFixed(2)} m off`; return false; };
  for (const l of S.legs) { const a = planes[l.i]; if (!go(Bot.before(T[l.i], tug, a.pose, a.steer), l.i) || !bot.hook(a)) return done(`to ${T[l.i]}: ${bot.log.why}`); if (l.rig ? !steer(a, l.rig) : !bot.tow(a, l.path)) return done(`towing ${T[l.i]}: ${bot.log.why}`); bot.drop(a); }
  if (R.tug && !go(R.tug)) return done(`tug out: ${bot.log.why}`);
  for (const [i, q] of J.planes.entries()) { const o = overhang(AIRCRAFT[q.type], planes[i].pose, goalZone(J, i)); if (q.goal !== 'stay' && o > 0) return done(`${q.type} sticks out ${o.toFixed(2)} m`); }
  return done();
}
