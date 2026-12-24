import type { Host, Walk } from './walk.ts';

/**
 * Getting off the tug. The button shows whenever the tug and everything it could be holding stand still. This file is all that is loaded until
 * somebody presses it: the walk comes as a file of its own, and so do the rooms in the main building.
 */
export class Foot {
  walk: Walk | null = null; private busy = false; private still = 0; private last = 0; private shown = false;
  constructor(private host: Host, private button: HTMLElement, private say: (t: string) => void) { button.onclick = () => { if (this.can) void this.start(); }; }
  get active() { return !!this.walk?.active; }
  /** Back on the tug at once, after an error. */ end() { try { this.walk?.stop(); } catch (e) { console.warn(e); } }
  frame(dt: number, ms: number) { this.walk!.frame(dt, ms); }
  /** Nothing moves: not the tug, not an aircraft, and no pin is just going in. */
  private get can() { const h = this.host, w = h.world; return h.walkable && !w.hooked?.aligning && Math.abs(w.tug.forwardSpeed) < 0.04 && Math.abs(w.tug.throttle) < 0.02 && w.aircraft.every(a => a.speed < 0.04); }
  /** Called every frame while driving. Standing for half a second brings the button up, so it does not flash by between two moves. */
  watch(ms: number) { const dt = Math.min(200, ms - this.last); this.last = ms; this.still = this.can ? this.still + dt : 0; this.show(this.still > 500 || this.busy); }
  private show(on: boolean) { if (on === this.shown) return; this.shown = on; this.button.hidden = !on; }
  /** Fetch the walk and go. */
  async start() {
    if (this.busy || this.active) return; this.busy = true; const was = this.button.textContent; const slow = setTimeout(() => { this.button.textContent = 'One moment'; }, 250);
    try { if (!this.walk) { const { together } = await import('./together.ts'); this.walk = together(this.host); } if (this.can) this.walk.start(); }
    catch (e) { console.warn(e); this.say('That part of the game did not load. Check the connection and try again.'); } finally { clearTimeout(slow); this.button.textContent = was; this.busy = false; this.still = 0; this.show(false); }
  }
}
