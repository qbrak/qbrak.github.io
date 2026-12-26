import type { AircraftSpec, Station } from './specs.ts';
import { rad, v3, type V3 } from './math.ts';

/**
 * Parametric airframe. One description feeds both the collision hulls and the rendered mesh, so what you
 * see is what touches. Local frame: origin on the ground between the main wheels, +X nose, +Y up, +Z right.
 */
export interface Ring { x: number; y: number; ry: number; rz: number; /** Widest point above or below y, as a share of ry. */ bulge?: number; /** 2 is an ellipse, more is boxier. */ square?: number; /** The same above the widest point, where that differs. */ crown?: number }
const pow = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
/** Height and sideways offset of the skin at an angle round the ring: 0 is the right side, a quarter turn is the top. */
export function ringPoint(r: Ring, a: number): { y: number; z: number } {
  const b = r.bulge ?? 0, e = 2 / ((Math.sin(a) > 0 ? r.crown : undefined) ?? r.square ?? 2), s = pow(Math.sin(a), e);
  return { y: r.y + r.ry * (b + s * (s > 0 ? 1 - b : 1 + b)), z: pow(Math.cos(a), e) * r.rz };
}
/** The angle on the right-hand side at which the skin is at height y. */
export function ringAngle(r: Ring, y: number): number {
  const b = r.bulge ?? 0, k = (y - r.y) / r.ry - b, s = Math.max(-1, Math.min(1, k / (k > 0 ? 1 - b : 1 + b)));
  return Math.asin(pow(s, ((k > 0 ? r.crown : undefined) ?? r.square ?? 2) / 2));
}
export interface Panel { name: string; root: Section; tip: Section }
export interface Section { le: V3; chord: number; thick: number; up: V3 }
export interface Part { name: string; points: V3[] }

export const noseX = (s: AircraftSpec) => (s.taildragger ? 0 : s.wheelbase) + s.noseOverhang;
/** Forward position of the towbar head: the nose gear, or the main gear for a triangle bar. */
export const headX = (s: AircraftSpec) => (s.taildragger ? 0 : s.wheelbase);
/** Pitches level-attitude geometry to the way a taildragger sits on the ground. */
export function sit(s: AircraftSpec, p: V3): V3 {
  if (!s.taildragger) return p;
  const a = rad(s.taildragger), c = Math.cos(a), k = Math.sin(a), y0 = s.gear.mainR;
  return v3(p.x * c - (p.y - y0) * k, y0 + p.x * k + (p.y - y0) * c, p.z);
}
export const tailX = (s: AircraftSpec) => noseX(s) - s.length;

/** One smooth curve through the stations that never overshoots them, so the skin has no creases (Fritsch and Carlson slopes). x runs the way the stations do. */
export function stationRings(stations: Station[], cuts: number): Ring[] {
  const shaped = stations.some(q => q[4] !== undefined), st = stations.map(q => [q[0], q[1], q[2], q[3], q[4] ?? (q[1] + q[2]) / 2, q[5] ?? 2, q[6] ?? q[5] ?? 2]), N = st.length, out: Ring[] = [];
  const ring = (x: number, v: (k: number) => number): Ring => { const y = (v(1) + v(2)) / 2, ry = (v(2) - v(1)) / 2, r: Ring = { x, y, ry, rz: v(3) / 2 }, b = Math.max(-0.8, Math.min(0.8, (v(4) - y) / ry)); if (shaped && Math.abs(b) > 1e-6) r.bulge = b; if (v(5) !== 2) r.square = v(5); if (v(6) !== v(5)) r.crown = v(6); return r; };
  const d = (i: number, k: number) => (st[i + 1][k] - st[i][k]) / (st[i + 1][0] - st[i][0]), hs = (i: number) => st[i + 1][0] - st[i][0];
  const slope = (i: number, k: number) => { if (i === 0) return d(0, k); if (i === N - 1) return d(N - 2, k); const a = d(i - 1, k), b = d(i, k); if (a * b <= 0) return 0; const p = 2 * hs(i) + hs(i - 1), q = hs(i) + 2 * hs(i - 1); return (p + q) / (p / a + q / b); };
  for (let i = 0; i < N - 1; i++) for (let j = 0; j < cuts; j++) {
    const u = j / cuts, u2 = u * u, u3 = u2 * u, mix = (k: number) => (2 * u3 - 3 * u2 + 1) * st[i][k] + (u3 - 2 * u2 + u) * hs(i) * slope(i, k) + (3 * u2 - 2 * u3) * st[i + 1][k] + (u3 - u2) * hs(i) * slope(i + 1, k);
    out.push(ring(st[i][0] + (st[i + 1][0] - st[i][0]) * u, mix));
  }
  out.push(ring(st[N - 1][0], k => st[N - 1][k])); return out;
}

/** `cuts` is how many rings each profile station is split into. */
export function fuselageRings(s: AircraftSpec, n = 14, cuts = 4): Ring[] {
  const f = s.fuselage, R = f.height / 2, W = f.width / 2, nx = noseX(s), tx = tailX(s), out: Ring[] = [];
  if (f.profile) return stationRings(f.profile, cuts).map(r => ({ ...r, x: nx - r.x }));
  for (let i = 0; i <= n; i++) {
    const t = 1 - Math.cos((i / n) * Math.PI / 2), k = Math.pow(1 - (1 - t) ** 2, 0.6);
    out.push({ x: nx - t * f.noseLen, y: f.centreY - 0.28 * R * (1 - t) ** 2, ry: Math.max(0.02, R * k), rz: Math.max(0.02, W * k) });
  }
  for (let i = 0; i <= n; i++) {
    const t = i / n, k = 1 - 0.93 * Math.pow(t, 1.75);
    out.push({ x: tx + f.tailLen * (1 - t), y: f.centreY + R * 0.68 * Math.pow(t, 1.7), ry: R * k, rz: W * k });
  }
  return out;
}

const UP = v3(0, 1, 0);
export function panels(s: AircraftSpec): Panel[] {
  if (s.cart) return [];
  const out: Panel[] = [], w = s.wing, half = s.span / 2 - (w.winglet ? w.wingletOut ?? 0.35 : 0);
  const f = s.fuselage;
  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'left' : 'right';
    const tipY = w.y + half * Math.tan(rad(w.dihedral)), tipX = w.rootLeX - half * Math.tan(rad(w.sweep));
    const tip: Section = { le: v3(tipX, tipY, side * half), chord: w.tipChord, thick: 0.1, up: UP };
    const root: Section = { le: v3(w.rootLeX, w.y, 0), chord: w.rootChord, thick: 0.13, up: UP }, k = w.kink, brk = (b: { z: number; leX: number; chord: number }, thick: number): Section => ({ le: v3(b.leX, w.y + b.z * Math.tan(rad(w.dihedral)), side * b.z), chord: b.chord, thick, up: UP }), end = w.rake ? brk(w.rake, 0.1) : tip;
    if (k) {
      const mid = brk(k, 0.12);
      out.push({ name: `${tag} inner wing`, root, tip: mid }, { name: `${tag} wing`, root: mid, tip: end });
    } else out.push({ name: `${tag} wing`, root, tip: end });
    if (w.rake) out.push({ name: `${tag} wingtip`, root: end, tip });
    if (w.winglet) out.push({
      name: `${tag} wingtip`, root: tip,
      tip: { le: v3(tipX - w.winglet * 0.75, tipY + w.winglet, side * s.span / 2), chord: 0.55, thick: 0.08, up: v3(0, 0, side) },
    });
    const st = s.stab, sh = st.span / 2, high = st.y > s.height * 0.85, stX = st.rootAt !== undefined ? noseX(s) - st.rootAt : tailX(s) + st.rootChord + sh * Math.tan(rad(st.sweep)) * 0.25 + (high ? 0 : s.length * 0.02);
    const stTip = Math.max(tailX(s) + st.tipChord, stX - sh * Math.tan(rad(st.sweep)));
    const v = st.vee ? rad(st.dihedral ?? 0) : 0, lean = v3(0, Math.cos(v), -side * Math.sin(v));
    out.push({
      name: st.vee ? `${tag} V-tail` : `${tag} tailplane`, root: { le: v3(stX, st.y, 0), chord: st.rootChord, thick: 0.1, up: lean },
      tip: { le: v3(stTip, st.y + sh * (st.dihedral !== undefined ? Math.tan(rad(st.dihedral)) : st.y > s.height * 0.6 || s.length < 13 ? 0 : 0.1), side * sh), chord: st.tipChord, thick: 0.09, up: lean },
    });
  }
  if (s.canard) for (const side of [-1, 1]) {
    const c = s.canard;
    out.push({ name: `${side < 0 ? 'left' : 'right'} foreplane`, root: { le: v3(c.x, c.y, 0), chord: c.rootChord, thick: 0.12, up: UP }, tip: { le: v3(c.x - 0.12, c.y - 0.08, side * c.span / 2), chord: c.tipChord, thick: 0.12, up: UP } });
  }
  if (w.strut) for (const side of [-1, 1]) {
    const z = side * s.span * 0.24, y = w.y + Math.abs(z) * Math.tan(rad(w.dihedral));
    out.push({ name: `${side < 0 ? 'left' : 'right'} strut`, root: { le: v3(w.rootLeX - 0.4, f.profile ? 1.15 : f.centreY, side * f.width * 0.4), chord: 0.28, thick: 0.3, up: UP }, tip: { le: v3(w.rootLeX - 0.45, y, z), chord: 0.28, thick: 0.3, up: UP } });
  }
  if (s.strake) for (const side of [-1, 1]) { const k = s.strake, n = noseX(s); out.push({ name: `${side < 0 ? 'left' : 'right'} wing root`, root: { le: v3(n - k.from, k.y, 0), chord: k.to - k.from, thick: 0.03, up: UP }, tip: { le: v3(n - k.at, k.y, side * k.z), chord: k.to - k.at, thick: 0.03, up: UP } }); }
  if (s.stab.vee) return out;
  if (s.fin.pair) {
    const p = s.fin.pair, a = rad(p.cant), n = noseX(s);
    for (const side of [-1, 1]) { const up = v3(0, -side * Math.sin(a), Math.cos(a)); out.push({ name: `${side < 0 ? 'left' : 'right'} fin`, root: { le: v3(n - p.rootAt, p.base, side * p.z), chord: s.fin.rootChord, thick: 0.05, up }, tip: { le: v3(n - (s.fin.tipAt ?? p.rootAt), s.height, side * (p.z + (s.height - p.base) * Math.tan(a))), chord: s.fin.tipChord, thick: 0.05, up } }); }
    return out;
  }
  const top = s.fin.top ?? s.height, tail = f.profile?.[f.profile.length - 2];
  const fin = s.fin, base = tail ? (tail[1] + tail[2] * 2) / 3 : f.centreY + f.height * 0.36, h = top - base;
  const finTipLe = fin.tipAt !== undefined ? noseX(s) - fin.tipAt : tailX(s) + fin.tipChord + 0.15;
  out.push({
    name: 'fin', root: { le: v3(Math.max(finTipLe + h * Math.tan(rad(fin.sweep)), tailX(s) + fin.rootChord), base, 0), chord: fin.rootChord, thick: 0.1, up: v3(0, 0, 1) },
    tip: { le: v3(finTipLe, top, 0), chord: fin.tipChord, thick: 0.09, up: v3(0, 0, 1) },
  });
  return out;
}

/** Half thickness of the aerofoil at a share `u` of the chord, for a section 1 unit thick. */
export const foil = (u: number) => 5 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4);
/** Closed aerofoil loop, starting at the trailing edge. */
export function sectionPoints(c: Section, n = 9): V3[] {
  const top: V3[] = [], bottom: V3[] = [];
  for (let i = 0; i <= n; i++) {
    const u = (1 - Math.cos((i / n) * Math.PI)) / 2;
    const t = c.thick * c.chord * foil(u);
    const at = (k: number) => v3(c.le.x - u * c.chord + 0, c.le.y + c.up.y * t * k, c.le.z + c.up.z * t * k);
    top.push(at(1.15)); if (i > 0 && i < n) bottom.push(at(-0.85));
  }
  return [...top.reverse(), ...bottom];
}

const ellipse = (r: Ring, n: number) => Array.from({ length: n }, (_, i) => {
  const p = ringPoint(r, (i / n) * 2 * Math.PI); return v3(r.x, p.y, p.z);
});

export function mainGearX(s: AircraftSpec): number[] {
  return Array.from({ length: s.gear.mainAxles }, (_, i) => (i - (s.gear.mainAxles - 1) / 2) * s.gear.axleGap);
}

export const propX = (s: AircraftSpec) => {
  const e = s.engines; return e.z === 0 ? noseX(s) - (e.propAt ?? 0.3) : e.pusher ? e.x - e.length / 2 - 0.18 : e.x + e.length / 2 + 0.18;
};

/** The duct of a tail engine, from the intake lip back into the base of the fin. */
export function centreDuct(s: AircraftSpec): Ring[] {
  const c = s.engines.centre; if (!c) return [];
  return [[0, 0, 0.94, 0.94], [0.04, 0, 1.03, 1.03], [0.2, -0.05, 1.1, 1.04], [0.55, -0.18, 1.2, 0.86], [0.8, -0.4, 1.2, 0.56], [1, -0.62, 1.05, 0.26]].map(([u, dy, ry, rz]) => ({ x: c.x - u * c.duct, y: c.y + dy, ry: c.r * ry, rz: c.r * rz }));
}

/** Convex pieces for collision, each named so the game can say what hit what. */
export function collisionParts(s: AircraftSpec): Part[] {
  if (s.cart) return s.cart.map(b => ({ name: b.name, points: [0, 1, 2, 3, 4, 5, 6, 7].map(i => v3((i & 1 ? b.to : b.from)[0], (i & 2 ? b.to : b.from)[1], (i & 4 ? b.to : b.from)[2])) }));
  const rings = fuselageRings(s, 6), parts: Part[] = [], n = rings.length - 1, chunks = s.fuselage.profile ? 6 : 0;
  if (chunks) for (let i = 0; i < chunks; i++) {
    const a = Math.round(i * n / chunks), b = Math.round((i + 1) * n / chunks);
    parts.push({ name: i === 0 ? 'nose' : i === chunks - 1 ? 'tail cone' : 'fuselage', points: rings.slice(a, b + 1).flatMap(r => ellipse(r, 12)) });
  } else {
    parts.push({ name: 'nose', points: rings.slice(0, 7).flatMap(r => ellipse(r, 12)) });
    parts.push({ name: 'fuselage', points: [rings[6], rings[7]].flatMap(r => ellipse(r, 14)) });
    parts.push({ name: 'tail cone', points: rings.slice(7).flatMap(r => ellipse(r, 10)) });
  }
  for (const p of panels(s)) parts.push({ name: p.name, points: [...sectionPoints(p.root, 5), ...sectionPoints(p.tip, 5)] });
  const e = s.engines;
  for (const side of e.z ? [-1, 1] : [0]) {
    const tag = side < 0 ? 'left ' : side > 0 ? 'right ' : '';
    const disc = (x0: number, x1: number, r: number, n: number) => [x0, x1].flatMap(x => ellipse({ x, y: e.y, ry: r, rz: r }, n)).map(p => v3(p.x, p.y, p.z + side * e.z));
    if (side) parts.push({ name: `${tag}engine`, points: disc(e.x + e.length / 2, e.x - e.length / 2, e.r, 10) });
    if (e.prop) { const x = propX(s); parts.push({ name: `${tag}propeller`, points: disc(x - 0.08, x + 0.08, e.prop / 2, 14) }); }
  }
  for (const q of s.pods ?? []) for (const side of q.z ? [-1, 1] : [0]) parts.push({ name: `${side < 0 ? 'left ' : side > 0 ? 'right ' : ''}${q.name}`, points: [[-0.5, 0.15], [-0.28, 1], [0.25, 1], [0.5, 0.1]].flatMap(([u, k]) => ellipse({ x: q.x + u * q.length, y: q.y, ry: q.r * k, rz: q.r * k }, 10)).map(p => v3(p.x, p.y, p.z + side * q.z)) });
  if (e.centre) parts.push({ name: 'centre engine', points: centreDuct(s).flatMap(r => ellipse(r, 10)) });
  for (const side of [-1, 1]) {
    const tag = side < 0 ? 'left' : 'right';
    const gx = mainGearX(s), r = s.gear.mainR, hw = Math.min(0.45, r * 0.75), z = side * s.track / 2, box: V3[] = [];
    for (const x of [gx[0] - r, gx[gx.length - 1] + r]) for (const y of [Math.min(0.1, r * 0.3), r * 2]) for (const dz of [-hw, hw]) box.push(v3(x, y, z + dz));
    parts.push({ name: `${tag} main gear`, points: box });
  }
  const post = (name: string, x: number, z: number, hx: number, hz: number, y0: number, y1: number) => { if (y1 > y0 + 0.05) parts.push({ name, points: [-hx, hx].flatMap(dx => [-hz, hz].flatMap(dz => [y0, y1].map(y => v3(x + dx, y, z + dz)))) }); };
  if (!s.taildragger) { const r = s.gear.noseR, ring = rings.reduce((a, b) => (Math.abs(b.x - s.wheelbase) < Math.abs(a.x - s.wheelbase) ? b : a)); post('nose gear', s.wheelbase, 0, r, r, 0.05, Math.max(2 * r, ring.y - ring.ry)); }
  if (e.prop && e.z && Math.abs(e.z - s.track / 2) < 0.5) for (const side of [-1, 1]) post(`${side < 0 ? 'left' : 'right'} main gear leg`, 0, side * s.track / 2, 0.1, 0.1, s.gear.mainR * 2, e.y - e.r);
  if (s.taildragger) for (const p of parts) p.points = p.points.map(q => sit(s, q));
  return parts;
}

/** A propeller that is strapped still can only be hit where its blades are: the hub and one slab for each blade. Empty when the propeller is free to turn. */
export function heldBlades(s: AircraftSpec): Part[] {
  const e = s.engines, out: Part[] = []; if (!e.prop || e.held === undefined) return out; const n = e.blades ?? 3, R = e.prop / 2, x = propX(s);
  for (const side of e.z ? [-1, 1] : [0]) {
    const name = `${side < 0 ? 'left ' : side > 0 ? 'right ' : ''}propeller`, at = (dx: number, y: number, z: number) => v3(x + dx, e.y + y, side * e.z + z);
    out.push({ name, points: [-0.12, 0.12].flatMap(dx => Array.from({ length: 10 }, (_, i) => at(dx, Math.cos(i / 5 * Math.PI) * 0.24, Math.sin(i / 5 * Math.PI) * 0.24))) });
    /* Feathered, so the blade is broad fore and aft and thin across. */ for (let i = 0; i < n; i++) { const a = rad(e.held) + i / n * 2 * Math.PI, c = Math.cos(a), d = Math.sin(a); out.push({ name, points: [-0.1, 0.1].flatMap(dx => [0.15, R].flatMap(r => [-0.05, 0.05].map(w => at(dx, c * r - d * w, d * r + c * w)))) }); }
  }
  return out;
}

export interface Footprint { name: string; points: V3[] }
/** Collision pieces with the wings and tail cut into short lengths, so that each piece spans little height. */
export function clearanceParts(s: AircraftSpec, cuts = 4): Footprint[] {
  const flat = panels(s), names = new Set(flat.map(p => p.name)), out: Footprint[] = collisionParts(s).filter(p => !names.has(p.name));
  const mix = (a: number, b: number, t: number) => a + (b - a) * t, at = (p: Panel, t: number): Section => ({ le: v3(mix(p.root.le.x, p.tip.le.x, t), mix(p.root.le.y, p.tip.le.y, t), mix(p.root.le.z, p.tip.le.z, t)), chord: mix(p.root.chord, p.tip.chord, t), thick: mix(p.root.thick, p.tip.thick, t), up: p.root.up });
  for (const p of flat) { const n = p.name.endsWith('fin') ? 2 : cuts; for (let i = 0; i < n; i++) out.push({ name: p.name, points: [...sectionPoints(at(p, i / n), 3), ...sectionPoints(at(p, (i + 1) / n), 3)].map(q => sit(s, q)) }); }
  return out;
}
