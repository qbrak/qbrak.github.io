import * as THREE from 'three';

/**
 * A job is worked out on flat ground, and near the job the airport is flat too. Farther out it is not: the runways climb to the west and there are ditches in the grass.
 * There the job's plane runs above the ground or below it, and whoever drove out that far floated, or saw the airport from underneath.
 * This lays things on the real ground for the picture alone. Everything is worked out on the flat as before, camera included, and moved just before it is drawn.
 */
interface P { x: number; z: number }
/** Metres to either side of a thing at which the ground is felt for its slope. */ const REACH = 1.2;
const UP = new THREE.Vector3(0, 1, 0), I = new THREE.Matrix4();

/** Takes the plane y = 0 to one that is `h` high at `p` and climbs by `gx` and `gz` a metre. */
function plane(p: P, h: number, gx: number, gz: number) {
  const turn = new THREE.Quaternion().setFromUnitVectors(UP, new THREE.Vector3(-gx, 1, -gz).normalize());
  return new THREE.Matrix4().makeTranslation(p.x, h, p.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(turn)).multiply(new THREE.Matrix4().makeTranslation(-p.x, 0, -p.z));
}
/** For one thing that stands at `p`, or null where the ground is flat. `rise` is the height of the ground over the job's plane. */
export function layAt(rise: (x: number, z: number) => number, p: P): THREE.Matrix4 | null {
  const r = REACH, h = rise(p.x, p.z), e = rise(p.x + r, p.z), w = rise(p.x - r, p.z), n = rise(p.x, p.z + r), s = rise(p.x, p.z - r); if (!h && !e && !w && !n && !s) return null; return plane(p, h, (e - w) / 2 / r, (n - s) / 2 / r);
}
/** For two things joined by a bar. They move as one, so the pin stays in the rings, and each still stands on its own ground. */
export function layBoth(rise: (x: number, z: number) => number, a: P, b: P): THREE.Matrix4 | null {
  const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); if (l < 1) return layAt(rise, a); const ha = rise(a.x, a.z), hb = rise(b.x, b.z), ux = dx / l, uz = dz / l, m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, r = REACH;
  const along = (hb - ha) / l, across = (rise(m.x - uz * r, m.z + ux * r) - rise(m.x + uz * r, m.z - ux * r)) / 2 / r; if (!ha && !hb && !across) return null; return plane(m, (ha + hb) / 2, ux * along - uz * across, uz * along + ux * across);
}

/** Moves things for one picture and puts them back afterwards. */
export class Laid {
  private was: { o: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion }[] = []; private q = new THREE.Quaternion();
  get some() { return this.was.length > 0; }
  put(o: THREE.Object3D, m: THREE.Matrix4 | null) { if (!m || m.equals(I)) return; this.was.push({ o, p: o.position.clone(), q: o.quaternion.clone() }); o.position.applyMatrix4(m); o.quaternion.premultiply(this.q.setFromRotationMatrix(m)); this.fresh(o); }
  back() { for (const { o, p, q } of this.was) { o.position.copy(p); o.quaternion.copy(q); this.fresh(o); } this.was = []; }
  private fresh(o: THREE.Object3D) { o.updateMatrix(); o.updateMatrixWorld(true); }
}
