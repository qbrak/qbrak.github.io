/** Drives the real physics along planned paths, like a careful player: same tug, gears, bar and pins. Used to prove a rush call can be done. */
import { SLICK, under, AIRCRAFT, clamp, headX, rad, tugPoseFor, wrap, type Aircraft, type Pose, type Towbar, type TowWorld, type WorldEvent } from '../../src/engine/index.ts';
import type { Node } from './plan.ts';

/** Splits a planned path where it changes direction, and samples it every 0.2 m. */
export function legs(path: Node[], L: number): { dir: 1 | -1; pts: Node[] }[] {
  const out: { dir: 1 | -1; pts: Node[] }[] = [];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], dir = b.dir as 1 | -1; let leg = out[out.length - 1]; if (!leg || leg.dir !== dir) out.push(leg = { dir, pts: [{ ...a, dir }] });
    const n = 6, s = Math.hypot(b.x - a.x, b.z - a.z); for (let k = 1; k <= n; k++) { const u = k / n, y = a.yaw + wrap(b.yaw - a.yaw) * u, m = a.yaw + wrap(b.yaw - a.yaw) * u / 2, q = Math.hypot(b.x - a.x, b.z - a.z); void s; void q; leg.pts.push({ x: a.x + (b.x - a.x) * u + 0 * m, z: a.z + (b.z - a.z) * u, yaw: y, d: a.d + (b.d - a.d) * u, dir }); }
  } void L; return out;
}
export const reversed = (path: Node[]): Node[] => { const r = [...path].reverse(); return r.map((n, i) => ({ ...n, dir: i ? -(r[i - 1].dir || 1) : 0 })); };
export interface Log { events: WorldEvent[]; time: number; why?: string }
const DT = 1 / 240;
/**
 * The robot keeps its own simpler steering law, which the stored proofs were driven with. Pushing an aircraft back is steering a trailer backwards twice over: left alone, the bar folds. This is the reflex a practised
 * driver has. It answers with the tug's wheel angle that swings the nose wheel towards `goal` and holds it there.
 * `d` is the nose wheel angle, `fold` the angle between bar and tug, all in radians. `dir` is 1 when pushing, -1 when pulling.
 */
function steadyWheel(bar: Towbar, goal: number, d: number, fold: number, dir: 1 | -1 = 1) {
  const s = bar.tug.spec, L = headX(bar.aircraft.spec), W = rad(s.maxSteer), turn = -dir * bar.end * Math.cos(fold) * Math.sin(d) / L, rate = clamp((goal - d) * 0.7, -0.3, 0.3);
  const f = Math.asin(clamp((rate + turn) * bar.spec.length * dir * bar.end, -0.75, 0.75)); return clamp(Math.atan((turn + rate - (dir === 1 ? 0.9 : 0.6) * (f - fold)) * s.wheelbase * dir), -W, W);
}
export class Bot {
  /** Keep the tug braked while the bar is drawn in, and wait longer. Steadier when hooking a heavy one at a sharp angle. */ holds = false;
  log: Log = { events: [], time: 0 }; onStep: (() => void) | null = null;
  constructor(readonly w: TowWorld, /** Pedal strength from the menu, 1 is the default. */ readonly pace = 1) { w.tug.pace = pace; w.tug.pickUp = 0.28 * pace; }
  /** Moves time on. The browser ride swaps this for whole game frames. */ advance: (s: number) => void = s => { for (let i = 0; i < s / DT; i++) this.w.step(); };
  private run(s: number) { this.advance(s); this.log.time += s; this.log.events.push(...this.w.drainEvents()); this.onStep?.(); }
  /** Moves time on for another driver. */
  tick(s: number) { this.run(s); }
  /** Wheels that spin on snow do not steer, so the foot comes off a little until they hold. */ private ease(goal: number, steer: number, dt: number) { const t = this.w.tug; t.brake = 0; if (t.sliding > 0.4 && t.spinning) goal = Math.sign(goal) * Math.max(0.25, Math.abs(t.throttle) - dt); t.throttle = t.throttle * goal < 0 ? 0 : t.throttle + clamp(goal - t.throttle, -2.5 * dt, 0.6 * dt); t.steer += clamp(steer - t.steer, -1.5 * dt, 1.5 * dt); }
  /** On snow and ice. Then it drives as the game tells a player to: slower, off the pedal earlier, and off the brake when the wheels lock. */
  private get slick() { const t = this.w.tug; return under(this.w.surface, t.body, t.wheels[0]).mu < SLICK; }
  private brake(most: number, step = most) { const t = this.w.tug; t.throttle = 0; t.brake = t.locked ? 0.05 : Math.min(most, t.brake + step); }
  stop() { const t = this.w.tug; for (let i = 0; i < 60; i++) { this.brake(0.4, 0.06); this.run(0.1); if (Math.abs(t.forwardSpeed) < 0.02 && i > 3) break; } this.run(0.3); }
  /** Track a path with the aircraft on the bar. Looks ahead with the same rolling model as the guide lines in the game. */
  tow(a: Aircraft, path: Node[], tol = 3, again = 4): boolean {
    // A push that starts from a crooked bar needs a short pull first, like a driver would do.
    for (const leg of legs(path, 0)) {
      for (let k = 0; ; k++) {
        if (this.leg(a, leg, leg.dir === 1 ? tol : 0.9)) break; if (leg.dir === 1 || k >= again || !this.w.bars.get(a.id)!.hooked) return false; this.stop();
        const p = a.pose, i = leg.pts.reduce((b, q, j) => ((q.x - p.x) ** 2 + (q.z - p.z) ** 2 < (leg.pts[b].x - p.x) ** 2 + (leg.pts[b].z - p.z) ** 2 ? j : b), 0), s0 = leg.pts[0], lead = Array.from({ length: 30 }, (_, j) => ({ x: s0.x + Math.cos(s0.yaw) * j * 0.2, z: s0.z - Math.sin(s0.yaw) * j * 0.2, yaw: s0.yaw, d: 0, dir: 1 })), back = [...leg.pts.slice(0, i + 1).reverse().map(q => ({ ...q, dir: 1 })), ...lead].slice(0, 45);
        this.log.why = undefined; this.retries++; if (!this.leg(a, { dir: 1, pts: back }, 5)) return false; if (i < 45) { const j = back.slice(i + 1).reverse().map(q => ({ ...q, dir: -1 })); leg.pts = [...j, ...leg.pts]; }
      }
    } return true;
  }
  retries = 0;
  private leg(a: Aircraft, leg: { dir: 1 | -1; pts: Node[] }, tol: number): boolean {
    const w = this.w, bar = w.bars.get(a.id)!, tug = w.tug, L = headX(a.spec), Lb = a.spec.towbar.length, r = bar.end * (tug.spec.length / 2 + 0.12) + tug.spec.wheelbase / 2, wb = tug.spec.wheelbase, W = rad(tug.spec.maxSteer), lim = rad(a.spec.maxTowAngle);
    {
      const pull = leg.dir === 1, td = (pull ? -1 : 1) as 1 | -1, P = leg.pts, S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z)); const total = S[S.length - 1]; let at = 0, last = 0, stuck = 0, tick = 0, wheel = 0, want = 0; const turn0 = bar.end === 1 ? Math.PI : 0, knots = [0, 0, 0, 0, 0];
      // The driver's reflex: swing the bar towards the wanted nose wheel angle by folding the tug the right way. It keeps a push stable.
      const law = (goal: number, d: number, fold: number) => steadyWheel(bar, goal, d, fold, td);
      const near = (x: number, z: number, from: number) => { let b = from, m = Infinity; for (let i = Math.max(0, from - 2); i < Math.min(P.length, from + 14); i++) { const q = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (q < m) { m = q; b = i; } } return b; };
      tug.gear = 1; for (;;) {
        const p = a.pose; at = near(p.x, p.z, at); const left = total - S[at], e = P[at]; if (at >= P.length - 1 || left < 0.12) break;
        const off = Math.hypot(p.x - e.x, p.z - e.z); if (off > tol) { this.log.why = `${a.id} ${off.toFixed(2)} m off its path`; return false; } if (!bar.hooked) { this.log.why = `${a.id} lost its pin`; return false; }
        if (S[at] > last + 0.02) { last = S[at]; stuck = 0; } else if (++stuck > 250) { this.log.why = `${a.id} stuck`; return false; }
        if (tick++ % 2 === 0) { // Choose the wheel angle whose rollout stays closest to the path.
          const H = Math.min(9, 3.5 + a.spec.wheelbase + Lb), st = 0.3, KN = H / knots.length, D = lim * 0.8, cost = () => {
            let { x, z, yaw: h } = p, d = a.steer, t = tug.body.yaw, wh = tug.steerAngle, c = 0, k = at;
            for (let s = 0; s < H; s += st) { const goal = law(knots[Math.min(knots.length - 1, Math.floor(s / KN))], d, wrap(h + d - t - turn0)); wh += clamp(goal - wh, -0.5, 0.5); const dir = td, om = dir * Math.tan(wh) / wb, b = h + d, rel = t - b, along = dir * Math.cos(rel) - om * r * Math.sin(rel), across = dir * Math.sin(rel) + om * r * Math.cos(rel), roll = along * Math.cos(d), turn = along * Math.sin(d) / L; d += (across / Lb - turn) * st; x += Math.cos(h) * roll * st; z -= Math.sin(h) * roll * st; h += turn * st; t += om * st;
              k = near(x, z, k); const q = P[k], fold = Math.abs(wrap(t + (bar.end === 1 ? Math.PI : 0) - h - d)); const nx = -(-Math.sin(q.yaw)), nz = Math.cos(q.yaw), lat = (x - q.x) * nx + (z - q.z) * nz, over = Math.abs(d) - lim * 0.85;
              c += lat * lat * 6 + wrap(h - q.yaw) ** 2 * 30 * Math.max(1, L / 4) + (d - q.d) ** 2 * 1.2 + (fold > 0.9 ? (fold - 0.9) ** 2 * 60 : 0) + (over > 0 ? over * over * 4000 + 2 : 0) + rel * 0; }
            for (let k = 1; k < knots.length; k++) c += 0.03 * (knots[k] - knots[k - 1]) ** 2; return c + 0; };
          let best = cost(); if (tick === 1 || /* Lost: it looks at every way of turning the wheel again, not only at small changes. */ off > 0.5 && tick % 10 === 1) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const old = knots.slice(); knots.fill(j / 4 * D); knots[0] = knots[1] = i / 4 * D; const c = cost(); if (c < best) best = c; else knots.splice(0, 9, ...old); }
          for (const g of [D / 3, D / 8, D / 24, D / 64]) for (let rep = 0; rep < 2; rep++) for (let k = 0; k < knots.length; k++) for (const u of [g, -g]) { const o = knots[k]; knots[k] = clamp(o + u, -D, D); const c = cost(); if (c < best - 1e-9) best = c; else knots[k] = o; } want = knots[0];
        }
        wheel = law(want, a.steer, bar.tugAngle);
        const heavy = a.mass > 9000, small = lim < rad(20), top = (small ? 0.75 : heavy ? 0.9 : 1.05) * Math.min(1.3, this.pace); if (tug.gear === 1 && !heavy && S[at] > 1.5 && left > 5 && td > 0) tug.gear = 2; const bend = Math.abs(a.steer - 0) > lim * 0.6 ? 0.6 : 1;
        const v = Math.min(S[at] < 0.3 ? 0.16 : 9, top * bend * (this.slick ? 0.75 : 1), 0.12 + left * (this.slick ? 0.2 : 0.35)); tug.speedLimit = Math.max(0.12, v); this.ease(td, wheel / W, 0.1); this.run(0.1);
      }
      this.stop();
    } return true;
  }
  /** Drive the bare tug along a path of its middle: aim the rear axle at a point a little further on, slowly in bends. */
  drive(path: Node[], fine: Pose): boolean {
    void fine; const tug = this.w.tug, W = rad(tug.spec.maxSteer), wb = tug.spec.wheelbase, rear = (p: { x: number; z: number; yaw: number }) => ({ x: p.x - Math.cos(p.yaw) * wb / 2, z: p.z + Math.sin(p.yaw) * wb / 2 });
    for (const leg of legs(path, 0)) {
      const P = leg.pts.map(rear), S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z)); const total = S[S.length - 1]; let at = 0, last = -1, stuck = 0;
      for (;;) {
        const b = tug.body, me = rear({ x: b.pos.x, z: b.pos.z, yaw: b.yaw }); let m = Infinity; for (let i = at, e = Math.min(P.length, at + 16); i < e; i++) { const d = (P[i].x - me.x) ** 2 + (P[i].z - me.z) ** 2; if (d < m) { m = d; at = i; } }
        const left = total - S[at], v = Math.abs(tug.forwardSpeed); if (left < 0.12 + v * v * 0.5) break; if (S[at] > last + 0.02) { last = S[at]; stuck = 0; } else if (++stuck > 150) { this.log.why = 'tug stuck'; return false; }
        const ahead = 1 + v * 0.5; let k = at; while (k < P.length - 1 && S[k] - S[at] < ahead) k++; let g: { x: number; z: number } = P[k]; const short = ahead - (S[k] - S[at]); if (short > 0) { const q = leg.pts[P.length - 1], n = short * leg.dir; g = { x: g.x + Math.cos(q.yaw) * n, z: g.z - Math.sin(q.yaw) * n }; }
        const dx = g.x - me.x, dz = g.z - me.z, L = Math.max(0.5, Math.hypot(dx, dz)), a = wrap(Math.atan2(-dz, dx) - b.yaw - (leg.dir === 1 ? 0 : Math.PI)), want = Math.atan(2 * wb * Math.sin(a) / L) * leg.dir; let bend = Math.abs(want); for (let i = at; i < P.length - 1 && S[i] - S[at] < 3; i++) bend = Math.max(bend, Math.abs(leg.pts[i].d ?? 0));
        tug.gear = leg.dir < 0 ? 1 : left > 8 && bend < 0.12 ? 3 : 2; tug.speedLimit = Math.max(0.25, Math.min((bend > 0.12 ? 0.9 : 2.2) * this.pace * (this.slick ? 0.7 : 1), 0.25 + left * (this.slick ? 0.2 : 0.35))); this.ease(leg.dir, clamp(want / W, -1, 1), 0.1); if (v > tug.speedLimit + 0.3) this.brake(0.3); this.run(0.1);
      } this.stop();
    } return true;
  }
  pinIn = (a: Aircraft): boolean => this.w.bars.get(a.id)!.hook(); unpin = () => this.w.unhook(); brakes = (a: Aircraft, on: boolean) => { a.parkingBrake = on; a.body.rb.wakeUp(); };
  /** Close the last bit to the bar and put the pin in, with the quick hook-up. */
  hook(a: Aircraft): boolean {
    const w = this.w, tug = w.tug, bar = w.bars.get(a.id)!; tug.gear = 1; tug.speedLimit = 0.3;
    // Line up on the bar itself: nose of the tug to its head, along its own direction. Too crooked at the end means back off and come again.
    for (let go = 0; go < 4; go++) {
      for (let i = 0; i < 300; i++) {
        const c = bar.check(1); if (c.ok && Math.abs(c.gap) < 0.22) break; if (c.gap < -0.12) break; tug.speedLimit = clamp(c.gap * (this.slick ? 0.2 : 0.3), 0.16, 0.7); if (tug.forwardSpeed > tug.speedLimit + 0.1) this.brake(0.4);
        const B = tug.body, line = tugPoseFor(a.spec, tug.spec, a.pose, a.steer, 1), off = (B.pos.x - line.x) * Math.sin(line.yaw) + (B.pos.z - line.z) * Math.cos(line.yaw), turn = wrap(line.yaw + clamp(off * 0.9, -0.5, 0.5) - B.yaw); if (tug.forwardSpeed <= tug.speedLimit + 0.1) this.ease(0.6, clamp(turn * 2.2, -1, 1), 0.1); this.run(0.1);
      } this.stop(); if (bar.check(1).ok && (go === 3 || Math.abs(bar.tugAngle) < rad(6))) break; this.back(a, 6);
    }
    this.stop(); if (!bar.check(1).ok || !this.pinIn(a)) { this.log.why = `could not hook ${a.id}: ${JSON.stringify(bar.check(1))}`; return false; } if (!this.holds) tug.brake = 0; this.run(1.5); for (let i = 0; i < (this.holds ? 60 : 30) && bar.aligning; i++) this.run(0.1); this.brakes(a, false); this.run(0.5); return true;
  }
  /** Back away along the line of the bar, taking out the angle and the distance off that line. */
  private back(a: Aircraft, m: number) {
    const t = this.w.tug, B = t.body, line = tugPoseFor(a.spec, t.spec, a.pose, a.steer, 1), x = B.pos.x, z = B.pos.z; t.gear = 1; t.speedLimit = 0.8;
    for (let i = 0; i < 120 && Math.hypot(B.pos.x - x, B.pos.z - z) < m; i++) { const off = (B.pos.x - line.x) * Math.sin(line.yaw) + (B.pos.z - line.z) * Math.cos(line.yaw), turn = wrap(line.yaw - clamp(off * 0.6, -0.4, 0.4) - B.yaw); this.ease(-1, clamp(-turn * 2.2, -1, 1), 0.1); this.run(0.1); } this.stop();
  }
  drop(a: Aircraft) { this.stop(); this.brakes(a, true); this.run(0.8); this.unpin(); this.run(0.5); this.off(2.4); }
  /** Back straight away from the bar. */
  private off(m: number) { const t = this.w.tug, x = t.body.pos.x, z = t.body.pos.z; t.gear = 1; t.speedLimit = 0.9; for (let i = 0; i < 80 && Math.hypot(t.body.pos.x - x, t.body.pos.z - z) < m; i++) { this.ease(-1, 0, 0.1); this.run(0.1); } this.stop(); }
  /** Where the tug should be before it hooks up. */
  static before(type: string, tug: TowWorld['tug']['spec'], p: Pose, steer: number, back = 4.5): Pose { const q = tugPoseFor(AIRCRAFT[type], tug, p, steer, 1); return { x: q.x - Math.cos(q.yaw) * back, z: q.z + Math.sin(q.yaw) * back, yaw: q.yaw }; }
}
