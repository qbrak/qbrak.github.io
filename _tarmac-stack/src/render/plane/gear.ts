import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { foil, noseX, panels, type AircraftSpec } from '../../engine/index.ts';
import { V, finish, join, bar, box, chrome, cyl, dark, hub, lathe, legPaint, loft, mesh, metal, paint, red, rubber, sectionAt, surface, wingPoint } from './parts.ts';
import { wellPaint } from './inside.ts';
import { bay, type Skin } from './skin.ts';

/** How the nose leg is built. Lengths in metres. Everything has a default taken from the size of the wheel. */
export interface NoseLeg {
  /** One wheel in a fork, one wheel on a half fork, or two wheels side by side. */ type?: 'fork' | 'half' | 'twin';
  /** Lean of the leg: how far its top sits aft of its foot, negative for forward. */ rake?: number;
  /** Which way the folding brace runs from the leg up into the bay. */ brace?: 'aft' | 'forward' | 'none';
  /** Opening in the belly: distances aft of the nose, and width. Leave out for a leg that does not retract. */ bay?: [from: number, to: number, width: number];
  /** Doors hanging each side of the bay: distances aft of the nose, how far they hang down, and lean outward in degrees. */ doors?: { from: number; to: number; drop: number; /** Share of that left at the back end. */ taper?: number; lean?: number; color?: string }[];
  /** Small door fixed to the leg itself, facing forward. */ legDoor?: { w: number; h: number; y: number; color?: string };
  /** Single door hinged across the belly behind the leg: distance aft of the nose, width, length and lean aft in degrees. */ backDoor?: { d: number; w: number; h: number; lean: number; color?: string };
  /** Landing or taxi lights on the leg, and their height. */ lights?: { n: 1 | 2; y: number; r?: number };
  /** Torque links in front of the leg or behind it. */ links?: 'aft' | 'forward';
  /** Width of each tyre. */ w?: number; /** Thickness of the upper leg. */ r?: number; /** Share of the visible leg that is bare chrome. */ chrome?: number;
  /** Fairing over the wheel: true for a plain egg, or a teardrop of a given size. */ spat?: boolean | Spat; color?: string; /** Twin wheels: distance between their centres. */ spread?: number;
  /** Streamlined fairing round the upper leg, fixed to the belly: length and width at the top, height of its lower end. */ sleeve?: { l: number; w: number; to: number };
}
/** Teardrop wheel fairing: length, height, width, height of its centre, and how far its middle sits behind the axle. */
export interface Spat { l: number; h: number; w: number; y: number; aft?: number; color?: string }
export interface MainLeg {
  /** Where the top of the leg meets the aircraft: metres forward of the wheel, height, and distance from the centre line. */ top?: [x: number, y: number, z: number];
  /** Lever suspension: the wheel hangs behind the foot of the leg. */ trail?: number;
  /** Plain spring leg, tapered, with no shock absorber: Caravan, Air Tractor. */ spring?: boolean; /** Bend in a spring leg, as for `top`, and its width along the aircraft at the top (default round). */ bend?: [x: number, y: number, z: number]; flat?: number; r?: number;
  /** Side brace: end point, as for `top`. */ brace?: [x: number, y: number, z: number];
  /** Door on the leg: length along the aircraft, top and bottom height, and distance out from the wheel. */ door?: { l: number; top: number; bottom: number; out?: number; color?: string }; color?: string; spat?: boolean | Spat;
  /** The leg stands outboard of its wheel instead of inboard. */ outboard?: boolean;
  /** False for a leg that leaves no opening in the wing. */ well?: false;
  /** Width of each tyre, and with two side by side the distance of each from the leg. */ w?: number; pair?: number;
  /** Twin wheels: distance between their centres. */ spread?: number;
  /** Pair of struts spreading from the leg to both sides of the nacelle: end point as for `top`, with half the width between them as the last number. */ vee?: [x: number, y: number, half: number];
  /** Doors left hanging each side of the leg: metres forward of the wheel, height of the hinge, half the width between them, drop, and outward lean in degrees. */ flaps?: { from: number; to: number; y: number; half: number; drop: number; lean?: number; color?: string };
}

/** Tyre with round shoulders on a dished hub. Its axle runs along z. */
export function wheel(r: number, w: number) {
  const g = new THREE.Group(), h = w / 2, k = r * 0.56, seg = r > 0.4 ? 40 : 36, turn = (m: THREE.Mesh) => { m.rotation.y = -Math.PI / 2; g.add(m); return m; };
  turn(mesh(lathe([[h * 0.8, k], [h, k * 1.16], [h * 0.94, r * 0.84], [h * 0.62, r * 0.965], [h * 0.3, r], [-h * 0.3, r], [-h * 0.62, r * 0.965], [-h * 0.94, r * 0.84], [-h, k * 1.16], [-h * 0.8, k]], seg), rubber));
  for (const s of [1, -1]) {
    const f: [number, number][] = [[h * 0.5, 0.001], [h * 0.5, k * 0.28], [h * 0.36, k * 0.42], [h * 0.36, k * 0.78], [h * 0.86, k * 0.98], [h * 0.8, k * 1.02]]; const face = turn(mesh(lathe(f, 28), hub)); if (s < 0) face.rotation.y = Math.PI / 2;
    turn(mesh(lathe([[h * 0.72, 0.001], [h * 0.68, k * 0.2], [h * 0.45, k * 0.22]], 12), metal)).rotation.y = s * -Math.PI / 2;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, c = mesh(new THREE.CircleGeometry(k * 0.12, 8), dark, V(Math.cos(a) * k * 0.6, Math.sin(a) * k * 0.6, s * (h * 0.36 + 0.003))); if (s < 0) c.rotation.y = Math.PI; c.castShadow = false; g.add(c); }
  }
  g.userData.moves = true; join(g); return g;
}
/** Blunt in front, widest a third of the way back, tail raised to the level of its upper side. */
function teardrop(s: Spat, base: string) {
  const n = 16, k = 20, rings = Array.from({ length: n + 1 }, (_, i) => { const u = ((1 - Math.cos((i / n) * Math.PI)) / 2) * 0.96 + 0.0015, f = foil(u) * 2 * 0.98, x = (0.5 - u) * s.l - (s.aft ?? 0), y = s.y + s.h * 0.2 * Math.max(0, u - 0.35) ** 1.3; return Array.from({ length: k }, (_, j) => { const a = (j / k) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); return V(x, y + q * f * s.h / 2, Math.sign(c) * Math.abs(c) ** 0.85 * f * s.w / 2); }); });
  return mesh(loft(rings, 'both'), paint(s.color ?? base));
}
/** Two hinged arms that stop the lower leg from turning. `dir` is 1 for in front of the leg, -1 for behind. */
function links(g: THREE.Group, x0: number, y0: number, x1: number, y1: number, r: number, dir: number, mat: THREE.Material) {
  const out = V((x0 + x1) / 2 + dir * (r * 1.4 + (y1 - y0) * 0.42), (y0 + y1) / 2, 0); g.add(bar(V(x0 + dir * r, y0, 0), out, r * 1.5, r * 0.45, mat), bar(V(x1 + dir * r, y1, 0), out, r * 1.5, r * 0.45, mat)); const p = cyl(r * 0.28, out.clone().setZ(-r), out.clone().setZ(r), metal, 8); g.add(p);
}
/**
 * A gear door: a pressed sheet that hangs from `top`, a line of [along, height] points, with its lower corners rounded off and a slight bulge.
 * `drop` is how far it hangs at each end, `out` the side that faces away from the leg. The inner side is bare primer, as the wells are.
 */
function sheet(top: [number, number][], drop: [number, number], out: number, mat: THREE.Material, corner = 0.42, t = 0.018) {
  const n = 12, L = top.at(-1)![0] - top[0][0], a = Math.abs(L), round = Math.min(0.4 * a, corner * Math.max(...drop)), rings: THREE.Vector3[][] = [], inner: THREE.Vector3[][] = [], up = (x: number) => { let i = 0; while (i < top.length - 2 && (x - top[i + 1][0]) * Math.sign(L) > 0) i++; const [p, q] = [top[i], top[i + 1]]; return p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]); };
  for (let i = 0; i <= n; i++) {
    // Close together at the ends, where the corners turn.
    const u = (1 - Math.cos(i / n * Math.PI)) / 2, x = top[0][0] + L * u, e = Math.min(u, 1 - u) * a, cut = e < round ? round - Math.sqrt(round * round - (round - e) ** 2) : 0, y = up(x), h = drop[0] + (drop[1] - drop[0]) * u - cut, b = Math.max(...drop) * 0.05 * out;
    const line = (o: number) => [0, 0.35, 0.7, 1].map(k => V(x, y - h * k, o + b * 4 * k * (1 - k))); const f = line(out * t / 2), g = line(-out * t / 2); rings.push([...f, ...g.reverse()]); const back = line(-out * (t / 2 + 0.006)); back[3].lerp(back[2], 0.2); inner.push(back);
  }
  if (out < 0 !== L < 0) { rings.forEach(q => q.reverse()); inner.forEach(q => q.reverse()); }
  const pos: number[] = [], idx: number[] = []; inner.forEach((q, i) => q.forEach((v, j) => { pos.push(v.x, v.y, v.z); if (i && j) { const k = i * 4 + j; idx.push(k - 5, k - 1, k - 4, k - 4, k - 1, k); } })); const g = new THREE.Group(), back = mesh(surface(pos, idx), legPaint); back.castShadow = false; g.add(mesh(toCreasedNormals(loft(rings, 'both'), 0.7), mat), back); return g;
}
export interface Wheel { m: THREE.Object3D; r: number }

/** `turn` swivels with the steering and has its origin on the ground under the leg; `fixed` belongs to the fuselage. */
export function noseGear(s: AircraftSpec, leg: NoseLeg, skin: Skin, turn: THREE.Group, fixed: THREE.Group, base: string): Wheel[] {
  const R = s.gear.noseR, d = s.noseOverhang, belly = skin.bottom(d), type = leg.type ?? (s.length > 14.6 && s.gear.dual !== false ? 'twin' : 'fork'), r = leg.r ?? R * (type === 'twin' ? 0.24 : 0.2), mat = leg.color ? paint(leg.color, 0.45, 0.1) : legPaint, X = s.wheelbase, wheels: Wheel[] = [];
  const top = belly + r * 2, foot = type === 'fork' ? R * 2.28 : R, rake = leg.rake ?? 0, x = (y: number) => -rake * (y - R) / Math.max(0.2, top - R), split = foot + (belly - foot) * (leg.chrome ?? 0.42);
  // Shock absorber: chrome piston in a painted cylinder, with a collar where they meet.
  turn.add(cyl(r * 0.72, V(x(foot), foot, 0), V(x(split), split, 0), chrome, 14), cyl(r, V(x(split), split, 0), V(x(top), top, 0), mat, 16), cyl(r * 1.28, V(x(split), split - r * 0.2, 0), V(x(split), split + r * 0.7, 0), metal, 16), cyl(r * 1.15, V(x(foot), foot - r * 0.4, 0), V(x(foot + r), foot + r, 0), mat, 14));
  // A damper across the leg that keeps the wheel from shaking, and a hose down the back.
  if (type !== 'twin' && R < 0.4) { const y = split + r * 1.3, a = x(y) - r * 1.25; turn.add(cyl(r * 0.36, V(a, y, -r * 1.9), V(a, y, r * 1.1), metal, 10), cyl(r * 0.16, V(a, y, r * 1.1), V(a, y, r * 2.1), chrome, 8)); const m = cyl(r * 0.13, V(x(foot) - r * 1.2, foot + r * 0.2, -r * 0.5), V(x(top) - r * 1.1, top, -r * 0.5), rubber, 5); m.castShadow = false; turn.add(m); }
  const gap = split - foot; if (gap > r * 1.5) links(turn, x(foot), foot + r * 0.4, x(split), split + r * 0.6, r, leg.links === 'forward' ? 1 : -1, mat);
  const put = (z: number, w: number) => { const q = wheel(R, w); q.position.set(0, R, z); turn.add(q); wheels.push({ m: q, r: R }); };
  if (type === 'twin') { const w = leg.w ?? R * 0.52, z = leg.spread ? leg.spread / 2 : r * 1.25 + w / 2 + 0.01; put(z, w); put(-z, w); turn.add(cyl(r * 0.42, V(0, R, -z - w * 0.4), V(0, R, z + w * 0.4), metal, 12)); }
  else {
    const w = leg.w ?? R * 0.6; put(0, w);
    for (const k of type === 'fork' ? [1, -1] : [1]) { const z = k * (w / 2 + r * 0.45); turn.add(bar(V(x(foot), foot, k * r * 0.3), V(x(foot) * 0.5, foot - R * 0.12, z), r * 1.7, r * 0.6, mat), bar(V(x(foot) * 0.5, foot - R * 0.1, z), V(0, R * 0.92, z), r * 1.5, r * 0.5, mat), cyl(r * 0.62, V(0, R, z - k * r * 0.4), V(0, R, z + k * r * 0.5), metal, 12)); }
    if (type === 'half') turn.add(cyl(r * 0.4, V(0, R, -w * 0.55), V(0, R, w * 0.6), metal, 10));
  }
  // Tow fitting: two pins outside the fork, or a lug ahead of the axle between twin wheels.
  if (type === 'twin') { turn.add(bar(V(r * 0.6, R, 0), V(r * 2.6, R, 0), r * 1.1, r * 0.8, metal), cyl(r * 0.34, V(r * 2.4, R, -r * 1.05), V(r * 2.4, R, r * 1.05), red, 10)); }
  else { const tz = Math.max(0.09, R * 0.45) * 1.4; turn.add(cyl(r * 0.4, V(0, R, -tz - 0.03), V(0, R, tz + 0.03), metal, 10)); for (const k of [1, -1]) turn.add(cyl(r * 0.5, V(0, R, k * (tz + 0.012)), V(0, R, k * (tz + 0.045)), red, 10)); }
  if (leg.lights) { const { n, y } = leg.lights, q = leg.lights.r ?? R * 0.26; for (const k of n === 2 ? [1, -1] : [0]) { const p = V(x(y) + r + q * 0.55, y, k * (q * 1.15)); const can = mesh(lathe([[q * 0.3, q * 0.86], [q * 0.42, q * 0.93], [q * 0.35, q], [-q * 0.3, q * 0.85], [-q * 0.6, q * 0.3], [-q * 0.6, 0.001]], 16), metal, p), lens = mesh(lathe([[q * 0.44, 0.001], [q * 0.41, q * 0.45], [q * 0.32, q * 0.87]], 16), lampGlass, p); turn.add(can, lens); } turn.add(cyl(r * 0.35, V(x(y) + r, y, -q), V(x(y) + r, y, q), metal, 8)); }
  if (leg.legDoor) { const { w, h, y, color } = leg.legDoor, q = box(0.03, h, w, V(x(y) + r * 1.9, y, 0), paint(color ?? base)); turn.add(q); }
  if (typeof leg.spat === 'object') turn.add(teardrop(leg.spat, base));
  else if (leg.spat) { const g = mesh(new THREE.SphereGeometry(0.5, 20, 14), paint(base), V(-R * 0.35, R * 1.12, 0)); g.scale.set(R * 3.6, R * 1.75, R * 1.05); turn.add(g); }
  if (leg.sleeve) { const q = leg.sleeve, y1 = belly + 0.12, at = (y: number, l: number, w: number) => Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * Math.PI * 2, u = (1 - Math.cos(a)) / 2; return V(X + l * (0.36 - u), y, Math.sign(Math.sin(a)) * foil(u) * w); }); fixed.add(mesh(loft([at(q.to, q.l * 0.74, q.w * 0.8), at(belly - 0.1, q.l * 0.85, q.w * 0.88), at(belly - 0.02, q.l, q.w), at(y1, q.l * 1.25, q.w * 1.25)], 'both'), paint(base))); }
  if (leg.brace !== 'none' && leg.bay) { const k = leg.brace === 'forward' ? 1 : -1, y = split + (belly - split) * 0.25, far = k > 0 ? X + d - leg.bay[0] - 0.08 : X + d - leg.bay[1] + 0.08; for (const z of [1, -1]) fixed.add(cyl(r * 0.36, V(X + x(y), y, z * r * 0.9), V(far, belly + 0.06, z * r * 1.5), mat, 8)); fixed.add(cyl(r * 0.3, V(X + x(y), y, -r * 1.2), V(X + x(y), y, r * 1.2), metal, 8)); }
  if (leg.bay) { const [a, b, w] = leg.bay, n = X + d; fixed.add(bay(skin, a, b, w, wellPaint(n - b, n - a, -w / 2, w / 2, Math.min(skin.bottom((a + b) / 2) + Math.max(0.35, w * 0.8), skin.at((a + b) / 2).y)))); }
  if (leg.backDoor) { const { d: at, w, h, lean, color } = leg.backDoor, g = new THREE.Group(); g.add(box(0.025, h, w, V(0, -h / 2, 0), paint(color ?? base)), box(0.012, h * 0.92, w * 0.9, V(0.018, -h / 2, 0), legPaint)); g.position.set(X + d - at, skin.bottom(at) + 0.02, 0); g.rotation.z = -lean * Math.PI / 180; fixed.add(g); }
  // Doors each side of the bay. Their upper edge follows the belly they close.
  for (const q of leg.doors ?? []) { const w = leg.bay?.[2] ?? 0.3, mid = (q.from + q.to) / 2, y = skin.bottom(mid), top = Array.from({ length: 7 }, (_, i): [number, number] => { const e = q.from + (q.to - q.from) * i / 6; return [mid - e, skin.bottom(e) - y]; }); for (const k of [1, -1]) { const g = sheet(top, [q.drop, q.drop * (q.taper ?? 0.8)], k, paint(q.color ?? base)); g.position.set(X + d - mid, y + 0.02, k * w / 2); g.rotation.x = -k * (q.lean ?? 12) * Math.PI / 180; fixed.add(g); } }
  return wheels;
}
export const lampGlass = finish(new THREE.MeshStandardMaterial({ color: '#aab1b5', roughness: 0.12, metalness: 0.55, emissive: '#26251f' }), 'keep');

/** Height of the wing's underside at a point, or null where there is no wing. */
function under(s: AircraftSpec, x: number, z: number, off = 0.006): number | null {
  const e = Math.abs(z), p = panels(s).find(q => q.name.startsWith('right') && /wing$/.test(q.name) && e >= q.root.le.z && e <= q.tip.le.z); if (!p) return null;
  const k = (e - p.root.le.z) / (p.tip.le.z - p.root.le.z), c = sectionAt(p, k), u = (c.le.x - x) / c.chord; return u > 0.02 && u < 0.98 ? wingPoint(p, k, u, -1, off).y : null;
}
/** Openings under a low wing that the main legs fold into, towards the body: a slot for the leg and a round end for the wheel. */
export function mainWells(s: AircraftSpec, leg: MainLeg, skin: Skin): THREE.Mesh | null {
  const R = s.gear.mainR, z = s.track / 2, t = leg.top ?? [0.05, 0, z * 0.97], half = s.fuselage.width / 2; if (leg.well === false || leg.spring || leg.spat || leg.flaps || leg.vee || s.gear.mainAxles > 1 || s.wing.y > s.fuselage.centreY || t[2] < half + 0.15) return null;
  const z1 = t[2] + 0.06, reach = Math.max(0.3, s.wing.y - R), zc = t[2] - reach, z0 = Math.max(half * 0.72, zc - R * 1.1), slot = Math.max(0.07, R * 0.36), n = 16, pos: number[] = [], idx: number[] = []; if (z0 > z1 - 0.2) return null;
  const y = (x: number, e: number) => under(s, x, e, 0.012);
  let top = 0; for (const side of [1, -1]) { const i0 = pos.length / 3; let rows = 0; for (let i = 0; i <= n; i++) { const e = z1 + (z0 - z1) * i / n, w = Math.max(slot, Math.sqrt(Math.max(0, (R * 1.1) ** 2 - (e - zc) ** 2))), a = y(t[0] + w, e), b = y(t[0] - w, e), c = y(t[0], e); if (a === null || b === null || c === null) continue; const lift = skin.bottom(noseX(s) - t[0]); if (e < half * 0.95 && lift < c) continue; pos.push(t[0] + w, a, side * e, t[0], c, side * e, t[0] - w, b, side * e); top = Math.max(top, c); if (rows++) { const k = i0 + rows * 3 - 6; for (const j of [0, 1]) side < 0 ? idx.push(k + j, k + j + 3, k + j + 1, k + j + 1, k + j + 3, k + j + 4) : idx.push(k + j, k + j + 1, k + j + 3, k + j + 1, k + j + 4, k + j + 3); } } }
  if (idx.length < 24) return null; const m = mesh(surface(pos, idx), wellPaint(t[0] - R * 1.1, t[0] + R * 1.1, z0, z1, top + 0.2)); m.castShadow = false; return m;
}
/** One main leg at (0, 0, z). */
export function mainGear(s: AircraftSpec, leg: MainLeg, xs: number[], side: 1 | -1, base: string, root: THREE.Group): Wheel[] {
  const g = s.gear, R = g.mainR, dual = g.dual ?? s.length > 14.6, w = leg.w ?? R * (dual ? 0.5 : 0.55), z = side * s.track / 2, mat = leg.color ? paint(leg.color, 0.45, 0.1) : legPaint, r = leg.r ?? R * 0.2, wheels: Wheel[] = [];
  const t = leg.top ?? [0.05, Math.max(s.wing.y, R * 2.4), s.track / 2 * 0.97], hip = V(t[0], t[1], side * t[2]), trail = leg.trail ?? 0, roof = !leg.spring && s.wing.y < s.fuselage.centreY ? under(s, hip.x, hip.z) : null, foot = V(trail, trail ? R * 1.25 : R, dual || leg.spring ? z : z - (leg.outboard ? -1 : 1) * side * (w / 2 + r * 0.9));
  // The leg always reaches into the wing, whatever height was given for its top.
  if (roof !== null && hip.y < roof + 0.06) hip.lerpVectors(foot, hip, (roof + 0.06 - foot.y) / (hip.y - foot.y));
  if (leg.spring && (leg.bend || leg.flat)) {
    // A tapered leaf, following its bend.
    const b = leg.bend, zi = z - side * (w * 0.62), path = new THREE.CatmullRomCurve3([V(0, R, zi), ...(b ? [V(0, R, zi).lerp(V(b[0], b[1], side * b[2]), 0.7), V(b[0], b[1], side * b[2])] : []), hip], false, 'centripetal'), n = 14, lw = leg.flat ?? r * 2.4, rings: THREE.Vector3[][] = [];
    for (let i = 0; i <= n; i++) { const t = i / n, c = path.getPointAt(t), a = path.getTangentAt(t), e = V(0, -a.z, a.y).normalize(), l = lw * (0.52 + 0.48 * t) / 2, h = r * (0.62 + 0.38 * t); rings.push(Array.from({ length: 16 }, (_, j) => { const q = j / 16 * Math.PI * 2, k = Math.cos(q), m = Math.sin(q); return c.clone().add(V(Math.sign(k) * Math.abs(k) ** 0.6 * l, 0, 0)).addScaledVector(e, Math.sign(m) * Math.abs(m) ** 0.8 * h); })); }
    root.add(mesh(loft(rings, 'both'), mat), cyl(R * 0.3, V(0, R, zi - side * r * 0.9), V(0, R, z - side * w * 0.3), metal, 20), cyl(r * 0.6, V(0, R, zi), V(0, R, z), metal));
  } else if (leg.spring) root.add(cyl(r * 0.75, V(0, R, z - side * w * 0.3), hip, mat, 12, r * 1.35), cyl(r * 0.6, V(0, R, z - side * w), V(0, R, z), metal));
  else {
    const mid = foot.clone().lerp(hip, 0.45); root.add(cyl(r * 0.74, foot, mid, chrome, 14), cyl(r, mid, hip, mat, 16), cyl(r * 1.22, foot.clone().lerp(hip, 0.42), foot.clone().lerp(hip, 0.5), metal, 16), cyl(r * 1.1, foot.clone().add(V(0, -r * 0.6, 0)), foot.clone().add(V(0, r * 0.8, 0)), mat, 14));
    const k = new THREE.Group(); k.position.set(0, 0, foot.z); links(k, foot.x, foot.y + r * 0.6, mid.x, mid.y + r * 0.8, r * 0.9, trail ? -1 : 1, mat); root.add(k); if (trail) root.add(bar(foot, V(0, R, foot.z), r * 1.6, r * 0.9, mat));
  }
  if (xs.length > 1) root.add(cyl(R * 0.2, V(xs[0], R, z), V(xs.at(-1)!, R, z), mat, 14));
  if (leg.brace) root.add(cyl(r * 0.5, foot.clone().lerp(hip, 0.5), V(leg.brace[0], leg.brace[1], side * leg.brace[2]), mat, 10));
  if (leg.vee) for (const k of [1, -1]) root.add(cyl(r * 0.5, foot.clone().lerp(hip, 0.5), V(leg.vee[0], leg.vee[1], z + k * leg.vee[2]), mat, 10));
  if (leg.flaps) { const q = leg.flaps; for (const k of [1, -1]) { const l = Math.abs(q.to - q.from) / 2, g = sheet([[l, 0], [-l, 0]], [q.drop, q.drop], k, paint(q.color ?? base)); g.position.set((q.from + q.to) / 2, q.y, z + k * q.half); g.rotation.x = -k * (q.lean ?? 15) * Math.PI / 180; root.add(g); } }
  if (leg.door) { const q = leg.door, top = Math.max(q.top, (under(s, hip.x * 0.5, z + side * (q.out ?? 0)) ?? 0) - 0.01); const e = sheet([[q.l / 2, 0], [-q.l / 2, 0]], [top - q.bottom, top - q.bottom], side, paint(q.color ?? base), 0.14); e.position.set(hip.x * 0.5, top, z + side * ((q.out ?? (dual ? w * 1.6 : w * 0.75)) + (leg.outboard ? 0.03 : 0))); root.add(e); }
  // Brake line down the leg, and a brake on the inner side of each wheel.
  if (!leg.spat && !(leg.spring && leg.flat)) { const q = V(-r * 1.15, 0, -side * r * 0.5), a = foot.clone().add(q), b = foot.clone().lerp(hip, 0.5).add(q).add(V(-r * 0.7, 0, 0)), c = hip.clone().add(q); for (const [u, v] of [[a, b], [b, c]] as const) { const m = cyl(Math.max(0.006, r * 0.11), u, v, rubber, 5); m.castShadow = false; root.add(m); } }
  if (!leg.spat) for (const x of xs) { const m = box(R * 0.42, R * 0.34, Math.max(0.05, w * 0.3), V(x - R * 0.42, R * 1.22, z - side * (dual ? 0 : w * 0.62)), metal); m.castShadow = false; root.add(m); }
  for (const x of xs) { const o = leg.pair ?? (leg.spread ? leg.spread / 2 : r * 1.15 + w / 2); for (const k of dual ? [-1, 1] : [0]) { const q = wheel(R, w); q.position.set(x, R, z + k * o); root.add(q); wheels.push({ m: q, r: R }); } if (dual) root.add(cyl(r * 0.5, V(x, R, z - o), V(x, R, z + o), metal, 12)); else root.add(cyl(r * 0.5, V(x, R, z - side * w * 0.9), V(x, R, z), metal, 10)); }
  if (typeof leg.spat === 'object') { const q = teardrop(leg.spat, base); q.position.z = z; root.add(q); }
  else if (leg.spat) { const q = mesh(new THREE.SphereGeometry(0.5, 20, 14), paint(base), V(-R * 0.45, R * 1.1, z)); q.scale.set(R * 4, R * 1.8, w * 1.8); root.add(q); }
  return wheels;
}
