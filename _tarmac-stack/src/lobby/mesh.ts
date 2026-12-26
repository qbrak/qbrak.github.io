import { always, atDepth, fine, range } from '../render/gfx/depth.ts';
import * as THREE from 'three';
import type { Aircraft, AircraftSpec } from '../engine/index.ts';
import { AircraftMesh } from '../render/aircraft-mesh.ts';
import { AIR } from '../render/air.ts';
import { BAY, bayCorners } from '../render/bay.ts';
import { DUSK } from '../render/billings.ts';
import { TINT } from '../render/rooms.ts';
import { drawEmblem, drawName } from '../render/sign.ts';
import { Build, type Flap, type Mat } from './build.ts';
import { INNER, OUTER, leafParts, type Leaf } from './leaves.ts';
import { LIGHT, POINTS } from './light.ts';
import { unpack } from './pack.ts';
import { Radar } from './radar.ts';
import type { Screens } from './screens.ts';
import { partOf, placeAt, seenFrom, type Place } from './sight.ts';
import { SHEET, TITLES } from './books.ts';
import { BOARD, BOTTLE, CABINET, CLOCKS, E, KITCHEN, LAMPS, LINE, LOW, N, OFFICE, PARTY, RADAR, RAMP_WINDOWS, S1, STAND, W, room, roomStep } from './room.ts';
import { toy } from './toys.ts';

/** Things on this layer show in the polished floor. */ const SHINE = 4;
/** One line on the job board. */ export interface Job { name: string; state: 'done' | 'next' | 'open' }
/** Those that take long stop now and then, so that other things get a turn. */ type Steps = Generator<void, void>;
type Draw = (g: CanvasRenderingContext2D, n: number, rnd: () => number) => void | Steps;
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
/** Seamless grey detail, multiplied with the colour of the surface: mid grey leaves it as it is. */
function detail(m: Mat) { const { c, rest } = started.get(m) ?? start(m); while (rest && !rest.next().done); started.delete(m); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
/** Pictures drawn before the rooms are made, or half drawn. Each is used once: the rooms let go of theirs. */ const started = new Map<Mat, { c: HTMLCanvasElement; rest: void | Steps }>();
function start(m: Mat) { const [n, , draw] = DETAIL[m]!, [c, g] = canvas(n, n); let s = 77; g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); const p = { c, rest: draw(g, n, () => (s = (s * 16807) % 2147483647) / 2147483647) }; started.set(m, p); return p; }
/** What the rooms are made of, made ahead a little at a time. Whatever is missing when the rooms are made is made then, so this may stop anywhere. */
export function* ahead(): Steps {
  while (roomStep()) yield; for (const [m, p] of room().parts) { cuts(m, p); yield; }
  for (const m of room().parts.keys()) { if (!DETAIL[m] || m === 'board' || m === 'radar' || m === 'art') continue; const p = started.get(m) ?? start(m); yield; while (p.rest && !p.rest.next().done) yield; }
  yield; drawn ??= pictures();
}
const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;
const speckle = (count: number, r0: number, r1: number, a: number): Draw => (g, n, rnd) => { for (let i = 0; i < count; i++) { const x = rnd() * n, y = rnd() * n, r = r0 + rnd() * (r1 - r0), v = rnd() < 0.5 ? 40 : 215; g.fillStyle = grey(v, a * (0.4 + rnd() * 0.6)); for (const dx of [0, -n, n]) for (const dy of [0, -n, n]) { if (x + dx < -r || x + dx > n + r || y + dy < -r || y + dy > n + r) continue; g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } } };
/** Seamless noise from 0 to 1, `k` lumps across. */
function lumps(n: number, k: number, rnd: () => number) { const v = Array.from({ length: k * k }, rnd), o = new Float32Array(n * n), f = (t: number) => t * t * (3 - 2 * t); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = x / n * k, b = y / n * k, i = Math.floor(a), j = Math.floor(b), s = f(a - i), t = f(b - j), g = (p: number, q: number) => v[(q % k) * k + (p % k)]; o[y * n + x] = (g(i, j) * (1 - s) + g(i + 1, j) * s) * (1 - t) + (g(i, j + 1) * (1 - s) + g(i + 1, j + 1) * s) * t; } return o; }
/** Seamless cells, `k` across: for each dot how far it is from the nearest crack (0 on it), and a number of the cell it is in. */
function* cells(n: number, k: number, rnd: () => number): Generator<void, { off: Float32Array; id: Float32Array }> {
  const c = Array.from({ length: k * k }, () => [rnd(), rnd(), rnd()]), off = new Float32Array(n * n), id = new Float32Array(n * n);
  for (let y = 0; y < n; y++) { if (y % 64 === 63) yield; for (let x = 0; x < n; x++) { const a = x / n * k, b = y / n * k, i = Math.floor(a), j = Math.floor(b); let d1 = 9, d2 = 9, w = 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const e = c[((j + q + k) % k) * k + (i + p + k) % k], dx = i + p + e[0] - a, dy = j + q + e[1] - b, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; w = e[2]; } else if (d < d2) d2 = d; } off[y * n + x] = Math.sqrt(d2) - Math.sqrt(d1); id[y * n + x] = w; } } return { off, id };
}
/** For things that wear: red is the shade, green is how much wear it takes to lose the surface here, blue is dirt and scratches (`marks` draws them, white on black). */
const worn = (size: number, fine: number, coarse: number, lump: number, crackle: number, marks: Draw): Draw => function* (g, n, rnd) {
  const q = yield* cells(size, coarse, rnd), f = yield* cells(size, fine, rnd); yield; const l = lumps(size, lump, rnd); yield; const m = lumps(size, lump * 3, rnd); yield; const grain = lumps(size, crackle ? size / 4 : size / 2, rnd), [c, k] = canvas(size, size), d = k.createImageData(size, size), clamp = (v: number) => Math.max(0, Math.min(255, v * 255)); yield;
  for (let i = 0; i < size * size; i++) { if (i % (size * 64) === 0) yield; const crack = Math.min(1, q.off[i] * 7), small = Math.min(1, f.off[i] * 4); d.data[i * 4] = clamp((0.5 - 0.1 * crackle * (1 - small) + (0.1 + 0.02 * crackle) * (grain[i] - 0.5)) * (1 - 0.3 * crackle * (1 - crack))); d.data[i * 4 + 1] = clamp(0.06 + 0.62 * l[i] * 0.6 + 0.62 * m[i] * 0.4 + 0.22 * q.id[i] + 0.1 * f.id[i] - 0.13 * (1 - crack) + 0.05 * small); d.data[i * 4 + 2] = clamp(0.35 * m[i] + 0.3 * l[i]); d.data[i * 4 + 3] = 255; }
  k.putImageData(d, 0, 0); yield; g.drawImage(c, 0, 0, n, n); g.globalCompositeOperation = 'lighter'; marks(g, n, rnd); g.globalCompositeOperation = 'source-over';
};
/** Marks of use, kept apart from the shade, which stays in red: green has scuffs from boots, chairs and trolleys, blue broad smudges. Both are laid over the surface larger than the shade is. */
const wear = (g: CanvasRenderingContext2D, n: number, rnd: () => number, count: number, round: number) => {
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#ff0000'; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'lighter'; const [c, k] = canvas(128, 128), d = k.createImageData(128, 128), a = lumps(128, 4, rnd), e = lumps(128, 13, rnd); for (let i = 0; i < 128 * 128; i++) { d.data[i * 4 + 2] = 255 * (0.65 * a[i] + 0.35 * e[i]); d.data[i * 4 + 3] = 255; } k.putImageData(d, 0, 0); g.drawImage(c, 0, 0, n, n); g.lineCap = 'round';
  for (let i = 0; i < count; i++) { const x = rnd() * n, y = rnd() * n, l = 6 + rnd() ** 2 * 60, t = round ? rnd() * 6.3 : (rnd() - 0.5) * 0.7, bend = (rnd() - 0.5) * 16, m = 1 + Math.floor(rnd() * 3); for (let q = 0; q < m; q++) { g.strokeStyle = `rgba(0,255,0,${0.16 + rnd() * 0.5})`; g.lineWidth = 0.7 + rnd() ** 2 * 3.4; const o = q * (2 + rnd() * 4), u = l * (0.5 + rnd() * 0.5); for (const dx of [0, -n, n]) for (const dy of [0, -n, n]) { const X = x + dx - Math.sin(t) * o, Y = y + dy + Math.cos(t) * o; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(t) * u / 2 - Math.sin(t) * bend, Y + Math.sin(t) * u / 2 + Math.cos(t) * bend, X + Math.cos(t) * u, Y + Math.sin(t) * u); g.stroke(); } } }
  g.globalCompositeOperation = 'source-over';
};
/** Detail for each surface: picture size, metres it covers, how to draw it. */
const DETAIL: Partial<Record<Mat, [number, number, Draw]>> = {
  wall: [512, 1.1, (g, n, rnd) => { speckle(5200, 0.8, 3.2, 0.1)(g, n, rnd); wear(g, n, rnd, 26, 0); }],
  // Heavy woven cloth.
  cloth: [128, 0.05, (g, n) => { const s = n / 16; for (let i = 0; i < 16; i++) for (let j = 0; j < 16; j++) { const up = (i + j) % 2, q = up ? g.createLinearGradient(i * s, 0, (i + 1) * s, 0) : g.createLinearGradient(0, j * s, 0, (j + 1) * s); q.addColorStop(0, grey(112)); q.addColorStop(0.5, grey(up ? 144 : 134)); q.addColorStop(1, grey(112)); g.fillStyle = q; g.fillRect(i * s, j * s, s, s); } }], ceiling: [256, 0.8, speckle(5200, 0.7, 2.3, 0.2)], leather: [256, 0.6, speckle(1700, 1, 4, 0.09)], lino: [256, 1.2, speckle(3000, 0.6, 2.6, 0.13)], carpet: [256, 0.7, speckle(9000, 0.6, 1.5, 0.34)],
  // Cheap vinyl tiles, a foot square, laid with the streaks one way and then the other.
  vinyl: [512, 1.22, (g, n, rnd) => { const s = n / 4; for (let i = 0; i < 16; i++) { const x = (i % 4) * s, y = Math.floor(i / 4) * s, turn = (i + Math.floor(i / 4)) % 2; g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip(); g.fillStyle = grey(119 + rnd() * 16); g.fillRect(x, y, s, s); for (let k = 0; k < 90; k++) { const a = x + rnd() * s, b = y + rnd() * s, l = 5 + rnd() * 16, w = 0.8 + rnd() * 2.2; g.fillStyle = grey(rnd() < 0.55 ? 62 : 196, 0.08 + rnd() * 0.2); g.beginPath(); g.ellipse(a, b, turn ? w : l, turn ? l : w, (rnd() - 0.5) * 0.5, 0, 7); g.fill(); } g.restore(); } g.fillStyle = grey(52, 0.75); for (let i = 0; i < 4; i++) { g.fillRect(i * s - 0.75, 0, 1.5, n); g.fillRect(0, i * s - 0.75, n, 1.5); } wear(g, n, rnd, 40, 1); }],
  // Cloth with holes, for chairs. Far off the holes blend into a thin grey, so nothing shimmers.
  mesh: [128, 0.028, (g, n) => { g.clearRect(0, 0, n, n); g.fillStyle = grey(128); g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.roundRect(i * 32 + (j % 2 ? 16 : 0) + 5, j * 32 + 7, 22, 18, 8); g.fill(); if (j % 2 && i === 3) { g.beginPath(); g.roundRect(-16 + 5, j * 32 + 7, 22, 18, 8); g.fill(); } } g.globalCompositeOperation = 'source-over'; }],
  // Old leather, cracked all over and coming off in flakes. And thick paint on a sill, with scratches, a scrape in an arc, and specks.
  hide: [512, 0.5, worn(512, 78, 30, 5, 1, () => {})],
  paint: [1024, 1.35, worn(512, 100, 40, 9, 0, (g, n, rnd) => { g.lineCap = 'round'; for (let i = 0; i < 90; i++) { const x = rnd() * n, y = rnd() * n, a = rnd() * 6.3, l = 8 + rnd() ** 3 * 120, k = (rnd() - 0.5) * 30; g.strokeStyle = `rgba(0,0,255,${0.2 + rnd() * 0.5})`; g.lineWidth = 0.7 + rnd() * 0.9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l / 2 - Math.sin(a) * k, y + Math.sin(a) * l / 2 + Math.cos(a) * k, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } for (let i = 0; i < 190; i++) { g.fillStyle = `rgba(0,0,255,${0.4 + rnd() * 0.6})`; g.beginPath(); g.ellipse(rnd() * n, rnd() * n, 0.6 + rnd() ** 4 * 3.4, 0.6 + rnd() * 1.1, rnd() * 3, 0, 7); g.fill(); } for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(0,0,255,${0.25 + rnd() * 0.5})`; g.lineWidth = 0.7 + rnd() * 1.1; const a = 3.5 + rnd() * 1.6; g.beginPath(); g.ellipse(n * 0.42, n * 0.3, 74 + rnd() * 5, 66 + rnd() * 5, 0.2, a, a + 0.2 + rnd() * 0.7); g.stroke(); } })],
  // Bare steel: rolled one way, rubbed and smudged.
  metal: [512, 1, (g, n, rnd) => { for (let i = 0; i < 1500; i++) { const x = rnd() * n, y = rnd() * n, l = 20 + rnd() * 220, v = rnd() < 0.5 ? 70 : 195; g.fillStyle = grey(v, 0.03 + rnd() * 0.07); for (const d of [0, -n]) g.fillRect(x, y + d, 0.6 + rnd() * 1.2, l); } for (let i = 0; i < 26; i++) { const x = rnd() * n, y = rnd() * n, r = 16 + rnd() * 60, v = rnd() < 0.6 ? 60 : 190; for (const dx of [0, -n, n]) for (const dy of [0, -n, n]) { const q = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); q.addColorStop(0, grey(v, 0.13)); q.addColorStop(1, grey(v, 0)); g.fillStyle = q; g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r); } } for (let i = 0; i < 34; i++) { const x = rnd() * n, y = rnd() * n, a = rnd() * 3.1, l = 6 + rnd() * 46; g.strokeStyle = grey(rnd() < 0.7 ? 225 : 40, 0.25 + rnd() * 0.3); g.lineWidth = 0.6 + rnd() * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }],
  runner: [128, 0.24, (g, n, rnd) => { for (let x = 0; x < n; x += 8) { g.fillStyle = grey(70, 0.75); g.fillRect(x, 0, 3, n); g.fillStyle = grey(190, 0.35); g.fillRect(x + 4, 0, 2, n); } speckle(900, 0.5, 1.2, 0.25)(g, n, rnd); }],
  tile: [512, 1.8, (g, n, rnd) => { const s = n / 3; for (let i = 0; i < 9; i++) { g.fillStyle = grey(116 + rnd() * 24); g.fillRect((i % 3) * s, Math.floor(i / 3) * s, s, s); } speckle(700, 3, 16, 0.045)(g, n, rnd); g.fillStyle = grey(66, 0.8); for (let i = 0; i < 3; i++) { g.fillRect(i * s - 1, 0, 2, n); g.fillRect(0, i * s - 1, n, 2); } }],
  wood: [256, 0.9, (g, n, rnd) => { for (let i = 0; i < 190; i++) { const y = rnd() * n, a = rnd() * 0.22, v = rnd() < 0.6 ? 50 : 205; g.strokeStyle = grey(v, a); g.lineWidth = 0.6 + rnd() * 2.4; const k = 1 + rnd() * 4, p = rnd() * 6; for (const dy of [0, -n, n]) { g.beginPath(); for (let x = 0; x <= n; x += 8) g.lineTo(x, y + dy + Math.sin(x / n * 6.2832 + p) * k); g.stroke(); } } }],
  stone: [512, 1.25, (g, n, rnd) => { g.fillStyle = grey(56); g.fillRect(0, 0, n, n); const rows = [0, 0.17, 0.36, 0.52, 0.7, 0.86, 1]; for (let r = 0; r < 6; r++) { let x = rnd() * 0.2; const end = x + 1; while (x < end - 0.02) { let w = 0.16 + rnd() * 0.24; if (end - x - w < 0.12) w = end - x; const y0 = rows[r] * n + 3, h = (rows[r + 1] - rows[r]) * n - 6, v = 96 + rnd() * 84; for (const d of [0, -n]) { g.fillStyle = grey(v); g.beginPath(); g.roundRect(x * n + 3 + d, y0, w * n - 6, h, 8); g.fill(); g.fillStyle = grey(235, 0.12); g.fillRect(x * n + 8 + d, y0 + 2, w * n - 16, 4); } x += w; } } speckle(4200, 0.8, 4, 0.13)(g, n, rnd); }],
};

/** Pictures, signs and screens, all drawn here. Cells as in room.ts: left, bottom, right, top, with v up. */
function pictures() {
  const [c, g] = canvas(1024, 1024), at = (x: number, y: number, w: number, h: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(); g.restore(); }, hills = (w: number, y: number, k: number, col: string, p: number) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, 999); for (let x = 0; x <= w; x += 4) g.lineTo(x, y - k * (0.55 * Math.abs(Math.sin(x * 0.013 + p)) + 0.3 * Math.abs(Math.sin(x * 0.031 + p * 2)) + 0.1 * Math.sin(x * 0.11))); g.lineTo(w, 999); g.fill(); };
  const jet = (x: number, y: number, s: number, col: string) => { g.save(); g.translate(x, y); g.scale(s, s); g.rotate(-0.16); g.fillStyle = col; g.beginPath(); g.moveTo(-50, 0); g.quadraticCurveTo(-42, -7, -22, -7); g.lineTo(32, -6); g.lineTo(44, -24); g.lineTo(53, -24); g.lineTo(48, -4); g.quadraticCurveTo(44, 3, 20, 5); g.lineTo(-32, 5); g.quadraticCurveTo(-46, 5, -50, 0); g.fill(); g.beginPath(); g.moveTo(-6, 2); g.lineTo(24, 20); g.lineTo(32, 20); g.lineTo(16, 1); g.fill(); g.fillRect(16, -12, 18, 6); g.restore(); };
  at(0, 0, 512, 256, () => { const y = g.createLinearGradient(0, 0, 0, 200); y.addColorStop(0, '#54709a'); y.addColorStop(0.6, '#e4a878'); y.addColorStop(1, '#f1cf9b'); g.fillStyle = y; g.fillRect(0, 0, 512, 256); hills(512, 150, 74, '#8d93ae', 1); hills(512, 168, 42, '#6a6f86', 2.3); hills(512, 188, 20, '#8b6a45', 0.4); g.fillStyle = '#a98149'; g.fillRect(0, 196, 512, 60); g.fillStyle = '#c59d5b'; for (let i = 0; i < 60; i++) g.fillRect((i * 97) % 512, 200 + (i * 31) % 52, 26, 1.5); });
  at(512, 0, 256, 256, () => { const y = g.createLinearGradient(0, 0, 0, 256); y.addColorStop(0, '#2c4f7c'); y.addColorStop(1, '#b9cbd6'); g.fillStyle = y; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse((i * 71) % 256, 150 + (i * 37) % 90, 40, 7, 0, 0, 7); g.fill(); } jet(128, 112, 1.75, '#f3f0e6'); });
  at(768, 0, 256, 256, () => { g.fillStyle = '#efe7d2'; g.fillRect(0, 0, 256, 256); drawEmblem(g, 128, 128, 112); });
  at(0, 256, 256, 256, () => { g.fillStyle = '#17392d'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#d9c68f'; g.lineWidth = 3; g.strokeRect(9, 9, 238, 238); drawEmblem(g, 128, 62, 40); drawName(g, 36, 158, 184, '#efe6c8'); g.fillStyle = '#efe6c8'; g.textAlign = 'center'; g.font = 'italic 22px Georgia, serif'; g.fillText('Welcome', 128, 122); g.font = '17px Georgia, serif'; g.fillText('Coffee is on. So is the fire.', 128, 200); g.font = '14px Georgia, serif'; g.fillText('Ramp through the glass doors', 128, 226); });
  at(256, 256, 256, 64, () => { g.fillStyle = '#121413'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#ff4a34'; g.font = 'bold 50px sans-serif'; g.textAlign = 'center'; g.fillText('EXIT', 128, 50); });
  at(256, 320, 256, 64, () => { g.fillStyle = '#17392d'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#efe6c8'; g.font = 'bold 46px Georgia, serif'; g.textAlign = 'center'; g.fillText('STAFF', 128, 49); });
  at(256, 384, 256, 128, () => { g.fillStyle = '#0d1a26'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#17324a'; g.fillRect(0, 0, 256, 18); for (let i = 0; i < 7; i++) { g.fillStyle = i === 2 ? '#e8b23a' : '#5f8fb4'; g.fillRect(10, 28 + i * 14, 40 + (i * 53) % 60, 6); g.fillStyle = '#35566f'; g.fillRect(130, 28 + i * 14, 50 + (i * 29) % 60, 6); } });
  // An old-style chart of the field, not to scale.
  at(512, 256, 256, 256, () => { g.fillStyle = '#e9e2c9'; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(120,96,60,.4)'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); for (let x = 0; x <= 256; x += 8) g.lineTo(x, 176 + i * 9 + Math.sin(x * 0.03 + i * 0.3) * 9); g.stroke(); } g.strokeStyle = '#4a5560'; g.lineWidth = 9; g.lineCap = 'butt'; for (const [x0, y0, x1, y1] of [[22, 92, 232, 64], [70, 40, 176, 128]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } g.strokeStyle = '#8b98a2'; g.lineWidth = 3; g.beginPath(); g.moveTo(26, 112); g.lineTo(236, 84); g.stroke(); g.fillStyle = '#2c6a50'; g.fillRect(150, 114, 30, 12); g.fillStyle = '#8a4b3a'; g.fillRect(64, 122, 34, 10); g.fillStyle = '#3a3a34'; g.font = 'bold 15px Georgia, serif'; g.fillText('BILLINGS', 14, 26); g.font = '11px Georgia, serif'; g.fillText('The Rims', 100, 206); g.strokeStyle = '#a8432f'; g.lineWidth = 2; g.beginPath(); g.arc(165, 120, 22, 0, 7); g.stroke(); });
  at(768, 256, 128, 256, () => { g.fillStyle = '#f3efe4'; g.fillRect(0, 0, 128, 256); g.fillStyle = '#6d8fae'; g.fillRect(0, 0, 128, 110); jet(64, 60, 0.85, '#f7f4ea'); g.fillStyle = '#26302c'; g.font = 'bold 14px sans-serif'; g.fillText(new Date().toLocaleString('en-US', { month: 'long' }), 8, 130); const now = new Date(), first = new Date(now.getFullYear(), now.getMonth(), 1).getDay(), days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(); g.font = '9px sans-serif'; for (let d = 1; d <= days; d++) { const k = first + d - 1, x = 8 + (k % 7) * 16.5, y = 150 + Math.floor(k / 7) * 17; g.fillStyle = '#26302c'; g.fillText(String(d), x, y); if (d < now.getDate()) { g.strokeStyle = '#b3302a'; g.beginPath(); g.moveTo(x - 1, y + 1); g.lineTo(x + 10, y - 8); g.stroke(); } } });
  at(896, 256, 128, 128, () => { g.fillStyle = '#1a1c1b'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#f4f2ea'; g.beginPath(); g.arc(64, 64, 57, 0, 7); g.fill(); g.strokeStyle = '#1a1c1b'; g.lineCap = 'round'; const hand = (a: number, l0: number, l1: number, w: number) => { g.lineWidth = w; g.beginPath(); g.moveTo(64 + Math.sin(a) * l0, 64 - Math.cos(a) * l0); g.lineTo(64 + Math.sin(a) * l1, 64 - Math.cos(a) * l1); g.stroke(); }; for (let i = 0; i < 12; i++) hand(i * Math.PI / 6, 47, 52, i % 3 ? 2 : 5); });
  at(768, 912, 192, 48, () => { g.fillStyle = '#ebe6d6'; g.fillRect(0, 0, 192, 48); g.strokeStyle = '#8d877a'; g.lineWidth = 1.5; g.strokeRect(3.5, 3.5, 185, 41); g.strokeStyle = g.fillStyle = '#22211f'; g.lineWidth = 3; g.beginPath(); g.moveTo(26, 24); g.lineTo(66, 24); g.stroke(); g.beginPath(); g.moveTo(15, 24); g.lineTo(31, 15.5); g.lineTo(31, 32.5); g.fill(); g.font = '600 25px "Helvetica Neue", Arial, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; for (const [i, c] of [...'HOLE'].entries()) g.fillText(c, 80 + i * 24, 25.5); });
  // A made-up beer, named after the clamp that holds an aircraft's rudder still in the wind.
  at(576, 912, 192, 112, () => { g.fillStyle = '#e9dfc2'; g.fillRect(0, 0, 192, 112); g.fillStyle = '#7a2418'; g.fillRect(0, 0, 192, 9); g.fillRect(0, 103, 192, 9); g.fillStyle = '#c8962e'; g.fillRect(0, 11, 192, 2); g.fillRect(0, 99, 192, 2); g.save(); g.translate(96, 31); g.strokeStyle = '#7a2418'; g.lineWidth = 2.4; for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(e * 13, -8 + i * 7); g.lineTo(e * (50 - i * 9), -8 + i * 7); g.stroke(); } g.fillStyle = '#7a2418'; g.fillRect(-3, -13, 6, 26); g.beginPath(); g.arc(0, 0, 6.5, 0, 7); g.fill(); g.restore(); g.fillStyle = '#231a14'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 27px Georgia, serif'; g.fillText('GUST LOCK', 96, 62, 166); g.font = 'italic 16px Georgia, serif'; g.fillStyle = '#7a2418'; g.fillText('ramp lager', 96, 84); });
  // For the carpets: only the emblem, the rest is clear.
  at(0, 512, 256, 256, () => drawEmblem(g, 128, 128, 122));
  // The big chart on the wall: made-up country round Billings, not for finding your way.
  at(256, 512, 512, 288, () => {
    g.fillStyle = '#d9d3a6'; g.fillRect(0, 0, 512, 288); let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 190; i++) { const x = rnd() * 512, y = rnd() * 288, high = x < 190 && y > 90 ? 1 : 0; g.fillStyle = high ? ['rgba(176,132,82,.12)', 'rgba(150,112,72,.10)'][i % 2] : ['rgba(150,176,110,.2)', 'rgba(222,205,150,.25)'][i % 2]; g.beginPath(); g.ellipse(x, y, 14 + rnd() * 46, 8 + rnd() * 22, rnd() * 3, 0, 7); g.fill(); }
    g.lineWidth = 0.7; g.strokeStyle = 'rgba(120,80,40,.35)'; for (let k = 0; k < 9; k++) { g.beginPath(); for (let a = 0; a <= 6.4; a += 0.2) { const q = 18 + k * 9 + 7 * Math.sin(a * 3 + k * 0.4); g.lineTo(96 + Math.cos(a) * q * 1.3, 196 + Math.sin(a) * q * 0.75); } g.stroke(); }
    g.strokeStyle = '#5b8fb4'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(0, 236); g.bezierCurveTo(120, 214, 170, 168, 268, 162); g.bezierCurveTo(350, 156, 410, 92, 512, 58); g.stroke(); g.lineWidth = 1.2; g.beginPath(); g.moveTo(300, 288); g.bezierCurveTo(330, 230, 350, 180, 366, 132); g.stroke(); g.strokeStyle = '#8f8a80'; g.lineWidth = 1.3; for (const [a, b0, c0, d] of [[0, 214, 512, 88], [268, 0, 282, 288], [282, 158, 512, 214]]) { g.beginPath(); g.moveTo(a, b0); g.lineTo(c0, d); g.stroke(); }
    g.strokeStyle = 'rgba(52,84,150,.75)'; for (const [x, y, q] of [[276, 146, 26], [276, 146, 52], [430, 210, 18], [120, 70, 18], [420, 60, 15]]) { g.lineWidth = q > 20 ? 1.8 : 1.1; g.beginPath(); g.arc(x, y, q, 0, 7); g.stroke(); } g.strokeStyle = 'rgba(52,84,150,.5)'; g.lineWidth = 1; for (const [x, y] of [[0, 20], [512, 0], [512, 250], [200, 288], [40, 288]]) { g.beginPath(); g.moveTo(276, 146); g.lineTo(x, y); g.stroke(); }
    g.strokeStyle = 'rgba(70,70,60,.28)'; g.lineWidth = 0.8; for (let x = 32; x < 512; x += 80) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 288); g.stroke(); } for (let y = 40; y < 288; y += 80) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); } g.fillStyle = '#e0c94f'; g.beginPath(); g.ellipse(284, 158, 15, 8, 0.3, 0, 7); g.fill(); g.strokeStyle = '#7a3560'; g.lineWidth = 3; g.beginPath(); g.moveTo(266, 146); g.lineTo(288, 143); g.moveTo(270, 140); g.lineTo(282, 150); g.stroke(); g.fillStyle = '#2f3540'; g.font = 'bold 15px sans-serif'; g.fillText('BILLINGS', 300, 142); g.font = '11px sans-serif'; g.fillText('The Rims', 214, 130); g.fillText('Yellowstone River', 60, 246); });
  // Behind the glass of the machines.
  at(768, 512, 128, 256, () => { g.fillStyle = '#d6d6cf'; g.fillRect(0, 0, 128, 256); g.fillStyle = '#15171a'; g.fillRect(6, 10, 84, 176); const k = ['#c8372d', '#e0a92c', '#2f6fae', '#e8e2d2', '#3f8a4a', '#d9702a', '#7a3f8a']; for (let r = 0; r < 6; r++) { g.fillStyle = '#5b5f63'; g.fillRect(8, 36 + r * 28, 80, 2); for (let i = 0; i < 6; i++) { g.fillStyle = k[(r * 5 + i * 3) % 7]; g.fillRect(10 + i * 13, 17 + r * 28, 10, 18); } } g.fillStyle = '#2a2d30'; g.fillRect(98, 40, 22, 60); g.fillStyle = '#7fd0a0'; g.fillRect(101, 45, 16, 9); g.fillStyle = '#a9aaa4'; for (let i = 0; i < 12; i++) g.fillRect(101 + (i % 3) * 6, 60 + Math.floor(i / 3) * 8, 4, 5); g.fillStyle = '#4a4d50'; g.fillRect(14, 204, 70, 26); });
  at(896, 512, 128, 256, () => { g.fillStyle = '#c9d6da'; g.fillRect(0, 0, 128, 256); for (let r = 0; r < 5; r++) { for (let i = 0; i < 8; i++) { g.fillStyle = ['#c8372d', '#3f8a4a', '#e8f0f2', '#2f6fae', '#e0a92c'][(r * 2 + (i >> 1)) % 5]; g.beginPath(); g.roundRect(5 + i * 15, 17 + r * 50, 11, 29, [5, 5, 1, 1]); g.fill(); g.fillRect(8 + i * 15, 11 + r * 50, 5, 8); g.fillStyle = '#2b3033'; g.fillRect(8 + i * 15, 8 + r * 50, 5, 3); g.fillStyle = 'rgba(255,255,255,.45)'; g.fillRect(5 + i * 15, 27 + r * 50, 11, 9); } g.fillStyle = '#6a7276'; g.fillRect(0, 46 + r * 50, 128, 4); } });
  const sign = (x: number, y: number, w: number, h: number, t: string, back: string, ink: string, font: string) => at(x, y, w, h, () => { g.fillStyle = back; g.fillRect(0, 0, w, h); g.strokeStyle = ink; g.lineWidth = 2; g.strokeRect(3, 3, w - 6, h - 6); g.fillStyle = ink; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, w / 2, h / 2 + 2); });
  sign(0, 768, 256, 48, 'Coffee and ice', '#1d4a38', '#f1ead2', 'bold 29px sans-serif'); sign(0, 816, 256, 48, 'Maintenance hangar', '#1d4a38', '#f1ead2', 'bold 23px sans-serif'); sign(0, 864, 128, 64, 'ATIS', '#eceae2', '#22282c', 'bold 36px sans-serif');
  // Silver wings with the emblem.
  at(256, 800, 320, 96, () => { for (const e of [-1, 1]) { g.save(); g.translate(160, 40); g.scale(e, 1); for (let i = 0; i < 4; i++) { g.fillStyle = ['#d5d9dc', '#b6bcc1', '#d5d9dc', '#b6bcc1'][i]; g.beginPath(); g.moveTo(20, -20 + i * 11); g.lineTo(146 - i * 26, -26 + i * 12); g.lineTo(132 - i * 26, -14 + i * 12); g.lineTo(20, -8 + i * 11); g.fill(); } g.restore(); } g.fillStyle = '#e3e5e5'; g.fillRect(8, 74, 304, 20); g.fillStyle = '#1d3a2e'; g.font = 'bold 16px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText("JACOB'S JET CENTER", 160, 85); drawEmblem(g, 160, 38, 37); });
  at(256, 912, 192, 108, () => {
    g.fillStyle = '#eef3f4'; g.fillRect(0, 0, 192, 108); g.fillStyle = '#17392d'; g.fillRect(0, 0, 192, 20); g.fillStyle = '#ffffff'; g.font = 'bold 12px sans-serif'; g.textAlign = 'left'; g.fillText('Lesson 3: the turn limit', 8, 14); g.fillStyle = '#c9d3d6'; g.fillRect(8, 27, 112, 70);
    g.save(); g.translate(76, 62); g.fillStyle = '#ffffff'; g.fillRect(-26, -4, 56, 8); g.fillRect(-6, -30, 12, 60); g.fillRect(22, -12, 7, 24); g.restore(); g.strokeStyle = '#d0402c'; g.lineWidth = 2; g.beginPath(); g.moveTo(50, 62); g.lineTo(32, 48); g.stroke(); g.fillStyle = '#e0a020'; g.fillRect(20, 38, 16, 11); g.beginPath(); g.setLineDash([3, 3]); g.arc(50, 62, 24, 2.4, 3.9); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#6a7a80'; for (const [i, w] of [54, 46, 52, 38].entries()) g.fillRect(128, 32 + i * 10, w, 4); g.fillStyle = '#2c7a4c'; g.fillRect(136, 82, 46, 15); g.fillStyle = '#ffffff'; g.font = 'bold 10px sans-serif'; g.textAlign = 'center'; g.fillText('Next', 159, 93);
  });
  at(576, 800, 192, 112, () => { g.fillStyle = '#ece9dd'; g.fillRect(0, 0, 192, 112); g.strokeStyle = '#7d8a94'; g.lineWidth = 1; for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo((i * 47) % 192, 0); g.lineTo((i * 83 + 30) % 192, 112); g.stroke(); } g.strokeStyle = '#4a6ea0'; g.beginPath(); g.arc(90, 58, 26, 0, 7); g.stroke(); });
  // Television: the weather, sunny as ever.
  at(768, 768, 256, 144, () => { const y = g.createLinearGradient(0, 0, 0, 144); y.addColorStop(0, '#2f7fc4'); y.addColorStop(1, '#a9d4ec'); g.fillStyle = y; g.fillRect(0, 0, 256, 144); hills(256, 118, 34, '#4f7a5a', 1.4); g.fillStyle = '#ffd54a'; g.beginPath(); g.arc(200, 42, 20, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.font = 'bold 40px sans-serif'; g.fillText('72\u00b0', 18, 56); g.font = '17px sans-serif'; g.fillText('Clear over the Rims', 18, 82); g.fillStyle = '#16304a'; g.fillRect(0, 122, 256, 22); g.fillStyle = '#e8eef2'; g.font = '13px sans-serif'; g.fillText('Wind 270 at 9', 14, 137); });
  return c;
}
function art() { const t = new THREE.CanvasTexture(drawn ?? pictures()); drawn = null; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** The pictures for `art`, if they were drawn ahead. */ let drawn: HTMLCanvasElement | null = null;
/** The covers of the two books under the bar: flames for one, a bird that sings for the other. All drawn here. */
function covers() {
  const { W, H, S, w } = SHEET, K = 1.5, [c, g] = canvas(w * K, H * K), INK = ['#ffe9b8', '#f4edd6'], part = (x: number, wide: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x, 0, wide, H); g.clip(); g.translate(x, 0); f(); g.restore(); }; g.scale(K, K); g.textAlign = 'center'; g.textBaseline = 'middle';
  const flames = (wide: number, base: number, high: number, n: number, col: string, p: number) => { const q = wide / n; g.fillStyle = col; g.beginPath(); g.moveTo(-q, H); g.lineTo(-q, base); for (let i = -1; i <= n; i++) { const x = i * q, k = high * (0.55 + 0.45 * Math.sin(i * 2.4 + p)), tip = x + q * (0.5 + 0.3 * Math.sin(i * 1.7 + p)); g.bezierCurveTo(x + q * 0.05, base - k * 0.5, tip + q * 0.22, base - k * 0.55, tip, base - k); g.bezierCurveTo(tip + q * 0.05, base - k * 0.5, x + q * 1.05, base - k * 0.45, x + q, base); } g.lineTo(wide + q, H); g.fill(); };
  const words = (n: number, lines: string[], y: number, size: number) => { g.fillStyle = INK[n]; g.font = `bold ${size}px Georgia, serif`; lines.forEach((t, i) => g.fillText(t, W / 2, y + i * size * 1.04, W - 24)); g.font = '600 21px Georgia, serif'; g.fillText('SUZANNE COLLINS', W / 2, H - 24, W - 32); };
  const spine = (n: number) => { g.save(); g.translate(S / 2, H / 2); g.rotate(Math.PI / 2); g.fillStyle = INK[n]; g.font = 'bold 36px Georgia, serif'; g.fillText(TITLES[n], -32, 1, H - 120); g.font = '600 17px Georgia, serif'; g.fillText('Collins', H / 2 - 44, 1); g.restore(); };
  const night = (wide: number, n: number) => { const y = g.createLinearGradient(0, 0, 0, H); y.addColorStop(0, '#17100f'); y.addColorStop(1, '#4a160c'); g.fillStyle = y; g.fillRect(0, 0, wide, H); flames(wide, 330, 190, n, '#a82c10', 0.4); flames(wide, 345, 150, n + 1, '#e2641a', 2.1); flames(wide, 362, 112, n + 1, '#f7ab32', 4); g.fillStyle = 'rgba(40,10,4,.78)'; g.fillRect(0, H - 46, wide, 46); };
  part(0, W, () => { night(W, 5); g.fillStyle = '#ffb648'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc((i * 97 + (i * i) % 41) % W, 126 + (i * i * 31 + i * 17) % 88, 0.8 + (i % 3) * 0.6, 0, 7); g.fill(); } words(0, ['Catching', 'Fire'], 46, 56); });
  const wood = (wide: number) => { const y = g.createLinearGradient(0, 0, 0, H); y.addColorStop(0, '#173a2b'); y.addColorStop(1, '#3f7a55'); g.fillStyle = y; g.fillRect(0, 0, wide, H); g.fillStyle = 'rgba(16,42,31,.8)'; g.fillRect(0, H - 46, wide, 46); };
  part(W, W, () => {
    wood(W); g.fillStyle = 'rgba(12,36,26,.5)'; for (let i = 0; i < 9; i++) { const x = i * 33 - 6, k = 70 + (i * 53) % 60; g.beginPath(); g.moveTo(x - 24, H - 46); g.lineTo(x, H - 46 - k); g.lineTo(x + 24, H - 46); g.fill(); }
    // A branch with leaves, and the bird on it with its beak open.
    g.strokeStyle = '#1a130d'; g.lineCap = 'round'; g.lineWidth = 8; g.beginPath(); g.moveTo(-6, 292); g.quadraticCurveTo(120, 262, 262, 276); g.stroke(); g.fillStyle = '#9cc26a'; for (const [x, y, a] of [[34, 274, -0.9], [58, 288, 0.8], [204, 262, -0.6], [228, 284, 0.7], [180, 280, 1.1]]) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(12, 0, 15, 6, 0, 0, 7); g.fill(); g.restore(); }
    g.strokeStyle = '#1a130d'; g.lineWidth = 3; for (const x of [112, 126]) { g.beginPath(); g.moveTo(x, 236); g.lineTo(x + 3, 268); g.stroke(); }
    g.fillStyle = '#12100f'; g.beginPath(); g.moveTo(164, 146); g.bezierCurveTo(150, 130, 128, 138, 124, 158); g.bezierCurveTo(108, 176, 84, 196, 76, 218); g.lineTo(34, 262); g.lineTo(52, 262); g.lineTo(92, 238); g.bezierCurveTo(122, 252, 156, 236, 162, 204); g.bezierCurveTo(166, 188, 164, 176, 166, 168); g.lineTo(184, 170); g.lineTo(168, 160); g.lineTo(188, 148); g.closePath(); g.fill();
    g.fillStyle = '#f4edd6'; g.beginPath(); g.moveTo(134, 180); g.bezierCurveTo(112, 190, 96, 208, 84, 228); g.bezierCurveTo(112, 226, 134, 210, 134, 180); g.fill(); g.beginPath(); g.arc(150, 153, 3.4, 0, 7); g.fill(); g.strokeStyle = '#f2c84b'; g.lineWidth = 3; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(186, 159, 14 + i * 12, -0.6, 0.6); g.stroke(); }
    words(1, ['Mockingjay'], 66, 44);
  });
  part(2 * W, S, () => { night(S, 2); g.fillStyle = 'rgba(23,16,15,.72)'; g.fillRect(0, 0, S, H); spine(0); }); part(2 * W + S, S, () => { wood(S); spine(1); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Today's jobs, on a screen of the training computer. */
function planner(jobs: Job[]) {
  const w = 768, h = Math.round(w * BOARD.h / BOARD.w), [c, g] = canvas(w, h), step = (h - 84) / Math.max(1, jobs.length); g.fillStyle = '#eef3f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#17392d'; g.fillRect(0, 0, w, 70); g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = 'bold 40px sans-serif'; g.fillText("Today's jobs", 24, 37);
  jobs.forEach((j, i) => { const y = 76 + step * (i + 0.5), size = Math.min(32, step * 0.8), next = j.state === 'next'; if (next) { g.fillStyle = '#ffb81c'; g.fillRect(12, y - step / 2, w - 24, step); } g.fillStyle = j.state === 'done' ? '#7e898c' : '#1b2420'; g.font = `${next ? 'bold ' : ''}${size}px sans-serif`; g.textAlign = 'left'; g.fillText(j.name, 28, y + 1, w - 220); g.textAlign = 'right'; g.fillText(j.state === 'done' ? 'Parked' : next ? 'Next' : 'To do', w - 28, y + 1); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Colours of lamps, daylight and fire at each time of day, linear. */
const MOOD = { day: { lamp: 0.75, sky: [1.5, 1.62, 1.75] }, late: { lamp: 0.95, sky: [1.35, 1.12, 0.84] }, sunset: { lamp: 1.5, sky: [0.42, 0.22, 0.2] }, /** Under thick cloud with the lamps on. */ gloom: { lamp: 1.2, sky: [0.62, 0.68, 0.76] } } as const, /** What the ramp's lamps send in after dark. */ DARK = [0.045, 0.055, 0.075];
/** Rooms with a switch of their own, in the order of `light.on`. */ export type Lamps = 'shack' | 'lockers' | 'lobby' | 'office' | 'kitchen';
export const light = { lamp: { value: 1 }, /** How bright the lamps of each room are, 0 to 1. */ on: { value: [1, 1, 1, 1, 1] }, sky: { value: new THREE.Color() }, fire: { value: 1 }, /** Lamps are far brighter than the picture can show; the floor sees more of that. */ boost: { value: 3.2 }, /** Towards the low sun, and how much of it comes in at the shack's window. */ sun: { value: new THREE.Vector4(0, 1, 0, 0) }, /** Frost on the panes, and snow on the ledge, 0 to 1. */ winter: { value: new THREE.Vector2() }, out: { value: new THREE.Color() } };
/** The lamps as somebody in a room sees them, for the people there. */ export const lampIn: Record<Lamps, { value: number }> = { shack: { value: 1 }, lockers: { value: 1 }, lobby: { value: 1 }, office: { value: 1 }, kitchen: { value: 1 } };
const VERT = `attribute vec3 light;
#ifdef LEAF
uniform mat4 pose;
#endif
varying vec3 vL, vC, vN, vP; varying vec2 vU; void main(){ vL = light * light * 4.; vC = color; vN = normal; vU = uv; vec4 p = modelMatrix * vec4(position, 1.); vP = position;
#ifdef LEAF
vP = (pose * vec4(position, 1.)).xyz; vN = mat3(pose) * normal;
#endif
gl_Position = projectionMatrix * viewMatrix * p; }`;
/**
 * The desk's stone, colours from a photo of the real one: near black, full of fine grains in brown, bronze and grey-green, with a few that catch the light.
 * Grains smaller than a pixel turn into their average, so nothing shimmers. The polish shows the ceiling lamps and the ramp windows, worked out from where they are.
 */
const f3 = (v: number) => v.toFixed(3), OVER = LAMPS.filter(l => l.kind === 0 && Math.abs(l.at[1] - LOW) < 0.5 && l.at[2] > S1 && l.at[0] > -17);
const GRANITE = `
vec4 rnd(vec2 p){ vec4 q = fract(vec4(p.xyxy) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
vec3 flecks(vec2 p, float cell, float some, vec3 v){
  vec2 q = p / cell, i = floor(q), qx = dFdx(q), qy = dFdy(q); float w = max(length(qx), length(qy)); vec4 h = rnd(i + 400.); if (h.x > some) return vec3(0.);
  // How many pixels the fleck is away, along its own direction, so that it stays round on a slanting edge too.
  vec4 k = rnd(i.yx + 91.); vec2 D = q - i - .5 - (h.yz - .5) * .5; float r = mix(.07, .2, k.x * k.x), det = qx.x * qy.y - qx.y * qy.x, area = abs(det), d = length(D), s = length(vec2(D.x * qy.y - D.y * qy.x, D.y * qx.x - D.x * qx.y)) / max(area, 1e-9);
  float cover = (1. - smoothstep(.55, 1., d / (r + .7 * d / max(s, 1e-4)))) * min(1., r * r * 5. / (r * r * 3.14 + area)) * (1. - smoothstep(.5, 1.6, w));
  float flash = pow(.5 + .5 * sin(dot(v, k.yzw - .5) * 46. + h.w * 6.283), 9.); return mix(vec3(.86, .92, 1.), vec3(1., .70, .34), step(.62, h.w)) * cover * (.22 + 2.6 * flash * (1. - smoothstep(.12, .5, w)));
}
vec3 grains(vec2 p, float cell, float some){
  vec2 q = p / cell, i = floor(q), qx = dFdx(q), qy = dFdy(q); float w = max(length(qx), length(qy)); vec4 h = rnd(i + 137.), k = rnd(i.yx + 53.); vec2 D = q - i - .5 - (h.yz - .5) * .55; float c = cos(k.x * 6.283), s = sin(k.x * 6.283); D = mat2(c, s, -s, c) * D * vec2(1., 1. + k.y * 1.1); float r = mix(.16, .44, k.z);
  vec3 tint = h.w < .45 ? vec3(.150, .092, .044) : h.w < .72 ? vec3(.235, .160, .078) : h.w < .93 ? vec3(.105, .112, .078) : vec3(.27, .27, .23); float on = step(h.x, some) * (1. - smoothstep(r - .10 - w, r + .04 + w, length(D)));
  return mix(tint * on, vec3(.148, .108, .060) * some * .27, smoothstep(.5, 1.3, w));
}
vec3 polish(vec3 p, vec3 e, vec3 sky, float lamp){
  vec3 lo = vec3(${f3(E)}, .04, ${f3(S1)}), hi = vec3(${f3(W)}, ${f3(LOW)}, ${f3(N)}), far = (mix(lo, hi, step(0., e)) - p) / (e + vec3(equal(e, vec3(0.))) * 1e-5); float t = min(far.x, min(far.y, far.z)); vec3 h = p + e * t; vec3 c = vec3(.30, .23, .14) * lamp * .55;
  if (t == far.y && e.y > 0.) { float s = max(length(fwidth(h.xz)), .02); c = vec3(.36, .29, .20) * lamp * .6; vec2 l[${OVER.length}] = vec2[${OVER.length}](${OVER.map(l => `vec2(${f3(l.at[0])}, ${f3(l.at[2])})`).join(',')}); for (int i = 0; i < ${OVER.length}; i++) { float d = distance(h.xz, l[i]); c += vec3(1., .80, .52) * lamp * (9. * (1. - smoothstep(.07, .10 + min(s, .3), d)) + .5 * exp(-d * d * 7.)); } }
  if (t == far.z && e.z > 0.) { float s = clamp(length(fwidth(h.xy)), .01, .2), in0 = 0.; vec3 w[${RAMP_WINDOWS.length}] = vec3[${RAMP_WINDOWS.length}](${RAMP_WINDOWS.map(q => `vec3(${q.map(f3).join(', ')})`).join(',')}); for (int i = 0; i < ${RAMP_WINDOWS.length}; i++) { float m = (w[i].x + w[i].y) * .5; in0 += smoothstep(-s, s, h.x - w[i].x) * smoothstep(-s, s, w[i].y - h.x) * (w[i].z > 1.5 ? smoothstep(.02, .02 + s, abs(h.x - m)) : 1.); } in0 *= smoothstep(-s, s, h.y - .75) * smoothstep(-s, s, 2.75 - h.y); c = mix(c, sky * mix(.35, 1.15, smoothstep(1.35, 1.6, h.y)), clamp(in0, 0., 1.)); }
  return c;
}`;
/** Does the sun reach this point through the shack's bay window? The bottle on the sill is in its way, and lets some brown light through. */
const PANES = bayCorners().slice(0, 3).map((p, i) => { const q = bayCorners()[i + 1]; return [...p, ...q]; }), SUNLIT = `uniform vec4 sun;
vec3 sunlit(vec3 p){
  if (sun.w <= 0.) return vec3(0.); vec4 w[3] = vec4[3](${PANES.map(q => `vec4(${q.map(f3).join(', ')})`).join(', ')}); float on = 0.;
  for (int i = 0; i < 3; i++) { vec2 a = w[i].xy, d = w[i].zw - a, r = p.xz - a; float k = d.x * sun.z - d.y * sun.x; if (k < 1e-4) continue; float t = (r.x * d.y - r.y * d.x) / k, s = (r.x * sun.z - r.y * sun.x) / k * length(d), y = p.y + sun.y * t, e = .004 + t * .006, L = length(d); on += step(0., t) * smoothstep(-e, e, s - .05) * smoothstep(-e, e, L - .05 - s) * smoothstep(-e, e, y - ${f3(BAY.lo + 0.05)}) * smoothstep(-e, e, ${f3(BAY.hi - 0.05)} - y); }
  vec2 b = vec2(${f3(BOTTLE.x)}, ${f3(BOTTLE.z)}) - p.xz, h = normalize(sun.xz); float t = dot(b, h), off = abs(b.x * h.y - b.y * h.x), y = p.y - ${f3(BOTTLE.y)} + sun.y / length(sun.xz) * t, wide = mix(${f3(BOTTLE.r)}, .014, smoothstep(.115, .18, y)), in0 = step(0., t) * step(y, ${f3(BOTTLE.h)}) * (1. - smoothstep(wide - .0015 - t * .004, wide + .0015 + t * .004, off));
  vec3 through = vec3(.30, .085, .01) * (1. - step(.03, y) * step(y, .1)) + vec3(1.4, .5, .07) * exp(-pow(off / .004, 2.)) * smoothstep(.03, .0, abs(y - .015));
  return vec3(6.4, 4.6, 2.7) * sun.w * min(on, 1.) * mix(vec3(1.), through, in0);
}`;
/** The glass of the bay window. After dark it shows the lit room behind you, until somebody turns the lights off. In hard frost ferns grow in from the corners, and snow lies on the ledge outside. */
const TUBES = LAMPS.filter(l => l.kind === 1 && l.at[2] > LINE.z0).map(l => l.at), BAY_GLASS = `uniform vec2 winter;
float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n1(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + 1.), f.x), f.y); }
vec4 bayGlass(vec3 p, vec3 r, float f, vec4 g, float lamp, vec3 sky){
  if (p.x > ${f3(BAY.x[3] + 0.02)} || p.z < ${f3(BAY.z - 0.05)}) return g;
  float up = (${f3(LAMPS.find(l => l.kind === 1)!.at[1])} - p.y) / max(r.y, .001); vec2 c = p.xz + r.xz * up; float tube = 0.;
  if (r.y > .02 && r.z < 0.) { ${TUBES.map(l => `{ vec2 q = abs(c - vec2(${f3(l[0])}, ${f3(l[2])})) - vec2(.58, .28); tube = max(tube, 1. - smoothstep(-.06, .10, max(q.x, q.y))); }`).join(' ')} }
  vec3 room = r.z < 0. ? vec3(.23, .26, .25) * (r.y > .32 ? 1.25 : r.y < -.38 ? .7 : 1.) + tube * 1.5 : vec3(.02); vec4 o = vec4(g.rgb + room * lamp * (.035 + .5 * f) / g.a, g.a);
  vec2 a = p.x < ${f3(BAY.x[1])} ? vec2(${f3(BAY.x[0])}, ${f3(BAY.x[1])}) : p.x < ${f3(BAY.x[2])} ? vec2(${f3(BAY.x[1])}, ${f3(BAY.x[2])}) : vec2(${f3(BAY.x[2])}, ${f3(BAY.x[3])}); float s = min(p.x - a.x, a.y - p.x) * (p.x > ${f3(BAY.x[1])} && p.x < ${f3(BAY.x[2])} ? 1. : ${f3(Math.hypot(BAY.x[1] - BAY.x[0], BAY.out) / (BAY.x[1] - BAY.x[0]))}) - .05, y = p.y - ${f3(BAY.lo + 0.05)};
  if (winter.x > 0.) { vec2 q = vec2(p.x + p.z, p.y); float fern = n1(q * 9.) * .5 + n1(q * vec2(31., 24.) + n1(q * 13.) * 3.) * .3 + abs(n1(q.yx * vec2(90., 60.)) - .5) * .4, in0 = min(s * 1.2, 9.) + y * .55 + .02, ice = winter.x * (1. - smoothstep(0., .26 + .20 * winter.x, in0 + fern * .2 - .08)); o = mix(o, vec4((sky * .52 + lamp * .15) * (.62 + .7 * fern), 1.), ice * (.45 + .6 * fern)); }
  if (winter.y > 0.) { float top = winter.y * (.022 + .026 * n1(vec2(p.x * 5., 3.)) + .008 * n1(vec2(p.x * 40., 1.))); o = mix(o, vec4((sky * .5 + lamp * .13) * (.86 + .14 * n1(p.xy * 60.)), 1.), 1. - smoothstep(-.004, .004, y - top)); }
  return o;
}`;
/** How bright the lamps of a room are with the switch off: a little light comes from next door. */ const REST = 0.05;
const FRAG = `uniform sampler2D map, shine; uniform mat4 mirror; uniform vec2 px; uniform float lamps, fire, scale, boost, on[5]; uniform vec3 sky, out0, eye; varying vec3 vL, vC, vN, vP; varying vec2 vU;
#ifdef GRANITE
${GRANITE}
#endif
#ifdef GLASS
${BAY_GLASS}
#endif
#if defined(PAINT) || defined(AMBER)
${SUNLIT}
#endif
/** The switch that works the lamps here. The refrigerator has its own lamp. */
float lit0(vec3 p){ return p.x < -24.21 ? (p.z < ${f3(PARTY)} ? on[1] : on[0]) : p.z < ${f3(S1 - 0.01)} ? (p.x > ${f3(KITCHEN.x1 - 0.685)} && p.z > ${f3(KITCHEN.z0 + 1.88)} && p.x < ${f3(KITCHEN.x1 - 0.08)} && p.y > .15 && p.y < 1.74 ? 1. : on[4]) : p.x < ${f3(OFFICE.side - 0.06)} && p.z > -17.96 ? on[3] : on[2]; }
void main(){
  float here = lit0(vP), lamp = lamps * mix(${f3(REST)}, 1., here); vec3 c = vC, l = vL, n = normalize(vN); float a = 1.; if (!gl_FrontFacing) n = -n;
  vec3 warm = mix(vec3(1.24, 1.32, 1.34), vec3(1.2, .86, .53), smoothstep(${LINE.x1.toFixed(2)}, ${(LINE.x1 + 0.22).toFixed(2)}, vP.x)); vec3 lit = (l.x + .055) * lamp * warm + l.y * sky + l.z * fire * vec3(1.5, .62, .2);
  vec3 v = normalize(eye - vP); float f = pow(1. - max(dot(n, v), 0.), 5.);
  #ifdef DETAIL
    vec4 e = texture2D(map, vU / scale); vec3 d = e.rgb; c *= d.r * 1.992;
    #if defined(HIDE) || defined(PAINT)
      // Here the colour holds shade, wear and dirt. Where wear beats the green of the map the surface has come off; round that its edge stands up.
      float over = vC.y - d.g, soft = clamp(fwidth(d.g) * .7, .012, .3), gone = smoothstep(-soft, soft, over), lift = smoothstep(-.07, 0., over) * (1. - gone), wet = 1. - gone * .85, k = vC.x * d.r * 1.992;
    #endif
    #ifdef HIDE
      c = mix(vec3(.185, .0125, .0095), vec3(.038, .014, .010), clamp(vC.z * .75 + d.b * .7 - .2, 0., .85)) * k * k; c = mix(c, vec3(.33, .075, .045), lift * .55); c = mix(c, mix(vec3(.40, .29, .20), vec3(.17, .11, .075), clamp(d.b * 1.3 - .1, 0., 1.)) * (.75 + .5 * d.r), gone);
    #endif
    #ifdef PAINT
      c = vec3(.39, .352, .268) * mix(1., k, .8); c = mix(c, vec3(.36, .31, .23), clamp(vC.z * (.15 + d.b * .9), 0., .7)); c = mix(c, vec3(.10, .085, .07), smoothstep(.62, .95, d.b) * .85); c = mix(c, vec3(.46, .43, .36), lift * .6); c = mix(c, mix(vec3(.20, .15, .10), vec3(.25, .31, .25), step(.5, fract(d.g * 9.))) , gone * .9); lit += sunlit(vP) * max(dot(n, sun.xyz), 0.) * (.8 + .4 * d.r);
    #endif
    #if defined(WALL) || defined(VINYL)
      // The line crew's rooms are worn. The lobby is kept up, and saves the work.
      if (vP.x < ${(LINE.x1 + 0.1).toFixed(2)}) { vec4 mark = texture2D(map, vU / scale * .43 + .2); float smudge = mark.b, broad = texture2D(map, vU.yx / scale * .13 + .3).b;
        #ifdef WALL
          float low = 1. - smoothstep(.1, 1.25, vP.y); c *= 1. - (smudge - .3) * .17 - low * (.06 + .27 * smoothstep(.35, .8, broad * .6 + smudge * .4)); c = mix(c, vec3(.045, .042, .038), min(1., mark.g * smoothstep(1.15, .35, vP.y + broad * .5) * 1.1) * .8);
        #else
          c *= 1.04 - .34 * smoothstep(.3, .85, broad) - .2 * (smudge - .4); c = mix(c, vec3(.05, .046, .04), mark.g * .6);
        #endif
      }
    #endif
    #ifdef MESH
      c = vC; a = .12 + .88 * e.a; if (a < .2) discard;
    #endif
  #endif
  #ifdef ART
    vec4 t = texture2D(map, vU); if (t.a < .5) discard; c = t.rgb; /* Screens shine by themselves. */ if (SIGN < .5 || SIGN < 1.5 && (vU.x > .75 && vU.y > .109 && vU.y < .25 || vU.x > .25 && vU.x < .5 && vU.y > .5 && vU.y < .625 || vU.x > .25 && vU.x < .4375 && vU.y < .11)) lit += (l.x + .055) * (lamps - lamp) * warm; lit = lit * .9 + .02; if (SIGN > .5 && SIGN < 1.5 && vU.y < .75 && vU.y > .688 && vU.x > .25 && vU.x < .5 && c.r > .3 && c.g < .3) lit = vec3(2.2);
  #endif
  #ifdef GLOW
    gl_FragColor = vec4(c * (vP.y > 2.5 ? mix(.02, boost, here) : boost), 1.);
  #elif defined(AMBER)
    // Beer in brown glass: light from behind comes through the middle, the edges are nearly black, and the window shines on it as a bright stripe.
    vec2 across = normalize(vec2(v.z, -v.x) + 1e-5); float u0 = clamp(dot(normalize(n.xz + 1e-5), across), -1., 1.), m = sqrt(max(0., 1. - u0 * u0)), beer = 1. - smoothstep(${f3(BOTTLE.y + 0.163)}, ${f3(BOTTLE.y + 0.165)}, vP.y); vec3 r0 = reflect(-v, n), back = sky * .8 + lamp * .16 + vec3(2.4, 1.6, .9) * sun.w;
    c = mix(vec3(.004, .001, .0004), mix(vec3(.24, .085, .016), vec3(.17, .040, .004), beer), pow(m, 2.6) * (.55 + .45 * smoothstep(-.5, .4, u0))) * back; vec2 q0 = normalize(r0.xz + 1e-4); float up = smoothstep(.85, .1, abs(r0.y));
    c += (sky + sun.w * vec3(2., 1.6, 1.)) * up * (.45 * smoothstep(.955, .985, dot(q0, vec2(.55, .835))) + .12 * smoothstep(.93, .97, dot(q0, vec2(-.6, .8)))) + lamp * .1 * smoothstep(.8, .95, r0.y) + lit * .02; gl_FragColor = vec4(c, mix(.99, .86, m));
  #elif defined(GLASS)
    gl_FragColor = bayGlass(vP, reflect(-v, n), f, vec4(c * (.05 + .25 * f) + out0 * f * .3, .16 + .55 * f), lamp, sky);
    #ifdef LEAF
      // The doors of the porch are tinted like the windows for whoever stands outside.
      if (vP.z > -14.68 && (eye.x < -11.76 || eye.x > -7.8 || eye.z > -12.9) && eye.z > -14.7) { float a0 = 1. - (1. - gl_FragColor.a) * mix(${TINT.night}, ${TINT.day}, smoothstep(.03, .3, sky.g)); gl_FragColor = vec4(gl_FragColor.rgb * gl_FragColor.a * .45 / a0, a0); }
    #endif
  #else
    vec3 o = c * lit;
    #ifdef GLOSS
      float shine0 = GLOSS;
      #if defined(HIDE) || defined(PAINT)
        shine0 *= wet * d.r * 2.;
      #endif
      o += lit * (.025 + .30 * f) * shine0;
    #endif
    #ifdef GRANITE
      vec3 a0 = abs(n); vec2 g = a0.y > .5 ? vP.xz : a0.x > a0.z ? vP.zy : vP.xy; vec3 star = grains(g, .0052, .40) * .42 + grains(g.yx + 3.7, .0030, .50) * .42 + grains(g + 9.1, .0090, .10) * .5 + flecks(g, .026, .22, v) * .75;
      o += star * lit * (1. - f); o = mix(o, polish(vP, reflect(-v, n), sky * .7, lamp), .055 + .66 * f);
    #endif
    #ifdef MIRROR
      // The room again, upside down, softer with distance as real polish is.
      vec4 q = mirror * vec4(vP, 1.); vec2 u = q.xy / q.w + (d.g - .5) * .012; float far = clamp(length(eye - vP) * .16, 0., 1.6);
      vec3 r = vec3(0.); for (int i = -1; i <= 1; i++) r += textureLod(shine, u + vec2(0., float(i) * px.y * 5.), 1.2 + far).rgb; o = o * (1. - .5 * f) + min(r / 3., vec3(5.)) * (.12 + .70 * f);
    #endif
    gl_FragColor = vec4(o, a);
  #endif
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const DIM = new THREE.Color('#1a1510');
/** Before anything of the airport. */ const FIRST = -100;
const GLOSS: Partial<Record<Mat, number>> = { wood: 0.7, leather: 0.8, plain: 0.5, lino: 0.5, vinyl: 1.1, board: 0.5, hide: 0.8, paint: 1.2, metal: 1.6 };

/** The window looks north, so the true sun comes in only on summer evenings and mornings. A low afternoon sun is let in all the same, from the west. */
function sunIn(o: THREE.Vector4) { const s = AIR.sun, low = THREE.MathUtils.smoothstep(AIR.sunAlt, 0, 4), real = s.z > 0.05, e = 1 - THREE.MathUtils.smoothstep(AIR.sunAlt, 24, 34); if (real) o.set(s.x, s.y, s.z, 0); else o.set(0.9, Math.max(0.12, s.y), 0.42, 0); const l = Math.hypot(o.x, o.y, o.z); o.x /= l; o.y /= l; o.z /= l; o.w = low * AIR.through * (real ? 1 : s.x > 0 ? e : 0); }

/** The triangles of a surface sorted by the room they are in, and the lobby in two halves. */ type Cut = Map<string, { at: Place | null; list: number[] }>;
/** Always the same, so worked out once. */ const sorted = new Map<Mat, Cut>();
function cuts(m: Mat, { pos, idx }: { pos: number[]; idx: number[] }) {
  const old = sorted.get(m); if (old) return old; const lo = new THREE.Vector3(), hi = new THREE.Vector3(), v = new THREE.Vector3(), cut: Cut = new Map(); sorted.set(m, cut);
  for (let i = 0; i < idx.length; i += 3) { lo.setScalar(Infinity); hi.setScalar(-Infinity); for (let j = 0; j < 3; j++) { const e = idx[i + j] * 3; v.set(Math.fround(pos[e]), Math.fround(pos[e + 1]), Math.fround(pos[e + 2])); lo.min(v); hi.max(v); } const at = partOf(lo, hi), k = `${at}${at === 'lobby' && lo.x + hi.x > -17.9 ? ' west' : ''}`; let c = cut.get(k); if (!c) cut.set(k, c = { at, list: [] }); c.list.push(idx[i], idx[i + 1], idx[i + 2]); }
  return cut;
}

/** The inside of the building as meshes: one draw for each kind of surface, with light baked in. Built when somebody walks in, and let go when they leave. */
export class LobbyMesh {
  readonly root = new THREE.Group(); private eye = { value: new THREE.Vector3() }; private mirrorAt = { value: new THREE.Matrix4() }; private px = { value: new THREE.Vector2(1, 1) }; /** The reflection in the polished floor, as a second picture that the room is drawn into. */ get mirror() { this.shine.layers.set(SHINE); return { target: this.target, camera: this.shine }; } private target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); private shine = new THREE.PerspectiveCamera(); private trash: { dispose(): void }[] = [this.target]; private flames: THREE.Mesh; private radar = new Radar(); private pointers: THREE.Mesh[]; private time = 0; private leaves = new Map<string, THREE.Group>(); private ranges: THREE.Mesh[]; /** What nobody can see through. */ private solid: THREE.Mesh[] = []; private floor: THREE.Mesh | null = null; private gates = new Map<string, THREE.Group>(); private windows: THREE.Group | null = null; private outside = false;
  constructor(jobs: Job[], models: AircraftSpec[], panes?: THREE.BufferGeometry, readonly screens?: Screens) {
    const b = room(), l = unpack(LIGHT), count = [...b.parts.values()].reduce((s, p) => s + p.pos.length / 3, 0); if (count !== POINTS) console.warn('The lobby has changed since its light was baked: run tools/lobby/bake.ts'); let from = 0; this.flaps = b.flaps;
    { /* What has a lamp of its own. */ let at = 0; for (const [m, p] of b.parts) { for (const o of b.bright) for (const [k, a, e] of o.runs) if (k === m) for (let i = (at + a) * 3; i < (at + e) * 3; i += 3) l[i] = Math.max(l[i], o.least * 255); at += p.pos.length / 3; } }
    for (const [m, p] of b.parts) {
      const g = new THREE.BufferGeometry(), n = p.pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3)); g.setAttribute('light', new THREE.BufferAttribute(l.slice(from * 3, (from + n) * 3), 3, true)); g.setIndex(p.idx); from += n; this.whole.set(m, g);
      const q = new THREE.Mesh(g, this.material(m, m === 'board' ? planner(jobs) : m === 'radar' ? this.radar.texture : m === 'art' ? art() : m === 'cover' ? covers() : null)); q.name = m; q.renderOrder = 9; if (!q.material.transparent) this.solid.push(q); this.root.add(q); this.trash.push(g); if (m !== 'tile' && m !== 'carpet' && m !== 'runner' && m !== 'glass' && m !== 'lino' && m !== 'vinyl') q.layers.enable(SHINE); if (m === 'tile') this.floor = q;
    }
    this.split(b);
    this.ranges = [this.depth(FIRST, 0, 0.5), this.depth(FIRST + 2, 0.5, 1), this.depth(8, 0, 0.5, true), this.depth(11, 0, 1, true)]; this.root.add(...this.ranges); const here = (q: Leaf): Leaf => (q.fold ? { ...q, z: q.z + q.fold } : q); for (const q of [...INNER, ...Object.values(OUTER)]) this.leaf(here(q), b, l); for (const q of Object.values(OUTER)) this.gate(here(q)); if (panes) this.windows = this.opening(panes, THREE.FrontSide); this.pointers = this.hands(); this.flames = this.fire(); this.root.add(this.flames); const shelf = this.models(models); if (shelf) this.root.add(shelf); if (screens) { this.root.add(screens.root); for (const q of screens.solid) { q.renderOrder = 9; this.solid.push(q); } this.trash.push(screens); }
  }
  /** What stands in each room, to leave out while that room can't be seen. What is in a doorway is not in here: it always shows. */ private by = new Map<Place, THREE.Object3D[]>();
  private belongs(o: THREE.Object3D, at: Place | null) { if (!at) return; const l = this.by.get(at); if (l) l.push(o); else this.by.set(at, [o]); }
  /** The points of a surface, for what moves in it. */ points(m: Mat) { return this.whole.get(m)!; } private whole = new Map<Mat, THREE.BufferGeometry>(); readonly flaps: Flap[] = [];
  /** A small thing added later, let go with the rooms: `solid` for one that nobody can see through. */
  keep(o: THREE.Mesh, how: 'solid' | 'mix', add = true) { if (how === 'solid') this.solid.push(o); this.trash.push(o.geometry, o.material as THREE.Material); if (add) { this.root.add(o); } }
  /** The meshes sorted by room, the bigger ones cut up on the same points, and the lobby in two halves. What is behind you is then not worked out at all, nor what is behind a wall. */
  private split(b: Build) {
    const v = new THREE.Vector3();
    for (const q of [...this.root.children] as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[]) {
      const g = q.geometry, I = g.index, P = g.getAttribute('position'); if (!I) continue; const m = q.name as Mat, cut = cuts(m, b.parts.get(m)!);
      const places = new Set([...cut.values()].map(c => c.at)); if (I.count < 1500 || q === this.floor || cut.size < 2) { if (places.size === 1) this.belongs(q, [...places][0]); continue; }
      let first = true; for (const { at, list } of cut.values()) { const box = new THREE.Box3(), e = new THREE.BufferGeometry(); for (const i of list) box.expandByPoint(v.fromBufferAttribute(P, i)); for (const [k, a] of Object.entries(g.attributes)) e.setAttribute(k, a); e.setIndex(list); e.boundingBox = box; e.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); this.trash.push(e); if (first) { q.geometry = e; first = false; this.belongs(q, at); continue; } const o = new THREE.Mesh(e, q.material); o.name = q.name; o.renderOrder = q.renderOrder; o.layers.mask = q.layers.mask; if (this.solid.includes(q)) this.solid.push(o); this.belongs(o, at); this.root.add(o); }
    }
  }
  /** A door leaf on its hinge. It moves, so its light is not baked: each side takes that of the walls round it. */
  private leaf(q: Leaf, b: Build, l: Uint8Array) {
    const g = new THREE.Group(), outer = Object.values(OUTER).some(o => o.id === q.id), c = Math.cos(q.yaw), s = Math.sin(q.yaw), mid = [q.x + c * q.w / 2, q.z - s * q.w / 2], side = [1, -1].map(k => {
      const at = [mid[0] + s * k * 0.55, mid[1] + c * k * 0.55]; if (outer && k === -(q.only ?? 0)) return [0, 88, 0]; const sum = [0, 0, 0]; let n = 0, from = 0; for (const p of b.parts.values()) { for (let i = 0; i < p.pos.length / 3; i++) { const x = p.pos[i * 3] - at[0], y = p.pos[i * 3 + 1] - 1.2, z = p.pos[i * 3 + 2] - at[1]; if (Math.abs(y) > 1.1 || ((x - s * k * -0.55) * s + (z - c * k * -0.55) * c) * k < 0.03) continue; const w = 1 / (0.15 + x * x + z * z) ** 2; if (w < 0.08) continue; for (let e = 0; e < 3; e++) sum[e] += l[(from + i) * 3 + e] * w; n += w; } from += p.pos.length / 3; } return n ? sum.map(v => v / n) : [90, 30, 0];
    });
    g.position.set(q.x, 0, q.z); g.rotation.y = q.yaw; g.updateMatrix(); g.name = `leaf ${q.id}`; for (const [m, p] of leafParts(q).parts) {
      const e = new THREE.BufferGeometry(), n = p.pos.length / 3, lit = new Uint8Array(n * 3); for (let i = 0; i < n; i++) { const z = p.nor[i * 3 + 2], [f, h] = side, a = (z + 1) / 2; for (let j = 0; j < 3; j++) lit[i * 3 + j] = f[j] * a + h[j] * (1 - a); }
      e.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); e.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3)); e.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); e.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3)); e.setAttribute('light', new THREE.BufferAttribute(lit, 3, true)); e.setIndex(p.idx); this.trash.push(e);
      const like = this.root.children.find(o => o.name === m) as THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, k = like.material, w = new THREE.ShaderMaterial({ defines: { ...k.defines, LEAF: '' }, vertexColors: true, vertexShader: VERT, fragmentShader: FRAG, transparent: k.transparent, depthWrite: k.depthWrite, side: k.side }); w.uniforms = { ...k.uniforms, pose: { value: g.matrix } }; this.trash.push(w); const o = new THREE.Mesh(e, w); o.name = m; o.renderOrder = 9; if (!w.transparent) this.solid.push(o); if (m !== 'glass') o.layers.enable(SHINE); g.add(o);
    } this.leaves.set(q.id, g); this.root.add(g);
  }
  /**
   * Looking in from outside. `panes` are the windows: where one of them can be seen, the depth is wiped behind it, so the room shows there and nowhere else, and
   * whatever stands in front of it stays in front. An open door is one more pane.
   */
  private opening(g: THREE.BufferGeometry, side: THREE.Side) {
    const o = new THREE.Group(), vertexShader = (z: string) => `void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); ${z} }`, fragmentShader = 'void main(){ gl_FragColor = vec4(0.); }', base = { colorWrite: false, side, stencilWrite: true, stencilRef: 1 };
    const mark = new THREE.ShaderMaterial({ ...base, vertexShader: vertexShader(''), fragmentShader, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }), wipe = new THREE.ShaderMaterial({ ...base, vertexShader: vertexShader(atDepth(0.999999)), fragmentShader, depthFunc: always(), stencilFunc: THREE.EqualStencilFunc });
    for (const [i, m] of [mark, wipe].entries()) { const q = new THREE.Mesh(g, m); q.renderOrder = 8 + i * 0.5; q.frustumCulled = false; o.add(q); this.trash.push(m); } o.visible = false; this.root.add(o); return o;
  }
  private gate(q: Leaf) { const g = new THREE.PlaneGeometry(q.w, q.h - 0.04); g.rotateY(q.yaw); g.translate(q.x + Math.cos(q.yaw) * q.w / 2, q.h / 2 + 0.02, q.z - Math.sin(q.yaw) * q.w / 2); this.trash.push(g); this.gates.set(q.id, this.opening(g, THREE.DoubleSide)); }
  /** All the rooms this far south of their own place, for the way through the back door. */ shift(d: number) { this.root.position.z = -d; }
  /** Doors that stand open, if only a little. */ private ajar = new Set<string>();
  /** Turn a leaf `a` from shut. */ turn(q: Leaf, a: number) { if (a) this.ajar.add(q.id); else this.ajar.delete(q.id); const g = this.leaves.get(q.id)!; g.rotation.y = q.yaw + a; g.updateMatrix(); }
  /** Somebody solid who is in the rooms: drawn when they are. */ put(o: THREE.Object3D) { const g = new THREE.Group(); g.add(o); this.root.add(g); this.people.push(g); o.traverse(q => { if ((q as THREE.Mesh).isMesh) { q.renderOrder = FIRST + 1; this.solid.push(q as THREE.Mesh); } }); }
  /** Show it to somebody inside, or through the windows and the doors in `open` to somebody outside, or not at all. */
  show(from: 'inside' | 'outside' | 'nowhere', open: readonly string[] = []) { this.root.visible = from !== 'nowhere'; this.outside = from === 'outside'; for (const q of this.ranges) q.visible = !this.outside; for (const q of this.solid) q.renderOrder = this.outside ? 9 : FIRST + 1; if (this.windows) this.windows.visible = this.outside; for (const [k, g] of this.gates) g.visible = this.outside && open.includes(k); }
  private material(m: Mat, map: THREE.Texture | null) {
    const d = DETAIL[m], t = map ?? (d ? detail(m) : null), defines: Record<string, string | number> = {}; if (t) this.trash.push(t); if (d) defines.DETAIL = ''; if (map) { defines.ART = ''; defines.SIGN = m === 'art' ? '1.' : m === 'cover' ? '2.' : '0.'; } if (m === 'glow') defines.GLOW = ''; if (m === 'granite') defines.GRANITE = ''; if (m === 'glass') defines.GLASS = ''; if (m === 'hide') defines.HIDE = ''; if (m === 'paint') defines.PAINT = ''; if (m === 'amber') defines.AMBER = ''; if (m === 'mesh') defines.MESH = ''; if (m === 'wall') defines.WALL = ''; if (m === 'vinyl') defines.VINYL = ''; if (m === 'tile') defines.MIRROR = ''; const k = GLOSS[m]; if (k) defines.GLOSS = k.toFixed(2);
    const q = new THREE.ShaderMaterial({ defines, vertexColors: true, vertexShader: VERT, fragmentShader: FRAG, uniforms: { map: { value: t }, scale: { value: d?.[1] ?? 1 }, lamps: light.lamp, on: light.on, sky: light.sky, fire: light.fire, boost: light.boost, out0: light.out, sun: light.sun, winter: light.winter, eye: this.eye, shine: { value: this.target.texture }, mirror: this.mirrorAt, px: this.px }, transparent: m === 'glass' || m === 'mesh' || m === 'amber', depthWrite: m !== 'glass', side: m === 'leaf' || m === 'glass' || m === 'mesh' ? THREE.DoubleSide : THREE.FrontSide }); this.trash.push(q); return q;
  }
  /**
   * To somebody inside, the room is drawn first and takes the near half of the depth range, and everything outside the far half. So nothing outside is ever nearer
   * than the walls, and the building's own outer walls can't show in a doorway. What the walls hide is then not painted at all, which is most of the airport.
   * Each of these draws nothing and only moves the range, from its place in the drawing order on.
   */
  private depth(order: number, near: number, far: number, late = false) {
    const g = new THREE.PlaneGeometry(0.01, 0.01), m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: late }), q = new THREE.Mesh(g, m); q.renderOrder = order; q.frustumCulled = false; q.onAfterRender = r => range(r, near, far); this.trash.push(g, m); return q;
  }
  /** Three flickering sheets of flame, made in the shader. */
  private fire() {
    const g = new THREE.PlaneGeometry(0.78, 0.62), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 u;uniform float t;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){ vec2 p=vec2(u.x*5.,u.y*3.-t*2.1); float k=n(p)*.6+n(p*2.1+3.)*.4, x=abs(u.x-.5)*2., body=1.-smoothstep(.0,.95,u.y*(1.1+x*x*1.6)+ (k-.42)*1.25 + x*x*.35); body*=smoothstep(0.,.1,u.y+.05)*(1.-smoothstep(.8,1.,x)); vec3 c=mix(vec3(1.1,.16,.02),vec3(2.6,1.35,.42),body*body); gl_FragColor=vec4(c*body*1.5,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }), q = new THREE.Mesh(g, m); q.position.set(W - 0.42, 0.72, -18.05); q.rotation.y = -Math.PI / 2; q.layers.enable(SHINE); q.renderOrder = 10; this.trash.push(g, m); return q;
  }
  /** Hands of the wall clocks: hour and minute, from the middle, drawn upright. */
  private hands() {
    const m = new THREE.MeshBasicMaterial({ color: '#0c0d0c' }), made: THREE.Mesh[] = []; this.trash.push(m); for (const c of CLOCKS) { const o = new THREE.Group(); o.position.set(c.x, c.y, c.z); o.rotation.y = c.yaw; for (const [i, [l, w]] of [[0.5, 0.075], [0.76, 0.05]].entries()) { const g = new THREE.PlaneGeometry(w * c.r, l * c.r * 1.12); g.translate(0, l * c.r * 0.44, 0.042 + i * 0.004); const q = new THREE.Mesh(g, m); q.renderOrder = 9; this.solid.push(q); q.layers.enable(SHINE); this.trash.push(g); o.add(q); made.push(q); } this.root.add(o); } return made;
  }
  /** The front row in the cabinet: a small model of every aircraft the player has parked, and toys on the rest of the places. */
  private models(list: AircraftSpec[]) {
    const pos: number[] = [], col: number[] = [], lit: number[] = [], nor: number[] = [], v = new THREE.Vector3(), c = new THREE.Color(), nm = new THREE.Matrix3();
    const place = (i: number) => new THREE.Vector3(CABINET.x0 + [0.1875, 0.4575, 0.7825, 1.0525][i % 4], CABINET.shelves[3 - (i >> 2)] + 0.002, CABINET.z0 + 0.29), shine = () => { const z = 0.15 + 0.2 * Math.max(0, v.y * 0.75 + v.z * 0.65); lit.push(z, z * 0.6, 0); };
    list.slice(0, 16).forEach((spec, i) => {
      const m = new AircraftMesh({ spec, parkingBrake: false, steer: 0, triangle: !!spec.taildragger, pose: { x: 0, z: 0, yaw: 0 } } as unknown as Aircraft), size = 0.28 / Math.max(spec.length, spec.span), box = new THREE.Box3(); m.root.updateMatrixWorld(true); box.setFromObject(m.root); const mid = box.getCenter(new THREE.Vector3()), at = place(i), turn = new THREE.Matrix4().makeRotationY(-0.62 - (i % 4 - 1.5) * 0.08), M = new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).multiply(turn).multiply(new THREE.Matrix4().makeScale(size, size, size)).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z));
      m.root.traverse(o => { const q = o as THREE.Mesh; if (!q.isMesh || !q.visible) return; const s = q.material as THREE.MeshStandardMaterial, g = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry, p = g.attributes.position, n = g.attributes.normal, k = g.attributes.color, X = M.clone().multiply(q.matrixWorld), flip = X.determinant() < 0; nm.getNormalMatrix(X); if (!n || Array.isArray(q.material)) return;
        for (let t = 0; t + 2 < p.count; t += 3) for (const j of flip ? [0, 2, 1] : [0, 1, 2]) { const e = t + j; v.fromBufferAttribute(p, e).applyMatrix4(X); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, e).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); shine(); c.copy(s.color ?? c.set('#999999')); if (s.vertexColors && k) c.multiply(new THREE.Color(k.getX(e), k.getY(e), k.getZ(e))); if (s.map) c.set('#dcdcd6'); col.push(c.r, c.g, c.b); } });
      m.root.traverse(o => { const q = o as THREE.Mesh; if (q.isMesh) { q.geometry.dispose(); (q.material as THREE.MeshStandardMaterial).map?.dispose(); } });
    });
    for (let i = list.length; i < 16; i++) { const b = new Build(), at = place(i); toy(b, STAND[(i * 5 + 3) % STAND.length], 0.225, (i + (i >> 2)) % 2 ? -0.7 : -2.4); for (const p of b.parts.values()) for (const e of p.idx) { pos.push(p.pos[e * 3] + at.x, p.pos[e * 3 + 1] + at.y, p.pos[e * 3 + 2] + at.z); v.fromArray(p.nor, e * 3); nor.push(v.x, v.y, v.z); shine(); col.push(p.col[e * 3], p.col[e * 3 + 1], p.col[e * 3 + 2]); } }
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col], ['light', lit]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); const q = new THREE.Mesh(g, this.material('plain', null)); q.name = 'models'; q.renderOrder = 9; this.solid.push(q); this.trash.push(g); return q;
  }
  private people: THREE.Group[] = []; private seen = new THREE.Frustum(); private view = new THREE.Matrix4(); private scene: THREE.Scene | null = null;
  /** Put the room into the airport's picture, under `into`, which must already be in the scene. */
  join(into: THREE.Object3D) { into.add(this.root); let top = into; while (top.parent) top = top.parent; this.scene = top as THREE.Scene; this.scene.onBeforeRender = (r, s, c) => this.before(r, s as THREE.Scene, c); this.scene.onAfterRender = () => { if (!this.busy) this.unhide(); }; }
  /** Before the picture is begun: turning to another target halfway makes a phone put its whole picture away and fetch it back. */
  private before(r: THREE.WebGLRenderer, scene: THREE.Scene, from: THREE.Camera) {
    const f = this.floor; if (!f || !this.root.visible || this.busy) return; const own = !this.outside && this.spy.setFromMatrixPosition(from.matrixWorld).sub(this.root.getWorldPosition(this.p)).distanceTo(this.eye.value) < 0.5;
    // Only the walker's own picture is thinned out. Any other, or a look in from outside, has everything.
    const out = !own || this.sight(from), all = this.first || !own; if (all) for (const l of this.by.values()) for (const o of l) o.visible = true;
    if (this.first || !(own && !this.can.has('lobby')) && this.seen.setFromProjectionMatrix(this.view.multiplyMatrices(from.projectionMatrix, from.matrixWorldInverse)).intersectsObject(f)) { this.reflect(r, scene, from as THREE.PerspectiveCamera, f, own && !all); if (own && !all) this.sight(from); }
    if (!own) return; if (!out && !all) { this.hide(scene); r.shadowMap.needsUpdate = false; this.beat = 0; } /* Indoors, what throws a shadow outside hardly moves. */ else if (r.shadowMap.needsUpdate && this.beat++ % 4) r.shadowMap.needsUpdate = false;
  }
  private spy = new THREE.Vector3(); private can = new Set<Place>(); private beat = 0;
  /** Leave out the rooms that `from` can't see. The answer is whether any of the airport shows. */
  private sight(from: THREE.Camera) {
    const off = this.root.getWorldPosition(this.p); this.seen.setFromProjectionMatrix(this.view.multiplyMatrices(from.projectionMatrix, from.matrixWorldInverse)); seenFrom(this.spy.setFromMatrixPosition(from.matrixWorld).sub(off), this.seen, off, id => !this.ajar.has(id), this.can);
    for (const [at, l] of this.by) { const on = this.can.has(at); for (const o of l) o.visible = on; } for (const g of this.people) { const o = g.children[0]; g.visible = !o || this.can.has(placeAt(o.position.x, o.position.z)); } return this.can.has('out');
  }
  /** The airport, while no window or open door shows it: all but the lamps, which other things reckon with. What there is to hide is looked up anew now and then. */ private away: THREE.Object3D[] = []; private far: THREE.Object3D[] = []; private stale = 0;
  private hide(scene: THREE.Scene) {
    if (this.stale-- <= 0) { this.stale = 40; this.far = []; const all = (o: THREE.Object3D): boolean => { if (o === this.root || (o as THREE.Light).isLight) return false; const some = o.children.filter(all); if (some.length === o.children.length) return true; this.far.push(...some); return false; }; all(scene); }
    for (const o of this.far) if (o.visible) { o.visible = false; this.away.push(o); } if (!this.busy) { this.sky = scene.background; scene.background = DIM; }
  }
  /** What was behind it all. Dark instead, for hairlines between two walls. */ private sky: THREE.Scene['background'] | undefined;
  private unhide() { for (const o of this.away) o.visible = true; this.away.length = 0; if (this.sky !== undefined && this.scene) { this.scene.background = this.sky; this.sky = undefined; } }
  /** Once in any case, and before anybody is at the door, so that the reflection's own shaders are there. */ private first = true;
  private busy = false; private dull = false; private p = new THREE.Vector3(); private f = new THREE.Vector3(); private size = new THREE.Vector2();
  /** Draw the room as the polished floor sees it. Only when some of that floor is in the picture. */
  private reflect(r: THREE.WebGLRenderer, scene: THREE.Scene, from: THREE.PerspectiveCamera, floor: THREE.Mesh, thin: boolean) {
    if (this.busy) return; this.busy = true; /* From outside the floor is too far off for that. */ if (this.outside && !this.first) { const old = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); if (!this.dull) { this.dull = true; r.setClearColor(0x2a241a, 1); r.setRenderTarget(this.target); r.clear(); r.setRenderTarget(old); r.setClearColor(c, a); } this.busy = false; return; } this.dull = this.first = false; r.getDrawingBufferSize(this.size); const k = Math.min(0.5, 720 / Math.max(this.size.x, this.size.y)), w = Math.max(16, Math.round(this.size.x * k)), h = Math.max(16, Math.round(this.size.y * k)); if (w !== this.target.width || h !== this.target.height) this.target.setSize(w, h); this.px.value.set(1 / w, 1 / h);
    const y = this.root.getWorldPosition(this.p).y + 0.04, c = this.shine, e = from.matrixWorld.elements; c.up.set(e[4], -e[5], e[6]); c.position.set(e[12], 2 * y - e[13], e[14]); this.f.set(-e[8], e[9], -e[10]).add(c.position); c.lookAt(this.f); c.near = from.near; c.far = 60; c.updateMatrixWorld(); c.projectionMatrix.copy(from.projectionMatrix); c.projectionMatrixInverse.copy(from.projectionMatrixInverse); (c as unknown as { _reversedDepth: boolean })._reversedDepth = from.reversedDepth; c.layers.set(SHINE);
    this.mirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse).multiply(floor.matrixWorld);
    const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), back = scene.background; const shade = r.shadowMap.needsUpdate; r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false; scene.background = null; if (thin) { this.sight(c); this.hide(scene); } r.setClearColor(light.out.value, 1); r.setRenderTarget(this.target); r.clear(); light.boost.value = 26; const was = fine(false); r.render(scene, c); fine(was); light.boost.value = 3.2; r.setRenderTarget(old); r.setClearColor(clear, alpha); scene.background = back; r.shadowMap.autoUpdate = auto; r.shadowMap.needsUpdate = shade; if (thin) this.unhide(); this.busy = false;
  }
  /** `eye` in the airport's frame. */
  update(dt: number, eye: THREE.Vector3) {
    this.time += dt; this.eye.value.copy(eye).sub(this.root.position); if (!this.outside && Math.hypot(eye.x - RADAR.x, eye.z - RADAR.z) < 5) this.radar.update(dt); this.pointers.forEach((q, i) => { q.rotation.z = -(i % 2 ? AIR.hour % 1 : (AIR.hour % 12) / 12) * Math.PI * 2; }); const t = this.time, m = DUSK.value > 0.5 ? AIR.sunAlt > 5 ? MOOD.gloom : MOOD.sunset : DUSK.value > 0.1 ? MOOD.late : MOOD.day; light.lamp.value = m.lamp; for (const [i, q] of Object.values(lampIn).entries()) q.value = m.lamp * (REST + (1 - REST) * light.on.value[i]); const dark = THREE.MathUtils.smoothstep(-AIR.sunAlt, 3, 10), [r, g, b] = m.sky.map((v, i) => v + (DARK[i] - v) * dark); light.sky.value.setRGB(r, g, b); sunIn(light.sun.value); light.winter.value.set(THREE.MathUtils.smoothstep(-AIR.temp, 2, 11), THREE.MathUtils.smoothstep(AIR.snowLand, 0.3, 0.9)); light.out.value.setRGB(r * 0.5, g * 0.5, b * 0.55); light.fire.value = 0.85 + 0.12 * Math.sin(t * 7.3) + 0.09 * Math.sin(t * 12.7 + 1) + 0.06 * Math.sin(t * 23.1); (this.flames.material as THREE.ShaderMaterial).uniforms.t.value = t;
  }
  dispose() { this.unhide(); if (this.scene) this.scene.onBeforeRender = this.scene.onAfterRender = () => {}; this.root.removeFromParent(); for (const t of this.trash) t.dispose(); }
}
