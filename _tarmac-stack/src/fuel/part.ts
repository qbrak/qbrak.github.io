import * as THREE from 'three';
import { clamp, toWorld, type Pose, type TowWorld, type Tug, type TugSpec } from '../engine/index.ts';
import type { TowScene } from '../render/scene.ts';
import { TruckDrive } from '../truck/drive.ts';
import { Field, along, blocksOf, lengthOf, truckGap, type Block, type P2 } from '../truck/nav.ts';
import type { Job } from './jobs.ts';
import { fillersOf } from './fillers.ts';
import { KEEP_OFF, RISE, outlet, standing, truckBox } from './plan.ts';
import { Pump, type Tank } from './pump.ts';
import { JetTruck } from './jet-truck.ts';
import { FuelScene, type Cap } from './scene.ts';
import { TRUCKS } from './trucks.ts';

/** Where the fueling takes place: a world, a scene and a box for buttons that somebody else owns. */
export interface FuelHost { world: TowWorld; scene: TowScene; ui: HTMLElement; toast(text: string, seconds?: number, bad?: boolean): void }
/** Gallons to pump in, and what is on board already, by tank: L and R at the wings, T or P where there is one. */
export interface FuelOrder { /** Where to bring the truck, in words. */ where?: string; want: Record<string, number>; has: Record<string, number>; /** Seconds to pump one tank with the valve wide open. */ seconds?: number; /** Somebody can take over the deadman, so the fuel keeps running while the player does something else. */ helper?: boolean }

const GRADE = 'JET A', T = TRUCKS[GRADE], STILL = 0.3, GIVE = 0.25, /** The wire tears off after this far, metres. */ WIRE = 1, /** This far from the fueling spot counts as gone, metres. */ CLEAR = 10;
type Act = Generator<void, void, number>;

/** The truck itself, for whoever stands the machines on the ramp. */
let model: JetTruck | null = null; const truck = () => (model ??= new JetTruck(T));
export const machine: { name: string; spec: TugSpec; look(tug: Tug): { root: THREE.Object3D; /** What leans on the wheels, with the driver in it. */ body: THREE.Object3D; seat: THREE.Vector3; hides(eye: THREE.Vector3): boolean; /** The camera is in his seat. */ inside: boolean; update(dt: number, time: number): void } } = {
  name: 'fuel', spec: T,
  look(tug) { const m = truck(), update = (dt: number, time: number) => { const b = tug.body; m.root.position.set(b.pos.x, b.pos.y, b.pos.z); m.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); m.update(dt, time, tug.forwardSpeed, tug.steerAngle, tug.brake > 0.05, dt > 0); }; update(0, 0); return { root: m.root, get body() { return m.body; }, get seat() { return m.place; }, get inside() { return m.inside; }, hides: e => m.hides(e), update }; },
};

/**
 * Fueling one aircraft with the Jet A truck as a part of something larger. It makes no world, renderer or loop, and stores nothing.
 * It can be ended at any moment and begun again: truck, chocks, wire and fuel are as they were, and only the hose goes back on its reel.
 * Each frame: `step`, then `world.advance`, then the scene's own update, then `look`.
 */
export class FuelPart {
  /** Gallons in each tank. */ readonly tanks: Record<string, Tank> = {}; /** Tanks that got their fuel and are closed. */ readonly filled = new Set<string>();
  /** Fuel is flowing right now, whoever holds the deadman. */ get pumping() { const p = this.pump ?? this.last; return !!p && p.flow > 0.5; }
  /** What still ties truck and aircraft down. */ readonly tied = { chocks: false, wire: false }; /** The hose is off its reel. */ hoseOut = false; /** The wire was torn off by driving away. */ torn = false; /** Times the truck touched something. */ touches = 0;
  /** The person sits in the truck. */ inside = true;
  /** The tank the helper is filling, or the hose is still on after they have finished. */ private held = ''; private last: Pump | null = null;
  /** The view is from the driver's seat. It starts behind the truck. */ private seated = false; /** The view the scene had when that was last looked at. */ private sight = '';
  private host: FuelHost | null = null; private view: FuelScene | null = null; private seen: TowScene | null = null; private plane = ''; private blocks: Block[] = []; private near: Block[] = [];
  private drive = new TruckDrive(); private act: Act | null = null; private pump: Pump | null = null; private stop = false; private squeeze = false; private me: P2 = { x: 0, z: 0 }; private stood: P2 | null = null; private gap = { d: 12, id: '' }; private hoses: { key: string; path: P2[] | null; ok: boolean }[] = []; private late = 0; private clock = 0;
  private box: HTMLElement | null = null; private drawn = '-'; say = ''; private lost = 0;
  constructor(readonly order: FuelOrder) { }

  get left() { return Object.keys(this.order.want).filter(k => !this.filled.has(k)); }
  /** All fuel is in, everything is packed up and the truck is out of the way. */
  get done() { return this.clear; } private clear = false;
  private get packed() { return !this.left.length && !this.tied.chocks && !this.tied.wire && !this.hoseOut && this.inside && !!this.stood && Math.hypot(this.pose.x - this.stood.x, this.pose.z - this.stood.z) > CLEAR; }
  private get pose(): Pose { const b = this.host!.world.tug.body; return { x: b.pos.x, z: b.pos.z, yaw: b.yaw }; }

  /** The world must already be in the truck: `world.board('fuel')`. */
  begin(host: FuelHost, aircraftId: string) {
    if (this.seen !== host.scene) { this.seen = host.scene; this.view = new FuelScene(host.scene, { [GRADE]: truck() }); } const v = this.view!, w = host.world, a = w.aircraft.find(q => q.id === aircraftId)!; this.plane = aircraftId;
    for (const f of fillersOf(a.spec)) if (f.key in this.order.want) { const has = this.order.has[f.key] ?? 0; this.tanks[f.key] ??= { cap: f.cap, start: has, gal: has, spilt: 0 }; }
    this.seated = false; this.sight = host.scene.view; this.host = host; this.drive.reset(); this.lost = 0; this.squeeze = false; this.survey();
    v.attach(w, this.job, GRADE); v.serve(aircraftId); v.chocks.root.visible = this.tied.chocks; v.trucks[GRADE].bondOut = this.tied.wire; this.box = document.createElement('div'); this.box.className = 'fuel-part'; this.drawn = '-'; host.ui.append(this.box);
    // Whoever left the truck tied down comes back to it on foot.
    this.inside = !this.tied.chocks && !this.tied.wire; if (this.tied.wire) this.bond(); if (this.held) { this.me = this.side(T.length * 0.28); this.afoot(); this.run(this.fuel(this.held)); } else if (this.inside) this.sit(); else { this.me = this.side(T.length * 0.28); this.afoot(); }
  }
  /** Leave everything as it is now. */
  end() {
    const h = this.host; if (!h) return; const helped = this.held; this.act?.return(); this.act = null; this.pump = null; if (!helped) this.hoseIn(); this.host = null; this.view!.detach(); if (helped) this.view!.walker.root.visible = true; this.box?.remove(); this.box = null;
  }

  step(dt: number, input: { steer: number; drive: number; brake: boolean; strength?: number }) {
    const h = this.host; if (!h) return; const w = h.world, t = w.tug, v = this.view!; this.clock += dt; this.late -= dt;
    let drive = this.inside && !this.act ? input.drive : 0; if (this.tied.chocks && Math.abs(drive) > 0.1) { drive = 0; if (this.lost < this.clock) { this.lost = this.clock + 4; h.toast('The chocks are still at the back wheel. Get out and pull them.', 4, true); } }
    this.drive.step(dt, t, { steer: this.inside ? input.steer : 0, drive, brake: input.brake || !this.inside || this.tied.chocks, strength: input.strength }, this.gap.d);
    if (this.act) { if (this.act.next(dt).done) this.act = null; }
    if (this.tied.wire && this.stood && this.gone > WIRE) { this.tied.wire = false; this.torn = true; v.cable.mesh.visible = v.clip.root.visible = false; h.toast('The ground wire was still on the plane. It tore off the truck.', 5, true); }
    if (this.late < 0) { this.late = 0.2; this.gap = truckGap(T, this.pose, this.near, 12); if (this.inside && !this.act) this.reach(); }
    this.clear ||= this.packed; this.draw();
  }
  /** Call once a frame between `end` and `begin`: the helper goes on fueling. */
  away(dt: number) { if (this.host || !this.held || !this.last) return; this.clock += dt; this.help(dt, this.last); this.gauge(this.view!.caps.find(c => c.f.key === this.held)!, this.last, this.last.flow > 0.5 ? 1 : 0); this.view!.walker.update(dt, 0, 'nozzle', 'reach'); }
  /** The helper lets go in time, and to the gallon. */
  private help(dt: number, p: Pump) { const need = this.order.want[this.held] - p.added; p.step(dt, need > p.flow * 0.2 ? 1 : 0); }
  private gauge(c: Cap, p: Pump, trigger: number) { const v = this.view!, n = v.nozzleIn(c); n.trigger = trigger; n.setStream(p.flow / p.max, GRADE, this.clock, v.drop(p.level)); c.mesh.setFuel(p.level, GRADE, p.foam, 0.08 + p.flow / p.max); c.mesh.setSpill(p.tank.spilt * 0.9, GRADE); }
  /** Tell it about a contact from `world.drainEvents()` in which the truck was one of the two. */
  touched() { if (!this.host) return; this.touches++; this.drive.touched(this.host.world.tug); }
  /** After the scene's own update: puts truck and people in place and takes the camera. */
  look(dt: number) { if (!this.host) return; { /* V changes it too. */ const s = this.host.scene; if (s.view !== this.sight) { this.sight = s.view; this.seated = s.view === 'pov'; } } const v = this.view!; v.view = this.seated ? 'pov' : 'chase'; const o = this.host.scene.orbit; v.orbit = this.seated ? { az: Math.max(-2, Math.min(2, o.az)), el: o.el, zoom: 1 } : { az: 0, el: 0, zoom: 1 }; const t = this.host.world.tug, W = innerWidth, H = innerHeight, f = v.free; if (W > H) { f.x0 = Math.min(W / 2, 330); f.x1 = W - 112; f.y0 = 8; f.y1 = H - 8; } else { f.x0 = 8; f.x1 = W - 112; f.y0 = 170; f.y1 = H - 258; } if (this.inside && !this.act && !this.seated) v.tracks.set(T, this.pose, t.steerAngle, t.forwardSpeed < -0.05 || t.throttle < 0, this.blocks); else v.tracks.hide(); v.update(dt, this.clock); }
  /** What the player should do now, in words. */ get goal() { return this.say; } get foot() { return !this.inside || !!this.act; } /** Where the player stands. */ get stands() { const w = this.view?.walker.root; return w?.visible ? w.position : null; }

  private get gone() { const p = this.pose, s = this.stood ?? p; return Math.hypot(p.x - s.x, p.z - s.z); }
  private get job(): Job { const w = this.host!.world; return { id: 'part', name: '', brief: '', how: '', planes: w.aircraft.map(a => ({ id: a.id, type: a.spec.id, tail: a.id, pose: a.pose, grade: GRADE })), orders: [] }; }
  private get aircraft() { return this.host!.world.aircraft.find(a => a.id === this.plane)!; }
  private survey() { const w = this.host!.world, planes = standing(this.job); this.blocks = blocksOf(planes, [...w.obstacles, ...w.standing]); this.near = blocksOf(planes, []); }
  private side(x: number) { return toWorld({ x, z: -T.width / 2 - 0.55 }, this.pose); }
  private name(k: string) { return this.view!.caps.find(c => c.f.key === k)!.f.name; }
  private withTruck() { return [...this.blocks, ...blocksOf([], [truckBox(GRADE, this.pose)])]; }
  /** Which caps the hose gets to from here. */
  private reach() {
    const p = this.pose, a = this.aircraft.pose, v = this.view!, left = this.left; if (!left.length || Math.hypot(p.x - a.x, p.z - a.z) > T.hose + 8) { this.hoses = []; v.guide([]); return; } this.survey();
    const f = new Field(outlet(T, p), this.withTruck(), T.hose + 5); this.hoses = v.caps.filter(c => left.includes(c.f.key)).map(c => { const path = f.path(c.stand); return { key: c.f.key, path, ok: !!path && lengthOf(path) + RISE <= T.hose + GIVE }; }); v.guide(this.hoses.filter(q => q.path).map(q => ({ path: q.path!, ok: q.ok })));
  }

  // On foot. Each act runs a little every frame, and what it achieves counts only once it is finished.
  private sit() { this.inside = true; const v = this.view!; v.walking = false; v.showZones = true; v.spot = { kind: 'drive' }; }
  private afoot() { this.inside = false; const v = this.view!, w = v.walker.root; v.walking = true; v.showZones = false; v.guide([]); v.tracks.hide(); v.spot = { kind: 'foot' }; w.position.set(this.me.x, 0, this.me.z); }
  private run(a: Act) { if (!this.act) { this.act = a; this.drawn = '-'; } }
  private hoseIn() { const v = this.view!; v.nozzleIn(null); v.thinHose(); v.trucks[GRADE].hoseOut = this.hoseOut = false; for (const c of v.caps) { c.mesh.open = 0; if (c.ladder) c.ladder.root.visible = false; } }
  private *wait(s: number, each?: (u: number, dt: number) => void): Act { for (let t = 0; t < s;) { const dt = yield; t += dt; each?.(Math.min(1, t / s), dt); } }
  private *walk(to: P2, carry: 'none' | 'nozzle' | 'clip', rope?: 'hose' | 'cable'): Act {
    const v = this.view!, m = v.walker, path = new Field(this.me, this.withTruck(), 26).path(to), trail = rope ? new Field(outlet(T, this.pose, rope === 'cable' ? 'bond' : 'reel'), this.withTruck(), 26) : null; if (!path) { this.me = to; return; }
    const len = lengthOf(path), hand = new THREE.Vector3(); let d = 0, yaw = m.root.rotation.y;
    yield* this.wait(clamp(len / 6, 0.4, 1.9), (u, dt) => { const n = u * len, speed = dt > 0 ? (n - d) / dt : 0; d = n; const p = along(path, d); yaw += Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)) * (1 - Math.exp(-dt * 12)); m.root.position.set(p.x, 0, p.z); m.root.rotation.y = yaw; m.update(dt, Math.min(4.5, speed), carry, 'none'); const q = trail?.path(p); if (q) { m.root.updateMatrixWorld(true); v.lay(rope!, q, m.hand(hand)); } }); this.me = to;
  }
  private *stoop(): Act { yield* this.wait(0.55, (_, dt) => this.view!.walker.update(dt, 0, 'none', 'crouch')); }
  private get wheel() { return this.side((T.axle ?? 0) - T.wheelbase / 2); } private get reel() { return outlet(T, this.pose); }
  private get gear() { const s = this.aircraft.spec; return toWorld({ x: s.taildragger ? 0 : s.wheelbase, z: 0 }, this.aircraft.pose); }
  private *chocks(on: boolean): Act { this.say = on ? 'Chocks first.' : 'Pulling the chocks.'; yield* this.walk(this.wheel, 'none'); yield* this.stoop(); this.tied.chocks = on; if (on) this.view!.chock(); else this.view!.chocks.root.visible = false; }
  private bond() { const v = this.view!, g = this.gear, w = new Field(outlet(T, this.pose, 'bond'), this.withTruck(), T.cable + 6).path(g), end = new THREE.Vector3(g.x, 0.42, g.z); v.clip.root.visible = true; v.clip.root.position.copy(end); v.clip.root.rotation.z = -0.5; if (w) v.lay('cable', w, end); }
  private *wire(on: boolean): Act {
    const v = this.view!, k = v.trucks[GRADE]; this.say = on ? 'Ground wire to the nose gear.' : 'Taking the ground wire off.';
    try {
      if (on) { yield* this.walk(this.reel, 'none'); k.bondOut = true; yield* this.walk(this.gear, 'clip', 'cable'); yield* this.stoop(); this.tied.wire = true; }
      else { yield* this.walk(this.gear, 'none'); yield* this.stoop(); v.clip.root.visible = false; yield* this.walk(this.reel, 'clip', 'cable'); this.tied.wire = false; }
    } finally { // Called away half way: the wire is where it was before.
      if (this.tied.wire) this.bond(); else v.cable.mesh.visible = v.clip.root.visible = false; k.bondOut = this.tied.wire;
    }
  }
  private *fuel(key: string): Act {
    const v = this.view!, c: Cap = v.caps.find(q => q.f.key === key)!, tank = this.tanks[key], want = this.order.want[key], h = this.hoses.find(q => q.key === key) ?? { key, path: new Field(this.reel, this.withTruck(), T.hose + 5).path(c.stand), ok: true };
    if (!this.tied.wire) { this.host!.toast('Ground wire first. One static spark at an open tank is enough.', 4.5, true); return; }
    try {
      const back = this.held === key; this.say = c.f.name; if (back) this.me = c.stand; else { yield* this.walk(this.reel, 'none'); v.trucks[GRADE].hoseOut = this.hoseOut = true; yield* this.walk(c.stand, 'nozzle', 'hose'); } const at = v.workAt(c), m = v.walker; m.root.position.copy(at); m.root.rotation.y = c.face; m.update(0.016, 0, 'nozzle', 'reach'); if (c.ladder) c.ladder.root.visible = true; v.spot = { kind: 'cap', key, close: 0 };
      if (back) c.mesh.open = 1; else yield* this.wait(0.5, u => { c.mesh.open = u; }); v.nozzleIn(c); if (h.path) v.lay('hose', h.path, v.hoseEnd(c)); const p = this.pump = this.last = back && this.last ? this.last : new Pump(tank, want, c.f.pressure, this.order.seconds); this.stop = this.squeeze = false; this.drawn = '-';
      while (!this.stop || p.flow > 0.6) { const dt = yield, was = tank.spilt; const full = p.added > want * 0.995; if (this.held) this.help(dt, p); else p.step(dt, this.squeeze ? (p.level > 0.93 && !p.pressure ? 0.4 : this.order.seconds ? 1 : 0.85) : 0); this.say = `${c.f.name}: ${want < 500 ? p.added.toFixed(1) : Math.round(Math.min(p.added, want)).toLocaleString('en-US')} of ${want.toLocaleString('en-US')} gallons${this.held && !full ? '. You can go and do something else.' : full ? '. Full. Take the nozzle off.' : ''}`; this.gauge(c, p, this.held ? +(p.flow > 0.5) : this.squeeze ? 0.85 : 0); if (tank.spilt > 0.05 && was <= 0.05) this.host!.toast('Fuel on the wing. Ease off.', 2.5, true); }
      this.pump = this.last = null; this.held = ''; this.drawn = '-'; v.nozzleIn(null); yield* this.wait(0.5, u => { c.mesh.open = 1 - u; }); if (p.added >= want * 0.9) this.filled.add(key); this.stood = this.pose; if (c.ladder) c.ladder.root.visible = false; v.spot = { kind: 'foot' }; this.me = c.stand; yield* this.walk(this.reel, 'nozzle', 'hose');
    } finally { this.pump = null; if (!this.held) { this.hoseIn(); this.last = null; } if (v.spot.kind !== 'foot') v.spot = { kind: 'foot' }; this.drawn = '-'; }
  }
  private *getOut(): Act { this.stood = this.pose; this.me = this.side(T.length * 0.28); this.afoot(); this.view!.walker.root.rotation.y = this.pose.yaw; if (!this.tied.chocks) yield* this.chocks(true); }
  private *getIn(): Act { this.say = 'Getting in.'; yield* this.walk(this.side(T.length * 0.28), 'none'); this.stood = this.pose; this.sit(); }

  /** The buttons for this moment. They are only made again when something about them changes. */
  private draw() {
    const box = this.box; if (!box) return; const v = Math.abs(this.host!.world.tug.forwardSpeed), left = this.left, ok = this.hoses.some(h => h.ok), close = this.gap.d < KEEP_OFF - 0.05, list: { t: string; next?: boolean; hold?: boolean; off?: boolean; run: () => void }[] = [];
    if (this.pump) { const k0 = this.left.find(q => this.tanks[q] === this.pump!.tank), full = !!k0 && this.pump.added >= this.order.want[k0] * 0.995 && this.pump.flow <= 0.6; if (!this.held) list.push({ t: this.pump.pressure ? 'Hold the deadman' : 'Hold to pump', hold: true, next: !full, run: () => {} }); if (this.order.helper) { const k = this.left.find(q => this.tanks[q] === this.pump!.tank); if (k && this.pump.added < this.order.want[k] * 0.995) list.push({ t: this.held ? 'Take over again' : 'Let a colleague hold it', run: () => { this.held = this.held ? '' : k; this.squeeze = false; this.drawn = '-'; } }); } list.push({ off: this.pump.flow > 0.6 || this.pump.added < 0.5, t: this.pump.pressure ? 'Nozzle off' : 'Cap on', next: full, run: () => { this.stop = true; this.squeeze = false; } }); }
    else if (this.act) { /* Walking: nothing to press. */ }
    else if (this.inside) {
      const tied = this.tied.chocks || this.tied.wire; this.say = tied ? 'Still tied down.' : !left.length ? this.done ? 'Fueled and clear.' : 'Fueled. Back away from the airplane.' : close ? 'Too close to fuel. Move back behind the orange line.' : !this.hoses.length ? this.order.where ?? `Drive to the ${this.aircraft.spec.name.replace('Cessna ', '')}.` : ok ? v > STILL ? 'It reaches. Stop when you like the spot.' : 'Good spot.' : 'Get the tail of the truck closer.';
      if (v <= STILL && (tied || left.length && ok && !close)) list.push({ t: tied ? 'Get out again' : 'Fuel from here', next: true, run: () => this.run(this.getOut()) }); list.push({ t: this.seated ? 'View from behind' : 'View from the seat', run: () => { this.seated = !this.seated; this.host!.scene.orbit = { az: 0, el: 0, zoom: 1 }; } });
    } else {
      const { wire, chocks } = this.tied; this.say = left.length ? (wire ? 'Wire is on. Tap where the hose goes.' : 'Ground wire first, so no spark can jump.') : wire || chocks ? 'All fueled. Pack up before you go.' : 'All clear. Get in.';
      for (const k of left) if (this.hoses.find(h => h.key === k)?.ok !== false) list.push({ t: `${this.name(k)}: ${Math.round(this.order.want[k] - (this.tanks[k].gal - this.tanks[k].start))} gal${this.tanks[k].gal > this.tanks[k].start + 0.5 ? ' to go' : ''}`, next: wire, run: () => this.run(this.fuel(k)) });
      list.push({ t: wire ? 'Take the wire off' : 'Ground wire on', next: wire ? !left.length : !!left.length, run: () => this.run(this.wire(!wire)) }, { t: chocks ? 'Pull the chocks' : 'Set the chocks', next: chocks && !left.length, run: () => this.run(this.chocks(!chocks)) }, { t: 'Get in the truck', next: !left.length && !wire && !chocks, run: () => this.run(this.getIn()) });
    }
    const key = list.map(b => b.t + (b.next ? '!' : '')).join('|'); let p = box.querySelector('p'); if (key !== this.drawn || !p) {
      this.drawn = key; this.squeeze = false; p = document.createElement('p'); box.replaceChildren(p, ...list.map(b => { const e = document.createElement('button'); e.textContent = b.t; if (b.next) e.className = 'next'; if (b.hold) { e.style.touchAction = 'none'; e.onpointerdown = q => { e.setPointerCapture(q.pointerId); this.squeeze = true; }; e.onpointerup = e.onpointercancel = e.onlostpointercapture = () => { this.squeeze = false; }; } else e.onclick = b.run; return e; }));
    } if (p.textContent !== this.say) p.textContent = this.say; box.querySelectorAll('button').forEach((e, i) => { e.disabled = !!list[i]?.off; });
  }
}
