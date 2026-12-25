import { mainGearX, noseX, planHull, rad, tailX, toWorld, wrap, type AircraftSpec, type Pose } from '../engine/index.ts';
import type { Rope, RopeName } from '../tiedown/rules.ts';

/**
 * What the line crew does once the propeller has stopped: chocks on both main wheels, then a rope to each wing and one to the tail.
 * The player picks what to do next, and the figure walks there round the outside of the aircraft, never through the propeller. No drawing.
 */
/** An aircraft that comes in on its own power cannot be nudged onto its anchors by the inch, as one on a towbar can, so a longer and flatter rope will do. Degrees from straight down. */
export const LONGEST = 60;
export const reaches = (r: Rope) => r.angle <= LONGEST;
export type StepId = 'chock left' | 'rope left' | 'rope tail' | 'rope right' | 'chock right';
export interface Step { id: StepId; /** Where the hands are busy, on the ground, for the mark on the screen. */ mark: { x: number; z: number }; /** 0 to 1. */ done: number; /** The rope that cannot reach its anchor. */ short: boolean; rope?: RopeName }
interface Stop { x: number; z: number }
const TAKES = { chock: 0.8, rope: 1.3 }, WALK = 1.9, JOG = 3.4;
/** Points round an aircraft, in its own frame, that a person can walk between without going under anything: nose, wingtips, behind the wing, tail. */
function ring(s: AircraftSpec): Stop[] {
  const tip = planHull(s).reduce((a, p) => (p.z > a.z ? p : a)), w = s.wing, front = w.rootLeX + 1.4, back = w.rootLeX - w.rootChord - 0.9, out = tip.z + 0.9, tail = tailX(s), wide = s.stab.span / 2 + 0.6;
  const half = [{ x: front, z: out }, { x: back, z: out }, { x: back, z: wide }, { x: tail + 0.4, z: wide }]; return [{ x: noseX(s) + 2, z: 0 }, ...half.map(p => ({ x: p.x, z: -p.z })), { x: tail - 0.8, z: 0 }, ...[...half].reverse()];
}
export class Secure {
  readonly steps: Step[]; /** What is being done or walked to. */ at: Step | null = null; private queue: Step[] = []; private path: Stop[] = [];
  x: number; z: number; yaw: number; /** m/s */ speed = 0; /** Bent down at work, 0 to 1. */ bent = 0; private node = 0; private goal: Stop | null = null; private readonly nodes: Stop[]; private readonly stands: Map<StepId, { node: number; to: Stop; face: Stop }>;
  /** Set for one update when a step is finished. */ finished: Step | null = null;
  constructor(readonly spec: AircraftSpec, readonly pose: Pose, readonly ropes: Rope[], from: { x: number; z: number; yaw: number }) {
    this.x = from.x; this.z = from.z; this.yaw = from.yaw; this.nodes = ring(spec).map(p => toWorld(p, pose));
    const s = spec, back = s.wing.rootLeX - s.wing.rootChord, xs = mainGearX(s), wheel = (k: number) => ({ x: xs.reduce((a, b) => a + b, 0) / xs.length, z: k * s.track / 2 }), W = (p: Stop) => toWorld(p, pose), by = (n: RopeName) => ropes.find(r => r.name === n)!;
    const behind = (p: Stop) => ({ x: Math.min(p.x - 0.5, back - 0.15), z: p.z }), L = (p: { x: number; z: number }) => { const dx = p.x - pose.x, dz = p.z - pose.z, c = Math.cos(pose.yaw), n = Math.sin(pose.yaw); return { x: dx * c - dz * n, z: dx * n + dz * c }; };
    const tail = L(by('tail').hole), side = 0.75; this.stands = new Map(); const steps: Step[] = [];
    for (const [id, node, p, stand, rope] of [['chock left', 3, wheel(-1), behind(wheel(-1)), undefined], ['rope left', 3, L(by('left').hole), behind(L(by('left').hole)), 'left'], ['rope tail', 5, tail, { x: Math.min(tail.x, tailX(s) + 0.3), z: side }, 'tail'], ['rope right', 7, L(by('right').hole), behind(L(by('right').hole)), 'right'], ['chock right', 7, wheel(1), behind(wheel(1)), undefined]] as [StepId, number, Stop, Stop, RopeName | undefined][]) {
      this.stands.set(id, { node, to: W(stand), face: W(p) }); steps.push({ id, mark: W(p), done: 0, short: rope ? !reaches(by(rope)) : false, rope });
    } this.steps = steps;
  }
  /** Everything that can be done is done. */ get over() { return this.steps.every(s => s.done >= 1 || s.short); }
  /** What a careful hand does next: wheels first, and the near side before the far one. */
  get next(): Step | null { const open = this.steps.filter(s => s.done < 1 && !s.short && s !== this.at && !this.queue.includes(s)); return open.find(s => s.id.startsWith('chock')) ?? open.sort((a, b) => this.far(a) - this.far(b))[0] ?? null; }
  private far(s: Step) { return Math.hypot(s.mark.x - this.x, s.mark.z - this.z); }
  /** Ask for a step. Several can wait in line. */
  pick(s: Step) { if (s.done >= 1 || s.short || s === this.at || this.queue.includes(s)) return; this.queue.push(s); }
  /** Whether a step is waiting its turn. */ waits(s: Step) { return s === this.at || this.queue.includes(s); }
  private route(s: Step) {
    const to = this.stands.get(s.id)!, n = this.nodes.length, d = (to.node - this.node + n) % n, way = d <= n / 2 ? 1 : -1; this.path = []; for (let k = this.node, i = Math.min(d, n - d); i >= 0; i--, k = (k + way + n) % n) this.path.push(this.nodes[k]);
    // Already on that side of the aircraft: straight on, without going back to the corner first.
    if (d === 0) this.path = []; this.path.push(to.to); this.node = to.node; this.goal = to.face;
  }
  update(dt: number) {
    this.finished = null; if (!this.at && this.queue.length) { this.at = this.queue.shift()!; this.route(this.at); }
    let want = 0, face = this.yaw; const p = this.path[0];
    if (p) {
      const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz), last = this.path.length === 1; let rest = d; for (let i = 1; i < this.path.length; i++) rest += Math.hypot(this.path[i].x - this.path[i - 1].x, this.path[i].z - this.path[i - 1].z);
      if (d < (last ? 0.06 : 0.7)) this.path.shift(); else { want = Math.min(rest > 4 ? JOG : WALK, last ? 0.4 + d * 2.2 : JOG); face = Math.atan2(-dz, dx); const s = Math.min(d, this.speed * dt); this.x += dx / d * s; this.z += dz / d * s; }
    } else if (this.at && this.goal) {
      face = Math.atan2(-(this.goal.z - this.z), this.goal.x - this.x); if (this.bent > 0.7) { this.at.done = Math.min(1, this.at.done + dt / (this.at.rope ? TAKES.rope : TAKES.chock)); if (this.at.done >= 1) { this.finished = this.at; this.at = null; } }
    }
    this.bent += ((this.at && !p ? 1 : 0) - this.bent) * (1 - Math.exp(-dt * 7)); this.speed += (want - this.speed) * (1 - Math.exp(-dt * 9)); this.yaw = wrap(this.yaw + wrap(face - this.yaw) * (1 - Math.exp(-dt * 9)));
  }
  /** Let the rest of the crew do what is left. */ all() { for (const s of this.steps) if (!s.short) s.done = 1; this.queue = []; this.at = null; this.path = []; }
}
/** Degrees of the flattest rope away from straight down, for the result card. */
export const flattest = (r: Rope[]) => (r.length ? Math.max(...r.map(q => q.angle)) : 0); void rad;
