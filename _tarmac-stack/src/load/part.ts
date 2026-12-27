import * as THREE from 'three';
import { clamp, heading, toWorld, type Aircraft, type Pose, type TowWorld, type Tug, type TugSpec } from '../engine/index.ts';
import { LOOKS } from '../render/plane/types/index.ts';
import type { TowScene } from '../render/scene.ts';
import { TruckDrive } from '../truck/drive.ts';
import { apart, boxAt, type P2 } from '../truck/nav.ts';
import { Coach, STILL, atCheck, bridgePace, creep, how, lined, type Advice } from './coach.ts';
import { BELT, OK, PLATFORM, SPECS, gateOf, nearest, shapesOf, solidsOf, standAt, toLocal, within, type Gate, type Kind, type Solid, type Stand } from './gear.ts';
import type { Bag } from './jobs.ts';
import { CART, Train, hitchOf } from './train.ts';
import { CaterMesh, LoaderMesh, TugRig, type Rig } from './mesh.ts';
import { LoadScene } from './scene.ts';

/** Where the work takes place: a world, a scene and a box for buttons that somebody else owns. */
export interface LoadHost { world: TowWorld; scene: TowScene; ui: HTMLElement; toast(text: string, seconds?: number, bad?: boolean): void }
interface Input { steer: number; drive: number; brake: boolean; strength?: number }
export type MachineName = 'loader' | 'bagtug' | 'catering';
const KIND: Record<MachineName, Kind> = { loader: 'loader', bagtug: 'tug', catering: 'cater' };

// The three machines, for whoever stands them on the ramp. Each model is made once.
let made: { loader: LoaderMesh; tug: TugRig; cater: CaterMesh } | null = null; const rigs = () => (made ??= { loader: new LoaderMesh(), tug: new TugRig(), cater: new CaterMesh() });
const machine = (name: MachineName) => ({
  name, spec: SPECS[KIND[name]] as TugSpec,
  look(tug: Tug): { root: THREE.Object3D; /** What leans on the wheels, with the driver in it. */ body: THREE.Object3D; /** Where the driver sits and looks from, in the frame of the machine. */ seat: THREE.Vector3; eye: THREE.Vector3; update(dt: number, time: number): void } { const m: Rig = rigs()[KIND[name]], update = (dt: number) => { const b = tug.body; m.root.position.set(b.pos.x, b.pos.y, b.pos.z); m.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); m.update(dt, tug.forwardSpeed, tug.steerAngle, tug.brake > 0.05, tug.rpm); }; update(0); return { root: m.root, body: m.body, seat: m.seat, eye: m.eye, update }; },
});
export const loader = machine('loader'), bagtug = machine('bagtug'), catering = machine('catering');

/** Both parts draw into the same scene, so doors that one of them opened stay open for the other. */
const views = new WeakMap<TowScene, { v: LoadScene; open: Map<string, Gate> }>();
const viewOf = (s: TowScene) => { let q = views.get(s); if (!q) { const v = new LoadScene(s, rigs()); v.detach(); views.set(s, q = { v, open: new Map() }); } return q; };

/** Metres to stay off everything of the aircraft while backing out. */ const CLEAR = 3;
/** Bags on the belt keep this far apart, metres. */ const SPACE = 1.05;
interface Button { t: string; next?: boolean; hold?: (on: boolean) => void; off?: boolean; run?: () => void }

/** What bags and catering share: driving up to a door, the panel, and leaving. */
abstract class Work {
  /** One line for the panel. */ say = ''; /** Which way to turn the wheel, for a hint on the steering control: 1 left, -1 right. */ steer: -1 | 0 | 1 = 0; /** Short facts: distance, alignment, height. `ok` is null while it is neither good nor bad. */ facts: { t: string; ok: boolean | null }[] = [];
  /** Times something was touched. */ touches = 0; /** Drove up without checking the brakes. */ unchecked = 0;
  protected host: LoadHost | null = null; protected view!: LoadScene; protected open!: Map<string, Gate>; protected plane!: Aircraft; protected gate!: Gate; protected kind: Kind = 'loader'; protected stand: Stand | null = null; protected good = false; protected checked = false; protected near = { d: 12, id: '', part: '', mine: '' };
  protected truck = new TruckDrive(); protected coach = new Coach(); protected solids: Solid[] = []; private box: HTMLElement | null = null; private drawn = ''; protected clock = 0; private pace = 0; private hitAt = -9; private seen = false; private task: { t: number; s: number; each: (u: number) => void; then: () => void } | null = null; protected lever = { up: 0, out: 0 }; private half = 18;
  /** Machine that has to be boarded for the next step, or null when nothing is left. */ abstract readonly needs: MachineName | null; abstract readonly done: boolean;
  protected abstract readonly door: number; protected abstract buttons(): Button[]; protected abstract work(dt: number, input: Input): void;

  get pose(): Pose { const b = this.host!.world.tug.body; return { x: b.pos.x, z: b.pos.z, yaw: b.yaw }; }
  get v() { return this.host!.world.tug.forwardSpeed; }
  /** The machine that is driven is well away from the aircraft: past the wing tip, or ahead of the nose. */
  /** Standing where it may stay. */ get settled() { return this.good; }
  get clear() { if (!this.host) return false; const q = this.shapes().flatMap(s => s.pts.map(p => toLocal(p, this.plane.pose))); return q.every(p => Math.abs(p.z) > this.half + 2) || q.every(p => p.x > this.gate.skin.nose + 3); }
  /** Something takes its time and nothing may be driven. */ get busy() { return !!this.task; }

  /** The world must already be in the machine that `needs` names. With another one it only says which. */
  begin(host: LoadHost, aircraftId: string) {
    this.end(); const w = host.world, q = viewOf(host.scene); this.host = host; this.view = q.v; this.open = q.open; this.plane = w.aircraft.find(a => a.id === aircraftId)!; this.aimAt(); this.kind = this.needs ? KIND[this.needs] : KIND[w.driving as MachineName] ?? 'loader'; this.truck.reset(); this.lever = { up: 0, out: 0 }; this.seen = false;
    this.box = document.createElement('div'); this.box.className = 'load-part'; this.drawn = ''; host.ui.append(this.box); this.view.attach(w, this.kind); this.survey(); this.mark(); if (this.ready) this.measure();
  }
  /** Leave everything as it is now. */
  end() { if (!this.host) return; this.host.scene.steep = 0; this.view.detach(); this.box?.remove(); this.box = null; this.host = null; this.facts = []; this.steer = 0; }
  /** The right machine is boarded. */ protected get ready() { return !!this.host && !!this.needs && this.host.world.driving === this.needs; }
  protected aimAt() { const type = this.plane.spec.id, doors = LOOKS[type].doors ?? [], d = doors.reduce((a, b) => Math.abs(b.d - this.door) < Math.abs(a.d - this.door) ? b : a); this.gate = gateOf(this.plane.spec, this.plane.pose, d, 1); }
  protected survey() {
    const w = this.host!.world; this.solids = [...w.aircraft.flatMap(a => solidsOf(a.id, a.spec, a.pose)), ...w.obstacles.filter(o => !o.unseen || o.name === 'bag cart').map(o => ({ pts: boxAt({ x: o.x, z: o.z, yaw: o.yaw ?? 0 }, o.w, o.d), lo: 0, hi: o.h, id: o.name ?? 'obstacle', part: o.name ?? 'obstacle' }))];
    for (const o of w.standing) { if (o.name === 'loader') this.solids.push(...shapesOf('loader', { x: o.x, z: o.z, yaw: o.yaw ?? 0 }, this.view.loader.h).map(s => ({ pts: s.pts, lo: s.lo, hi: s.hi, id: 'loader', part: s.name }))); else this.solids.push({ pts: boxAt({ x: o.x, z: o.z, yaw: o.yaw ?? 0 }, o.w, o.d), lo: 0, hi: o.h, id: o.name!, part: o.name! }); }
    this.half = Math.max(...this.solids.filter(s => s.id === this.plane.id).flatMap(s => s.pts.map(p => Math.abs(toLocal(p, this.plane.pose).z))));
  }
  protected get h() { return this.kind === 'cater' ? this.view.cater.h : this.view.loader.h; }
  protected shapes() { return shapesOf(this.kind, this.pose, this.h, this.kind === 'cater' ? this.view.cater.slide : 0); }
  protected measure() { this.near = nearest(this.shapes(), this.solids, this.plane.id); this.stand = this.kind === 'tug' ? null : standAt(this.gate, this.kind, this.pose, this.h, this.kind === 'cater' ? this.view.cater.slide : 0); const q = this.stand; if (q) this.view.guide.pose = this.good ? 'stop' : q.gap < 3.6 ? 'slow' : 'clear'; }
  /** The two people who help with this. */ get helpers() { return this.view ? { guide: this.view.guide, hand: this.view.hand } : null; }
  /** Doors, marks and people. `goal` is false once the machine is not going to the door any more. */
  protected mark(goal = this.docking) { const g = this.gate, v = this.view; v.side = g.x > 0 ? 1 : -1; v.aim(goal ? g : null, [...this.open.values()], 0); v.gate = g; const c = toLocal(g.at, g.pose), p = toWorld({ x: g.x - 2.7 * g.side, z: g.side * (Math.abs(c.z) + 3.1) }, g.pose); v.guide.root.visible = goal; v.guide.root.position.set(p.x, 0, p.z); }
  /** On the way to a door. */ protected abstract readonly docking: boolean;
  protected later(s: number, each: (u: number) => void, then: () => void) { this.task = { t: 0, s, each, then }; }

  /** Once a frame, before the world moves. */
  step(dt: number, input: Input) {
    const h = this.host; if (!h) return; this.clock += dt; const t = h.world.tug; if (!this.ready && this.done && KIND[h.world.driving as MachineName] === this.kind) { /* Done, but it can still be in somebody's way. */ this.say = 'All done here.'; this.facts = []; this.drive(dt, input); this.steer = 0; this.draw([]); return; } if (!this.ready) { t.throttle = 0; t.brake = 1; this.say = this.done ? 'All done here.' : { loader: 'Get in the belt loader.', bagtug: 'Get on the bag tug.', catering: 'Get in the catering truck.' }[this.needs!]; this.facts = []; this.steer = 0; this.draw([]); return; }
    if (this.task) { t.throttle = 0; t.brake = 1; const q = this.task; q.t += dt; q.each(Math.min(1, q.t / q.s)); if (q.t >= q.s) { this.task = null; q.then(); } } else this.work(dt, input); if (this.host) this.draw(this.task ? [] : this.buttons()); if ((this.roomAt -= dt) <= 0) { this.roomAt = 0.3; this.room(); }
  }
  private roomAt = 0;
  /** Tells the camera which part of the screen has no buttons on it. */
  private room() { const W = innerWidth, H = innerHeight, r = this.box!.getBoundingClientRect(), f = this.view.free, wide = W > H; f.x0 = wide ? Math.min(W / 2, 330) : 6; f.x1 = wide ? W - 112 : W - 6; f.y0 = wide ? 8 : 190; f.y1 = wide ? H - 8 : (r.height > 20 ? r.top : H - 100) - 6; }
  /** So near the door that first gear suits it. */ close = false;
  /** Lever and wheel, and the help on the last metres to a door. */
  protected drive(dt: number, input: Input, train?: Train) {
    const t = this.host!.world.tug; let { drive } = input; this.measure(); const s = this.stand, g = !s || s.past ? Infinity : s.gap; let fold = false; if (train && drive < 0 && this.truck.against <= 0 /* With something in front, back is the only way out. */ && train.folded(hitchOf(this.pose, SPECS.tug.length), this.pose.yaw)) { drive = 0; fold = true; if (this.v < -0.02) this.host!.toast('The carts are folding up. Pull forward to straighten them.', 4, true); }
/* The last metres to a door: the brake is covered. */ const last = this.docking && drive >= 0 && g < 4.5; this.close = this.docking && g < 14 && drive >= 0; this.truck.step(dt, t, { ...input, drive }, Math.min(this.near.d, Math.max(0, g)), last ? creep(this.kind as 'loader' | 'cater', g) : undefined); if (fold) t.brake = 1; if (last && g < 1.2 && Math.abs(drive) < 0.02) t.brake = Math.max(t.brake, 0.6);
    if (s && g <= 0 || this.near.d <= 0.01) this.touched();
  }
  /** Driving up to the door: brake check, advice, facts. True when it stands right. */
  protected approach(dt: number, input: Input): boolean {
    this.drive(dt, input); const s = this.stand!, kind = this.kind as 'loader' | 'cater'; if (!this.checked && Math.abs(this.v) < STILL && atCheck(s)) { this.checked = true; this.host!.toast('Brakes are good.', 2); } if (!this.checked && s.gap < OK.stop[0] && Math.abs(s.off) < 3) { this.checked = true; this.unchecked++; this.host!.toast('You drove straight in. Always stop short and check the brakes first.', 4, true); }
    const a: Advice = this.coach.dock(kind, this.gate, s, this.pose, this.v, this.checked, this.host!.world.tug.steerAngle); this.say = a.goal; this.steer = a.steer; const r = kind === 'loader' ? OK.belt : OK.cab, straight = lined(kind, this.gate, s); this.facts = s.gap < 12 && !s.past ? [{ t: `${how(Math.max(0, s.gap))} off the skin`, ok: s.gap < r[0] ? false : within(s.gap, r) ? true : null }, ...(straight ? [{ t: 'Lined up', ok: true }] : []), ...(kind === 'loader' ? [{ t: within(s.high, OK.beltHigh) ? 'Level with the sill' : `Belt ${how(s.high)} ${s.high < 0 ? 'low' : 'high'}`, ok: within(s.high, OK.beltHigh) || null }] : [])] : []; this.beside();
    if (this.checked && !this.seen && s.gap < 2 && straight) this.seen = true; return a.ok;
  }
  private beside() { if (this.near.d < 2.5 && this.near.d < (this.stand?.gap ?? 99) - 0.3) this.facts.push({ t: `${how(this.near.d)} to ${this.near.id === this.plane.id ? `the ${this.near.part}` : CALLED[this.near.id] ?? 'something'}`, ok: this.near.d < 0.4 ? false : null }); }
  /** Backing out. True when it is far enough away. */
  protected leaving(dt: number, input: Input) { this.drive(dt, input); this.steer = 0; const d = Math.min(this.stand!.past ? Infinity : this.stand!.gap, nearest(this.shapes(), this.solids.filter(s => s.id === this.plane.id), '').d); this.say = d < CLEAR ? 'Back straight out until you are 3 m clear.' : 'Now drive clear of the wing.'; this.facts = [{ t: d < 12 ? `${how(Math.max(0, d))} clear` : 'Clear', ok: null }]; return this.clear; }
  /** Hold to move: slow at first, so a tap is a small step. */
  protected hold(dt: number, to: number, top: number) { this.pace = to ? Math.min(top, (Math.sign(this.pace) === to ? Math.abs(this.pace) : 0.05) + dt * 0.45) * to : 0; return this.pace * dt; }
  /** Something was touched: the world says so, or the belt or bridge met the skin. */
  touched(what?: string) { const h = this.host; if (!h) return; const t = h.world.tug; this.truck.touched(t); /* The way out stays open. */ if (t.throttle * this.truck.against >= 0) t.throttle = 0; if (this.clock - this.hitAt < 2.5) return; this.hitAt = this.clock; this.touches++; const id = what ?? ((this.stand?.gap ?? 1) <= 0.02 ? this.plane.id : this.near.id); h.toast(`You touched ${id === this.plane.id ? 'the aircraft' : CALLED[id] ?? 'something'}.`, 4, true); }

  /** After the scene's own update: people, carts, and the camera. The view follows `host.scene.view`; close in, the door is shown from the side. */
  look(dt: number) {
    const h = this.host; if (!h) return; const v = this.view, w = h.scene.view as string; if ((this.stand?.gap ?? 99) > 6 || Math.abs(this.stand?.off ?? 0) > 6) this.seen = false; v.view = this.seen && this.docking && w !== 'pov' ? 'door' : w === 'pov' ? 'pov' : w === 'top' ? 'top' : 'chase'; if (this.ready && !this.task && v.spot === 'drive' && v.view !== 'pov' && v.view !== 'door') v.tracks.set(this.kind === 'loader' ? { ...SPECS.loader, length: 8.1 } : SPECS[this.kind], this.pose, h.world.tug.steerAngle, this.v < -0.05 || h.world.tug.throttle < 0, this.solids.filter(s => s.id !== this.plane.id || this.kind === 'tug' || !/fuselage|tail cone|nose$/.test(s.part))); else v.tracks.hide();
    /* The box is higher than the camera sees over: close to the door it looks down on the line and the crossbar in front of the cab. */ h.scene.steep = this.kind === 'cater' && this.docking ? 0.5 * clamp((15 - (this.stand?.gap ?? 99)) / 5, 0, 1) : 0;
    this.guard(dt); if (this.kind !== 'loader') v.loader.update(dt, 0, 0); v.update(dt, this.clock);
  }
  /** The guide watches the machine and keeps out of its way. */
  private guard(dt: number) { const g = this.view.guide, q = g.root.position, p = this.pose, s = this.stand; if (!g.root.visible) return; g.root.rotation.y = Math.atan2(-(p.z - q.z), p.x - q.x); if (!s) return; const at = toLocal(q, p), L = SPECS[this.kind]; if (Math.abs(at.z) < L.width / 2 + 1.3 && Math.abs(at.x) < L.length / 2 + 3) { const f = heading(this.gate.pose.yaw), n = toLocal({ x: q.x + f.x, z: q.z + f.z }, p), k = (Math.abs(n.z) >= Math.abs(at.z) ? 1 : -1) * 1.9 * dt; q.x += f.x * k; q.z += f.z * k; } g.pose = s.gap > 14 ? 'idle' : !this.checked && s.gap < 3.4 || s.gap < (this.kind === 'loader' ? OK.belt : OK.cab)[1] ? 'stop' : s.gap < 1.6 ? 'slow' : 'clear'; }
  /** The bag tag, when there is one to read. */ protected tag: { to: string; name: string; note: string; count: string } | null = null;
  /** Buttons are made again only when something about them changes. */
  private draw(list: Button[]) {
    const box = this.box!, g = this.tag, key = JSON.stringify([this.facts, g, list.map(b => [b.t, b.next, b.off, !!b.hold])]); if (key === this.drawn) return; const same = box.dataset.list === list.map(b => b.t).join('|'); this.drawn = key; const facts = document.createElement('p'); facts.className = 'facts'; facts.append(...this.facts.map(f => { const e = document.createElement('span'); e.textContent = f.t; if (f.ok !== null) e.className = f.ok ? 'ok' : 'no'; return e; }));
    const tag = document.createElement('div'); tag.className = 'tag'; tag.hidden = !g; if (g) for (const [n, t] of [['b', g.to], ['span', g.count], ['span', g.name], ['span', g.note]]) { const e = document.createElement(n); e.textContent = t; tag.append(e); }
    // A button under a finger has to stay the same button.
    if (same && box.children.length) { box.querySelector('.facts')!.replaceWith(facts); box.querySelector('.tag')!.replaceWith(tag); } else { this.lever = { up: 0, out: 0 }; box.dataset.list = list.map(b => b.t).join('|'); box.replaceChildren(facts, tag, ...list.map((b, i) => { const e = document.createElement('button'); e.textContent = b.t; if (b.hold) { const f = b.hold; e.style.touchAction = 'none'; e.onpointerdown = q => { e.setPointerCapture(q.pointerId); f(true); }; e.onpointerup = e.onpointercancel = e.onlostpointercapture = () => f(false); } else e.onclick = () => { const q = this.buttons()[i]; if (!q || q.t !== b.t) return; if (q.off) this.host?.toast(this.say, 2.5); else q.run?.(); }; return e; })); }
    box.querySelectorAll('button').forEach((e, i) => { e.className = [list[i]?.next ? 'next' : '', list[i]?.off ? 'off' : ''].join(' ').trim(); e.setAttribute('aria-disabled', String(!!list[i]?.off)); });
  }
}

/** What the machines on the ramp are called. */ const CALLED: Record<string, string> = { loader: 'the belt loader', bagtug: 'the bag tug', catering: 'the catering truck', fuel: 'the fuel truck', lav: 'the lav cart', tug: 'the power cart\'s tug', cart: 'the power cart', pusher: 'the pushback tug', carts: 'the bag carts', 'bag cart': 'the bag carts' };

/** Bags for one hold. `off` come out first, `on` go in afterwards. */
export interface BagOrder { /** Hold door, metres aft of the nose in the drawing of the type; the nearest door is taken. */ door: number; /** Where the flight goes: only tags with this code go in. */ to: string; /** What comes out: tagged for this airport, or GATE for things that wait beside the aircraft. */ off: Bag[]; on: Bag[]; /** Carts behind the tug. The first one is empty for what comes out. */ carts: number }
type BagStage = 'dock' | 'bring' | 'off' | 'ahead' | 'on' | 'away' | 'pack' | 'out' | 'done';
interface Riding { m: THREE.Object3D; bag: Bag; s: number; /** Seconds of being lifted, 0 to 1. */ t: number; from: THREE.Vector3 | null; to: THREE.Vector3 | null; into?: THREE.Object3D; spot?: THREE.Vector3 }

/**
 * Bags off and on through one hold door, with the belt loader and the bag tug. Watch `needs`: when it names another machine, board that one and call `begin` again.
 * It can be ended at any moment and begun again with everything as it was. Each frame: `step`, `world.advance`, the machine's `update`, the scene's `update`, `look`.
 */
export class BagsPart extends Work {
  stage: BagStage = 'dock'; /** Bags put in the wrong place or left behind. */ wrong = 0; private train: Train | null = null; private at = 0; private sorted = 0; private belt: Riding[] = []; private claim = 0; private set: THREE.Object3D[] = []; private reach = 0; private queue = 0;
  constructor(readonly order: BagOrder) { super(); }
  protected get door() { return this.order.door; }
  get needs(): MachineName | null { return this.stage === 'done' ? null : this.stage === 'dock' || this.stage === 'pack' || this.stage === 'out' ? 'loader' : 'bagtug'; }
  get done() { return this.stage === 'done'; }
  protected get docking() { return this.stage === 'dock'; }
  /** Share of the bags that came out and are put away, 0 to 1. */ get unloaded() { return this.order.off.length ? this.sorted / this.order.off.length : 1; }
  /** Share of the bags on the carts that were dealt with, 0 to 1. */ get loaded() { return this.order.on.length ? this.at / this.order.on.length : 1; }

  /** The carts as they stand, for whoever has to drive round them. */ get carts() { const t = this.train; return t ? Array.from({ length: t.count }, (_, i) => ({ ...t.pose(i), w: CART.length, d: CART.width, h: CART.height })) : []; }
  /** Hands on bags instead of a wheel. */ get foot() { return this.ready && (this.stage === 'off' || this.stage === 'on'); }
  /** The loader stands at the door or the carts beside it. */ get tied() { return this.stage !== 'dock' && this.stage !== 'done'; }
  /** Nobody waits for the rest: what is on the belt goes, the carts leave and the loader packs up. Call it between `end` and `begin`. */
  stop() { if (this.stage === 'dock') { this.stage = 'done'; return; } if (!['bring', 'off', 'ahead', 'on'].includes(this.stage)) return; for (const b of this.belt.splice(0)) this.view?.drop(b.m); if (this.view) this.view.loader.run = 0; this.tag = null; this.stage = 'away'; }

  /** Every bag is dealt with and only the carts still stand beside the loader. */ get emptied() { return this.stage === 'away' || this.stage === 'on' && this.order.on.length > 0 && this.at >= this.order.on.length; }
  /** Somebody else took the carts away: the loader is next. Call it between `end` and `begin`. */
  cleared() { if (!this.emptied) return; for (const b of this.belt.splice(0)) this.view?.drop(b.m); if (this.view) { this.view.loader.run = 0; this.view.hand.root.visible = false; } this.stage = 'pack'; this.kind = 'tug'; }

  /** Show the carts behind the tug before the work begins. `begin` does it too. */
  show(host: Pick<LoadHost, 'world' | 'scene'>) { if (this.train) return; const t = host.world.machine('bagtug')!.body, p = { x: t.pos.x, z: t.pos.z, yaw: t.yaw }, q = hitchOf(p, SPECS.tug.length), v = viewOf(host.scene).v; this.train = new Train(this.order.carts, q, p.yaw); v.setCarts(this.order.carts, this.order.on, 1); v.placeCarts(this.train, q); }
  override begin(host: LoadHost, id: string) { this.show(host); super.begin(host, id); this.people(); if (this.stage === 'off' || this.stage === 'on') { this.view.spot = 'belt'; this.read(); } if (this.stage === 'pack' && this.ready) this.pack(); }
  override end() { this.tag = null; super.end(); }
  /** The bag tug was parked somewhere else by somebody: the carts stand behind it. */
  follow(world: TowWorld) { const b = world.machine('bagtug')!.body, p = { x: b.pos.x, z: b.pos.z, yaw: b.yaw }, q = hitchOf(p, SPECS.tug.length); if (!this.train) return; this.trail = []; this.train = new Train(this.order.carts, q, p.yaw); this.view?.placeCarts(this.train, q); }
  protected override shapes() { return this.kind === 'tug' ? [...super.shapes(), ...(this.train?.shapes() ?? [])] : super.shapes(); }
  /** The carts are in the way of the loader too. */
  protected override survey() { super.survey(); if (this.kind !== 'tug' && this.train) this.solids.push(...this.train.shapes().map(q => ({ pts: q.pts, lo: q.lo, hi: q.hi, id: 'carts', part: q.name }))); }
  private get dock(): Pose { const b = this.host!.world.machine('loader')!.body; return { x: b.pos.x, z: b.pos.z, yaw: b.yaw }; }
  /** What is being driven to, while it is still some way off, and what to call it. */ get aim(): { at: P2; name: string } | null { return !this.ready ? null : this.stage === 'dock' ? { at: this.gate.at, name: 'The hold' } : this.stage === 'bring' || this.stage === 'ahead' ? { at: this.low, name: 'The belt' } : null; }
  private get low(): P2 { return toWorld({ x: BELT.foot.x, z: BELT.z }, this.dock); }
  private people() { const v = this.view, on = this.ready && this.kind === 'tug'; v.hand.root.visible = on; if (!on) return; const p = this.dock, q = toWorld({ x: BELT.foot.x + 0.15, z: BELT.z + 0.95 }, p); v.hand.root.position.set(q.x, 0, q.z); v.hand.root.rotation.y = p.yaw + Math.PI * 0.6; v.hand.pose = 'idle'; }
  private go(s: BagStage) { this.stage = s; this.good = false; this.view.spot = s === 'off' || s === 'on' ? 'belt' : 'drive'; this.mark(); this.people(); if (!this.ready) this.view.guide.root.visible = false; }

  protected work(dt: number, input: Input) {
    const l = this.view.loader; switch (this.stage) {
      case 'dock': { const to = Math.abs(this.v) < STILL && this.stand!.gap < 9 ? this.lever.up : 0, d = this.hold(dt, to, 0.5), was = l.h; if (d) { l.h = clamp(was + d, BELT.low, BELT.high); if (standAt(this.gate, 'loader', this.pose, l.h).gap <= 0) { l.h = was; this.touched(); } } this.good = this.approach(dt, input); break; }
      case 'bring': case 'ahead': case 'away': {
        const t = this.train!; if (!this.walkBack(dt, input, t)) this.drive(dt, input, t); const q = hitchOf(this.pose, SPECS.tug.length); if (!this.undo) { t.follow(q); this.remember(t); } this.view.placeCarts(t, q); this.steer = 0; this.facts = this.near.d < 2.5 ? [{ t: `${how(this.near.d)} to ${this.near.id === this.plane.id ? `the ${this.near.part}` : CALLED[this.near.id] ?? 'something'}`, ok: this.near.d < 0.25 ? false : null }] : [];
        if (this.stage === 'away') { const p = this.dock, lane = boxAt({ ...toWorld({ x: -16, z: 0 }, p), yaw: p.yaw }, 24, SPECS.loader.width + 2), off = Math.min(...this.shapes().map(s => apart(s.pts, lane))); this.good = off > 0.5 && this.clear; this.say = this.good ? (Math.abs(this.v) > STILL ? 'That’s far enough. Stop.' : 'Good spot for the carts.') : off > 0.5 ? 'Take the carts out past the wing.' : 'Take the carts out from behind the loader.'; }
        else { const first = this.stage === 'bring', a = this.coach.carts(first ? t.at(this.low, 0, this.order.off.length ? 1 : t.count) : t.at(this.low, 1), this.v); this.good = a.ok; this.say = a.goal === 'Bring a cart alongside the low end of the belt.' && this.order.off.length ? `Bring ${first ? 'the empty cart, number 1,' : 'cart 2'} alongside the low end of the belt.` : a.goal; } break; }
      case 'off': this.unloading(dt); this.brake(); break;
      case 'on': this.loading(dt); this.brake(); break;
      case 'out': if (this.leaving(dt, input)) { this.stage = 'done'; this.say = 'Bags are done.'; } break;
    }
  }
  /** Where the tug and its carts have been, a step every 12 cm. */ private trail: { p: Pose; carts: Train['carts'] }[] = []; private undo = false; private wedged = 0;
  private remember(t: Train) { const p = this.pose, l = this.trail[this.trail.length - 1]; if (l && Math.hypot(l.p.x - p.x, l.p.z - p.z) < 0.12) return; this.trail.push({ p, carts: t.carts.map(c => ({ a: { ...c.a }, b: { ...c.b } })) }); if (this.trail.length > 300) this.trail.shift(); }
  /** Up against something with a train behind there is no way on: ahead is shut, and back it folds. With the lever back the ramp crew then walks it back along its own track. True while they do. */
  private walkBack(dt: number, input: Input, t: Train) {
    const tug = this.host!.world.tug, tight = this.near.d < 0.35, back = input.drive < -0.1; this.wedged = tight && (this.truck.against > 0 || this.undo) ? 1 : tight && Math.abs(input.drive) > 0.2 && Math.abs(this.v) < 0.06 ? this.wedged + dt : 0;
    if (!back || !this.trail.length || !this.undo && this.wedged < 0.6) { if (this.undo) { this.undo = false; if (!tight) this.truck.reset(); } return false; }
    if (!this.undo) { this.undo = true; this.host!.toast('The ramp crew walks the carts back with you, the way they came.', 4); } let go = 1.1 * -input.drive * dt, p = this.pose; const b = tug.body, rb = b.rb;
    while (go > 0 && this.trail.length) { const l = this.trail[this.trail.length - 1], d = Math.hypot(l.p.x - p.x, l.p.z - p.z), k = d > go ? go / d : 1, mix = (a: number, c: number) => a + (c - a) * k, bend = Math.atan2(Math.sin(l.p.yaw - p.yaw), Math.cos(l.p.yaw - p.yaw)); p = { x: mix(p.x, l.p.x), z: mix(p.z, l.p.z), yaw: p.yaw + bend * k }; t.carts.forEach((c, i) => { const q = l.carts[i]; c.a = { x: mix(c.a.x, q.a.x), z: mix(c.a.z, q.a.z) }; c.b = { x: mix(c.b.x, q.b.x), z: mix(c.b.z, q.b.z) }; }); if (k < 1) break; go -= d; this.trail.pop(); }
    rb.setTranslation({ x: p.x, y: rb.translation().y, z: p.z }, true); rb.setRotation({ x: 0, y: Math.sin(p.yaw / 2), z: 0, w: Math.cos(p.yaw / 2) }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); b.load(); tug.throttle = tug.steer = 0; tug.brake = 1; this.measure(); return true;
  }
  private brake() { const t = this.host!.world.tug; t.throttle = 0; t.brake = 1; this.steer = 0; this.facts = []; }
  protected buttons(): Button[] {
    const up: Button[] = [{ t: 'Belt up', hold: on => { this.lever.up = on ? 1 : 0; } }, { t: 'Belt down', hold: on => { this.lever.up = on ? -1 : 0; } }];
    switch (this.stage) {
      case 'dock': return [...((this.stand?.gap ?? 99) < 9 ? up : []), ...((this.stand?.gap ?? 99) < 6 ? [{ t: 'Brake on, chocks in', next: this.good, off: !this.good, run: () => { const l = this.view.loader; l.railUp = 1; l.chocked = true; this.open.set('hold', this.gate); this.go('bring'); } }] : [])];
      case 'bring': return this.near.d < 6 || this.good ? [{ t: this.order.off.length ? 'Start unloading' : 'Start loading', next: this.good, off: !this.good, run: () => { this.go(this.order.off.length ? 'off' : 'on'); this.fill(); this.read(); } }] : [];
      case 'ahead': return [{ t: 'Start loading', next: this.good, off: !this.good, run: () => { this.go('on'); this.read(); } }];
      case 'off': { const b = this.waiting; return b ? [{ t: 'Gate items', run: () => this.put(false) }, { t: 'Cart 1', next: true, run: () => this.put(true) }] : []; }
      case 'on': return this.at < this.order.on.length ? [{ t: 'Leave it', run: () => this.sort(false) }, { t: 'On the belt', next: true, off: !this.footFree, run: () => this.sort(true) }] : [];
      case 'away': return [{ t: 'Park the carts here', next: this.good, off: !this.good || Math.abs(this.v) > STILL, run: () => { this.stage = 'pack'; this.kind = 'tug'; this.view.hand.root.visible = false; } }];
      default: return [];
    }
  }
  private card(b: Bag | undefined, i: number, n: number) { this.tag = b ? { to: b.to, name: b.name, note: b.lb > 50 ? `${b.lb} lb, HEAVY` : `${b.lb} lb`, count: `Bag ${i + 1} of ${n}` } : null; }
  private read() { if (this.stage === 'on') this.card(this.order.on[this.at], this.at, this.order.on.length); else if (this.stage === 'off') { const b = this.waiting; this.card(b?.bag, this.sorted, this.order.off.length); } else this.tag = null; }

  // Off: the crew in the hold has set the first bags on the belt. Each one stops at the foot until you say where it goes.
  private fill() { if (this.stage !== 'off') return; for (let i = 0; i < this.order.off.length && 1.2 + i * SPACE < BELT.length; i++) this.drop(1.2 + i * SPACE); }
  private drop(s: number) { const bag = this.order.off[this.queue], m = this.view.bag(bag, this.queue + 20); this.queue++; this.belt.push({ m, bag, s, t: 1, from: null, to: null }); this.place(this.belt[this.belt.length - 1]); }
  private get waiting() { const b = this.belt.find(q => !q.to); return b && b.s <= 0.46 ? b : null; }
  private place(b: Riding) { const l = this.view.loader, p = this.dock; l.root.updateMatrixWorld(); l.root.localToWorld(l.on(b.s, b.m.position)); b.m.rotation.set(0, p.yaw, Math.asin((l.h - BELT.foot.y) / BELT.length), 'YXZ'); }
  private put(cart: boolean) {
    const b = this.waiting; if (!b) return; const gate = b.bag.to === 'GATE'; if (cart === gate) { this.wrong++; this.host!.toast(gate ? 'That one was tagged at the gate. Its owner is waiting for it at the aircraft.' : `That tag says ${b.bag.to}. It goes to the bag claim.`, 3.5, true); }
    b.from = b.m.position.clone(); b.t = 0; this.reach = 0.7; if (cart) { const k = this.claim++; b.into = this.view.cart(0).root; b.spot = new THREE.Vector3(-1 + (k % 3) * 0.95, CART.floor + Math.floor(k / 3) * 0.34, Math.floor(k / 3) % 2 ? 0.1 : -0.08); b.into.updateMatrixWorld(); b.to = b.into.localToWorld(b.spot.clone()); } else { const n = this.sorted - this.claim + 1, q = toWorld({ x: BELT.foot.x + 1 + (n % 4) * 0.9, z: BELT.z + 2.1 + (n >> 2) * 0.6 }, this.dock); b.to = new THREE.Vector3(q.x, 0, q.z); }
    this.sorted++; this.read();
  }
  private unloading(dt: number) {
    const l = this.view.loader, run = !this.waiting && this.belt.some(b => !b.to); l.run = run ? -1 : 0; this.reach = Math.max(0, this.reach - dt); this.view.hand.pose = this.reach > 0 ? 'lift' : 'idle'; const had = !!this.waiting;
    for (const b of [...this.belt]) { if (b.to) { b.t = Math.min(1, b.t + dt / 0.6); b.m.position.lerpVectors(b.from!, b.to, b.t); b.m.position.y += Math.sin(b.t * Math.PI) * 0.4; if (b.t >= 1) { b.m.rotation.set(0, 0, 0); if (b.into) { b.into.add(b.m); b.m.position.copy(b.spot!); b.m.castShadow = false; } else { b.m.rotation.y = this.dock.yaw; this.set.push(b.m); } this.belt.splice(this.belt.indexOf(b), 1); } } else if (run) { b.s = Math.max(0.45, b.s - BELT.speed * dt); this.place(b); } }
    if (this.queue < this.order.off.length && this.belt.every(b => b.to || b.s < BELT.length - SPACE)) this.drop(BELT.length - 0.05); if (had !== !!this.waiting) this.read(); this.say = this.waiting ? 'BIL goes on cart 1. GATE waits beside the aircraft.' : 'Bags are coming down.';
    if (this.sorted >= this.order.off.length && !this.belt.length) { l.run = 0; this.tag = null; this.host!.toast('The hold is empty.', 2.5); this.go(this.order.on.length ? 'ahead' : 'away'); }
  }

  // On: read the tag, put it on the belt or leave it on the cart.
  private get footFree() { return this.belt.every(b => b.t >= 1 && b.s > SPACE); }
  private sort(load: boolean) {
    const b = this.order.on[this.at]; if (!b || load && !this.footFree) return; const m = this.view.onCarts[this.at], fits = b.to === this.order.to; if (load !== fits) { this.wrong++; this.host!.toast(load ? `That tag says ${b.to}. This flight goes to ${this.order.to}.` : `That one was for ${this.order.to}.`, 3.5, true); }
    if (load) { const from = m.getWorldPosition(new THREE.Vector3()), q = this.view.bag(b, this.at); m.visible = false; q.position.copy(from); q.rotation.y = this.dock.yaw; this.belt.push({ m: q, bag: b, s: 0.45, t: 0, from, to: null }); this.reach = 0.7; } this.at++; this.read();
  }
  private loading(dt: number) {
    const l = this.view.loader, last = this.at >= this.order.on.length, spot = new THREE.Vector3(); l.run = 1; this.reach = Math.max(0, this.reach - dt); this.view.hand.pose = this.reach > 0 ? 'lift' : 'idle'; this.say = last ? 'Last bags on the belt.' : `Only ${this.order.to} goes on this flight.`;
    for (const b of [...this.belt]) { if (b.t < 1) { b.t = Math.min(1, b.t + dt / 0.6); l.root.localToWorld(l.on(0.45, spot)); b.m.position.lerpVectors(b.from!, spot, b.t); b.m.position.y += Math.sin(b.t * Math.PI) * 0.5; continue; } b.s += BELT.speed * dt * (last ? 3 : 1); this.place(b); if (b.s > BELT.length + 0.75) { this.view.drop(b.m); this.belt.splice(this.belt.indexOf(b), 1); } }
    if (last && !this.belt.length) { l.run = 0; this.view.hand.pose = 'idle'; this.host!.toast(this.wrong ? 'The count is off.' : 'The count matches.', 3, !!this.wrong); this.go('away'); }
  }
  private pack() { /* By now the owners have their things. */ for (const m of this.set.splice(0)) this.view.drop(m); const l = this.view.loader, h = l.h; l.railUp = 0; this.say = 'Packing up.'; this.later(2.6 * Math.max(0.15, (h - BELT.low) / 2), u => { l.h = h + (BELT.low - h) * u; }, () => { l.chocked = false; this.open.delete('hold'); this.go('out'); }); }
}

/** Meals through one or more galley doors, one after the other. */
export interface MealOrder { /** Doors, metres aft of the nose in the drawing of the type; the nearest door is taken. */ doors: number[] }
/** Catering with the high-lift truck. The same rules as `BagsPart`; it only ever needs `catering`. */
export class CateringPart extends Work {
  stage: 'dock' | 'lift' | 'serve' | 'pack' | 'out' | 'done' = 'dock'; private at = 0; private served = 0; private busyAt: 'none' | 'serve' | 'pack' = 'none'; private quit = false;
  constructor(readonly order: MealOrder) { super(); }
  protected get door() { return this.order.doors[Math.min(this.at, this.order.doors.length - 1)]; }
  get needs(): MachineName | null { return this.done ? null : 'catering'; }
  get done() { return this.stage === 'done'; }
  /** The galley door that is next. */ get aim() { return this.ready && this.stage === 'dock' ? { at: this.gate.at, name: `${this.at ? 'Rear' : 'Front'} door` } : null; }
  /** Every galley has its trolleys. */ get meals() { return this.served >= this.order.doors.length; }
  protected get docking() { return this.stage === 'dock' || this.stage === 'lift'; }
  /** Galleys that have theirs, 0 to 1. */ get share() { return this.served / this.order.doors.length; }
  /** Working the lift instead of driving. */ get foot() { return this.stage === 'lift' || this.stage === 'serve' || this.stage === 'pack'; }
  /** The truck stands at a door with its legs down. */ get tied() { return this.stage === 'lift' || this.stage === 'serve' || this.stage === 'pack'; }
  /** Nobody waits for the rest: the truck packs up and leaves. Call it between `end` and `begin`. */
  stop() { this.quit = true; if (this.stage === 'dock') this.stage = 'done'; else if (this.stage === 'lift' || this.stage === 'serve') this.stage = 'pack'; }
  private go(s: CateringPart['stage']) { this.stage = s; this.good = false; this.view.spot = s === 'serve' || s === 'pack' ? 'serve' : 'drive'; this.mark(); }
  override begin(host: LoadHost, id: string) { super.begin(host, id); if (this.stage === 'serve' || this.stage === 'pack') this.view.spot = 'serve'; }
  protected work(dt: number, input: Input) {
    const c = this.view.cater; if (this.stage === 'dock') this.good = this.approach(dt, input);
    else if (this.stage === 'lift') {
      const t = this.host!.world.tug; t.throttle = 0; t.brake = 1; this.steer = 0; const up = c.slide < 0.02 ? this.lever.up : 0, level = within(c.h - this.gate.sill, OK.floorHigh), out = level ? this.lever.out : 0; this.measure(); if (up) c.h = clamp(c.h + this.hold(dt, up, 0.55), PLATFORM.low, PLATFORM.high); else if (out) c.slide = clamp(c.slide + this.hold(dt, out, out > 0 ? bridgePace(this.stand!.gap) : 0.26), 0, PLATFORM.reach); else this.hold(dt, 0, 1); this.measure();
      if (this.stand!.gap <= 0) { this.touched(); c.slide = Math.max(0, c.slide - 0.03); this.lever.out = 0; this.measure(); } const g = this.stand!.gap, a = this.coach.lift(this.gate, c.h, g), d = c.h - this.gate.sill; this.good = a.ok; this.say = a.goal; this.facts = [{ t: `${how(Math.max(0, g))} off the skin`, ok: g < OK.bridge[0] ? false : within(g, OK.bridge) || null }, { t: level ? 'Level with the sill' : `Box ${how(d)} ${d < 0 ? 'low' : 'high'}`, ok: level || null }];
    } else if (this.stage === 'serve') { this.say = 'Trolleys in, empties out.'; this.facts = []; this.open.set('galley', this.gate); this.mark(false); this.later(8, u => { for (let i = 0; i < 4; i++) { const k = clamp((u - i * 0.2) / 0.36, 0, 1); c.trolley(i, i < 2 ? k : 1 - k, i % 2 ? 0.2 : -0.2); } }, () => { for (let i = 0; i < 4; i++) c.trolley(i, 0); this.served++; this.open.delete('galley'); this.host!.toast('Meals are on. The door is shut.', 2.5); this.go('pack'); }); }
    else if (this.stage === 'pack') { this.say = 'Packing up.'; this.facts = []; const h = c.h, k = c.slide; this.later(3.6, u => { c.slide = k * (1 - Math.min(1, u * 3.6)); c.h = h + (PLATFORM.low - h) * clamp((u * 3.6 - 1) / 2.6, 0, 1); }, () => { c.down = 0; this.go('out'); }); }
    else if (this.stage === 'out') { const more = !this.quit && this.at < this.order.doors.length - 1, clear = this.leaving(dt, input); if (more ? this.stand!.gap > CLEAR && this.near.d > 1.5 : clear) { if (more) { this.at++; this.checked = false; this.coach.reset(); this.aimAt(); this.go('dock'); this.host!.toast('Now the other galley door.', 3); } else { this.stage = 'done'; this.say = 'Meals are done.'; } } }
  }
  protected buttons(): Button[] {
    if (this.stage === 'dock') return (this.stand?.gap ?? 99) < 6 ? [{ t: 'Legs down', next: this.good, off: !this.good, run: () => { this.view.cater.down = 1; this.go('lift'); } }] : []; if (this.stage !== 'lift') return [];
    const level = within(this.view.cater.h - this.gate.sill, OK.floorHigh); return [{ t: 'Box up', hold: on => { this.lever.up = on ? 1 : 0; } }, { t: 'Box down', hold: on => { this.lever.up = on ? -1 : 0; } }, ...(level ? [{ t: 'Bridge out', hold: (on: boolean) => { this.lever.out = on ? 1 : 0; } }, { t: 'Bridge in', hold: (on: boolean) => { this.lever.out = on ? -1 : 0; } }] : []), { t: 'Knock on the door', next: this.good, off: !this.good, run: () => this.go('serve') }];
  }
}
/** Styles for the panel, for a page that has none of its own for `.load-part`. */
export const PART_CSS = `.load-part{display:flex;flex-wrap:wrap;gap:8px}.load-part .facts,.load-part .tag{flex:1 0 100%;margin:0}.load-part .facts{display:flex;flex-wrap:wrap;gap:5px;font-size:13px}.load-part .facts span{padding:3px 8px;border-radius:4px;background:#1b1d1c;color:#f4f2ea}.load-part .facts .ok{color:#8fe0a8}.load-part .facts .no{background:#d83b2a}.load-part .tag{box-sizing:border-box;background:#f3efe2;color:#1c2530;border-top:8px solid #6b1f2c;border-radius:6px;padding:10px 16px;display:grid;grid-template-columns:auto 1fr;gap:0 16px;align-items:center}.load-part .tag[hidden]{display:none}.load-part .tag b{font-size:46px;line-height:1;grid-row:1/4}.load-part .tag span{text-align:right;font-size:15px}.load-part button{flex:1 1 40%;min-height:52px}.load-part .next{background:#f7c61e;color:#17150a;font-weight:700}.load-part .off{opacity:.6}`;
