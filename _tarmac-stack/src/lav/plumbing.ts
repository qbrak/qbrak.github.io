/**
 * The lav service itself: what is in the airplane's tank, the hose and the cart, and where it goes when somebody opens
 * the wrong thing. Plain numbers, no drawing, so the tests can run a whole job.
 *
 * The order of work follows the operating manual of Tronair's lavatory cart and Denver airport's guidance for lav service:
 * hose on and locked, dump, rinse, fill, let the hose drain into the cart, then take it off and put the caps back.
 * Tank sizes are estimates, except where jobs.ts says otherwise. Everything runs faster than life.
 */
export interface Lav {
  /** Gallons in the toilet's tank to begin with, and how much it holds. */ waste: number; holds: number;
  /** Gallons a second through the open valve. */ rate: number;
  /** Clean water that gets the tank clean, and the blue fluid that has to be left in it, gallons. */ rinse: number; blue: number;
  /** Gallons waiting behind the outside cap. */ behind?: number;
  /** A second plug inside the drain pipe, called the donut. */ plug?: boolean;
  /** Somebody left the T-handle pulled: the airplane's valve is open. */ pulled?: boolean;
  /** Blows it takes to break the ice in the cart's hose. */ ice?: number;
}
export type Cap = 'on' | 'cracked' | 'off';
export type Act = 'gloves' | 'panel' | 'crack' | 'cap' | 'recap' | 'bucket' | 'hose' | 'plug' | 'fill' | 'valve' | 'kick' | 'mop';
export type News =
  | 'dry' | 'dribble' | 'gush' | 'shower' | 'pop' | 'leak' | 'locked' | 'backed' | 'nothing' | 'empty' | 'clear' | 'over' | 'slop' | 'ice' | 'bucket-in' | 'mopped' | 'rip';

/** Gallons in 15 ft of 3 in hose. */ export const HOSE = 5.5;
/** Gallons for one stroke of the cart's hand pump: four strokes a gallon. */ export const STROKE = 0.25;
/** Denver airport treats more than about this much as special waste, with paperwork, gallons. */ export const REPORT = 5;
/** The coupling is locked from here on, 0 to 1. */ export const LOCK = 0.93;
/** The tank counts as clean below this share of what clings to it. */ const CLEAN = 0.06;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export class Plumbing {
  gloves = false; panel = false; cap: Cap = 'on'; bucket: number | null = null; hose = false; twist = 0; plug: boolean; fill = false; valve = false; ice: number;
  /** The airplane's T-handle, 0 pushed in to 1 pulled out. */ handle: number;
  /** Gallons: waste and clean fluid in the toilet's tank, in the hose, behind the cap. */ waste: number; water = 0; h = 0; behind: number;
  /** Share of the first dirt still clinging to the tank. */ film = 1;
  /** Gallons that went where. */ cart = 0; ground = 0; mopped = 0; inside = 0; pumped = 0; metered = 0;
  /** How blue you are, 0 to 1. */ splash = 0;
  /** What runs through the sight tube now: gallons a second, and how dirty, 0 to 1. */ flow = 0; dirt = 1;
  /** Fluid falling at the panel now, gallons a second. */ spray = 0;
  /** Anything that went wrong, for the report. */ readonly slips = new Set<News>();
  private news: News[] = []; private told = new Set<News>(); private dryFor = 0; private mop = 0;
  constructor(readonly lav: Lav) { this.waste = lav.waste; this.behind = lav.behind ?? 0; this.plug = !!lav.plug; this.handle = lav.pulled ? 1 : 0; this.ice = lav.ice ?? 0; }

  get tank() { return this.waste + this.water; }
  get locked() { return this.hose && this.twist >= LOCK; }
  /** The way from the toilet to the hose or the ground is open. */ get open() { return this.handle > 0.05 && !this.plug && this.cap === 'off'; }
  get blocked() { return !this.valve || this.ice > 0; }
  get clean() { return this.film < CLEAN; }
  /** Fluid on the ramp that nobody has cleaned up. */ get puddle() { return Math.max(0, this.ground - this.mopped); }
  drain(): News[] { const n = this.news; this.news = []; return n; }
  /** Say something once, or every time. */
  private tell(n: News, again = false) { if (!again && this.told.has(n)) return; this.told.add(n); this.news.push(n); }
  private wet(gal: number, onYou: number) { this.ground += gal; this.splash = clamp(this.splash + gal * onYou * (this.gloves ? 0.45 : 1)); }

  can(a: Act): boolean {
    switch (a) {
      case 'gloves': return !this.gloves;
      case 'panel': return this.panel ? this.cap === 'on' && !this.hose && !this.fill && this.bucket === null : true;
      case 'crack': return this.panel && this.cap === 'on';
      case 'cap': return this.cap === 'cracked';
      case 'recap': return this.cap !== 'on' && !this.hose;
      case 'bucket': return this.panel && !this.hose;
      case 'hose': return this.cap === 'off' && this.bucket === null;
      case 'plug': return this.cap === 'off' && (this.plug || !!this.lav.plug);
      case 'fill': return this.panel;
      case 'valve': return true;
      case 'kick': return this.ice > 0;
      case 'mop': return this.puddle > 0.05 && this.spray <= 0;
    }
  }
  act(a: Act) {
    if (!this.can(a)) return false;
    if (a === 'gloves') this.gloves = true;
    if (a === 'panel') this.panel = !this.panel;
    if (a === 'crack') { this.cap = 'cracked'; this.tell(this.behind > 0.05 || this.handle > 0.05 && !this.plug ? 'dribble' : 'dry', true); }
    if (a === 'cap') {
      this.cap = 'off'; const b = this.behind; this.behind = 0;
      if (b > 0.05) { const caught = this.bucket === null ? 0 : b * 0.5; this.bucket = this.bucket === null ? null : this.bucket + caught; this.wet(b - caught, 0.55); this.slips.add('gush'); this.tell('gush', true); }
    }
    if (a === 'recap') this.cap = 'on';
    if (a === 'bucket') { if (this.bucket === null) this.bucket = 0; else { if (this.bucket > 0.02) this.tell('bucket-in', true); this.cart += this.bucket; this.bucket = null; } }
    if (a === 'hose') {
      if (!this.hose) { this.hose = true; this.twist = 0; }
      else { if (this.h > 0.12) { this.wet(this.h, 0.3); this.slips.add('slop'); this.tell('slop', true); } this.h = 0; this.hose = false; this.twist = 0; }
    }
    if (a === 'plug') {
      this.plug = !this.plug;
      // A little always stands between the plug and the airplane's valve.
      if (!this.plug && !this.told.has('nothing')) { if (this.hose) this.h += 0.2; else if (this.bucket !== null) this.bucket += 0.2; else { this.wet(0.2, 0.5); this.slips.add('gush'); this.tell('gush', true); } }
    }
    if (a === 'fill') this.fill = !this.fill;
    if (a === 'valve') this.valve = !this.valve;
    if (a === 'kick') { this.ice--; if (this.ice === 0) this.tell('ice', true); }
    if (a === 'mop') this.mop = 1;
    return true;
  }
  /** One stroke of the hand pump: rinse water with the valve open, blue fluid to stay with it shut. */
  stroke() {
    if (!this.fill) return false; this.pumped += STROKE; this.metered += STROKE; const room = this.lav.holds - this.tank; this.water += Math.min(STROKE, Math.max(0, room));
    if (room < STROKE) { this.inside += STROKE - Math.max(0, room); this.slips.add('over'); this.tell('over', Math.floor(this.inside / 4) > Math.floor((this.inside - STROKE) / 4)); }
    return true;
  }

  step(dt: number) {
    this.flow = this.spray = 0;
    if (this.locked && !this.told.has('locked')) this.tell('locked');
    // Out of the toilet.
    if (this.handle > 0.05 && !this.plug && this.tank > 0) {
      let want = Math.min(this.tank, this.lav.rate * this.handle * dt * clamp(0.3 + this.tank / 1.5)); if (this.hose) want = Math.min(want, HOSE - this.h); else if (this.cap !== 'off') want = Math.min(want, Math.max(0, 1 - this.behind));
      const clear = this.water / this.tank * want, foul = want - clear; this.waste = Math.max(0, this.waste - foul); this.water = Math.max(0, this.water - clear); this.film *= Math.exp(-clear * 3.2 / this.lav.rinse);
      if (want > 1e-6) this.dirt += (clamp(foul / want + this.film * 1.6 * clear / want) - this.dirt) * (1 - Math.exp(-dt * 5));
      if (this.tank < 0.03) { want += this.tank; this.waste = this.water = 0; this.tell('empty'); if (this.clean) this.tell('clear'); }
      if (this.hose) this.h += want; else if (this.cap === 'off') { const caught = this.bucket !== null && this.bucket < 3 ? want * 0.5 : 0; if (caught) this.bucket! += caught; this.wet(want - caught, 0.16); this.spray = want / dt; if (want > 1e-6) { this.slips.add('shower'); this.tell('shower'); } } else this.behind += want;
    }
    // Through the hose into the cart.
    if (this.hose && this.h > 0) {
      if (!this.locked && this.h > 0.05) { const q = Math.min(this.h, this.h * (1 - this.twist) * 0.7 * dt); this.h -= q; this.wet(q, 0.12); this.spray += q / dt; if (this.h > 0.2) { this.slips.add('leak'); this.tell('leak'); } }
      if (!this.blocked) { const q = this.h * (1 - Math.exp(-2.2 * dt)); this.h -= q; this.cart += q; this.flow = q / dt; if (this.h < 0.004) this.h = 0; }
      else if (this.h > HOSE * (this.locked ? 0.96 : 0.15 + 0.4 * this.twist)) { if (!this.locked) { if (this.handle > 0.05) { this.wet(this.h, 0.2); this.h = 0; this.hose = false; this.twist = 0; this.slips.add('pop'); this.tell('pop', true); } } else this.tell('backed'); }
    }
    if (this.hose && this.handle > 0.5 && this.plug) { this.dryFor += dt; if (this.dryFor > 1.2) this.tell('nothing'); }
    // Out from behind a cracked cap.
    if (this.cap === 'cracked' && this.behind > 0) { const q = Math.min(this.behind, (this.bucket === null ? 0.05 : 0.2) * dt); this.behind -= q; if (this.behind < 0.02) this.behind = 0; this.spray += q / dt; if (this.bucket === null) this.wet(q, 0.05); else this.bucket += q; if (!this.behind && !(this.handle > 0.05 && !this.plug && this.tank > 0)) this.tell('dry', true); }
    if (this.mop > 0) { this.mop -= dt / 1.6; if (this.mop <= 0) { this.mopped = this.ground; this.tell('mopped', true); } }
  }
  /** A new count on the fill meter. */ zero() { this.metered = 0; }

  /** The hose was still on when the tug drove off. */
  rip() { this.wet(this.h + 0.4 + (this.handle > 0.05 && !this.plug ? Math.min(this.tank, 3) : 0), 0.1); this.h = 0; this.hose = this.fill = false; this.slips.add('rip'); this.tell('rip', true); }
  /** Driving off with the cart's valve open and the hose in its cradle. */
  trail() { if (!this.valve || this.cart < 0.5) return false; this.ground += 0.8; return true; }

  /** Things left undone at the airplane. */
  get left(): string[] {
    const l: string[] = []; if (this.hose) l.push('the waste hose is still on'); if (this.fill) l.push('the fill line is still on'); if (this.handle > 0.05) l.push('the T-handle is still pulled'); if (this.lav.plug && !this.plug) l.push('the donut is not back in'); if (this.cap !== 'on') l.push('the cap is off'); if (this.panel) l.push('the panel is open'); if (this.bucket !== null) l.push('the bucket is still out'); if (this.valve) l.push('the cart\'s valve is open'); return l;
  }
  /** Blue fluid against what the airplane wants, gallons. */ get off() { return this.water - this.lav.blue; }
  /** Good enough to leave behind: drained, rinsed, refilled and all shut. */ get finished() { return this.waste < 0.05 && this.clean && this.off > -0.3 && !this.left.length; }
  get serviced() { return this.waste < 0.05 && this.clean && Math.abs(this.off) < 0.3; }

  /** What a good line tech would do next. `at` is where: the airplane's panel, or the cart. */
  next(): { at: 'plane' | 'cart'; do: Act | 'twist' | 'pull' | 'push' | 'wait' | 'pump' | 'go'; say: string } {
    const drip = this.behind > 0.02, done = this.waste < 0.05 && this.clean;
    if (!this.gloves && !this.hose && this.cap !== 'off' && !done) return { at: 'plane', do: 'gloves', say: 'Gloves and face shield first. Always.' };
    if (!done) {
      if (!this.panel) return { at: 'plane', do: 'panel', say: 'Open the panel.' };
      if (!this.hose) {
        if (this.handle > 0.05) return { at: 'plane', do: 'push', say: this.cap === 'on' ? 'The T-handle is already pulled. Push it in before you touch that cap.' : this.tank > 0.05 || this.behind > 0.02 ? 'It is running out! Push the T-handle in.' : 'Push the T-handle back in.' };
        if (this.cap === 'on') return { at: 'plane', do: 'crack', say: 'Crack the cap. Only a little, and stand to the side.' };
        if (this.cap === 'cracked') { if (drip) return this.bucket === null ? { at: 'plane', do: 'bucket', say: 'It drips, so something is behind it. Get the bucket under.' } : { at: 'plane', do: 'wait', say: 'Let it drip out into the bucket.' }; return { at: 'plane', do: 'cap', say: 'Nothing behind it. Take the cap off.' }; }
        if (this.bucket !== null) return { at: 'plane', do: 'bucket', say: 'Empty the bucket into the cart.' };
        return { at: 'plane', do: 'hose', say: 'Put the waste hose on.' };
      }
      if (!this.locked) return { at: 'plane', do: 'twist', say: 'Twist the coupling until it clicks.' };
      if (this.plug) return { at: 'plane', do: 'plug', say: 'There is a second plug in there, the donut. Pull it with the tool.' };
      if (!this.fill) return { at: 'plane', do: 'fill', say: 'Put the fill line on as well.' };
      if (this.ice > 0) return { at: 'cart', do: 'kick', say: 'The hose is frozen. Kick it until the ice breaks.' };
      if (!this.valve) return { at: 'cart', do: 'valve', say: 'Open the cart\'s valve, or the hose has nowhere to go.' };
      if (this.handle < (this.waste > 0.05 ? 0.9 : 0.5)) /* Once it has run empty, nearly all the way is good enough to rinse. */ return { at: 'plane', do: 'pull', say: 'Now pull the T-handle, all the way.' };
      if (this.waste > 0.05 || this.film > 0.9 && this.tank > 0.05) return { at: 'plane', do: 'wait', say: 'Let it run. Watch the sight tube.' };
      return { at: 'cart', do: 'pump', say: 'Rinse it: pump until the sight tube runs clear.' };
    }
    if (this.handle > 0.05) return this.tank > 0.05 ? { at: 'plane', do: 'wait', say: 'Clear. Let the last of it run out.' } : { at: 'plane', do: 'push', say: 'Clear and empty. Push the T-handle in.' };
    if (this.off < -0.12) return this.fill ? { at: 'cart', do: 'pump', say: `Leave ${this.lav.blue === 1 ? '1 gallon' : `${this.lav.blue} gallons`} of blue in it for the next one.` } : { at: 'plane', do: 'fill', say: 'The fill line has to be on for the blue.' };
    if (this.fill) return { at: 'plane', do: 'fill', say: 'Fill line off.' };
    if (this.hose && this.h > 0.05) return this.valve ? { at: 'plane', do: 'wait', say: 'Let the hose drain into the cart.' } : { at: 'cart', do: 'valve', say: 'The hose is full. Open the cart\'s valve.' };
    if (this.hose) return { at: 'plane', do: 'hose', say: 'The hose is empty. Take it off.' };
    if (this.lav.plug && !this.plug) return { at: 'plane', do: 'plug', say: 'Put the donut back in.' };
    if (this.bucket !== null) return { at: 'plane', do: 'bucket', say: 'Empty the bucket into the cart.' };
    if (this.cap !== 'on') return { at: 'plane', do: 'recap', say: 'Cap on.' };
    if (this.panel) return { at: 'plane', do: 'panel', say: 'Shut the panel.' };
    if (this.puddle > 0.05) return { at: 'plane', do: 'mop', say: 'Clean up what is on the ground.' };
    if (this.valve) return { at: 'cart', do: 'valve', say: 'Shut the cart\'s valve before you drive.' };
    return { at: 'cart', do: 'go', say: 'All closed up. Drive off, slowly.' };
  }
}
