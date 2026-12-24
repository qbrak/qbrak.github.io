import * as THREE from 'three';
import { buildEncore, type OwnModel } from './encore.ts';
import { addExhausts } from './exhausts.ts';
import { buildHornet, CANOPY_OPEN } from './hornet-mesh.ts';
import { centreDuct, fuselageRings, mainGearX, noseX, panels, propX, rad, sectionPoints, tailX, type Aircraft, type AircraftSpec, type Panel, type Ring } from '../engine/index.ts';

/** Paint schemes. Windows are distances aft of the nose, in metres. */
interface Look { base: string; belly: string; stripe: string; tail: string; cockpit: [number, number, number, number]; side?: [number, number, number, number, panes?: number]; cabin?: { from: number; to: number; pitch: number; w: number; h: number; y: number }; doors: number[] }
const LOOKS: Record<string, Look> = {
  ttx: { base: '#f4f3ee', belly: '#c43a2b', stripe: '#c43a2b', tail: '#c43a2b', cockpit: [1.85, 2.75, 1.72, 2.2], side: [2.9, 4.1, 1.62, 1.95], doors: [] },
  v35: { base: '#f5f2ea', belly: '#20486b', stripe: '#c99a3b', tail: '#f5f2ea', cockpit: [1.75, 2.45, 1.74, 2.2], side: [2.55, 4.95, 1.62, 1.97, 3], doors: [3.35] },
  g58: { base: '#f3f3f0', belly: '#6d1f2f', stripe: '#6d1f2f', tail: '#f3f3f0', cockpit: [2.45, 3.3, 1.88, 2.3], side: [3.4, 5.8, 1.75, 2.08], doors: [] },
  pc12: { base: '#f7f7f5', belly: '#23635c', stripe: '#23635c', tail: '#23635c', cockpit: [2.75, 3.75, 2.3, 2.85], cabin: { from: 5, to: 10, pitch: 0.95, w: 0.4, h: 0.42, y: 2.25 }, doors: [4.5, 9.2] },
  c208: { base: '#f6f4ee', belly: '#d9822b', stripe: '#1f4f8f', tail: '#d9822b', cockpit: [2.55, 3.6, 2.28, 2.95], cabin: { from: 4.4, to: 8.6, pitch: 0.95, w: 0.55, h: 0.45, y: 2.4 }, doors: [4, 8.1] },
  at8t: { base: '#f3b61f', belly: '#f3b61f', stripe: '#1d3f8a', tail: '#f3b61f', cockpit: [4.3, 4.95, 2.78, 3.4], side: [5, 5.9, 2.72, 3.25], doors: [] },
  p180: { base: '#fafafa', belly: '#1b2f4a', stripe: '#b3202c', tail: '#b3202c', cockpit: [2.3, 3.4, 1.72, 2.35], cabin: { from: 4.5, to: 9, pitch: 0.75, w: 0.36, h: 0.36, y: 1.9 }, doors: [4.1] },
  c90: { base: '#f8f7f2', belly: '#1d3b63', stripe: '#c0392b', tail: '#f8f7f2', cockpit: [2.35, 3.25, 2.16, 2.62], cabin: { from: 4.35, to: 7.2, pitch: 0.78, w: 0.44, h: 0.36, y: 2.15 }, doors: [7.65] },
  b350: { base: '#fbfaf7', belly: '#2b2f36', stripe: '#b8923f', tail: '#2b2f36', cockpit: [2.9, 3.85, 2.28, 2.74], cabin: { from: 5, to: 9.9, pitch: 0.76, w: 0.44, h: 0.36, y: 2.25 }, doors: [10.3] },
  c560: { base: '#f8f8f6', belly: '#2e5a88', stripe: '#2e5a88', tail: '#f8f8f6', cockpit: [2.35, 3.35, 2.07, 2.42], cabin: { from: 4.6, to: 8.9, pitch: 0.78, w: 0.36, h: 0.36, y: 1.95 }, doors: [4.1] },
  c750: { base: '#f5f5f3', belly: '#3a3f47', stripe: '#a8203a', tail: '#3a3f47', cockpit: [2.9, 4.05, 2.47, 2.85], cabin: { from: 5.6, to: 12.6, pitch: 1, w: 0.38, h: 0.4, y: 2.3 }, doors: [5] },
  f900: { base: '#f9f9f7', belly: '#27394f', stripe: '#8a2433', tail: '#f9f9f7', cockpit: [2.08, 3, 2.84, 3.36], cabin: { from: 6, to: 11.7, pitch: 0.512, w: 0.3, h: 0.44, y: 2.79 }, doors: [4.35] },
  glex: { base: '#fbfaf6', belly: '#19324f', stripe: '#bf9b52', tail: '#19324f', cockpit: [2.7, 4.1, 3.17, 3.76], cabin: { from: 6.7, to: 20, pitch: 1.05, w: 0.38, h: 0.52, y: 2.95 }, doors: [5.8] },
  q400: { base: '#f7f7f7', belly: '#c9ced4', stripe: '#177245', tail: '#177245', cockpit: [1.9, 3.3, 2.5, 3.25], cabin: { from: 5.6, to: 24.5, pitch: 0.8, w: 0.27, h: 0.38, y: 2.85 }, doors: [4.6, 25] },
  atr72: { base: '#f7f7f7', belly: '#d5d8dc', stripe: '#c8442e', tail: '#c8442e', cockpit: [1.5, 2.8, 2.1, 2.9], cabin: { from: 5.6, to: 20, pitch: 0.79, w: 0.27, h: 0.38, y: 2.45 }, doors: [4.6, 20.8] },
  b738: { base: '#f8f8f8', belly: '#c4cad1', stripe: '#e2602a', tail: '#e2602a', cockpit: [2, 3.7, 3.35, 4.15], cabin: { from: 6.6, to: 31.5, pitch: 0.51, w: 0.25, h: 0.36, y: 3.85 }, doors: [5.3, 32.6] },
  a20n: { base: '#f8f8f8', belly: '#d2d6da', stripe: '#13407d', tail: '#13407d', cockpit: [2, 3.5, 3.85, 4.6], cabin: { from: 6.4, to: 30, pitch: 0.53, w: 0.25, h: 0.36, y: 4.3 }, doors: [5.1, 31] },
  b77w: { base: '#f6f6f4', belly: '#b9c0c8', stripe: '#7a1f3d', tail: '#7a1f3d', cockpit: [3, 5.2, 5.75, 6.9], cabin: { from: 9, to: 62, pitch: 0.533, w: 0.29, h: 0.42, y: 6.2 }, doors: [8, 20, 36, 50, 63] },
};

const std = (color: THREE.ColorRepresentation, roughness = 0.4, metalness = 0, extra: object = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
const rubber = std('#17181a', 0.9), metal = std('#b9bec4', 0.35, 0.8), dark = std('#0d0f12', 0.7), lip = std('#d7dadd', 0.2, 0.9), blade = std('#23262a', 0.5), blackBoot = std('#24272b', 0.7);

/** Points run front to back along the outside, then forward again along any inside face, or the surface comes out inside out. */
function lathe(points: [number, number][], seg = 28) {
  const g = new THREE.LatheGeometry(points.map(([x, r]) => new THREE.Vector2(r, -x)), seg); g.rotateZ(Math.PI / 2); return g;
}
function loft(rings: THREE.Vector3[][], closed = true, caps = true) {
  const n = rings[0].length, pos: number[] = [], idx: number[] = [], m = closed ? n + 1 : n;
  for (const r of rings) for (let i = 0; i < m; i++) { const p = r[i % n]; pos.push(p.x, p.y, p.z); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < m - 1; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d); }
  if (caps) for (const j of [rings.length - 1]) for (let i = 1; i < n - 1; i++) idx.push(j * m, j * m + i + 1, j * m + i);
  // Rings can run either way, left wings being right wings mirrored. Turn the skin right side out: its enclosed volume must be positive.
  const c = [0, 1, 2].map(k => pos.reduce((a, v, i) => (i % 3 === k ? a + v : a), 0) / (pos.length / 3)), at = (i: number, k: number) => pos[i * 3 + k] - c[k]; let vol = 0;
  for (let i = 0; i < idx.length; i += 3) { const [p, q, r] = [idx[i], idx[i + 1], idx[i + 2]]; vol += at(p, 0) * (at(q, 1) * at(r, 2) - at(q, 2) * at(r, 1)) + at(p, 1) * (at(q, 2) * at(r, 0) - at(q, 0) * at(r, 2)) + at(p, 2) * (at(q, 0) * at(r, 1) - at(q, 1) * at(r, 0)); }
  if (vol < 0) idx.reverse();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function panelMesh(p: Panel, mat: THREE.Material) {
  const to = (s: Panel['root']) => sectionPoints(s, 10).map(q => new THREE.Vector3(q.x, q.y, q.z));
  const a = to(p.root), b = to(p.tip), mid = [0, 0.5, 1].map(t => a.map((q, i) => q.clone().lerp(b[i], t)));
  const m = new THREE.Mesh(loft(mid), mat); m.castShadow = m.receiveShadow = true; return m;
}

function paint(s: AircraftSpec, look: Look, rings: Ring[]) {
  const W = 2048, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  const nx = noseX(s), X = (d: number) => (d / s.length) * W;
  const ringAt = (d: number) => { const x = nx - d; let i = 0; while (i < rings.length - 2 && rings[i + 1].x > x) i++; const a = rings[i], b = rings[i + 1], t = Math.min(1, Math.max(0, (a.x - x) / Math.max(1e-6, a.x - b.x))); return { y: a.y + (b.y - a.y) * t, ry: a.ry + (b.ry - a.ry) * t }; };
  /** Canvas rows for a height, on the right side (0) and the left side (1). */
  const V = (d: number, y: number, side: number) => { const r = ringAt(d), k = Math.asin(Math.max(-1, Math.min(1, (y - r.y) / r.ry))), a = side ? Math.PI - k : k; return (((a / (2 * Math.PI)) + 1) % 1) * H; };
  g.fillStyle = look.base; g.fillRect(0, 0, W, H);
  g.fillStyle = look.belly; g.fillRect(0, H * 0.655, W, H * 0.19);
  const poly = (pts: [number, number][], fill: string) => { for (const side of [0, 1]) { g.beginPath(); pts.forEach(([d, y], i) => { const v = V(d, y, side), vv = side === 0 && v > H * 0.75 ? v - H : v; i ? g.lineTo(X(d), vv) : g.moveTo(X(d), vv); }); g.closePath(); g.fillStyle = fill; g.fill(); if (side === 0) { g.save(); g.translate(0, H); g.fill(); g.restore(); g.beginPath(); pts.forEach(([d, y], i) => { const v = V(d, y, 0), vv = v < H * 0.5 ? v + H : v; i ? g.lineTo(X(d), vv) : g.moveTo(X(d), vv); }); g.closePath(); g.fill(); } } };
  const band = (y0: number, y1: number, fill: string, from: number, to: number, rise = 0) => { const n = 40, top: [number, number][] = [], bot: [number, number][] = []; for (let i = 0; i <= n; i++) { const t = i / n, d = from + (to - from) * t, r = ringAt(d), k = r.ry / (s.fuselage.height / 2), up = rise * t * t; top.push([d, r.y + (y1 + up) * r.ry * Math.min(1, k + 0.2)]); bot.push([d, r.y + (y0 + up) * r.ry * Math.min(1, k + 0.2)]); } poly([...top, ...bot.reverse()], fill); };
  band(-0.34, -0.2, look.stripe, s.length * 0.06, s.length * 0.97, 0.3); band(-0.42, -0.37, look.stripe, s.length * 0.08, s.length * 0.95, 0.3);
  const glass = '#16222e';
  const [c0, c1, y0, y1] = look.cockpit, sl = (c1 - c0) * 0.55;
  poly([[c0, y0 + (y1 - y0) * 0.12], [c1, y1], [c1 + sl * 0.5, y1 - (y1 - y0) * 0.1], [c1 + sl * 0.5, y0 + (y1 - y0) * 0.1], [c0 + sl * 0.7, y0]], glass);
  // Windscreen across the top, between the two side panes.
  { const vR = V((c0 + c1) / 2, y0 + (y1 - y0) * 0.5, 0), vL = V((c0 + c1) / 2, y0 + (y1 - y0) * 0.5, 1); g.fillStyle = glass; g.beginPath(); g.moveTo(X(c0), vR); g.lineTo(X(c1), Math.min(vR + 40, H / 4)); g.lineTo(X(c1), Math.max(vL - 40, H / 4)); g.lineTo(X(c0), vL); g.closePath(); g.fill(); g.fillStyle = look.base; g.fillRect(X(c0), H / 4 - 2, X(c1) - X(c0), 4); }
  if (look.side) { const [d0, d1, a, b, panes] = look.side, n = panes ?? Math.max(1, Math.round((d1 - d0) / 1.05)); for (let i = 0; i < n; i++) { const p = d0 + ((d1 - d0) * i) / n + 0.05, q = d0 + ((d1 - d0) * (i + 1)) / n - 0.05; poly([[p, a], [p + 0.04, b], [q - 0.06, b], [q, a]], glass); } }
  if (look.cabin) for (let d = look.cabin.from; d <= look.cabin.to; d += look.cabin.pitch) { const { w, h, y } = look.cabin; if (look.doors.some(q => Math.abs(q - d) < 0.7 && look.cabin!.pitch < 0.9)) continue; for (const side of [0, 1]) { const v = V(d, y, side), hh = (h / (2 * Math.PI * ringAt(d).ry)) * H, ww = (w / s.length) * W; g.fillStyle = '#c9ccd0'; g.beginPath(); g.roundRect(X(d) - ww / 2 - 1, v - hh / 2 - 2, ww + 2, hh + 4, ww / 2); g.fill(); g.fillStyle = glass; g.beginPath(); g.roundRect(X(d) - ww / 2, v - hh / 2, ww, hh, ww / 2); g.fill(); } }
  g.strokeStyle = 'rgba(40,45,50,.55)'; g.lineWidth = 1.5;
  for (const d of look.doors) for (const side of [0, 1]) { const f = s.fuselage, w = Math.min(0.9, f.width * 0.5), v0 = V(d, f.centreY + f.height * 0.32, side), v1 = V(d, f.centreY - f.height * 0.2, side); const a = side ? v0 : v1 > v0 ? v1 - H : v1, b = side ? v1 : v0; g.strokeRect(X(d - w / 2), a, X(w), b - a); if (!side) g.strokeRect(X(d - w / 2), a + H, X(w), b - a); }
  g.strokeStyle = 'rgba(30,35,40,.09)'; g.lineWidth = 1; for (let d = s.length * 0.12; d < s.length * 0.95; d += s.length / 14) { g.beginPath(); g.moveTo(X(d), 0); g.lineTo(X(d), H); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = 8; return t;
}

function fuselage(s: AircraftSpec, look: Look) {
  const rings = fuselageRings(s, 22), seg = 36, pos: number[] = [], uv: number[] = [], idx: number[] = [], m = seg + 1, nx = noseX(s);
  for (const r of rings) for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; pos.push(r.x, r.y + Math.sin(a) * r.ry, Math.cos(a) * r.rz); uv.push((nx - r.x) / s.length, i / seg); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * m + i, b = a + 1, c = a + m, d = c + 1; idx.push(a, c, b, b, c, d); }
  // Round off the tip, or you can see in through the first ring.
  { const r = rings[0], c = pos.length / 3; pos.push(r.x + Math.min(r.ry, r.rz) * 0.45, r.y, 0); uv.push(0, 0.25); for (let i = 0; i < seg; i++) idx.push(i, i + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j < rings.length; j++) { const a = j * m, b = a + seg, v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); }
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: paint(s, look, rings), roughness: 0.32, metalness: 0.05, side: THREE.DoubleSide })); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}
export function wheel(r: number, w: number) {
  const g = new THREE.Group(), t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 22), rubber), h = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.52, r * 0.52, w * 1.04, 14), metal), bolt = new THREE.Mesh(new THREE.BoxGeometry(r * 0.16, w * 1.08, r * 0.8), dark);
  for (const m of [t, h, bolt]) { m.rotation.x = Math.PI / 2; m.castShadow = true; g.add(m); } return g;
}
const cyl = (r: number, a: THREE.Vector3, b: THREE.Vector3, mat: THREE.Material) => {
  const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; return m;
};
export { cyl, std, metal, dark, rubber };

/** Aircraft drawn by a file of their own instead of the shared shapes below. */
const OWN: Record<string, (s: AircraftSpec) => OwnModel> = { c56e: buildEncore };

export class AircraftMesh {
  readonly root = new THREE.Group(); private noseGear = new THREE.Group(); private wheels: { m: THREE.Object3D; r: number }[] = []; private chocks = new THREE.Group(); private roll = 0; private last = { x: 0, z: 0 };
  private canopy: THREE.Object3D | null = null;
  constructor(readonly a: Aircraft) {
    if (a.spec.id === 'f18') { const h = buildHornet(a.spec); this.root.add(h.body, this.noseGear, this.chocks); this.noseGear.position.x = a.spec.wheelbase; this.noseGear.add(h.nose); this.noseGear.userData.moves = this.chocks.userData.moves = true; this.wheels = h.wheels; for (const w of h.wheels) w.m.userData.moves = true; this.chocks.add(...h.chocks); this.canopy = h.canopy; h.canopy.rotation.z = a.parkingBrake ? CANOPY_OPEN : 0; return; }
    const own = OWN[a.spec.id]?.(a.spec);
    if (own) { this.root.add(own.body, this.chocks); this.chocks.userData.moves = true; own.noseGear.position.x = a.spec.wheelbase; this.root.add(this.noseGear = own.noseGear); this.wheels = own.wheels; this.lights(own.body, a.spec); for (const side of [-1, 1]) this.chock(a.spec, side * a.spec.track / 2, a.spec.gear.mainR); return; }
    const s = a.spec, look = LOOKS[s.id] ?? LOOKS.v35, frame = new THREE.Group(), white = std(look.base, 0.35, 0.05), tail = std(look.tail, 0.35, 0.05), wingMat = std(s.group === 'Airliners' || s.group === 'Jets' ? '#c3c9cf' : look.base, 0.4, 0.15);
    this.root.add(frame);
    if (s.taildragger) { const r = rad(s.taildragger); frame.rotation.z = r; frame.position.set(Math.sin(r) * s.gear.mainR, s.gear.mainR * (1 - Math.cos(r)), 0); }
    frame.add(fuselage(s, look));
    for (const p of panels(s)) frame.add(panelMesh(p, p.name === 'fin' || s.stab.vee && p.name.includes('V-tail') ? tail : p.name.includes('tip') ? tail : p.name.includes('wing') ? wingMat : white));
    this.engines(frame, s, look, white); this.tailEngine(frame, s, white); addExhausts(frame, s, s.engines.z || s.id === 'at8t' ? white : std(look.base, 0.35, 0.05)); this.lights(frame, s);
    this.gear(frame, s); this.root.add(this.chocks);
  }
  private engines(f: THREE.Group, s: AircraftSpec, look: Look, white: THREE.Material) {
    const e = s.engines, sides = e.z ? [-1, 1] : [0];
    for (const side of sides) {
      const g = new THREE.Group(); g.position.set(e.x, e.y, side * e.z); f.add(g);
      const L = e.length / 2, r = e.r, add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.Mesh(geo, m); q.castShadow = true; g.add(q); return q; };
      if (side && !e.prop) {
        add(lathe([[L, r * 0.86], [L * 0.93, r * 0.98], [L * 0.4, r * 1.0], [-L * 0.35, r * 0.93], [-L * 0.75, r * 0.72]]), s.group === 'Airliners' ? std(look.tail, 0.35, 0.1) : white);
        add(lathe([[L * 0.55, r * 0.8], [L * 0.9, r * 0.82], [L * 1.0, r * 0.86], [L * 1.0, r * 0.93], [L * 0.93, r * 0.98]]), lip);
        add(lathe([[-L * 0.6, r * 0.6], [-L * 0.85, r * 0.5], [-L, r * 0.36]]), metal); add(lathe([[-L * 0.8, r * 0.3], [-L * 1.12, 0.01]]), dark);
        const disc = add(new THREE.CircleGeometry(r * 0.82, 28), dark); disc.rotation.y = Math.PI / 2; disc.position.x = L * 0.6;
        const fan = new THREE.Group(); fan.position.x = L * 0.62; for (let i = 0; i < 18; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.02, r * 0.78, r * 0.11), metal); b.position.y = r * 0.42; const h = new THREE.Group(); b.rotation.y = 0.6; h.add(b); h.rotation.x = (i / 18) * Math.PI * 2; fan.add(h); } g.add(fan);
        add(lathe([[L * 0.82, 0.01], [L * 0.68, r * 0.17], [L * 0.6, r * 0.22]]), white);
        if (e.pylon === 'body') { const p = add(new THREE.BoxGeometry(e.length * 0.5, r * 0.3, e.z - s.fuselage.width * 0.32), white); p.position.set(-L * 0.1, 0, -side * (e.z - s.fuselage.width * 0.32) / 2); }
        else { const p = add(new THREE.BoxGeometry(e.length * 0.85, r * 0.75, r * 0.22), white); p.position.set(-L * 0.45, r * 1.05, 0); }
      } else if (side) {
        const n = add(e.pusher ? lathe([[L, 0.05], [L * 0.8, r * 0.7], [L * 0.3, r], [-L * 0.5, r * 0.95], [-L, r * 0.6]]) : lathe([[L, r * 0.55], [L * 0.85, r * 0.85], [L * 0.3, r], [-L * 0.45, r * 0.85], [-L, r * 0.08]]), white); n.scale.y = 1.12;
      }
      if (e.prop) {
        const px = propX(s) - e.x, hub = new THREE.Group(); hub.position.x = px; g.add(hub); const dir = e.pusher ? -1 : 1, sr = Math.max(0.16, r * 0.42);
        const sp = new THREE.Mesh(lathe(e.pusher ? [[0.12, sr], [-0.25, sr * 0.7], [-0.5, 0.01]] : [[0.42, 0.01], [0.24, sr * 0.65], [-0.1, sr]]), lip); hub.add(sp);
        const n = e.blades ?? 3; for (let i = 0; i < n; i++) { const h = new THREE.Group(), len = e.prop / 2 - sr * 0.6, b = new THREE.Mesh(new THREE.BoxGeometry(0.035, len, e.prop * 0.062), blade), t = new THREE.Mesh(new THREE.BoxGeometry(0.037, len * 0.08, e.prop * 0.063), std('#f0f0ea')); b.position.y = sr * 0.6 + len / 2; t.position.y = sr * 0.6 + len * 0.96; for (const q of [b, t]) { q.rotation.y = 0.5 * dir; q.castShadow = true; h.add(q); } h.rotation.x = (i / n) * Math.PI * 2 + 0.3; hub.add(h); }
      }
    }
  }
  /** Tail engine: round intake on the fuselage ahead of the fin, a fairing back into the fin, and the nozzle at the tail end. */
  private tailEngine(f: THREE.Group, s: AircraftSpec, white: THREE.Material) {
    const c = s.engines.centre; if (!c) return; const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => { const q = new THREE.Mesh(geo, m); q.position.set(x, y, 0); q.castShadow = q.receiveShadow = true; f.add(q); return q; };
    // Smooth the few duct stations into a curve before skinning them.
    const key = centreDuct(s), spine = new THREE.CatmullRomCurve3(key.map(r => new THREE.Vector3(r.x, r.y, 0)), false, 'centripetal'), size = new THREE.CatmullRomCurve3(key.map(r => new THREE.Vector3(r.x, r.ry, r.rz)), false, 'centripetal');
    const rings = Array.from({ length: 31 }, (_, i) => { const p = spine.getPoint(i / 30), z = size.getPoint(i / 30); return Array.from({ length: 32 }, (_, j) => { const a = (j / 32) * Math.PI * 2; return new THREE.Vector3(p.x, p.y + Math.sin(a) * z.y, Math.cos(a) * z.z); }); });
    add(loft(rings), white, 0, 0);
    add(lathe([[-0.3, c.r * 0.82], [-0.02, c.r * 0.87], [0.02, c.r * 0.94], [-0.03, c.r * 1.0], [-0.16, c.r * 1.03]]), lip, c.x, c.y);
    const hole = add(new THREE.CircleGeometry(c.r * 0.84, 28), dark, c.x - 0.28, c.y); hole.rotation.y = Math.PI / 2;
    // The pedestal the intake stands on, down to the roof.
    const roof = fuselageRings(s).reduce((a, r) => (Math.abs(r.x - c.x) < Math.abs(a.x - c.x) ? r : a)), y0 = roof.y + roof.ry - 0.15, h = c.y - c.r * 0.8 - y0;
    if (h > 0) add(new THREE.BoxGeometry(c.duct * 0.5, h, c.r * 0.9), white, c.x - c.duct * 0.3, y0 + h / 2);
    const e = fuselageRings(s).at(-1)!, r = Math.min(e.ry, e.rz);
    add(lathe([[0.45, r * 1.12], [0, r * 1.04], [-0.12, r * 0.98], [-0.12, r * 0.88], [0.25, r * 0.84]]), metal, e.x, e.y); const back = add(new THREE.CircleGeometry(r * 0.9, 28), dark, e.x + 0.05, e.y); back.rotation.y = -Math.PI / 2; add(lathe([[0.1, r * 0.4], [-0.3, 0.01]]), metal, e.x, e.y);
  }
  private lights(f: THREE.Group, s: AircraftSpec) {
    for (const p of panels(s)) if (p.name.endsWith(s.wing.winglet ? 'wingtip' : ' wing')) { const left = p.name.startsWith('left'), m = new THREE.Mesh(new THREE.SphereGeometry(Math.max(0.05, s.span * 0.003), 8, 6), new THREE.MeshBasicMaterial({ color: left ? '#ff3b30' : '#2ee86b' })); m.position.set(p.tip.le.x + 0.02, p.tip.le.y, p.tip.le.z); f.add(m); }
  }
  private chock(s: AircraftSpec, z: number, width: number) {
    const g = s.gear; for (const d of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(g.mainR * 0.42, g.mainR * 0.42, width, 3), std('#f2c21a', 0.8)); c.rotation.set(Math.PI / 2, 0, 0); c.rotation.order = 'YXZ'; c.position.set(d * (g.mainR * 1.12) + (d < 0 ? mainGearX(s)[0] : mainGearX(s).at(-1)!), g.mainR * 0.2, z); this.chocks.add(c); }
  }
  private gear(f: THREE.Group, s: AircraftSpec) {
    const g = s.gear, top = s.wing.y > s.fuselage.centreY ? (s.engines.prop && s.engines.z > 3.5 && s.track > 6 ? s.engines.y : s.fuselage.centreY * 0.8) : s.wing.y;
    for (const side of [-1, 1]) {
      const z = side * s.track / 2, dual = g.dual ?? s.length > 14.6, w = g.mainR * (dual ? 0.5 : 0.55), big = s.gear.mainAxles > 1;
      const hip = new THREE.Vector3(0.05, Math.max(top, g.mainR * 2.2), s.wing.y > s.fuselage.centreY && !(s.engines.z > 3.5 && s.track > 6) ? side * s.fuselage.width * 0.38 : z * 0.97);
      this.root.add(cyl(g.mainR * 0.2, new THREE.Vector3(0, g.mainR, z), hip, metal));
      if (big) this.root.add(cyl(g.mainR * 0.22, new THREE.Vector3(-g.axleGap * 1.1, g.mainR, z), new THREE.Vector3(g.axleGap * 1.1, g.mainR, z), metal));
      if (s.length > 25) { const d = new THREE.Mesh(new THREE.BoxGeometry(g.mainR * 1.6, top * 0.5, 0.05), std('#dfe2e5')); d.position.set(0, top * 0.68, z + side * g.mainR * 0.5); d.castShadow = true; this.root.add(d); }
      for (const x of mainGearX(s)) for (const o of dual ? [-0.75, 0.75] : [0]) { const q = wheel(g.mainR, w); q.position.set(x, g.mainR, z + o * w * 1.15); this.root.add(q); this.wheels.push({ m: q, r: g.mainR }); }
      this.chock(s, z, w * (dual ? 3 : 1.8));
    }
    this.noseGear.position.set(s.wheelbase, 0, 0); this.root.add(this.noseGear); void f;
    const h = s.taildragger ? g.noseR * 2.6 : s.fuselage.profile ? Math.max(1.15, s.fuselage.centreY - s.fuselage.height * 0.42) : s.fuselage.centreY - s.fuselage.height * 0.35, dual = g.dual !== false && s.length > 14.6 && !s.taildragger;
    this.noseGear.add(cyl(g.noseR * 0.2, new THREE.Vector3(0, g.noseR, 0), new THREE.Vector3(0.03, h, 0), metal));
    for (const o of dual ? [-1, 1] : [0]) { const q = wheel(g.noseR, g.noseR * 0.55); q.position.set(-0.03, g.noseR, o * g.noseR * 0.5); this.noseGear.add(q); this.wheels.push({ m: q, r: g.noseR }); }
    if (!dual) for (const o of [-1, 1]) this.noseGear.add(cyl(g.noseR * 0.1, new THREE.Vector3(0, g.noseR, o * g.noseR * 0.4), new THREE.Vector3(0, g.noseR * 2.3, o * g.noseR * 0.3), metal));
    void blackBoot; void tailX;
  }
  update(caster: number) {
    const b = this.a.body; this.root.position.set(b.pos.x, b.pos.y, b.pos.z); this.root.quaternion.set(b.rot.x, b.rot.y, b.rot.z, b.rot.w);
    const f = { x: Math.cos(b.yaw), z: -Math.sin(b.yaw) }, d = (b.pos.x - this.last.x) * f.x + (b.pos.z - this.last.z) * f.z; this.last = { x: b.pos.x, z: b.pos.z };
    if (Math.abs(d) < 2) this.roll -= d; for (const w of this.wheels) w.m.rotation.z = this.roll / w.r;
    this.noseGear.rotation.y = this.a.triangle ? caster + Math.PI : this.a.steer; this.chocks.visible = this.a.parkingBrake;
    // The canopy stands open while the aircraft is chocked and shuts for the tow.
    if (this.canopy) { const to = this.a.parkingBrake ? CANOPY_OPEN : 0, r = this.canopy.rotation; r.z += Math.max(-0.008, Math.min(0.008, to - r.z)); }
  }
}
