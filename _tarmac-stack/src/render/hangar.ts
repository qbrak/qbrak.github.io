import * as THREE from 'three';
import type { Obstacle, Zone } from '../engine/index.ts';
import { DUSK } from './billings.ts';
import { drawEmblem } from './sign.ts';
import { Soup, type Cell, type P3 } from './soup.ts';

/**
 * A steel hangar drawn round the walls the physics uses, after the newer hangars at Edwards Jet Center: light grey ribbed
 * metal, dark green trim, a low gable and a one-piece door that folds up and out. The frames stand exactly where the
 * physics has the wall face and the metal skin sits behind them, so nothing can be seen to pass through a post.
 * When the camera is above or behind it, the roof and the walls in the way are taken off, as in a cutaway model.
 */
export type HangarPart = 'roof' | 'back' | 'left' | 'right';
const T = 0.6, SKIN = 0.4, S = 1024, CREAM = '#f1f2ef', TRIM = '#2f5c46', WALL = '#d3d7d6', STEEL = '#4d524f', FRAME = '#5a605c';
const cell = (x: number, y: number, w: number, h: number): Cell => [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];
const RIB = cell(0, 0, 256, 256), LINER = cell(256, 0, 256, 256), ROOF = cell(512, 0, 256, 256), DOOR = cell(768, 0, 256, 256), CHEST = cell(0, 256, 160, 128), LADDER = cell(160, 256, 80, 200), BAND = cell(256, 256, 224, 256), LAMP = cell(512, 256, 64, 64), PLAIN: Cell = [600 / S, 1 - 290 / S, 600 / S, 1 - 290 / S], SAFE = cell(640, 256, 128, 128), PANEL = cell(768, 256, 96, 128), EXIT = cell(864, 256, 128, 64), PERSON = cell(512, 384, 100, 200), BOARD = cell(640, 384, 256, 128), NAME = cell(0, 512, 1024, 128), EMBLEM = cell(0, 640, 256, 256);

/** One picture for the whole building. */
function atlas(name: string) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, box = (x: number, y: number, w: number, h: number, s: string) => { g.fillStyle = s; g.fillRect(x, y, w, h); }; box(0, 0, S, S, '#fff');
  for (let x = 0; x < 256; x += 16) { box(x, 0, 3, 256, 'rgba(50,60,66,.30)'); box(x + 3, 0, 4, 256, 'rgba(50,60,66,.12)'); box(x + 11, 0, 2, 256, 'rgba(255,255,255,.7)'); }
  // White insulation between the girts, dimpled by the banding.
  for (let y = 0; y < 256; y += 64) { const q = g.createLinearGradient(0, y, 0, y + 64); q.addColorStop(0, '#e2e4e1'); q.addColorStop(0.2, '#fafbf9'); q.addColorStop(0.8, '#f6f7f5'); q.addColorStop(1, '#dcdedb'); g.fillStyle = q; g.fillRect(256, y, 256, 64); box(256, y + 28, 256, 2, 'rgba(90,95,95,.09)'); } for (let x = 256; x < 512; x += 85) box(x, 0, 2, 256, 'rgba(90,95,95,.12)');
  for (let x = 512; x < 768; x += 32) { box(x, 0, 3, 256, 'rgba(60,70,76,.25)'); box(x + 3, 0, 3, 256, 'rgba(255,255,255,.6)'); }
  for (let x = 768; x < 1024; x += 16) box(x, 0, 2, 256, 'rgba(50,60,66,.25)'); for (const y of [0, 84, 168, 250]) box(768, y, 256, 6, 'rgba(70,80,86,.55)');
  // What stands and hangs along the walls, after a photo of the real inside: red tool chests, a red ladder, a ribbed lower band.
  box(0, 256, 160, 128, '#b3221f'); for (let i = 0; i < 6; i++) { box(6, 264 + i * 19, 98, 16, '#c92c27'); box(30, 268 + i * 19, 50, 3, '#e9e2de'); if (i < 5) { box(110, 264 + i * 23, 44, 20, '#c92c27'); box(120, 269 + i * 23, 24, 3, '#e9e2de'); } } box(0, 378, 160, 6, '#26292b');
  box(160, 256, 80, 200, '#eceeea'); g.strokeStyle = '#c4362a'; g.lineWidth = 7; for (const e of [-1, 1]) { g.beginPath(); g.moveTo(200 + e * 12, 258); g.lineTo(200 + e * 32, 454); g.stroke(); } g.lineWidth = 5; for (let i = 0; i < 8; i++) { const y = 276 + i * 23, q = 13 + i * 2.4; g.beginPath(); g.moveTo(200 - q, y); g.lineTo(200 + q, y); g.stroke(); }
  box(256, 256, 224, 256, '#f0f3f4'); for (let x = 256; x < 480; x += 14) { box(x, 256, 3, 256, 'rgba(80,95,105,.22)'); box(x + 3, 256, 3, 256, 'rgba(255,255,255,.8)'); } box(256, 256, 224, 5, 'rgba(90,100,104,.5)');
  box(512, 256, 64, 64, '#fff');
  box(640, 256, 128, 128, '#c8202c'); g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('FIRE', 704, 300); box(692, 312, 24, 52, '#fff'); box(697, 304, 14, 10, '#fff');
  box(768, 256, 96, 128, '#aab0b3'); box(774, 262, 84, 116, '#bcc2c5'); box(844, 312, 6, 18, '#40464a'); box(780, 268, 34, 14, '#e0b72c');
  box(864, 256, 128, 64, '#0f7a3f'); g.fillStyle = '#fff'; g.font = 'bold 44px sans-serif'; g.fillText('EXIT', 928, 304);
  box(512, 384, 100, 200, '#5c6a70'); box(518, 390, 88, 194, '#dfe3e3'); box(538, 408, 48, 62, '#8fa9b8'); box(590, 486, 8, 20, '#3a4044');
  box(640, 384, 256, 128, '#2f3a36'); box(646, 390, 244, 116, '#f7f7f2'); g.fillStyle = '#9b2626'; g.font = 'bold 21px sans-serif'; g.fillText('WING WALKERS REQUIRED', 768, 424, 232); g.fillStyle = '#26302c'; g.font = '19px sans-serif'; g.fillText('Check tail height before', 768, 456, 230); g.fillText('you push. Chock and ground.', 768, 482, 230);
  box(0, 512, 1024, 128, WALL); for (let x = 0; x < 1024; x += 16) box(x, 512, 2, 128, 'rgba(50,60,66,.16)'); g.fillStyle = TRIM; g.font = 'bold 84px "Arial Narrow", "Helvetica Neue", sans-serif'; g.fillText(name.toUpperCase(), 512, 606, 980);
  // The emblem fills its cell turned by an eighth, because the diamond is one quad standing on a corner.
  g.save(); g.translate(128, 768); g.rotate(Math.PI / 4); drawEmblem(g, 0, 0, 180); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Sealed concrete: control joints, tyre marks, a trench drain at the door. */
function floorPicture(w: number, d: number) {
  const k = 1024 / Math.max(w, d), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(d * k); const g = c.getContext('2d')!; let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.scale(k, k); g.fillStyle = '#e0dfd9'; g.fillRect(0, 0, w, d);
  for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * d, q = 1.5 + r() * 5, e = g.createRadialGradient(x, y, 0, x, y, q), v = r() < 0.5 ? '255,255,252' : '110,112,112'; e.addColorStop(0, `rgba(${v},.13)`); e.addColorStop(1, `rgba(${v},0)`); g.fillStyle = e; g.fillRect(x - q, y - q, q * 2, q * 2); }
  g.lineCap = 'round'; for (let i = 0; i < 9; i++) { const x = w * (0.2 + 0.6 * r()), b = (r() - 0.5) * 5; for (const o of [0, 0.28]) { g.strokeStyle = 'rgba(70,68,62,.09)'; g.lineWidth = 0.17; g.beginPath(); g.moveTo(x + o, d); g.bezierCurveTo(x + o, d * 0.7, x + b + o, d * 0.6, x + b + o, d * (0.1 + 0.4 * r())); g.stroke(); } }
  g.strokeStyle = 'rgba(120,120,114,.45)'; g.lineWidth = 0.04; for (let x = 6.1; x < w - 1; x += 6.1) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, d); g.stroke(); } for (let y = 6.1; y < d - 1; y += 6.1) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  for (let i = 0; i < 14; i++) { const x = r() * w, y = r() * d, q = 0.12 + r() * 0.35; g.fillStyle = 'rgba(92,86,74,.12)'; g.beginPath(); g.ellipse(x, y, q, q * 0.7, r() * 3, 0, 7); g.fill(); } g.fillStyle = '#5d6163'; g.fillRect(0, d - 0.75, w, 0.3); g.fillStyle = 'rgba(20,22,24,.7)'; for (let x = 0; x < w; x += 0.2) g.fillRect(x, d - 0.71, 0.09, 0.22);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Is this obstacle one of the three walls of a hangar? */
export const hangarWall = (o: Obstacle) => /^hangar (back|left|right) wall$/.test(o.name);

export class Hangar {
  readonly root = new THREE.Group(); private parts: Record<HangarPart, THREE.Mesh>; private seen: Record<HangarPart, number> = { roof: 1, back: 1, left: 1, right: 1 }; private x0: number; private x1: number; private z0: number; private z1: number; readonly eave: number; readonly middle: THREE.Vector3;
  constructor(readonly zone: Zone, walls: Obstacle[], name: string) {
    const by = (k: string) => walls.find(w => w.name.includes(k))!, L = by('left'), R = by('right'), B = by('back'), h = L.h, x0 = this.x0 = L.x + L.w / 2, x1 = this.x1 = R.x - R.w / 2, z0 = this.z0 = B.z + B.d / 2, z1 = this.z1 = L.z + L.d / 2, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, H = this.eave = h + 1.5, rise = w / 2 / 9, top = (x: number) => H + rise * (1 - Math.abs(x - cx) / (w / 2 + T)); this.middle = new THREE.Vector3(cx, h * 0.8, (z0 + z1) / 2);
    const map = atlas(name), inside = { map, vertexColors: true, roughness: 0.75, envMapIntensity: 0.35 };
    const X0 = x0 - T, X1 = x1 + T, Z0 = z0 - T, Z1 = z1, bay = d / Math.max(2, Math.round(d / 6)), bays = Math.round(d / bay), col = w / Math.max(3, Math.round(w / 6)), cols = Math.round(w / col), soup = () => new Soup(PLAIN);
    /** Darker towards the floor and the corners, as lamps overhead leave it. */ const lit = (y: number) => 0.62 + 0.34 * Math.min(1, y / h);
    const sheet = (s: Soup, a: P3, b: P3, y0: number, y1: number, c: string, q: Cell, shade = true) => { const k = Math.max(1, Math.round((y1 - y0) / 4)); for (let i = 0; i < k; i++) { const lo = y0 + (y1 - y0) * i / k, hi = y0 + (y1 - y0) * (i + 1) / k, m = shade ? lit(lo) : 1, n = shade ? lit(hi) : 1; s.quad([a[0], lo, a[2]], [b[0], lo, b[2]], [b[0], hi, b[2]], [a[0], hi, a[2]], c, q, [m, m, n, n]); } };
    const lined = (s: Soup, a: P3, b: P3) => { sheet(s, a, b, 2.4, H, CREAM, LINER); sheet(s, a, b, 0, 2.4, '#eef1f2', BAND); }, back = soup(), left = soup(), right = soup(), roof = soup(), base = soup();
    // A foundation down into the ground. The ramp falls away for drainage, and without this the sky and the ramp behind showed through under the walls.
    { const o = 0.04, y = -1.6, c = '#8d908c', a: [number, number][] = [[X0 - o, Z0 - o], [X1 + o, Z0 - o], [X1 + o, Z1 + 0.03], [X0 - o, Z1 + 0.03]]; for (let i = 0; i < 4; i++) { const [px, pz] = a[(i + 1) % 4], [qx, qz] = a[i], hi = i === 2 ? 0 : 0.08; base.quad([px, y, pz], [qx, y, qz], [qx, hi, qz], [px, hi, pz], c); } }
    // Side walls: skin inside and out, a post at each frame, a rail at waist height.
    for (const [s, face, out, dir] of [[left, x0, X0, 1], [right, x1, X1, -1]] as const) {
      const skin = face - dir * SKIN;
      for (let i = 0; i < bays; i++) { const a = z0 + bay * i - (i ? 0 : SKIN), b = z0 + bay * (i + 1); if (dir > 0) { lined(s, [skin, 0, b], [skin, 0, a]); sheet(s, [out, 0, i ? a : Z0], [out, 0, b], 0, H, WALL, RIB, false); } else { lined(s, [skin, 0, a], [skin, 0, b]); sheet(s, [out, 0, b], [out, 0, i ? a : Z0], 0, H, WALL, RIB, false); } }
      for (let i = 0; i <= bays; i++) { const z = Math.min(z1 - 0.16, Math.max(z0 + 0.16, z0 + bay * i)); s.box(Math.min(skin, face), 0, z - 0.02, Math.max(skin, face), H, z + 0.02, STEEL, 'yY'); s.box(Math.min(face, face - dir * 0.03), 0, z - 0.15, Math.max(face, face - dir * 0.03), H, z + 0.15, FRAME, 'yY'); s.box(Math.min(face - dir * 0.02, face + dir * 0.006), 1.5, z - 0.1, Math.max(face - dir * 0.02, face + dir * 0.006), 3.1, z + 0.1, '#e2b52a', 'yY'); }
      s.box(Math.min(out, face), H - 0.02, Z0, Math.max(out, face), H, Z1, '#4a5154', 'y'); s.box(Math.min(out, face), 0, z1 - 0.05, Math.max(out, face), H, z1 + 0.02, TRIM, 'yYz'); s.box(out - 0.03, 0, Z0, out + 0.03, 0.5, Z1, TRIM, 'yz');
      /* A finger's width behind the posts, never level with them. */ const curb = face - dir * 0.015, edge = out + dir * 0.02; base.box(Math.min(edge, curb), 0, z0, Math.max(edge, curb), 0.22, z1, '#d6d8d6', 'y'); base.box(Math.min(edge, curb), 0.22, z0, Math.max(edge, curb), 0.5, z1, '#e2b52a', 'y');
      // What hangs on a hangar wall, flat in the depth of the frames.
      const hang = (z: number, y: number, wd: number, ht: number, q: Cell) => { const x = skin + dir * 0.06; if (dir > 0) s.quad([x, y, z + wd / 2], [x, y, z - wd / 2], [x, y + ht, z - wd / 2], [x, y + ht, z + wd / 2], '#fff', q); else s.quad([x, y, z - wd / 2], [x, y, z + wd / 2], [x, y + ht, z + wd / 2], [x, y + ht, z - wd / 2], '#fff', q); };
      hang(z1 - bay * 0.5, 1.35, 0.6, 0.6, SAFE); hang(z0 + bay * 0.5, 0.1, 1.05, 2.1, PERSON); hang(z0 + bay * 0.5, 2.35, 0.7, 0.35, EXIT); if (dir > 0) { hang(z0 + bay * 1.5, 1.3, 0.9, 1.2, PANEL); hang(z0 + bay * 1.5 + 1.1, 1.3, 0.7, 0.95, PANEL); } else hang(z1 - bay * 1.5, 1.7, 2.4, 1.2, BOARD);
    }
    { const s = back, skin = z0 - SKIN;
      for (let i = 0; i < cols; i++) { const a = x0 + col * i - (i ? 0 : SKIN), b = x0 + col * (i + 1) + (i === cols - 1 ? SKIN : 0); lined(s, [a, 0, skin], [b, 0, skin]); sheet(s, [b, 0, Z0], [a, 0, Z0], 0, H, WALL, RIB, false); }
      for (const [a, b] of [[X0, cx], [cx, X1]]) { s.quad([a, H, skin], [b, H, skin], [b, top(b), skin], [a, top(a), skin], CREAM, PLAIN); s.quad([b, H, Z0], [a, H, Z0], [a, top(a), Z0], [b, top(b), Z0], WALL, PLAIN); } for (const [a, b] of [[X0, x0], [x1, X1]]) { s.quad([b, 0, Z0], [a, 0, Z0], [a, H, Z0], [b, H, Z0], WALL); }
      for (let i = 1; i < cols; i++) { const x = x0 + col * i; s.box(x - 0.02, 0, skin, x + 0.02, H, z0, STEEL, 'yY'); s.box(x - 0.13, 0, z0 - 0.03, x + 0.13, H, z0, FRAME, 'yY'); }
      s.box(X0, H - 0.02, Z0, X1, H, z0, '#4a5154', 'y'); base.box(X0 + 0.02, 0, Z0 + 0.02, X1 - 0.02, 0.22, z0 - 0.015, '#d6d8d6', 'y'); base.box(X0 + 0.02, 0.22, Z0 + 0.02, X1 - 0.02, 0.5, z0 - 0.015, '#e2b52a', 'y');
      for (let i = 1; i < cols; i++) { const x = x0 + col * i; s.box(x - 0.09, 1.5, z0 - 0.02, x + 0.09, 3.1, z0 + 0.01, '#e2b52a', 'yYz'); }
      const put = (x: number, y: number, wd: number, ht: number, dp: number, q: Cell, c = '#7d1a18') => { s.box(x - wd / 2, y, skin, x + wd / 2, y + ht, skin + dp, c, 'y'); s.quad([x - wd / 2, y, skin + dp + 0.004], [x + wd / 2, y, skin + dp + 0.004], [x + wd / 2, y + ht, skin + dp + 0.004], [x - wd / 2, y + ht, skin + dp + 0.004], '#fff', q); };
      put(x0 + col * 0.5, 0, 1.5, 1.15, 0.36, CHEST); put(x0 + col * 0.5 + 1.62, 0, 1.5, 1.15, 0.36, CHEST); put(x1 - col * 1.5, 0, 1.5, 1.15, 0.36, CHEST); put(x1 - col * 0.5, 0.05, 1.1, 2.75, 0.08, LADDER, '#eceeea'); }
    // Roof: metal outside, white liner inside on tapered rafters and purlins, two rows of lamps, radiant heater tubes.
    const under = (x: number) => top(x) - 0.35;
    for (let i = 0; i < bays; i++) { const a = i ? z0 + bay * i : Z0 - 0.4, b = i === bays - 1 ? Z1 + 0.5 : z0 + bay * (i + 1); for (const [p, q] of [[X0 - 0.4, cx], [cx, X1 + 0.4]]) for (let k = 0; k < 3; k++) { const u = p + (q - p) * k / 3, v = p + (q - p) * (k + 1) / 3; roof.quad([u, top(u), b], [v, top(v), b], [v, top(v), a], [u, top(u), a], '#dfe2e2', ROOF); roof.quad([u, under(u), a], [v, under(v), a], [v, under(v), b], [u, under(u), b], '#eceeea', LINER, [0.8, 0.8, 0.8, 0.8]); } }
    for (let i = 0; i <= bays; i++) { const z = Math.min(z1 - 0.2, z0 + bay * i + (i ? 0 : 0.2)); for (const [a, b, da, db] of [[x0, cx, 0.95, 0.5], [cx, x1, 0.5, 0.95]]) { for (const e of [-1, 1]) { const q: P3[] = [[a, under(a) - da, z + e * 0.02], [b, under(b) - db, z + e * 0.02], [b, under(b), z + e * 0.02], [a, under(a), z + e * 0.02]]; e > 0 ? roof.quad(q[0], q[1], q[2], q[3], STEEL) : roof.quad(q[1], q[0], q[3], q[2], STEEL); } roof.quad([a, under(a) - da, z - 0.13], [b, under(b) - db, z - 0.13], [b, under(b) - db, z + 0.13], [a, under(a) - da, z + 0.13], FRAME); } }
    for (let x = x0 + 1.5; x < x1; x += 1.6) roof.box(x - 0.04, under(x) - 0.1, z0, x + 0.04, under(x) - 0.02, z1, '#9da3a1', 'YzZ');
    const glow = soup(); for (let i = 0; i < bays; i++) for (let k = 0, n = Math.max(2, Math.round(w / 9)); k < n; k++) { const x = x0 + w * (k + 0.5) / n, z = z0 + bay * (i + 0.5), y = Math.max(h + 0.12, under(x) - 1.05); roof.box(x - 0.62, y + 0.02, z - 0.34, x + 0.62, y + 0.12, z + 0.34, '#8d9396', 'y'); glow.quad([x - 0.58, y, z - 0.3], [x + 0.58, y, z - 0.3], [x + 0.58, y, z + 0.3], [x - 0.58, y, z + 0.3], '#ffffff', LAMP); for (const e of [-0.5, 0.5]) roof.box(x + e - 0.01, y + 0.1, z - 0.01, x + e + 0.01, under(x), z + 0.01, '#70777b', 'yY'); }
    for (const x of [x0 + 1.6, x1 - 1.6]) { const y = Math.max(h + 0.15, under(x) - 0.8); roof.box(x - 0.06, y, z0 + 1.5, x + 0.06, y + 0.12, z1 - 2.5, '#4c5256'); roof.box(x - 0.3, y + 0.14, z0 + 1.4, x + 0.3, y + 0.17, z1 - 2.4, '#c9cdd0'); }
    // Front: header, gable with the name and a green diamond, and the door folded out like a canopy.
    for (const e of [0, 1]) for (const [a, b] of [[X0, cx], [cx, X1]]) { const z = e ? Z1 + 0.02 : Z1 - 0.3; if (e) { roof.quad([a, h, z], [b, h, z], [b, H, z], [a, H, z], WALL, RIB); roof.quad([a, H, z], [b, H, z], [b, top(b), z], [a, top(a), z], WALL); } else { roof.quad([b, h, z], [a, h, z], [a, top(a), z], [b, top(b), z], CREAM); } } roof.quad([X0, h, Z1 - 0.3], [X1, h, Z1 - 0.3], [X1, h, Z1 + 0.02], [X0, h, Z1 + 0.02], '#8c9396');
    const nh = 0.95, nw = nh * 8, dz = Z1 + 0.05, dy = H + rise * 0.42, r = Math.min(0.75, rise * 0.55 + 0.25); roof.quad([cx + r * 1.5, h + 0.3, dz], [cx + r * 1.5 + nw, h + 0.3, dz], [cx + r * 1.5 + nw, h + 0.3 + nh, dz], [cx + r * 1.5, h + 0.3 + nh, dz], '#fff', NAME); roof.quad([cx, dy - r * 1.3, dz + 0.01], [cx + r, dy, dz + 0.01], [cx, dy + r * 1.3, dz + 0.01], [cx - r, dy, dz + 0.01], '#fff', EMBLEM);
    for (const [a, b] of [[X0 - 0.4, cx], [cx, X1 + 0.4]]) roof.quad([a, top(a) - 0.4, Z1 + 0.5], [b, top(b) - 0.4, Z1 + 0.5], [b, top(b) + 0.02, Z1 + 0.5], [a, top(a) + 0.02, Z1 + 0.5], TRIM); for (const [x, f] of [[X0 - 0.4, -1], [X1 + 0.4, 1]]) { const y = top(x), a: P3 = [x, y - 0.4, Z0 - 0.4], b: P3 = [x, y - 0.4, Z1 + 0.5], c: P3 = [x, y + 0.02, Z1 + 0.5], e: P3 = [x, y + 0.02, Z0 - 0.4]; f < 0 ? roof.quad(a, b, c, e, TRIM) : roof.quad(b, a, e, c, TRIM); }
    { const len = h * 0.92, a = h + 0.12, b = a + len * 0.16, z = Z1 + 0.1, n = cols; for (let i = 0; i < n; i++) { const u = x0 + w * i / n, v = x0 + w * (i + 1) / n; roof.quad([u, a, z], [v, a, z], [v, b, z + len], [u, b, z + len], '#d9dddc', DOOR); roof.quad([u, b + 0.18, z + len], [v, b + 0.18, z + len], [v, a + 0.18, z], [u, a + 0.18, z], WALL, DOOR); } roof.quad([x0, b, z + len], [x1, b, z + len], [x1, b + 0.18, z + len], [x0, b + 0.18, z + len], TRIM);
      for (const x of [x0 + 0.2, x1 - 0.2]) { const g = new THREE.CylinderGeometry(0.06, 0.06, len * 0.62, 6), m = new THREE.Matrix4().lookAt(new THREE.Vector3(0, h - 1.9, z), new THREE.Vector3(0, a + len * 0.075, z + len * 0.5), new THREE.Vector3(0, 1, 0)).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)); m.setPosition(x, (h - 1.9 + a + len * 0.075) / 2, z + len * 0.25); roof.add(g, m, '#8f979b'); } }
    // The floor is glossy: work out where the mirrored view ray lands, on a lamp or out of the door.
    const across = Math.max(2, Math.round(w / 9)), gloss = `
        vec3 e = normalize(hP - (cameraPosition)); vec3 m = vec3(e.x, -e.y, e.z); float F = .035 + .55 * pow(1. - m.y, 5.); vec2 cell = vec2(${(w / across).toFixed(3)}, ${bay.toFixed(3)}); vec2 p = hP.xz + m.xz * ${(h + 1).toFixed(2)} / max(m.y, .03) - vec2(${x0.toFixed(3)}, ${z0.toFixed(3)});
        float wave = texture2D(map, vMapUv * 3.).r - .85; vec2 near_ = (fract(p / cell) - .5) * cell / vec2(1.25 + 2. * F, .95 + 5. * F); float room = step(0., p.x) * step(p.x, ${w.toFixed(3)}) * step(0., p.y) * step(p.y, ${d.toFixed(3)}); reflectedLight.indirectSpecular += vec3(1., .99, .95) * exp(-dot(near_, near_) * 1.3) * room * (F * 2.6 + .05) * (1. + wave * 2.);
        float out_ = m.z > 0. ? m.y * (${z1.toFixed(3)} - hP.z) / m.z : 99.; reflectedLight.indirectSpecular += mix(vec3(.62, .74, .86), vec3(.12, .06, .15), dusk) * F * smoothstep(${(h + 0.6).toFixed(2)}, ${(h - 1.2).toFixed(2)}, out_);`;
    // Inside surfaces are lit by the lamps, not the sun: the door faces north and the roof keeps the rest out.
    const lamps = (m: THREE.MeshStandardMaterial, outside: boolean) => { m.onBeforeCompile = p => { p.uniforms.dusk = DUSK; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 hP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nhP = position;'); p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 hP; uniform float dusk;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { bool in_ = ${outside ? `hP.x > ${(x0 - 0.45).toFixed(2)} && hP.x < ${(x1 + 0.45).toFixed(2)} && hP.z > ${(z0 - 0.45).toFixed(2)} && hP.z < ${(z1 - 0.02).toFixed(2)} && normal.y == normal.y` : 'true'}; if (in_) { reflectedLight.directDiffuse = vec3(0.); reflectedLight.directSpecular = vec3(0.); float day = smoothstep(${(z1 - d * 0.75).toFixed(1)}, ${(z1 + 1).toFixed(1)}, hP.z); reflectedLight.indirectDiffuse = material.diffuseColor * (vec3(1., .985, .95) * .74 + mix(vec3(.72, .86, 1.), vec3(.5, .22, .3), dusk) * day * .22); reflectedLight.indirectSpecular *= .35;${outside ? '' : gloss} } }`); }; m.customProgramCacheKey = () => `hangar${outside}${x0}${x1}${z0}${z1}`; return m; };
    const mesh = (s: Soup) => { const m = new THREE.Mesh(s.geometry(), lamps(new THREE.MeshStandardMaterial({ ...inside }), true)); m.receiveShadow = true; this.root.add(m); return m; };
    mesh(base); this.parts = { back: mesh(back), left: mesh(left), right: mesh(right), roof: mesh(roof) }; const bulbs = new THREE.Mesh(glow.geometry(), new THREE.MeshBasicMaterial({ color: '#fffdf4' })); bulbs.material.toneMapped = false; this.parts.roof.add(bulbs);
    const fw = w + 0.8, fd = d + 0.4, slab = new THREE.PlaneGeometry(fw, fd); slab.rotateX(-Math.PI / 2); slab.translate(cx, 0.008, (z0 - 0.4 + z1) / 2); const floor = new THREE.Mesh(slab, lamps(new THREE.MeshStandardMaterial({ map: floorPicture(fw, fd), roughness: 0.42, envMapIntensity: 0.9, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 }), false)); this.root.add(floor);
    // Kept when the roof is cut away, so the light never changes: a plain box that only throws a shadow.
    const block = new Soup(), y = H + rise * 0.3; block.box(X0 + 0.25, 0, Z0 + 0.25, X0 + 0.35, y, Z1, '#000').box(X1 - 0.35, 0, Z0 + 0.25, X1 - 0.25, y, Z1, '#000').box(X0 + 0.25, 0, Z0 + 0.25, X1 - 0.25, y, Z0 + 0.35, '#000').box(X0 + 0.25, H - 0.1, Z0 + 0.25, X1 - 0.25, y, Z1, '#000');
    const dark = new THREE.Mesh(block.geometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); dark.castShadow = true; this.root.add(dark);
  }
  /** What the wet ramp mirrors. */
  get box() { return { x0: this.x0 - T, x1: this.x1 + T, z0: this.z0 - T, z1: this.z1, h: this.eave + (this.x1 - this.x0) / 36, open: true }; }
  /** Corner furthest from a point, for the reach of the shadows. */
  reach(p: THREE.Vector3) { return Math.hypot(Math.max(Math.abs(p.x - this.x0), Math.abs(p.x - this.x1)), Math.max(Math.abs(p.z - this.z0), Math.abs(p.z - this.z1))); }
  covers(x: number, z: number) { return x > this.x0 && x < this.x1 && z > this.z0 && z < this.z1; }
  /** Take off what stands between the camera and the work. `open` cuts it away whatever the camera does. */
  update(cam: THREE.Vector3, target: THREE.Vector3, open: boolean, dt: number, snap: boolean) {
    const was = (k: HangarPart) => (this.parts[k].visible && this.seen[k] > 0.5 ? 0 : 1.2), near = target.z < this.z1 + 24 + was('roof') * 2 && Math.abs(target.x) < (this.x1 - this.x0) / 2 + 22, over = cam.y > this.eave - 1.4 - was('roof') && cam.z < this.z1 + 60, out = (d: number, k: HangarPart) => near && d > 0.2 - was(k) * 0.3;
    const want: Record<HangarPart, boolean> = { roof: !(open || near && (over || cam.z < this.z0 || cam.x < this.x0 - 0.4 && target.z < this.z1 || cam.x > this.x1 + 0.4 && target.z < this.z1)), back: !out(this.z0 - 0.4 - cam.z, 'back'), left: !(out(this.x0 - 0.4 - cam.x, 'left') && target.z < this.z1 + 2), right: !(out(cam.x - this.x1 - 0.4, 'right') && target.z < this.z1 + 2) };
    for (const k of Object.keys(want) as HangarPart[]) { const goal = want[k] ? 1 : 0, v = this.seen[k] = snap ? goal : this.seen[k] + Math.sign(goal - this.seen[k]) * Math.min(Math.abs(goal - this.seen[k]), dt * 4), m = this.parts[k], q = m.material as THREE.MeshStandardMaterial; m.visible = v > 0.01; if (q.transparent !== v < 0.99) { q.transparent = v < 0.99; q.needsUpdate = true; } q.opacity = v; }
  }
  dispose() { this.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const q = m.material as THREE.MeshStandardMaterial; q.map?.dispose(); q.dispose(); } }); this.root.removeFromParent(); }
}
