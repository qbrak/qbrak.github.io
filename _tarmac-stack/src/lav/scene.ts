import { behind } from '../render/gfx/depth.ts';
import * as THREE from 'three';
import { TowScene } from '../render/scene.ts';
import { fuselageRings, heading, noseX, toWorld, type Pose, type TowWorld } from '../engine/index.ts';
import { Drops, Puddle, tint } from './blue.ts';
import type { CartMesh } from './cart-mesh.ts';
import type { Order } from './jobs.ts';
import type { Block, P2 } from '../truck/nav.ts';
import { DRAIN, PANEL, PanelMesh } from './panel-mesh.ts';
import { HOSE, type Plumbing } from './plumbing.ts';
import { Rope } from './rope.ts';
import { OUTLET, REACH, type Trailer } from './trailer.ts';
import { Walker } from '../truck/walker.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Camera: looking at `at` from `dist` metres away, `az` round and `el` up. */
interface Shot { at: THREE.Vector3; az: number; el: number; dist: number; fov: number }
export type LavView = 'pov' | 'chase' | 'top';
export type Spot = 'card' | 'drive' | 'plane' | 'cart' | 'walk' | 'done';
/** The tug that pulls the cart, as far as cameras need it. */
export interface Puller { root: THREE.Object3D; seat: THREE.Vector3; driver: { root: THREE.Object3D; pov: boolean } }

/** A lav cart, its hoses and its mess, put into a running scene. Everything new lives in its own group, and the ramp itself is not changed. */
export class LavScene {
  readonly walker = new Walker(true); readonly drops = new Drops(); readonly puddle = new Puddle(); panel!: PanelMesh;
  view: LavView = 'chase'; glance = 0; orbit = { az: 0, el: 0, zoom: 1 }; spot: Spot = 'card'; /** Open part of the screen, in pixels. */ free = { x0: 8, y0: 150, x1: 278, y1: 560 };
  world!: TowWorld; pull!: Puller; private index = 0; private extra = new THREE.Group(); private own = new THREE.Group(); private hose = new Rope(0.05, '#23262a', 56); private line = new Rope(0.013, '#1f63c4', 44); private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private disc: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private dot: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private shape: THREE.LineSegments; private arrows: THREE.InstancedMesh;
  private cam: Shot = { at: V(0, 1, 0), az: 0, el: 0.4, dist: 14, fov: 60 }; private from: Shot | null = null; private shot = ''; private age = 9; private push = { x: 0, y: 0 }; private colour = new THREE.Color(); private jolt = 0; /** How much of what hangs over the cart is cut away, 0 to 1. */ private cut = 0;
  /** Middle of the panel, the way it faces, and the ground below it. */ readonly at = V(); readonly out = V(); foot: P2 = { x: 0, z: 0 };
  constructor(readonly base: TowScene, readonly cart: CartMesh) {
    base.scene.add(this.extra, this.own); const flat = (g: THREE.BufferGeometry, color: string, opacity: number, y: number) => { g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.position.y = y; return m; };
    this.disc = flat(new THREE.CircleGeometry(REACH - 0.07, 64), '#2f79c4', 0.22, 0.03); this.ring = flat(new THREE.RingGeometry(REACH - 0.07, REACH + 0.07, 80), '#ffffff', 0.95, 0.034); this.dot = flat(new THREE.RingGeometry(0.13, 0.25, 28), '#ffffff', 1, 0.044);
    this.shape = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false })); this.shape.position.y = 0.05; this.shape.frustumCulled = false;
    const wing = new THREE.Shape([[0.42, 0], [-0.1, 0.52], [-0.38, 0.52], [0.14, 0], [-0.38, -0.52], [-0.1, -0.52]].map(([x, y]) => new THREE.Vector2(x, y))); this.arrows = new THREE.InstancedMesh(new THREE.ShapeGeometry(wing).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f7c61e', transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 40); this.arrows.frustumCulled = false;
    if (!cart.root.parent) this.extra.add(cart.root); this.extra.add(cart.bucket, this.walker.root, this.drops.mesh, this.puddle.mesh, this.hose.mesh, this.line.mesh, this.disc, this.ring, this.dot, this.shape, this.arrows); this.hide();
  }
  /** People, guide lines and drops go. The cart, the hoses, the panel and the puddle stay as they are. */
  hide() { this.walker.root.visible = this.shape.visible = this.arrows.visible = false; this.marks(false, false, { x: 0, z: 0, yaw: 0 }); this.drops.clear(); this.drops.update(0); }
  /** Give the camera back as it was. */
  release() { this.hide(); const c = this.base.camera; c.clearViewOffset(); c.near = 0.1; c.updateProjectionMatrix(); this.push = { x: 0, y: 0 }; this.cut = 0; this.shot = ''; }
  attach(world: TowWorld, id: string, order: Order, pull: Puller) {
    this.world = world; this.pull = pull; const i = this.index = world.aircraft.findIndex(a => a.id === id), b = this.base;
    this.own.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.MeshStandardMaterial).map?.dispose(); (m.material as THREE.Material).dispose(); } }); this.own.clear();
    // The hull is no plain tube, so the panel goes where a line from below and to the left meets it.
    const plane = world.aircraft[i], s = plane.spec, x = noseX(s) - s.length * order.panel.along, rings = fuselageRings(s, 22), near = rings.reduce((a, q) => (Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a)), root = b['planes'][i].root, d = order.panel.down * Math.PI / 180, away = V(0, -Math.sin(d), -Math.cos(d)); root.updateMatrixWorld(true);
    const mid = V(x, near.y, 0), start = mid.clone().addScaledVector(away, 5), toW = (p: THREE.Vector3) => { const q = toWorld(p, plane.pose); return V(q.x, p.y, q.z); }, A = toW(start), M = toW(mid), /* Lamps on the aircraft are sprites, which a ray only passes when it knows the camera. */ cast = (from: THREE.Vector3) => { const r = new THREE.Raycaster(from, M.clone().sub(A).normalize(), 0, 5); r.camera = b.camera; return r.intersectObject(root, true).filter(h => (h.object as THREE.Mesh).isMesh); }, hit = cast(A)[0]; this.at.copy(hit?.point ?? M.clone().addScaledVector(A.clone().sub(M).normalize(), near.rz)); this.out.copy(A).sub(M).normalize(); if (hit?.face) { const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); if (n.dot(this.out) < 0) n.negate(); this.out.lerp(n, n.dot(this.out) > 0.6 ? 1 : 0).normalize(); }
    this.panel = new PanelMesh(order.placard); const p = this.panel.root; p.position.copy(this.at).addScaledVector(this.out, 0.012); p.lookAt(this.at.clone().add(this.out));
    // Lined up with the hull, which climbs toward the tail.
    const step = toW(V(x + 0.3, near.y, 0)).sub(M), next = cast(A.clone().add(step))[0]; if (next) { const X = V(1).applyQuaternion(p.quaternion), t = next.point.clone().sub(this.at); t.addScaledVector(this.out, -t.dot(this.out)).normalize(); if (t.dot(X) < 0) t.negate(); if (t.dot(X) > 0.9) p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, this.out.clone().cross(t), this.out)); } this.own.add(p); const g = this.out, l = Math.hypot(g.x, g.z); this.foot = { x: this.at.x + g.x / l * 0.35, z: this.at.z + g.z / l * 0.35 };
    for (const m of [this.ring, this.disc]) { m.position.x = this.foot.x; m.position.z = this.foot.z; } this.puddle.mesh.position.set(this.foot.x + g.x * 0.3, 0.022, this.foot.z + g.z * 0.3); this.drops.clear(); this.puddle.update(9, 0); this.shot = ''; this.orbit = { az: 0, el: 0, zoom: 1 };
  }
  /** Where the outlet of the cart is on the ground, for a cart standing at `p`. */
  static outlet(p: Pose) { return toWorld(OUTLET, p); }
  look() { this.shot = ''; }
  shake(k = 1) { this.jolt = Math.max(this.jolt, k); }
  /** Where he stands at the panel and beside the cart, and which way he faces there. */
  stand(where: 'plane' | 'cart', cart: Pose): Pose {
    if (where === 'plane') { const l = Math.hypot(this.out.x, this.out.z), ux = this.out.x / l, uz = this.out.z / l; return { x: this.at.x + ux * 0.62, z: this.at.z + uz * 0.62, yaw: Math.atan2(uz, -ux) }; }
    const s = this.sideOf(cart), p = toWorld({ x: -0.1, z: s * 1.0 }, cart), c = heading(cart.yaw - s * Math.PI / 2); return { ...p, yaw: Math.atan2(c.z, -c.x) };
  }
  /** The side of the cart that is turned away from the airplane: -1 its left, 1 its right. */
  private sideOf(cart: Pose) { const l = toWorld({ x: 0, z: -1 }, cart), r = toWorld({ x: 0, z: 1 }, cart), d = (p: P2) => Math.hypot(p.x - this.at.x, p.z - this.at.z); return d(l) > d(r) ? -1 : 1; }

  private want(cart: Pose): Shot {
    const t = this.world.tug.body, tall = this.base.camera.aspect < 1, wide = tall ? 62 : 46, away = Math.atan2(-this.out.z, this.out.x), s = this.world.aircraft[this.index].spec;
    if (this.spot === 'card') return { at: V(this.at.x + 1.5, tall ? -s.length * 0.1 : 1.2, this.at.z + 1), az: away + 0.62, el: 0.1, dist: Math.min(17, s.length * 0.62) * (tall ? 1.15 : 1), fov: wide };
    if (this.spot === 'plane') return { at: this.panel.world({ x: 0, y: -0.02, z: 0.05 }), az: away - 0.12, el: Math.min(0.12, (this.at.y - 0.4) * 0.05) - Math.min(0.32, Math.max(0, this.at.y - 1) * 0.28), dist: tall ? 1.62 : 1.4, fov: tall ? 58 : 44 };
    if (this.spot === 'cart') { const k = this.sideOf(cart), at = toWorld({ x: -0.3, z: 0 }, cart); return { at: V(at.x, 0.78, at.z), az: cart.yaw - k * (Math.PI / 2 + 0.5), el: 0.6, dist: tall ? 4.5 : 3.5, fov: tall ? 56 : 44 }; }
    if (this.spot === 'walk') { const mx = (cart.x + this.at.x) / 2, mz = (cart.z + this.at.z) / 2; return { at: V(mx, 1, mz), az: Math.atan2(-(cart.z - this.at.z), cart.x - this.at.x) + 0.5, el: 0.3, dist: tall ? 7.2 : 6.4, fov: tall ? 60 : 46 }; }
    if (this.spot === 'done') { const w = this.walker.root.position, y = this.walker.root.rotation.y; return { at: V(w.x, tall ? 0.72 : 1.1, w.z), az: y + 0.35, el: 0.1, dist: tall ? 3.3 : 3.4, fov: tall ? 50 : 40 }; }
    const f = heading(t.yaw), mx = t.pos.x * 0.55 + cart.x * 0.45, mz = t.pos.z * 0.55 + cart.z * 0.45, far = Math.hypot(cart.x - this.foot.x, cart.z - this.foot.z);
    if (this.view === 'top') { const e = this.base.renderer.domElement, W = e.clientWidth || 1, H = e.clientHeight || 1, u = this.free, xs = [t.pos.x + f.x * 6, cart.x, this.foot.x], zs = [t.pos.z + f.z * 6, cart.z, this.foot.z], x0 = Math.min(...xs) - 3.5, x1 = Math.max(...xs) + 3.5, z0 = Math.min(...zs) - 3.5, z1 = Math.max(...zs) + 3.5, high = Math.max((x1 - x0) * H / (u.x1 - u.x0), (z1 - z0) * H / (u.y1 - u.y0), 13); return { at: V((x0 + x1) / 2, 0, (z0 + z1) / 2), az: Math.PI * 1.5, el: 1.53, dist: 13 * 1.22 ** Math.ceil(Math.log(high / 13) / Math.log(1.22) - 0.05) / 2 / Math.tan(wide * Math.PI / 360), fov: wide }; }
    const k = Math.max(0, Math.min(1, (9 - far) / 5)); return { at: V(mx + f.x * 1.2, 0.8, mz + f.z * 1.2), az: t.yaw + Math.PI, el: 0.42 + k * 0.42, dist: (tall ? 10.5 : 8.5) + k * 1.5, fov: wide };
  }
  update(dt: number, time: number, cart: Trailer, plumb: Plumbing, waste: number, blue: number) {
    const b = this.base, t = this.world.tug, drive = this.spot === 'drive', pov = drive && this.view === 'pov', cam = b.camera; this.pull.driver.pov = pov; this.pull.driver.root.visible = drive || this.spot === 'card';
    this.cart.valve = plumb.valve ? 1 : 0; this.cart.hoseOut = plumb.hose; this.cart.update(cart, waste, blue, dt); tint(plumb.dirt, this.colour); this.panel.update(dt, { panel: plumb.panel, cap: plumb.cap, handle: plumb.handle, plug: plumb.plug, hose: plumb.hose, twist: plumb.twist, fill: plumb.fill, flow: plumb.flow, dirt: plumb.dirt, full: plumb.h / HOSE * 1.6, ice: plumb.ice > 0 && (plumb.lav.ice ?? 0) > 0 }, this.colour);
    this.lay(plumb); this.fall(dt, plumb); this.puddle.update(dt, plumb.puddle);
    const s = this.want(cart.pose), o = this.orbit; if (drive || this.spot === 'done') { s.az += o.az; s.el = Math.max(0.06, Math.min(1.53, s.el + o.el)); s.dist *= o.zoom; } else if (this.spot === 'plane' || this.spot === 'cart') { s.az += Math.max(-0.7, Math.min(0.7, o.az)); s.el += Math.max(-0.35, Math.min(0.5, o.el)); s.dist *= Math.max(0.7, Math.min(1.5, o.zoom)); } if (this.spot === 'card') s.az += Math.sin(time * 0.12) * 0.18;
    const c = this.cam, name = `${this.spot}${drive ? this.view : ''}`; let snap = false; if (name !== this.shot) { this.from = this.shot ? { ...c, at: c.at.clone() } : null; this.shot = name; this.age = 0; snap = !this.from; } this.age += dt;
    if (this.from && this.age < 0.75) { const u = this.age / 0.75, e = u * u * (3 - 2 * u), f = this.from; c.at.lerpVectors(f.at, s.at, e); c.az = f.az + Math.atan2(Math.sin(s.az - f.az), Math.cos(s.az - f.az)) * e; c.el = f.el + (s.el - f.el) * e; c.dist = f.dist * (s.dist / f.dist) ** e; c.fov = f.fov + (s.fov - f.fov) * e; }
    else if (snap) Object.assign(c, s, { at: s.at.clone() });
    else { const q = 1 - Math.exp(-dt * 6); c.at.lerp(s.at, 1 - Math.exp(-dt * 10)); c.az += Math.atan2(Math.sin(s.az - c.az), Math.cos(s.az - c.az)) * (1 - Math.exp(-dt * (drive ? 2.6 : 8))); c.el += (s.el - c.el) * q; c.dist += (s.dist - c.dist) * q; c.fov += (s.fov - c.fov) * q; }
    const h = heading(c.az), ce = Math.cos(c.el); cam.position.set(c.at.x + h.x * ce * c.dist, Math.max(0.14, c.at.y + Math.sin(c.el) * c.dist), c.at.z + h.z * ce * c.dist); this.base.level(); cam.lookAt(c.at); let fov = c.fov;
    if (pov) { const e = this.pull.root.localToWorld(this.pull.seat.clone().add(V(0.1, 0.78, 0))), yaw = t.body.yaw + this.glance + o.az, pitch = (Math.abs(this.glance) > 2 ? -0.3 : -0.16) - o.el, f = heading(yaw), cp = Math.cos(pitch); cam.position.copy(e); cam.lookAt(e.x + f.x * cp, e.y + Math.sin(pitch), e.z + f.z * cp); fov = cam.aspect < 1 ? 78 : 56; }
    { const y = b.lies; this.disc.position.y = 0.03 + y; this.ring.position.y = 0.034 + y; this.dot.position.y = 0.044 + y; this.shape.position.y = 0.05 + y; this.arrows.position.y = y; }
    if (this.jolt > 0.01) { this.jolt *= Math.exp(-dt * 5); const j = this.jolt * 0.03 * Math.min(1, c.dist / 3); cam.position.x += Math.sin(time * 71) * j; cam.position.y += Math.sin(time * 83) * j; }
    // Look past the controls: the picture slides so that what matters sits in the open part of the screen.
    const e = b.renderer.domElement, W = e.clientWidth || 1, H = e.clientHeight || 1, u = this.free, all = this.spot === 'card' || this.spot === 'done', sx = all ? (W > H ? 0.24 : 0) : pov ? 0 : 0.5 - (u.x0 + u.x1) / 2 / W, sy = all ? 0 : pov ? 0 : 0.5 - (u.y0 + u.y1) / 2 / H, m = snap ? 1 : 1 - Math.exp(-dt * 6); this.push.x += (sx - this.push.x) * m; this.push.y += (sy - this.push.y) * m; cam.fov = fov; cam.setViewOffset(W, H, this.push.x * W, this.push.y * H, W, H);
    const close = this.spot === 'plane'; b['field'].update(cam, time); b['sun'].shadow.normalBias = close ? 0.01 : 0.04; b.closeShadows(c.at, close ? 4 : Math.max(9, Math.min(46, c.dist * 1.1))); const far = Math.hypot(cart.pose.x - this.foot.x, cart.pose.z - this.foot.z), over = drive && !pov ? Math.max(0, Math.min(1, (13 - far) / 4)) : 0; this.cut += (over - this.cut) * (snap ? 1 : 1 - Math.exp(-dt * 5)); this.shape.visible = this.cut > 0.3 && this.view === 'top';
    // Wing and tail would hang between the camera and the cart, so near the airplane everything high up is cut away.
    const roof = this.view === 'top' ? cam.position.y - 2.1 : cam.position.y * 0.62; cam.near = close ? 0.05 : this.cut > 0.02 && drive && !pov ? Math.max(0.1, roof * this.cut) : 0.1; cam.updateProjectionMatrix(); this.walker.root.visible = this.spot === 'walk' || this.spot === 'done' || this.spot === 'card' && this.walking;
  }
  walking = false;
  marks(on: boolean, ok: boolean, cart: Pose) { this.ring.visible = this.disc.visible = this.dot.visible = on; if (!on) return; const p = LavScene.outlet(cart); this.dot.position.set(p.x, 0.044, p.z); for (const m of [this.ring, this.dot]) m.material.color.set(ok ? '#7dff9a' : '#ffffff'); this.disc.material.color.set(ok ? '#36c26a' : '#2f79c4'); }
  /** Outline of whatever stands about, drawn on the ground for the view from the top. */
  outline(blocks: Block[]) { const p: number[] = []; for (const b of blocks) b.pts.forEach((a, i) => { const c = b.pts[(i + 1) % b.pts.length]; p.push(a.x, 0, a.z, c.x, 0, c.z); }); this.shape.geometry.dispose(); this.shape.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); }
  /** Arrows on the ground along a way to drive, or none. */
  route(way: P2[] | null) {
    this.arrows.visible = !!way; if (!way) return; const c = new THREE.CatmullRomCurve3(way.map(p => V(p.x, 0.036, p.z)), false, 'centripetal'), n = Math.min(40, Math.floor(c.getLength() / 1.5)), m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V(1, 1, 1); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, t = c.getTangentAt(u); this.arrows.setMatrixAt(i, m.compose(c.getPointAt(u), q.setFromAxisAngle(V(0, 1, 0), Math.atan2(-t.z, t.x)), one)); } this.arrows.count = n; this.arrows.instanceMatrix.needsUpdate = true;
  }
  /** Both hoses hang from the panel to the ground and run along it to the cart. */
  private lay(p: Plumbing) {
    this.hose.mesh.visible = p.hose; this.line.mesh.visible = p.fill; if (!p.hose && !p.fill) return; const g = this.out, l = Math.hypot(g.x, g.z), ux = g.x / l, uz = g.z / l;
    const run = (r: Rope, a: THREE.Vector3, c: THREE.Vector3, y: number, side: number) => { const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz) || 1, nx = -dz / d * side, nz = dx / d * side, slack = Math.max(0.05, (REACH - d) * 0.35); r.set([a, a.clone().addScaledVector(g, 0.13), V(a.x + ux * 0.3, a.y * 0.62, a.z + uz * 0.3), V(a.x + ux * 0.36, Math.max(y, a.y * 0.16), a.z + uz * 0.36), V(a.x + dx * 0.4 + nx * slack + ux * 0.2, y, a.z + dz * 0.4 + nz * slack + uz * 0.2), V(a.x + dx * 0.72 + nx * slack * 0.7, y, a.z + dz * 0.72 + nz * slack * 0.7), V(c.x - dx / d * 0.18, Math.max(y, c.y * 0.5), c.z - dz / d * 0.18), c]); };
    if (p.hose) run(this.hose, this.panel.hoseEnd, this.cart.at(OUTLET), 0.055, 1); if (p.fill) run(this.line, this.panel.fillEnd, this.cart.at({ x: 0.1, y: 0.75, z: 0 }), 0.018, -1.6);
  }
  private down = V(0, -1, 0);
  private fall(dt: number, p: Plumbing) {
    this.drops.mat.color.copy(this.colour); this.drops.floor = p.bucket === null ? 0.02 : Math.max(0.02, this.at.y - PANEL.h / 2 - 0.34); const a = this.panel.world({ x: DRAIN.x, y: DRAIN.y - (p.cap === 'cracked' ? 0.05 : 0), z: DRAIN.z + 0.02 }); if (p.spray > 0.01) { const big = p.cap === 'off' && !p.hose; this.drops.pour(dt, big ? 190 : Math.min(60, 8 + p.spray * 60), a, big ? this.out : this.down, big ? 2.5 : 0.4, big ? 0.55 : 0.2, big ? 0.75 : 0.7); }
    const k = this.cart.bucket; k.visible = p.bucket !== null; if (k.visible) k.position.set(a.x + this.out.x * 0.06, Math.max(0, this.at.y - PANEL.h / 2 - 0.42), a.z + this.out.z * 0.06); this.drops.update(dt);
  }
  /** Everything at once, for a coupling that lets go. */
  burst(n = 70) { const a = this.panel.world(DRAIN); for (let i = 0; i < n; i++) this.drops.throw(a, this.out, 2.6, 1.3, 1.6); this.shake(1); }
  /** Point on the ramp to pixels, or null when it is behind the camera. */
  project(p: THREE.Vector3) { const q = p.clone().project(this.base.camera), e = this.base.renderer.domElement; return behind(q.z, this.base.camera) ? null : { x: (q.x + 1) / 2 * e.clientWidth, y: (1 - q.y) / 2 * e.clientHeight }; }
  bearing(p: P2) { const t = this.world.tug.body, az = this.view === 'pov' ? t.yaw + this.glance + Math.PI : this.cam.az; return az + Math.PI - Math.atan2(-(p.z - t.pos.z), p.x - t.pos.x); }
}
