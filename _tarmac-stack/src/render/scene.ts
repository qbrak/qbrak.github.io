import { DriverMesh, type Mood } from './driver.ts';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, heading, patchesAt, planHull, rad, toWorld, type AircraftSpec, type Pose, type Towbar, type TowWorld, type Tug, type Zone } from '../engine/index.ts';
import { AircraftMesh, cyl, dark, metal, rubber, std, wheel } from './aircraft-mesh.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
class TugMesh {
  root = new THREE.Group(); private wheels: { m: THREE.Group; front: number; r: number }[] = []; private beacon: THREE.MeshBasicMaterial; private roll = 0; readonly driver: DriverMesh; readonly seat: THREE.Vector3;
  constructor(readonly t: Tug) {
    const s = t.spec, L = s.length, W = s.width, H = s.height, body = std(s.id === 'open5' ? '#f0b51c' : s.id === 'open15' ? '#e9862a' : s.id === 'open8' ? '#e2a21f' : '#f2efe6', 0.45), box = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = body) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; this.root.add(q); return q; };
    // Narrow hull between the wheels, a sill amidships and a full-width block at each end. Nothing covers the tyres.
    const deck = H * 0.56, ww = s.wheelR * 0.62, hull = s.track - ww - 0.14, gapEnd = L / 2 - s.wheelbase / 2 - s.wheelR - 0.05, sill = s.wheelbase - 2 * s.wheelR - 0.12;
    box(L * 0.98, deck - 0.24, hull, 0, 0.24 + (deck - 0.24) / 2, 0); box(sill, deck * 0.55, W * 0.94, 0, 0.24 + deck * 0.275, 0);
    for (const e of [-1, 1]) { box(gapEnd, deck - 0.24, W * 0.98, e * (L / 2 - gapEnd / 2), 0.24 + (deck - 0.24) / 2, 0); this.root.add(cyl(0.05, V(e * s.wheelbase / 2, s.wheelR, -s.track / 2), V(e * s.wheelbase / 2, s.wheelR, s.track / 2), dark)); }
    for (const e of [-1, 1]) { box(0.14, deck * 0.5, W, e * (L / 2 - 0.02), deck * 0.55, 0, dark); for (let i = 0; i < 6; i++) box(0.02, deck * 0.2, W / 13, e * (L / 2 + 0.06), deck * 0.9, (i - 2.5) * W / 6.2, std(i % 2 ? '#d43a2a' : '#f5f5f0')); }
    // Open top: seat and wheel in a shallow well, concrete ballast showing fore and aft. No roof, no cab.
    const cx = -L * 0.16, slab = std('#aaa79e', 0.95); for (const [x, l] of [[L * 0.29, L * 0.36], [-L * 0.41, L * 0.14]]) { box(l, 0.1, hull * 0.96, x, deck + 0.05, 0, slab); for (const z of [-1, 1]) box(l * 0.5, 0.03, 0.03, x, deck + 0.13, z * hull * 0.3, metal); }
        this.seat = V(cx, deck + 0.3, 0); this.driver = new DriverMesh(); this.driver.root.position.copy(this.seat); this.root.add(this.driver.root);
    this.beacon = new THREE.MeshBasicMaterial({ color: '#ff8a00' }); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 12), this.beacon); b.position.set(-L * 0.45, deck + 0.55, W * 0.4); this.root.add(b, cyl(0.015, V(-L * 0.45, deck, W * 0.4), V(-L * 0.45, deck + 0.5, W * 0.4), dark));
    for (const e of [-1, 1]) { const x = e * (L / 2 + 0.12); const rr = s.ringBore / 2 + 0.015; const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.015, 12, 48), std('#f7c61e', 0.35, 0.4)); ring.rotation.x = Math.PI / 2; ring.position.set(x, s.hitchHeight, 0); this.root.add(ring); box(0.09, 0.03, 0.05, x - e * (rr + 0.045), s.hitchHeight, 0, metal); box(0.06, 0.16, 0.2, x - e * 0.13, s.hitchHeight, 0, metal); for (const z of [-1, 1]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), new THREE.MeshBasicMaterial({ color: e > 0 ? '#fff6d8' : '#c22' })); l.position.set(e * (L / 2 + 0.065), deck * 0.72, z * W * 0.36); l.rotation.y = e * Math.PI / 2; this.root.add(l); } }
    for (const [i, w] of t.wheels.entries()) { const g = new THREE.Group(), q = wheel(s.wheelR, s.wheelR * 0.62); g.add(q); g.position.set(w.at.x, s.wheelR, w.at.z); this.root.add(g); this.wheels.push({ m: g, front: i, r: s.wheelR }); }
  }
  place() { const b = this.t.body; this.root.position.set(b.pos.x, b.pos.y, b.pos.z); this.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w); this.root.updateMatrixWorld(); }
  update(dt: number, time: number) {
    this.place(); this.roll -= this.t.forwardSpeed * dt;
    for (const w of this.wheels) { w.m.rotation.y = this.t.wheels[w.front].steer; w.m.children[0].rotation.z = this.roll / w.r; } const c = this.driver.scene; c.steer = this.t.steerAngle; c.drive = this.t.throttle; c.brake = this.t.brake; c.speed = this.t.forwardSpeed; this.driver.update(dt); this.beacon.color.set(time % 1 < 0.5 ? '#ff9a1f' : '#6b3200');
  }
}
class BarMesh {
  root = new THREE.Group(); /** The bar itself, sloping from nose gear to hitch. */ private arm = new THREE.Group(); /** The two rings and the pin, always level and exactly where the physics has them. */ private joint = new THREE.Group(); private glow = std('#d6dadd', 0.35, 0.6); private pin = new THREE.Group(); private rings: THREE.Mesh[] = []; private t = 9; private was = false; private missed = false;
  constructor(readonly b: Towbar) {
    const s = b.spec, sp = b.aircraft.spec, L = s.length, r = 0.025 + s.length * 0.008, paint = std('#d9412f', 0.5), R = s.eyeBore / 2;
    this.root.add(this.arm, this.joint); this.joint.position.x = L;
    // Drawn hole and pin sizes are the ones that decide whether the pin goes in.
    for (const y of [-0.034, 0.034]) { const eye = new THREE.Mesh(new THREE.TorusGeometry(R + 0.012, 0.012, 12, 48), this.glow); eye.rotation.x = Math.PI / 2; eye.position.y = y; this.rings.push(eye); this.joint.add(eye); }
    // The pin the crew drops through the upper ring, the tug's ring and the lower ring.
    const q = b.tug.spec.pintle / 2, steel = std('#eef1f2', 0.25, 0.7); for (const [rad, h, y, m] of [[q, 0.16, -0.01, steel], [q * 1.12, 0.02, 0.08, std('#d43a2a')]] as const) { const c = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 40), m); c.position.y = y; c.castShadow = true; this.pin.add(c); } this.pin.visible = false; this.joint.add(this.pin);
    if (b.aircraft.triangle) { const z = sp.track / 2 - 0.25, apex = V(L - 0.1, 0, 0); this.arm.add(cyl(r, V(L - 0.2, 0, 0), V(L - R - 0.02, 0, 0), paint)); for (const k of [-1, 1]) { this.arm.add(cyl(r, V(0, 0, k * z), apex, paint)); this.arm.add(cyl(r * 1.5, V(0, -0.07, k * z), V(0, 0.09, k * z), metal)); const w = wheel(0.16, 0.08); w.position.set(L * 0.42, -0.2, k * z * 0.58); this.arm.add(w); } this.arm.add(cyl(r * 0.8, V(L * 0.42, 0, -z * 0.58), V(L * 0.42, 0, z * 0.58), paint)); }
    else { this.arm.add(cyl(r, V(0.25, 0, 0), V(L - R - 0.02, 0, 0), paint)); const w = Math.max(0.09, sp.gear.noseR * 0.45); for (const k of [-1, 1]) { this.arm.add(cyl(r * 0.7, V(0.27, 0, 0), V(0.0, 0, k * w * 1.4), metal)); if (L > 3) { const q = wheel(0.15, 0.08); q.position.set(L * 0.45, -0.2, k * 0.26); this.arm.add(q); } } this.arm.add(cyl(r * 1.3, V(L * 0.78, 0, 0), V(L * 0.86, 0, 0), std('#f4f2ea'))); if (L > 3) this.arm.add(cyl(0.02, V(L * 0.45, -0.2, -0.26), V(L * 0.45, -0.2, 0.26), metal)); }
  }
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

function concrete() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d')!; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#8f918e'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const v = 138 + r() * 12; g.fillStyle = `rgb(${v + 3},${v + 2},${v - 3})`; g.fillRect(i * 256, j * 256, 256, 256); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,42,44' : '210,208,200'},${r() * 0.09})`; const q = 1 + r() * 5; g.fillRect(r() * 1024, r() * 1024, q, q); }
  for (let i = 0; i < 16; i++) { const x = r() * 1024, y = r() * 1024, q = 12 + r() * 46, k = g.createRadialGradient(x, y, 0, x, y, q); k.addColorStop(0, 'rgba(35,34,32,.2)'); k.addColorStop(1, 'rgba(35,34,32,0)'); g.fillStyle = k; g.fillRect(x - q, y - q, q * 2, q * 2); }
  g.strokeStyle = 'rgba(42,43,44,.75)'; g.lineWidth = 3; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 256, 0); g.lineTo(i * 256, 1024); g.moveTo(0, i * 256); g.lineTo(1024, i * 256); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const flat = (pts: { x: number; z: number }[]) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.z))), g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; };

export type View = 'chase' | 'top' | 'wing' | 'pov';
export class TowScene {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(48, 1, 0.1, 1500); readonly renderer: THREE.WebGLRenderer;
  private sky = new THREE.HemisphereLight('#cfe0ee', '#8a7c66', 1.0); private dyn = new THREE.Group(); private planes: AircraftMesh[] = []; private bars = new Map<string, BarMesh>(); private tug!: TugMesh; private sun: THREE.DirectionalLight; private zoneMat!: THREE.MeshBasicMaterial; private zoneFill!: THREE.MeshBasicMaterial;
  /** Arrow hanging over the parking box. */ private marker: THREE.Mesh | null = null; private markerY = 0; private plan = new THREE.Group(); private limit = new THREE.Group(); private needle!: THREE.Mesh; private gap: THREE.Line; private limitFor: Towbar | null = null; private target = V(0, 1, 0); private cam = { az: 0, el: 0.42, dist: 14 };
  view: View = 'chase'; orbit = { az: 0, el: 0, zoom: 1 }; world!: TowWorld;
  constructor(canvas: HTMLCanvasElement) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    const pm = new THREE.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.42;
    this.scene.fog = new THREE.Fog('#e6c9a8', 160, 620);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: V(-0.75, 0.2, -0.62).normalize() } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;uniform vec3 s;void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 c=mix(vec3(.93,.70,.47),vec3(.62,.72,.78),smoothstep(0.,.22,h));c=mix(c,vec3(.20,.40,.60),smoothstep(.12,.75,h));float a=max(dot(n,s),0.);c+=vec3(1.,.62,.28)*(pow(a,9.)*.32+pow(a,420.)*2.);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' })); this.scene.add(sky);
    this.scene.add(this.sky); const sun = this.sun = new THREE.DirectionalLight('#ffd9a6', 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; this.scene.add(sun, sun.target);
    const tex = concrete(); tex.repeat.set(14, 14); const apron = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 })); apron.rotation.x = -Math.PI / 2; apron.receiveShadow = true; this.scene.add(apron);
    const grass = new THREE.Mesh(new THREE.CircleGeometry(890, 48), std('#7b8450', 1)); grass.rotation.x = -Math.PI / 2; grass.position.y = -0.12; this.scene.add(grass);
    const line = new THREE.MeshBasicMaterial({ color: '#e0b02c', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); for (const [x, z, w, d] of [[0, 0, 420, 0.2], [-105, 0, 0.2, 420], [105, 0, 0.2, 420]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), line); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); m.receiveShadow = true; this.scene.add(m); }
    this.backdrop(); this.track.frustumCulled = false; this.track.visible = false; this.scene.add(this.dyn, this.plan, this.limit, this.track);
    this.gap = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false })); this.gap.frustumCulled = false; this.gap.renderOrder = 5; this.gap.visible = false; this.scene.add(this.gap);
  }
  private backdrop() {
    const cols = ['#c9c3b4', '#7f8f9a', '#b9b0a0', '#94a3a0', '#cdc6b8'], door = std('#6f7c85', 0.7), glass = std('#33414c', 0.2, 0.4);
    for (let i = 0; i < 5; i++) { const w = 58, x = (i - 2) * 72, h = 15 + (i % 3) * 4, g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 40), std(cols[i], 0.85)); b.position.y = h / 2; g.add(b); /* Half a metre in from the walls: its round end reaches below the eaves, and level with the front wall the two fought and flickered. */ const roof = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.62, w * 0.62, 39, 24, 1, false, -0.93, 1.86), std('#8b8f90', 0.7)); roof.rotation.set(Math.PI / 2, Math.PI, 0); roof.rotation.set(-Math.PI / 2, 0, 0); roof.position.y = h - w * 0.62 * Math.cos(0.93); g.add(roof); for (let k = 0; k < 6; k++) { const d = new THREE.Mesh(new THREE.BoxGeometry(w / 7, h * 0.78, 0.3), k === i ? glass : door); d.position.set((k - 2.5) * w / 6.6, h * 0.39, 20.1); g.add(d); } g.position.set(x, 0, -190); this.scene.add(g); }
    const tw = new THREE.Group(); tw.add(cyl(3, V(0, 0, 0), V(0, 34, 0), std('#d8d3c6', 0.8))); const cab = new THREE.Mesh(new THREE.CylinderGeometry(7, 5, 5, 8), glass); cab.position.y = 36; const top = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 7.6, 0.8, 8), std('#b9402f')); top.position.y = 39; tw.add(cab, top); tw.position.set(-165, 0, -165); this.scene.add(tw);
    const tree = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std('#56663f', 1), 260), m = new THREE.Matrix4(); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 260; i++) { const a = r() * Math.PI * 2, d = 300 + r() * 90, q = 6 + r() * 9; m.compose(V(Math.cos(a) * d, q * 0.45, Math.sin(a) * d), new THREE.Quaternion(), V(q * 1.3, q, q * 1.3)); tree.setMatrixAt(i, m); } this.scene.add(tree);
    for (const x of [-80, 80]) for (const z of [-110, 90]) { this.scene.add(cyl(0.25, V(x, 0, z), V(x, 24, z), std('#9aa0a4', 0.6, 0.4))); const h = new THREE.Mesh(new THREE.BoxGeometry(5, 0.7, 1), dark); h.position.set(x, 24, z); this.scene.add(h); }
  }
  load(world: TowWorld, zone: Zone | null, plan: { pose: Pose; id: string }[]) {
    this.tug?.driver.dispose(); this.danger = null; this.zoneAt = zone; this.world = world; this.dyn.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const q = m.material as THREE.MeshStandardMaterial; q.map?.dispose(); } }); this.dyn.clear(); this.plan.clear(); this.bars.clear(); this.limit.clear(); this.limitFor = null;
    this.planes = world.aircraft.map(a => { const m = new AircraftMesh(a); this.dyn.add(m.root); return m; }); for (const [k, b] of world.bars) { const m = new BarMesh(b); this.bars.set(k, m); this.dyn.add(m.root); }
    this.tug = new TugMesh(world.tug); this.dyn.add(this.tug.root);
    for (const o of world.obstacles) { const m = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d), new THREE.MeshStandardMaterial({ color: '#a9b4b8', roughness: 0.75, transparent: true, opacity: 0.5, depthWrite: false })); m.position.set(o.x, o.h / 2, o.z); m.renderOrder = 1; /* After the floor markings, so the blend order never swaps. */ this.dyn.add(m); /* A solid top edge: one-pixel lines crawl on a phone. */ const e = new THREE.Mesh(new THREE.BoxGeometry(o.w + 0.05, 0.14, o.d + 0.05), std('#46545c', 0.8)); e.position.set(o.x, o.h, o.z); this.dyn.add(e); const foot = new THREE.Mesh(new THREE.BoxGeometry(o.w + 0.05, 1, o.d + 0.05), std('#d9a520', 0.8)); foot.position.set(o.x, 0.5, o.z); this.dyn.add(foot); }
    if (zone) {
      this.zoneMat = new THREE.MeshBasicMaterial({ color: '#fff', polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); this.zoneFill = new THREE.MeshBasicMaterial({ color: '#2f79c4', transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const q = (w: number, d: number, x: number, z: number, m: THREE.Material) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.02, z); this.dyn.add(p); }, t = 0.28, { x, z, w, d } = zone;
      q(w, d, x, z, this.zoneFill); q(w + t, t, x, z - d / 2, this.zoneMat); q(w + t, t, x, z + d / 2, this.zoneMat); q(t, d, x - w / 2, z, this.zoneMat); q(t, d, x + w / 2, z, this.zoneMat);
    }
    this.marker = null; if (zone) { const r = Math.min(zone.w, zone.d) * 0.09; this.marker = new THREE.Mesh(new THREE.ConeGeometry(r, r * 2.2, 4), new THREE.MeshBasicMaterial({ color: '#2f8fe8' })); this.marker.rotation.x = Math.PI; this.markerY = Math.max(6, ...world.aircraft.map(a => a.spec.height)) + r * 1.6; this.marker.position.set(zone.x, this.markerY, zone.z); this.dyn.add(this.marker); }
    this.setPlan(plan);
    this.plan.visible = false; this.orbit = { az: 0, el: 0, zoom: 1 }; this.update(0, 0, null, true);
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
    this.track.geometry.dispose(); this.track.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  setZone(ok: boolean) { if (this.marker) this.marker.visible = !ok; this.zoneMat?.color.set(ok ? '#7dff9a' : '#ffffff'); this.zoneFill?.color.set(ok ? '#36c26a' : '#2f79c4'); }
  /** Direct the driver by hand, for a preview or a scripted moment. `look` is in his own frame. */ act: { look?: THREE.Vector3 | null; mood?: Mood | null; thumb?: boolean } | null = null;
  get driver() { return this.tug.driver; }
  /** Turn a point in the driver's frame into the world. */ seatFrame = (p: THREE.Vector3) => this.tug.root.localToWorld(p.clone().add(this.tug.seat));
  /** Pull the shadow map in tight around a point, for close-ups. */
  closeShadows(p: THREE.Vector3, r: number) { const c = this.sun.shadow.camera; this.sun.target.position.copy(p); this.sun.position.set(p.x - 75, p.y + 62, p.z - 50); if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 260; c.updateProjectionMatrix(); } }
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
    this.needle = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.02, 0.05 + R * 0.012), new THREE.MeshBasicMaterial({ color: '#fff', polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); this.needle.geometry.rotateX(-Math.PI / 2); this.needle.geometry.translate(R * 0.51, 0.07, 0); this.limit.add(this.needle);
  }
  /** Part of the canvas that no control covers, in CSS pixels, or null for all of it. The shot is centred there. */ free: { x: number; y: number; w: number; h: number } | null = null; private shift = { x: 0, y: 0 }; private size = { w: 1, h: 1 };
  /** Direction to a ground point as seen on screen, clockwise from straight ahead. */
  /** Show the pin landing on the ring instead of going through. */
  /** A hangar to look down into, instead of following the tug. */ admire: Zone | null = null;
  missPin(b: Towbar) { for (const [, m] of this.bars) if (m.b === b) m.miss(); }
  bearing(p: { x: number; z: number }) { return this.cam.az + Math.PI - Math.atan2(-(p.z - this.target.z), p.x - this.target.x); }
  resize(w: number, h: number) { this.size = { w, h }; this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 62 : 46; this.camera.updateProjectionMatrix(); }
  update(dt: number, time: number, focus: Towbar | null, snap = false) {
    const w = this.world; for (const p of this.planes) p.update(w.bars.get(p.a.id)!.caster); this.lift += ((this.portrait ? 1 : 0) - this.lift) * (snap ? 1 : 1 - Math.exp(-dt * 3)); this.sky.intensity = 1 + this.lift * 1.6; this.scene.environmentIntensity = 0.42 + this.lift * 0.35; this.brief(focus); this.tug.update(dt, time); if (this.marker) { this.marker.visible = !this.admire; this.marker.position.y = this.markerY + Math.sin(time * 2) * 0.35; this.marker.rotation.y = time * 0.8; }
    for (const [, m] of this.bars) { const b = m.b, near = Math.hypot(b.head.x - w.tug.body.pos.x, b.head.z - w.tug.body.pos.z) < b.spec.length + (w.obstacles.length ? 5 : 16); m.root.visible = !b.stowed && (b.hooked || near); if (m.root.visible) m.update(dt); }
    this.limit.visible = !!focus; if (focus) { if (this.limitFor !== focus) { this.buildLimit(focus); this.limitFor = focus; } const tri = focus.aircraft.triangle, c = tri ? focus.eye : focus.head; this.limit.position.set(c.x, 0, c.z); this.limit.rotation.y = focus.aircraft.body.yaw; this.needle.rotation.y = tri ? -focus.limit.angle : focus.limit.angle; }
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
      const r = focus.closestRing, e = focus.eye, q = w.tug.hitch(focus.hooked ? focus.end : r.end), off = Math.hypot(e.x - q.x, e.z - q.z); c = V((e.x + q.x) / 2, 0.5, (e.z + q.z) / 2); dist = Math.min(9, 3.4 + off * 1.1) * (this.camera.aspect < 1 ? 1.45 : 1); el = 1.12; az = t.yaw + ((focus.hooked ? focus.end : r.end) === 1 ? Math.PI : 0); }
    if (this.close && this.view !== 'pov') {
      // Over the driver's shoulder and down onto the rings: up the screen is forward, left is left. For the last bit it
      // looks straight down the pin, so the opening on screen is the true one.
      const b = this.close, r = b.closestRing, e = b.eye, q = w.tug.hitch(r.end); c = V((e.x + q.x) / 2, q.y, (e.z + q.z) / 2); const over = 1 - clamp((r.off - 0.12) / 0.4, 0, 1); dist = (1.3 - over * 0.62 + r.off * 1.4) * (this.camera.aspect < 1 ? 1.45 : 1); el = 1.12 + over * 0.42; az = t.yaw + (r.end === 1 ? Math.PI : 0);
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
      const s = w.tug.spec, near = this.close ? Math.max(0, Math.min(1, (1.7 - this.close.closestRing.off) / 0.6)) : 0, want = this.glance + o.az; this.lean += (near - this.lean) * (snap ? 1 : 1 - Math.exp(-dt * 3)); this.look += (want - this.look) * (snap ? 1 : 1 - Math.exp(-dt * 9));
      const eye = this.tug.seat.clone().add(V(0.1, 0.76, 0)).lerp(V(s.length / 2 - 0.42, this.tug.seat.y + 1, 0), this.lean); this.tug.root.localToWorld(eye);
      const yaw = t.yaw + this.look, pitch = -0.14 - this.lean * 0.85 - (o.el), f = heading(yaw), cp = Math.cos(pitch); this.cam.az = yaw + Math.PI; this.camera.position.copy(eye); this.camera.lookAt(eye.x + f.x * cp, eye.y + Math.sin(pitch), eye.z + f.z * cp);
    }
    { const x = free ? free.x + free.w / 2 - S.w / 2 : 0, y = free ? free.y + free.h / 2 - S.h / 2 : 0, q = snap ? 1 : 1 - Math.exp(-dt * 5); this.shift.x += (x - this.shift.x) * q; this.shift.y += (y - this.shift.y) * q; if (Math.hypot(this.shift.x, this.shift.y) > 0.5) this.camera.setViewOffset(S.w, S.h, -this.shift.x, -this.shift.y, S.w, S.h); else if (this.camera.view?.enabled) this.camera.clearViewOffset(); }
    const e = Math.max(14, Math.min(80, this.cam.dist * 1.1)), sh = this.sun.shadow.camera; this.sun.position.set(this.target.x - 75, 62, this.target.z - 50); this.sun.target.position.copy(this.target); if (Math.abs(sh.right - e) > 2) { sh.left = sh.bottom = -e; sh.right = sh.top = e; sh.near = 1; sh.far = 260; sh.updateProjectionMatrix(); }
  }
  render() { this.renderer.render(this.scene, this.camera); }
}
void rubber;
