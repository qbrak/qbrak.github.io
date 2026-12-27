import * as THREE from 'three';
import { standing, type Car } from './car-park.ts';
import { bodyAt, measures } from './cars.ts';
import { Drifts } from './snowdrift.ts';

type Measures = ReturnType<typeof measures>;
/** Metres of snow on a parked car under the first full cover. It grows with `DEEP`, like the pads on the roofs. */ const THICK = 0.1;
/** Cars this far apart share one mesh, and further away than `SEEN` the white of `settle` is enough, metres. */ const CELL = 60, SEEN = 95;
const mix = (a: number, b: number, t: number) => a + (b - a) * t, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const along = (p: readonly (readonly [number, number])[], x: number) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x <= p[i][0]) return mix(p[i - 1][1], p[i][1], (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p[p.length - 1][1]; };
/** Across the car: how far out, how much of the snow lies there, and how far the edge hangs over. */ const ACROSS: [number, number, number, number][] = [[-1, -0.1, 0.012, -0.03], [-1, 0.42, 0.03, 0], [-0.93, 0.84, 0, 0], [-0.6, 1, 0, 0], [0, 1.06, 0, 0], [0.6, 1, 0, 0], [0.93, 0.84, 0, 0], [1, 0.42, 0.03, 0], [1, -0.1, 0.012, -0.03]];

/** A soft cover over the top of one car, from its tail to its nose: over the trunk, the glass, the roof and the hood. An open bed fills up. */
export function coverCar(d: Drifts, b: Measures, at: THREE.Matrix4, seed: number) {
  const [A, R0, R1, D] = b.cab, W = b.w / 2, half = b.l / 2, foot = Math.min(A[1], D[1]), v = new THREE.Vector3(), up = new THREE.Vector3(at.elements[4], at.elements[5], at.elements[6]);
  const line: [number, number][] = [[D[0], D[1]], [R1[0], R1[1] + 0.02], [mix(R1[0], R0[0], 0.5), Math.max(R0[1], R1[1]) + 0.025], [R0[0], R0[1] + 0.02], [A[0], A[1]]], wide = (y: number) => W * 0.9 - (y - foot) * b.lean;
  const strip = (xs: number[], y: (x: number) => number, w: (x: number) => number, ends: [boolean, boolean], thick = THICK) => d.band(xs.length - 1, ACROSS.length, (u, k) => {
    const i = Math.round(u * (xs.length - 1)), x = xs[i], [t, f, over, drop] = ACROSS[k], e = 0.04, steep = (y(x + e) - y(x - e)) / (2 * e), end = i === 0 && ends[0] || i === xs.length - 1 && ends[1], uneven = 0.86 + 0.16 * Math.sin(x * 2.3 + seed + t * 1.3) + 0.08 * Math.sin(x * 5.1 + seed * 2 - t * 2.1);
    /* Snow keeps badly on steep glass, and rounds off to nothing at the ends. */ const rise = Math.max(0, thick * f * uneven * (end ? 0 : 1) / (1 + steep * steep * 1.6)); v.set(x, y(x) + 0.04 * (1 - t * t) + drop + (end ? -0.02 : 0), t * w(x) + Math.sign(t) * over).applyMatrix4(at); return [v.x, v.y + rise * up.y, v.z, rise];
  });
  const hood = (x: number) => along(b.top, x), narrow = (x: number) => W * 0.9 * (1 - 0.32 * clamp((Math.abs(x) - half * 0.72) / (half * 0.28)) ** 2.4), body = (x: number) => (x > A[0] || x < D[0] ? hood(x) : along(line, x)), w = (x: number) => (x > A[0] || x < D[0] ? narrow(x) : Math.min(narrow(x), wide(along(line, x))));
  const tail = b.bed ? D[0] + 0.02 : -half + 0.13, nose = half - 0.16, xs = [tail, tail + 0.12, ...(b.bed ? [] : [mix(tail, D[0], 0.6)]), D[0] + 0.02, mix(D[0], R1[0], 0.5), R1[0], mix(R1[0], R0[0], 0.33), mix(R1[0], R0[0], 0.67), R0[0], mix(R0[0], A[0], 0.5), A[0], mix(A[0], nose, 0.35), mix(A[0], nose, 0.7), nose - 0.12, nose].sort((p, q) => p - q).filter((x, i, l) => !i || x - l[i - 1] > 0.05);
  strip(xs, body, w, [true, true]);
  if (b.bed) { const [x0, x1] = b.bed, y = b.cover === 'high' ? R1[1] - 0.03 : b.cover ? hood(x0) - 0.01 : b.sill + 0.31, s = b.cover === 'high' ? wide(y) - 0.02 : W * 0.925 - 0.12, on = [0, 0.05, 0.35, 0.65, 0.95, 1].map(t => mix(x0 + (b.cover === 'high' ? 0.24 : 0.04), x1 - 0.04, t)); strip(on, () => y, () => s, [!!b.cover, !!b.cover], /* The wind drops more of it into a bed. */ b.cover ? THICK : 0.22); }
}

/** Covers for all cars that stand about. They are only drawn close by, and only while snow lies: switch `visible`. */
export function carSnow(ground: (x: number, z: number) => number, cars: readonly Car[]) {
  const root = new THREE.Group(), cells = new Map<string, Car[]>(); root.name = 'snow on cars'; for (const c of cars) { const k = `${Math.floor(c.x / CELL)} ${Math.floor(c.z / CELL)}`; cells.set(k, [...cells.get(k) ?? [], c]); }
  let mat: THREE.Material | undefined; for (const l of cells.values()) {
    const x = l.reduce((a, c) => a + c.x, 0) / l.length, z = l.reduce((a, c) => a + c.z, 0) / l.length, d = new Drifts(); for (const c of l) coverCar(d, measures(bodyAt(c.kind, c.x, c.z)), standing(ground, c), c.x * 1.7 + c.z);
    const m = d.mesh(mat); mat = m.material as THREE.Material; m.geometry.translate(-x, 0, -z); m.name = 'snow on cars'; const o = new THREE.LOD(); o.position.set(x, 0, z); o.addLevel(m, 0); o.addLevel(new THREE.Object3D(), SEEN); root.add(o);
  }
  return root;
}
