import * as THREE from 'three';
import { beforeAll, describe, expect, test, vi } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, clamp, deg, rad, tugFor, tugPoseFor, type Tug, type Towbar } from '../src/engine/index.ts';
import type { BarMesh } from '../src/render/bar-mesh.ts';
import type { TugMesh } from '../src/render/tug-mesh.ts';

// The drawn tug and the drawn towbar, triangle against triangle. Metal never goes through metal: not on the way in, not at a hard hit, not with the pin in.
// The driver's figure has to be downloaded first, and sits far from the hitch.
vi.mock('../src/render/driver.ts', async () => { const T = await import('three'); return { DriverMesh: class { root = new T.Group(); scene = {}; lever = 0; cockpit = { centre: new T.Vector3(), axis: new T.Vector3(0, 1, 0) }; fit() {} update() {} } }; });
let Bar: typeof BarMesh, Tugs: typeof TugMesh;
beforeAll(async () => {
  const data = new Uint8ClampedArray(4 * 1024 * 1024), any: unknown = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : k === 'data' ? data : any, set: () => true, apply: () => any }), canvas = () => ({ width: 1, height: 1, style: {}, getContext: () => any });
  vi.stubGlobal('document', { createElement: canvas, createElementNS: canvas }); ({ BarMesh: Bar } = await import('../src/render/bar-mesh.ts')); ({ TugMesh: Tugs } = await import('../src/render/tug-mesh.ts'));
});
type Tri = Float64Array; const CELL = 0.1;
/** Every visible triangle below `o` in the frame `inv`, nine numbers each. */
function tris(o: THREE.Object3D, inv: THREE.Matrix4, skip?: THREE.Object3D) {
  const out: Tri[] = [], v = new THREE.Vector3(), m = new THREE.Matrix4(); o.updateMatrixWorld(true);
  const walk = (q: THREE.Object3D) => { if (!q.visible || q === skip) return; const g = (q as THREE.Mesh).isMesh ? (q as THREE.Mesh).geometry : null; if (g) { m.multiplyMatrices(inv, q.matrixWorld); const p = g.attributes.position, n = g.index?.count ?? p.count; for (let i = 0; i < n; i += 3) { const t = new Float64Array(9); for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, g.index ? g.index.getX(i + k) : i + k).applyMatrix4(m); t[k * 3] = v.x; t[k * 3 + 1] = v.y; t[k * 3 + 2] = v.z; } out.push(t); } } q.children.forEach(walk); }; walk(o); return out;
}
const box = (t: Tri) => { const o = new Float64Array(6); for (let k = 0; k < 3; k++) { const a = t[k], b = t[k + 3], c = t[k + 6]; o[k] = a < b ? a < c ? a : c : b < c ? b : c; o[k + 3] = a > b ? a > c ? a : c : b > c ? b : c; } return o; };
const apart = (b: ArrayLike<number>, c: ArrayLike<number>) => b[0] > c[3] || b[3] < c[0] || b[1] > c[4] || b[4] < c[1] || b[2] > c[5] || b[5] < c[2];
/** Where an edge of `a` goes through `b`. */
function through(a: Tri, b: Tri): number[] | null {
  const e = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], f = [b[6] - b[0], b[7] - b[1], b[8] - b[2]];
  for (let i = 0; i < 3; i++) { const o = i * 3, q = (i + 1) % 3 * 3, d = [a[q] - a[o], a[q + 1] - a[o + 1], a[q + 2] - a[o + 2]], p = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * p[0] + e[1] * p[1] + e[2] * p[2]; if (Math.abs(det) < 1e-14) continue;
    const s = [a[o] - b[0], a[o + 1] - b[1], a[o + 2] - b[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / det; if (u < 0 || u > 1) continue; const r = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / det; if (v < 0 || u + v > 1) continue;
    const k = (f[0] * r[0] + f[1] * r[1] + f[2] * r[2]) / det; if (k >= 0 && k <= 1) return [a[o] + d[0] * k, a[o + 1] + d[1] * k, a[o + 2] + d[2] * k]; }
  return null;
}
class Solid {
  private cells = new Map<number, number[]>(); /** Too big for the cells: looked at every time. */ private big: number[] = []; private boxes: Float64Array[]; private reach: number[]; constructor(readonly list: Tri[]) { this.boxes = list.map(box); this.reach = [0, 1, 2].map(k => this.boxes.reduce((a, b) => Math.min(a, b[k]), 9)).concat([3, 4, 5].map(k => this.boxes.reduce((a, b) => Math.max(a, b[k]), -9))); this.boxes.forEach((b, i) => { if ([0, 1, 2].reduce((a, k) => a * (Math.floor(b[k + 3] / CELL) - Math.floor(b[k] / CELL) + 1), 1) > 60) this.big.push(i); else Solid.over(b, k => { (this.cells.get(k) ?? this.cells.set(k, []).get(k)!).push(i); }); }); }
  private static over(b: ArrayLike<number>, f: (k: number) => void) { const c = Array.from(b, q => Math.floor(q / CELL)); for (let x = c[0]; x <= c[3]; x++) for (let y = c[1]; y <= c[4]; y++) for (let z = c[2]; z <= c[5]; z++) f((x + 500) * 1e6 + (y + 500) * 1e3 + z + 500); }
  /** The first place where another shape goes through this one. */
  hit(o: Tri[]) {
    const near = o.map(t => ({ t, b: box(t) })).filter(q => !apart(q.b, this.reach)), seen = new Int32Array(this.list.length); let n = 0;
    // A handful of neighbours at a time.
    for (let from = 0; from < near.length; from += 32) { const some = near.slice(from, from + 32), all = [9, 9, 9, -9, -9, -9]; for (const { b } of some) for (let k = 0; k < 3; k++) { if (b[k] < all[k]) all[k] = b[k]; if (b[k + 3] > all[k + 3]) all[k + 3] = b[k + 3]; } const big = this.big.filter(i => !apart(all, this.boxes[i]));
      for (const { t, b } of some) { n++; let at: number[] | null = null; const one = (i: number) => { if (!at && !apart(b, this.boxes[i])) at = through(t, this.list[i]) ?? through(this.list[i], t); }; for (const i of big) one(i); Solid.over(b, k => { const l = this.cells.get(k); if (l) for (const i of l) if (seen[i] !== n) { seen[i] = n; one(i); } }); if (at) return (at as number[]).map(q => +q.toFixed(3)); } } return null;
  }
}
class Eyes {
  private tug: TugMesh; private bar: BarMesh; private solid = new Map<string, Solid>(); readonly bad: string[] = []; looked = 0;
  constructor(readonly w: TowWorld, readonly b: Towbar) { this.tug = new Tugs(w.tug); this.bar = new Bar(b); }
  miss() { this.bar.miss(); }
  /** Metal in metal already, before anything moved. */ blocked() { const n = this.bad.length; this.look(''); const hit = this.bad.length > n; this.bad.length = n; return hit; }
  /** A picture nobody looks at. */ tick() { this.tug.update(0, 0); this.bar.update(1 / 60, this.tug.root); }
  look(what: string, dt = 1, shake = 0) {
    const t = this.w.tug; this.tug.shake = shake; this.tug.update(0, 0.26 + this.looked); this.tug.wear(this.b.bores.tug); this.bar.update(dt, this.tug.root); const out = this.bar.pinShown ? this.b.hooked ? this.b.end : this.b.closestRing.end : 0; this.tug.pinOut(out); this.tug.root.updateMatrixWorld(true); const inv = this.tug.root.matrixWorld.clone().invert();
    // The wheels of the tug stay out of it: they turn, and they are inside its body.
    const key = `${out} ${this.b.bores.tug.toFixed(5)}`; let s = this.solid.get(key); if (!s) this.solid.set(key, s = new Solid(tris(this.tug.root, inv, this.tug.driver.root))); const own = tris(this.bar.root, inv), at = s.hit(own); this.looked++;
    if (at) this.bad.push(`${what}: at ${at} m on the ${t.spec.name}, ring ${((r => [r.ahead * 1000, r.left * 1000, deg(r.crooked)])(this.b.ring(this.b.hooked ? this.b.end : this.b.closestRing.end))).map(q => q.toFixed(1))}`);
  }
}
const place = (tug: Tug, x: number, z: number, yaw: number, vx = 0, vz = 0) => { const rb = tug.body.rb; rb.setTranslation({ x, y: rb.translation().y, z }, true); rb.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true); rb.setLinvel({ x: vx, y: 0, z: vz }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); tug.body.load(); };
async function rig(type: string, tug = tugFor(AIRCRAFT[type]) as string | (typeof TUGS)[string]) { const w = await TowWorld.create(), s = AIRCRAFT[type], pose = { x: 0, z: 0, yaw: 0 }; w.setTug(tug as string, tugPoseFor(s, typeof tug === 'string' ? TUGS[tug] : tug, pose)); w.addAircraft('p', type, pose); for (let i = 0; i < 120; i++) w.step(); return { w, bar: w.bars.get('p')! }; }
/** The tug with one of its rings `ahead` short of the bar's and `left` beside them, `turn` out of line. */
const line = (w: TowWorld, b: Towbar, ahead: number, left: number, turn: number, end: 1 | -1, v = 0) => { const yaw = b.yaw + Math.PI + turn, f = [Math.cos(yaw), -Math.sin(yaw)], l = [-f[1], f[0]].map(q => -q), e = b.eye, r = w.tug.spec.length / 2 + 0.12, hx = e.x - f[0] * ahead - l[0] * left, hz = e.z - f[1] * ahead - l[1] * left; place(w.tug, hx - f[0] * r, hz - f[1] * r, end === 1 ? yaw : yaw + Math.PI, f[0] * v, f[1] * v); };
/** A short bar, the triangle, and a long bar with wheels under it. `TARMAC_LONG=1` looks at every bar and closer together. */
const LONG = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.TARMAC_LONG, LIGHT = LONG ? Object.keys(AIRCRAFT) : ['v35', 'at8t', 'b738'];

describe('the tug, its ring and the towbar never go through each other', () => {
  test.each(Object.keys(AIRCRAFT))('%s: straight and crooked, slow and much too fast', async type => {
    const { w, bar } = await rig(type), eyes = new Eyes(w, bar);
    for (const end of [1, -1] as const) for (const [left, turn, v] of [[0.006, 0, 0.2], [0, 0, 2], [0.03, 20, 0.6], [-0.05, -35, 0.6], [0.08, 0, 1.2], [-0.3, 60, 0.6]]) {
      bar.aircraft.steer = 0; bar.rate = 0; line(w, bar, 0.16, left, rad(turn), end, v); w.tug.throttle = 0; for (let i = 0; i < 100; i++) { w.tug.throttle = end * 0.4; w.step(); if (LONG ? i % 8 === 0 : i % 24 === 4) eyes.look(`left ${left} m, ${turn}°, ${v} m/s`, 1, i % 48 === 4 ? 1 : 0); }
    }
    expect(eyes.bad).toEqual([]); w.dispose();
  }, 60000);
  test.each(LIGHT)('%s: into the side of the bar, at every place along it', async type => {
    let { w, bar } = await rig(type), eyes = new Eyes(w, bar), hits = 0; const L = bar.spec.length, wide = w.tug.spec.width / 2;
    for (const at of [0.45, 0.6, 0.75, 0.84, 0.93, 0.97, 1.02]) for (const turn of [90, 60, 120, -90]) for (const v of LONG ? [0.5, 1.5] : [1.5]) {
      bar.aircraft.steer = 0; bar.rate = 0; const c = Math.abs(Math.cos(rad(turn)) / Math.sin(rad(turn))), away = w.tug.spec.length / 2 + Math.max(0.12, wide * c + (L > 3 ? 0.35 : 0)) + 0.25 + (bar.aircraft.triangle ? AIRCRAFT[type].track / 2 * Math.max(0, 1.3 - at) / Math.abs(Math.sin(rad(turn))) : 0), a = bar.yaw + rad(turn), x = bar.head.x + Math.cos(bar.yaw) * L * at, z = bar.head.z - Math.sin(bar.yaw) * L * at; place(w.tug, x - Math.cos(a) * away, z + Math.sin(a) * away, a, Math.cos(a) * v, -Math.sin(a) * v);
      // Close to the nose wheel the tug may run into the airplane itself, and lift it. That is another matter, so that try ends there and the next one starts afresh.
      w.drainEvents(); let nose = false; for (let i = 0; i < (bar.aircraft.triangle ? 600 : 240) && !nose; i++) { w.tug.throttle = 0.4; w.step(); for (const e of w.drainEvents()) { if (e.type === 'contact') nose = true; if (e.type === 'bar-bump') hits++; } if (!nose && i % 24 === 0) eyes.look(`${turn}° at ${at} of the bar, ${v} m/s`); }
      if (nose) { expect(eyes.bad).toEqual([]); w.dispose(); ({ w, bar } = await rig(type)); eyes = new Eyes(w, bar); }
    }
    expect(eyes.bad).toEqual([]); expect(hits).toBeGreaterThan(3); w.dispose();
  }, 60000);
  test.each(LONG ? LIGHT : LIGHT.slice(0, 2))('%s: the pin drops, and the rig folds and pulls with new and with worn holes', async type => {
    for (const worn of LONG ? [-0.012, 0, 0.031] : [0, 0.031]) for (const end of [1, -1] as const) {
      const { w, bar } = await rig(type); w.extraPlay = worn; const eyes = new Eyes(w, bar), p = bar.play * 0.95;
      for (const [x, z, turn] of [[0, 0, 0], [1, 0, 30], [-1, 0, 0], [0, 1, -34], [0.7, -0.7, 0]]) {
        bar.unhook(); bar.aircraft.steer = 0; line(w, bar, x * p, z * p, rad(turn), end); w.step(); eyes.look('about to drop the pin'); w.tug.throttle = 0; if (!w.hook()) continue;
        for (let i = 0; i < 8; i++) eyes.look(`the pin falls, worn ${worn}`, 0.04, 1); w.tug.steer = turn / 40; for (let i = 0; i < 360; i++) { w.tug.throttle = turn ? 0.6 : -0.6; w.step(); if (i % 4 === 0) eyes.tick(); if (i % 120 === 60) eyes.look(`towing, worn ${worn}`, 0, 1); }
      }
      // Folded as far as it goes, with the load on.
      bar.unhook(); bar.aircraft.steer = 0; line(w, bar, 0, 0, 0, end); w.step(); if (bar.aircraft.triangle) bar.aircraft.parkingBrake = false; expect(w.hook()).toBe(true); if (bar.aircraft.triangle) { w.tug.steer = 1; for (let i = 0; i < 240 * 14; i++) { w.tug.throttle = 0.5 * end; w.step(); if (i % 120 === 0) eyes.look(`swinging round, ${deg(bar.tugAngle).toFixed(0)}°`); } } else for (const turn of [40, 60, 76, 85, -50, -85]) { line(w, bar, 0.008, 0.004, rad(turn), end); if (bar.hooked) eyes.look(`folded ${turn}°`); }
      expect(eyes.bad).toEqual([]); w.dispose();
    }
  }, 90000);
  test.each(LIGHT)('%s: the crew pulls the bar over, with precise hookup off', async type => {
    for (const end of [1, -1] as const) { const { w, bar } = await rig(type), eyes = new Eyes(w, bar), max = AIRCRAFT[type].maxTowAngle; let done = 0;
      for (const gap of [0.32, 0.12, -0.03, -0.15, -0.32]) for (const [aside, turn] of LONG ? [[0, 0], [0.8, 0], [-0.4, 25], [0.9, -60], [-0.8, 70]] : [[0, 0], [0.9, -60], [-0.8, 70]]) {
        bar.unhook(); bar.rate = 0; w.tug.throttle = 0; w.tug.brake = 0; bar.aircraft.steer = 0; line(w, bar, gap, 0, rad(turn), end); bar.aircraft.steer = bar.aircraft.triangle ? 0 : rad(max * aside);
        // A place the tug cannot get to without going through the bar does not count.
        if (eyes.blocked() || !w.hook()) continue; done++; for (let i = 0; i < 960; i++) { w.step(); if (i % 4 === 0) eyes.tick(); if (LONG ? i % 60 === 1 : i % 240 === 1) eyes.look(`pulled over from ${gap} m, bar ${aside} of its limit, tug ${turn}°, ${i} steps`, 0); }
      }
      expect(done).toBeGreaterThan(3); expect(eyes.bad).toEqual([]); w.dispose(); }
  }, 90000);
  test.each(LIGHT)('%s: driving with the bar at its limit, forward and in reverse, and letting go there', async type => {
    for (const end of [1, -1] as const) for (const side of [1, -1]) for (const sign of LONG ? [1, -1] : [side]) { const { w, bar } = await rig(type), eyes = new Eyes(w, bar), max = rad(AIRCRAFT[type].maxTowAngle), tri = bar.aircraft.triangle; let full = 0;
      for (const dir of [1, -1]) { bar.unhook(); bar.rate = 0; w.tug.throttle = 0; place(w.tug, 60, 60, 0); bar.aircraft.parkingBrake = true; for (let i = 0; i < 240; i++) w.step(); bar.aircraft.steer = tri ? 0 : side * max; line(w, bar, 0, 0, tri ? side * max : 0, end); expect(w.hook()).toBe(true); bar.aircraft.parkingBrake = false;
        for (let i = 0; i < 960; i++) { w.tug.throttle = dir * 0.5; /* Steered so that the nose wheel stays against its stop. */ if (bar.hooked) { const at = tri ? bar.tugAngle : bar.aircraft.steer; if (Math.abs(at) > max * 0.95) full++; w.tug.steer = clamp((side * max * 1.02 - at) * 8 * dir * end * sign, -1, 1); } w.step(); if (i % 4 === 0) eyes.tick(); if (LONG ? i % 60 === 1 : i % 240 === 1) eyes.look(`${bar.hooked ? 'towing' : 'loose'} at the limit, ${dir > 0 ? 'forward' : 'in reverse'}, folded ${deg(bar.tugAngle).toFixed(0)}°`, 0); }
        bar.unhook(); for (let i = 0; i < 120; i++) { w.tug.throttle = -dir * 0.4; w.step(); if (i % 4 === 0) eyes.tick(); if (i % 24 === 23) eyes.look('let go', 0); } }
      expect(eyes.bad).toEqual([]); expect(full).toBeGreaterThan(200); w.dispose(); }
  }, 90000);
  test('a stowed bar is out of the way: the tug drives through where it lay', async () => {
    const { w, bar } = await rig('v35'); bar.stowed = true; line(w, bar, 0.5, 0, 0, 1, 0.5); w.drainEvents(); for (let i = 0; i < 960; i++) { w.tug.throttle = 0.4; w.step(); } expect(bar.ring(1).ahead).toBeLessThan(-0.15); expect(w.drainEvents().filter(e => e.type === 'bar-bump')).toEqual([]); expect(w.hookable).toBeNull(); w.dispose();
  });
  test('a pin that does not fit stands on the ring, not in it', async () => {
    const { w, bar } = await rig('v35'), eyes = new Eyes(w, bar); for (const [a, l] of [[0.03, 0], [0.02, 0.02], [-0.03, 0.01], [0, 0.045]]) { line(w, bar, a, l, 0, 1); eyes.miss(); for (let i = 0; i < 40; i++) eyes.look(`pin on the ring, ${a} ${l}`, 0.03); } expect(eyes.bad).toEqual([]); w.dispose();
  });
});
