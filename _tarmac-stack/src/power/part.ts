import * as THREE from 'three';
import { clamp, heading, patchesAt, toWorld, wrap, type Aircraft, type TowWorld } from '../engine/index.ts';
import { Sound } from '../game/sound.ts';
import type { AircraftMesh } from '../render/aircraft-mesh.ts';
import type { CartMesh } from '../render/cart-mesh.ts';
import type { TowScene } from '../render/scene.ts';
import { box, path, settle, stride, survey, type Block, type P } from '../walk/place.ts';
import { CartDrive } from './drive.ts';
import { Handwork, type Look } from './handwork.ts';
import { PowerKit, floor, type Hand, type SocketAt } from './kit.ts';
import { Noise } from './noise.ts';
import { FAULTS, Procedure, type FaultId } from './procedure.ts';

/** Where the work takes place: a world, a scene and a box for buttons that somebody else owns. The same as `Host` in `shift/part.ts`, as far as it is used here. */
export interface PowerHost { world: TowWorld; scene: TowScene; ui: HTMLElement; toast(text: string, seconds?: number, bad?: boolean): void }
export interface PowerInput { steer: number; drive: number; brake: boolean; strength?: number }
/** On when the aircraft comes in, off again before it leaves. */ export type Way = 'on' | 'off';

/**
 * Sockets by type. The 737's is on the right side of the nose, ahead of the nose wheel and low enough to reach from the ground, for 115 volts at 400 Hz.
 * Which side and roughly where is from memory of Boeing's airport planning manual, which could not be read here: the exact spot is an estimate.
 */
export const SOCKETS: Record<string, { at: SocketAt; volts: number; plug: number }> = { b738: { at: { x: 17.05, side: 1, y: 1.72 }, volts: 115, plug: 1.35 }, c56e: { at: { x: -1.95, side: -1, y: 1.12 }, volts: 28.5, plug: 1 }, b350: { at: { x: 0.45, side: 1, out: 3.2 }, volts: 28.5, plug: 1 } };

const EYE = 1.68, /** Walking pace, m/s. It is brisk: somebody else's clock is running. */ PACE = 4.2, /** From the nose wheel or socket to where one can stand beside a wide body. */ ARM = 2.7;
/** The cart may not come closer than this to an aircraft without chocks, metres. */ const KEEP = 1.5;
const CSS = `.power-part{position:absolute;left:calc(12px + env(safe-area-inset-left));right:calc(12px + env(safe-area-inset-right));bottom:calc(16px + env(safe-area-inset-bottom));display:grid;gap:8px;max-width:460px;pointer-events:none}.power-part p{margin:0;justify-self:start;background:color-mix(in srgb,var(--tar) 90%,transparent);border-radius:8px;padding:7px 12px}.power-part p:empty{display:none}.power-part button{pointer-events:auto;min-height:60px;font-size:18px;font-weight:700;background:var(--sign);color:#17150a}.power-part.wheel{right:112px;bottom:97px}.power-part.wheel button{min-height:44px;font-size:16px}.power-part.hands{display:none}`;
interface Button { text: string; run: () => void }

/** What both have in common: a person who walks where the next button sends them, the close-ups, and a line with the buttons. */
abstract class OnFoot {
  protected host: PowerHost | null = null; protected plane!: Aircraft; protected kit: PowerKit | null = null; protected does: Handwork | null = null; protected hand: Hand = null; protected at: P = { x: 0, z: 0 }; protected yaw = 0; protected walking = false; private pitch = -0.1; private seen: { scene: TowScene; plane: Aircraft } | null = null; private blocks: Block[] = []; private trip: { pts: P[]; look: THREE.Vector3; then: () => void } | null = null; private box: HTMLElement | null = null; private drawn = ''; private clock = 0; private bob = 0;
  protected readonly noise: Noise; /** One line for the panel. */ say = ''; /** Times the rig touched something. */ touches = 0;
  constructor(protected readonly sound: Sound) { this.noise = new Noise(sound); }
  protected abstract readonly work: Procedure; protected abstract make(): PowerKit; protected abstract buttons(): Button[];
  get faults(): readonly FaultId[] { return this.work.faults; } /** The faults in words. */ get mistakes() { return this.work.faults.map(f => FAULTS[f]); }
  get foot() { return this.walking; } /** Where the player stands. */ get stands() { return this.walking ? this.at : null; }

  protected enter(host: PowerHost, id: string) {
    this.host = host; this.plane = host.world.aircraft.find(a => a.id === id)!; if (this.seen?.scene !== host.scene || this.seen.plane !== this.plane) { this.kit?.dispose(); this.kit = this.make(); this.seen = { scene: host.scene, plane: this.plane }; this.does = new Handwork(this.kit, this.work, this.sound, this.noise, { end: () => this.sync(), fault: () => { const f = this.work.faults.at(-1); if (f) host.toast(`${FAULTS[f]}.`, 4, true); } }); } this.box = document.createElement('div'); this.box.className = 'power-part'; if (!document.getElementById('powercss')) { const s = document.createElement('style'); s.id = 'powercss'; s.textContent = CSS; document.head.append(s); } this.box.append(document.createElement('p')); host.ui.append(this.box); this.drawn = '-'; this.kit!.place(); this.sync();
  }
  protected leave() { if (!this.host) return; this.does!.end(); this.trip = null; this.stand(false); this.sync(); this.box?.remove(); this.box = null; this.host = null; }
  /** Put everything where the work has it. */ protected sync() { this.kit?.sync(this.work, this.hand, !!this.host && this.walking && !this.does?.busy); }
  /** On foot, or not. */
  protected stand(on: boolean, at?: P, face?: THREE.Vector3) {
    const s = this.host!.scene; if (on) { this.survey(); if (at) this.at = this.world(settle(this.field(at), this.blocks)); if (face) this.yaw = Math.atan2(-(face.z - this.at.z), face.x - this.at.x); this.does!.jump(this.eyes()); } if (on !== this.walking) { this.walking = on; s.setWalk(on, false); if (!on) s.endWalk(); } this.sync();
  }
  private get o() { return this.host!.scene.airport.position; } private field(p: P): P { return { x: p.x - this.o.x, z: p.z - this.o.z }; } private world(p: P): P { return { x: p.x + this.o.x, z: p.z + this.o.z }; }
  private survey() {
    const w = this.host!.world as TowWorld & { standing?: TowWorld['obstacles'] }, o = this.o, t = w.tug.body, s = w.tug.spec; this.blocks = survey(w.aircraft.filter(a => !a.spec.cart), { pose: { x: t.pos.x, z: t.pos.z, yaw: t.yaw }, length: s.length, width: s.width }, { x: o.x, z: o.z }, this.host!.scene.standing, [...w.obstacles.filter(q => !(q as { unseen?: boolean }).unseen), ...(w.standing ?? [])]);
    for (const a of w.aircraft) if (a.spec.cart) { const c = toWorld({ x: 0.85, z: 0 }, a.pose); this.blocks.push(box(c.x - o.x, c.z - o.z, 2.75, 1.3, a.pose.yaw)); }
  }
  /** Walk to within `reach` of a place, or of the `spot` to stand at for it, turn to it, and go on with `then`. */
  protected walk(to: THREE.Vector3, reach: number, then: () => void, spot: P = to) { const q = path(this.field(this.at), this.field(spot), reach, this.blocks); this.trip = { pts: (q ?? [this.field(spot)]).map(p => this.world(p)), look: to, then }; if (!q) { /* Shut in by something that was parked badly: be there at once. */ this.at = this.trip.pts[0]; this.trip.pts = []; } this.drawn = '-'; }
  private eyes(): Look { return { eye: new THREE.Vector3(this.at.x, floor(this.host!.scene, this.at.x, this.at.z) + EYE + Math.abs(Math.sin(this.bob * 4)) * 0.03, this.at.z), yaw: this.yaw, pitch: this.pitch }; }

  protected frame(dt: number) {
    this.clock += dt; const w = this.trip; let aim = -0.1; if (w && this.walking && !this.does!.busy) {
      const n = w.pts[0], d = n ? Math.hypot(n.x - this.at.x, n.z - this.at.z) : 0, goal = n && d > 0.05 ? n : w.look, off = wrap(Math.atan2(-(goal.z - this.at.z), goal.x - this.at.x) - this.yaw); this.yaw = wrap(this.yaw + clamp(off * 6, -4.5, 4.5) * dt);
      if (n) { const v = Math.min(PACE, 1 + d * 2.5) * (Math.abs(off) > 1.2 ? 0.25 : 1) * dt; if (d <= v + 0.05) { this.at = { ...n }; w.pts.shift(); } else this.at = this.world(stride(this.field(this.at), this.field({ x: this.at.x + (n.x - this.at.x) / d * v, z: this.at.z + (n.z - this.at.z) / d * v }), this.blocks)); const b = this.bob; this.bob += v; if (Math.floor(b / 0.78) !== Math.floor(this.bob / 0.78)) this.noise.step(1); }
      else { aim = Math.atan2(w.look.y - EYE, Math.hypot(w.look.x - this.at.x, w.look.z - this.at.z)); if (Math.abs(off) < 0.12) { this.trip = null; w.then(); this.sync(); this.drawn = '-'; } }
    } this.pitch += (clamp(aim, -0.7, 0.4) - this.pitch) * (1 - Math.exp(-dt * 5)); while (this.work.said.length) this.host!.toast(this.work.said.shift()!, 3.5); this.draw();
  }
  /** After the scene's own update: takes the camera while on foot. */
  look(dt: number) { if (!this.host) return; this.kit!.update(dt); if (!this.walking) return; const e = this.does!.frame(dt, this.eyes()); this.host.scene.walkView(e.eye, e.yaw, e.pitch, 0, innerWidth < innerHeight ? 76 : 56, this.clock); if (this.hand === 'plug' && !this.does!.busy) this.kit!.trail(); }
  private draw() {
    const box = this.box; if (!box) return; const busy = this.does!.busy, list = busy || this.trip ? [] : this.buttons(), key = list.map(b => b.text).join('|'); box.classList.toggle('hands', busy); box.classList.toggle('wheel', !this.walking); const p = box.querySelector('p')!; if (p.textContent !== this.say) p.textContent = this.say;
    if (key === this.drawn) return; this.drawn = key; for (const b of box.querySelectorAll('button')) b.remove(); for (const b of list) { const e = document.createElement('button'); e.textContent = b.text; e.onclick = b.run; box.append(e); }
  }
}

/**
 * Chocks at the nose wheel, on foot. `way` is 'on' first; set it to 'off' when they have to come out again.
 * Each frame: `step`, then `world.advance`, then the scene's own update, then `look`.
 */
export class ChocksPart extends OnFoot {
  protected work = new Procedure('arrive'); private direction: Way = 'on'; private away = false;
  /** `ready` says whether the engines have stopped, or for the way out whether the captain has asked for the chocks. */
  constructor(private readonly opt: { ready?: (way: Way) => boolean; sound?: Sound } = {}) { super(opt.sound ?? new Sound()); this.work.limit = Infinity; }
  /** On the way in both have to be there, and on the way out one still holds the wheel. */ get chocked() { const c = this.work.chocks; return this.direction === 'off' ? c.front || c.back : this.work.chocked; } get way(): Way { return this.direction; } set way(v: Way) { if (v === this.direction) return; this.direction = v; this.away = false; }
  /** The work of this `way` is finished and the person has stepped clear. */ get done() { return this.away; } get doneOn() { return this.direction === 'off' || this.away; } get doneOff() { return this.direction === 'off' && this.away; }
  protected make() { const mesh = meshOf(this.host!, this.plane); (mesh as { showChocks?: boolean | null }).showChocks = false; return new PowerKit(this.host!.scene, this.plane, mesh); }
  begin(host: PowerHost, id: string) { this.enter(host, id); if (this.direction === 'on' && !this.work.chocks.front && !this.work.chocks.back) this.hand = 'chocks'; const k = this.kit!, s = this.plane.spec; this.stand(true, k.at(s.wheelbase + 7, 0, -6), k.nose); }
  end() { this.leave(); if (this.away && this.direction === 'off') this.carried(); }
  step(dt: number, input?: PowerInput) {
    void input; if (!this.host) return; const w = this.host.world.tug; w.throttle = 0; w.brake = 1; const ok = this.opt.ready?.(this.direction) ?? true;
    this.say = this.does!.busy ? '' : this.direction === 'on' ? this.away ? 'Chocked, front and back.' : ok ? 'Chocks at the nose wheel.' : 'Stay back until the engines stop and the beacon is out.' : this.away ? 'Chocks are out.' : ok ? 'Take the chocks out.' : 'Wait until the captain asks for the chocks.'; this.frame(dt);
  }
  touched() { this.touches++; }
  private carried() { const k = this.kit!; k.chocks.front.visible = k.chocks.back.visible = false; }
  protected buttons(): Button[] {
    const ok = this.opt.ready?.(this.direction) ?? true, w = this.work, on = this.direction === 'on', k = this.kit!; if (this.away || !ok) return []; const side = k.frame(this.at).z < 0 ? -1 : 1, clear = () => this.walk(k.at(this.plane.spec.wheelbase + 9, 1, side * 7), 1, () => { this.away = true; const n = k.nose; this.yaw = Math.atan2(-(n.z - this.at.z), n.x - this.at.x); });
    if (w.chocked === on && (on || !w.chocks.front && !w.chocks.back)) { clear(); return []; }
    return [{ text: on ? 'Set the chocks' : 'Pull the chocks', run: () => this.walk(k.nose.setY(0.3), ARM, () => this.does!.chock(on ? w.chocks.front ? 'back' : 'front' : w.chocks.front ? 'front' : 'back', on, side, () => { this.hand = on ? null : 'chocks'; clear(); })) }];
  }
}
/** How an aircraft is drawn. */ const meshOf = (h: PowerHost, a: Aircraft) => h.scene.planeOf(h.world.aircraft.indexOf(a)) as unknown as AircraftMesh;

/**
 * Ground power with a tug that has the generator cart hooked: drive up, get off, start it, plug in and switch on. Later the other way round, and the cart out of the way.
 * `way` is 'on' first; set it to 'off' when the aircraft no longer needs the power. The world must already be in the tug.
 */
export class PowerPart extends OnFoot {
  protected work: Procedure; private direction: Way = 'on'; private rig: CartDrive | null = null; private ring: THREE.Group | null = null; private gone = false; private gap = Infinity; private late = 0; private near = false;
  constructor(private readonly opt: { /** Aircraft id of the cart. */ cart?: string; /** Metres of cable. */ length?: number; /** Metres between cart and aircraft that count as clear. */ clear?: number; /** Whether the nose wheel is chocked. */ chocked?: () => boolean; /** Whether the captain is done with the power. */ ready?: () => boolean; type?: string; sound?: Sound } = {}) { super(opt.sound ?? new Sound()); this.work = new Procedure('arrive', SOCKETS[opt.type ?? 'b738'].volts); this.work.limit = Infinity; this.work.beacon = false; this.work.left = this.work.right = 0; }
  get way(): Way { return this.direction; } set way(v: Way) { if (v !== this.direction) { this.direction = v; this.gone = false; } }
  get plugged() { return this.work.plug === 'aircraft'; } get powered() { return this.plugged && this.work.output; } /** Nothing connected, and the cart well away. */ get cartClear() { return this.work.plug === 'cart' && this.gap > (this.opt.clear ?? 12); }
  get doneOn() { return this.direction === 'off' || this.powered && !this.does?.busy; } get doneOff() { return this.direction === 'off' && this.gone; } get done() { return this.direction === 'on' ? this.doneOn : this.doneOff; }
  private get cart() { return this.host!.world.aircraft.find(a => a.id === (this.opt.cart ?? 'cart'))!; }
  protected make() { const t = SOCKETS[this.plane.spec.id] ?? SOCKETS.b738, h = this.host!; return new PowerKit(h.scene, this.plane, meshOf(h, this.plane), { socket: t.at, plug: t.plug, length: this.opt.length ?? 12, cart: this.cart, cartMesh: meshOf(h, this.cart) as unknown as CartMesh, bare: true }); }
  begin(host: PowerHost, id: string) {
    this.enter(host, id); const w = host.world, t = w.tug; this.rig = new CartDrive(t, w.bars.get(this.cart.id)!); this.cart.parkingBrake = false; if (!this.ring) this.paint(); this.measure();
    /* Whoever left the cart connected or running comes back to it on foot. */ if (this.work.plug !== 'cart' || this.work.generator !== 'off') this.off(); else this.stand(false);
  }
  end() { if (!this.host) return; if (this.hand === 'plug') { this.work.plug = 'cart'; this.hand = null; } this.cart.parkingBrake = true; this.host.scene.setPath(null, [], 0); this.leave(); this.ring?.removeFromParent(); this.ring = null; }
  /** Tell it about a contact in which the tug or the cart was one of the two. */ touched() { this.touches++; }
  step(dt: number, input: PowerInput) {
    const h = this.host; if (!h) return; const w = this.work, k = this.kit!; w.step(dt); k.place(); const drive = !this.walking; if (this.rig!.step(dt, input, true, !drive)) h.toast('The drawbar has folded. Pull forward to straighten it.', 4, true); this.late -= dt; if (this.late < 0) { this.late = 0.15; this.measure(); }
    if (drive) {
      const p = this.rig!.route(input.steer); h.scene.setPath(this.cart.spec, p, p.length); if (w.plug === 'aircraft' && k.reach > k.length + 0.4) { w.tear(); k.arc(); this.noise.arc(); h.toast(`${FAULTS.torn}.`, 5, true); }
      if (this.direction === 'on' && this.gap < KEEP && this.opt.chocked && !this.opt.chocked() && w.fault('early')) h.toast(`${FAULTS.early}.`, 4, true); this.sync();
    } else k.dials(w); if (drive) this.gone = this.direction === 'off' && this.cartClear; /* It can come back too close. */ this.near = k.spare >= 0;
    if (this.ring) { this.ring.position.y = h.scene.lies; this.ring.visible = drive && this.direction === 'on' && !this.powered; for (const m of this.ring.children) ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(this.near ? '#7dff9a' : '#ffffff'); } this.say = this.words(); this.frame(dt);
  }
  private words() {
    const w = this.work, ok = this.opt.ready?.() ?? true; if (this.does!.busy) return ''; if (this.direction === 'on') { if (this.powered) return 'Power is on.'; if (!this.walking) return this.near ? 'The cable reaches. Stop here.' : `Bring the back of the cart closer: ${Math.max(1, Math.ceil(-this.kit!.spare))} m to go.`; return this.hand === 'plug' ? 'To the socket: right side of the nose.' : w.plug === 'aircraft' ? 'Plugged in. Now the power.' : w.generator === 'off' ? 'Start it and let the volts settle.' : 'Take the cable over, with the power still off.'; }
    if (this.gone) return 'The cart is out of the way.'; if (w.plug === 'cart' && w.generator === 'off') return this.walking ? 'All off. Get on.' : 'Take the cart clear of the airplane.'; return !ok ? 'Wait until the captain is done with the power.' : w.output ? 'Power off first.' : w.plug === 'aircraft' ? 'Now the plug.' : 'Hang up the cable.';
  }
  private get panel() { const p = toWorld({ x: -0.45, z: 0 }, this.cart.pose); return new THREE.Vector3(p.x, 1.35, p.z); }
  /** Where one stands to read the dials: behind the cart. */ private get stance(): P { return toWorld({ x: -1.75, z: 0.1 }, this.cart.pose); }
  private measure() { const c = toWorld({ x: 0.85, z: 0 }, this.cart.pose), f = heading(this.cart.pose.yaw), l = patchesAt(this.plane.spec, this.plane.pose).map(q => q.pts); let d = Infinity; for (const k of [-1.35, 0, 1.35]) for (const side of [-0.65, 0.65]) { const p = { x: c.x + f.x * k - f.z * side, z: c.z + f.z * k + f.x * side }; for (const o of l) d = Math.min(d, toHull(p, o)); } this.gap = d; }
  private paint() { const k = this.kit!, R = k.length - 0.5, g = this.ring = new THREE.Group(), add = (q: THREE.BufferGeometry, opacity: number, y: number) => { const m = new THREE.Mesh(q.rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.position.y = y; g.add(m); }; add(new THREE.CircleGeometry(R - 0.07, 64), 0.12, 0.03); add(new THREE.RingGeometry(R - 0.07, R + 0.07, 80), 0.9, 0.035); g.position.set(k.socket.x, 0, k.socket.z); this.host!.scene.scene.add(g); }
  private off() { const c = this.cart.pose, k = this.kit!; this.cart.parkingBrake = true; this.host!.scene.setPath(null, [], 0); const side = k.frame(toWorld({ x: -1.6, z: 0.9 }, c)).x > k.frame(toWorld({ x: -1.6, z: -0.9 }, c)).x ? 0.9 : -0.9; this.stand(true, toWorld({ x: -1.7, z: side }, c), this.panel); }
  private on() { this.stand(false); this.cart.parkingBrake = false; }
  private switches(goal: 'on' | 'start' | 'off') { const w = this.work; this.walk(this.panel, 0.5, () => this.does!.switches(() => goal === 'start' ? w.generator === 'off' ? 'gen' : 'shut' : goal === 'on' ? w.output ? 'shut' : w.generator === 'steady' ? 'out' : '' : w.output ? 'out' : w.generator !== 'off' ? 'gen' : 'shut'), this.stance); }
  protected buttons(): Button[] {
    const w = this.work, k = this.kit!, still = Math.abs(this.host!.world.tug.forwardSpeed) < 0.1, on = this.direction === 'on', ok = this.opt.ready?.() ?? true, low = k.socket;
    if (!this.walking) return !still || this.gone ? [] : on ? this.near && !this.powered ? [{ text: 'Get off and hook it up', run: () => this.off() }] : [] : w.plug !== 'cart' || w.generator !== 'off' ? [{ text: 'Get off', run: () => this.off() }] : [];
    if (on) {
      if (this.powered) return []; if (this.hand === 'plug') return [{ text: 'Plug in', run: () => this.walk(low, ARM, () => this.does!.plug(true, () => { this.hand = null; })) }]; if (w.plug === 'aircraft') return [{ text: 'Power on', run: () => this.switches('on') }];
      if (!this.near) return [{ text: 'Back on the tug', run: () => this.on() }]; return w.generator === 'off' ? [{ text: 'Start the generator', run: () => this.switches('start') }] : w.output ? [{ text: 'Power off', run: () => this.switches('on') }] : [{ text: 'Take the cable over', run: () => this.walk(this.panel, 0.5, () => { w.plug = 'hand'; this.hand = 'plug'; this.noise.grab(); this.sync(); this.walk(low, ARM, () => this.does!.plug(true, () => { this.hand = null; })); }, this.stance) }];
    }
    if (!ok) return []; if (w.plug === 'aircraft') return w.output || w.generator !== 'off' ? [{ text: w.output ? 'Power off' : 'Stop the generator', run: () => this.switches('off') }, ...(w.output ? [] : [this.pull()])] : [this.pull()];
    if (this.hand === 'plug') return [{ text: 'Hang up the cable', run: () => this.hang() }]; return [w.generator !== 'off' ? { text: 'Stop the generator', run: () => this.switches('off') } : { text: 'Get on the tug', run: () => this.on() }];
  }
  private pull(): Button { return { text: 'Pull the plug', run: () => this.walk(this.kit!.socket, ARM, () => this.does!.plug(false, () => { this.hand = 'plug'; this.sync(); this.hang(); })) }; }
  private hang() { this.walk(this.panel, 0.5, () => { this.work.plug = 'cart'; this.hand = null; this.sound.clunk(0.15); this.sync(); }, this.stance); }
}
/** Distance from a point to a convex outline, 0 inside. */
function toHull(p: P, pts: P[]) { let best = Infinity, turn = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)); turn += Math.sign((p.x - a.x) * dz - (p.z - a.z) * dx); } return Math.abs(turn) === pts.length ? 0 : best; }
