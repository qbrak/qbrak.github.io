import * as THREE from 'three';
import { tinted } from '../render/gfx/finish.ts';
import { AXLE, GLASS, PERCH, TANK, TRUCK_MADE, cabGlass, fuelTruck, truckWheel } from '../render/fuel-truck.ts';
import { drawEmblem, drawName } from '../render/sign.ts';
import { Soup, type Cell, type P3 } from '../render/soup.ts';
import { fuelCab } from '../render/fittings.ts';
import { Post } from '../load/bodies.ts';
import { TruckMesh } from './truck-mesh.ts';
import type { TruckSpec } from './trucks.ts';
import { Carriage } from '../walk/springs.ts';

/** What the game needs from a truck it can drive. */
export interface TruckLook {
  readonly root: THREE.Group; readonly seat: THREE.Vector3; /** Where the driver sits when it is seen from outside, if that is another cab than the one round the camera. */ readonly perch?: THREE.Vector3; /** The tank stands between the driver and this point, so there is no need to draw anybody. */ hides?(eye: THREE.Vector3): boolean; /** Seen from the driver's seat. */ inside: boolean;
  /** The nozzle or the bonding clamp is off the truck. */ hoseOut: boolean; bondOut: boolean;
  /** Speed in m/s, steer in radians with left positive, time in seconds. */ update(dt: number, time: number, forwardSpeed: number, steerAngle: number, braking: boolean, beaconOn: boolean): void; dispose(): void;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
/** How far the drawn cab sits ahead of where its own truck had it. */ const CAB = 0.5;
/** The truck that the drawn cab belongs to. */ const CAB_OF = { length: 8.4, width: 2.45, height: 2.9, wheelbase: 4.7, axle: 0, track: 1.95, wheelR: 0.48, reel: { x: -4.1, y: 1.25, z: 0.35 }, bond: { x: -4.1, y: 0.85, z: -0.55 } };

/** Emblem, grade and placard, as on the parked trucks. */
function labels() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!; drawEmblem(g, 128, 128, 126); g.textAlign = 'center';
  g.fillStyle = '#141517'; g.fillRect(264, 8, 240, 80); g.fillStyle = '#f2f2ee'; g.font = 'bold 66px Arial, sans-serif'; g.fillText('JET A', 384, 72, 216);
  g.fillStyle = '#b8322a'; g.beginPath(); g.moveTo(330, 104); g.lineTo(398, 174); g.lineTo(330, 244); g.lineTo(262, 174); g.fill(); g.fillStyle = '#f2f2ee'; g.fillRect(291, 158, 78, 32); g.fillStyle = '#141517'; g.font = 'bold 30px Arial, sans-serif'; g.fillText('1863', 330, 185); g.fillStyle = '#b8322a'; g.font = 'bold 50px Arial, sans-serif'; g.fillText('FLAMMABLE', 160, 450, 300); drawName(g, 16, 372, 480, '#1f5e4a');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** A piece of that picture, in its pixels from the top left. */ const piece = (x0: number, y0: number, x1: number, y1: number): Cell => [x0 / 512, 1 - y1 / 512, x1 / 512, 1 - y0 / 512], GRADE = piece(264, 8, 504, 88), NAME = piece(8, 262, 504, 384), BURNS = piece(6, 408, 314, 458);
/** Nothing settles on it, so it does not share a material with the parked ones. */ const LOAD = {};

/** Take out the white faces whose middle is in this box. */
function clear(g: THREE.BufferGeometry, box: THREE.Box3) {
  const p = g.attributes.position, c = g.attributes.color, ix = g.index, n = ix?.count ?? p?.count ?? 0, v = V(), q = V(), keep: number[] = []; if (!c) return;
  for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map(k => ix ? ix.getX(i + k) : i + k); v.set(0, 0, 0); for (const k of t) v.addScaledVector(q.fromBufferAttribute(p, k), 1 / 3); if (!(Math.min(c.getX(t[0]), c.getY(t[0]), c.getZ(t[0])) > 0.6 && box.containsPoint(v))) keep.push(...t); } if (keep.length < n) g.setIndex(keep);
}
/** Take everything of one colour out of a drawing, into a drawing of its own. */
function pick(g: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color), col = g.attributes.color, mine: number[] = [], rest: number[] = []; for (let i = 0; i < col.count; i += 3) (Math.abs(col.getX(i) - c.r) + Math.abs(col.getY(i) - c.g) + Math.abs(col.getZ(i) - c.b) < 1e-4 ? mine : rest).push(i, i + 1, i + 2);
  const [a, b] = [mine, rest].map(ix => { const q = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) { const f = g.attributes[k], n = f.itemSize, d = new Float32Array(ix.length * n); ix.forEach((v, i) => { for (let j = 0; j < n; j++) d[i * n + j] = f.getComponent(v, j); }); q.setAttribute(k, new THREE.BufferAttribute(d, n)); } return q; }); g.dispose(); return { mine: a, rest: b };
}

/** The jet center's Jet A truck, the same one that stands by the building, with wheels that turn. From the seat it shows the cab of the older drawing, which has the dials. */
export class JetTruck implements TruckLook {
  readonly root = new THREE.Group(); readonly perch = V(PERCH.x, PERCH.y, PERCH.z); readonly seat: THREE.Vector3; private out = new THREE.Group(); /** What leans on the wheels. */ private shell = new THREE.Group(); private ride = new Carriage(this.root, this.shell, AXLE.front, AXLE.rear, 0.8); private cab: TruckMesh; /** Wheel, pedals and instruments of that cab. */ private post: Post; private art = labels();
  private paint = new THREE.MeshStandardMaterial({ vertexColors: true }); private sign = new THREE.MeshStandardMaterial({ map: this.art, vertexColors: true, transparent: true, alphaTest: 0.3, roughness: 0.45 });
  private red = new THREE.MeshStandardMaterial({ color: '#7d1512', roughness: 0.3, emissive: '#ff0000', emissiveIntensity: 0.1 }); private amber = new THREE.MeshStandardMaterial({ color: '#d9641f', roughness: 0.25, emissive: '#ff6a00', emissiveIntensity: 0.1 });
  private glass = new THREE.MeshStandardMaterial({ color: '#26343a', roughness: 0.05, transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }); private front: { turn: THREE.Group; spin: THREE.Object3D }[] = []; private rear: THREE.Mesh; private nozzle: THREE.Mesh; private clamp: THREE.Mesh; private roll = 0; private glow = 0.1;
  constructor(readonly spec: TruckSpec) {
    const mesh = (f: (s: Soup) => void, mat: THREE.Material = this.paint, name = 'body') => { const s = new Soup(); f(s); const m = new THREE.Mesh(s.geometry(), mat); if (mat === this.paint) tinted(m, TRUCK_MADE, LOAD); m.name = 'jet-' + name; m.castShadow = m.receiveShadow = mat !== this.sign; return m; };
    const put = (s: Soup) => (g: THREE.BufferGeometry, c: string, t: THREE.Matrix4) => { s.add(g, t, c); g.dispose(); };
    this.out.add(this.shell); { const m = mesh(s => { fuelTruck(s, new THREE.Matrix4(), undefined, undefined, false); cabGlass(s); }), { mine, rest } = pick(m.geometry, GLASS), panes = new THREE.Mesh(mine, this.glass); m.geometry = rest; mine.deleteAttribute('color'); mine.deleteAttribute('kind'); panes.name = 'jet-glass'; this.shell.add(m, panes); }
    for (const e of [1, -1]) { const turn = new THREE.Group(), spin = mesh(s => truckWheel(put(s), e, false, new THREE.Matrix4(), true), this.paint, 'wheel'); turn.position.set(AXLE.front, AXLE.r, e * 0.94); turn.add(spin); this.out.add(turn); this.front.push({ turn, spin }); }
    this.rear = mesh(s => { for (const e of [1, -1]) for (const z of [0.94, 0.64]) truckWheel(put(s), e, true, at(0, 0, e * z), z > 0.8); }, this.paint, 'wheel'); this.rear.position.set(AXLE.rear, AXLE.r, 0); this.out.add(this.rear);
    // The signs follow the curve of the tank on both sides.
    this.shell.add(mesh(s => { for (const e of [1, -1]) for (const [x, up, a, b, cell] of [[TANK.x, 0.02, 0.4, 0.4, piece(0, 0, 256, 256)], [1.25, 0.12, 0.36, 0.12, GRADE], [1.25, -0.1, 0.34, 0.055, BURNS], [-1.4, 0.05, 0.2, 0.21, piece(262, 104, 398, 244)]] as [number, number, number, number, Cell][]) {
      const n = 4, p = (u: number, w: number): P3 => { const h = up + b * w; return [x + e * a * u, TANK.y + h, e * (TANK.out * Math.sqrt(1 - (h / TANK.ry) ** 2) + 0.012)]; }; for (let k = 0; k < n; k++) { const f = k / n, g = (k + 1) / n, v = (t: number) => cell[1] + (cell[3] - cell[1]) * t; s.quad(p(-1, f * 2 - 1), p(1, f * 2 - 1), p(1, g * 2 - 1), p(-1, g * 2 - 1), '#fff', [cell[0], v(f), cell[2], v(g)]); }
    } /* The name on both doors, and the grade on both bumpers. */ for (const e of [1, -1]) s.quad([2.53 - e * 0.36, 1.31, e * 1.02], [2.53 + e * 0.36, 1.31, e * 1.02], [2.53 + e * 0.36, 1.487, e * 1.02], [2.53 - e * 0.36, 1.487, e * 1.02], '#fff', NAME); s.quad([4.4465, 0.585, 0.2], [4.4465, 0.585, -0.2], [4.4485, 0.715, -0.2], [4.4485, 0.715, 0.2], '#fff', GRADE); s.quad([-4.424, 0.62, -0.23], [-4.424, 0.62, 0.23], [-4.424, 0.773, 0.23], [-4.424, 0.773, -0.23], '#fff', GRADE); }, this.sign, 'sign'));
    // Lamps that light up go over the painted ones.
    const lamp = (mat: THREE.Material, g: THREE.BufferGeometry, n: string) => { const m = new THREE.Mesh(g, mat); m.name = 'jet-' + n; this.shell.add(m); return m; }; { const s = new Soup(); for (const e of [1, -1]) put(s)(new THREE.CylinderGeometry(0.063, 0.063, 0.03, 20).rotateZ(Math.PI / 2), '#fff', at(-4.434, 0.7, e * 0.98)); lamp(this.red, s.geometry(), 'tail'); }
    lamp(this.amber, new THREE.CylinderGeometry(0.075, 0.085, 0.14, 12), 'beacon').position.set(TANK.front - 0.12, TANK.y + TANK.ry + 0.1, 0.12);
    // The nozzle hangs beside the reel, and the bonding clamp on the tail bar.
    this.nozzle = mesh(s => { const q = put(s), rod = (a: P3, b: P3, r: number, c: string) => { const u = V(...a), d = V(...b).sub(u); q(new THREE.CylinderGeometry(r, r, d.length(), 10), c, new THREE.Matrix4().compose(u.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1), d.clone().normalize()), V(1, 1, 1))); }; rod([-4.2, 1.42, 0.8], [-4.2, 1.16, 0.8], 0.035, '#141517'); rod([-4.2, 1.16, 0.8], [-4.24, 0.98, 0.8], 0.019, '#a7adb0'); rod([-4.12, 1.42, 0.8], [-4.12, 1.2, 0.8], 0.012, '#141517'); rod([-4.2, 1.42, 0.8], [-3.95, 1.6, 0.62], 0.022, '#1c1e20'); rod([-3.95, 1.6, 0.62], [-3.75, 1.72, 0.4], 0.022, '#1c1e20'); }, this.paint, 'nozzle');
    this.clamp = mesh(s => { const q = put(s); q(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 14), '#e2b714', new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-4.36, 0.98, -0.55)); q(new THREE.BoxGeometry(0.03, 0.14, 0.04), '#c9281f', at(-4.41, 0.86, -0.55)); }, this.paint, 'clamp'); this.shell.add(this.nozzle, this.clamp);
    const inner = { ...spec, ...CAB_OF }; this.cab = new TruckMesh(inner); this.cab.root.position.x = CAB; this.cab.root.visible = false; this.seat = this.cab.seat.clone().add(V(CAB)); this.root.add(this.out, this.cab.root); this.cab.root.add(fuelCab()); /* The back of the hood reaches into the room for his feet, and would be seen from the seat. */ this.cab.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) clear(m.geometry, new THREE.Box3(V(1.6, 0.9, -0.97), V(2.297, 1.71, 0.97))); }); this.post = new Post(this.cab.root, this.cab.seat, V(1.93, 1.64, this.cab.seat.z), 1.02);
  }
  /** Where the line of sight from his head comes to the front of the tank decides. */
  hides(eye: THREE.Vector3) { if (this.inside) return false; const e = this.root.worldToLocal(eye.clone()), front = TANK.front - 0.05; if (e.x >= front) return false; const h = PERCH.y + 0.75, t = (front - PERCH.x) / (e.x - PERCH.x); return Math.abs(PERCH.z + t * (e.z - PERCH.z)) < 0.85 && h + t * (e.y - h) < TANK.y + TANK.ry; }
  /** What the driver sits in, and where: what leans on the wheels, or from the seat the cab round the camera. */ get body(): THREE.Object3D { return this.inside ? this.cab.root : this.shell; } get place() { return this.inside ? this.cab.seat : this.perch; }
  set inside(v: boolean) { this.cab.root.visible = this.cab.inside = v; this.out.visible = !v; } get inside() { return this.cab.root.visible; }
  update(dt: number, time: number, forwardSpeed: number, steerAngle: number, braking: boolean, beaconOn: boolean) {
    // Loaded with fuel, it leans a little out of a bend, dips when it brakes and rides over the bumps.
    this.ride.update(dt, forwardSpeed, steerAngle);
    this.roll = (this.roll - (forwardSpeed * dt) / AXLE.r) % (Math.PI * 2); for (const f of this.front) { f.turn.rotation.y = steerAngle; f.spin.rotation.z = this.roll; } this.rear.rotation.z = this.roll;
    this.glow += ((braking ? 1.4 : 0.1) - this.glow) * Math.min(1, dt * 22); this.red.emissiveIntensity = this.glow;
    // Double flash, a little over once a second.
    const t = (time * 1.15) % 1, on = beaconOn && (t < 0.1 || (t > 0.18 && t < 0.28)); this.amber.emissiveIntensity = on ? 2.6 : beaconOn ? 0.16 : 0.03; if (this.inside) { this.cab.update(dt, time, forwardSpeed, steerAngle, braking, beaconOn); this.post.update(dt, steerAngle, braking, 800 + Math.min(1500, Math.abs(forwardSpeed) * 260)); }
  }
  set hoseOut(v: boolean) { this.nozzle.visible = !v; } get hoseOut() { return !this.nozzle.visible; }
  set bondOut(v: boolean) { this.clamp.visible = !v; } get bondOut() { return !this.clamp.visible; }
  dispose() { this.out.traverse(o => (o as THREE.Mesh).geometry?.dispose()); for (const m of [this.paint, this.sign, this.red, this.amber, this.glass]) m.dispose(); this.art.dispose(); this.cab.dispose(); this.root.removeFromParent(); }
}
