import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { driverAsset, type DriverAsset } from '../render/driver-asset.ts';
import { defenders } from '../render/driver.ts';
import type { Hand } from './signals.ts';

/**
 * A marshaller on their feet with two lit wands. Faces +X, origin on the ground between the feet, metres.
 * Call `loadDriver()` once first. Each frame, write `left` and `right` and call `update(dt)`.
 */
export type ArmPose = Hand;
export type FigureMood = 'calm' | 'focus' | 'grin' | 'worry' | 'wince';
type Side = 'L' | 'R';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const E = (y: number, z: number, x: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YZX'));
const ma = new THREE.Matrix4(), mb = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V();
/** Rotation taking the frame (a0 along, n0 across) onto (a, n). */
function turn(a0: THREE.Vector3, n0: THREE.Vector3, a: THREE.Vector3, n: THREE.Vector3, out: THREE.Quaternion) {
  const f = (m: THREE.Matrix4, p: THREE.Vector3, q: THREE.Vector3) => { t1.copy(p).normalize(); t2.copy(q).addScaledVector(t1, -q.dot(t1)).normalize(); t3.crossVectors(t1, t2); return m.makeBasis(t1, t2, t3); };
  return out.setFromRotationMatrix(f(ma, a, n).multiply(f(mb, a0, n0).transpose()));
}

/**
 * Where an arm goes for a hand at (u, v). Each entry is a hand-made pose: the fist from the shoulder, the way the wand points,
 * the way the palm faces, and the way the elbow is pushed. Each is forward, up, outward. A smooth surface runs through them all.
 */
const US = [-0.6, 0, 0.5, 1], VS = [-1, -0.5, -0.2, 0, 0.5, 1];
const POSES: number[][][] = [
  [ // Knees. Also the arm hanging at rest, at u 0.2.
    [0.24, -0.48, -0.22, 0.4, -1, -0.4, -0.3, 0, -1, -1, 0.1, 0.5], [0.09, -0.57, 0.1, 0.22, -1, 0.02, 0, 0, -1, -1, 0.1, 0.5],
    [0.08, -0.52, 0.28, 0.15, -0.9, 0.42, 0, -0.35, -1, -1, 0, 0.3], [0.05, -0.43, 0.42, 0, -0.7, 0.7, 0, -0.7, -0.7, -0.9, -0.5, 0]],
  [ // Waist.
    [0.32, -0.3, -0.26, 0.7, -0.1, -0.7, 0, -1, -0.2, -0.2, -0.9, 0.7], [0.36, -0.33, 0.06, 0.85, -0.5, 0.12, 0, -0.6, -0.8, -0.7, -0.5, 0.5],
    [0.17, -0.36, 0.42, 0.2, -0.3, 0.93, -0.1, -1, -0.3, -0.9, -0.3, 0.1], [0.06, -0.26, 0.53, 0, -0.42, 0.9, 0.1, -0.9, -0.3, -0.7, -0.8, 0]],
  [ // Hips. Keeps the slow-down pat low and straight-armed.
    [0.32, -0.16, -0.27, 0.65, 0, -0.76, -0.1, -1, -0.1, -0.1, -0.7, 0.8], [0.41, -0.2, 0.09, 0.95, 0.2, 0.1, 0, -0.2, -1, -0.4, -0.8, 0.5],
    [0.2, -0.24, 0.47, 0.22, -0.04, 0.97, 0, -1, -0.2, -0.7, -0.7, 0.1], [0.05, -0.11, 0.59, 0, -0.17, 0.98, 0.35, -0.9, 0, -0.6, -0.9, 0]],
  [ // Chest.
    [0.29, -0.04, -0.28, 0.55, 0.1, -0.83, -0.2, -1, 0, 0, -0.6, 0.9], [0.36, -0.08, 0.1, 0.62, 0.78, 0.04, 0, 0, -1, -0.2, -0.9, 0.5],
    [0.28, -0.05, 0.42, 0.45, 0.4, 0.8, 0.2, -0.5, -0.6, -0.4, -0.9, 0.2], [0.02, -0.03, 0.61, 0, 0.02, 1, 0.3, -1, 0, -0.5, -0.9, 0]],
  [ // Mouth.
    [0.25, 0.09, -0.32, 0.35, 0.1, -0.93, -0.3, -0.9, 0, 0, -0.5, 0.9], [0.22, 0.2, 0.13, 0.04, 1, 0.07, 0.1, 0, -1, 0, -0.8, 0.7],
    [0.12, 0.27, 0.38, 0, 0.9, 0.35, 0.6, -0.1, -0.6, -0.1, -0.8, 0.5], [0.02, 0.29, 0.56, 0, 0.5, 0.87, 0.75, -0.6, 0.1, -0.2, -0.8, 0.4]],
  [ // Overhead.
    [0.22, 0.42, -0.2, 0.1, 0.6, -0.8, 0.9, 0, -0.3, 0.2, -0.1, 1], [0.05, 0.62, -0.05, 0, 1, 0, 1, 0, -0.15, 0.25, 0, 1],
    [0.03, 0.59, 0.24, 0, 0.95, 0.28, 1, -0.05, -0.1, 0.1, -0.2, 0.9], [0, 0.48, 0.44, 0, 0.8, 0.6, 0.9, -0.3, 0.1, 0, -0.6, 0.7]],
];
/** How much each row of a table counts at x, so that the curve through the rows has no corners. */
function weights(x: number, at: number[], w: number[]) {
  const n = at.length; w.fill(0); x = clamp(x, at[0], at[n - 1]); let i = 0; while (i < n - 2 && x > at[i + 1]) i++;
  const h = at[i + 1] - at[i], t = (x - at[i]) / h, tt = t * t, c = tt * t; w[i] += 2 * c - 3 * tt + 1; w[i + 1] += 3 * tt - 2 * c;
  const slope = (j: number, k: number) => { const a = Math.max(0, j - 1), b = Math.min(n - 1, j + 1), s = k * h / (at[b] - at[a]); w[b] += s; w[a] -= s; }; slope(i, c - 2 * tt + t); slope(i + 1, c - tt); return w;
}
const wu = US.map(() => 0), wv = VS.map(() => 0);

/** Joint bends in radians for fingers (knuckle, middle, tip) and thumb. */
interface Shape { finger: [number, number, number]; spread: number; /** Bends towards the palm. */ thumb: [number, number, number]; /** Turns across the palm, joint by joint. */ wrap: [number, number, number] }
const OPEN: Shape = { finger: [-0.12, -0.18, -0.12], spread: 0.55, thumb: [-0.25, -0.1, 0], wrap: [-0.35, 0, 0] }, GRIP: Shape = { finger: [0.9, 1.35, 0.9], spread: 0, thumb: [0, 0.1, 0.2], wrap: [0.6, 0.7, 0.8] };
const FIST: Shape = { finger: [1.3, 1.62, 0.95], spread: -0.02, thumb: [0, 0.1, 0.2], wrap: [0.8, 0.8, 0.9] }, LOOSE: Shape = { finger: [0.25, 0.45, 0.25], spread: 0.1, thumb: [0, 0.1, 0.1], wrap: [0.2, 0.1, 0.1] };
/** Beyond the fist, metres. */ const LIT = 0.35, HANDLE = 0.0145;

/** One arm: the smoothed input, and the hand's fixed geometry. */
class Arm {
  u = 0.2; v = -1; private u1 = 0.2; private v1 = -1; /** Speeds, smoothed. */ du = 0; dv = 0; /** Throat slicing rather than beating. */ slice = 0; /** Jabbing inwards. */ jab = 0; private jabbed = 9; private turned = 9; private hi = 0; private lo = 0; private dir = 0; palm = 0; fist = 0; on = 0;
  readonly k: number; readonly F: THREE.Vector3; readonly N: THREE.Vector3; readonly bend: THREE.Vector3; readonly crook: THREE.Vector3; /** The wand's line through the closed hand. */ readonly W: THREE.Vector3; readonly wrist: THREE.Vector3;
  readonly pos = V(); readonly rot = Q(); readonly dir3 = V(); readonly pole = V(); readonly face = V();
  constructor(readonly s: Side, h: (n: string) => THREE.Vector3) {
    this.k = s === 'R' ? 1 : -1; const w = (this.wrist = h('hand' + s)), m = h('f31' + s); this.F = m.clone().sub(w).normalize(); const across = h('f21' + s).sub(h('f51' + s)); this.N = s === 'R' ? across.clone().cross(this.F) : this.F.clone().cross(across); this.N.normalize();
    this.bend = this.F.clone().cross(this.N).normalize(); const thumb = this.bend.clone().multiplyScalar(this.k); this.W = thumb.multiplyScalar(Math.cos(0.68)).addScaledVector(this.F, Math.sin(0.68)).normalize();
    this.crook = h('f21' + s).add(m).add(h('f41' + s)).divideScalar(3).addScaledVector(this.N, HANDLE + 0.013).addScaledVector(this.F, 0.004).sub(w);
  }
  /** Follow the caller's hand: at once while it is in use, and in a quarter of a second down to the side. */
  follow(h: ArmPose, other: ArmPose, dt: number, tu: number, tv: number) {
    const rate = h.on ? 50 : 21, a = damp(rate, dt), u0 = this.u, v0 = this.v; this.u1 += (tu - this.u1) * a; this.v1 += (tv - this.v1) * a; this.u += (this.u1 - this.u) * a; this.v += (this.v1 - this.v) * a;
    this.on += ((h.on ? 1 : 0) - this.on) * damp(12, dt); if (dt <= 0) return; const du = (this.u - u0) / dt, dv = (this.v - v0) / dt; this.du += (Math.abs(du) - this.du) * damp(7, dt); this.dv += (Math.abs(dv) - this.dv) * damp(7, dt);
    const lone = h.on && !other.on && this.v > 0 && this.v < 0.85, want = lone && (this.du > this.dv * 1.2 + 0.25 || this.u < -0.12) ? 1 : lone && this.slice > 0.5 && this.dv < 0.6 ? 1 : 0; this.slice += (want - this.slice) * damp(want ? 14 : 8, dt);
    // Two quick turns, in and out above the head, make a jab. One alone may be an unsteady thumb.
    this.jabbed += dt; const up = h.on && other.on && this.v > 0.8 && this.u < 0.6; if (!up) { this.dir = 0; this.hi = this.lo = this.u; } else { this.hi = Math.max(this.hi, this.u); this.lo = Math.min(this.lo, this.u); const t = this.dir >= 0 && this.hi - this.u > 0.1 ? -1 : this.dir <= 0 && this.u - this.lo > 0.1 ? 1 : 0; this.turned += dt; if (t) { if (this.dir && this.turned < 0.6) this.jabbed = 0; this.turned = this.dir ? 0 : 9; this.dir = t; this.hi = this.lo = this.u; } }
    this.jab += ((up && this.jabbed < 0.6 ? 1 : 0) - this.jab) * damp(9, dt);
  }
  /** Look the pose up. Everything comes out relative to the shoulder, in the figure's own axes. */
  pose(duck: number, pov: boolean) {
    // Above the head an arm can't cross far past its own shoulder.
    const o = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], near = Math.max(this.u, mix(-0.6, -0.04, smooth(0.45, 0.92, this.v))), u = weights(near, US, wu), v = weights(this.v, VS, wv); for (let i = 0; i < VS.length; i++) for (let j = 0; j < US.length; j++) { const w = u[j] * v[i]; if (w) for (let c = 0; c < 12; c++) o[c] += w * POSES[i][j][c]; }
    const to = (t: number, p: number[]) => { if (t > 0.001) for (let c = 0; c < 12; c++) o[c] = mix(o[c], p[c], t); };
    // The slice: a flat hand's path across the throat, the wand sweeping from the side to straight across.
    const c = smooth(-0.6, 0.6, this.u); to(this.slice, [0.27 + 0.08 * Math.sin(Math.PI * c), -0.015 + (this.v - 0.42) * 0.5, mix(-0.3, 0.4, c), mix(0.4, 0.75, c), 0.08, mix(-0.92, 0.65, c), -0.1, -1, 0, -0.1, -0.35, 1]);
    // Overhead, the last little way in tips the wands across each other.
    const top = smooth(0.66, 0.92, this.v), cross = top * (1 - smooth(0.035, 0.115, this.u)) * smooth(-0.6, -0.04, near) * (1 - this.jab), a = cross * 0.86; if (a > 0) { const y = o[4], z = o[5]; o[4] = y * Math.cos(a) + z * Math.sin(a); o[5] = z * Math.cos(a) - y * Math.sin(a); o[3] += this.k * 0.06 * cross; o[0] += this.k * 0.012 * cross; }
    // Jabbing: fists wide, wands pointing at each other, tips meeting when u is 0.
    if (this.jab > 0.001) { const w = clamp(this.u, 0, 0.5); to(this.jab * top, [0.06, 0.5, 0.1 + w * 0.75, 0, 0.42, -0.9, 1, 0.1, 0, 0.1, -0.1, 1]); }
    to(duck, [0.3, 0.2, 0.06, 0.12, 0.85, -0.5, 1, 0.1, -0.35, 0.15, -0.6, 0.9]);
    const set = (p: THREE.Vector3, i: number) => p.set(o[i], o[i + 1], o[i + 2] * this.k); set(this.pos, 0); set(this.dir3, 3).normalize(); set(this.face, 6); set(this.pole, 9); turn(this.W, this.N, this.dir3, this.face, this.rot);
    // Seen through their own eyes, the arms work further forward, or they would never be in the picture.
    if (pov) {
      const on = smooth(-0.95, -0.5, this.v), u = clamp(this.u, 0, 1), v = smooth(0, 1, this.v), aim = (p: THREE.Vector3, yaw: number, pitch: number) => p.lerp(p.clone().applyQuaternion(E(this.k * yaw * u, -pitch * v, 0)), on);
      aim(this.pos, 0.95, 0.9); aim(this.pole, 0.95, 0.9); aim(this.dir3, 0.45, 0.35); aim(this.face, 0.45, 0.35); this.pos.x += 0.16 * on * (1 - u) * (1 - v); this.pos.z -= this.k * 0.07 * on * (1 - u); turn(this.W, this.N, this.dir3, this.face, this.rot);
    }
    if (this.palm > 0.001) { const q = turn(this.F, this.N, V(0.02, 1, 0.12 * this.k), V(1, 0.05, 0), Q()); this.rot.slerp(q, this.palm); this.pos.lerp(V(0.2, 0.07 + (this.v - 0.4) * 0.55, (0.16 + (this.u - 0.25) * 0.5) * this.k), this.palm * smooth(-0.6, 0, this.v)); }
  }
}

const MOODS: Record<FigureMood, Record<string, number>> = {
  grin: { smile: 1, part: 0.55, jaw: 0.1, squint: 0.3, browUp: 0.35 }, calm: { smile: 0.3, squint: 0.08, browUp: 0.14 }, focus: { press: 0.28, squint: 0.34, browDown: 0.36, smile: 0.12 },
  worry: { press: 0.2, browUp: 0.75, browDown: 0.25, wide: 0.45, jaw: 0.06 }, wince: { smile: 0.42, part: 0.8, squint: 1, browDown: 0.8, jaw: 0.05 },
};

/** Shapes every figure shares: wand, its halo, and the ear defenders melted into one mesh. */
let kit: { wand: THREE.BufferGeometry; halo: THREE.BufferGeometry; ears: THREE.BufferGeometry; earMat: THREE.Material } | null = null;
function parts(a: DriverAsset) {
  if (kit) return kit; const lathe = (p: number[][], n: number) => new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), n);
  const paint = (g: THREE.BufferGeometry, f: (y: number) => [number, number, number]) => { const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.set(f(g.attributes.position.getY(i)), i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
  // Along +Y, with the middle of the fist at 0. Only the bright paint on the tube glows.
  const body = paint(lathe([[0, -0.085], [0.014, -0.085], [0.0165, -0.08], [0.0165, -0.06], [HANDLE, -0.055], [HANDLE, 0.052], [0.022, 0.066], [0.024, 0.08], [0.022, 0.082]], 14), () => [0.012, 0.013, 0.015]);
  const tube = paint(lathe([[0.0215, 0.081], [0.0215, 0.1], [0.0205, 0.2], [0.019, LIT], [0.0165, LIT + 0.035], [0.011, LIT + 0.05], [0, LIT + 0.055]], 14), y => { const f = 1 - 0.35 * clamp((y - 0.08) / LIT, 0, 1); return [f, 0.085 * f * f, 0.008]; });
  const halo = lathe([[0, 0.02], [0.03, 0.03], [0.062, 0.08], [0.066, 0.2], [0.06, LIT], [0.045, LIT + 0.065], [0.02, LIT + 0.095], [0, LIT + 0.1]], 16);
  // The defenders come as nine small meshes. Bake their colours in and join them.
  const set = defenders(a), list: THREE.BufferGeometry[] = [], drop = new Set<THREE.Material>(); set.updateMatrixWorld(true);
  set.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const src = m.geometry.clone(), g = new THREE.BufferGeometry().setIndex(src.index), mat = m.material as THREE.MeshStandardMaterial; g.setAttribute('position', src.attributes.position).setAttribute('normal', src.attributes.normal).applyMatrix4(m.matrixWorld); list.push(paint(g, () => [mat.color.r, mat.color.g, mat.color.b])); m.geometry.dispose(); drop.add(mat); }); drop.forEach(m => m.dispose());
  return (kit = { wand: mergeGeometries([body, tube]), halo, ears: mergeGeometries(list), earMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }) });
}
/** Lit from inside: the paint gives off light, most where the tube faces the eye. */
function wandMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: '#ffffff' });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'float heat = smoothstep(.8, 2., emissive.r), lit = smoothstep(.2, .5, vColor.r), core = pow(max(dot(normalize(vNormal), normalize(vViewPosition)), 0.), 2.2); totalEmissiveRadiance *= lit * (vColor.rgb * (.5 + .7 * core) + vec3(.4, .13, .02) * core * core * heat);'); }; return m;
}
function haloMaterial() {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { power: { value: 0 } }, vertexShader: 'varying vec3 n; varying vec3 e; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform float power; varying vec3 n; varying vec3 e; void main() { float d = max(dot(normalize(n), normalize(e)), 0.); gl_FragColor = vec4(vec3(1., .2, .035) * d * d * d * power, 1.); }' });
}

export class Figure {
  /** On the ground between the feet, facing +X. */ readonly root = new THREE.Group();
  left: Hand = { u: 0.2, v: -1, on: false }; right: Hand = { u: 0.2, v: -1, on: false };
  /** 0 open palm, 1 fist, for the hand named by `palm`. */ fistR = 0; fistL = 0; /** The hand that shows a palm. Its wand goes across to the other hand. */ palm: Side | null = null;
  /** 0 day to 1 night. */ glow = 0; /** In this figure's own axes. */ lookAt: THREE.Vector3 | null = null; /** Metres a second, forwards or back. The caller moves `root`. */ walk = 0; mood: FigureMood = 'calm'; /** Startled, 0 to 1. */ duck = 0;
  /** Between the eyes, in this figure's own axes. */ readonly eye = V(0.12, 1.62, 0);
  private a: DriverAsset; private bones: THREE.Bone[] = []; private at = new Map<string, number>(); private rest: THREE.Vector3[] = []; private wp: THREE.Vector3[] = []; private wq: THREE.Quaternion[] = []; private skeleton: THREE.Skeleton;
  private faces: THREE.SkinnedMesh[] = []; private headParts: THREE.Object3D[] = []; private teeth!: THREE.Object3D; private isPov = false; private arms: Record<Side, Arm>; private wands: { hold: THREE.Group; halo: THREE.Mesh }[] = []; private wandMat = wandMaterial(); private haloMat = haloMaterial(); private vestMat: THREE.Material | null = null; private wanded: boolean;
  private face: Record<string, number> = {}; private head = { yaw: 0, pitch: 0, vy: 0, vp: 0 }; private gaze = { yaw: 0, pitch: 0 }; private twist = 0; private blink = { next: 2, t: 9 }; private time = Math.random() * 60; private step = 0; private going = 0; private pace = 0; private bob = { y: 0, v: 0, z: 0, x: 0 }; private low = 0; private sole: number; private toe: number;

  constructor(opts: { vest?: string; wands?: boolean } = {}) {
    const a = (this.a = driverAsset()), k = parts(a); this.wanded = opts.wands ?? true; a.geo.shoes.computeBoundingBox(); this.sole = -a.geo.shoes.boundingBox!.min.y; this.toe = a.geo.shoes.boundingBox!.max.x - 0.03;
    a.rig.forEach((r, i) => { const b = new THREE.Bone(), h = V(...r.head); b.name = r.name; this.at.set(r.name, i); this.rest.push(h); this.wp.push(h.clone()); this.wq.push(Q()); this.bones.push(b); b.position.copy(h); if (r.parent >= 0) { b.position.sub(this.rest[r.parent]); this.bones[r.parent].add(b); } });
    this.root.add(this.bones[0]); const sk = (this.skeleton = new THREE.Skeleton(this.bones, this.rest.map(h => new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z)))), I = new THREE.Matrix4();
    let vest = a.mat.vest; if (opts.vest) { const m = (this.vestMat = vest.clone()) as THREE.MeshStandardMaterial; m.color.set(opts.vest); vest = m; }
    const add = (geo: string, mat: THREE.Material, shadow: boolean, head: boolean, order = 0) => { const m = new THREE.SkinnedMesh(a.geo[geo], mat); m.bind(sk, I); m.name = 'marshal-' + geo; m.castShadow = shadow; m.receiveShadow = true; m.renderOrder = order; m.frustumCulled = false; this.root.add(m); if (a.geo[geo].morphAttributes.position) this.faces.push(m); if (head) this.headParts.push(m); return m; };
    // The tongue, lashes and loose hairs are left out: nobody stands close enough to see them.
    add('face', a.mat.skin, true, true); add('hands', a.mat.skin, true, false); add('eyes', a.mat.eyes, false, true); this.teeth = add('teeth', a.mat.teeth, false, false); add('hair', a.mat.hair, true, true); add('brows', a.mat.brows, false, true, 1); add('clothes', a.mat.clothes, true, false); add('shoes', a.mat.shoes, true, false); add('vest', vest, true, false);
    const ears = new THREE.Mesh(k.ears, k.earMat), hi = this.i('head'); ears.castShadow = true; ears.position.copy(this.rest[hi]).negate(); this.bones[hi].add(ears); this.headParts.push(ears);
    const h = (n: string) => this.rest[this.i(n)].clone(); this.arms = { L: new Arm('L', h), R: new Arm('R', h) }; for (const m of a.morphs) this.face[m] = 0;
    if (this.wanded) for (const s of ['L', 'R'] as const) { const g = new THREE.Group(), w = new THREE.Mesh(k.wand, this.wandMat), halo = new THREE.Mesh(k.halo, this.haloMat); w.castShadow = true; halo.renderOrder = 3; g.add(w, halo); this.wands.push({ hold: g, halo }); this.grasp(g, this.arms[s], 0); }
    for (let i = 0; i < 20; i++) this.update(0.05);
  }
  private i(n: string) { const i = this.at.get(n); if (i === undefined) throw new Error('No bone ' + n); return i; }
  /** Hide the head while the camera sits in it. */
  set pov(on: boolean) { this.isPov = on; for (const p of this.headParts) p.visible = !on; this.teeth.visible = false; }
  dispose() { this.root.removeFromParent(); this.skeleton.dispose(); this.wandMat.dispose(); this.haloMat.dispose(); this.vestMat?.dispose(); }
  /** The far end of a hand's wand, in the world. */
  tip(side: Side) { const a = this.arms[side], p = a.crook.clone().addScaledVector(a.W, LIT + 0.055).applyQuaternion(a.rot).add(this.wp[this.i('hand' + side)]); this.root.updateWorldMatrix(true, false); return this.root.localToWorld(p); }

  /** The closed hand round the wand, in the world. */
  grip(side: Side) { const a = this.arms[side], p = a.crook.clone().applyQuaternion(a.rot).add(this.wp[this.i('hand' + side)]); return this.root.localToWorld(p); }

  /** Put a wand in a hand. A second one lies beside the first. */
  private grasp(g: THREE.Object3D, a: Arm, extra: number) { g.position.copy(a.crook).addScaledVector(a.bend, extra * 0.012).addScaledVector(a.N, extra * 0.034); g.quaternion.setFromUnitVectors(V(0, 1), a.W.clone().addScaledVector(a.N, extra * 0.16).normalize()); this.bones[this.i('hand' + a.s)].add(g); }
  /** Work out where a bone sits from its parent, then record its turn. */
  private put(n: string, q: THREE.Quaternion) { const i = this.i(n), p = this.a.rig[i].parent; if (p >= 0) this.wp[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.wq[p]).add(this.wp[p]); this.wq[i].copy(q); return this.wp[i]; }
  /** Two-bone reach from a placed joint to `goal`, with the middle joint pushed towards `pole`. */
  private reach(root: THREE.Vector3, upper: string, lower: string, end: string, goal: THREE.Vector3, pole: THREE.Vector3, hinge: THREE.Vector3 | null) {
    const A = this.rest[this.i(upper)], B = this.rest[this.i(lower)], C = this.rest[this.i(end)], u0 = B.clone().sub(A), f0 = C.clone().sub(B), a = u0.length(), b = f0.length(), d = goal.clone().sub(root), len = clamp(d.length(), Math.abs(a - b) + 0.02, (a + b) * 0.997); d.normalize();
    const c = (a * a + len * len - b * b) / (2 * len), s = Math.sqrt(Math.max(0, a * a - c * c)), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), mid = root.clone().addScaledVector(d, c).addScaledVector(side, s), stop = root.clone().addScaledVector(d, len);
    const u = mid.clone().sub(root), f = stop.clone().sub(mid), n = u.clone().cross(f).normalize(), n0 = hinge ?? u0.clone().cross(f0).normalize(); return { upper: turn(u0, n0, u, n, Q()), lower: turn(f0, n0, f, n, Q()), u0, f0, u };
  }

  update(dt: number) {
    dt = Math.min(dt, 0.1); this.time += dt; const t = this.time, L = this.arms.L, R = this.arms.R, breath = Math.sin(t * 1.7), idle = Math.sin(t * 0.43) + 0.4 * Math.sin(t * 0.97 + 2);
    // Walking: the phase runs with the ground covered, so a foot on the floor stays put.
    this.pace += (this.walk - this.pace) * damp(14, dt); const speed = Math.abs(this.pace); this.going = smooth(0.02, 0.45, speed); const stride = 0.62 + 0.42 * Math.min(speed, 2); this.step += this.pace * dt / stride; const swing = Math.sin(this.step * Math.PI * 2), go = this.going;
    this.low += (this.duck - this.low) * damp(this.duck > this.low ? 22 : 6, dt); const low = this.low;
    for (const [a, h, o, sw] of [[L, this.left, this.right, swing], [R, this.right, this.left, -swing]] as const) {
      // Arms at rest swing against the legs.
      a.follow(h, o, dt, h.on ? h.u : 0.12, h.on ? h.v : -1); const hold = this.palm === a.s && h.on ? 1 : 0; a.palm += (hold - a.palm) * damp(16, dt); a.fist += ((a.s === 'L' ? this.fistL : this.fistR) - a.fist) * damp(22, dt);
      a.pose(low, this.isPov); const free = 1 - smooth(-0.98, -0.6, a.v), s = sw * go * (0.1 + 0.05 * speed) * free; if (free) { a.pos.x += s; a.pos.y += Math.abs(s) * 0.25 + 0.004 * breath * free; a.dir3.applyAxisAngle(V(0, 0, 1), s * 1.4); turn(a.W, a.N, a.dir3, a.face, a.rot); }
    }
    // The body answers the arms: knees dip as they fall, the trunk leans away from an outstretched arm and into a beat.
    const b = this.bob, lift = ((L.v + 1) * L.on + (R.v + 1) * R.on) / 2, out = (R.u * R.on * (1 - Math.abs(R.v)) - L.u * L.on * (1 - Math.abs(L.v))), n = Math.max(1, Math.ceil(dt / 0.012)), q = dt / n; for (let i = 0; i < n; i++) { b.v += ((lift * 0.013 - b.y) * 160 - b.v * 14) * q; b.y += b.v * q; } b.z += (out - b.z) * damp(7, dt); b.x += (lift - b.x) * damp(9, dt);
    const roll = -b.z * 0.045 + idle * 0.012 * (1 - go), yaw0 = (R.slice * (R.u - 0.1) - L.slice * (L.u - 0.1)) * -0.16, yaw = this.twist * 0.8 + yaw0 + swing * go * -0.07, lean = 0.012 + b.x * 0.02 - 0.05 * Math.sign(this.pace) * go * Math.min(1, speed / 1.6) + low * 0.34, hipYaw = this.twist * 0.25 + swing * go * 0.1;
    this.look(dt, this.lookAt ?? V(20, 2.6, 0));
    const sway = idle * 0.016 * (1 - go) - Math.cos(this.step * Math.PI * 2) * -0.018 * go, hipY = this.sole - 0.014 - 0.012 * go + Math.cos(this.step * Math.PI * 4) * 0.014 * go + Math.min(0.006, b.y - 0.012) - low * 0.17 + breath * 0.0012;
    this.put('hips', E(hipYaw, lean * 0.2 + low * 0.1, roll * 0.3 + sway * 0.8)); this.wp[0].copy(this.rest[0]); this.wp[0].x -= low * 0.1; this.wp[0].y += hipY; this.wp[0].z += sway - b.z * 0.012;
    this.put('spine', E(mix(hipYaw, yaw, 0.5), lean * 0.7, roll * 0.6)); this.put('chest', E(yaw, lean + breath * 0.007 - low * 0.12, roll));
    const h = this.head; this.put('neck', E(mix(yaw, h.yaw, 0.42), h.pitch * 0.35 - 0.03 - low * 0.12, roll * 0.5)); this.put('head', E(h.yaw, h.pitch - low * 0.1, roll * 0.25 - this.gaze.yaw * 0.06 + Math.sin(t * 0.7) * 0.012));
    for (const e of ['eyeL', 'eyeR']) this.put(e, E(h.yaw + this.gaze.yaw, h.pitch + this.gaze.pitch, 0)); this.eye.copy(this.wp[this.i('eyeL')]).add(this.wp[this.i('eyeR')]).multiplyScalar(0.5);
    for (const a of [L, R]) this.arm(a, yaw); this.leg('L', 0); this.leg('R', 0.5);
    this.wq.forEach((r, i) => { const p = this.a.rig[i].parent, o = this.bones[i]; if (p < 0) { o.position.copy(this.wp[i]); o.quaternion.copy(r); } else o.quaternion.copy(this.wq[p]).invert().multiply(r); });
    this.light(); this.express(dt);
  }
  private light() {
    const g = clamp(this.glow, 0, 1); this.wandMat.emissiveIntensity = 0.7 + 1.6 * g; this.haloMat.uniforms.power.value = 0.7 * g; (['L', 'R'] as const).forEach((s, i) => { const w = this.wands[i]; if (!w) return; const me = this.arms[s], o = this.arms[s === 'L' ? 'R' : 'L'], away = me.palm > 0.5; this.grasp(w.hold, away ? o : me, away ? 1 : 0); w.hold.scale.setScalar(Math.max(0.01, Math.abs(me.palm * 2 - 1))); w.halo.visible = g > 0.02; });
  }

  /** Eyes jump first, the head follows, and the shoulders come round for anything far behind. */
  private look(dt: number, point: THREE.Vector3) {
    const e = this.eye, dx = point.x - e.x, dy = point.y - e.y, dz = point.z - e.z, ty = Math.atan2(-dz, dx), tp = Math.atan2(dy, Math.hypot(dx, dz)), h = this.head; let yaw = ty; if (Math.abs(ty) > 2.6 && ty * h.yaw < 0) yaw = Math.sign(h.yaw) * 2.6;
    yaw = clamp(yaw, -1.9, 1.9); const tw = Math.sign(yaw) * Math.max(0, Math.abs(yaw) - 0.6) * 0.5; this.twist += (tw - this.twist) * damp(3.2, dt);
    const want = clamp(Math.sign(yaw) * Math.max(0, Math.abs(yaw) - 0.08) * 0.88, this.twist - 1.2, this.twist + 1.2), wp = clamp(tp * 0.66, -0.6, 0.42), k = 70, c = 2 * Math.sqrt(k) * 0.92, n = Math.max(1, Math.ceil(dt / 0.016)), q = dt / n;
    for (let i = 0; i < n; i++) { h.vy += ((want - h.yaw) * k - h.vy * c) * q; h.yaw += h.vy * q; h.vp += ((wp - h.pitch) * k - h.vp * c) * q; h.pitch += h.vp * q; }
    const gy = clamp(yaw - h.yaw, -0.62, 0.62), gp = clamp(tp - h.pitch, -0.42, 0.32), jump = Math.abs(gy - this.gaze.yaw) + Math.abs(gp - this.gaze.pitch); if (jump > 0.45 && this.blink.t > 0.6) this.blink.next = Math.min(this.blink.next, 0.02);
    this.gaze.yaw += (gy - this.gaze.yaw) * damp(38, dt); this.gaze.pitch += (gp - this.gaze.pitch) * damp(38, dt);
  }

  private arm(a: Arm, yaw: number) {
    const s = a.s, k = a.k, chest = this.wq[this.i('chest')], back = chest.clone().invert(), face = E(yaw * 0.6, 0, 0); a.rot.premultiply(face);
    // The collar bone lifts and comes forward with the arm.
    const p = a.pos, hi = clamp((p.y + 0.12) * 0.62, -0.04, 0.42), fwd = clamp((p.x - 0.12) * 0.5 - Math.min(0, p.z * k) * 0.7, -0.05, 0.4); this.put('clav' + s, chest.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-k * hi, k * fwd, 0))));
    const sh = this.put('armA' + s, chest).clone(), goal = p.clone().applyQuaternion(face).add(sh).sub(a.crook.clone().applyQuaternion(a.rot)), pole = a.pole.clone().applyQuaternion(face), r = this.reach(sh, 'armA' + s, 'foreA' + s, 'hand' + s, goal, pole, null);
    const swing = Q().setFromUnitVectors(r.u0.clone().normalize(), r.u.clone().applyQuaternion(back).normalize()).premultiply(chest); this.put('armA' + s, swing.slerp(r.upper, 0.5)); this.put('armB' + s, r.upper); this.put('foreA' + s, r.lower);
    // Share the wrist's twist along the forearm, the way the two bones cross.
    const f = r.f0.clone().normalize(), rel = r.lower.clone().invert().multiply(a.rot), v = f.clone().multiplyScalar(rel.x * f.x + rel.y * f.y + rel.z * f.z), tw = new THREE.Quaternion(v.x, v.y, v.z, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    this.put('foreA' + s, r.lower.clone().multiply(Q().slerp(tw, 0.25))); this.put('foreB' + s, r.lower.clone().multiply(Q().slerp(tw, 0.72))); this.put('hand' + s, a.rot);
    this.wp[this.i('hand' + s)].copy(this.wp[this.i('foreA' + s)]).add(r.f0.clone().applyQuaternion(r.lower)); this.fingers(a);
  }
  private fingers(h: Arm) {
    const held = this.wanded ? GRIP : LOOSE, m = (o: number, g: number, f: number) => mix(g, mix(o, f, h.fist), h.palm), q = Q(), k = h.k, s = h.s;
    for (let f = 1; f <= 5; f++) {
      let by = Q(); const base = this.i(`f${f}1${s}`), next = this.rest[this.i(`f${f}2${s}`)].clone().sub(this.rest[base]).normalize();
      if (f === 1) { const hinge = next.clone().cross(h.N).normalize(); for (let j = 0; j < 3; j++) { by = Q().setFromAxisAngle(h.F, -k * m(OPEN.wrap[j], held.wrap[j], FIST.wrap[j])).multiply(by).multiply(q.setFromAxisAngle(hinge, m(OPEN.thumb[j], held.thumb[j], FIST.thumb[j]))); this.put(`f1${j + 1}${s}`, h.rot.clone().multiply(by)); } continue; }
      const hinge = h.bend.clone().addScaledVector(next, -h.bend.dot(next)).normalize(), spread = (f - 3.4) * m(OPEN.spread, held.spread, FIST.spread) * 0.8, more = 1 + (f - 3) * 0.035; by.setFromAxisAngle(h.N, -k * spread * 0.4);
      for (let j = 0; j < 3; j++) { q.setFromAxisAngle(hinge, m(OPEN.finger[j], held.finger[j], FIST.finger[j]) * more); by = by.clone().multiply(q); this.put(`f${f}${j + 1}${s}`, h.rot.clone().multiply(by)); }
    }
  }
  /** Feet stand planted, a little apart. Walking, each rolls from heel to toe and swings through. */
  private leg(s: Side, phase: number) {
    const k = s === 'R' ? 1 : -1, go = this.going, low = this.low, speed = Math.abs(this.pace), stride = 0.62 + 0.42 * Math.min(speed, 2), c = ((this.step + phase) % 1 + 1) % 1, duty = 0.6, half = stride * duty / 2; let x: number, y = 0, pitch = 0;
    if (c < duty) { const p = c / duty; x = half - 2 * half * p; pitch = 0.3 * (1 - smooth(0, 0.22, p)) - 0.55 * smooth(0.62, 1, p); }
    else { const p = (c - duty) / (1 - duty); x = mix(-half, half, p * p * (3 - 2 * p)); y = Math.sin(Math.PI * p) * 0.06; pitch = mix(-0.55, 0.3, smooth(0, 0.85, p)); }
    pitch *= Math.min(1, speed / 1.2); const back = s === 'L' ? low * -0.24 : low * 0.04, foot = E(this.twist * 0.1 - k * mix(0.2, 0.07, go), pitch * go - (s === 'L' ? low * 0.35 : 0), 0), rest = this.rest[this.i('foot' + s)];
    // Pivot on the heel when the toes are up, and on the toes when the heel is.
    const at = V(0.015 + x * go + back, y * go, k * mix(0.158, 0.105, go) + k * low * 0.03), pivot = V(pitch * go > 0 ? -0.045 : this.toe, 0, 0); if (s === 'L' && low > 0.01) pivot.x = this.toe;
    const goal = at.add(pivot).add(V(-pivot.x, rest.y + this.sole, 0).applyQuaternion(foot)), hips = this.wq[0], hip = this.put('thighA' + s, hips), r = this.reach(hip.clone(), 'thighA' + s, 'shin' + s, 'foot' + s, goal, V(1, 0.15, k * (0.16 + low * 0.25)), V(0, 0, -1));
    this.put('thighA' + s, r.upper); this.put('thighB' + s, r.upper); this.put('shin' + s, r.lower); this.put('foot' + s, foot);
  }

  private express(dt: number) {
    const f = this.face, m = MOODS[this.mood], b = this.blink, t = this.time; b.next -= dt; b.t += dt; if (b.next <= 0) { b.t = 0; b.next = 1.6 + 4.2 * Math.abs(Math.sin(t * 12.9898)) + (Math.sin(t * 78.2) > 0.82 ? -1.5 : 0); }
    const shut = b.t < 0.07 ? b.t / 0.07 : b.t < 0.1 ? 1 : Math.max(0, 1 - (b.t - 0.1) / 0.13), down = clamp(-this.gaze.pitch * 0.85, 0, 0.4);
    for (const k of this.a.morphs) { if (k === 'blinkL' || k === 'blinkR') continue; const live = k === 'smile' ? 0.03 * Math.sin(t * 0.9) : k === 'browUp' ? 0.05 * Math.sin(t * 0.53 + 1) : 0; f[k] += (Math.max(0, (m[k] ?? 0) + live) - f[k]) * damp(k === 'smile' || k === 'part' ? 5 : 7, dt); }
    f.blinkL = f.blinkR = Math.max(down, smooth(0, 1, shut) * (1 - f.squint * 0.3)); this.teeth.visible = !this.isPov && f.part + f.jaw > 0.06; for (const g of this.faces) this.a.morphs.forEach((k, i) => { g.morphTargetInfluences![i] = f[k]; });
  }
}
