import * as THREE from 'three';
import { AIRCRAFT, collisionParts, heading } from '../engine/index.ts';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { standing } from '../render/car-park.ts';
import { bodyAt, drawCar, paneMesh, polish } from '../render/cars.ts';
import { Soup } from '../render/soup.ts';
import { GATE, LOT, SEAT, dice, ground, settle, type Block, type P } from './place.ts';

/** What else is about: the rocks on the Rims, a jackrabbit, and the evening departure. In the airport's frame. */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mat = (color: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness });

/** Slabs of rimrock sandstone. The big one is for sitting on. */
function rocks() {
  const g = new THREE.Group(), r = dice(12), slab = (x: number, z: number, w: number, h: number, d: number, yaw: number, col: string, sink = 0.08) => { const q = new THREE.BoxGeometry(w, h, d, 9, 4, 7), p = q.attributes.position, s = dice(Math.floor(w * 100 + x * -31)); const bump = Array.from({ length: 6 }, () => [s() * 5, s() * 5, s() * 7]); for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), e = Math.abs(a) / (w / 2), f = Math.abs(c) / (d / 2), k = 1 - 0.16 * (e * f) ** 3 - 0.05 * (b > 0 ? 1 : 0); let n = 0; for (const [u, v, o] of bump) n += Math.sin(a * u + c * v + b * 9 + o); n /= 6; p.setXYZ(i, a * k + n * 0.05, b + n * 0.045 - (b > 0 ? (e ** 4 + f ** 4) * h * 0.08 : 0), c * k + n * 0.06); } q.computeVertexNormals();
    const c = new Float32Array(p.count * 3), base = new THREE.Color(col), t = new THREE.Color(); for (let i = 0; i < p.count; i++) { t.copy(base).multiplyScalar(0.86 + 0.2 * Math.sin(p.getY(i) * 34 + p.getX(i) * 0.8) * 0.5 + (r() - 0.5) * 0.1); c.set([t.r, t.g, t.b], i * 3); } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })); m.position.set(x, ground(x, z) + h / 2 - sink, z); m.rotation.y = yaw; m.castShadow = m.receiveShadow = true; g.add(m); return m; };
  slab(SEAT.x, SEAT.z - 0.35, 2.5, 0.62, 1.15, 0.12, '#cfae7e'); slab(SEAT.x - 2.3, SEAT.z - 0.9, 1.7, 0.42, 1.2, -0.3, '#c4a072'); slab(SEAT.x + 2.6, SEAT.z + 0.2, 1.5, 0.36, 1, 0.5, '#d3b588', 0.1); slab(SEAT.x + 4.6, SEAT.z - 1.6, 1.1, 0.3, 0.9, 1, '#bd9868'); slab(SEAT.x - 4.6, SEAT.z - 1.2, 1.9, 0.75, 1.3, 0.8, '#c9a878'); return g;
}
/** The line crew's own cars, nose to the fence, for somebody who walks between them. */
function crewCars() {
  const s = new Soup(), panes = new Soup(); for (const [i, c] of LOT.entries()) { const kind = i === 3 ? 'sedan' : 'pickup'; drawCar(s, standing(ground, { ...c, kind }), i ? bodyAt(kind, c.x, c.z) : 'work', c.paint, 2, panes, c.low); }
  const m = polish(new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true }))); m.castShadow = m.receiveShadow = true; m.add(paneMesh(panes)); return m;
}
class Rabbit {
  readonly root = new THREE.Group(); at: P; private yaw = 1; private run = 0; private t = 0; private ears: THREE.Object3D[] = []; private goal: P | null = null; private body = new THREE.Group();
  constructor(at: P) { this.at = { ...at }; const f = mat('#a08d72'), l = mat('#cdbfa6'), d = mat('#2a2320'), b = this.body, ball = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m: THREE.Material) => { const q = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), m); q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.castShadow = true; b.add(q); return q; };
    ball(-0.04, 0.15, 0, 0.17, 0.115, 0.09, f); ball(-0.12, 0.14, 0, 0.115, 0.125, 0.1, f); ball(0.15, 0.27, 0, 0.068, 0.056, 0.047, f); ball(0.1, 0.2, 0, 0.06, 0.09, 0.055, f); ball(-0.235, 0.15, 0, 0.035, 0.035, 0.03, mat('#f2efe8')); for (const z of [-1, 1]) { ball(0.17, 0.285, z * 0.04, 0.012, 0.012, 0.008, d); ball(0.11, 0.06, z * 0.035, 0.022, 0.08, 0.018, l); ball(-0.08, 0.035, z * 0.065, 0.1, 0.03, 0.026, l); const e = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), f), tip = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), d); m.scale.set(0.017, 0.085, 0.026); m.position.y = 0.075; tip.scale.set(0.013, 0.02, 0.016); tip.position.y = 0.148; m.castShadow = true; e.add(m, tip); e.position.set(0.125, 0.31, z * 0.024); e.rotation.set(z * 0.18, 0, 0.22); b.add(e); this.ears.push(e); } ball(0.215, 0.262, 0, 0.012, 0.01, 0.012, mat('#7a5a4e')); this.root.add(b); }
  update(dt: number, you: P, blocks: Block[]) {
    this.t += dt; const d = Math.hypot(you.x - this.at.x, you.z - this.at.z); if (!this.goal && d < 7) { const a = Math.atan2(this.at.z - you.z, this.at.x - you.x) + (Math.random() - 0.5) * 0.9, l = 12 + Math.random() * 8; this.goal = settle({ x: this.at.x + Math.cos(a) * l, z: this.at.z + Math.sin(a) * l }, blocks, 0.3); }
    if (this.goal) { const x = this.goal.x - this.at.x, z = this.goal.z - this.at.z, l = Math.hypot(x, z); if (l < 0.3) this.goal = null; else { const to = Math.atan2(-z, x); this.yaw += Math.atan2(Math.sin(to - this.yaw), Math.cos(to - this.yaw)) * Math.min(1, dt * 9); const v = Math.min(6.5, 1.5 + l); this.at.x += x / l * v * dt; this.at.z += z / l * v * dt; this.run += dt * 3.1; } }
    const hop = this.goal ? Math.abs(Math.sin(this.run * Math.PI)) : 0, s = this.goal ? Math.cos(this.run * Math.PI) * Math.sign(Math.sin(this.run * Math.PI)) : 0; this.root.position.set(this.at.x, ground(this.at.x, this.at.z) + hop * 0.24, this.at.z); this.root.rotation.y = this.yaw; this.body.rotation.z = s * 0.3; this.ears.forEach((e, i) => { e.rotation.z = (this.goal ? 0.9 : 0.22) + Math.sin(this.t * (2.1 + i) + i * 2) * 0.07; });
  }
}
/** The last Dash 8 of the day, climbing out past the Rims with its lights on. */
class Departure {
  readonly root = new THREE.Group(); private t = -1; private strobe: THREE.Sprite[] = []; private lamp!: THREE.Sprite; static readonly LAST = 46;
  constructor() { const s = new Soup(); for (const p of collisionParts(AIRCRAFT.q400)) if (!/propeller|gear/.test(p.name)) try { s.add(new ConvexGeometry(p.points.map(v => V(v.x, v.y, v.z))), new THREE.Matrix4(), /fin/.test(p.name) ? '#1f5a4a' : '#d9d7de'); } catch { /* too flat to be a solid */ } this.root.add(new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 })));
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 0, 32, 32, 32); f.addColorStop(0, '#fff'); f.addColorStop(0.16, 'rgba(255,255,255,.8)'); f.addColorStop(0.4, 'rgba(255,255,255,.14)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c), lamp = (x: number, y: number, z: number, col: string, k: number) => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, color: col, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); q.position.set(x, y, z); q.scale.setScalar(k); this.root.add(q); return q; };
    lamp(2, 5, 14.4, '#38ff7a', 5); lamp(2, 5, -14.4, '#ff3a30', 5); this.strobe = [lamp(2, 5.1, 14.6, '#fff', 13), lamp(2, 5.1, -14.6, '#fff', 13), lamp(0, 1, 0, '#ff3a2a', 10)]; this.lamp = lamp(12, 2.4, 0, '#fff4da', 20); this.root.visible = false; }
  /** `north`: along the runway and up, for whoever looks out of the building, instead of past the rocks. */ private north = false;
  go(north = false) { this.t = 0; this.north = north; } get flying() { return this.t >= 0; }
  private blink() { const k = this.t % 1.2; this.strobe[0].visible = this.strobe[1].visible = k < 0.07 || k > 0.16 && k < 0.22; this.strobe[2].visible = this.t % 1.1 < 0.12; }
  /** Returns how near it sounds, 0 to 1. */
  update(dt: number, you: P) { if (this.t < 0) return 0; this.t += dt; const u = this.t / Departure.LAST; if (u > 1) { this.t = -1; this.root.visible = false; return 0; } this.root.visible = true;
    if (this.north) {
      // Down the runway to the west, off the ground a little past the building, and away.
      const t = this.t, l = 25 * t + 0.9 * t * t, up = Math.max(0, l - 720), y = 0.4 + up * up * 0.00011, x = -590 + 0.929 * l, z = 48 + 0.37 * l; this.root.position.set(x, y, z); this.root.rotation.order = 'YXZ'; this.root.rotation.set(0, Math.atan2(-0.37, 0.929), Math.min(0.17, up * 0.0014)); this.blink(); return Math.min(1, t / 5) * Math.min(1, (1 - u) * 5) * Math.min(1, 300 / Math.hypot(x - you.x, z - you.z)) ** 1.3;
    }
    // Off the west end of the runway, a left turn over the edge, and away south-east across the town.
    const a = 0.05 + u * 1.75, R = 640, x = SEAT.x + Math.cos(a) * R * (1.25 - u * 0.2), z = SEAT.z + 120 - Math.sin(a) * R * 1.25, y = 48 + u * 190, b = a + 0.01, nx = SEAT.x + Math.cos(b) * R * (1.25 - u * 0.2), nz = SEAT.z + 120 - Math.sin(b) * R * 1.25; this.root.position.set(x, y, z); this.root.rotation.set(0, 0, 0); this.root.rotation.order = 'YXZ'; this.root.rotation.set(-0.32, Math.atan2(-(nz - z), nx - x), 0.13); this.blink(); const d = Math.hypot(x - you.x, z - you.z); return Math.min(1, u * 8) * Math.min(1, (1 - u) * 5) * Math.min(1, 380 / d) ** 1.3; }
}
export class Life {
  readonly root = new THREE.Group(); /** How far the small gate stands open, 0 to 1. It opens for whoever walks up, and stays so. */ gate = 0; private opened = false; onGate: () => void = () => {}; private rabbit: Rabbit; readonly departure = new Departure();
  constructor() { this.rabbit = new Rabbit({ x: -44, z: -127 }); this.root.add(rocks(), crewCars(), this.rabbit.root, this.departure.root); }
  update(dt: number, you: P, blocks: Block[]) { if (!this.opened && Math.hypot(you.x - GATE.x, you.z - GATE.z) < 3.4) { this.opened = true; this.onGate(); } if (this.opened) this.gate = Math.min(1, this.gate + dt / 1.1); this.rabbit.update(dt, you, blocks); return this.departure.update(dt, you); }
  dispose() { this.root.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) { m.geometry.dispose(); const q = m.material as THREE.MeshStandardMaterial; q.map?.dispose(); q.dispose(); } }); }
}
