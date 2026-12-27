import * as THREE from 'three';
import { std } from '../render/aircraft-mesh.ts';
import { dress } from '../render/gfx/finish.ts';
import { LENS } from '../render/headlights.ts';
import { arc, type P2 } from '../render/slab.ts';
import { BLACK, Kit, STEEL, TYRE, V, YELLOW, dark, roadWheel, tag } from '../render/tug-mesh.ts';
import { AMBER, DECK, GREY, Post, RED, WHITE, arch, line, pair, sheet, slats } from '../load/bodies.ts';
import { BEACONS, CHUTE, EYES, HEAD, LAMPS, LIME, WHEELS } from './truck-mesh.ts';

/** The snow blower as somebody sees it who drives it. The three that work across the airport are the plain drawing in `truck-mesh.ts`, with the same sizes. x ahead, y up, z right, metres. */
const PAINT = tag(std(LIME, 0.4), 'paint'), CUT = tag(std('#b32a1c', 0.45), 'paint'), WORN = tag(std('#8f9598', 0.5, 0.5), 'worn'), INSIDE = tag(std('#6d2c20', 0.8), 'plain');
/** Where the driver sits. */ const SEAT = V(EYES.x - 0.1, EYES.y - 0.79, EYES.z);
/** Hood, and cab: its back, its front at the foot and at the roof, and half its width. */ const HOOD = { x0: -5.15, x1: 0.7, foot: 1.1, top: 2.42, half: 1.42 }, CAB = { back: 0.98, foot: 2.92, brow: 3.22, y0: 1.3, top: 3.3, half: 1.3 };
const front = (y: number) => CAB.foot + (CAB.brow - CAB.foot) * (y - CAB.y0) / (CAB.top - CAB.y0);
type M = THREE.Material;
const BIG = new Set<M>([PAINT, WHITE, GREY, CUT, WORN, dark]), whole = (k: Kit, g = new THREE.Group()) => { k.build(g); for (const o of g.children as THREE.Mesh[]) if (BIG.has(o.material as M)) o.castShadow = true; return g; };
const shape = (p: P2[]) => new THREE.Shape(p.map(q => new THREE.Vector2(...q)));
/** Hoses that hang between two points. */ const hose = (k: Kit, a: THREE.Vector3, b: THREE.Vector3, sag: number, r = 0.022) => { const m = a.clone().add(b).multiplyScalar(0.5); m.y -= sag; k.add(BLACK, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, m, b), 14, r, 7)); };

/** Frame, axles, tanks, steps and mudguards. */
function frame() {
  const k = new Kit(), [f, b] = WHEELS.x, r = WHEELS.r;
  for (const z of [-0.5, 0.5]) { k.box(dark, -5.05, 3.45, 0.74, 1.1, z - 0.02, z + 0.02); for (const y of [0.74, 1.08]) k.box(dark, -5.05, 3.45, y, y + 0.022, z - 0.09, z + 0.09); } for (let x = -4.7; x < 3.4; x += 1.15) k.box(dark, x - 0.06, x + 0.06, 0.8, 1.04, -0.5, 0.5);
  for (const x of [f, b]) { k.rod(dark, 0.1, V(x, r, -0.95), V(x, r, 0.95), 16); k.add(dark, new THREE.SphereGeometry(0.27, 20, 14).translate(x, r, 0)); for (const e of [-1, 1]) k.rod(dark, 0.17, V(x, r, e * 0.82), V(x, r, e * 0.98), 18); } k.rod(STEEL, 0.05, V(b, r, 0), V(f, r, 0), 12);
  pair((e, z) => {
    // Mudguards with flaps behind the wheels.
    sheet(k, BLACK, [...arc(f, r, 0.84, 176, 4, 18), ...arc(f, r, 0.81, 4, 176, 18)], ...z(0.92, 1.52), [], 0.01); sheet(k, BLACK, [...arc(b, r, 0.85, 172, 8, 18), ...arc(b, r, 0.79, 8, 172, 18)], ...z(HOOD.half - 0.03, 1.53), [], 0.01); for (const x of [f, b]) k.box(TYRE, x - 0.86, x - 0.84, 0.34, 0.74, ...z(0.95, 1.5));
    // Fuel on one side, tools and batteries on the other.
    if (e > 0) { k.rod(STEEL, 0.29, V(-2.2, 0.78, 1.08), V(-0.5, 0.78, 1.08), 30); for (const x of [-1.95, -0.75]) k.rod(BLACK, 0.298, V(x - 0.03, 0.78, 1.08), V(x + 0.03, 0.78, 1.08), 30); k.rod(BLACK, 0.06, V(-1.1, 0.95, 1.3), V(-1.1, 1.03, 1.36), 16); }
    else { for (const [x0, x1] of [[-2.2, -1.38], [-1.32, -0.5]]) { k.slab(dark, [[x0, 0.5], [x1, 0.5], [x1, 1.04], [x0, 1.04]], ...z(0.72, 1.36), 0.02); k.box(BLACK, (x0 + x1) / 2 - 0.08, (x0 + x1) / 2 + 0.08, 0.88, 0.91, ...z(1.36, 1.38)); } }
    // Two steps and a rail up to the door.
    for (const y of [0.52, 0.86]) { k.box(WORN, 0.41, 0.93, y, y + 0.035, ...z(1.08, 1.42)); for (let x = 0.47; x < 0.92; x += 0.08) k.box(dark, x - 0.012, x + 0.012, y + 0.035, y + 0.042, ...z(1.1, 1.4)); } for (const x of [0.44, 0.9]) k.box(dark, x - 0.02, x + 0.02, 0.52, 1.14, ...z(1.06, 1.1)); k.box(DECK, 0.42, 1.0, 1.14, 1.18, ...z(0.9, 1.44)); });
  // The arms that carry the head, with a ram on each.
  for (const e of [-1, 1]) { k.slab(dark, [[2.7, 0.78], [3.3, 0.62], [4.1, 0.55], [4.1, 0.78], [3.35, 0.86], [2.7, 1.04]], e * 0.72 - 0.06, e * 0.72 + 0.06, 0.012); k.rod(BLACK, 0.06, V(2.98, 1.36, e * 0.86), V(3.3, 1.06, e * 0.86), 16); k.rod(STEEL, 0.033, V(3.3, 1.06, e * 0.86), V(3.62, 0.76, e * 0.86), 14); hose(k, V(2.95, 1.2, e * 0.55), V(3.9, 1.3, e * 0.62), 0.22); }
  // Bumper and tow hook at the back.
  k.slab(BLACK, [[-5.32, 0.78], [-5.16, 0.78], [-5.16, 1.08], [-5.32, 1.08]], -1.4, 1.4, 0.02); k.box(dark, -5.4, -5.3, 0.84, 1.0, -0.14, 0.14); k.rod(STEEL, 0.022, V(-5.38, 0.8, 0), V(-5.38, 1.05, 0), 12); return whole(k);
}
/** Two engines under one hood with rounded shoulders, doors with louvres, stacks and a rail to walk along the top by. */
function hood() {
  const k = new Kit(), { x0, x1, foot, top, half: w } = HOOD, b = WHEELS.x[1], r = WHEELS.r, y = 2.02;
  k.box(dark, x0 + 0.1, x1 - 0.06, foot, y + 0.1, -0.86, 0.86); pair((e, z) => {
    sheet(k, PAINT, [[x0 + 0.02, foot], ...arch(b, r, 0.82, foot), [x1, foot], [x1, y - 0.002], [x0 + 0.02, y - 0.002]], ...z(w - 0.08, w), [], 0.016);
    // Louvres: air goes in ahead and comes out at the back.
    for (const [a, c] of [[x0 + 0.2, -4.3], [-0.56, 0.52]]) { k.box(BLACK, a, c, 1.26, 1.94, ...z(w, w + 0.006)); for (let i = 0; i < 9; i++) k.add(PAINT, new THREE.BoxGeometry(c - a - 0.05, 0.05, 0.008).rotateX(e * 0.6).translate((a + c) / 2, 1.315 + i * 0.072, e * (w + 0.016))); for (const x of [a, c]) k.box(PAINT, x - 0.02, x + 0.02, 1.24, 1.96, ...z(w, w + 0.032)); for (const h of [1.25, 1.95]) k.box(PAINT, a, c, h - 0.018, h + 0.018, ...z(w, w + 0.032)); }
    // Door gaps, hinges and handles.
    for (const x of [-4.2, -2.42, -0.68]) k.box(BLACK, x - 0.007, x + 0.007, x === -4.2 ? 1.3 : x < -2 ? 1.46 : 1.16, x === -2.42 ? 1.55 : y - 0.02, ...z(w - 0.002, w + 0.003)); k.box(BLACK, -4.2, -0.68, y - 0.026, y - 0.014, ...z(w - 0.002, w + 0.003)); for (const x of [-2.6, -0.9]) { k.box(BLACK, x - 0.09, x + 0.09, 1.44, 1.52, ...z(w, w + 0.005)); k.box(STEEL, x - 0.07, x + 0.07, 1.465, 1.495, ...z(w + 0.005, w + 0.028)); } for (const x of [-4.05, -2.25]) for (const h of [1.62, 1.9]) k.rod(BLACK, 0.014, V(x - 0.08, h, e * (w + 0.006)), V(x + 0.08, h, e * (w + 0.006)), 8);
    k.box(RED, x0 - 0.03, x0, 1.62, 1.86, ...z(1.14, 1.3)); k.box(AMBER, x0 - 0.028, x0, 1.5, 1.6, ...z(1.14, 1.3)); });
  // The top in three lids.
  const round = 0.3, cap = shape([[-w, y], [w, y], ...arc(w - round, top - round, round, 0, 90, 8), ...arc(-w + round, top - round, round, 90, 180, 8)]); for (const [a, c] of [[x0 + 0.02, -4.2], [-4.186, -0.687], [-0.673, x1]]) k.face(PAINT, cap, a, c, 0.012);
  // Radiator at the back, wall behind the cab.
  k.box(PAINT, x1 - 0.06, x1 - 0.004, foot, y, -w + 0.07, w - 0.07); k.box(PAINT, x0 + 0.03, x0 + 0.08, foot, y, -w + 0.07, w - 0.07); k.box(BLACK, x0 + 0.004, x0 + 0.03, 1.46, 2.2, -1.06, 1.06); slats(k, GREY, x0 - 0.004, 1.48, 2.18, -1.04, 1.04, 12); for (const z of [-1.06, 0, 1.06]) k.box(PAINT, x0 - 0.02, x0 + 0.03, 1.43, 2.23, z - 0.025, z + 0.025); for (const h of [1.44, 2.215]) k.box(PAINT, x0 - 0.02, x0 + 0.03, h - 0.02, h + 0.02, -1.08, 1.08);
  // Grip strip and rail along the top, lifting eyes, air cleaner.
  k.box(DECK, -4.9, 0.4, top, top + 0.008, -0.3, 0.3); for (const e of [-1, 1]) for (const x of [-4.7, -0.95]) k.add(BLACK, new THREE.TorusGeometry(0.06, 0.015, 8, 18, Math.PI).translate(x, top, e * 0.95)); line(k, BLACK, 0.02, [V(-4.7, top, 0.62), V(-4.7, 2.86, 0.62), V(-1.1, 2.86, 0.62), V(-1.1, top, 0.62)]); for (const x of [-3.5, -2.3]) k.rod(BLACK, 0.016, V(x, top, 0.62), V(x, 2.86, 0.62), 8); k.rod(BLACK, 0.17, V(-0.75, top - 0.02, -0.55), V(-0.75, top + 0.2, -0.55), 26); k.rod(BLACK, 0.23, V(-0.75, top + 0.2, -0.55), V(-0.75, top + 0.29, -0.55), 26, 0.19);
  // Two stacks in heat shields, with the pipe bent back at the top.
  for (const e of [-1, 1]) { const z = e * 0.92; k.rod(BLACK, 0.12, V(0.32, top - 0.16, z), V(0.32, 2.98, z), 22); for (let i = 0; i < 7; i++) k.rod(WORN, 0.123, V(0.32, 2.42 + i * 0.075, z), V(0.32, 2.445 + i * 0.075, z), 22); k.add(STEEL, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.32, 2.9, z), V(0.32, 3.16, z), V(0.27, 3.27, z), V(0.12, 3.34, z)]), 14, 0.07, 14)); k.rod(BLACK, 0.06, V(0.118, 3.341, z), V(0.112, 3.3435, z), 14); }
  return whole(k);
}
/** The cab: posts and a roof round glass on all sides, and inside it what the driver uses. */
function cab() {
  const k = new Kit(), { back, y0, top, half: w } = CAB, f = WHEELS.x[0], r = WHEELS.r, sill = 1.98, low = 1.72, head = 3.14; pair((e, z) => {
    const small: P2[] = [[back + 0.12, sill], [1.74, sill], [1.74, head], [back + 0.12, head]], door: P2[] = [[1.88, low], [front(low) - 0.13, low], [front(head) - 0.13, head], [1.88, head]];
    sheet(k, PAINT, [[back, 1.2], ...arch(f, r, 0.85, 1.2), [front(1.2), 1.2], [front(top), top], [back, top]], ...z(w - 0.07, w), [small, door], 0.014); for (const p of [small, door]) line(k, BLACK, 0.016, p.map(([x, y]) => V(x, y, e * (w - 0.012))), true);
    // Door gap, handle, hinges, and a rail beside the door.
    line(k, BLACK, 0.006, ([[1.81, 1.54], [1.81, 3.21], [front(3.21) - 0.05, 3.21], [front(1.62) - 0.05, 1.62]] as P2[]).map(([x, y]) => V(x, y, e * w))); k.box(BLACK, 1.86, 2.0, 1.62, 1.66, ...z(w, w + 0.026)); for (const y of [1.78, 2.9]) k.rod(BLACK, 0.018, V(front(y) - 0.055, y - 0.05, e * (w + 0.008)), V(front(y) - 0.055, y + 0.05, e * (w + 0.008)), 10); line(k, BLACK, 0.015, [V(1.0, 1.6, e * w), V(1.0, 1.66, e * (w + 0.07)), V(1.0, 2.7, e * (w + 0.07)), V(1.0, 2.76, e * w)]);
    // Two mirrors on an arm.
    line(k, BLACK, 0.016, [V(front(2.95), 2.95, e * w), V(front(2.95) + 0.1, 2.93, e * 1.74), V(front(2.1) + 0.2, 2.0, e * 1.74), V(front(2.1), 2.06, e * w)]); for (const [a, b] of [[2.42, 2.86], [2.12, 2.36]]) { const x = 3.3; k.slab(BLACK, [[x - 0.05, a], [x + 0.03, a], [x + 0.03, b], [x - 0.05, b]], ...z(1.62, 1.86), 0.018); k.box(STEEL, x - 0.056, x - 0.05, a + 0.025, b - 0.025, ...z(1.645, 1.835)); } });
  // Front and back: frames round the glass. The front leans out so that snow slides off it.
  const slope = Math.atan2(CAB.brow - CAB.foot, top - y0), panel = (x: number, tilt: number, s: THREE.Shape, d: number, m: M = PAINT) => k.add(m, new THREE.ExtrudeGeometry(s, { depth: d - 0.02, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelOffset: -0.01, bevelSegments: 2 }).applyMatrix4(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(0, 1, 0), V(-1, 0, 0))).rotateZ(-tilt).translate(x, y0, 0)), wall = (h0: number, h1: number, a: number, b: number, gap = 0) => { const s = shape([[-w + 0.06, h0], [w - 0.06, h0], [w - 0.06, h1], [-w + 0.06, h1]]); for (const [z0, z1] of gap ? [[-w + 0.14, -gap], [gap, w - 0.14]] : [[-w + 0.14, w - 0.14]]) s.holes.push(new THREE.Path([[z0, a], [z1, a], [z1, b], [z0, b]].map(p => new THREE.Vector2(...p as P2)))); return s; };
  const L = (top - y0) / Math.cos(slope); panel(CAB.foot, slope, wall(-0.1, L, 0.44, L - 0.17), 0.06); panel(back + 0.06, 0, wall(-0.1, top - y0, sill - y0 + 0.5, head - y0), 0.05);
  { const q = (h: number, z: number) => V(front(y0 + h * Math.cos(slope)) + 0.004, y0 + h * Math.cos(slope), z); line(k, BLACK, 0.016, [q(0.44, -w + 0.14), q(0.44, w - 0.14), q(L - 0.17, w - 0.14), q(L - 0.17, -w + 0.14)], true); for (const z of [-0.72, 0.5]) { const a = q(0.4, z), b = q(1.12, z + 0.42); a.x += 0.03; b.x += 0.03; k.rod(BLACK, 0.012, a, b, 8); const c = q(0.72, z + 0.42), d = q(1.5, z + 0.42); c.x += 0.02; d.x += 0.02; k.rod(BLACK, 0.012, c, d, 8); k.rod(BLACK, 0.035, V(a.x - 0.03, a.y, a.z), V(a.x + 0.02, a.y, a.z), 14); } }
  // Roof with a brow, a bar for the lamps, air conditioning behind.
  k.slab(WHITE, [[back - 0.06, top], [3.42, top], [3.46, top + 0.04], [3.36, top + 0.13], [1.1, top + 0.15], [back - 0.06, top + 0.1]], -w - 0.05, w + 0.05, 0.022); k.slab(GREY, [[1.12, top + 0.14], [1.76, top + 0.14], [1.7, top + 0.3], [1.18, top + 0.3]], -0.42, 0.42, 0.012); for (let i = 0; i < 6; i++) k.box(BLACK, 1.24 + i * 0.07, 1.27 + i * 0.07, top + 0.3, top + 0.304, -0.34, 0.34); k.rod(BLACK, 0.006, V(1.05, top + 0.1, -1.1), V(0.95, top + 0.85, -1.1), 6);
  for (const [x, y, z] of LAMPS) { k.slab(BLACK, [[x - 0.02, y - 0.09], [x + 0.13, y - 0.09], [x + 0.13, y + 0.08], [x - 0.02, y + 0.05]], z - 0.12, z + 0.12, 0.02); k.box(LENS.front, x + 0.13, x + 0.136, y - 0.066, y + 0.055, z - 0.095, z + 0.095); }
  BEACONS.forEach(([x, y, z], i) => { const foot = i < 2 ? top + 0.12 : 2.34; k.rod(BLACK, 0.035, V(x, foot, z), V(x, y - 0.12, z), 12); k.rod(BLACK, 0.105, V(x, y - 0.13, z), V(x, y - 0.09, z), 22); k.rod(AMBER, 0.09, V(x, y - 0.09, z), V(x, y + 0.06, z), 22, 0.075); });
  // Inside.
  const at = SEAT; k.box(DECK, back + 0.06, 2.96, at.y - 0.36, at.y - 0.3, -w + 0.08, w - 0.08); k.box(WHITE, back + 0.06, 3.1, top - 0.012, top - 0.002, -w + 0.08, w - 0.08); k.slab(BLACK, [[2.8, 1.7], [3.0, 1.7], [3.02, 2.06], [2.98, 2.12], [2.78, 2.06]], -w + 0.09, w - 0.09, 0.02); k.slab(BLACK, [[2.68, 2.04], [2.99, 2.04], [3.02, 2.24], [2.92, 2.33], [2.86, 2.33], [2.7, 2.1]], at.z - 0.34, at.z + 0.34, 0.014);
  // Beside the seat: an armrest with the stick for the chute, and switches; a screen on a stalk.
  k.slab(BLACK, [[1.95, at.y + 0.02], [2.52, at.y + 0.05], [2.52, at.y + 0.15], [1.95, at.y + 0.17]], at.z - 0.6, at.z - 0.42, 0.02); k.rod(dark, 0.03, V(2.1, at.y - 0.3, at.z - 0.51), V(2.1, at.y + 0.04, at.z - 0.51), 12); k.rod(BLACK, 0.011, V(2.45, at.y + 0.14, at.z - 0.51), V(2.47, at.y + 0.25, at.z - 0.51), 10); k.add(BLACK, new THREE.CapsuleGeometry(0.024, 0.06, 6, 14).translate(2.472, at.y + 0.28, at.z - 0.51)); for (const [i, m] of [RED, YELLOW, WHITE].entries()) k.box(m, 2.3, 2.33, at.y + 0.158, at.y + 0.175, at.z - 0.57 + i * 0.045, at.z - 0.545 + i * 0.045);
  k.rod(dark, 0.012, V(2.86, 2.05, -0.12), V(2.82, 2.3, -0.1), 10); k.slab(BLACK, [[2.8, 2.28], [2.83, 2.28], [2.86, 2.5], [2.83, 2.5]], -0.26, 0.06, 0.008); return whole(k);
}
/** All its glass in one mesh. */
function glass() {
  const m = new THREE.MeshStandardMaterial({ color: '#0d181e', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false }), p: number[] = [], quad = (...q: [number, number, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) p.push(...q[i]); }, w = CAB.half - 0.12, z = CAB.half - 0.035;
  quad([front(1.7) - 0.03, 1.7, -w], [front(1.7) - 0.03, 1.7, w], [front(3.15) - 0.03, 3.15, w], [front(3.15) - 0.03, 3.15, -w]); quad([CAB.back + 0.03, 2.46, -w], [CAB.back + 0.03, 2.46, w], [CAB.back + 0.03, 3.15, w], [CAB.back + 0.03, 3.15, -w]);
  for (const e of [-1, 1]) { quad([1.09, 1.97, e * z], [1.75, 1.97, e * z], [1.75, 3.15, e * z], [1.09, 3.15, e * z]); quad([1.87, 1.71, e * z], [front(1.71) - 0.12, 1.71, e * z], [front(3.15) - 0.12, 3.15, e * z], [1.87, 3.15, e * z]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const q = new THREE.Mesh(g, m); q.renderOrder = 1; return q;
}
/** Housing of the cutters, open to the front, with the fan behind them. */
function housing() {
  const k = new Kit(), { half: h, x, y, r } = HEAD, back = x - 0.95, nose = x + 0.5, top = 2.02, R = r + 0.09, a = arc(x, y, R, 252, 96, 20), b = arc(x, y, R + 0.045, 96, 252, 20);
  sheet(k, PAINT, [...a, ...b], -h, h, [], 0.008); sheet(k, INSIDE, [...arc(x, y, R - 0.012, 252, 96, 20), ...arc(x, y, R - 0.004, 96, 252, 20)], -h + 0.03, h - 0.03, [], 0.002); k.slab(PAINT, [[x - 0.3, top - 0.1], [nose - 0.06, top - 0.1], [nose - 0.02, top - 0.05], [nose - 0.06, top], [x - 0.3, top]], -h, h, 0.014); k.slab(CUT, [[nose - 0.1, top - 0.13], [nose + 0.0, top - 0.13], [nose + 0.0, top - 0.04], [nose - 0.1, top - 0.04]], -h + 0.02, h - 0.02, 0.012);
  pair((e, z) => { sheet(k, PAINT, [[back, 0.14], [nose, 0.1], [nose, top + 0.02], [back + 0.42, top + 0.02], [back, top - 0.42]], ...z(h - 0.01, h + 0.05), [], 0.014); k.slab(WORN, [[nose - 0.05, 0.04], [nose + 0.07, 0.04], [nose + 0.05, top + 0.08], [nose - 0.05, top + 0.08]], ...z(h - 0.028, h + 0.068), 0.01); for (let i = 0; i < 7; i++) k.rod(dark, 0.02, V(nose, 0.24 + i * 0.27, e * (h + 0.066)), V(nose, 0.24 + i * 0.27, e * (h + 0.08)), 8);
    // Shoe it slides on, ribs, the bearing of the cutter's shaft, a rod that shows the driver where the corner is.
    k.slab(WORN, [[back + 0.1, 0.02], [nose - 0.25, 0.02], [nose - 0.1, 0.12], [nose - 0.1, 0.22], [back + 0.1, 0.22]], ...z(h + 0.052, h + 0.13), 0.012); k.box(PAINT, back + 0.3, back + 0.36, 0.24, 1.8, ...z(h + 0.045, h + 0.085)); k.rod(dark, 0.2, V(x, y, e * (h + 0.045)), V(x, y, e * (h + 0.1)), 26); k.rod(STEEL, 0.09, V(x, y, e * (h + 0.1)), V(x, y, e * (h + 0.125)), 18); for (let i = 0; i < 6; i++) { const q = i * Math.PI / 3; k.rod(STEEL, 0.018, V(x + 0.15 * Math.cos(q), y + 0.15 * Math.sin(q), e * (h + 0.1)), V(x + 0.15 * Math.cos(q), y + 0.15 * Math.sin(q), e * (h + 0.112)), 6); }
    k.rod(AMBER, 0.016, V(nose - 0.08, top, e * h), V(nose - 0.08, top + 1.2, e * h), 8); k.add(AMBER, new THREE.SphereGeometry(0.035, 12, 8).translate(nose - 0.08, top + 1.2, e * h)); });
  k.slab(WORN, [[x - 0.5, 0.03], [x + 0.24, 0.03], [x + 0.2, 0.075], [x - 0.5, 0.09]], -h + 0.03, h - 0.03, 0.006); for (const z of [-1.2, -0.6, 0.6, 1.2]) k.slab(PAINT, [[back - 0.02, 0.5], [back + 0.12, 0.3], [back + 0.18, 1.7], [back + 0.06, 1.5]], z - 0.025, z + 0.025, 0.006);
  // Fan case with a bolted rim, and the round base that the chute turns on.
  k.rod(PAINT, 0.98, V(3.36, 1.12, -0.1), V(4.02, 1.12, -0.1), 44); for (const q of [3.36, 3.96]) k.rod(PAINT, 1.03, V(q, 1.12, -0.1), V(q + 0.05, 1.12, -0.1), 44); for (let i = 0; i < 18; i++) { const t = i / 18 * Math.PI * 2; k.rod(dark, 0.022, V(3.345, 1.12 + 0.99 * Math.sin(t), -0.1 + 0.99 * Math.cos(t)), V(3.36, 1.12 + 0.99 * Math.sin(t), -0.1 + 0.99 * Math.cos(t)), 6); } k.rod(dark, 0.3, V(3.1, 1.0, -0.1), V(3.36, 1.0, -0.1), 24);
  k.rod(PAINT, 0.36, V(CHUTE.x, 1.66, CHUTE.z), V(CHUTE.x, CHUTE.y - 0.09, CHUTE.z), 28); k.rod(dark, 0.46, V(CHUTE.x, CHUTE.y - 0.09, CHUTE.z), V(CHUTE.x, CHUTE.y - 0.02, CHUTE.z), 36); for (let i = 0; i < 36; i++) { const t = i / 36 * Math.PI * 2; k.add(dark, new THREE.BoxGeometry(0.04, 0.05, 0.034).translate(0.47, 0, 0).rotateY(t).translate(CHUTE.x, CHUTE.y - 0.055, CHUTE.z)); } k.rod(BLACK, 0.09, V(CHUTE.x - 0.52, 1.76, CHUTE.z + 0.1), V(CHUTE.x - 0.52, 1.99, CHUTE.z + 0.1), 16);
  return whole(k);
}
/** The cutters: two ribbons a side, wound from the ends towards the fan, with teeth bolted to their edge. Turns about z. */
function drum() {
  const k = new Kit(), { half, r } = HEAD, n = 44, turns = 1.35 * Math.PI * 2 * 0.62, pos: number[] = [], ix: number[] = []; k.rod(dark, 0.12, V(0, 0, -half + 0.04), V(0, 0, half - 0.04), 20); k.rod(CUT, 0.2, V(0, 0, -0.16), V(0, 0, 0.16), 24);
  const at = (s: number, j: number, i: number, d: number, o = 0) => { const a = j * Math.PI * 2 / 3 + s * i / n * turns; return V(Math.cos(a) * d, Math.sin(a) * d, s * (0.14 + (half - 0.22) * i / n + o)); };
  for (const s of [-1, 1]) for (let j = 0; j < 3; j++) { const from = pos.length / 3; for (let i = 0; i <= n; i++) for (const [d, o] of [[r * 0.6, 0], [r - 0.05, 0], [r - 0.05, 0.022], [r * 0.6, 0.022]]) { const p = at(s, j, i, d, o); pos.push(p.x, p.y, p.z); }
    for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) { const a = from + i * 4 + q, b = from + i * 4 + (q + 1) % 4; ix.push(...s > 0 ? [a, a + 4, b, b, a + 4, b + 4] : [a, b, a + 4, b, b + 4, a + 4]); }
    for (let i = 1; i < n; i += 3) { const p = at(s, j, i, r - 0.045, 0.011), t = Math.atan2(p.y, p.x); k.add(WORN, new THREE.BoxGeometry(0.1, 0.085, 0.034).rotateZ(t).translate(p.x, p.y, p.z)); } for (const i of [5, 16, 27, 38]) k.rod(dark, 0.028, at(s, j, i, 0.08, 0.011), at(s, j, i, r * 0.64, 0.011), 8); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); const flat = g.toNonIndexed(); flat.computeVertexNormals(); flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(flat.attributes.position.count * 2), 2)); k.add(CUT, flat); return whole(k);
}
/** The chute, pointing along +x: a round pipe that bends over, a hood at its end with a ram, and a ladder of hoses. Turns about y at its foot. */
function spout() {
  const k = new Kit(), H = CHUTE.tall, way = new THREE.CatmullRomCurve3([V(0, 0, 0), V(-0.05, 0.45, 0), V(-0.05, 0.95, 0), V(0.06, H - 0.28, 0), V(0.3, H - 0.02, 0)]); k.rod(PAINT, 0.4, V(0, -0.02, 0), V(0, 0.05, 0), 32); k.add(PAINT, new THREE.TubeGeometry(way, 26, 0.27, 22)); for (const t of [0.04, 0.42, 0.98]) { const p = way.getPointAt(t), d = way.getTangentAt(t).multiplyScalar(0.03); k.rod(dark, 0.3, p.clone().sub(d), p.clone().add(d), 26); }
  // The hood is open below, so that the snow can be laid down close by.
  const S = (e: number) => sheet(k, CUT, [[0.2, H - 0.16], [0.38, H - 0.28], [0.72, H - 0.02], [0.7, H + 0.17], [0.4, H + 0.26], [0.12, H + 0.13]], e * 0.27 - 0.012, e * 0.27 + 0.012, [], 0.003); S(1); S(-1); line(k, CUT, 0.012, [V(0.12, H + 0.13, 0.27), V(0.12, H + 0.13, -0.27)]); k.slab(CUT, [[0.12, H + 0.11], [0.4, H + 0.24], [0.7, H + 0.15], [0.7, H + 0.18], [0.4, H + 0.27], [0.11, H + 0.14]], -0.28, 0.28, 0.006); k.rod(BLACK, 0.035, V(-0.34, H - 0.42, 0), V(-0.14, H - 0.08, 0), 14); k.rod(STEEL, 0.02, V(-0.14, H - 0.08, 0), V(0.1, H + 0.16, 0), 12); hose(k, V(-0.36, 0.1, 0.06), V(-0.34, H - 0.42, 0.04), -0.1, 0.016); return whole(k);
}
/** Name, number and red and white boards. */
function signs(number: number) {
  const W = 1024, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!; g.textBaseline = 'middle'; g.font = 'italic 900 118px "Arial Narrow",Arial,sans-serif'; g.fillStyle = '#1c2321'; g.fillText('BOREAS', 8, 66, 480); g.fillStyle = '#b32a1c'; g.fillText('900', 520, 66, 230);
  g.fillStyle = '#f1f2ee'; g.fillRect(790, 4, 226, 226); g.fillStyle = '#1c2321'; g.textAlign = 'center'; g.font = '900 56px Arial,sans-serif'; g.fillText('SNOW', 903, 44, 200); g.font = '900 160px Arial,sans-serif'; g.fillText(String(number), 903, 150);
  g.save(); g.beginPath(); g.rect(4, 140, 760, 100); g.clip(); g.fillStyle = '#f1f2ee'; g.fillRect(4, 140, 760, 100); g.fillStyle = '#b32a1c'; for (let x = -100; x < 800; x += 95) { g.beginPath(); g.moveTo(x, 240); g.lineTo(x + 47, 240); g.lineTo(x + 147, 140); g.lineTo(x + 100, 140); g.fill(); } g.restore(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const pos: number[] = [], uv: number[] = [], put = (a: THREE.Vector3, r: THREE.Vector3, u: THREE.Vector3, [x, y, w, h]: number[]) => { const q = [a, a.clone().add(r), a.clone().add(r).add(u), a.clone().add(u)], v = [[x, y + h], [x + w, y + h], [x + w, y], [x, y]]; for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(q[i].x, q[i].y, q[i].z); uv.push(v[i][0] / W, 1 - v[i][1] / H); } }, NAME = [0, 4, 760, 122], BOARD = [8, 144, 752, 92], NO = [790, 4, 226, 226];
  for (const e of [1, -1]) { const on = (x0: number, x1: number, y0: number, y1: number, z: number, cell: number[]) => put(V(e > 0 ? x0 : x1, y0, e * z), V(e * (x1 - x0), 0, 0), V(0, y1 - y0, 0), cell); on(-3.9, -1.16, 1.57, 1.97, HOOD.half + 0.008, NAME); on(-2.3, -0.8, 1.2, 1.38, HOOD.half + 0.004, BOARD); on(HEAD.x - 0.52, HEAD.x + 0.4, 1.5, 1.63, HEAD.half + 0.054, BOARD); on(1.2, 1.62, 1.5, 1.92, CAB.half + 0.004, NO); }
  put(V(HOOD.x0 - 0.175, 0.84, -1.3), V(0, 0, 1.1), V(0, 0.18, 0), BOARD); put(V(HOOD.x0 - 0.175, 0.84, 0.2), V(0, 0, 1.1), V(0, 0.18, 0), BOARD);
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.computeVertexNormals(); return new THREE.Mesh(q, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
}

/** The whole truck. What turns is a group of its own. */
export class BlowerRig {
  readonly root = new THREE.Group(); readonly drum = drum(); readonly spout = spout(); /** Each wheel turns about z inside a group that steers: front left, front right, back left, back right. */ readonly wheels: THREE.Group[] = []; readonly post: Post; readonly seat = SEAT;
  constructor(number: number) {
    this.root.add(frame(), hood(), cab(), housing(), signs(number), glass()); this.post = new Post(this.root, SEAT, V(SEAT.x + 0.57, SEAT.y + 0.268, SEAT.z), 0.963); this.drum.position.set(HEAD.x, HEAD.y, 0); this.spout.position.set(CHUTE.x, CHUTE.y, CHUTE.z); this.root.add(this.drum, this.spout);
    for (const x of WHEELS.x) for (const e of [-1, 1]) { const h = new THREE.Group(), w = roadWheel(WHEELS.r, WHEELS.w, e, WHITE); h.position.set(x, WHEELS.r, e * WHEELS.z); h.add(w); h.userData.moves = w.userData.moves = true; this.wheels.push(w); this.root.add(h); } for (const o of [this.drum, this.spout]) o.userData.moves = true; dress(this.root);
  }
  /** Only what was made for this one: the paints are shared. */ dispose() { this.root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); const k = m.material as THREE.MeshStandardMaterial; if (k.map || k.transparent) { k.map?.dispose(); k.dispose(); } }); }
}
