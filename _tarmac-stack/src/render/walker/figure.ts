import * as THREE from 'three';
/** What the arms say. `lost` is a walker who has been left behind. */
export type Signal = 'idle' | 'clear' | 'slow' | 'stop' | 'lost';
import { cloth, geometry, giveBack, LOOKS, shape, type Cloth } from './figure-asset.ts';
import { ankle, Gait, ride } from './figure-gait.ts';
import { giveBackLamps, lamps, TUBE, type Lamps } from './figure-wand.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ma = new THREE.Matrix4(), mb = new THREE.Matrix4(),
  e1 = new THREE.Euler();
const euler = (x: number, y: number, z: number) => Q().setFromEuler(e1.set(x, y, z, 'YZX'));
/** Rotation taking the frame (a0 along, n0 across) onto (a, n). */
function turn(a0: THREE.Vector3, n0: THREE.Vector3, a: THREE.Vector3, n: THREE.Vector3) {
  const f = (m: THREE.Matrix4, p: THREE.Vector3, q: THREE.Vector3) => { const x = p.clone().normalize(), y = q.clone().addScaledVector(x, -q.dot(x)).normalize(); return m.makeBasis(x, y, V().crossVectors(x, y)); };
  return Q().setFromRotationMatrix(f(ma, a, n).multiply(f(mb, a0, n0).transpose()));
}

const BONE = new Map(shape.bones.map((b, i) => [b[0], i])), REST = shape.bones.map(b => V(...b[2])), PARENT = shape.bones.map(b => b[1]), INV = REST.map(h => new THREE.Matrix4().makeTranslation(-h.x, -h.y, -h.z)), at = (n: string) => BONE.get(n)!;
const vec = (a: number[]) => V(...(a as [number, number, number])), GRIP = vec(shape.wand.at), AXIS = vec(shape.wand.ax), FORE = vec(shape.wand.f), THUMB = vec(shape.wand.t), UPPER = vec(shape.wand.ad), S = vec(shape.wand.s), W = REST[at('handR')], E = REST[at('foreR')];
const L1 = E.distanceTo(S), L2 = W.distanceTo(E), FIST = GRIP.clone().sub(W),
  HINGE = V().crossVectors(UPPER, FORE).normalize(), HIP = REST[at('thighR')], KNEE = REST[at('shinR')], ANK = REST[at('footR')], T1 = KNEE.clone().sub(HIP), T2 = ANK.clone().sub(KNEE), LEG = 0.992 * (T1.length() + T2.length());

/**
 * One arm, told as for the right one: where the fist is from the shoulder (up: 0 hanging, a half turn overhead; fwd: 0 out to the side,
 * a quarter turn ahead; far: metres), and where the wand points, the same way, with a lean towards the driver.
 */
interface Arm { up: number; fwd: number; far: number; wand: number; lean: number }
const arm = (up: number, fwd: number, far: number, wand: number, lean: number): Arm => ({ up, fwd, far, wand, lean });
const blend = (a: Arm, b: Arm, t: number) => arm(mix(a.up, b.up, t), mix(a.fwd, b.fwd, t), mix(a.far, b.far, t), mix(a.wand, b.wand, t), mix(a.lean, b.lean, t));
const point = (x: number, y: number, z: number, wand: number, lean: number) => { const d = Math.hypot(x, y, z); return arm(Math.acos(-y / d), Math.atan2(x, z), d, wand, lean); };
const AMBER = new THREE.Color(1, 0.27, 0.025), RED = new THREE.Color(1, 0.075, 0.012);

/** One wing walker with two lit wands. Feet at y = 0, facing +X. Four draws: the figure, its shadow, the wands, their light on the ground. */
export class WalkerFigure {
  readonly root = new THREE.Group();
  /** 1 in daylight: the wands are bright plastic, with almost no glow on the ground. */ set day(v: number) { this.lamps.day.value = v; }
  private look: number; private cloth: Cloth; private lamps: Lamps; private mesh: THREE.SkinnedMesh; private bones: THREE.Bone[] = []; private q = REST.map(() => Q()); private p = REST.map(h => h.clone()); readonly gait: Gait; private size: number;
  private now: [Arm, Arm]; private from: [Arm, Arm]; private signal: Signal = 'idle'; private mixed = 9; private lean = V(); private power = 1; private dip = 0; private off: number; private gone = false;
  constructor(seed: number) {
    const k = this.look = ((Math.floor(seed) % LOOKS.length) + LOOKS.length) % LOOKS.length, L = LOOKS[k]; this.size = L.build[1]; this.off = seed * 2.7 + 0.4; this.gait = new Gait((seed * 0.37) % 1, LEG * L.build[1], { wide: 1.2, step: 1 + 0.04 * Math.sin(seed * 5.1), arms: 1 + 0.2 * Math.sin(seed * 3.3), sway: 1 + 0.25 * Math.sin(seed * 7.7), out: 0.12 + 0.04 * Math.sin(seed * 2.9) });
    this.cloth = cloth(k); this.lamps = lamps(); shape.bones.forEach((b, i) => { const o = new THREE.Bone(); o.name = b[0]; o.position.copy(REST[i]); if (b[1] >= 0) { o.position.sub(REST[b[1]]); this.bones[b[1]].add(o); } this.bones.push(o); });
    const m = this.mesh = new THREE.SkinnedMesh(geometry(k), this.cloth.mat); m.name = 'wing-walker'; m.add(this.bones[0]); m.bind(new THREE.Skeleton(this.bones, INV), new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.4);
    m.scale.set(L.build[0] * L.build[1], L.build[1], L.build[0] * L.build[1]); this.root.add(m, this.lamps.tube, this.lamps.pool);
    m.onBeforeRender = (_r, _s, cam) => this.lamps.ends.forEach((e, i) => this.cloth.ends[i].copy(e).applyMatrix4(this.root.matrixWorld).applyMatrix4(cam.matrixWorldInverse));
    this.now = [this.pose('idle', 0, 0, 0), this.pose('idle', 1, 0, 0)]; this.from = this.now; this.update(0, 0, { speed: 0, signal: 'idle', since: 9, wind: { x: 0, z: 0 }, ice: false }); this.gait.forget();
  }
  /** What an arm does for a signal, `t` seconds into it. 0 is the right arm. */
  private pose(s: Signal, i: number, t: number, time: number): Arm {
    const g = this.gait, k = i ? -1 : 1, beat = time + this.off;
    // Guide: right hand above the head, wand up; left wand down, swept in towards the body.
    if (s === 'clear') { if (!i) return arm(2.86 + 0.03 * Math.sin(beat * 1.3), 0.3, 0.585, 3.1, 0.2); const b = 0.5 - 0.5 * Math.cos(t * 3.4); return arm(0.62 - 0.12 * b, 0.55, 0.56, 0.3 - 0.75 * b, 0.12); }
    // Arms out to the sides, then up over the head until the wands cross, and stay there.
    if (s === 'stop') { const u = ease((t - 0.3) / 0.5), o = arm(1.57, 0.12, 0.61, 1.57, 0.05), c = arm(3.08, i ? 0.6 : 1.0, 0.58, Math.PI + 0.66, i ? 0.02 : 0.1); return blend(o, c, u); }
    // Arms held out and patted down, wands between waist and knee.
    if (s === 'slow') { const b = 0.5 - 0.5 * Math.cos(t * Math.PI * 2 * 1.15); return arm(1.18 - 0.5 * b, 0.42, 0.6, 1.5 - 0.62 * b, 0.12); }
    if (s === 'lost') { const w = -g.stride.arm / 0.46 * k, f = Math.max(0, -w), a = Math.max(0, w); return point(0.17 + 0.17 * f - 0.24 * a, -0.40 + 0.13 * f + 0.03 * a, 0.05 - 0.05 * f + 0.03 * a, 0.12, 0.75 + 0.7 * f - 0.5 * a); }
    const w = -g.stride.arm * k * 0.36, r = 0.012 * Math.sin(beat * 0.61 + i * 2); return point(0.09 - w + r, -0.555, 0.075 + r, i ? 0.1 : 0.16, 0.22 - w);
  }
  private put(n: string, q: THREE.Quaternion) { const i = at(n), p = PARENT[i]; this.q[i].copy(q); if (p >= 0) this.p[i].copy(REST[i]).sub(REST[p]).applyQuaternion(this.q[p]).add(this.p[p]); return this.p[i]; }
  /** `time` runs while the game is paused, but nobody walks then. */
  update(dt: number, time: number, s: { speed: number; signal: Signal; since: number; wind: { x: number; z: number }; ice: boolean }) {
    if (this.gone) return; dt = Math.min(dt, 0.1); const r = this.root, yaw = r.rotation.y, g = this.gait, t = time + this.off, lost = s.signal === 'lost'; g.update(dt, r.position.x, r.position.z, yaw, lost, s.ice);
    if (s.signal !== this.signal) { this.signal = s.signal; this.from = this.now; this.mixed = 0; } this.mixed += dt; const k = ease(this.mixed / 0.25); this.now = [0, 1].map(i => blend(this.from[i], this.pose(s.signal, i, s.since, time), k)) as [Arm, Arm];
    // Into the figure's own frame, unscaled.
    const c = Math.cos(yaw), sn = Math.sin(yaw), size = this.size, into = (x: number, z: number) => V((x * c - z * sn), 0, (x * sn + z * c)), wind = into(s.wind.x, s.wind.z), blow = wind.length(), vel = into(g.vx, g.vz), damp = 1 - Math.exp(-4 * dt);
    const want = wind.clone().multiplyScalar(-Math.min(0.26, blow * blow * 0.00042 + blow * 0.0022) / Math.max(blow, 0.1)).addScaledVector(vel, 0.018 + 0.075 * g.run * Math.min(1, g.v)); if (dt > 0) this.lean.lerp(want, damp);
    const lean = this.lean.clone(), shake = blow > 9 ? (blow - 9) * 0.0011 : 0; lean.x += shake * Math.sin(t * 7.3); lean.z += shake * Math.sin(t * 5.9 + 1);
    this.legs(lean, t, s.ice, dt); const breath = Math.sin(t * 1.7) * 0.008;
    const tilt = (f: number, y: number, x = 0, z = 0) => Q().setFromAxisAngle(V(lean.z, 0, -lean.x).normalize(), lean.length() * f).multiply(euler(x, y, z)), hip = g.hip, twist = -0.8 * g.stride.turn * (s.ice ? 0.4 : 1) * Math.cos(hip);
    // Hips lead, chest counters and stays on the driver.
    const rest = this.q[0]; this.put('spine', Q().slerpQuaternions(rest, tilt(1.0, -twist * 0.6), 0.55)); this.put('chest', tilt(1.15, hip * 0.12 - twist, 0, -0.02 - breath - 0.05 * g.run)); const idle = this.signal === 'idle' || this.signal === 'clear' ? 1 : 0.2;
    const ny = idle * (0.16 * Math.sin(t * 0.37) + 0.1 * Math.sin(t * 0.83 + 2)), np = 0.035 * Math.sin(t * 0.51) * idle + (this.signal === 'stop' ? 0.03 : 0); this.put('neck', tilt(0.8, ny * 0.4, 0, np * 0.4 - 0.02 - 0.05 * g.run));
    this.put('head', tilt(0.35, ny, 0.03 * Math.sin(t * 0.29) * idle, np));
    this.arm(0, this.now[0]); this.arm(1, this.now[1]); this.q.forEach((q, i) => { const p = PARENT[i], b = this.bones[i]; if (p < 0) { b.position.copy(this.p[i]); b.quaternion.copy(q); } else b.quaternion.copy(this.q[p]).invert().multiply(q); });
    this.light(dt, s, blow, wind, t, size);
  }
  /** Hips ride as high as the planted legs allow, and each leg bends to reach its boot. */
  private legs(lean: THREE.Vector3, t: number, ice: boolean, dt: number) {
    const g = this.gait, r = this.root, yaw = r.rotation.y, c = Math.cos(yaw), s = Math.sin(yaw), st = g.stride, still = 1 - g.go, sway = (st.sway + 0.016 * Math.sin(t * 0.43) * still) * (ice ? 1.3 : 1), L = LOOKS[this.look].build, w = L[0] * L[1];
    const feet = g.feet.map(f => { const x = f.x - r.position.x, z = f.z - r.position.z, a = f.yaw - yaw, q = euler(0, a, 0), n = ankle(f.pitch).applyQuaternion(q); n.x += (x * c - z * s) / w; n.z += (x * s + z * c) / w; n.y += f.lift; return { f, a, n }; });
    const hipYaw = g.hip + st.turn * (ice ? 0.4 : 1), roll = st.list + 0.02 * Math.sin(t * 0.43) * still, body = Q().setFromAxisAngle(V(lean.z, 0, -lean.x).normalize(), lean.length() * 0.6).multiply(euler(-roll, hipYaw, 0));
    this.q[0].copy(body);
    // Lean from the ankles: the hips go that way too.
    const x = lean.x * 0.55 + Math.sin(hipYaw) * sway, z = lean.z * 0.55 + Math.cos(hipYaw) * sway, set = (y: number) => this.p[0].set(REST[0].x + x, y, z), hip = (k: number) => V(HIP.x, HIP.y, HIP.z * k).sub(REST[0]).applyQuaternion(body).add(this.p[0]);
    set(REST[0].y); let top = REST[0].y - (ice ? 0.03 : -0.007); const legs = feet.map(({ f, n }) => { const h = hip(f.side), flat = Math.hypot(h.x - n.x, h.z - n.z), drop = this.p[0].y - h.y; return { flat, foot: n.y, drop }; }); if (g.go > 0.001) top += (ride(g, legs, LEG / 0.992) - top) * g.go; top = g.sink(top, legs, LEG, dt);
    this.dip += (top - this.dip) * (this.dip < 0.5 ? 1 : 1 - Math.exp(-(14 + 30 * g.go) * dt)); set(Math.min(this.dip, top + 0.012 + 0.03 * g.go));
    for (const { f, a, n } of feet) {
      const n1 = f.side > 0 ? 'R' : 'L', m = V(1, 1, f.side), h = this.put('thigh' + n1, body), u0 = T1.clone().multiply(m), f0 = T2.clone().multiply(m), l1 = u0.length(), l2 = f0.length(), d = n.clone().sub(h), len = clamp(d.length(), 0.3, (l1 + l2) * 0.998); d.normalize();
      const face = euler(0, a * 0.6 + hipYaw * 0.4, 0), pole = V(1, 0, f.side * 0.08).applyQuaternion(face),
        side = pole.addScaledVector(d, -pole.dot(d)).normalize(), co = (l1 * l1 + len * len - l2 * l2) / (2 * len), si = Math.sqrt(Math.max(0, l1 * l1 - co * co)), u = d.clone().multiplyScalar(co).addScaledVector(side, si), l = d.clone().multiplyScalar(len).sub(u), n0 = V(0, 0, 1), nn = V().crossVectors(side, d).negate();
      const qt = turn(u0, n0, u, nn), qs = turn(f0, n0, l, nn); this.put('thigh' + n1, qt); this.put('kn' + n1, Q().slerpQuaternions(qt, qs, 0.5)); this.put('shin' + n1, qs); const qf = euler(0, a, 0).multiply(euler(0, 0, -f.pitch)); this.put('foot' + n1, qf);
      this.put('toe' + n1, euler(0, a, 0).multiply(euler(0, 0, f.pitch > 0 ? (f.air ? -f.pitch * Math.min(1, f.swing * 4) : 0) : -f.pitch * 0.9)));
    }
  }
  /** Worked out in the chest's frame as a right arm, then mirrored for the left. */
  private arm(i: number, a: Arm) {
    const n = i ? 'L' : 'R', chest = this.q[at('chest')], flip = (q: THREE.Quaternion) => (i ? q.set(-q.x, -q.y, q.z, q.w) : q), out = (q: THREE.Quaternion) => chest.clone().multiply(flip(q)), way = (u: number, f: number) => V(Math.sin(u) * Math.sin(f), -Math.cos(u), Math.sin(u) * Math.cos(f));
    // The collarbone lifts with the arm.
    const lift = clamp((a.up - 0.75) * 0.3, 0, 0.56) , clav = euler(-lift, clamp(Math.sin(a.fwd) * Math.sin(a.up) * 0.12, -0.1, 0.12), 0), C = REST[at('clavR')], sh = S.clone().sub(C).applyQuaternion(clav).add(C), fist = way(a.up, a.fwd).multiplyScalar(a.far).add(sh);
    const wand = way(a.wand, 0); wand.x += a.lean; wand.normalize();
    const hand = turn(AXIS, THUMB, wand, V(1, 0, 0).addScaledVector(V(0, 1, 0), wand.x > 0.5 ? 0.9 * (wand.x - 0.5) : 0)), wrist = fist.sub(FIST.clone().applyQuaternion(hand)), d = wrist.sub(sh), len = clamp(d.length(), 0.2, (L1 + L2) * 0.997); d.normalize();
    const up = clamp(a.up / Math.PI, 0, 1), pole = up < 0.5 ? V(-0.85, -0.1, 0.5).lerp(V(-0.45, -1, 0), up * 2) : V(-0.45, -1, 0).lerp(V(0.1, 0, 1), up * 2 - 1),
      side = pole.addScaledVector(d, -pole.dot(d)).normalize(), co = (L1 * L1 + len * len - L2 * L2) / (2 * len), si = Math.sqrt(Math.max(0, L1 * L1 - co * co)), u = d.clone().multiplyScalar(co).addScaledVector(side, si), f = d.clone().multiplyScalar(len).sub(u), hinge = V().crossVectors(side, d);
    const upper = turn(UPPER, HINGE, u, hinge), fore = turn(FORE, HINGE, f, hinge), plain = Q().setFromUnitVectors(UPPER, u.clone().applyQuaternion(clav.clone().invert()).normalize()).premultiply(clav); upper.slerp(plain, 0.35);
    fore.slerp(Q().setFromUnitVectors(FORE.clone().applyQuaternion(upper), f.clone().normalize()).multiply(upper), 0.5);
    // The wrist's twist is shared along the forearm.
    const rel = fore.clone().invert().multiply(hand), v = FORE.clone().multiplyScalar(rel.x * FORE.x + rel.y * FORE.y + rel.z * FORE.z), tw = new THREE.Quaternion(v.x, v.y, v.z, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
    const f1 = fore.clone().multiply(Q().slerp(tw, 0.3)), f2 = fore.clone().multiply(Q().slerp(tw, 0.8)), half = Q().slerpQuaternions(upper, f1, 0.5), mid = Q().slerpQuaternions(clav, upper, 0.5);
    this.put('clav' + n, out(clav)); this.put('sh' + n, out(mid)); this.put('arm' + n, out(upper)); this.put('el' + n, out(half)); this.put('fore' + n, out(f1)); this.put('cuff' + n, out(f2)); this.put('hand' + n, out(hand));
    const h = at('hand' + n), m = V(1, 1, i ? -1 : 1), L = LOOKS[this.look].build, big = V(L[0] * L[1], L[1], L[0] * L[1]);
    [TUBE.from, TUBE.to].forEach((l, j) => this.lamps.ends[i * 2 + j].copy(GRIP).addScaledVector(AXIS, l).multiply(m).sub(REST[h]).applyQuaternion(this.q[h]).add(this.p[h]).multiply(big));
  }
  /** Wands: steady orange, a hard red flash for stop, and a dying glow for a walker who has been left behind. */
  private light(dt: number, s: { signal: Signal; since: number }, blow: number, wind: THREE.Vector3, t: number, size: number) {
    const stop = s.signal === 'stop', on = stop && this.lamps.day.value < 0.5 ? (Math.floor(s.since * 6) % 2 ? 0.1 : 1.45) : s.signal === 'lost' ? 0.2 : s.signal === 'idle' ? 0.75 : 1; this.power += (on - this.power) * (stop ? 1 : 1 - Math.exp(-14 * dt)); const l = this.lamps; l.power.value = this.power;
    l.tint.copy(stop ? RED : AMBER); this.cloth.glow.copy(l.tint).multiplyScalar(this.power);
    const f = clamp((blow - 5) / 14, 0, 1) * (0.7 + 0.3 * Math.sin(t * 2.1)); this.cloth.gust.set(wind.x, 0, wind.z).multiplyScalar(f * 0.05 / Math.max(blow, 0.1)); this.cloth.gust.y = f * 0.012 * Math.sin(t * 17) / size;
  }
  /** Shapes and materials go back on the shelf for the next job; only the bones' own buffer is freed. */
  dispose() { if (this.gone) return; this.gone = true; this.mesh.skeleton.dispose(); this.root.clear(); giveBack(this.look, this.cloth); giveBackLamps(this.lamps); }
}
