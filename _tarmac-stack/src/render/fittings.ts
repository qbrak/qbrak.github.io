import * as THREE from 'three';
import { finish, tinted } from './gfx/finish.ts';
import { Soup, type P3 } from './soup.ts';

/**
 * What a driver sees around the seat: switches, mats, plates with words on them, and the things a crew leaves lying about.
 * x is ahead, y up and z right, in metres. Everything of one vehicle is one mesh, and its printed plates are another.
 */

/** Words and signs, all on one sheet. Size on the sheet in pixels, and what is drawn there. */
type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
const FACE = '"Overpass", "Segoe UI", Helvetica, Arial, sans-serif', words = (g: CanvasRenderingContext2D, s: string, x: number, y: number, px: number, color: string, max = 1e3) => { g.font = `700 ${px}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(s, x, y, max); };
const plate = (g: CanvasRenderingContext2D, w: number, h: number, fill: string, edge: string) => { g.fillStyle = fill; g.fillRect(0, 0, w, h); g.strokeStyle = edge; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14); };
const SIGNS = {
  gears: [84, 330, (g, w, h) => { g.fillStyle = '#141617'; g.fillRect(0, 0, w, h); ['R', 'N', '3', '2', '1'].forEach((s, i) => words(g, s, w / 2, 34 + i * 65, 46, i ? '#efece2' : '#e8573c')); }],
  horn: [120, 120, (g, w, h) => { g.fillStyle = '#e0ae1c'; g.fillRect(0, 0, w, h); g.fillStyle = g.strokeStyle = '#1b1c1d'; g.beginPath(); g.moveTo(26, 54); g.lineTo(44, 54); g.lineTo(80, 34); g.lineTo(80, 86); g.lineTo(44, 66); g.lineTo(26, 66); g.fill(); g.lineWidth = 6; for (const r of [14, 26]) { g.beginPath(); g.arc(80, 60, r, -0.8, 0.8); g.stroke(); } }],
  ride: [400, 130, (g, w, h) => { plate(g, w, h, '#e9b51c', '#17181a'); words(g, 'ONE SEAT', w / 2, 45, 44, '#17181a'); words(g, 'NO RIDERS', w / 2, 90, 44, '#17181a'); }],
  brake: [400, 130, (g, w, h) => { plate(g, w, h, '#b3201f', '#f4f1e8'); words(g, 'SET THE BRAKE', w / 2, 45, 42, '#f4f1e8'); words(g, 'BEFORE YOU GET OFF', w / 2, 90, 32, '#f4f1e8'); }],
  data: [300, 180, (g, w, h) => { plate(g, w, h, '#b9bdbd', '#4a4e50'); words(g, 'TOW TRACTOR', w / 2, 36, 28, '#24272a'); for (let i = 0; i < 4; i++) { g.fillStyle = '#4a4e50'; g.fillRect(26, 66 + i * 26, 84 + (i * 37) % 40, 5); g.fillStyle = '#e6e8e6'; g.fillRect(150, 58 + i * 26, 122, 19); g.fillStyle = '#33373a'; g.fillRect(158, 65 + i * 26, 60 + (i * 53) % 46, 5); } }],
  sheet: [260, 340, (g, w, h) => { g.fillStyle = '#f1efe6'; g.fillRect(0, 0, w, h); words(g, 'DAILY CHECK', w / 2, 30, 27, '#23262a'); for (let i = 0; i < 9; i++) { g.strokeStyle = '#6c7074'; g.lineWidth = 3; g.strokeRect(20, 58 + i * 29, 17, 17); g.fillStyle = '#8b8f92'; g.fillRect(50, 64 + i * 29, 110 + (i * 47) % 80, 5); if (i < 7) { g.strokeStyle = '#1f5fae'; g.lineWidth = 5; g.beginPath(); g.moveTo(21, 66 + i * 29); g.lineTo(28, 73 + i * 29); g.lineTo(42, 55 + i * 29); g.stroke(); } } }],
  blade: [300, 170, (g, w, h) => { plate(g, w, h, '#1b1d1f', '#d9d6cc'); words(g, 'BLADE', w / 2, 34, 30, '#efece2'); words(g, 'UP', w / 2, 74, 28, '#efece2'); words(g, 'DOWN', w / 2, 142, 28, '#efece2'); g.fillStyle = '#e9b51c'; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(w / 2 + 70, 108 + e * 46); g.lineTo(w / 2 + 54, 108 + e * 20); g.lineTo(w / 2 + 86, 108 + e * 20); g.fill(); } }],
  high: [400, 100, (g, w, h) => { plate(g, w, h, '#e9b51c', '#17181a'); words(g, 'HEIGHT 11 FT 6 IN', w / 2, 52, 38, '#17181a', 360); }],
  pump: [420, 120, (g, w, h) => { g.fillStyle = '#17191b'; g.fillRect(0, 0, w, h); ['PUMP', 'BEACON', 'LAMPS', 'FAN'].forEach((s, i) => words(g, s, 56 + i * 103, 96, 22, '#efece2')); }],
  radio: [300, 100, (g, w, h) => { g.fillStyle = '#0f1112'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fc7a0'; g.fillRect(24, 18, 160, 58); words(g, '121.9', 104, 49, 46, '#14211a'); for (let i = 0; i < 6; i++) { g.fillStyle = '#3a3e41'; g.fillRect(204 + (i % 3) * 28, 22 + Math.floor(i / 3) * 30, 20, 20); } }],
  fuel: [400, 150, (g, w, h) => { plate(g, w, h, '#f3f1e9', '#b3201f'); words(g, 'BRAKE SET?  HOSE IN?', w / 2, 48, 32, '#b3201f', 360); words(g, 'BOND WIRE OFF?', w / 2, 100, 38, '#23262a', 360); }],
  battery: [260, 90, (g, w, h) => { g.fillStyle = '#101213'; g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = i < 1 ? '#c8402c' : i < 3 ? '#d9a21c' : i < 7 ? '#4fae62' : '#27322a'; g.fillRect(24 + i * 27, 16, 20, 34); } words(g, 'E', 34, 70, 24, '#e9e6dc'); words(g, 'F', 223, 70, 24, '#e9e6dc'); }],
  drive: [120, 200, (g, w, h) => { g.fillStyle = '#17191b'; g.fillRect(0, 0, w, h); ['F', 'N', 'R'].forEach((s, i) => words(g, s, 92, 40 + i * 60, 40, i === 2 ? '#e8573c' : '#efece2')); }],
} satisfies Record<string, [number, number, Draw]>;
export type Sign = keyof typeof SIGNS;
const PX = 1024, cells: Partial<Record<Sign, [number, number, number, number]>> = {};
{ let x = 4, y = 4, tall = 0; /* The tall ones first, so that they fit. */ for (const k of (Object.keys(SIGNS) as Sign[]).sort((a, b) => SIGNS[b][1] - SIGNS[a][1])) { const [w, h] = SIGNS[k]; if (x + w + 4 > PX) { x = 4; y += tall + 8; tall = 0; } cells[k] = [x, y, w, h]; x += w + 8; tall = Math.max(tall, h); if (y + h > PX) throw new Error(`no room for the sign ${k}`); } }
const printed = new Map<boolean, THREE.MeshStandardMaterial>(); let sheet: THREE.CanvasTexture | null = null;
/** The sheet with the words. One copy lies under a roof, where no snow falls. */
function ink(roofed: boolean) {
  let m = printed.get(roofed); if (m) return m; if (!sheet) { const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = PX; for (const k of Object.keys(SIGNS) as Sign[]) { const [w, h, draw] = SIGNS[k], [x, y] = cells[k]!; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); (draw as Draw)(g, w, h); g.restore(); } sheet = new THREE.CanvasTexture(c); sheet.colorSpace = THREE.SRGBColorSpace; sheet.anisotropy = 8; }
  m = new THREE.MeshStandardMaterial({ map: sheet, roughness: 0.55 }); m.name = 'placards'; m.userData.finish = 'plain'; if (roofed) m.userData.bare = true; finish(m); printed.set(roofed, m); return m;
}
/** What is inside a cab stays dry. */ const DRY = {}, WET = {};
const MADE = { '#17191b': 'rubber', '#24272a': 'rubber', '#c3c8ca': 'metal', '#8d9296': 'metal', '#b3201f': 'paint', '#e0ae1c': 'paint', '#1f5e4a': 'paint', '#e9e6dc': 'paint', '#d9ecf2': 'metal' } as const;
/** Colours to build with. */ export const INK = { rubber: '#17191b', mat: '#24272a', steel: '#c3c8ca', iron: '#8d9296', red: '#b3201f', yellow: '#e0ae1c', green: '#1f5e4a', cream: '#e9e6dc', mirror: '#d9ecf2', plastic: '#2f3336', grey: '#6d7275', cloth: '#5b6064', leather: '#a9763f', board: '#7a5532', tan: '#9a958a' } as const;

const I = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), vec = (p: P3) => new THREE.Vector3(...p);
export class Fit {
  private s = new Soup(); private signs = new Soup(); /** Everything is put down in this frame. */ at = I.clone();
  constructor(/** Under a roof: no snow and no rain. */ readonly roofed = false) {}
  put(g: THREE.BufferGeometry, color: string, m = I) { this.s.add(g, this.at.clone().multiply(m), color); g.dispose(); return this; }
  /** Middle, size, and how far it is turned about z and then y. */
  box(x: number, y: number, z: number, l: number, h: number, w: number, color: string, tip = 0, turn = 0) { return this.put(new THREE.BoxGeometry(l, h, w), color, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, turn, tip, 'YZX')).setPosition(x, y, z)); }
  rod(a: P3, b: P3, r: number, color: string, r2 = r, n = 12) { const p = vec(a), d = vec(b).sub(p); return this.put(new THREE.CylinderGeometry(r2, r, d.length(), n), color, new THREE.Matrix4().compose(p.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()), new THREE.Vector3(1, 1, 1))); }
  tube(p: P3[], r: number, color: string, n = 20) { return this.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(vec)), n, r, 6), color); }
  ball(x: number, y: number, z: number, r: number, color: string, flat = 1) { return this.put(new THREE.SphereGeometry(r, 14, 10).scale(1, flat, 1), color, new THREE.Matrix4().setPosition(x, y, z)); }
  /** A plate with words, `w` wide. `m` puts it: it is read from +z, with its top at +y. */
  sign(k: Sign, w: number, m: THREE.Matrix4) { const [cx, cy, cw, ch] = cells[k]!, h = w * ch / cw, q = this.at.clone().multiply(m), at = (x: number, y: number): P3 => { const v = new THREE.Vector3(x, y, 0).applyMatrix4(q); return [v.x, v.y, v.z]; }; this.signs.quad(at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2), '#fff', [(cx + 1) / PX, 1 - (cy + ch - 1) / PX, (cx + cw - 1) / PX, 1 - (cy + 1) / PX]); return this; }
  /** Rubber mat with ribs along it. `y` is the floor. */
  mat(x0: number, x1: number, y: number, z0: number, z1: number) { this.box((x0 + x1) / 2, y + 0.005, (z0 + z1) / 2, x1 - x0, 0.01, z1 - z0, INK.mat); const n = Math.round((z1 - z0) / 0.045); for (let i = 1; i < n; i++) this.box((x0 + x1) / 2, y + 0.0125, z0 + (z1 - z0) * i / n, x1 - x0 - 0.05, 0.007, 0.013, '#34383b'); return this; }
  /** A travel mug in a wire ring. */
  mug(x: number, y: number, z: number, color: string = INK.green) { this.rod([x, y, z], [x, y + 0.008, z], 0.044, INK.rubber, 0.044, 18); this.rod([x, y + 0.008, z], [x, y + 0.13, z], 0.031, color, 0.037, 18); this.rod([x, y + 0.13, z], [x, y + 0.148, z], 0.0395, INK.rubber, 0.034, 18); this.rod([x, y + 0.05, z], [x, y + 0.062, z], 0.041, INK.steel, 0.041, 18); return this; }
  /** A handheld radio standing in its bracket, with its face to the driver at -x. */
  radio(x: number, y: number, z: number) { this.box(x, y + 0.03, z, 0.056, 0.06, 0.074, INK.iron); this.box(x, y + 0.09, z, 0.036, 0.15, 0.058, '#1d2022'); this.box(x - 0.02, y + 0.135, z, 0.004, 0.026, 0.04, '#7fa58c'); for (let i = 0; i < 4; i++) this.box(x - 0.0195, y + 0.085 + i * 0.008, z, 0.004, 0.0035, 0.036, '#4a4e51'); this.rod([x, y + 0.165, z - 0.017], [x, y + 0.32, z - 0.017], 0.0055, INK.rubber, 0.0035, 8); this.rod([x, y + 0.165, z + 0.014], [x, y + 0.181, z + 0.014], 0.008, INK.yellow, 0.008, 10); return this; }
  /** Work gloves, one on the other. */
  gloves(x: number, y: number, z: number, turn = 0) { const was = this.at; for (const [k, dx, dz, a] of [[0, 0, 0, 0], [1, 0.02, 0.012, 0.5]] as const) { this.at = was.clone().multiply(new THREE.Matrix4().makeRotationY(turn + a).setPosition(x + dx, y + k * 0.022, z + dz)); this.box(0.0, 0.011, 0, 0.1, 0.02, 0.084, INK.leather); this.box(-0.075, 0.012, 0, 0.056, 0.022, 0.092, '#39598a'); for (let i = 0; i < 4; i++) this.rod([0.045, 0.011, -0.031 + i * 0.0205], [0.105 - Math.abs(i - 1.4) * 0.008, 0.009, -0.034 + i * 0.0225], 0.0105, INK.leather, 0.009, 7); this.rod([0.0, 0.011, 0.038], [0.048, 0.01, 0.07], 0.0115, INK.leather, 0.009, 7); } this.at = was; return this; }
  /** Clipboard with the daily check, lying down with its top toward +x. */
  board(x: number, y: number, z: number, turn = 0, tip = 0) { const was = this.at; this.at = was.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, turn, tip, 'YZX')).setPosition(x, y, z)); this.box(0, 0.003, 0, 0.3, 0.006, 0.22, INK.board); this.box(0.128, 0.015, 0, 0.026, 0.012, 0.09, INK.steel); this.sign('sheet', 0.195, new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)).setPosition(-0.013, 0.0115, 0)); this.rod([-0.1, 0.0155, 0.104], [0.05, 0.0155, 0.1], 0.004, '#1f4fa0', 0.004, 8); this.at = was; return this; }
  /** Flip switches in a row along z on a face that looks along -x, tipped back by `tip`. */
  flips(x: number, y: number, z: number, n: number, step: number, up: (i: number) => boolean) { for (let i = 0; i < n; i++) { const q = z + (i - (n - 1) / 2) * step; this.rod([x, y, q], [x - 0.008, y, q], 0.009, INK.iron, 0.009, 10); this.rod([x - 0.006, y, q], [x - 0.026, y + (up(i) ? 0.014 : -0.014), q], 0.0035, INK.steel, 0.0048, 8); } return this; }
  build(name = 'fittings') {
    const g = new THREE.Group(), mesh = tinted(new THREE.Mesh(this.s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true })), MADE, this.roofed ? DRY : WET); g.name = mesh.name = name; mesh.geometry.deleteAttribute('uv'); if (this.roofed) (mesh.material as THREE.Material).userData.bare = true; mesh.receiveShadow = true; g.add(mesh);
    const t = this.signs.geometry(); if (t.attributes.position.count) { t.deleteAttribute('color'); const q = new THREE.Mesh(t, ink(this.roofed)); q.name = `${name}, words`; q.receiveShadow = true; g.add(q); } return g;
  }
}
/** Turns a plate: `out` is the way it faces, `up` where its top points. */
export const faces = (at: P3, out: P3, up: P3) => { const z = vec(out).normalize(), y = vec(up).addScaledVector(z, -vec(up).dot(z)).normalize(); return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(...at); };

/**
 * Around the seat of an open tow tug. `front` is the wall ahead of the driver's feet, `deck` the top of the hood, `floor` where the feet are,
 * `z` the middle of the seat and `side` the edge of the hood on the right.
 */
export function tugFittings(front: number, back: number, deck: number, floor: number, z: number, side: number) {
  const f = new Fit(), wall = front - 0.004, high = deck - floor;
  f.mat(front - 0.52, front - 0.03, floor, z - 0.27, z + 0.25);
  // On the wall under the instruments: the fuse box, and the loom that goes from the plate down behind the pedals.
  f.box(wall - 0.02, floor + high * 0.6, z + 0.33, 0.045, 0.11, 0.13, INK.plastic); f.box(wall - 0.045, floor + high * 0.6, z + 0.33, 0.008, 0.095, 0.115, INK.grey); for (const e of [-0.045, 0.045]) f.rod([wall - 0.048, floor + high * 0.6, z + 0.33 + e], [wall - 0.054, floor + high * 0.6, z + 0.33 + e], 0.006, INK.steel);
  f.tube([[front - 0.05, deck - 0.03, z + 0.2], [front - 0.028, deck - 0.1, z + 0.23], [front - 0.022, floor + high * 0.6 + 0.09, z + 0.3], [front - 0.024, floor + high * 0.6 + 0.05, z + 0.32]], 0.011, INK.rubber); f.tube([[front - 0.05, deck - 0.03, z - 0.2], [front - 0.024, deck - 0.12, z - 0.24], [front - 0.022, floor + 0.15, z - 0.25], [front - 0.024, floor + 0.02, z - 0.25]], 0.011, INK.rubber); for (const y of [0.3, 0.7]) f.box(front - 0.02, floor + high * y, z - 0.25, 0.034, 0.014, 0.05, INK.iron);
  // On the inside of the hood, by the right knee: the maker's plate, and a pocket with the papers.
  { const x = front - 0.42, y = deck - 0.17, q = side - 0.004; f.box(x, y, q - 0.02, 0.24, 0.17, 0.03, INK.plastic); f.box(x, y - 0.012, q - 0.038, 0.225, 0.125, 0.008, '#3a3e41'); f.box(x - 0.02, y + 0.1, q - 0.017, 0.16, 0.05, 0.008, INK.cream, 0.06); f.sign('data', 0.1, faces([front - 0.2, deck - 0.1, q - 0.003], [0, 0, -1], [0, 1, 0])); }
  // On top of it, in reach of the right hand: coffee, the radio to the tower, and gloves.
  const top = side + 0.078; f.mug(front - 0.34, deck + 0.006, top); f.radio(front - 0.47, deck + 0.002, top); if (front - back > 0.8) f.gloves(front - 0.7, deck + 0.012, top, 0.15);
  return f.build('tug fittings');
}

/** Inside the cab of the snow loader. The floor is at `y`, the cab runs from `x0` to `x1` and `w` to both sides, `roof` is its ceiling. The seat stands in the middle, with its cushion at `seat`. */
export function plowFittings(x0: number, x1: number, y: number, w: number, roof: number, seat: { x: number; y: number }) {
  const f = new Fit(true), wall = x1 - 0.1, s = w - 0.03, LINING = '#565b5e', PALE = '#b3b4ae';
  // Floor, the lining of the walls up to the glass, and the ceiling with a sun shade.
  f.box((x0 + wall) / 2 + 0.04, y + 0.006, 0, wall - x0 - 0.06, 0.012, s * 2, INK.plastic); f.mat(seat.x + 0.28, wall - 0.02, y + 0.012, -0.36, 0.36); f.box(wall, y + 0.27, 0, 0.02, 0.5, s * 2, LINING); f.box(x0 + 0.1, y + 0.36, 0, 0.02, 0.66, s * 2, LINING); for (const e of [-1, 1]) f.box(-1.17, y + 0.29, e * (s - 0.012), 0.52, 0.54, 0.02, LINING);
  f.box((x0 + x1) / 2 - 0.05, roof - 0.012, 0, x1 - x0 - 0.18, 0.016, 1.28, PALE); for (const z of [-0.33, 0.33]) f.box((x0 + x1) / 2 - 0.05, roof - 0.023, z, x1 - x0 - 0.24, 0.005, 0.012, '#8a8c88'); f.box(x1 - 0.36, roof - 0.045, -0.22, 0.2, 0.012, 0.62, '#3c4043', 0.14);
  // Over the windshield: the radio, a row of switches for lamps and fan, and a dome lamp.
  f.box(x1 - 0.33, roof - 0.065, 0.36, 0.15, 0.09, 0.42, INK.plastic); f.sign('radio', 0.17, faces([x1 - 0.412, roof - 0.065, 0.46], [-1, 0, 0], [0, 1, 0])); f.sign('pump', 0.19, faces([x1 - 0.412, roof - 0.074, 0.265], [-1, 0, 0], [0, 1, 0])); f.flips(x1 - 0.413, roof - 0.055, 0.265, 4, 0.0465, i => i < 3); f.box(-0.85, roof - 0.032, 0, 0.12, 0.026, 0.09, INK.cream);
  // Armrest on the right: the lever that lifts the blade, its sign, coffee and gloves.
  { const z = 0.43, x = seat.x + 0.12, top = seat.y + 0.1; f.box(x, (y + top) / 2, z, 0.62, top - y - 0.03, 0.19, INK.plastic); f.box(x - 0.16, top + 0.014, z, 0.29, 0.05, 0.15, INK.rubber); f.box(x + 0.16, top - 0.006, z, 0.29, 0.014, 0.18, '#1c1f21'); f.rod([x + 0.13, top, z - 0.02], [x + 0.13, top + 0.035, z - 0.02], 0.034, INK.rubber, 0.018, 16); f.rod([x + 0.13, top + 0.03, z - 0.02], [x + 0.145, top + 0.13, z - 0.02], 0.008, INK.steel); f.ball(x + 0.148, top + 0.15, z - 0.02, 0.026, INK.rubber, 1.35); f.rod([x + 0.146, top + 0.178, z - 0.02], [x + 0.1465, top + 0.188, z - 0.02], 0.009, INK.red); f.sign('blade', 0.1, faces([x + 0.245, top + 0.0035, z], [0, 1, 0], [1, 0, 0])); f.mug(wall - 0.12, y + 0.515, 0.56, INK.red); f.box(wall - 0.09, y + 0.498, 0.56, 0.17, 0.018, 0.16, INK.plastic); }
  // Heater by the left knee with its slats and two knobs, a grab rail, a fire extinguisher behind the seat, and the papers.
  f.box(wall - 0.08, y + 0.3, -0.52, 0.14, 0.3, 0.3, INK.plastic); for (let i = 0; i < 5; i++) f.box(wall - 0.153, y + 0.25 + i * 0.03, -0.52, 0.008, 0.01, 0.24, '#5b6064', 0.4); for (const e of [-0.06, 0.06]) f.rod([wall - 0.15, y + 0.415, -0.52 + e], [wall - 0.172, y + 0.415, -0.52 + e], 0.017, INK.rubber, 0.014, 14); f.sign('high', 0.22, faces([wall - 0.013, y + 0.475, -0.2], [-1, 0, 0], [0, 1, 0]));
  f.rod([x0 + 0.18, y + 0.02, -0.55], [x0 + 0.18, y + 0.4, -0.55], 0.055, INK.red, 0.055, 18); f.rod([x0 + 0.18, y + 0.4, -0.55], [x0 + 0.18, y + 0.45, -0.55], 0.03, INK.rubber, 0.018, 12); f.box(x0 + 0.18, y + 0.24, -0.55, 0.116, 0.02, 0.116, INK.iron);
  return f.build('cab');
}

/** In the golf cart, in the frame of its drawing: the wall of the dash is at x 1.175, the driver at z -0.27, the bench 0.8 high. */
export function cartFittings() {
  const f = new Fit(), wall = 1.166; for (const e of [-1, 1]) f.mat(0.62, 1.13, 0.326, e * 0.27 - 0.215, e * 0.27 + 0.215);
  // Behind the wheel the battery, then the key with its tag, the switch for forward and back, and a reminder.
  f.box(wall, 0.878, -0.27, 0.014, 0.066, 0.17, INK.plastic, 0.1); f.sign('battery', 0.15, faces([wall - 0.0115, 0.879, -0.27], [-1, 0.1, 0], [0, 1, 0]));
  f.box(wall, 0.662, 0.0, 0.014, 0.104, 0.066, INK.plastic); f.sign('drive', 0.055, faces([wall - 0.0115, 0.662, 0.0], [-1, 0, 0], [0, 1, 0])); f.rod([wall - 0.008, 0.675, -0.011], [wall - 0.035, 0.688, -0.011], 0.006, INK.steel, 0.009, 10); f.box(1.146, 0.67, -0.12, 0.022, 0.024, 0.005, INK.steel); f.box(1.143, 0.632, -0.12, 0.004, 0.046, 0.026, INK.red);
  f.sign('brake', 0.2, faces([wall + 0.0025, 0.664, 0.25], [-1, 0, 0], [0, 1, 0]));
  // The radio stands on a small shelf under the right bin, and the papers and gloves lie on the bench.
  f.box(1.142, 0.722, 0.36, 0.066, 0.012, 0.1, INK.plastic); f.radio(1.138, 0.728, 0.36); f.board(0.44, 0.803, 0.3, 0.18); f.gloves(0.3, 0.803, 0.06, 0.9);
  return f.build('cart fittings');
}

/** The radio and the row of switches under it, in the middle of a truck's dash. `x`, `y`, `z` is the middle of its face, which looks along -x. */
function stack(f: Fit, x: number, y: number, z: number) { f.box(x + 0.06, y, z, 0.12, 0.16, 0.26, INK.plastic); f.sign('radio', 0.19, faces([x - 0.003, y + 0.036, z], [-1, 0, 0], [0, 1, 0])); f.rod([x, y + 0.036, z + 0.112], [x - 0.016, y + 0.036, z + 0.112], 0.011, INK.rubber, 0.009, 14); f.sign('pump', 0.21, faces([x - 0.003, y - 0.042, z], [-1, 0, 0], [0, 1, 0])); f.flips(x - 0.004, y - 0.03, z, 4, 0.0515, i => i !== 2); }
/** A vent with slats, looking along -x. */
const vent = (f: Fit, x: number, y: number, z: number) => { f.box(x, y, z, 0.016, 0.066, 0.13, INK.rubber); for (let i = 0; i < 4; i++) f.box(x - 0.01, y - 0.021 + i * 0.014, z, 0.012, 0.004, 0.116, INK.plastic, 0.5); };
/** The inside of a door: lining, armrest, pull handle, window crank and a pocket with papers. `e` is the side. */
function door(f: Fit, x0: number, x1: number, y0: number, y1: number, z: number, e: number) { const x = (x0 + x1) / 2, h = y1 - y0, q = z - e * 0.014; f.box(x, (y0 + y1) / 2, z, x1 - x0, h, 0.02, INK.grey); f.box(x - 0.08, y0 + h * 0.62, z - e * 0.045, 0.42, 0.045, 0.07, INK.plastic); f.tube([[x + 0.2, y0 + h * 0.66, q], [x + 0.21, y0 + h * 0.67, q - e * 0.04], [x + 0.33, y0 + h * 0.76, q - e * 0.04], [x + 0.34, y0 + h * 0.77, q]], 0.009, INK.rubber); f.rod([x + 0.08, y0 + h * 0.34, q], [x + 0.08, y0 + h * 0.34, q - e * 0.022], 0.02, INK.steel, 0.016, 14); f.rod([x + 0.08, y0 + h * 0.34, q - e * 0.022], [x + 0.16, y0 + h * 0.42, q - e * 0.026], 0.006, INK.steel); f.box(x - 0.12, y0 + h * 0.2, z - e * 0.03, 0.34, h * 0.26, 0.04, INK.plastic); f.box(x - 0.1, y0 + h * 0.32, z - e * 0.028, 0.24, h * 0.18, 0.008, INK.cream, 0.05); }

/** The cab of the fuel truck, in the frame of its drawing: floor at 1.12, the driver at z -0.46, the dash across at x 2.09. */
export function fuelCab() {
  const f = new Fit(true), fl = 1.12; for (const z of [-0.46, 0.46]) f.mat(1.55, 2.24, fl, z - 0.27, z + 0.27); for (const e of [-1, 1]) door(f, 0.78, 2.075, fl + 0.02, 1.71, e * 0.955, e);
  // Round the instruments: a housing with a brow. Then vents, radio and switches, and the drawer on the other side with its reminder.
  f.box(2.1, 1.59, -0.46, 0.2, 0.2, 0.5, INK.plastic); f.box(2.09, 1.752, -0.46, 0.2, 0.014, 0.5, INK.rubber, -0.1); f.box(2.268, 1.4, 0, 0.02, 0.56, 1.9, INK.rubber); for (const e of [-1, 1]) f.box(2.16, 1.42, e * 0.952, 0.21, 0.58, 0.02, INK.plastic); vent(f, 2.08, 1.66, -0.85); vent(f, 2.08, 1.66, 0.06); vent(f, 2.08, 1.66, 0.84); stack(f, 2.055, 1.515, 0.06);
  f.box(2.076, 1.645, 0.46, 0.02, 0.105, 0.5, INK.plastic); f.box(2.064, 1.682, 0.46, 0.012, 0.014, 0.1, INK.iron); f.sign('fuel', 0.24, faces([2.0615, 1.632, 0.3], [-1, 0, 0], [0, 1, 0]).multiply(new THREE.Matrix4().makeScale(0.9, 0.9, 1)));
  // Between the seats a box with the papers on it and the coffee ahead of them, and the gloves on top of the dash.
  f.box(1.36, fl + 0.19, 0, 0.62, 0.38, 0.27, INK.plastic); f.box(1.36, fl + 0.388, 0, 0.6, 0.016, 0.28, INK.rubber); f.board(1.3, fl + 0.398, 0, 0.05); f.mug(1.585, fl + 0.397, 0.03, INK.green); f.gloves(2.14, 1.735, 0.42, 1.4);
  // The ceiling, a lamp in it, and the belts on their posts.
  f.box(1.24, 2.385, 0, 0.9, 0.014, 1.62, '#b3b4ae'); f.box(1.45, 2.365, 0, 0.11, 0.026, 0.16, INK.cream); for (const e of [-1, 1]) { f.box(0.93, 1.72, e * 0.885, 0.05, 1.16, 0.006, INK.rubber, 0.09); f.box(0.88, 2.2, e * 0.89, 0.06, 0.07, 0.02, INK.iron); }
  return f.build('fuel cab');
}
/** The cab of the catering truck: floor at 0.82, the driver at z -0.6, the lid over the engine in the middle. */
export function caterCab() {
  const f = new Fit(true); f.mat(2.98, 3.56, 0.82, -0.79, -0.31); f.mat(2.98, 3.56, 0.82, 0.31, 0.79); for (const e of [-1, 1]) door(f, 2.62, 3.52, 1.025, 1.235, e * 1.083, e);
  stack(f, 3.535, 1.125, 0.0); f.sign('high', 0.24, faces([3.567, 1.12, 0.55], [-1, 0, 0], [0, 1, 0])); f.board(2.97, 1.085, 0.61, 0.12); f.mug(3.2, 1.05, 0.12, INK.red); f.gloves(2.92, 1.062, 0.09, 0.4);
  return f.build('catering cab');
}
