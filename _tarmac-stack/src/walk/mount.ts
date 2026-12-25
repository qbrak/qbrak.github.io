import * as THREE from 'three';
import { heading } from '../engine/index.ts';
import { LANDS, STAND, STEPS } from '../render/climb.ts';
import { SITES } from '../render/billings.ts';
import { HEAD, block, box, footing, free, survey, type Block, type P } from './place.ts';
import { EYE, type Host } from './walk.ts';

interface Shot { eye: THREE.Vector3; yaw: number; pitch: number; fov: number }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (t: number) => { const q = Math.min(1, Math.max(0, t)); return q * q * (3 - 2 * q); };
/** Seconds: for the movement itself, and for the camera to come out to it or go back into the eyes. */
export const TAKES = { off: 2.3, on: 3.5 }, SWING = 0.7;
/** Where to watch from, as seen from the driver: turn to the left of straight ahead, then distance. The first with a clear view is used, best first: behind his left shoulder, so the eyes end up looking the same way as his. */
const SEATS = [[2.05, 3.5], [2.35, 3.5], [1.7, 3.5], [2.05, 2.6], [2.65, 3.3], [1.35, 3.4], [1.7, 2.5], [1, 3.3], [2.35, 2.2]];

/** Shows the driver getting off the tug, or back on. The job stands still, and a tap or a key skips it. The movement itself is in `render/climb.ts`. */
export class Mount {
  active = false; private dir: 1 | -1 = 1; private t = 0; private from: Shot | null = null; private shot!: Shot; private then: (() => void) | null = null; private sheet: HTMLElement | null = null; private keys = new AbortController(); private was = 0;
  constructor(private host: Host) {}
  /** A point beside the tug, in the airport's frame. */
  private beside(x: number, z: number): P { const { scene } = this.host, o = scene.airport.position, p = scene.seatFrame(V(x, 0, z)); return { x: p.x - o.x, z: p.z - o.z }; }
  private solid(tug: boolean): Block[] {
    const { scene, world } = this.host, o = scene.airport.position, t = world.tug.body, s = world.tug.spec, at = { x: o.x, z: o.z }, all = survey(world.aircraft, null, at, scene.standing, world.obstacles, scene.site === 'ramp' ? 0 : SITES[scene.site].take);
    if (world.door) all.push(...world.door.patches().filter(p => p.lo < HEAD).map(p => block(p.pts.map(q => ({ x: q.x - o.x, z: q.z - o.z }))))); if (tug) all.push(box(t.pos.x - o.x, t.pos.z - o.z, s.length, s.width, t.yaw)); return all;
  }
  /** Where the driver steps down, or with `on` where he stands to get on, or null when something is in the way there, or when the player has asked for less movement. */
  spot(on = false): P | null { /* The driver only learned to climb tugs. */ if (this.host.world.tug.spec.id === 'loader' || matchMedia('(prefers-reduced-motion: reduce)').matches) return null; const s = on ? this.host.scene.mounting : STAND, p = this.beside(s.x + 0.1, s.z); return free(p, this.solid(false)) ? p : null; }
  /** Off the tug, and then `then`. False when it cannot be shown. */
  off(then: (at: P) => void) { const p = this.spot(); if (!p) return false; this.host.scene.setWalk(true); const c = this.host.scene.camera, d = V(0, 0, 0.5).unproject(c).sub(c.position).normalize(); /* Straight down there is hardly a heading to read, so there it is the camera's own. */ if (d.y < -0.9) c.getWorldDirection(d); this.begin(1, { eye: c.position.clone(), yaw: Math.atan2(-d.z, d.x), pitch: Math.asin(d.y), fov: c.fov }, () => then(p)); return true; }
  /** Back on, starting from the walker's eyes, or from the shot itself. */
  on(from: Shot | null) { this.begin(-1, from, null); }
  private begin(dir: 1 | -1, from: Shot | null, then: (() => void) | null) {
    const { scene } = this.host; this.host.hold(true); this.active = true; this.dir = dir; this.from = from; this.then = then; this.t = 0; this.was = dir > 0 ? 0 : 1; document.body.classList.add('walking'); scene.driver.pov = scene.driver.far = false; scene.setWalk(true); this.shot = this.view();
    const e = this.sheet = document.createElement('div'); e.id = 'climb'; e.style.cssText = 'position:fixed;inset:0;z-index:1;touch-action:none'; document.body.append(e); this.keys = new AbortController(); const o = { signal: this.keys.signal }; e.addEventListener('pointerdown', () => this.skip(), o);
    for (const k of ['keydown', 'keyup'] as const) addEventListener(k, ev => { if (this.host.menuUp || ev.code === 'Escape') return; if (ev.metaKey || ev.ctrlKey || ev.altKey) return; ev.stopPropagation(); ev.preventDefault(); if (ev.type === 'keydown' && !ev.repeat) this.skip(); }, { ...o, capture: true });
  }
  /** A place for the camera from which nothing hides the driver. */
  private view(): Shot {
    const { scene, world } = this.host, o = scene.airport.position, tall = innerWidth < innerHeight, t = world.tug.body, mid = scene.seatFrame(V(0.1, 0.12, -0.42)), all = this.solid(false), a = { x: mid.x - o.x, z: mid.z - o.z }, fov = tall ? 52 : 40;
    const sees = (yaw: number, far: number) => { const f = heading(yaw); for (let d = 0.9; d <= far + 0.3; d += 0.2) if (!free({ x: a.x + f.x * d, z: a.z + f.z * d }, all, 0.2)) return false; return true; };
    const pick = SEATS.find(([turn, far]) => sees(t.yaw + turn, far)) ?? [2.05, 1.9], f = heading(t.yaw + pick[0]), eye = V(mid.x + f.x * pick[1], mid.y + 0.24 * pick[1], mid.z + f.z * pick[1]), d = mid.clone().sub(eye).normalize(); return { eye, yaw: Math.atan2(-d.z, d.x), pitch: Math.asin(d.y), fov };
  }
  /** What the walker sees, standing beside the tug. */
  private eyes(): Shot { const o = this.host.scene.airport.position, p = this.beside(STAND.x + 0.1, STAND.z); return { eye: V(p.x + o.x, footing(p.x, p.z) + o.y + EYE, p.z + o.z), yaw: this.host.world.tug.body.yaw, pitch: -0.16, fov: innerWidth < innerHeight ? 80 : 58 }; }
  private between(a: Shot, b: Shot, t: number): Shot { const e = ease(t); return { eye: a.eye.clone().lerp(b.eye, e), yaw: a.yaw + wrap(b.yaw - a.yaw) * e, pitch: a.pitch + (b.pitch - a.pitch) * e, fov: a.fov + (b.fov - a.fov) * e }; }
  /** From a camera high above or far behind: the tug stays in the picture all the way down. */
  private swoop(a: Shot, b: Shot, t: number): Shot {
    const s = this.host.scene, seat = s.seatFrame(V(0.1, 0.12, -0.42)), to = (q: Shot) => { const f = heading(q.yaw), c = Math.cos(q.pitch); return s.onLine(q.eye, V(f.x * c, Math.sin(q.pitch), f.z * c), seat); }, e = ease(t), q = this.between(a, b, t); if (a.eye.distanceTo(seat) < 6) return q;
    const d = to(a).lerp(to(b), e).sub(q.eye).normalize(); return { ...q, yaw: Math.atan2(-d.z, d.x), pitch: Math.asin(d.y) };
  }
  frame(dt: number, ms: number) {
    if (!this.active) return; const { scene, sound } = this.host, off = this.dir > 0; this.t += dt;
    // The camera is still on its way when the movement begins.
    const takes = off ? TAKES.off : TAKES.on, lead = this.from ? off ? 0.45 : 0.4 : 0.35, k = Math.min(1, Math.max(0, (this.t - lead) / takes)), run = k + 0.35 * (ease(k) - k), u = off ? run : 1 - run, now = this.from && this.t < SWING + 0.2 ? this.swoop(this.from, this.shot, this.t / (SWING + 0.2)) : this.shot, home = lead + takes;
    const end = off ? this.between(now, this.eyes(), (this.t - home + 0.15) / SWING) : now; scene.climb(u, dt, !off); const crossed = (at: number) => (this.was - at) * (u - at) < 0; for (const at of off ? [LANDS.L, LANDS.R] : [1 - STEPS.R, 1 - STEPS.L]) if (crossed(at)) sound.boot(!off); this.was = u;
    scene.driver.pov = end.eye.distanceTo(scene.seatFrame(scene.driver.eye)) < 0.55; scene.walkView(end.eye, end.yaw, end.pitch, 0, end.fov, ms / 1000);
    if (this.t >= home + (off ? SWING - 0.15 : 0)) this.finish();
  }
  /** Straight to the end of it. */ private skip() { if (this.t > 0.15) this.finish(); }
  private finish() { const then = this.then, on = this.dir < 0, c = this.host.scene.camera, fov = c.fov; if (on) this.host.scene.handOver(); this.stop(); if (on) { c.fov = fov; c.updateProjectionMatrix(); } then?.(); }
  /** Over at once, with the driver back in the seat. */
  stop() { if (!this.active) return; const { scene } = this.host; this.active = false; this.then = null; this.keys.abort(); this.sheet?.remove(); this.sheet = null; document.body.classList.remove('walking'); scene.climbOver(); scene.setWalk(false); scene.endWalk(); this.host.hold(false); }
}
