import * as THREE from 'three';
import { driverAsset, type DriverAsset } from './driver-asset.ts';
import { Cockpit, WHEEL } from './cockpit.ts';
import { Mind, type Scene } from './driver-mind.ts';
export { loadDriver } from './driver-asset.ts';
export type { Scene as DriverScene } from './driver-mind.ts';

/**
 * The driver: an invented person, seated at a tug's controls. Faces +X, origin on the seat cushion, metres.
 * Call `loadDriver()` once first. Each frame, fill in `scene` and call `update(dt)`.
 */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (t: number) => t * t * (3 - 2 * t), damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const X = V(1), Z = V(0, 0, 1), HIP = 0.07;
const ma = new THREE.Matrix4(), mb = new THREE.Matrix4(), t1 = V(), t2 = V(), t3 = V();
/** Rotation taking the frame (a0 along, n0 across) onto (a, n). */
function turn(a0: THREE.Vector3, n0: THREE.Vector3, a: THREE.Vector3, n: THREE.Vector3, out: THREE.Quaternion) {
  const f = (m: THREE.Matrix4, p: THREE.Vector3, q: THREE.Vector3) => { t1.copy(p).normalize(); t2.copy(q).addScaledVector(t1, -q.dot(t1)).normalize(); t3.crossVectors(t1, t2); return m.makeBasis(t1, t2, t3); };
  return out.setFromRotationMatrix(f(ma, a, n).multiply(f(mb, a0, n0).transpose()));
}
type Side = 'L' | 'R';
/** Joint bends in radians for fingers (knuckle, middle, tip) and thumb. */
interface Shape { finger: [number, number, number]; spread: number; thumb: [number, number, number]; tuck: number }
const OPEN: Shape = { finger: [0.12, 0.2, 0.12], spread: 0.1, thumb: [0, 0, 0], tuck: 0 }, GRIP: Shape = { finger: [0.72, 1.12, 0.62], spread: 0, thumb: [0.12, 0.34, 0.42], tuck: 0.6 };
const FIST: Shape = { finger: [1.3, 1.62, 0.95], spread: -0.02, thumb: [-0.38, -0.25, -0.35], tuck: -0.25 };
class Hand {
  /** Where this hand holds the rim, as an angle fixed to the wheel. 0 is the driver's right, a quarter turn is the top. */ hold: number; free = 0; from = 0; to = 0; away = 0; grip = 1; pos = V(); rot = Q();
  readonly F: THREE.Vector3; readonly N: THREE.Vector3; readonly crook: THREE.Vector3; readonly bend: THREE.Vector3; /** Which way the thumb points in a thumbs up, before the hand turns. */ readonly thumb: THREE.Vector3;
  constructor(readonly s: Side, readonly home: number, h: (n: string) => THREE.Vector3) {
    this.hold = home; const w = h('hand' + s), k = h('f31' + s); this.F = k.clone().sub(w).normalize(); const across = h('f21' + s).sub(h('f51' + s)); this.N = s === 'R' ? across.clone().cross(this.F) : this.F.clone().cross(across); this.N.normalize();
    this.crook = h('f21' + s).add(k).add(h('f41' + s)).divideScalar(3).addScaledVector(this.N, WHEEL.rim + 0.017).addScaledVector(this.F, 0.006).sub(w); this.bend = this.F.clone().cross(this.N).normalize();
    const base = h('f12' + s).sub(h('f11' + s)).normalize(), hinge = base.clone().cross(this.N).normalize(), q = Q().setFromAxisAngle(this.F, (s === 'R' ? 1 : -1) * FIST.tuck).multiply(Q().setFromAxisAngle(hinge, FIST.thumb[0] + FIST.thumb[1])); this.thumb = h('f13' + s).sub(h('f12' + s)).normalize().applyQuaternion(q);
  }
}
export type Mood = 'grin' | 'smile' | 'calm' | 'focus' | 'worry' | 'wince';
const MOODS: Record<Mood, Record<string, number>> = {
  grin: { smile: 1, part: 0.55, jaw: 0.1, squint: 0.3, browUp: 0.35 }, smile: { smile: 0.55, squint: 0.22, browUp: 0.12 }, calm: { smile: 0.3, squint: 0.08, browUp: 0.14 },
  focus: { press: 0.28, squint: 0.34, browDown: 0.36, smile: 0.12 }, worry: { press: 0.2, browUp: 0.75, browDown: 0.25, wide: 0.45, jaw: 0.06 }, wince: { smile: 0.42, part: 0.8, squint: 1, browDown: 0.8, jaw: 0.05 },
};

export class DriverMesh {
  readonly root = new THREE.Group(); readonly cockpit: Cockpit;
  /** What the driver can see and feel. Points are in the driver's own frame. */ readonly scene: Scene = { steer: 0, drive: 0, speed: 0, brake: 0 };
  readonly mind = new Mind();
  /** Overrides, for cards: a point to look at, and a mood. */ lookAt: THREE.Vector3 | null = null; mood: Mood | null = null;
  /** The driver's eyes, in the driver's own frame: the place for a point-of-view camera. */ readonly eye = V(0.1, 0.8, 0);
  private a: DriverAsset; private bones: THREE.Bone[] = []; private at = new Map<string, number>(); private rest: THREE.Vector3[] = []; private wp: THREE.Vector3[] = []; private wq: THREE.Quaternion[] = [];
  private faces: THREE.SkinnedMesh[] = []; private headParts: THREE.Object3D[] = []; private hands: Record<Side, Hand>; private face: Record<string, number> = {}; private legs: Record<Side, number> = { L: 0, R: 0 };
  private head = { yaw: 0, pitch: 0, vy: 0, vp: 0 }; private gaze = { yaw: 0, pitch: 0 }; private twist = 0; private blink = { next: 2, t: 9 }; private time = 0; private sway = { x: 0, z: 0, vx: 0, vz: 0, last: 0, yaw: 0 }; private thumb = 0; private thumbOn = false; private shift = 9; private wheel = 0; private rate = 0;
  constructor() {
    const a = (this.a = driverAsset()); this.cockpit = new Cockpit(); this.root.add(this.cockpit.root);
    a.rig.forEach((r, i) => { const b = new THREE.Bone(), h = V(...r.head); b.name = r.name; this.at.set(r.name, i); this.rest.push(h); this.wp.push(h.clone()); this.wq.push(Q()); this.bones.push(b); if (r.parent < 0) { b.position.copy(h); } else { b.position.copy(h).sub(this.rest[r.parent]); this.bones[r.parent].add(b); } });
    this.root.add(this.bones[0]); const inv = this.rest.map(h => new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z)), sk = new THREE.Skeleton(this.bones, inv), I = new THREE.Matrix4();
    const add = (geo: string, mat: string, shadow: boolean, head: boolean, order = 0) => { const m = new THREE.SkinnedMesh(a.geo[geo], a.mat[mat]); m.bind(sk, I); m.name = 'driver-' + geo; m.castShadow = shadow; m.receiveShadow = true; m.renderOrder = order; m.frustumCulled = false; this.root.add(m); if (a.geo[geo].morphAttributes.position) this.faces.push(m); if (head) this.headParts.push(m);
      // His shadow needs few triangles, except on the cards, where he fills the screen.
      if (shadow && a.geo[geo].userData.ranges) { m.onBeforeShadow = () => this.detail(a.geo[geo], !this.distant && !this.inside); m.onAfterShadow = () => this.detail(a.geo[geo], !this.distant); } return m; };
    add('face', 'skin', true, true); add('hands', 'skin', true, false); add('eyes', 'eyes', false, true); add('teeth', 'teeth', false, true); add('tongue', 'tongue', false, true); add('hair', 'hair', true, true); add('hair', 'wisps', false, true, 1); add('brows', 'brows', false, true, 1); add('lashes', 'lashes', false, true, 2);
    add('clothes', 'clothes', true, false); add('shoes', 'shoes', true, false); add('vest', 'vest', true, false);
    const set = defenders(a), hb = this.bones[this.i('head')]; set.position.copy(this.rest[this.i('head')]).negate(); hb.add(set); this.headParts.push(set);
    const h = (n: string) => this.rest[this.i(n)].clone();
    this.hands = { L: new Hand('L', Math.PI - 0.22, h), R: new Hand('R', 0.22, h) }; for (const k of a.morphs) this.face[k] = 0;
    this.trim(); for (let i = 0; i < 40; i++) this.update(0.05);
  }
  private i(n: string) { const i = this.at.get(n); if (i === undefined) throw new Error('No bone ' + n); return i; }
  /** Hide the head while the camera sits in it. */
  set pov(on: boolean) { if (on === this.inside) return; this.inside = on; this.trim(); }
  /** Seen from far enough off that teeth, lashes, loose hairs and the shadows of small parts cannot be made out: they are left undrawn. */
  set far(on: boolean) { if (on === this.distant) return; this.distant = on; this.trim(); }
  private inside = false; private distant = false;
  /** Draw a piece with all its triangles or with the light list. */
  private detail(g: THREE.BufferGeometry, full: boolean) { const r = g.userData.ranges as Record<'full' | 'light', [number, number]> | undefined; if (r) g.setDrawRange(...(full ? r.full : r.light)); }
  private trim() {
    for (const g of Object.values(this.a.geo)) this.detail(g, !this.distant);
    const fine = /teeth|tongue|brows|lashes/; for (const p of this.headParts) p.visible = !this.inside && !(this.distant && (fine.test(p.name) || p.renderOrder === 1));
    for (const p of this.root.children) if (/driver-(face|hands|hair|shoes|vest)/.test(p.name) && p.renderOrder === 0) p.castShadow = !this.distant || /hair/.test(p.name);
  }
  /** Where he is looking, radians from straight ahead, positive left. */ get gazeYaw() { return this.head.yaw + this.gaze.yaw * 0.5; }
  dispose() { this.faces[0].skeleton.dispose(); }
  /** Thumbs up with the left hand, the one nearest the cards' camera, until told to stop. */
  thumbsUp(on = true) { this.thumbOn = on; }
  /** Right hand to the gear lever and back. */
  shiftGear() { this.shift = 0; }

  /** Work out where a bone sits from its parent, then record its turn. */
  private put(n: string, q: THREE.Quaternion) { const i = this.i(n), p = this.a.rig[i].parent; if (p >= 0) this.wp[i].copy(this.rest[i]).sub(this.rest[p]).applyQuaternion(this.wq[p]).add(this.wp[p]); this.wq[i].copy(q); return this.wp[i]; }
  /** Two-bone reach from a placed joint to `goal`, with the middle joint pushed towards `pole`. */
  private reach(root: THREE.Vector3, upper: string, lower: string, end: string, goal: THREE.Vector3, pole: THREE.Vector3, hinge: THREE.Vector3 | null) {
    const A = this.rest[this.i(upper)], B = this.rest[this.i(lower)], C = this.rest[this.i(end)], u0 = B.clone().sub(A), f0 = C.clone().sub(B), a = u0.length(), b = f0.length(), d = goal.clone().sub(root), len = clamp(d.length(), Math.abs(a - b) + 0.02, (a + b) * 0.995); d.normalize();
    const c = (a * a + len * len - b * b) / (2 * len), s = Math.sqrt(Math.max(0, a * a - c * c)), side = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), mid = root.clone().addScaledVector(d, c).addScaledVector(side, s), stop = root.clone().addScaledVector(d, len);
    const u = mid.clone().sub(root), f = stop.clone().sub(mid), n = u.clone().cross(f).normalize(), n0 = hinge ?? u0.clone().cross(f0).normalize(); return { upper: turn(u0, n0, u, n, Q()), lower: turn(f0, n0, f, n, Q()), u0, f0, u };
  }

  update(dt: number) {
    dt = Math.min(dt, 0.1); this.time += dt; const s = this.scene, t = this.time, w = this.mind.update(dt, s, this.wp[this.i('head')]);
    // Steering wheel, geared down from the road wheels.
    const wheel = s.steer * WHEEL.ratio; this.rate += ((dt > 0 ? (wheel - this.wheel) / dt : 0) - this.rate) * damp(18, dt); this.wheel = wheel; this.cockpit.update(this.wheel, s);
    // The body lags behind the tug: back when it pulls away, outwards in a turn, with the engine's shake through the seat.
    if (dt > 0) { const acc = clamp((s.speed - this.sway.last) / dt, -3, 3); this.sway.last = s.speed; const o = this.sway, side = clamp(s.speed * s.speed * Math.tan(s.steer) / 1.8, -3, 3); o.vx += (-acc * 0.02 - o.x) * 90 * dt - o.vx * 11 * dt; o.x += o.vx * dt; o.vz += (side * 0.035 - o.z) * 90 * dt - o.vz * 11 * dt; o.z += o.vz * dt; }
    const roll = Math.min(1, Math.abs(s.speed) / 2), shake = 0.0006 + 0.0016 * roll, bx = Math.sin(t * 61) * shake * 0.4, by = Math.sin(t * 47) * shake + Math.sin(t * 9.1) * 0.003 * roll, breath = Math.sin(t * 1.55);
    this.look(dt, this.lookAt ?? w.point, w.quick);
    const yaw = this.twist, lean = 0.11 - this.sway.x * 1.6 + w.lean, side = this.sway.z, E = (y: number, z: number, x: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YZX'));
    this.put('hips', E(yaw * 0.12, lean + 0.05, side * 0.3)); this.wp[0].set(bx, HIP + by + this.rest[0].y, 0); this.put('spine', E(yaw * 0.45, lean * 0.55 - 0.02, side * 0.7)); this.put('chest', E(yaw, lean * 0.2 - 0.07 + breath * 0.006, side));
    const h = this.head; this.put('neck', E(yaw + (h.yaw - yaw) * 0.42, 0.0 + h.pitch * 0.35 - 0.06, side * 0.6 - (h.yaw - yaw) * 0.05)); this.put('head', E(h.yaw, h.pitch, side * 0.3 + w.tilt - this.gaze.yaw * 0.06 + Math.sin(t * 0.7) * 0.012));
    for (const e of ['eyeL', 'eyeR']) { const k = e === 'eyeL' ? -1 : 1; this.put(e, E(h.yaw + this.gaze.yaw + k * w.cross, h.pitch + this.gaze.pitch, 0)); }
    this.eye.copy(this.wp[this.i('eyeL')]).add(this.wp[this.i('eyeR')]).multiplyScalar(0.5);
    this.steerHands(dt); for (const k of ['L', 'R'] as const) { this.arm(k); this.leg(k, s, dt); }
    this.wq.forEach((q, i) => { const p = this.a.rig[i].parent, b = this.bones[i]; if (p < 0) { b.position.copy(this.wp[i]); b.quaternion.copy(q); } else b.quaternion.copy(this.wq[p]).invert().multiply(q); });
    this.express(dt, this.mood ?? w.mood);
  }

  /** Eyes jump first, the head follows, and the shoulders come round for anything far behind. */
  private look(dt: number, point: THREE.Vector3, quick: number) {
    const e = this.eye, dx = point.x - e.x, dy = point.y - e.y, dz = point.z - e.z, ty = Math.atan2(-dz, dx), tp = Math.atan2(dy, Math.hypot(dx, dz)), h = this.head; let yaw = ty; if (Math.abs(ty) > 2.6 && ty * h.yaw < 0) yaw = Math.sign(h.yaw) * 2.6;
    yaw = clamp(yaw, -2.05, 2.05); const tw = Math.sign(yaw) * Math.max(0, Math.abs(yaw) - 0.75) * 0.52; this.twist += (tw - this.twist) * damp(3.2, dt);
    const want = clamp(Math.sign(yaw) * Math.max(0, Math.abs(yaw) - 0.12) * 0.86, this.twist - 1.3, this.twist + 1.3), wp = clamp(tp * 0.62, -0.62, 0.45), k = 70 * quick, c = 2 * Math.sqrt(k) * 0.92, n = Math.max(1, Math.ceil(dt / 0.016)), q = dt / n;
    for (let i = 0; i < n; i++) { h.vy += ((want - h.yaw) * k - h.vy * c) * q; h.yaw += h.vy * q; h.vp += ((wp - h.pitch) * k - h.vp * c) * q; h.pitch += h.vp * q; }
    const gy = clamp(yaw - h.yaw, -0.62, 0.62), gp = clamp(tp - h.pitch, -0.42, 0.32), jump = Math.abs(gy - this.gaze.yaw) + Math.abs(gp - this.gaze.pitch); if (jump > 0.45 && this.blink.t > 0.6) this.blink.next = Math.min(this.blink.next, 0.02);
    this.gaze.yaw += (gy - this.gaze.yaw) * damp(38, dt); this.gaze.pitch += (gp - this.gaze.pitch) * damp(38, dt);
  }

  /** Each hand rides its patch of rim until the reach runs out, then lifts, swings back and takes a new hold. One hand always holds. */
  private steerHands(dt: number) {
    const L = this.hands.L, R = this.hands.R, dir = Math.sign(this.rate), fast = Math.abs(this.rate); this.thumb = clamp(this.thumb + (this.thumbOn ? dt : -dt) * 2.4, 0, 1); this.shift += dt;
    const lever = this.shift < 0.95 ? ease(clamp(Math.min(this.shift / 0.3, (0.95 - this.shift) / 0.3), 0, 1)) : 0;
    for (const h of [L, R]) {
      const o = h === L ? R : L, sgn = h === R ? 1 : -1, up = (h.hold + this.wheel - h.home) * sgn, busy = o.free > 0 || o.away > 0.02;
      if (h.free > 0) { h.free = Math.max(0, h.free - dt / clamp(0.36 - fast * 0.03, 0.2, 0.36)); const k = ease(1 - h.free); h.hold = h.from + (h.to - this.wheel - h.from) * k; }
      else {
        const end = up > 1.0 || up < -0.75, home = fast < 0.08 && Math.abs(up) > 0.42; if ((end || home) && !busy) { h.free = 1; h.from = h.hold; h.to = h.home + sgn * (end && fast > 0.4 ? -dir * sgn * 0.55 : 0); }
        // Out of reach with the other hand in the air: let the rim slide through.
        if (up > 1.25) h.hold = h.home + sgn * 1.25 - this.wheel; if (up < -1.0) h.hold = h.home - sgn - this.wheel;
      }
      h.away = h === R ? lever : ease(this.thumb); if (h.away > 0.98) h.hold = h.home - this.wheel;
      const lift = Math.sin(Math.PI * h.free), a = h.hold + this.wheel, W = this.cockpit, r = W.right.clone().multiplyScalar(Math.cos(a)).addScaledVector(W.up, Math.sin(a)), b = 0.62, d = r.clone().multiplyScalar(Math.cos(b)).addScaledVector(W.axis, Math.sin(b)), F = r.clone().multiplyScalar(Math.sin(b)).addScaledVector(W.axis, -Math.cos(b)), at = W.centre.clone().addScaledVector(r, WHEEL.radius).addScaledVector(d, lift * 0.055);
      // Wrists don't follow the rim all the way round.
      turn(h.F, h.N, F, d.clone().negate(), h.rot); h.pos.copy(at).sub(h.crook.clone().applyQuaternion(h.rot)); h.grip = 1 - lift;
      if (h.away > 0) { const q = Q(), p = V(); if (h === L) { turn(h.thumb, h.F, V(0.1, 1, 0.08), V(0.42, 0, 0.9), q); p.set(0.31, 0.47, -0.27); } else { turn(h.F, h.N, V(0.75, -0.62, -0.1), V(-0.55, -0.8, -0.1), q); p.copy(W.knob).sub(h.crook.clone().applyQuaternion(q)); } const k = h.away; h.pos.lerp(p, k); h.pos.x -= Math.sin(Math.PI * k) * 0.05; h.pos.y += Math.sin(Math.PI * k) * 0.03; h.rot.slerp(q, k); }
    }
  }
  private arm(s: Side) {
    const h = this.hands[s], k = s === 'R' ? 1 : -1, chest = this.wq[this.i('chest')], sh = V(), goal = h.pos;
    // The shoulder comes forward and up a little with the reach.
    this.wp[this.i('clav' + s)].copy(this.rest[this.i('clav' + s)]); const rough = goal.clone().sub(this.put('clav' + s, chest)).applyQuaternion(chest.clone().invert()), fwd = clamp((rough.x - 0.3) * 0.6, -0.1, 0.3), hi = clamp((rough.y + 0.2) * 0.4, -0.05, 0.25);
    this.put('clav' + s, chest.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-k * hi, k * fwd, 0)))); sh.copy(this.put('armA' + s, chest)); const pole = V(-0.35, -0.85, k * 0.52), r = this.reach(sh, 'armA' + s, 'foreA' + s, 'hand' + s, goal, pole, null);
    const swing = Q().setFromUnitVectors(r.u0.clone().normalize(), r.u.clone().applyQuaternion(chest.clone().invert()).normalize()).premultiply(chest); this.put('armA' + s, swing.slerp(r.upper, 0.5)); this.put('armB' + s, r.upper); this.put('foreA' + s, r.lower);
    // Share the wrist's twist along the forearm, the way the two bones cross.
    const f = r.f0.clone().normalize(), rel = r.lower.clone().invert().multiply(h.rot), v = f.clone().multiplyScalar(rel.x * f.x + rel.y * f.y + rel.z * f.z), tw = new THREE.Quaternion(v.x, v.y, v.z, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    this.put('foreA' + s, r.lower.clone().multiply(Q().slerp(tw, 0.25))); this.put('foreB' + s, r.lower.clone().multiply(Q().slerp(tw, 0.72))); this.put('hand' + s, h.rot);
    const i = this.i('hand' + s); this.wp[i].copy(this.wp[this.i('foreA' + s)]).add(r.f0.clone().applyQuaternion(r.lower)); this.fingers(h);
  }
  private fingers(h: Hand) {
    const fist = h.s === 'L' ? this.thumb : 0, m = (o: number, g: number, f: number) => { const a = o + (g - o) * h.grip; return a + (f - a) * fist; }, across = h.bend, q = Q(), k = h.s === 'R' ? 1 : -1;
    for (let f = 1; f <= 5; f++) {
      let turnBy = Q(); const base = this.i(`f${f}1${h.s}`), next = this.rest[this.i(`f${f}2${h.s}`)].clone().sub(this.rest[base]).normalize();
      if (f === 1) { const tuck = m(OPEN.tuck, GRIP.tuck, FIST.tuck); turnBy.setFromAxisAngle(h.F, k * tuck); const hinge = next.clone().cross(h.N).normalize(); for (let j = 0; j < 3; j++) { q.setFromAxisAngle(hinge, m(OPEN.thumb[j], GRIP.thumb[j], FIST.thumb[j])); turnBy = turnBy.clone().multiply(q); this.put(`f1${j + 1}${h.s}`, h.rot.clone().multiply(turnBy)); } continue; }
      const hinge = across.clone().addScaledVector(next, -across.dot(next)).normalize(), spread = (f - 3.4) * m(OPEN.spread, GRIP.spread, FIST.spread) * 0.8, more = 1 + (f - 3) * 0.035; turnBy.setFromAxisAngle(h.N, -k * spread * 0.4);
      for (let j = 0; j < 3; j++) { q.setFromAxisAngle(hinge, m(OPEN.finger[j], GRIP.finger[j], FIST.finger[j]) * more); turnBy = turnBy.clone().multiply(q); this.put(`f${f}${j + 1}${h.s}`, h.rot.clone().multiply(turnBy)); }
    }
  }
  /** Right foot works the pedals, left foot rests on the plate. */
  private leg(s: Side, c: Scene, dt: number) {
    const k = s === 'R' ? 1 : -1, press = s === 'R' ? Math.max(Math.abs(c.drive), c.brake) : 0; this.legs[s] += (press - this.legs[s]) * damp(9, dt); const p = this.legs[s], hips = this.wq[0], W = this.cockpit, pitch = s === 'R' ? 0.62 - p * 0.3 : 0.4, heel = V(s === 'R' ? 0.6 : 0.575, W.floor + 0.004, k * (s === 'R' ? 0.15 : 0.17)), rot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -k * 0.13, pitch, 'YZX'));
    // The ankle, from the heel resting on the floor.
    const goal = heel.clone().add(V(0.052, 0.088, 0).applyQuaternion(rot)), hip = this.put('thighA' + s, hips), r = this.reach(hip.clone(), 'thighA' + s, 'shin' + s, 'foot' + s, goal, V(0.35, 1, k * 0.34), Z.clone().negate());
    this.put('thighA' + s, r.upper); this.put('thighB' + s, r.upper); this.put('shin' + s, r.lower); this.put('foot' + s, rot);
  }

  private express(dt: number, mood: Mood) {
    const f = this.face, m = MOODS[mood], b = this.blink, t = this.time; b.next -= dt; b.t += dt; if (b.next <= 0) { b.t = 0; b.next = 1.6 + 4.2 * Math.abs(Math.sin(t * 12.9898)) + (Math.sin(t * 78.2) > 0.82 ? -1.5 : 0); }
    const shut = b.t < 0.07 ? b.t / 0.07 : b.t < 0.1 ? 1 : Math.max(0, 1 - (b.t - 0.1) / 0.13), down = clamp(-(this.gaze.pitch) * 0.85, 0, 0.4);
    for (const k of this.a.morphs) { if (k === 'blinkL' || k === 'blinkR') continue; const live = k === 'smile' ? 0.03 * Math.sin(t * 0.9) : k === 'browUp' ? 0.05 * Math.sin(t * 0.53 + 1) : 0; f[k] += (Math.max(0, (m[k] ?? 0) + live) - f[k]) * damp(k === 'smile' || k === 'part' ? 5 : 7, dt); }
    f.blinkL = f.blinkR = Math.max(down, ease(shut) * (1 - f.squint * 0.3)); for (const g of this.faces) this.a.morphs.forEach((k, i) => { g.morphTargetInfluences![i] = f[k]; });
  }
}

/** Ear defenders: padded cups over the ears on a sprung band across the crown. */
function defenders(a: DriverAsset) {
  const g = new THREE.Group(), std = (color: string, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness }), red = std('#c42a1c', 0.38), black = std('#15171a', 0.55), foam = std('#23262a', 0.85), steel = std('#b9bec2', 0.3, 0.8);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D) => { const q = new THREE.Mesh(geo, m); q.castShadow = q.receiveShadow = true; to.add(q); return q; };
  const ear = V(...(a.ears[0] as [number, number, number])), zc = Math.abs(ear.z), top = a.top[1] + 0.009, y = ear.y + 0.003, x = ear.x;
  const cup = [[0, 0.036], [0.012, 0.0358], [0.022, 0.034], [0.029, 0.029], [0.0325, 0.02], [0.0335, 0.01], [0.033, 0.006]].map(p => new THREE.Vector2(p[0], p[1]));
  for (const k of [-1, 1]) {
    const c = new THREE.Group(); c.position.set(x, y, k * (zc + 0.001)); c.rotation.set(k * Math.PI / 2, 0, 0); c.scale.set(0.96, 1, 1.2); g.add(c); add(new THREE.LatheGeometry(cup.slice().reverse(), 40), red, c); const pad = add(new THREE.TorusGeometry(0.0255, 0.0095, 14, 40), foam, c); pad.rotation.x = Math.PI / 2; pad.position.y = 0.0; add(new THREE.CylinderGeometry(0.0335, 0.0335, 0.004, 40), black, c).position.y = 0.007;
    const yoke = add(new THREE.TorusGeometry(0.036, 0.0018, 8, 24, Math.PI), steel, g); yoke.rotation.set(0, Math.PI / 2, 0); yoke.position.set(x, y + 0.003, k * (zc + 0.021)); yoke.rotation.y = 0; yoke.scale.set(0.95, 1.14, 1);
  }
  // The band follows an arch from cup to cup.
  const pts: THREE.Vector3[] = []; for (let i = 0; i <= 28; i++) { const t = Math.PI * i / 28, c = Math.cos(t), sn = Math.sin(t); pts.push(V(x - 0.004 * sn, y + 0.042 + (top - y - 0.042) * Math.pow(sn, 0.9), (zc + 0.021) * Math.sign(c) * Math.pow(Math.abs(c), 0.82))); }
  const curve = new THREE.CatmullRomCurve3(pts), shape = new THREE.Shape(), w = 0.0125, th = 0.0035; shape.moveTo(-w, -th); shape.quadraticCurveTo(-w - 0.003, 0, -w, th); shape.lineTo(w, th); shape.quadraticCurveTo(w + 0.003, 0, w, -th); shape.closePath();
  const n = 48, pos: number[] = [], idx: number[] = [], ring = shape.getPoints(4), m = ring.length; for (let i = 0; i <= n; i++) { const p = curve.getPoint(i / n), t = curve.getTangent(i / n), out = V().crossVectors(X, t).normalize(); for (const r of ring) pos.push(p.x + r.x, p.y + out.y * r.y, p.z + out.z * r.y); if (i < n) for (let j = 0; j < m; j++) { const A = i * m + j, B = i * m + (j + 1) % m; idx.push(A, B, A + m, B, B + m, A + m); } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); black.side = THREE.DoubleSide; add(geo, black, g); return g;
}
