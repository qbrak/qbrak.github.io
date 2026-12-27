import { SURFACES, overhang, type Aircraft, type Pose, type TowWorld } from '../engine/index.ts';
import type { Level } from '../game/levels.ts';
import type { Sound } from '../game/sound.ts';
import type { TowScene } from '../render/scene.ts';
import type { Weather } from '../render/weather.ts';
import type { Walk } from '../walk/walk.ts';
import type { Practice, Tally } from './course.ts';
import { onStrip } from '../game/coach.ts';
import { Pilot } from './pilot.ts';

const say = (v: number) => (Math.abs(v) < 0.13 ? 'Steer straight.' : `Steer ${Math.abs(v) < 0.4 ? 'a little ' : Math.abs(v) > 0.75 ? 'hard ' : ''}${v > 0 ? 'left' : 'right'}.`);

/** The same with an aircraft on the bar, by the place on the steering line, so that "a little" is as much as people give when they read it. */
const sayTow = (v: number) => { const s = Math.abs(onStrip(v)); return `Steer ${s < 0.2 ? 'straight' : `${s < 0.5 ? 'a little ' : s < 0.85 ? '' : 'hard '}${v > 0 ? 'left' : 'right'}`}.`; };

/** What the training needs from the game round it. `S` is a saved place in a job. */
export interface Campus<S> { readonly scene: TowScene; readonly world: TowWorld; readonly sound: Sound; readonly weather: Weather; readonly level: Level; readonly stats: Tally & object; done: boolean; snapshot(): S; start(id: string, snap?: S): Promise<void>; hold(on: boolean): void; fit(): void }

/**
 * The game's side of the training computer. While somebody sits at it the job is put aside as a saved place, the screen can borrow the game's own picture for a
 * film, and a practice runs as a real job with its own ending. Logging off puts the job back exactly as it was. The course itself is only fetched at the desk.
 */
export class School<S extends { level: string } = { level: string }> {
  /** The player's own job, while the training has the game. */ kept: S | null = null; private was = false;
  /** Takes the place of the game's frame, for as long as it is set. */ show: ((dt: number, ms: number) => void) | null = null;
  /** The picture is in here instead of filling the window. */ box: HTMLElement | null = null;
  /** The practice going on. */ task: Practice | null = null; private over: (fault: string | null) => void = () => {}; private busy = false; /** The computer's screen, while it is on. */ private desk: { close(): void } | null = null;
  constructor(readonly game: Campus<S>) {}
  /** Sit down at the computer. */
  async open(walk: Walk, lesson = '') {
    if (this.busy || this.kept) return; this.busy = true;
    try { const { Desk } = await import('./desk.ts'); if (!walk.active) return; this.was = this.game.done; this.kept = this.game.snapshot(); this.game.weather.still(true); walk.suspend(); this.show = () => {}; this.desk = new Desk(this, async () => { await this.giveBack(); walk.resume(); }, lesson); }
    catch (e) { console.warn(e); walk.tell('The training computer is updating. Try again later.'); } finally { this.busy = false; }
  }
  /** The film or the practice is on the game's stage now, so the job has to be set up again before it goes on. */ dirty = false;
  private async giveBack() {
    const g = this.game, k = this.kept; if (!k) return; this.stop(); g.weather.still(false); if (this.dirty) { this.dirty = false; await g.start(k.level, k); g.done = this.was; if (this.was) document.getElementById('back')!.hidden = false; } this.kept = null; this.desk = null; this.show = null; g.hold(true);
  }
  /** The game broke down: drop everything of the training at once. Returns the player's own job, if it was put aside. */
  abort(): S | null {
    const k = this.kept, d = this.desk; if (!k) return null; this.desk = null; d?.close(); if (this.box) this.frame(null); this.stop(); this.game.weather.still(false); this.kept = this.show = null; this.dirty = false; return k;
  }
  /** Lend the picture to an element on the page, or take it back. */
  frame(box: HTMLElement | null) { const v = this.game.scene.renderer.domElement; this.box = box; if (box) box.prepend(v); else if (v.parentElement !== document.body) document.body.prepend(v); this.game.fit(); }
  /** Play a practice. `over` hears what went wrong, or null. */
  async practise(p: Practice, over: (fault: string | null) => void) {
    this.dirty = true; this.frame(null); this.over = over; this.task = p; document.body.classList.add('practice'); await this.game.start(p.level.id); if (this.task !== p) return; /* Left while it was loading. */ this.game.world.surface = SURFACES.dry; if (p.braked) for (const a of this.game.world.aircraft) a.parkingBrake = true; this.show = null;
  }
  /** The plane has been moved from where the practice began. */ private get away() { const L = this.task!.level, a = this.game.world.aircraft[0].pose, s = L.aircraft[0].pose; return !!L.plan[0] && Math.hypot(a.x - s.x, a.z - s.z) > 1; }
  /** The bar was dropped too soon. */ get again() { return this.task && this.away ? 'Not all in the box yet. Tap Drop pin to hook up again.' : null; }
  /** What to do with the lever and the wheel to bring the aircraft on the bar to `to`, and how far it still is. */
  lead(a: Aircraft, to: Pose) { const q = new Pilot(this.game.world).advise(to); /* A small correction is not worth another word. */ if (Math.abs(onStrip(q.wheel) - onStrip(this.told)) > 0.12) this.told = q.wheel; this.aim = { drive: q.drive, wheel: this.told }; const Z = (this.task?.level ?? this.game.level).zone, out = Z.ties ? Math.abs(q.left) : overhang(a.spec, a.pose, Z); return `${q.drive > 0 ? 'Forward' : 'Reverse'}, slowly. ${sayTow(this.told)} ${out < 1 ? Z.ties ? 'Almost there.' : 'Almost in.' : `${Math.round(out)} m to go.`}`; }
  /** What `lead` said last, for the yellow frame on the steering line. The game takes it away once it is shown. */ aim: { drive: 1 | -1; wheel: number } | null = null;
  private told = 0; private short = false; /** The instructor: what to do this moment, for the yellow line. Null leaves the line to the game. */
  coach(): string | null {
    const w = this.game.world, p = new Pilot(w); if (!this.task) return null;
    if (w.hooked) { const to = this.task.level.plan[0]; if (!to) return null; const me = w.hooked.aircraft; if (me.parkingBrake) return this.away ? 'Not all in the box yet. Tap Release brakes and go on.' : null; return this.lead(me, to); }
    if (this.away) return this.again; const b = w.bars.get(w.aircraft[0].id)!, q = p.approach(b), far = b.closestRing.ahead; if (!q) this.short = true; else if (far > 2.6) this.short = false; if (this.short) return 'Too far to one side. Back up 3 meters. Steer straight.'; if (!q) return null; if (far < -0.006) return 'A little too far. Creep back.'; if (far < 0.05) return 'Almost there. Creep forward.';
    return `Forward, slowly. ${far < 1 ? `${Math.max(1, Math.round(far * 100))} cm` : `${far.toFixed(1)} m`} to go. ${say(q.wheel)}`;
  }
  /** The bar is folded as far as it may go: the way out in one line, for as long as it takes. */
  wayOut(out: string, wheel: number) { return this.task ? `Straighten the towbar: ${out.toLowerCase()}, steer ${Math.abs(wheel) < 0.25 ? 'straight' : wheel > 0 ? 'left' : 'right'}.` : null; }
  /** The game has reached the end of the practice. `fault` overrules the count. */
  ended(fault?: string) { if (this.task) this.over(fault ?? this.task.fault(this.game.stats)); }
  /** Stop the practice and wait. */
  stop() { this.task = null; this.show = () => {}; document.body.classList.remove('practice'); this.game.hold(true); }
}
