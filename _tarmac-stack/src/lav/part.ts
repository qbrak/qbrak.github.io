import * as THREE from 'three';
import { TUGS, clamp, quatFromYaw, toWorld, type Pose, type TowWorld, type Tug, type TugSpec } from '../engine/index.ts';
import { dress } from '../render/gfx/finish.ts';
import type { TowScene } from '../render/scene.ts';
import { TugMesh } from '../render/tug-mesh.ts';
import { tint } from './blue.ts';
import { CartMesh } from './cart-mesh.ts';
import { AIRLINER, type Order } from './jobs.ts';
import { Field, along, apart, blocksOf, boxAt, lengthOf, type Block, type P2 } from './nav.ts';
import { DRAIN, FILL, HANDLE } from './panel-mesh.ts';
import { LOCK, Plumbing, type Act, type News } from './plumbing.ts';
import { LavScene, type Puller } from './scene.ts';
import type { LavSound } from './sound.ts';
import { STYLE } from './style.ts';
import { CART, REACH, Trailer } from './trailer.ts';

/** Where the work takes place: a world, a scene and a box for buttons that somebody else owns. */
export interface LavHost { world: TowWorld; scene: TowScene; ui: HTMLElement; toast(text: string, seconds?: number, bad?: boolean): void }
export interface LavInput { /** -1..1, positive steers left. */ steer: number; drive: number; brake: boolean }
export interface LavOptions {
  /** Say what comes next, light up its button and paint the way in on the ramp. */ steps?: boolean;
  /** Sounds, if the host has none of its own for this. */ sound?: LavSound | null;
  /** Box for the gauges, when they should not sit above the buttons. */ gauges?: HTMLElement;
  /** The tug's model, when the host's scene already draws it. */ pull?: () => Puller;
  /** The part of the screen nothing covers, in pixels. */ room?: (phase: Phase) => { x0: number; y0: number; x1: number; y1: number };
}
/** drive: at the wheel. plane and cart: hands at the panel or the cart. walk: between the two. */
export type Phase = 'drive' | 'plane' | 'cart' | 'walk';

/** Slower than this counts as standing still, m/s. */ const STILL = 0.3;
/** Park no closer to anything than this, metres. */ const ROOM = 0.4;
/** This far from the panel you are clear, metres. */ const CLEAR = 13;
/** The way in, from the ground below the panel: aft and to the left of the airplane, metres. It passes behind the wing and leaves under the tail. */
const WAY: [aft: number, left: number][] = [[-0.3, 13], [-0.2, 5], [3.2, 1.7], [9, 1.5]], AWAY: [aft: number, left: number][] = [[4, 1.8], [9, 1.5], [19, 1.5]];
const gal = (v: number) => v.toFixed(1);

/** What happened, in the words of somebody who has done this before. Bad news is red. */
const SAY: Record<News, [string, boolean]> = {
  dry: ['Dry now. Nothing is waiting behind the cap.', false],
  dribble: ['Drip. Drip. There is something behind that cap.', true],
  gush: ['It was full behind the cap. Now it is empty, and you are not dry.', true],
  shower: ['The valve is open and there is no hose. You are the hose.', true],
  pop: ['The coupling was not locked. It is off now, and so is everything that was in it.', true],
  leak: ['It leaks at the coupling. Twist it all the way.', true],
  locked: ['Click. Locked.', false],
  backed: ['The hose is full and has nowhere to go. The cart\'s valve is shut.', true],
  nothing: ['Handle out, and nothing comes. There must be another plug in there.', true],
  empty: ['The tank has run empty.', false],
  clear: ['Clear blue in the sight tube. Almost pretty.', false],
  over: ['', true],
  slop: ['That hose was not empty. Your shoes were clean this morning.', true],
  ice: ['Crack! The ice lets go.', false],
  'bucket-in': ['Bucket emptied into the cart. You looked away. Good.', false],
  mopped: ['Absorbent down, swept up, bagged. Nobody saw.', false],
  rip: ['You drove off with the hose still on. Everybody inside the FBO is at the window.', true],
};
const OVER = ['The bowl is overflowing in the cabin. On the carpet. The owner picked that carpet.', 'Still pumping. It has reached the galley.', 'A blue wave rolls gently up the aisle.', 'Somewhere in there a phone is floating.'];
const THUD = ['Thud.', 'Thud. It moved. Maybe.', 'Thud. Your foot hurts.', 'Thud. You are talking to a hose now.'];

// ---- The machine: a small tug with the cart behind it. Its model is made once and shared with the part. ----
interface Model { root: THREE.Group; tug: TugMesh | null; cart: CartMesh; trailer: Trailer; for: Tug | null }
let model: Model | null = null;
function own(tug: Tug | null): Model {
  if (!model) { const cart = new CartMesh(); dress(cart.root); model = { root: new THREE.Group(), tug: null, cart, trailer: new Trailer(), for: null }; }
  if (tug && model.for !== tug) { model.for = tug; model.root.add(model.cart.root); const m = new TugMesh(tug); dress(m.root, o => o === m.driver.root); if (model.tug) model.root.remove(model.tug.root); model.tug = m; model.root.add(m.root); m.driver.root.visible = false; model.trailer.set(tug.hitch(-1), tug.body.yaw); model.cart.update(model.trailer, 0, 40, 1); }
  return model;
}
export const machine: { name: string; spec: TugSpec; look(tug: Tug): { root: THREE.Object3D; update(dt: number, time: number): void } } = {
  name: 'lav', spec: TUGS.open5,
  look(tug) { const m = own(tug); m.tug!.update(0, 0); return { root: m.root, update: (dt, time) => m.tug!.update(dt, time) }; },
};
const views = new WeakMap<TowScene, LavScene>();

/**
 * Lav service on one aircraft, as a part of something larger. It makes no world, renderer or loop, and stores nothing.
 * It can be ended at any moment and begun again: tug, cart, hoses, valves and tank are as they were.
 * Each frame: `step`, then `world.advance`, then the scene's own update, then `look`.
 */
export class LavPart {
  readonly plumb: Plumbing; /** The cart behind the tug. */ cart = new Trailer(); view!: LavScene; phase: Phase = 'drive'; steps: boolean;
  /** Times something was touched, the cart folded up, and somebody had to push it clear. */ touches = 0; folds = 0; pushes = 0;
  /** Dripped all over the ramp with the valve open. */ trailed = false; /** Clearance of the cart, metres, and how far the outlet is from the panel. */ gap = 12; reach = 99;
  /** Hands have been at the panel. */ served = false; /** What was undone when you drove off. */ forgot: string[] = [];
  private host: LavHost | null = null; private plane = ''; private blocks: Block[] = []; private clock = 0; private late = 0; private stood: Pose = { x: 0, z: 0, yaw: 0 };
  /** Direction of travel when something was touched, or 0, and where. */ private hit = 0; private hitAt: P2 = { x: 0, z: 0 }; private pinned = 0; private safe: { tug: Pose; cart: Trailer['state'] }[] = []; private halt = false;
  private act: Generator<void, void, number> | null = null; private skip = false; private me: P2 = { x: 0, z: 0 }; private ready = true; private popped = -9; private drip = 0; private overs = 0;
  private box!: HTMLElement; private info!: HTMLElement; private drawn = ''; private chips = ''; private undo: (() => void)[] = []; private keys = new Set<string>(); private keyPump = false; private gripped = false; private knob: Record<string, (v: number) => void> = {}; private words = '';
  constructor(readonly order: Order = AIRLINER, private opt: LavOptions = {}) { this.plumb = new Plumbing(order.lav); this.steps = opt.steps ?? true; }

  // ---- What the host may read ----
  /** Gallons still in the airplane's tank that should not be. */ get gallons() { return this.plumb.waste; }
  /** Blue fluid in the tank, gallons. */ get blue() { return this.plumb.water; }
  /** Gallons that went on the ramp, and what still lies there. */ get spilled() { return this.plumb.ground; } get puddle() { return this.plumb.puddle; }
  /** How blue the player is, 0 to 1. */ get splashed() { return this.plumb.splash; }
  /** Everything left open or hooked up. */ get open() { return this.plumb.left; }
  /** Out of the airplane's way. */ get clear() { return this.phase === 'drive' && this.reach > CLEAR && this.gap > 2; }
  /** Drained, rinsed, refilled, shut, and the cart is clear. */ get done() { return this.served && this.plumb.finished && this.clear; }
  get foot() { return this.phase !== 'drive'; }
  /** One line for the panel. */ get say() { return this.words; }
  get waste() { return this.order.cartHas + this.plumb.cart; }

  /** Stand the cart straight behind its tug. A host with several machines calls this once, after `world.park('lav', ...)`, so that the cart is solid from the start. */
  stand(world: TowWorld, tug: Tug) { this.cart.set(tug.hitch(-1), tug.body.yaw); this.solid(world, true); }
  private placed = false;
  /** While nobody works with it, the cart is an obstacle like any other. The one who drives it checks for himself. */
  private solid(world: TowWorld, on: boolean) {
    const w = world as TowWorld & { removeObstacle?(name: string): void }, c = this.cart.pose; this.placed = true; if (!w.removeObstacle) return; w.removeObstacle('the lav cart'); if (on) w.addObstacle({ name: 'the lav cart', x: c.x, z: c.z, yaw: c.yaw, w: CART.length, d: CART.width, h: CART.height });
  }

  /** The world's tug must already be this one: `world.board('lav')`. */
  begin(host: LavHost, aircraftId: string) {
    this.end(); this.host = host; this.plane = aircraftId; const w = host.world, t = w.tug, m = own(this.opt.pull ? null : t); if (this.placed) this.solid(w, false); else { this.cart.set(t.hitch(-1), t.body.yaw); this.placed = true; } t.gear = 3; this.hit = this.pinned = this.late = 0; this.halt = false; this.safe = []; this.act = null;
    let v = views.get(host.scene); if (!v) views.set(host.scene, v = new LavScene(host.scene, m.cart)); this.view = v; v.attach(w, aircraftId, this.order, this.opt.pull?.() ?? m.tug!); this.survey(); v.outline(this.blocks); v.walker.dye(this.plumb.splash); this.build();
    if (this.phase === 'walk') this.phase = 'plane'; if (this.phase === 'drive') this.wheel(); else this.arrive(this.phase);
  }
  /** Leave everything as it is now. */
  end() {
    const h = this.host; if (!h) return; this.act?.return(); this.act = null; if (this.phase === 'walk') this.phase = 'plane'; for (const f of this.undo.splice(0)) f(); this.box.remove(); this.info.remove(); this.opt.sound?.hose(0, 0, 0); this.solid(h.world, true); this.view.release(); this.view.pull.driver.root.visible = false; this.host = null;
  }
  private survey() { const w = this.host!.world as TowWorld & { standing?: TowWorld['obstacles'] }; this.blocks = blocksOf(w.aircraft.map(a => ({ id: a.id, spec: a.spec, pose: a.pose })), [...w.obstacles, ...(w.standing ?? [])]); }
  private get pose(): Pose { const b = this.host!.world.tug.body; return { x: b.pos.x, z: b.pos.z, yaw: b.yaw }; }

  step(dt: number, input: LavInput) {
    const h = this.host; if (!h) return; const p = this.plumb; this.clock += dt; this.late -= dt; if (this.phase === 'drive') this.drive(dt, input); else { const t = h.world.tug; t.throttle = t.steer = 0; t.brake = 1; }
    if (this.act) { if (this.skip) for (let i = 0; i < 90 && this.act; i++) { if (this.act.next(1 / 30).done) this.act = null; } else if (this.act.next(dt).done) this.act = null; }
    p.step(dt); for (const n of p.drain()) this.news(n); this.opt.sound?.hose(Math.max(p.flow, p.spray), clamp(1.2 - p.tank / 2, 0, 1), this.clock); if (p.spray > 0.005 && this.clock > this.drip) { this.drip = this.clock + clamp(0.09 / p.spray, 0.07, 0.6); this.opt.sound?.drip(); }
    if (this.late < 0) { this.late = 0.15; this.survey(); this.guide(); }
  }
  /** After the scene's own update: people, hoses and the camera. */
  look(dt: number) {
    const h = this.host; if (!h) return; const v = this.view; if (this.phase === 'drive') this.follow(dt); if (this.opt.room) Object.assign(v.free, this.opt.room(this.phase)); else this.room();
    v.marks(this.phase === 'drive' && this.wanted, this.reach <= REACH, this.cart.pose); v.update(dt, this.clock, this.cart, this.plumb, this.waste, Math.max(2, 41 - this.plumb.pumped)); this.draw();
  }

  // ---- Driving ----
  /** There is still work to do at the panel. */ private get wanted() { return !this.served || !this.plumb.finished && this.reach > 5; }
  private wheel() { this.phase = 'drive'; const v = this.view; v.spot = 'drive'; v.orbit = { az: 0, el: 0, zoom: 1 }; v.glance = 0; v.walker.root.visible = false; this.halt = false; this.late = 0; }
  private drive(dt: number, input: LavInput) {
    const t = this.host!.world.tug, ease = (v: number, to: number, r: number) => v + clamp(to - v, -r * dt, r * dt), v = t.forwardSpeed, lever = this.halt ? 0 : input.drive; if (Math.abs(input.drive) > 0.1 && this.halt && Math.abs(v) < 0.1) this.halt = false;
    // A folded drawbar takes no more pushing. After a touch only the way back is open, until there is some air again.
    const moved = Math.hypot(this.pose.x - this.hitAt.x, this.pose.z - this.hitAt.z); if (this.hit && (moved > 0.35 && this.gap > 0.2 || moved > 1.5)) this.hit = 0; const held = this.hit !== 0 && Math.sign(lever) === this.hit || this.cart.folded && lever < 0, ask = held ? 0 : lever;
    t.throttle = ease(t.throttle * ask < 0 ? 0 : t.throttle, ask, Math.abs(ask) > Math.abs(t.throttle) ? 4 : 6); t.steer = ease(t.steer, input.steer, 2.2); t.pace = 1.7; t.pickUp = Math.abs(v) < 0.9 ? 2.6 : 1.5;
    // The cart's maker allows 10 mph. Near an airplane it is walking pace.
    t.speedLimit = ask < 0 ? 1.2 : this.gap < 1.5 ? 1.8 : this.gap < 4 ? 2.6 : 4.4; const foot = held || input.brake || this.halt, against = ask * v < 0 && Math.abs(v) > 0.15, over = Math.abs(v) > t.speedLimit + 0.25; t.brake = held ? 1 : foot ? Math.min(1, t.brake + dt * 4) : against ? 0.4 : over ? 0.22 : Math.abs(ask) < 0.02 && Math.abs(v) > 0.05 ? 0.35 : 0;
    // Pushing the lever and going nowhere: somebody will have to help.
    if (Math.abs(lever) > 0.3 && Math.abs(v) < 0.12) this.pinned += dt; else if (Math.abs(v) > 0.4) this.pinned = Math.max(0, this.pinned - dt);
    const last = this.safe[this.safe.length - 1], here = this.pose; if (!this.hit && this.gap > 0.7 && !this.cart.folded && (!last || Math.hypot(last.tug.x - here.x, last.tug.z - here.z) > 0.6)) { this.safe.push({ tug: here, cart: this.cart.state }); if (this.safe.length > 60) this.safe.shift(); }
    if (this.halt && Math.abs(v) < STILL && this.fits) { this.halt = false; this.park(); }
  }
  private follow(dt: number) {
    const c = this.cart, w = this.host!.world, was = c.folded, b4 = c.pose, p = this.plumb; c.follow(w.tug.hitch(-1), w.tug.body.yaw); if (c.folded && !was) { this.folds++; this.opt.sound?.clunk(); this.view.shake(0.6); this.host!.toast('The cart is folded up. Pull forward to straighten it.', 3.5, true); }
    const box = boxAt(c.pose, CART.length, CART.width); let d = 12, what = ''; for (const q of this.blocks) if (q.lo < CART.height) { const e = apart(box, q.pts); if (e < d) { d = e; what = q.id; } } this.gap = d; if (d < 0.01) this.contact('cart', Math.abs(w.tug.forwardSpeed), what);
    if (!this.served) return; const away = Math.hypot(c.pose.x - this.stood.x, c.pose.z - this.stood.z), moved = Math.hypot(c.pose.x - b4.x, c.pose.z - b4.z);
    if (away > 0.9 && (p.hose || p.fill)) { this.forgot = p.left; p.rip(); this.view.burst(60); this.splat(3); }
    if (p.valve && moved > 0.4 * dt && away > 1 && !this.trailed && p.trail()) { this.trailed = true; this.host!.toast('The cart\'s valve is open. You are leaving a green line across the ramp.', 5, true); this.opt.sound?.splat(0.5); }
  }
  /** Tell it about a contact from `world.drainEvents()` in which the tug was one of the two. */
  touched(speed = 0.5, what = '') { if (this.host && this.phase === 'drive') this.contact('tug', speed, what); }
  private contact(who: 'tug' | 'cart', speed: number, what: string) {
    if (this.hit) return; const t = this.host!.world.tug; this.hit = Math.sign(t.throttle) || Math.sign(t.forwardSpeed) || 1; this.hitAt = this.pose; this.touches++; this.opt.sound?.base.thud(speed); this.view.shake(1); this.host!.toast(`The ${who} touched ${what === this.plane || !what ? this.order.tail ?? 'the airplane' : this.host!.world.aircraft.some(a => a.id === what) ? 'an airplane' : what}. That smells worse than the cart. ${this.hit > 0 ? 'Back off a little.' : 'Pull forward a little.'}`, 4, true);
  }
  /** With the tank done there is no point in going back to where it got stuck: a free place on the way out, tug and cart in line and pointed along the arrows. */
  private outward(): { tug: Pose; cart: Trailer['state'] } | null {
    const t = this.host!.world.tug, aft = this.from(1, 0), foot = this.from(0, 0), yaw = Math.atan2(-(aft.z - foot.z), aft.x - foot.x), low = this.blocks.filter(b => b.lo < 1.9), h = t.hitch(-1), back = Math.hypot(h.x - t.body.pos.x, h.z - t.body.pos.z);
    for (const left of [1.5, 3, 4.5]) for (const far of [8, 10, 12, 14]) {
      const p: Pose = { ...this.from(far, left), yaw }, cart = new Trailer(); cart.set(toWorld({ x: -back, z: 0 }, p), yaw);
      if ([boxAt(p, 3, 1.55), boxAt(cart.pose, CART.length, CART.width)].every(b => low.every(q => apart(b, q.pts) > 0.5))) return { tug: p, cart: cart.state };
    }
    return null;
  }
  /** Back along the way it came, by hand. */
  private rescue() {
    const far = (!this.wanted && this.outward()) || ([...this.safe].reverse().find(s => Math.hypot(s.tug.x - this.pose.x, s.tug.z - this.pose.z) > 2.5) ?? this.safe[0]); this.pinned = 0; if (!far) return; const t = this.host!.world.tug, rb = t.body.rb, y = rb.translation().y; rb.setTranslation({ x: far.tug.x, y, z: far.tug.z }, true); rb.setRotation(quatFromYaw(far.tug.yaw), true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); t.body.load(); t.throttle = t.steer = 0; this.cart.state = far.cart; this.safe.splice(Math.max(0, this.safe.indexOf(far))); this.hit = 0; this.pushes++; this.late = 0;
    this.host!.toast('Two guys from the hangar push you clear. This will come up at lunch.', 4);
  }
  private get fits() { return this.reach <= REACH && this.gap >= ROOM; }
  /** Stop, get out and walk to the panel. */
  park() {
    if (!this.host || this.phase !== 'drive' || !this.fits) return; const t = this.host.world.tug; if (Math.abs(t.forwardSpeed) > STILL) { this.halt = true; return; }
    t.throttle = 0; t.brake = 1; this.opt.sound?.clunk(); this.stood = { ...this.cart.pose }; this.served = true; this.trailed = false; this.forgot = []; const a = toWorld({ x: 0, z: -1.2 }, this.pose), b = toWorld({ x: 0, z: 1.2 }, this.pose), f = this.view.foot, d = (q: P2) => Math.hypot(q.x - f.x, q.z - f.z); this.me = d(a) < d(b) ? a : b; this.walk('plane', 'Chocks in, off you go. Tap to skip.');
  }
  private guide() {
    const o = LavScene.outlet(this.cart.pose), f = this.view.foot, v = Math.abs(this.host!.world.tug.forwardSpeed), p = this.plumb; this.reach = Math.hypot(o.x - f.x, o.z - f.z); const chips: [string, boolean | null][] = [], ok = this.reach <= REACH, close = this.gap < ROOM, way = this.steps && this.phase === 'drive' ? this.wanted ? this.reach > 4.5 ? WAY : null : AWAY : null; this.view.route(way ? way.map(([aft, left]) => this.from(aft, left)) : null);
    if (this.phase === 'drive') {
      if (this.wanted) { chips.push([ok ? 'Hose reaches' : `Hose ${(this.reach - REACH).toFixed(1)} m short`, ok || null]); const again = this.served && !ok ? `Not finished: ${p.left[0] ?? 'the tank is not done'}. ` : ''; this.words = ok ? close ? 'Too close to something. Give it some room.' : v > STILL ? 'It reaches. Stop here.' : 'Good spot. Get out.' : `${again}${this.reach > 12 ? `Drive to the blue circle.${this.steps && !again ? ' The arrows show how to come in.' : ''}` : 'Get the back of the cart into the blue circle.'}`; }
      else { this.words = this.done ? 'Done, and clear of the airplane.' : p.finished ? 'All shut. Pull away, slowly.' : 'Pull away, slowly.'; if (!this.clear) chips.push([`${Math.max(1, Math.ceil(CLEAR - this.reach))} m to go`, null]); }
      if (this.gap < 8) chips.push([this.gap < 0.05 ? 'Cart touches' : `Cart clears by ${this.gap.toFixed(1)} m`, close ? false : this.gap < 1 ? null : true]); const fold = this.cart.fold(this.pose.yaw); if (fold > 0.72) chips.push([this.cart.folded ? 'Folded' : 'Folding', false]);
    } else if (this.phase !== 'walk') this.words = this.steps ? p.next().say : this.phase === 'plane' ? 'You are at the panel.' : 'You are at the cart.';
    if (p.puddle > 0.05) chips.push([`${gal(p.puddle)} gal on the ramp`, false]); const key = JSON.stringify(chips); if (key !== this.chips) { this.chips = key; this.el('chips', this.info).replaceChildren(...chips.map(([s, q]) => { const e = document.createElement('span'); e.textContent = s; e.className = q === null ? '' : q ? 'ok' : 'no'; return e; })); }
  }
  /** A place on the ramp, from the ground below the panel: metres aft and metres to the airplane's left. */
  private from(aft: number, left: number): P2 { const a = this.host!.world.aircraft.find(q => q.id === this.plane)!.pose, o = toWorld({ x: 0, z: 0 }, a), d = toWorld({ x: -aft, z: -left }, a), f = this.view.foot; return { x: f.x + d.x - o.x, z: f.z + d.z - o.z }; }

  // ---- On foot ----
  private arrive(at: 'plane' | 'cart') { const v = this.view, s = v.stand(at, this.cart.pose); this.me = { x: s.x, z: s.z }; this.phase = at; v.spot = at; v.orbit = { az: 0, el: 0, zoom: 1 }; this.box.dataset.phase = at; this.plumb.zero(); this.ready = true; v.cart.pump = 0; this.levers(); this.late = 0; }
  walk(to: 'plane' | 'cart', say = 'Tap to skip the walk.') { if (this.phase === 'walk') return; this.phase = 'walk'; this.words = say; this.skip = false; this.act = this.going(to); }
  private *going(to: 'plane' | 'cart'): Generator<void, void, number> {
    const s = this.view, w = s.walker, end = s.stand(to, this.cart.pose), things: Block[] = [{ pts: boxAt(this.cart.pose, CART.length, CART.width), lo: 0, hi: 1.3, id: 'cart' }, { pts: boxAt(this.pose, 3, 1.55), lo: 0, hi: 1.3, id: 'tug' }], path = new Field(this.me, [...this.blocks, ...things], 12).path(end) ?? [this.me, end], len = Math.max(0.01, lengthOf(path)), time = clamp(len / 4.4, 0.45, 1.15); s.spot = 'walk'; s.orbit = { az: 0, el: 0, zoom: 1 }; w.root.visible = true; let d = 0, yaw = along(path, 0).yaw;
    for (let t = 0; t < time;) { const dt = yield; t += dt; const u = Math.min(1, t / time), n = u * len, v = dt > 0 ? (n - d) / dt : 0; d = n; const q = along(path, d), aim = u > 0.93 ? end.yaw : q.yaw; yaw += Math.atan2(Math.sin(aim - yaw), Math.cos(aim - yaw)) * (1 - Math.exp(-dt * 12)); w.root.position.set(q.x, 0, q.z); w.root.rotation.y = yaw; w.dye(this.plumb.splash); w.update(dt, Math.min(4, v), 'none', 'none'); }
    this.arrive(to);
  }
  /** Back to the wheel, finished or not. */
  leave() { if (this.phase !== 'cart' && this.phase !== 'plane') return; this.opt.sound?.clunk(); this.forgot = this.plumb.left; this.wheel(); if (this.plumb.hose || this.plumb.fill) this.host!.toast('Mirrors, belt, hose. You are forgetting one of those.', 4, true); }

  do(a: Act) {
    const p = this.plumb, s = this.opt.sound, toast = this.host!.toast; if (!p.can(a)) { toast(this.why(a), 2.4); return; } const bare = !p.gloves; if (!p.act(a)) return; s?.wake();
    if (a === 'gloves') { s?.click(); toast('Gloves on, face shield down. You look ridiculous. You will stay dry.', 2.6); } else if (a === 'kick') { s?.kick(); this.view.shake(1.2); if (p.ice > 0) toast(THUD[(p.lav.ice! - p.ice - 1) % 4], 1.4); } else if (a !== 'mop') s?.clunk();
    if (bare && a === 'crack') toast('Bare hands. You will think about that at lunch.', 3, true); if (a === 'valve' && p.valve && !p.hose) toast('Valve open, and no hose on it. It drips on your boot.', 2.6, true); if (a === 'plug' && !p.plug && !p.hose && p.handle < 0.05) toast('Plop. That is the donut. Do not put it in your pocket.', 2.6);
    if (a === 'fill') p.zero(); if (a === 'hose') this.knob.twist?.(-1); this.late = 0;
  }
  /** Why something cannot be done now. */
  private why(a: Act) {
    const p = this.plumb; if (a === 'mop') return p.puddle > 0.05 ? 'It is still running. Stop that first.' : 'Nothing to clean up. Nice.'; if (a === 'kick') return 'It runs. Leave the poor hose alone.'; if (!p.panel) return 'The panel is still shut.';
    if (a === 'panel') return p.hose || p.fill ? 'Something is still hooked up in there.' : p.bucket !== null ? 'The bucket is still under it.' : 'The cap goes on first.'; if (a === 'hose') return p.bucket !== null ? 'The bucket is in the way. Empty it first.' : 'The cap has to come off first.'; if (a === 'plug') return 'It sits behind the cap.'; if (a === 'bucket') return 'The hose is on. No room for a bucket.'; if (a === 'recap') return 'Not with the hose on.'; return 'Not now.';
  }
  private news(n: News) {
    const p = this.plumb, s = this.opt.sound, v = this.view, [t, bad]: [string, boolean] = n === 'empty' && !p.hose ? ['Now the tank is empty. That is one way to do it.', true] : n === 'over' ? [OVER[Math.min(this.overs++, 3)], true] : SAY[n]; if (n === 'pop') this.popped = this.clock; if (n !== 'shower' || this.clock - this.popped > 3) this.host!.toast(t, 2.2 + t.length * 0.035, bad);
    if (n === 'gush') { v.burst(60); this.splat(6); } if (n === 'pop') { v.burst(130); this.splat(11); } if (n === 'shower') { v.shake(1.5); this.splat(10); } if (n === 'slop') { v.burst(40); this.splat(2); } if (n === 'locked') { s?.click(); navigator.vibrate?.(12); } if (n === 'ice') s?.kick(); if (n === 'clear') s?.good(); if (n === 'over') s?.splat(0.4);
  }
  /** Blue on the face shield, or on the face. */
  private splat(n: number) {
    this.opt.sound?.splat(); navigator.vibrate?.(40); const c = `#${tint(this.plumb.dirt * 0.22).getHexString()}`, box = this.el('splats'); for (let i = 0; i < n && box.children.length < 26; i++) { const e = document.createElement('i'), z = 26 + Math.random() ** 2 * 120; e.style.cssText = `left:${Math.random() * 100}%;top:${8 + Math.random() * 62}%;width:${z}px;height:${z * (0.9 + Math.random() * 0.4)}px;background:${c};border-radius:${[0, 0, 0, 0].map(() => 38 + Math.random() * 34).join('% ')}%;animation-delay:${Math.random() * 0.12}s,${1 + Math.random() * 1.4}s`; e.onanimationend = q => { if (q.animationName === 'lav-slide') e.remove(); }; box.append(e); }
  }
  /** One full push of the pump's handle, 0 up to 1 down. A stroke counts at the bottom, and needs the top before the next. */
  pump(v: number) {
    this.view.cart.pump = v; const s = this.opt.sound; if (this.ready && v > 0.82) { this.ready = false; s?.stroke(true); if (this.plumb.stroke()) navigator.vibrate?.(8); else this.host!.toast('You are pumping air. The fill line is not on the airplane.', 2, true); } else if (!this.ready && v < 0.18) { this.ready = true; s?.stroke(false); }
  }
  pullTee(v: number) { const p = this.plumb, was = p.handle; if (!p.panel) { this.knob.tee?.(p.handle * 2 - 1); this.host!.toast('The panel is still shut.', 1.5); return; } p.handle = v < 0.04 ? 0 : v > 0.96 ? 1 : v; if ((was < 0.5) !== (p.handle < 0.5)) { this.opt.sound?.clunk(); p.zero(); } }
  /** Turn the coupling, 0 loose to 1 locked. Once it has clicked it stays. */
  turn(v: number) { const p = this.plumb; if (p.hose && !p.locked) p.twist = v > LOCK ? 1 : v; }

  // ---- Buttons ----
  private el(name: string, root = this.box) { return root.querySelector<HTMLElement>(`[data-k=${name}]`)!; }
  private build() {
    if (!document.getElementById('lav-style')) { const s = document.createElement('style'); s.id = 'lav-style'; s.textContent = STYLE; document.head.append(s); }
    const b = this.box = document.createElement('div'); b.className = 'lav-part'; b.innerHTML = '<div class="splats" data-k="splats" aria-hidden="true"></div><div class="low" data-k="low"><div class="pad twist" data-k="twist" aria-label="Twist the coupling to lock it" hidden><small>Loose</small><small>Locked</small><i></i></div><div class="acts" data-k="acts" role="group" aria-label="Things to do"></div></div><div class="pad lever tee" data-k="tee" aria-label="T-handle"><small>T-handle</small><small>Pull<br>to drain</small><i></i></div><div class="pad lever pumpl" data-k="pumpl" aria-label="Pump handle"><small>Pump it</small><small>4 = 1 gal</small><i></i></div><div class="wheel" data-k="wheel"></div>';
    const g = this.info = document.createElement('div'); g.className = 'lav-info'; g.innerHTML = '<div class="chips" data-k="chips"></div><div class="gauges" data-k="gauges" hidden><div><small>Tube: <span data-k="tubew"></span></small><i class="tube" data-k="tube"></i></div><div><small>Pumped</small><b><span data-k="metern"></span> gal</b></div><div><small>In the cart</small><b><span data-k="cartn"></span> of 136</b></div></div>'; if (this.opt.gauges) this.opt.gauges.append(g); else { g.classList.add('boxed'); this.el('low').prepend(g); } this.host!.ui.append(b); this.drawn = this.chips = '';
    this.knob.tee = this.pad('tee', 'y', v => this.pullTee((v + 1) / 2)); this.knob.pumpl = this.pad('pumpl', 'y', (v, held) => { this.gripped = held; this.pump((v + 1) / 2); }, -1); this.knob.twist = this.pad('twist', 'x', v => this.turn((v + 1) / 2));
    const on = <K extends keyof WindowEventMap>(t: EventTarget, k: K, f: (e: WindowEventMap[K]) => void) => { t.addEventListener(k, f as EventListener); this.undo.push(() => t.removeEventListener(k, f as EventListener)); }; let down = { x: 0, y: 0, t: -9 };
    on(this.host!.scene.renderer.domElement, 'pointerdown', e => { this.opt.sound?.wake(); down = { x: e.clientX, y: e.clientY, t: performance.now() }; if (this.phase === 'walk') this.skip = true; }); on(this.host!.scene.renderer.domElement, 'pointerup', e => { if (this.phase === 'plane' && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 9 && performance.now() - down.t < 500) this.pick(e.clientX, e.clientY); });
    on(window, 'keydown', e => { if (e.repeat || !this.foot) return; this.keys.add(e.code); const n = /^Digit([1-9])$/.exec(e.code); if (n) this.press(+n[1] - 1); if (e.code === 'Space' && this.phase === 'walk') this.skip = true; if (this.phase === 'plane' && e.code === 'KeyT') { const v = this.plumb.handle > 0.5 ? 0 : 1; this.knob.tee(v * 2 - 1); this.pullTee(v); } if (this.phase === 'plane' && e.code === 'KeyE') this.turn(1); }); on(window, 'keyup', e => this.keys.delete(e.code)); on(window, 'blur', () => this.keys.clear());
  }
  /** Tapping the thing itself works as well as its button. */
  private pick(x: number, y: number) {
    const p = this.plumb, v = this.view, r = v.base.renderer.domElement.getBoundingClientRect(), far = (q: { x: number; y: number; z: number }) => { const s = v.project(v.panel.world(q)); return s ? Math.hypot(s.x + r.left - x, s.y + r.top - y) : 999; }; if (!p.panel) { if (far({ x: 0, y: 0, z: 0 }) < 120) this.do('panel'); return; }
    const at: [number, () => void][] = [[far(DRAIN), () => this.do(p.cap === 'on' ? 'crack' : p.cap === 'cracked' ? 'cap' : 'hose')], [far(FILL), () => this.do('fill')], [far(HANDLE), () => { const t = p.handle > 0.5 ? 0 : 1; this.knob.tee(t * 2 - 1); this.pullTee(t); }]], best = at.sort((a, b) => a[0] - b[0])[0]; if (best[0] < 46) best[1]();
  }
  /** A pad with a knob. `rest` is where the knob goes when the finger lifts; without it the knob stays. */
  private pad(name: string, axis: 'x' | 'y', set: (v: number, held: boolean) => void, rest: number | null = null) {
    const el = this.el(name), knob = el.querySelector<HTMLElement>('i')!, span = () => { const r = el.getBoundingClientRect(); return Math.max(1, (axis === 'x' ? r.width : r.height) / 2 - 32); }, put = (v: number) => { const s = span(); knob.style.transform = axis === 'x' ? `translateX(${v * s}px)` : `translateY(${v * s}px)`; }, at = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return (axis === 'x' ? e.clientX - r.left - r.width / 2 : e.clientY - r.top - r.height / 2) / span(); }; let off = 0;
    const move = (e: PointerEvent) => { if (!el.offsetWidth) return; const v = clamp(at(e) + off, -1, 1); put(v); set(v, true); }, up = () => { if (!el.classList.contains('held')) return; el.classList.remove('held'); if (rest !== null) { put(rest); set(rest, false); } };
    el.onpointerdown = e => { el.setPointerCapture(e.pointerId); el.classList.add('held'); this.opt.sound?.wake(); const k = knob.getBoundingClientRect(), r = el.getBoundingClientRect(), now = (axis === 'x' ? k.left + k.width / 2 - r.left - r.width / 2 : k.top + k.height / 2 - r.top - r.height / 2) / span(); off = Math.abs(now - at(e)) * span() < 60 ? now - at(e) : 0; move(e); }; el.onpointermove = e => { if (el.hasPointerCapture(e.pointerId)) move(e); }; el.onpointerup = el.onpointercancel = el.onlostpointercapture = up; return put;
  }
  /** Put the levers on the screen where the real ones are. */
  private levers() { this.knob.tee(this.plumb.handle * 2 - 1); this.knob.pumpl(-1); this.gripped = false; }
  private press(i: number) { this.list()[i]?.run(); this.opt.sound?.wake(); }
  /** They keep their places, so that a thumb can learn them. */
  private list(): { label: string; on: boolean; hot?: boolean; wide?: boolean; run: () => void }[] {
    const p = this.plumb, n = p.next(), hot = (d: string) => n.at === this.phase && n.do === d, b = (a: Act, label: string) => ({ label, on: p.can(a), hot: hot(a), run: () => this.do(a) });
    if (this.phase === 'drive') { const l: ReturnType<LavPart['list']> = []; if (this.wanted) l.push({ label: this.halt ? 'Stopping' : 'Stop here and get out', on: this.fits, hot: true, run: () => { if (this.fits) this.park(); else this.host!.toast(this.reach > REACH ? 'The hose does not reach from here.' : 'Too close. Give it some room.', 2); } }); if (this.pinned > 1.6 && this.safe.length) l.push({ label: 'Stuck? Get a push', on: true, run: () => this.rescue() }); return l; }
    if (this.phase === 'plane') { const l = [b('panel', p.panel ? 'Shut panel' : 'Open panel'), p.cap === 'on' ? b('crack', 'Crack the cap') : p.cap === 'cracked' ? b('cap', 'Cap off') : b('recap', 'Cap on'), b('hose', p.hose ? 'Hose off' : 'Hose on'), b('fill', p.fill ? 'Fill line off' : 'Fill line on'), b('bucket', p.bucket === null ? 'Bucket under' : 'Empty bucket'), p.gloves ? b('mop', 'Absorbent') : b('gloves', 'Gloves on')]; if (p.lav.plug) l.push(b('plug', p.plug ? 'Pull donut' : 'Donut in')); return [...l, { label: 'Go to the cart', on: true, hot: n.at === 'cart', wide: !p.lav.plug, run: () => this.walk('cart') } as (typeof l)[0]]; }
    if (this.phase === 'cart') { const l: ReturnType<LavPart['list']> = [b('valve', p.valve ? 'Shut valve' : 'Open valve')]; if (p.lav.ice) l.push(b('kick', 'Kick the hose')); return [...l, { label: 'Drive off', on: true, hot: n.do === 'go', run: () => this.leave() }, { label: 'Go to the panel', on: true, hot: n.at === 'plane', wide: !p.lav.ice, run: () => this.walk('plane') }]; } return [];
  }
  private draw() {
    const p = this.plumb, at = this.phase === 'plane' || this.phase === 'cart', l = this.list(), key = this.phase + JSON.stringify(l.map(q => [q.label, q.on, q.hot && (this.steps || this.phase === 'drive')])); this.box.dataset.phase = this.phase;
    if (key !== this.drawn) {
      this.drawn = key; for (const [name, mine] of [['acts', at], ['wheel', !at]] as const) { const box = this.el(name), q = mine ? l : []; while (box.children.length > q.length) box.lastChild!.remove(); while (box.children.length < q.length) { const b = document.createElement('button'), run = () => this.press([...box.children].indexOf(b)); b.onpointerdown = e => { if (e.button === 0) run(); }; b.onclick = e => { if (e.detail === 0) run(); }; box.append(b); } q.forEach((e, i) => { const b = box.children[i] as HTMLButtonElement; b.textContent = e.label; b.setAttribute('aria-disabled', String(!e.on)); b.className = `${e.wide ? 'wide ' : ''}${e.hot && e.on && (this.steps || !at) ? 'hot' : ''}`; }); }
    }
    const set = (k: string, t: string) => { const e = this.el(k, this.info); if (e.textContent !== t) e.textContent = t; }; this.el('gauges', this.info).hidden = !at; this.el('twist').hidden = this.phase !== 'plane' || !p.hose || p.locked; if (!at) return;
    const tube = this.el('tube', this.info), full = p.hose ? clamp(p.h / 1.6, p.flow > 0.02 ? 0.55 : 0, 1) : 0; tube.style.setProperty('--c', `#${tint(p.dirt).getHexString()}`); tube.style.setProperty('--h', `${Math.round(full * 100)}%`); tube.classList.toggle('run', p.flow > 0.03);
    set('tubew', !p.hose ? 'no hose' : p.flow > 0.03 ? p.dirt < 0.12 ? 'clear' : p.dirt < 0.45 ? 'cloudy' : 'do not look' : p.h > 0.1 ? 'standing' : p.clean ? 'was clear' : p.waste < 0.05 ? 'not clear yet' : 'empty'); set('metern', gal(p.metered)); set('cartn', String(Math.round(this.waste)));
    const down = this.phase === 'cart' && (this.keys.has('Space') || this.keys.has('ArrowDown')); if (this.phase === 'cart' && !this.gripped && (down || this.keyPump)) { this.keyPump = down; this.pump(down ? 1 : 0); }
  }
  /** Without a word from the host: the middle of the screen, above the buttons. */
  private room() { const W = innerWidth, H = innerHeight, wide = W > H, low = this.el('low').getBoundingClientRect(), f = this.view.free, at = this.foot && this.phase !== 'walk' && low.width > 0; f.x0 = wide ? at ? Math.min(W / 2, low.right + 8) : Math.min(W / 2, 330) : 8; f.x1 = wide ? (at ? this.el(this.phase === 'cart' ? 'pumpl' : 'tee').getBoundingClientRect().left || W - 100 : W - 100) - 8 : W - 8; f.y0 = wide ? 8 : H * 0.2; f.y1 = wide ? H - 8 : at ? low.top - 8 : H - 250; }
}
