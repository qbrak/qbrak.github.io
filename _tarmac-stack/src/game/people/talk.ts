import { BRIEFS, ENDS, LEADS, LINES, type Cue, type End, type Line } from './lines.ts';

/** How much a cue matters: 3 cuts in on anything lighter, 0 waits for quiet. */
const WEIGHT: Record<Cue, number> = { contact: 3, ram: 3, brakes: 3, snatch: 3, coast: 3, swing: 3, load: 3, turnpin: 3, loose: 3, died: 2, limit: 2, fold: 2, tip: 2, hooked: 2, rough: 2, inside: 2, tight: 1, miss: 1, bump: 1, cough: 1, idle: 0, chat: 0 };
/** Seconds of quiet after the last word before something of this weight is said. */ const QUIET = [22, 9, 4, 1.2];
/** Seconds a line stays up: long enough to read it with one eye on a wingtip. */ export const reading = (t: string) => Math.min(7.5, Math.max(3.4, 1.9 + t.length * 0.058));

/** Chooses who says what, and when to keep quiet. Knows nothing of the screen, so it can be tested. */
export class Talk {
  on = true; /** Being said now. */ now: Line | null = null; private until = 0; private weight = 0; private next: Line | null = null; private nextAt = 0; private t = 0; private quietFrom = 0; private used = new Map<Line, number>(); private n = 0; private once = new Set<string>(); private last: string | null = null; private types: string[] = [];
  constructor(private random: () => number = Math.random) {}
  /** A new job, with these aircraft in it. */ job(types: string[]) { this.types = types; this.hush(); this.once.clear(); this.quietFrom = this.t; }
  hush() { this.now = this.next = null; this.weight = 0; }
  /** Least used first, then by chance. Lines written for the aircraft in hand come before the general ones, half the time. */
  private pick(list: readonly Line[]) {
    const fits = list.filter(q => !q.for || q.for.some(t => this.types.includes(t))), own = fits.filter(q => q.for), pool = own.length && this.random() < 0.5 && own.some(q => !this.used.has(q)) ? own : fits; if (!pool.length) return null;
    const few = Math.min(...pool.map(q => this.used.get(q) ?? 0)), fresh = pool.filter(q => (this.used.get(q) ?? 0) === few), other = fresh.filter(q => q.who !== this.last), from = other.length ? other : fresh, q = from[Math.min(from.length - 1, Math.floor(this.random() * from.length))]; this.used.set(q, few + 1); this.last = q.who; return q;
  }
  brief(id: string) { return this.pick(BRIEFS[id] ?? BRIEFS.free); }
  end(kind: End, id = '') { this.hush(); return this.pick(LEADS[id]?.[kind] ?? ENDS[kind]); }
  /** Something happened. Returns the line if somebody has something to say about it. `key` makes it once a job. */
  cue(c: Cue, key?: string): Line | null {
    const w = WEIGHT[c]; if (!this.on || key && this.once.has(key) || this.now && w <= this.weight || !this.now && this.t < this.quietFrom + QUIET[w]) return null; const q = this.pick(LINES[c]); if (!q) return null; if (key) this.once.add(key); return this.say(q, w);
  }
  say(q: Line, w: number) { this.now = q; this.weight = w; this.until = this.t + reading(q.text); this.next = q.then ?? null; this.nextAt = this.until + 0.35; return q; }
  /** Returns a line when the answer to the last one is due. */
  update(dt: number): Line | null {
    this.t += dt; if (this.now && this.t >= this.until) { this.now = null; this.weight = 0; this.quietFrom = this.t; } if (!this.on) return null;
    if (!this.now && this.next && this.t >= this.nextAt) { this.last = this.next.who; return this.say(this.next, 0); } return null;
  }
  /** Seconds since anybody spoke. */ get silence() { return this.now ? 0 : this.t - this.quietFrom; }
}
