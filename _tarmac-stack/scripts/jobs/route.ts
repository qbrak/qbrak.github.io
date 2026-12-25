import { headX, noseX, tailX } from '../../src/engine/index.ts';
import { rad, wrap } from '../../src/engine/index.ts';
import { AIRCRAFT, tugFor, type AircraftSpec, type TugSpec } from '../../src/engine/index.ts';
import { obstaclePatch, patches, patchesAt, type Patch } from '../../src/engine/index.ts';
import type { Pose } from '../../src/engine/index.ts';
import type { Obstacle } from '../../src/engine/index.ts';
import type { Zone } from '../../src/engine/index.ts';

/**
 * Can this plan be driven? Looks for a way in for the whole rig: aircraft, bar and tug, with the nose wheel limit and the
 * fold at the hook. It works backwards: pulling the aircraft out of its place is the same path as pushing it in, and
 * it is much easier to search. Nothing here touches the physics, and it runs the same on every device.
 */
export interface Rig { x: number; z: number; yaw: number; /** Nose wheel angle. */ d: number; tug: number }
/** `path` runs from the place where the aircraft waits outside to the place where it parks. */
export interface Route { path: Rig[]; /** Wheel angle that was used to get from each state to the next one out. */ wheel: number[]; straight: boolean }
/** `pause` lets the page breathe, and stops the search when it says false. `stood` are other things already standing there. `tug` when one tug does every aircraft. */
export interface PlanOptions { pause?: () => Promise<boolean>; known?: number[]; tug?: TugSpec; stood?: Patch[]; /** Milliseconds to spend. */ budget?: number; /** Air to leave all round, m. */ room?: number; seed?: number; /** Told whenever a try gets more aircraft in than any before, with those left out. */ best?: (left: number[], plan: Pose[]) => void }
export interface PlanCheck { ok: boolean; /** Order to put them in. */ order: number[]; routes: Map<number, Route>; /** Placed aircraft with no way in, whatever goes first. */ stuck: number[] }

/** Air kept round the rig all the way, m. A person needs some room to correct. */ const ROOM = 0.25;
/** Share of the nose wheel limit that a route may use. */ const LIMIT = 0.8;
/** Fold at the hook that a route may use. Past this, pushing is a matter of luck. */ const FOLD = rad(32), DS = 0.4, LEG = 2;

interface Box { x0: number; x1: number; z0: number; z1: number; lo: number; hi: number; pts: { x: number; z: number }[] }
const boxOf = (p: Patch): Box => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of p.pts) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); } return { x0, x1, z0, z1, lo: p.lo, hi: p.hi, pts: p.pts }; };
/** True when two convex outlines are certainly more than `room` apart. */
function apart(a: { x: number; z: number }[], b: { x: number; z: number }[], room: number) {
  for (const h of [a, b]) for (let i = 0; i < h.length; i++) {
    const p = h[i], q = h[(i + 1) % h.length]; let nx = q.z - p.z, nz = p.x - q.x; const l = Math.hypot(nx, nz); if (l < 1e-6) continue; nx /= l; nz /= l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const o of a) { const d = o.x * nx + o.z * nz; if (d < a0) a0 = d; if (d > a1) a1 = d; } for (const o of b) { const d = o.x * nx + o.z * nz; if (d < b0) b0 = d; if (d > b1) b1 = d; }
    if (b0 - a1 > room || a0 - b1 > room) return true;
  }
  return false;
}
class Statics {
  readonly boxes: Box[]; constructor(p: Patch[]) { this.boxes = p.map(boxOf); }
  hits(p: Box, room: number) { for (const b of this.boxes) if (p.lo < b.hi + 0.12 && b.lo < p.hi + 0.12 && p.x0 < b.x1 + room && b.x0 < p.x1 + room && p.z0 < b.z1 + room && b.z0 < p.z1 + room && !apart(p.pts, b.pts, room)) return true; return false; }
}

/** One aircraft with the tug that tows it, on geometry alone. */
export class RigModel {
  readonly L: number; readonly Lb: number; readonly r: number; readonly max: number; readonly tri: boolean; private local: Patch[];
  constructor(readonly s: AircraftSpec, readonly tug: TugSpec = tugFor(s)) { this.L = headX(s); this.Lb = s.towbar.length; this.tri = !!s.taildragger; this.r = tug.length / 2 + 0.12 + tug.wheelbase / 2; this.max = rad(s.maxTowAngle) * LIMIT; this.local = patches(s); }
  at(p: Pose): Rig { return { x: p.x, z: p.z, yaw: p.yaw, d: 0, tug: p.yaw + Math.PI }; }
  /** Roll on by `ds` metres of tug travel. `dir` 1 drives the tug at the aircraft, -1 away from it. */
  step(q: Rig, wheel: number, dir: 1 | -1, ds: number): Rig {
    const w = dir * Math.tan(wheel) / this.tug.wheelbase, b = q.yaw + q.d, rel = q.tug - b, along = dir * Math.cos(rel) - w * this.r * Math.sin(rel), across = dir * Math.sin(rel) + w * this.r * Math.cos(rel);
    let roll = along, turn: number, d = q.d; if (this.tri) turn = across / (this.L + this.Lb); else { roll = along * Math.cos(d); turn = along * Math.sin(d) / this.L; d += (across / this.Lb - turn) * ds; }
    const m = q.yaw + turn * ds / 2; return { x: q.x + Math.cos(m) * roll * ds, z: q.z - Math.sin(m) * roll * ds, yaw: q.yaw + turn * ds, d, tug: q.tug + w * ds };
  }
  /** Nose wheel and tug angles that carry the aircraft along a smooth line of poses, tail end first in the list. */
  follow(p: Pose[]): Rig[] {
    const n = p.length, S = [0]; for (let i = 1; i < n; i++) S.push(S[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z));
    const rate = (v: number[]) => v.map((_, i) => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); return (v[b] - v[a]) / Math.max(1e-6, S[b] - S[a]); }), yaw = p.map((q, i) => (i ? p[0].yaw + wrap(q.yaw - p[0].yaw) : q.yaw)), turn = rate(yaw), d = this.tri ? turn.map(() => 0) : turn.map(k => Math.atan(this.L * k)), dd = rate(d);
    // The fold at the hook follows from the bend. Worked from the far end inwards, which is the direction in which it settles.
    const fold = turn.map(() => 0); for (let i = n - 1; i > 0; i--) { const g = this.tri ? (this.L + this.Lb) * turn[i] : this.Lb * (dd[i] + turn[i]), ds = S[i] - S[i - 1], m = 8; let f = fold[i]; for (let j = 0; j < m; j++) f -= ((Math.tan(f) - g / Math.cos(f)) / this.r - turn[i] - dd[i]) * ds / m; fold[i - 1] = Math.max(-1, Math.min(1, f)); }
    const tug = yaw.map((h, i) => h + d[i] + Math.PI + fold[i]);
    return p.map((q, i) => ({ x: q.x, z: q.z, yaw: q.yaw, d: d[i], tug: tug[i] }));
  }
  fold(q: Rig) { return wrap(q.tug + Math.PI - q.yaw - q.d); }
  allowed(q: Rig) { const f = Math.abs(this.fold(q)); return this.tri ? f < Math.min(FOLD, this.max) : Math.abs(q.d) < this.max && f < FOLD; }
  tugAt(q: Rig): Patch {
    const b = q.yaw + q.d, ex = q.x + Math.cos(q.yaw) * this.L + Math.cos(b) * this.Lb, ez = q.z - Math.sin(q.yaw) * this.L - Math.sin(b) * this.Lb, h = q.tug + Math.PI, c = Math.cos(h), n = -Math.sin(h), t = this.tug;
    return { name: 'tug', lo: 0.3, hi: t.height, pts: ([[0.12, -1], [0.12 + t.length, -1], [0.12 + t.length, 1], [0.12, 1]] as const).map(([f, s]) => ({ x: ex + c * f - n * s * t.width / 2, z: ez + n * f + c * s * t.width / 2 })) };
  }
  free(q: Rig, st: Statics, room: number, tug = true) {
    const c = Math.cos(q.yaw), n = -Math.sin(q.yaw);
    for (const p of this.local) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const pts = p.pts.map(v => { const x = q.x + c * v.x - n * v.z, z = q.z + n * v.x + c * v.z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; return { x, z }; }); if (st.hits({ x0, x1, z0, z1, lo: p.lo, hi: p.hi, pts }, room)) return false; }
    return !tug || !st.hits(boxOf(this.tugAt(q)), Math.min(room, 0.2));
  }
}

interface Node { q: Rig; g: number; f: number; up: Node | null; wheel: number; /** States on the way here from `up`. */ via: Rig[] }
class Heap { private a: Node[] = []; get size() { return this.a.length; }
  push(n: Node) { const a = this.a; let i = a.length; a.push(n); while (i) { const p = (i - 1) >> 1; if (a[p].f <= n.f) break; a[i] = a[p]; i = p; } a[i] = n; }
  pop() { const a = this.a, top = a[0], n = a.pop()!; if (a.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= a.length) break; if (c + 1 < a.length && a[c + 1].f < a[c].f) c++; if (a[c].f >= n.f) break; a[i] = a[c]; i = c; } a[i] = n; } return top; } }

/** Doors face +z, so "out" is +z and an aircraft standing nose out has yaw -90 degrees. */
const OUT = -Math.PI / 2;
/** A way from `pose` out through the door past `line` (z), or null when none was found. Returned the other way round: from outside to parked. */
export function findRoute(m: RigModel, pose: Pose, statics: Patch[], line: number, cap = 9000, room = ROOM): Route | null { const s = search(m, pose, statics, line, cap, room); for (;;) { const r = s.next(); if (r.done) return r.value; } }
/** The same in small bites, so that a page can keep drawing. */
export function* search(m: RigModel, pose: Pose, statics: Patch[], line: number, cap = 9000, room = ROOM): Generator<void, Route | null> {
  const st = new Statics(statics), s = m.s, start = m.at(pose), tail = tailX(s);
  // The parked pose may be tighter than the room asked for on the way: the board shows that gap. Ask for no more than half of what is there.
  let air = room; while (air > 0.03 && !m.free(start, st, air)) air *= 0.7; if (air <= 0.03) return null; const roomAt = (g: number) => Math.min(room, air * 0.9 + g * 0.08);
  const gone = (q: Rig) => q.z + Math.sin(-q.yaw) * tail > line + 0.4 && q.z > line, square = (q: Rig) => Math.abs(wrap(q.yaw - OUT)) < rad(5) && Math.abs(q.d) < Math.min(m.max * 0.5, rad(4)) && Math.abs(m.fold(q)) < rad(8);
  const run = (n: Node, wheel: number, dist: number): Node | null => { let q = n.q; const via: Rig[] = []; for (let i = DS; i <= dist + 1e-6; i += DS) { q = m.step(q, wheel, -1, DS); if (!m.allowed(q) || !m.free(q, st, roomAt(n.g + i))) return null; via.push(q); } return { q, g: n.g + dist, f: 0, up: n, wheel, via }; };
  const back = (n: Node, straight: boolean): Route => { const path: Rig[] = [], wheel: number[] = []; for (let k: Node | null = n; k; k = k.up) { path.push(...(k.up ? k.via.slice().reverse() : [k.q])); if (k.up) wheel.push(...k.via.map(() => k!.wheel)); } return { path, wheel, straight }; };
  const root: Node = { q: start, g: 0, f: 0, up: null, wheel: 0, via: [] }, far = Math.max(0, line - pose.z) - tail + 6;
  { let n: Node | null = root; while (n && !gone(n.q) && n.g < far + 20) n = run(n, 0, LEG); if (n && square(n.q)) return back(n, true); }
  // Wheel angles that hold the aircraft at its limit in a steady turn, half of that, and a sharper one to swing the bar.
  const hold = Math.atan(m.tug.wheelbase * Math.sin(Math.min(m.max, rad(45))) / Math.max(m.L, m.tri ? m.L + m.Lb : 0.5)), top = rad(m.tug.maxSteer) * 0.8, set = [...new Set([0, 0.45, 1, 2.2].map(k => +Math.min(top, hold * k).toFixed(4)))], wheels = set.flatMap(w => (w ? [w, -w] : [0]));
  const seen = new Set<string>(), key = (q: Rig) => `${Math.round(q.x / 0.35)},${Math.round(q.z / 0.6)},${Math.round(q.yaw / 0.04)},${Math.round(q.d / Math.max(0.03, m.max / 5))},${Math.round(m.fold(q) / 0.2)}`;
  const guess = (q: Rig) => Math.max(0, line - tail - q.z) + 7 * Math.abs(wrap(q.yaw - OUT)) * Math.min(3, m.L / Math.tan(Math.min(m.max, 1)) / 4), heap = new Heap(); root.f = guess(start); heap.push(root);
  for (let n = 0; heap.size && n < cap; n++) {
    if (n % 150 === 149) yield; const p = heap.pop(), k = key(p.q); if (seen.has(k)) continue; seen.add(k); if (gone(p.q) && square(p.q)) return back(p, false);
    for (const w of wheels) { const c = run(p, w, LEG); if (!c || seen.has(key(c.q)) || c.q.z > line - tail + 45) continue; c.f = c.g + 1.6 * guess(c.q) + (c.g += Math.abs(w - p.wheel) * 0.8 + Math.abs(w) * 0.4, 0); heap.push(c); }
  }
  return null;
}

/**
 * Checks a whole plan. Take out any aircraft that can be pulled out past the rest, then the next, until none is left. Taking
 * one out never makes it harder for the others, so if this gets stuck, no other order works either.
 */
export async function checkPlan(types: string[], poses: (Pose | null)[], zone: Zone, obstacles: Obstacle[], { pause, known, tug, stood = [] }: PlanOptions = {}): Promise<PlanCheck | null> {
  const line = zone.z + zone.d / 2 + 0.5, walls = [...obstacles.map(obstaclePatch), ...stood], models = types.map(t => new RigModel(AIRCRAFT[t], tug)), at = types.map((t, i) => (poses[i] ? patchesAt(AIRCRAFT[t], poses[i]!) : []));
  let left = types.map((_, i) => i).filter(i => poses[i]); const out: number[] = [], routes = new Map<number, Route>(), rank = (i: number) => (known ? -known.indexOf(i) : -poses[i]!.z);
  while (left.length) {
    left.sort((a, b) => rank(a) - rank(b)); let hit = -1;
    // Quick searches first: most aircraft go nearly straight.
    for (const cap of [400, 9000]) { for (const i of left) { if (pause && !(await pause())) return null; const go = search(models[i], poses[i]!, [...walls, ...left.filter(j => j !== i).flatMap(j => at[j])], line, cap); let n = go.next(); while (!n.done) { if (pause && !(await pause())) return null; n = go.next(); } const r = n.value; if (r) { routes.set(i, r); hit = i; break; } } if (hit >= 0) break; }
    if (hit < 0) break; out.push(hit); left = left.filter(i => i !== hit);
  }
  return { ok: !left.length, order: out.reverse(), routes, stuck: left };
}

/** Roll on straight until the bar and the tug are in line, so that the bend outside starts from rest. */
function settle(m: RigModel, route: Route): Rig { let q = route.path[0]; for (let i = 0; i < 60 && (Math.abs(q.d) > 0.006 || Math.abs(m.fold(q)) > 0.012); i++) route.path.unshift(q = m.step(q, 0, -1, DS)); return q; }
/** The bend has to stay within the same limits as the rest of the way, without jumps. */
function drivable(m: RigModel, poses: Pose[]) { const r = m.follow(poses); return r.every((q, i) => m.allowed(q) && (!i || Math.abs(wrap(q.d - r[i - 1].d)) < 0.07 && Math.abs(wrap(q.tug - r[i - 1].tug)) < 0.16)); }

/**
 * Places outside where each aircraft waits, near the door and beside each other. Each one is joined to the start of its own
 * route by a gentle S-bend that keeps clear of everyone still waiting, so the whole way from there to its place is proven.
 * The bend is added to the route.
 */
export function waiting(types: string[], check: PlanCheck, line: number, tug?: TugSpec, first = 9): Pose[] {
  const out: Pose[] = [], lanes: Patch[] = [], stood: Patch[] = [];
  const slab = (p: Pose, a: number, b: number, w: number): Patch => { const c = Math.cos(p.yaw), n = -Math.sin(p.yaw); return { name: 'lane', lo: 0, hi: 20, pts: [[a, -w], [b, -w], [b, w], [a, w]].map(([f, q]) => ({ x: p.x + c * f - n * q, z: p.z + n * f + c * q })) }; };
  for (const i of check.order) {
    const s = AIRCRAFT[types[i]], m = new RigModel(s, tug), route = check.routes.get(i)!, end = settle(m, route), long = noseX(s) + s.towbar.length + m.tug.length + 3, R = (m.tri ? m.L + m.Lb : m.L) / Math.tan(Math.min(m.max * 0.8, rad(40))) + (m.tri ? 6 : 2);
    let best: { cost: number; poses: Pose[] } | null = null; const st = new Statics([...stood, ...lanes]), near = Math.max(0, line + first - (end.z + tailX(s)));
    for (let k = 0; k <= 24; k++) for (const side of k ? [1, -1] : [1]) {
      const y = side * k * 3, l = k ? Math.max(14, Math.sqrt(6.2 * Math.abs(y) * R)) : 0;
      for (let run = Math.max(0, near - l); run < 160; run += 2) {
        const far = l + run, cost = far + Math.abs(y) * 0.25; if (best && cost >= best.cost) break;
        const poses: Pose[] = [], c = Math.cos(end.yaw), n = -Math.sin(end.yaw);
        for (let a = 0; a <= far + 1e-6; a += Math.min(DS * 2, Math.max(0.01, far - a) || 9)) { const u = l ? Math.min(1, a / l) : 0, b = y * u * u * u * (u * (6 * u - 15) + 10), t = l && u < 1 ? y * 30 * u * u * (1 - u) * (1 - u) / l : 0; poses.push({ x: end.x + c * a - n * b, z: end.z + n * a + c * b, yaw: end.yaw - Math.atan(t) }); if (a >= far) break; }
        const p = poses[poses.length - 1], me = [slab(p, tailX(s) - 1, long, s.span / 2 + 1.2)]; if (me.some(q => st.hits(boxOf(q), 0))) continue;
        if (l && !drivable(m, poses)) break; best = { cost, poses }; break;
      }
    }
    const poses = best?.poses ?? [end], p = poses[poses.length - 1]; out[i] = { x: +p.x.toFixed(3), z: +p.z.toFixed(3), yaw: +wrap(p.yaw).toFixed(4) };
    stood.push(slab(p, tailX(s) - 1, long, s.span / 2 + 1.2));
    // Whoever goes later must not stand in this one's way.
    poses.forEach((q, j) => { if (j % 3 === 0 || j === poses.length - 1) lanes.push(slab(q, tailX(s), long, s.span / 2 + 0.8)); });
    // Its own way in counts too, from where its tug or nose first sticks out of the door.
    route.path.forEach((q, j) => { if (j % 5 === 0 && q.z + Math.sin(-q.yaw) * long > line) lanes.push(slab(q, tailX(s), long, s.span / 2 + 0.5)); });
    if (poses.length > 1) route.path = [...m.follow(poses).slice(1).reverse(), ...route.path];
  }
  return out;
}

/**
 * Looks for a way to fill a hangar: aircraft go in one after another, tail first and straight, each as deep as it will go.
 * Whatever it finds can be driven, because sliding in is how it was found. Not finding one proves nothing.
 */
export async function arrange(types: string[], zone: Zone, obstacles: Obstacle[], { budget = 12000, pause, room = 0.45, seed = 5, tug, stood = [], best: tell }: PlanOptions = {}): Promise<{ plan: Pose[]; order: number[] } | null> {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, n = types.length, specs = types.map(t => AIRCRAFT[t]), models = specs.map(s => new RigModel(s, tug)), walls = [...obstacles.map(obstaclePatch), ...stood], front = zone.z + zone.d / 2, t0 = Date.now(), H = OUT;
  let best = 0, good = types.map((_, i) => i).sort((a, b) => specs[b].span * specs[b].length - specs[a].span * specs[a].length);
  for (let run = 0; Date.now() - t0 < budget && (n > 1 || run < 4); run++) {
    if (pause && !(await pause())) return null;
    const order = good.slice(); if (run) for (let k = 0; k < 1 + rnd() * 3; k++) { const a = Math.floor(rnd() * n), [v] = order.splice(a, 1); order.splice(Math.floor(rnd() * n), 0, v); }
    const plan: Pose[] = [], put = walls.slice(); let done = 0;
    for (const i of order) {
      const s = specs[i], m = models[i], st = new Statics(put), side = s.span / 2 + 0.4, xs: number[] = []; for (let x = zone.x - zone.w / 2 + side; x <= zone.x + zone.w / 2 - side + 1e-6; x += 0.6) xs.push(x); if (!xs.length) xs.push(zone.x); xs.push(zone.x + zone.w / 2 - side);
      const nose = noseX(s), deep = zone.z - zone.d / 2 - tailX(s) + 0.4, shut = front - nose - 0.4; let pick: Pose | null = null, score = Infinity;
      for (const x of xs) {
        let z = front - tailX(s) + 0.5; const ok = (v: number) => m.free(m.at({ x, z: v, yaw: H }), st, room); if (!ok(z)) continue; let step = 0.8; while (step > 0.09 && z > deep) { const v = Math.max(deep, z - step); if (ok(v)) z = v; else step /= 2; }
        if (z > shut) continue; const c = z + (rnd() - 0.5) * (run ? 5 : 0.5) - 0.1 * Math.abs(x - zone.x); if (c < score) { score = c; pick = { x, z, yaw: H }; }
      }
      if (!pick) break; plan[i] = { x: +pick.x.toFixed(2), z: +pick.z.toFixed(2), yaw: +H.toFixed(4) }; put.push(...patchesAt(s, plan[i])); done++;
    }
    if (done === n) return { plan, order }; if (done > best) tell?.(order.filter(i => !plan[i]), plan); if (done >= best) { best = done; good = order; }
  }
  return null;
}
