import * as THREE from 'three';
import { noseX, type AircraftSpec } from '../engine/index.ts';

/**
 * Exhausts and air intakes, one layout per type. Points are [forward, up, right] in metres. For an engine in the nose
 * "forward" is minus the distance aft of the nose tip and "up" is height above the ground; for wing engines both are
 * measured from the centre of the nacelle, and "right" is positive outboard. `both` mirrors a part left to right.
 */
type P = [number, number, number];
interface Pipe { path: P[]; r: number; /** Width over height of the outlet. */ oval?: number; both?: boolean }
interface Scoop { at: P; w: number; h: number; len: number; both?: boolean }
interface Fit { pipes: Pipe[]; scoops?: Scoop[]; source: string }
const FITS: Record<string, Fit> = {
  at8t: { source: 'Large stack each side; 8 inch bore from the exhaust cover maker (skytractor.com). Path estimated.',
    pipes: [{ path: [[-0.95, 1.98, 0.38], [-1.12, 1.96, 0.62], [-1.45, 1.9, 0.74], [-2.35, 1.72, 0.76]], r: 0.102, both: true }], scoops: [{ at: [-0.36, 1.58, 0], w: 0.5, h: 0.2, len: 1.1 }] },
  pc12: { source: 'One stack each side of the forward cowling, smile-shaped intake under the spinner (xperioraviation.com, aircraftrecognitionguide.com). Size estimated.',
    pipes: [{ path: [[-0.85, 1.56, 0.3], [-1, 1.55, 0.56], [-1.25, 1.52, 0.7], [-1.72, 1.46, 0.76]], r: 0.125, oval: 0.75, both: true }], scoops: [{ at: [-0.34, 1.33, 0], w: 0.62, h: 0.17, len: 1 }] },
  c208: { source: 'Single large pipe on the right, leaving beside the nose leg and running aft and down (photo, generalaviationnews.com). Left intake larger than the right (aircraftrecognitionguide.com).',
    pipes: [{ path: [[-1.05, 1.3, 0.3], [-1.35, 1.12, 0.46], [-1.8, 0.93, 0.5], [-2.35, 0.84, 0.5], [-2.7, 0.76, 0.5]], r: 0.125 }], scoops: [{ at: [-0.29, 1.66, -0.32], w: 0.24, h: 0.32, len: 0.6 }, { at: [-0.31, 1.66, 0.3], w: 0.18, h: 0.24, len: 0.6 }] },
  p180: { source: 'Twin opposed stubs on each nacelle, just ahead of the pusher propeller (P.180 engine manual, smartcockpit.com). Size estimated.',
    pipes: [{ path: [[-0.72, 0.06, 0.2], [-0.86, 0.06, 0.4], [-1.05, 0.05, 0.5], [-1.32, 0.04, 0.53]], r: 0.095, oval: 0.75, both: true }] },
  c90: { source: 'Two PT6 stacks on each nacelle, one either side just behind the propeller, curving aft. Intake under the spinner. Position and size estimated.',
    pipes: [{ path: [[1.22, 0, 0.22], [1.1, 0, 0.42], [0.92, -0.02, 0.52], [0.55, -0.05, 0.55]], r: 0.1, oval: 0.8, both: true }], scoops: [{ at: [1.72, -0.33, 0], w: 0.46, h: 0.17, len: 1.3 }] },
  b350: { source: 'Two PT6 stacks on each nacelle, one either side just behind the propeller, curving aft. Intake under the spinner. Position and size estimated.',
    pipes: [{ path: [[1.5, 0, 0.24], [1.36, 0, 0.46], [1.15, -0.02, 0.57], [0.72, -0.05, 0.6]], r: 0.115, oval: 0.8, both: true }], scoops: [{ at: [2.02, -0.37, 0], w: 0.52, h: 0.19, len: 1.5 }] },
  q400: { source: 'Jet pipe at the upper rear of the nacelle, behind the wing (estimate).',
    pipes: [{ path: [[-1.3, 0.2, 0], [-2.2, 0.27, 0], [-2.95, 0.3, 0]], r: 0.24, oval: 1.25 }], scoops: [{ at: [3.02, -0.46, 0], w: 0.62, h: 0.24, len: 1.4 }] },
  atr72: { source: 'Single intake under the spinner (aircraftrecognitionguide.com). Jet pipe on the outboard side at the rear (estimate).',
    pipes: [{ path: [[-0.7, 0.02, 0.25], [-1.1, 0.02, 0.48], [-1.5, 0, 0.6], [-2.05, -0.02, 0.64]], r: 0.19 }], scoops: [{ at: [2.24, -0.42, 0], w: 0.54, h: 0.23, len: 1.2 }] },
  ttx: { source: 'Twin turbo: a tailpipe each side under the cowling (estimate).',
    pipes: [{ path: [[-1.2, 0.86, 0.22], [-1.36, 0.72, 0.23], [-1.6, 0.65, 0.23]], r: 0.035, both: true }], scoops: [{ at: [-0.24, 1.22, 0.31], w: 0.2, h: 0.13, len: 0.5, both: true }] },
  g36: { source: 'A pipe each side under the cowling (estimate).',
    pipes: [{ path: [[-1.05, 0.86, 0.3], [-1.18, 0.72, 0.31], [-1.38, 0.64, 0.31]], r: 0.032, both: true }], scoops: [{ at: [-0.24, 1.2, 0.31], w: 0.2, h: 0.15, len: 0.5, both: true }] },
  g58: { source: 'Small intake on top of the nacelle (aircraftrecognitionguide.com). A pipe each side underneath (estimate).',
    pipes: [{ path: [[0.1, -0.3, 0.18], [-0.05, -0.45, 0.19], [-0.27, -0.5, 0.19]], r: 0.03, both: true }], scoops: [{ at: [1.17, 0.02, 0.24], w: 0.16, h: 0.17, len: 0.4, both: true }, { at: [0.35, 0.41, 0], w: 0.16, h: 0.07, len: 0.5 }] },
};

const std = (color: string, roughness: number, metalness: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshStandardMaterial({ color, roughness, metalness, side });
const steel = std('#b3aba0', 0.32, 0.85, THREE.DoubleSide), burnt = std('#6d5a4b', 0.5, 0.7, THREE.DoubleSide), soot = std('#0b0a09', 0.95, 0), rim = std('#d7dadd', 0.25, 0.85);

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
