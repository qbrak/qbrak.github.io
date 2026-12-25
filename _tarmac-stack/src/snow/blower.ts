import { HEAD, WHEELS, muzzle } from '../blowers/truck-mesh.ts';
import { BACK, FAST, MOST, drift, jet, type Hands } from '../blowers/drive/rules.ts';
import type { Box } from './jobs.ts';
import { CELL, DENSITY, footing, type SnowLayer } from './layer.ts';

/**
 * The airport's snow blower on the ramp's own snow: it eats the wall that the plow has pushed up and throws it where nobody needs to go.
 * The truck drives, bites and throws by the rules of `src/blowers/drive/rules.ts`; the ground, the goal and what counts are the ramp's.
 * It changes the snow only by `take`, `add` and `press`, like the plow. No drawing here, so tests can play it.
 */
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
/** Snow the head holds before it is stuffed, kg. */ const GUT = 620;
/** Snow no higher than this is not in anybody's way, metres. */ export const LOW = 0.14;
/** Whole seconds of road between two looks at what is left. */ const LOOK = 0.3;
export const within = (p: { x: number; z: number }, b: Box, spare = 0) => Math.abs(p.x - b.x) < b.w / 2 + spare && Math.abs(p.z - b.z) < b.d / 2 + spare;
export type Said = 'choke' | 'clear' | 'back' | 'plane' | 'bump' | 'done';
export interface Site { /** The way through the wall that has to be opened. */ gap: Box; /** Share of the snow there that has to go. */ goal: number; /** Where the snow may land. */ dump: Box[]; /** Ground that has to stay clear. */ keep: Box[]; /** Where the truck may drive. */ yard: Box; truck: { x: number; z: number; yaw: number }; /** What stands about: middle and radius. */ solid: { x: number; z: number; r: number; plane?: boolean }[] }

export class Blower {
  readonly truck: { x: number; z: number; yaw: number; speed: number; wheel: number; turn: number; far: number }; readonly hands: Hands = { steer: 0, lever: 0, turn: 0.36, far: 38 };
  /** Revs of the blower, 1 is full. */ rpm = 1; /** Snow in the head, 0 to 1. */ fill = 0; /** Kilograms a second going out now. */ flow = 0; /** Seconds until a stuffed blower turns again. */ choked = 0; time = 0; done = false; readonly said: Said[] = [];
  /** Kilograms, and how often it choked or touched something. */ readonly tally = { dump: 0, back: 0, plane: 0, chokes: 0, bumps: 0 }; readonly first: number; left: number; readonly mark = { x: 0, z: 0, good: false };
  private gut = 0; private wait = 0; private f = footing(); private was = [0, 1, 2, 3].map(() => ({ x: 0, z: 0 })); private air = Array.from({ length: 80 }, () => ({ x: 0, z: 0, t: 0, kg: 0, r: 0 })); private next = 0; private lot = 0; private since = 0; private touching = false; private ripe = 0;
  constructor(readonly snow: SnowLayer, readonly site: Site, readonly wind = { x: 0, z: 0 }) { this.truck = { ...site.truck, speed: 0, wheel: 0, turn: 0.36, far: 38 }; this.first = Math.max(1, this.weigh()); this.left = this.first; this.feet((p, i) => { this.was[i].x = p.x; this.was[i].z = p.z; }); this.aim(0); }
  private weigh() { const s = this.snow, g = this.site.gap; let m = 0; for (let j = Math.max(0, Math.ceil((g.z - g.d / 2 - s.z0) / CELL)); j < Math.min(s.nz, (g.z + g.d / 2 - s.z0) / CELL); j++) for (let i = Math.max(0, Math.ceil((g.x - g.w / 2 - s.x0) / CELL)); i < Math.min(s.nx, (g.x + g.w / 2 - s.x0) / CELL); i++) { const k = j * s.nx + i; const h = s.heap[k] + s.powder[k]; if (h > LOW) m += (h - LOW) * DENSITY.heap; } return m * CELL * CELL; }
  /** Share of the snow in the gap that is gone, 0 to 1. */ get cleared() { return clamp(1 - this.left / this.first, 0, 1); }
  get open() { return this.cleared >= this.site.goal; }
  private feet(f: (p: { x: number; z: number }, i: number) => void) { const t = this.truck, c = Math.cos(t.yaw), s = -Math.sin(t.yaw); let i = 0; for (const a of WHEELS.x) for (const b of [-WHEELS.z, WHEELS.z]) f({ x: t.x + c * a - s * b, z: t.z + s * a + c * b }, i++); }
  /** The chute's mouth. */ mouth() { const t = this.truck, [a, y, b] = muzzle(t.turn), c = Math.cos(t.yaw), s = -Math.sin(t.yaw); return { x: t.x + c * a - s * b, y, z: t.z + s * a + c * b }; }
  /** Speed of what leaves the chute now. */ throwing() { const t = this.truck, j = jet(Math.max(3, t.far * Math.min(1, this.rpm / 0.86) ** 1.6), 2), a = t.yaw + t.turn; return { x: Math.cos(a) * j.out, y: j.up, z: -Math.sin(a) * j.out, t: j.t }; }
  /** How fast the truck itself moves. */ get way() { const t = this.truck; return { x: Math.cos(t.yaw) * t.speed, z: -Math.sin(t.yaw) * t.speed }; }

  /** How far the truck's own way and the wind carry snow that is thrown `far` metres. */
  lead(far: number) { const t = jet(Math.max(3, far), 2).t, k = (1 - Math.exp(-0.22 * t)) / 0.22, w = this.way; return { x: w.x * k + drift(this.wind.x, t), z: w.z * k + drift(this.wind.z, t) }; }

  /** `dt` of a fiftieth of a second at most. */
  step(dt: number) {
    if (this.done) return; const t = this.truck, h = this.hands, s = this.snow, y = this.site.yard; this.time += dt;
    let mu = 0; this.feet(p => { mu += s.read(p.x, p.z, this.f).mu / 4; }); const slow = 1 / (1 + 0.16 * Math.abs(t.speed)); t.wheel += clamp(clamp(h.steer, -1, 1) - t.wheel, -2.4 * dt, 2.4 * dt);
    const goal = h.lever > 0 ? h.lever * FAST : h.lever * BACK, hold = mu * 9.81 * 0.5; t.speed += clamp(goal - t.speed, -Math.min(3.6, hold) * dt, Math.min(1.5, hold) * dt);
    let w = t.speed * Math.tan(t.wheel * 0.42 * slow) * 2 / (WHEELS.x[0] - WHEELS.x[1]); const most = mu * 9.81 * 0.6 / Math.max(0.5, Math.abs(t.speed)); w = clamp(w, -most, most); t.yaw = Math.atan2(Math.sin(t.yaw + w * dt), Math.cos(t.yaw + w * dt)); const c = Math.cos(t.yaw), q = -Math.sin(t.yaw);
    t.x = clamp(t.x + c * t.speed * dt, y.x - y.w / 2, y.x + y.w / 2); t.z = clamp(t.z + q * t.speed * dt, y.z - y.d / 2, y.z + y.d / 2);
    this.feet((p, i) => { const b = this.was[i], l = Math.hypot(p.x - b.x, p.z - b.z); if (l < 0.02) return; if (l < 1.4) s.press(b.x, b.z, p.x, p.z, WHEELS.w, 58000, 0, dt); b.x = p.x; b.z = p.z; });
    this.bump(); this.chew(dt, c, q); this.blow(dt);
    if ((this.wait += dt) > LOOK) { this.wait = 0; this.left = this.weigh(); this.ripe = this.open ? this.ripe + LOOK : 0; if (this.open && (this.ripe > 2.4 || this.gut < 40 && this.air.every(p => p.kg === 0))) { this.done = true; this.said.push('done'); /* What is still in the head and in the air comes down where it was going. */ for (const p of this.air) if (p.kg > 0) this.land(p); this.land({ x: this.mark.x, z: this.mark.z, kg: this.gut + this.lot, r: 2 }); this.gut = this.lot = 0; } }
  }
  private bump() {
    const t = this.truck; let hit = false; for (const o of this.site.solid) for (const a of [HEAD.x, 1, -3]) { const x = t.x + Math.cos(t.yaw) * a, z = t.z - Math.sin(t.yaw) * a, dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), over = o.r + 1.7 - d; if (over > 0) { t.x += dx / (d || 1) * over; t.z += dz / (d || 1) * over; hit = true; } }
    if (hit) { if (!this.touching && Math.abs(t.speed) > 0.5) { this.tally.bumps++; this.said.push('bump'); } t.speed *= 0.3; } this.touching = hit;
  }
  /** The cutters bite off snow, as far as the head has room, and the fan lifts it to the chute. */
  private chew(dt: number, c: number, q: number) {
    const t = this.truck, s = this.snow; if (this.choked > 0) { if (t.speed < 0.4) { this.choked -= dt; this.gut *= Math.exp(-1.4 * dt); if (this.choked <= 0) { this.choked = 0; this.rpm = 0.8; this.said.push('clear'); } } this.rpm += (0 - this.rpm) * Math.min(1, dt * 3); }
    const reach = HEAD.x + 0.15, x = t.x + c * reach, z = t.z + q * reach, room = GUT - this.gut, on = this.choked > 0 ? 0 : 1; let jam = 0;
    if (t.speed > 0.05) {
      let there = 0; for (let a = -HEAD.half + 0.12; a < HEAD.half; a += CELL) for (const b of [-0.2, 0.1, 0.35]) { const k = s.index(x + c * b - q * a, z + q * b + c * a); if (k >= 0) there += (s.heap[k] * DENSITY.heap + s.powder[k] * DENSITY.powder) * CELL * CELL; }
      const share = on * clamp(room / Math.max(there, 1), 0, 1); if (share > 0) { s.take(x, z, t.yaw, HEAD.half * 2, 0.75, share, 0.4, 0.01); this.gut += s.taken.heap * DENSITY.heap + s.taken.powder * DENSITY.powder + s.taken.pack * DENSITY.pack; } jam = there > 20 ? 1 - share : 0;
    }
    if (jam > 0) t.speed = Math.max(on ? 0.6 : 0, t.speed - jam * 9 * dt);
    const out = Math.min(this.gut, MOST * this.rpm * on * dt); this.gut -= out; this.lot += out; this.flow += (out / dt - this.flow) * Math.min(1, dt * 6); this.fill += (this.gut / GUT - this.fill) * Math.min(1, dt * 10);
    if (on) { const stuffed = ease((this.gut / GUT - 0.3) / 0.7), goal = 1 - 0.12 * this.flow / MOST - 0.95 * stuffed; this.rpm += (goal - this.rpm) * Math.min(1, dt * (goal < this.rpm ? 0.55 : 0.9)); if (this.rpm < 0.42) { this.choked = 2.4; this.tally.chokes++; this.said.push('choke'); } }
    t.turn += clamp(this.hands.turn - t.turn, -1.7 * dt, 1.7 * dt); t.far += clamp(this.hands.far - t.far, -22 * dt, 22 * dt);
  }
  /** Where the snow comes down that leaves the chute now. */
  private aim(speed: number) { const m = this.mouth(), v = this.throwing(), k = (1 - Math.exp(-0.22 * v.t)) / 0.22, go = this.way, g = this.mark; g.x = m.x + (v.x + go.x * speed) * k + drift(this.wind.x, v.t); g.z = m.z + (v.z + go.z * speed) * k + drift(this.wind.z, v.t); g.good = this.site.dump.some(b => within(g, b)); return { t: v.t, r: 0.9 + 0.055 * Math.hypot(g.x - m.x, g.z - m.z) }; }
  private blow(dt: number) {
    const { t, r } = this.aim(1), g = this.mark; this.since += dt;
    if (this.since > 0.07) { if (this.lot > 0.5) { const p = this.air[this.next = (this.next + 1) % this.air.length]; if (p.kg > 0) this.land(p); Object.assign(p, { x: g.x, z: g.z, t, kg: this.lot, r }); this.lot = 0; } this.since = 0; }
    for (const p of this.air) if (p.kg > 0 && (p.t -= dt) <= 0) this.land(p);
  }
  private land(p: { x: number; z: number; kg: number; r: number }) {
    const kg = p.kg, S = this.site, T = this.tally, say = (k: 'back' | 'plane') => { const was = T[k]; T[k] += kg; if (Math.floor(was / 600) !== Math.floor(T[k] / 600)) this.said.push(k); }; p.kg = 0;
    if (S.solid.some(o => o.plane && Math.hypot(o.x - p.x, o.z - p.z) < o.r + 4)) say('plane'); else if (S.dump.some(b => within(p, b, 2))) T.dump += kg; else if (within(p, S.gap) || S.keep.some(b => within(p, b))) say('back'); this.snow.add(p.x, p.z, p.r, kg / DENSITY.heap, 'heap');
  }
}
