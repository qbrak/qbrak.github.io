/** A driver inside the real page that only says where its thumbs should be. play.mjs puts real touches there, and the page runs on its own clock. Loaded by play.mjs, never shipped. */
import { AIRCRAFT, clamp, type Aircraft, type Pose } from '../../src/engine/index.ts';
import { JOBS, solids, tugOf } from '../../src/game/jobs/defs.ts';
import { PROOFS } from '../../src/game/jobs/levels.ts';
// @ts-ignore built from bot.ts by play.mjs, with every wait turned into an await
import { Bot } from 'thumb-bot';
import { panels } from './panels.ts';
import { Pilot } from './pilot.ts';
import { at, barPoly, tugPath, wallPoly, type Node } from './plan.ts';
import proofs from './proofs.json' with { type: 'json' };
import { RECIPES } from './recipes.ts';
import { RigModel } from './route.ts';

const g = (window as any).tow.game, B = { x0: -46, x1: 46, z0: -60, z1: 62 };
const T = (window as any).thumbs = { steer: 0, drive: 0, brake: false, taps: [] as string[], note: '', done: null as any };
let wake: { at: number; go: () => void } | null = null; { const f = g.frame.bind(g); g.frame = (ms: number) => { f(ms); if (wake && (g.world.time >= wake.at || g.done)) { const w = wake; wake = null; w.go(); } }; }
const wait = (s: number) => new Promise<void>(go => { wake = { at: g.world.time + s, go }; });
const tap = async (id: string) => { T.taps.push(id); for (let i = 0; i < 100 && T.taps.includes(id); i++) await new Promise(r => setTimeout(r, 20)); await wait(0.15); };
class Thumbs extends (Bot as any) {
  lim = 1;
  async run(s: number) { await wait(s); (this as any).log.time += s; }
  async shift(n: number) { /* One button that goes round. */ for (let i = 0; i < 3 && g.world.tug.gear !== n; i++) await tap('gear'); }
  ease(goal: number, steer: number) { const t = g.world.tug, dir = Math.sign(goal), v = t.forwardSpeed * dir, want = this.lim; T.brake = false; T.steer = clamp(steer, -1, 1); T.drive = dir * clamp((want - v) * 1.6 + want / Math.max(0.3, t.gearSpeed), v > want + 0.12 ? -0.3 : 0, 1); }
  hold() { T.drive = 0; T.brake = !g.world.hooked?.aligning && Math.abs(g.world.tug.forwardSpeed) > 0.03; }
}
(window as any).play = async (id: string) => {
  const J = JOBS.find(j => j.id === id)!, P = PROOFS[id], legs = (proofs as any)[id] as { i: number; path: number[][] }[], w = g.world, tug = tugOf(J), types = J.planes.map(q => q.type), planes: Aircraft[] = J.planes.map((q, i) => w.aircraft.find((a: any) => a.id === `${q.goal === 'stay' ? 'parked-' : ''}${q.type}-${i}`));
  const events: string[] = [], ev = g.event.bind(g); g.event = (e: any) => { if (e.type !== 'clunk') events.push(`${g.stats.time.toFixed(0)}s ${e.type} ${e.aircraft ?? e.a ?? ''} ${e.partA ?? ''} ${e.b ?? ''} ${e.partB ?? ''} ${e.cause ?? ''} ${(e.value ?? e.speed ?? 0).toFixed(2)}`); ev(e); };
  const bot = Object.assign(new Thumbs(w) as any, { pace: 0.75 }), walls = [...solids(J), ...panels(J)].map(wallPoly); bot.pinIn = async (a: Aircraft) => { if (g.near?.aircraft !== a) return false; T.brake = false; await tap('hook'); return !!w.hooked; }; bot.unpin = () => tap('hook'); bot.brakes = async (a: Aircraft, on: boolean) => { if (a.parkingBrake !== on) await tap('brakes'); };
  const go = async (to: Pose, but = -1) => { const b = w.tug.body, stand = planes.flatMap((q, i) => (J.planes[i].goal === 'stay' ? at(types[i], q.pose) : [...at(types[i], q.pose), ...(i === but ? [] : [barPoly(types[i], q.pose, q.steer)])])), p = [0.7, 0.45, 0.2].reduce<Node[] | null>((r, m) => r ?? tugPath(tug, { x: b.pos.x, z: b.pos.z, yaw: b.yaw }, to, [...walls, ...stand], B, 60000, m), null); if (!p) { bot.log.why = 'no way for the tug'; return false; } return bot.drive(p, to); };
  const steer = async (a: Aircraft, path: Node[]) => { const m = new RigModel(a.spec, tug), end = P.end[0], rig = m.follow([...path].reverse()).reverse(); void end; const pilot = new Pilot(m, { path: rig, wheel: [], straight: false }, 0.6), t = w.tug; for (let i = 0; i < 9000; i++) { const s = t.steer, th = t.throttle, b = t.brake, stop = pilot.drive(w), q = { s: t.steer, th: t.throttle, b: t.brake }; t.steer = s; t.throttle = th; t.brake = b; if (stop) { await bot.stop(); return true; } T.steer = q.s; T.drive = q.th; T.brake = q.th === 0 && q.b > 0.05; await wait(0.03); } return false; };
  const end = (why?: string) => { T.drive = T.steer = 0; T.brake = false; const s = g.stats; return T.done = { id, why, finished: g.done, verdict: document.getElementById('verdict')!.textContent, goal: document.getElementById('goal')!.textContent, toast: document.getElementById('toast')!.textContent, time: Math.round(s.time), hooks: s.hooks, touches: s.touches, pins: s.pins, limits: s.limits, bumps: s.bumps, gap: +s.minGap.toFixed(2), events }; };
  try {
    if (w.door && w.door.open < 1) await tap('door');
    for (const l of legs) { const a = planes[l.i], path = l.path.map(([x, z, yaw, d, dir]) => ({ x, z, yaw, d, dir })) as Node[]; T.note = `to ${types[l.i]}`; if (!await go((Bot as any).before(types[l.i], tug, a.pose, a.steer), l.i) || !await bot.hook(a)) return end(`to ${types[l.i]}: ${bot.log.why}`); T.note = `towing ${types[l.i]}`; if (!(AIRCRAFT[types[l.i]].taildragger ? await steer(a, path) : await bot.tow(a, path))) return end(`towing ${types[l.i]}: ${bot.log.why}`); await bot.drop(a); }
    const R = RECIPES[id]; if (R.tug && !await go(R.tug)) return end(`tug out: ${bot.log.why}`); await wait(1); return end();
  } catch (e) { return end(`error ${(e as Error).message}`); }
};
