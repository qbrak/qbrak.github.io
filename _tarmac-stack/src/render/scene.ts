import type { Mood } from './driver.ts';
import { lean } from './lean.ts';
import { TugMesh, hitchPin, tailpipe } from './tug-mesh.ts';
import type { DashReading } from './dash.ts';
import { Smoke } from './smoke.ts';
import * as THREE from 'three';
import { clamp, heading, patches, patchesAt, planHull, rad, toWorld, type Aircraft, type AircraftSpec, type Pose, type Towbar, type TowWorld, type Tug, type Zone } from '../engine/index.ts';
import { AircraftMesh, cyl, dark, metal, rubber, std, wheel } from './aircraft-mesh.ts';
import { Airfield, SUN, type Look, type Site } from './billings.ts';
import { Soup } from './soup.ts';
import { Hangar, hangarWall } from './hangar.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
class BarMesh {
  root = new THREE.Group(); /** The bar itself, sloping from nose gear to hitch. */ private arm = new THREE.Group(); /** The two rings and the pin, always level and exactly where the physics has them. */ private joint = new THREE.Group(); private glow = std('#d6dadd', 0.35, 0.6); private pin: THREE.Group; private rings: THREE.Mesh[] = []; private t = 9; private was = false; private missed = false;
  constructor(readonly b: Towbar) {
    const s = b.spec, sp = b.aircraft.spec, L = s.length, r = 0.025 + s.length * 0.008, paint = std('#d9412f', 0.5), R = s.eyeBore / 2;
    this.root.add(this.arm, this.joint); this.joint.position.x = L;
    // Drawn hole and pin sizes are the ones that decide whether the pin goes in.
    for (const y of [-0.034, 0.034]) { const eye = new THREE.Mesh(new THREE.TorusGeometry(R + 0.012, 0.012, 12, 48), this.glow); eye.rotation.x = Math.PI / 2; eye.position.y = y; this.rings.push(eye); this.joint.add(eye); }
    // The pin the crew drops through the upper ring, the tug's ring and the lower ring.
    this.pin = hitchPin(b.tug.spec.pintle / 2); this.pin.visible = false; this.joint.add(this.pin);
    if (b.aircraft.triangle) { const z = sp.track / 2 - 0.25, apex = V(L - 0.1, 0, 0); this.arm.add(cyl(r, V(L - 0.2, 0, 0), V(L - R - 0.02, 0, 0), paint)); for (const k of [-1, 1]) { this.arm.add(cyl(r, V(0, 0, k * z), apex, paint)); this.arm.add(cyl(r * 1.5, V(0, -0.07, k * z), V(0, 0.09, k * z), metal)); const w = wheel(0.16, 0.08); w.position.set(L * 0.42, -0.2, k * z * 0.58); this.arm.add(w); } this.arm.add(cyl(r * 0.8, V(L * 0.42, 0, -z * 0.58), V(L * 0.42, 0, z * 0.58), paint)); }
    else { this.arm.add(cyl(r, V(0.25, 0, 0), V(L - R - 0.02, 0, 0), paint)); const w = Math.max(0.09, sp.gear.noseR * 0.45); for (const k of [-1, 1]) { this.arm.add(cyl(r * 0.7, V(0.27, 0, 0), V(0.0, 0, k * w * 1.4), metal)); if (L > 3) { const q = wheel(0.15, 0.08); q.position.set(L * 0.45, -0.2, k * 0.26); this.arm.add(q); } } this.arm.add(cyl(r * 1.3, V(L * 0.78, 0, 0), V(L * 0.86, 0, 0), std('#f4f2ea'))); if (L > 3) this.arm.add(cyl(0.02, V(L * 0.45, -0.2, -0.26), V(L * 0.45, -0.2, 0.26), metal)); }
  }
  /** The pin is in the rings, falling, or standing on them. */ get pinShown() { return this.root.visible && this.pin.visible; }
  /** The pin does not fit: drop it, and leave it standing on the ring for a moment. */
  miss() { this.t = 0; this.missed = true; }
  update(dt = 0) {
    const b = this.b, L = b.spec.length, h = b.head, e = b.eye; this.t += dt; if (b.hooked && !this.was) { this.t = 0; this.missed = false; } this.was = b.hooked; if (this.missed && this.t > 1.3) this.missed = false;
    this.glow.color.set(b.hooked ? '#4fd17f' : '#d6dadd'); const wear = b.bores.bar / b.spec.eyeBore; for (const r of this.rings) r.scale.setScalar(wear);
    this.root.position.set(h.x, h.y, h.z); this.root.rotation.y = b.yaw; this.arm.rotation.z = Math.atan2(e.y - h.y, L); this.arm.scale.x = Math.hypot(e.y - h.y, L) / L; this.joint.position.y = e.y - h.y;
    // Between the two hole centres, which is the middle of the opening.
    let x = b.pin.x / 2, y = b.pin.y / 2; if (!b.hooked) { const r = b.closestRing, q = b.tug.hitch(r.end), dx = q.x - e.x, dz = q.z - e.z, c = Math.cos(b.yaw), s = Math.sin(b.yaw); x = (dx * c - dz * s) / 2; y = -(dx * s + dz * c) / 2; }
    this.pin.visible = b.hooked || this.missed; const rest = this.missed ? 0.137 : 0, fall = Math.max(rest, 0.4 - 4.9 * this.t * this.t), tip = this.missed ? Math.min(1, Math.max(0, this.t - 0.3) * 5) : 0;
    this.pin.position.set(x, fall, -y); this.pin.rotation.set(tip * 0.14, 0, tip * 0.2);
  }
}

const flat = (pts: { x: number; z: number }[]) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.z))), g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; };

/** Mesh fence on steel posts, for obstacles that are not a building. */
function fence(o: { x: number; z: number; w: number; d: number; h: number; yaw?: number }) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.strokeStyle = 'rgba(196,202,206,.95)'; g.lineWidth = 3; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } const t = new THREE.CanvasTexture(c), l = Math.max(o.w, o.d); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(l / 0.35, o.h / 0.35);
  const s = new Soup(), a = new THREE.Group(); for (let x = -l / 2; x <= l / 2 + 0.01; x += 3) s.box(x - 0.04, 0, -0.04, x + 0.04, o.h, 0.04, '#aab0b3', 'y'); s.box(-l / 2, o.h - 0.06, -0.03, l / 2, o.h, 0.03, '#aab0b3'); const thick = Math.min(o.w, o.d) / 2; s.box(-l / 2, 0, -thick, l / 2, 0.12, thick, '#e2b52a', 'y');
  const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })), n = new THREE.Mesh(new THREE.PlaneGeometry(l, o.h), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.castShadow = true; n.position.y = o.h / 2; n.renderOrder = 1; a.add(m, n); a.position.set(o.x, 0, o.z); a.rotation.y = (o.yaw ?? 0) + (o.d > o.w ? Math.PI / 2 : 0); return a;
}
const softs = new Map<string, { t: THREE.Texture; size: number; x: number }>();
/** Soft shade on the ground under an aircraft: faint in the open, stronger under a hangar's lamps, where the sun does not reach. */
class Soft {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  constructor(readonly a: Aircraft) {
    let k = softs.get(a.spec.id); if (!k) { const h = planHull(a.spec), x0 = Math.min(...h.map(p => p.x)), x1 = Math.max(...h.map(p => p.x)), size = Math.max(x1 - x0, a.spec.span) + 3, x = (x0 + x1) / 2, n = 128, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, f = n / size;
      // Drawn far off the canvas so that only its blurred shadow lands on it. Works in every browser, unlike a filter.
      g.shadowColor = '#000'; g.shadowOffsetX = 1000; for (const q of patches(a.spec)) { if (/propeller/.test(q.name)) continue; g.shadowBlur = f * Math.max(0.5, Math.min(2.4, q.lo * 0.9)); g.globalAlpha = Math.max(0.3, 0.95 - q.lo * 0.16); g.beginPath(); for (const p of q.pts) g.lineTo((p.x - x) * f + n / 2 - 1000, p.z * f + n / 2); g.fill(); } k = { t: new THREE.CanvasTexture(c), size, x }; k.t.flipY = false; softs.set(a.spec.id, k); }
    const g = new THREE.PlaneGeometry(k.size, k.size); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); g.translate(k.x, 0, 0); this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#14171c', alphaMap: null, map: null, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2.5, polygonOffsetUnits: -2.5 })); this.mesh.material.map = k.t; this.mesh.position.y = 0.024; this.mesh.renderOrder = -1;
  }
  update(inside: boolean, dt: number) { const p = this.a.pose, m = this.mesh; m.position.x = p.x; m.position.z = p.z; m.rotation.y = p.yaw; const q = m.material; q.opacity += ((inside ? 0.62 : 0.3) - q.opacity) * (dt ? 1 - Math.exp(-dt * 3) : 1); }
}

export type View = 'chase' | 'top' | 'wing' | 'pov';
export class TowScene {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(48, 1, 0.1, 4000); readonly renderer: THREE.WebGLRenderer;
  private sky = new THREE.HemisphereLight('#c4d8ec', '#8f8270', 1.0); private dyn = new THREE.Group(); private planes: AircraftMesh[] = []; private bars = new Map<string, BarMesh>(); private tug!: TugMesh; private sun: THREE.DirectionalLight; private zoneMat!: THREE.MeshBasicMaterial; private zoneFill!: THREE.MeshBasicMaterial;
  /** Arrow hanging over the parking box. */ private marker: THREE.Mesh | null = null; private markerY = 0; private plan = new THREE.Group(); private limit = new THREE.Group(); private needle!: THREE.Mesh; private gap: THREE.Line; private limitFor: Towbar | null = null; private target = V(0, 1, 0); private cam = { az: 0, el: 0.42, dist: 14 };
  /** Billings Logan, around the ramp. */ private field: Airfield; private hangar: Hangar | null = null; /** Light under the hangar roof. */ private lamp = new THREE.PointLight('#fff4e2', 0, 60, 1.2); private soft: Soft[] = []; /** Floodlight over the work, on at sunset. */ private flood = new THREE.PointLight('#e6f1ff', 0, 110, 1.1); private fill = 1; private env = 0.42;
  view: View = 'chase'; orbit = { az: 0, el: 0, zoom: 1 }; world!: TowWorld;
  constructor(canvas: HTMLCanvasElement) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.18;
    this.field = new Airfield(r, this.scene); this.scene.environmentIntensity = 0.42;
    this.scene.add(this.sky); const sun = this.sun = new THREE.DirectionalLight('#ffd9a6', 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; sun.shadow.autoUpdate = false; r.info.autoReset = false; this.scene.add(sun, sun.target);
    this.lamp.castShadow = this.flood.castShadow = false; this.scene.add(this.lamp, this.flood);
    this.track.frustumCulled = false; this.track.visible = false; this.scene.add(this.dyn, this.plan, this.limit, this.track, this.smoke.root);
    this.gap = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false })); this.gap.frustumCulled = false; this.gap.renderOrder = 5; this.gap.visible = false; this.scene.add(this.gap);
  }
  /** Which hangar row the work is at. */ site: Site = 'ramp';
  load(world: TowWorld, zone: Zone | null, plan: { pose: Pose; id: string }[], name = '', site: Site = 'ramp', look: Look = 'day') {
    this.hangar?.dispose(); this.hangar = null;
    this.tug?.driver.dispose(); this.danger = null; this.zoneAt = zone; this.world = world; this.dyn.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const q = m.material as THREE.MeshStandardMaterial; q.map?.dispose(); } }); this.dyn.clear(); this.plan.clear(); this.bars.clear(); this.limit.clear(); this.limitFor = null;
    this.planes = world.aircraft.map(a => { const m = new AircraftMesh(a); this.dyn.add(m.root); return m; }); for (const [k, b] of world.bars) { const m = new BarMesh(b); this.bars.set(k, m); this.dyn.add(m.root); }
    this.tug = new TugMesh(world.tug); this.dyn.add(this.tug.root);
    const walls = world.obstacles.filter(hangarWall); if (zone && walls.length === 3) { this.hangar = new Hangar(zone, walls, name); this.scene.add(this.hangar.root); this.lamp.position.copy(this.hangar.middle); this.lamp.distance = Math.hypot(zone.w, zone.d); this.lamp.intensity = 26; } else this.lamp.intensity = 0;
    // In front of the hangar line: the job's back edge lies along the front of the real buildings.
    const front = this.hangar || !zone || Math.abs(zone.z) > 1000 ? 0 : Math.min(0, zone.z - zone.d / 2 + 5), mid = this.hangar?.middle; this.flood.position.set(mid?.x ?? 0, (this.hangar?.eave ?? 8) + 1, mid ? Math.max(...walls.map(o => o.z + o.d / 2)) + 9 : front - 6);
    // Ground the job needs: every aircraft and the space, with room for the longest one to swing round.
    const long = Math.max(0, ...world.aircraft.map(a => a.spec.length)), on = [...world.aircraft.map(a => a.pose), ...(zone && Math.abs(zone.z) < 1000 ? [zone] : [])], busy = on.length ? [{ x0: Math.min(...on.map(p => p.x)) - long * 0.8, x1: Math.max(...on.map(p => p.x)) + long * 0.8, z0: Math.min(...on.map(p => p.z)) - long * 0.8, z1: Math.max(...on.map(p => p.z)) + long * 0.8 }] : [];
    this.site = site;
    this.stage = () => { this.field.place(site, front, !!this.hangar, this.flood.position, busy, this.hangar?.box ?? null); lean(this.field.root); }; this.setLook(look);
    this.soft = this.planes.map(p => { const q = new Soft(p.a); this.dyn.add(q.mesh); return q; });
    for (const o of world.obstacles) if (!hangarWall(o)) this.dyn.add(fence(o));
    if (zone) {
      this.zoneMat = new THREE.MeshBasicMaterial({ color: '#fff', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); this.zoneFill = new THREE.MeshBasicMaterial({ color: '#2f79c4', transparent: true, opacity: this.hangar ? 0.07 : 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const q = (w: number, d: number, x: number, z: number, m: THREE.Material) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.02, z); this.dyn.add(p); }, t = 0.28, { x, z, w, d } = zone;
      q(w, d, x, z, this.zoneFill); q(w + t, t, x, z - d / 2, this.zoneMat); q(w + t, t, x, z + d / 2, this.zoneMat); q(t, d, x - w / 2, z, this.zoneMat); q(t, d, x + w / 2, z, this.zoneMat);
    }
    this.marker = null; if (zone) { const r = Math.min(zone.w, zone.d) * (this.hangar ? 0.05 : 0.09); this.marker = new THREE.Mesh(new THREE.ConeGeometry(r, r * 2.2, 4), new THREE.MeshBasicMaterial({ color: '#2f8fe8' })); this.marker.rotation.x = Math.PI; this.markerY = Math.max(6, ...world.aircraft.map(a => a.spec.height)) + r * 1.6; if (this.hangar) this.markerY = this.hangar.eave + zone.w * 0.06 + r * 1.8; this.marker.position.set(zone.x, this.markerY, zone.z); this.dyn.add(this.marker); }
    lean(this.dyn); if (this.hangar) lean(this.hangar.root); this.sunAt = '';
    this.setPlan(plan);
    this.smoke.clear();
    this.plan.visible = false; this.orbit = { az: 0, el: 0, zoom: 1 }; this.update(0, 0, null, true);
    // Shaders for things that are still hidden, such as those of the view from above, are built now and not in the middle of a tow.
    this.renderer.compile(this.scene, this.camera); this.warm();
  }
  /** Draws everything once into a single picture point, seen or not. A phone otherwise stops for a moment whenever a plane first turns up in view, because only then do its shape and its pictures go to the graphics chip. */
  private warm() {
    const b = this.limitFor ?? [...this.world.bars.values()].find(q => !q.stowed); if (b && !this.limitFor) { this.buildLimit(b); this.limitFor = b; } // The painted limits are otherwise made at the first hookup.
    const r = this.renderer, was: [THREE.Object3D, boolean, boolean, boolean][] = [], idle = this.field.idle;
    const all = (o: THREE.Object3D) => { if (idle.includes(o)) return; was.push([o, o.visible, o.frustumCulled, o.castShadow]); o.visible = true; o.frustumCulled = false; if ((o as THREE.SkinnedMesh).isSkinnedMesh && !o.renderOrder) o.castShadow = true; /* The driver throws a shadow in some views only. */ o.children.forEach(all); }; this.scene.children.forEach(o => { if (!(o as THREE.Light).isLight) all(o); });
    this.sun.shadow.needsUpdate = true; r.setViewport(0, 0, 1, 1); r.render(this.scene, this.camera); r.setViewport(0, 0, this.size.w, this.size.h); for (const [o, v, c, d] of was) { o.visible = v; o.frustumCulled = c; o.castShadow = d; } this.sunAt = '';
  }
  /** Frame time is watched, and on a device that cannot keep up the picture is drawn with fewer pixels, a step at a time. Never less than one for each CSS pixel. If a step does not help, as when the phone itself caps the frame rate to save power, it is taken back and that is the end of it. */
  private pace = { sum: 0, n: 0, scale: 1, before: 0, done: false };
  private keepUp(dt: number) {
    const p = this.pace; if (p.done || dt <= 0) return; p.sum += dt; if (++p.n < 45) return; const mean = p.sum / p.n, full = Math.min(devicePixelRatio || 1, 2); p.sum = p.n = 0;
    const set = (k: number) => { p.scale = k; this.renderer.setPixelRatio(full * k); this.renderer.setSize(this.size.w, this.size.h, false); };
    if (p.before && mean > p.before * 0.93) { p.done = true; set(Math.min(1, p.scale / 0.8)); return; } p.before = 0;
    if (mean > 0.0205 && full * p.scale > 1.01) { p.before = mean; set(Math.max(1 / full, p.scale * 0.8)); }
  }
  private lit: Look | null = null; private stage = () => {};
  /** Morning or sunset: sky, light, lamps and wet ground change together. */
  setLook(look: Look) {
    if (look !== this.lit) { this.lit = look; this.pace = { sum: 0, n: 0, scale: 1, before: 0, done: false }; this.resize(this.size.w, this.size.h); } this.pace.sum = this.pace.n = 0; this.lamp.visible = !!this.hangar;
    const dusk = look === 'sunset'; this.field.look(look); this.sun.color.set(dusk ? '#ff6a3c' : '#ffd9a6'); this.sun.intensity = dusk ? 1.25 : 3.4; this.sun.shadow.intensity = dusk ? 0.75 : 1; this.sky.color.set(dusk ? '#a9a6dc' : '#c4d8ec'); this.sky.groundColor.set(dusk ? '#5f5064' : '#8f8270'); this.fill = dusk ? 1.7 : 1; this.env = dusk ? 1.3 : 0.42;
    this.flood.visible = dusk; this.flood.intensity = 58; this.stage();
  }
  /** Paint where each aircraft should end up on the ground, shaped like the aircraft. */
  setPlan(plan: { pose: Pose; id: string }[]) {
    for (const o of this.plan.children) { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); } this.plan.clear();
    for (const p of plan) {
      const a = this.world.aircraft.find(q => q.id === p.id); if (!a) continue; const shapes = patchesAt(a.spec, p.pose).filter(q => !/gear|propeller/.test(q.name)).map(q => new THREE.Shape(q.pts.map(v => new THREE.Vector2(v.x, -v.z)))), g = new THREE.ShapeGeometry(shapes); g.rotateX(-Math.PI / 2);
      const f = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); f.position.y = 0.04; this.plan.add(f);
      const n = heading(p.pose.yaw), c = V(p.pose.x, 0.07, p.pose.z); this.plan.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(planHull(a.spec).map(q => { const v = toWorld(q, p.pose); return V(v.x, 0.06, v.z); })), new THREE.LineBasicMaterial({ color: '#ffe27a' }))); this.plan.add(new THREE.ArrowHelper(V(n.x, 0, n.z), c, a.spec.length * 0.35, '#ffe27a', a.spec.length * 0.08, a.spec.length * 0.06));
    }
  }
  private plans = false; set showPlan(v: boolean) { this.plans = this.plan.visible = v; } get showPlan() { return this.plans; }
  private track = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  /** Ground tracks of the wingtips and tail for a predicted path. Frames from `hit` on are drawn red. */
  /** Where the driver is looking in the driver's-eye view, radians from straight ahead. */ glance = 0; private look = 0; private lean = 0;
  /** Show the driver's face, for the start and result cards. */ portrait = false;
  private shot = ''; private since = 9; private from = { az: 0, el: 0, dist: 1, x: 0, y: 0, z: 0 };
  /** Bar to show in close-up while hooking up. */ close: Towbar | null = null;
  /** Set on tight-stand jobs so the top view frames the spot. */ spot: Zone | null = null;
  setPath(spec: AircraftSpec | null, path: Pose[], hit: number) {
    this.track.visible = !!spec && path.length > 2; if (!spec || path.length < 3) return;
    const hull = planHull(spec), by = (f: (p: { x: number; z: number }) => number) => hull.reduce((a, b) => (f(b) > f(a) ? b : a)), pts = [by(p => p.z), by(p => -p.z), by(p => -p.x)], pos: number[] = [], col: number[] = [], w = 0.09 + spec.span * 0.003;
    const quad = (a: { x: number; z: number }, b: { x: number; z: number }, red: boolean) => { const l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 1e-3) return; const nx = -(b.z - a.z) / l * w, nz = (b.x - a.x) / l * w, c = red ? [0.95, 0.12, 0.06] : [1, 0.72, 0.05]; for (const [p, s] of [[a, 1], [b, 1], [b, -1], [a, 1], [b, -1], [a, -1]] as const) { pos.push(p.x + nx * s, 0.05, p.z + nz * s); col.push(...c); } };
    for (const p of pts) for (let i = 1; i < path.length; i++) quad(toWorld(p, path[i - 1]), toWorld(p, path[i]), i >= hit);
    const end = path[Math.min(hit, path.length - 1)], h = hull.map(p => toWorld(p, end)); h.forEach((p, i) => quad(p, h[(i + 1) % h.length], hit < path.length));
    // Sixteen times a second while towing, so the same buffers are filled again. They are only made anew when a longer path needs more room.
    const g = this.track.geometry, n = pos.length / 3; let p = g.attributes.position as THREE.BufferAttribute | undefined, c = g.attributes.color as THREE.BufferAttribute | undefined;
    if (!p || !c || p.count < n) { g.dispose(); const make = () => new THREE.BufferAttribute(new Float32Array(Math.ceil(n * 1.5) * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', p = make()).setAttribute('color', c = make()); }
    for (const [a, v] of [[p, pos], [c, col]] as const) { (a.array as Float32Array).set(v); a.clearUpdateRanges(); a.addUpdateRange(0, v.length); a.needsUpdate = true; } g.setDrawRange(0, n);
  }
  setZone(ok: boolean) { if (this.marker) this.marker.visible = !ok; this.zoneMat?.color.set(ok ? '#7dff9a' : '#ffffff'); this.zoneFill?.color.set(ok ? '#36c26a' : '#2f79c4'); }
  /** Direct the driver by hand, for a preview or a scripted moment. `look` is in his own frame. */ act: { look?: THREE.Vector3 | null; mood?: Mood | null; thumb?: boolean } | null = null;
  get driver() { return this.tug.driver; }
  /** Exhaust from the tug: `dark` 0 is steam, 1 is soot. */ private smoke = new Smoke(); puff(dark = 0.6, size = 1) { this.tug.place(); this.smoke.puff(this.tug.root.localToWorld(tailpipe(this.world.tug.spec).add(V(0, 0, 0.12))), dark, size); }
  /** What the tug's instruments show. */ dash(dt: number, r: DashReading) { this.tug.dash.update(dt, r); }
  /** Shake the tug, 0 to 1. */ set shake(v: number) { this.tug.shake = v; }
  /** Turn a point in the driver's frame into the world. */ seatFrame = (p: THREE.Vector3) => this.tug.root.localToWorld(p.clone().add(this.tug.seat));
  /** Pull the shadow map in tight around a point, for close-ups. */
  /** Seen on foot: hides what belongs to the towing, and the driver, who is the one walking. */
  setWalk(on: boolean) {
    this.field.cars.visible = !on; this.smallGate(0);
    for (const c of this.tug.driver.root.children) if (c !== this.tug.driver.cockpit.root) c.visible = !on; this.track.visible = this.limit.visible = this.gap.visible = false; this.plan.visible = !on && this.plans; if (this.marker) this.marker.visible = !on; for (const [, b] of this.bars) if (on) b.root.visible = !b.b.stowed;
    for (const m of [this.zoneMat, this.zoneFill]) if (m) m.visible = !on; if (on) for (const q of this.soft) q.update(!!this.hangar?.covers(q.a.pose.x, q.a.pose.z), 0);
  }
  /** Draw from a pair of eyes at `eye`, instead of from the towing cameras. */
  walkView(eye: THREE.Vector3, yaw: number, pitch: number, roll: number, fov: number, time: number) {
    const c = this.camera, f = heading(yaw), cp = Math.cos(pitch); if (c.view?.enabled) c.clearViewOffset(); if (c.fov !== fov || c.near !== 0.04) { c.fov = fov; c.near = 0.04; c.updateProjectionMatrix(); } c.position.copy(eye); c.lookAt(eye.x + f.x * cp, eye.y + Math.sin(pitch), eye.z + f.z * cp); if (roll) c.rotateZ(roll);
    const r = 26, sh = this.sun.shadow.camera, aim = this.sun.target.position.set(eye.x + f.x * r * 0.6, 0, eye.z + f.z * r * 0.6), texel = r * 2 / this.sun.shadow.mapSize.x, side = V(SUN.z, 0, -SUN.x).normalize(), up = side.clone().cross(SUN); for (const ax of [side, up]) { const v = aim.dot(ax); aim.addScaledVector(ax, Math.round(v / texel) * texel - v); } this.sun.position.copy(aim).addScaledVector(SUN, 130);
    if (sh.right !== r) { sh.left = sh.bottom = -r; sh.right = sh.top = r; sh.near = 1; sh.far = 290; sh.updateProjectionMatrix(); } this.sky.intensity = this.fill; this.scene.environmentIntensity = this.env; this.field.update(c, time);
  }
  /** Take away the arrow and the paint of the parking box. */
  clearMarks() { if (this.marker) { this.dyn.remove(this.marker); this.marker = null; } for (const m of [this.zoneMat, this.zoneFill]) if (m) m.visible = false; }
  /** Open the small gate in the fence, 0 to 1. */ smallGate(k: number) { this.field.leaf.rotation.y = -1.65 * k * k * (3 - 2 * k); }
  /** Leave the walk: the next `update` takes the camera back. */
  endWalk() { this.camera.near = 0.1; this.camera.fov = 0; }
  /** The airport's own frame: x is west, z is north, metres from the workshop. */ get airport() { return this.field.root; } /** The parked planes that are there now. */ get standing() { return this.field.parked.standing; }
  closeShadows(p: THREE.Vector3, r: number) { const c = this.sun.shadow.camera; this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(SUN, 110); if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 260; c.updateProjectionMatrix(); } }
  /** How a result card should find the driver. */ cheer: 'plain' | 'good' | 'bad' = 'plain'; private danger: { at: THREE.Vector3; d: number } | null = null;
  /** Something was touched, rammed or snapped. */ flinch() { this.tug.driver.mind.bump(); }
  /** Tell the driver where everything is, in his own frame, and what to do for a card. */
  private brief(focus: Towbar | null) {
    const g = this.tug, d = g.driver, s = d.scene; g.place(); const own = (x: number, y: number, z: number) => g.root.worldToLocal(V(x, y, z)).sub(g.seat), a = focus?.aircraft; s.nose = s.tipL = s.tipR = s.tail = undefined;
    if (focus && a) {
      if (this.tipsFor !== a.id + a.spec.id) { const h = planHull(a.spec), by = (f: (p: { x: number; z: number }) => number) => h.reduce((m, q) => (f(q) > f(m) ? q : m)); this.tipsFor = a.id + a.spec.id; this.tips = [by(q => q.z), by(q => -q.z), by(q => -q.x)]; }
      const y = a.spec.fuselage.centreY, [p, q, t] = this.tips.map(v => { const w = toWorld(v, a.pose); return own(w.x, y, w.z); }); [s.tipL, s.tipR] = p.z < q.z ? [p, q] : [q, p]; s.tail = t; const n = focus.hooked ? focus.head : focus.eye; s.nose = own(n.x, 0.45, n.z);
    }
    s.hooked = !!focus?.hooked; s.hooking = !!focus && !focus.hooked && focus.closestRing.off < 2; const z = this.zoneAt; s.goal = z ? own(z.x, 0.3, z.z) : undefined; s.danger = this.danger ? own(this.danger.at.x, this.danger.at.y, this.danger.at.z) : undefined; s.gap = this.danger?.d;
    const card = this.portrait; const act = this.act; d.lookAt = act?.look ? act.look : card ? own(this.camera.position.x, this.camera.position.y, this.camera.position.z) : null; d.mood = act?.mood ? act.mood : card ? (this.cheer === 'bad' ? 'worry' : 'grin') : null; d.thumbsUp(act?.thumb ?? (card && this.cheer === 'good'));
  }
  /** Cards see the driver against the light, so they lift the shade, as a reflector would. */ private lift = 0; private tips: { x: number; z: number }[] = []; private tipsFor = ''; private zoneAt: Zone | null = null;
  setGap(c: { from: { x: number; y: number; z: number }; to: { x: number; y: number; z: number }; distance: number } | null) { this.gap.visible = !!c; this.danger = c ? { at: V(c.from.x, c.from.y, c.from.z), d: c.distance } : null; if (!c) return; this.gap.geometry.setFromPoints([V(c.from.x, c.from.y, c.from.z), V(c.to.x, c.to.y, c.to.z)]); (this.gap.material as THREE.LineBasicMaterial).color.set(c.distance < 0.5 ? '#ff4b3a' : c.distance < 1.5 ? '#ffc93a' : '#ffffff'); }
  /** Painted arc on the ground: green inside the tow limit, amber near it, red past it. */
  private buildLimit(b: Towbar) {
    this.limit.clear(); const R = b.spec.length * (b.aircraft.triangle ? 0.55 : 0.92), max = b.limit.max, warn = Math.min(rad(15), max * 0.25);
    const arc = (a: number, c: number, col: string, op: number) => { const g = new THREE.RingGeometry(R * 0.42, R, 32, 1, a, c - a); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.position.y = 0.05; this.limit.add(m); };
    arc(-max + warn, max - warn, '#39c46f', 0.34); for (const s of [1, -1]) { const q = (a: number, c: number) => s > 0 ? [a, c] : [-c, -a]; const [a, c] = q(max - warn, max), [d, e] = q(max, max + rad(18)); arc(a, c, '#ffc02e', 0.6); arc(d, e, '#e8392b', 0.72); }
    this.needle = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.02, 0.05 + R * 0.012), new THREE.MeshBasicMaterial({ color: '#fff', polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); this.needle.geometry.rotateX(-Math.PI / 2); this.needle.geometry.translate(R * 0.51, 0.07, 0); this.limit.add(this.needle); this.lanes(b, max, warn);
  }
  /** The same limits for the driver, who sits over the arc and cannot see it: they run on past the tug on both sides. Every line is moved out by half the
   * tug's width, so with the tug square behind the bar the white line runs along its side, and where white meets red the nose gear is at its limit. */
  private lane = new THREE.Group(); private edge!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private lanes(b: Towbar, max: number, warn: number) {
    const t = b.tug.spec, h = t.width / 2 + 0.12, from = b.aircraft.triangle ? -3 : 0.2, to = (b.aircraft.triangle ? 0 : b.spec.length) + t.length + 9, step = 0.4; this.lane = new THREE.Group();
    const make = (lift: number, draw: (strip: (side: number, a: (r: number) => number, c: (r: number) => number, col: string, op: (r: number) => number) => void) => void) => {
      const pos: number[] = [], col: number[] = [], C = new THREE.Color(); draw((side, a, c, tint, op) => { C.set(tint); const at = (r: number, q: number) => { const e = side * q; return [r * Math.cos(e) - side * h * Math.sin(e), -r * Math.sin(e) - side * h * Math.cos(e)]; }; for (let r = from; r < to - 1e-6; r += step) { const n = Math.min(to, r + step), P = [at(r, a(r)), at(n, a(n)), at(n, c(n)), at(r, c(r))]; for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(P[k][0], lift, P[k][1]); const q = k === 0 || k === 3 ? r : n; col.push(C.r, C.g, C.b, op(r + 1e-6) * Math.min(1, (to - q) / 4)); } } });
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 4)), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); this.lane.add(m); return m;
    };
    /** An angle a little outside `a` everywhere, by `w` metres along the ground. */ const out = (a: number, w: number) => (r: number) => a + w / Math.max(1.2, Math.abs(r));
    make(0.055, strip => { for (const s of [1, -1]) { strip(s, () => max - warn, () => max, '#ffc02e', () => 0.5); strip(s, () => max, out(max, 0.16), '#ff2a1c', () => 0.95); strip(s, out(max, 0.16), out(max, 0.8), '#ff2a1c', r => (Math.round((r - from) / step) % 2 ? 0.2 : 0.6)); } });
    // From the seat the hood hides the ground around a small nose gear, so the limits also run ahead of it, under the belly: there the bar's own line, carried on, is the needle.
    this.ahead(b, max, warn);
    this.edge = make(0.075, strip => { for (const s of [1, -1]) strip(s, out(0, -0.05), out(0, 0.05), '#ffffff', () => 1); }); this.edge.renderOrder = 1; this.limit.add(this.lane);
  }
  private sight: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private ahead(b: Towbar, max: number, warn: number) {
    this.sight = null; if (b.aircraft.triangle) return; const far = 2.5 + b.aircraft.spec.wheelbase * 0.9, near = 0.25, step = 0.35;
    const make = (lift: number, parts: [side: number, a: (r: number) => number, c: (r: number) => number, col: string, op: (i: number) => number][]) => {
      const pos: number[] = [], col: number[] = [], C = new THREE.Color(); for (const [side, a, c, tint, op] of parts) { C.set(tint); const at = (r: number, q: number) => [-r * Math.cos(side * q), r * Math.sin(side * q)]; for (let i = 0, r = near; r < far; i++, r += step) { const n = r + step, P = [at(r, a(r)), at(n, a(n)), at(n, c(n)), at(r, c(r))]; for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(P[k][0], lift, P[k][1]); col.push(C.r, C.g, C.b, op(i) * Math.min(1, (far + step - (k === 0 || k === 3 ? r : n)) / 1.5)); } } }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 4)), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })); this.lane.add(m); return m;
    };
    const out = (a: number, w: number) => (r: number) => a + w / Math.max(0.4, r), S = [1, -1];
    make(0.055, S.flatMap(s => [[s, () => 0, () => max - warn, '#39c46f', () => 0.38], [s, () => max - warn, () => max, '#ffc02e', () => 0.6], [s, () => max, out(max, 0.12), '#ff2a1c', () => 0.95], [s, out(max, 0.12), out(max, 0.6), '#ff2a1c', i => (i % 2 ? 0.2 : 0.6)]] as [number, (r: number) => number, (r: number) => number, string, (i: number) => number][]));
    this.sight = make(0.075, S.map(s => [s, () => 0, out(0, 0.045), '#ffffff', () => 1])); this.sight.renderOrder = 1;
  }
  /** Part of the canvas that no control covers, in CSS pixels, or null for all of it. The shot is centred there. */ free: { x: number; y: number; w: number; h: number } | null = null; private shift = { x: 0, y: 0 }; private size = { w: 1, h: 1 };
  /** Direction to a ground point as seen on screen, clockwise from straight ahead. */
  /** Show the pin landing on the ring instead of going through. */
  /** A hangar to look down into, instead of following the tug. */ admire: Zone | null = null;
  /** The slack ran out and the rings slammed together: when, how hard (0 to 1), which way, and on which aircraft. */ private hit = { t: 9, k: 0, pull: 1, id: '' };
  private still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Show a jolt through the bar. `v` is the speed at which the rings met, m/s. */
  jolt(id: string, v: number, pull: boolean) { const k = Math.min(1, Math.max(0, v - 0.04) / 0.22), h = this.hit; if (k < h.k * Math.exp(-4 * h.t)) return; this.hit = { t: 0, k, pull: pull ? 1 : -1, id }; }
  missPin(b: Towbar) { for (const [, m] of this.bars) if (m.b === b) m.miss(); }
  bearing(p: { x: number; z: number }) { return this.cam.az + Math.PI - Math.atan2(-(p.z - this.target.z), p.x - this.target.x); }
  resize(w: number, h: number) { this.size = { w, h }; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * this.pace.scale); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 62 : 46; this.camera.updateProjectionMatrix(); }
  update(dt: number, time: number, focus: Towbar | null, snap = false) {
    this.keepUp(dt);
    // The nose strut gives and comes back twice. A heavy aircraft hardly notices.
    const J = this.hit; J.t += dt; for (const p of this.planes) p.nod = p.a.id === J.id && J.t < 1.6 ? J.k * J.pull * 0.017 * Math.min(1, 3.2 / p.a.spec.wheelbase) * Math.exp(-3 * J.t) * Math.sin(J.t * 13) : 0;
    const w = this.world; for (const p of this.planes) p.update(w.bars.get(p.a.id)!.caster); this.lift += ((this.portrait ? 1 : 0) - this.lift) * (snap ? 1 : 1 - Math.exp(-dt * 3)); this.sky.intensity = this.fill + this.lift * 1.6; this.scene.environmentIntensity = this.env + this.lift * 0.35; this.brief(focus); this.tug.update(dt, time); this.smoke.update(dt); if (this.marker) { this.marker.visible = !this.admire; this.marker.position.y = this.markerY + Math.sin(time * 2) * 0.35; this.marker.rotation.y = time * 0.8; }
    let out = 0; for (const [, m] of this.bars) { const b = m.b, near = Math.hypot(b.head.x - w.tug.body.pos.x, b.head.z - w.tug.body.pos.z) < b.spec.length + (w.obstacles.length ? 5 : 16); m.root.visible = !b.stowed && (b.hooked || near); if (m.root.visible) m.update(dt); if (m.pinShown) out = b.hooked ? b.end : b.closestRing.end; } this.tug.pinOut(out);
    this.limit.visible = !!focus; if (focus) { if (this.limitFor !== focus) { this.buildLimit(focus); this.limitFor = focus; } const tri = focus.aircraft.triangle, c = tri ? focus.eye : focus.head; this.limit.position.set(c.x, 0, c.z); this.limit.rotation.y = focus.aircraft.body.yaw; this.needle.rotation.y = tri ? -focus.limit.angle : focus.limit.angle; this.lane.visible = focus.hooked && this.view === 'pov' && !this.portrait; this.edge.rotation.y = this.needle.rotation.y; const m = focus.limit.max, q = Math.abs(focus.limit.angle); this.sight?.rotation.set(0, this.edge.rotation.y, 0); this.sight?.material.color.set(q > m ? '#ff4b3a' : '#ffffff'); this.edge.material.color.set(q > m ? '#ff4b3a' : '#ffffff'); }
    const t = w.tug.body, a = focus?.hooked ? focus.aircraft : null, k = snap ? 1 : 1 - Math.exp(-dt * 4), o = this.orbit, hooked = !!a;
    let c = V(t.pos.x, 1, t.pos.z), dist = 11, el = 0.4, az = t.yaw + Math.PI;
    if (a) { const s = a.spec, f = heading(a.body.yaw); c = V(t.pos.x * 0.55 + (a.body.pos.x + f.x * s.wheelbase * 0.4) * 0.45, 1, t.pos.z * 0.55 + (a.body.pos.z + f.z * s.wheelbase * 0.4) * 0.45); dist = 6 + Math.max(s.length, s.span) * 0.95; el = focus!.end === -1 ? 0.72 : 0.56; }
    if (this.view === 'top') { el = 1.5; az = Math.PI * 1.5 + Math.PI; dist = a ? 12 + Math.max(a.spec.length, a.spec.span) * 1.35 : 34; if (this.camera.aspect < 1) dist *= 1.25; }
    // On a phone the controls take much of the screen: stand further back when little is left, so nothing slides under a button.
    const free = this.portrait || this.admire ? null : this.free, S = this.size; if (free) dist *= Math.max(1, 0.38 * S.h / Math.max(60, Math.min(free.w, free.h)));
    if (this.view === 'top' && this.spot && (a || !w.obstacles.length || this.planes.length === 1)) {
      // Tight stands: keep the aircraft, the tug and the spot in the part of the screen the controls leave free, spot at the top.
      const z = this.spot, p = (a ?? this.planes[0].a).body.pos, r = (a ?? this.planes[0].a).spec.span / 2, tall = this.camera.aspect < 1, xs = [p.x - r, p.x + r, t.pos.x, z.x - z.w / 2 - 3, z.x + z.w / 2 + 3], zs = [p.z - r, p.z + r, t.pos.z + 2, z.z - z.d / 2 - 1];
      const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), high = free ? Math.max((z1 - z0) / (0.94 * free.h / S.h), (x1 - x0) / (0.94 * free.w / S.h)) : Math.max((z1 - z0) / (tall ? 0.37 : 0.92), (x1 - x0) / this.camera.aspect / (tall ? 0.94 : 0.5));
      dist = high / 2 / Math.tan(this.camera.fov * Math.PI / 360); az = Math.PI * 1.5; c = V((x0 + x1) / 2 - (tall || free ? 0 : 0.13 * high * this.camera.aspect), 0, (z0 + z1) / 2 - (tall && !free ? 0.036 * high : 0));
    }
    if (this.view === 'wing' && focus) { // Steeply down over the driver, as the close view is, so no nose or wing hides the rings.
      const r = focus.closestRing, e = focus.eye, q = w.tug.hitch(focus.hooked ? focus.end : r.end), off = Math.hypot(e.x - q.x, e.z - q.z); c = V((e.x + q.x) / 2, 0.5, (e.z + q.z) / 2); dist = Math.min(9, 3.4 + off * 1.1) * (this.camera.aspect < 1 ? 1.45 : 1); el = 1.36; az = t.yaw + ((focus.hooked ? focus.end : r.end) === 1 ? Math.PI : 0); }
    if (this.close && this.view !== 'pov') {
      // Over the driver's shoulder and down onto the rings: up the screen is forward, left is left. For the last bit it
      // looks straight down the pin, so the opening on screen is the true one.
      const b = this.close, r = b.closestRing, e = b.eye, q = w.tug.hitch(r.end); c = V((e.x + q.x) / 2, q.y, (e.z + q.z) / 2); const over = 1 - clamp((r.off - 0.12) / 0.4, 0, 1); dist = (1.3 - over * 0.62 + r.off * 1.4) * (this.camera.aspect < 1 ? 1.45 : 1); el = 1.36 + over * 0.18; az = t.yaw + (r.end === 1 ? Math.PI : 0);
    }
    this.plan.visible = this.plans && !this.admire;
    if (this.admire) {
      // The finished hangar from outside the door, in the part of the screen the result card leaves free.
      const z = this.admire, tall = this.camera.aspect < 1, high = Math.max(z.d / (tall ? 0.42 : 0.85), z.w / this.camera.aspect / (tall ? 0.86 : 0.42)); az = Math.PI * 1.5; el = 1.05;
      dist = high / 2 / Math.tan(this.camera.fov * Math.PI / 360); c = V(z.x + (tall ? 0 : 0.2 * high * this.camera.aspect), 0, z.z + (tall ? 0.23 * high : 0));
    }
    if (this.portrait) {
      // Looking back at the driver. With a card open, hold the face in the free part of the screen above it.
      const p = this.tug.root.localToWorld(this.tug.seat.clone().add(V(0.02, this.portrait ? 0.66 : 0.5, 0))), tall = this.camera.aspect < 1; dist = this.portrait ? (tall ? 1.08 : 1.25) : 1.9; el = 0.12; az = t.yaw + 0.42; c = p; if (this.portrait) { if (tall) c.y -= 0.31; else { const g = heading(az + Math.PI / 2); c.x += g.x * 0.5; c.z += g.z * 0.5; } }
    }
    void hooked; dist *= o.zoom; el = Math.max(0.08, Math.min(1.52, el + o.el)); az += o.az;
    // Changing shot is one smooth move of about a second and a half, not a whip round.
    const shot = `${this.view}${this.portrait}${!!this.close}${hooked}`; if (shot !== this.shot) { this.shot = shot; this.since = 0; this.from = { ...this.cam, x: this.target.x, y: this.target.y, z: this.target.z }; }
    this.since = snap ? 9 : this.since + dt; const u = Math.min(1, this.since / 1.6), moving = !snap && u < 1;
    if (moving) {
      const e = u * u * u * (u * (6 * u - 15) + 10), f = this.from, turn = Math.atan2(Math.sin(az - f.az), Math.cos(az - f.az));
      this.target.set(f.x + (c.x - f.x) * e, f.y + (c.y - f.y) * e, f.z + (c.z - f.z) * e); this.cam.az = f.az + turn * e; this.cam.el = f.el + (el - f.el) * e; this.cam.dist = f.dist * (dist / f.dist) ** e;
    } else { this.target.lerp(c, k); this.cam.el += (el - this.cam.el) * k; this.cam.dist += (dist - this.cam.dist) * k; const d = Math.atan2(Math.sin(az - this.cam.az), Math.cos(az - this.cam.az)); this.cam.az += d * (snap ? 1 : 1 - Math.exp(-dt * 2.5)); }
    const h = heading(this.cam.az), ce = Math.cos(this.cam.el); this.camera.position.set(this.target.x + h.x * ce * this.cam.dist, this.target.y + Math.sin(this.cam.el) * this.cam.dist, this.target.z + h.z * ce * this.cam.dist); this.camera.lookAt(this.target);
    const pov = this.view === 'pov' && !this.portrait, fov = pov ? (this.camera.aspect < 1 ? 78 : 56) : this.camera.aspect < 1 ? 62 : 46; this.tug.driver.pov = pov; this.tug.driver.far = !pov && !this.portrait && this.cam.dist > 9;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    if (pov) {
      // From the seat. Coming up to the rings the driver half stands and leans out over the nose to see them.
      const near = this.close ? Math.max(0, Math.min(1, (2.6 - this.close.closestRing.off) / 0.9)) : 0, want = this.glance + o.az; this.lean += (near - this.lean) * (snap ? 1 : 1 - Math.exp(-dt * 3)); this.look += (want - this.look) * (snap ? 1 : 1 - Math.exp(-dt * 9));
      const eye = this.tug.seat.clone().add(V(0.1, 0.76, 0)).lerp(this.tug.lean, this.lean); this.tug.root.localToWorld(eye);
      // The tug is stopped short and the driver is not: a lurch the way it was going, and a short shudder.
      const J = this.hit, s = this.still || J.t > 0.9 ? 0 : J.k * Math.exp(-6 * J.t), on = heading(t.yaw), go = -(focus?.end ?? 1) * J.pull * s * Math.sin(Math.min(Math.PI, J.t * 11)) * 0.09; eye.x += on.x * go; eye.z += on.z * go; eye.y += Math.sin(J.t * 78) * s * 0.014;
      const yaw = t.yaw + this.look, pitch = -0.14 - this.lean * 1.1 - (o.el) + Math.sin(J.t * 62) * s * 0.016, f = heading(yaw), cp = Math.cos(pitch); this.cam.az = yaw + Math.PI; this.camera.position.copy(eye); this.camera.lookAt(eye.x + f.x * cp, eye.y + Math.sin(pitch), eye.z + f.z * cp);
    }
    { const x = free ? free.x + free.w / 2 - S.w / 2 : 0, y = free ? free.y + free.h / 2 - S.h / 2 : 0, q = snap ? 1 : 1 - Math.exp(-dt * 5); this.shift.x += (x - this.shift.x) * q; this.shift.y += (y - this.shift.y) * q; if (Math.hypot(this.shift.x, this.shift.y) > 0.5) this.camera.setViewOffset(S.w, S.h, -this.shift.x, -this.shift.y, S.w, S.h); else if (this.camera.view?.enabled) this.camera.clearViewOffset(); }
    const hall = this.hangar, tight = this.view === 'wing' || !!this.close || this.portrait; if (hall) hall.update(this.camera.position, this.target, !!this.admire || this.view === 'top' && !pov, dt, snap); this.field.update(this.camera, time); for (const q of this.soft) q.update(!!hall?.covers(q.a.pose.x, q.a.pose.z), snap ? 0 : dt);
    // With a hangar about, the shadows reach over all of it, so the light inside is the same from near and far. They move in whole texels, or edges crawl.
    const e = hall && !tight ? 72 : Math.max(14, Math.min(80, this.cam.dist * 1.1)), sh = this.sun.shadow.camera, aim = this.sun.target.position.copy(this.target); if (hall && !tight) aim.z = (aim.z + hall.middle.z) / 2; const texel = sh.right * 2 / this.sun.shadow.mapSize.x, side = V(SUN.z, 0, -SUN.x).normalize(), up = side.clone().cross(SUN); for (const ax of [side, up]) { const v = aim.dot(ax); aim.addScaledVector(ax, Math.round(v / texel) * texel - v); } this.sun.position.copy(aim).addScaledVector(SUN, 130); if (Math.abs(sh.right - e) > 2) { sh.left = sh.bottom = -e; sh.right = sh.top = e; sh.near = 1; sh.far = 290; sh.updateProjectionMatrix(); }
  }
  /** What the last shadow picture was taken of, and how many frames ago. */ private sunAt = ''; private sunAge = 0;
  /** The shadow picture draws everything a second time, so it is only taken when something has moved, and then on every other frame. */
  private shade() {
    const near = (v: number) => Math.round(v * 200), p = this.sun.target.position; let key = `${near(p.x)} ${near(p.y)} ${near(p.z)} ${this.sun.shadow.camera.right} ${this.lit}`;
    const add = (o: THREE.Object3D) => { key += ` ${o.visible ? near(o.position.x) : ''} ${near(o.position.z)} ${near(o.rotation.y * 5)}`; }; add(this.tug.root); for (const q of this.planes) add(q.root); for (const [, b] of this.bars) add(b.root);
    // The driver never sits quite still, so now and then it is taken anyway.
    const every = this.pace.scale < 1 ? 3 : 2; if (++this.sunAge < every || key === this.sunAt && this.sunAge < 8) return; this.sunAge = 0; this.sunAt = key; this.sun.shadow.needsUpdate = true;
  }
  /** Milliseconds the last call to the graphics driver took. */ cost = 0;
  render() { const t = performance.now(), r = this.renderer; if (!this.sunAt) this.sunAge = 9; this.shade(); r.info.reset(); r.render(this.scene, this.camera); this.cost = performance.now() - t; }
  /** For the hidden readout. */
  get facts() { const r = this.renderer, i = r.info, c = r.domElement; return { w: c.width, h: c.height, ratio: r.getPixelRatio(), scale: this.pace.scale, calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, shapes: i.memory.geometries, programs: i.programs?.length ?? 0, view: this.view, look: this.lit }; }
}
void rubber;
