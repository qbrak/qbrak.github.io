import { fuselageRings, noseX, panels, propX, ringPoint, type Panel, type Ring } from '../engine/airframe.ts';
import type { AircraftSpec } from '../engine/specs.ts';

/**
 * The upper skin of an aircraft as grids of cells, laid exactly on the drawn airframe. Snow, ice and fluid live in these cells.
 * Same frame as the airframe: +X nose, +Y up, +Z right.
 */
export type Kind = 'wing' | 'tail' | 'fin' | 'body' | 'nacelle';
export interface Surf {
  name: string; kind: Kind;
  /** Cells along the first axis (chord, or nose to tail) and the second (span, or round the body). */ nu: number; nv: number;
  pos: Float32Array; nor: Float32Array;
  /** Square metres of skin per cell. Zero where another part of the aircraft covers it. */ area: Float32Array;
  /** Cell that liquid runs to next, or -1 where it drips off. */ flow: Int32Array;
  /** Patch of skin each cell belongs to. Ice lets go a whole patch at a time. */ patch: Int32Array; patches: number;
  /** Bounding sphere. */ c: [number, number, number]; r: number;
}
/** Somewhere fluid must not be sprayed straight at. */
export interface Spot { kind: 'pitot' | 'static' | 'intake' | 'glass' | 'prop'; label: string; at: [number, number, number]; r: number; /** The way it faces; spraying from behind it does no harm. */ face: [number, number, number] }

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type Pt = [number, number, number];

function grid(name: string, kind: Kind, nu: number, nv: number, at: (u: number, v: number) => Pt, out: (u: number, v: number) => Pt, flow: (i: number, j: number) => number, size: number): Surf {
  const n = nu * nv, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), area = new Float32Array(n), to = new Int32Array(n), patch = new Int32Array(n);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) pos.set(at(i / (nu - 1), j / (nv - 1)), (j * nu + i) * 3);
  const P = (i: number, j: number) => { const k = (Math.min(nv - 1, Math.max(0, j)) * nu + Math.min(nu - 1, Math.max(0, i))) * 3; return [pos[k], pos[k + 1], pos[k + 2]]; };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = P(i - 1, j), b = P(i + 1, j), c = P(i, j - 1), d = P(i, j + 1), k = j * nu + i;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1, o = out(i / (nu - 1), j / (nv - 1)), s = x * o[0] + y * o[1] + z * o[2] < 0 ? -1 : 1;
    x *= s / l; y *= s / l; z *= s / l; nor.set([x, y, z], k * 3); to[k] = flow(i, j);
    area[k] = l / ((i && i < nu - 1 ? 2 : 1) * (j && j < nv - 1 ? 2 : 1)) * (i && i < nu - 1 ? 1 : 0.5) * (j && j < nv - 1 ? 1 : 0.5);
  }
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], pos[k * 3 + q]); hi[q] = Math.max(hi[q], pos[k * 3 + q]); }
  const c = lo.map((v, q) => (v + hi[q]) / 2) as Pt, r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  // Patches: every cell goes to the nearest of a set of jittered seeds, so the ice breaks along uneven lines.
  const du = Math.max(2, Math.round(size / (Math.hypot(pos[(nu - 1) * 3] - pos[0], pos[(nu - 1) * 3 + 1] - pos[1]) / nu || 0.08))), dv = Math.max(2, Math.round(size / 0.08)), gu = Math.ceil(nu / du), gv = Math.ceil(nv / dv);
  let s = 11 + n; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, su: number[] = [], sv: number[] = []; for (let b = 0; b < gv; b++) for (let a = 0; a < gu; a++) { su.push((a + 0.1 + rnd() * 0.8) * du); sv.push((b + 0.1 + rnd() * 0.8) * dv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { let best = 1e9, id = 0; const a = Math.floor(i / du), b = Math.floor(j / dv); for (let q = Math.max(0, b - 1); q <= Math.min(gv - 1, b + 1); q++) for (let p = Math.max(0, a - 1); p <= Math.min(gu - 1, a + 1); p++) { const m = q * gu + p, e = ((su[m] - i) / du) ** 2 + ((sv[m] - j) / dv) ** 2; if (e < best) { best = e; id = m; } } patch[j * nu + i] = id; }
  return { name, kind, nu, nv, pos, nor, area, flow: to, patch, patches: gu * gv, c, r };
}

function panelSurf(p: Panel, cell: number, side: 1 | -1, name: string, kind: Kind): Surf {
  const a = p.root, b = p.tip, spanL = Math.hypot(b.le.x - a.le.x, b.le.y - a.le.y, b.le.z - a.le.z), nu = Math.max(10, Math.round((a.chord + b.chord) / 2 / cell)), nv = Math.max(10, Math.round(spanL / cell)), up = a.up, k = side > 0 ? 1.15 : -0.85;
  const at = (s: number, v: number): Pt => { const u = s ** 1.4, chord = mix(a.chord, b.chord, v), th = mix(a.thick * a.chord, b.thick * b.chord, v), t = 5 * th * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) * k; return [mix(a.le.x, b.le.x, v) - u * chord, mix(a.le.y, b.le.y, v) + up.y * t, mix(a.le.z, b.le.z, v) + up.z * t]; };
  return grid(name, kind, nu, nv, at, () => [0, up.y * side, up.z * side], kind === 'fin' ? (i, j) => (j ? (j - 1) * nu + i : -1) : (i, j) => (i < nu - 1 ? j * nu + i + 1 : -1), 0.34);
}

/** Upper part of a round body, from a little below the widest line on one side, over the crown, to the other. */
function ringSurf(rings: Ring[], z: number, cell: number, name: string, kind: Kind, low: number): Surf {
  const s = [0]; for (let i = 1; i < rings.length; i++) s.push(s[i - 1] + Math.hypot(rings[i].x - rings[i - 1].x, rings[i].y + rings[i].ry - rings[i - 1].y - rings[i - 1].ry));
  const L = s[s.length - 1], R = Math.max(...rings.map(r => r.ry)), nu = Math.max(12, Math.round(L / cell)), nv = Math.max(11, Math.round((Math.PI + 2 * low) * R / cell)) | 1, mid = (nv - 1) / 2;
  const ring = (u: number) => { const d = u * L; let i = 0; while (i < s.length - 2 && s[i + 1] < d) i++; const t = Math.min(1, (d - s[i]) / Math.max(1e-6, s[i + 1] - s[i])), a = rings[i], b = rings[i + 1]; return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), ry: mix(a.ry, b.ry, t), rz: mix(a.rz, b.rz, t), bulge: mix(a.bulge ?? 0, b.bulge ?? 0, t), square: mix(a.square ?? 2, b.square ?? 2, t), crown: mix(a.crown ?? a.square ?? 2, b.crown ?? b.square ?? 2, t) }; };
  const ang = (v: number) => -low + v * (Math.PI + 2 * low);
  return grid(name, kind, nu, nv, (u, v) => { const r = ring(u), a = ang(v); const p = ringPoint(r, a); return [r.x, p.y, z + p.z]; }, (_, v) => { const a = ang(v); return [0, Math.sin(a), Math.cos(a)]; }, (i, j) => (j < mid ? (j ? (j - 1) * nu + i : -1) : j < nv - 1 ? (j + 1) * nu + i : -1), 0.4);
}

/** Same outline as the nacelles in render/aircraft-mesh.ts. */
function nacelle(s: AircraftSpec, side: number): Ring[] {
  const e = s.engines, L = e.length / 2, r = e.r, k = e.prop ? 1.12 : 1;
  const st = !e.prop ? [[L * 0.99, 0.93], [L * 0.93, 0.98], [L * 0.4, 1], [-L * 0.35, 0.93], [-L * 0.75, 0.72]] : e.pusher ? [[L, 0.1], [L * 0.8, 0.7], [L * 0.3, 1], [-L * 0.5, 0.95], [-L, 0.6]] : [[L, 0.55], [L * 0.85, 0.85], [L * 0.3, 1], [-L * 0.45, 0.85], [-L, 0.08]];
  void side; return st.map(([x, q]) => ({ x: e.x + x, y: e.y, ry: r * q * k, rz: r * q }));
}

export function surfaces(s: AircraftSpec): Surf[] {
  const cell = s.length > 25 ? 0.13 : s.length > 17 ? 0.095 : 0.075, out: Surf[] = [], e = s.engines, body = fuselageRings(s, 22);
  for (const p of panels(s)) {
    if (/wingtip|strut/.test(p.name)) continue;
    if (p.name === 'fin') { out.push(panelSurf(p, cell, -1, 'left side of the fin', 'fin'), panelSurf(p, cell, 1, 'right side of the fin', 'fin')); continue; }
    out.push(panelSurf(p, cell, 1, p.name, /wing/.test(p.name) ? 'wing' : 'tail'));
  }
  out.push(ringSurf(body, 0, cell * 1.15, 'fuselage', 'body', 0.12));
  if (e.z) for (const side of [-1, 1]) out.push(ringSurf(nacelle(s, side), side * e.z, cell, side < 0 ? 'left engine' : 'right engine', 'nacelle', 0));
  // Skin inside another part never sees weather or fluid.
  const inBody = (x: number, y: number, z: number, k: number) => { for (let i = 0; i < body.length - 1; i++) if (x <= body[i].x && x > body[i + 1].x) { const t = (body[i].x - x) / (body[i].x - body[i + 1].x), ry = mix(body[i].ry, body[i + 1].ry, t), rz = mix(body[i].rz, body[i + 1].rz, t); return ((y - mix(body[i].y, body[i + 1].y, t)) / ry) ** 2 + (z / rz) ** 2 < k; } return false; };
  const inNac = (x: number, y: number, z: number) => { if (!e.z || Math.abs(x - e.x) > e.length / 2) return false; return ((y - e.y) / (e.prop ? 1.12 : 1)) ** 2 + (Math.abs(z) - e.z) ** 2 < (e.r * 0.93) ** 2; };
  // A low wing's root and the skin under a tail engine sit in the shelter of what is above them: no snow gets in and no spray either.
  const under = (x: number, y: number, z: number) => { if (e.z && e.pylon === 'body' && y < e.y && Math.abs(x - e.x) < e.length / 2 && Math.abs(Math.abs(z) - e.z) < e.r * 0.95) return true; for (let i = 0; i < body.length - 1; i++) if (x <= body[i].x && x > body[i + 1].x) return y < body[i].y && Math.abs(z) < body[i].rz * 0.99; return false; };
  for (const f of out) if (f.kind === 'wing' || f.kind === 'tail') for (let k = 0; k < f.area.length; k++) if (under(f.pos[k * 3], f.pos[k * 3 + 1], f.pos[k * 3 + 2])) f.area[k] = 0;
  for (const f of out) for (let k = 0; k < f.area.length; k++) { const x = f.pos[k * 3], y = f.pos[k * 3 + 1], z = f.pos[k * 3 + 2]; if ((f.kind !== 'body' && inBody(x, y, z, 1)) || (f.kind !== 'nacelle' && f.kind !== 'body' && inNac(x, y, z))) f.area[k] = 0; else if (f.kind === 'body' && e.pylon === 'body' && Math.abs(x - e.x) < e.length * 0.5 && f.nor[k * 3 + 1] < 0.5) f.area[k] = 0; else if (e.centre && x < e.centre.x && x > e.centre.x - e.centre.duct && ((f.kind === 'body' && Math.abs(z) < e.centre.r * 1.05) || (f.kind === 'fin' && y < e.centre.y + e.centre.r * (1.1 - 0.9 * (e.centre.x - x) / e.centre.duct)))) f.area[k] = 0; }
  return out;
}

export function spots(s: AircraftSpec): Spot[] {
  const out: Spot[] = [], e = s.engines, nx = noseX(s), rings = fuselageRings(s, 22), at = (d: number) => rings.reduce((a, r) => (Math.abs(r.x - (nx - d)) < Math.abs(a.x - (nx - d)) ? r : a));
  const c0 = GLASS[s.id] ?? [s.length * 0.16, s.length * 0.23], g = at((c0[0] + c0[1]) / 2), len = c0[1] - c0[0];
  out.push({ kind: 'glass', label: 'windscreen', at: [nx - (c0[0] + c0[1]) / 2, g.y + g.ry * 0.93, 0], r: Math.max(0.45, len * 0.62), face: [0.6, 0.8, 0] });
  const q = at(s.length * 0.08); if (s.id === 'v35') out.push({ kind: 'pitot', label: 'pitot tube', at: [0.4, 0.98, -3.4], r: 0.16, face: [1, 0, 0] }); else for (const z of [-1, 1]) out.push({ kind: 'pitot', label: `${z < 0 ? 'left' : 'right'} pitot tube`, at: [q.x, q.y - q.ry * 0.5, z * (q.rz * 0.87 + 0.06)], r: 0.16, face: [0.5, 0, z * 0.85] });
  const p = at(s.length * (s.group === 'Jets' ? 0.15 : 0.72)); for (const z of [-1, 1]) out.push({ kind: 'static', label: `${z < 0 ? 'left' : 'right'} static port`, at: [p.x, p.y, z * p.rz], r: 0.16, face: [0, 0, z] });
  if (e.z) for (const z of [-1, 1]) out.push(e.prop ? { kind: 'intake', label: `${z < 0 ? 'left' : 'right'} engine intake`, at: [e.x + e.length / 2, e.y - e.r * 0.75, z * e.z], r: 0.3, face: [1, 0, 0] } : { kind: 'intake', label: `${z < 0 ? 'left' : 'right'} engine intake`, at: [e.x + e.length / 2, e.y, z * e.z], r: e.r * 0.85, face: [1, 0, 0] });
  else out.push({ kind: 'intake', label: 'engine intake', at: [nx - 0.3, at(0.3).y - 0.05, 0], r: 0.35, face: [1, 0, 0] });
  if (e.prop) for (const z of e.z ? [-1, 1] : [0]) out.push({ kind: 'prop', label: z ? `${z < 0 ? 'left' : 'right'} propeller` : 'propeller', at: [propX(s), e.y, z * e.z], r: 0.42, face: [1, 0, 0] });
  if (e.centre) out.push({ kind: 'intake', label: 'centre engine intake', at: [e.centre.x, e.centre.y, 0], r: e.centre.r, face: [1, 0, 0] });
  return out;
}
/** Windscreen, metres aft of the nose: the same figures as the paint in render/aircraft-mesh.ts. */
const GLASS: Record<string, [number, number]> = { ttx: [1.85, 2.75], v35: [1.75, 2.45], g58: [2.45, 3.3], pc12: [2.75, 3.75], c208: [2.55, 3.6], p180: [2.3, 3.4], c90: [2.35, 3.25], b350: [2.9, 3.85], c560: [2.35, 3.35], c750: [2.9, 4.05], f900: [2.08, 3], glex: [2.7, 4.1], q400: [1.9, 3.3], atr72: [1.5, 2.8], b738: [2, 3.7], a20n: [2, 3.5] };
