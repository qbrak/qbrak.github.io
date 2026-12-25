import { CELL, DENSITY, SnowLayer, footing } from '../../snow/layer.ts';
import { CHUTE, HEAD, WHEELS, muzzle } from '../truck-mesh.ts';

/**
 * Driving one of the airport's snow blowers. Ploughs have left two ridges along the taxiway past the ramp, and an airliner wants to use it.
 * First throw one ridge over the lights onto the grass, then turn round and load the other into a haul truck that drives alongside.
 * No drawing here, so tests and bots can play it. Metres are the job's own: the airport's frame moved by `o`. x west, z north.
 */
export interface Spot { x: number; z: number }
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (t: number) => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
/** The snow that is worked out, in the airport's frame. */ export const FIELD = { x: -34, z: 120, w: 176, d: 56 };
/** What has to be clear, and the lights along its edges. */ export const TAXI = { x0: -24, x1: 132, z0: 131.5, z1: 154.5 }, LIGHTS: Spot[] = Array.from({ length: 6 }, (_, i) => [131, 155].map(z => ({ x: -16 + i * 29, z }))).flat();
/** Kilograms a second through the blower at full revs: the 5,000 tonnes an hour of the largest class. */ export const MOST = 1390;
/** Snow the head holds before it is stuffed, kg. */ const GUT = 620;
/** Fastest forwards and backwards, m/s. */ export const FAST = 8, BACK = 3; /** Seconds until the airliner needs the taxiway. */ export const DUE = 210;
/** The haul truck: half length and width, the middle of its box behind its own middle, and half the box. */ export const HAUL = { half: 5.4, wide: 1.45, box: -1.5, boxHalf: 3.7, boxWide: 1.3, rim: 2.9, lane: 143.6, start: 14 };
/** How far left of the line the middle of each ridge is, and how high it stands, by x in the airport's frame. */
export const ridge = (n: 0 | 1, x: number) => (n ? { z: 136.6 + 1.1 * Math.sin(x * 0.055) + 0.5 * Math.sin(x * 0.13 + 1), h: 0.80 + 0.24 * Math.sin(x * 0.083 + 2.2) + 0.13 * Math.sin(x * 0.21) } : { z: 149.4 + 1.3 * Math.sin(x * 0.05 + 0.6) + 0.5 * Math.sin(x * 0.12), h: 0.82 + 0.26 * Math.sin(x * 0.07 + 0.4) + 0.12 * Math.sin(x * 0.19 + 1) });
const BASE = 1.55;

/** Snow leaving the chute so that it comes down `far` metres away, `drop` metres below the mouth: speed out, speed up, and seconds in the air. The plume is drawn with the same sums. */
export function jet(far: number, drop: number) { const t = 1.25 + 1.75 * clamp((far - 5) / 33, 0, 1), q = (1 - Math.exp(-0.22 * t)) / 0.22; return { out: far / q, up: (4.905 * t * t * (1 - 0.066 * t) - drop) / q, t }; }
/** Metres that the wind moves it on the way. */ export const drift = (wind: number, t: number) => wind * 0.16 * t * t;

/** What the driver does. */
export interface Hands { /** Left is positive, -1 to 1. */ steer: number; /** The speed lever, -1 to 1. It stays where it is put. */ lever: number; /** Where the chute should point, radians from straight ahead, left is positive. */ turn: number; /** How far it should throw, m. */ far: number }
export type Said = 'choke' | 'clear' | 'light' | 'planes' | 'turn' | 'haul' | 'bump' | 'due' | 'left' | 'done';

export class Shift {
  readonly snow: SnowLayer; readonly truck = { x: 0, z: 0, yaw: Math.PI, speed: 0, wheel: 0, turn: 1.6, far: 22 }; readonly hands: Hands = { steer: 0, lever: 0, turn: 1.6, far: 22 };
  /** Revs of the blower, 1 is full. Snow in the head, 0 to 1. Kilograms a second going out now. */ rpm = 1; fill = 0; flow = 0; /** Seconds until a stuffed blower turns again; 0 when it runs. */ choked = 0;
  readonly haul = { x: 0, z: 0, speed: 0, /** Tonnes in the box. */ load: 0, going: false }; time = 0; done = false; /** What happened since this was last emptied. */ readonly said: Said[] = [];
  /** For the results. Weights in kilograms. */ readonly tally = { chokes: 0, planes: 0, grass: 0, back: 0, bumps: 0 }; readonly lights = LIGHTS.map(p => ({ x: 0, z: 0, at: p, lost: false }));
  /** Kilograms on the taxiway at the start, in each ridge, and now. */ readonly first: [number, number]; left: [number, number]; private gut = 0; private due = false; private turned = false; private count = 0; private told = false; private wander = 0; private f = footing(); private was = [0, 1, 2, 3].map(() => ({ x: 0, z: 0 }));
  /** Snow in the air: where it comes down, when, and how much. */ private air = Array.from({ length: 80 }, () => ({ x: 0, z: 0, t: 0, kg: 0, r: 0 })); private next = 0; private lot = 0; private since = 0; /** Where it comes down, as seen from the moving truck: put this on the box of a haul truck that keeps pace, and the snow lands in it. */ readonly mark = { x: 0, z: 0, inBox: false };
  constructor(readonly o: Spot, /** Wind, m/s. */ readonly wind = { x: 0, z: 0 }) {
    const s = this.snow = new SnowLayer(FIELD.x + o.x, FIELD.z + o.z, FIELD.w, FIELD.d); s.fill({ powder: 0.05, pack: 0.004 }); for (const z of [124.5, 165.5]) s.fill({ powder: 0.2, pack: 0 }, { x: 54 + o.x, z: z + o.z, w: 400, d: z < 140 ? 11 : 21, soft: 1.2 });
    for (let i = 0; i < s.nx; i++) { const x = FIELD.x + (i + 0.5) * CELL, end = ease((x - TAXI.x0) / 6) * ease((TAXI.x1 - 6 - x) / 5); if (end <= 0) continue; for (const n of [0, 1] as const) { const r = ridge(n, x); for (let j = Math.floor((r.z - 2.4 - FIELD.z) / CELL); j < (r.z + 2.4 - FIELD.z) / CELL; j++) { const z = FIELD.z + (j + 0.5) * CELL, lump = 0.06 * Math.sin(x * 3.1 + z * 2.3) * Math.sin(x * 1.3 - z * 4.1), h = Math.max(0, 1 - Math.abs(z - r.z) / BASE) * (r.h + lump) * end; const k = j * s.nx + i; if (h > 0.03) { s.heap[k] = h; s.powder[k] = 0.03; } } } }
    s.stale.fill(3); this.lights.forEach(l => { l.x = l.at.x + o.x; l.z = l.at.z + o.z; }); const r = ridge(0, 130); this.truck.x = 137 + o.x; this.truck.z = r.z + o.z; this.haul.x = HAUL.start + o.x; this.haul.z = HAUL.lane + o.z; this.first = this.weigh(); this.left = [...this.first]; this.feet((p, i) => { this.was[i].x = p.x; this.was[i].z = p.z; });
  }
  private weigh(): [number, number] { const s = this.snow, out: [number, number] = [0, 0], A = CELL * CELL, i0 = Math.round((TAXI.x0 - FIELD.x) / CELL), i1 = Math.round((TAXI.x1 - FIELD.x) / CELL), mid = Math.round((143 - FIELD.z) / CELL); for (let j = Math.round((TAXI.z0 - FIELD.z) / CELL); j < (TAXI.z1 - FIELD.z) / CELL; j++) for (let i = i0; i < i1; i++) out[j < mid ? 1 : 0] += s.heap[j * s.nx + i] * A * DENSITY.heap; return out; }
  /** Share of both ridges that is gone. */ get cleared() { return clamp(1 - (this.left[0] + this.left[1]) / (this.first[0] + this.first[1]), 0, 1); }
  /** Lights under snow, or knocked over. */ get buried() { return this.lights.filter(l => l.lost || this.snow.depthAt(l.x, l.z) > 0.42).length; }
  private feet(f: (p: Spot, i: number) => void) { const t = this.truck, c = Math.cos(t.yaw), s = -Math.sin(t.yaw); let i = 0; for (const a of WHEELS.x) for (const b of [-WHEELS.z, WHEELS.z]) f({ x: t.x + c * a - s * b, z: t.z + s * a + c * b }, i++); }
  /** The chute's mouth. */ mouth() { const t = this.truck, [a, y, b] = muzzle(t.turn), c = Math.cos(t.yaw), s = -Math.sin(t.yaw); return { x: t.x + c * a - s * b, y, z: t.z + s * a + c * b }; }
  /** Speed of what leaves the chute now. */ throwing() { const t = this.truck, j = jet(Math.max(3, t.far * Math.min(1, this.rpm / 0.86) ** 1.6), 2), a = t.yaw + t.turn; return { x: Math.cos(a) * j.out, y: j.up, z: -Math.sin(a) * j.out, t: j.t }; } /** How fast the truck itself moves. */ get way() { const t = this.truck; return { x: Math.cos(t.yaw) * t.speed, z: -Math.sin(t.yaw) * t.speed }; }

  step(dt: number) {
    if (this.done) return; const t = this.truck, h = this.hands, s = this.snow, o = this.o; this.time += dt; if (!this.due && this.time > DUE) { this.due = true; this.said.push('due'); }
    // Grip under the four tyres, on what the head has left behind.
    let mu = 0; this.feet(p => { mu += s.read(p.x, p.z, this.f).mu / 4; }); const slow = 1 / (1 + 0.16 * Math.abs(t.speed)); t.wheel += clamp(clamp(h.steer, -1, 1) - t.wheel, -2.4 * dt, 2.4 * dt);
    const goal = h.lever > 0 ? h.lever * FAST : h.lever * BACK, hold = mu * 9.81 * 0.5; t.speed += clamp(goal - t.speed, -Math.min(3.6, hold) * dt, Math.min(1.5, hold) * dt);
    // All wheels steer, so it turns short. More push to the side than the tyres can take makes it run wide.
    let w = t.speed * Math.tan(t.wheel * 0.42 * slow) * 2 / (WHEELS.x[0] - WHEELS.x[1]); const most = mu * 9.81 * 0.6 / Math.max(0.5, Math.abs(t.speed)); w = clamp(w, -most, most); t.yaw = Math.atan2(Math.sin(t.yaw + w * dt), Math.cos(t.yaw + w * dt)); const c = Math.cos(t.yaw), q = -Math.sin(t.yaw); t.x += c * t.speed * dt; t.z += q * t.speed * dt;
    t.x = clamp(t.x, FIELD.x + 6 + o.x, FIELD.x + FIELD.w - 3 + o.x); t.z = clamp(t.z, FIELD.z + 6 + o.z, FIELD.z + FIELD.d - 6 + o.z);
    this.feet((p, i) => { const b = this.was[i], l = Math.hypot(p.x - b.x, p.z - b.z); if (l < 0.02) return; if (l < 1.4) s.press(b.x, b.z, p.x, p.z, WHEELS.w, 58000, 0, dt); b.x = p.x; b.z = p.z; for (const g of this.lights) if (!g.lost && Math.hypot(g.x - p.x, g.z - p.z) < 0.5) { g.lost = true; this.said.push('light'); } });
    this.bump(); this.chew(dt, c, q); this.blow(dt); this.follow(dt); s.settle();
    if (++this.count % 20 === 0) { this.left = this.weigh(); if (!this.turned && this.left[0] < this.first[0] * 0.14 && this.haulWaits) { this.turned = true; this.said.push('turn'); } const past = this.truck.x - this.o.x > TAXI.x1 + 1 && Math.cos(this.truck.yaw) > 0.7; if (past && this.cleared <= 0.85 && !this.told) { this.told = true; this.said.push('left'); } if (!past) this.told = false; if ((this.cleared > 0.95 || past && this.cleared > 0.85) && this.gut < 40 && this.air.every(p => p.kg === 0)) { this.done = true; this.said.push('done'); } }
  }
  private get haulWaits() { return !this.haul.going; }
  /** The haul truck is solid. */
  private bump() { const t = this.truck, k = this.haul; for (const a of [HEAD.x, 0, -4]) { const x = t.x + Math.cos(t.yaw) * a, z = t.z - Math.sin(t.yaw) * a, dx = x - k.x, dz = z - k.z, px = HAUL.half + 1.4 - Math.abs(dx), pz = HAUL.wide + 1.55 - Math.abs(dz); if (px > 0 && pz > 0) { if (pz < px) t.z += Math.sign(dz) * pz; else t.x += Math.sign(dx) * px; if (Math.abs(t.speed) > 0.6) { this.tally.bumps++; this.said.push('bump'); } t.speed *= 0.3; } } }
  /** The cutters bite off snow, as far as the head has room, and the fan lifts it to the chute. */
  private chew(dt: number, c: number, q: number) {
    const t = this.truck, s = this.snow; if (this.choked > 0) { if (Math.abs(t.speed) < 0.4 || t.speed < 0) { this.choked -= dt; this.gut *= Math.exp(-1.4 * dt); if (this.choked <= 0) { this.choked = 0; this.rpm = 0.8; this.said.push('clear'); } } this.rpm += (0 - this.rpm) * Math.min(1, dt * 3); } 
    const reach = HEAD.x + 0.15, x = t.x + c * reach, z = t.z + q * reach, room = GUT - this.gut, on = this.choked > 0 ? 0 : 1; let jam = 0;
    if (t.speed > 0.05) {
      let there = 0; for (let a = -HEAD.half + 0.12; a < HEAD.half; a += CELL) for (const b of [-0.2, 0.1, 0.35]) { const k = s.index(x + c * b - q * a, z + q * b + c * a); if (k >= 0) there += (s.heap[k] * DENSITY.heap + s.powder[k] * DENSITY.powder) * CELL * CELL; }
      const share = on * clamp(room / Math.max(there, 1), 0, 1); if (share > 0) { s.take(x, z, t.yaw, HEAD.half * 2, 0.75, share, 0.5); this.gut += s.taken.heap * DENSITY.heap + s.taken.powder * DENSITY.powder; } jam = there > 20 ? 1 - share : 0;
    }
    // Snow that finds no room is pushed: the truck digs in and stops.
    if (jam > 0) t.speed = Math.max(on ? 0.6 : 0, t.speed - jam * 9 * dt);
    const out = Math.min(this.gut, MOST * this.rpm * on * dt); this.gut -= out; this.lot += out; this.flow += (out / dt - this.flow) * Math.min(1, dt * 6); this.fill += (this.gut / GUT - this.fill) * Math.min(1, dt * 10);
    if (on) { const stuffed = ease((this.gut / GUT - 0.3) / 0.7), goal = 1 - 0.12 * this.flow / MOST - 0.95 * stuffed; this.rpm += (goal - this.rpm) * Math.min(1, dt * (goal < this.rpm ? 0.55 : 0.9)); if (this.rpm < 0.42) { this.choked = 2.4; this.tally.chokes++; this.said.push('choke'); } }
    t.turn += clamp(this.hands.turn - t.turn, -1.7 * dt, 1.7 * dt); t.far += clamp(this.hands.far - t.far, -22 * dt, 22 * dt);
  }
  /** Is this point over the box of the haul truck? */ over(p: Spot, spare = 0) { const k = this.haul; return Math.abs(p.x - k.x - HAUL.box) < HAUL.boxHalf + spare && Math.abs(p.z - k.z) < HAUL.boxWide + spare; }
  private blow(dt: number) {
    const m = this.mouth(), v = this.throwing(), k = (1 - Math.exp(-0.22 * v.t)) / 0.22, x = m.x + v.x * k + drift(this.wind.x, v.t), z = m.z + v.z * k + drift(this.wind.z, v.t), go = this.way, gx = go.x * k, gz = go.z * k; this.mark.x = x; this.mark.z = z; this.mark.inBox = this.over(this.mark); this.since += dt;
    if (this.since > 0.07) { if (this.lot > 0.5) { const p = this.air[this.next = (this.next + 1) % this.air.length]; if (p.kg > 0) this.land(p); Object.assign(p, { x: x + gx, z: z + gz, t: v.t, kg: this.lot, r: 0.9 + 0.055 * Math.hypot(x - m.x, z - m.z) }); this.lot = 0; } this.since = 0; }
    for (const p of this.air) if (p.kg > 0 && (p.t -= dt) <= 0) this.land(p);
  }
  private land(p: { x: number; z: number; kg: number; r: number }) {
    // The haul truck has moved on since: what counts is where its box is now.
    const kg = p.kg, az = p.z - this.o.z; p.kg = 0; if (this.over(p, 0.25)) { this.haul.load += kg / 1000; return; } if (az < 121) { const was = this.tally.planes; this.tally.planes += kg; if (was < 250 && this.tally.planes >= 250) this.said.push('planes'); return; }
    if (az > TAXI.z1 || az < TAXI.z0) this.tally.grass += kg; else this.tally.back += kg; this.snow.add(p.x, p.z, p.r, kg / DENSITY.heap, 'heap');
  }
  /** The haul truck keeps its box beside the chute, not quite steadily: its driver has to guess too. */
  private follow(dt: number) {
    const k = this.haul, t = this.truck, west = Math.cos(t.yaw) > 0.8, end = TAXI.x1 + this.o.x + 6; if (!k.going) { if (west && t.x > k.x - 8 && Math.abs(t.z - this.o.z - 137) < 5) { k.going = true; this.said.push('haul'); } return; }
    this.wander += dt; const goal = Math.min(end, t.x + 5.2 + 2.1 * Math.sin(this.wander * 0.36) + 0.9 * Math.sin(this.wander * 0.83 + 1)), v = clamp((goal - k.x) * 0.9 + (west ? t.speed : 0), 0, 7.5); k.speed += clamp(v - k.speed, -2.2 * dt, 1.1 * dt); k.x += k.speed * dt; if (k.x >= end) { k.x = end; k.speed = 0; }
  }
}
/** Tonnes, as the results show them. */ export const tonnes = (kg: number) => Math.round(kg / 1000);
