import { clamp, wrap } from '../engine/index.ts';
import { CREW, loadCrowd } from '../crowd/asset.ts';
import { Crowd, look, type Look } from '../crowd/crowd.ts';
import type { Clip } from '../crowd/shape.ts';
import { CREW as WINDOW } from '../render/gfx/frame.ts';
import type * as THREE from 'three';

/** Somebody who works on the ramp: where they are and what they do. `lift` puts a bag on or off the belt. */
export interface Hand { x: number; z: number; yaw: number; signal: 'idle' | 'clear' | 'slow' | 'stop' | 'lift' }
/** Summer clothes on an airline ramp: a polo in one color, a vest, work trousers or shorts. The ones who signal have wands and ear defenders. */
const [LOU, WALT, CODY] = CREW, WEAR = { bag: '#1f2a3a', skin: 0.92, pattern: 'plain', vest: true } as const, LOOKS: Record<Who, Look> = {
  left: look(CODY, { ...WEAR, top: '#22344f', legs: '#2b2e33', hair: '#5b3d28', sleeve: 0.42, leg: 1, loose: 0, gear: true }), right: look(LOU, { ...WEAR, top: '#22344f', legs: '#23262b', hair: '#221b18', sleeve: 0.42, leg: 1, loose: 0, glasses: true, gear: true }),
  guide: look(WALT, { ...WEAR, top: '#22344f', legs: '#34373b', hair: '#aaa8a4', sleeve: 0.4, leg: 1, loose: 0, cap: true, gear: true }, 1.03), loader: look(CODY, { ...WEAR, top: '#22344f', legs: '#3a3c40', hair: '#2c211b', skin: 0.78, sleeve: 0.38, leg: 0.47, loose: 0, cap: true }, 1.05, 1.02),
};
export type Who = 'left' | 'right' | 'guide' | 'loader';
interface State { x: number; z: number; way: number; /** Along the body, m/s: negative walks backwards. */ v: number; /** Which way the feet go. */ body: number; t: number; now: Clip; was: Clip; mixed: number }
/** Seconds to go over from one movement to the next. */ const FADE = 0.3;

/** Draws the people who work on this airplane, in the same way as its passengers. */
export class RampCrew {
  readonly ready: Promise<THREE.Object3D | null>; private crowd: Crowd | null = null; private gone = false; private all = new Map<Who, State>();
  constructor() { this.ready = loadCrowd().then(a => { if (this.gone) return null; const c = this.crowd = new Crowd(a, CREW); c.root.name = 'ramp crew'; /* They are also seen from close by, in the windows. */ c.least = 1; c.root.traverse(o => o.layers.enable(WINDOW)); return c.root; }, () => null); }
  get here() { return !!this.crowd; }
  /** Once a frame. Whoever is left out is not drawn. */
  draw(cam: THREE.PerspectiveCamera, dt: number, people: Partial<Record<Who, Hand | null>>) {
    const c = this.crowd; if (!c) return; c.begin(cam);
    for (const who of Object.keys(LOOKS) as Who[]) {
      const h = people[who], L = LOOKS[who]; if (!h) { this.all.delete(who); continue; }
      let s = this.all.get(who); if (!s || Math.hypot(h.x - s.x, h.z - s.z) > 2) this.all.set(who, s = { x: h.x, z: h.z, way: h.yaw, v: 0, body: h.yaw, t: 0, now: 'stand', was: 'stand', mixed: 1 });
      if (dt > 0) {
        const dx = h.x - s.x, dz = h.z - s.z, d = Math.hypot(dx, dz); s.x = h.x; s.z = h.z; if (d / dt > 0.15) s.way = Math.atan2(-dz, dx);
        // The feet follow the way they go, forwards or backwards, and the head and wands come along.
        const back = Math.abs(wrap(s.way - h.yaw)) > 1.9, v = d / dt * (back ? -1 : 1); s.v += (v - s.v) * (1 - Math.exp(-9 * dt)); const moving = Math.abs(s.v) > 0.22, to = moving ? wrap(s.way + (back ? Math.PI : 0)) : h.yaw; s.body = wrap(s.body + clamp(wrap(to - s.body), -3.2 * dt, 3.2 * dt));
        const clip: Clip = h.signal === 'stop' ? 'stop' : h.signal === 'lift' ? 'lift' : h.signal === 'clear' ? (moving ? 'clear' : 'still') : h.signal === 'slow' ? (moving ? 'slow' : 'pat') : moving ? 'walk' : 'stand';
        if (clip !== s.now) { s.was = s.now; s.now = clip; s.mixed = 0; } s.mixed = Math.min(1, s.mixed + dt / FADE); s.t += clip === 'pat' ? dt * 1.1 : clip === 'lift' ? dt * 0.75 : s.v * dt / c.asset[L.body].cycle; s.t -= Math.floor(s.t);
      }
      if (s.mixed < 1) c.add(L, h.x, 0, h.z, s.body, c.row(L.body, s.was, s.t), c.row(L.body, s.now, s.t), s.mixed); else c.play(L, h.x, 0, h.z, s.body, s.now, s.t);
    } c.end();
  }
  /** Which way somebody faces now, for a picture from the front. */ facing(who: Who) { return this.all.get(who)?.body ?? 0; }
  dispose() { this.gone = true; this.crowd?.dispose(); }
}
