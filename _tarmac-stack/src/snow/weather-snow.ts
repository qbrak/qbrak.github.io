import { SURFACES, type Surface, type TowWorld } from '../engine/index.ts';
import type { TowScene } from '../render/scene.ts';
import { roofed } from '../walk/place.ts';
import { SNOW, type SnowLook } from './look.ts';
import { deposit } from '../snowpack/index.ts';
import { PlaneSnow } from './planes.ts';
import { Powder } from './powder.ts';
import { FieldSheet } from './sheet.ts';
import { Tracks, type Foot, type Wheel } from './tracks.ts';
import { WeatherField } from './weather-field.ts';

/** Metres each way that it covers around the player. Smaller than in a snow job, so that moving it along costs a phone less. */ const WIDE = 96;
/** With this much snow on the ramp it lies for real, and below the second value the painted snow is enough again. */ const FROM = 0.27, UNTIL = 0.2;
/** Friction on it: at best, and at worst where wheels have polished it to ice. Bare ice would stop a big tow, and nobody can salt this ramp. */ const GRIP = { most: 0.3, least: 0.18, /** Ramp tugs have hard tyres with little tread: their share of what a car would hold. */ hard: 0.86 }, ROLL = { packed: 0.013, snow: 0.018 };
/** kg in a cubic metre of what falls off an airplane. */ const SHAKEN = 65;
/** Change in depth worth redrawing everything for when it melts, metres. */ const THAW = 0.004;
/** How deep the snow lies, metres, for the weather's own measure from 0 to 1. */ export const deepFor = (ramp: number) => Math.max(0, ramp - 0.1) * 0.15;

/**
 * Snow from ordinary weather, in jobs that are not about snow. It lies a few centimetres deep, and boots, cars, tugs and airplanes leave
 * their tracks in it. Tyres slide on it, more so where it has been packed and polished, but every job can still be done.
 */
export class WeatherSnow {
  /** What is drawn: a copy of the model round the player. */ layer: FieldSheet | null = null; private spot: Surface = { id: 'snow', name: 'Snow', mu: GRIP.most, rolling: 0.016, slide: 0.9 };
  /** The snow itself. */ model: WeatherField | null = null; private here = { x: 0, z: 0 };
  /** What tyres find on it, from place to place. Away from the tracks it lies untouched, and under a roof it is dry. */
  readonly surface: Surface = { id: 'snow', name: 'Snow', mu: GRIP.most, rolling: 0.016, at: (x, z) => { const s = this.spot, M = this.model; s.mu = GRIP.most; s.rolling = ROLL.snow; s.slide = 0.9; if (!M) return s; const f = M.under(x, z); if (f.ground === 'bare') return SURFACES.dry; s.mu = Math.min(GRIP.most, Math.max(GRIP.least, f.mu * GRIP.hard)); s.rolling = ROLL.packed + (ROLL.snow - ROLL.packed) * Math.min(1, f.depth / 0.04); return s; } };
  private look: SnowLook | null = null; private powder: Powder | null = null; private tracks = new Tracks(); private lies = 0; private spots: { visible: boolean } | null = null;
  /** Call before every picture. `ramp` is how much snow the weather has laid, `on` whether this job may have it at all, `at` where the player is. */
  update(scene: TowScene, ramp: number, on: boolean, at: { x: number; z: number }, /** Metres that fell on top of that. */ extra = 0) {
    /* A new job has thrown the old picture away. */ if (this.look && scene.snow !== this.look) this.forget(!scene.snow);
    if (!on || ramp < (this.layer ? UNTIL : FROM)) { if (this.layer) { scene.setSnow(null); this.forget(); } scene.lies = 0; return; }
    const deep = deepFor(ramp) + extra;
    if (!this.layer) {
      const o = scene.airport.position, X = o.x, Z = o.z; /* A job's hangar stands a little further back than the real one on the map, and snow lies right up to its door. */ const door = (x: number, z: number) => [-7, 0, 7].some(q => scene.covered(x + q, z - 4) || scene.covered(x + q, z - 9)); const dry = (x: number, z: number) => scene.covered(x, z) || roofed(x - X, z - Z) && !door(x, z); this.model = new WeatherField((x, z) => !dry(x, z), deep); const s = this.layer = new FieldSheet(this.model.field, at.x, at.z, WIDE); s.shelter(dry); s.sync(); this.lies = deep;
      scene.setSnow(s, -1); this.look = scene.snow; SNOW.snowK.value.z = SNOW.snowK.value.w = 0; this.powder = new Powder(); this.look!.root.add(this.powder.mesh); const m = scene.airport.getObjectByName('spots'); if (m) { m.visible = false; this.spots = m; }
    }
    const more = deep - this.lies; if (more > 0 || more < -THAW) { this.layer.fall(Math.max(0, more)); this.model!.weather(more); if (more > 0) this.planes?.fall(more * 100); else this.planes?.thaw(-more * 100); this.lies = deep; } this.here.x = at.x; this.here.z = at.z;
    this.layer.follow(at.x, at.z); scene.lies = this.lies + 0.01;
  }
  /** Take it away, for a part of the game that draws its own ground. */ drop(scene: TowScene) { scene.lies = 0; if (this.look && scene.snow === this.look) scene.setSnow(null); if (this.layer) this.forget(!scene.snow); }
  /** Boots and wheels leave marks. */
  tread(dt: number, feet: Iterable<Foot>, wheels: Iterable<Wheel>) { if (!this.layer) return; /* Wheels are gone over twice, so they must be a list. */ const F = [...feet], W = [...wheels]; this.tracks.tread(this.layer, dt, F, W, this.powder, this.look!.crumbs); this.model!.tread(dt, F, W, this.here); if (dt > 0) { this.powder!.update(dt); this.look!.crumbs.update(dt, this.layer); } }
  /** Snow with depth on the aircraft of the job: what falls stays on them, and a jerk shakes some of it off. */ private planes: PlaneSnow | null = null; private speeds = new Map<string, number>(); private rest = new Map<string, number>();
  coat(scene: TowScene, w: TowWorld, dt: number, /** Is there snow in the air, or was there just now? */ snowing: boolean) {
    const M = this.model; if (!M || !this.planes && !snowing) return; const P = this.planes ??= new PlaneSnow([]);
    for (const a of w.aircraft) {
      const p = a.pose, out = !scene.covered(p.x, p.z); if (!P.of(a.id)) { P.add(a.id, a.spec, out ? Math.min(9, this.lies * 60) : 0); scene.coat(a.id, P); } P.outside(a.id, out);
      const now = a.speed, was = this.speeds.get(a.id) ?? now, soft = was + (now - was) * Math.min(1, dt * 12), wait = (this.rest.get(a.id) ?? 0) - dt, g = Math.abs(now - was) * 12 / 9.81; this.speeds.set(a.id, soft); this.rest.set(a.id, wait); if (dt <= 0 || wait > 0 || g < 0.12) continue; this.rest.set(a.id, 0.6);
      for (const q of P.shake(a.id, g)) { const p = a.body.world(q); deposit(M.field, p.x, p.z, 0.7, q.volume * SHAKEN); for (let i = 0; i < 4; i++) this.powder?.puff(p.x + Math.random() - 0.5, p.y * (0.3 + 0.7 * Math.random()), p.z + Math.random() - 0.5, Math.random() - 0.5, -0.8 * Math.random(), Math.random() - 0.5, 0.5 + 0.4 * Math.random()); this.powder?.clumps(9, p.x, p.y, p.z, 0, 0, 0, 1.2, 0.8); }
    }
    P.step();
  }
  /** `spots`: show the painted parking spots again, unless a snow job hides them too. */ private forget(spots = true) { this.layer = this.look = this.powder = this.planes = null; this.model = null; this.speeds.clear(); this.rest.clear(); this.tracks.clear(); if (this.spots && spots) this.spots.visible = true; this.spots = null; }
}

/** The tyres of the tug and of every airplane that moves. `dt` is the time since the last picture, for how far a locked or spinning wheel slid. */
export function rolling(w: TowWorld, dt = 0): Wheel[] {
  const t = w.tug, out: Wheel[] = t.wheels.map((q, i) => ({ key: `t${i}`, ...t.body.world(q.at), wide: t.spec.wheelR * 0.62 + 0.04, load: q.load, ...(q.grip?.loose && { slip: q.grip.slid * dt, yaw: t.body.yaw + q.steer }) }));
  for (const a of w.aircraft) [a.nose, ...a.mains].forEach((q, i) => out.push({ key: `${a.id}${i}`, ...a.body.world(q.at), wide: a.spec.gear.mainR * 0.45, load: q.load, tread: 'grooves' })); return out;
}
