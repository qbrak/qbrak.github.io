import { SURFACES, type Surface, type TowWorld } from '../engine/index.ts';
import type { TowScene } from '../render/scene.ts';
import { roofed } from '../walk/place.ts';
import { SnowLayer } from './layer.ts';
import { SNOW, type SnowLook } from './look.ts';
import { Powder } from './powder.ts';
import { Tracks, type Foot, type Wheel } from './tracks.ts';
import { WeatherField } from './weather-field.ts';

/** Metres each way that it covers around the player. Smaller than in a snow job, so that moving it along costs a phone less. */ const WIDE = 96;
/** With this much snow on the ramp it lies for real, and below the second value the painted snow is enough again. */ const FROM = 0.27, UNTIL = 0.2;
/** Friction on it: at best, and at worst where wheels have polished it to ice. Bare ice would stop a big tow, and nobody can salt this ramp. */ const GRIP = { most: 0.34, least: 0.2 }, ROLL = { packed: 0.013, snow: 0.018 };
/** Change in depth worth redrawing everything for when it melts, metres. */ const THAW = 0.004;
/** How deep the snow lies, metres, for the weather's own measure from 0 to 1. */ export const deepFor = (ramp: number) => Math.max(0, ramp - 0.1) * 0.15;

/**
 * Snow from ordinary weather, in jobs that are not about snow. It lies a few centimetres deep, and boots, cars, tugs and airplanes leave
 * their tracks in it. Tyres slide on it, more so where it has been packed and polished, but every job can still be done.
 */
export class WeatherSnow {
  layer: SnowLayer | null = null; private spot: Surface = { id: 'snow', name: 'Snow', mu: GRIP.most, rolling: 0.016, slide: 0.9 };
  /** What tyres find on it, from place to place. Past its edge it lies untouched, and under a roof it is dry. */
  /** The same snow in the new model, which stands apart from the game. Grip comes from it; the picture still comes from `layer`. */ model: WeatherField | null = null; private here = { x: 0, z: 0 };
  /** What tyres find on it, from place to place. Away from the tracks it lies untouched, and under a roof it is dry. */
  readonly surface: Surface = { id: 'snow', name: 'Snow', mu: GRIP.most, rolling: 0.016, at: (x, z) => { const s = this.spot, M = this.model; s.mu = GRIP.most; s.rolling = ROLL.snow; s.slide = 0.9; if (!M) return s; const f = M.under(x, z); if (f.ground === 'bare') return SURFACES.dry; s.mu = Math.min(GRIP.most, Math.max(GRIP.least, f.mu)); s.rolling = ROLL.packed + (ROLL.snow - ROLL.packed) * Math.min(1, f.depth / 0.04); return s; } };
  private look: SnowLook | null = null; private powder: Powder | null = null; private tracks = new Tracks(); private lies = 0; private spots: { visible: boolean } | null = null;
  /** Call before every picture. `ramp` is how much snow the weather has laid, `on` whether this job may have it at all, `at` where the player is. */
  update(scene: TowScene, ramp: number, on: boolean, at: { x: number; z: number }) {
    /* A new job has thrown the old picture away. */ if (this.look && scene.snow !== this.look) this.forget(!scene.snow);
    if (!on || ramp < (this.layer ? UNTIL : FROM)) { if (this.layer) { scene.setSnow(null); this.forget(); } scene.lies = 0; return; }
    const deep = deepFor(ramp);
    if (!this.layer) {
      const o = scene.airport.position, X = o.x, Z = o.z, s = this.layer = new SnowLayer(at.x - WIDE / 2, at.z - WIDE / 2, WIDE, WIDE); s.fill({ powder: deep }); /* A job's hangar stands a little further back than the real one on the map, and snow lies right up to its door. */ const door = (x: number, z: number) => [-7, 0, 7].some(q => scene.covered(x + q, z - 4) || scene.covered(x + q, z - 9)); const dry = (x: number, z: number) => scene.covered(x, z) || roofed(x - X, z - Z) && !door(x, z); s.shelter(dry); this.model = new WeatherField((x, z) => !dry(x, z), deep); this.lies = deep;
      scene.setSnow(s, -1); this.look = scene.snow; SNOW.snowK.value.z = SNOW.snowK.value.w = 0; this.powder = new Powder(); this.look!.root.add(this.powder.mesh); const m = scene.airport.getObjectByName('spots'); if (m) { m.visible = false; this.spots = m; }
    }
    const more = deep - this.lies; if (more > 0) { this.layer.fall(more); this.model!.weather(more); this.lies = deep; } else if (more < -THAW) { this.layer.thaw(-more); this.model!.weather(more); this.lies = deep; } this.here.x = at.x; this.here.z = at.z;
    this.layer.follow(at.x, at.z); scene.lies = this.lies + 0.01;
  }
  /** Take it away, for a part of the game that draws its own ground. */ drop(scene: TowScene) { scene.lies = 0; if (this.look && scene.snow === this.look) scene.setSnow(null); if (this.layer) this.forget(!scene.snow); }
  /** Boots and wheels leave marks. */
  tread(dt: number, feet: Iterable<Foot>, wheels: Iterable<Wheel>) { if (!this.layer) return; /* Wheels are gone over twice, so they must be a list. */ const F = [...feet], W = [...wheels]; this.tracks.tread(this.layer, dt, F, W, this.powder, this.look!.crumbs); this.model!.tread(dt, F, W, this.here); if (dt > 0) { this.powder!.update(dt); this.look!.crumbs.update(dt, this.layer); } }
  /** `spots`: show the painted parking spots again, unless a snow job hides them too. */ private forget(spots = true) { this.layer = this.look = this.powder = null; this.model = null; this.tracks.clear(); if (this.spots && spots) this.spots.visible = true; this.spots = null; }
}

/** The tyres of the tug and of every airplane that moves. */
export function rolling(w: TowWorld): Wheel[] {
  const t = w.tug, out: Wheel[] = t.wheels.map((q, i) => ({ key: `t${i}`, ...t.body.world(q.at), wide: t.spec.wheelR * 0.62 + 0.04, load: q.load }));
  for (const a of w.aircraft) [a.nose, ...a.mains].forEach((q, i) => out.push({ key: `${a.id}${i}`, ...a.body.world(q.at), wide: a.spec.gear.mainR * 0.45, load: q.load, tread: 'grooves' })); return out;
}
