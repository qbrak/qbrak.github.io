import * as THREE from 'three';
import { drawEmblem } from './sign.ts';
import type { Soup } from './soup.ts';

/**
 * What a driver sees along Aviation Place, after street photos: the white lines on the road, the truck gate by the car park, the notices on
 * the fence, and the fronts that the hangars turn to the road. Places are read off the photos against the mapped outlines, good to a metre
 * or two. x is west, z north. No house, gate or company number is on any of it.
 */
type P2 = [number, number]; type Ground = (x: number, z: number) => number; type Bounds = { x0: number; x1: number; z0: number; z1: number };
const GREEN = '#2f5c46', CREAM = '#e8e6da', PANE = '#33424b', YELLOW = '#e2b52a';

/** The south edge of the pavement along the barriers: Aviation Place runs right up to them. */ export const SHOULDER: P2[] = [[-49, -150.6], [-215, -181]];
/** Pavement between the road and the buildings: in front of the line crew's, and of the two big east hangars. */ export const LOTS = [[7, -133, -52, -133, -52, -154, 7, -144], [-240, -180, -240, -190, -385, -215, -374, -188]];
const AVIATION: P2[] = [[-400.6, -218.5], [-204.5, -183.8], [-11.6, -149.3], [58, -132.2]];
/** The two halves of Airport Road, each with the edge line on its outer side first. `out` is 1 where that is north. */ const AIRPORT: { p: P2[]; out: number }[] = [{ p: [[-317.5, -226.8], [-200.8, -204.5], [36, -161.9]], out: 1 }, { p: [[-316.5, -235.8], [-198.1, -216.7], [278.4, -133.9]], out: -1 }];
/** Paint on the roads, through whatever lays a strip on the ground. */
export function roadPaint(strip: (a: P2[], w: number, col: string) => void) {
  const beside = (p: P2[], d: number) => p.map(([x, z], i): P2 => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x - (b[1] - a[1]) / l * d, z + (b[0] - a[0]) / l * d]; }), WHITE = '#e4e4de';
  /* In short pieces, or the ground comes up through them on the last slope. */ const fine = (p: P2[]) => p.flatMap(([x, z], i): P2[] => { const [u, v] = p[i + 1] ?? [x, z], n = Math.max(1, Math.ceil(Math.hypot(u - x, v - z) / 4)); return Array.from({ length: n }, (_, k): P2 => [x + (u - x) * k / n, z + (v - z) * k / n]); });
  for (const d of [-3.1, 3.1]) strip(fine(beside(AVIATION, d)), 0.13, WHITE);
  for (const { p, out } of AIRPORT) { strip(beside(p, 4 * out), 0.13, WHITE); strip(beside(p, -4 * out), 0.13, '#d2a326'); for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (d: number): P2 => [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]; for (let d = 2; d < l - 3; d += 12.2) strip([at(d), at(d + 3)], 0.12, WHITE); } }
  // Places to park in front of the east hangar's offices, and the hatched corner by its transformer.
  for (let i = 0; i < 6; i++) { const x = -268 - i * 3.6; strip([[x, -180.2], [x + 1.7, -185]], 0.1, '#c9a24a'); } for (let i = 0; i < 4; i++) strip([[-293.4 - i * 0.9, -180.2], [-292.6 - i * 0.9, -183.4]], 0.08, '#c9a24a');
}

/** The sliding gate for trucks, in the fence between the car park and the ramp: middle and width. Beside it, on the driver's side, stands the post with the card reader. */
export const TRUCK_GATE = { x: 65, z: -16.55, w: 8.4 }, ISLAND = { x: 69.4, z: -21.6, l: 5.4, w: 0.9 };
/** Yellow steel posts round the gate and the island. */ export const BOLLARDS: P2[] = [[60.2, -17.5], [60.2, -15.2], [69.8, -17.5], [69.8, -15.2], [69.4, -25], [69.4, -18.3]];
/** The other sliding gate, by the pickups of the line crew, where the fence turns down to the barriers. */ export const SIDE_GATE = { x: -43, z: -134.25, w: 8 };
/** Its posts are cream. */ export const SIDE_BOLLARDS: P2[] = [[-38.2, -135.3], [-38.2, -132.9], [-47.8, -135.3], [-47.8, -132.9], [-49.6, -135.3]];
const kit = (s: Soup, ground: Ground) => {
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) => s.add(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().makeTranslation(x, ground(x, z) + y, z), c), post = (x: number, z: number, h: number, r: number, c: string) => s.add(new THREE.CylinderGeometry(r, r, h, 8), new THREE.Matrix4().makeTranslation(x, ground(x, z) + h / 2, z), c), BAR = '#b4b9ba';
  /** The frame, its wheels and rail, the posts that guide it, and the motor in its box. */
  const slider = ({ x, z, w }: typeof TRUCK_GATE) => {
    for (const y of [0.16, 1.15, 2.2]) box(x, y, z, w, 0.07, 0.07, BAR); for (let i = 0; i <= 4; i++) box(x - w / 2 + w * i / 4, 1.18, z, 0.07, 2.05, 0.07, BAR); for (const e of [-w * 0.3, w * 0.3]) s.add(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 10).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(x + e, ground(x, z) + 0.09, z), '#2b2f31'); box(x, 0.012, z, w * 1.02, 0.03, 0.06, '#5c6262');
    for (const e of [-w / 2 - 0.2, w / 2 + 0.2]) for (const d of [-0.16, 0.42]) post(x + e, z + d, 2.75, 0.07, '#9ba1a5'); box(x - w / 2 - 0.75, 0.6, z - 0.1, 0.6, 1.1, 0.5, '#8d9294'); };
  const bollards = (at: P2[], c: string) => { for (const [u, v] of at) { post(u, v, 1.05, 0.1, c); s.add(new THREE.SphereGeometry(0.1, 8, 4, 0, 7, 0, Math.PI / 2), new THREE.Matrix4().makeTranslation(u, ground(u, v) + 1.05, v), c); } };
  return { box, post, slider, bollards };
};
export function truckGate(s: Soup, ground: Ground) {
  const { box, post, slider, bollards } = kit(s, ground), q = ISLAND; slider(TRUCK_GATE); bollards(BOLLARDS, YELLOW);
  box(q.x, 0.08, q.z, q.w, 0.16, q.l, YELLOW); box(q.x, 0.17, q.z, q.w - 0.3, 0.03, q.l - 0.3, '#b7b3a8'); box(q.x, 0.8, q.z - 1.5, 0.16, 1.3, 0.16, '#1f2326'); box(q.x - 0.06, 1.35, q.z - 1.5, 0.3, 0.42, 0.26, '#1f2326'); box(q.x - 0.22, 1.38, q.z - 1.5, 0.02, 0.2, 0.14, '#8fb7c4'); post(q.x, q.z + 0.5, 4.2, 0.07, '#e6e8e6'); box(q.x, 4.25, q.z + 0.5, 0.5, 0.16, 0.16, '#e6e8e6');
}
/** The same gate without posts around it. */ export const gateSlider = (s: Soup, ground: Ground, at: typeof TRUCK_GATE) => kit(s, ground).slider(at);
/** Two plates hang on it, left blank: the real ones carry the number of the gate. */
export function sideGate(s: Soup, ground: Ground) {
  const { box, slider, bollards } = kit(s, ground), { x, z } = SIDE_GATE; slider(SIDE_GATE); bollards(SIDE_BOLLARDS, '#e6d08a'); box(x + 1.1, 1.62, z - 0.06, 0.5, 0.66, 0.02, '#eeeeea'); box(x - 0.6, 1.62, z - 0.06, 0.62, 0.62, 0.02, '#eeeeea'); for (const h of [1.78, 1.66, 1.54]) box(x - 0.6, h, z - 0.075, 0.46, 0.035, 0.01, '#a3282c');
}

/** Offices and garages under a lean-to roof along the south wall of a hangar, `deep` in front of it. */ export const LEAN = { deep: 3.9, high: 3.35 };
/** `a` to `b` is how far it reaches, from west to east; windows, doors and roll-up doors are shares of the way. */ const FRONTS: Record<number, { a: number; b: number; windows: number[]; doors: number[]; rolls: number[]; emblem: P2 }> = {
  2032: { a: -266.5, b: -292.5, windows: [0.07, 0.19, 0.31, 0.44], doors: [0.9], rolls: [], emblem: [-268, 8.1] },
  2102: { a: -310.6, b: -353.7, windows: [0.13, 0.19, 0.25, 0.31], doors: [0.385], rolls: [0.48, 0.615, 0.75, 0.885], emblem: [-328.5, 8.3] } };
/** The front that one of the two big east hangars turns to the road. `z` is the hangar's own south wall, `top` its eaves. */
export function leanTo(s: Soup, area: number, z: number, ground: Ground, wall: string, rib: [number, number, number, number]) {
  const f = FRONTS[area]; if (!f) return; const { a, b } = f, y = ground((a + b) / 2, z - LEAN.deep), y0 = y - 0.3, y1 = y + LEAN.high, y2 = y1 + 0.75, v = z - LEAN.deep, n = Math.round((a - b) / 13), at = (t: number) => a + (b - a) * t;
  for (let i = 0; i < n; i++) s.quad([at(i / n), y0, v], [at((i + 1) / n), y0, v], [at((i + 1) / n), y1, v], [at(i / n), y1, v], wall, rib);
  s.quad([a, y0, z], [a, y0, v], [a, y1, v], [a, y2, z], wall, rib); s.quad([b, y0, v], [b, y0, z], [b, y2, z], [b, y1, v], wall, rib); s.quad([a + 0.25, y1 - 0.04, v - 0.3], [b - 0.25, y1 - 0.04, v - 0.3], [b - 0.25, y2, z], [a + 0.25, y2, z], '#e9ebec');
  s.box(b - 0.27, y1 - 0.24, v - 0.34, a + 0.27, y1 + 0.02, v - 0.24, GREEN); for (const x of [b, a - 0.2]) s.box(x, y0, v - 0.05, x + 0.2, y1 - 0.2, v, GREEN, 'Zy');
  const pane = (x: number, lo: number, w: number, h: number, frame: string, fill: string, split = false) => { s.box(x - w / 2 - 0.09, y + lo - (lo > 0.2 ? 0.09 : 0), v - 0.05, x + w / 2 + 0.09, y + lo + h + 0.09, v, frame, 'Zy'); s.box(x - w / 2, y + lo, v - 0.075, x + w / 2, y + lo + h, v - 0.04, fill, 'Zy'); if (split) s.box(x - 0.035, y + lo, v - 0.1, x + 0.035, y + lo + h, v - 0.07, frame, 'Zy'); };
  for (const t of f.windows) pane(at(t), 1, 1.15, 1.25, CREAM, PANE, true); for (const t of f.doors) { pane(at(t), 0.02, 0.98, 2.1, GREEN, '#c9cfcd'); s.box(at(t) - 0.09, y + 1.2, v - 0.1, at(t) + 0.2, y + 1.8, v - 0.07, PANE, 'Zy'); } for (const t of f.rolls) { pane(at(t), 0.02, 3.5, 2.75, GREEN, '#f1f2ef'); for (const h of [0.6, 1.15, 1.7, 2.25]) s.box(at(t) - 1.75, y + h, v - 0.085, at(t) + 1.75, y + h + 0.03, v - 0.07, '#b9bebd', 'xXZ'); }
  // Lamps under the eaves, a transformer in its green box and an air conditioner.
  for (const t of [0.02, 0.37, 0.7, 0.97]) s.box(at(t) - 0.14, y1 - 0.62, v - 0.2, at(t) + 0.14, y1 - 0.44, v, '#3b4144', 'Z'); const t = area === 2032 ? 0.8 : -0.05; s.box(at(t) - 0.85, y0, v - 1.9, at(t) + 0.85, y + 1.5, v - 0.7, '#4c6b58', 'y'); s.box(at(t) + 1.5, y0, v - 1.3, at(t) + 2.3, y + 0.85, v - 0.5, '#a9aea9', 'y');
}
/** The grey hangar behind the parking lot, towards the road: a small brick entry under its own gable, windows upstairs, floodlights. Its owner's sign is left out. */
export function greyFront(s: Soup, q: Bounds, y: number) {
  const at = (t: number) => q.x1 + (q.x0 - q.x1) * t, z = q.z0, x = at(0.43), y0 = y - 0.3, h = 2.7, d = 1.5, BRICK = '#8d7364'; s.box(x - 1.7, y0, z - d, x + 1.7, y + h, z, BRICK, 'yYZ'); s.box(x - 0.52, y, z - d - 0.03, x + 0.52, y + 2.12, z - d, '#23292c', 'yZ'); s.box(x - 1.45, y + 0.8, z - d - 0.03, x - 0.75, y + 1.9, z - d, PANE, 'Z');
  for (const e of [-1, 1]) { const u: [number, number, number][] = [[x + e * 2.1, y + h - 0.12, z - d - 0.45], [x, y + h + 0.6, z - d - 0.45], [x, y + h + 0.6, z], [x + e * 2.1, y + h - 0.12, z]]; if (e < 0) u.reverse(); s.quad(u[0], u[1], u[2], u[3], '#b3a088'); } s.quad([x + 1.98, y + h - 0.1, z - d - 0.02], [x - 1.98, y + h - 0.1, z - d - 0.02], [x, y + h + 0.56, z - d - 0.02], [x, y + h + 0.56, z - d - 0.02], '#cdbfa6');
  for (const t of [0.5, 0.6, 0.785]) { s.box(at(t) - 0.75, y + 4.1, z - 0.05, at(t) + 0.75, y + 5.1, z, '#8b9294', 'Z'); s.box(at(t) - 0.67, y + 4.18, z - 0.07, at(t) + 0.67, y + 5.02, z - 0.04, PANE, 'Z'); s.box(at(t) - 0.03, y + 4.18, z - 0.09, at(t) + 0.03, y + 5.02, z - 0.06, '#8b9294', 'Z'); } for (const t of [0.11, 0.37, 0.88]) s.box(at(t) - 0.16, y + 5.4, z - 0.32, at(t) + 0.16, y + 5.62, z, '#5b6467', 'Z');
}

/** Things with writing or the emblem on them share one small picture. */
let picture: THREE.MeshStandardMaterial | null = null;
const printed = () => { if (picture) return picture; const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#f4f3ee'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#8d9294'; g.lineWidth = 5; g.strokeRect(3, 3, 250, 250); g.fillStyle = '#a3282c'; g.textAlign = 'center'; g.font = 'bold 52px "Arial Narrow", "Helvetica Neue", sans-serif'; ['NO', 'SMOKING', 'NEAR THE', 'FUEL TRUCKS'].forEach((t, i) => g.fillText(t, 128, 62 + i * 55, 226));
  /* The diamond stands on a corner of its quad, so the picture is turned by an eighth. */ g.save(); g.translate(384, 128); g.rotate(Math.PI / 4); drawEmblem(g, 0, 0, 178); g.restore(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return picture = new THREE.MeshStandardMaterial({ map: t, roughness: 0.75 }); };
const print = (quads: { q: [number, number, number][]; right: boolean }[]) => { const pos: number[] = [], uv: number[] = []; for (const { q, right } of quads) { const o = right ? 0.5 : 0, t = [[o, 0], [o + 0.5, 0], [o + 0.5, 1], [o, 1]]; for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...q[i]); uv.push(...t[i]); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return new THREE.Mesh(g, printed()); };
/** The diamond high on the south wall of a big east hangar. */
export function gableEmblem(area: number, z: number, ground: Ground) { const [x, up] = FRONTS[area].emblem, y = ground(x, z) + up, r = 1.35, v = z - 0.06, m = print([{ q: [[x, y - r, v], [x - r, y, v], [x, y + r, v], [x + r, y, v]], right: true }]); m.name = 'gable-emblem'; return m; }
/** Notices on the road side of the fence by the parked fuel trucks. `line` gives a point `d` metres along the barriers, `dir` its direction. */
export function notices(line: (d: number) => P2, dir: P2, ground: Ground) {
  const m = print([19.5, 34.5, 49.5].map(d => { const [x, z] = line(d), y = ground(x, z) + 1.5, [i, j] = dir, w = 0.46, h = 0.42, n: P2 = [-j * -0.05, -i * -0.05], X = x + n[0], Z = z - Math.abs(n[1]); return { q: [[X - i * w, y - h, Z - j * w], [X + i * w, y - h, Z + j * w], [X + i * w, y + h, Z + j * w], [X - i * w, y + h, Z - j * w]] as [number, number, number][], right: false }; })); m.name = 'notices'; return m;
}
