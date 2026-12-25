import type { Name } from '../../render/people/asset.ts';
import type { Line } from './lines.ts';

/** What people shout when somebody on foot runs on the ramp. `again` waits until that has been said a few times, and `ice` is for a slippery ramp. */
export const RUNNING: Record<'first' | 'again' | 'ice', Line[]> = {
  first: [
    { who: 'lou', text: 'No running on the ramp! It\'s on the sign. I put up the sign.', mood: 'stern', act: 'stop' }, { who: 'lou', text: 'Walk! You only run if something is on fire, and then you run the other way.', mood: 'stern', act: 'stop' },
    { who: 'cody', text: 'Are we running? Where are we running? Should I be running?', mood: 'worry', act: 'heads' }, { who: 'cody', text: 'I ran on Monday. Lou gave me a pamphlet.', mood: 'smile' },
    { who: 'walt', text: 'Slow down. You\'re making the rest of us look like we\'re sitting.', mood: 'bored' }, { who: 'walt', text: 'Thirty-one years on this ramp. Never ran once. It was still here every morning.' },
    { who: 'roz', text: 'Trip over a chock and you\'re on your own. I fix airplanes, not knees.', mood: 'bored', act: 'shrug' }, { who: 'roz', text: 'Hey! Walk! If I drop a wrench because of you, you\'re finding it.', mood: 'stern', act: 'point' },
    { who: 'marlene', text: 'Is that running? I pay by the hour, not by the mile.', mood: 'stern', act: 'folded' }, { who: 'marlene', text: 'Nobody runs here. The customers will think something happened.', mood: 'stern', act: 'stop' },
    { who: 'vance', text: 'When the line crew runs, my passengers ask me why. Please walk.', mood: 'stern' }, { who: 'neil', text: 'Why are you running? Is it the Bonanza? Is it on fire?', mood: 'worry', act: 'heads' }, { who: 'neil', text: 'People who run out here end up in my chair. I do front teeth on Tuesdays.', mood: 'worry' },
    { who: 'merle', text: 'Somebody leave a gate open? Where\'s the bull?', mood: 'grin' }, { who: 'dot', text: 'Walk, dear. The cookies will wait.', mood: 'smile' }, { who: 'dartin', text: 'Not enough guys here, and this one\'s out jogging.', mood: 'stern' },
  ],
  again: [
    { who: 'lou', text: 'Still running. There\'s a form for that, and you\'re on page two.', mood: 'stern', act: 'write' }, { who: 'lou', text: 'I am adding a second sign. It says: read the first sign.', mood: 'stern', act: 'point' }, { who: 'walt', text: 'There goes that one again. I\'m tired just turning my head.', mood: 'bored' },
    { who: 'cody', text: 'You\'re really fast! I mean, that\'s bad. Lou is looking. That\'s bad!', mood: 'grin' }, { who: 'roz', text: 'If you\'ve got that much energy, I have a floor that needs sweeping.', mood: 'bored', act: 'folded' }, { who: 'marlene', text: 'I can hear those boots from my office. Every time.', mood: 'stern', act: 'folded' },
  ],
  ice: [{ who: 'lou', text: 'Running! On ice! I don\'t have a form for that. I\'ll have to draw one.', mood: 'surprise', act: 'stop' }, { who: 'roz', text: 'It\'s ice. Run if you like. I\'ll go and get the shovel for you.', mood: 'bored' }, { who: 'cody', text: 'Careful! I did that this morning. I went under the fuel truck.', mood: 'worry', act: 'heads' }],
};
/** Said by whoever complained, once in a while, when it helped. */
export const WALKING: Line[] = [{ who: 'lou', text: 'Thank you. That\'s called walking. It\'s in the book.', mood: 'smile', act: 'thumb' }, { who: 'marlene', text: 'Better. Now look busy at that speed.', mood: 'smile' }, { who: 'roz', text: 'See? Same airport. Fewer bandages.', mood: 'smile' }, { who: 'walt', text: 'There you go. Now try it a little slower.', mood: 'smile' }];

/** Decides when somebody complains about running, and who. Knows nothing of the screen, so it can be tested. */
export class Scold {
  /** Seconds of running before anybody says a word, and quiet after a complaint: longer each time, so that nobody nags. */ static readonly START = 1.1; static readonly GAP = [18, 30, 45, 70];
  private ran = 0; private wait = 0; private count = 0; private slow = 0; private told: Name | null = null; private thanked = false; private last: Name | null = null; private used = new Map<Line, number>();
  constructor(private random: () => number = Math.random) {}
  /** A new time on foot. What has been said stays said. */ begin() { this.ran = this.wait = this.count = this.slow = 0; this.told = null; this.thanked = false; }
  /** Once a frame. `near` finds who sees it, and is only asked when it matters; `free` is false while somebody talks. */
  update(dt: number, running: boolean, free: boolean, icy: boolean, near: () => Name[]): Line | null {
    this.wait -= dt; if (running) { this.ran += dt; this.slow = 0; } else { this.ran = Math.max(0, this.ran - dt * 2); this.slow += dt; }
    if (this.told && !running && this.slow > 1.4 && free) { const q = WALKING.find(l => l.who === this.told); const thank = q && !this.thanked && this.random() < 0.6 && near().includes(q.who); this.told = null; if (thank) { this.thanked = true; return q; } }
    if (!running || !free || this.ran < Scold.START || this.wait > 0) return null; const who = near(); if (!who.length) { this.wait = 0.4; return null; }
    const own = (l: Line[]) => l.filter(q => who.includes(q.who)), sets = [icy && !this.count ? own(RUNNING.ice) : [], this.count > 1 ? own(RUNNING.again) : [], own(RUNNING.first)], fresh = sets.map(l => l.filter(q => !this.used.has(q))).find(l => l.length), pool = fresh ?? own([...RUNNING.first, ...RUNNING.again]); if (!pool.length) return null;
    const few = Math.min(...pool.map(q => this.used.get(q) ?? 0)), least = pool.filter(q => (this.used.get(q) ?? 0) === few), other = least.filter(q => q.who !== this.last), from = other.length ? other : least, q = from[Math.min(from.length - 1, Math.floor(this.random() * from.length))];
    this.used.set(q, few + 1); this.last = this.told = q.who; this.wait = Scold.GAP[Math.min(this.count++, Scold.GAP.length - 1)] * (1 + 0.3 * this.random()); return q;
  }
}
