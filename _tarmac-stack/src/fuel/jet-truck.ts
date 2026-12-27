import * as THREE from 'three';
import { AXLE, GLASS, TANK, fuelTruck, truckWheel } from '../render/fuel-truck.ts';
import { drawEmblem } from '../render/sign.ts';
import { Soup, type Cell, type P3 } from '../render/soup.ts';
import { TruckMesh } from './truck-mesh.ts';
import type { TruckSpec } from './trucks.ts';
import { Springs, sway } from '../walk/springs.ts';

/** What the game needs from a truck it can drive. */
export interface TruckLook {
  readonly root: THREE.Group; readonly seat: THREE.Vector3; /** Its glass is painted on, so nobody shows inside. */ readonly closed: boolean; /** Seen from the driver's seat. */ inside: boolean;
  /** The nozzle or the bonding clamp is off the truck. */ hoseOut: boolean; bondOut: boolean;
  /** Speed in m/s, steer in radians with left positive, time in seconds. */ update(dt: number, time: number, forwardSpeed: number, steerAngle: number, braking: boolean, beaconOn: boolean): void; dispose(): void;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z);
/** How far the drawn cab sits ahead of where its own truck had it. */ const CAB = 0.5;
/** The truck that the drawn cab belongs to. */ const CAB_OF = { length: 8.4, width: 2.45, height: 2.9, wheelbase: 4.7, axle: 0, track: 1.95, wheelR: 0.48, reel: { x: -4.1, y: 1.25, z: 0.35 }, bond: { x: -4.1, y: 0.85, z: -0.55 } };

/** Emblem, grade and placard, as on the parked trucks. */
function labels() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!; drawEmblem(g, 128, 128, 126); g.textAlign = 'center';
  g.fillStyle = '#141517'; g.fillRect(264, 8, 240, 80); g.fillStyle = '#f2f2ee'; g.font = 'bold 66px Arial, sans-serif'; g.fillText('JET A', 384, 72, 216);
  g.fillStyle = '#b8322a'; g.beginPath(); g.moveTo(330, 104); g.lineTo(398, 174); g.lineTo(330, 244); g.lineTo(262, 174); g.fill(); g.fillStyle = '#f2f2ee'; g.fillRect(291, 158, 78, 32); g.fillStyle = '#141517'; g.font = 'bold 30px Arial, sans-serif'; g.fillText('1863', 330, 185);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Take everything of one colour out of a drawing, into a drawing of its own. */
function pick(g: THREE.BufferGeometry, color: string) {
  const c = new THREE.Color(color), col = g.attributes.color, mine: number[] = [], rest: number[] = []; for (let i = 0; i < col.count; i += 3) (Math.abs(col.getX(i) - c.r) + Math.abs(col.getY(i) - c.g) + Math.abs(col.getZ(i) - c.b) < 1e-4 ? mine : rest).push(i, i + 1, i + 2);
  const [a, b] = [mine, rest].map(ix => { const q = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) { const f = g.attributes[k], n = f.itemSize, d = new Float32Array(ix.length * n); ix.forEach((v, i) => { for (let j = 0; j < n; j++) d[i * n + j] = f.getComponent(v, j); }); q.setAttribute(k, new THREE.BufferAttribute(d, n)); } return q; }); g.dispose(); return { mine: a, rest: b };
}

/** The jet center's Jet A truck, the same one that stands by the building, with wheels that turn. From the seat it shows the cab of the older drawing, because its own windows are painted on. */
export class JetTruck implements TruckLook {
  readonly root = new THREE.Group(); readonly closed = true; readonly seat: THREE.Vector3; private out = new THREE.Group(); /** What leans on the wheels. */ private shell = new THREE.Group(); private springs = new Springs(); private was = 0; private cab: TruckMesh; private art = labels();
  private paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.04 }); private sign = new THREE.MeshStandardMaterial({ map: this.art, vertexColors: true, transparent: true, alphaTest: 0.3, roughness: 0.45 });
  private red = new THREE.MeshStandardMaterial({ color: '#7d1512', roughness: 0.3, emissive: '#ff0000', emissiveIntensity: 0.1 }); private amber = new THREE.MeshStandardMaterial({ color: '#d9641f', roughness: 0.25, emissive: '#ff6a00', emissiveIntensity: 0.1 });
  private glass = new THREE.MeshStandardMaterial({ color: '#18232b', roughness: 0.06, metalness: 0.35, envMapIntensity: 1.6 }); private front: { turn: THREE.Group; spin: THREE.Object3D }[] = []; private rear: THREE.Mesh; private nozzle: THREE.Mesh; private clamp: THREE.Mesh; private roll = 0; private glow = 0.1;
  constructor(readonly spec: TruckSpec) {
    const mesh = (f: (s: Soup) => void, mat: THREE.Material = this.paint, name = 'body') => { const s = new Soup(); f(s); const m = new THREE.Mesh(s.geometry(), mat); m.name = 'jet-' + name; m.castShadow = m.receiveShadow = mat !== this.sign; return m; };
    const put = (s: Soup) => (g: THREE.BufferGeometry, c: string, t: THREE.Matrix4) => { s.add(g, t, c); g.dispose(); };
    this.out.add(this.shell); { const m = mesh(s => fuelTruck(s, new THREE.Matrix4(), undefined, undefined, false)), { mine, rest } = pick(m.geometry, GLASS), panes = new THREE.Mesh(mine, this.glass); m.geometry = rest; panes.name = 'jet-glass'; panes.receiveShadow = true; this.shell.add(m, panes); }
    for (const e of [1, -1]) { const turn = new THREE.Group(), spin = mesh(s => truckWheel(put(s), e, false, new THREE.Matrix4()), this.paint, 'wheel'); turn.position.set(AXLE.front, AXLE.r, e * 0.94); turn.add(spin); this.out.add(turn); this.front.push({ turn, spin }); }
    this.rear = mesh(s => { for (const e of [1, -1]) for (const z of [0.94, 0.64]) truckWheel(put(s), e, true, at(0, 0, e * z)); }, this.paint, 'wheel'); this.rear.position.set(AXLE.rear, AXLE.r, 0); this.out.add(this.rear);
    // The signs follow the curve of the tank on both sides.
    this.shell.add(mesh(s => { for (const e of [1, -1]) for (const [x, up, a, b, cell] of [[TANK.x, 0.02, 0.4, 0.4, [0, 0, 0.5, 1]], [1.6, 0.38, 0.27, 0.09, [264 / 512, 168 / 256, 504 / 512, 248 / 256]], [-1.65, 0.05, 0.2, 0.21, [262 / 512, 12 / 256, 398 / 512, 152 / 256]]] as [number, number, number, number, Cell][]) {
      const n = 4, p = (u: number, w: number): P3 => { const h = up + b * w; return [x + e * a * u, TANK.y + h, e * (TANK.out * Math.sqrt(1 - (h / TANK.ry) ** 2) + 0.012)]; }; for (let k = 0; k < n; k++) { const f = k / n, g = (k + 1) / n, v = (t: number) => cell[1] + (cell[3] - cell[1]) * t; s.quad(p(-1, f * 2 - 1), p(1, f * 2 - 1), p(1, g * 2 - 1), p(-1, g * 2 - 1), '#fff', [cell[0], v(f), cell[2], v(g)]); }
    } }, this.sign, 'sign'));
    // Lamps that light up go over the painted ones.
    const lamp = (mat: THREE.Material, g: THREE.BufferGeometry, n: string) => { const m = new THREE.Mesh(g, mat); m.name = 'jet-' + n; this.shell.add(m); return m; }; for (const e of [1, -1]) lamp(this.red, new THREE.CylinderGeometry(0.063, 0.063, 0.03, 12).rotateZ(Math.PI / 2), 'tail').position.set(-4.434, 0.7, e * 0.98);
    lamp(this.amber, new THREE.CylinderGeometry(0.075, 0.085, 0.14, 12), 'beacon').position.set(TANK.front - 0.12, TANK.y + TANK.ry + 0.1, 0.12);
    // The nozzle hangs beside the reel, and the bonding clamp on the tail bar.
    this.nozzle = mesh(s => { const q = put(s), rod = (a: P3, b: P3, r: number, c: string) => { const u = V(...a), d = V(...b).sub(u); q(new THREE.CylinderGeometry(r, r, d.length(), 10), c, new THREE.Matrix4().compose(u.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1), d.clone().normalize()), V(1, 1, 1))); }; rod([-4.2, 1.42, 0.8], [-4.2, 1.16, 0.8], 0.035, '#141517'); rod([-4.2, 1.16, 0.8], [-4.24, 0.98, 0.8], 0.019, '#a7adb0'); rod([-4.12, 1.42, 0.8], [-4.12, 1.2, 0.8], 0.012, '#141517'); rod([-4.2, 1.42, 0.8], [-3.95, 1.6, 0.62], 0.022, '#1c1e20'); rod([-3.95, 1.6, 0.62], [-3.75, 1.72, 0.4], 0.022, '#1c1e20'); }, this.paint, 'nozzle');
    this.clamp = mesh(s => { const q = put(s); q(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 14), '#e2b714', new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(-4.36, 0.98, -0.55)); q(new THREE.BoxGeometry(0.03, 0.14, 0.04), '#c9281f', at(-4.41, 0.86, -0.55)); }, this.paint, 'clamp'); this.shell.add(this.nozzle, this.clamp);
    const inner = { ...spec, ...CAB_OF }; this.cab = new TruckMesh(inner); this.cab.root.position.x = CAB; this.cab.root.visible = false; this.seat = this.cab.seat.clone().add(V(CAB)); this.root.add(this.out, this.cab.root);
  }
  set inside(v: boolean) { this.cab.root.visible = v; this.out.visible = !v; } get inside() { return this.cab.root.visible; }
  update(dt: number, time: number, forwardSpeed: number, steerAngle: number, braking: boolean, beaconOn: boolean) {
    // Loaded with fuel, it leans a little out of a bend and dips when it brakes.
    if (dt > 0) { this.springs.step(dt, forwardSpeed * forwardSpeed * Math.tan(steerAngle) / (AXLE.front - AXLE.rear), (forwardSpeed - this.was) / dt); this.was = forwardSpeed; sway(this.shell, this.springs.roll * 0.8, this.springs.pitch * 0.8); }
    this.roll = (this.roll - (forwardSpeed * dt) / AXLE.r) % (Math.PI * 2); for (const f of this.front) { f.turn.rotation.y = steerAngle; f.spin.rotation.z = this.roll; } this.rear.rotation.z = this.roll;
    this.glow += ((braking ? 1.4 : 0.1) - this.glow) * Math.min(1, dt * 22); this.red.emissiveIntensity = this.glow;
    // Double flash, a little over once a second.
    const t = (time * 1.15) % 1, on = beaconOn && (t < 0.1 || (t > 0.18 && t < 0.28)); this.amber.emissiveIntensity = on ? 2.6 : beaconOn ? 0.16 : 0.03; if (this.inside) this.cab.update(dt, time, forwardSpeed, steerAngle, braking, beaconOn);
  }
  set hoseOut(v: boolean) { this.nozzle.visible = !v; } get hoseOut() { return !this.nozzle.visible; }
  set bondOut(v: boolean) { this.clamp.visible = !v; } get bondOut() { return !this.clamp.visible; }
  dispose() { this.out.traverse(o => (o as THREE.Mesh).geometry?.dispose()); for (const m of [this.paint, this.sign, this.red, this.amber, this.glass]) m.dispose(); this.art.dispose(); this.cab.dispose(); this.root.removeFromParent(); }
}
