/**
 * How much the game draws. Three levels, picked by the game itself unless the player chooses one in the menu, and a fourth that only the
 * player can choose: it draws the finest surfaces and may cost half the frames.
 * Other modules only need `onQuality`: it calls back at once and again on every change, with 0 (low), 1 (medium), 2 (high) or 3 (best).
 */
export type Level = 0 | 1 | 2 | 3;
export interface Settings {
  /** Most canvas pixels per screen pixel. */ pixels: number; /** Side of the shadow picture. */ shadow: number; /** Size of the mirrored picture for wet ground and glossy floors, as a share of the canvas; 0 is off. */ mirror: number;
  /** Draw to a bright-range picture first, for glow. */ post: boolean; /** Corner shading worked out from depth. */ corners: boolean; /** Fine surface relief on ground and paint. */ relief: boolean; /** Ground lit in one go, with the sky from a small picture instead of a mirror. */ lean: boolean; /** The finest surfaces, close to the eye: grain, chips, crumbs, broken edges. */ best: boolean;
}
export const isPhone = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
const table = (phone: boolean): Record<Level, Settings> => phone ? {
  // Low and Medium differ in pixels alone, so moving between them builds no shaders. High is only for who asks for it in the menu.
  0: { pixels: 1.5, shadow: 1024, mirror: 0, post: false, corners: false, relief: false, lean: true, best: false },
  1: { pixels: 2, shadow: 1024, mirror: 0, post: false, corners: false, relief: false, lean: true, best: false },
  2: { pixels: 2, shadow: 2048, mirror: 0.3, post: false, corners: false, relief: true, lean: false, best: false },
  3: { pixels: 2.5, shadow: 4096, mirror: 0.3, post: false, corners: false, relief: true, lean: false, best: true },
} : {
  0: { pixels: 1.25, shadow: 1024, mirror: 0, post: false, corners: false, relief: false, lean: true, best: false },
  1: { pixels: 1.5, shadow: 2048, mirror: 0.3, post: false, corners: false, relief: true, lean: false, best: false },
  2: { pixels: 2, shadow: 4096, mirror: 0.5, post: true, corners: true, relief: true, lean: false, best: false },
  3: { pixels: 2, shadow: 4096, mirror: 0.5, post: true, corners: true, relief: true, lean: false, best: true },
};
/** What a phone may move between by itself: pixels per screen pixel. An iPhone held 60 frames a second at the second highest in all weathers, so it starts there. */
const STEPS = [1, 1.25, 1.5, 1.75, 2], FIRST = 3, KEEP = 'tarmac-pixels';
type Heard = (level: Level, s: Settings) => void;
export class Quality {
  level: Level; pick: Level | null = null; private heard = new Set<Heard>(); private sets: Record<Level, Settings>; private ceiling: Level = 2;
  /** Share of the level's pixels drawn, lowered before a whole level is given up. */ scale = 1;
  constructor(private phone = false, start: Level = 1) { this.sets = table(phone); this.level = start; if (phone) this.recall(); }
  get settings(): Settings { const s = this.sets[this.level]; if (this.phone && this.pick === null) return { ...s, pixels: STEPS[this.step] }; return { ...s, pixels: Math.max(1, s.pixels * this.scale) }; }
  on(f: Heard) { this.heard.add(f); f(this.level, this.settings); return () => { this.heard.delete(f); }; }
  /** The player's choice, or null to let the game decide. */
  choose(l: Level | null) { this.pick = l; this.ceiling = 2; this.scale = 1; this.clear(); if (l !== null) this.level = l; else if (this.phone) this.level = this.step === STEPS.length - 1 ? 1 : 0; else if (this.level > 2) this.level = 2; this.tell(); }
  private tell() { for (const f of this.heard) f(this.level, this.settings); }

  // Picking by itself. Frame times are gathered in windows of 90 frames. A slow window lowers the pixels, then the level. If nothing
  // helps, something else holds the frame rate down (a phone saving power runs at 30), so the steps are taken back.
  private times: number[] = []; private good = 0; private trial: { before: number; level: Level; scale: number } | null = null; private stuck = 0; private skip = 20;
  private clear() { this.times.length = 0; this.good = 0; this.trial = null; this.skip = 20; }
  /** Call after a stall that says nothing about drawing speed, such as a new job. */ pause() { this.times.length = 0; this.skip = 30; if (this.phone && this.pick === null && this.good >= 7 && this.step < this.top) this.move(this.step + 1); }
  // On a phone only the pixels change while driving, for a new shader stops everything for a moment. A slow second is enough to step
  // down, and a step that was too much is not tried again. About five fast seconds in a row earn a step up, taken at the next stop,
  // because a new canvas size costs a frame or three.
  private step = FIRST; private top = STEPS.length - 1; private slowAt = 0;
  private recall() { try { const v = STEPS.indexOf(Number(localStorage.getItem(KEEP))); if (v >= 0) this.step = Math.min(v, FIRST); } catch { /* private mode */ } this.level = this.step === STEPS.length - 1 ? 1 : 0; }
  private move(to: number) { this.step = to; this.level = to === STEPS.length - 1 ? 1 : 0; this.good = 0; this.skip = 15; try { localStorage.setItem(KEEP, String(STEPS[to])); } catch { /* private mode */ } this.tell(); }
  private frameOnPhone(ms: number) {
    this.times.push(ms); if (this.times.length < 45) return; const a = this.times.sort((x, y) => x - y), mid = a[22], late = a[38]; this.times = [];
    if (mid > 20 || late > 30) {
      this.good = 0; if (this.slowAt && this.step === 0) { // Fewer pixels made no difference, so pixels are not what holds it up: a phone saving power runs at 30.
        if (mid > this.slowAt * 0.9) { this.top = FIRST; this.slowAt = Infinity; this.move(FIRST); } return; }
      if (this.slowAt === Infinity || this.step === 0) return; this.slowAt ||= mid; this.top = Math.max(0, this.step - (mid > 40 ? 2 : 1)); this.move(this.top); return;
    }
    if (this.slowAt !== Infinity) this.slowAt = 0; if (late < 18.5) this.good++; else this.good = Math.min(this.good, 6);
  }
  /** Milliseconds since the last frame, while playing. */
  frame(ms: number) {
    if (this.pick !== null || !(ms > 0)) return; if (ms > 250) { this.pause(); return; } if (this.skip > 0) { this.skip--; return; } if (this.phone) { this.frameOnPhone(ms); return; }
    this.times.push(ms); if (this.times.length < 90) return; const t = this.times.sort((a, b) => a - b)[60]; this.times = [];
    // Screens show whole frames only, so one step may change nothing yet: keep stepping down from where it was last faster.
    if (t > 21 && t > this.stuck) {
      this.good = 0; const k = this.trial; if (!k || t < k.before * 0.9) this.trial = { before: t, level: this.level, scale: this.scale };
      if (this.scale > 0.75) this.scale -= 0.15; else if (this.level > 0) { this.level = (this.level - 1) as Level; this.scale = 1; } else { /* At the bottom and no faster for it: go back to the last step that helped. */ const b = this.trial!; this.level = b.level; this.scale = b.scale; this.stuck = b.before * 1.15; this.trial = null; }
      this.ceiling = this.level; this.skip = 30; this.tell(); return;
    }
    this.trial = null;
    // Steady at full speed for about ten seconds: try the next level up, once.
    if (t < 17.6 && ++this.good >= 6 && this.level < this.ceiling) { this.good = 0; this.level = (this.level + 1) as Level; this.scale = 1; this.skip = 30; this.tell(); }
  }
}
export const quality = new Quality(isPhone(), isPhone() ? 0 : 2);
export const onQuality = (f: (level: Level, s: Settings) => void) => quality.on(f);
