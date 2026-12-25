import * as THREE from 'three';
import { ankle, ride, type Gait } from '../../src/render/walker/figure-gait.ts';

/** Works out how a body stands from where its feet and hands are. Taken from the people at Jacob's (src/render/people/person.ts), without the face and the habits. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ma = new THREE.Matrix4(), mb = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V();
/** Turn about x, y, z: roll, yaw (left is positive), pitch (up is positive). */ const euler = (x: number, y: number, z: number) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YZX'));
function turn(a0: THREE.Vector3, n0: THREE.Vector3, a: THREE.Vector3, n: THREE.Vector3) { const f = (m: THREE.Matrix4, p: THREE.Vector3, q: THREE.Vector3) => { t1.copy(p).normalize(); t2.copy(q).addScaledVector(t1, -q.dot(t1)).normalize(); t3.crossVectors(t1, t2); return m.makeBasis(t1, t2, t3); }; return Q().setFromRotationMatrix(f(ma, a, n).multiply(f(mb, a0, n0).transpose())); }
type V3 = [number, number, number]; export type Side = 'L' | 'R';
export interface Rig { name: string; parent: number; head: V3 }
/** Told for the right hand, the left is mirrored. `at` is the wrist from the shoulder in arm lengths: x ahead, y up, z out. `point` is where the fingers go, `palm` what the palm faces, `elbow` which way the elbow hangs, `curl` 0 open to 1 fist. */
export interface Arm { at: V3; point: V3; palm: V3; elbow: V3; curl: number; up?: number }
/** One foot seen from the body: the place under the ankle, turned by `yaw`, heel up by `pitch`, `air` while it swings. */
export interface Foot { x: number; y: number; z: number; yaw: number; pitch: number; air: boolean }
export interface Stance { feet: [Foot, Foot]; /** Of the step, radians. */ ph: number; /** 0 standing, 1 walking. */ go: number; /** From the walk, where there is one: what the hips do, and the feet that carry them. */ gait?: { stride: Gait['stride']; feet: Gait['feet']; phase: number; run: number; reach: number; heel: number; manner: Gait['manner'] }; hipYaw: number; ahead: number; /** Leaning over: old bones, or a climb. */ bent: number; lean: number; head: [yaw: number, pitch: number]; arms: [Arm, Arm]; /** Weight on one leg, -1 to 1. */ hip: number }
export class Body {
  readonly at = new Map<string, number>(); private h: THREE.Vector3[]; readonly p: THREE.Vector3[]; readonly q: THREE.Quaternion[];
  constructor(readonly rig: Rig[], private palm: Record<Side, V3>) { rig.forEach((r, i) => this.at.set(r.name, i)); this.h = rig.map(r => V(...r.head)); this.p = this.h.map(v => v.clone()); this.q = this.h.map(() => Q()); }
  private i(n: string) { return this.at.get(n)!; } private rest(n: string) { return this.h[this.i(n)]; }
  private put(n: string, q: THREE.Quaternion) { const i = this.i(n), p = this.rig[i].parent; if (p >= 0) this.p[i].copy(this.h[i]).sub(this.h[p]).applyQuaternion(this.q[p]).add(this.p[p]); this.q[i].copy(q); return this.p[i]; }
  private get shoe() { const F = this.rest('footR'), B = this.rest('toeR'); return { up: F.y, ball: Math.hypot(B.x - F.x, B.z - F.z), heel: 0.06 }; }
  /** Hip to ankle, metres. */ get leg() { return this.rest('shinR').distanceTo(this.rest('thighAR')) + this.rest('footR').distanceTo(this.rest('shinR')); }
  private frame(s: Stance) { const { ph, go, hip: w, ahead } = s, st = s.gait?.stride ?? { turn: 0.1 * Math.cos(ph) * go, list: 0.045 * Math.sin(ph) * go, sway: 0.022 * Math.sin(ph) * go, surge: 0 }, sway = st.sway + 0.045 * w, hipYaw = s.hipYaw + st.turn, roll = st.list - 0.07 * w; return { sway, hipYaw, roll, body: euler(-roll, hipYaw, -ahead * 0.5 - s.bent * 0.3), X: ahead * 0.3 + st.surge + Math.sin(hipYaw) * sway, Z: Math.cos(hipYaw) * sway }; }
  private foot(f: Foot) { return ankle(f.pitch, V(), this.shoe).applyQuaternion(euler(0, f.yaw, 0)).add(V(f.x, f.y, f.z)); }
  /** How high the hips can ride on the legs that carry. */
  top(s: Stance) {
    const { body, X, Z } = this.frame(s), H = this.h[0], leg = (this.rest('shinR').distanceTo(this.rest('thighAR')) + this.rest('footR').distanceTo(this.rest('shinR'))) * 0.9985; let top = H.y + 0.004; const legs = s.feet.map((f, i) => { const n = this.foot(f), o = this.rest('thighA' + 'RL'[i]).clone().sub(H).applyQuaternion(body); return { flat: Math.hypot(H.x + X + o.x - n.x, Z + o.z - n.z), foot: n.y, drop: -o.y }; }); if (s.gait) return ride(s.gait, legs, this.leg, this.shoe.up);
    s.feet.forEach((f, i) => { if (f.air) return; const n = this.foot(f), o = this.rest('thighA' + 'RL'[i]).clone().sub(H).applyQuaternion(body), d = Math.hypot(H.x + X + o.x - n.x, Z + o.z - n.z); top = Math.min(top, n.y + Math.sqrt(Math.max(0.04, leg * leg - d * d)) - o.y); }); return top;
  }
  pose(s: Stance, height: number) {
    const { body, hipYaw, roll, X, Z } = this.frame(s), H = this.h[0], hips = this.p[0].set(H.x + X, height, Z), { ph, go, hip: w } = s; this.q[0].copy(body);
    s.feet.forEach((f, i) => {
      const side = 'RL'[i] as Side, k = i ? -1 : 1, free = Math.max(0, i ? w : -w), n = this.foot(f), h = this.put('thighA' + side, body).clone(), u0 = this.rest('shin' + side).clone().sub(this.rest('thighA' + side)), f0 = this.rest('foot' + side).clone().sub(this.rest('shin' + side)), l1 = u0.length(), l2 = f0.length(); n.x += free * 0.06; n.z += k * free * 0.035;
      const d = n.clone().sub(h), len = clamp(d.length(), 0.3, (l1 + l2) * 0.9993); d.normalize(); const pole = V(1, 0, k * 0.08).applyQuaternion(euler(0, f.yaw * 0.6 + hipYaw * 0.4, 0)), bend = pole.addScaledVector(d, -pole.dot(d)).normalize(), co = (l1 * l1 + len * len - l2 * l2) / (2 * len), si = Math.sqrt(Math.max(0, l1 * l1 - co * co)), u = d.clone().multiplyScalar(co).addScaledVector(bend, si), l = d.clone().multiplyScalar(len).sub(u), nn = V().crossVectors(bend, d).negate(), n0 = V(0, 0, 1);
      const qt = turn(u0, n0, u, nn), qs = turn(f0, n0, l, nn), loose = body.clone().multiply(Q().setFromUnitVectors(u0.clone().normalize(), u.clone().normalize().applyQuaternion(body.clone().invert()))); this.put('thighA' + side, qt); this.put('thighB' + side, qt); this.put('shin' + side, qs); this.put('foot' + side, euler(0, f.yaw, 0).multiply(euler(0, 0, -f.pitch))); this.put('toe' + side, euler(0, f.yaw, 0).multiply(euler(0, 0, f.pitch > 0 ? (f.air && s.gait ? -f.pitch * Math.min(1, s.gait.feet[i].swing * 4) : 0) : -f.pitch * 0.9))); void loose;
    });
    const lean = -s.lean - s.ahead - s.bent, [hy, hp] = s.head, tw = Math.sign(hy) * Math.max(0, Math.abs(hy) - 0.5) * 0.5; this.put('spine', euler(-roll * 0.3 + 0.03 * w, tw * 0.4 + hipYaw * 0.4, lean * 0.6)); this.put('chest', euler(0.05 * w, tw - (s.gait ? 0.75 * s.gait.stride.turn : 0.1 * Math.cos(ph) * go), lean - 0.02)); this.put('neck', euler(0, tw + (hy - tw) * 0.45, hp * 0.4 - 0.03 + lean * 0.3)); this.put('head', euler(-0.02 * w, hy, hp)); for (const e of ['eyeL', 'eyeR']) this.put(e, euler(0, hy, hp * 1.2));
    this.arm('R', s.arms[0]); this.arm('L', s.arms[1]); return hips;
  }
  private arm(s: Side, a: Arm) {
    const k = s === 'R' ? 1 : -1, chest = this.q[this.i('chest')], flip = (v: V3) => V(v[0], v[1], v[2] * k).applyQuaternion(chest), A = this.rest('armA' + s), B = this.rest('foreA' + s), C = this.rest('hand' + s), u0 = B.clone().sub(A), f0 = C.clone().sub(B), l1 = u0.length(), l2 = f0.length();
    const raise = 0.42 * (a.up ?? 0) + clamp((a.at[1] - 0.1) * 0.5, 0, 0.3), fwd = clamp((a.at[0] - 0.55) * 0.35, 0, 0.16); this.put('clav' + s, chest.clone().multiply(euler(-k * raise, k * fwd, 0))); const sh = this.put('armA' + s, chest).clone(), d = flip(a.at).multiplyScalar(l1 + l2), len = clamp(d.length(), 0.12, (l1 + l2) * 0.995); d.normalize();
    const pole = flip(a.elbow), bend = pole.addScaledVector(d, -pole.dot(d)).normalize(), co = (l1 * l1 + len * len - l2 * l2) / (2 * len), si = Math.sqrt(Math.max(0, l1 * l1 - co * co)), u = d.clone().multiplyScalar(co).addScaledVector(bend, si), f = d.clone().multiplyScalar(len).sub(u), n = V().crossVectors(u, f).normalize(), n0 = V().crossVectors(u0, f0).normalize(); if (n0.lengthSq() < 0.5) n0.set(0, 0, 1);
    const upper = turn(u0, n0, u, n), lower = turn(f0, n0, f, n), loose = chest.clone().multiply(Q().setFromUnitVectors(u0.clone().normalize(), u.clone().normalize().applyQuaternion(chest.clone().invert()))); this.put('armA' + s, Q().slerpQuaternions(loose, upper, 0.4)); this.put('armB' + s, Q().slerpQuaternions(loose, upper, 0.8));
    const F0 = this.rest('fingA' + s).clone().sub(C).normalize(), N0 = V(...this.palm[s]), hand = turn(F0, N0, flip(a.point), flip(a.palm)), ax = f0.clone().normalize(), rel = lower.clone().invert().multiply(hand), dot = rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, tw = new THREE.Quaternion(ax.x * dot, ax.y * dot, ax.z * dot, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    this.put('foreA' + s, lower.clone().multiply(Q().slerp(tw, 0.2))); this.put('foreB' + s, lower.clone().multiply(Q().slerp(tw, 0.7))); this.put('hand' + s, hand);
    const hinge = V().crossVectors(F0, N0).normalize(), by = (x: number) => Q().setFromAxisAngle(hinge, x), g1 = hand.clone().multiply(by(0.12 + a.curl * 1.15)); this.put('fingA' + s, g1); this.put('fingB' + s, g1.clone().multiply(by(0.15 + a.curl * 1.35)));
    const T0 = this.rest('thumbB' + s).clone().sub(this.rest('thumbA' + s)).normalize(), across = V().crossVectors(T0, N0).normalize(), th = hand.clone().multiply(Q().setFromAxisAngle(across, a.curl * 0.75)); this.put('thumbA' + s, th); this.put('thumbB' + s, th.clone().multiply(Q().setFromAxisAngle(across, a.curl * 0.68)));
  }
  /** Middle of the grip, in the body's own frame. Call after `pose`. */
  fist(s: Side) { const q = this.q[this.i('hand' + s)]; return this.p[this.i('hand' + s)].clone().lerp(this.p[this.i('fingA' + s)], 0.86).addScaledVector(V(...this.palm[s]).applyQuaternion(q), 0.036); }
  /** The same place on the body at rest, with the way the fingers point and the palm faces. */
  grip(s: Side) { const w = this.rest('hand' + s), k = this.rest('fingA' + s), palm = V(...this.palm[s]); return { at: w.clone().lerp(k, 0.86).addScaledVector(palm, 0.036), along: k.clone().sub(w).normalize(), palm }; }
}
