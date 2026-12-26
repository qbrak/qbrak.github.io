import { solveTyre, under } from './body.ts';
import { add, clamp, cross, dot, heading, rad, scale, sub, v3, wrap, yawOf, type V3 } from './math.ts';
import type { Surface } from './specs.ts';
import type { Aircraft, Tug } from './vehicles.ts';

/**
 * Towbar and loose hook.
 *
 * Plane end: two pins sit in the holes either side of the nose gear. The bar hinges up and down there, but
 * swinging it sideways turns the nose wheel, so bar angle is nose gear angle. The bar has its own mass and yaw
 * motion. Tug end: the bar's ring hangs on the tug's ring with real clearance and pivots freely. Inside that
 * clearance no force passes; outside it the rings bear on each other and the bar pulls or pushes. Taking up the slack
 * therefore gives a genuine shock load whose size depends on closing speed and on both vehicles' masses.
 *
 * A taildragger uses a triangle bar pinned to both main legs. It cannot swing relative to the aircraft, so the
 * hook is the only joint, and the unlocked tailwheel casters along behind.
 *
 * The hook is one implicit spring-damper contact solved against the exact effective mass of tug, bar and
 * aircraft, so a 94 kg bar between a 15 t tug and a 168 t aircraft stays stable.
 */
/** Why a pin broke: aircraft brakes on, slack taken up too fast, tug braked with the aircraft still rolling, tug swung round at speed, forced past an angle limit, or plain overload. */
export type PinCause = 'aircraft-brakes' | 'snatch' | 'tug-braked' | 'swing' | 'angle' | 'overload';
export type HitchEvent = { type: 'pin-axial' | 'pin-turn'; value: number; cause: PinCause; /** Closing speed of the last clunk, m/s. */ closing: number } | { type: 'oversteer' | 'jackknife' | 'bar-bump'; value: number } | { type: 'clunk'; /** Speed at which the rings met, m/s. */ value: number; /** The bar was pulled, not pushed. */ pull: boolean };
const TRAIL = 0.07, NOSE_SCRUB = 0.14;
/** The tug's front ring slides between the two rings on the bar. This far past centre it runs into the bar itself. */
export const THROAT = 0.05;
/** Thickness of the rim of the tug's ring and of the bar's two, m. */
export const RIM = 0.03, EYE_RIM = 0.024;
/** The tug's ring sits this far out from its end, and the plate it is bolted to this far, m. */ export const REACH = 0.12; const PLATE = 0.012;
/** Radius of a bar of no length, and the little bit of air that always stays between two parts, m. */ const TUBE = 0.025, SKIN = 0.004; /** Friction between tug and bar. */ const GRIP = 0.5;
type Flat = [number, number]; interface Solid { key: string; s0: number; q0: number; s1: number; q1: number; r: number; /** The tug's ring can meet it too. The bar's rings and straps pass over and under that. */ ring: boolean }
const nearest = (p: Flat, a: Flat, b: Flat): Flat => { const x = b[0] - a[0], z = b[1] - a[1], k = clamp(((p[0] - a[0]) * x + (p[1] - a[1]) * z) / (x * x + z * z || 1), 0, 1); return [a[0] + x * k, a[1] + z * k]; };
/** From the box of half size `X` by `Z` around the origin to the line from `a` to `b`: how far, which way, and where on the box. Below zero is how deep. */
function boxGap(X: number, Z: number, a: Flat, b: Flat) {
  let best = { gap: Infinity, n: [1, 0] as Flat, at: [0, 0] as Flat }; const h = [X, Z], put = (on: Flat, p: Flat) => { const x = p[0] - on[0], z = p[1] - on[1], d = Math.hypot(x, z); if (d > 1e-9 && d < best.gap) best = { gap: d, n: [x / d, z / d], at: on }; };
  // Apart if some side, or a line along the bar, runs between them.
  const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1, axes: Flat[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [z / l, -x / l], [-z / l, x / l]]; let least = { gap: -Infinity, n: axes[0], at: [0, 0] as Flat };
  for (const n of axes) { const A = a[0] * n[0] + a[1] * n[1], B = b[0] * n[0] + b[1] * n[1], gap = Math.min(A, B) - X * Math.abs(n[0]) - Z * Math.abs(n[1]); if (gap > least.gap) { const p = A < B ? a : b, side = n[0] && n[1]; least = { gap, n, at: side ? [Math.sign(n[0]) * X, Math.sign(n[1]) * Z] : [clamp(p[0], -X, X), clamp(p[1], -Z, Z)] }; } }
  if (least.gap <= 0) return least;
  for (const p of [a, b]) put([clamp(p[0], -X, X), clamp(p[1], -Z, Z)], p); for (const i of [-1, 1]) for (const k of [-1, 1]) { const c: Flat = [i * h[0], k * h[1]]; put(c, nearest(c, a, b)); } return best;
}
/** How crooked the tug may stand to the bar before its ring binds between the bar's two (estimate). */
export const SQUARE = rad(35);

export class Towbar {
  /** Yaw rate of the bar over the ground. */ rate = 0;
  hooked = false; end: 1 | -1 = 1;
  private extra = 0;
  get extraPlay() { return this.extra; }
  set extraPlay(m: number) { if (this.hooked && !this.aligning && m < this.extra) this.reach = Math.max(this.reach, this.play); this.extra = m; }
  /** Signed axial force: positive is tension, negative is compression. */ axial = 0;
  peak = 0; force = 0; turnMoment = 0;
  /** Pin position inside the eye, in the bar's own frame (x along the bar, y sideways), in metres. */ pin = { x: 0, y: 0 };
  aligning = false; /** Seconds spent drawing in. */ private drawn = 0; private reach = 0; private taut = false; private over = false; private jack = false;
  private sinceClunk = 9; private closing = 0;
  readonly events: HitchEvent[] = [];
  constructor(readonly aircraft: Aircraft, readonly tug: Tug) {}

  get spec() { return this.aircraft.spec.towbar; }
  /** Ring holes as they are now: wear (`extraPlay`) opens both by the same amount. */
  get bores() { return { bar: this.spec.eyeBore + this.extraPlay, tug: this.tug.spec.ringBore + this.extraPlay }; }
  /** Free movement of the joint: the pin's clearance in the bar's rings plus its clearance in the tug's ring. */
  get play() { const { bar, tug } = this.bores, p = this.tug.spec.pintle; return (bar - p) / 2 + (tug - p) / 2; }
  /**
   * Diameter of the largest pin that would pass all three rings with their centres `off` apart: the width of the lens
   * the holes leave open. The real pin fits exactly while `off` is within `play`, so no pin ever goes in under load.
   */
  opening(off: number) { const { bar, tug } = this.bores; return Math.max(0, Math.min(bar, tug, (bar + tug) / 2 - off)); }
  get yaw() { return this.aircraft.body.yaw + this.aircraft.steer; }
  get head() { return this.aircraft.towPoint; }
  get eye(): V3 { const e = add(this.head, scale(heading(this.yaw), this.spec.length)); e.y = this.tug.spec.hitchHeight; return e; }
  /** Angle between the bar and the tug's hitch direction. */
  get tugAngle() { return wrap(this.yaw - this.tug.body.yaw - (this.end === 1 ? Math.PI : 0)); }

  /** The angle the tow limit applies to, and the limit itself, in radians. */
  get limit() { return { angle: !this.aircraft.triangle ? this.aircraft.steer : this.hooked ? this.tugAngle : 0, max: rad(this.aircraft.spec.maxTowAngle) }; }

  /** How far the pintle is from where the crew could swing the eye onto it. */
  /** Bar not laid out: this aircraft cannot be hooked. */ stowed = false;
  check(end: 1 | -1) {
    const d = sub(this.tug.hitch(end), this.head); d.y = 0;
    const tri = this.aircraft.triangle, miss = Math.hypot(d.x - Math.cos(this.yaw) * this.spec.length, d.z + Math.sin(this.yaw) * this.spec.length);
    const gap = tri ? miss : Math.hypot(d.x, d.z) - this.spec.length, yaw = yawOf(d), angle = wrap(yaw - this.aircraft.body.yaw);
    const facing = Math.abs(wrap(yaw - this.tug.body.yaw - (end === 1 ? Math.PI : 0)));
    const rel = Math.hypot(this.tug.body.vel.x - this.aircraft.body.vel.x, this.tug.body.vel.z - this.aircraft.body.vel.z);
    // A bar left standing near the limit, as after a broken pin, can be hooked up where it is: nobody has to swing it.
    const reach = Math.max(rad(this.aircraft.spec.maxTowAngle) * 0.95, Math.abs(this.aircraft.steer) + rad(0.5));
    /* Nearer than this the ring would stand in the red tube once the bar is swung over: back up first. */ const least = -Math.max(0.04, this.play);
    return { gap, angle: tri ? 0 : angle, ok: gap < 0.35 && gap > least - 1e-3 && Math.abs(angle) < reach && facing < rad(75) && rel < 0.5 };
  }
  /**
   * Where the tug's ring sits relative to the bar's rings, as the driver sees it: `ahead` is how far there is still to
   * drive (negative when past), `left` how far to the driver's left the bar's rings are. In metres.
   */
  ring(end: 1 | -1) {
    const d = sub(this.eye, this.tug.hitch(end)), f = scale(heading(this.tug.body.yaw), end), ahead = d.x * f.x + d.z * f.z, left = d.x * f.z - d.z * f.x, off = Math.hypot(ahead, left);
    const c = this.check(end), rel = Math.hypot(this.tug.body.vel.x - this.aircraft.body.vel.x, this.tug.body.vel.z - this.aircraft.body.vel.z);
    const crooked = wrap(this.yaw - this.tug.body.yaw - (end === 1 ? Math.PI : 0));
    const opening = this.opening(off), fits = opening >= this.tug.spec.pintle, square = Math.abs(crooked) <= SQUARE, still = rel < 0.03;
    return { end, ahead, left, off, crooked, /** Gap left by the holes, m. */ opening, fits, square, still, seated: c.ok && fits && square && still };
  }
  get closestRing() { const a = this.ring(1), b = this.ring(-1); return a.off <= b.off ? a : b; }
  /** The unhooked tug is up against the end of this bar, or as good as. */
  get touching() { const r = this.closestRing; return r.ahead < -THROAT + 0.005 && r.ahead > -THROAT - 0.5 && Math.abs(r.left) < this.tug.spec.width / 2; }
  /** What the loose tug can run into, seen from above: capsules in the bar's own frame, `s` along it from the nose gear and `q` sideways. The drawn bar has these same sizes. */
  private get solids(): Solid[] {
    const L = this.spec.length, { tube, tubeEnd: end, eyeRadius: head } = this, one = (key: string, s0: number, q0: number, s1: number, q1: number, r: number, ring = false): Solid => ({ key, s0, q0, s1, q1, r: r + SKIN + (/^leg|^wheel/.test(key) ? this.spare : 0), ring }), out = [one('head', end, 0, L, 0, head)];
    if (this.aircraft.triangle) { const z = this.aircraft.spec.track / 2 - 0.25; for (const k of [-1, 1]) out.push(one(`leg${k}`, 0, k * z, end - tube, 0, tube, true), one(`wheel${k}`, L * 0.42 - 0.12, k * z * 0.58, L * 0.42 + 0.12, k * z * 0.58, 0.045)); }
    else { out.push(one('tube', 0, 0, end - tube, 0, tube, true)); if (L > 3) for (const k of [-1, 1]) out.push(one(`wheel${k}`, L * 0.45 - 0.11, k * 0.26, L * 0.45 + 0.11, k * 0.26, 0.045)); } return out;
  }
  /** Extra room at the legs while the pin is in, because the rings give a bit under load. It goes away slowly once they let go, as the drawn bar does. */ private spare = 0;
  /** Radius of the red tube. */ get tube() { return TUBE + this.spec.length * 0.008; }
  /** Where the red tube ends: there the tug's ring meets it, `THROAT` past the middle of the bar's rings. From here on two flat straps carry the rings, over and under the tug's ring. */
  get tubeEnd() { return this.spec.length - THROAT - this.tug.spec.ringBore / 2 - RIM; }
  /** Outside radius of the bar's own rings. */ get eyeRadius() { return this.spec.eyeBore / 2 + EYE_RIM; }
  /** Everything of the bar within `room` of the tug. `n` points from the tug to the bar, `at` is where they meet, `gap` is what is left between them. */
  private *close(room: number): Generator<{ key: string; n: V3; at: V3; gap: number }> {
    const T = this.tug.body, sp = this.tug.spec, /* The tug leans a little on its springs, and at the height of the hitch that counts. */ O = T.world(v3(0, sp.hitchHeight, 0)), P = this.head, u = heading(this.yaw), t = v3(u.z, 0, -u.x), f = heading(T.yaw), g = v3(-f.z, 0, f.x), px = P.x - O.x, pz = P.z - O.z, X = sp.length / 2 + PLATE, Z = sp.width / 2, L = this.spec.length;
    { const k = clamp(-(px * u.x + pz * u.z), 0, L), wide = this.aircraft.triangle ? this.aircraft.spec.track / 2 : 0.4; if (Math.hypot(px + u.x * k, pz + u.z * k) > X + Z + 0.2 + wide + room) return; }
    // In the tug's own frame: x ahead, z to the right.
    const local = (s: number, q: number): Flat => { const x = px + u.x * s + t.x * q, z = pz + u.z * s + t.z * q; return [x * f.x + z * f.z, x * g.x + z * g.z]; }, world = (p: Flat) => v3(O.x + f.x * p[0] + g.x * p[1], this.tug.spec.hitchHeight, O.z + f.z * p[0] + g.z * p[1]), dir = (x: number, z: number) => v3(f.x * x + g.x * z, 0, f.z * x + g.z * z);
    // With the pin in, the rings take the load. Only the legs of a triangle bar can still swing into the tug, and they stop a little sooner, because the rings give a bit under load.
    for (const c of this.solids) { if (this.hooked && !/^leg|^wheel/.test(c.key)) continue; const a = local(c.s0, c.q0), b = local(c.s1, c.q1);
      if (c.ring && !this.hooked) for (const e of [1, -1]) { const m: Flat = [e * (sp.length / 2 + REACH), 0], p = nearest(m, a, b), x = p[0] - m[0], z = p[1] - m[1], d = Math.hypot(x, z), R = sp.ringBore / 2 + RIM, gap = d - R - c.r; if (gap < room && d > 1e-6) yield { key: `${c.key} ring${e}`, n: dir(x / d, z / d), at: world([m[0] + x / d * R, m[1] + z / d * R]), gap }; }
      const h = boxGap(X, Z, a, b); if (h.gap - c.r < room) yield { key: c.key, n: dir(...h.n), at: world(h.at), gap: h.gap - c.r }; }
  }
  /** The loose tug is up against the bar, or as good as. */ get beside() { if (this.stowed) return false; for (const q of this.close(0.05)) return !!q; return false; }
  /** For each contact, how deep it already was when it began: a tug that is put down in the bar is not thrown out of it. */ private sunk = new Map<string, number>(); private bumping = false; private apart = 9;
  /**
   * The loose tug against the bar. Steel does not give: each contact takes away just the speed that would close the gap within this step, so the shapes never
   * pass into each other, however hard the hit. The bar swings out of the way until the nose wheel is at its stop, and from there it pushes the aircraft.
   */
  private solveContact(dt: number, I: number) {
    this.apart += dt; this.spare = this.hooked ? 0.045 : Math.max(0, this.spare - dt * 0.05); if (this.stowed) return; const T = this.tug.body, A = this.aircraft.body, u = heading(this.yaw), t = v3(u.z, 0, -u.x), P = this.head, tri = this.aircraft.triangle, now = new Map<string, number>(), list = [...this.close(0.05)];
    if (!list.length) { this.bumping = false; this.sunk = now; return; }
    const limit = rad(this.aircraft.spec.maxTowAngle + 0.2), steer = this.aircraft.steer, over = !tri && Math.abs(steer) >= limit - rad(0.01) ? Math.sign(steer) : 0, all = list.map(({ key, n, at, gap }) => {
      const was = this.sunk.get(key), deep = gap >= 0 ? 0 : was === undefined ? (gap < -0.03 ? -gap : 0) : Math.min(was, -gap); now.set(key, deep);
      const s = (at.x - P.x) * u.x + (at.z - P.z) * u.z, b = dot(n, t), rigid = tri || over * b * s > 0, push = add(scale(u, dot(n, u)), scale(t, b * (1 - clamp(s / this.spec.length, 0, 1)))), hard = Math.hypot(push.x, push.z), g = gap + deep, solid = T.invMassAt(at, n) + A.invMassAt(at, n);
      return { n, at, s, b, rigid, push, sum: 0, /** Speed at which they may still close. A slip into each other is undone gently. */ may: g > 0 ? g / dt : Math.max(-0.1, g * 0.1 / dt), solid, w: rigid ? solid : T.invMassAt(at, n) + (hard > 1e-6 ? A.invMassAt(P, scale(push, 1 / hard)) * hard * hard : 0) + (b * s) ** 2 / I };
    }); this.sunk = now;
    const speed = (q: typeof all[0], n: V3) => dot(sub(T.velAt(q.at), q.rigid ? A.velAt(q.at) : add(A.velAt(P), scale(t, this.rate * q.s))), n), hit = Math.max(0, ...all.map(q => speed(q, q.n)));
    const settle = () => { for (let k = 0; k < 6; k++) for (const q of all) {
      const j = Math.max(-q.sum, (speed(q, q.n) - q.may) / q.w); if (!j) continue; q.sum += j; T.impulse(scale(q.n, -j), q.at);
      if (q.rigid) A.impulse(scale(q.n, j), q.at); else { A.impulse(scale(q.push, j), P); this.rate += (q.b * q.s * j) / I; }
    } }; settle();
    // The nose wheel comes to its stop within this step: the bar goes no further, and what still pushes on it now pushes the aircraft.
    if (!tri) { const next = steer + (this.rate - A.ang.y) * dt, most = Math.max(limit, Math.abs(steer)); if (Math.abs(next) > most && all.some(q => q.sum > 0)) { const to = A.ang.y + (Math.sign(next) * most - steer) / dt; A.yawImpulse(I * (this.rate - to)); this.rate = to; for (const q of all) if (!q.rigid && q.b * q.s * next > 0) { q.rigid = true; q.w = q.solid; } settle(); } }
    if (!all.some(q => q.sum > 0)) return;
    if (this.hooked && !this.jack) { this.jack = true; this.events.push({ type: 'jackknife', value: Math.abs(this.tugAngle) }); }
    if (!this.hooked && !this.bumping && this.apart > 0.4) this.events.push({ type: 'bar-bump', value: hit }); this.bumping = true; this.apart = 0;
    // Steel against steel holds: a bar that is hit straight on does not slide out sideways from in front of the ring.
    if (!tri) for (const q of all) if (q.sum > 0 && !q.rigid) { const g = v3(-q.n.z, 0, q.n.x), c = dot(g, t), hold = clamp(speed(q, g) / (T.invMassAt(q.at, g) + (c * q.s) ** 2 / I), -GRIP * q.sum, GRIP * q.sum); T.impulse(scale(g, -hold), q.at); this.rate += (c * q.s * hold) / I; }
    settle();
  }
  /** `again` puts a saved rig back together: it was hooked, so the angles are not asked about. */
  hook(again = false): boolean {
    for (const end of [1, -1] as const) {
      const c = this.check(end); if (!c.ok && !(again && Math.abs(c.gap) < 0.35 && end === this.closestRing.end)) continue;
      const off = this.ring(end).off; this.end = end; this.rate = 0; this.hooked = true;
      // Close enough for the pin: it drops in where things stand and nothing is pulled about. The offset is just extra slack at first.
      this.aligning = off > 0.06; this.drawn = 0; if (this.aligning) this.aircraft.steer = c.angle;
      this.reach = this.aligning ? Math.abs(c.gap) : off; this.peak = 0; this.jack = false; this.over = again && Math.abs(this.limit.angle) > this.limit.max; return true;
    }
    return false;
  }
  unhook() { this.hooked = false; this.aligning = false; this.axial = this.force = this.turnMoment = 0; this.taut = false; }

  solve(over: Surface, dt: number) {
    const a = this.aircraft, A = a.body, surface = under(over, A, a.nose), L = this.spec.length, I = this.spec.mass * L * L / 3 + 20;
    // Nose tyres steer with the bar. Their contact patch trails the steering axis slightly.
    if (a.triangle) { this.solveTriangle(surface, dt); return; }
    const back = scale(heading(this.yaw), -TRAIL), nose = a.nose;
    nose.steer = a.steer; solveTyre(A, nose, surface.mu, surface.rolling, dt, back, surface.slide);
    const s = v3(-heading(this.yaw).z, 0, heading(this.yaw).x);
    this.rate += cross(back, scale(s, nose.lateral * dt)).y / I;

    this.axial = 0; this.force = 0; this.turnMoment = 0;
    this.sinceClunk += dt;
    if (this.hooked) this.solveHook(dt, I, surface.rolling);

    const roll = Math.max(0.02, Math.abs(dot(A.velAt(this.head), heading(this.yaw))));
    const scrub = surface.mu * nose.load * NOSE_SCRUB * Math.min(1, Math.abs(this.rate) * NOSE_SCRUB * 9 / roll);
    this.rate -= clamp(this.rate, -scrub * dt / I, scrub * dt / I);
    if (!this.hooked) this.rate *= Math.exp(-3 * dt);
    this.solveStops(dt, I);
    // Last, so that nothing after it can press the parts into each other.
    if (!this.hooked) this.solveContact(dt, I);
    a.steer = wrap(a.steer + (this.rate - A.ang.y) * dt);
  }

  private solveTriangle(surface: Surface, dt: number) {
    const a = this.aircraft, A = a.body, tail = a.nose, v = A.velAt(A.world(tail.at)), speed = Math.hypot(v.x, v.z);
    // The tailwheel swivels to trail whichever way the tail is moving.
    if (speed > 0.01) this.caster += clamp(wrap(yawOf(v) - A.yaw - this.caster), -1, 1) * Math.min(1, speed * dt / 0.15);
    tail.steer = this.caster; solveTyre(A, tail, surface.mu, surface.rolling, dt, undefined, surface.slide);
    a.steer = 0; this.rate = A.ang.y; this.axial = this.force = this.turnMoment = 0;
    this.sinceClunk += dt;
    if (this.hooked) { this.solveHook(dt, Infinity, surface.rolling); if (this.hooked) this.solveStops(dt, A.inertia.y); } this.solveContact(dt, Infinity);
    this.rate = A.ang.y;
  }
  /** Tailwheel angle, for taildraggers. */ caster = 0;

  private solveHook(dt: number, I: number, rolling: number) {
    const A = this.aircraft.body, T = this.tug.body, L = this.spec.length;
    const u = heading(this.yaw), t = v3(u.z, 0, -u.x), P = this.head, Q = this.tug.hitch(this.end);
    const E = add(P, scale(u, L)), d = v3(Q.x - E.x, 0, Q.z - E.z), dist = Math.hypot(d.x, d.z);
    this.pin.x = dot(d, u); this.pin.y = dot(d, t);
    if (this.aligning) { this.reach = Math.max(0, this.reach - 0.2 * dt); this.drawn += dt; if (dist <= this.play * 1.05) this.aligning = false;
      // On a tug too heavy for the pull it may never get there, and the lever is dead until it does. So the pin settles for what it has, and the rest is slack to take up.
      else if (this.drawn > 3.5 && dist < 0.4) { this.aligning = false; this.reach = dist; } }
    else if (this.reach > 0) { this.reach = Math.min(this.reach, Math.max(dist, this.play)); if (Math.abs(this.tug.forwardSpeed) > 0.05) this.reach -= 0.01 * dt; if (this.reach <= this.play) this.reach = 0; }
    const play = Math.max(this.play, this.reach), pen = dist - play;
    if (pen <= 0) { this.taut = false; return; }
    const n = scale(d, 1 / dist), tri = this.aircraft.triangle;
    // A triangle bar is part of the airframe, so load goes in at the eye. A plain bar passes load through the nose gear.
    const hold = tri ? E : P, vE = tri ? A.velAt(E) : add(A.velAt(P), scale(t, this.rate * L));
    const vn = dot(sub(T.velAt(Q), vE), n), b = dot(n, t);
    const w = T.invMassAt(Q, n) + A.invMassAt(hold, n) + (b * L) ** 2 / I;
    // The bar's shock absorber and the hitch together give about 25 mm at the pin's shear load (estimate).
    const k = this.spec.pinAxial / 0.025, c = 2 * 0.3 * Math.sqrt(k / w);
    const soft = 1 / (dt * (c + dt * k)), bias = pen * dt * k * soft;
    let j = Math.max(0, (vn + bias) / (w + soft));
    // Drawn in gently, but always hard enough to roll the tug: on a light bar 8% of the pin alone would leave it standing there.
    if (this.aligning) j = Math.min(j, Math.max(this.spec.pinAxial * 0.08, Math.min(this.spec.pinAxial * 0.5, this.tug.mass * 9.81 * Math.max(0.04, 3 * rolling))) * dt);
    // The plane and the tug never close faster than 0.15 m/s: on a light plane or a heavy tug that pull ran the rig through the gap hard enough to break the bolt.
    // The bar's own swing is left out, or a rig hooked a little to one side would stop before it is in line.
    if (this.aligning) j = Math.min(j, Math.max(0, dot(sub(T.velAt(Q), A.velAt(hold)), n) + 0.15) / (T.invMassAt(Q, n) + A.invMassAt(hold, n)));
    if (!this.taut && !this.aligning) { this.sinceClunk = 0; this.closing = Math.abs(vn); }
    if (!this.taut && !this.aligning && Math.abs(vn) > 0.03) this.events.push({ type: 'clunk', value: Math.abs(vn), pull: dot(n, u) > 0 });
    this.taut = true;
    T.impulse(scale(n, -j), Q); A.impulse(scale(n, j), hold); if (!tri) this.rate += (b * L * j) / I;
    this.force = j / dt; this.axial = dot(n, u) * this.force;
    this.peak = Math.max(this.peak, Math.abs(this.axial));
    if (Math.abs(this.axial) > this.spec.pinAxial) this.shear('pin-axial', Math.abs(this.axial));
  }
  private shear(type: 'pin-axial' | 'pin-turn', value: number) {
    const cause: PinCause = type === 'pin-turn' ? 'angle' : this.aircraft.parkingBrake || this.aircraft.pedal > 0.05 ? 'aircraft-brakes' : this.tug.brake > 0.3 ? 'tug-braked' : Math.abs(this.tugAngle) > rad(30) && Math.abs(this.tug.body.ang.y) * this.tug.spec.length / 2 > 0.3 ? 'swing' : this.sinceClunk < 0.25 && this.closing > 0.15 ? 'snatch' : 'overload';
    this.unhook(); this.events.push({ type, value, cause, closing: this.closing });
  }

  /** Nose gear travel limit, and the bar folding against the tug bumper. */
  private solveStops(dt: number, I: number) {
    const A = this.aircraft.body, T = this.tug.body, limit = rad(this.aircraft.spec.maxTowAngle);
    const stop = (excess: number, relRate: number, invI: number) => {
      const w = 1 / I + invI, k = this.spec.pinTurn / rad(2), c = 2 * Math.sqrt(k / w), g = 1 / (dt * (c + dt * k));
      return -(relRate + excess * dt * k * g) / (w + g);
    };
    const tri = this.aircraft.triangle, s = tri ? this.tugAngle : this.aircraft.steer, over = Math.abs(s) - limit;
    if (tri) {
      if (over > 0 && !this.over) this.events.push({ type: 'oversteer', value: Math.abs(s) });
      if (over > 0) this.over = true; else if (over < -rad(3)) this.over = false;
    } else if (this.stowed) {
      // No bar, so nothing to push with. An aircraft that taxis by itself may turn its nose wheel farther than a bar may.
      if (over > 0 && (this.rate - A.ang.y) * s > 0) this.rate = A.ang.y;
      this.over = false;
    } else if (over > 0) {
      const j = stop(Math.sign(s) * over, this.rate - A.ang.y, 1 / A.inertia.y);
      if (j * s < 0) { this.rate += j / I; A.yawImpulse(-j); this.turnMoment = Math.abs(j / dt); }
      if (!this.over) this.events.push({ type: 'oversteer', value: Math.abs(s) });
      this.over = true;
    } else if (over < -rad(3)) this.over = false;
    if (this.hooked) {
      const f = this.tugAngle, fold = Math.abs(f) - rad(85);
      if (fold > 0) {
        const j = stop(Math.sign(f) * fold, this.rate - T.ang.y, 1 / T.inertia.y);
        if (j * f < 0) { if (tri) A.yawImpulse(j); else this.rate += j / I; T.yawImpulse(-j); this.turnMoment = Math.max(this.turnMoment, Math.abs(j / dt)); }
        if (!this.jack) this.events.push({ type: 'jackknife', value: Math.abs(f) });
        this.jack = true;
      } else if (fold < -rad(5) && !this.bumping) this.jack = false;
      if (this.turnMoment > this.spec.pinTurn) this.shear('pin-turn', this.turnMoment);
    }
  }
}
