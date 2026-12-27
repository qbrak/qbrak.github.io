import * as THREE from 'three';
import { Carriage } from '../walk/springs.ts';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Grade, TruckSpec } from './trucks.ts';

/**
 * The two fuel trucks. Origin on the ground at the centre, +X forward, +Y up, +Z right, metres.
 * Everything that doesn't move is merged into one mesh per material, with colours held per vertex.
 */
type P3 = [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp;

/* ---------- Shapes ---------- */

/** A curved sheet through a grid of points, rows bottom to top. Openings are cut on grid lines and get rounded corners. */
class Skin {
  readonly rows: number; readonly cols: number; private n: THREE.Vector3[][];
  constructor(readonly p: THREE.Vector3[][]) {
    this.rows = p.length; this.cols = p[0].length; const g = this.sheet(() => false, 0, false), a = g.attributes.normal;
    this.n = p.map((r, i) => r.map((_, j) => V().fromBufferAttribute(a, i * this.cols + j)));
    // A roof drawn in to a ridge has slivers for faces there, so point it straight up.
    const last = this.rows - 1; if (Math.abs(p[last][0].z - p[last][Math.floor(this.cols / 4)].z) < 0.01) for (const n of this.n[last]) n.set(0, 1, 0);
    // The first and last columns of a closed skin meet at the back.
    for (const r of this.n) { const s = r[0].clone().add(r[this.cols - 1]).normalize(); if (this.p[0][0].distanceTo(this.p[0][this.cols - 1]) < 1e-4) { r[0].copy(s); r[this.cols - 1].copy(s); } }
  }
  private sheet(skip: (i: number, j: number) => boolean, inset: number, flip: boolean) {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], m = this.cols;
    this.p.forEach((r, i) => r.forEach((q, j) => { const n = this.n?.[i][j]; pos.push(q.x - (n ? n.x * inset : 0), q.y - (n ? n.y * inset : 0), q.z - (n ? n.z * inset : 0)); if (n) { const s = flip ? -1 : 1; nor.push(n.x * s, n.y * s, n.z * s); } }));
    for (let i = 0; i < this.rows - 1; i++) for (let j = 0; j < m - 1; j++) { if (skip(i, j)) continue; const a = i * m + j, b = a + 1, c = a + m, d = c + 1; if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); if (nor.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); return g;
  }
  /** Point and normal at a fractional column and row. */
  at(c: number, r: number, out = 0) {
    const j = clamp(Math.floor(c), 0, this.cols - 2), i = clamp(Math.floor(r), 0, this.rows - 2), u = c - j, v = r - i;
    const mix = (g: THREE.Vector3[][]) => g[i][j].clone().lerp(g[i][j + 1], u).lerp(g[i + 1][j].clone().lerp(g[i + 1][j + 1], u), v), n = mix(this.n).normalize(); return { p: mix(this.p).addScaledVector(n, out), n };
  }
  /** Walk `d` metres from a grid line, along columns or rows. */
  private walk(c: number, r: number, dc: number, dr: number, d: number): [number, number] { let left = d; for (let k = 0; k < 60; k++) { const a = this.at(c, r).p, b = this.at(c + dc * 0.25, r + dr * 0.25).p, l = a.distanceTo(b); if (l >= left) return [c + dc * 0.25 * left / l, r + dr * 0.25 * left / l]; left -= l; c += dc * 0.25; r += dr * 0.25; } return [c, r]; }
  cut(holes: { c0: number; c1: number; r0: number; r1: number; round: number }[], thick: number) {
    const skip = (i: number, j: number) => holes.some(h => j >= h.c0 && j < h.c1 && i >= h.r0 && i < h.r1), outer = [this.sheet(skip, 0, false)], inner = [this.sheet((i, j) => i < 1 || skip(i, j), thick, true)];
    const edges = holes.map(h => {
      const path: [number, number][] = [], arcs = 5, corner = (c: number, r: number, sc: number, sr: number, first: 'c' | 'r') => {
        const pts: [number, number][] = []; for (let k = 0; k <= arcs; k++) { const a = (k / arcs) * Math.PI / 2, dc = h.round * (1 - Math.sin(a)), dr = h.round * (1 - Math.cos(a)); pts.push([this.walk(c, r, sc, 0, dc)[0], this.walk(c, r, 0, sr, dr)[1]]); }
        const q = pts.map(p => this.at(p[0], p[1])), o = this.at(c, r); for (const [list, inset, flip] of [[outer, 0, sc * sr > 0], [inner, thick, sc * sr < 0]] as const) {
          const pos: number[] = [], nor: number[] = [], idx: number[] = []; for (const s of [o, ...q]) { pos.push(...s.p.clone().addScaledVector(s.n, -inset).toArray()); nor.push(...s.n.clone().multiplyScalar(inset ? -1 : 1).toArray()); } for (let k = 1; k < q.length; k++) flip ? idx.push(0, k, k + 1) : idx.push(0, k + 1, k);
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); list.push(g);
        }
        return first === 'c' ? pts : pts.reverse();
      };
      const run = (a: [number, number], b: [number, number]) => { const n = 60, e = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]), d = [Math.sign(b[0] - a[0]), Math.sign(b[1] - a[1])], k = d[0] ? 0 : 1; if (e < 1e-4) return; for (let i = 0, s = d[k] > 0 ? Math.ceil(a[k] + 1e-3) : Math.floor(a[k] - 1e-3); i < n && (d[k] > 0 ? s < b[k] - 1e-3 : s > b[k] + 1e-3); i++, s += d[k]) path.push(k ? [a[0], s] : [s, a[1]]); };
      const A = corner(h.c0, h.r0, 1, 1, 'r'), B = corner(h.c1, h.r0, -1, 1, 'c'), C = corner(h.c1, h.r1, -1, -1, 'r'), D = corner(h.c0, h.r1, 1, -1, 'c');
      path.push(...A); run(A[A.length - 1], B[0]); path.push(...B); run(B[B.length - 1], C[0]); path.push(...C); run(C[C.length - 1], D[0]); path.push(...D); run(D[D.length - 1], A[0]); return path.map(p => this.at(p[0], p[1]));
    });
    return { outer, inner, edges };
  }
  pane(h: { c0: number; c1: number; r0: number; r1: number }, inset: number, top = 1) {
    const pos: number[] = [], nor: number[] = [], idx: number[] = [], m = h.c1 - h.c0 + 1, k = h.r1 - h.r0; for (let i = 0; i <= k; i++) for (let j = 0; j < m; j++) { const q = this.at(h.c0 + j, h.r0 + i * top, -inset); pos.push(...q.p.toArray()); nor.push(...q.n.toArray()); }
    for (let i = 0; i < k; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j; idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  }
}
/** A flat strip laid on a surface: window rubbers, door seams. */
function strip(path: { p: THREE.Vector3; n: THREE.Vector3 }[], w: number, h: number, closed: boolean, inward = 0) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], N = path.length, m = 8;
  path.forEach((q, i) => {
    const a = path[closed ? (i + N - 1) % N : Math.max(0, i - 1)].p, b = path[closed ? (i + 1) % N : Math.min(N - 1, i + 1)].p, t = b.clone().sub(a).normalize(), s = t.cross(q.n).normalize();
    const pt = (x: number, y: number, n: THREE.Vector3) => { pos.push(...q.p.clone().addScaledVector(s, x).addScaledVector(q.n, y).toArray()); nor.push(...n.toArray()); }, neg = s.clone().negate();
    pt(-w / 2, -inward, neg); pt(-w / 2, h, neg); pt(-w / 2, h, q.n); pt(w / 2, h, q.n); pt(w / 2, h, s); pt(w / 2, -inward, s); pt(w / 2, -inward, s); pt(-w / 2, -inward, neg);
  });
  for (let i = 0; i < (closed ? N : N - 1); i++) for (const k of h < 0.002 && !inward ? [2] : [0, 2, 4]) { const a = i * m + k, c = ((i + 1) % N) * m + k; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** A level outline of a cab or bonnet: flat front with a bow, round corners, straight sides. */
interface Level { y: number; xf: number; xb: number; w: number; rf: number; rr?: number; bow?: number }
const FRONT = 4, ARC = 6;
function levels(rows: Level[], keys: (l: Level) => number[], subs: number[], edit: (p: THREE.Vector3, row: number) => void) {
  const half = (l: Level) => {
    const q: [number, number][] = [], rr = l.rr ?? 0.06; for (let i = 0; i < FRONT; i++) { const t = i / FRONT; q.push([l.xf + (l.bow ?? 0) * (1 - t * t), (l.w - l.rf) * t]); }
    for (let i = 0; i <= ARC; i++) { const a = (i / ARC) * Math.PI / 2; q.push([l.xf - l.rf + l.rf * Math.cos(a), l.w - l.rf + l.rf * Math.sin(a)]); }
    const k = [l.xf - l.rf, ...keys(l), l.xb + rr]; for (let s = 0; s < k.length - 1; s++) for (let i = 1; i <= subs[s]; i++) q.push([lerp(k[s], k[s + 1], i / subs[s]), l.w]);
    for (let i = 1; i <= 3; i++) { const a = (i / 3) * Math.PI / 2; q.push([l.xb + rr - rr * Math.sin(a), l.w - rr + rr * Math.cos(a)]); } q.push([l.xb, (l.w - rr) / 2], [l.xb, 0]); return q;
  };
  return new Skin(rows.map((l, i) => { const h = half(l), r = [...h].reverse().map(([x, z]) => V(x, l.y, -z)); r.push(...h.slice(1).map(([x, z]) => V(x, l.y, z))); r.forEach(p => edit(p, i)); return r; }));
}
/** Barrel section: a squared-off ellipse. */
interface Barrel { x0: number; x1: number; y: number; hw: number; hh: number; e: number; dish: number }
const barrelZ = (b: Barrel, y: number) => b.hw * Math.pow(Math.max(0, 1 - Math.pow(Math.abs((y - b.y) / b.hh), b.e)), 1 / b.e);
const dish = (b: Barrel, k: number) => b.dish * Math.pow(Math.max(0, 1 - Math.pow(k, 3.4)), 0.55);
function barrel(b: Barrel) {
  const seg = 40, ks = [0.02, 0.35, 0.6, 0.78, 0.89, 0.955, 0.99, 1], rings: [number, number][] = [...ks.map(k => [b.x0 - dish(b, k), k] as [number, number]), ...ks.slice().reverse().map(k => [b.x1 + dish(b, k), k] as [number, number])], pos: number[] = [], idx: number[] = [], m = seg + 1;
  for (const [x, k] of rings) for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / b.e); pos.push(x, b.y + f(s) * b.hh * k, f(c) * b.hw * k); }
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < seg; i++) { const a = j * m + i, c = a + m; idx.push(a, c, a + 1, a + 1, c, c + 1); } for (const j of [0, rings.length - 1]) for (let i = 1; i < seg - 1; i++) j ? idx.push(j * m, j * m + i, j * m + i + 1) : idx.push(0, i + 1, i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; for (let j = 0; j < rings.length; j++) { const a = j * m, z = a + seg, v = V(n.getX(a) + n.getX(z), n.getY(a) + n.getY(z), n.getZ(a) + n.getZ(z)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(z, v.x, v.y, v.z); } return g;
}
/** A raised hoop round the barrel. */
function hoop(b: Barrel, x: number, w: number, h: number) {
  const seg = 40, path = Array.from({ length: seg }, (_, i) => { const a = -(i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), f = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e); return { p: V(x, b.y + f(s, 2 / b.e) * b.hh, f(c, 2 / b.e) * b.hw), n: V(0, f(s, 2 - 2 / b.e) / b.hh, f(c, 2 - 2 / b.e) / b.hw).normalize() }; }); return strip(path, w, h, true);
}
/** A box with eased edges. Faces keep flat normals and the edges blend between them, so one bevel reads as round. */
function softBox(w: number, h: number, d: number, r: number) {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], H = [w / 2, h / 2, d / 2], id = (axis: number, s: number[]) => axis * 8 + (s[0] > 0 ? 1 : 0) + (s[1] > 0 ? 2 : 0) + (s[2] > 0 ? 4 : 0);
  for (let a = 0; a < 3; a++) for (let c = 0; c < 8; c++) for (let i = 0; i < 3; i++) { const s = (c >> i) & 1 ? 1 : -1; pos.push(s * (H[i] - (i === a ? 0 : r))); nor.push(i === a ? s : 0); }
  const quad = (q: number[]) => { const p = q.map(i => V(...pos.slice(i * 3, i * 3 + 3) as P3)), n = V(); for (const i of q) n.add(V(...nor.slice(i * 3, i * 3 + 3) as P3)); const out = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).dot(n) > 0; for (let i = 1; i < q.length - 1; i++) out ? idx.push(q[0], q[i], q[i + 1]) : idx.push(q[0], q[i + 1], q[i]); };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3, at = (x: number, y: number, z: number) => { const s = [0, 0, 0]; s[a] = x; s[b] = y; s[c] = z; return s; }; for (const s of [-1, 1]) { quad([id(a, at(s, -1, -1)), id(a, at(s, 1, -1)), id(a, at(s, 1, 1)), id(a, at(s, -1, 1))]); for (const t of [-1, 1]) quad([id(a, at(s, t, -1)), id(a, at(s, t, 1)), id(b, at(s, t, 1)), id(b, at(s, t, -1))]); } }
  for (let c = 0; c < 8; c++) quad([c, 8 + c, 16 + c]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** Lathe about the Z axis from [radius, z] pairs, z rising. */
const turned = (pts: [number, number][], seg = 28) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(r, z)), seg).rotateX(Math.PI / 2);
const rounded = (x0: number, x1: number, y0: number, y1: number, r: number, path: THREE.Path = new THREE.Path()) => { path.moveTo(x0 + r, y0); path.lineTo(x1 - r, y0); path.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false); path.lineTo(x1, y1 - r); path.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false); path.lineTo(x0 + r, y1); path.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false); path.lineTo(x0, y0 + r); path.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false); return path; };

/* ---------- Lettering ---------- */

const RED = '#b8121a', NAVY = '#17365c', HELV = '"Helvetica Neue", Helvetica, Arial, sans-serif';
interface Cell { u0: number; v0: number; u1: number; v1: number; aspect: number }
/** Every sign on a truck, drawn once on a shared sheet. */
function signs(grade: Grade) {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, cells: Record<string, Cell> = {}; let x = 4, y = 4, tall = 0;
  const cell = (key: string, w: number, h: number, draw: () => void) => { if (x + w + 8 > S) { x = 4; y += tall + 10; tall = 0; } g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); draw(); g.restore(); cells[key] = { u0: x / S, u1: (x + w) / S, v0: 1 - (y + h) / S, v1: 1 - y / S, aspect: w / h }; x += w + 10; tall = Math.max(tall, h); };
  /** One line, squeezed to fit its width. */
  const text = (s: string, cx: number, cy: number, size: number, fill: string, max: number, weight = 700, style = '') => { g.font = `${style} ${weight} ${size}px ${HELV}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = fill; const k = Math.min(1, max / g.measureText(s).width); g.save(); g.translate(cx, cy + size * 0.358); g.scale(k, 1); g.fillText(s, 0, 0); g.restore(); };
  const plate = (w: number, h: number, fill: string, r = 10, line = '') => { g.fillStyle = fill; g.beginPath(); g.roundRect(1, 1, w - 2, h - 2, r); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 5; g.beginPath(); g.roundRect(8, 8, w - 16, h - 16, Math.max(1, r - 4)); g.stroke(); } };
  const avgas = grade === '100LL', band = avgas ? RED : '#0b0c0e', name = avgas ? 'AVGAS 100LL' : 'JET A';
  const bw = avgas ? 1240 : 900, bh = avgas ? 260 : 270; cell('band', bw, bh, () => { plate(bw, bh, band, 4); g.fillStyle = '#fff'; g.fillRect(0, 14, bw, 7); g.fillRect(0, bh - 21, bw, 7); text(name, bw / 2, bh / 2, avgas ? 178 : 232, '#fff', bw - 90); });
  cell('front', 640, 170, () => { plate(640, 170, band, 12, '#fff'); text(name, 320, 85, avgas ? 104 : 134, '#fff', 560); });
  cell('flammable', 860, 130, () => text('FLAMMABLE', 430, 65, 150, RED, 850));
  cell('nosmoking', 860, 92, () => text('NO SMOKING WITHIN 50 FEET', 430, 46, 74, RED, 850));
  cell('line', 1000, 150, () => {
    // Skyline mark: two ridges and a rule.
    g.strokeStyle = NAVY; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath(); g.moveTo(12, 118); g.lineTo(70, 42); g.lineTo(98, 78); g.lineTo(126, 28); g.lineTo(196, 118); g.stroke(); g.strokeStyle = '#c99a3b'; g.lineWidth = 6; g.beginPath(); g.moveTo(12, 134); g.lineTo(196, 134); g.stroke();
    text('Big Sky Line Service', 610, 78, 92, NAVY, 770, 700);
  });
  cell('un', 330, 330, () => {
    g.translate(165, 165); g.save(); g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.fillRect(-114, -114, 228, 228); g.fillStyle = '#d01f1f'; g.fillRect(-109, -109, 218, 218); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(-97, -97, 194, 194); g.restore();
    g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -112); g.bezierCurveTo(-10, -84, -46, -76, -34, -36); g.bezierCurveTo(-30, -46, -24, -50, -20, -54); g.bezierCurveTo(-18, -36, -8, -38, 2, -62); g.bezierCurveTo(8, -46, 16, -46, 18, -58); g.bezierCurveTo(28, -44, 36, -40, 32, -30); g.bezierCurveTo(48, -66, 8, -80, 0, -112); g.fill(); g.fillRect(-40, -30, 80, 7);
    g.fillRect(-105, -16, 210, 72); text(avgas ? '1203' : '1863', 0, 21, 76, '#111', 190); text('3', 0, 98, 58, '#fff', 80);
  });
  cell('shutoff', 380, 250, () => { plate(380, 250, RED, 10, '#fff'); text('EMERGENCY', 190, 58, 52, '#fff', 320); text('FUEL SHUTOFF', 190, 118, 46, '#fff', 320); text('PULL', 190, 192, 64, '#ffd84a', 160); g.fillStyle = '#ffd84a'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(190 + s * 100, 226); g.lineTo(190 + s * 74, 178); g.lineTo(190 + s * 126, 178); g.fill(); } });
  cell('register', 480, 480, () => {
    g.scale(1.6, 1.6);
    g.fillStyle = '#f4f2ea'; g.beginPath(); g.arc(150, 150, 148, 0, 7); g.fill(); g.strokeStyle = '#1b1d20'; g.lineWidth = 5; g.stroke(); g.translate(150, 150);
    for (let i = 0; i < 100; i++) { const a = (i / 100) * Math.PI * 2 - Math.PI / 2, l = i % 10 ? (i % 5 ? 8 : 13) : 20; g.lineWidth = i % 10 ? 2 : 4; g.beginPath(); g.moveTo(Math.cos(a) * 140, Math.sin(a) * 140); g.lineTo(Math.cos(a) * (140 - l), Math.sin(a) * (140 - l)); g.stroke(); if (i % 10 === 0) text(String(i), Math.cos(a) * 105, Math.sin(a) * 105, 25, '#1b1d20', 50); }
    g.fillStyle = '#111'; g.fillRect(-76, 11, 152, 38); for (let i = 0; i < 5; i++) { g.fillStyle = i === 4 ? RED : '#26292d'; g.fillRect(-73 + i * 30, 14, 26, 32); text('00000'[i], -60 + i * 30, 30, 28, '#fff', 24); } text('U.S. GALLONS', 0, 60, 14, '#1b1d20', 84);
    g.save(); g.fillStyle = RED; g.beginPath(); g.moveTo(-5, 12); g.lineTo(-1.5, -122); g.lineTo(1.5, -122); g.lineTo(5, 12); g.fill(); g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fillStyle = '#111'; g.fill(); g.restore(); g.fillStyle = '#f4f2ea'; g.fillRect(-42, -62, 84, 28); text(avgas ? '100LL' : 'JET A', 0, -48, 25, avgas ? RED : '#111', 80);
  });
  cell('gauge', 150, 150, () => { g.translate(75, 75); g.fillStyle = '#fbfaf5'; g.beginPath(); g.arc(0, 0, 74, 0, 7); g.fill(); g.strokeStyle = '#222'; for (let i = 0; i <= 20; i++) { const a = Math.PI * (0.75 + 1.5 * i / 20); g.lineWidth = i % 5 ? 2 : 4; g.beginPath(); g.moveTo(Math.cos(a) * 66, Math.sin(a) * 66); g.lineTo(Math.cos(a) * (i % 5 ? 57 : 50), Math.sin(a) * (i % 5 ? 57 : 50)); g.stroke(); } g.strokeStyle = '#1f9b4b'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 44, Math.PI * 0.95, Math.PI * 1.5); g.stroke(); g.strokeStyle = '#111'; g.lineWidth = 5; g.beginPath(); g.moveTo(8, 8); g.lineTo(-36, -34); g.stroke(); text('PSI', 0, 40, 20, '#222', 60); });
  cell('tape', 960, 48, () => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f2f2ee' : '#c1121a'; g.fillRect(i * 120, 0, 121, 48); } });
  cell('unit', 300, 130, () => text(avgas ? 'FUEL 1' : 'FUEL 3', 150, 65, 96, NAVY, 290));
  cell('steps', 380, 270, () => { plate(380, 270, '#f6f5ef', 8, '#222'); text('FUELING PROCEDURE', 190, 36, 28, '#111', 330); ['1  CHOCK AND SET BRAKE', '2  BOND TO AIRCRAFT', `3  CHECK GRADE: ${name}`, '4  FUEL', '5  CLOSE CAPS, STOW HOSE', '6  REMOVE BOND LAST'].forEach((s, i) => { g.font = `600 21px ${HELV}`; g.textAlign = 'left'; g.fillStyle = i === 2 ? RED : '#222'; g.fillText(s, 28, 78 + i * 33); }); });
  cell('bond', 330, 84, () => { plate(330, 84, '#f2c219', 8, '#111'); text('BOND HERE FIRST', 165, 42, 34, '#111', 290); });
  cell('tag', 330, 120, () => { plate(330, 120, band, 8, '#fff'); text(name, 165, 60, avgas ? 48 : 72, '#fff', 280); });
  cell('exting', 200, 200, () => { plate(200, 200, RED, 8, '#fff'); text('FIRE', 100, 72, 60, '#fff', 160); text('EXTINGUISHER', 100, 130, 40, '#fff', 166); });
  cell('plate', 280, 140, () => { plate(280, 140, '#eef0ee', 14, '#2c4f86'); text('MONTANA', 140, 32, 24, '#2c4f86', 160); text(avgas ? 'BSL 0100' : 'BSL 0300', 140, 86, 62, '#1d2a44', 240); });
  cell('cap', 640, 60, () => text(avgas ? 'CAPACITY 1000 U.S. GAL' : 'CAPACITY 3000 U.S. GAL', 320, 30, 46, '#222', 630, 600));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { texture: t, cells };
}

/* ---------- Parts list ---------- */

type Mat = 'paint' | 'dull' | 'metal' | 'tank' | 'bay' | 'glass' | 'decal' | 'lamp' | 'tail' | 'beacon';
class Kit {
  private bins = new Map<Mat, THREE.BufferGeometry[]>(); /** Turns everything added while it is set. */ frame?: THREE.Matrix4; constructor(private cells: Record<string, Cell>) {}
  put(g: THREE.BufferGeometry, mat: Mat, color = '#ffffff', at?: THREE.Matrix4 | P3) {
    if (Array.isArray(at)) g.translate(...at); else if (at) g.applyMatrix4(at); if (this.frame) g.applyMatrix4(this.frame); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.clearGroups(); g.morphAttributes = {};
    const n = g.attributes.position.count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (mat !== 'decal') g.deleteAttribute('uv'); let b = this.bins.get(mat); if (!b) this.bins.set(mat, (b = [])); b.push(g); return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, mat: Mat, color = '#ffffff', round = 0) { return this.put(round && Math.max(w, h, d) > 0.165 && mat !== 'lamp' && mat !== 'tail' ? softBox(w, h, d, Math.min(round, w / 2.01, h / 2.01, d / 2.01)) : new THREE.BoxGeometry(w, h, d), mat, color, [x, y, z]); }
  rod(a: P3, b: P3, r: number, mat: Mat, color = '#ffffff', seg = 8, r2 = r) { const A = V(...a), d = V(...b).sub(A), l = d.length(), g = new THREE.CylinderGeometry(r2, r, l, seg, 1, l > 12 * r && r < 0.015); return this.put(g, mat, color, new THREE.Matrix4().compose(A.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1))); }
  tube(pts: P3[], r: number, mat: Mat, color = '#ffffff', n = 24, seg = 6) { return this.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'centripetal'), n, r, seg), mat, color); }
  /** A straight run of pipe with elbows. */
  pipe(pts: P3[], r: number, mat: Mat, color = '#ffffff') { for (let i = 0; i < pts.length - 1; i++) { this.rod(pts[i], pts[i + 1], r, mat, color, 10); if (i) this.put(new THREE.SphereGeometry(r * 1.02, 8, 4), mat, color, pts[i]); } return this; }
  /** Coils on a drum lying along X. The back of each turn is out of sight and left off. */
  coil(x0: number, x1: number, y: number, z: number, R: number, r: number, turns: number, color: string, seg = 11, round = 5) { const step = (x1 - x0) / turns; for (let i = 0; i < turns; i++) { const pts = Array.from({ length: 9 }, (_, j) => { const t = j / 8, a = lerp(-2, 2, t); return V(x0 + step * (i + t), y + Math.sin(a) * R, z + Math.cos(a) * R); }); this.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, round), 'dull', color); } return this; }
  /** A flat sign: centre, facing direction and width. */
  sign(key: string, at: P3, face: P3, w: number, up: P3 = [0, 1, 0]) { const c = this.cells[key], n = V(...face).normalize(), r = V(...up).cross(n).normalize(), u = n.clone().cross(r), g = new THREE.PlaneGeometry(w, w / c.aspect); this.uv(g, c); return this.put(g, 'decal', '#ffffff', new THREE.Matrix4().makeBasis(r, u, n).setPosition(...at)); }
  private uv(g: THREE.BufferGeometry, c: Cell) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, lerp(c.u0, c.u1, u.getX(i)), lerp(c.v0, c.v1, u.getY(i))); }
  /** A sign bent over a surface: `f` takes metres right and up from the sign's centre. */
  wrap(key: string, w: number, f: (r: number, u: number) => THREE.Vector3, bend = 1) { const h = w / this.cells[key].aspect, g = new THREE.PlaneGeometry(w, h, bend, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const q = f(p.getX(i), p.getY(i)); p.setXYZ(i, q.x, q.y, q.z); } g.computeVertexNormals(); this.uv(g, this.cells[key]); return this.put(g, 'decal'); }
  build(mats: Record<Mat, THREE.Material>, to: THREE.Object3D) { const out: Partial<Record<Mat, THREE.Mesh>> = {}; for (const [k, list] of this.bins) { const m = new THREE.Mesh(mergeGeometries(list)!, mats[k]); for (const g of list) g.dispose(); m.name = 'truck-' + k; m.castShadow = k !== 'glass' && k !== 'decal' && k !== 'lamp'; m.receiveShadow = k !== 'glass'; if (k === 'glass') m.renderOrder = 3; if (k === 'decal') m.renderOrder = 1; to.add(m); out[k] = m; } return out; }
}

const WHITE = '#e4e5e1', BLACK = '#141619', GREY = '#5b6066', STEEL = '#c3c8cc', INSIDE = '#565b61', YELLOW = '#f2c219', RUBBER = '#1a1b1d';
/** From the view of someone standing behind the truck (X right, Y up, Z towards them) to the truck's own axes. */
const AFT = new THREE.Matrix4().makeRotationY(-Math.PI / 2);

/** Measurements that set the two trucks apart. */
interface Plan { /** Where the tank ends and the pump deck begins. */ deck: number; half: number; body: [number, number, number, number]; cab: { rows: Level[]; belt: number; screen: number; top: number; rear: number; floor: number }; arch: number; seat: P3; barrel: Barrel; ext: [number, number, number, number]; tyre: number; hood: boolean }
function planFor(s: TruckSpec): Plan {
  const hx = s.length / 2, hw = s.width / 2;
  if (s.grade === '100LL') return {
    half: hw - 0.02, deck: -2.3, body: [-hx + 0.12, 1.14, 0.52, 1.36], arch: 0.5, tyre: 0.205, hood: false, seat: [2.14, 1.2, -0.48],
    cab: { floor: 0.9, belt: 4, screen: 3, top: 6, rear: 1.62, rows: [
      { y: 0.56, xf: 3.03, xb: 1.26, w: 0.985, rf: 0.16, bow: 0.03 }, { y: 0.72, xf: 3.06, xb: 1.26, w: 0.995, rf: 0.17, bow: 0.035 }, { y: 1.04, xf: 3.07, xb: 1.26, w: 1.0, rf: 0.18, bow: 0.04 }, { y: 1.36, xf: 3.045, xb: 1.26, w: 0.995, rf: 0.19, bow: 0.05 }, { y: 1.45, xf: 3.03, xb: 1.26, w: 0.99, rf: 0.19, bow: 0.05 }, { y: 1.78, xf: 2.935, xb: 1.27, w: 0.965, rf: 0.18, bow: 0.055 }, { y: 2.08, xf: 2.82, xb: 1.28, w: 0.93, rf: 0.17, bow: 0.05 },
      { y: 2.15, xf: 2.775, xb: 1.29, w: 0.91, rf: 0.17, bow: 0.05 }, { y: 2.21, xf: 2.71, xb: 1.31, w: 0.87, rf: 0.17, bow: 0.05 }, { y: 2.25, xf: 2.61, xb: 1.36, w: 0.79, rf: 0.17, bow: 0.04 }, { y: 2.27, xf: 2.42, xb: 1.5, w: 0.6, rf: 0.17, bow: 0.02 }, { y: 2.28, xf: 2.02, xb: 1.84, w: 0, rf: 0, rr: 0 }] },
    barrel: { x0: -2.25, x1: 1.09, y: 1.36, hw: hw - 0.02, hh: 0.86, e: 2.5, dish: 0 }, ext: [0.34, 0.96, 0.62, 1.24],
  };
  return {
    half: hw - 0.02, deck: -3.02, body: [-hx + 0.12, 0.44, 0.6, 1.58], arch: 0.6, tyre: 0.27, hood: true, seat: [1.3, 1.42, -0.46],
    cab: { floor: 1.12, belt: 3, screen: 3, top: 5, rear: 0.86, rows: [
      { y: 1.0, xf: 2.4, xb: 0.56, w: 1.0, rf: 0.1 }, { y: 1.2, xf: 2.42, xb: 0.56, w: 1.015, rf: 0.12 }, { y: 1.5, xf: 2.42, xb: 0.56, w: 1.015, rf: 0.14, bow: 0.02 }, { y: 1.76, xf: 2.4, xb: 0.56, w: 1.0, rf: 0.17, bow: 0.05 }, { y: 2.04, xf: 2.23, xb: 0.565, w: 0.975, rf: 0.17, bow: 0.06 }, { y: 2.33, xf: 2.03, xb: 0.575, w: 0.94, rf: 0.16, bow: 0.06 },
      { y: 2.41, xf: 1.965, xb: 0.59, w: 0.915, rf: 0.16, bow: 0.06 }, { y: 2.48, xf: 1.88, xb: 0.62, w: 0.865, rf: 0.16, bow: 0.05 }, { y: 2.525, xf: 1.76, xb: 0.68, w: 0.77, rf: 0.16, bow: 0.04 }, { y: 2.545, xf: 1.58, xb: 0.8, w: 0.58, rf: 0.16, bow: 0.02 }, { y: 2.555, xf: 1.25, xb: 1.08, w: 0, rf: 0, rr: 0 }] },
    barrel: { x0: -3.02, x1: 0.27, y: 1.93, hw: 1.06, hh: 0.79, e: 2.1, dish: 0.16 }, ext: [0, 0, 0, 0],
  };
}

export class TruckMesh {
  readonly root = new THREE.Group(); readonly seat: THREE.Vector3; /** It looks the same from the seat. */ inside = false; /** What leans on the wheels. */ private upper = new THREE.Group(); private ride: Carriage;
  private mats: Record<Mat, THREE.MeshStandardMaterial | THREE.MeshBasicMaterial>; private texture: THREE.Texture; private front: { turn: THREE.Group; spin: THREE.Group }[] = []; private rear = new THREE.Group(); private nozzle = new THREE.Group(); private clamp = new THREE.Group(); private roll = 0; private steer = 0; private glow = 0.12;
  /** `seats` adds an empty driver's seat, for a truck with nobody in it. The driver mesh brings its own. */
  constructor(readonly spec: TruckSpec, seats = false) {
    const p = planFor(spec), art = signs(spec.grade), k = new Kit(art.cells), std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }); this.texture = art.texture; this.seat = V(...p.seat);
    this.mats = {
      paint: std({ roughness: 0.3, metalness: 0.02 }), dull: std({ roughness: 0.78 }), metal: std({ roughness: 0.28, metalness: 0.85 }), tank: std({ roughness: 0.24, metalness: 0.02 }), bay: std({ roughness: 0.6, emissive: '#fff3dc', emissiveIntensity: 0.1 }),
      glass: std({ roughness: 0.04, metalness: 0, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), decal: std({ map: art.texture, roughness: 0.42, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      lamp: new THREE.MeshBasicMaterial({ vertexColors: true }), tail: std({ roughness: 0.25, emissive: '#ff0000', emissiveIntensity: 0.12 }), beacon: std({ roughness: 0.2, emissive: '#ff6a00', emissiveIntensity: 0.1, transparent: true, opacity: 0.92 }),
    };
    this.cab(k, p, seats); if (p.hood) this.bonnet(k, p); else this.face(k); this.chassis(k, p); this.body(k, p); this.vessel(k, p); this.pump(k, p, art.cells); k.build(this.mats, this.upper); this.upper.name = 'truck body'; this.root.add(this.upper); this.wheels(p); this.ride = new Carriage(this.root, this.upper, spec.wheelbase / 2, -spec.wheelbase / 2, 0.7);
  }

  /** Half a wheel arch's height at x, for trimming panels. */
  private archY(p: Plan, x: number, base: number) { const s = this.spec, d = Math.abs(x - s.wheelbase / 2); return d < p.arch ? Math.max(base, s.wheelR + Math.sqrt(p.arch * p.arch - d * d)) : base; }

  /** Trim the two bottom rows of a panel to the wheel arch, with a column landing on each foot of the arch. */
  private trim(p: Plan, q: THREE.Vector3, row: number, base: number, step: number) { if (row > 1) return; const s = this.spec, c = s.wheelbase / 2, foot = Math.sqrt(p.arch * p.arch - (base - s.wheelR) ** 2), d = q.x - c; if (Math.abs(Math.abs(d) - foot) < step * 0.5) q.x = c + Math.sign(d) * foot; q.y = Math.max(q.y, this.archY(p, q.x, base) + row * 0.02); }
  private cab(k: Kit, p: Plan, seats: boolean) {
    const c = p.cab, rows = c.rows, d1 = c.rear, keys = (l: Level) => { const a = l.xf - l.rf - 0.015; return [a, a - 0.05, d1 + 0.05, d1]; }, M = p.hood ? 8 : 20, subs = [1, 1, M, 1, 3], skin = levels(rows, keys, subs, (q, i) => { if (!p.hood) this.trim(p, q, i, rows[0].y, 0.056); }), N = (skin.cols - 1) / 2, side = FRONT + ARC;
    const screen = { c0: N - FRONT - 2, c1: N + FRONT + 2, r0: c.screen, r1: c.top, round: 0.07 }, right = { c0: N + side + 2, c1: N + side + 2 + M, r0: c.belt, r1: c.top, round: 0.06 }, left = { ...right, c0: N - side - 2 - M, c1: N - side - 2 };
    const cut = skin.cut([screen, left, right], 0.035); for (const g of cut.outer) k.put(g, 'paint', WHITE); for (const g of cut.inner) k.put(g, 'dull', INSIDE);
    cut.edges.forEach((e, i) => k.put(strip(e, i ? 0.03 : 0.04, 0.005, true, 0.036), 'dull', BLACK)); k.put(skin.pane(screen, 0.014), 'glass', '#a9c9dd'); k.put(skin.pane(right, 0.014), 'glass', '#a9c9dd');
    // The driver's window is wound down, with its top edge still showing.
    k.put(skin.pane(left, 0.014, 0.12), 'glass', '#a9c9dd');
    for (const s of [-1, 1]) {
      const A = N + s * (side + 1), B = N + s * (side + 3 + M), top = c.top + 0.45, path: { p: THREE.Vector3; n: THREE.Vector3 }[] = []; for (let r = 0; r <= top; r += 0.5) path.push(skin.at(A, Math.min(r, top))); const span = B - A; for (let i = 0; i <= 8; i++) path.push(skin.at(A + (span * i) / 8, top)); for (let r = Math.floor(top * 2) / 2; r >= 0; r -= 0.5) path.push(skin.at(B, r)); k.put(strip(path, 0.009, 0.0015, false), 'dull', '#33373b');
      const h = skin.at(N + s * (side + M), c.belt - 0.55 - (p.hood ? 0.1 : 0), 0.012); k.box(0.17, 0.045, 0.03, h.p.x, h.p.y, h.p.z, 'dull', BLACK, 0.012); k.box(0.2, 0.075, 0.008, h.p.x, h.p.y, h.p.z - s * 0.012, 'dull', '#2c3034', 0.004);
      this.mirror(k, skin.at(N + s * side, c.belt + 0.35), skin.at(N + s * side, c.belt - 0.35), s);
      const w = rows[2].w, y = (rows[c.belt].y + rows[1].y) / 2 + (p.hood ? -0.09 : 0.08), x = p.hood ? 1.42 : 2.18; k.sign('line', [x, y, s * (w + 0.004)], [0, 0, s], p.hood ? 0.78 : 0.78); k.sign('unit', [p.hood ? 1.42 : 1.47, y - (p.hood ? 0.17 : -0.0), s * (w + 0.004)], [0, 0, s], p.hood ? 0.26 : 0.2);
      // House colours: a navy band with a gold line, carried on along the cabinets.
      const wy = p.body[3] - 0.03, row = rows.findIndex(l => l.y > wy) - 1, R0 = row + (wy - rows[row].y) / (rows[row + 1].y - rows[row].y), from = p.hood ? side + 2.4 : side + 0.2; for (const [dr, wide, col] of [[0, 0.042, NAVY], [-0.034, 0.012, '#c08a2a']] as const) k.put(strip(Array.from({ length: 24 }, (_, i) => skin.at(N + s * lerp(from, side + 6 + M, i / 23), R0 + dr / (rows[row + 1].y - rows[row].y))), wide, 0.0012, false), 'paint', col);
      if (!p.hood) k.sign('flammable', [2.32, y - 0.17, s * (w + 0.004)], [0, 0, s], 0.52);
      // Grab handles behind the windscreen pillar.
      const g0 = skin.at(N + s * (side + 4.4 + M), c.belt - 0.5), g1 = skin.at(N + s * (side + 4.4 + M), c.top - 0.5); k.tube([g0.p.toArray() as P3, g0.p.clone().addScaledVector(g0.n, 0.045).add(V(0, 0.03)).toArray() as P3, g1.p.clone().addScaledVector(g1.n, 0.045).add(V(0, -0.03)).toArray() as P3, g1.p.toArray() as P3], 0.011, 'dull', BLACK, 12, 5);
    }
    // Wipers parked along the foot of the windscreen.
    for (const [a, b] of [[-3.2, 0.2], [0.4, 3.6]]) { const pts = [0, 0.33, 0.66, 1].map(t => skin.at(N + lerp(a, b, t), c.screen + 0.1 + 0.05 * t, 0.014)); k.put(strip(pts, 0.02, 0.008, false), 'dull', BLACK); const q = skin.at(N + a, c.screen - 0.12, 0.005), e = skin.at(N + (a + b) / 2, c.screen + 0.13, 0.02); k.rod(q.p.toArray() as P3, e.p.toArray() as P3, 0.007, 'dull', BLACK, 6); }
    // Inside: floor, facia with a hood over the dials, engine cover, passenger seat, sun visors.
    const f = c.floor, xf = rows[1].xf, xb = rows[0].xb, w = rows[2].w, fx = rows[c.screen].xf - rows[c.screen].rf + 0.03, fy = rows[c.screen].y; k.box(xf - xb - 0.14, 0.04, w * 2 - 0.08, (xf + xb) / 2, f - 0.02, 0, 'dull', '#26292c');
    k.box(0.24, 0.16, w * 2 - 0.16, fx - 0.05, fy - 0.11, 0, 'dull', '#2f3337', 0.05); k.box(0.12, 0.05, 0.42, fx - 0.13, fy - 0.03, p.seat[2], 'dull', '#1f2225', 0.02); k.box(0.1, 0.24, 0.3, fx - 0.11, fy - 0.27, 0.12, 'dull', '#2a2e32', 0.02); if (!p.hood) k.box(0.95, 0.2, 0.24, 1.85, f + 0.1, 0.06, 'dull', '#33383d', 0.05);
    const seatAt = (z: number) => { const [x, y] = p.seat; k.box(0.46, 0.13, 0.46, x + 0.02, y - 0.06, z, 'dull', '#2c3136', 0.05); const m = new THREE.Matrix4().compose(V(x - 0.24, y + 0.27, z), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.16), V(1, 1, 1)); k.put(softBox(0.11, 0.56, 0.44, 0.045), 'dull', '#2c3136', m); k.box(0.08, 0.17, 0.26, x - 0.325, y + 0.64, z, 'dull', '#2c3136', 0.035); k.box(0.36, 0.2, 0.36, x, y - 0.2, z, 'dull', '#1f2225'); }; seatAt(-p.seat[2]); if (seats) seatAt(p.seat[2]);
    for (const z of [-1, 1]) { const q = rows[c.top]; k.box(0.13, 0.014, 0.52, q.xf - 0.18, q.y + 0.005, z * 0.44, 'dull', '#8b9095'); }
    // Cab roof: marker lamps and the beacon.
    const r = rows[c.top + 2]; for (let i = -2; i <= 2; i++) if (i !== 0 || p.hood) k.box(0.05, 0.022, 0.09, r.xf - 0.01 + (r.bow ?? 0) * (1 - i * i / 5), r.y + 0.022, i * r.w * 0.36, 'lamp', '#ffa21e', 0.008); this.lamp(k, p.hood ? 1.1 : 1.95, rows[rows.length - 1].y - 0.012, p.hood ? 0.42 : 0.0);
  }
  private lamp(k: Kit, x: number, y: number, z: number) { k.rod([x, y, z], [x, y + 0.03, z], 0.075, 'dull', BLACK, 16); k.put(new THREE.LatheGeometry([[0.062, 0], [0.062, 0.07], [0.052, 0.1], [0.03, 0.113], [0.001, 0.116]].map(q => new THREE.Vector2(q[0], q[1])), 18), 'beacon', '#d86400', [x, y + 0.03, z]); }
  private mirror(k: Kit, hi: { p: THREE.Vector3 }, lo: { p: THREE.Vector3 }, s: number) {
    const x = hi.p.x + 0.05, z = s * (Math.abs(lo.p.z) + 0.2), y = hi.p.y + 0.02; k.pipe([[lo.p.x, lo.p.y, lo.p.z - s * 0.01], [x, y - 0.24, z], [x, y + 0.24, z], [hi.p.x, y + 0.2, hi.p.z - s * 0.02]], 0.011, 'dull', BLACK);
    k.box(0.07, 0.36, 0.19, x - 0.01, y + 0.03, z, 'dull', BLACK, 0.03); k.box(0.006, 0.3, 0.155, x - 0.046, y + 0.045, z, 'metal', '#dfe8ee'); k.box(0.06, 0.13, 0.17, x - 0.005, y - 0.24, z, 'dull', BLACK, 0.025); k.box(0.006, 0.1, 0.14, x - 0.036, y - 0.24, z, 'metal', '#dfe8ee');
  }
  /** Front of the light cab-over: grille panel, lamps, grade band, bumper. */
  private face(k: Kit) {
    const hx = this.spec.length / 2; k.box(0.05, 0.17, 1.2, 3.095, 0.87, 0, 'dull', BLACK, 0.02); for (let i = 0; i < 3; i++) k.box(0.014, 0.018, 1.1, 3.124, 0.82 + i * 0.05, 0, 'metal', '#8e959b');
    k.box(0.018, 0.29, 1.09, 3.108, 1.17, 0, 'paint', RED, 0.006); k.sign('front', [3.119, 1.17, 0], [1, 0, 0], 1.07);
    for (const s of [-1, 1]) {
      const q = new THREE.Matrix4().compose(V(3.045, 0.87, s * 0.775), new THREE.Quaternion().setFromAxisAngle(UP, -s * 0.3), V(1, 1, 1)); k.put(softBox(0.1, 0.19, 0.34, 0.03), 'dull', '#26292c', q); k.put(softBox(0.1, 0.15, 0.2, 0.03), 'metal', '#f2f5f7', q.clone().multiply(new THREE.Matrix4().makeTranslation(0.008, 0, -s * 0.05))); k.put(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 18).rotateZ(Math.PI / 2), 'lamp', '#fff4d6', q.clone().multiply(new THREE.Matrix4().makeTranslation(0.052, 0, -s * 0.05))); k.put(softBox(0.1, 0.13, 0.07, 0.02), 'lamp', '#e87a12', q.clone().multiply(new THREE.Matrix4().makeTranslation(0.004, 0, s * 0.115)));
      k.put(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 14).rotateZ(Math.PI / 2), 'lamp', '#fbe9c0', [hx - 0.008, 0.55, s * 0.62]);
      const c = new THREE.Matrix4().compose(V(hx - 0.155, 0.56, s * 0.93), new THREE.Quaternion().setFromAxisAngle(UP, -s * 0.8), V(1, 1, 1)); k.put(softBox(0.1, 0.25, 0.3, 0.03), 'paint', WHITE, c);
    }
    k.box(0.12, 0.25, 1.72, hx - 0.07, 0.56, 0, 'paint', WHITE, 0.03); k.box(0.02, 0.07, 0.9, hx - 0.012, 0.53, 0, 'dull', BLACK, 0.008); k.sign('plate', [hx + 0.0005, 0.53, 0], [1, 0, 0], 0.26);
  }
  /** Bonnet and wings of the medium truck, in one moulding, with grille, lamps and bumper. */
  private bonnet(k: Kit, p: Plan) {
    const hx = this.spec.length / 2, n = 3.98, b = 2.3, rows: Level[] = [{ y: 0.72, xf: n - 0.02, xb: 1.73, w: 1.165, rf: 0.3, bow: 0.05 }, { y: 1.0, xf: n, xb: 1.73, w: 1.175, rf: 0.32, bow: 0.06 }, { y: 1.18, xf: n, xb: 1.73, w: 1.175, rf: 0.33, bow: 0.06 }, { y: 1.27, xf: n - 0.01, xb: 1.77, w: 1.155, rf: 0.34, bow: 0.06 }, { y: 1.33, xf: n - 0.03, xb: 1.88, w: 1.1, rf: 0.34, bow: 0.07 }, { y: 1.4, xf: n - 0.05, xb: 2.12, w: 1.0, rf: 0.33, bow: 0.08 }, { y: 1.55, xf: n - 0.08, xb: b, w: 0.94, rf: 0.32, bow: 0.08 }, { y: 1.68, xf: n - 0.13, xb: b, w: 0.91, rf: 0.31, bow: 0.08 }, { y: 1.76, xf: n - 0.21, xb: b, w: 0.85, rf: 0.3, bow: 0.08 }, { y: 1.8, xf: n - 0.33, xb: b, w: 0.74, rf: 0.28, bow: 0.06 }, { y: 1.815, xf: n - 0.62, xb: b, w: 0.5, rf: 0.2, bow: 0.03 }, { y: 1.82, xf: n - 0.95, xb: b, w: 0, rf: 0, rr: 0 }];
    const shape = (q: THREE.Vector3) => { const t = clamp((q.x - 2.3) / 1.7, 0, 1); if (q.y > 1) q.y = 1 + (q.y - 1) * lerp(1, 0.62, Math.pow(t, 1.25)); q.z *= lerp(1, 0.87, t * t); }, skin = levels(rows, () => [], [24], (q, i) => { if (Math.abs(q.z) > 1) this.trim(p, q, i, rows[0].y, 0.082); shape(q); }), N = (skin.cols - 1) / 2;
    const c = skin.cut([], 0.03); for (const g of c.outer) k.put(g, 'paint', WHITE);
    k.box(0.05, 0.42, 0.98, n + 0.055, 1.02, 0, 'metal', '#d9dde0', 0.02); k.box(0.03, 0.35, 0.89, n + 0.07, 1.02, 0, 'dull', '#0c0d0f', 0.01); for (let i = 0; i < 5; i++) k.box(0.02, 0.022, 0.88, n + 0.084, 0.885 + i * 0.0675, 0, 'metal', '#e3e7ea');
    for (const s of [-1, 1]) {
      const o = skin.at(N + s * (FRONT + 1.4), 1.05), side = V(0, 1, 0).cross(o.n.setY(0).normalize()), q = new THREE.Matrix4().makeBasis(o.n, UP, V().crossVectors(o.n, UP)).setPosition(o.p.addScaledVector(side, s * 0.03)), on = (g: THREE.BufferGeometry, x: number, z: number, mat: Mat, color: string) => k.put(g, mat, color, q.clone().multiply(new THREE.Matrix4().makeTranslation(x, 0, z)));
      on(softBox(0.12, 0.29, 0.47, 0.03), -0.012, 0, 'dull', '#1c1f22'); on(softBox(0.1, 0.22, 0.27, 0.025), 0.01, -s * 0.075, 'metal', '#f2f5f7'); on(new THREE.CylinderGeometry(0.086, 0.09, 0.02, 24).rotateZ(-Math.PI / 2), 0.064, -s * 0.075, 'lamp', '#fff0cc'); on(new THREE.BoxGeometry(0.1, 0.2, 0.09), 0.01, s * 0.145, 'lamp', '#e87a12');
      k.put(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16).rotateZ(Math.PI / 2), 'lamp', '#fbe9c0', [hx - 0.006, 0.62, s * 0.7]); const e = new THREE.Matrix4().compose(V(hx - 0.19, 0.62, s * 1.045), new THREE.Quaternion().setFromAxisAngle(UP, -s * 0.75), V(1, 1, 1)); k.put(softBox(0.1, 0.29, 0.34, 0.03), 'metal', '#dfe3e6', e);
      // Bonnet catch and the shut line above the wing.
      const a = Array.from({ length: 12 }, (_, i) => skin.at(N + s * (FRONT + ARC + i * 2.1), 5.4)); k.put(strip(a, 0.008, 0.0015, false), 'dull', '#3a3e42'); const l = skin.at(N + s * (FRONT + ARC + 20), 5.9, 0.01); k.box(0.05, 0.12, 0.03, l.p.x, l.p.y, l.p.z, 'dull', BLACK, 0.012);
      // Fuel tank and steps under the door.
      k.rod([0.62, 0.72, s * 0.86], [1.6, 0.72, s * 0.86], 0.25, 'metal', '#d5d9dc', 26); for (const x of [0.8, 1.42]) k.put(new THREE.TorusGeometry(0.254, 0.009, 3, 18).rotateY(Math.PI / 2), 'dull', BLACK, [x, 0.72, s * 0.86]); for (const [y, o] of [[0.6, 1.12], [0.9, 1.08]]) { k.box(0.56, 0.03, 0.18, 1.2, y, s * o, 'metal', '#a9afb4', 0.008); for (const x of [0.95, 1.45]) k.box(0.03, 0.09, 0.16, x, y - 0.05, s * (o - 0.03), 'dull', BLACK); }
      k.box(0.03, 0.15, 0.5, 1.7, 0.73, s * 0.92, 'dull', BLACK);
    }
    // Scuttle vent at the foot of the windscreen, and louvres in the bonnet sides.
    k.box(0.13, 0.03, 1.3, 2.37, 1.795, 0, 'dull', '#23262a', 0.01); for (const e of [-1, 1]) for (let i = 0; i < 5; i++) { const o = skin.at(N + e * (FRONT + ARC + 13.5 + i), 6.25, 0.004), u = skin.at(N + e * (FRONT + ARC + 13.5 + i), 6.85, 0.004); k.put(strip([o, u], 0.022, 0.004, false), 'dull', '#23262a'); }
    k.box(0.12, 0.29, 1.92, hx - 0.07, 0.62, 0, 'metal', '#dfe3e6', 0.03); k.sign('plate', [hx - 0.008, 0.6, 0], [1, 0, 0], 0.3); k.box(0.26, 0.24, 1.6, 3.86, 0.62, 0, 'dull', BLACK);
    // Grade on the bonnet's nose, on a plate that follows its slope.
    const a = skin.at(N, 6.05, 0.012), z = skin.at(N, 8.4, 0.012), up = z.p.clone().sub(a.p).normalize(), out = V(up.y, -up.x, 0), mid = a.p.clone().lerp(z.p, 0.5).addScaledVector(out, 0.03); k.put(softBox(0.78, 0.22, 0.02, 0.006), 'paint', '#0b0c0e', new THREE.Matrix4().makeBasis(V(0, 0, -1), up, out).setPosition(mid)); k.sign('front', mid.clone().addScaledVector(out, 0.012).toArray() as P3, out.toArray() as P3, 0.76, up.toArray() as P3);
    // Upright exhaust stack behind the cab, on the left.
    k.rod([0.5, 0.9, -0.95], [0.5, 2.1, -0.95], 0.055, 'metal', '#c9ced2', 16); k.rod([0.5, 1.35, -0.95], [0.5, 1.95, -0.95], 0.085, 'metal', '#dfe3e6', 18); k.tube([[0.5, 2.08, -0.95], [0.5, 2.3, -0.95], [0.46, 2.42, -0.98]], 0.05, 'metal', '#c9ced2', 10, 12);
  }
  private chassis(k: Kit, p: Plan) {
    const s = this.spec, hx = s.length / 2, R = s.wheelR, ax = s.wheelbase / 2, rail = R + 0.13, z = p.hood ? 0.42 : 0.38, end = p.hood ? 3.75 : 2.9; for (const e of [-1, 1]) { k.box(end + hx - 0.16, 0.2, 0.07, (end - hx + 0.16) / 2, rail, e * z, 'dull', BLACK); k.rod([ax, R, 0], [ax, R, e * (s.track / 2 - p.tyre * 0.3)], 0.055, 'dull', '#2a2d30', 10); k.box(1.1, 0.03, 0.08, -ax, R + 0.03, e * (z + 0.07), 'dull', '#2a2d30'); k.box(0.9, 0.025, 0.08, ax, R + 0.03, e * z, 'dull', '#2a2d30'); }
    k.rod([-ax, R, -s.track / 2], [-ax, R, s.track / 2], 0.075, 'dull', '#2a2d30', 12); k.put(new THREE.SphereGeometry(0.19 * R / 0.38, 10, 8), 'dull', '#2a2d30', [-ax, R, 0]); k.rod([-ax, R, 0], [ax - 0.7, R + 0.1, 0], 0.045, 'metal', '#7b8288', 10); k.box(p.hood ? 1.7 : 1.3, 0.42, 0.62, ax + (p.hood ? 0.55 : 0.45), rail + 0.05, 0, 'dull', '#1d2023', 0.05);
    // Dark wheel wells, and the wheel arch lips that finish the cut panels.
    const lip = (x: number, r: number, zz: number) => { for (const e of [-1, 1]) k.put(new THREE.TorusGeometry(r, 0.018, 3, 20, Math.PI), 'dull', BLACK, [x, R, e * zz]); };
    const well = (x: number, r: number, z0: number, z1: number) => { for (const e of [-1, 1]) { const g = new THREE.CylinderGeometry(r, r, z1 - z0, 20, 1, true, Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), i = g.index!; for (let t = 0; t < i.count; t += 3) { const a = i.getX(t); i.setX(t, i.getX(t + 1)); i.setX(t + 1, a); } g.computeVertexNormals(); if (g.boundingBox === null) g.computeBoundingBox(); if (g.boundingBox!.max.y < r * 0.5) g.rotateX(Math.PI); k.put(g, 'dull', '#101214', [x, R, e * (z0 + z1) / 2]); } };
    const rr = R + 0.06; well(-ax, rr + 0.005, 0.46, p.half - 0.01); lip(-ax, rr, p.half + 0.002); well(ax, p.arch + 0.004, 0.5, p.hood ? 1.13 : 0.95); lip(ax, p.arch, p.hood ? 1.166 : 0.988);
    for (const e of [-1, 1]) { k.box(0.018, R + 0.12, p.tyre * 2 + 0.06, -ax - R - 0.17, R * 0.62 + 0.12, e * (p.half - p.tyre - 0.05), 'dull', RUBBER); k.box(0.03, 0.035, p.tyre * 2 + 0.06, -ax - R - 0.17, R * 1.15 + 0.17, e * (p.half - p.tyre - 0.05), 'metal', '#9aa1a7'); }
  }
  /** Everything between the cab and the pump deck, below the tank. */
  private body(k: Kit, p: Plan) { if (p.hood) this.subframe(k, p); else this.skirts(k, p); }
  /** Medium truck: open chassis with cradle beams, a side tray, wing over the rear wheels, toolbox and extinguisher. */
  private subframe(k: Kit, p: Plan) {
    const s = this.spec, R = s.wheelR, ax = -s.wheelbase / 2, b = p.barrel, h = p.half, x1 = b.x1 - 0.02, x0 = b.x0, front = ax + R + 0.16;
    for (const e of [-1, 1]) {
      k.box(x1 - x0, 0.3, 0.1, (x0 + x1) / 2, 1.05, e * 0.52, 'paint', '#d5d7d3', 0.01);
      const a = new THREE.Shape(); a.absarc(0, 0, R + 0.12, 0.05, Math.PI - 0.05, false); a.absarc(0, 0, R + 0.085, Math.PI - 0.05, 0.05, true); a.closePath(); k.put(new THREE.ExtrudeGeometry(a, { depth: 0.56, bevelEnabled: false, curveSegments: 22 }), 'paint', WHITE, [ax, R, e > 0 ? h - 0.55 : -h - 0.01]);
      // Side tray, with the house colours on its edge, on brackets off the cradle.
      const L = x1 - front, m = (x1 + front) / 2; k.box(L, 0.1, 0.34, m, 1.04, e * (h - 0.18), 'paint', WHITE, 0.015); k.box(L - 0.06, 0.034, 0.003, m, 1.062, e * (h - 0.009), 'paint', NAVY); k.box(L - 0.06, 0.01, 0.003, m, 1.036, e * (h - 0.009), 'paint', '#c08a2a'); for (const x of [front + 0.1, m, x1 - 0.1]) k.box(0.05, 0.08, 0.5, x, 1.0, e * 0.75, 'dull', '#2a2d30');
      const T0 = x1 - 0.88, T1 = x1 - 0.06, tm = (T0 + T1) / 2, z = h - 0.03; k.box(T1 - T0, 0.42, 0.38, tm, 0.78, e * (z - 0.19), 'paint', WHITE, 0.02); this.door(k, T0 + 0.035, T1 - 0.035, 0.605, 0.955, e * z); k.sign('steps', [tm + 0.17, 0.805, e * (z + 0.002)], [0, 0, e], 0.32); k.sign('nosmoking', [tm - 0.18, 0.86, e * (z + 0.002)], [0, 0, e], 0.32); k.sign('tape', [tm, 0.584, e * (z + 0.002)], [0, 0, e], T1 - T0 - 0.06);
      const ex = T0 - 0.2; k.box(0.26, 0.05, 0.22, ex, 0.55, e * (h - 0.14), 'dull', BLACK, 0.01); k.box(0.26, 0.46, 0.02, ex, 0.77, e * (h - 0.25), 'dull', '#3a3f44'); this.extinguisher(k, ex, 0.56, e * (h - 0.12), e, 0.8);
      const px = ex - 0.36; k.box(0.32, 0.3, 0.02, px, 0.86, e * (h - 0.06), 'paint', WHITE, 0.008); this.pull(k, px, 0.86, e, h - 0.049, 0.28); k.box(0.05, 0.03, 0.012, x1 - 0.06, 0.985, e * (h - 0.004), 'lamp', '#ffa21e', 0.006);
    }
    k.box(x1 - x0, 0.04, 1.0, (x0 + x1) / 2, 0.93, 0, 'dull', '#2a2d30');
  }
  private door(k: Kit, a0: number, a1: number, b0: number, b1: number, z: number) {
    const q = rounded(a0, a1, b0, b1, 0.03).getSpacedPoints(44).slice(0, -1).map(v => ({ p: V(v.x, v.y, z), n: V(0, 0, Math.sign(z)) })); if (z < 0) q.reverse(); k.put(strip(q, 0.009, 0.0015, true), 'dull', '#3b4044'); const m = (a0 + a1) / 2, e = Math.sign(z);
    k.box(0.13, 0.07, 0.012, m, b0 + 0.075, z + e * 0.003, 'metal', '#8f979d', 0.005); k.box(0.09, 0.02, 0.02, m, b0 + 0.066, z + e * 0.009, 'metal', '#dfe3e6', 0.006); for (const t of [0.2, 0.8]) k.rod([lerp(a0, a1, t) - 0.04, b1 + 0.004, z + e * 0.004], [lerp(a0, a1, t) + 0.04, b1 + 0.004, z + e * 0.004], 0.009, 'metal', '#b9bfc4', 8);
  }
  /** Light truck: flat skirts flush with the tank shell, over the rear wheels, stepping down beside the pump deck. */
  private skirts(k: Kit, p: Plan) {
    const s = this.spec, R = s.wheelR, ax = -s.wheelbase / 2, r = R + 0.06, [x0, x1, y0, y1] = p.body, T = 0.03, h = p.half, X = p.deck, low = 1.0, d = Math.sqrt(r * r - (y0 - R) * (y0 - R)), a = Math.asin((y0 - R) / r);
    const q = new THREE.Shape(); q.moveTo(x0, y0); q.lineTo(ax - d, y0); q.absarc(ax, R, r, Math.PI - a, a, true); q.lineTo(x1, y0); q.lineTo(x1, y1); q.lineTo(X, y1); q.lineTo(X, low + 0.22); q.quadraticCurveTo(X, low, X - 0.22, low); q.lineTo(x0 + 0.05, low); q.quadraticCurveTo(x0, low, x0, low - 0.05); q.closePath(); q.holes.push(new THREE.Path(rounded(...p.ext, 0.035).getPoints(4)));
    for (const e of [-1, 1]) k.put(new THREE.ExtrudeGeometry(q, { depth: T - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelOffset: -0.006, bevelSegments: 1, curveSegments: 18 }), 'paint', WHITE, [0, 0, e > 0 ? h - T + 0.006 : -h + 0.006]);
    // Hull, end walls, and closed boxes beside the deck.
    k.box(x1 - X - 0.02, y1 - R - 0.2, 0.84, (X + x1) / 2, (y1 + R + 0.2) / 2 - 0.005, 0, 'dull', '#bfc0bc'); for (const x of [x1 - T / 2, X + T / 2]) k.box(T, y1 - y0, h * 2 - 0.02, x, (y0 + y1) / 2, 0, 'paint', WHITE);
    const niche = ([a0, a1, b0, b1]: number[], e: number, z0: number) => { const g = new THREE.BoxGeometry(a1 - a0, b1 - b0, h - T - z0), i = [...g.index!.array], n = g.attributes.normal; const out: number[] = []; for (let f = 0; f < 6; f++) { if (f === (e > 0 ? 4 : 5)) continue; for (let t = f * 6; t < f * 6 + 6; t += 3) out.push(i[t], i[t + 2], i[t + 1]); } g.setIndex(out); for (let j = 0; j < n.count; j++) n.setXYZ(j, -n.getX(j), -n.getY(j), -n.getZ(j)); k.put(g, 'bay', '#b9bdbb', [(a0 + a1) / 2, (b0 + b1) / 2, e * (h - T + z0) / 2]); };
    for (const e of [-1, 1]) {
      const ck = X - 0.02 - x0, w = 0.12; k.box(ck, 0.03, w, X - 0.02 - ck / 2, low - 0.015, e * (h - w / 2 - 0.01), 'paint', WHITE); k.box(ck, low - y0 - 0.02, 0.02, X - 0.02 - ck / 2, (low + y0) / 2, e * (h - w), 'paint', '#d9dbd8'); k.box(0.03, low - y0 - 0.02, w, x0 + 0.016, (low + y0) / 2, e * (h - w / 2 - 0.01), 'paint', WHITE);
      k.box(x1 - X - 0.02, 0.042, 0.003, (X + x1) / 2, y1 - 0.03, e * (h + 0.0005), 'paint', NAVY); k.box(x1 - X - 0.02, 0.012, 0.003, (X + x1) / 2, y1 - 0.064, e * (h + 0.0005), 'paint', '#c08a2a');
      // Open cabinet: extinguisher and a pair of chocks.
      const E = p.ext; niche([E[0] - 0.02, E[1] + 0.02, E[2] - 0.012, E[3] + 0.02], e, h - 0.27); this.extinguisher(k, E[1] - 0.15, E[2], e * (h - 0.13), e, (E[3] - E[2]) / 0.7);
      for (const i of [0, 1]) { const c = new THREE.Shape(); c.moveTo(-0.11, 0); c.lineTo(0.11, 0); c.lineTo(0.11, 0.025); c.lineTo(-0.045, 0.12); c.lineTo(-0.11, 0.12); c.closePath(); k.put(new THREE.ExtrudeGeometry(c, { depth: 0.13, bevelEnabled: false }), 'dull', YELLOW, [E[0] + 0.15, E[2] + i * 0.135, e * (h - 0.12) - 0.065]); } k.sign('exting', [E[0] + 0.14, E[3] - 0.17, e * (h - 0.264)], [0, 0, e], 0.17);
      k.sign('tape', [(x1 + ax + d) / 2, y0 + 0.035, e * (h + 0.003)], [0, 0, e], 1.2); k.sign('tape', [(x0 + ax - d) / 2, y0 + 0.035, e * (h + 0.003)], [0, 0, e], ax - d - x0 - 0.06);
      k.sign('un', [ax - 0.1, 1.11, e * (h + 0.003)], [0, 0, e], 0.36); this.door(k, -0.42, 0.18, 0.62, 1.22, e * (h + 0.0005)); this.door(k, -1.1, -0.5, 0.62, 1.22, e * (h + 0.0005)); k.sign('steps', [-0.12, 0.98, e * (h + 0.003)], [0, 0, e], 0.36); k.sign('nosmoking', [-0.8, 1.06, e * (h + 0.003)], [0, 0, e], 0.5); this.pull(k, X - 0.4, 0.84, e, h, 0.24);
      k.box(0.05, 0.03, 0.012, x1 - 0.08, y0 + 0.12, e * (h + 0.004), 'lamp', '#ffa21e', 0.006); k.box(0.05, 0.03, 0.012, x0 + 0.08, y0 + 0.14, e * (h + 0.004), 'lamp', '#c41616', 0.006);
    }
  }
  private pull(k: Kit, x: number, y: number, e: number, h: number, w = 0.3) { k.sign('shutoff', [x, y, e * (h + 0.003)], [0, 0, e], w); k.rod([x, y - w * 0.42, e * (h - 0.01)], [x, y - w * 0.42, e * (h + 0.018)], 0.012, 'metal', '#c3c8cc', 8); k.box(0.12, 0.026, 0.02, x, y - w * 0.42, e * (h + 0.022), 'paint', '#d8141a', 0.01); }
  private extinguisher(k: Kit, x: number, y: number, z: number, e: number, t: number) {
    const h = 0.44 * t; k.put(new THREE.LatheGeometry([[0.001, 0], [0.066, 0], [0.074, 0.012], [0.074, h - 0.05], [0.055, h - 0.012], [0.022, h], [0.02, h + 0.03], [0.001, h + 0.03]].map(q => new THREE.Vector2(q[0], q[1])), 14), 'paint', '#cf1a1d', [x, y + 0.012, z]); k.box(0.034, 0.04, 0.034, x, y + h + 0.06, z, 'metal', STEEL); k.box(0.12, 0.012, 0.022, x + 0.03, y + h + 0.092, z, 'dull', BLACK); k.box(0.11, 0.01, 0.022, x + 0.03, y + h + 0.062, z, 'dull', BLACK); k.tube([[x - 0.01, y + h + 0.06, z], [x - 0.07, y + h + 0.05, z], [x - 0.095, y + h * 0.7, z], [x - 0.09, y + h * 0.3, z]], 0.01, 'dull', BLACK, 14, 6); k.rod([x - 0.09, y + h * 0.32, z], [x - 0.088, y + h * 0.12, z], 0.012, 'dull', BLACK, 8, 0.02); for (const v of [0.25, 0.72]) k.put(new THREE.TorusGeometry(0.0755, 0.004, 3, 10).rotateX(Math.PI / 2), 'metal', STEEL, [x, y + h * v, z]); k.sign('exting', [x, y + h * 0.5 + 0.012, z + e * 0.0765], [0, 0, e], 0.09);
  }

  /** A tank shell that stands on the skirts: upright at the foot, round over the top, with softened ends. */
  private shell(k: Kit, b: Barrel, x0: number, x1: number) {
    const n = 44, r = 0.2, sec = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI, c = Math.cos(a), s = Math.sin(a), f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / b.e); return [f(c) * b.hw, f(s) * b.hh]; }), rings: [number, number][] = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; rings.push([x0 + r - r * Math.cos(a), r - r * Math.sin(a)]); } for (let i = 6; i >= 0; i--) { const a = (i / 6) * Math.PI / 2; rings.push([x1 - r + r * Math.cos(a), r - r * Math.sin(a)]); }
    const pos: number[] = [], idx: number[] = [], m = n + 1; for (const [x, d] of rings) for (const [z, y] of sec) { const w = THREE.MathUtils.smoothstep(y, 0, 0.35); pos.push(x, b.y + y * (1 - d / b.hh), z * (1 - (d * w) / b.hw)); }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * m + i, c = a + m; idx.push(a, c, a + 1, a + 1, c, c + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); k.put(g, 'tank', WHITE);
    for (const j of [0, rings.length - 1]) { const c = new THREE.BufferGeometry(), q = pos.slice(j * m * 3, (j + 1) * m * 3), t: number[] = []; for (let i = 1; i < n; i++) j ? t.push(0, i + 1, i) : t.push(0, i, i + 1); c.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); c.setIndex(t); c.computeVertexNormals(); k.put(c, 'tank', WHITE); }
  }
  /** The tank: smooth white shell, rollover rails, walkway, manholes, and the big lettering. */
  private vessel(k: Kit, p: Plan) {
    const s = this.spec, b = p.barrel, avgas = s.grade === '100LL', top = b.y + b.hh, H = s.height, L = b.x1 - b.x0;
    if (avgas) this.shell(k, b, p.deck, p.body[1]); else { k.put(barrel(b), 'tank', WHITE); for (const t of [0.012, 0.988]) k.put(hoop(b, b.x0 + L * t, 0.03, 0.005), 'tank', '#d5d7d3'); for (const t of [0.08, 0.36, 0.64, 0.92]) { const x = b.x0 + L * t; k.box(0.12, 0.26, 1.3, x, 1.24, 0, 'paint', '#d5d7d3', 0.01); } }
    const z = b.hw * (avgas ? 0.58 : 0.42), ty = (zz: number) => b.y + b.hh * Math.pow(1 - Math.pow(zz / b.hw, b.e), 1 / b.e), base = ty(z), A = b.x0 + 0.12, C = b.x1 - 0.12; for (const e of [-1, 1]) { const zz = e * z, y = H - 0.022; k.tube([[A, base - 0.01, zz], [A + 0.01, y - 0.05, zz], [A + 0.07, y, zz], [A + 0.2, y, zz], [C - 0.2, y, zz], [C - 0.07, y, zz], [C - 0.01, y - 0.05, zz], [C, base - 0.01, zz]], 0.018, 'paint', WHITE, 26, 6); const m = Math.round(L / 0.8); for (let i = 1; i < m; i++) { const x = lerp(A, C, i / m); k.rod([x, base - 0.01, zz], [x, y, zz], 0.012, 'paint', WHITE, 6); } }
    k.box(L - 0.4, 0.012, z * 1.2, (b.x0 + b.x1) / 2, top + 0.002, 0, 'dull', '#4a4e52'); for (const x of avgas ? [b.x0 + L * 0.45] : [b.x0 + L * 0.3, b.x0 + L * 0.7]) { k.rod([x, top, 0], [x, top + 0.05, 0], 0.25, 'metal', '#bfc5ca', 24); k.rod([x, top + 0.05, 0], [x, top + 0.07, 0], 0.22, 'metal', '#dde1e4', 24); }
    const on = (x: number, y: number, e: number) => (r: number, u: number) => V(x + e * r, y + u, e * ((y + u < b.y && avgas ? b.hw : barrelZ(b, y + u)) + 0.004)), m = (b.x0 + b.x1) / 2;
    for (const e of [-1, 1]) if (avgas) { k.wrap('band', 1.95, on(m - 0.12, b.y + 0.29, e)); k.wrap('flammable', 0.62, on(m + 1.27, b.y + 0.33, e)); k.wrap('nosmoking', 0.62, on(m + 1.27, b.y + 0.22, e)); k.wrap('cap', 0.42, on(m - 1.36, b.y + 0.27, e)); }
    else { k.wrap('band', 1.75, on(m, b.y + 0.02, e)); k.wrap('flammable', 0.56, on(m + 1.23, b.y + 0.1, e)); k.wrap('nosmoking', 0.56, on(m + 1.23, b.y - 0.01, e)); k.wrap('un', 0.46, on(m - 1.24, b.y + 0.08, e)); k.wrap('cap', 0.5, on(m - 1.2, b.y - 0.24, e)); }
    if (!avgas) { const x = b.x1 + 0.06; k.box(0.03, 0.225, 0.84, x, H - 0.125, 0, 'paint', '#0b0c0e', 0.008); k.sign('front', [x + 0.017, H - 0.125, 0], [1, 0, 0], 0.8); for (const e of [-1, 1]) k.box(0.1, 0.03, 0.04, x - 0.05, H - 0.2, e * 0.35, 'dull', BLACK); }
  }

  /**
   * The pump deck at the back, open to someone standing behind. Drawn as they see it: X to the right, Y up, Z out towards them,
   * then turned to face aft. Everything the line crew touches is here, grouped round the middle so that a narrow screen holds it.
   */
  private pump(k: Kit, p: Plan, cells: Record<string, Cell>) {
    const s = this.spec, jet = p.hood, g = jet ? 1.15 : 1, turn = (v: { x: number; y: number; z: number }) => ({ x: v.z, y: v.y, z: -v.x }), reel = turn(s.reel), bond = turn(s.bond), F = reel.z, B = -p.deck, H = s.height, Y = jet ? 0.74 : 0.62, W = jet ? 1.14 : 0.84, hx = s.length / 2; k.frame = AFT;
    const dy = jet ? 1.72 : 1.57, hy = jet ? 2.08 : 1.95, tube = (pts: P3[], r = 0.021, n = 20) => k.tube(pts, r, 'paint', WHITE, n, 7), post = (a: P3, b: P3, r = 0.021) => k.rod(a, b, r, 'paint', WHITE, 10);
    // Deck plate, bulkhead and the white tube frame with its grab rails.
    k.box(jet ? 2.36 : 1.82, 0.04, F - B + 0.06, 0, Y - 0.02, (F + B) / 2 + 0.02, 'metal', '#a4abb0', 0.008); if (jet) k.box(2.1, 0.5, 0.03, 0, Y + 0.25, B + 0.12, 'bay', '#d3d6d4');
    for (const e of [-1, 1]) {
      const x = e * W; if (jet) { tube([[x, Y, F + 0.02], [x, hy - 0.12, F + 0.02], [x, hy - 0.03, F - 0.01], [x, hy, F - 0.1], [x, hy, B + 0.25], [x, hy - 0.03, B + 0.16], [x, hy - 0.12, B + 0.13], [x, Y, B + 0.13]], 0.024, 28); for (const y of [Y + 0.42, Y + 0.82]) post([x, y, F + 0.02], [x, y, B + 0.13], 0.017); post([x, Y, (F + B) / 2], [x, hy, (F + B) / 2], 0.017); }
      else tube([[x, Y, F - 0.02], [x, hy - 0.2, F - 0.02], [x, hy - 0.05, F - 0.07], [x, hy, F - 0.2], [x, hy, B - 0.04]], 0.022, 26);
    }
    const bar = F - 0.14; post([-W, hy, bar], [W, hy, bar]); post([-W, dy - 0.02, bar - 0.16], [W, dy - 0.02, bar - 0.16], 0.017); for (const e of [-1, 1]) post([e * W, dy - 0.02, bar - 0.16], [e * W, dy - 0.02, F - 0.02], 0.017);
    // Grade across the top, lamps over it.
    const hw = jet ? 0.86 : 0.8, hc = -0.08; k.box(hw + 0.02, hw / 3.76 + 0.02, 0.02, hc, hy, bar + 0.032, 'paint', jet ? '#0b0c0e' : RED, 0.006); k.sign('front', [hc, hy, bar + 0.0435], [0, 0, 1], hw); for (const e of [-1, 0, 1]) k.box(0.08, 0.028, 0.024, hc + e * 0.13, hy + hw / 7.5 + 0.03, bar + 0.02, 'tail', '#8a0b0b', 0.006); k.box(hw * 0.8, 0.018, 0.03, hc, hy - hw / 7.5 - 0.022, bar + 0.03, 'lamp', '#fff1d0');

    // Hose reel: drum across the truck, a flange at each end, roller guide where the hose leaves.
    const R = jet ? 0.3 : 0.245, ry = reel.y + (jet ? 0.0 : -0.02), rz = F - R - 0.1, hose = jet ? 0.022 : 0.0185, half = jet ? 0.27 : 0.24, D0 = reel.x - half, D1 = reel.x + half; k.rod([D0, ry, rz], [D1, ry, rz], R - hose * 2 - 0.02, 'metal', '#8d949a', 20); k.coil(D0 + 0.03, D1 - 0.03, ry, rz, R - hose - 0.012, hose, Math.floor((half * 2 - 0.05) / (hose * 2.1)), '#1f2022', 13);
    for (const x of [D0, D1]) { k.rod([x - 0.006, ry, rz], [x + 0.006, ry, rz], R + 0.012, 'paint', '#c9281f', 32); k.put(new THREE.TorusGeometry(R + 0.01, 0.009, 4, 26).rotateY(Math.PI / 2), 'metal', '#d5dade', [x, ry, rz]); k.box(0.03, ry - Y + 0.04, 0.09, x + Math.sign(x - reel.x) * 0.04, (ry + Y) / 2 + 0.02, rz, 'dull', '#3f464c', 0.006); }
    for (const e of [-1, 1]) { k.rod([reel.x + e * 0.07, reel.y - 0.075, F - 0.03], [reel.x + e * 0.07, reel.y + 0.075, F - 0.03], 0.013, 'metal', '#e3e8ec', 12); k.rod([reel.x - 0.095, reel.y + e * 0.05, F - 0.045], [reel.x + 0.095, reel.y + e * 0.05, F - 0.045], 0.013, 'metal', '#e3e8ec', 12); k.box(0.022, 0.18, 0.05, reel.x + e * 0.104, reel.y, F - 0.04, 'dull', '#2c3034', 0.004); k.box(0.022, reel.y - 0.09 - Y, 0.03, reel.x + e * 0.104, (reel.y - 0.09 + Y) / 2, F - 0.045, 'dull', '#2c3034'); }
    k.box(0.23, 0.02, 0.05, reel.x, reel.y - 0.086, F - 0.04, 'dull', '#2c3034'); k.tube([[reel.x + 0.03, ry - R + 0.09, rz + R * 0.72], [reel.x + 0.01, reel.y - 0.05, F - 0.1], [reel.x, reel.y, F - 0.005]], hose, 'dull', '#1f2022', 12, 8);
    // Bonding reel: yellow cable on a small spring drum, with the eye the clamp parks on.
    const br = 0.12, bz = F - br - 0.055, by = bond.y + 0.05, bx = bond.x + (jet ? 0.07 : 0.02); k.rod([bx - 0.09, by, bz], [bx + 0.09, by, bz], br - 0.03, 'dull', BLACK, 16); k.coil(bx - 0.076, bx + 0.076, by, bz, br - 0.022, 0.0078, 10, YELLOW, 9, 5); for (const e of [-1, 1]) k.rod([bx + e * 0.09, by, bz], [bx + e * 0.1, by, bz], br, 'paint', '#3f464c', 24); k.box(0.24, 0.02, 0.24, bx, by - br - 0.012, bz, 'dull', '#3f464c'); k.box(0.12, Math.max(0.01, by - br - 0.02 - Y), 0.12, bx, (by - br - 0.02 + Y) / 2, bz, 'dull', '#3f464c');
    k.put(new THREE.TorusGeometry(0.02, 0.006, 6, 16), 'metal', '#dfe3e6', [bond.x, bond.y, F - 0.012]); for (const e of [-1, 1]) k.rod([bx + e * 0.08, by - br, bz + 0.05], [bond.x + e * 0.017, bond.y - 0.008, F - 0.014], 0.006, 'metal', '#9aa1a7', 6); k.rod([bx, by - 0.04, bz + br - 0.03], [bond.x, bond.y, F - 0.01], 0.0068, 'dull', YELLOW, 6);
    k.box(0.26, 0.075, 0.012, bx + 0.02, by + br + 0.075, bz, 'dull', '#3f464c'); k.sign('bond', [bx + 0.02, by + br + 0.075, bz + 0.0075], [0, 0, 1], 0.25); k.box(0.02, 0.1, 0.02, bx + 0.1, by + br + 0.02, bz - 0.01, 'dull', '#3f464c');

    // Meter: cast body on its pipe under a large round register at reading height.
    const mx = -0.13, mz = F - 0.2, mr = jet ? 0.185 : 0.165, yb = dy - mr - 0.07 * g; k.put(turned([[0.001, -0.16], [mr * 0.8, -0.16], [mr * 0.95, -0.13], [mr * 0.95, -0.02], [mr + 0.012, 0], [mr + 0.012, 0.07], [mr, 0.085], [mr - 0.012, 0.085], [mr - 0.016, 0.07], [0.001, 0.07]], 32), 'paint', '#2f5f8a', [mx, dy, mz + 0.05]); k.sign('register', [mx, dy, mz + 0.123], [0, 0, 1], mr * 1.9); k.put(turned([[mr - 0.012, 0], [mr + 0.012, 0.004], [mr + 0.01, 0.014], [mr - 0.01, 0.014]], 36), 'metal', '#dfe3e6', [mx, dy, mz + 0.13]); k.box(0.05, 0.035, 0.03, mx + mr + 0.02, dy - 0.03, mz + 0.09, 'dull', BLACK, 0.01);
    k.box(0.22 * g, 0.13 * g, 0.2, mx, yb, mz - 0.06, 'metal', '#a9b0b5', 0.03);
    // Filter vessel at the left, valve, and the pipework through the meter to the reel's swivel; pump at the right.
    const fx = jet ? -0.88 : -0.66, fr = jet ? 0.15 : 0.12, fz = jet ? F - 0.42 : F - 0.42, ft = (jet ? 0.8 : 0.74), pr = 0.032 * g, py = Y + (jet ? 0.52 : 0.5), pz = mz - 0.1; k.put(new THREE.LatheGeometry([[0.001, 0], [fr * 0.9, 0.01], [fr, 0.05], [fr, ft - 0.13], [fr + 0.022, ft - 0.125], [fr + 0.022, ft - 0.08], [fr * 0.95, ft - 0.075], [fr * 0.6, ft - 0.02], [0.001, ft]].map(q => new THREE.Vector2(q[0], q[1])), 20), 'paint', '#dcdedb', [fx, Y + 0.02, fz]); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, x = fx + Math.cos(a) * (fr + 0.01), z = fz + Math.sin(a) * (fr + 0.01); k.rod([x, Y + ft - 0.12, z], [x, Y + ft - 0.045, z], 0.008, 'metal', '#9aa1a7', 6); }
    k.pipe([[fx, py, fz], [fx + fr + 0.06, py, fz], [fx + fr + 0.06, py, pz], [mx, py, pz], [mx, yb, pz + 0.02]], pr, 'metal', '#b9c0c5'); for (const x of [mx - 0.09, bond.x - 0.06]) k.rod([x - 0.012, py, pz], [x + 0.012, py, pz], pr * 1.7, 'metal', '#8f979d', 14); const vx = (mx - 0.09 + bond.x - 0.06) / 2; k.box(0.065, 0.08, 0.08, vx, py, pz, 'paint', '#c9281f', 0.015); k.rod([vx, py + 0.03, pz], [vx, py + 0.09, pz], 0.009, 'metal', STEEL, 8); k.box(0.18, 0.02, 0.035, vx - 0.05, py + 0.095, pz, 'paint', YELLOW, 0.007);
    k.pipe([[mx + 0.08, yb, mz - 0.1], [D0 - 0.07, yb, mz - 0.1], [D0 - 0.07, ry, rz], [D0, ry, rz]], pr * 0.8, 'metal', '#b9c0c5');
    const qx = jet ? 0.9 : 0.66, qz = B + (jet ? 0.42 : 0.2), qr = jet ? 0.17 : 0.12; k.put(turned([[0.001, -0.18], [qr * 0.6, -0.18], [qr * 0.6, -0.04], [qr, -0.03], [qr, 0.05], [qr * 0.8, 0.075], [qr * 0.36, 0.085], [qr * 0.36, 0.13], [0.001, 0.13]], 16), 'paint', '#2f5f8a', [qx, Y + qr + 0.06, qz]); k.box(qr * 1.6, 0.07, 0.24, qx, Y + 0.03, qz, 'dull', '#3f464c'); k.pipe([[qx, Y + qr + 0.06, qz + 0.12], [qx, Y + qr + 0.06, qz + 0.2], [qx - 0.16, Y + 0.1, qz + 0.2], [fx, Y + 0.1, qz + 0.2]], pr, 'metal', '#b9c0c5');
    // Gauges, hazard diamond and the emergency pull, on plates hung from the crossbar.
    const plate = bar - 0.13, cx = jet ? -0.47 : -0.465, cw = 0.24; k.box(cw, 0.21, 0.04, cx, dy + 0.02, plate, 'dull', '#383d42', 0.012); for (const [i, e] of [-1, 1].entries()) { k.rod([cx + e * 0.058, dy + 0.055, plate + 0.018], [cx + e * 0.058, dy + 0.055, plate + 0.034], 0.053, 'metal', '#c9ced2', 20); k.sign('gauge', [cx + e * 0.058, dy + 0.055, plate + 0.0355], [0, 0, 1], 0.096); k.rod([cx + e * 0.058, dy - 0.045, plate + 0.015], [cx + e * 0.058, dy - 0.045, plate + 0.034], 0.018, 'paint', i ? '#2f8f46' : '#c9281f', 12); }
    const uw = jet ? 0.38 : 0.33, uy = dy + (jet ? 0.03 : 0.02), ux = reel.x - (jet ? 0.05 : 0.02); k.sign('un', [ux, uy, plate + 0.012], [0, 0, 1], uw); k.put(new THREE.BoxGeometry(uw * 0.67, uw * 0.67, 0.012).rotateZ(Math.PI / 4), 'paint', WHITE, [ux, uy, plate + 0.004]);
    const sy = dy - 0.18; k.box(0.225, 0.2, 0.012, cx, sy - 0.025, plate, 'paint', RED); k.sign('shutoff', [cx, sy, plate + 0.0075], [0, 0, 1], 0.215); k.rod([cx, sy - 0.098, plate], [cx, sy - 0.098, plate + 0.035], 0.009, 'metal', STEEL, 8); k.box(0.1, 0.024, 0.02, cx, sy - 0.098, plate + 0.04, 'paint', '#d8141a', 0.008);
    // Ladder at the right, up to the walkway, with hoops to hold at the top.
    const lx = jet ? 0.94 : 0.69, lw = 0.155, lz = F + 0.06, foot = jet ? 0.66 : 0.56, end = B - 0.3, yb2 = jet ? 2.55 : 2.16; for (const e of [-1, 1]) tube([[lx + e * lw, foot, lz], [lx + e * lw, H - 0.55, lz], [lx + e * lw, H - 0.12, lz - 0.02], [lx + e * lw, H - 0.02, lz - 0.12], [lx + e * lw * 0.95, H - 0.02, lz - 0.4], [lx + e * lw * 0.8 - 0.1, H - 0.03, end + 0.15], [lx + e * lw * 0.7 - 0.2, H - 0.12, end], [lx + e * lw * 0.7 - 0.22, yb2 - 0.1, end]], 0.018, 30); const n = Math.round((H - 0.25 - foot) / 0.3); for (let i = 1; i <= n; i++) k.box(lw * 2, 0.024, 0.036, lx, foot + (i * (H - 0.3 - foot)) / n, lz, 'metal', '#cfd4d8', 0.006); for (const e of [-1, 1]) post([lx + e * lw, dy - 0.02, lz], [lx + e * lw, dy - 0.02, bar - 0.16], 0.012);

    // Nozzle, spout down in its holster between the two reels.
    const nx = -0.17, ny = reel.y + (jet ? 0.1 : 0.12), nz = F - 0.045; const m = new THREE.Matrix4().makeBasis(V(0, -1, 0), V(-1, 0, 0), V(0, 0, -1)).setPosition(nx, ny, nz); k.rod([nx, ny - 0.5 * g, nz], [nx, ny - 0.29 * g, nz], jet ? 0.054 : 0.034, 'metal', '#9aa1a7', 18, jet ? 0.064 : 0.042); const hz = nz + (jet ? 0.068 : 0.046); k.box(0.135, 0.053, 0.006, nx, ny - 0.4 * g, hz, 'dull', '#383d42'); k.sign('tag', [nx, ny - 0.4 * g, hz + 0.0036], [0, 0, 1], 0.13); const hy0 = ny - 0.42 * g; k.box(0.12, ny - 0.27 * g - Y, 0.02, nx, (ny - 0.27 * g + Y) / 2, nz - 0.075, 'dull', '#383d42'); k.box(0.03, 0.03, 0.08, nx, hy0, nz - 0.05, 'dull', '#383d42');
    const nk = new Kit(cells), paint = jet ? '#23262a' : '#c8151b', t = (b: THREE.BufferGeometry, mat: Mat, c: string) => nk.put(b, mat, c, m), along = (q: THREE.BufferGeometry) => q.rotateZ(-Math.PI / 2); nk.frame = AFT;
    t(along(new THREE.LatheGeometry([[0.001, 0], [0.024, 0], [0.026, 0.05], [0.034, 0.07], [0.036, 0.19], [0.03, 0.225], [0.03, 0.26], [0.018, 0.275]].map(q => new THREE.Vector2(q[0], q[1] * g)), 18)), 'paint', paint); t(softBox(0.1, 0.05, 0.05, 0.012).translate(0.15 * g, 0.03, 0), 'paint', paint); t(new THREE.TorusGeometry(0.03 * g, 0.006, 6, 18).rotateY(Math.PI / 2).translate(0.262 * g, 0, 0), 'metal', '#dfe3e6');
    t(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.02, -0.025), V(0.03, -0.095), V(0.1, -0.115), V(0.2, -0.09), V(0.235, -0.03)].map(q => q.multiplyScalar(g)), false, 'centripetal'), 20, 0.0085, 6), 'paint', paint); t(new THREE.BoxGeometry(0.15 * g, 0.009, 0.024).rotateZ(0.16).translate(0.11 * g, -0.062 * g, 0), 'metal', '#c9ced2');
    if (jet) { const f = new THREE.CylinderGeometry(1, 1, 0.24, 24, 6).rotateZ(-Math.PI / 2), q = f.attributes.position; for (let i = 0; i < q.count; i++) { const u = q.getX(i) / 0.24 + 0.5, w = u < 0.25 ? 0.024 : lerp(0.024, 0.05, clamp((u - 0.25) / 0.5, 0, 1)), v = lerp(0.024, 0.0105, clamp((u - 0.15) / 0.6, 0, 1)); q.setXYZ(i, 0.3 + u * 0.22, q.getY(i) * w, q.getZ(i) * v); } f.computeVertexNormals(); t(f, 'metal', '#d9dde0'); }
    else t(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.27), V(0.34), V(0.42, -0.004), V(0.49, -0.02)]), 12, 0.0118, 12), 'metal', '#d9dde0');
    const q = reel.x - nx; nk.tube([[reel.x, reel.y, F - 0.01], [reel.x - 0.02, reel.y - 0.03, F + 0.05], [reel.x - q * 0.22, reel.y - 0.2, F + 0.07], [reel.x - q * 0.45, reel.y - 0.2, F + 0.06], [reel.x - q * 0.6, reel.y - 0.02, F + 0.045], [reel.x - q * 0.74, ny + 0.055, F + 0.02], [nx + 0.035, ny + 0.085, nz + 0.01], [nx, ny + 0.04, nz], [nx, ny - 0.02, nz]], hose, 'dull', '#1f2022', 40, 8); nk.build(this.mats, this.nozzle); this.upper.add(this.nozzle);
    // Clamp: sprung jaws parked on the guide eye.
    const c = new Kit(cells), [ax, ay, az] = [bond.x, bond.y, F]; c.frame = AFT; c.rod([ax, ay, az - 0.012], [ax, ay - 0.05, az + 0.006], 0.0068, 'dull', YELLOW, 6); for (const e of [-1, 1]) { c.rod([ax + e * 0.006, ay - 0.05, az + 0.006], [ax + e * 0.026, ay - 0.125, az + 0.006], 0.01, 'paint', '#c9281f', 8); c.rod([ax - e * 0.005, ay - 0.125, az + 0.006], [ax + e * 0.015, ay - 0.18, az + 0.006], 0.008, 'metal', '#d7a24a', 8, 0.004); } c.rod([ax - 0.018, ay - 0.125, az + 0.006], [ax + 0.018, ay - 0.125, az + 0.006], 0.011, 'metal', '#c9ced2', 10); c.build(this.mats, this.clamp); this.upper.add(this.clamp);

    // Rear bumper: kept low, lettered like the rest, with the lamps at its ends.
    const w = p.half - 0.02, h = 0.17, uy0 = foot - h / 2, z = hx - 0.006; k.box(w * 2, h, 0.09, 0, uy0, hx - 0.055, 'paint', WHITE, 0.015); for (const e of [-1, 1]) { k.box(0.08, 0.1, 0.2, e * 0.4, uy0 + 0.02, hx - 0.2, 'dull', BLACK); k.box(0.36, 0.14, 0.012, e * (w - 0.2), uy0, z - 0.004, 'dull', BLACK, 0.01); for (const [o, r] of [[0.09, 0.054], [0.21, 0.054]]) k.put(new THREE.CylinderGeometry(r, r, 0.02, 20).rotateX(Math.PI / 2), 'tail', '#8a0b0b', [e * (w - o), uy0, z]); k.put(new THREE.CylinderGeometry(0.036, 0.036, 0.02, 16).rotateX(Math.PI / 2), 'lamp', '#e9e6da', [e * (w - 0.315), uy0, z]); k.box(0.1, 0.05, 0.02, e * (jet ? W : 0.95), jet ? hy - 0.3 : 0.9, jet ? F + 0.05 : hx - 0.12, 'tail', '#8a0b0b', 0.008); }
    const tw = 0.33, sw = w - 0.4 - tw / 2 - 0.04, o = tw / 2 + 0.02 + sw / 2; k.sign('tag', [0, uy0, z - 0.004], [0, 0, 1], tw); k.sign('nosmoking', [-o, uy0, z - 0.004], [0, 0, 1], sw); k.sign('flammable', [o, uy0, z - 0.004], [0, 0, 1], sw * 0.9); k.box(0.28, 0.14, 0.012, 0, uy0 - h / 2 - 0.06, hx - 0.08, 'dull', BLACK); k.sign('plate', [0, uy0 - h / 2 - 0.065, hx - 0.0735], [0, 0, 1], 0.25);
    k.frame = undefined;
  }

  private wheels(p: Plan) {
    const s = this.spec, R = s.wheelR, w = p.tyre, ax = s.wheelbase / 2, cells = {}, seg = 28;
    const tyre = (k: Kit, z: number, flip: number, plain = false) => k.put(turned(plain ? [[0.56 * R, -0.4 * w], [0.82 * R, -0.5 * w], [0.94 * R, -0.45 * w], [R, -0.32 * w], [R, 0.32 * w], [0.94 * R, 0.45 * w], [0.82 * R, 0.5 * w], [0.56 * R, 0.4 * w]] : [[0.56 * R, -0.4 * w], [0.66 * R, -0.48 * w], [0.82 * R, -0.5 * w], [0.95 * R, -0.45 * w], [R, -0.34 * w], [R, -0.2 * w], [0.96 * R, -0.16 * w], [R, -0.12 * w], [R, 0.12 * w], [0.96 * R, 0.16 * w], [R, 0.2 * w], [R, 0.34 * w], [0.95 * R, 0.45 * w], [0.82 * R, 0.5 * w], [0.66 * R, 0.48 * w], [0.56 * R, 0.4 * w]], plain ? 18 : seg), 'dull', RUBBER, new THREE.Matrix4().makeRotationY(flip > 0 ? 0 : Math.PI).setPosition(0, 0, flip * z));
    const hub = (k: Kit, z: number, flip: number, deep: boolean) => {
      const M = new THREE.Matrix4().makeRotationY(flip > 0 ? 0 : Math.PI).setPosition(0, 0, flip * z), f = deep ? -0.12 * w : 0.3 * w; k.put(turned([[0.57 * R, -0.42 * w], [0.575 * R, 0.4 * w], [0.6 * R, 0.44 * w], [0.585 * R, 0.47 * w], [0.545 * R, 0.44 * w], [0.525 * R, f + 0.04 * w], [0.5 * R, f], [0.36 * R, f + 0.06 * w], [0.2 * R, f + 0.05 * w], [0.19 * R, f + (deep ? 0.5 : 0.18) * w], [0.13 * R, f + (deep ? 0.58 : 0.24) * w], [0.001, f + (deep ? 0.58 : 0.24) * w]], 20), 'metal', '#dcdfdf', M);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.put(new THREE.CylinderGeometry(0.03 * R, 0.03 * R, 0.09 * w, 6).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.29 * R, Math.sin(a) * 0.29 * R, f + 0.09 * w), 'metal', '#8c9399', M); } for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.3; k.put(new THREE.CircleGeometry(0.05 * R, 8).translate(Math.cos(a) * 0.43 * R, Math.sin(a) * 0.43 * R, f + 0.04 * w), 'dull', '#0b0c0e', M); }
    };
    for (const e of [-1, 1]) { const turn = new THREE.Group(), spin = new THREE.Group(), k = new Kit(cells); tyre(k, 0, e); hub(k, 0, e, false); k.build(this.mats, spin); turn.position.set(ax, R, e * s.track / 2); turn.add(spin); this.root.add(turn); this.front.push({ turn, spin }); }
    const k = new Kit(cells), out = p.half - 0.015 - w / 2; for (const e of [-1, 1]) { tyre(k, out, e); tyre(k, out - w - 0.03, e, true); hub(k, out, e, true); } k.build(this.mats, this.rear); this.rear.position.set(-ax, R, 0); this.root.add(this.rear);
  }

  /** Speed in m/s, steer in radians with left positive, time in seconds. */
  update(dt: number, time: number, forwardSpeed: number, steerAngle: number, braking: boolean, beaconOn: boolean) {
    if (this.inside) this.ride.level(); else this.ride.update(dt, forwardSpeed, steerAngle);
    this.roll = (this.roll - (forwardSpeed * dt) / this.spec.wheelR) % (Math.PI * 2); this.steer = steerAngle; for (const f of this.front) { f.turn.rotation.y = this.steer; f.spin.rotation.z = this.roll; } this.rear.rotation.z = this.roll;
    this.glow += ((braking ? 1.0 : 0.12) - this.glow) * Math.min(1, dt * 22); (this.mats.tail as THREE.MeshStandardMaterial).emissiveIntensity = this.glow;
    // Double flash, a little over once a second.
    const t = (time * 1.15) % 1, on = beaconOn && (t < 0.1 || (t > 0.18 && t < 0.28)); (this.mats.beacon as THREE.MeshStandardMaterial).emissiveIntensity = on ? 2.6 : beaconOn ? 0.16 : 0.03;
  }
  set hoseOut(v: boolean) { this.nozzle.visible = !v; } get hoseOut() { return !this.nozzle.visible; }
  set bondOut(v: boolean) { this.clamp.visible = !v; } get bondOut() { return !this.clamp.visible; }
  dispose() { this.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.name.startsWith('truck-')) m.geometry.dispose(); }); for (const m of Object.values(this.mats)) m.dispose(); this.texture.dispose(); this.root.removeFromParent(); }
}
