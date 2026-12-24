import * as THREE from 'three';
import type { Aircraft, AircraftSpec } from '../engine/index.ts';
import { AircraftMesh } from '../render/aircraft-mesh.ts';
import { AIR } from '../render/air.ts';
import { DUSK } from '../render/billings.ts';
import { drawEmblem, drawName } from '../render/sign.ts';
import type { Build, Mat } from './build.ts';
import { INNER, OUTER, leafParts, type Leaf } from './leaves.ts';
import { LIGHT, POINTS } from './light.ts';
import { unpack } from './pack.ts';
import { Radar } from './radar.ts';
import { BOARD, CABINET, CLOCKS, E, LAMPS, LINE, LOW, N, RADAR, RAMP_WINDOWS, S1, W, room } from './room.ts';

/** Things on this layer show in the polished floor. */ const SHINE = 4;
/** One line on the job board. */ export interface Job { name: string; state: 'done' | 'next' | 'open' }
type Draw = (g: CanvasRenderingContext2D, n: number, rnd: () => number) => void;
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
/** Seamless grey detail, multiplied with the colour of the surface: mid grey leaves it as it is. */
function detail(n: number, draw: Draw) { const [c, g] = canvas(n, n); let s = 77; g.fillStyle = '#808080'; g.fillRect(0, 0, n, n); draw(g, n, () => (s = (s * 16807) % 2147483647) / 2147483647); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;
const speckle = (count: number, r0: number, r1: number, a: number): Draw => (g, n, rnd) => { for (let i = 0; i < count; i++) { const x = rnd() * n, y = rnd() * n, r = r0 + rnd() * (r1 - r0), v = rnd() < 0.5 ? 40 : 215; g.fillStyle = grey(v, a * (0.4 + rnd() * 0.6)); for (const dx of [0, -n, n]) for (const dy of [0, -n, n]) { if (x + dx < -r || x + dx > n + r || y + dy < -r || y + dy > n + r) continue; g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } } };
/** Detail for each surface: picture size, metres it covers, how to draw it. */
const DETAIL: Partial<Record<Mat, [number, number, Draw]>> = {
  wall: [256, 1.1, speckle(2600, 0.6, 1.8, 0.10)], ceiling: [256, 0.8, speckle(5200, 0.7, 2.3, 0.2)], leather: [256, 0.6, speckle(1700, 1, 4, 0.09)], lino: [256, 1.2, speckle(3000, 0.6, 2.6, 0.13)], carpet: [256, 0.7, speckle(9000, 0.6, 1.5, 0.34)],
  // Cheap vinyl tiles, a foot square, laid with the streaks one way and then the other.
  vinyl: [512, 1.22, (g, n, rnd) => { const s = n / 4; for (let i = 0; i < 16; i++) { const x = (i % 4) * s, y = Math.floor(i / 4) * s, turn = (i + Math.floor(i / 4)) % 2; g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip(); g.fillStyle = grey(119 + rnd() * 16); g.fillRect(x, y, s, s); for (let k = 0; k < 90; k++) { const a = x + rnd() * s, b = y + rnd() * s, l = 5 + rnd() * 16, w = 0.8 + rnd() * 2.2; g.fillStyle = grey(rnd() < 0.55 ? 62 : 196, 0.08 + rnd() * 0.2); g.beginPath(); g.ellipse(a, b, turn ? w : l, turn ? l : w, (rnd() - 0.5) * 0.5, 0, 7); g.fill(); } g.restore(); } g.fillStyle = grey(52, 0.75); for (let i = 0; i < 4; i++) { g.fillRect(i * s - 0.75, 0, 1.5, n); g.fillRect(0, i * s - 0.75, n, 1.5); } }],
  // Cloth with holes, for chairs. Far off the holes blend into a thin grey, so nothing shimmers.
  mesh: [128, 0.028, (g, n) => { g.clearRect(0, 0, n, n); g.fillStyle = grey(128); g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { g.beginPath(); g.roundRect(i * 32 + (j % 2 ? 16 : 0) + 5, j * 32 + 7, 22, 18, 8); g.fill(); if (j % 2 && i === 3) { g.beginPath(); g.roundRect(-16 + 5, j * 32 + 7, 22, 18, 8); g.fill(); } } g.globalCompositeOperation = 'source-over'; }],
  runner: [128, 0.24, (g, n, rnd) => { for (let x = 0; x < n; x += 8) { g.fillStyle = grey(70, 0.75); g.fillRect(x, 0, 3, n); g.fillStyle = grey(190, 0.35); g.fillRect(x + 4, 0, 2, n); } speckle(900, 0.5, 1.2, 0.25)(g, n, rnd); }],
  tile: [512, 1.8, (g, n, rnd) => { const s = n / 3; for (let i = 0; i < 9; i++) { g.fillStyle = grey(116 + rnd() * 24); g.fillRect((i % 3) * s, Math.floor(i / 3) * s, s, s); } speckle(700, 3, 16, 0.045)(g, n, rnd); g.fillStyle = grey(66, 0.8); for (let i = 0; i < 3; i++) { g.fillRect(i * s - 1, 0, 2, n); g.fillRect(0, i * s - 1, n, 2); } }],
  wood: [256, 0.9, (g, n, rnd) => { for (let i = 0; i < 190; i++) { const y = rnd() * n, a = rnd() * 0.22, v = rnd() < 0.6 ? 50 : 205; g.strokeStyle = grey(v, a); g.lineWidth = 0.6 + rnd() * 2.4; const k = 1 + rnd() * 4, p = rnd() * 6; for (const dy of [0, -n, n]) { g.beginPath(); for (let x = 0; x <= n; x += 8) g.lineTo(x, y + dy + Math.sin(x / n * 6.2832 + p) * k); g.stroke(); } } }],
  stone: [512, 1.25, (g, n, rnd) => { g.fillStyle = grey(56); g.fillRect(0, 0, n, n); const rows = [0, 0.17, 0.36, 0.52, 0.7, 0.86, 1]; for (let r = 0; r < 6; r++) { let x = rnd() * 0.2; const end = x + 1; while (x < end - 0.02) { let w = 0.16 + rnd() * 0.24; if (end - x - w < 0.12) w = end - x; const y0 = rows[r] * n + 3, h = (rows[r + 1] - rows[r]) * n - 6, v = 96 + rnd() * 84; for (const d of [0, -n]) { g.fillStyle = grey(v); g.beginPath(); g.roundRect(x * n + 3 + d, y0, w * n - 6, h, 8); g.fill(); g.fillStyle = grey(235, 0.12); g.fillRect(x * n + 8 + d, y0 + 2, w * n - 16, 4); } x += w; } } speckle(4200, 0.8, 4, 0.13)(g, n, rnd); }],
};

/** Pictures, signs and screens, all drawn here. Cells as in room.ts: left, bottom, right, top, with v up. */
function art() {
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
  // For the carpets: only the emblem, the rest is clear.
  at(0, 512, 256, 256, () => drawEmblem(g, 128, 128, 122));
  // The big chart on the wall: made-up country round Billings, not for finding your way.
  at(256, 512, 512, 288, () => {
    g.fillStyle = '#d9d3a6'; g.fillRect(0, 0, 512, 288); let s = 5; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 190; i++) { const x = rnd() * 512, y = rnd() * 288, high = x < 190 && y > 90 ? 1 : 0; g.fillStyle = high ? ['rgba(176,128,74,.22)', 'rgba(150,100,60,.18)'][i % 2] : ['rgba(150,176,110,.2)', 'rgba(222,205,150,.25)'][i % 2]; g.beginPath(); g.ellipse(x, y, 14 + rnd() * 46, 8 + rnd() * 22, rnd() * 3, 0, 7); g.fill(); }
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
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Today's jobs, on a screen of the training computer. */
function planner(jobs: Job[]) {
  const w = 768, h = Math.round(w * BOARD.h / BOARD.w), [c, g] = canvas(w, h), step = (h - 84) / Math.max(1, jobs.length); g.fillStyle = '#eef3f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#17392d'; g.fillRect(0, 0, w, 70); g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = 'bold 40px sans-serif'; g.fillText("Today's planes", 24, 37);
  jobs.forEach((j, i) => { const y = 76 + step * (i + 0.5), size = Math.min(32, step * 0.8), next = j.state === 'next'; if (next) { g.fillStyle = '#ffb81c'; g.fillRect(12, y - step / 2, w - 24, step); } g.fillStyle = j.state === 'done' ? '#7e898c' : '#1b2420'; g.font = `${next ? 'bold ' : ''}${size}px sans-serif`; g.textAlign = 'left'; g.fillText(j.name, 28, y + 1, w - 220); g.textAlign = 'right'; g.fillText(j.state === 'done' ? 'Parked' : next ? 'Next' : 'To do', w - 28, y + 1); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Colours of lamps, daylight and fire at each time of day, linear. */
const MOOD = { day: { lamp: 0.75, sky: [1.5, 1.62, 1.75] }, late: { lamp: 0.95, sky: [1.35, 1.12, 0.84] }, sunset: { lamp: 1.5, sky: [0.42, 0.22, 0.2] } } as const;
const light = { lamp: { value: 1 }, sky: { value: new THREE.Color() }, fire: { value: 1 }, /** Lamps are far brighter than the picture can show; the floor sees more of that. */ boost: { value: 3.2 }, out: { value: new THREE.Color() } };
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
const FRAG = `uniform sampler2D map, shine; uniform mat4 mirror; uniform vec2 px; uniform float lamp, fire, scale, boost; uniform vec3 sky, out0, eye; varying vec3 vL, vC, vN, vP; varying vec2 vU;
#ifdef GRANITE
${GRANITE}
#endif
void main(){
  vec3 c = vC, l = vL, n = normalize(vN); float a = 1.; if (!gl_FrontFacing) n = -n;
  vec3 warm = mix(vec3(1.24, 1.32, 1.34), vec3(1.2, .86, .53), smoothstep(${LINE.x1.toFixed(2)}, ${(LINE.x1 + 0.22).toFixed(2)}, vP.x)); vec3 lit = (l.x + .055) * lamp * warm + l.y * sky + l.z * fire * vec3(1.5, .62, .2);
  vec3 v = normalize(eye - vP); float f = pow(1. - max(dot(n, v), 0.), 5.);
  #ifdef DETAIL
    vec4 e = texture2D(map, vU / scale); vec3 d = e.rgb; c *= d.r * 1.992;
    #ifdef MESH
      c = vC; a = .12 + .88 * e.a; if (a < .2) discard;
    #endif
  #endif
  #ifdef ART
    vec4 t = texture2D(map, vU); if (t.a < .5) discard; c = t.rgb; lit = lit * .9 + .02; if (SIGN > .5 && vU.y < .75 && vU.y > .688 && vU.x > .25 && vU.x < .5 && c.r > .3 && c.g < .3) lit = vec3(2.2);
  #endif
  #ifdef GLOW
    gl_FragColor = vec4(c * boost, 1.);
  #elif defined(GLASS)
    gl_FragColor = vec4(c * (.05 + .25 * f) + out0 * f * .3, .16 + .55 * f);
  #else
    vec3 o = c * lit;
    #ifdef GLOSS
      o += lit * (.025 + .30 * f) * GLOSS;
    #endif
    #ifdef GRANITE
      vec3 a0 = abs(n); vec2 g = a0.y > .5 ? vP.xz : a0.x > a0.z ? vP.zy : vP.xy; vec3 star = grains(g, .0062, .62) + grains(g.yx + 3.7, .0036, .66) * .8 + grains(g + 9.1, .0115, .20) * .8 + flecks(g, .034, .16, v) * .55;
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
/** Before anything of the airport. */ const FIRST = -100;
const GLOSS: Partial<Record<Mat, number>> = { wood: 0.7, leather: 0.8, plain: 0.5, lino: 0.5, vinyl: 1.1, board: 0.5 };

/** The inside of the building as meshes: one draw for each kind of surface, with light baked in. Built when somebody walks in, and let go when they leave. */
export class LobbyMesh {
  readonly root = new THREE.Group(); private eye = { value: new THREE.Vector3() }; private mirrorAt = { value: new THREE.Matrix4() }; private px = { value: new THREE.Vector2(1, 1) }; /** The reflection in the polished floor, as a second picture that the room is drawn into. */ get mirror() { this.shine.layers.set(SHINE); return { target: this.target, camera: this.shine }; } private target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); private shine = new THREE.PerspectiveCamera(); private trash: { dispose(): void }[] = [this.target]; private flames: THREE.Mesh; private radar = new Radar(); private pointers: THREE.Mesh[]; private time = 0; private leaves = new Map<string, THREE.Group>(); private ranges: THREE.Mesh[]; /** What nobody can see through. */ private solid: THREE.Mesh[] = []; private floor: THREE.Mesh | null = null; private gates = new Map<string, THREE.Group>(); private windows: THREE.Group | null = null; private outside = false;
  constructor(jobs: Job[], models: AircraftSpec[], panes?: THREE.BufferGeometry) {
    const b = room(), l = unpack(LIGHT), count = [...b.parts.values()].reduce((s, p) => s + p.pos.length / 3, 0); if (count !== POINTS) console.warn('The lobby has changed since its light was baked: run tools/lobby/bake.ts'); let from = 0;
    for (const [m, p] of b.parts) {
      const g = new THREE.BufferGeometry(), n = p.pos.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(p.col, 3)); g.setAttribute('light', new THREE.BufferAttribute(l.slice(from * 3, (from + n) * 3), 3, true)); g.setIndex(p.idx); from += n;
      const q = new THREE.Mesh(g, this.material(m, m === 'board' ? planner(jobs) : m === 'radar' ? this.radar.texture : m === 'art' ? art() : null)); q.name = m; q.renderOrder = 9; if (!q.material.transparent) this.solid.push(q); this.root.add(q); this.trash.push(g); if (m !== 'tile' && m !== 'carpet' && m !== 'runner' && m !== 'glass' && m !== 'lino' && m !== 'vinyl') q.layers.enable(SHINE); if (m === 'tile') this.floor = q;
    }
    this.ranges = [this.depth(FIRST, 0, 0.5), this.depth(FIRST + 2, 0.5, 1), this.depth(8, 0, 0.5, true), this.depth(11, 0, 1, true)]; this.root.add(...this.ranges); for (const q of [...INNER, ...Object.values(OUTER)]) this.leaf(q, b, l); for (const q of Object.values(OUTER)) this.gate(q); if (panes) this.windows = this.opening(panes, THREE.FrontSide); this.pointers = this.hands(); this.flames = this.fire(); this.root.add(this.flames); const shelf = this.models(models); if (shelf) this.root.add(shelf);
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
    const mark = new THREE.ShaderMaterial({ ...base, vertexShader: vertexShader(''), fragmentShader, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp }), wipe = new THREE.ShaderMaterial({ ...base, vertexShader: vertexShader('gl_Position.z = gl_Position.w * .999999;'), fragmentShader, depthFunc: THREE.AlwaysDepth, stencilFunc: THREE.EqualStencilFunc });
    for (const [i, m] of [mark, wipe].entries()) { const q = new THREE.Mesh(g, m); q.renderOrder = 8 + i * 0.5; q.frustumCulled = false; o.add(q); this.trash.push(m); } o.visible = false; this.root.add(o); return o;
  }
  private gate(q: Leaf) { const g = new THREE.PlaneGeometry(q.w, q.h - 0.04); g.rotateY(q.yaw); g.translate(q.x + Math.cos(q.yaw) * q.w / 2, q.h / 2 + 0.02, q.z - Math.sin(q.yaw) * q.w / 2); this.trash.push(g); this.gates.set(q.id, this.opening(g, THREE.DoubleSide)); }
  /** Turn a leaf `a` from shut. */ turn(q: Leaf, a: number) { const g = this.leaves.get(q.id)!; g.rotation.y = q.yaw + a; g.updateMatrix(); }
  /** Lift the inside against the airport by `y`. The leaf `q` hangs higher outside than the floor behind it, and only from inside does it stand on that floor. */
  raise(y: number, q: Leaf, inside: boolean) { this.root.position.y = y; const up = inside ? 0 : q.up! - y; this.leaves.get(q.id)!.position.y = this.gates.get(q.id)!.position.y = up; this.leaves.get(q.id)!.updateMatrix(); }
  /** Show it to somebody inside, or through the windows and the doors in `open` to somebody outside, or not at all. */
  show(from: 'inside' | 'outside' | 'nowhere', open: readonly string[] = []) { this.root.visible = from !== 'nowhere'; this.outside = from === 'outside'; for (const q of this.ranges) q.visible = !this.outside; for (const q of this.solid) q.renderOrder = this.outside ? 9 : FIRST + 1; if (this.windows) this.windows.visible = this.outside; for (const [k, g] of this.gates) g.visible = this.outside && open.includes(k); }
  private material(m: Mat, map: THREE.Texture | null) {
    const d = DETAIL[m], t = map ?? (d ? detail(d[0], d[2]) : null), defines: Record<string, string | number> = {}; if (t) this.trash.push(t); if (d) defines.DETAIL = ''; if (map) { defines.ART = ''; defines.SIGN = m === 'art' ? '1.' : '0.'; } if (m === 'glow') defines.GLOW = ''; if (m === 'granite') defines.GRANITE = ''; if (m === 'glass') defines.GLASS = ''; if (m === 'mesh') defines.MESH = ''; if (m === 'tile') defines.MIRROR = ''; const k = GLOSS[m]; if (k) defines.GLOSS = k.toFixed(2);
    const q = new THREE.ShaderMaterial({ defines, vertexColors: true, vertexShader: VERT, fragmentShader: FRAG, uniforms: { map: { value: t }, scale: { value: d?.[1] ?? 1 }, lamp: light.lamp, sky: light.sky, fire: light.fire, boost: light.boost, out0: light.out, eye: this.eye, shine: { value: this.target.texture }, mirror: this.mirrorAt, px: this.px }, transparent: m === 'glass' || m === 'mesh', depthWrite: m !== 'glass', side: m === 'leaf' || m === 'glass' || m === 'mesh' ? THREE.DoubleSide : THREE.FrontSide }); this.trash.push(q); return q;
  }
  /**
   * To somebody inside, the room is drawn first and takes the near half of the depth range, and everything outside the far half. So nothing outside is ever nearer
   * than the walls, and the building's own outer walls can't show in a doorway. What the walls hide is then not painted at all, which is most of the airport.
   * Each of these draws nothing and only moves the range, from its place in the drawing order on.
   */
  private depth(order: number, near: number, far: number, late = false) {
    const g = new THREE.PlaneGeometry(0.01, 0.01), m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: late }), q = new THREE.Mesh(g, m); q.renderOrder = order; q.frustumCulled = false; q.onAfterRender = r => r.getContext().depthRange(near, far); this.trash.push(g, m); return q;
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
  /** A small model of every aircraft the player has parked, in the cabinet. */
  private models(list: AircraftSpec[]) {
    if (!list.length) return null; const pos: number[] = [], col: number[] = [], lit: number[] = [], nor: number[] = [], v = new THREE.Vector3(), c = new THREE.Color(), nm = new THREE.Matrix3();
    list.slice(0, 12).forEach((spec, i) => {
      const m = new AircraftMesh({ spec, parkingBrake: false, steer: 0, triangle: !!spec.taildragger, pose: { x: 0, z: 0, yaw: 0 } } as unknown as Aircraft), size = 0.36 / Math.max(spec.length, spec.span), box = new THREE.Box3(); m.root.updateMatrixWorld(true); box.setFromObject(m.root); const mid = box.getCenter(new THREE.Vector3()), at = new THREE.Vector3(CABINET.x0 + 0.24 + (i % 3) * 0.41, CABINET.shelves[3 - Math.floor(i / 3)] + 0.002, CABINET.z0 + 0.225), turn = new THREE.Matrix4().makeRotationY(-0.62 - (i % 3 - 1) * 0.12), M = new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).multiply(turn).multiply(new THREE.Matrix4().makeScale(size, size, size)).multiply(new THREE.Matrix4().makeTranslation(-mid.x, -box.min.y, -mid.z));
      m.root.traverse(o => { const q = o as THREE.Mesh; if (!q.isMesh || !q.visible) return; const s = q.material as THREE.MeshStandardMaterial, g = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry, p = g.attributes.position, n = g.attributes.normal, k = g.attributes.color, X = M.clone().multiply(q.matrixWorld), flip = X.determinant() < 0; nm.getNormalMatrix(X); if (!n || Array.isArray(q.material)) return;
        for (let t = 0; t + 2 < p.count; t += 3) for (const j of flip ? [0, 2, 1] : [0, 1, 2]) { const e = t + j; v.fromBufferAttribute(p, e).applyMatrix4(X); pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, e).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); const z = 0.15 + 0.2 * Math.max(0, v.y * 0.75 + v.z * 0.65); lit.push(z, z * 0.6, 0); c.copy(s.color ?? c.set('#999999')); if (s.vertexColors && k) c.multiply(new THREE.Color(k.getX(e), k.getY(e), k.getZ(e))); if (s.map) c.set('#dcdcd6'); col.push(c.r, c.g, c.b); } });
      m.root.traverse(o => { const q = o as THREE.Mesh; if (q.isMesh) { q.geometry.dispose(); (q.material as THREE.MeshStandardMaterial).map?.dispose(); } });
    });
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col], ['light', lit]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); const q = new THREE.Mesh(g, this.material('plain', null)); q.name = 'models'; q.renderOrder = 9; this.solid.push(q); this.trash.push(g); return q;
  }
  private seen = new THREE.Frustum(); private view = new THREE.Matrix4(); private scene: THREE.Scene | null = null;
  /** Put the room into the airport's picture, under `into`, which must already be in the scene. */
  join(into: THREE.Object3D) { into.add(this.root); let top = into; while (top.parent) top = top.parent; this.scene = top as THREE.Scene; this.scene.onBeforeRender = (r, s, c) => this.before(r, s as THREE.Scene, c); }
  /** Before the picture is begun: turning to another target halfway makes a phone put its whole picture away and fetch it back. */
  private before(r: THREE.WebGLRenderer, scene: THREE.Scene, from: THREE.Camera) { const f = this.floor; if (!f || !this.root.visible || this.busy) return; this.seen.setFromProjectionMatrix(this.view.multiplyMatrices(from.projectionMatrix, from.matrixWorldInverse)); if (this.first || this.seen.intersectsObject(f)) this.reflect(r, scene, from as THREE.PerspectiveCamera, f); }
  /** Once in any case, and before anybody is at the door, so that the reflection's own shaders are there. */ private first = true;
  private busy = false; private dull = false; private p = new THREE.Vector3(); private f = new THREE.Vector3(); private size = new THREE.Vector2();
  /** Draw the room as the polished floor sees it. Only when some of that floor is in the picture. */
  private reflect(r: THREE.WebGLRenderer, scene: THREE.Scene, from: THREE.PerspectiveCamera, floor: THREE.Mesh) {
    if (this.busy) return; this.busy = true; /* From outside the floor is too far off for that. */ if (this.outside && !this.first) { const old = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(); if (!this.dull) { this.dull = true; r.setClearColor(0x2a241a, 1); r.setRenderTarget(this.target); r.clear(); r.setRenderTarget(old); r.setClearColor(c, a); } this.busy = false; return; } this.dull = this.first = false; r.getDrawingBufferSize(this.size); const k = Math.min(0.5, 720 / Math.max(this.size.x, this.size.y)), w = Math.max(16, Math.round(this.size.x * k)), h = Math.max(16, Math.round(this.size.y * k)); if (w !== this.target.width || h !== this.target.height) this.target.setSize(w, h); this.px.value.set(1 / w, 1 / h);
    const y = this.root.getWorldPosition(this.p).y + 0.04, c = this.shine, e = from.matrixWorld.elements; c.up.set(e[4], -e[5], e[6]); c.position.set(e[12], 2 * y - e[13], e[14]); this.f.set(-e[8], e[9], -e[10]).add(c.position); c.lookAt(this.f); c.near = from.near; c.far = 60; c.updateMatrixWorld(); c.projectionMatrix.copy(from.projectionMatrix); c.projectionMatrixInverse.copy(from.projectionMatrixInverse); c.layers.set(SHINE);
    this.mirrorAt.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse).multiply(floor.matrixWorld);
    const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, clear = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), back = scene.background; r.shadowMap.autoUpdate = false; scene.background = null; r.setClearColor(light.out.value, 1); r.setRenderTarget(this.target); r.clear(); light.boost.value = 26; r.render(scene, c); light.boost.value = 3.2; r.setRenderTarget(old); r.setClearColor(clear, alpha); scene.background = back; r.shadowMap.autoUpdate = auto; this.busy = false;
  }
  /** `eye` in the airport's frame. */
  update(dt: number, eye: THREE.Vector3) {
    this.time += dt; this.eye.value.copy(eye); this.eye.value.y -= this.root.position.y; if (!this.outside && Math.hypot(eye.x - RADAR.x, eye.z - RADAR.z) < 5) this.radar.update(dt); this.pointers.forEach((q, i) => { q.rotation.z = -(i % 2 ? AIR.hour % 1 : (AIR.hour % 12) / 12) * Math.PI * 2; }); const t = this.time, m = DUSK.value > 0.5 ? MOOD.sunset : DUSK.value > 0.1 ? MOOD.late : MOOD.day; light.lamp.value = m.lamp; light.sky.value.setRGB(...(m.sky as unknown as [number, number, number])); light.out.value.setRGB(m.sky[0] * 0.5, m.sky[1] * 0.5, m.sky[2] * 0.55); light.fire.value = 0.85 + 0.12 * Math.sin(t * 7.3) + 0.09 * Math.sin(t * 12.7 + 1) + 0.06 * Math.sin(t * 23.1); (this.flames.material as THREE.ShaderMaterial).uniforms.t.value = t;
  }
  dispose() { if (this.scene) this.scene.onBeforeRender = () => {}; this.root.removeFromParent(); for (const t of this.trash) t.dispose(); }
}
