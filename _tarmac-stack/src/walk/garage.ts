import * as THREE from 'three';
import { heading, type Gear, type Tug, type TugStyle } from '../engine/index.ts';
import { engineOf, Revs, type EngineSound } from '../game/engine-sound.ts';
import type { Sound } from '../game/sound.ts';
import { stood } from '../render/billings.ts';
import { Clocks } from '../render/clocks.ts';
import type { DashReading } from '../render/dash.ts';
import { Road, rough, Springs, sway } from './springs.ts';
import { DriverMesh } from '../render/driver.ts';
import { golfCart, HELM } from '../render/golf-cart.ts';
import { dress } from '../render/gfx/finish.ts';
import { lampsOf, type Lamps } from '../render/headlights.ts';
import type { TowScene } from '../render/scene.ts';
import { TugMesh } from '../render/tug-mesh.ts';
import { WAGON, wagon } from '../render/wagon.ts';
import { hits, curbs, free, type Block, type P } from './place.ts';
import { doorstep, gap, outline, park, RIDES, stance, stand, tugSpec, wrap, type Ask, type AtWheel, type Ride } from './rides.ts';
import { takeWheel } from './tug-drive.ts';

/** A picture for driving: turning wheels, lamps, and the driver at the wheel. */
interface Rig { root: THREE.Object3D; wheels: { m: THREE.Object3D; r: number; front: boolean }[]; driver: DriverMesh; lamps: Lamps; /** What its engine sounds like, or null for an electric one. */ engine: EngineSound | null; /** What leans on the springs. The wheels and the shade on the ground do not. */ body?: THREE.Group; dash?: { update(dt: number, r: DashReading & { speed: number }): void } }
export interface Shot { eye: THREE.Vector3; yaw: number; pitch: number; roll: number }
/** What the walker asks for while driving. `yaw` and `pitch` are how far a finger turns the head. */
export interface Hands extends Ask { yaw: number; pitch: number; looking: boolean }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (t: number) => t * t * (3 - 2 * t);
/** How near somebody has to stand to get in, m, how slow it has to go to get out, m/s, and how long the picture takes to change places, s. */
const NEAR = 1, SLOW = 0.5, SWING = 0.7, KEY = 'tarmac-ride-view'; /** Head down a little: from the seat, and from behind. */ const DOWN = { seat: -0.13, behind: -0.27 };

function tugRig(style: TugStyle): Rig {
  const spec = tugSpec(style), wheels = [1, -1].flatMap(f => [-1, 1].map(s => ({ at: { x: f * spec.wheelbase / 2, y: 0, z: s * spec.track / 2 }, steer: 0 }))), m = new TugMesh({ spec, wheels } as unknown as Tug); dress(m.root, o => o === m.driver.root);
  return { root: m.root, wheels: m.wheels.map((w, i) => ({ m: w.m, r: w.r, front: i < 2 })), driver: m.driver, lamps: lampsOf(spec), engine: engineOf(spec), dash: m.dash };
}
function cartRig(): Rig {
  const root = golfCart(true), driver = new DriverMesh(), c = driver.cockpit; c.bare(); driver.root.position.copy(HELM).sub(c.centre); /* His feet are on the floor of the cart. */ c.floor = 0.325 - driver.root.position.y; root.add(driver.root);
  // The body is the root's own mesh, so it goes into a group that can lean, and the wheels stay under the root.
  const wheels = root.userData.wheels as { m: THREE.Object3D; r: number }[], body = new THREE.Group(), shell = new THREE.Mesh(root.geometry, root.material), all = new THREE.Group(); shell.castShadow = shell.receiveShadow = true; all.name = root.name; body.add(shell); for (const o of [...root.children]) (wheels.some(w => w.m === o) ? all : body).add(o); all.add(body);
  return { root: all, body, wheels: wheels.map((w, i) => ({ ...w, front: i > 1 })), driver, lamps: { x: 1.36, y: 0.566, z: 0.33, backX: -1.36, backY: 0.55, backZ: 0.47 }, engine: null };
}
/** An old flat four with an uneven beat. The numbers are estimates. */ const BOXER: EngineSound = { cylinders: 4, idle: 760, governed: 3600, sag: 0.08, up: 0.16, down: 0.4, lump: 0.5, hunt: 0.01, pipe: [82, 195], loud: 0.75, squeal: 0.3, road: true };
function wagonRig(): Rig {
  const { root, wheels, helm, eye } = wagon(true), driver = new DriverMesh(), c = driver.cockpit, at = helm.parent!.matrix.elements; /* He sits low, with his legs ahead of him, and holds the car's own wheel. */ const p = driver.root.position.set(eye.x - 0.07, eye.y - 0.71, at[14]); c.bare(); c.reach(at[12] - p.x, at[13] - p.y, 1.15); c.floor = 0.36 - p.y; /* The driver's hands turn it. */ c.wear(helm); root.add(driver.root);
  const dash = new Clocks(); /* Just in front of the dials that are part of the body, which are only a picture. */ dash.root.position.set(eye.x + 0.667, 0.905, eye.z); dash.root.rotation.y = -Math.PI / 2; root.add(dash.root);
  const body = new THREE.Group(); for (const o of [...root.children]) if (o.name !== 'wagon shade' && !wheels.some(w => w.m === o)) body.add(o); root.add(body);
  return { root, wheels, driver, body, dash, lamps: { x: WAGON.l / 2 - 0.1, y: 0.78, z: 0.58, backX: 0.07 - WAGON.l / 2, backY: 0.975, backZ: 0.75 }, engine: BOXER };
}
const rigOf = (r: Ride): Rig => (r.style ? tugRig(r.style) : r.id === 'wagon' ? wagonRig() : cartRig());

/** Getting into what stands about, driving it, and getting out again. It is there for one walk. */
export class Garage {
  readonly root = new THREE.Group(); private rigs = new Map<string, Rig>(); private solid: Block[] = []; private ride: Ride | null = null; private drive: AtWheel | null = null; private revs = new Revs(); private springs = new Springs(); private road = new Road(); /** Somebody who gets sick from moving pictures has said so. */ private calm = matchMedia('(prefers-reduced-motion: reduce)').matches; private rolled = [0, 0]; private asked = 0; private tick = 0; private went = new Set<Ride>();
  /** Engine speed now, for the instruments. */ private rpm = 0;
  private look = { yaw: 0, pitch: DOWN.seat, since: 9 }; private behind = { yaw: 0, far: 0 }; private trail = 0; private outside = false; private from: { shot: Shot; t: number } | null = null; private last: Shot = { eye: V(), yaw: 0, pitch: 0, roll: 0 };
  /** `still` finds everything solid for something as tall as `tall`, without what is in `RIDES`. */
  constructor(private scene: TowScene, private sound: Sound, private still: (tall: number) => Block[]) { try { this.outside = localStorage.getItem(KEY) === 'behind'; } catch { /* private mode */ } }
  /** It has a motor that hums, and no engine. */ get electric() { return !!this.ride && !this.rigs.get(this.ride.id)?.engine; } /** What is being driven. */ get driving() { return this.ride; } get speed() { return this.drive?.v ?? 0; } get hit() { return this.drive?.hit ?? 0; } get struck() { return this.drive?.struck ?? null; } get shy() { return !!this.drive?.shy; }
  /** Something that is not to be driven through and moves: the hangar door. */ door: Block[] = [];
  /** Metres each tyre slid in the last step. */ get slid() { return this.drive?.slid ?? null; } /** Angle of its front wheels. */ get steer() { return this.drive?.steer ?? 0; }
  /** What stands about, as something solid for the walker. */ get parked(): Block[] { return [...RIDES.values()].filter(r => r !== this.ride).map(r => ({ ...outline(r.kind, r.at), ride: r.id })); }
  /** The one that can be got into from here, for somebody who looks along `yaw`. */
  near(p: P, yaw: number): Ride | null { let best: Ride | null = null, d = NEAR; const f = heading(yaw); for (const r of RIDES.values()) { const g = gap(r.kind, r.at, p), x = r.at.x - p.x, z = r.at.z - p.z; if (g < d && (x * f.x + z * f.z) / Math.hypot(x, z) > -0.2) { d = g; best = r; } } return best; }
  /** A place beside it for somebody who comes from `p`. */
  beside(r: Ride, blocks: Block[]) { return doorstep(r.kind, r.at, q => free(q, blocks)); }

  /** In. `shot` is what the walker sees now. */
  enter(r: Ride, shot: Shot) {
    let g = this.rigs.get(r.id); if (!g) { this.rigs.set(r.id, g = rigOf(r)); this.root.add(g.root); } if (r.mesh) r.mesh.visible = false; stand(g.root, r.kind, r.at); this.solid = [...this.still(r.kind.h), ...curbs()]; this.ride = r; this.went.add(r); this.drive = takeWheel(r.kind, { ...r.at }); if (this.drive.gear) this.drive.gear = this.picked; this.revs = new Revs(); this.springs = new Springs(); this.road = new Road(); this.rolled = [0, 0];
    for (const c of g.driver.root.children) c.visible = true; g.driver.pov = false; this.look = { yaw: 0, pitch: this.down, since: 9 }; this.behind = { yaw: r.at.yaw, far: 0 }; this.from = { shot, t: 0 }; this.scene.driven = { root: g.root, lamps: g.lamps };
  }
  private get down() { return this.outside ? DOWN.behind : DOWN.seat; }
  /** The gear of what is driven, or 0 when it has none to pick. */ get gear(): Gear | 0 { return this.drive?.gear ?? 0; }
  set gear(g: Gear | 0) { if (this.gear && g) this.drive!.gear = this.picked = g; } /** It stays for the next tug. */ private picked: Gear = 3;
  /** From the seat or from behind. */
  turnView() { if (!this.ride) return; this.outside = !this.outside; try { localStorage.setItem(KEY, this.outside ? 'behind' : 'seat'); } catch { /* private mode */ } this.from = { shot: this.last, t: 0 }; this.look = { yaw: 0, pitch: this.down, since: 9 }; this.behind = { yaw: this.ride.at.yaw, far: 0 }; }
  get slow() { return Math.abs(this.speed) < SLOW; }
  /** Out: where the feet land, or null when there is no room to get out. It stays where it stands. */
  leave(blocks: Block[]): P | null {
    const r = this.ride, g = r && this.rigs.get(r.id); if (!r || !g) return null; const me = { ...outline(r.kind, r.at), ride: r.id }, at = doorstep(r.kind, r.at, p => free(p, [...blocks, me]), g.driver.root.position.x + 0.15); if (!at) return null; this.stop(); return at;
  }
  /** Nobody is at the wheel any more. */
  private stop() { const r = this.ride, g = r && this.rigs.get(r.id); if (!r || !g) return; g.driver.pov = false; if (g.body) sway(g.body, 0, 0); this.rpm = 0; g.dash?.update(9, { rpm: 0, speed: 0, heat: 0.45, warn: false }); for (const c of g.driver.root.children) if (c !== g.driver.cockpit.root) c.visible = false; park(r, this.drive!.at); this.drive!.dispose?.(); this.ride = this.drive = null; this.scene.driven = null; this.sound.bed(g.engine ?? ELECTRIC, 0, 0, 0, 0, false); this.sound.skid(0); }

  /** One picture's worth of driving. `people` are in the airport's frame. */
  frame(dt: number, h: Hands, people: readonly P[]): Shot {
    const r = this.ride!, d = this.drive!, g = this.rigs.get(r.id)!, others = [...RIDES.values()].filter(q => q !== r).map(q => ({ ...outline(q.kind, q.at), ride: q.id })), k = (rate: number) => 1 - Math.exp(-dt * rate), me = d.at;
    const all = [...this.solid, ...this.door, ...others].filter(b => Math.hypot(b.x - me.x, b.z - me.z) < b.r + r.kind.l); this.asked = h.go; const v0 = d.v; d.step(dt, h, all, people); Object.assign(r.at, me); const s = stance(r.kind, me), lean = this.springs; stand(g.root, r.kind, me); const road = this.road, [front, back] = r.kind.axles; if (dt > 0) { const f = heading(me.yaw); if (!this.calm) road.step(dt, rough(me.x + f.x * front, me.z + f.z * front), rough(me.x + f.x * back, me.z + f.z * back), d.v, front - back, g.body ? 0.8 : 0.45); if (g.body) { lean.step(dt, d.bend, (d.v - v0) / dt); sway(g.body, lean.roll, lean.pitch + road.tip); g.body.position.y += road.up; g.body.updateMatrix(); g.body.updateMatrixWorld(); } else { /* A tug has no springs: all of it rides on its tyres. */ g.root.position.y += Math.max(0, road.up); g.root.updateMatrixWorld(); } }
    const turns = d.tread ?? [d.v, d.v], drift = Math.hypot(d.v, d.slide ?? 0) > 1 ? Math.atan2(d.slide ?? 0, Math.abs(d.v)) : 0; for (const i of [0, 1]) this.rolled[i] += turns[i] * dt; for (const w of g.wheels) { w.m.rotation.y = w.front ? d.steer : 0; w.m.children[0].rotation.z = -this.rolled[w.front ? 0 : 1] / w.r; }
    const c = g.driver.scene; c.steer = d.steer; c.drive = h.go * d.foot; c.brake = d.braking; c.speed = d.v; g.driver.lever = d.lever ?? (d.v < -0.05 || h.go < 0 && d.v < 0.05 ? 'R' : 3); g.driver.update(dt);
    // The engine, or the hum of the motor, some twenty times a second.
    if ((this.tick += dt) > 0.045) { const e = g.engine ?? ELECTRIC, w = d.engine, share = w?.share ?? 0, rpm = g.engine ? this.revs.step(e, this.tick, 'running', share, w?.load ?? 0) : 0; this.rpm = rpm; this.tick = 0; this.sound.bed(e, rpm, this.revs.load, d.v, d.braking, true); const s = d.slid; this.sound.skid(s && dt > 0 ? Math.min(1, Math.max(0, Math.max(...s) / dt - 0.6) / 6) : 0); }
    g.dash?.update(dt, { rpm: this.rpm, speed: d.v, heat: 0.45, warn: false });
    // Looking: a finger turns the head, and under way it comes round to the front again.
    const l = this.look; l.yaw = clamp(l.yaw + h.yaw, -2.7, 2.7); l.pitch = clamp(l.pitch + h.pitch, -1, 0.5); if (h.looking || h.yaw || h.pitch) l.since = 0; else l.since += dt; if (l.since > 1.4 && Math.abs(d.v) > 0.6) { l.yaw -= l.yaw * k(2.2); l.pitch += (this.down - l.pitch) * k(2.2); }
    let shot: Shot; const near = this.from ? 1 - ease(Math.min(1, this.from.t / SWING)) : 0;
    if (this.outside) {
      this.behind.yaw = wrap(this.behind.yaw + wrap(me.yaw + /* In a drift it looks more the way the car goes than where the nose points. */ clamp(drift, -1, 1) * 0.5 - this.behind.yaw) * k(3.2)); const yaw = wrap(this.behind.yaw + l.yaw), f = heading(yaw), aim = V(me.x, s.y + 1.25, me.z), cp = Math.cos(l.pitch), want = 3 + r.kind.l * 0.75 + /* Under way it hangs back a little. */ (this.calm ? 0 : 0.055 * Math.abs(this.trail += (d.v - this.trail) * k(1.5))); let far = want;
      // Not through a wall: the camera comes closer.
      const walls = all.length ? this.solid.filter(b => !b.plane && !b.edge && b.r > 3 && Math.hypot(b.x - me.x, b.z - me.z) < b.r + want + 1) : []; for (let q = 1; q <= want; q += 0.25) if (hits({ x: me.x - f.x * cp * q, z: me.z - f.z * cp * q }, walls, 0.25)) { far = Math.max(1, q - 0.25); break; }
      this.behind.far = !this.behind.far || far < this.behind.far ? far : this.behind.far + (far - this.behind.far) * k(2.5); const q = this.behind.far, eye = aim.addScaledVector(V(f.x * cp, Math.sin(l.pitch), f.z * cp), -q); eye.y = Math.max(eye.y, stood(eye.x, eye.z) + 0.5); shot = { eye, yaw, pitch: l.pitch, roll: 0 };
    } else { const e = g.driver.eye.clone(); /* The neck goes along when he looks back. */ e.x += 0.05 * (1 - Math.cos(l.yaw)); shot = { eye: this.seat(g, e), yaw: wrap(me.yaw + l.yaw), pitch: l.pitch + (s.pitch + lean.pitch + road.tip * 0.5) * Math.cos(l.yaw), roll: -(s.roll + lean.roll) * Math.cos(l.yaw) }; }
    if (this.from) { const a = this.from.shot, w = 1 - near; shot = { eye: a.eye.clone().lerp(shot.eye, w), yaw: a.yaw + wrap(shot.yaw - a.yaw) * w, pitch: a.pitch + (shot.pitch - a.pitch) * w, roll: a.roll + (shot.roll - a.roll) * w }; if ((this.from.t += dt) > SWING) this.from = null; }
    g.driver.pov = this.seen(g, shot.eye); return this.last = shot;
  }
  /** From the driver's own frame to the airport's. */ private seat(g: Rig, p: THREE.Vector3) { p.add(g.driver.root.position); if (g.body) p.applyMatrix4(g.body.matrix); return p.applyMatrix4(g.root.matrix); }
  /** The camera is still inside his head. */ private seen(g: Rig, eye: THREE.Vector3) { return eye.distanceTo(this.seat(g, g.driver.eye.clone())) < 0.5; }
  /** Its outline and speed for the people on the ramp, in the airport's frame. */ get rolling() { const d = this.drive, r = this.ride; if (!d || !r) return null; const f = heading(d.at.yaw); const v = Math.abs(d.v) > 0.3 ? d.v : /* Held up by somebody: they see which way it wants to go. */ Math.sign(this.asked) * 1.2; const l = d.slide ?? 0; return { hull: outline(r.kind, d.at).pts, v: { x: f.x * v + f.z * l, z: f.z * v - f.x * l } }; }
  /** The walk is over: the still pictures take over again. `home` says whether one has to go back to where it is kept. Returns the names of those. */
  end(needed: (r: Ride) => boolean) { this.stop(); const close: string[] = []; for (const r of this.went) { if (RIDES.get(r.id) !== r) continue; park(r, r.at); if (needed(r)) close.push(r.kind.name); if (r.mesh) r.mesh.visible = true; } for (const g of this.rigs.values()) { g.driver.dispose(); g.root.removeFromParent(); g.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh) m.geometry.dispose(); }); } this.rigs.clear(); this.went.clear(); return close; }
}
/** The golf cart has no engine to hear: only its tyres, and the hum that `Quiet` makes. */ const ELECTRIC: EngineSound = { cylinders: 4, idle: 800, governed: 2500, sag: 0, up: 0.2, down: 0.3, lump: 0, hunt: 0, pipe: [100, 240], loud: 0, squeal: 0.4 };
