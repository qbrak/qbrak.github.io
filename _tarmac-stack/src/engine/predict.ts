import { wrap } from './math.ts';
import { headX } from './airframe.ts';
import type { Towbar } from './towbar.ts';
import type { Pose } from './vehicles.ts';

/** One frame of the hooked rig rolling without slip: aircraft, nose gear angle and tug heading. */
export interface RigState { aircraft: Pose; steer: number; tugYaw: number }
/**
 * Rolls a hooked rig forward on pure geometry, with the tug's steering held at `wheel` radians, or following it by distance.
 * `dir` is the tug's direction of travel. Stops early when the bar reaches its limit or the tug folds, unless `through`. Starts from where the rig is now, or `from` another state.
 */
export function predictPath(bar: Towbar, wheel: number | ((metres: number) => number), dir: 1 | -1, metres: number, step = 0.2, through = false, from?: RigState): RigState[] {
  const s = bar.tug.spec, a = bar.aircraft, L = headX(a.spec), Lb = bar.spec.length, r = bar.end * (s.length / 2 + 0.12) + s.wheelbase / 2, bend = (m: number) => Math.tan(typeof wheel === 'number' ? wheel : wheel(m)) / s.wheelbase;
  let { x, z, yaw: h } = from?.aircraft ?? a.pose, d = a.triangle ? 0 : from?.steer ?? a.steer, t = from?.tugYaw ?? bar.tug.body.yaw; const out: RigState[] = [{ aircraft: { x, z, yaw: h }, steer: d, tugYaw: t }];
  for (let i = step; i <= metres; i += step) {
    // Speed of the ring, from the tug: along its heading and across it.
    const v = dir, w = dir * bend(i), b = h + d, rel = t - b, along = v * Math.cos(rel) - w * r * Math.sin(rel), across = v * Math.sin(rel) + w * r * Math.cos(rel);
    let roll = along, turn: number;
    if (a.triangle) turn = across / (L + Lb); else { roll = along * Math.cos(d); turn = along * Math.sin(d) / L; d += (across / Lb - turn) * step; }
    x += Math.cos(h) * roll * step; z -= Math.sin(h) * roll * step; h += turn * step; t += w * step;
    const fold = Math.abs(wrap(t + (bar.end === 1 ? Math.PI : 0) - h - d));
    if (!through && (Math.abs(d) > bar.limit.max || fold > 1.3)) break;
    out.push({ aircraft: { x, z, yaw: h }, steer: d, tugYaw: t });
  }
  return out;
}
