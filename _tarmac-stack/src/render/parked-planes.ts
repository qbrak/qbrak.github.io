import { SNOW } from '../snow/look.ts';
import * as THREE from 'three';
import { AIRCRAFT, collisionParts, fuselageRings, mainGearX, noseX, panels, propX, rad, ringAngle, ringPoint, sectionPoints, stationRings, type AircraftSpec, type Panel, type Ring, type Section } from '../engine/index.ts';
import { drawEmblem } from './sign.ts';
import { Skin, type Corner } from './plane/skin.ts';
import { LOOKS } from './plane/types/index.ts';
import { ROW as SCHOOL } from './west-ramp.ts';

/**
 * The aircraft that stand about on the airport: light models with no collision, all painted from one picture and joined into one
 * mesh for each line, so a whole row costs one draw call. Body, wings and tail come from the same specs as the aircraft that are
 * towed. Windows, cowlings, covers and ropes are drawn here, fitted by eye. Every paint scheme is invented.
 */

type P2 = [number, number];
/** Which row a plane belongs to, so that a job can clear one. */ export type Line = 'king' | 'small' | 'back' | 'west' | 'east' | 'gates' | 'school' | /** On the pavement east of the King Airs, and small ones on the third line. */ 'lane';
interface Dress {
  /** Red plugs and sleeves on intakes and exhausts, with their streamers, and a strap that keeps the propeller still. */ covers?: boolean;
  /** Ropes from the wings and tail to the holes in the ground: half the distance between the wing holes, and the tail hole's distance aft. */ ropes?: P2; /** Wide straps in this colour in place of the wing ropes. */ straps?: string;
  /** Fitted cloth over the windscreen and cabin. */ cloth?: string;
  /** Silver screens inside the windscreen. */ shades?: boolean; /** A cone off each wingtip. */ cones?: boolean;
}
export interface Parked extends Dress { type: string; paint: keyof typeof PAINTS; line: Line; /** Airport coordinates: x west, z north, under the main wheels. */ x: number; z: number; /** 0 points west. */ yaw: number; /** Here on some jobs only. */ sometimes?: boolean; /** Stands where the pavement falls away towards the main building, and leans with it. */ leans?: boolean; /** Leaves only when a job needs its own place, not just the ground nearby. */ snug?: boolean; /** While somebody walks about, it waits with its engines running: see `running` in walk/danger.ts. */ runs?: boolean }

/** Angle of the ground from its main wheels to its nose, for those that lean with it. */ export const pitchOf = (p: Parked, ground: (x: number, z: number) => number) => (p.leans ? Math.atan((ground(p.x + 4, p.z) - ground(p.x, p.z)) / 4) : 0);
/** Holes of the two sizes of tie-down spot. */ const WIDE: P2 = [3.7, 7.2], NARROW: P2 = [2.74, 4.7];
/** Everything parked. Move, add or take away planes here. */
export const PARKED: Parked[] = [
  // The jet center's own King Air: white over dark green, with the J on its tail. On the first painted spot of the King Air line, right outside the line crew's window.
  { type: 'b350', paint: 'jacob', line: 'king', x: -30, z: 11, yaw: 0.05, snug: true },
  { type: 'b350', paint: 'ink', line: 'king', x: -30, z: 30.5, yaw: 0.02, runs: true },
  { type: 'c90', paint: 'ember', line: 'king', x: -30, z: 69.5, yaw: -0.03, covers: true, ropes: WIDE },
  { type: 'b350', paint: 'navy', line: 'king', x: -30, z: 89, yaw: 0.01, covers: true, shades: true, cones: true },
  { type: 'c172', paint: 'sky', line: 'small', x: 4, z: 62.6, yaw: 0.03, ropes: NARROW, covers: true },
  { type: 'p28a', paint: 'maple', line: 'small', x: 4, z: 24.8, yaw: 0.02, ropes: NARROW, cloth: '#8f9aa3' },
  { type: 'v35', paint: 'plum', line: 'small', x: 4, z: 75.2, yaw: 0, ropes: NARROW, shades: true },
  // The working airplanes. An Air Tractor takes two of the small spots.
  { type: 'at8t', paint: 'rust', line: 'back', x: -96.5, z: -100.2, yaw: -0.02 },
  // Small airplanes on the rest of the third line, after a satellite picture.
  { type: 'c172', paint: 'sky', line: 'lane', x: -98, z: -75, yaw: 0.02, ropes: NARROW }, { type: 'p28a', paint: 'maple', line: 'lane', x: -98, z: -62.4, yaw: -0.02, ropes: NARROW, cloth: '#8f9aa3' }, { type: 'g58', paint: 'forest', line: 'lane', x: -98, z: -49.8, yaw: 0.02, covers: true }, { type: 'g58', paint: 'forest', line: 'lane', x: -98, z: -37.2, yaw: -0.01, covers: true },
  // On the open pavement between the second line and the third: visitors of King Air size, and an Air Tractor where the working airplanes wait.
  { type: 'c208', paint: 'canyon', line: 'lane', x: -64, z: -34, yaw: 0.02, covers: true, leans: true }, { type: 'b350', paint: 'navy', line: 'lane', x: -61, z: -54.5, yaw: -0.02, leans: true, covers: true, shades: true, cones: true }, { type: 'c90', paint: 'ember', line: 'lane', x: -60.5, z: -74.5, yaw: 0.03, leans: true, covers: true }, { type: 'at8t', paint: 'duster', line: 'lane', x: -60, z: -113, yaw: 0.03 },
  { type: 'c208', paint: 'canyon', line: 'west', x: 100, z: -4, yaw: 0.05, covers: true },
  { type: 'pc12', paint: 'glacier', line: 'west', x: 98, z: 17, yaw: -0.02, covers: true },
  { type: 'c560', paint: 'harbor', line: 'west', x: 96, z: 40, yaw: 0.02, covers: true, cones: true },
  // A charter on the open ramp. It makes room for any job that needs the place.
  { type: 'b738', paint: 'dusk', line: 'west', x: 112, z: 80, yaw: 0.01, runs: true },
  // The visiting jet on the light concrete by the flight school, and the school's own row: six Archers and, at the north end, the Cessna.
  { type: 'c750', paint: 'ink', line: 'west', x: 186, z: 69.5, yaw: 0.02 },
  ...SCHOOL.z.map((z, i): Parked => ({ type: i < 6 ? 'p28a' : 'c172', paint: i < 6 ? 'archer' : 'school', line: 'school', x: SCHOOL.x, z, yaw: [0.02, -0.03, 0.01, 0.03, -0.01, 0.02, -0.02][i] })),
  // Round the tan hangar in the east, after a satellite picture: a row on its far side, and visitors on the pavement in front of it.
  { type: 'g58', paint: 'forest', line: 'east', x: -232, z: -53, yaw: 0.03, covers: true }, { type: 'v35', paint: 'plum', line: 'east', x: -232.4, z: -68.5, yaw: 0.02, shades: true }, { type: 'c172', paint: 'sky', line: 'east', x: -232, z: -86, yaw: 0.04 }, { type: 'p28a', paint: 'maple', line: 'east', x: -231.6, z: -101, yaw: -0.02 },
  { type: 'c172', paint: 'school', line: 'east', x: -172, z: -46, yaw: 0.03 }, { type: 'b350', paint: 'ink', line: 'east', x: -186, z: -33, yaw: -0.03, covers: true }, { type: 'pc12', paint: 'glacier', line: 'east', x: -206, z: -46, yaw: 0.02, covers: true }, { type: 'p28a', paint: 'maple', line: 'east', x: -200, z: -64, yaw: 0.02 }, { type: 'v35', paint: 'plum', line: 'east', x: -172, z: -121, yaw: -0.03, shades: true },
  { type: 'b738', paint: 'dusk', line: 'gates', x: 470, z: 152, yaw: 1.9 }, { type: 'a20n', paint: 'brick', line: 'gates', x: 420, z: 128, yaw: 1.9 },
  { type: 'q400', paint: 'pine', line: 'gates', x: 560, z: 150, yaw: 1.6 }, { type: 'atr72', paint: 'violet', line: 'gates', x: 860, z: 90, yaw: 0.4 },
];

// ---- Paint -----------------------------------------------------------------------------------------------------------------------

/** `body` and `fin` pick a layout below. */
export interface Scheme { base: string; main: string; trim: string; body: 'lines' | 'sweep' | 'band' | 'half' | 'plain' | 'keel' | 'nose'; fin: 'cap' | 'solid' | 'swoosh' | 'bars' | 'foot'; /** Top of the engine cowlings. */ cowl?: string; /** The J of Jacob's sign on both sides of the fin, and a made-up registration under the rear windows. */ emblem?: boolean }
export const PAINTS = {
  jacob: { base: '#f6f6f2', main: '#174a39', trim: '#26332e', body: 'keel', fin: 'foot', cowl: '#174a39', emblem: true },
  ink: { base: '#f7f7f4', main: '#17181b', trim: '#c08a2c', body: 'lines', fin: 'cap', cowl: '#1b1c1f' }, ember: { base: '#f6f4ee', main: '#d4501f', trim: '#2a2c30', body: 'sweep', fin: 'swoosh' }, navy: { base: '#f5f6f6', main: '#1c3358', trim: '#a9b2ba', body: 'half', fin: 'solid', cowl: '#1c3358' },
  duster: { base: '#e9bd3a', main: '#23406b', trim: '#f4f1e8', body: 'lines', fin: 'solid' }, maple: { base: '#f3efe3', main: '#9c2f24', trim: '#d9a441', body: 'band', fin: 'bars' }, sky: { base: '#f7f7f5', main: '#2f73b4', trim: '#17324f', body: 'sweep', fin: 'swoosh' }, plum: { base: '#f4f1ec', main: '#5a2440', trim: '#b79a5a', body: 'lines', fin: 'solid' },
  forest: { base: '#f2f0e6', main: '#1f5540', trim: '#c39a3e', body: 'half', fin: 'cap', cowl: '#f2f0e6' }, rust: { base: '#f1ead9', main: '#b4591f', trim: '#5a3420', body: 'band', fin: 'bars' },
  canyon: { base: '#f4f1e8', main: '#a53b2a', trim: '#e0a23c', body: 'sweep', fin: 'solid' }, glacier: { base: '#f7f8f8', main: '#2b7f92', trim: '#263746', body: 'lines', fin: 'swoosh' }, harbor: { base: '#f7f7f5', main: '#24506f', trim: '#b8913f', body: 'half', fin: 'cap' }, archer: { base: '#f7f7f3', main: '#173f2e', trim: '#c9a02c', body: 'half', fin: 'cap' }, school: { base: '#f7f7f3', main: '#1c4a36', trim: '#c9a02c', body: 'nose', fin: 'cap' },
  dusk: { base: '#f4f5f6', main: '#28406e', trim: '#e0a53a', body: 'plain', fin: 'solid' }, brick: { base: '#f3f3f2', main: '#a33a2c', trim: '#30343a', body: 'plain', fin: 'solid' }, pine: { base: '#f5f5f3', main: '#1f5a4a', trim: '#c9a13f', body: 'sweep', fin: 'solid' }, violet: { base: '#f5f5f4', main: '#4b3a6e', trim: '#d08a3a', body: 'plain', fin: 'solid' },
} satisfies Record<string, Scheme>;

/** The Skyhawk and the Archer join AIRCRAFT with the looks. */ export const specOf = (type: string) => AIRCRAFT[type];
/** Where the glass of a type begins and ends, in metres aft of the nose: foot of the windshield, where it meets the roof, and the end of the last side pane of the cockpit. */
const glassOf = (type: string) => { const p = LOOKS[type].panes, top = p.filter(q => q.at.some(c => c.length === 3)).flatMap(q => q.at.filter(c => c.length === 3).map(c => c[0])), all = p.flatMap(q => q.at.map(c => c[0])); return { foot: Math.min(...all), roof: Math.max(...top), end: Math.max(...all) }; };

/** The picture: rows of 96 pixels. The first holds wing skins and plain white. Every other row is one scheme on one type: the body from belly to roof (both sides are alike), the fin, and an engine cowling. */
const W = 1024, H = 2048, ROW = 96, PAD = 2, BODY = 820, FIN = 830, COWL = 928, SQ = 94;
type Box = [x: number, y: number, w: number, h: number];
const SKIN: Record<'boot' | 'metal' | 'light' | 'tail', Box> = { boot: [2, 2, 250, 92], metal: [258, 2, 250, 92], light: [514, 2, 250, 92], tail: [770, 2, 120, 92] }, WHITE: Box = [899, 48, 0, 0], /** The J, turned an eighth so that the diamond fills a square. */ EMBLEM: Box = [928, 2, 92, 92], /** The strip left under the last row. */ REG: Box = [2, H - 30, 140, 28];
const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (t: number) => t * t * (3 - 2 * t);
const along = (p: P2[], t: number) => { if (t <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (t <= p[i][0]) return mix(p[i - 1][1], p[i][1], smooth((t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]))); return p[p.length - 1][1]; };

/** Rings of the body, looked up by distance aft of the nose. */
export class Hull {
  readonly rings: Ring[]; readonly nx: number; readonly skin: Skin;
  constructor(readonly s: AircraftSpec) { this.nx = noseX(s); /* The roof line has a sharp corner at the windscreen's foot, so every ring is kept there. */ this.rings = fuselageRings(s, 9).filter((r, i, a) => i === 0 || i === a.length - 1 || a[i - 1].x - r.x > 0.001); this.skin = new Skin(this.rings, this.nx); }
  at(d: number) { return this.skin.at(d); }
  /** Degrees above the widest line for a height. */ deg(d: number, y: number) { return ringAngle(this.at(d), y) * 180 / Math.PI; }
  point(d: number, deg: number, side: number, off = 0) { return this.skin.point(d, side > 0 ? rad(deg) : Math.PI - rad(deg), off); }
}

/** Top edge of the dark belly, as degrees up the side by share of the length. */
const KEEL: P2[] = [[0, -30], [0.12, -24], [0.4, -21], [0.66, -14], [0.8, 0], [0.9, 24], [1, 58]];
/** The colours of one side of the body, on any picture: `X` and `Y` place metres aft of the nose and degrees up the side. */
export function paintBody(g: CanvasRenderingContext2D, L: number, c: Scheme, X: (d: number) => number, Y: (deg: number) => number) {
  /** A stripe between two curves given as degrees up the side by share of the length. */
  const stripe = (lo: P2[], hi: P2[], color: string, from = 0, to = 1) => { g.fillStyle = color; g.beginPath(); for (let i = 0; i <= 60; i++) { const t = mix(from, to, i / 60); g.lineTo(X(t * L), Y(along(hi, t))); } for (let i = 60; i >= 0; i--) { const t = mix(from, to, i / 60); g.lineTo(X(t * L), Y(along(lo, t))); } g.fill(); }, up = (p: P2[], by: number): P2[] => p.map(([t, d]) => [t, d + by]), belly: P2[] = [[0, -95], [1, -95]];
  if (c.body === 'lines') { const p: P2[] = [[0, -16], [0.3, -20], [0.62, -14], [0.8, 4], [0.92, 34], [1, 60]]; stripe(p, up(p, 7), c.main, 0.02); stripe(up(p, 11), up(p, 14), c.trim, 0.04); }
  if (c.body === 'sweep') { const p: P2[] = [[0, -60], [0.2, -48], [0.45, -34], [0.66, -12], [0.8, 26], [0.88, 80], [1, 95]]; stripe(belly, p, c.main); stripe(up(p, 5), up(p, 10), c.trim, 0.03, 0.9); }
  if (c.body === 'band') { const p: P2[] = [[0, -12], [0.5, -14], [0.75, -8], [1, 14]]; stripe(p, up(p, 17), c.main, 0.03); stripe(up(p, -9), up(p, -4), c.trim, 0.05); stripe(up(p, 20), up(p, 23), c.trim, 0.05); }
  if (c.body === 'half') { const p: P2[] = [[0, -30], [0.35, -24], [0.65, -14], [0.85, 10], [1, 40]]; stripe(belly, p, c.main); stripe(up(p, 4), up(p, 8), c.trim); }
  if (c.body === 'nose') { const p: P2[] = [[0, -26], [0.3, -26], [0.6, -18], [0.8, 0], [1, 34]]; stripe([[0, -18], [0.16, -18]], [[0, 95], [0.16, 95]], c.main, 0, 0.16); stripe(p, up(p, 12), c.main); stripe(up(p, 16), up(p, 21), c.trim); }
  if (c.body === 'keel') { const p = KEEL; stripe(belly, p, c.main); stripe(up(p, 4), up(p, 6), c.trim, 0.03, 0.97); stripe(up(p, 9), up(p, 10.4), c.main, 0.05, 0.94); }
  if (c.body === 'plain') stripe(belly, [[0, -52], [0.7, -50], [1, -30]], '#c3c9d0');
  // Shade where the belly turns under.
  const q = g.createLinearGradient(0, Y(-20), 0, Y(-90)); q.addColorStop(0, 'rgba(30,34,40,0)'); q.addColorStop(1, 'rgba(30,34,40,.38)'); g.fillStyle = q; g.fillRect(X(0), Math.min(Y(-20), Y(-90)), X(L) - X(0), Math.abs(Y(-90) - Y(-20)));
}
/** One side of the fin in a box of a picture: chord across from the leading edge, foot at the bottom. */
export function paintFin(g: CanvasRenderingContext2D, c: Scheme, x0: number, y0: number, w: number, h: number, hinge = true) {
  const x = (u: number) => x0 + u * w, y = (v: number) => y0 + (1 - v) * h, poly = (p: P2[], color: string) => { g.fillStyle = color; g.beginPath(); for (const [u, v] of p) g.lineTo(x(u), y(v)); g.fill(); }; g.fillStyle = c.fin === 'solid' ? c.main : c.base; g.fillRect(x0 - PAD, y0 - PAD, w + 2 * PAD, h + 2 * PAD);
  if (c.fin === 'solid') poly([[-0.1, 0.16], [1.1, 0.3], [1.1, 0.37], [-0.1, 0.23]], c.trim); if (c.fin === 'cap') { poly([[-0.1, 0.8], [1.1, 0.72], [1.1, 1.1], [-0.1, 1.1]], c.main); poly([[-0.1, 0.73], [1.1, 0.65], [1.1, 0.69], [-0.1, 0.77]], c.trim); }
  if (c.fin === 'foot') { poly([[0.3, -0.1], [1.1, -0.1], [1.1, 0.17], [0.72, 0.06]], c.main); poly([[-0.1, 0.915], [1.1, 0.895], [1.1, 0.915], [-0.1, 0.935]], c.trim); }
  if (c.fin === 'swoosh') { poly([[-0.1, 0.05], [0.35, 0.05], [1.1, 0.7], [1.1, 1.1], [0.55, 1.1]], c.main); poly([[0.43, 0.05], [0.52, 0.05], [1.1, 0.52], [1.1, 0.61]], c.trim); } if (c.fin === 'bars') for (const [v, color] of [[0.2, c.main], [0.42, c.trim], [0.58, c.main]] as const) poly([[-0.1, v], [1.1, v], [1.1, v + 0.12], [-0.1, v + 0.12]], color);
  if (hinge) { g.fillStyle = 'rgba(30,36,42,.5)'; g.fillRect(x(0.68), y0, 1.5, h); }
}
function paintRow(g: CanvasRenderingContext2D, row: number, s: AircraftSpec, c: Scheme, h: Hull, dress: Dress) {
  const L = s.length, y0 = row * ROW + PAD, hh = ROW - 2 * PAD, X = (d: number) => PAD + d / L * (BODY - 2 * PAD), Y = (deg: number) => y0 + (0.5 - deg / 180) * hh;
  const clip = (x: number, w: number, f: () => void) => { g.save(); g.beginPath(); g.rect(x, row * ROW, w, ROW); g.clip(); f(); g.restore(); };
  clip(0, BODY, () => {
    g.fillStyle = c.base; g.fillRect(0, row * ROW, BODY, ROW);
    paintBody(g, L, c, X, Y);
    // Skin joints.
    g.fillStyle = 'rgba(30,36,42,.13)'; for (let d = L * 0.13; d < L * 0.95; d += L / 11) g.fillRect(X(d), y0, 1, hh);
    // Glass, read off the detailed model so that both agree.
    const look = LOOKS[s.id], turn = (q: Corner) => h.skin.angle(q) * 180 / Math.PI, edge = L > 20 ? 0 : 2;
    const shape = (p: P2[], line: number) => { const ys = p.map(q => Y(q[1])), q = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys)); if (dress.shades) { q.addColorStop(0, '#b3bdc5'); q.addColorStop(0.5, '#7f8b95'); q.addColorStop(1, '#98a3ab'); } else { q.addColorStop(0, '#5d7383'); q.addColorStop(0.45, '#2b3a47'); q.addColorStop(1, '#141c24'); } g.beginPath(); for (const [d, a] of p) g.lineTo(X(d), Y(a)); g.closePath(); g.lineJoin = 'round'; if (line) { g.strokeStyle = '#6d7479'; g.lineWidth = line; g.stroke(); } g.fillStyle = q; g.fill(); };
    for (const p of look.panes) shape(p.at.map((q): P2 => [q[0], Math.min(90, turn(q))]), edge);
    for (const q of look.cabin ?? []) for (let i = 0; i <= Math.round((q.to - q.from) / q.pitch); i++) if (!q.skip?.includes(i)) { const d = q.from + i * q.pitch, y = q.y + (q.rise ?? 0) * (d - q.from), e = (v: number) => Math.sign(v) * Math.abs(v) ** ((q.round ?? 0.9) > 0.95 ? 1 : 0.6); shape(Array.from({ length: 16 }, (_, k): P2 => { const a = k / 8 * Math.PI, x = d + e(Math.cos(a)) * q.w / 2; return [x, h.deg(x, y + e(Math.sin(a)) * q.h / 2)]; }), edge * 0.75); }
  });
  clip(FIN - PAD, SQ + 2, () => paintFin(g, c, FIN, y0, SQ, hh));
  // Cowling: front at the left, underside at the bottom.
  clip(COWL - PAD, W - COWL + PAD, () => {
    g.fillStyle = c.base; g.fillRect(COWL - PAD, row * ROW, 100, ROW); g.fillStyle = c.cowl ?? (s.group === 'Airliners' ? c.main : c.base); g.fillRect(COWL - PAD, row * ROW, 100, ROW * 0.56); g.fillStyle = c.trim; g.fillRect(COWL - PAD, y0 + hh * 0.56, 100, 3); g.fillStyle = c.main; g.fillRect(COWL - PAD, y0 + hh * 0.62, 100, 5);
    if (c.body === 'keel') { g.fillStyle = c.main; g.fillRect(COWL - PAD, row * ROW, 100, ROW); g.fillStyle = c.base; g.fillRect(COWL - PAD, y0 + hh * 0.4, 100, 1.5); }
    g.fillStyle = 'rgba(30,36,42,.35)'; for (const u of [0.12, 0.38, 0.6]) g.fillRect(COWL + u * SQ, y0, 1, hh); const q = g.createLinearGradient(0, y0 + hh * 0.7, 0, y0 + hh); q.addColorStop(0, 'rgba(30,34,40,0)'); q.addColorStop(1, 'rgba(30,34,40,.4)'); g.fillStyle = q; g.fillRect(COWL - PAD, y0 + hh * 0.7, 100, hh * 0.3 + PAD);
  });
}
/** The J in a square, turned an eighth. */
export function paintEmblem(g: CanvasRenderingContext2D, [x, y, w, h]: Box) { g.save(); g.beginPath(); g.rect(x - 2, y - 2, w + 4, h + 4); g.clip(); g.fillStyle = '#1b2320'; g.fillRect(x - 2, y - 2, w + 4, h + 4); g.translate(x + w / 2, y + h / 2); g.rotate(-Math.PI / 4); drawEmblem(g, 0, 0, w / Math.SQRT2); g.restore(); }
/** Wing and tailplane skins in white, tinted where they are used. Leading edge at the left, root at the top. */
function paintSkins(g: CanvasRenderingContext2D) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, ROW); for (const [k, [x, y, w, h]] of Object.entries(SKIN)) {
    if (k === 'boot' || k === 'tail') { g.fillStyle = '#1b1d20'; g.fillRect(x - 2, y + (k === 'boot' ? h * 0.36 : 0), w * 0.065 + 2, h); } if (k === 'metal') { g.fillStyle = '#b4bac0'; g.fillRect(x - 2, y, w * 0.07 + 2, h); }
    g.strokeStyle = 'rgba(40,46,52,.6)'; g.lineWidth = 1.5; for (const [u, a, b] of k === 'tail' ? [[0.64, 0.06, 0.96]] : [[0.72, 0.12, 0.56], [0.75, 0.58, 0.95]]) g.strokeRect(x + u * w, y + a * h, w, (b - a) * h); g.strokeStyle = 'rgba(40,46,52,.16)'; if (k !== 'tail') for (const v of [0.25, 0.5, 0.75]) { g.beginPath(); g.moveTo(x, y + v * h); g.lineTo(x + w * 0.7, y + v * h); g.stroke(); }
  }
  paintEmblem(g, EMBLEM);
  // Its ground carries the same shade as the belly around it.
  { const [x, y, w, h] = REG, c = PAINTS.jacob, at = (deg: number) => y + (REG_AT.high - deg) / (REG_AT.high - REG_AT.low) * h; g.fillStyle = c.main; g.fillRect(x - 2, y - 2, w + 4, h + 4); const q = g.createLinearGradient(0, at(-20), 0, at(-90)); q.addColorStop(0, 'rgba(30,34,40,0)'); q.addColorStop(1, 'rgba(30,34,40,.38)'); g.fillStyle = q; g.fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle = '#e9ebe6'; g.font = 'bold 30px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(REGISTRATION, x + w / 2, y + h / 2 + 1.5, w - 8); }
}

// ---- Shapes ----------------------------------------------------------------------------------------------------------------------

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Triangles for one mesh: position, normal, place in the picture and tint. */
export class Kit {
  /** Half as many facets on everything round, for what is seen from afar. */ coarse = false; private facets(n: number, least: number) { return this.coarse ? Math.max(least, Math.round(n / 2)) : n; }
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; idx: number[] = []; private c = new THREE.Color(); /** Where the plane being built stands. */ at = new THREE.Matrix4(); private n3 = new THREE.Matrix3(); private v = new THREE.Vector3();
  add(g: THREE.BufferGeometry, color: string, uv?: (i: number) => P2) {
    const base = this.pos.length / 3, p = g.attributes.position, n = g.attributes.normal, v = this.v; this.c.set(color); this.n3.setFromMatrix4(this.at);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(this.at); this.pos.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(this.n3); this.nor.push(v.x, v.y, v.z); const [a, b] = uv ? uv(i) : WHITE; this.uv.push(a / W, b / H); this.col.push(this.c.r, this.c.g, this.c.b); }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i)); else for (let i = 0; i < p.count; i++) this.idx.push(base + i); g.dispose();
  }
  /** Skin over rows of points, turned to face away from the middle. `weld` joins the first and last column, `lid` closes the last row. */
  skin(rows: THREE.Vector3[][], color: string, uv?: (j: number, i: number) => P2, weld = false, lid = false) {
    const n = rows[0].length, pos = rows.flatMap(r => r.flatMap(p => [p.x, p.y, p.z])), idx: number[] = []; for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, c = a + n; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    if (lid) { const j = (rows.length - 1) * n; for (let i = 1; i < n - 2; i++) idx.push(j, j + i + 1, j + i); }
    const m = V(0, 0, 0), a = V(0, 0, 0), b = V(0, 0, 0), c = V(0, 0, 0); for (const r of rows) for (const p of r) m.addScaledVector(p, 1 / (rows.length * n)); let vol = 0; for (let i = 0; i < idx.length; i += 3) vol += a.fromArray(pos, idx[i] * 3).sub(m).dot(b.fromArray(pos, idx[i + 1] * 3).sub(m).cross(c.fromArray(pos, idx[i + 2] * 3).sub(m))); if (vol < 0) idx.reverse();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (weld) { const q = g.attributes.normal; for (let j = 0; j < rows.length; j++) { const s = j * n, e = s + n - 1; a.fromBufferAttribute(q, s).add(b.fromBufferAttribute(q, e)).normalize(); q.setXYZ(s, a.x, a.y, a.z); q.setXYZ(e, a.x, a.y, a.z); } }
    this.add(g, color, uv && (i => uv(Math.floor(i / n), i % n)));
  }
  /** Turned shape along x: distance forward and radius, front to back. */
  turned(at: THREE.Vector3, p: P2[], color: string, seg = 12, sy = 1, sz = 1, uv?: (t: number, deg: number) => P2) {
    seg = this.facets(seg, 5); const rows = p.map(([x, r]) => Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * Math.PI * 2; return V(at.x + x, at.y + Math.sin(a) * r * sy, at.z + Math.cos(a) * r * sz); })), l = p[0][0] - p[p.length - 1][0]; this.skin(rows, color, uv && ((j, i) => uv((p[0][0] - p[j][0]) / l, Math.asin(Math.sin(i / seg * Math.PI * 2)) * 180 / Math.PI)), true);
  }
  rod(a: THREE.Vector3, b: THREE.Vector3, r: number, color: string, seg = 6, r2 = r) { seg = this.facets(seg, 3); const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r2, r, d.length(), seg, 1, seg < 5); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())).setPosition(a.clone().addScaledVector(d, 0.5))); this.add(g, color); }
  box(c: THREE.Vector3, w: number, h: number, d: number, color: string, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); g.rotateY(ry); g.translate(c.x, c.y, c.z); this.add(g, color); }
  disc(c: THREE.Vector3, r: number, color: string, back = false, sy = 1) { const g = new THREE.CircleGeometry(r, this.facets(14, 6)); g.scale(1, sy, 1); g.rotateY(back ? -Math.PI / 2 : Math.PI / 2); g.translate(c.x, c.y, c.z); this.add(g, color); }
}

export const RED = '#c4231c', RUBBER = '#1a1b1d', METAL = '#b4b9be', LEG = '#d9dcde', DARK = '#0d0f11', ROPE = '#cdbb8f';
const N = 6, chordAt = (i: number) => (1 - Math.cos((i <= N ? N - i : i - N) / N * Math.PI)) / 2;
const cut = (p: Panel, t: number): Section => ({ le: { x: mix(p.root.le.x, p.tip.le.x, t), y: mix(p.root.le.y, p.tip.le.y, t), z: mix(p.root.le.z, p.tip.le.z, t) }, chord: mix(p.root.chord, p.tip.chord, t), thick: mix(p.root.thick, p.tip.thick, t), up: p.root.up });
function surface(k: Kit, p: Panel, color: string, place?: (u: number, t: number) => P2, ts = [0, 0.5, 1]) {
  if (k.coarse && ts.length > 2) ts = [0, 1]; const rows = ts.map(t => { const r = sectionPoints(cut(p, t), N).map(q => V(q.x, q.y, q.z)); r.push(r[0].clone()); return r; }), end = rows[rows.length - 1], m = end.reduce((a, q) => a.addScaledVector(q, 1 / end.length), V(0, 0, 0)), out = V(0, p.tip.le.y - p.root.le.y, p.tip.le.z - p.root.le.z).normalize();
  // A narrower last row rounds the tip.
  rows.push(end.map(q => V(mix(m.x, q.x, 0.86), mix(m.y, q.y, 0.45), mix(m.z, q.z, 0.45)).addScaledVector(out, p.tip.chord * 0.05))); const all = [...ts, 1]; k.skin(rows, color, place && ((j, i) => place(chordAt(i), all[j])), false, true);
}
/** The J on both sides of the fin, reading the right way round on each: a diamond `r` from middle to corner that follows the skin a little proud of it. */
export function emblem(k: Kit, fin: Panel, r: number, box: Box = EMBLEM, facets = N, u = 0.57, t = 0.6) {
  const m = cut(fin, t), cx = m.le.x - m.chord * u, cy = m.le.y, n = 8, [x0, y0, w, h] = box;
  const skin = (x: number, y: number, side: number) => { const p = sectionPoints(cut(fin, (y - fin.root.le.y) / (fin.tip.le.y - fin.root.le.y)), facets).filter(q => q.z * side > -1e-6).sort((a, b) => a.x - b.x), i = clamp(p.findIndex(q => q.x >= x), 1, p.length - 1), a = p[i - 1], b = p[i]; return side * (Math.abs(mix(a.z, b.z, clamp((x - a.x) / (b.x - a.x || 1)))) + 0.015); };
  for (const side of [-1, 1]) {
    // `i` runs from the left corner to the bottom one and `j` from the left corner to the top one, as seen from this side.
    const pos: number[] = [], idx: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const a = (i + j) / n - 1, b = (j - i) / n, x = cx + side * a * r, y = cy + b * r; pos.push(x, y, skin(x, y, side)); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, c = a + n + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); k.add(g, '#fff', q => { const i = q % (n + 1), j = Math.floor(q / (n + 1)); return [x0 + i / n * w, y0 + (1 - j / n) * h]; });
  }
}
/** The registration on both sides of the dark belly: metres aft of the nose, then degrees up the side. */
/** US registrations never begin with a zero, so this one belongs to nobody. */ export const REGISTRATION = 'N0245J';
export const REG_AT = { from: 8.5, to: 10.25, low: -46, high: -21 };
function registration(k: Kit, h: Hull) {
  const { from, to, low, high } = REG_AT, [x0, y0, w, t] = REG, n = 12, m = 3; for (const side of [-1, 1]) {
    // `i` runs the way it is read, so from the tail forward on the right side.
    const pos: number[] = [], idx: number[] = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) pos.push(...h.point(side > 0 ? mix(to, from, i / n) : mix(from, to, i / n), mix(low, high, j / m), side, 0.012).toArray());
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, c = a + n + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); k.add(g, '#fff', q => [x0 + q % (n + 1) / n * w, y0 + (1 - Math.floor(q / (n + 1)) / m) * t]);
  }
}
const onSkin = ([x, y, w, h]: Box) => (u: number, t: number): P2 => [x + u * w, y + t * h];

/** Blades stand edge on to the wind on a turboprop that has been shut down, and nearly flat across it on a piston engine. */
function propeller(k: Kit, hub: THREE.Vector3, s: AircraftSpec, start: number) {
  const e = s.engines, R = e.prop! / 2, n = e.blades ?? 3, turbine = s.group !== 'Pistons', sr = turbine ? Math.max(0.17, e.r * 0.42) : 0.15, pitch = turbine ? 1.45 : 0.42;
  k.turned(hub, [[sr * 2.1, 0.01], [sr * 1.5, sr * 0.5], [sr * 0.6, sr * 0.9], [-0.05, sr], [-0.14, sr]], turbine ? '#c9ced2' : '#e9e9e6', 12);
  for (let i = 0; i < n; i++) {
    const a = start + i / n * Math.PI * 2, out = V(0, Math.cos(a), Math.sin(a)), side = V(0, -Math.sin(a), Math.cos(a)), row = (t: number, c: number) => { const w = pitch * mix(1, 0.86, t), f = V(Math.sin(w), 0, 0).addScaledVector(side, Math.cos(w)), b = V(Math.cos(w), 0, 0).addScaledVector(side, -Math.sin(w)), o = hub.clone().addScaledVector(out, sr * 0.7 + t * (R - sr * 0.7)), q = c * R; return [f.clone().multiplyScalar(q * 0.5), b.clone().multiplyScalar(q * 0.09), f.clone().multiplyScalar(-q * 0.5), b.clone().multiplyScalar(-q * 0.09), f.clone().multiplyScalar(q * 0.5)].map(v => v.add(o)); };
    const wide = turbine ? 0.19 : 0.15; k.skin([row(0, 0.07), row(0.18, wide * 0.8), row(0.5, wide), row(0.86, wide * 0.86)], '#2a2c2f', undefined, false, false); k.skin([row(0.86, wide * 0.86), row(0.94, wide * 0.7), row(1, wide * 0.3)], '#e8e8e4', undefined, false, true);
  }
  return { R, tip: (i: number, t: number) => { const a = start + i / n * Math.PI * 2; return hub.clone().add(V(0, Math.cos(a) * R * t, Math.sin(a) * R * t)); } };
}
export const streamer = (k: Kit, p: THREE.Vector3, l = 0.5) => { k.box(V(p.x, p.y - l / 2, p.z), 0.012, l, 0.055, RED, 0.5); k.box(V(p.x, p.y - l * 0.55, p.z), 0.024, l * 0.5, 0.02, '#f3e9e6', 0.5); };
function wheel(k: Kit, at: THREE.Vector3, r: number, w: number) {
  const seg = 14, ring = (z: number, q: number) => Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * Math.PI * 2; return V(at.x + Math.cos(a) * q, at.y + Math.sin(a) * q, at.z + z); }), h = w / 2; k.skin([ring(-h * 0.9, r * 0.52), ring(-h, r * 0.8), ring(-h * 0.55, r), ring(h * 0.55, r), ring(h, r * 0.8), ring(h * 0.9, r * 0.52)], RUBBER, undefined, true);
  for (const f of [-1, 1]) { const hub = new THREE.CircleGeometry(r * 0.54, 12); if (f < 0) hub.rotateY(Math.PI); hub.translate(at.x, at.y, at.z + f * h * 0.86); k.add(hub, '#c6cacd'); const cap = new THREE.CircleGeometry(r * 0.17, 8); if (f < 0) cap.rotateY(Math.PI); cap.translate(at.x, at.y, at.z + f * (h * 0.86 + 0.005)); k.add(cap, '#6e7479'); }
}

function nacelle(k: Kit, s: AircraftSpec, side: number, c: Scheme, art: (t: number, deg: number) => P2, dress: Dress) {
  const e = s.engines, L = e.length, r = e.r, at = V(e.x, e.y, side * e.z), f = L / 2, turbine = s.group !== 'Pistons';
  if (e.prop) {
    // A cowling that swells behind the propeller, runs over the wing and closes to a point behind it.
    const st = LOOKS[s.id].nacelle; if (st) k.skin(stationRings(st, 2).map(q => Array.from({ length: 17 }, (_, i) => { const p = ringPoint(q, (i / 16 - 0.25) * Math.PI * 2); return V(at.x + q.x, at.y + p.y, at.z + p.z); })), '#fff', (j, i) => art(j / (stationRings(st, 2).length - 1), 90 - Math.abs(i / 16 - 0.5) * 360), true, true); else k.turned(at, [[f, r * 0.5], [f - L * 0.03, r * 0.72], [f - L * 0.14, r * 0.93], [f - L * 0.34, r], [f - L * 0.55, r * 0.95], [f - L * 0.75, r * 0.74], [f - L * 0.9, r * 0.42], [f - L, 0.03]], '#fff', 14, 1.14, 0.94, art); k.disc(V(at.x + f, at.y, at.z), r * 0.52, DARK, false, 1.14);
    const prop = propeller(k, V(propX(s), e.y, at.z), s, side > 0 ? 0 : 0.25);
    if (!turbine) { for (const q of [-1, 1]) { k.disc(V(at.x + f - 0.02, at.y + 0.02, at.z + q * r * 0.5), r * 0.26, dress.covers ? RED : DARK); } if (dress.covers) streamer(k, V(at.x + f + 0.03, at.y - 0.08, at.z + r * 0.5), 0.35); return; }
    // Intake under the spinner, and a stub exhaust on each side that turns back.
    const lip = V(at.x + f - L * 0.05, at.y - r * 0.78, at.z); k.turned(lip, [[0.02, r * 0.4], [-0.02, r * 0.46], [-L * 0.3, r * 0.4]], c.base, 12, 0.5, 1.15); k.disc(V(lip.x + 0.021, lip.y, lip.z), r * 0.41, dress.covers ? RED : DARK, false, 0.55); if (dress.covers) streamer(k, V(lip.x + 0.05, lip.y - 0.02, lip.z + r * 0.2));
    const big = s.length > 20; if (!big) for (const q of [-1, 1]) { const a = V(at.x + f - L * 0.15, at.y + r * 0.12, at.z + q * r * 0.7), b = V(a.x - r * 0.45, a.y + 0.02, at.z + q * r * 1.18), d = V(b.x - r * 0.62, b.y + 0.02, b.z + q * r * 0.12); k.rod(a, b, r * 0.2, '#a39b90', 9); k.rod(b, d, r * 0.2, '#8f8578', 9, r * 0.21); k.rod(d, V(d.x - 0.015, d.y, d.z), r * 0.17, DARK, 9); if (dress.covers) { k.rod(V(d.x + r * 0.22, d.y, d.z - q * 0.01), V(d.x - 0.05, d.y, d.z), r * 0.245, RED, 9); streamer(k, V(d.x - 0.03, d.y - r * 0.1, d.z)); } }
    // The strap: a sleeve on one blade, tied back to the exhaust.
    if (dress.covers && !big) { const low = (s.engines.blades ?? 4) === 4 ? 2 : 1, a = prop.tip(low, 0.62), b = V(at.x + f - L * 0.15 - r * 0.8, at.y + r * 0.1, at.z + side * r * 1.25); k.rod(prop.tip(low, 0.5), prop.tip(low, 0.66), r * 0.16, RED, 6); k.rod(a, b, 0.022, RED, 4); }
    return;
  }
  const lip = c.base === '#eceded' ? '#c9cdd1' : '#d3d7da'; k.turned(at, [[f * 0.93, r * 0.95], [f * 0.5, r], [-f * 0.3, r * 0.95], [-f * 0.78, r * 0.74]], '#fff', 16, 1, 1, art); k.turned(at, [[f, r * 0.85], [f * 0.985, r * 0.91], [f * 0.93, r * 0.952]], lip, 16); k.turned(at, [[-f * 0.7, r * 0.7], [-f, r * 0.55]], '#8c867d', 14);
  k.disc(V(at.x + f * (dress.covers ? 0.99 : 0.9), at.y, at.z), r * 0.87, dress.covers ? RED : '#1d2023'); k.disc(V(at.x - f * (dress.covers ? 1.005 : 0.94), at.y, at.z), r * 0.57, dress.covers ? RED : DARK, true); if (dress.covers) { streamer(k, V(at.x + f + 0.03, at.y - r * 0.3, at.z), 0.55); streamer(k, V(at.x - f - 0.03, at.y - r * 0.2, at.z), 0.5); }
  if (e.pylon === 'body') { const z = s.fuselage.width * 0.3; surface(k, { name: 'stub', root: { le: { x: at.x + f * 0.55, y: at.y - r * 0.1, z: side * z }, chord: L * 0.62, thick: 0.13, up: { x: 0, y: 1, z: 0 } }, tip: { le: { x: at.x + f * 0.45, y: at.y - r * 0.05, z: side * (e.z - r * 0.8) }, chord: L * 0.56, thick: 0.13, up: { x: 0, y: 1, z: 0 } } }, c.base, undefined, [0, 1]); }
  else k.box(V(at.x - f * 0.45, at.y + r * 1.05, at.z), L * 0.8, r * 0.75, r * 0.2, c.base);
}

function gear(k: Kit, s: AircraftSpec, h: Hull) {
  const g = s.gear, high = s.wing.y > s.fuselage.centreY, under = s.engines.prop && s.engines.z > 1 && Math.abs(s.engines.z - s.track / 2) < 0.6, dual = g.dual ?? s.length > 14.95;
  for (const side of [-1, 1]) {
    const z = side * s.track / 2, w = g.mainR * (dual ? 0.5 : 0.55), wing = s.wing.y + Math.abs(z) * Math.tan(rad(s.wing.dihedral)), body = high && !under, top = under ? s.engines.y - s.engines.r * 0.6 : body ? h.at(h.nx).y - h.at(h.nx).ry * 0.45 : wing;
    // Fixed gear on a high wing comes out of the body as a sprung leg.
    k.rod(V(0, g.mainR, z - side * (dual ? 0 : w * 0.7)), V(body ? 0.1 : 0.04, top, body ? side * h.at(h.nx).rz * 0.7 : z - side * (dual ? 0 : w * 0.7)), g.mainR * (body ? 0.17 : 0.15), LEG, 7);
    if (!body) { k.rod(V(0.02, g.mainR * 1.6, z - side * w * 0.5), V(-g.mainR * 1.5, top, z - side * w * 0.5), g.mainR * 0.07, METAL, 5); const l = Math.min(1.5, Math.max(0.25, s.length * 0.05)), d = Math.max(0.1, (top - g.mainR) * (s.group === 'Pistons' ? 0.32 : 0.5)); k.box(V(0.05, top - d * 0.45, z + side * w * (dual ? 1.7 : 0.9)), l, d, 0.03, '#eceded'); if (under) k.box(V(0.05, top - d * 0.45, z - side * w * 1.7), l, d, 0.03, '#eceded'); }
    for (const x of mainGearX(s)) for (const o of dual ? [-0.62, 0.62] : [0]) wheel(k, V(x, g.mainR, z + o * w * 1.25), g.mainR, w);
  }
  if (s.taildragger) { /* The wheel under the tail hangs that much higher when the body is level. */ const x = s.wheelbase, r = g.noseR, y = r - x * Math.tan(rad(s.taildragger)), a = h.at(h.nx - x); wheel(k, V(x, y, 0), r, r * 0.6); k.rod(V(x, y, r * 0.5), V(x + 0.25, a.y - a.ry * 0.9, 0), 0.04, LEG, 6); return; }
  const x = s.wheelbase, r = g.noseR, d = h.nx - x, foot = h.at(d).y - h.at(d).ry * 0.9, two = g.dual !== false && s.length > 14.95; for (const o of two ? [-1, 1] : [0]) wheel(k, V(x, r, o * r * 0.55), r, r * 0.6);
  if (two) k.rod(V(x, r, 0), V(x - 0.04, foot, 0), r * 0.16, LEG, 7); else { for (const o of [-1, 1]) k.rod(V(x, r, o * r * 0.48), V(x - 0.02, r * 2.2, o * r * 0.36), r * 0.09, LEG, 5); k.rod(V(x - 0.02, r * 2.1, 0), V(x - 0.05, foot, 0), r * 0.17, LEG, 7); }
  if (s.length > 10) { k.rod(V(x - 0.02, r * 2, 0), V(x - 0.55, foot + 0.05, 0), 0.018, METAL, 5); for (const o of [-1, 1]) k.box(V(x - 0.45, foot - 0.1, o * h.at(d).rz * 0.32), 0.9, 0.24, 0.02, '#eceded'); }
}
/** A pair of wheel blocks. */
function chocks(k: Kit, x: number, z: number, r: number, w: number) { for (const f of [-1, 1]) { const g = new THREE.CylinderGeometry(r * 0.4, r * 0.4, w, 3); g.rotateX(Math.PI / 2); g.rotateZ(f > 0 ? Math.PI / 6 : Math.PI / 6); const p = g.toNonIndexed(); p.computeVertexNormals(); g.dispose(); p.translate(x + f * r * 1.12, r * 0.2, z); k.add(p, '#e3ac1c'); } }

/** What the line crew leaves on and around it: windshield cover, chocks, ropes and cones. */
export function dressing(k: Kit, s: AircraftSpec, h: Hull, dress: Dress) {
  if (dress.cloth) { const { foot, roof: r, end } = glassOf(s.id), a = foot - 0.12, b = end + 0.2, n = 14, low = s.wing.y > s.fuselage.centreY ? 4 : -2, rows = Array.from({ length: n + 1 }, (_, i) => { const d = mix(a, b, i / n); return Array.from({ length: 15 }, (_, j) => { const q = mix(low, 180 - low, j / 14), v = h.point(d, q > 90 ? 180 - q : q, q > 90 ? -1 : 1, 0.028 + (i % 2) * 0.012); if (s.wing.y > s.fuselage.centreY && d > r) v.y = Math.min(v.y, s.wing.y + 0.13); return v; }); }); k.skin(rows, dress.cloth); for (const d of [mix(a, b, 0.3), mix(a, b, 0.75)]) for (const q of [-1, 1]) k.rod(h.point(d, low + 2, q, 0.03), h.point(d, -70, q, 0.02), 0.02, '#3a3f44', 4); }
  const w = s.gear.mainR * 1.5; if (s.length <= 25) { if (!s.taildragger) chocks(k, s.wheelbase, 0, s.gear.noseR, s.gear.noseR * 1.6); for (const side of [-1, 1]) chocks(k, 0, side * s.track / 2, s.gear.mainR, w); }
  if (dress.ropes) { const [half, aft] = dress.ropes, slope = Math.tan(rad(s.wing.dihedral)), hole = (x: number, z: number) => { k.box(V(x, 0.03, z), 0.1, 0.05, 0.1, '#6d7276'); return V(x, 0.05, z); }; for (const side of [-1, 1]) { const z = s.wing.strut ? s.span * 0.24 : Math.min(half + 0.25, s.span * 0.36); k.rod(hole(0.3, side * half), V(s.wing.rootLeX - s.wing.rootChord * 0.4, s.wing.y + z * slope - 0.06, side * z), dress.straps ? 0.035 : 0.014, dress.straps ?? ROPE, 4); } k.rod(hole(-aft, 0), V(h.nx - s.length * 0.93, h.at(s.length * 0.93).y - h.at(s.length * 0.93).ry, 0), 0.014, ROPE, 4); }
  if (dress.cones) for (const side of [-1, 1]) { const x = s.wing.rootLeX - 0.4, z = side * (s.span / 2 + 0.9); k.rod(V(x, 0.03, z), V(x, 0.7, z), 0.17, '#e8622a', 9, 0.03); k.rod(V(x, 0.34, z), V(x, 0.48, z), 0.112, '#f1efe9', 9, 0.084); k.box(V(x, 0.02, z), 0.4, 0.04, 0.4, '#e8622a'); }
}
function build(k: Kit, s: AircraftSpec, c: Scheme, row: number, dress: Dress) {
  const h = new Hull(s), L = s.length, y0 = row * ROW + PAD, hh = ROW - 2 * PAD, big = L > 25, seg = k.coarse ? 10 : 20, flat = panels(s), body = (d: number, deg: number): P2 => [PAD + clamp(d / L) * (BODY - 2 * PAD), y0 + (0.5 - deg / 180) * hh], art = (t: number, deg: number): P2 => [COWL + clamp(t) * SQ, y0 + (0.5 - deg / 180) * hh];
  { // Body, with a small dome on the nose. It starts at the keel so that each side reads the picture from bottom to top.
    const ring = (r: Ring, q = 1, x = 0) => Array.from({ length: seg + 1 }, (_, i) => { const a = (i / seg - 0.25) * Math.PI * 2; const p = ringPoint(r, a); return V(r.x + x, r.y + (p.y - r.y) * q, p.z * q); }), f = h.rings[0], rows = [ring(f, 0.05, f.ry * 0.3), ring(f, 0.7, f.ry * 0.2), ...h.rings.map(r => ring(r))];
    k.skin(rows, '#fff', (j, i) => body(h.nx - rows[j][i].x, 90 - Math.abs(i / seg - 0.5) * 360), true, true);
  }
  const skin = s.group === 'Pistons' ? SKIN.light : s.group === 'Turboprops' ? SKIN.boot : SKIN.metal, tint = s.group === 'Jets' || s.group === 'Airliners' ? '#dfe2e5' : c.base, fin = flat.find(p => p.name === 'fin'), onFin = (u: number, t: number): P2 => [FIN + u * SQ, y0 + (1 - t) * hh], T = s.stab.y > s.height * 0.85;
  for (const p of flat) {
    if (p === fin) surface(k, p, '#fff', onFin); else if (p.name.includes('V-tail')) surface(k, p, '#fff', onFin); else if (p.name.includes('wingtip')) surface(k, p, c.body === 'keel' ? c.base : c.main, undefined, [0, 1]); else if (p.name.includes('strut')) surface(k, p, c.base, undefined, [0, 1]);
    else if (p.name.includes('tailplane')) surface(k, p, T ? c.main === '#17181b' ? '#3a3c40' : c.base : c.base, onSkin(s.group === 'Pistons' ? [SKIN.tail[0] + 10, SKIN.tail[1], SKIN.tail[2] - 10, SKIN.tail[3]] : SKIN.tail)); else surface(k, p, tint, onSkin(skin));
  }
  if (fin && c.emblem) { emblem(k, fin, 0.36); registration(k, h); }
  if (fin) { // The fillet in front of the fin, and the fairing where a tailplane sits on top.
    const r = fin.root, q = cut(fin, 0.3), run = Math.min(r.chord * 0.75, L * 0.13); surface(k, { name: 'fillet', root: { le: { x: r.le.x + run, y: r.le.y, z: 0 }, chord: run * 1.3, thick: 0.05, up: r.up }, tip: { le: { x: q.le.x + 0.02, y: q.le.y, z: 0 }, chord: 0.2, thick: 0.1, up: r.up } }, c.base, undefined, [0, 1]);
    if (T) { const w = s.stab.rootChord; k.turned(V(fin.tip.le.x - fin.tip.chord * 0.4, s.stab.y, 0), [[w * 0.75, 0.02], [w * 0.5, w * 0.1], [0, w * 0.13], [-w * 0.55, w * 0.07], [-w * 0.8, 0.02]], c.main, 10, 0.8, 1); }
    k.turned(V(fin.tip.le.x - fin.tip.chord * 0.5, Math.max(s.height, fin.tip.le.y) + 0.04, 0), [[0.07, 0.01], [0.03, 0.05], [-0.03, 0.05], [-0.07, 0.01]], RED, 8);
  }
  if (s.id === 'b350') for (const side of [-1, 1]) { const a = h.at(12.2); surface(k, { name: 'strake', root: { le: { x: h.nx - 11.9, y: a.y - a.ry * 0.55, z: side * a.rz * 0.55 }, chord: 1.7, thick: 0.03, up: { x: 0, y: 0.6, z: side * 0.8 } }, tip: { le: { x: h.nx - 12.7, y: a.y - a.ry * 0.7 - 0.36, z: side * (a.rz * 0.55 + 0.28) }, chord: 0.85, thick: 0.03, up: { x: 0, y: 0.6, z: side * 0.8 } } }, c.base, undefined, [0, 1]); }
  if (s.id === 'c208') k.turned(V(1.7, h.at(4.4).y - h.at(4.4).ry - 0.02, 0), [[2.3, 0.05], [1.9, 0.5], [1.2, 0.72], [-1.8, 0.72], [-2.8, 0.45], [-3.4, 0.05]], c.base, 14, 0.42, 1);
  // The wing passes under or over the body in a rounded fairing.
  if (!big && s.group !== 'Pistons' && s.wing.y < s.fuselage.centreY) { const w = s.wing.rootChord * 0.72, r = h.at(h.nx - s.wing.rootLeX + w * 0.7), low = r.y - r.ry; k.turned(V(s.wing.rootLeX - w * 0.72, low + 0.2, 0), [[w, 0.05], [w * 0.8, r.rz * 0.72], [w * 0.4, r.rz * 0.98], [-w * 0.5, r.rz * 0.98], [-w * 0.9, r.rz * 0.6], [-w * 1.1, 0.05]], c.body === 'half' || c.body === 'sweep' || c.body === 'keel' ? c.main : c.base, 14, 0.36, 1); }
  gear(k, s, h);
  if (s.engines.z) for (const side of [-1, 1]) nacelle(k, s, side, c, art, dress);
  else {
    const e = s.engines, r = h.at(0.42), hub = V(h.nx - 0.02, r.y + r.ry * 0.05, 0), p = propeller(k, hub, s, s.group === 'Pistons' ? 1.35 : s.id === 'pc12' ? 0 : 0.2), turbine = s.group !== 'Pistons', col = dress.covers ? RED : DARK;
    for (const q of turbine ? [0] : [-1, 1]) { const w = turbine ? 0.27 : 0.15, x = h.nx - 0.24, g = V(x, r.y + (turbine ? -r.ry * 0.52 : r.ry * 0.12), q * r.rz * 0.55); k.turned(g, [[0.05, w * 0.94], [0.03, w * 1.08], [-0.3, w * 0.9]], c.base, 12, turbine ? 0.42 : 0.72, 1); k.disc(V(x + 0.051, g.y, g.z), w * 0.95, col, false, turbine ? 0.42 : 0.72); if (dress.covers) streamer(k, V(x + 0.09, g.y - 0.04, g.z + w * 0.5), 0.36); }
    if (turbine) for (const q of s.id === 'c208' ? [1] : [-1, 1]) { const d = s.id === 'c208' ? 1.2 : 0.95, a = h.point(d, -18, q, -0.1), b = V(a.x - 0.28, a.y - 0.05, a.z + q * 0.3), t = V(b.x - 0.5, b.y - 0.08, b.z + q * 0.03); k.rod(a, b, 0.12, '#a39b90', 9); k.rod(b, t, 0.12, '#8f8578', 9, 0.13); k.rod(t, V(t.x - 0.015, t.y, t.z), 0.1, DARK, 9); if (dress.covers) { k.rod(V(t.x + 0.12, t.y, t.z), V(t.x - 0.05, t.y, t.z), 0.15, RED, 9); streamer(k, t); if (q > 0) { k.rod(p.tip(1, 0.5), p.tip(1, 0.66), 0.09, RED, 6); k.rod(p.tip(1, 0.6), b, 0.02, RED, 4); } } } void e;
  }
  // Aerials, wingtip lights.
  const l = glassOf(s.id).roof; for (const [d, t] of [[l + L * 0.07, 0.26], [L * 0.52, 0.2]]) if (!big && !(dress.cloth && d < l + L * 0.2)) { const a = h.point(d, 90, 1, -0.03); surface(k, { name: 'aerial', root: { le: { x: a.x, y: a.y, z: 0 }, chord: 0.24, thick: 0.1, up: { x: 0, y: 0, z: 1 } }, tip: { le: { x: a.x - 0.14, y: a.y + t, z: 0 }, chord: 0.11, thick: 0.1, up: { x: 0, y: 0, z: 1 } } }, '#eceded', undefined, [0, 1]); }
  const tiny = clamp(s.span / 14, 1, 3); for (const p of flat) if (p.name.endsWith(s.wing.winglet ? 'wingtip' : ' wing')) { const o = p.tip.le; k.turned(V(o.x - 0.03, o.y, o.z), [[0.05, 0.01], [0.02, 0.025], [-0.07, 0.02]].map(([a, b]): P2 => [a * tiny, b * tiny]), p.name.startsWith('left') ? '#c22a22' : '#1f9a55', 6); }
  dressing(k, s, h, dress);
}

// ---- On the airport ----------------------------------------------------------------------------------------------------------------

/** A stretch of ramp in airport coordinates. */ export interface Area { x0: number; x1: number; z0: number; z1: number }
interface One { p: Parked; /** Index range in its line's mesh. */ from: number; count: number; /** The same with less detail, for when it is far off. */ far: number; less: number; /** Where the indices of its shadow start. */ quad: number }
const hullOf = (p: P2[]) => { const q = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (r: P2[]) => { const o: P2[] = []; for (const c of r) { while (o.length > 1) { const [a, b] = o.slice(-2); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break; o.pop(); } o.push(c); } o.pop(); return o; }; return [...half(q), ...half(q.reverse())]; };

export class ParkedPlanes {
  readonly root = new THREE.Group(); /** Paint and plain colours for everything here. */ readonly paint: THREE.MeshStandardMaterial; private lines = new Map<Line, { mesh: THREE.Mesh; index: Uint32Array; planes: One[] }>(); private shade: THREE.Mesh; private shadeAt: Uint16Array; private paper = document.createElement('canvas'); private tex: THREE.CanvasTexture; /** Metres across each plane's square of the shadow picture. */ private sizes: number[] = [];
  constructor(private ground: (x: number, z: number) => number, private list = PARKED) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; paintSkins(g); const rows = new Map<string, number>(), kits = new Map<Line, Kit>(), ones = new Map<Line, One[]>();
    list.forEach((p, i) => {
      const s = specOf(p.type), scheme: Scheme = PAINTS[p.paint], key = `${p.type} ${p.paint} ${!!p.shades}`; let row = rows.get(key); if (row === undefined) { row = rows.size + 1; if ((row + 1) * ROW > H) throw new Error('No room for another paint scheme: share one, or make the picture taller.'); rows.set(key, row); paintRow(g, row, s, scheme, new Hull(s), p); }
      const k = kits.get(p.line) ?? new Kit(), o = ones.get(p.line) ?? []; kits.set(p.line, k); ones.set(p.line, o); const from = k.idx.length; k.at.makeRotationFromEuler(new THREE.Euler(0, p.yaw, pitchOf(p, ground))).setPosition(p.x, ground(p.x, p.z), p.z); if (s.taildragger) { /* Sits on its tail wheel. */ const t = rad(s.taildragger); k.at.multiply(new THREE.Matrix4().makeRotationZ(t).setPosition(Math.sin(t) * s.gear.mainR, s.gear.mainR * (1 - Math.cos(t)), 0)); } build(k, s, scheme, row, p); const far = k.idx.length; k.coarse = true; build(k, s, scheme, row, p); k.coarse = false; o.push({ p, from, count: far - from, far, less: k.idx.length - far, quad: i * SIDES * 3 }); this.sizes.push(Math.max(s.span, s.length) + 2 * s.height + 4);
    });
    const map = new THREE.CanvasTexture(c); map.onUpdate = () => { c.width = c.height = 1; }; /* On the graphics chip now, so the canvas gives its memory back. */ map.colorSpace = THREE.SRGBColorSpace; map.flipY = false; map.anisotropy = 4; const mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.36, metalness: 0.04 }); mat.userData.finish = 'paint'; this.paint = mat;
    for (const [line, k] of kits) { const q = new THREE.BufferGeometry(), index = new Uint32Array(k.idx); for (const [n, a, m] of [['position', k.pos, 3], ['normal', k.nor, 3], ['uv', k.uv, 2], ['color', k.col, 3]] as const) q.setAttribute(n, new THREE.Float32BufferAttribute(a, m)); /* Room for each plane once, in full: write() fills it. */ q.setIndex(new THREE.BufferAttribute(new Uint32Array(ones.get(line)!.reduce((n, o) => n + o.count, 0)), 1)); q.computeBoundingSphere(); const mesh = new THREE.Mesh(q, mat); mesh.name = `parked ${line}`; this.lines.set(line, { mesh, index, planes: ones.get(line)! }); this.root.add(mesh); }
    // Shadows are a picture on the ground: these planes don't move, and it is drawn again when the sun has.
    this.paper.width = this.paper.height = SHADE * GRID; this.tex = new THREE.CanvasTexture(this.paper); this.tex.flipY = false; const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    list.forEach((_, i) => { for (let k = 0; k < SIDES; k++) { pos.push(0, 0, 0); uv.push(0, 0); if (k > 1) idx.push(i * SIDES, i * SIDES + k, i * SIDES + k - 1); else idx.push(0, 0, 0); } });
    this.shadeAt = new Uint16Array(idx); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(new THREE.BufferAttribute(this.shadeAt.slice(), 1)); this.shade = new THREE.Mesh(q, new THREE.MeshBasicMaterial({ color: '#14213a', map: this.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); (this.shade.material as THREE.Material).onBeforeCompile = m => { Object.assign(m.uniforms, { tCast: { value: this.casts.target.texture }, hard: this.hard, tSnow: SNOW.tSnow, snowK: SNOW.snowK, snowR: SNOW.snowR, snowW: SNOW.snowW });
      // On snow it lies on top. The layer's outer rim runs down to the ground, and so does this.
      m.vertexShader = m.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSnow; uniform vec4 snowK, snowR, snowW;').replace('#include <begin_vertex>', `#include <begin_vertex>
      if (snowK.x > .5) { vec2 W = (modelMatrix * vec4(position, 1.)).xz, rim = min(W - snowW.xy, snowW.zw - (W - snowW.xy)); transformed.y += textureLod(tSnow, (W - snowR.xy) * snowR.zw, 0.).r * smoothstep(.2, 5., min(rim.x, rim.y)); }`);
      m.fragmentShader = m.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tCast; uniform float hard;')
      // Soft shade from the sky and the sharp shadow of the sun, one through the other. The edge of a shadow is a few centimetres wide.
      .replace('#include <map_fragment>', `float lit = 1.; if (hard > .02) { vec2 e = vec2(.45, .45) / ${(SHARP * GRID).toFixed(1)}; lit -= .5 * hard * .5 * (texture2D(tCast, vMapUv + e).r + texture2D(tCast, vMapUv - e).r); } diffuseColor.a *= 1. - (1. - texture2D(map, vMapUv).a * (1. - .43 * hard)) * lit;`); }; this.soft(); this.shade.name = 'parked shadows'; this.shade.renderOrder = -1; this.root.add(this.shade); this.trim(0, list.length); this.write();
  }
  /** Lay each plane's shadow on an outline with eight sides that fits it closely. A full square would be mostly empty, and a phone pays for every empty pixel of it. */
  private trim(from: number, to: number, lean = new THREE.Vector2()) {
    const at = this.shade.geometry.attributes.position as THREE.BufferAttribute, uv = this.shade.geometry.attributes.uv as THREE.BufferAttribute, far = new Float32Array(SIDES), D = Array.from({ length: SIDES }, (_, k) => [Math.cos(k * Math.PI * 2 / SIDES), Math.sin(k * Math.PI * 2 / SIDES)]);
    for (const { mesh, index, planes } of this.lines.values()) for (const o of planes) {
      const i = this.list.indexOf(o.p); if (i < from || i >= to) continue; const p = o.p, h = this.sizes[i] / 2, q = mesh.geometry.attributes.position.array, y0 = this.ground(p.x, p.z); far.fill(0);
      for (let n = o.from; n < o.from + o.count; n++) { const v = index[n] * 3, x = q[v] - p.x, z = q[v + 2] - p.z, up = Math.max(q[v + 1] - y0, 0), a = x - lean.x * up, b = z - lean.y * up; for (let k = 0; k < SIDES; k++) { const [c, d] = D[k], l = Math.max(x * c + z * d + SOFT, a * c + b * d + 0.4); if (l > far[k]) far[k] = l; } }
      // Never past its own square of the picture, where the next plane begins.
      for (let k = 0; k < SIDES; k += 2) far[k] = Math.min(far[k], h); for (let k = 1; k < SIDES; k += 2) far[k] = Math.min(far[k], (far[k - 1] + far[(k + 1) % SIDES]) * Math.SQRT1_2);
      for (let k = 0; k < SIDES; k++) { const [c, d] = D[k], l = far[k], s = (far[(k + 1) % SIDES] - l * Math.cos(Math.PI * 2 / SIDES)) / Math.sin(Math.PI * 2 / SIDES), x = c * l - d * s, z = d * l + c * s, n = i * SIDES + k; at.setXYZ(n, p.x + x, this.ground(p.x + x, p.z + z) + 0.03, p.z + z); uv.setXY(n, (i % GRID + 0.5 + x / h / 2) / GRID, (Math.floor(i / GRID) + 0.5 + z / h / 2) / GRID); }
    }
    at.needsUpdate = uv.needsUpdate = true;
  }
  /** Follow the sun in bigger steps and draw one plane a frame. */ thrift = false;
  private sun = new THREE.Vector3(); private next = 0; private hard = { value: 0 }; private readonly tint = new THREE.Color('#0d1119'); private casts = new Casts();
  /**
   * Follow the sun. `hard` is how clear its shadows are, 0 to 1; without it only the soft shade underneath is left. `day` is 1 in
   * daylight and 0 at night. A few planes are drawn each frame, unless `now` asks for all of them at once.
   */
  look(r: THREE.WebGLRenderer, sun: THREE.Vector3, hard: number, day: number, now: boolean) {
    (this.shade.material as THREE.MeshBasicMaterial).color.copy(this.tint).multiplyScalar(0.08 + 0.92 * day); this.hard.value = hard;
    if (hard > 0.02 && (now || this.next === Infinity && this.sun.angleTo(sun) > (this.thrift ? 0.04 : 0.02) || !this.sun.lengthSq())) { this.next = 0; this.sun.copy(sun); }
    if (this.next === Infinity || !this.sun.lengthSq()) return; const end = now ? this.list.length : Math.min(this.list.length, this.next + (this.thrift ? 1 : 3));
    this.casts.draw(r, this.sun, this.list, this.sizes, this.lines.values(), this.next, end, this.ground); this.trim(this.next, end, this.casts.lean.value); this.next = end === this.list.length ? Infinity : end;
  }
  /** The soft shade underneath, which stays the same all day: the blurred shadow of a shape drawn far off the picture, which works in every browser, unlike a filter. */
  private soft() {
    const g = this.paper.getContext('2d')!, known = new Map<string, ReturnType<typeof collisionParts>>();
    this.list.forEach((p, i) => {
      const f = SHADE / this.sizes[i], ox = (i % GRID + 0.5) * SHADE, oy = (Math.floor(i / GRID) + 0.5) * SHADE, c = Math.cos(p.yaw), n = Math.sin(p.yaw), parts = known.get(p.type) ?? known.set(p.type, collisionParts(specOf(p.type)).filter(q => !q.name.includes('propeller'))).get(p.type)!; g.save(); g.beginPath(); g.rect(ox - SHADE / 2 + 1, oy - SHADE / 2 + 1, SHADE - 2, SHADE - 2); g.clip();
      g.shadowColor = 'rgba(255,255,255,0.42)'; g.shadowBlur = f * 2.2; g.shadowOffsetX = FARAWAY; g.translate(-FARAWAY, 0); g.beginPath(); for (const q of parts) { hullOf(q.points.map(v => [ox + (v.x * c + v.z * n) * f, oy + (-v.x * n + v.z * c) * f])).forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); } g.fill(); g.restore();
    });
    this.tex.needsUpdate = true;
  }
  /** Those that are there now. */ standing: Parked[] = [];
  /** Far enough from the camera to be drawn with less detail. */ private distant = new Set<Parked>();
  /** Sort them by how far they are from `x`, `z`: past `reach` metres, with a margin before one changes back. */
  sort(x: number, z: number, reach: number) { let changed = false; for (const p of this.list) { const was = this.distant.has(p), is = Math.hypot(p.x - x, p.z - z) > (was ? reach - 10 : reach); if (is === was) continue; changed = true; if (is) this.distant.add(p); else this.distant.delete(p); } if (changed) this.write(); }
  /** Drawn by something else for now. Their shadows stay. */ private away = new Set<Parked>();
  /** Leave the drawing of these planes to someone else. */ yield(list: Set<Parked>) { this.away = new Set(list); this.write(); }
  /** Leave out planes that would stand in a job's way. `seed` decides who is visiting. */
  clear(busy: Area[], hidden: Line[] = [], seed = 0, tight: Area[] = busy) {
    this.standing = this.list.filter(p => { const { x, z } = p, s = specOf(p.type), reach = Math.max(s.span, s.length) / 2; return !(hidden.includes(p.line) || p.sometimes && seed % 2 || (p.snug ? tight : busy).some(a => Math.hypot(Math.max(0, a.x0 - x, x - a.x1), Math.max(0, a.z0 - z, z - a.z1)) < reach + (p.snug ? 1 : 3))); }); this.write();
  }
  private write() {
    const shade: number[] = [], here = new Set(this.standing);
    for (const { mesh, index, planes } of this.lines.values()) {
      const at = mesh.geometry.index!, out = at.array as Uint32Array; let n = 0;
      for (const o of planes) if (here.has(o.p)) { shade.push(...this.shadeAt.subarray(o.quad, o.quad + SIDES * 3)); if (this.away.has(o.p)) continue; const [a, l] = this.distant.has(o.p) ? [o.far, o.less] : [o.from, o.count]; out.set(index.subarray(a, a + l), n); n += l; }
      at.needsUpdate = true; mesh.geometry.setDrawRange(0, n); mesh.visible = n > 0;
    }
    const q = this.shade.geometry.index!; (q.array as Uint16Array).set(shade); q.needsUpdate = true; this.shade.geometry.setDrawRange(0, shade.length); this.shade.visible = shade.length > 0;
  }
}
/** Pixels across each plane's square in the picture of soft shade, squares in a row, and pixels across a square of the sharp one. */ const SHADE = 100, GRID = 7, FARAWAY = 5000, SHARP = 342, /** Corners of a shadow's outline. */ SIDES = 8, /** How far the soft shade reaches past the plane, in metres. */ SOFT = 2.6;
/**
 * The shadows that the sun throws from the parked planes, in their true shape: each plane is flattened onto the ground along the sunlight and drawn
 * into its own square of one picture. That is done by the graphics chip, and only when the sun has moved.
 */
class Casts {
  readonly target = new THREE.WebGLRenderTarget(SHARP * GRID, SHARP * GRID, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2 });
  private eye = new THREE.OrthographicCamera(); private room = new THREE.Scene(); private to = { value: new THREE.Vector4() }; readonly lean = { value: new THREE.Vector2() }; private shapes = new Map<THREE.BufferGeometry, THREE.BufferGeometry>(); private was = new THREE.Color();
  private flat = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: { to: this.to, lean: this.lean }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, vertexShader: 'uniform vec4 to; uniform vec2 lean; void main() { gl_Position = vec4((position.xz - lean * max(position.y - to.y, 0.) - to.xz) * to.w, .5, 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(1.); }' }));
  /** One plane at a time, finer than it is kept, so that the edges come out smooth. */ private fine = new THREE.WebGLRenderTarget(SHARP * 2, SHARP * 2, { format: THREE.RedFormat, depthBuffer: false, samples: 4, minFilter: THREE.LinearFilter });
  private page = new THREE.Scene(); private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: this.fine.texture } }, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, .5, 1.); }', fragmentShader: `uniform sampler2D t; varying vec2 u; void main() { vec2 e = vec2(1., -1.) / ${(SHARP * 2).toFixed(1)}; gl_FragColor = vec4((texture2D(t, u + e.xx).r + texture2D(t, u + e.xy).r + texture2D(t, u + e.yx).r + texture2D(t, u + e.yy).r) * .25); }` }));
  constructor() { this.flat.frustumCulled = this.quad.frustumCulled = false; this.room.add(this.flat); this.page.add(this.quad); }
  draw(r: THREE.WebGLRenderer, sun: THREE.Vector3, list: Parked[], sizes: number[], lines: Iterable<{ mesh: THREE.Mesh; index: Uint32Array; planes: One[] }>, from: number, to: number, ground: (x: number, z: number) => number) {
    const up = Math.max(0.05, sun.y), long = Math.min(1, 1.1 * up / (Math.hypot(sun.x, sun.z) + 1e-6)) / up; /* A low sun would throw them out of the picture, so they stop growing there. */ this.lean.value.set(sun.x * long, sun.z * long);
    const before = r.getRenderTarget(), auto = r.autoClear, alpha = r.getClearAlpha(), t = this.target; r.getClearColor(this.was); r.autoClear = false; r.setClearColor('#000', 0); t.scissorTest = true;
    for (const { mesh, index, planes } of lines) for (const o of planes) {
      const i = list.indexOf(o.p); if (i < from || i >= to) continue; let g = this.shapes.get(mesh.geometry); if (!g) { g = new THREE.BufferGeometry(); g.setAttribute('position', mesh.geometry.attributes.position); g.setIndex(new THREE.BufferAttribute(index, 1)); this.shapes.set(mesh.geometry, g); }
      g.setDrawRange(o.from, o.count); this.flat.geometry = g; this.to.value.set(o.p.x, ground(o.p.x, o.p.z), o.p.z, 2 / sizes[i]); const x = (i % GRID) * SHARP, y = Math.floor(i / GRID) * SHARP; t.viewport.set(x, y, SHARP, SHARP); t.scissor.set(x + 2, y + 2, SHARP - 4, SHARP - 4);
      r.setRenderTarget(this.fine); r.clear(true, false, false); r.render(this.room, this.eye); r.setRenderTarget(t); r.render(this.page, this.eye);
    }
    r.setRenderTarget(before); r.autoClear = auto; r.setClearColor(this.was, alpha);
  }
}
