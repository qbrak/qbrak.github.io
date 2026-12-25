import { headX, heading, type Pose, type RigState, type Towbar } from '../engine/index.ts';

/**
 * The aircraft's way ahead, `metres` long. The rolled path stops where the bar reaches its limit, which in a hard turn is right under the
 * aircraft. Nobody drives on past that, they ease the wheel and keep the bend they have, so from there on the nose wheel is held as it stands.
 */
export function holdBend(bar: Towbar, path: RigState[], dir: 1 | -1, metres: number, step = 0.2): Pose[] {
  const out = path.map(q => q.aircraft), a = bar.aircraft, L = headX(a.spec), d = a.triangle ? 0 : path.at(-1)!.steer; let { x, z, yaw } = out.at(-1)!;
  // A tug in front faces the aircraft, so it drives forward to push.
  const roll = -dir * bar.end * Math.cos(d) * step, turn = -dir * bar.end * Math.sin(d) / L * step;
  for (let n = Math.floor(metres / step + 1e-6) + 1; out.length < n;) { const h = heading(yaw); x += h.x * roll; z += h.z * roll; yaw += turn; out.push({ x, z, yaw }); }
  return out;
}
