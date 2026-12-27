import * as THREE from 'three';
import { fuse } from './lean.ts';

/** What the instruments show. */
export interface DashReading { /** Engine speed, rpm; 0 when it is off. */ rpm: number; /** 0 is cold, 1 is too hot. */ heat: number; /** The amber engine light. */ warn: boolean }
const W = 0.5, D = 0.2, PX = 1024;
/** Middle of each dial, across and up the plate, metres. */
const DIALS: [string, number, number, [number, number, string][]][] = [
  ['OIL', -0.135, 0.026, [[0, 0.18, '#c8321f'], [0.35, 0.8, '#3f9d5a']]], ['FUEL', -0.0455, 0.042, [[0, 0.12, '#c8321f']]], ['VOLTS', 0.0455, 0.042, [[0.45, 0.8, '#3f9d5a']]], ['TEMP', 0.135, 0.026, [[0.25, 0.68, '#3f9d5a'], [0.82, 1, '#c8321f']]],
];
const R = 0.0375, SWEEP = 2.1;
let face: THREE.CanvasTexture | null = null;
/** What the switches are for, a seam around the plate, and two signs that every ramp has. */
function labels(g: CanvasRenderingContext2D, X: (x: number) => number, Y: (y: number) => number, k: number) {
  g.strokeStyle = '#44494c'; g.lineWidth = 3; g.strokeRect(12, 12, W * k - 24, D * k - 24); g.font = '700 17px "Segoe UI", sans-serif'; g.fillStyle = '#d9d6cc'; for (const [s, x, y] of [['HORN', -0.213, 0.016], ['LAMPS', -0.213, -0.046], ['BEACON', 0.213, 0.02], ['ENGINE', 0.112, -0.029], ['HOURS', -0.056, -0.023]] as const) g.fillText(s, X(x), Y(y));
  g.strokeStyle = '#d9d6cc'; g.lineWidth = 2; for (const [s, a] of [['OFF', 2.4], ['ON', 1.57], ['START', 0.75]] as const) { g.font = '700 14px "Segoe UI", sans-serif'; g.fillText(s, X(0.21 + Math.cos(a) * 0.03), Y(-0.03 + Math.sin(a) * 0.026) + 4); }
  const sign = (x: number, fill: string, ink: string, a: string, b: string) => { g.fillStyle = fill; g.fillRect(X(x) - 170, Y(-0.066) - 34, 340, 68); g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(X(x) - 164, Y(-0.066) - 28, 328, 56); g.fillStyle = ink; g.font = '700 25px "Segoe UI", sans-serif'; g.fillText(a, X(x), Y(-0.066) - 3, 310); g.fillText(b, X(x), Y(-0.066) + 22, 310); }; sign(-0.105, '#e3b01e', '#17181a', '5 MPH ON THE RAMP', 'WALKING PACE AT AIRCRAFT'); sign(0.1, '#ab201d', '#f4f1e8', 'SET THE BRAKE', 'BEFORE YOU GET OFF');
}
/** The plate with its dials, printed once. */
function print() {
  if (face) return face; const c = document.createElement('canvas'), k = PX / W; c.width = PX; c.height = Math.round(D * k); const g = c.getContext('2d')!, X = (x: number) => (x + W / 2) * k, Y = (y: number) => (D / 2 - y) * k;
  g.fillStyle = '#1b1d1f'; g.fillRect(0, 0, c.width, c.height); g.textAlign = 'center';
  for (const [name, x, y, zones] of DIALS) {
    g.fillStyle = '#0c0d0e'; g.beginPath(); g.arc(X(x), Y(y), R * k, 0, 7); g.fill(); const a = (u: number) => -Math.PI / 2 + (u - 0.5) * SWEEP;
    for (const [p, q, col] of zones) { g.strokeStyle = col; g.lineWidth = 7; g.beginPath(); g.arc(X(x), Y(y), R * k * 0.86, a(p), a(q)); g.stroke(); }
    g.strokeStyle = '#eceae2'; for (let i = 0; i <= 8; i++) { const e = a(i / 8), r0 = R * k * (i % 4 ? 0.72 : 0.62), r1 = R * k * 0.8; g.lineWidth = i % 4 ? 2 : 4; g.beginPath(); g.moveTo(X(x) + Math.cos(e) * r0, Y(y) + Math.sin(e) * r0); g.lineTo(X(x) + Math.cos(e) * r1, Y(y) + Math.sin(e) * r1); g.stroke(); }
    g.fillStyle = '#eceae2'; g.font = '700 21px "Segoe UI", sans-serif'; g.fillText(name, X(x), Y(y) + R * k * 0.62);
  }
  // Hour meter.
  g.fillStyle = '#eceae2'; g.fillRect(X(0) - 62, Y(-0.02) - 17, 124, 34); g.fillStyle = '#111'; g.font = '700 26px monospace'; g.fillText('04182.6', X(0), Y(-0.02) + 9); labels(g, X, Y, k);
  face = new THREE.CanvasTexture(c); face.colorSpace = THREE.SRGBColorSpace; face.anisotropy = 8; return face;
}
/** Instrument plate of a tug: four round dials, hour meter, light switch, key, horn button and the engine light. Origin in the middle of the plate, faces +Y, up the plate is +X. */
export class Dash {
  readonly root = new THREE.Group(); private needles: THREE.Mesh[] = []; private at = [0, 0, 0, 0]; private lamp = new THREE.MeshBasicMaterial({ color: '#3b2a0c' });
  constructor() {
    const std = (color: string, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness }), black = std('#17191b'), steel = std('#b9bec1', 0.35, 0.7), white = new THREE.MeshBasicMaterial({ color: '#f6f3ea' });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, across: number, up: number, y = 0) => { const q = new THREE.Mesh(g, m); q.position.set(up, y, across); q.castShadow = q.receiveShadow = true; this.root.add(q); return q; };
    add(new THREE.BoxGeometry(D + 0.012, 0.014, W + 0.012), black, 0, 0, -0.008); const plate = add(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: print(), roughness: 0.55 }), 0, 0, 0.0005); plate.castShadow = false;
    for (const [, x, y] of DIALS) { add(new THREE.TorusGeometry(R + 0.002, 0.0028, 10, 40).rotateX(Math.PI / 2), steel, x, y, 0.002); const n = add(new THREE.BoxGeometry(R * 0.78, 0.0012, 0.0026).translate(R * 0.3, 0, 0), white, x, y, 0.0035); n.castShadow = false; this.needles.push(n); add(new THREE.CylinderGeometry(0.0045, 0.0045, 0.004, 16), black, x, y, 0.004); }
    add(new THREE.CylinderGeometry(0.0095, 0.0095, 0.007, 24), this.lamp, 0.075, -0.026, 0.004); add(new THREE.TorusGeometry(0.0105, 0.002, 8, 28).rotateX(Math.PI / 2), steel, 0.075, -0.026, 0.002);
    // Rocker for the headlights, horn button, and the key in its plate.
    add(new THREE.BoxGeometry(0.034, 0.012, 0.02).rotateZ(0.16), black, -0.213, -0.018, 0.006); add(new THREE.CylinderGeometry(0.014, 0.016, 0.01, 24), black, -0.213, 0.046, 0.005); add(new THREE.CylinderGeometry(0.0165, 0.0165, 0.006, 24), steel, 0.21, -0.03, 0.003); add(new THREE.BoxGeometry(0.022, 0.024, 0.003), steel, 0.21, -0.03, 0.017);
    // A flip switch for the beacon in its collar, a ring round the horn button, a tag on the key, and a screw in each corner.
    add(new THREE.CylinderGeometry(0.0085, 0.0095, 0.006, 6), steel, 0.213, 0.05, 0.003); add(new THREE.CylinderGeometry(0.0045, 0.003, 0.026, 10).translate(0, 0.013, 0).rotateZ(-0.45), steel, 0.213, 0.05, 0.003); add(new THREE.TorusGeometry(0.0185, 0.0022, 8, 28).rotateX(Math.PI / 2), steel, -0.213, 0.046, 0.002); add(new THREE.BoxGeometry(0.05, 0.003, 0.021).rotateZ(1.15).translate(-0.016, 0.002, 0), new THREE.MeshStandardMaterial({ color: '#b3201f', roughness: 0.5 }), 0.21, -0.035, 0.012); for (const e of [-1, 1]) for (const u of [-1, 1]) add(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 12), steel, e * 0.241, u * 0.091, 0.002);
    fuse(this.root, this.needles);
  }
  update(dt: number, r: DashReading) {
    const on = r.rpm > 0, want = [on ? 0.42 + r.rpm / 9000 : 0, 0.7, on ? 0.64 : 0.34, 0.45 + 0.5 * r.heat], k = 1 - Math.exp(-dt * 4); this.needles.forEach((n, i) => { this.at[i] += (want[i] - this.at[i]) * k; n.rotation.y = -(this.at[i] - 0.5) * SWEEP; });
    this.lamp.color.set(r.warn ? '#ffae1a' : '#3b2a0c');
  }
}
