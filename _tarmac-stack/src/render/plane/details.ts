import * as THREE from 'three';
import { noseX, panels, type AircraftSpec, type Panel } from '../../engine/index.ts';
import { V, blob, cyl, dark, finish, glow, lip, loft, mesh, paint, sectionAt, surface, wingPoint } from './parts.ts';
import type { Corner, Pane, Skin } from './skin.ts';

/** Small things fixed to the outside. Distances d are metres aft of the nose. Anything left out is placed by the plane's size. */
export interface Details {
  /** Blade aerials on the roof and under the belly. */ roof?: number[]; belly?: number[];
  /** Low round satellite aerials on the roof. */ gps?: number[];
  /** Air speed probes each side of the nose: distance aft and height. `false` for a plane that carries its probe under the wing. */ pitot?: [d: number, y: number][] | false;
  /** Red flashing lights: fin top, roof and belly. */ beacon?: { fin?: boolean; roof?: number; belly?: number };
  /** Landing lights in the leading edge, as shares of the half span. */ wingLights?: number[];
  /** Refuelling caps on top of the wing, as shares of the half span. */ caps?: number[];
  /** Thin rods that shed static electricity from the trailing edges. */ wicks?: boolean;
  /** Wipers on the windshield: foot and tip of the right-hand one as [distance aft, distance out]. */ wipers?: [foot: [number, number], tip: [number, number]];
}
const red = glow('#c1121f', '#ff2a2a', 0.35), clear = glow('#eef3f5', '#fff6df', 0.25), grey = paint('#c9cccc', 0.5, 0.1), black = paint('#24272a', 0.6, 0.1);
const quiet = <T extends THREE.Object3D>(o: T) => { o.traverse(q => { q.castShadow = false; }); return o; };

/** Swept blade aerial standing on the skin, up from the roof or down from the belly. */
function blade(at: THREE.Vector3, k: 1 | -1, h: number, mat: THREE.Material) {
  const ring = (y: number, c: number, back: number) => Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return V(at.x - back - c * (1 - Math.cos(a)) / 2, at.y + k * y, Math.sin(a) * c * 0.07 * (1.2 - Math.cos(a) * -0.4)); });
  return mesh(loft([ring(-0.02, h * 0.95, 0), ring(h * 0.85, h * 0.55, h * 0.45), ring(h, h * 0.36, h * 0.6)], 'both'), mat);
}
/** Metres that lines stand proud of a wing. The bend between two of their corners must not dip into it, nor come within a hair of it, or line and wing flicker. */
const PROUD = 0.004;
/** Seams on the skin of a wing or tail: lines along the span at shares of the chord, and across it at shares of the span. */
function seams(p: Panel, along: number[], across: number[], from: number, width: number) {
  const pos: number[] = [], idx: number[] = [], put = (q: THREE.Vector3) => pos.push(q.x, q.y, q.z), span = Math.max(0.5, Math.hypot(p.tip.le.y - p.root.le.y, p.tip.le.z - p.root.le.z));
  const quad = (q: THREE.Vector3[], k: number) => { const i = pos.length / 3; q.forEach(put); k > 0 === q[0].z >= 0 ? idx.push(i, i + 1, i + 2, i, i + 2, i + 3) : idx.push(i, i + 2, i + 1, i, i + 3, i + 2); };
  for (const k of [1, -1] as const) {
    for (const u of along) { const w = width / p.root.chord; quad([wingPoint(p, from, u - w, k, PROUD), wingPoint(p, 0.97, u - w, k, PROUD), wingPoint(p, 0.97, u + w, k, PROUD), wingPoint(p, from, u + w, k, PROUD)], k); }
    for (const t of across) { const w = width / span; for (let i = 0; i < 8; i++) { const a = 0.07 + 0.65 * (i / 8) ** 1.5, b = 0.07 + 0.65 * ((i + 1) / 8) ** 1.5; quad([wingPoint(p, t - w, a, k, PROUD), wingPoint(p, t + w, a, k, PROUD), wingPoint(p, t + w, b, k, PROUD), wingPoint(p, t - w, b, k, PROUD)], k); } }
  }
  const m = mesh(surface(pos, idx), seam); m.castShadow = false; return m;
}
const seam = finish(new THREE.MeshStandardMaterial({ color: '#8b9095', roughness: 0.7, side: THREE.DoubleSide }), 'plain');

/** Where a wiper lies on a windshield whose corners run from the centre post outward. */
function resting(p?: Pane): Details['wipers'] {
  const c = p?.at; if (!c || c.length !== 4 || c.some(q => q.length !== 3)) return undefined;
  const mix = (a: Corner, b: Corner, t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; const f = mix(c[0], c[3], 0.45), up = mix(c[0], c[1], 0.8); return [[f[0] - 0.02, f[1]], [up[0], up[1] + 0.05]];
}
/** `seamed`: the wings already have their seams, in their picture. */
export function details(s: AircraftSpec, skin: Skin, q: Details, front?: Pane, seamed = false) {
  const g = new THREE.Group(), L = s.length, nx = noseX(s), big = s.group === 'Airliners', size = big ? 0.3 : L > 12 ? 0.24 : 0.19, all = panels(s), jet = s.group === 'Jets' || big;
  const blades = (list: number[], k: 1 | -1) => { for (const d of list) g.add(blade(V(nx - d, k > 0 ? skin.top(d) : skin.bottom(d), 0), k, size, grey)); };
  blades(q.roof ?? [L * 0.38, L * 0.52], 1); blades(q.belly ?? (big ? [L * 0.3, L * 0.6] : [L * 0.56]), -1);
  for (const d of q.gps ?? [L * 0.34]) g.add(blob(V(nx - d, skin.top(d) + 0.004, 0), size * 0.9, size * 0.22, size * 0.7, grey, 14));
  const lamp = (at: THREE.Vector3, mat = red) => { const r = big ? 0.13 : 0.075; g.add(quiet(blob(at, r * 1.8, r * 1.5, r * 1.4, mat, 12))); }, b = q.beacon ?? (big ? { roof: L * 0.45, belly: L * 0.45 } : { fin: !s.stab.vee && s.stab.y < s.height * 0.85, belly: L * 0.45 });
  if (b.roof) lamp(V(nx - b.roof, skin.top(b.roof) + 0.02, 0)); if (b.belly) lamp(V(nx - b.belly, skin.bottom(b.belly) - 0.02, 0));
  const fin = all.find(p => p.name === 'fin'); if (b.fin && fin) lamp(V(fin.tip.le.x - fin.tip.chord * 0.6, fin.tip.le.y, 0));
  // White tail light at the very end of the body.
  { const r = skin.rings.at(-1)!; g.add(quiet(blob(V(r.x - 0.01, r.y, 0), 0.1, 0.07, 0.07, clear, 10))); }
  for (const [d, y] of q.pitot === false ? [] : q.pitot ?? (jet ? [[L * 0.045, s.fuselage.centreY - s.fuselage.height * 0.02]] as [number, number][] : [])) for (const k of [1, -1]) { const a = skin.corner([d, y]), o = 0.1 * (big ? 1.5 : 1), f = V(a.x + o * 1.6, a.y - o * 0.1, a.z + o); for (const v of [a, f]) v.z *= k; const e = V(a.x - 0.02, f.y, f.z); g.add(quiet(cyl(0.012 * (big ? 1.6 : 1), a, e, grey, 8)), quiet(cyl(0.011 * (big ? 1.6 : 1), e, f, lip, 8, 0.007))); }
  for (const p of all) {
    const isWing = p.name.endsWith(' wing') && !p.name.includes('inner'), any = /wing$/.test(p.name) && !p.name.includes('foreplane'), stab = p.name.includes('tailplane') || p.name.includes('V-tail'), span = Math.abs(p.tip.le.z - p.root.le.z), whole = s.span / 2, inner = p.root.le.z ? 0.02 : Math.min(0.8, s.fuselage.width * 0.55 / Math.max(0.1, span));
    if (any && !seamed) { const n = Math.max(1, Math.round(span / (big ? 3.2 : 1.5))), list = Array.from({ length: n }, (_, i) => (i + 1) / (n + (isWing ? 0.6 : 0))).filter(t => t > inner + 0.05 && t < 0.97); g.add(seams(p, [0.16, 0.6], list, inner, big ? 0.012 : 0.005)); }
    if (any && q.wingLights) for (const f of q.wingLights) { const t = (f * whole - Math.abs(p.root.le.z)) / span; if (t < 0 || t > 1) continue; const c = sectionAt(p, t), h = c.thick * c.chord * 0.62; g.add(quiet(blob(V(c.le.x - 0.045, c.le.y, c.le.z), 0.13, h, big ? 0.5 : 0.26, clear, 12))); }
    if (any) for (const f of q.caps ?? (big ? [] : [0.62])) { const t = (f * whole - Math.abs(p.root.le.z)) / span; if (t < 0 || t > 1) continue; const c = wingPoint(p, t, 0.38, 1, 0.004), m = mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.006, 14), lip, c); m.rotation.x = p.tip.le.z > 0 ? -Math.atan2(p.tip.le.y - p.root.le.y, span) : Math.atan2(p.tip.le.y - p.root.le.y, span); g.add(quiet(m)); }
    if ((q.wicks ?? L > 9) && (isWing || stab || p.name === 'fin')) for (const t of p.name === 'fin' ? [0.72, 0.86] : [0.8, 0.88, 0.95]) { const a = wingPoint(p, t, 0.995, 1), l = big ? 0.22 : 0.14; g.add(quiet(cyl(big ? 0.007 : 0.004, a, V(a.x - l, a.y - l * 0.08, a.z), black, 4))); }
  }
  // Parked along the bottom of the windshield, up beside the centre post.
  const w = q.wipers ?? (L > 13 ? resting(front) : undefined);
  if (w) for (const k of [1, -1]) { const [a, e] = w.map(([d, z]) => { const v = skin.point(d, skin.angle([d, z, 'top']), 0.03); v.z *= k; return v; }); g.add(quiet(cyl(0.009 * (big ? 1.5 : 1), a, e, dark, 5)), quiet(cyl(0.014 * (big ? 1.5 : 1), a.clone().lerp(e, 0.4), a.clone().lerp(e, 1.01), black, 5))); }
  return g;
}
