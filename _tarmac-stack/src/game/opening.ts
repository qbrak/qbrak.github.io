import type { TowScene } from '../render/scene.ts';
import type { Weather } from '../render/weather.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
type V3 = [number, number, number];
/** A view of the airport, in its own frame: x west, z north, y up. The camera drifts from `eye` by `drift` over `secs` and back, and always looks at `to`. */
interface Shot { eye: V3; to: V3; fov: number; /** For a screen that is taller than wide. */ tall: { eye: V3; to: V3; fov: number }; drift: V3; secs: number }
/** Where a walk begins, which way it looks (0 west, a quarter turn south) and what is said there. */
export interface Arrival { at: { x: number; z: number }; yaw: number; say: string }

/** The end of the day on the ramp: the driver on the tug, the lit windows behind, and the name on the roof. The world is that of the first job. */
export const EVENING = {
  hour: 18.45,
  shot: { eye: [4.9, 1.5, 33.8], to: [-5.5, 2, -8], fov: 46, tall: { eye: [5.2, 1.55, 35], to: [-11, 2.4, 0], fov: 66 }, drift: [-1, 0.25, -0.5], secs: 40 } as Shot,
  walk: { at: { x: -6.5, z: 3 }, yaw: Math.PI / 2 + 0.2, say: 'The lobby door is under the green awning.' } as Arrival,
  /** What can be tapped in the picture itself. */ tags: { tagtug: [0.2, 2.2, 26.6], tagdoor: [-9.3, 3.1, -12.8] } as Record<string, V3>,
};

interface Host { readonly game: { readonly scene: TowScene }; readonly weather: Weather; /** Start the job. */ play(): Promise<void>; /** Off to look around. */ visit(a: Arrival): Promise<void>; refresh(): void }

/** The first thing anybody sees: the jet center itself, a way into the next job, and a way in on foot. */
export class Opening {
  active = false; private t = 0; private busy = false; private readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private host: Host) {
    for (const id of ['play', 'tagtug']) $(id).onclick = () => void this.go('play', () => host.play());
    for (const id of ['visit', 'tagdoor']) $(id).onclick = () => void this.go('visit', () => host.visit(EVENING.walk));
    // The keys of the job are not for here. Enter plays, unless another button has the focus.
    addEventListener('keydown', e => { if (!this.active) return; e.stopPropagation(); if (/Enter$/.test(e.code) && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); $('play').click(); } }, true);
  }
  /** Show it. `job` is what Play starts. */
  open(job: string) { this.active = true; this.busy = false; this.t = 0; $('opening').hidden = false; document.body.classList.add('opening'); $('play').querySelector('span')!.textContent = job; this.host.weather.still(true, EVENING.hour); this.host.refresh(); }
  /** Leave by one of the two ways, behind a short dark moment, because the light and the place may change. */
  private async go(id: string, f: () => Promise<void>) {
    if (this.busy) return; this.busy = true; const b = $(id).querySelector('b')!, was = b.textContent, slow = setTimeout(() => { b.textContent = 'One moment'; }, 300), dark = $('dark'); dark.classList.add('on');
    await new Promise(r => setTimeout(r, 260)); try { await f(); } catch (e) { console.warn(e); this.busy = false; } finally { clearTimeout(slow); b.textContent = was; dark.classList.remove('on'); }
  }
  /** Gone. `light`: keep the hour it was shown at, for somebody who walks into the picture. */
  close(light = false) { if (!this.active) return; this.active = false; $('opening').hidden = true; document.body.classList.remove('opening'); this.host.game.scene.endVista(); if (!light) this.daylight(); }
  /** Back to the player's own time and weather. */ daylight() { this.host.weather.still(false); this.host.refresh(); }
  /** Set the camera, after the scene has moved. */
  frame(dt: number, time: number) {
    this.t += dt; const s = EVENING.shot, v = innerHeight > innerWidth ? s.tall : s, k = this.calm ? 0 : 0.5 - 0.5 * Math.cos(this.t / s.secs * Math.PI), S = this.host.game.scene, o = S.airport.position, e = v.eye.map((q, i) => q + s.drift[i] * k), [dx, dy, dz] = v.to.map((q, i) => q - e[i]);
    S.vista({ x: e[0] + o.x, y: e[1] + o.y, z: e[2] + o.z }, Math.atan2(-dz, dx), Math.atan2(dy, Math.hypot(dx, dz)), v.fov, time);
    for (const [id, t] of Object.entries(EVENING.tags)) { const b = $(id), q = S.project(t[0] + o.x, t[1] + o.y, t[2] + o.z); b.hidden = !q.front || q.x < 24 || q.x > innerWidth - 24; b.style.transform = `translate(${Math.round(q.x)}px,${Math.round(q.y)}px)`; }
  }
}
