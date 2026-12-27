import { behind } from '../render/gfx/depth.ts';
import * as THREE from 'three';
import { std } from '../render/aircraft-mesh.ts';
import { TowScene } from '../render/scene.ts';
import { convexHull, fuselageRings, heading, noseX, toWorld, type Obstacle, type Pose, type TowWorld } from '../engine/index.ts';
import { fillersOf, type Filler } from './fillers.ts';
import { YARDS, type Job } from './jobs.ts';
import { FillerMesh, LadderMesh, NozzleMesh, Rope, ClipMesh, SPOUT_TIP, fuelDepth } from './kit-mesh.ts';
import { apart, blocksOf, boxAt, type Block, type P2 } from '../truck/nav.ts';
import { KEEP_OFF, gradeOf, standing } from './plan.ts';
import { Chocks, PressureNozzle, PressurePanel } from './pressure-mesh.ts';
import { Tracks } from '../truck/tracks.ts';
import { TruckMesh } from './truck-mesh.ts';
import { JetTruck, type TruckLook } from './jet-truck.ts';
import { OTHER, TRUCKS, type Grade } from './trucks.ts';
import { Walker } from '../truck/walker.ts';
import { YardMesh, coneMesh } from './yard-mesh.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How far the airport's buildings are moved back, metres. */ const BACK = -62;
/** The ramp these jobs use, metres: the airport's own parked planes stay off it. */ const RAMP = { x0: -52, x1: 40, z0: -46, z1: 42 };
/** Camera placement: looking at `at` from `dist` metres away, `az` round and `el` up. */
export interface Shot { at: THREE.Vector3; az: number; el: number; dist: number; fov: number }
export type FuelView = 'pov' | 'chase' | 'top';
export type Spot = { kind: 'drive' } | { kind: 'card'; plane: string } | { kind: 'cap'; key: string; close: number } | { kind: 'work'; key: string } | { kind: 'foot' };
export interface Cap { f: Filler; root: THREE.Group; mesh: FillerMesh | PressurePanel; ladder: LadderMesh | null; /** Where the person stands, on the ground. */ stand: P2; face: number }

/** The tow game's ramp, lit and furnished as it is there, with fuel trucks on it. Everything new lives in its own group, so changes to the ramp come along by themselves. */
export class FuelScene {
  readonly base: TowScene; readonly trucks: Record<Grade, TruckLook>; readonly walker = new Walker(); readonly tracks = new Tracks(); private extra = new THREE.Group(); private set = new THREE.Group();
  view: FuelView = 'chase'; glance = 0; orbit = { az: 0, el: 0, zoom: 1 }; spot: Spot = { kind: 'drive' };
  caps: Cap[] = []; private capPlane = ''; private thin = new Rope(0.024, '#15171a'); private thick = new Rope(0.034, '#15171a'); /** The hose in use: a pressure hose is thicker. */ get hose() { return this.caps[0]?.f.pressure ? this.thick : this.thin; } readonly cable = new Rope(0.011, '#e2b714'); private guides = [new Rope(0.045, '#3ecf74', 60), new Rope(0.045, '#3ecf74', 60)];
  private nozzles: Record<Grade, NozzleMesh>; private coupling = new PressureNozzle(); readonly chocks = new Chocks(); readonly clip = new ClipMesh(); private bubble: THREE.Mesh; private cam: Shot = { at: V(0, 1, 0), az: 0, el: 0.5, dist: 20, fov: 62 }; private shot = ''; private age = 9; private from: Shot | null = null;
  private job!: Job; world!: TowWorld; grade: Grade = '100LL';
  /** Give it a canvas to run the fuel jobs, or a scene that is already running to put one truck into it. */ private guest = false;
  constructor(source: HTMLCanvasElement | TowScene, own?: Partial<Record<Grade, TruckLook>>) {
    this.guest = source instanceof TowScene;
    this.base = source instanceof TowScene ? source : new TowScene(source); this.trucks = (own ?? { '100LL': new TruckMesh(TRUCKS['100LL']), 'JET A': new JetTruck(TRUCKS['JET A']) }) as Record<Grade, TruckLook>; this.nozzles = { '100LL': new NozzleMesh('100LL'), 'JET A': new NozzleMesh('JET A') };
    this.base.scene.add(this.extra, this.set); for (const t of Object.values(this.trucks)) if (!t.root.parent) this.extra.add(t.root); this.extra.add(this.walker.root, this.thin.mesh, this.thick.mesh, this.chocks.root, this.cable.mesh, this.clip.root, this.tracks.mesh, ...this.guides.map(g => g.mesh));
    if (!this.guest) for (const y of Object.values(YARDS)) { const m = new YardMesh(y.fence.w); m.root.position.set(y.fence.x, 0, y.fence.z); m.root.rotation.y = y.fence.yaw; this.extra.add(m.root); }
    this.bubble = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.bubble.position.y = 0.025; this.bubble.renderOrder = 1; this.extra.add(this.bubble); this.tidy();
  }
  /** Put everything away: nobody on foot, nothing laid out. */
  /** Let go of the thin or the thick hose. */ thinHose() { this.thin.mesh.visible = this.thick.mesh.visible = false; }
  tidy() { this.walker.root.visible = this.thin.mesh.visible = this.thick.mesh.visible = this.cable.mesh.visible = this.clip.root.visible = false; this.coupling.root.removeFromParent(); for (const g of Object.values(this.nozzles)) { g.root.removeFromParent(); g.setStream(0, '100LL', 0, 0); } for (const t of Object.values(this.trucks)) { t.hoseOut = false; t.bondOut = false; } for (const c of this.caps) { c.mesh.open = 0; if (c.ladder) c.ladder.root.visible = false; } this.guide([]); }
  load(world: TowWorld, job: Job, grade: Grade, other: Pose) {
    this.world = world; this.job = job; this.grade = grade; const all = world.obstacles.splice(0); this.base.load(world, null, []); world.obstacles.push(...all); // These jobs need more open ramp than a tow, so the airport's buildings stand further back.
    this.base['stage'] = () => this.base['field'].place('ramp', BACK, false, this.base['flood'].position, [RAMP]); this.base['stage']();
    const g = this.base['tug'], t = this.trucks[grade]; for (const c of g.root.children) c.visible = c === g.driver.root; g.seat.copy(t.seat); g.driver.root.position.copy(t.seat);
    const o = this.trucks[OTHER[grade]]; o.root.position.set(other.x, 0, other.z); o.root.rotation.set(0, other.yaw, 0); o.update(0, 0, 0, 0, false, false);
    this.set.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh && m.userData.own) { m.geometry.dispose(); (m.material as THREE.MeshStandardMaterial).map?.dispose(); (m.material as THREE.Material).dispose(); } }); this.set.clear(); for (const c of job.cones ?? []) { const m = coneMesh(); m.position.set(c.x, 0, c.z); this.set.add(m); }
    for (const o of job.walls ?? []) this.shed(o); this.base['planes'].forEach((m, i) => { const q = job.planes[i]; this.tail(m.root, q.type, q.tail); });
    this.capPlane = ''; this.caps = []; this.zones(blocksOf(standing(job), [])); this.tidy(); this.shot = '';
  }
  /** For a scene that is already running: look after this world with these planes. Nothing of the scene itself changes. */
  attach(world: TowWorld, job: Job, grade: Grade) { this.world = world; this.job = job; this.grade = grade; this.capPlane = ''; this.zones(blocksOf(standing(job), [])); this.shot = ''; }
  /** Stop looking: people and guide lines go, and truck, chocks, wire and hose stay as they are. */
  detach() { this.walking = this.walker.root.visible = false; this.tracks.hide(); this.guide([]); this.showZones = false; this.base.camera.clearViewOffset(); this.push = { x: 0, y: 0 }; }
  /** A plain steel hangar with its doors shut. */
  private shed(o: Obstacle) {
    const add = (w: number, h: number, d: number, x: number, y: number, z: number, c: string, r = 0.8) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(c, r)); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; m.userData.own = true; this.set.add(m); }, long = o.w > o.d, L = Math.max(o.w, o.d), n = Math.round(L / 6);
    add(o.w, o.h, o.d, o.x, o.h / 2, o.z, '#b9b6aa'); add(o.w + 0.5, 0.5, o.d + 0.5, o.x, o.h, o.z, '#77807f', 0.6); for (let i = 0; i < n; i++) for (const k of [-1, 1]) { const t = (i + 0.5) / n * L - L / 2, w = L / n - 0.16; if (long) add(w, o.h * 0.78, 0.12, o.x + t, o.h * 0.39, o.z + k * (o.d / 2 + 0.05), i % 2 ? '#8b979b' : '#94a0a3'); else add(0.12, o.h * 0.78, w, o.x + k * (o.w / 2 + 0.05), o.h * 0.39, o.z + t, i % 2 ? '#8b979b' : '#94a0a3'); }
  }
  /** Registration on both sides of the fuselage, ahead of the tail. */
  private tail(root: THREE.Group, type: string, text: string) {
    const s = this.world.aircraft.find(a => a.spec.id === type)!.spec; if (s.taildragger) return; const c = document.createElement('canvas'); c.width = 512; c.height = 112; const g = c.getContext('2d')!; g.font = '700 92px "B612","Segoe UI",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1c2530'; g.fillText(text, 256, 60, 500);
    const rings = fuselageRings(s, 22), at = (x: number) => rings.reduce((a, q) => (Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a)), w = Math.min(2.1, s.length * 0.17), x0 = noseX(s) - s.length * 0.72, a = at(x0 + w / 2), b = at(x0 - w / 2), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    for (const k of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.22), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.position.set(x0, (a.y + b.y) / 2 + 0.02, k * (Math.max(a.rz, b.rz) + 0.025)); m.rotation.y = k > 0 ? 0 : Math.PI; root.add(m); }
  }
  /** The ground to stay off: 3 m round every part of an aircraft. */
  private zones(blocks: Block[]) {
    const all = blocks.flatMap(b => b.pts), x0 = Math.min(...all.map(p => p.x)) - 4, z0 = Math.min(...all.map(p => p.z)) - 4, w = Math.max(...all.map(p => p.x)) + 4 - x0, d = Math.max(...all.map(p => p.z)) + 4 - z0, k = Math.min(24, 2048 / Math.max(w, d)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(d * k); const g = c.getContext('2d')!;
    const fill = (r: number) => { for (const b of blocks) { const h = convexHull(b.pts.flatMap(p => Array.from({ length: 18 }, (_, i) => ({ x: p.x + Math.cos(i * Math.PI / 9) * r, z: p.z + Math.sin(i * Math.PI / 9) * r })))); g.beginPath(); for (const q of h) g.lineTo((q.x - x0) * k, (q.z - z0) * k); g.closePath(); g.fill(); } };
    // The whole shape at full strength, a light tint of it, then the line round the outside. Filling with a see-through colour would show every overlap.
    const ink = '#ffb21a', all1 = document.createElement('canvas'); all1.width = c.width; all1.height = c.height; g.fillStyle = ink; fill(KEEP_OFF); all1.getContext('2d')!.drawImage(c, 0, 0); g.globalCompositeOperation = 'destination-out'; fill(KEEP_OFF - 0.14); g.globalCompositeOperation = 'destination-over'; g.globalAlpha = 0.24; g.drawImage(all1, 0, 0);
    const m = this.bubble.material as THREE.MeshBasicMaterial, t = new THREE.CanvasTexture(c); m.map?.dispose(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; m.map = t; m.needsUpdate = true; this.bubble.scale.set(w, 1, d); this.bubble.position.set(x0 + w / 2, 0.025, z0 + d / 2);
  }
  /** Caps, ladders and tanks of the aircraft being fueled. */
  serve(id: string) {
    if (this.capPlane === id) return; this.clearSide(id); for (const c of this.caps) { c.mesh.dispose(); c.ladder?.root.removeFromParent(); } this.capPlane = id; this.reach = this.world.aircraft.find(a => a.id === id)!.spec.span * 0.42; const q = this.job.planes.find(p => p.id === id)!, host = this.base['planes'].find(m => m.a.id === id)!, s = host.a.spec;
    this.caps = fillersOf(s).map(f => {
      const root = new THREE.Group(); root.position.set(f.at.x, f.at.y, f.at.z); root.rotation.set(f.roll, f.yaw, f.pitch, 'YXZ'); const mesh = f.pressure ? new PressurePanel('#f4f3ee') : new FillerMesh({ placard: gradeOf(q), usable: f.cap, paint: '#f4f3ee' }); root.add(mesh.root); host.root.add(root);
      const stand = toWorld(f.stand, q.pose); let ladder: LadderMesh | null = null; const face = q.pose.yaw + f.yaw + Math.PI; if (f.high) { const y = Math.max(0.5, f.at.y - (f.reach ?? 1.12)), H = y + 0.62, r = 0.105 + H * 0.19, out = r + (0.075 - r) * y / (H - 0.03), k = heading(face), o = toWorld(f.at, q.pose), b = 0.64 - out + 0.06; ladder = new LadderMesh(H); ladder.root.position.set(o.x - k.x * b, 0, o.z - k.z * b); ladder.root.rotation.y = q.pose.yaw + f.yaw; ladder.root.visible = false; this.extra.add(ladder.root); } return { f, root, mesh, ladder, stand, face };
    });
  }
  /** Lines on the ground from the reel to each cap, green when the hose is long enough. */
  guide(lines: { path: P2[]; ok: boolean }[]) { this.guides.forEach((g, i) => { const l = lines[i]; g.mesh.visible = !!l; if (l) { g.set(l.path.map(p => V(p.x, 0.07, p.z))); (g.mesh.material as THREE.MeshStandardMaterial).color.set(l.ok ? '#3ecf74' : '#ef4a35'); (g.mesh.material as THREE.MeshStandardMaterial).emissive.set(l.ok ? '#1c8a45' : '#a3200f'); g.mesh.castShadow = false; } }); }
  set showZones(v: boolean) { this.bubble.visible = v; }
  /** How high snow lies there, metres. */ private floor(x: number, z: number) { return this.guest ? this.base.snow?.rise(x, z) ?? 0 : 0; }
  outletAt(end: 'reel' | 'bond') { const s = TRUCKS[this.grade][end]; return this.trucks[this.grade].root.localToWorld(V(s.x, s.y, s.z)); }
  /** Lay hose or cable from the truck along a path, ending at a point in the air. */
  lay(which: 'hose' | 'cable', path: P2[], end: THREE.Vector3) {
    const a = this.outletAt(which === 'hose' ? 'reel' : 'bond'), r = this[which]; r.mesh.visible = true; const y = which === 'hose' ? 0.03 : 0.015, pts = [a, V(a.x * 0.55 + path[0].x * 0.45, a.y * 0.4, a.z * 0.55 + path[0].z * 0.45)];
    for (let i = 0; i < path.length; i++) { const p = path[i]; if (i === path.length - 1) break; const q = path[i + 1], n = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.z - p.z) / 2.2)); for (let k = i ? 0 : 1; k < n; k++) { const t = k / n, side = which === 'hose' ? Math.sin((i + t) * 5 + k) * 0.08 : 0; pts.push(V(p.x + (q.x - p.x) * t + side, y, p.z + (q.z - p.z) * t + side)); } }
    const l = path[path.length - 1], d = pts[pts.length - 1]; if (Math.hypot(d.x - l.x, d.z - l.z) > 0.9) pts.push(V(l.x + (d.x - l.x) * 0.35 / Math.hypot(d.x - l.x, d.z - l.z), y, l.z + (d.z - l.z) * 0.35 / Math.hypot(d.x - l.x, d.z - l.z))); const e = pts[pts.length - 1]; if (end.y > 0.7) pts.push(V(e.x * 0.6 + end.x * 0.4, end.y * 0.3, e.z * 0.6 + end.z * 0.4), V(e.x * 0.28 + end.x * 0.72, end.y * 0.72, e.z * 0.28 + end.z * 0.72)); pts.push(end); if (this.guest) for (let i = 1; i < pts.length - 1; i++) if (pts[i].y < 0.05) pts[i].y += this.floor(pts[i].x, pts[i].z); r.set(pts);
  }
  /** Put the nozzle in a cap, or take it out. */
  private nozzle(c: Cap | null) { return (c ?? this.caps[0])?.f.pressure ? this.coupling : this.nozzles[this.grade]; }
  nozzleIn(c: Cap | null, blocked = false) { const n = this.nozzle(c); if (!c) { n.root.removeFromParent(); return n; } if (n instanceof PressureNozzle) { if (n.root.parent !== c.root) c.root.add(n.root); n.root.position.set(0.05, -0.03, 0.06); return n; } if (n.root.parent !== c.root) c.root.add(n.root); n['glove'].mesh.visible = this.spot.kind === 'cap'; const jet = this.grade === 'JET A'; if (blocked) n.root.position.set(0.01, 0.042, -0.008); else n.root.position.set(jet ? -0.004 : -0.001, 0, jet ? -0.008 : -0.01); return n; }
  hoseEnd(c: Cap) { const n = this.nozzle(c); return c.root.localToWorld(n.hoseEnd.clone().add(n.root.position)); }
  drop(level: number) { return fuelDepth(level) - SPOUT_TIP; }
  /** Set the chocks at the left rear wheel of the truck in use. */
  chock() { const t = this.world.tug, s = t.spec, k = this.chocks; k.fit(s.wheelR, 0.24); k.root.position.copy(this.trucks[this.grade].root.localToWorld(V((s.axle ?? 0) - s.wheelbase / 2, 0, -s.width / 2 + 0.13))); k.root.position.y = 0; k.root.rotation.y = t.body.yaw + Math.PI; k.root.visible = true; }
  /** Where the person's feet are at a cap: on the ground, or on the ladder. */
  workAt(c: Cap) { const p = c.root.getWorldPosition(V()), f = heading(c.face); return V(p.x - f.x * 0.64, c.f.high ? Math.max(0.5, c.f.at.y - (c.f.reach ?? 1.12)) : 0, p.z - f.z * 0.64); }
  look() { this.shot = ''; }
  /** Small pictures of the two trucks, for the slip. Taken on the ramp, so the light matches. */
  picture(g: Grade) {
    const r = this.base.renderer, w = 360, h = 200, t = this.trucks[g], size = r.getSize(new THREE.Vector2()), pr = r.getPixelRatio(), was = this.bubble.visible, planes = this.base['planes'], c = new THREE.PerspectiveCamera(26, w / h, 0.5, 4000), p = t.root.localToWorld(V(9.5, 3.3, -11)); this.bubble.visible = false; for (const m of planes) m.root.visible = false;
    c.position.copy(p); c.lookAt(t.root.localToWorld(V(0.1, 1.25, 0))); this.base.closeShadows(t.root.position, 9); this.base['field'].update(c, 0); r.setPixelRatio(1); r.setSize(w, h, false); r.render(this.base.scene, c); const o = document.createElement('canvas'); o.width = w; o.height = h; o.getContext('2d')!.drawImage(r.domElement, 0, 0); r.setPixelRatio(pr); r.setSize(size.x, size.y, false); this.bubble.visible = was; for (const m of planes) m.root.visible = true; return o.toDataURL('image/jpeg', 0.86);
  }
  private want(): Shot {
    const t = this.world.tug, p = t.body.pos, tall = this.base.camera.aspect < 1, L = t.spec.length, wide = tall ? 62 : 46, plane = (id: string) => this.job.planes.find(q => q.id === id)!, s = this.spot;
    if (s.kind === 'card') { const q = plane(s.plane), a = this.world.aircraft.find(o => o.id === s.plane)!.spec; return { at: V(q.pose.x, tall ? -a.span * 0.32 : 1, q.pose.z), az: q.pose.yaw + this.side, el: this.rise, dist: a.span * (tall ? 1.75 : 1.5), fov: wide }; }
    if (s.kind === 'cap') { const c = this.caps.find(q => q.f.key === s.key)!, k = s.close, low = c.f.pressure, a = low ? V(1.0, 0.42, -0.5).lerp(V(0.86, 0.34, -0.42), k) : V(0.36, 0.56, 0.03).lerp(V(0.29, 0.43, 0.05), k), b = low ? V(0.06, -0.06, 0.02) : V(-0.01, 0.01, 0.02).lerp(V(0.004, 0, -0.01), k), A = c.root.localToWorld(a), B = c.root.localToWorld(b), d = A.clone().sub(B); return { at: B, az: Math.atan2(-d.z, d.x), el: Math.asin(d.y / d.length()), dist: d.length(), fov: tall ? 50 - 16 * k : 42 - 12 * k }; }
    if (s.kind === 'work') { const c = this.caps.find(q => q.f.key === s.key)!, B = c.root.getWorldPosition(V()); B.y -= tall ? 0.35 : 0.1; return { at: B, az: c.face + Math.PI + (c.f.key === 'L' ? 0.75 : -0.75), el: 0.42, dist: tall ? 5.4 : 4.6, fov: tall ? 56 : 42 }; }
    if (s.kind === 'foot') { const host = this.job.planes.find(o => o.id === this.capPlane)!, spec = this.world.aircraft.find(o => o.id === this.capPlane)!.spec, gear = toWorld({ x: spec.taildragger ? 0 : spec.wheelbase, z: 0 }, host.pose), q = [...this.caps.map(c => ({ stand: c.stand })), { stand: gear }], f = heading(t.body.yaw), xs = [p.x - f.x * L / 2, p.x + f.x * L / 2, ...q.map(c => c.stand.x)], zs = [p.z - f.z * L / 2, p.z + f.z * L / 2, ...q.map(c => c.stand.z)], mx = (Math.min(...xs) + Math.max(...xs)) / 2, mz = (Math.min(...zs) + Math.max(...zs)) / 2, r = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) + 6; return { at: V(mx, 0.5, mz), az: this.job.planes.find(o => o.id === this.capPlane)!.pose.yaw + 0.25, el: 0.85, dist: r * (tall ? 1.55 : 1.15), fov: wide }; }
    if (this.view === 'top') { // Truck, aircraft and the ground ahead, all inside the part of the screen that no control covers. The scale moves in steps, so distances stay readable.
      const q = this.focus, e = this.base.renderer.domElement, W = e.clientWidth || 1, H = e.clientHeight || 1, u = this.free, f = heading(t.body.yaw), lead = q ? L : L + 9, m = this.reach, xs = [p.x - f.x * L * 0.6, p.x + f.x * lead, ...(q ? [q.x - m, q.x + m] : [])], zs = [p.z - f.z * L * 0.6, p.z + f.z * lead, ...(q ? [q.z - m, q.z + m] : [])], x0 = Math.min(...xs) - 3, x1 = Math.max(...xs) + 3, z0 = Math.min(...zs) - 3, z1 = Math.max(...zs) + 3, high = Math.max((z1 - z0) * H / (u.y1 - u.y0), (x1 - x0) * H / (u.x1 - u.x0), tall ? 34 : 26);
      return { at: V((x0 + x1) / 2, 0, (z0 + z1) / 2), az: Math.PI * 1.5, el: 1.53, dist: 26 * 1.28 ** Math.ceil(Math.log(high / 26) / Math.log(1.28) - 0.05) / 2 / Math.tan(wide * Math.PI / 360), fov: wide };
    }
    const q = this.focus, near = q ? Math.hypot(p.x - q.x, p.z - q.z) : 99, k = 0.24 * Math.max(0, Math.min(1, (21 - near) / 9)), f = heading(t.body.yaw), a = L * (tall ? 0.75 : 0.4); return { at: V(p.x + f.x * a, 1, p.z + f.z * a).lerp(V(q?.x ?? 0, 1, q?.z ?? 0), k), az: t.body.yaw + Math.PI, el: (tall ? 0.46 : 0.4) + k * 0.95, dist: L * (tall ? 2.3 : 1.9) + 3 + k * 9, fov: wide };
  }
  /** Which side to look at an aircraft from: the one with the least in the way. */ private side = 0.55; private rise = 0.24;
  private clearSide(id: string) {
    const q = this.job.planes.find(o => o.id === id)!, r = this.world.aircraft.find(o => o.id === id)!.spec.span * 1.75, bl = blocksOf(standing(this.job).filter(o => o.id !== id), this.job.walls ?? []).filter(b => b.hi > 1.2); let best = 0;
    // Low down first, and from above when everything low has something in the way. The camera drifts a little on the slip, so the ends of the drift have to be clear too.
    for (const el of [0.24, 0.5, 0.7]) { for (const s of [0.55, -0.55, 0.9, -0.9, 0.2, 2.4, -2.4, 2.75, -2.75, Math.PI]) { let d = 5; for (const o of [-0.35, 0, 0.35]) for (const u of [0.55, 0.75, 0.9, 1.05]) { const h = heading(q.pose.yaw + s + o), R = r * u * Math.cos(el), p = boxAt({ x: q.pose.x + h.x * R, z: q.pose.z + h.z * R, yaw: 0 }, 0.5, 0.5); for (const b of bl) if (b.hi + 1.5 > r * (u * Math.sin(el) - 0.18)) d = Math.min(d, apart(p, b.pts)); } if (d > best + 1) { best = d; this.side = s; this.rise = el; } } if (best > 2) return; }
  }
  /** Ground point the top view keeps in sight. */ focus: P2 | null = null; /** Half the size of that aircraft, metres. */ private reach = 5;
  bearing(p: P2) { const t = this.world.tug.body, az = this.spot.kind === 'drive' && this.view === 'pov' ? t.yaw + this.glance + Math.PI : this.cam.az; const o = this.spot.kind === 'drive' ? t.pos : this.cam.at; return az + Math.PI - Math.atan2(-(p.z - o.z), p.x - o.x); }
  update(dt: number, time: number) {
    const b = this.base, w = this.world, t = w.tug, k = this.trucks[this.grade], drive = this.spot.kind === 'drive'; if (!this.guest) { b.view = 'chase'; b.update(dt, time, null); } k.root.position.set(t.body.pos.x, t.body.pos.y, t.body.pos.z); k.root.quaternion.set(t.body.rot.x, t.body.rot.y, t.body.rot.z, t.body.rot.w); if (!this.guest) k.update(dt, time, t.forwardSpeed, t.steerAngle, t.brake > 0.05, true); k.root.updateMatrixWorld();
    const pov = drive && this.view === 'pov', behind = Math.abs(this.glance) > 2, cam = b.camera; k.inside = pov && !behind; if (!this.guest) { b.driver.pov = pov; b.driver.root.visible = (drive || this.spot.kind === 'card') && (k.inside || !k.hides?.(cam.position)); b['tug'].driver.root.position.copy(!k.inside && k.perch || k.seat); } for (const c of this.caps) { c.mesh.update(dt, time); c.mesh.root.children[0].visible = this.spot.kind === 'cap'; }
    const s = this.want(), o = this.orbit; if (drive || this.spot.kind === 'foot') { s.az += o.az; s.el = Math.max(0.06, Math.min(1.53, s.el + o.el)); s.dist *= o.zoom; } if (this.spot.kind === 'card') s.az += Math.sin(time * 0.09) * 0.35;
    let snap = false; const name = `${JSON.stringify({ ...this.spot, close: 0 })}${drive ? this.view : ''}`; if (name !== this.shot) { this.from = this.shot && this.spot.kind !== 'cap' && this.spot.kind !== 'work' ? { ...this.cam, at: this.cam.at.clone() } : null; this.shot = name; this.age = 0; snap = !this.from; } this.age += dt; const c = this.cam;
    if (this.from && this.age < 0.7) { const u = this.age / 0.7, e = u * u * (3 - 2 * u), f = this.from; c.at.lerpVectors(f.at, s.at, e); c.az = f.az + Math.atan2(Math.sin(s.az - f.az), Math.cos(s.az - f.az)) * e; c.el = f.el + (s.el - f.el) * e; c.dist = f.dist * (s.dist / f.dist) ** e; c.fov = f.fov + (s.fov - f.fov) * e; }
    else if (snap) Object.assign(c, s, { at: s.at.clone() });
    else { const q = 1 - Math.exp(-dt * 5); c.at.lerp(s.at, 1 - Math.exp(-dt * 9)); c.az += Math.atan2(Math.sin(s.az - c.az), Math.cos(s.az - c.az)) * (1 - Math.exp(-dt * 2.6)); c.el += (s.el - c.el) * q; c.dist += (s.dist - c.dist) * q; c.fov += (s.fov - c.fov) * q; }
    const h = heading(c.az), ce = Math.cos(c.el); cam.position.set(c.at.x + h.x * ce * c.dist, c.at.y + Math.sin(c.el) * c.dist, c.at.z + h.z * ce * c.dist); this.base.level(); cam.lookAt(c.at); let fov = c.fov;
    if (pov) { // From the seat, or from the camera over the pump deck when looking behind.
      const e = k.root.localToWorld(behind ? V(-t.spec.length / 2 + 0.1, t.spec.height + 0.15, 0) : k.seat.clone().add(V(0.12, 0.74, 0))), yaw = t.body.yaw + (behind ? Math.PI : this.glance + o.az), pitch = behind ? -0.4 : -0.1 - o.el, f = heading(yaw), cp = Math.cos(pitch); cam.position.copy(e); cam.lookAt(e.x + f.x * cp, e.y + Math.sin(pitch), e.z + f.z * cp); fov = cam.aspect < 1 ? 78 : 56;
    } k.root.visible = true; const e2 = b.renderer.domElement, W = e2.clientWidth || 1, H = e2.clientHeight || 1, u = this.free, tall = cam.aspect < 1, top = this.view === 'top', sx = drive && !pov ? (0.5 - (u.x0 + u.x1) / 2 / W) * (top || !tall ? 1 : 0.7) : 0, sy = !drive || pov ? 0 : top ? 0.5 - (u.y0 + u.y1) / 2 / H : tall ? 0.08 : 0, ps = this.push, m = snap ? 1 : 1 - Math.exp(-dt * 5);
    // Look past the controls: the picture slides so that what matters sits in the open part of the screen.
    ps.x += (sx - ps.x) * m; ps.y += (sy - ps.y) * m; cam.fov = fov; cam.setViewOffset(e2.width, e2.height, ps.x * e2.width, ps.y * e2.height, e2.width, e2.height);
    this.base['field'].update(cam, time); const near = this.spot.kind === 'cap', sun = b['sun']; sun.shadow.normalBias = near ? 0.002 : 0.04; const at = pov ? V(t.body.pos.x, 0, t.body.pos.z) : c.at; b.closeShadows(at, near ? 1.4 : Math.max(9, Math.min(46, c.dist * 0.95))); this.walker.root.visible = this.walking && !near;
    if (this.guest) { // On snow, the person stands on it and the lines lie on top of it.
      const f = heading(t.body.yaw), p = t.body.pos, over = Math.max(...[-5, 0, 5].map(d => this.floor(p.x + f.x * d, p.z + f.z * d))); this.tracks.mesh.position.y = over; for (const g of this.guides) g.mesh.position.y = over; this.bubble.position.y = 0.06 + over; const w = this.walker.root.position; if (this.spot.kind === 'foot') w.y = this.floor(w.x, w.z); }
  }
  private push = { x: 0, y: 0 }; walking = false; /** Open part of the screen, in pixels. */ free = { x0: 8, y0: 170, x1: 278, y1: 585 };
  /** Point on the ramp to pixels, or null when it is behind the camera. */
  project(p: THREE.Vector3) { const q = p.clone().project(this.base.camera), e = this.base.renderer.domElement; return behind(q.z, this.base.camera) ? null : { x: (q.x + 1) / 2 * e.clientWidth, y: (1 - q.y) / 2 * e.clientHeight }; }
  render() { this.base.render(); }
}
