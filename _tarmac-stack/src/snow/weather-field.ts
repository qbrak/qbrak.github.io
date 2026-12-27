/**
 * The game's side of the new snow model (`src/snowpack`) for snow from ordinary weather: it turns the game's wheels and
 * boots into tyres and steps, and the snow under a wheel into a surface for the towing physics.
 * For now it runs beside the old `SnowLayer`, which is still what is drawn. Grip comes from here.
 */
import { column, footing, SnowField, step, Tyre, type Footing, type Watcher } from '../snowpack/index.ts';
import type { Foot, Wheel } from './tracks.ts';

/** Length of a tyre's contact patch for working out its pressure, metres, and the pressures a tyre can have, pascals. */ const PATCH = 0.22, PRESSURE = { least: 60000, most: 900000 };
/** Tiles kept before the far ones are let go, and how near they must be to stay, metres. */ const TILES = 2500, NEAR = 160;

export class WeatherField {
  readonly field: SnowField; /** Hears of every wheel and boot that marks the snow, for drawing finer detail than the model holds. */ watch: Watcher | null = null;
  private tyres = new Map<string, Tyre>(); private feet = new Map<string, { x: number; z: number; side: number }>(); private col = column(); private foot: Footing = { mu: 0, rolling: 0, ground: 'bare' }; private relay: Watcher = t => this.watch?.(t);
  /** `open` is false under a roof. `deep` is the snow that lies at the start, metres. */
  constructor(open: (x: number, z: number) => boolean, deep: number) { this.field = new SnowField({ settleRate: 60 }, open); this.field.reset(deep); }
  /** The weather laid this many metres of fresh snow more (or, below zero, melted them). */
  weather(metres: number) { const kg = metres * this.field.p.fresh; if (kg > 0) this.field.fall(kg); else this.field.melt(-kg); }
  /** What a tyre finds at a point. The result is reused by the next call. */
  under(x: number, z: number): Footing & { depth: number } { const c = this.field.sample(x, z, this.col), f = footing(c, this.foot) as Footing & { depth: number }; f.depth = c.depth; return f; }
  /** One frame of boots and wheels, and of snow sliding. `at` is where the player is. */
  tread(dt: number, feet: Iterable<Foot>, wheels: Iterable<Wheel>, at?: { x: number; z: number }) {
    const F = this.field;
    for (const f of feet) {
      const p = this.feet.get(f.key);
      if (f.steps !== undefined) { if (p && p.side !== f.steps) step(F, f.x, f.z, Math.cos(f.yaw!), -Math.sin(f.yaw!), undefined, undefined, undefined, this.relay); this.feet.set(f.key, { x: f.x, z: f.z, side: f.steps }); continue; }
      if (!p) { this.feet.set(f.key, { x: f.x, z: f.z, side: 1 }); continue; }
      const dx = f.x - p.x, dz = f.z - p.z, l = Math.hypot(dx, dz); if (l < 0.66) continue; if (l < 2) step(F, f.x - dz / l * 0.11 * p.side, f.z + dx / l * 0.11 * p.side, dx / l, dz / l, undefined, undefined, undefined, this.relay); p.x = f.x; p.z = f.z; p.side = -p.side;
    }
    for (const q of wheels) { let t = this.tyres.get(q.key); if (!t) this.tyres.set(q.key, t = new Tyre(F, q.wide, this.relay)); const yaw = q.yaw; t.roll(q.x, q.z, Math.min(PRESSURE.most, Math.max(PRESSURE.least, q.load / (q.wide * PATCH))), q.slip ?? 0, yaw === undefined ? NaN : Math.cos(yaw), yaw === undefined ? NaN : -Math.sin(yaw)); }
    if (dt > 0) F.settle(dt); if (at && F.tileCount > TILES) F.forget(at.x, at.z, NEAR);
  }
}
