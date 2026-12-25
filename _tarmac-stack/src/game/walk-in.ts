import { clamp, overlaps, patchesAt, planHull, toWorld, wrap, type AircraftSpec, type Obstacle, type Pose } from '../engine/index.ts';
import type { Signal, StopCall, Trouble, Walker } from './walkers.ts';

/**
 * Two people who walk a big aircraft in to its stand, one outside each wingtip, while somebody else marshals it. They wait where it turns in,
 * keep level with their wingtip and show the marshaller clear, slow or stop. They look and signal, and nothing more: what the marshaller and the
 * pilot do about it is up to the job. No drawing and no browser code. The walkers have the shape of the ones on a tow, so `WalkerFigure` draws them.
 *
 * Rules used: a wing walker shows clear only while the wingtip's whole path is clear, and a stop from either side stops the aircraft at once.
 * The distances and the reaction time are the ones of the tow (`walkers.ts`), which are estimates.
 */
type P = { x: number; z: number };
/** Something that stands on the ramp: its outline on the ground, convex, and the heights it takes up, metres. */
export interface Outline { id: string; pts: P[]; lo: number; hi: number; /** Metres of air a wing needs above or below it. */ air?: number }
/** The aircraft that comes in. `speed` is over the ground, forwards, m/s. `steer` is the nose wheel, radians, positive left. `slowing` is how hard the pilot brakes, m/s². */
export interface Incoming { spec: AircraftSpec; pose: Pose; speed: number; steer?: number; slowing?: number }
export interface WalkInPlan { /** Where the nose wheel should stop, and which way the nose points then. */ stand: Pose; /** How far before the stand they wait for it, metres. */ meet?: number; /** Or the two places themselves, the left wingtip's first: for a way in that swings, where one of them would stand under the wing. */ wait?: [P, P] }

/** Airliners and long range business jets. Nobody walks the wings of a light aircraft or a small jet. */
export const walksIn = (s: AircraftSpec) => s.span > 24;
/** Aircraft and other things of a job, as outlines. Leave the one that comes in out of `aircraft`. */
export function outlines(aircraft: { id: string; spec: AircraftSpec; pose: Pose }[], things: readonly Obstacle[] = []): Outline[] {
  return [...aircraft.flatMap(a => patchesAt(a.spec, a.pose).map(p => ({ id: a.id, pts: p.pts, lo: p.lo, hi: p.hi, air: OVER }))), ...things.map(o => ({ id: o.name, pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => toWorld({ x: i * o.w / 2, z: j * o.d / 2 }, { x: o.x, z: o.z, yaw: o.yaw ?? 0 })), lo: 0, hi: o.h }))];
}

/** Seconds from seeing something to showing it. */ const REACT = 0.35;
/** Seconds the marshaller and the pilot take between them to pass a stop on. */ const RELAY = 1.3;
/** Closer than this is trouble, and closer than that worth a slow, metres. */ const TOUCH = 0.3, TIGHT = 0.75;
const STEP = 0.4, LOOK = 0.12, WALK = 1.7, JOG = 4.2, /** A person fits under anything higher than this, metres. */ HEAD = 1.95;
/** One wing passing over another by less than this still counts as a touch, because nobody on a ramp lets it: a winglet clears a small jet's wing by 1.9 m. Low things need less. Estimates. */ const OVER = 2.2, LOW = 0.5;
const HOLD: Record<Signal, number> = { idle: 0.3, clear: 0.5, slow: 0.9, stop: 0.9 };
interface View { /** Metres of travel to the trouble. */ d: number; /** Smallest gap on the way. */ near: number; why: Trouble; what: string }
interface Block extends Outline { x: number; z: number; r: number }

const gapTo = (p: P, a: P, b: P) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); };
/** Distance between two convex outlines, and the point where it is measured. Zero when they overlap. */
function between(a: P[], b: P[]) {
  if (overlaps(a, b)) return { d: 0, at: a[0] }; let d = Infinity, at = a[0];
  for (const [u, v] of [[a, b], [b, a]]) for (const p of u) for (let i = 0; i < v.length; i++) { const q = gapTo(p, v[i], v[(i + 1) % v.length]); if (q < d) { d = q; at = p; } }
  return { d, at };
}
const round = (pts: P[]) => { const x = pts.reduce((s, p) => s + p.x, 0) / pts.length, z = pts.reduce((s, p) => s + p.z, 0) / pts.length; return { x, z, r: Math.max(...pts.map(p => Math.hypot(p.x - x, p.z - z))) }; };

export class WalkIn {
  /** The aircraft's left wingtip, then its right. */ readonly walkers: [Walker, Walker];
  /** Every stop called. */ readonly calls: StopCall[] = [];
  /** Set for one update when a stop is called, for the sound. */ whistle: 'long' | null = null;
  private seen: [View | null, View | null] = [null, null]; private want: [Signal, Signal] = ['clear', 'clear']; private since = [9, 9]; private open: (StopCall | null)[] = [null, null]; private look = 0; private time = 0; private joined = [false, false]; private readonly tip: P; private readonly blocks: Block[]; private readonly reach: number;
  constructor(readonly spec: AircraftSpec, readonly plan: WalkInPlan, things: Outline[]) {
    this.blocks = things.map(o => ({ ...o, ...round(o.pts) })); this.tip = planHull(spec).reduce((s, p) => (p.z > s.z ? p : s)); this.reach = Math.max(spec.length, spec.span) * 0.75;
    const w = (side: -1 | 1): Walker => { const g = this.wait(side); return { side, x: g.x, z: g.z, yaw: wrap(plan.stand.yaw + Math.PI), speed: 0, signal: 'clear', why: null, what: null, held: 9, room: Infinity }; }; this.walkers = [w(-1), w(1)];
  }
  /** Somebody shows stop. */ get stopped() { return this.walkers.some(w => w.signal === 'stop'); }
  /** Nothing moves these outlines but this: call it when a vehicle has driven somewhere else. */
  move(id: string, things: Outline[]) { for (let i = this.blocks.length - 1; i >= 0; i--) if (this.blocks[i].id === id) this.blocks.splice(i, 1); this.blocks.push(...things.map(o => ({ ...o, ...round(o.pts) }))); }

  /** Once a frame. `marshaller` is where the person with the wands stands: the walkers signal to them. */
  update(a: Incoming, marshaller: P, dt: number) {
    this.whistle = null; if (dt <= 0) return; this.time += dt; this.look -= dt; if (this.look <= 0) { this.look = LOOK; this.judge(a); }
    const v = Math.max(0, a.speed), stop = v * (REACT + RELAY) + v * v / (2 * (a.slowing ?? 0.6)) + 0.3;
    this.walkers.forEach((m, i) => {
      const q = this.seen[i], d = q?.d ?? Infinity, moving = v > 0.05; m.room = d; m.held += dt;
      // A stop stands until the aircraft does. After that they let it go on only if the way is open.
      const s: Signal = m.signal === 'stop' && (moving || d < 1.2) && d < Infinity ? 'stop' : d < stop ? 'stop' : d < stop * 1.5 + 1.5 || q && q.near < TIGHT ? 'slow' : 'clear';
      if (s !== this.want[i]) { this.want[i] = s; this.since[i] = 0; } else this.since[i] += dt;
      if (s !== m.signal && this.since[i] >= REACT && (m.held >= HOLD[m.signal] || s === 'stop')) { m.signal = s; m.held = 0; if (s === 'stop') { if (this.walkers[1 - i].signal !== 'stop') this.whistle = 'long'; this.calls.push(this.open[i] = { at: this.time, why: q!.why, what: q!.what, speed: v, room: q!.d, took: null, side: m.side }); } }
      if (m.signal === 'clear') m.why = m.what = null; else if (q) { m.why = q.why; m.what = q.what; }
      const c = this.open[i]; if (c && !moving) { c.took = this.time - c.at; this.open[i] = null; } this.walk(m, i, a, marshaller, dt);
    });
  }
  /** Roll the aircraft on as it is steered now and find the first trouble on each side. */
  private judge(a: Incoming) {
    const s = this.spec, v = Math.max(0.3, a.speed), far = Math.min(26, Math.max(7, (v * (REACT + RELAY) + v * v / (2 * (a.slowing ?? 0.6))) * 1.6 + 3)), out: [View | null, View | null] = [null, null], now = [Infinity, Infinity], near = this.blocks.filter(b => Math.hypot(b.x - a.pose.x, b.z - a.pose.z) < b.r + this.reach + far);
    let { x, z, yaw } = a.pose; const steer = a.steer ?? 0; if (near.length) for (let k = 0; k * STEP <= far; k++) {
      const pose = { x, z, yaw }, c = Math.cos(yaw), n = Math.sin(yaw), d = k * STEP;
      for (const p of patchesAt(s, pose)) { const o = round(p.pts); for (const b of near) {
        if (Math.hypot(o.x - b.x, o.z - b.z) > o.r + b.r + TIGHT || p.lo > b.hi + (b.air ?? LOW) || b.lo > p.hi + (b.air ?? LOW)) continue; const g = between(p.pts, b.pts); if (g.d > TIGHT) continue; const i = (g.at.x - x) * n + (g.at.z - z) * c < 0 ? 0 : 1; if (k === 0) now[i] = Math.min(now[i], g.d);
        const why: Trouble = /wing|engine/.test(p.name) ? 'wing' : /tail|fin/.test(p.name) ? 'tail' : 'body', bad = g.d < Math.max(0.05, Math.min(TOUCH, now[i] - 0.1)), q = out[i]; if (!q) out[i] = { d: bad ? d : Infinity, near: g.d, why, what: b.id }; else { q.near = Math.min(q.near, g.d); if (bad && d < q.d) Object.assign(q, { d, why, what: b.id }); }
      } }
      x += c * STEP * Math.cos(steer); z -= n * STEP * Math.cos(steer); yaw += Math.sin(steer) / s.wheelbase * STEP;
    }
    this.seen = out;
  }
  /** Where they stand until the aircraft comes: either side of the way in. */
  private wait(side: -1 | 1): P { const at = this.plan.wait?.[side < 0 ? 0 : 1]; if (at) return at; const s = this.plan.stand, back = this.plan.meet ?? this.spec.length * 1.2 + 8; return toWorld({ x: -back, z: side * (this.spec.span / 2 + 2.2) }, s); }
  /** Beside the wingtip and a little ahead of it, in sight of the marshaller. If something stands there, further in along the front of the wing. */
  private post(side: -1 | 1, pose: Pose): P { for (let k = 0; k < 10; k++) { const g = toWorld({ x: this.tip.x + 1.6 + k * 0.25, z: side * (this.tip.z + 1.1 - k * 0.7) }, pose); if (this.free(g)) return g; } return toWorld({ x: this.tip.x + 4, z: side * (this.tip.z - 2) }, pose); }
  private free(p: P) { const r = 0.45, dot = [{ x: p.x - r, z: p.z }, { x: p.x, z: p.z + r }, { x: p.x + r, z: p.z }, { x: p.x, z: p.z - r }]; return !this.blocks.some(b => b.lo < HEAD && Math.hypot(p.x - b.x, p.z - b.z) < b.r + r && overlaps(dot, b.pts)); }
  private walk(m: Walker, i: number, a: Incoming, to: P, dt: number) {
    const post = this.post(m.side, a.pose), skew = Math.abs(wrap(a.pose.yaw - this.plan.stand.yaw)), w = this.wait(m.side), h = { x: Math.cos(this.plan.stand.yaw), z: -Math.sin(this.plan.stand.yaw) };
    // They fall in as the wingtip comes level, and then stay with it.
    if (!this.joined[i] && skew < 0.5 && (post.x - w.x) * h.x + (post.z - w.z) * h.z > -3) this.joined[i] = true; const g = this.joined[i] ? post : w, dx = g.x - m.x, dz = g.z - m.z, d = Math.hypot(dx, dz), v = Math.max(0, a.speed);
    const want = d < 0.35 && m.speed < 0.1 || d < 0.08 ? 0 : Math.min(d * 1.6 + (this.joined[i] ? v * 0.85 : 0), d > 2 ? JOG : WALK + v); m.speed += clamp(want - m.speed, -4 * dt, 3 * dt); if (d > 1e-3) { const s = Math.min(d, m.speed * dt); m.x += dx / d * s; m.z += dz / d * s; }
    // Eyes on the aircraft while waiting for it, then towards the marshaller.
    const see = this.joined[i] ? to : a.pose, face = m.speed > 2.6 && d > 1.5 ? Math.atan2(-dz, dx) : Math.atan2(-(see.z - m.z), see.x - m.x); m.yaw = wrap(m.yaw + clamp(wrap(face - m.yaw), -5 * dt, 5 * dt));
  }
}
