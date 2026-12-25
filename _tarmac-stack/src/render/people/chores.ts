import type { Aircraft, AircraftSpec } from '../../engine/index.ts';
import type { PoseName } from './poses.ts';
import { guests, type Ground, type Post, type Yard } from './yard.ts';

interface P2 { x: number; z: number }
/** One thing to do: walk there, then do it for a while. */
export interface Step { /** Null: right where they are. */ at: Post | null; do: PoseName; /** Seconds. */ s: number; /** How the hands are on the way there. */ walk?: PoseName; pace?: number; /** Something to look at, in the towing frame. */ look?: { x: number; y: number; z: number }; /** What the fuel hose does meanwhile. */ hose?: boolean; /** Now and then, once. */ now?: PoseName }
/** Something the job's own aircraft or the parked ones offer. */ interface Plane { id: string; spec: AircraftSpec; pose: { x: number; z: number; yaw: number } }
/** Somebody's work: what is left of this chore, and how the way there goes. */
export interface Work { steps: Step[]; i: number; stage: 'go' | 'do'; t: number; route: P2[] | null; /** Out of the way of a tow, until it has passed. */ held: boolean; clear: number; last: string; /** Seconds spent standing on the way. */ stuck: number }
export const idle = (): Work => ({ steps: [], i: 0, stage: 'go', t: 0, route: null, held: false, clear: 0, last: '', stuck: 0 });

/** Everything there is to do on the ramp, and who is at what. The people come back for more whenever they have finished something. */
export class Chores {
  /** Aircraft that have just been left on their spot and want chocks, soonest first. */ private left: string[] = []; private taken = new Map<string, string>(); private n = 0; private done = new Map<string, number>(); private far: Plane[] = [];
  constructor(private yard: Yard, private rnd: () => number = Math.random) {}
  begin(g: Ground) { this.left = []; this.taken.clear(); this.done.clear(); this.n = 0; this.far = guests(g); }
  /** The tow has let go of this one. */ parked(id: string) { if (!this.left.includes(id)) this.left.push(id); }
  get waiting() { return this.left.length > 0; }
  /** Nobody is at it any more. */ release(who: string) { for (const [k, v] of this.taken) if (v === who) this.taken.delete(k); }
  private take(k: string, who: string) { if ((this.taken.get(k) ?? who) !== who) return false; this.taken.set(k, who); return true; }

  /** Something new for somebody who stands at `at`. `keep` is where the job is going on: nobody starts anything there. `world` holds the job's own aircraft. */
  next(who: string, at: P2, world: readonly Aircraft[], keep: (p: P2) => boolean, last: string, mechanic: boolean): { name: string; steps: Step[] } {
    this.release(who); const near = world as unknown as Plane[], y = this.yard, r = this.rnd, some = <T>(a: T[]) => a[Math.floor(r() * a.length) % a.length], ok = (s: { name: string; steps: Step[] } | null) => (s && s.steps.length && s.steps.every(q => !q.at || !keep(q.at)) ? s : null); this.n++;
    const list: [string, number, () => { name: string; steps: Step[] } | null][] = [
      ['chock', this.left.length ? 50 : 0, () => { const id = this.left[0], a = near.find(q => q.id === id), w = a && y.wheel(a, near); if (!a || !w) { this.left.shift(); return null; } if (!this.take(id, who)) return null; const s = y.store(), close = s && Math.hypot(s.x - w.x, s.z - w.z) < 60, tasks: Step[] = close ? [{ at: s, do: 'touch', s: 1.6 }] : []; return { name: 'chock', steps: [...tasks, { at: w, do: 'chock', s: 6, walk: 'carry', pace: 1.7, look: { ...w.wheel, y: 0.2 } }, { at: null, do: 'hips', s: 2.2 }] }; }],
      ['fuel', y.fuel ? 9 : 0, () => { const f = y.fuel; if (!f || !this.take('fuel', who)) return null; const wing = (i: number): Step => ({ at: f.wings[i], do: 'fill', s: 26 + 14 * r(), walk: 'haul', pace: 1.05, hose: true, look: f.wings[i].cap }); return { name: 'fuel', steps: [{ at: f.reel, do: 'touch', s: 2.4 }, wing(0), wing(1), { at: f.reel, do: 'haul', s: 1.4, walk: 'haul', pace: 1.05, hose: true }, { at: null, do: 'touch', s: 2 }, { at: f.desk, do: 'write', s: 9 }] }; }],
      ['round', 5, () => { const all = [...near.filter(a => (a as unknown as Aircraft).parkingBrake), ...this.far].filter(a => Math.hypot(a.pose.x - at.x, a.pose.z - at.z) < 75 && a.spec.span < 24), a = some(all); if (!a || !this.take(a.id, who)) return null; const c = y.circle(a, near); if (c.length < 2) return null; const turn = r() < 0.5 ? c : c.reverse(), h = a.spec.wing.y; return { name: 'round', steps: turn.map((p, i): Step => ({ at: p, do: i % 2 ? 'write' : mechanic ? 'touch' : 'hips', s: 4 + 4 * r(), walk: 'board', pace: 1.25, look: { x: p.x + Math.cos(p.yaw) * 1.6, y: h + 0.1, z: p.z - Math.sin(p.yaw) * 1.6 } })) }; }],
      ['wheel', 5, () => { const all = [...near.filter(a => (a as unknown as Aircraft).parkingBrake), ...this.far].filter(a => Math.hypot(a.pose.x - at.x, a.pose.z - at.z) < 75), a = some(all); if (!a || !this.take(a.id, who)) return null; const w = y.wheel(a, near); return w && { name: 'wheel', steps: [{ at: w, do: 'chock', s: 5 + 3 * r(), pace: 1.35, look: { ...w.wheel, y: 0.2 } }, { at: null, do: 'kneel', s: 2.5, look: { ...w.wheel, y: 0.6 } }, { at: null, do: 'radio', s: 4 }] }; }],
      ['drain', 3, () => { const d = y.drains(), p = d.length ? some(d) : null; return p && this.take(`drain${Math.round(p.x)}`, who) ? { name: 'drain', steps: [{ at: p, do: 'drain', s: 6, look: { x: p.x + 0.7, y: 0.4, z: p.z } }, { at: null, do: 'sample', s: 5, look: { x: p.x + 0.7, y: 2.2, z: p.z + 0.4 } }, { at: { x: p.x, z: p.z + 3.2, yaw: 0 }, do: 'write', s: 5, walk: 'board' }] } : null; }],
      ['lean', 4, () => { const l = y.leans().map((p, i) => ({ p, i })).filter(q => (this.taken.get(`lean${q.i}`) ?? who) === who), q = l.length ? some(l) : null; if (!q || !this.take(`lean${q.i}`, who)) return null; const k = some(['leanfold', 'leanmug', 'leanphone', 'leanhands'] as PoseName[]); return { name: 'lean', steps: [{ at: q.p, do: k, s: 14 + 12 * r(), pace: 1.1, ...(k === 'leanmug' ? { now: 'leansip' as PoseName } : {}) }] }; }],
    ];
    const open = list.filter(l => l[1] > 0).map(l => ({ l, w: l[1] * (l[0] === last ? 0.1 : 1) / (1 + (this.done.get(l[0]) ?? 0) * 0.6) * (0.5 + r()) })).sort((a, b) => b.w - a.w); for (const { l } of open) { const s = ok(l[2]()); if (s) { this.done.set(s.name, (this.done.get(s.name) ?? 0) + 1); if (s.name === 'chock') this.left.shift(); return s; } this.release(who); } return { name: 'wait', steps: [{ at: null, do: 'pockets', s: 6 }] };
  }
}
