import * as THREE from 'three';
import { finish } from './plane/parts.ts';
import { noseX, type AircraftSpec } from '../engine/index.ts';

/**
 * Exhausts and air intakes, one layout per type. Points are [forward, up, right] in metres. For an engine in the nose
 * "forward" is minus the distance aft of the nose tip and "up" is height above the ground; for wing engines both are
 * measured from the centre of the nacelle, and "right" is positive outboard. `both` mirrors a part left to right.
 */
type P = [number, number, number];
interface Pipe { path: P[]; r: number; /** Width over height of the outlet. */ oval?: number; both?: boolean }
interface Scoop { at: P; w: number; h: number; len: number; both?: boolean; /** 2 is an oval mouth, 4 a rounded rectangle. */ square?: number }
interface Fit { pipes: Pipe[]; scoops?: Scoop[]; source: string }
const FITS: Record<string, Fit> = {
  at8t: { source: 'Large stack each side; 8 inch bore from the exhaust cover maker (skytractor.com). Path estimated.',
    pipes: [{ path: [[-0.98, 2.08, 0.3], [-1.08, 2.08, 0.5], [-1.3, 2.05, 0.62], [-1.75, 1.96, 0.65]], r: 0.115, oval: 0.85, both: true }], scoops: [{ at: [-0.66, 1.77, 0], w: 0.5, h: 0.22, len: 0.7 }] },
  pc12: { source: 'One stack each side of the forward cowling (measured from a community model), smile-shaped intake under the spinner (xperioraviation.com, aircraftrecognitionguide.com). Intake size estimated.',
    pipes: [{ path: [[-1.02, 1.74, 0.28], [-1.08, 1.75, 0.48], [-1.22, 1.75, 0.6], [-1.5, 1.75, 0.69]], r: 0.1, oval: 0.8, both: true }], scoops: [{ at: [-0.66, 1.36, 0], w: 0.5, h: 0.2, len: 0.8 }] },
  c208: { source: 'Single large pipe on the right, leaving beside the nose leg and running aft and down (photo, generalaviationnews.com). Left intake larger than the right (aircraftrecognitionguide.com).',
    pipes: [{ path: [[-1.2, 1.2, 0.35], [-1.4, 1.02, 0.5], [-1.65, 0.86, 0.56], [-2, 0.74, 0.55], [-2.3, 0.65, 0.53]], r: 0.14 }], scoops: [{ at: [-0.56, 1.55, -0.345], w: 0.18, h: 0.38, len: 0.5 }, { at: [-0.59, 1.43, 0.33], w: 0.2, h: 0.2, len: 0.5 }] },
  p180: { source: 'Twin opposed stubs on each nacelle, just ahead of the pusher propeller (P.180 engine manual, smartcockpit.com). Position and size measured from a community model.',
    pipes: [{ path: [[-0.78, 0.01, 0.28], [-0.95, 0.01, 0.41], [-1.2, 0.01, 0.46], [-1.6, 0.01, 0.46]], r: 0.11, oval: 0.8, both: true }] },
  c90: { source: 'Short fat stub each side just behind the propeller and a flat intake under the spinner: B200 three-view and a photo of a 350, scaled down.',
    pipes: [{ path: [[1.72, 0.02, 0.2], [1.64, 0.02, 0.34], [1.52, 0.02, 0.43], [1.3, 0.01, 0.47]], r: 0.1, oval: 0.85, both: true }], scoops: [{ at: [2.02, -0.33, 0], w: 0.44, h: 0.17, len: 0.5, square: 3 }] },
  b350: { source: 'Short fat stub each side just behind the propeller and a flat intake under the spinner: B200 three-view and a photo of a 350.',
    pipes: [{ path: [[1.98, 0.02, 0.22], [1.89, 0.02, 0.37], [1.76, 0.02, 0.47], [1.5, 0.01, 0.52]], r: 0.115, oval: 0.85, both: true }], scoops: [{ at: [2.3, -0.36, 0], w: 0.48, h: 0.18, len: 0.5, square: 3 }] },
  q400: { source: 'Large jet pipe opening at the top rear of the nacelle, above a sloping cut-away; oval intake under the spinner (photos). Sizes read off a front photo, pipe length estimated.',
    pipes: [{ path: [[-1.9, 0.3, 0], [-2.5, 0.34, 0], [-3.02, 0.36, 0]], r: 0.27, oval: 1.1 }], scoops: [{ at: [3.14, -0.72, 0], w: 0.82, h: 0.46, len: 1.2 }] },
  atr72: { source: 'Single intake under the spinner (aircraftrecognitionguide.com). Jet pipe on the outboard side at the rear (estimate).',
    pipes: [{ path: [[-1.1, 0.05, 0.2], [-1.6, 0.05, 0.38], [-2.05, 0.05, 0.5], [-2.55, 0.04, 0.54]], r: 0.2 }], scoops: [{ at: [2.38, -0.56, 0], w: 0.56, h: 0.26, len: 1.1 }] },
  ttx: { source: 'Round intake each side of the spinner and tailpipes behind the cowling: photo of a Columbia 400, the same airframe. Sizes estimated.',
    pipes: [{ path: [[-1.45, 0.84, 0.24], [-1.58, 0.69, 0.25], [-1.78, 0.62, 0.25]], r: 0.036, both: true }], scoops: [{ at: [-0.44, 1.235, 0.32], w: 0.2, h: 0.215, len: 0.35, both: true, square: 2.3 }] },
  v35: { source: 'Twin oval intakes beside the spinner, the oil cooler intake below it and a pipe each side of the belly: V35B three-view. Pipe bore estimated.',
    pipes: [{ path: [[-1.4, 0.54, 0.28], [-1.54, 0.46, 0.29], [-1.75, 0.35, 0.3]], r: 0.034, both: true }], scoops: [{ at: [-0.372, 1.24, 0.27], w: 0.23, h: 0.25, len: 0.4, both: true, square: 2.4 }, { at: [-0.39, 0.86, 0], w: 0.36, h: 0.11, len: 0.3, square: 4 }] },
  g58: { source: 'Twin intakes beside the spinner, the scoops on top of the nacelle and the lower edge of the cowling: Baron D55 three-view. A pipe each side underneath: position from the cowl edge, size estimated.',
    pipes: [{ path: [[0.45, -0.22, 0.24], [0.28, -0.33, 0.25], [0.05, -0.42, 0.25]], r: 0.034, both: true }], scoops: [{ at: [1.245, 0.03, 0.255], w: 0.24, h: 0.2, len: 0.3, both: true, square: 3.5 }, { at: [0.36, 0.215, 0], w: 0.24, h: 0.12, len: 0.4, square: 3 }] },
};

const std = (color: string, roughness: number, metalness: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side });
const steel = finish(std('#b3aba0', 0.32, 0.85, THREE.DoubleSide), 'metal'), burnt = finish(std('#6d5a4b', 0.5, 0.7, THREE.DoubleSide), 'metal'), soot = finish(std('#0b0a09', 0.95, 0), 'plain'), rim = finish(std('#d7dadd', 0.25, 0.85), 'metal');

function pipe(p: Pipe, flip: number, off: THREE.Vector3) {
  const g = new THREE.Group(), curve = new THREE.CatmullRomCurve3(p.path.map(([x, y, z]) => new THREE.Vector3(x, y, z * flip).add(off))), n = 40, m = 24;
  const up = new THREE.Vector3(0, 1, 0);
  const tube = (from: number, to: number, r: number, mat: THREE.Material) => {
    const pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) { const u = from + (to - from) * i / n, c = curve.getPointAt(u), t = curve.getTangentAt(u), s = new THREE.Vector3().crossVectors(t, up).normalize(), v = new THREE.Vector3().crossVectors(s, t); for (let j = 0; j <= m; j++) { const a = j / m * Math.PI * 2, q = c.clone().addScaledVector(s, Math.cos(a) * r * (p.oval ?? 1)).addScaledVector(v, Math.sin(a) * r); pos.push(q.x, q.y, q.z); if (i < n && j < m) { const k = i * (m + 1) + j; idx.push(k, k + 1, k + m + 1, k + 1, k + m + 2, k + m + 1); } } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const q = new THREE.Mesh(geo, mat); q.castShadow = q.receiveShadow = true; g.add(q);
  };
  tube(0, 0.86, p.r, steel); tube(0.86, 1, p.r * 1.015, burnt); tube(0.8, 0.998, p.r * 0.9, soot);
  // Close the bore a little way in, so it reads as a hole.
  const t = curve.getTangentAt(0.9), c = curve.getPointAt(0.9), disc = new THREE.Mesh(new THREE.CircleGeometry(p.r * Math.max(1, p.oval ?? 1) * 0.92, 24), soot); disc.position.copy(c); disc.lookAt(c.clone().add(t)); g.add(disc);
  return g;
}
function scoop(s: Scoop, flip: number, off: THREE.Vector3, paint: THREE.Material) {
  const g = new THREE.Group(); g.position.set(s.at[0], s.at[1], s.at[2] * flip).add(off); g.scale.set(1, s.h / 2, s.w / 2);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.82, s.len, 32, 1, true), paint); body.rotation.z = -Math.PI / 2; body.position.x = -s.len / 2; body.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 10, 36), rim); ring.scale.z = 0.12; ring.rotation.y = Math.PI / 2; const hole = new THREE.Mesh(new THREE.CircleGeometry(0.97, 32), soot); hole.rotation.y = Math.PI / 2; hole.position.x = -0.004;
  const n = s.square ?? 2; if (n !== 2) for (const [q, a, b] of [[body.geometry, 0, 2], [ring.geometry, 0, 1], [hole.geometry, 0, 1]] as const) { const p = q.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getComponent(i, a), v = p.getComponent(i, b), l = Math.hypot(u, v); if (l < 1e-6) continue; const k = (Math.abs(u / l) ** n + Math.abs(v / l) ** n) ** (-1 / n); p.setComponent(i, a, u * k); p.setComponent(i, b, v * k); } q.computeVertexNormals(); }
  g.add(body, ring, hole); return g;
}
export function addExhausts(frame: THREE.Group, s: AircraftSpec, paint: THREE.Material) {
  const fit = FITS[s.id], e = s.engines; if (!fit) return;
  for (const side of e.z ? [-1, 1] : [1]) {
    const off = e.z ? new THREE.Vector3(e.x, e.y, side * e.z) : new THREE.Vector3(noseX(s), 0, 0);
    for (const p of fit.pipes) for (const k of p.both ? [1, -1] : [1]) frame.add(pipe(p, k * side, off));
    for (const c of fit.scoops ?? []) for (const k of c.both ? [1, -1] : [1]) frame.add(scoop(c, k * side, off, paint));
  }
}
/** Where covers go: the mouth of every intake and the end of every exhaust pipe, with the way it points. */
export function openings(s: AircraftSpec) {
  const fit = FITS[s.id], e = s.engines, out: { pipe: boolean; side: number; at: THREE.Vector3; way: THREE.Vector3; w: number; h: number }[] = []; if (!fit) return out;
  for (const side of e.z ? [-1, 1] : [1]) {
    const off = e.z ? new THREE.Vector3(e.x, e.y, side * e.z) : new THREE.Vector3(noseX(s), 0, 0), at = (p: P, k: number) => new THREE.Vector3(p[0], p[1], p[2] * k).add(off);
    for (const p of fit.pipes) for (const k of p.both ? [1, -1] : [1]) { const a = at(p.path.at(-1)!, k * side); out.push({ pipe: true, side, at: a, way: a.clone().sub(at(p.path.at(-2)!, k * side)).normalize(), w: p.r * 2 * (p.oval ?? 1), h: p.r * 2 }); }
    for (const c of fit.scoops ?? []) for (const k of c.both ? [1, -1] : [1]) out.push({ pipe: false, side, at: at(c.at, k * side), way: new THREE.Vector3(1, 0, 0), w: c.w, h: c.h });
  }
  return out;
}
