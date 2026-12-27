import * as THREE from 'three';
import { ringAngle, ringPoint, stationRings, type AircraftSpec, type Station } from '../../engine/index.ts';
import { V, finish, chrome, dark, lathe, lip, loft, mesh, metal, paint, surface, type Curve } from './parts.ts';

export interface Prop {
  /** Widest part of a blade, as a share of the propeller's diameter. */ chord?: number;
  /** Where along the blade it is widest, 0 to 1. */ belly?: number;
  /** Width at the tip as a share of the widest part. Small is a pointed tip. */ tip?: number;
  /** Backward curve of the tip, as a share of the diameter. */ sweep?: number;
  color?: string; tips?: string; /** Bands of the tip colour round each blade, as [from, to] shares of its length, instead of a painted tip. */ bands?: [number, number][]; /** Spinner radius and length. */ spinner?: [r: number, length: number]; spinnerColor?: string; /** Long conical spinner instead of a rounded one. */ pointed?: boolean;
  /** First blade's angle from straight up, in degrees. The engine's `held` goes before it. */ park?: number; /** Blades turned edge-on to the wind, as free-turbine engines leave them. */ feathered?: boolean;
}
/** Nacelle stations, back to front or front to back: metres forward of the engine's centre, then bottom, top and width about that centre, as for a fuselage. */
export type NacelleStation = Station;
export interface Fan { blades?: number; /** Shape of the outside, front to back, as shares of half the length and of the radius. */ cowl?: Curve; /** Flattens the bottom, as on the 737: share of the radius cut off. */ flat?: number; lipColor?: string; color?: string; nozzle?: Curve; plug?: Curve; /** Blades of dark carbon fibre with a bare metal edge. */ carbon?: boolean; /** White swirl on the spinner. */ swirl?: boolean; /** Pylon: length, height or reach, thickness, and how far aft of the centre it sits. */ pylon?: { l: number; t: number; x: number; sweep?: number } }

/** Twisted, tapered blade standing up from the hub. */
function bladeGeo(R: number, r0: number, p: Prop, dir: number) {
  const n = 10, chord = (p.chord ?? 0.07) * 2 * R, belly = p.belly ?? 0.55, tip = p.tip ?? 0.6, rings: THREE.Vector3[][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = r0 + (R - r0) * t, root = Math.min(1, t / 0.18), w = chord * (t < belly ? 0.42 + 0.58 * Math.sin((t / belly) * Math.PI / 2) : 1 - (1 - tip) * ((t - belly) / (1 - belly)) ** 2) * (i === n ? 0.72 : 1), th = Math.max(0.012 * R, (0.055 * (1 - t) + 0.012) * R * 0.9) * (i === n ? 0.5 : 1);
    // Fine at the tip, coarse at the root. Feathered blades stand nearly in line with the wind.
    const a = (p.feathered ? 1.45 - 0.35 * t : 0.95 - 0.6 * t) * dir, back = (p.sweep ?? 0) * 2 * R * Math.max(0, (t - 0.55) / 0.45) ** 2, ring: THREE.Vector3[] = [];
    for (let j = 0; j < 12; j++) { const b = (j / 12) * Math.PI * 2, c = Math.cos(b) * (root * w + (1 - root) * th * 1.5) / 2 - back, h = Math.sin(b) * (root * th * (0.7 + 0.3 * Math.cos(b)) + (1 - root) * th * 1.5) / 2; ring.push(V(h * Math.cos(a) + c * Math.sin(a), y, c * Math.cos(a) - h * Math.sin(a))); }
    rings.push(ring);
  }
  return rings;
}
export function propeller(s: AircraftSpec, p: Prop) {
  const e = s.engines, g = new THREE.Group(), dir = e.pusher ? -1 : 1, R = e.prop! / 2, [sr, sl] = p.spinner ?? [Math.max(0.16, e.r * 0.42), Math.max(0.3, e.r * 0.8)], col = paint(p.color ?? '#23262a', 0.45, 0.2), tips = paint(p.tips ?? '#eeeee8', 0.5, 0), rings = bladeGeo(R, sr * 0.5, p, dir), k = rings.length - 2;
  const cut = rings[k].map((q, i) => q.clone().lerp(rings[k - 1][i], 0.25)), main = loft([...rings.slice(0, k), cut], 'none'), end = loft([cut, ...rings.slice(k)], 'last'), n = e.blades ?? 3;
  /* A blade from one share of its length to another. */ const part = (a: number, b: number) => { const at = (t: number) => { const i = Math.min(k, Math.floor(t * (k + 1))), u = t * (k + 1) - i; return rings[i].map((q, j) => q.clone().lerp(rings[i + 1][j], u)); }, l = [at(a)]; for (let i = 1; i <= k; i++) if (i / (k + 1) > a + 1e-4 && i / (k + 1) < b - 1e-4) l.push(rings[i]); return loft([...l, b >= 1 ? rings[k + 1] : at(b)], b >= 1 ? 'last' : 'none'); };
  const cuts = [0, ...(p.bands ?? []).flat(), 1], pieces = p.bands ? cuts.slice(1).map((b, i) => [part(cuts[i], b), i % 2 ? tips : col] as const) : [[main, col], [end, tips]] as const;
  for (let i = 0; i < n; i++) { const h = new THREE.Group(); for (const [g, m] of pieces) h.add(mesh(g, m)); h.rotation.x = (i / n) * Math.PI * 2 + (e.held ?? p.park ?? 17) * Math.PI / 180; g.add(h); }
  // Ogive spinner, open ends towards the cowling.
  const pts: Curve = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([sl * 0.8 - sl * t, Math.max(0.001, sr * (p.pointed ? 1 - (1 - t) ** 1.75 : Math.sin(Math.acos(Math.max(0, 1 - t) ** 1.25)) ** 0.9))]); }
  const spin = mesh(lathe(pts, 28), p.spinnerColor ? paint(p.spinnerColor, 0.3, 0.1) : polish), back = mesh(lathe([[-sl * 0.2, sr], [-sl * 0.2, 0.001]], 28), dark); const q = new THREE.Group(); q.add(spin, back); if (e.pusher) q.rotation.y = Math.PI; g.add(q);
  return g;
}
/** Nacelle skinned from stations. Everything is relative to the engine's centre. */
export const nacelle = (st: NacelleStation[], mat: THREE.Material) => mesh(loft(stationRings(st, 5).map(r => Array.from({ length: 28 }, (_, i) => { const p = ringPoint(r, (i / 28) * Math.PI * 2); return V(r.x, p.y, p.z); })), 'both'), mat);

/** The same in two colours: another one over the top down to the height `y` [front, back], with a thin line below it. One skin, cut along the paint line: a second skin on top of the first let it show through in specks. */
export function nacelleTwo(st: NacelleStation[], top: { color: string; y: [number, number]; line?: string }, below: THREE.Material) {
  const rings = stationRings(st, 5), x0 = rings[0].x, x1 = rings.at(-1)!.x, g = new THREE.Group(), T = 14, B = 14, pos: number[] = [], sets: number[][] = [[], [], []], all: number[] = [];
  for (const r of rings) {
    const e = top.y[0] + (top.y[1] - top.y[0]) * ((r.x - x0) / (x1 - x0)) ** 1.6, [a, b, c] = [e, e - 0.03, e - 0.06].map(y => ringAngle(r, y)), P = Math.PI, angles = [...Array.from({ length: T + 1 }, (_, i) => a + (P - 2 * a) * i / T), P - b, ...Array.from({ length: B + 1 }, (_, i) => P - c + (P + 2 * c) * i / B), 2 * P + b];
    for (const t of angles) { const p = ringPoint(r, t); pos.push(r.x, p.y, p.z); }
  }
  // Quad i lies between corners i and i + 1: the top, a gap, the line, the underside, the line, a gap.
  const of = (i: number) => (i < T ? 0 : i === T + 1 || i === T + 2 + B ? 1 : 2), m = T + B + 4, ahead = x0 > x1;
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < m; i++) { const q = j * m + i, w = j * m + (i + 1) % m, u = q + m, v = w + m, f = ahead ? [q, w, u, w, v, u] : [q, u, w, w, u, v]; sets[of(i)].push(...f); all.push(...f); }
  // Both ends, flat.
  for (const [k, l] of [[0, 0], [1, (rings.length - 1) * m]]) for (let i = 1; i < m - 1; i++) { const f = ahead !== !!k ? [l, l + i + 1, l + i] : [l, l + i, l + i + 1]; sets[2].push(...f); }
  const whole = surface(pos, all).attributes.normal;
  // Each colour takes only the corners it needs. The light runs on across the paint line, because all share the normals of the whole.
  sets.forEach((idx, k) => { const at = new Map<number, number>(), p: number[] = [], nn: number[] = [], id = idx.map(i => { let q = at.get(i); if (q === undefined) { at.set(i, q = at.size); p.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); nn.push(whole.getX(i), whole.getY(i), whole.getZ(i)); } return q; }), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); geo.setIndex(id); g.add(mesh(geo, k === 0 ? paint(top.color) : k === 1 && top.line ? paint(top.line) : below)); });
  return g;
}

/** The open bottom of a nacelle between two gear doors: x from and to, and half its width, all measured from the nacelle's own middle. */
export function nacelleWell(st: NacelleStation[], x0: number, x1: number, half: number, at: THREE.Vector3, mat: THREE.Material) {
  const rings = stationRings(st, 6), n = 8, m = 10, pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n; let r = rings[0]; for (const q of rings) if (Math.abs(q.x - x) < Math.abs(r.x - x)) r = q; let a = 0, b = Math.PI / 2; for (let k = 0; k < 14; k++) { const t = (a + b) / 2; if (Math.abs(ringPoint(r, -Math.PI / 2 + t).z) < Math.min(half, r.rz * 0.9)) a = t; else b = t; }
    for (let j = 0; j <= m; j++) { const p = ringPoint(r, -Math.PI / 2 + a * (j / m * 2 - 1)); pos.push(x + at.x, p.y + at.y - 0.008, p.z + at.z); }
    if (i) for (let j = 0; j < m; j++) { const q = (i - 1) * (m + 1) + j, w = q + m + 1; idx.push(q, w, q + 1, q + 1, w, w + 1); }
  }
  const g = surface(pos, idx); if (g.attributes.normal.getY(m / 2) > 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); g.computeVertexNormals(); }
  const q = mesh(g, mat); q.castShadow = false; return q;
}
/** Fan and spinner as seen down an intake, facing forward. */
export function fanFace(r: number, n = 24) {
  const g = new THREE.Group(), geo = loft(bladeGeo(r * 0.98, r * 0.2, { chord: 1.75 / n, belly: 0.75, tip: 0.95 }, 1), 'last'); for (let i = 0; i < n; i++) { const q = mesh(geo, fanMetal); q.castShadow = false; q.rotation.x = (i / n) * Math.PI * 2; g.add(q); }
  g.add(mesh(lathe([[r * 0.42, 0.001], [r * 0.34, r * 0.09], [r * 0.15, r * 0.2], [-r * 0.05, r * 0.24]], 20), spinnerDark)); return g;
}
export function turbofan(s: AircraftSpec, f: Fan, side: number, white: THREE.Material, cowlPaint: THREE.Material) {
  const e = s.engines, g = new THREE.Group(), L = e.length / 2, r = e.r, sc = (c: Curve): Curve => c.map(([x, q]) => [x * L, q * r]), add = (geo: THREE.BufferGeometry, m: THREE.Material) => { const q = mesh(geo, m); g.add(q); return q; };
  const flat = (q: THREE.Mesh) => { if (!f.flat) return q; const p = q.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i), k = Math.max(0, Math.min(1, (x / L + 0.3) / 0.8)), lim = -r * (1 - f.flat! * k); if (y < lim * 0.55) p.setY(i, lim * 0.55 + (y - lim * 0.55) * (1 - f.flat! * k * 1.6)); const z = p.getZ(i); if (y < 0) p.setZ(i, z * (1 + f.flat! * k * 0.35 * Math.min(1, -y / r * 1.6))); } q.geometry.computeVertexNormals(); return q; };
  const cowl = f.cowl ?? [[0.94, 0.965], [0.75, 1.0], [0.4, 1.02], [0, 1.0], [-0.35, 0.93], [-0.75, 0.74]];
  flat(add(lathe(sc(cowl), 40), cowlPaint)); flat(add(lathe([[L * 0.9, r * 0.945], [L * 0.94, r * 0.968], [L * 0.99, r * 0.92], [L, r * 0.885], [L * 0.985, r * 0.85], [L * 0.94, r * 0.82], [L * 0.86, r * 0.8]].reverse() as Curve, 40), f.lipColor ? paint(f.lipColor) : lip));
  flat(add(lathe([[L * 0.5, r * 0.82], [L * 0.7, r * 0.805], [L * 0.86, r * 0.8]], 40), paint('#8d9399', 0.5, 0.3)));
  const end = cowl.at(-1)!; add(lathe([[end[0] * L, end[1] * r], [end[0] * L + 0.01, end[1] * r * 0.94], [end[0] * L + L * 0.25, end[1] * r * 0.95]], 32), dark);
  add(lathe(sc(f.nozzle ?? [[-0.55, 0.56], [-0.85, 0.5], [-1, 0.4], [-0.98, 0.37], [-0.8, 0.38]]), 28), metal); add(lathe(sc(f.plug ?? [[-0.75, 0.28], [-0.95, 0.2], [-1.14, 0.005]]), 20), metal); add(lathe([[end[0] * L + L * 0.12, end[1] * r * 0.95], [end[0] * L + L * 0.12, 0.001]], 28), dark);
  // Fan: twisted blades in front of a dark disc.
  const fx = L * 0.56, disc = add(new THREE.CircleGeometry(r * 0.83, 32), dark); disc.rotation.y = Math.PI / 2; disc.position.x = fx - r * 0.12; const n = f.blades ?? 24, b = bladeGeo(r * 0.8, r * 0.2, { chord: 1.75 / n, belly: 0.75, tip: 0.95 }, 1), geo = loft(b, 'last'); for (let i = 0; i < n; i++) { const q = add(geo, f.carbon ? fanCarbon : fanMetal); q.castShadow = !f.carbon; q.position.x = fx; q.rotation.x = (i / n) * Math.PI * 2; }
  add(lathe([[fx + r * 0.42, 0.001], [fx + r * 0.36, r * 0.07], [fx + r * 0.2, r * 0.165], [fx + r * 0.02, r * 0.235], [fx - r * 0.05, r * 0.24]], 24), spinnerDark);
  if (f.swirl !== false) { const p: THREE.Vector3[] = [], q: number[] = []; for (let i = 0; i <= 14; i++) { const t = i / 14, a = t * 5, rr = r * (0.05 + 0.13 * t), x = fx + r * (0.42 - 0.27 * (t * 0.13 + 0.05) / 0.18) + 0.012; for (const w of [-0.018, 0.018]) { const c = rr + w * r; p.push(V(x, Math.cos(a) * c, Math.sin(a) * c)); } if (i) { const k = i * 2; q.push(k - 2, k - 1, k, k - 1, k + 1, k); } } const sg = new THREE.BufferGeometry().setFromPoints(p); sg.setIndex(q); sg.computeVertexNormals(); const m = add(sg, swirlPaint); m.castShadow = false; }
  const py = f.pylon ?? (e.pylon === 'body' ? { l: e.length * 0.55, t: r * 0.32, x: -L * 0.12 } : { l: e.length * 0.95, t: r * 0.24, x: -L * 0.45 });
  const foilRing = (at: (u: number, h: number) => THREE.Vector3) => { const o: THREE.Vector3[] = []; for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; o.push(at((1 - Math.cos(a)) / 2, Math.sin(a) * (1 - 0.35 * (1 - Math.cos(a)) / 2))); } return o; };
  if (e.pylon === 'body') { const reach = e.z - s.fuselage.width * 0.3, sw = py.sweep ?? 0; add(loft([0.55 * r, reach].map(z => foilRing((u, h) => V(py.x + py.l / 2 - u * py.l + sw * z, h * py.t / 2, -side * z))), 'both'), white); }
  else { const y1 = s.wing.y + Math.abs(e.z) * Math.tan(s.wing.dihedral * Math.PI / 180) - e.y; add(loft([[0.72 * r, 1, 0], [Math.max(r * 0.98, y1 * 0.8), 0.94, -0.02], [y1 + 0.02, 0.62, -0.2]].map(([y, k, dx]) => foilRing((u, h) => V(py.x + py.l / 2 + dx * py.l - u * py.l * k, y, h * py.t / 2))), 'both'), white); }
  return g;
}
/** Spinners are polished like mirrors, unlike the rest of the bare metal. */ const polish = finish(new THREE.MeshStandardMaterial({ color: '#e3e6e8', roughness: 0.17, metalness: 1 }), 'keep');
const fanMetal = finish(new THREE.MeshStandardMaterial({ color: '#8f979e', roughness: 0.32, metalness: 0.75, side: THREE.DoubleSide }), 'metal'), fanCarbon = new THREE.MeshStandardMaterial({ color: '#33383e', roughness: 0.4, metalness: 0.3, side: THREE.DoubleSide }), spinnerDark = paint('#1b1d20', 0.45, 0.2), swirlPaint = finish(new THREE.MeshStandardMaterial({ color: '#f3f3ee', roughness: 0.6, side: THREE.DoubleSide }), 'plain');
