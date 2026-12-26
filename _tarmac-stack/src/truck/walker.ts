import * as THREE from 'three';
import { driverAsset, type RigBone } from '../render/driver-asset.ts';

/**
 * Whoever services an airplane on foot, at the fuel truck and at the lavatory cart: the tug driver on his feet, the same baked person, standing. Origin on the ground between his feet, faces +X, metres.
 * Call `loadDriver()` once first. Move `root` yourself, then call `update` with the speed it moves at.
 * A foot on the ground is pinned to the world, so it stays put however the root moves or turns.
 */
export type Carry = 'none' | 'nozzle' | 'clip';
export type Act = 'none' | 'reach' | 'crouch';
type Side = 'L' | 'R';
type V3 = THREE.Vector3; type Quat = THREE.Quaternion;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt), frac = (v: number) => v - Math.floor(v), TAU = Math.PI * 2;
const E = (yaw: number, pitch: number, roll: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, yaw, pitch, 'YZX'));
const SIDES = ['L', 'R'] as const, BACK = V(0, 0, -1);
/** Height of the hip joints over the soles, and the shoe as seen from the ankle: sole, heel and ball of the foot. */
const HIP = 0.927, SOLE = 0.0734, HEEL = -0.055, BALL = 0.118, LEG = 0.8505;
/** Walking stride (both feet) and the share of it each foot spends on the ground, by speed in m/s. */
const stride = (v: number) => 0.5 + 0.62 * v - 0.028 * v * v, duty = (v: number) => mix(0.62, 0.36, ease((v - 1.6) / 1.4));

const BLUE = new THREE.Color('#1c62d6');
const ma = new THREE.Matrix4(), mb = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V();
function frame(m: THREE.Matrix4, p: V3, q: V3) { t1.copy(p).normalize(); t2.copy(q).addScaledVector(t1, -q.dot(t1)).normalize(); t3.crossVectors(t1, t2); return m.makeBasis(t1, t2, t3); }
/** Rotation taking the frame (a0 along, n0 across) onto (a, n). */
const turn = (a0: V3, n0: V3, a: V3, n: V3) => { frame(ma, a, n); frame(mb, a0, n0); return Q().setFromRotationMatrix(ma.multiply(mb.transpose())); };

/* ---- The driver's pieces, joined up to save draw calls. Built once and shared by every walker. ---- */
interface Kit { rig: RigBone[]; parts: [string, THREE.BufferGeometry, THREE.Material, boolean, number][]; phones: THREE.BufferGeometry; phonesMat: THREE.Material }
let kit: Kit | null = null;
function makeKit(): Kit {
  const a = driverAsset(), g = a.geo, attr = (q: THREE.BufferGeometry, n: string) => q.getAttribute(n) as THREE.BufferAttribute;
  // Face and hands share a skin, so they become one mesh. A slight smile is baked in; only the blink stays live.
  const join = (n: string) => { const p = attr(g.face, n), q = attr(g.hands, n), arr = new (p.array.constructor as Float32ArrayConstructor)(p.array.length + q.array.length); arr.set(p.array as Float32Array); arr.set(q.array as Float32Array, p.array.length); return new THREE.BufferAttribute(arr, p.itemSize, p.normalized); };
  const skin = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) skin.setAttribute(n, join(n));
  const nf = attr(g.face, 'position').count, fi = g.face.index!.array, hi = g.hands.index!.array, ix = new Uint16Array(fi.length + hi.length); ix.set(fi); for (let i = 0; i < hi.length; i++) ix[fi.length + i] = hi[i] + nf; skin.setIndex(new THREE.BufferAttribute(ix, 1));
  for (const [kind, n] of [['position', 'position'], ['normal', 'normal']] as const) {
    const base = attr(skin, n).array as Float32Array, out = new Float32Array(base.length), from = g.face.morphAttributes[kind]!, m = (k: string) => from[a.morphs.indexOf(k)].array;
    const s = m('smile'), q = m('squint'), l = m('blinkL'), r = m('blinkR'); for (let i = 0; i < s.length; i++) { base[i] += s[i] * 0.32 + q[i] * 0.28; out[i] = (l[i] + r[i]) * 0.94; } skin.morphAttributes[kind] = [new THREE.BufferAttribute(out, 3)];
  }
  skin.morphTargetsRelative = true;
  // The seated driver never bends his toes. Walking needs it: two more bones, taking over the front of each shoe.
  const rig = [...a.rig], at = (n: string) => rig.findIndex(r => r.name === n);
  const shoes = g.shoes.clone(), sp = attr(shoes, 'position'), J = attr(shoes, 'skinIndex'), W = attr(shoes, 'skinWeight'), ankle = a.rig[at('footR')].head, bx = ankle[0] + BALL;
  for (const [k, s] of [[-1, 'L'], [1, 'R']] as const) { const y = ankle[1] - SOLE + 0.012; rig.push({ name: 'toe' + s, parent: at('foot' + s), head: [bx, y, k * ankle[2]], tail: [bx + 0.08, y, k * ankle[2]] }); }
  for (let i = 0; i < sp.count; i++) { const t = ease((sp.getX(i) - bx + 0.022) / 0.044); if (t > 0) { const s = sp.getZ(i) < 0 ? 'L' : 'R'; J.setXYZW(i, at('foot' + s), at('toe' + s), 0, 0); W.setXYZW(i, 1 - t, t, 0, 0); } }
  const clothes = trousers(g.clothes, at);
  const brows = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) brows.setAttribute(n, g.brows.getAttribute(n)); brows.setIndex(g.brows.index);
  // His own copy of the skin, because it blinks with one shape where the driver's has ten.
  const sm = a.mat.skin as THREE.MeshStandardMaterial, sk = sm.clone(); sk.onBeforeCompile = sm.onBeforeCompile;
  const parts: Kit['parts'] = [['skin', skin, sk, true, 0], ['eyes', g.eyes, a.mat.eyes, false, 0], ['hair', g.hair, a.mat.hair, false, 0], ['brows', brows, a.mat.brows, false, 1], ['clothes', clothes, a.mat.clothes, true, 0], ['shoes', shoes, a.mat.shoes, true, 0], ['vest', g.vest, a.mat.vest, false, 0]];
  return { rig, parts, phones: phones(a.ears[0], a.top[1], a.rig[at('head')].head), phonesMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: THREE.DoubleSide }) };
}
/** The trousers were only ever seen seated. Even out the hems and soften the skin weights at the crotch, where neighbours follow different legs. */
function trousers(from: THREE.BufferGeometry, at: (n: string) => number) {
  const g = from.clone(), P = g.getAttribute('position'), J = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), ix = g.index!.array, near = new Map<string, number>(), id: number[] = [];
  for (let i = 0; i < P.count; i++) { const k = `${P.getX(i)},${P.getY(i)},${P.getZ(i)}`; if (!near.has(k)) near.set(k, i); id.push(near.get(k)!); }
  const foot = [at('footL'), at('footR')];
  for (let i = 0; i < P.count; i++) { if (P.getY(i) > -0.7) continue; for (let c = 0; c < 4; c++) { const f = foot.indexOf(J.getComponent(i, c)); if (f >= 0) J.setComponent(i, c, at(f ? 'shinR' : 'shinL')); } if (P.getY(i) < -0.7965) P.setY(i, -0.826); }
  const inside = (i: number) => Math.abs(P.getZ(i)) < 0.055 && P.getY(i) < 0 && P.getY(i) > -0.2, names = ['hips', 'spine', 'thighAL', 'thighBL', 'thighAR', 'thighBR'].map(at), w = new Map<number, number[]>(), by = new Map<number, Set<number>>();
  const read = (i: number) => { let q = w.get(i); if (!q) { q = names.map(() => 0); for (let c = 0; c < 4; c++) { const n = names.indexOf(J.getComponent(i, c)); if (n >= 0) q[n] += W.getComponent(i, c); } w.set(i, q); } return q; };
  for (let t = 0; t < ix.length; t += 3) for (let c = 0; c < 3; c++) { const a = id[ix[t + c]], b = id[ix[t + (c + 1) % 3]]; for (const [p, q] of [[a, b], [b, a]]) if (inside(p)) { if (!by.has(p)) by.set(p, new Set()); by.get(p)!.add(q); } }
  for (let n = 0; n < 14; n++) { const next = new Map<number, number[]>(); for (const [i, set] of by) { const sum = names.map(() => 0); for (const q of set) read(q).forEach((v, c) => (sum[c] += v / set.size)); next.set(i, sum); } for (const [i, q] of next) w.set(i, q); }
  for (let i = 0; i < P.count; i++) if (by.has(id[i])) { const q = read(id[i]).map((v, c) => [v, names[c]]).sort((a, b) => b[0] - a[0]).slice(0, 4), sum = q.reduce((a, b) => a + b[0], 0); q.forEach(([v, b], c) => { J.setComponent(i, c, b); W.setComponent(i, c, v / sum); }); }
  return g;
}
/** Ear defenders as one painted mesh, relative to the head bone. */
function phones(ear: number[], top: number, head: number[]) {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), m = new THREE.Matrix4(), y = ear[1] + 0.003, x = ear[0], zc = Math.abs(ear[2]);
  const add = (g: THREE.BufferGeometry, color: string) => { g.applyMatrix4(m); const n = pos.length / 3; c.set(color); pos.push(...g.getAttribute('position').array); nor.push(...g.getAttribute('normal').array); for (let i = 0; i < g.getAttribute('position').count; i++) col.push(c.r, c.g, c.b); for (const i of g.index!.array) idx.push(i + n); g.dispose(); };
  const cup = [[0.033, 0.004], [0.0335, 0.01], [0.0325, 0.02], [0.029, 0.029], [0.022, 0.034], [0.012, 0.0358], [0, 0.036]].map(p => new THREE.Vector2(p[0], p[1]));
  for (const k of [-1, 1]) {
    const q = E(0, 0, k * Math.PI / 2); m.compose(V(x, y, k * (zc + 0.001)), q, V(0.96, 1, 1.2)); add(new THREE.LatheGeometry(cup, 20), '#c42a1c'); add(new THREE.TorusGeometry(0.0255, 0.0095, 8, 20).rotateX(Math.PI / 2), '#23262a');
    m.makeTranslation(x, y + 0.03, k * (zc + 0.021)); add(new THREE.BoxGeometry(0.012, 0.045, 0.004), '#8f9498');
  }
  const pts: V3[] = []; for (let i = 0; i <= 20; i++) { const t = Math.PI * i / 20, cs = Math.cos(t), s = Math.sin(t); pts.push(V(x - 0.004 * s, y + 0.042 + (top + 0.009 - y - 0.042) * Math.pow(s, 0.9), (zc + 0.021) * Math.sign(cs) * Math.pow(Math.abs(cs), 0.82))); }
  m.makeTranslation(x, 0, 0).multiply(new THREE.Matrix4().makeScale(3.6, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-x, 0, 0)); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.0036, 6), '#15171a');
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.translate(-head[0], -head[1], -head[2]); return g;
}

/** Finger bends in radians (knuckle, middle, tip), then the thumb's three and how far it tucks under. */
const LOOSE = [0.3, 0.42, 0.26, 0.05, 0.14, 0.18, 0.25], GRIP = [1.05, 1.3, 0.72, 0.32, 0.5, 0.55, 1.05];
/** Where a hand wants to be, in the walker's frame. `F` runs along the fingers, `N` out of the palm, `pole` towards the elbow. */
interface Hold { goal: V3; pole: V3; F: V3; N: V3; curl: number }
class Hand {
  readonly F: V3; readonly N: V3; readonly bend: V3; readonly palm: V3; hold: Hold = { goal: V(), pole: V(), F: V(), N: V(), curl: 0 }; rot = Q();
  constructor(readonly s: Side, h: (n: string) => V3) {
    const w = h('hand' + s), k = h('f31' + s), across = h('f21' + s).sub(h('f51' + s)); this.F = k.clone().sub(w).normalize(); this.N = (s === 'R' ? across.cross(this.F) : this.F.clone().cross(across)).normalize(); this.bend = this.F.clone().cross(this.N).normalize();
    this.palm = h('f21' + s).add(k).add(h('f41' + s)).divideScalar(3).sub(w).multiplyScalar(0.82).addScaledVector(this.N, 0.03);
  }
}
class Foot {
  /** On the ground under the ankle, in the world. */ at = V(); yaw = 0; swing = false; u = 0; from = V(); fromYaw = 0; start = 0; phase = 0; pitch = 0; lift = 0;
  /** The ankle and shoe in the walker's frame. */ ankle = V(); rot = Q(); toe = Q();
  constructor(readonly s: Side) {}
}

export class Walker {
  readonly root = new THREE.Group();
  private k: Kit; private bones: THREE.Bone[] = []; private ids = new Map<string, number>(); private rest: V3[] = []; private wp: V3[] = []; private wq: Quat[] = []; private skel: THREE.Skeleton; private face!: THREE.SkinnedMesh;
  private hands: Record<Side, Hand>; private feet: Record<Side, Foot> = { L: new Foot('L'), R: new Foot('R') };
  private time = Math.random() * 40; private phase = 0; private slip = 0; private v = 0; private moving = false; private fresh = true; private ahead = 0; private hip = HIP; private w = { nozzle: 0, clip: 0, reach: 0, crouch: 0 };
  private glance = { next: 1, yaw: 0, pitch: 0 }; private head = { yaw: 0, pitch: 0 }; private blink = { next: 2, t: 9 };

  /** `dyes` gives this one skin and clothes of his own, which can turn blue. */
  constructor(private readonly dyes = false) {
    const k = (this.k = kit ??= makeKit());
    k.rig.forEach((r, i) => { const b = new THREE.Bone(), h = V(...r.head); b.name = r.name; this.ids.set(r.name, i); this.rest.push(h); this.wp.push(h.clone()); this.wq.push(Q()); this.bones.push(b); if (r.parent < 0) this.root.add(b); else { b.position.copy(h).sub(this.rest[r.parent]); this.bones[r.parent].add(b); } });
    this.skel = new THREE.Skeleton(this.bones, this.rest.map(h => new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z))); const I = new THREE.Matrix4();
    for (const [n, g, m0, shadow, order] of k.parts) { const m = this.own(n, m0), q = new THREE.SkinnedMesh(g, m); q.bind(this.skel, I); q.name = 'walker-' + n; q.castShadow = shadow; q.receiveShadow = true; q.renderOrder = order; q.boundingSphere = new THREE.Sphere(V(0, 0.9, 0), 1.4); this.root.add(q); if (n === 'skin') this.face = q; }
    const p = new THREE.Mesh(k.phones, k.phonesMat); p.name = 'walker-phones'; p.receiveShadow = true; this.bones[this.i('head')].add(p);
    const h = (n: string) => this.rest[this.i(n)].clone(); this.hands = { L: new Hand('L', h), R: new Hand('R', h) }; this.update(0, 0, 'none', 'none');
  }
  private dyed: { m: THREE.MeshStandardMaterial; was: THREE.Color }[] = [];
  private own(name: string, m: THREE.Material) {
    if (!this.dyes || !/skin|clothes|vest/.test(name)) return m; const c = m.clone() as THREE.MeshStandardMaterial; c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; this.dyed.push({ m: c, was: c.color.clone() }); return c;
  }
  /** How much of him is blue, 0 to 1. Only for one made with `dyes`. */
  dye(k: number) { for (const d of this.dyed) { d.m.color.copy(d.was).lerp(BLUE, Math.min(0.85, k)); d.m.emissive.copy(BLUE); d.m.emissiveIntensity = Math.min(0.3, k * 0.32); } }
  /** World position of the right palm. */
  hand(out: V3) { const h = this.hands.R; this.root.updateWorldMatrix(true, false); return out.copy(h.palm).applyQuaternion(h.rot).add(this.wp[this.i('handR')]).applyMatrix4(this.root.matrixWorld); }
  /** Shapes and textures belong to the driver and stay. */
  dispose() { this.skel.dispose(); this.root.removeFromParent(); }

  private i(n: string) { const i = this.ids.get(n); if (i === undefined) throw new Error('No bone ' + n); return i; }
  /** Place a bone from its parent and record its turn. */
  private put(n: string, q: Quat) { const i = this.i(n), p = this.k.rig[i].parent; this.wp[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.wq[p]).add(this.wp[p]); this.wq[i].copy(q); return this.wp[i]; }
  /** Two-bone reach from a placed joint to `goal`, with the middle joint pushed towards `pole`. */
  private limb(root: V3, upper: string, lower: string, end: string, goal: V3, pole: V3, hinge: V3 | null) {
    const A = this.rest[this.i(upper)], B = this.rest[this.i(lower)], C = this.rest[this.i(end)], u0 = B.clone().sub(A), f0 = C.clone().sub(B), a = u0.length(), b = f0.length(), d = goal.clone().sub(root), len = clamp(d.length(), Math.abs(a - b) + 0.02, (a + b) * 0.996); d.normalize();
    const c = (a * a + len * len - b * b) / (2 * len), s = Math.sqrt(Math.max(0, a * a - c * c)), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), u = d.clone().multiplyScalar(c).addScaledVector(side, s), f = d.clone().multiplyScalar(len).sub(u), n = u.clone().cross(f).normalize(), n0 = hinge ?? u0.clone().cross(f0).normalize();
    return { upper: turn(u0, n0, u, n), lower: turn(f0, n0, f, n), u0, f0, u };
  }

  update(dt: number, speed: number, carry: Carry, act: Act) {
    dt = Math.min(dt, 0.1); speed = clamp(speed, 0, 4); this.time += dt; const t = this.time, w = this.w, go = speed > 0.06, to = (k: keyof typeof w, on: boolean, rate: number) => { w[k] += ((on ? 1 : 0) - w[k]) * damp(rate, dt); };
    this.v += (speed - this.v) * damp(7, dt); to('nozzle', carry === 'nozzle', 6); to('clip', carry === 'clip', 6); to('reach', act === 'reach' && !go, 4.2); to('crouch', act === 'crouch' && !go, 3.8);
    const v = this.v, amp = clamp(v / 1.2, 0, 1), jog = ease((v - 1.7) / 1.2), re = ease(w.reach), cr = ease(w.crouch), still = 1 - amp;
    this.step(dt, speed, go, re, cr, act === 'reach' ? 1 : 0, act === 'crouch' ? 1 : 0);

    // Hips: over the standing leg, turning with the stride. A walk rises over each leg, a jog sinks onto it.
    const D = duty(v), ph = this.phase + this.slip, a = TAU * ph, mid = TAU * (ph - D / 2), breath = Math.sin(t * 1.5), shift = Math.sin(t * 0.37) * 0.6 + Math.sin(t * 0.83 + 1) * 0.4;
    const P = V(re * -0.09 + cr * -0.05 + 0.02 * jog, 0, -0.02 * amp * (1 - jog * 0.5) * Math.cos(mid) + still * shift * 0.018 * (1 - cr)), yawH = -Math.cos(a) * amp * mix(0.1, 0.13, jog), rollH = Math.cos(mid) * amp * 0.05 + still * shift * 0.02 * (1 - cr), load = w.nozzle * (1 - re) * (1 - cr);
    const leanH = -0.02 * amp - 0.07 * jog - 0.03 * load * amp - re * 0.2 - cr * 0.42, hips = E(yawH, leanH, rollH); this.wq[0].copy(hips);
    let y = HIP - 0.004 - amp * mix(0.012, 0.075, jog) + Math.cos(2 * mid) * amp * mix(0.016, -0.034, jog); y = mix(y, 0.555, cr) - re * 0.012;
    for (const s of SIDES) { const f = this.feet[s], j = V(0, 0, s === 'R' ? 0.1126 : -0.1126).applyQuaternion(hips), dx = f.ankle.x - P.x - j.x, dz = f.ankle.z - P.z - j.z, top = f.ankle.y + Math.sqrt(Math.max(0.1, LEG * LEG - dx * dx - dz * dz)) - j.y, free = f.swing ? Math.max(0, Math.sin(Math.PI * f.u)) * 0.12 : 0; y = Math.min(y, top + free); }
    this.hip += (y - this.hip) * damp(38, dt); if (dt === 0) this.hip = y; P.y = this.hip; this.wp[0].copy(this.rest[0]).applyQuaternion(hips).add(P);

    for (const s of SIDES) {
      const f = this.feet[s], k = s === 'R' ? 1 : -1, hip = this.put('thighA' + s, hips), out = 0.12 + cr * 0.08, r = this.limb(hip, 'thighA' + s, 'shin' + s, 'foot' + s, f.ankle, V(1, 0.25, 0).applyQuaternion(f.rot).setY(0.3).normalize().add(V(0, 0, k * out)), BACK);
      // The thigh's twist is shared between its two bones.
      const swing = Q().setFromUnitVectors(r.u0.clone().normalize(), r.u.clone().applyQuaternion(hips.clone().invert()).normalize()).premultiply(hips); this.put('thighA' + s, swing.slerp(r.upper, 0.6)); this.put('thighB' + s, r.upper); this.put('shin' + s, r.lower); this.put('foot' + s, f.rot); this.put('toe' + s, f.toe);
    }

    // Back: the shoulders turn against the hips. Bending over is shared down the spine.
    const yawC = Math.cos(a - 0.15) * amp * mix(0.1, 0.17, jog) * (1 - load * 0.55) - load * 0.1 + re * 0.1 + cr * 0.12, lean = -0.035 * amp - 0.13 * jog - load * (0.03 + 0.06 * amp) - re * 0.4 - cr * 0.86 + breath * 0.004, rollC = -Math.cos(mid) * amp * 0.018 - load * 0.045 - still * shift * 0.012;
    this.put('spine', E(mix(yawH, yawC, 0.4), mix(leanH, lean, 0.45) - 0.01, mix(rollH, rollC, 0.5))); const chest = E(yawC, lean + breath * 0.006, rollC); this.put('chest', chest);
    this.arms(t, a, amp, jog, load, re, cr, chest, yawC, breath);
    this.look(dt, chest, yawC, lean, amp, re, cr);

    this.wq.forEach((q, i) => { const p = this.k.rig[i].parent, b = this.bones[i]; if (p < 0) { b.position.copy(this.wp[i]); b.quaternion.copy(q); } else b.quaternion.copy(this.wq[p]).invert().multiply(q); });
  }

  /** Feet. While he moves, the stride's phase says which foot is up; when he stands, stray feet step back into place one at a time. */
  private step(dt: number, speed: number, go: boolean, re: number, cr: number, toRe: number, toCr: number) {
    this.root.updateWorldMatrix(true, false); const M = this.root.matrixWorld, inv = M.clone().invert(), e = M.elements, yaw0 = Math.atan2(-e[2], e[0]), v = go ? Math.max(this.v, 0.2) : this.v, D = duty(v), L = stride(v), range = D * L, { L: l, R: r } = this.feet;
    const amp = clamp(v / 1.2, 0, 1), jog = ease((v - 1.7) / 1.2); this.ahead += ((go ? range * 0.415 : 0) - this.ahead) * damp(go ? 14 : 9, dt);
    if (go && !this.moving) { // Set off on whichever foot is in the air already, or further back.
      const s = r.swing ? r : l.swing ? l : l.at.clone().applyMatrix4(inv).x < r.at.clone().applyMatrix4(inv).x - 0.02 ? l : r, p = s.swing ? D + (1 - D) * s.u : D / 2 + 0.5, was = this.phase + this.slip; this.phase = p - (s === r ? 0.5 : 0); s.start = D; s.phase = 0; this.slip = was - this.phase; this.slip -= Math.round(this.slip);
    }
    this.moving = go; if (go) this.phase += speed * dt / L; this.slip *= Math.exp(-7 * dt);
    for (const f of [l, r]) {
      const k = f === r ? 1 : -1, o = f === r ? l : r, wide = mix(mix(0.135, 0.085, amp), 0.055, jog) + toRe * 0.015, home = V(this.ahead + (f === l ? 0.02 : -0.015) + (go ? 0 : toRe * (f === l ? 0.13 : -0.13) + toCr * (f === l ? 0.24 : -0.27)), 0, k * (wide + toCr * 0.03)).applyMatrix4(M), yaw = yaw0 - k * mix(0.16, 0.07, amp);
      const land = () => { f.swing = false; f.u = 0; f.at.copy(home); f.yaw = yaw; }, rise = () => { f.swing = true; f.u = 0; f.from.copy(f.at); f.fromYaw = f.yaw; };
      if (this.fresh || f.at.distanceTo(home) > 1.6) land();
      let strike = 0, off = 0, want = 0; const p = frac(this.phase + (f === r ? 0.5 : 0)); f.lift = 0;
      if (go) {
        strike = mix(0.3, 0.06, jog) * amp; off = mix(0.25, mix(0.86, 0.95, jog), amp);
        // Once up, a foot stays up until the phase wraps, even if a change of pace moves the lift-off point.
        if (p >= D || (f.swing && p >= f.phase)) { if (!f.swing) { rise(); f.start = p; } f.u = Math.max(f.u, clamp((p - f.start) / (1 - f.start), 0, 1)); }
        else { if (f.swing) land(); const s = p / D; want = s < 0.2 ? strike * (1 - s / 0.2) : s > 0.45 ? -off * Math.pow((s - 0.45) / 0.55, 1.7) : 0; if (f.at.distanceTo(home) < range * 0.3) want = Math.max(want, 0); }
      } else {
        const d = Math.hypot(f.at.x - home.x, f.at.z - home.z), dy = Math.abs(Math.atan2(Math.sin(f.yaw - yaw), Math.cos(f.yaw - yaw)));
        if (!f.swing && !o.swing && (d > 0.055 || dy > 0.35)) rise(); if (f.swing) { f.u += dt / 0.36; if (f.u >= 1) land(); }
        if (!f.swing && f === r) want = -0.72 * cr - 0.22 * re;
      }
      if (f.swing) {
        const u = f.u, q = ease(u); f.at.lerpVectors(f.from, home, mix(u, q, 0.65)); f.phase = p; f.yaw = f.fromYaw + Math.atan2(Math.sin(yaw - f.fromYaw), Math.cos(yaw - f.fromYaw)) * q;
        want = go ? -off * (1 - ease(u / 0.62)) + strike * ease((u - 0.62) / 0.36) : 0; f.lift = go ? mix(mix(0.05, 0.045, amp) * Math.sin(Math.PI * u), 0.27 * Math.sin(Math.PI * Math.pow(u, 0.75)), jog) : 0.05 * Math.sin(Math.PI * u);
      }
      f.pitch += (want - f.pitch) * damp(34, dt);
      // The shoe rocks on its heel or on the ball of the foot; the toes stay flat until it is well clear.
      const turnY = E(f.yaw - yaw0, 0, 0), px = f.pitch > 0 ? HEEL : BALL, tilt = E(0, f.pitch, 0); f.rot.copy(turnY).multiply(tilt); f.toe.copy(turnY).multiply(E(0, f.pitch > 0 ? f.pitch : f.pitch * (f.swing ? ease((f.u - 0.22) / 0.4) : 0), 0));
      f.ankle.set(-px, SOLE, 0).applyQuaternion(tilt).add(t1.set(px, 0, 0)).applyQuaternion(turnY).add(t2.copy(f.at).applyMatrix4(inv).setY(f.lift + (f.pitch < 0 ? -f.pitch * 0.018 : 0)));
    }
    this.fresh = false;
  }

  private arms(t: number, a: number, amp: number, jog: number, load: number, re: number, cr: number, chest: Quat, yawC: number, breath: number) {
    const face = E(yawC, 0, 0), P = this.wp[0];
    for (const s of SIDES) {
      const h = this.hands[s], k = s === 'R' ? 1 : -1, o = h.hold, clip = s === 'R' ? this.w.clip : 0, noz = s === 'R' ? this.w.nozzle : 0; const clav = this.put('clav' + s, chest);
      // Hanging and swinging, each arm against its own leg. The elbow gives more on the way forward.
      const c = Math.cos(a - 0.25) * k, idle = Math.sin(t * 0.6 + k) * 0.012, lead = amp * mix(0.3, 0.5, jog) * (1 - clip * 0.45), sw = c * lead + 0.03 - jog * 0.12 + idle, el = mix(0.24 + amp * (0.12 + 0.16 * (c + 1) / 2), 1.5 + c * 0.22, jog) + clip * 0.3, ab = 0.15 + jog * 0.07;
      const up = V(Math.sin(sw) * Math.cos(ab), -Math.cos(sw) * Math.cos(ab), k * Math.sin(ab)), fo = V(Math.sin(sw + el), -Math.cos(sw + el), k * mix(0.05, -0.22, jog)).normalize();
      const shoulder = (q: Quat) => { this.put('clav' + s, q); return this.put('armA' + s, chest).clone(); }, sh = shoulder(chest);
      up.applyQuaternion(face); fo.applyQuaternion(face); o.goal.copy(sh).addScaledVector(up, 0.248).addScaledVector(fo, 0.249); o.pole.copy(up).sub(fo).normalize(); o.F.copy(fo).addScaledVector(up, 0.25).normalize(); o.N.set(-0.32 * (1 - jog), 0, -k).applyQuaternion(face).normalize(); o.curl = 0.3 + jog * 0.45 + clip * 0.45;
      const blend = (w: number, goal: V3, pole: V3, F: V3, N: V3, curl: number) => { if (w < 0.001) return; o.goal.lerp(goal, w); o.pole.lerp(pole, w).normalize(); o.F.lerp(F, w).normalize(); o.N.lerp(N, w).normalize(); o.curl = mix(o.curl, curl, w); };
      // Nozzle at the hip, muzzle forward, elbow tucked behind to take the hose's pull.
      if (s === 'R') blend(noz, V(0.17 + c * 0.03 * amp, 0.1 + breath * 0.003, 0.265).add(P), V(-1, -0.25, 0.4), V(0.86, -0.3, -0.16), V(-0.12, 0.05, -1), 1);
      // Over the wing: right hand works the nozzle, left hand steadies him on the skin.
      const fiddle = Math.sin(t * 1.9) * 0.006;
      if (s === 'R') blend(re, V(0.5, 1.13 + fiddle, 0.1), V(-0.35, -0.5, 0.75), V(0.86, -0.42, -0.12), V(-0.15, -0.35, -0.9), 0.95); else blend(re, V(0.47, 1.06, -0.23), V(-0.35, -0.45, -0.85), V(0.95, -0.12, 0.2), V(-0.08, -1, 0.05), 0);
      // Down at the gear leg: right hand on the clip, left hand on his forward knee.
      if (s === 'R') blend(cr, V(0.49 + fiddle, 0.5, 0.05), V(-0.3, -0.2, 0.9), V(0.92, -0.1, -0.35), V(-0.3, -0.1, -0.95), 0.9);
      else { const knee = this.wp[this.i('shinL')]; blend(cr, V(knee.x - 0.055, knee.y + 0.098, knee.z - 0.01), V(-0.5, 0.05, -0.9), V(0.9, -0.42, 0.22), V(-0.4, -0.9, 0.1), 0.12); }
      // The shoulder comes forward and up a little with the reach.
      const rough = o.goal.clone().sub(clav).applyQuaternion(chest.clone().invert()), fwd = clamp((rough.x - 0.25) * 0.7, -0.12, 0.35), hi = clamp((rough.y + 0.15) * 0.4, -0.06, 0.25), root = shoulder(chest.clone().multiply(E(k * fwd, 0, -k * hi)));
      const r = this.limb(root, 'armA' + s, 'foreA' + s, 'hand' + s, o.goal, o.pole, null), swing = Q().setFromUnitVectors(r.u0.clone().normalize(), r.u.clone().applyQuaternion(chest.clone().invert()).normalize()).premultiply(chest); h.rot.copy(turn(h.F, h.N, o.F, o.N));
      this.put('armA' + s, swing.slerp(r.upper, 0.5)); this.put('armB' + s, r.upper); this.put('foreA' + s, r.lower);
      const f = r.f0.clone().normalize(), rel = r.lower.clone().invert().multiply(h.rot), v = f.clone().multiplyScalar(rel.x * f.x + rel.y * f.y + rel.z * f.z), tw = new THREE.Quaternion(v.x, v.y, v.z, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
      this.put('foreA' + s, r.lower.clone().multiply(Q().slerp(tw, 0.25))); this.put('foreB' + s, r.lower.clone().multiply(Q().slerp(tw, 0.72))); this.put('hand' + s, h.rot); this.wp[this.i('hand' + s)].copy(this.wp[this.i('foreA' + s)]).add(r.f0.clone().applyQuaternion(r.lower)); this.fingers(h);
    }
  }
  private fingers(h: Hand) {
    const g = (i: number) => mix(LOOSE[i], GRIP[i], h.hold.curl), k = h.s === 'R' ? 1 : -1, q = Q();
    for (let f = 1; f <= 5; f++) {
      const next = this.rest[this.i(`f${f}2${h.s}`)].clone().sub(this.rest[this.i(`f${f}1${h.s}`)]).normalize(), by = h.rot.clone(), thumb = f === 1, hinge = thumb ? next.clone().cross(h.N).normalize() : h.bend.clone().addScaledVector(next, -h.bend.dot(next)).normalize();
      // A closed thumb folds in along the fingers, then across the palm.
      if (thumb) { by.multiply(q.setFromAxisAngle(h.F, k * g(6))); by.multiply(q.setFromAxisAngle(next.clone().cross(h.F).normalize(), 0.7 * h.hold.curl)); }
      for (let j = 0; j < 3; j++) this.put(`f${f}${j + 1}${h.s}`, by.multiply(q.setFromAxisAngle(hinge, thumb ? g(3 + j) : g(j) * (1 + (f - 3) * 0.06))));
    }
  }

  /** He looks about when idle, where he is going when he walks, and at his hands when they are busy. */
  private look(dt: number, chest: Quat, yawC: number, lean: number, amp: number, re: number, cr: number) {
    const g = this.glance, h = this.head, busy = Math.max(re, cr); g.next -= dt; if (g.next <= 0) { const far = Math.random(); g.next = 1.6 + 3.2 * Math.random(); g.yaw = far < 0.35 ? 0 : (Math.random() - 0.5) * 1.5; g.pitch = -0.02 - Math.random() * 0.14; }
    const calm = mix(1, 0.3, amp); let yaw = g.yaw * calm, pitch = mix(g.pitch, -0.07, amp);
    if (busy > 0.01) { const e = this.wp[this.i('head')], p = this.wp[this.i('handR')], dx = p.x + 0.08 - e.x, dy = p.y - e.y - 0.05, dz = p.z - e.z; yaw = mix(yaw, Math.atan2(-dz, dx), busy); pitch = mix(pitch, Math.atan2(dy, Math.hypot(dx, dz)) * 0.72, busy); }
    const r = damp(mix(5.5, 9, amp), dt); h.yaw += (yaw - h.yaw) * r; h.pitch += (clamp(pitch, lean - 0.55, 0.3) - h.pitch) * r;
    const nod = Math.cos(2 * TAU * (this.phase + this.slip)) * 0.012 * amp; this.put('neck', E(mix(yawC, h.yaw, 0.45), mix(lean, h.pitch, 0.42) - 0.05, 0)); this.put('head', E(h.yaw, h.pitch + nod, Math.sin(this.time * 0.5) * 0.015));
    const ey = clamp(yaw - h.yaw, -0.5, 0.5), ep = clamp(pitch - h.pitch, -0.3, 0.25); for (const s of SIDES) this.put('eye' + s, E(h.yaw + ey, h.pitch + ep, 0));
    const b = this.blink; b.next -= dt; b.t += dt; if (b.next <= 0) { b.t = 0; b.next = 1.8 + Math.random() * 4; } this.face.morphTargetInfluences![0] = Math.max(b.t < 0.08 ? b.t / 0.08 : ease(1 - (b.t - 0.1) / 0.14), clamp(-ep, 0, 0.35));
  }
}
