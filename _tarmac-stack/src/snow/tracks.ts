import type { Crumbs } from './crumbs.ts';
import type { SnowLayer, Tread } from './layer.ts';
import type { Powder } from './powder.ts';

/** Somebody's shoe or two. With `yaw` and `steps` it is a single shoe that is known: which way it points and how many times it has come down. Without them the steps are guessed from the way somebody goes. */
export interface Foot { key: string; x: number; z: number; yaw?: number; steps?: number }
/** A tyre: `wide` in metres, `load` in newtons. */
export interface Wheel { key: string; x: number; z: number; wide: number; load: number; tread?: Tread }

/** Lumps that roll off the ridge beside a rut, for so many metres of it. */
export function crumble(L: SnowLayer, crumbs: Crumbs, x: number, z: number, dx: number, dz: number, wide: number, l: number) {
  const r = Math.random; if (r() > l * 5) return; const s = r() < 0.5 ? -1 : 1, off = wide / 2 + 0.08 + 0.1 * r(), X = x - dz * s * off, Z = z + dx * s * off, deep = L.depthAt(X, Z); if (deep < 0.03) return; crumbs.drop(X, deep + 0.05, Z, -dz * s * (0.2 + 0.5 * r()), 0.3, dx * s * (0.2 + 0.5 * r()), (0.02 + 0.05 * r() ** 2) * Math.min(1.4, 0.6 + deep * 4));
}

/** Follows boots and wheels from frame to frame and leaves their marks in the snow. */
export class Tracks {
  private was = new Map<string, { x: number; z: number; side: number; far: number; dx?: number; dz?: number }>();
  clear() { this.was.clear(); }
  /** One frame. Wheels at some speed throw up `powder` and `crumbs`. */
  tread(L: SnowLayer, dt: number, feet: Iterable<Foot>, wheels: Iterable<Wheel>, powder: Powder | null = null, crumbs: Crumbs | null = null) {
    const S = this.was;
    for (const f of feet) {
      const p = S.get(f.key); if (f.steps !== undefined) { if (p && p.side !== f.steps) L.print(f.x, f.z, f.yaw!); S.set(f.key, { x: f.x, z: f.z, side: f.steps, far: 0 }); continue; }
      if (!p) { S.set(f.key, { x: f.x, z: f.z, side: 1, far: 0 }); continue; }
      const dx = f.x - p.x, dz = f.z - p.z, l = Math.hypot(dx, dz); if (l < 0.66) continue; /* Toes point a little outward. */ if (l < 2) L.print(f.x - dz / l * 0.11 * p.side, f.z + dx / l * 0.11 * p.side, Math.atan2(-dz, dx) - 0.12 * p.side); p.x = f.x; p.z = f.z; p.side = -p.side;
    }
    for (const q of wheels) {
      const p = S.get(q.key); if (!p) { S.set(q.key, { x: q.x, z: q.z, side: 1, far: 0 }); continue; }
      const dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz); if (l < 0.03) continue;
      if (l < 1.5) { L.press(p.x, p.z, q.x, q.z, q.wide, q.load, 0, dt, q.tread ?? 'blocks', p.far, p.dx === undefined ? 0 : (p.dx * dz - p.dz! * dx) / l / l * -1); p.dx = dx / l; p.dz = dz / l; if (crumbs) crumble(L, crumbs, q.x, q.z, p.dx, p.dz, q.wide, l); if (dt > 0 && powder) this.fling(L, powder, crumbs, q.x, q.z, dx / dt, dz / dt, dt); } p.x = q.x; p.z = q.z; p.far += l;
    }
    L.settle();
  }
  /** A wheel at some speed throws snow up behind it. */
  private fling(L: SnowLayer, powder: Powder, crumbs: Crumbs | null, x: number, z: number, vx: number, vz: number, dt: number) {
    const v = Math.min(12, Math.hypot(vx, vz)), r = Math.random; if (v < 1.2 || L.depthAt(x - vx / v * 0.4, z - vz / v * 0.4) + L.depthAt(x + vx / v * 0.4, z + vz / v * 0.4) < 0.03) return; const k = 0.12 * v;
    if (r() < dt * v * 0.8) powder.puff(x - vx / v * 0.4, 0.1, z - vz / v * 0.4, vx * 0.1 + r() - 0.5, 0.25 + k * 0.5 * r(), vz * 0.1 + r() - 0.5, 0.16 + 0.025 * v * r()); if (r() < dt * v * 0.5) crumbs?.drop(x, 0.2, z, vx * 0.3 + r() - 0.5, 0.8 + k * r(), vz * 0.3 + r() - 0.5, 0.03 + 0.06 * r());
  }
}
