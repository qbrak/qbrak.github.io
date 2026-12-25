import { clamp, rad, wrap } from '../../src/engine/index.ts';
import type { Rig, Route } from './route.ts';
import { RigModel } from './route.ts';
import type { TowWorld } from '../../src/engine/index.ts';

/**
 * A driver that follows a route with the real tug in the real physics. Pushing an aircraft is like backing a trailer with a
 * drawbar: left alone, it folds. This one steers against that, with gains worked out from the rig's own geometry.
 */
export class Pilot {
  private k: number[]; private ref: Rig[] = []; private ff: number[] = []; private slow: number[] = []; private i = 0; /** Metres off the path, for checking. */ worst = 0; /** 0 to 1. */ get progress() { return this.i / Math.max(1, this.ref.length - 1); }
  constructor(readonly m: RigModel, route: Route, private pace = 0.8) {
    // Even steps along the path.
    const p = route.path, out: Rig[] = [p[0]]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / 0.1)); for (let j = 1; j <= n; j++) { const u = j / n, q = (v: number, w: number) => v + wrap(w - v) * u; out.push({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, yaw: q(a.yaw, b.yaw), d: q(a.d, b.d), tug: q(a.tug, b.tug) }); } }
    this.ref = out; this.ff = out.map((_, i) => { const a = out[Math.max(0, i - 6)], b = out[Math.min(out.length - 1, i + 6)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return Math.atan(clamp(wrap(b.tug - a.tug) / l * m.tug.wheelbase, -0.6, 0.6)); });
    // Easy where the bar folds a lot, starting a little before.
    this.slow = out.map((_, i) => { let f = 0; for (let j = Math.max(0, i - 10); j < Math.min(out.length, i + 25); j += 5) f = Math.max(f, Math.abs(m.fold(out[j]))); return f > rad(24) ? 0.4 : f > rad(16) ? 0.6 : 1; });
    this.k = gains(m);
  }
  /** Sets the tug's controls. Returns true once the aircraft is in its place, or as near as it will get. */
  drive(w: TowWorld): boolean {
    const t = w.tug, h = w.hooked; if (!h) return true; const a = h.aircraft, p = a.pose, d = a.triangle ? 0 : a.steer;
    let best = Infinity; for (let j = this.i; j < Math.min(this.ref.length, this.i + 40); j++) { const q = this.ref[j], e = Math.hypot(q.x - p.x, q.z - p.z); if (e < best) { best = e; this.i = j; } }
    const q = this.ref[this.i], c = Math.cos(q.yaw), n = -Math.sin(q.yaw), last = this.ref[this.ref.length - 1], left = Math.hypot(last.x - p.x, last.z - p.z), ahead = (last.x - p.x) * Math.cos(p.yaw) - (last.z - p.z) * Math.sin(p.yaw);
    const e = [-(p.x - q.x) * n + (p.z - q.z) * c, wrap(p.yaw - q.yaw), wrap(d - q.d), wrap(t.body.yaw - q.tug)]; this.worst = Math.max(this.worst, Math.abs(e[0]));
    const wheel = this.ff[Math.min(this.ff.length - 1, this.i + 3)] - this.k.reduce((s, v, j) => s + v * e[j], 0);
    t.steer = clamp(wheel / rad(t.spec.maxSteer), -1, 1);
    // Done when level with the last point: from there it can only be pulled back.
    if (ahead > -0.03 && left < 3) { t.throttle = 0; t.brake = Math.min(0.5, t.brake + 0.02); return Math.abs(t.forwardSpeed) < 0.03; }
    const want = Math.min(this.pace, this.slow[this.i], 0.12 + left * 0.35), v = t.forwardSpeed; t.gear = 2; t.brake = v > want + 0.25 ? 0.12 : 0; t.throttle = clamp((want - v) * 2 + want / Math.max(0.3, t.gearSpeed), 0, 1); return false;
  }
}

/** Steering gains for pushing, on (sideways, heading, nose wheel, tug heading) errors, by iterating the Riccati equation. */
function gains(m: RigModel): number[] {
  const ds = 0.1, f = (e: number[], u: number) => { const q = m.step({ x: 0, z: e[0], yaw: e[1], d: e[2], tug: Math.PI + e[3] }, u, 1, ds); return [q.z, q.yaw, q.d, q.tug - Math.PI]; }, h = 1e-4;
  const A = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => { const e = [0, 0, 0, 0]; e[j] = h; return f(e, 0)[i] / h; })), B = f([0, 0, 0, 0], h).map(v => v / h); if (m.tri) A[2] = [0, 0, 0, 0];
  const Q = [1, 6, 4 / Math.max(0.03, m.max) * 0.1, 1.5], R = 1.2; let P = Q.map((v, i) => Q.map((_, j) => (i === j ? v : 0))), K = [0, 0, 0, 0];
  for (let it = 0; it < 4000; it++) {
    const PB = P.map(r => r.reduce((s, v, j) => s + v * B[j], 0)), den = R + PB.reduce((s, v, i) => s + v * B[i], 0), PA = P.map(r => [0, 1, 2, 3].map(j => r.reduce((s, v, k) => s + v * A[k][j], 0)));
    K = [0, 1, 2, 3].map(j => PB.reduce((s, v, i) => s + v * A[i][j], 0) / den);
    const N = [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => (i === j ? Q[i] : 0) + [0, 1, 2, 3].reduce((s, k) => s + A[k][i] * PA[k][j], 0) - [0, 1, 2, 3].reduce((s, k) => s + A[k][i] * PB[k], 0) * K[j]));
    P = N.map((r, i) => r.map((v, j) => (v + N[j][i]) / 2));
  }
  return K;
}
