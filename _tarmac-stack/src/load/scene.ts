import * as THREE from 'three';
import { heading, toWorld, type Pose, type TowWorld } from '../engine/index.ts';
import { TowScene } from '../render/scene.ts';
import { lean } from '../render/lean.ts';
import { Tracks } from '../truck/tracks.ts';
import type { P2 } from '../truck/nav.ts';
import { BELT, type Gate, type Kind } from './gear.ts';
import { CartMesh, CaterMesh, LoaderMesh, TugRig, bagMesh, doorMark, freed, openDoor, type Rig } from './mesh.ts';
import { CrewPerson } from './person.ts';
import type { Bag } from './jobs.ts';
import type { Train } from './train.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far the airport's buildings are moved back, metres, so an airliner has its ramp. */ const BACK = -58;
interface Shot { at: THREE.Vector3; az: number; el: number; dist: number; fov: number }
export type LoadView = 'pov' | 'chase' | 'top' | 'door';
export type Spot = 'card' | 'drive' | 'belt' | 'serve';

/** The game's own ramp with an airliner on it and the equipment that serves it. */
export class LoadScene {
  readonly base: TowScene; /** The scene belongs to somebody else, who also draws the vehicles. */ readonly guest: boolean; readonly tracks = new Tracks(); private extra = new THREE.Group(); private marks = new THREE.Group(); readonly guide = new CrewPerson({ trousers: '#2f3a45', skin: '#b98262', cap: '#6b1f2c', height: 1.8 }); readonly hand = new CrewPerson({ trousers: '#3a3a36', skin: '#d6a67e', cap: '#26394a', height: 1.76 }, true);
  view: LoadView = 'chase'; glance = 0; orbit = { az: 0, el: 0, zoom: 1 }; spot: Spot = 'card'; gate: Gate | null = null; /** 1 to look from the nose side of the door, -1 from the tail side. */ side: 1 | -1 = -1;
  rig!: Rig; kind: Kind = 'loader'; world!: TowWorld; readonly loader: LoaderMesh; readonly tug: TugRig; readonly cater: CaterMesh; private carts: CartMesh[] = []; private idle: { m: LoaderMesh | CaterMesh; pose: Pose }[] = [];
  private line: THREE.Mesh; private cam: Shot = { at: V(0, 2, 0), az: 0, el: 0.4, dist: 30, fov: 50 }; private shot = ''; private from: Shot | null = null; private age = 9; private push = { x: 0, y: 0 }; /** Open part of the screen, in pixels. */ free = { x0: 8, y0: 170, x1: 278, y1: 585 };
  constructor(home: HTMLCanvasElement | TowScene, rigs = { loader: new LoaderMesh(), tug: new TugRig(), cater: new CaterMesh() }) {
    this.guest = home instanceof TowScene; this.base = home instanceof TowScene ? home : new TowScene(home); this.loader = rigs.loader; this.tug = rigs.tug; this.cater = rigs.cater; for (const r of [this.loader, this.tug, this.cater, this.guide, this.hand]) lean(r.root); this.base.scene.add(this.extra); this.extra.add(this.tracks.mesh, this.marks, this.guide.root, this.hand.root);
    // The line a belt or bridge has to follow, painted out from the door.
    this.line = new THREE.Mesh(new THREE.PlaneGeometry(13, 0.14).rotateX(-Math.PI / 2).translate(6.7, 0.035, 0), new THREE.MeshBasicMaterial({ color: '#f7c61e', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.extra.add(this.line);
    // Where the first stop is made, to check the brakes.
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 3.4).rotateX(-Math.PI / 2).translate(3.1, 0.036, 0), this.line.material); this.line.add(bar);
  }
  load(world: TowWorld, kind: Kind, idle: { kind: 'loader' | 'cater'; pose: Pose; h: number; slide: number }[]) {
    this.world = world; this.kind = kind; const all = world.obstacles.splice(0); this.base.load(world, null, []); world.obstacles.push(...all);
    const f = this.base['field'], xs = world.aircraft.map(a => a.pose), busy = [{ x0: Math.min(...xs.map(p => p.x)) - 44, x1: Math.max(...xs.map(p => p.x)) + 44, z0: -44, z1: 44 }]; this.base['stage'] = () => { f.place('ramp', BACK, false, this.base['flood'].position, busy); lean(f.root); }; this.base['stage'](); this.base['field'].cars.visible = false;
    this.rig = kind === 'loader' ? this.loader : kind === 'tug' ? this.tug : this.cater; for (const r of [this.loader, this.tug, this.cater]) if (r === this.rig) this.extra.add(r.root); else r.root.removeFromParent();
    const g = this.base['tug']; for (const c of g.root.children) c.visible = c === g.driver.root; g.seat.copy(this.rig.seat); g.driver.root.position.copy(this.rig.seat);
    for (const q of this.idle) { q.m.root.removeFromParent(); freed(q.m.root); } this.idle = idle.map(q => { const m = q.kind === 'loader' ? new LoaderMesh() : new CaterMesh(); m.h = q.h; if (m instanceof CaterMesh) { m.slide = q.slide; m.down = 1; } else { m.railUp = 1; m.chocked = true; } m.root.position.set(q.pose.x, 0, q.pose.z); m.root.rotation.y = q.pose.yaw; for (let i = 0; i < 30; i++) m.update(0.1, 0, 0); lean(m.root); this.extra.add(m.root); return { m, pose: q.pose }; });
    this.setCarts(0, []); this.shot = '';
  }
  /** Take over the picture of a scene that is already set up. `detach` gives it back; carts, open doors and bags stay where they are. */
  attach(world: TowWorld, kind: Kind) { this.world = world; this.kind = kind; this.rig = this[kind]; this.shot = ''; this.spot = 'drive'; if (this.base.scene !== this.extra.parent) this.base.scene.add(this.extra); }
  detach() { this.line.visible = this.guide.root.visible = this.hand.root.visible = false; this.tracks.hide(); this.base.camera.clearViewOffset(); this.push = { x: 0, y: 0 }; }
  /** Carts with the bags that are on them. The first `empty` carts carry nothing. */
  setCarts(n: number, bags: Bag[], empty = 0) { for (const c of this.carts) { c.root.removeFromParent(); freed(c.root); } const per = Math.ceil(bags.length / Math.max(1, n - empty)); this.carts = Array.from({ length: n }, (_, i) => { const c = new CartMesh(i + 1, bags.map((bag, k) => ({ bag, i: k })).slice(Math.max(0, i - empty) * per, i < empty ? 0 : (i - empty + 1) * per)); lean(c.root); for (const q of c.bags) q.castShadow = false; this.extra.add(c.root); return c; }); }
  /** Bags still on the carts, first to last. */ get onCarts() { return this.carts.flatMap(c => c.bags); }
  placeCarts(t: Train, hitch: P2) { this.carts.forEach((c, i) => { const p = t.pose(i), o = c.root.position; c.roll((p.x - o.x) * Math.cos(p.yaw) - (p.z - o.z) * Math.sin(p.yaw)); o.set(p.x, 0, p.z); c.root.rotation.y = p.yaw; c.steer = t.tongue(i, hitch) - p.yaw; }); }
  /** The bed of a cart, to put a bag in. */ cart(i: number) { return this.carts[i]; }
  get cartsOut() { return this.carts.length > 0; }
  /** Aim at a door: mark it, open it and stand the guide beside it. */
  aim(g: Gate | null, open: Gate[], reach: number) {
    this.gate = g; for (const o of [...this.marks.children]) { this.marks.remove(o); freed(o); } const put = (q: Gate, o: THREE.Object3D) => { o.position.set(q.pose.x, 0, q.pose.z); o.rotation.y = q.pose.yaw; this.marks.add(o); }; for (const q of open) put(q, openDoor(q)); this.line.visible = !!g; if (!g) return; put(g, doorMark(g));
    this.line.position.set(g.at.x, 0, g.at.z); this.line.rotation.y = g.pose.yaw + (g.side > 0 ? -Math.PI / 2 : Math.PI / 2); void reach;
  }
  bag(b: Bag, i: number) { const m = bagMesh(b, i); this.extra.add(m); return m; }
  drop(m: THREE.Object3D) { m.removeFromParent(); freed(m); }
  look() { this.shot = ''; }
  bearing(p: P2) { const o = this.view === 'pov' ? this.world.tug.body.pos : this.cam.at, az = this.view === 'pov' ? this.world.tug.body.yaw + Math.PI + this.glance : this.cam.az; return az + Math.PI - Math.atan2(-(p.z - o.z), p.x - o.x); }
  private want(): Shot {
    const t = this.world.tug, p = t.body.pos, yaw = t.body.yaw, tall = this.base.camera.aspect < 1, wide = tall ? 62 : 46, g = this.gate, L = t.spec.length + (this.kind === 'loader' ? 1.8 : 0), f = heading(yaw);
    if (this.spot === 'card' && g) { const o = toWorld({ x: g.x + this.side * 1, z: g.side * 4 }, g.pose); return { at: V(o.x, tall ? -1.6 : 1.2, o.z), az: g.pose.yaw - g.side * (Math.PI / 2 - this.side * 0.62), el: 0.24, dist: tall ? 27 : 21, fov: wide }; }
    if (this.spot === 'belt' && g) { /* On a shared ramp look from the tail side, so the wing is not in the way. */ const side = this.guest ? -1 : this.side, o = toWorld({ x: g.x, z: g.side * (Math.abs(toLocalZ(g)) + 4.6) }, g.pose); return { at: V(o.x, tall ? 0.5 : 1.0, o.z), az: g.pose.yaw - g.side * (Math.PI / 2 - side * 0.95), el: 0.42, dist: tall ? 14.5 : 10.5, fov: wide }; }
    if ((this.spot === 'serve' || this.view === 'door') && g) { // Along the side of the body, so the gap and the height are what they look like.
      const lift = this.kind === 'cater' && this.spot === 'drive' ? 0.4 : 0.1, o = toWorld({ x: g.x, z: g.side * (Math.abs(toLocalZ(g)) + 0.75) }, g.pose); return { at: V(o.x, g.sill - lift, o.z), az: g.pose.yaw + (this.side > 0 ? 0 : Math.PI) - g.side * this.side * 0.2, el: 0.11, dist: tall ? 6.4 : 4.6, fov: wide }; }
    if (this.view === 'top') {
      const u = this.free, e = this.base.renderer.domElement, W = e.clientWidth || 1, H = e.clientHeight || 1, xs = [p.x, p.x + f.x * L], zs = [p.z, p.z + f.z * L]; if (g) { xs.push(g.at.x + (g.pose.x - g.at.x) * 2.2); zs.push(g.at.z); } if (this.kind === 'tug') for (const c of this.carts) { xs.push(c.root.position.x); zs.push(c.root.position.z); }
      const x0 = Math.min(...xs) - 4, x1 = Math.max(...xs) + 4, z0 = Math.min(...zs) - 4, z1 = Math.max(...zs) + 4, high = Math.max((z1 - z0) * H / (u.y1 - u.y0), (x1 - x0) * H / (u.x1 - u.x0), 24); return { at: V((x0 + x1) / 2, 0, (z0 + z1) / 2), az: Math.PI * 1.5, el: 1.53, dist: 24 * 1.25 ** Math.ceil(Math.log(high / 24) / Math.log(1.25) - 0.05) / 2 / Math.tan(wide * Math.PI / 360), fov: wide };
    }
    const back = this.guest && this.kind !== 'tug' ? 0 : this.carts.length * 1.6; return { at: V(p.x + f.x * (L * 0.55 - back * 0.4), 1.1, p.z + f.z * (L * 0.55 - back * 0.4)), az: yaw + Math.PI, el: tall ? 0.5 : 0.42, dist: L * 1.5 + 6 + back * 1.6, fov: wide };
  }
  update(dt: number, time: number) {
    const b = this.base, t = this.world.tug, r = this.rig, drive = this.spot === 'drive'; if (!this.guest) { b.view = 'chase'; b.update(dt, time, null); } r.root.position.set(t.body.pos.x, t.body.pos.y, t.body.pos.z); r.root.quaternion.set(t.body.rot.x, t.body.rot.y, t.body.rot.z, t.body.rot.w); if (!this.guest) r.update(dt, t.forwardSpeed, t.steerAngle, t.brake > 0.05); r.root.updateMatrixWorld(); for (const q of this.idle) q.m.update(dt, 0, 0); this.guide.update(dt); this.hand.update(dt);
    const pov = drive && this.view === 'pov', cam = b.camera; if (!this.guest) { b.driver.pov = pov; b.driver.far = !pov; b.driver.root.visible = true; } this.line.visible = !!this.gate && drive; this.line.position.y = this.marks.position.y = this.tracks.mesh.position.y = b.lies;
    const s = this.want(), o = this.orbit; s.az += o.az; s.el = Math.max(0.05, Math.min(1.53, s.el + o.el)); s.dist *= o.zoom; if (this.spot === 'card') s.az += Math.sin(time * 0.1) * 0.12;
    const name = `${this.spot} ${drive ? this.view : ''} ${this.kind}`; let snap = false; if (name !== this.shot) { this.from = this.shot ? { ...this.cam, at: this.cam.at.clone() } : null; this.shot = name; this.age = 0; snap = !this.from; } this.age += dt; const c = this.cam, turn = (a: number, z: number) => Math.atan2(Math.sin(z - a), Math.cos(z - a));
    if (this.from && this.age < 0.8) { const u = this.age / 0.8, e = u * u * (3 - 2 * u), f = this.from; c.at.lerpVectors(f.at, s.at, e); c.az = f.az + turn(f.az, s.az) * e; c.el = f.el + (s.el - f.el) * e; c.dist = f.dist * (s.dist / f.dist) ** e; c.fov = f.fov + (s.fov - f.fov) * e; }
    else if (snap) Object.assign(c, s, { at: s.at.clone() }); else { const q = 1 - Math.exp(-dt * 5); c.at.lerp(s.at, 1 - Math.exp(-dt * 9)); c.az += turn(c.az, s.az) * (1 - Math.exp(-dt * 2.8)); c.el += (s.el - c.el) * q; c.dist += (s.dist - c.dist) * q; c.fov += (s.fov - c.fov) * q; }
    const h = heading(c.az), ce = Math.cos(c.el); cam.position.set(c.at.x + h.x * ce * c.dist, c.at.y + Math.sin(c.el) * c.dist, c.at.z + h.z * ce * c.dist); this.base.level(); cam.lookAt(c.at); let fov = c.fov;
    if (pov) { const behind = Math.abs(this.glance) > 2, e = r.root.localToWorld(behind ? V(-t.spec.length / 2 + 0.2, t.spec.height + 0.5, r.eye.z) : r.eye.clone()), yaw = t.body.yaw + (behind ? Math.PI : this.glance) + o.az, pitch = (behind ? -0.3 : -0.07) - o.el, f = heading(yaw), cp = Math.cos(pitch); cam.position.copy(e); cam.lookAt(e.x + f.x * cp, e.y + Math.sin(pitch), e.z + f.z * cp); fov = cam.aspect < 1 ? 78 : 56; }
    // The picture slides so that what matters sits in the open part of the screen.
    const e = b.renderer.domElement, W = e.clientWidth || 1, H = e.clientHeight || 1, u = this.free, tall = cam.aspect < 1, card = this.spot === 'card', sx = pov || card ? 0 : 0.5 - (u.x0 + u.x1) / 2 / W, sy = pov || card ? 0 : 0.5 - (u.y0 + u.y1) / 2 / H, m = snap ? 1 : 1 - Math.exp(-dt * 5), k = tall || this.view === 'top' ? 1 : 0.6; this.push.x += (sx * k - this.push.x) * m; this.push.y += (sy - this.push.y) * m; cam.fov = fov; cam.setViewOffset(W, H, this.push.x * W, this.push.y * H, W, H);
    b['field'].update(cam, time); const at = pov ? V(t.body.pos.x, 0, t.body.pos.z) : c.at; b.closeShadows(at, Math.max(9, Math.min(34, c.dist * 1.0)));
  }
  render() { this.base.render(); }
}
/** Distance of the sill from the middle of the aircraft. */
const toLocalZ = (g: Gate) => { const c = Math.cos(g.pose.yaw), s = Math.sin(g.pose.yaw); return (g.at.x - g.pose.x) * s + (g.at.z - g.pose.z) * c; };
export { BELT };
