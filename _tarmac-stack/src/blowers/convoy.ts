import { Loop, type Part } from './path.ts';

/**
 * Three snow blowers working round the loop, one behind the other, each a lane further left than the one ahead. No drawing here, so a
 * test can run hours of it. Aircraft come first: the convoy asks for each part of the road before it drives in, and waits while it is taken.
 */
export const TRUCKS = 3;
/** Metres from one truck to the next, and the width one of them clears. */ export const GAP = 25, LANE = 3;
/** Lanes across the picture of what is cleared: the runway takes all of them, a taxiway the middle eight. */ export const LANES = 16;
/** Front of the head and tail, from the middle of a truck, m. */ export const NOSE = 5.9, TAIL = 5.3;
/** Clearing speed, m/s, and in thick snow when nobody sees far. Estimates, below the 11 m/s that the FAA plans fast clearing with. */ const WORK = 7.5, BLIND = 5;
const GAIN = 0.6, EASE = 0.9; /** The first truck when all three stand on the crossing, one behind the other. */ const START = GAP * (TRUCKS - 1) + 5;

/** Who has which part of the road. The live traffic's own `Road` fits here. */
export interface Roads { can(parts: Part[], who: object): boolean; take(parts: Part[], who: object): boolean; free(part: Part, who: object): void }
/** For an airport with no traffic on it: always free. */ export const EMPTY: Roads = { can: () => true, take: () => true, free: () => {} };
export interface Truck { x: number; z: number; yaw: number; /** Metres left of the middle line. */ side: number; /** Snow going through the head, 0 to 1. */ flow: number }
/** Something on the ground to stop for, in the airport's frame. */ export interface Block { x: number; z: number; r: number }

const ease = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
export class Convoy {
  readonly loop = new Loop(); readonly trucks: Truck[] = Array.from({ length: TRUCKS }, () => ({ x: 0, z: 0, yaw: 0, side: 0, flow: 0 }));
  /** Where the first truck is along the loop. */ s = 0; speed = 0; /** Out on the road, or waiting at the far side out of sight. */ out = false; /** Times round. */ lap = 0; /** What it is waiting for. */ held: Part | 'way' | null = null;
  /** What is cleared: a row for each lane, a column for each step along the loop. 255 is bare pavement. */ readonly bare: Uint8Array; readonly cols: number; private readonly wide: number; /** Counts up when `bare` has changed. */ stamp = 0;
  private rest = 0; private mine = new Set<Part>(); private fade = 0;
  constructor(cols = 1024) { this.cols = cols; this.wide = this.loop.length / cols; this.bare = new Uint8Array(cols * LANES); this.pose(); }
  /** Metres from the first truck's nose to the last one's tail. */ static readonly LONG = GAP * (TRUCKS - 1) + NOSE + TAIL;

  /** Set the scene for a new job. In lying snow the convoy is already on its way past the ramp, if the road there is free. */
  begin(roads: Roads, snowy: boolean) {
    for (const p of this.mine) roads.free(p, this); this.mine.clear(); this.bare.fill(0); this.stamp++; this.s = START; this.speed = 0; this.lap = 0; this.rest = 0; this.out = false; this.held = null; 
    // Past the ramp if the taxiway is free, otherwise on their way to it, or on the runway behind it.
    if (snowy) for (const [part, on] of [['front', 5], ['gates', 40], ['runway', 150]] as const) if (roads.take([part], this)) { const a = this.loop.range(part).a; this.mine.add(part); this.out = true; this.s = a + Convoy.LONG + on; this.speed = WORK; for (let i = 0; i < TRUCKS; i++) this.clear(i, a + (part === 'runway' ? 105 : 0), this.s - i * GAP); break; }
    this.pose();
  }
  /** Lane of a truck at a place along the loop. Each time round takes the next three lanes to the left, so nothing lands on what was cleared before it. */
  private lane(i: number, s: number) {
    const taxi = 4 + (this.lap % 3) * 2.5 + i, r = this.loop.range('runway'), wide = 1 + (this.lap % 5) * 3 + i, k = ease((s - r.a + 20) / 90) * (1 - ease((s - r.b + 110) / 70)), g = this.loop.range('gates'), home = 7.5, w = ease((s - g.a) / 60) * (1 - ease((s - this.loop.length + 60) / 50));
    return home + ((taxi + (wide - taxi) * k) - home) * w;
  }
  private clear(i: number, a: number, b: number) {
    for (let c = Math.max(0, Math.floor(a / this.wide)); c <= Math.min(this.cols - 1, Math.floor(b / this.wide)); c++) { const l = this.lane(i, c * this.wide), j = Math.floor(l); for (const [r, w] of [[j, 1 - (l - j)], [j + 1, l - j]]) if (r >= 0 && r < LANES && w > 0.05) { const k = r * this.cols + c; this.bare[k] = Math.max(this.bare[k], w > 0.5 ? 255 : 255 * w); } } this.stamp++;
  }
  private pose() { for (let i = 0; i < TRUCKS; i++) { const t = this.trucks[i], s = Math.max(0, this.s - i * GAP), a = this.lane(i, s), b = this.lane(i, s + 4); t.side = (a - (LANES - 1) / 2) * LANE; this.loop.at(s, t.side, t); t.yaw += Math.atan2((b - a) * LANE, 4); } }

  /** `snow` is what falls, 0 to 1, `lying` what is on the pavement, `sight` how far one can see. */
  step(dt: number, roads: Roads, snow: number, lying: number, sight: number, blocks: readonly Block[] = []) {
    // New snow slowly covers what they cleared.
    this.fade += dt * snow * 1.5; if (this.fade >= 1) { const n = Math.floor(this.fade); this.fade -= n; for (let k = 0; k < this.bare.length; k++) if (this.bare[k]) this.bare[k] = Math.max(0, this.bare[k] - n); this.stamp++; }
    const work = snow > 0.05 || lying > 0.16; if (!this.out) { this.rest -= dt; if (!work || this.rest > 0) return; this.out = true; this.s = START; this.speed = 0; }
    let goal = Math.min(sight < 400 ? BLIND : WORK, this.loop.bend(this.s - Convoy.LONG, Convoy.LONG + 14)), stop = Infinity; this.held = null;
    // The next part of the road: ask in good time, and stop short of it until it is free.
    for (const p of this.loop.parts) {
      if (this.s - Convoy.LONG > p.b) { if (this.mine.delete(p.part)) roads.free(p.part, this); continue; } if (this.mine.has(p.part)) continue; const far = p.a - NOSE - 6 - this.s; if (far < -10 || far > 45) continue;
      if (roads.take([p.part], this)) this.mine.add(p.part); else { stop = Math.min(stop, far); this.held = p.part; }
    }
    // Somebody or something in the way of any of the trucks.
    for (const b of blocks) for (const t of this.trucks) { const c = Math.cos(t.yaw), q = -Math.sin(t.yaw), ax = b.x - t.x, az = b.z - t.z, along = ax * c + az * q, over = Math.abs(-ax * q + az * c); if (along > 0 && along < 60 && over < 2.6 + b.r) { const far = Math.max(0, along - NOSE - b.r - 6); if (far < stop) { stop = far; this.held = 'way'; } } }
    const end = this.loop.length - 1 - this.s; if (end < stop) stop = end; goal = Math.min(goal, Math.sqrt(2 * EASE * 0.8 * Math.max(0, stop)));
    this.speed = goal < this.speed ? Math.max(goal, this.speed - Math.max(EASE, stop < this.speed * 1.5 ? 3 : 0) * 1.3 * dt) : Math.min(goal, this.speed + GAIN * dt); if (goal < 0.12) this.speed = 0;
    const was = this.s; this.s += this.speed * dt; const g = this.loop.range('gates').a, e = this.loop.range('runway').b - 20;
    for (let i = 0; i < TRUCKS; i++) { const at = this.s - i * GAP, on = at > g && at < e && this.speed > 0.5; if (on && Math.floor(at / this.wide) !== Math.floor((was - i * GAP) / this.wide)) this.clear(i, was - i * GAP, at + NOSE); const t = this.trucks[i]; t.flow += ((on ? 0.75 + 0.25 * Math.sin(at * 0.19 + i * 2) : 0) - t.flow) * Math.min(1, dt * 1.5); }
    this.pose(); if (this.loop.length - 1 - this.s < 0.5) { for (const p of this.mine) roads.free(p, this); this.mine.clear(); this.lap++; this.out = false; this.speed = 0; this.s = START; this.rest = 12; for (const t of this.trucks) t.flow = 0; this.pose(); }
  }
}
/** The trucks as things a pilot stops for: points round each one, no more than about three metres apart. Fills and returns `into`. */
export interface Worker { edge: { x: number; z: number }[]; vx: number; vz: number; worker: true }
export function outline<T extends { edge: { x: number; z: number }[]; vx: number; vz: number; worker?: boolean }>(c: Convoy, into: T[]): (T | Worker)[] {
  if (!c.out) { into.length = 0; return into; } while (into.length < TRUCKS) into.push({ edge: ROUND.map(() => ({ x: 0, z: 0 })), vx: 0, vz: 0, worker: true } as unknown as T);
  c.trucks.forEach((t, i) => { const f = Math.cos(t.yaw), g = -Math.sin(t.yaw), w = into[i]; ROUND.forEach(([a, b], k) => { w.edge[k].x = t.x + f * a - g * b; w.edge[k].z = t.z + g * a + f * b; }); w.vx = f * c.speed; w.vz = g * c.speed; }); return into;
}
const ROUND = [-TAIL, -2.5, 0, 2.5, NOSE].flatMap(a => [[a, 1.7], [a, -1.7]]).concat([[NOSE, 0], [-TAIL, 0]]);
