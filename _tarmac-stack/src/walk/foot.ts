import { keepIn } from '../render/billings.ts';
import type { Mount } from './mount.ts';
import type { Host, Walk } from './walk.ts';

/**
 * Getting off the tug. The button shows whenever the tug and everything it could be holding stand still. This file is all that is loaded until
 * somebody presses it: the walk comes as a file of its own, and so do the rooms in the main building.
 */
export class Foot {
  walk: Walk | null = null; /** Shows the driver getting off and on. */ private mount: Mount | null = null; private busy = false; private still = 0; private last = 0; private shown = false;
  constructor(private host: Host, private button: HTMLElement, private say: (t: string) => void) { let mine = false; addEventListener('pointerdown', e => { mine = button.contains(e.target as Node); }, true);
    // The views fold away as soon as one is touched, and this button takes their place: the click that follows was meant for them.
    button.onclick = e => { if ((mine || e.detail === 0) && this.can && performance.now() > this.notBefore) void this.start(); }; }
  /** The views fold away by themselves after a few seconds, and this button comes back where they were: a tap that was on its way to a view must not get the driver off the tug. */ notBefore = 0;
  get active() { return !!this.walk?.active && !this.walk.away || !!this.mount?.active; }
  /** Back on the tug at once, after an error. */ end() { try { this.mount?.stop(); this.walk?.stop(); } catch (e) { console.warn(e); } }
  frame(dt: number, ms: number) {
    const m = this.mount, w = this.walk, on = !!m?.active; if (on) m!.frame(dt, ms); else w!.frame(dt, ms);
    // Where one hands over to the other, the new one sets the camera at once, or a single picture flashes by with the wrong lens.
    if (on && !m!.active && w?.active) w.frame(0, ms); else if (!on && m?.active) m.frame(0, ms);
  }
  /** The tug stands where one can walk: whoever got off anywhere else would find themselves back at the edge. */
  private get inside() { const o = this.host.scene.airport.position, p = this.host.world.tug.body.pos, x = p.x - o.x, z = p.z - o.z, q = keepIn(x, z); return q.x === x && q.z === z; }
  /** Nothing moves: not the tug, not an aircraft, and no pin is just going in. */
  private get can() { const h = this.host, w = h.world; return h.walkable && this.inside && !w.hooked?.aligning && Math.abs(w.tug.forwardSpeed) < 0.04 && Math.abs(w.tug.throttle) < 0.02 && w.aircraft.every(a => a.speed < 0.04); }
  /** Called every frame while driving. Standing for half a second brings the button up, so it does not flash by between two moves. */
  watch(ms: number) { const dt = Math.min(200, ms - this.last); this.last = ms; this.still = this.can ? this.still + dt : 0; this.show(this.still > 500 || this.busy); }
  private show(on: boolean) { if (on === this.shown) return; this.shown = on; this.button.hidden = !on; }
  /** Begin on foot somewhere else than at the tug, for somebody who came to look around. */
  async visit(at: { x: number; z: number }, yaw: number, say: string) { await this.fetch(); const w = this.walk!; w.start(at); w.place(at, yaw, 0.02); w.tell(say, 6); }
  private async fetch() { if (this.walk) return; const { together } = await import('./together.ts'); ({ walk: this.walk, mount: this.mount } = together(this.host)); }
  /** Fetch the walk and go. */
  async start() {
    if (this.busy || this.active) return; this.busy = true; const was = this.button.textContent; const slow = setTimeout(() => { this.button.textContent = 'One moment'; }, 250);
    try { await this.fetch(); if (this.can) { const w = this.walk!; if (!this.mount!.off(at => w.start(at))) w.start(); } }
    catch (e) { console.warn(e); this.say('That part of the game did not load. Check the connection and try again, or reload the page: your place is kept.'); } finally { clearTimeout(slow); this.button.textContent = was; this.busy = false; this.still = 0; this.show(false); }
  }
}
