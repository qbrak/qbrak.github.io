import { solveTyre } from '../engine/body.ts';
import { noseX } from '../engine/airframe.ts';
import { clamp, deg, heading, rad, scale, v3, wrap, type V3 } from '../engine/math.ts';
import type { AircraftSpec, Surface } from '../engine/specs.ts';
import type { Aircraft, Pose } from '../engine/vehicles.ts';
import type { TowWorld, WorldEvent } from '../engine/world.ts';
import type { Look } from './bot.ts';
import { grade, type Result } from './levels.ts';
import { Pilot, PILOTS, seat, type PilotSpec } from './pilot.ts';
import type { Phase, Signal } from './signals.ts';
import { around, clearOn, reachOf } from './way.ts';

/** Poses are the game's own: the point between the main wheels, and the way the nose points. */
export interface ArrivalPlan { /** Where it comes from. */ start: Pose; /** Where it waits for a marshaller. It rolls there from `start` by itself, straight on. The same as `start` when left out. */ edge?: { x: number; z: number }; /** Where it should end up. */ stand: Pose; pilot?: PilotSpec; seed?: number }
export type ArrivalState = 'rolling in' | 'waiting' | 'moving' | 'stopped' | 'braked' | 'parked';
/** Steering lock, as in taxi.ts: a jet has a tiller, a turboprop its pedals, an airliner a tiller that turns the nose wheel a long way. */
export const lockOf = (s: AircraftSpec) => rad(s.group === 'Jets' ? Math.min(s.length > 25 ? 46 : 58, s.maxTowAngle) : s.group === 'Pistons' && !s.engines.z ? 28 : s.length > 35 ? Math.min(56, s.maxTowAngle) : 38);
const NOBODY: Signal = { kind: 'none', rate: 0 };
/** Side the pilot can still turn to: 1 left, -1 right, 0 straight on. */ type Way = -1 | 0 | 1;
/** What the engine can add, m/s², however deep the snow (estimate for a PC-12 holding back on a ramp). */ const PULL = 2.2;

/**
 * An aircraft in a `TowWorld` that comes in under its own power and does what the wands say. No drawing. Call `step` once a frame before
 * `world.advance`, whether or not anybody is there. It puts its own tyre solver on the aircraft until it is parked, so the engine needs no
 * changes: grip and drag are read for each wheel, from `Surface.at` where the surface has it.
 */
export class Arrival {
  readonly pilot: Pilot; state: ArrivalState = 'rolling in'; /** Someone with wands is on the stand. Set by `MarshalPart`. */ attended = false; /** Seconds it has stood waiting with nobody there. */ alone = 0;
  /** 1 running, 0 stopped, for sound and propeller. */ turning = 1; engines = true; /** 0 to 1, how hard the engine works. */ power = 0; /** What the wands say now, or null with nobody on the stand. Set by `MarshalPart`. */ signal: Signal | null = null; /** The closest thing to a wing, engine or tailplane, metres. */ gaps: { left: number | null; right: number | null } = { left: null, right: null };
  /** What it touched, in words. */ touched: string | null = null; private least = 9; private want = 0; private firm = 1; private goal = 0; private thrust = 0; private trim = 0; private time = 0; private begun = 0; private still = 0; private moved = false; private gapAt = 0; private leaving = false; private done: Result | null = null; /** It came at the marshaller, who jumped aside. The pilot stays where that was. */ jumped = false;
  /** Turned past the stand as far as it can go and still come back: the way back. */ private far: Way = 0; private farAt = 0; /** Stopped by the pilot with a wing close to something. */ tight = false; private near = 9; private wall = false; private ways: Way[] | null = null;
  private readonly mark: V3; private readonly ahead: { x: number; z: number }; private readonly side: { x: number; z: number }; private readonly edge: number;
  constructor(readonly world: TowWorld, readonly a: Aircraft, readonly plan: ArrivalPlan) {
    const s = a.spec, h = heading(plan.stand.yaw); this.ahead = { x: h.x, z: h.z }; this.side = { x: -h.z, z: h.x }; this.mark = v3(plan.stand.x + h.x * s.wheelbase, 0, plan.stand.z + h.z * s.wheelbase);
    const e = plan.edge, f = heading(plan.start.yaw); this.edge = e ? (e.x - plan.start.x) * f.x + (e.z - plan.start.z) * f.z : 0;
    this.pilot = new Pilot(seat(plan.pilot ?? PILOTS.june, s.length), lockOf(s), plan.seed ?? 1); a.live = true; a.parkingBrake = false; a.steer = 0;
    a.solveMains = (surface, dt) => this.solve(surface, dt);
    // `step` of the world skips sleeping aircraft, and the bar of an aircraft with its engine running is not laid out.
    a.body.rb.wakeUp(); this.stow(true);
  }
  // ---- Reading it ----
  get waiting() { return this.state === 'waiting'; } get moving() { return this.speed > 0.05; } get parked() { return this.state === 'parked'; }
  get speed() { const b = this.a.body, f = heading(b.yaw); return b.vel.x * f.x + b.vel.z * f.z; }
  /** What the wands may say next, for the signal reader. */ get phase(): Phase { return this.state === 'rolling in' || this.state === 'waiting' ? 'arrive' : this.state === 'moving' ? 'taxi' : this.state === 'parked' ? 'cut' : this.state; }
  /** Metres from the mark in the stand's own frame: x ahead, z to the pilot's right. */ local(p: { x: number; z: number }) { const x = p.x - this.mark.x, z = p.z - this.mark.z; return { x: x * this.ahead.x + z * this.ahead.z, z: x * this.side.x + z * this.side.z }; }
  /** And back. */ place(x: number, z: number) { return { x: this.mark.x + this.ahead.x * x + this.side.x * z, z: this.mark.z + this.ahead.z * x + this.side.z * z }; }
  /** Radians left of the lead-in line. */ get skew() { return wrap(this.a.body.yaw - this.plan.stand.yaw); }
  get wheel() { const w = this.a.body.world(v3(this.a.spec.wheelbase, 0, 0)); return { ...this.local(w), y: 0 }; } get nose() { return this.a.body.world(v3(noseX(this.a.spec), this.a.spec.fuselage.centreY, 0)); }
  /** Where the marshaller stands, and the way they face. */ get spot(): Pose { const s = this.a.spec, p = this.place(s.noseOverhang + 5.5 + s.length * 0.14, -Math.min(1.6, 0.5 + s.length * 0.04)); return { ...p, yaw: wrap(this.plan.stand.yaw + Math.PI) }; }
  /** For the coach and the tests. */
  get look(): Look { const l = this.local(this.wheelAtStart), p = this.pilot.p; return { wheel: this.wheel, yaw: this.skew, speed: this.speed, base: this.a.spec.wheelbase, lock: lockOf(this.a.spec), lane: Math.abs(wrap(this.plan.start.yaw - this.plan.stand.yaw)) > 0.8 ? l.x : undefined, phase: this.phase, truck: false, delay: p.delay, brake: p.brake * 0.8, steer: p.steer, left: this.gaps.left ?? undefined, right: this.gaps.right ?? undefined }; }
  private get wheelAtStart() { const p = this.plan.start, h = heading(p.yaw), b = this.a.spec.wheelbase; return { x: p.x + h.x * b, z: p.z + h.z * b }; }
  /** Set once it is parked. `wands` is 0 to 3. Null after `shutdown`, because nobody marshalled it in. */ get grade() { return this.done && { ...grade(this.done), ...this.done }; }

  // ---- Running it ----
  /** Once a frame, before `world.advance`, whether or not anybody is there. */
  step(dt: number) {
    this.time += dt; const t = this.time, signal = this.signal, s = signal ?? NOBODY, v = this.speed; if (!this.engines) this.turning = Math.max(0, this.turning - dt / 7); if (this.state === 'parked') return; this.alone = this.attended ? 0 : this.state === 'waiting' || this.state === 'braked' ? this.alone + dt : 0; this.a.body.rb.wakeUp();
    if (t > this.gapAt || t > this.gapAt - 0.09 && this.near < 1.5 && Math.abs(v) > 0.05) { this.gapAt = t + 0.15; this.measure(); this.near = Math.min(this.gaps.left ?? 9, this.gaps.right ?? 9); this.wall = this.state === 'moving' && this.near < 3 && v > 0.05 && this.runs(v); if (this.state === 'moving') this.look2(); }
    if (this.leaving) { this.want = 0; this.goal = 0; this.firm = 1; if (Math.abs(v) < 0.04) this.park(); return; }
    const p = this.pilot;
    if (this.state === 'rolling in') {
      const b = this.a.body, f = heading(this.plan.start.yaw), dx = b.pos.x - this.plan.start.x, dz = b.pos.z - this.plan.start.z, togo = this.edge - (dx * f.x + dz * f.z), off = dx * -f.z + dz * f.x, skew = wrap(b.yaw - this.plan.start.yaw);
      this.want = togo > 0.15 ? clamp(Math.sqrt(2 * 0.35 * togo), 0.3, p.p.taxi) : 0; this.firm = 1; this.goal = clamp((Math.atan2(off, 7) - skew) * 1.2, -0.4, 0.4); if (togo <= 0.4 && Math.abs(v) < 0.05) this.state = 'waiting'; else if (!signal) return;
    }
    if (this.state === 'waiting' || this.state === 'rolling in') {
      if (this.state === 'waiting') this.want = 0;
      if (this.stays) { if (Math.abs(v) < 0.05) { this.stays = false; this.state = 'stopped'; this.at = t; } return; }
      if (s.kind !== 'gate' && s.kind !== 'ahead') return; this.state = 'moving'; this.begun = t; this.still = 0; this.moved = false; if (s.kind === 'gate') p.say('go', t);
    }
    // Nobody in front of the aircraft: a pilot stops there and then, and waits to be picked up again.
    if (!signal && this.state === 'braked') return;
    if (!signal) { this.want = 0; this.goal = 0; this.firm = p.p.brake; p.update(dt, { kind: 'stop', rate: 1 }, this.eyes(v)); if (Math.abs(v) < 0.05) this.state = 'waiting'; return; }
    p.update(dt, s, this.eyes(v)); const held = this.state === 'braked'; this.want = held ? 0 : p.want; this.goal = p.turn; this.firm = p.firm;
    // Any farther round and the pilot would lose sight of the marshaller for good. It stops there, and only the turn back moves it.
    if (this.astray && this.want > 0 && this.goal * this.astray < 0.02) { this.want = this.goal = 0; this.firm = Math.max(this.firm, 1.5); }
    if (this.jumped && this.state !== 'braked') { this.want = this.goal = 0; this.firm = Math.max(this.firm, 3.2); }
    // Nobody at the controls rolls a wing into something they can see. The pilot stops, and then only goes where there is room.
    if (this.wall && this.state === 'moving') { this.wall = false; if (!this.tight) { p.said = 'My wing! I’m stopping.'; p.saidAt = t; } this.tight = true; this.ways = null; p.rest(); }
    if (this.tight) { if (this.near > 1.2) { this.tight = false; this.ways = null; } else if (Math.abs(v) > 0.05 && !this.ways) { this.want = 0; this.firm = Math.max(this.firm, 3); } else { this.ways ??= this.open(); if (this.want > 0 && !this.ways.includes(this.wayOf(this.goal))) { this.want = 0; this.goal = 0; } } }
    if (Math.abs(v) > 0.4) this.moved = true; this.still = Math.abs(v) < 0.05 && this.moved && this.want === 0 ? this.still + dt : 0;
    if (this.state === 'moving' && this.still > 0.25) { this.state = 'stopped'; this.at = t; } else if (this.state === 'stopped') { if (this.want > 0 && v > 0.12) { this.state = 'moving'; } else if (s.kind === 'brakes' && t - this.at > 0.3) { this.state = 'braked'; this.at = t; this.a.parkingBrake = true; } }
    else if (this.state === 'braked' && s.kind === 'cut' && t - this.at > 0.6) { const w = this.wheel; this.done = { along: w.x, across: w.z, crooked: deg(this.skew), gap: this.least, touched: this.touched, jolts: p.jolts, lost: p.lost, needed: false, seconds: t - this.begun }; this.park(); }
  }
  private at = 0;
  /** Stop where it stands and switch off, with nobody there. It is an ordinary parked aircraft as soon as it is still. */ shutdown() { if (this.state !== 'parked') this.leaving = true; }
  /** Stop now, because someone is in the way. With `here` the marshaller is, so this is where it stays: no farther, and the brakes come next. */ halt(here = false) { this.want = 0; this.firm = 3.2; this.goal = 0; if (this.state === 'moving') { this.pilot.want = 0; if (here) this.pilot.rest(); this.state = 'waiting'; this.stays = here; } } private stays = false;
  /** Pass on what `world.drainEvents()` gives, so that a touch counts in the grade. */ event(e: WorldEvent) { if (e.type === 'contact' && !this.parked && (e.a === this.a.id || e.b === this.a.id)) { const mine = e.a === this.a.id; this.touched ??= `The ${mine ? e.partA : e.partB} touched the ${(mine ? e.b : e.a).replace(/#\d+$/, '')}.`; this.halt(); } }
  /** Give the aircraft back to the world as it is, for a job that is thrown away half way. */ dispose() { this.release(); }

  private park() { this.state = 'parked'; this.leaving = false; this.engines = false; this.want = this.goal = this.thrust = this.power = 0; this.a.parkingBrake = true; this.release(); }
  private release() { delete (this.a as Partial<Aircraft>).solveMains; this.stow(false); }
  private stow(on: boolean) { const b = this.world.bars.get(this.a.id); if (b) b.stowed = on; }
  /** Where the pilot sees the marshaller, radians left of the nose. */ private get bear() { const n = this.local(this.nose), m = this.local(this.spot); return wrap(Math.atan2(-(m.z - n.z), m.x - n.x) - this.skew); }
  /** Turned so far that the marshaller is nearly out of sight: 1 when it has to come back to the left, -1 to the right, else 0. */ get astray(): number { if (this.far) return this.far; const b = this.bear; return (this.state === 'moving' || this.state === 'stopped') && Math.abs(b) > 1.75 ? Math.sign(b) : 0; }
  /** Metres from someone on their feet to the part of the aircraft that would reach them first, half a second on. */ reach(p: { x: number; z: number }) { const q = this.a.pose, d = this.speed * 0.5; return reachOf(this.a.spec, { x: q.x + Math.cos(q.yaw) * d, z: q.z - Math.sin(q.yaw) * d, yaw: q.yaw }, p); }
  /** The marshaller had to jump. */ jump() { this.jumped = true; this.halt(true); this.pilot.said = 'Whoa! Are you all right?'; this.pilot.saidAt = this.time; }
  /** Wedged in: no turn leads out any more, and only the tug can help. */ get stuck() { return this.tight && !!this.ways && !this.out.length; } /** Where there is room after the pilot stopped for a wing. */ get out(): readonly Way[] { const s = this.astray; return (this.tight && this.ways || []).filter(w => !s || w === s); }
  private wayOf(steer: number): Way { return steer > 0.12 ? 1 : steer < -0.12 ? -1 : 0; }
  private course(way: Way, metres: number, until?: number) { const s = this.a.spec, p = this.pilot.p; return { spec: s, pose: this.a.pose, steer: this.a.steer, goal: way * lockOf(s) * p.steer * 0.62, hands: rad(p.hands) / 1.2, metres, until }; }
  private get blocks() { const w = this.world, a = this.a; return around({ planes: w.aircraft.filter(q => q !== a), things: w.obstacles }, a.pose, a.radius + 14); }
  /** A wing would touch before the aircraft could stop: brakes take hold in a quarter of a second, and let go gently at the end. */
  private runs(v: number) { const roll = v * 0.6 + v * v / 6 + 0.05, c = this.course(0, roll); return clearOn({ ...c, goal: this.a.steer }, this.blocks) < 0.12; }
  /** The turns and the way ahead that lead out from beside a wing. */ private open() { const b = this.blocks; return ([1, -1, 0] as Way[]).filter(w => clearOn(this.course(w, w ? 5 : 3, w ? this.plan.stand.yaw : undefined), b) > 0.1); }
  /** Turned past the stand, the pilot looks over a shoulder: any farther, and there would be no room to come back. */
  private look2() {
    const k = this.skew, turning = this.wayOf(this.a.steer); if (this.far) { if (Math.abs(k) < Math.max(0.2, Math.abs(this.farAt) - 0.35)) this.far = 0; return; }
    if (!turning || turning * k < 0.35) return; const back = -turning as Way, c = this.course(back, 14, this.plan.stand.yaw), roll = this.speed * 0.35 + this.speed ** 2 / 3, q = c.pose; if (clearOn({ ...c, pose: { x: q.x + Math.cos(q.yaw) * roll, z: q.z - Math.sin(q.yaw) * roll, yaw: q.yaw + Math.sin(this.a.steer) / this.a.spec.wheelbase * roll } }, this.blocks) < 0.45) { this.far = back; this.farAt = k; }
  }
  private eyes(v: number) { const w = this.wheel, bear = this.bear; return { t: this.time, speed: v, sees: Math.abs(bear) < 2 || !!this.astray, off: w.z, skew: this.skew, paint: 0.8, gap: Math.min(this.gaps.left ?? 9, this.gaps.right ?? 9), slippery: false }; }
  private measure() { const c = this.world.clearance(this.a, 5), side = c && (/left/.test(c.partA) ? 'left' : /right/.test(c.partA) ? 'right' : null); this.gaps = { left: null, right: null }; if (c && side) { this.gaps[side] = c.distance; if (this.state === 'moving') this.least = Math.min(this.least, c.distance); } }
  /** What a slope takes from the engine, m/s²: less than nothing on the way down. */ private get climb() { const p = this.a.body.pull, f = heading(this.a.body.yaw); return p ? -(p.x * f.x + p.z * f.z) : 0; }
  /** One step of the world for this aircraft: engine, brakes and tyres. The nose tyre is solved by the towbar, at the angle set here. */
  private solve(over: Surface, dt: number) {
    const a = this.a, b = a.body, m = a.mass, v = this.speed, gap = this.want - v; let drag = 0, load = 0;
    this.stow(true); const lock = lockOf(a.spec), to = clamp(this.goal, -lock, lock); a.steer += clamp(to - a.steer, -rad(70) * dt, rad(70) * dt);
    // The towbar's own swing would carry the nose wheel along: with nobody on the bar the pilot's feet hold it.
    const bar = this.world.bars.get(a.id); if (bar) bar.rate = b.ang.y;
    const slow = this.want < 0.02 ? (Math.abs(v) > 0.02 ? Math.min(this.firm, 0.25 + Math.abs(v) * 3) : 0.8) : gap < -0.12 ? clamp(-gap * 1.6, 0, this.firm) : 0;
    for (const t of a.mains) { const p = b.world(t.at), s = (over as Patchy).at?.(p.x, p.z) ?? over as Patchy, { mu, rolling, slide } = s; drag += rolling * t.load; load += t.load; t.brake = a.parkingBrake ? t.load * mu : slow * m / 2; (solveTyre as (...q: unknown[]) => void)(b, t, mu, rolling, dt, undefined, slide ?? 1); }
    // The pilot gives it what the ground takes, and a little more while it does not get going.
    const go = this.engines && this.want > 0.02 && gap > -0.1 && !a.parkingBrake; this.trim = go ? clamp(this.trim + gap * 0.5 * dt, 0, 1.4) : 0; const goal = go ? clamp(clamp(gap * 0.9, 0, 0.42) + 9.81 * drag / Math.max(1, load) + this.climb + this.trim, 0, PULL) * m : 0;
    this.thrust += (goal - this.thrust) * (1 - Math.exp(-dt / (!go ? 0.25 : a.spec.group === 'Jets' ? 0.9 : 0.45))); this.power = clamp(this.thrust / m / 0.9, 0, 1); if (this.thrust > 1) b.impulse(scale(heading(b.yaw), this.thrust * dt), b.world(v3(0, a.spec.fuselage.centreY * 0.6, 0)));
  }
}
/** The surface of the snow patch: different from place to place. The one that `at` returns is used again for the next wheel, so read it at once. */
type Patchy = Surface & { slide?: number; at?: (x: number, z: number) => Patchy };
