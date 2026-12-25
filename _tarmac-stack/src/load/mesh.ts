import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Soup } from '../render/soup.ts';
import type { Door } from '../render/plane/skin.ts';
import { BELT, PLATFORM, SPECS, beltEnd, type Gate, type Kind } from './gear.ts';
import { CART } from './train.ts';
import type { Bag } from './jobs.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = V(1, 1, 1);
const PAINT = { white: '#e9e8e2', wine: '#6b1f2c', grey: '#7d8385', dark: '#25282a', steel: '#a7adaf', rubber: '#17181a', yellow: '#e8b920', deck: '#4b5052', glass: '#1b2830', lamp: '#fff4d6', red: '#b3241c', navy: '#26394a', curtain: '#5d6a6f' };
const mats = { paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.08 }), tyre: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }) };

/** Many shapes, one mesh. */
class Build {
  private s = new Soup();
  /** Box with soft edges, by its middle and size. */
  box(x: number, y: number, z: number, l: number, h: number, w: number, c: string, round = 0.03, tilt = 0) { const r = Math.min(round, l / 2.01, h / 2.01, w / 2.01); this.s.add(r > 0.008 ? new RoundedBoxGeometry(l, h, w, r > 0.045 ? 2 : 1, r) : new THREE.BoxGeometry(l, h, w), M.compose(V(x, y, z), Q.setFromAxisAngle(V(0, 0, 1), tilt), ONE), c); return this; }
  /** Round bar between two points. */
  bar(a: THREE.Vector3, b: THREE.Vector3, r: number, c: string, n = 10) { const d = b.clone().sub(a), l = d.length(); this.s.add(new THREE.CylinderGeometry(r, r, l, n), M.compose(a.clone().add(b).multiplyScalar(0.5), Q.setFromUnitVectors(V(0, 1, 0), d.divideScalar(l)), ONE), c); return this; }
  /** Wheel on a level axle. */
  wheel(x: number, y: number, z: number, r: number, w: number) { for (const [q, t, c] of [[r, w, PAINT.rubber], [r * 0.58, w + 0.015, PAINT.steel], [r * 0.2, w + 0.05, PAINT.dark]] as const) this.s.add(new THREE.CylinderGeometry(q, q, t, 22), M.compose(V(x, y, z), Q.setFromAxisAngle(V(1, 0, 0), Math.PI / 2), ONE), c); for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; for (const k of [-1, 1]) this.s.add(new THREE.CylinderGeometry(r * 0.07, r * 0.07, 0.03, 6), M.compose(V(x + Math.cos(a) * r * 0.38, y + Math.sin(a) * r * 0.38, z + k * (w / 2 + 0.012)), Q.setFromAxisAngle(V(1, 0, 0), Math.PI / 2), ONE), PAINT.dark); } return this; }
  /** Flat face with four corners. */
  face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, col: string) { const t = (v: THREE.Vector3) => v.toArray() as [number, number, number]; this.s.quad(t(a), t(b), t(c), t(d), col); this.s.quad(t(d), t(c), t(b), t(a), col); return this; }
  done(m = mats.paint) { const q = new THREE.Mesh(this.s.geometry(), m); q.castShadow = q.receiveShadow = true; return q; }
}
/** Words painted on a flat plate, facing +z unless turned. */
export function sign(text: string, w: number, h: number, ink: string, back: string | null = null, font = 700) {
  const c = document.createElement('canvas'), k = 512 / w; c.width = 512; c.height = Math.max(16, Math.round(h * k)); const g = c.getContext('2d')!; if (back) { g.fillStyle = back; g.fillRect(0, 0, c.width, c.height); } g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${font} ${Math.round(c.height * 0.72)}px "B612","Segoe UI",sans-serif`; g.fillText(text, 256, c.height * 0.54, 490);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: !back, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}
const both = (root: THREE.Object3D, text: string, w: number, h: number, x: number, y: number, z: number, ink: string, back: string | null = null) => { for (const k of [1, -1]) { const m = sign(text, w, h, ink, back); m.position.set(x, y, k * z); if (k < 0) m.rotation.y = Math.PI; root.add(m); } };

/** Front wheels steer, all wheels roll. */
class Wheels {
  readonly front: THREE.Group[] = []; private roll: THREE.Object3D[] = []; private a = 0;
  constructor(root: THREE.Group, private kind: Kind, width: number) { const s = SPECS[kind]; for (const x of [1, -1]) for (const z of [-1, 1]) { const g = new THREE.Group(), m = new Build().wheel(0, 0, 0, s.wheelR, width).done(mats.tyre); g.position.set((s.axle ?? 0) + x * s.wheelbase / 2, s.wheelR, z * s.track / 2); g.add(m); this.roll.push(m); if (x > 0) this.front.push(g); root.add(g); } }
  update(dt: number, v: number, steer: number) { this.a -= v * dt / SPECS[this.kind].wheelR; for (const m of this.roll) m.rotation.z = this.a; for (const g of this.front) g.rotation.y = steer; }
}
/** Something the player drives. `lift` is the height of the belt end or of the box floor. */
export interface Rig { root: THREE.Group; seat: THREE.Vector3; eye: THREE.Vector3; update(dt: number, v: number, steer: number, brake: boolean): void }
const tail = (b: Build, x: number, y: number, z: number) => { for (const k of [-1, 1]) b.box(x, y, k * z, 0.03, 0.09, 0.16, PAINT.red, 0.01); };

const beltPicture = () => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#1d1f20'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#34383a'; for (let i = 0; i < 4; i++) g.fillRect(i * 16, 0, 5, 64); g.fillStyle = '#4b5052'; g.fillRect(0, 0, 3, 64); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
export class LoaderMesh implements Rig {
  readonly root = new THREE.Group(); readonly seat = V(0.55, 0.95, -0.66); readonly eye = V(0.5, 1.82, -0.66); private wheels: Wheels; private boom = new THREE.Group(); private rail = new THREE.Group(); private tex = beltPicture(); private rams: THREE.Mesh[] = []; private chocks: THREE.Mesh;
  h = BELT.low; /** Handrail, 0 folded to 1 up. */ railUp = 0; run = 0; chocked = false; private shownRail = 0;
  constructor() {
    const b = new Build(), L = BELT.length;
    // A low deck: engine at the back left, the driver ahead of it, and the belt down the right side.
    b.box(0, 0.52, 0, 6.1, 0.24, 1.9, PAINT.white, 0.05).box(0, 0.38, 0, 5.4, 0.12, 0.9, PAINT.dark).box(-1.75, 0.86, -0.66, 1.9, 0.48, 0.7, PAINT.white, 0.07).box(-1.75, 0.8, -1.02, 1.5, 0.05, 0.02, PAINT.wine, 0).box(2.45, 0.74, -0.62, 1.1, 0.26, 0.76, PAINT.white, 0.06);
    for (let i = 0; i < 6; i++) b.box(-2.35 + i * 0.12, 1.105, -0.66, 0.05, 0.012, 0.5, PAINT.dark, 0);
    b.box(0.5, 0.79, -0.66, 0.5, 0.3, 0.52, PAINT.dark, 0.05).box(0.27, 1.2, -0.66, 0.1, 0.5, 0.48, PAINT.dark, 0.04, 0.12).bar(V(1.5, 0.75, -0.66), V(1.13, 1.33, -0.66), 0.025, PAINT.dark); b.box(1.72, 0.92, -0.66, 0.2, 0.5, 0.62, PAINT.white, 0.05);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.016, 8, 24), new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.6 })); wheel.position.set(1.11, 1.36, -0.66); wheel.rotation.set(0, Math.PI / 2, 0); wheel.rotateX(-0.55); this.root.add(wheel);
    for (const k of [-1, 1]) { b.box(3.08, 0.5, k * 0.78, 0.06, 0.1, 0.18, PAINT.lamp, 0.02).box(0, 0.665, k * 0.9, 5.6, 0.03, 0.09, PAINT.yellow, 0); } tail(b, -3.07, 0.52, 0.8); b.box(3.1, 0.36, 0, 0.1, 0.12, 1.8, PAINT.rubber, 0.04);
    b.bar(V(-0.9, 1.1, -0.98), V(-0.9, 1.75, -0.98), 0.02, PAINT.dark).box(-0.9, 1.8, -0.98, 0.09, 0.1, 0.09, '#e0851a', 0.03); this.root.add(b.done()); this.wheels = new Wheels(this.root, 'loader', 0.24); both(this.root, "JACOB'S", 1.2, 0.2, -1.75, 0.95, 1.018, PAINT.wine);
    // The belt frame, hung on its foot.
    this.boom.position.set(BELT.foot.x, BELT.foot.y, BELT.z); this.root.add(this.boom); const f = new Build(), w = BELT.frame / 2;
    for (const k of [-1, 1]) f.box(L / 2, -0.09, k * (w - 0.05), L, 0.19, 0.1, PAINT.white, 0.02).box(L / 2, 0.02, k * (w - 0.05), L, 0.05, 0.05, PAINT.steel, 0.01); f.box(L / 2, -0.12, 0, L - 0.3, 0.08, 0.6, PAINT.deck, 0).box(L - 0.02, -0.09, 0, 0.1, 0.17, BELT.frame + 0.06, PAINT.rubber, 0.04).box(0.03, -0.09, 0, 0.1, 0.17, BELT.frame, PAINT.dark, 0.04).box(L / 2 - 0.4, -0.09, -w - 0.005, 5.6, 0.07, 0.012, PAINT.wine, 0); for (const e of [0.06, L - 0.09]) f.bar(V(e, -0.03, -BELT.width / 2), V(e, -0.03, BELT.width / 2), 0.05, PAINT.steel, 14); this.boom.add(f.done());
    this.tex.repeat.set(L / 0.6, 1); const top = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.12, BELT.width).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.9 })); top.position.set(L / 2, 0.022, 0); top.receiveShadow = true; this.boom.add(top);
    const r = new Build(); for (let i = 0; i <= 4; i++) r.bar(V(1.6 + i * 1.3, 0, 0), V(1.6 + i * 1.3, 0.95, 0), 0.02, PAINT.yellow); for (const y of [0.5, 0.95]) r.bar(V(1.6, y, 0), V(6.8, y, 0), 0.022, PAINT.yellow); this.rail.position.set(0, 0, -w - 0.03); this.rail.add(r.done()); this.boom.add(this.rail);
    for (const k of [-1, 1]) { const m = new Build().bar(V(0, 0, 0), V(0, 1, 0), 0.05, PAINT.dark).done(); m.userData.k = k; this.rams.push(m); this.root.add(m); }
    const c = new Build(); for (const x of [-1, 1]) for (const e of [-1, 1]) c.box(x * 0 - SPECS.loader.wheelbase / 2 + e * 0.42, 0.09, x * 0.92, 0.2, 0.17, 0.2, PAINT.yellow, 0.03, e * -0.35); this.chocks = c.done(); this.root.add(this.chocks);
  }
  /** A place on the belt, `s` metres from its foot. */
  on(s: number, out = V()) { const a = Math.asin((this.h - BELT.foot.y) / BELT.length); return out.set(BELT.foot.x + Math.cos(a) * s, BELT.foot.y + Math.sin(a) * s + 0.03, BELT.z); }
  update(dt: number, v: number, steer: number) {
    this.wheels.update(dt, v, steer); const a = Math.asin((this.h - BELT.foot.y) / BELT.length); this.boom.rotation.z = a; this.shownRail += (this.railUp - this.shownRail) * (1 - Math.exp(-dt * 5)); this.rail.rotation.x = (1 - this.shownRail) * 1.52; this.rail.position.y = 0.02 + (1 - this.shownRail) * 0.05; this.tex.offset.x -= this.run * BELT.speed * dt / 0.6; this.chocks.visible = this.chocked;
    for (const m of this.rams) { const k = m.userData.k as number, p = V(-0.6, 0.6, BELT.z + k * 0.3), e = this.on(4.6).setZ(BELT.z + k * 0.3); e.y -= 0.16; const d = e.clone().sub(p), l = Math.max(0.05, d.length()); m.position.copy(p); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.divideScalar(l)); m.scale.set(1, l, 1); }
  }
}

export class TugRig implements Rig {
  readonly root = new THREE.Group(); readonly seat = V(-0.42, 0.93, -0.02); readonly eye = V(-0.35, 1.7, -0.02); private wheels: Wheels;
  constructor() {
    const b = new Build(); b.box(0.72, 0.66, 0, 1.42, 0.62, 1.3, PAINT.wine, 0.1).box(-0.75, 0.52, 0, 1.4, 0.34, 1.42, PAINT.wine, 0.07).box(-1.28, 0.8, 0, 0.36, 0.3, 1.4, PAINT.wine, 0.07).box(0, 0.36, 0, 2.7, 0.16, 1.0, PAINT.dark).box(1.44, 0.44, 0, 0.12, 0.3, 1.4, PAINT.dark, 0.05).box(-1.46, 0.44, 0, 0.1, 0.26, 1.4, PAINT.dark, 0.04);
    for (let i = 0; i < 6; i++) b.box(1.44, 0.63 + i * 0.05, 0, 0.02, 0.018, 0.8, PAINT.dark, 0); for (const k of [-1, 1]) { b.box(1.44, 0.8, k * 0.54, 0.05, 0.13, 0.15, PAINT.lamp, 0.03); for (const x of [-1, 1]) b.box(x * SPECS.tug.wheelbase / 2, 0.72, k * 0.7, 0.86, 0.05, 0.2, PAINT.dark, 0.02); } tail(b, -1.47, 0.82, 0.55);
    b.box(-0.45, 0.79, 0, 0.5, 0.18, 1.1, PAINT.dark, 0.05).box(-0.74, 1.1, 0, 0.1, 0.48, 1.1, PAINT.dark, 0.05, 0.14).bar(V(0.1, 0.9, -0.02), V(0.0, 1.22, -0.02), 0.025, PAINT.dark); b.bar(V(-1.2, 0.95, -0.6), V(-1.2, 1.48, -0.6), 0.02, PAINT.dark).box(-1.2, 1.52, -0.6, 0.09, 0.1, 0.09, '#e0851a', 0.03); b.box(-1.52, 0.42, 0, 0.2, 0.08, 0.14, PAINT.steel, 0.02); this.root.add(b.done());
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.016, 8, 24), new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.6 })); w.position.set(-0.01, 1.24, -0.02); w.rotation.set(0, Math.PI / 2, 0); w.rotateX(-0.7); this.root.add(w); this.wheels = new Wheels(this.root, 'tug', 0.22); both(this.root, "JACOB'S", 0.8, 0.16, 0.75, 0.78, 0.655, '#efe7d2');
  }
  update(dt: number, v: number, steer: number) { this.wheels.update(dt, v, steer); }
}

const TOTE: Record<Bag['kind'], { l: number; h: number; w: number; colors: string[] }> = { case: { l: 0.7, h: 0.3, w: 0.46, colors: ['#20262c', '#7a2230', '#24476b', '#4c5a3c', '#8d8f8c'] }, duffel: { l: 0.74, h: 0.32, w: 0.36, colors: ['#3c4a2c', '#1f2f4d', '#5a3a22'] }, skis: { l: 1.75, h: 0.14, w: 0.26, colors: ['#14171a', '#8a1f26'] }, box: { l: 0.55, h: 0.4, w: 0.42, colors: ['#a67c4d'] } };
/** One bag, lying as it rides on the belt. */
export function bagMesh(b: Bag, i: number) { const t = TOTE[b.kind], q = new Build(), c = t.colors[i % t.colors.length]; q.box(0, t.h / 2, 0, t.l, t.h, t.w, c, b.kind === 'duffel' ? 0.14 : b.kind === 'box' ? 0.012 : 0.05); if (b.kind === 'case') { q.box(0, t.h / 2, t.w / 2 + 0.012, 0.2, 0.05, 0.03, '#111', 0.01); for (const k of [-0.2, 0, 0.2]) q.box(k, t.h + 0.002, 0, 0.03, 0.01, t.w * 0.86, '#15181a', 0); } if (b.kind === 'duffel') q.box(0, t.h + 0.03, 0, 0.26, 0.03, 0.05, '#111', 0.01); if (b.kind === 'box') q.box(0, t.h + 0.001, 0, t.l, 0.006, 0.06, '#d8c39a', 0); q.box(t.l * 0.36, t.h + 0.012, 0.03, 0.05, 0.012, 0.2, '#f4f2ea', 0); return q.done(); }

/** A covered bag cart, curtains drawn back on both sides. */
export class CartMesh {
  readonly root = new THREE.Group(); private tongue = new THREE.Group(); readonly bags: THREE.Mesh[] = [];
  constructor(n: number, load: { bag: Bag; i: number }[]) {
    const b = new Build(), L = CART.length, W = CART.width, H = CART.height, f = CART.floor; b.box(0, f - 0.05, 0, L, 0.1, W, PAINT.grey, 0.02).box(0, H - 0.03, 0, L, 0.06, W, PAINT.white, 0.02).box(0, f - 0.14, 0, L - 0.4, 0.1, 0.5, PAINT.dark, 0);
    for (const x of [-1, 1]) { b.box(x * (L / 2 - 0.02), (f + H) / 2, 0, 0.04, H - f, W - 0.02, PAINT.navy, 0); for (const z of [-1, 1]) { b.box(x * (L / 2 - 0.04), (f + H) / 2, z * (W / 2 - 0.04), 0.07, H - f, 0.07, PAINT.steel, 0.01); for (let i = 0; i < 4; i++) b.box(x * (L / 2 - 0.12 - i * 0.055), (f + H) / 2, z * (W / 2 - 0.02 - (i % 2) * 0.03), 0.05, H - f - 0.08, 0.03, i % 2 ? '#c9503a' : '#a93f2d', 0.012); } }
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.wheel(x * CART.base / 2, 0.2, z * (W / 2 - 0.16), 0.2, 0.12); this.root.add(b.done()); const no = sign(String(n), 0.3, 0.3, '#f4f2ea'); no.position.set(-L / 2 - 0.004, 1.3, 0); no.rotation.y = -Math.PI / 2; this.root.add(no);
    const t = new Build().bar(V(0, 0.32, -0.25), V(CART.tongue - 0.1, 0.38, 0), 0.028, PAINT.yellow).bar(V(0, 0.32, 0.25), V(CART.tongue - 0.1, 0.38, 0), 0.028, PAINT.yellow).box(CART.tongue - 0.03, 0.38, 0, 0.16, 0.05, 0.12, PAINT.steel, 0.02).done(); this.tongue.add(t); this.tongue.position.x = CART.base / 2; this.root.add(this.tongue);
    // Stacked across the floor, three layers at most.
    load.forEach(({ bag, i }, k) => { const m = bagMesh(bag, i), long = bag.kind === 'skis'; m.position.set(long ? 0 : -1 + (k % 3) * 0.95, f + (long ? 0.72 : Math.floor(k / 3) * 0.34), long ? 0.5 : (Math.floor(k / 3) % 2 ? 0.1 : -0.08)); m.rotation.y = long ? 0 : ((k * 7) % 5 - 2) * 0.06; this.bags.push(m); this.root.add(m); });
  }
  set steer(a: number) { this.tongue.rotation.y = a; }
}

export class CaterMesh implements Rig {
  readonly root = new THREE.Group(); readonly seat = V(3.0, 1.12, -0.6); readonly eye = V(3.12, 1.86, -0.6); private wheels: Wheels; private box = new THREE.Group(); private plate = new THREE.Group(); private slider = new THREE.Group(); private bars: THREE.Mesh[] = []; private legs: THREE.Group[] = []; private shown = 0; private cab: THREE.Group;
  h = PLATFORM.low; slide = 0; /** Stabilizers, 0 up to 1 down. */ down = 0; /** Trolleys on the platform, by how far along they are: 0 in the box, 1 through the door. */ readonly trolleys: THREE.Mesh[] = [];
  constructor() {
    const b = new Build(), W = 2.4; b.box(-0.2, 0.72, 0, 7.6, 0.26, 0.95, PAINT.dark, 0.02).box(-0.9, 0.98, 0, 5.9, 0.1, 2.2, PAINT.grey, 0.02);
    for (const k of [-1, 1]) b.box(0.2, 0.55, k * 0.95, 1.3, 0.4, 0.4, PAINT.steel, 0.06).box(-2.2, 1.0, k * 1.0, 1.3, 0.05, 0.42, PAINT.dark, 0.02); tail(b, -3.98, 0.8, 0.95); b.box(-3.95, 0.55, 0, 0.12, 0.16, 2.2, PAINT.yellow, 0.03); this.root.add(b.done());
    // Low cab-over, so the platform passes above its roof.
    const c = new Build(); c.box(3.12, 0.78, 0, 1.75, 0.62, W - 0.06, PAINT.white, 0.1).box(3.05, 2.21, 0, 1.6, 0.1, W - 0.12, PAINT.white, 0.04).box(2.3, 1.6, 0, 0.08, 1.2, W - 0.14, PAINT.white, 0.02).box(3.97, 0.55, 0, 0.12, 0.28, W - 0.02, PAINT.dark, 0.05).box(3.99, 0.98, 0, 0.03, 0.14, 1.3, PAINT.dark, 0.01);
    for (const k of [-1, 1]) { c.box(4.0, 0.82, k * 0.93, 0.05, 0.16, 0.26, PAINT.lamp, 0.03).bar(V(3.95, 1.1, k * 1.12), V(3.72, 2.18, k * 1.08), 0.04, PAINT.white).bar(V(2.95, 1.1, k * 1.14), V(2.95, 2.18, k * 1.1), 0.03, PAINT.white).bar(V(3.8, 1.65, k * 1.12), V(3.95, 1.7, k * 1.36), 0.015, PAINT.dark).box(3.95, 1.62, k * 1.38, 0.05, 0.36, 0.18, PAINT.dark, 0.03); } c.box(3.0, 0.98, -0.6, 0.5, 0.2, 0.5, PAINT.dark, 0.05).box(2.72, 1.35, -0.6, 0.1, 0.6, 0.48, PAINT.dark, 0.04).box(3.66, 1.16, 0, 0.3, 0.2, W - 0.3, PAINT.dark, 0.05); this.cab = new THREE.Group(); this.cab.add(c.done()); this.root.add(this.cab);
    const glass = new THREE.MeshStandardMaterial({ color: '#0e1a20', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }), pane = (a: THREE.Vector3, d: THREE.Vector3[]) => { const g = new THREE.BufferGeometry().setFromPoints([a, d[0], d[1], a, d[1], d[2]]); g.computeVertexNormals(); const m = new THREE.Mesh(g, glass); m.renderOrder = 1; this.cab.add(m); }; pane(V(3.95, 1.1, -1.1), [V(3.95, 1.1, 1.1), V(3.72, 2.16, 1.06), V(3.72, 2.16, -1.06)]); for (const k of [-1, 1]) pane(V(2.34, 1.1, k * 1.15), [V(3.94, 1.1, k * 1.15), V(3.71, 2.16, k * 1.1), V(2.34, 2.16, k * 1.1)]);
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.017, 8, 24), new THREE.MeshStandardMaterial({ color: '#111' })); w.position.set(3.5, 1.38, -0.6); w.rotation.set(0, Math.PI / 2, 0); w.rotateX(-0.75); this.cab.add(w); this.wheels = new Wheels(this.root, 'cater', 0.28);
    const x = new Build(); x.box(-0.95, 0.05, 0, 6.1, 0.12, W, PAINT.steel, 0.02).box(-0.95, 2.35, 0, 6.1, 0.08, W, PAINT.white, 0.03).box(-3.97, 1.2, 0, 0.06, 2.3, W, PAINT.white, 0.02); for (const k of [-1, 1]) x.box(-0.95, 1.2, k * (W / 2 - 0.03), 6.1, 2.26, 0.06, PAINT.white, 0.02).box(-0.95, 0.34, k * (W / 2 + 0.003), 6.05, 0.16, 0.008, PAINT.wine, 0).box(2.08, 1.2, k * 0.92, 0.06, 2.3, 0.52, PAINT.white, 0.02); x.box(2.08, 2.18, 0, 0.06, 0.3, 1.4, PAINT.white, 0.02).box(-1, 0.13, 0, 5.8, 0.02, 2.2, '#5b5f60', 0); this.box.add(x.done()); both(this.box, 'RIMROCK CATERING', 4.6, 0.52, -0.95, 1.45, W / 2 + 0.006, PAINT.wine);
    // Platform: hinged at the box, standing up while the box is low.
    const L = PLATFORM.x - PLATFORM.back, p = new Build(); p.box(L / 2, -0.05, 0, L, 0.1, PLATFORM.half * 2, PAINT.steel, 0.02).box(L - 0.02, -0.05, 0, 0.06, 0.13, PLATFORM.half * 2, PAINT.yellow, 0.02); for (const k of [-1, 1]) { for (let i = 0; i <= 3; i++) p.bar(V(0.1 + i * (L - 0.2) / 3, 0, k * 1.1), V(0.1 + i * (L - 0.2) / 3, 1.05, k * 1.1), 0.02, PAINT.yellow); for (const y of [0.5, 1.05]) p.bar(V(0.1, y, k * 1.1), V(L - 0.1, y, k * 1.1), 0.022, PAINT.yellow); } this.plate.add(p.done()); this.plate.position.set(PLATFORM.back, 0.12, 0); this.box.add(this.plate);
    const s = new Build(), R = PLATFORM.reach + 0.1; s.box(-R / 2, 0.02, 0, R, 0.035, PLATFORM.bridge * 2, '#9aa0a2', 0.01).box(-0.02, 0.012, 0, 0.05, 0.05, PLATFORM.bridge * 2, PAINT.rubber, 0.015); for (const k of [-1, 1]) for (const y of [0.5, 0.98]) s.bar(V(-R, y, k * 0.52), V(-0.12, y, k * 0.52), 0.016, PAINT.yellow); for (const k of [-1, 1]) s.bar(V(-0.12, 0, k * 0.52), V(-0.12, 0.98, k * 0.52), 0.016, PAINT.yellow); this.slider.add(s.done()); this.plate.add(this.slider); this.root.add(this.box);
    for (const k of [-1, 1]) for (const e of [-1, 1]) { const m = new Build().box(0, 0, 0, 1, 0.1, 0.07, PAINT.steel, 0.01).done(); m.userData = { k, e }; this.bars.push(m); this.root.add(m); }
    for (const X of [1.95, -3.4]) for (const k of [-1, 1]) { const g = new THREE.Group(); g.add(new Build().bar(V(0, 0, 0), V(0, 0.62, 0), 0.045, PAINT.steel).box(0, 0.02, 0, 0.26, 0.04, 0.26, PAINT.dark, 0.01).done()); g.position.set(X, 0, k * 1.08); this.legs.push(g); this.root.add(g); }
    for (let i = 0; i < 4; i++) { const m = new Build().box(0, 0.55, 0, 0.8, 0.9, 0.3, '#c3c8c9', 0.02).box(0, 0.55, 0.153, 0.7, 0.78, 0.006, '#aab0b1', 0).box(0.405, 0.6, 0, 0.012, 0.5, 0.22, PAINT.wine, 0).wheel(0.3, 0.06, 0, 0.06, 0.2).wheel(-0.3, 0.06, 0, 0.06, 0.2).done(); m.visible = false; this.trolleys.push(m); this.box.add(m); }
  }
  /** Put a trolley somewhere between the box (0) and the inside of the aircraft (1). */
  trolley(i: number, u: number, side = 0) { const m = this.trolleys[i]; m.visible = u > 0 && u < 1; m.position.set(1.2 + u * (PLATFORM.x + this.slide - 1.2 + 0.75), 0.14, side); }
  update(dt: number, v: number, steer: number) {
    this.wheels.update(dt, v, steer); this.box.position.y = this.h - 0.12; const flat = THREE.MathUtils.smoothstep(this.h, 2.26, 2.4); this.plate.rotation.z = (1 - flat) * 1.55; this.slider.position.x = PLATFORM.x - PLATFORM.back + this.slide; this.slider.visible = flat > 0.5; this.shown += (this.down - this.shown) * (1 - Math.exp(-dt * 4)); for (const g of this.legs) g.position.y = (1 - this.shown) * 0.34;
    const y0 = 1.04, y1 = this.h - 0.14, rise = Math.max(0.02, y1 - y0), l = 4.4, run = Math.sqrt(Math.max(0.5, l * l - rise * rise)); for (const m of this.bars) { const { k, e } = m.userData as { k: number; e: number }; m.visible = rise > 0.08; m.position.set(-1, (y0 + y1) / 2, k * 0.8 + e * 0.04); m.scale.x = l; m.rotation.z = e * Math.atan2(rise, run); }
  }
}

const INSIDE = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, k = g.createLinearGradient(0, 0, 0, 128); k.addColorStop(0, '#5b5a52'); k.addColorStop(0.25, '#2b2c2a'); k.addColorStop(0.8, '#1b1c1b'); k.addColorStop(1, '#4c4d49'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff3cf'; g.fillRect(34, 8, 60, 6); g.strokeStyle = '#0006'; g.lineWidth = 3; for (const x of [28, 64, 100]) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 118); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
/** An open door on the side of an aircraft: a dark, lit room behind the skin, and for a cabin door the leaf that has swung out beside it. */
export function openDoor(g: Pick<Gate, 'door' | 'skin' | 'side'>) {
  const { door, skin, side } = g, group = new THREE.Group(), hold = door.h < 1.4, w = door.w - 0.06, h = door.h - 0.06;
  const sheet = (d0: number, wide: number, tall: number, off: number, mat: THREE.Material) => { const nx = 4, ny = 10, pos: number[] = [], uv: number[] = [], ix: number[] = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const d = d0 + (i / nx - 0.5) * wide, y = door.y + (j / ny - 0.5) * tall, a = skin.angle([d, y]), p = skin.point(d, a, off); pos.push(p.x, p.y, p.z * side); uv.push(i / nx, j / ny); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1; ix.push(a, b, c, b, c + 1, c); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); return new THREE.Mesh(q, mat); };
  const room = sheet(door.d, w, h, 0.018, new THREE.MeshBasicMaterial({ map: INSIDE(), side: THREE.DoubleSide })); group.add(room);
  if (!hold) { const leaf = sheet(door.d - door.w - 0.12, w, h, 0.16, new THREE.MeshStandardMaterial({ color: '#d9dcdc', roughness: 0.5, side: THREE.DoubleSide })); leaf.castShadow = true; group.add(leaf); } return group;
}
/** A band round a door that shows from afar which one is meant. */
export function doorMark(g: Gate) { const { door: q, skin, side } = g, group = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: '#f7c61e', side: THREE.DoubleSide }), t = 0.07, strip = (d: number, y: number, w: number, h: number) => { const pos: number[] = [], ix: number[] = [], n = Math.max(1, Math.ceil(h / 0.15)); for (let j = 0; j <= n; j++) for (const i of [-0.5, 0.5]) { const e = d + i * w, v = y + (j / n - 0.5) * h, p = skin.point(e, skin.angle([e, v]), 0.03); pos.push(p.x, p.y, p.z * side); } for (let j = 0; j < n; j++) { const a = j * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setIndex(ix); group.add(new THREE.Mesh(b, mat)); }; for (const k of [-1, 1]) { strip(q.d + k * (q.w / 2 + 0.05), q.y, t, q.h + 0.17); strip(q.d, q.y + k * (q.h / 2 + 0.05), q.w + 0.17, t); } return group; }
export const freed = (o: THREE.Object3D) => o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); const k = m.material as THREE.MeshStandardMaterial; if (k !== mats.paint && k !== mats.tyre) { k.map?.dispose(); k.dispose(); } });
export type { Door }; export { beltEnd };
