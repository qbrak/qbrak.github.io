import * as THREE from 'three';
import { arc, pad, slab, type P2 } from './slab.ts';
import type { Soup } from './soup.ts';

/**
 * Trucks, semi-trailers and small tugs that stand at the freight building. Drawn from the side like the other vehicles, with rounded edges,
 * in the vehicle's own frame: x forward from the middle of its length, y up, ground at 0. No make, name or plate.
 */
const GLASS = '#1c252c', RUBBER = '#17191a', FRAME = '#2a2d30', STEEL = '#aeb4b7', CHROME = '#c9cecf', LAMP = '#c3cdce', AMBER = '#d9822b', RED = '#9c1f1b', TEAL = '#2f6f7d', GOLD = '#d08f3c';
type Bend = (p: THREE.Vector3) => void;
class Kit {
  constructor(private s: Soup, private m: THREE.Matrix4) {}
  add(g: THREE.BufferGeometry, c: string, bend?: Bend) { if (bend) { const a = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); bend(v); a.setXYZ(i, v.x, v.y, v.z); } } this.s.add(g, this.m, c); g.dispose(); }
  /** A profile from the side, `w` wide around `z`, or the same on both sides. */
  slab(p: P2[], w: number, c: string, { z = 0, both = false, round = 0.03, bend }: { z?: number; both?: boolean; round?: number; bend?: Bend } = {}) { for (const e of both ? [1, -1] : [1]) this.add(slab(p, w, round, round < 0.02 ? 1 : 2).translate(0, 0, z * e), c, bend); }
  /** A shape seen from above, x and z, from `y0` up to `y1`. */
  plan(p: P2[], y0: number, y1: number, c: string, round = 0.03) { this.add(slab(p, y1 - y0, round).rotateX(Math.PI / 2).translate(0, (y0 + y1) / 2, 0), c); }
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, c: string, both = false) { for (const e of both ? [1, -1] : [1]) this.add(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, e * (z0 + z1) / 2), c); }
  /** A bar between two points, on both sides. */
  bar(a: [number, number, number], b: [number, number, number], r: number, c: string) { for (const e of [1, -1]) { const p = new THREE.Vector3(a[0], a[1], a[2] * e), q = new THREE.Vector3(b[0], b[1], b[2] * e), d = q.clone().sub(p); this.add(new THREE.CylinderGeometry(r, r, d.length(), 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2), c); } }
  /** A pair of wheels on one axle, their outer faces at `half`. `deep` is how far the rim is set in: behind for twin wheels. */
  wheels(x: number, r: number, w: number, half: number, rim: string, deep = 0.05) {
    const lathe = (p: P2[], n: number) => new THREE.LatheGeometry(p.map(([a, b]) => new THREE.Vector2(a, b)), n).rotateX(Math.PI / 2), k = r * 0.62;
    for (const e of [1, -1]) { const put = (g: THREE.BufferGeometry, c: string) => { if (e < 0) g.rotateY(Math.PI); this.add(g.translate(x, r, e * half), c); };
      put(lathe([[k, -w], [r * 0.9, -w], [r, -w + 0.05], [r, -0.05], [r * 0.93, 0], [k + 0.02, -0.006]], 18), RUBBER); put(lathe([[k + 0.02, -0.004], [k, -0.012], [k * 0.94, -deep], [k * 0.5, -deep * 0.9], [k * 0.42, -deep * 0.35], [k * 0.3, -deep * 0.2], [0.0001, -deep * 0.2]], 16), rim);
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; put(new THREE.CircleGeometry(r * 0.075, 6).translate(Math.cos(a) * k * 0.72, Math.sin(a) * k * 0.72, -deep * 0.9 + 0.012), RUBBER); } }
  }
}
const ring = (x0: number, x1: number, half: number, r0: number, r1: number): P2[] => [...arc(x1 - r1, half - r1, r1, 90, 0, 4), ...arc(x1 - r1, -half + r1, r1, 0, -90, 4), ...arc(x0 + r0, -half + r0, r0, -90, -180, 2), ...arc(x0 + r0, half - r0, r0, 180, 90, 2)];

/** A cargo box with a metal frame, seams between its panels, colored bands and a roll-up door at the back. */
function cargo(k: Kit, x0: number, x1: number, y0: number, y1: number, b: number, c: string, bands: boolean) {
  k.plan(ring(x0, x1, b, 0.03, 0.16), y0, y1, c, 0.025); k.plan(ring(x0 - 0.012, x1 + 0.012, b + 0.012, 0.03, 0.17), y0 - 0.05, y0 + 0.09, STEEL, 0.01); k.plan(ring(x0 - 0.012, x1 + 0.012, b + 0.012, 0.03, 0.17), y1 - 0.1, y1 - 0.02, STEEL, 0.01);
  const n = Math.round((x1 - x0) / 1.05); for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n; k.box(x - 0.018, y0 + 0.09, b - 0.02, x + 0.018, y1 - 0.1, b + 0.006, '#cfd3d2', true); }
  if (bands) { const at = y0 + (y1 - y0) * 0.26, sweep = (y: number, h: number, colour: string) => k.slab([[x0 + 0.35, y], [x1 - 1.5, y], [x1 - 0.45, y + 0.62], [x1 - 0.45 - h * 0.8, y + 0.62 + h * 0.5], [x1 - 1.56, y + h], [x0 + 0.35, y + h]], 0.02, colour, { z: b + 0.004, both: true, round: 0.002 }); sweep(at, 0.26, TEAL); sweep(at + 0.36, 0.09, GOLD); }
  // The back: a steel frame around slats, a latch, and lamps along the sill.
  for (const e of [1, -1]) k.box(x0 - 0.05, y0 - 0.02, Math.min(e * b, e * (b - 0.13)), x0 + 0.03, y1 - 0.035, Math.max(e * b, e * (b - 0.13)), STEEL); k.box(x0 - 0.05, y1 - 0.2, -b + 0.13, x0 + 0.03, y1 - 0.035, b - 0.13, STEEL); k.box(x0 - 0.05, y0 - 0.02, -b + 0.13, x0 + 0.03, y0 + 0.1, b - 0.13, STEEL);
  const m = 7, lo = y0 + 0.1, hi = y1 - 0.2; for (let i = 0; i < m; i++) { const a = lo + (hi - lo) * i / m, d = (hi - lo) / m; k.box(x0 - 0.024, a + 0.012, -b + 0.13, x0 - 0.004, a + d - 0.012, b - 0.13, '#dfe2e0'); } k.box(x0 - 0.05, lo + 0.2, -0.1, x0 - 0.02, lo + 0.27, 0.1, FRAME);
  for (const z of [0.12, 0.28]) k.box(x0 - 0.075, y0 - 0.005, b - z - 0.12, x0 - 0.045, y0 + 0.085, b - z, z < 0.2 ? RED : LAMP, true); for (const z of [-0.2, 0, 0.2]) k.box(x0 - 0.065, y1 - 0.12, z - 0.04, x0 - 0.045, y1 - 0.08, z + 0.04, RED); for (const x of [x0 + 0.3, (x0 + x1) / 2, x1 - 0.4]) k.box(x - 0.05, y0 + 0.01, b, x + 0.05, y0 + 0.055, b + 0.024, x < x0 + 1 ? RED : AMBER, true);
}

/** A delivery truck, 9.6 m long. */
export function boxTruck(s: Soup, m: THREE.Matrix4, paint: string) {
  const k = new Kit(s, m), F = 3.72, B = -2.75, R = 0.48;
  // The cab leans in above the doors, and the hood gets narrower towards the front.
  const ease = (t: number) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); }, cab: Bend = p => { p.z *= (1 - 0.13 * Math.max(0, p.y - 1.75)) * (1 - 0.05 * ease((p.x - 2.6) / 0.6) * Math.max(0, p.y - 1.75)); }, hood: Bend = p => { p.z *= 1 - 0.24 * ease((p.x - 2.9) / 1.9) - 0.1 * Math.max(0, p.y - 1.3); };
  k.slab([[1.95, 0.8], [3.0, 0.8], [3.12, 1.1], [3.14, 1.7], [3.06, 1.82], [1.95, 1.82]], 2.14, paint, { round: 0.06, bend: cab });
  k.slab([[3, 0.8], [4.5, 0.8], [4.66, 0.95], [4.7, 1.2], [4.65, 1.4], [4.52, 1.53], [4.3, 1.62], [3.9, 1.7], [3.4, 1.77], [3, 1.81]], 1.86, paint, { round: 0.1, bend: hood });
  k.slab([...arc(F, R, 0.56, 176, 4, 9), [4.52, 0.5], [4.62, 0.62], [4.66, 0.95], [4.58, 1.16], [4.38, 1.28], [4.05, 1.33], [3.55, 1.33], [3.25, 1.27], [3.08, 1.1], [3.02, 0.85], [3.02, 0.5]], 0.5, paint, { z: 0.865, both: true, round: 0.06 });
  // Windows, with a roof over them, posts, and a rounded shield that leads the wind over the box.
  k.slab([[3.05, 1.8], [2.72, 2.38], [2.6, 2.54], [2.02, 2.56], [2, 1.8]], 1.98, GLASS, { round: 0.05, bend: cab }); k.slab([[2.79, 2.44], [2.68, 2.58], [2.5, 2.67], [2.2, 2.71], [1.95, 2.7], [1.95, 2.46]], 2.1, paint, { round: 0.07, bend: cab }); k.slab([[1.95, 1.78], [2.14, 1.78], [2.14, 2.5], [1.95, 2.5]], 2.07, paint, { round: 0.02, bend: cab });
  k.bar([3.04, 1.8, 0.985], [2.74, 2.48, 0.89], 0.035, paint); k.bar([2.78, 1.8, 1.022], [2.75, 2.42, 0.945], 0.016, RUBBER); k.slab([[2.6, 2.69], [2.5, 2.86], [2.32, 3.08], [2.1, 3.24], [1.95, 3.3], [1.95, 2.69]], 1.8, paint, { round: 0.12, bend: p => { p.z *= 1 - 0.18 * ease((p.x - 1.9) / 0.7); } }); for (const z of [-0.5, -0.25, 0, 0.25, 0.5]) k.box(2.6, 2.63, z - 0.05, 2.67, 2.675, z + 0.05, AMBER);
  // Grille, lamps and bumper.
  k.slab([[4.55, 0.92], [4.69, 0.92], [4.735, 1.18], [4.7, 1.38], [4.55, 1.38]], 0.98, '#1a1d1f', { round: 0.03 }); for (let i = 0; i < 4; i++) k.box(4.6, 0.98 + i * 0.1, -0.45, 4.755 - Math.abs(i - 1.8) * 0.012, 1.012 + i * 0.1, 0.45, CHROME);
  k.slab([[4.45, 0.84], [4.665, 0.84], [4.69, 1], [4.62, 1.12], [4.45, 1.14]], 0.34, LAMP, { z: 0.83, both: true, round: 0.03 }); k.slab([[4.4, 0.86], [4.6, 0.86], [4.6, 1.08], [4.4, 1.1]], 0.12, AMBER, { z: 1.065, both: true, round: 0.02 });
  k.plan([...arc(4.45, 0.75, 0.38, 90, 0, 6), ...arc(4.45, -0.75, 0.38, 0, -90, 6), [4.35, -1.13], [4.35, 1.13]], 0.46, 0.8, CHROME, 0.04); k.box(4.7, 0.52, -0.42, 4.845, 0.68, 0.42, '#1a1d1f'); for (const e of [1, -1]) k.add(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 10).rotateZ(Math.PI / 2).translate(4.825, 0.62, 0.62 * e), LAMP);
  // Doors: seams, handle, step, mirrors on arms and wipers.
  for (const x of [2.2, 3.0]) k.box(x - 0.006, 0.86, 1.05, x + 0.006, 1.76, 1.077, '#8f9594', true); k.box(2.2, 0.86, 1.05, 3, 0.872, 1.077, '#8f9594', true); k.box(2.27, 1.52, 1.05, 2.43, 1.56, 1.095, FRAME, true); k.bar([2.96, 1.72, 1.04], [3.0, 1.8, 1.27], 0.014, RUBBER); k.bar([2.9, 2.35, 0.95], [3.0, 2.3, 1.27], 0.014, RUBBER); k.slab(pad(3.0, 2.05, 0.12, 0.56, 0, 0.05), 0.24, '#24282a', { z: 1.3, both: true, round: 0.03 }); k.box(2.932, 1.82, 1.2, 2.938, 2.28, 1.4, '#9fb0b8', true);
  for (const z of [-0.6, 0.12]) k.add(new THREE.BoxGeometry(0.02, 0.02, 0.62).rotateX(0.16).translate(3.075, 1.86, z + 0.24), RUBBER);
  // Under the cab and the box: tanks with straps, two rails, axles, mud flaps and a bar at the back.
  for (const e of [1, -1]) k.add(new THREE.CylinderGeometry(0.27, 0.27, 1.05, 16).rotateZ(Math.PI / 2).translate(2.42, 0.62, 0.86 * e), STEEL); for (const x of [2.1, 2.72]) for (const e of [1, -1]) k.add(new THREE.CylinderGeometry(0.28, 0.28, 0.05, 16).rotateZ(Math.PI / 2).translate(x, 0.62, 0.86 * e), FRAME); k.box(2.05, 0.87, 0.8, 2.8, 0.91, 1.1, FRAME, true);
  k.box(-4.55, 0.78, 0.34, 4.4, 1, 0.44, FRAME, true); for (const x of [-4.3, -3.4, -2, -0.6, 0.8, 1.7]) k.box(x - 0.05, 0.9, -1.1, x + 0.05, 1.02, 1.1, FRAME); k.box(0.2, 0.52, 0.55, 1.2, 0.98, 1.05, '#3a3f42', true); for (const x of [F, B]) k.add(new THREE.CylinderGeometry(0.08, 0.08, 1.7, 8).rotateX(Math.PI / 2).translate(x, R, 0), FRAME); k.add(new THREE.SphereGeometry(0.22, 10, 8).translate(B, R, 0), FRAME);
  k.box(B - 0.68, 0.2, 0.62, B - 0.66, 0.95, 1.2, RUBBER, true); k.box(-4.72, 0.44, -1.05, -4.62, 0.56, 1.05, FRAME); k.box(-4.68, 0.5, 0.5, -4.62, 1, 0.6, FRAME, true); k.wheels(F, R, 0.27, 1.1, '#cfd3d2', 0.03); k.wheels(B, R, 0.56, 1.18, '#cfd3d2', 0.15);
  cargo(k, -4.72, 1.72, 1.06, 3.6, 1.25, paint, true);
}

/** A semi-trailer without its tractor, on its two legs, 8.8 m long. */
export function semiTrailer(s: Soup, m: THREE.Matrix4, paint: string) {
  const k = new Kit(s, m); cargo(k, -4.34, 4.1, 1.14, 3.75, 1.25, paint, false); k.slab([[4.1, 2.1], [4.36, 2.14], [4.4, 2.3], [4.4, 3.25], [4.3, 3.42], [4.1, 3.46]], 1.7, '#d3d7d6', { round: 0.05 }); for (let i = 0; i < 5; i++) k.box(4.39, 2.4 + i * 0.13, -0.6, 4.412, 2.45 + i * 0.13, 0.6, FRAME);
  k.box(-4.2, 0.86, 0.38, 3.6, 1.1, 0.5, FRAME, true); for (const x of [-3.9, -2.2, -0.6, 1, 2.6]) k.box(x - 0.05, 0.96, -1.1, x + 0.05, 1.1, 1.1, FRAME); k.box(1.9, 0.12, 0.72, 2.02, 1.1, 0.84, STEEL, true); k.box(1.8, 0, 0.64, 2.12, 0.05, 0.92, FRAME, true); k.bar([1.96, 0.35, 0.72], [1.3, 1, 0.6], 0.03, FRAME);
  for (const x of [-3.3, -2.15]) { k.wheels(x, 0.5, 0.56, 1.2, '#c9cdcc', 0.15); k.add(new THREE.CylinderGeometry(0.08, 0.08, 1.7, 8).rotateX(Math.PI / 2).translate(x, 0.5, 0), FRAME); } k.box(-4, 0.2, 0.62, -3.98, 0.98, 1.2, RUBBER, true); k.box(-4.34, 0.5, -1.05, -4.24, 0.62, 1.05, FRAME); k.box(-4.3, 0.56, 0.5, -4.24, 1.1, 0.6, FRAME, true);
}

/** A small tug for pulling carts: open at the sides, with a canopy over one seat. 2.9 m long. */
export function cartTug(s: Soup, m: THREE.Matrix4, paint: string) {
  const k = new Kit(s, m), F = 0.92, B = -0.86, R = 0.33;
  k.slab([...arc(B, R, R + 0.06, 172, 8, 7), ...arc(F, R, R + 0.06, 172, 8, 7), [1.4, 0.36], [1.45, 0.6], [1.4, 0.82], [1.22, 0.93], [0.72, 0.98], [0.56, 0.95], [0.42, 0.56], [-0.24, 0.56], [-0.32, 0.84], [-0.5, 0.92], [-1.2, 0.92], [-1.38, 0.86], [-1.44, 0.7], [-1.42, 0.36]], 1.4, paint, { round: 0.04 });
  k.box(1.4, 0.32, -0.6, 1.5, 0.52, 0.6, RUBBER); k.box(-1.5, 0.32, -0.6, -1.41, 0.52, 0.6, RUBBER); k.slab(pad(-0.12, 0.62, 0.46, 0.14, 0.06, 0.05), 1.1, '#26292b', { round: 0.04 }); k.slab(pad(-0.4, 0.96, 0.12, 0.5, 0.16, 0.05), 1.1, '#26292b', { round: 0.04 });
  k.slab([[0.5, 0.9], [0.72, 0.94], [0.62, 1.12], [0.48, 1.1]], 0.9, '#24282a', { round: 0.03 }); k.add(new THREE.TorusGeometry(0.17, 0.016, 6, 18).rotateY(Math.PI / 2).rotateZ(-0.6).translate(0.36, 1.12, -0.28), RUBBER); k.add(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6).rotateZ(-0.95).translate(0.45, 1.06, -0.28), RUBBER);
  k.bar([0.62, 0.95, 0.62], [0.5, 1.56, 0.58], 0.025, FRAME); k.bar([-0.56, 0.9, 0.62], [-0.52, 1.56, 0.58], 0.025, FRAME); k.slab([[0.72, 1.54], [0.66, 1.6], [0.1, 1.64], [-0.6, 1.62], [-0.7, 1.55]], 1.36, paint, { round: 0.03 });
  for (const e of [1, -1]) k.add(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12).rotateZ(Math.PI / 2).translate(1.435, 0.68, 0.46 * e), LAMP); k.box(-1.462, 0.64, 0.44, -1.42, 0.74, 0.58, RED, true); k.box(-1.62, 0.36, -0.05, -1.42, 0.44, 0.05, FRAME); k.add(new THREE.CylinderGeometry(0.05, 0.06, 0.09, 8).translate(-0.3, 1.68, 0.4), AMBER); k.wheels(F, R, 0.2, 0.72, '#d5d8d6', 0.03); k.wheels(B, R, 0.2, 0.72, '#d5d8d6', 0.03);
}
