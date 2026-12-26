/**
 * The clock of one airliner turnaround: what the ramp still owes the flight, what goes on inside the cabin meanwhile, and what being
 * late costs. No drawing and no physics. The ramp tells it what is so (`Facts`), and it answers with news, a list and a sheet.
 * Nothing here ends the game: falling behind makes the rest harder and the sheet worse.
 *
 * The order is the usual one: chocks before anybody comes near, power, then the services side by side, boarding once the galleys are
 * loaded, bar on before the chocks come out. How long people take to walk off and on is squeezed to fit the game.
 */
export type Job = 'marshal' | 'chocks' | 'power' | 'bags' | 'cater' | 'fuel' | 'lav' | 'unplug' | 'pull' | 'push';
/** What the flight can leave without. */ export type Service = 'bags' | 'cater' | 'lav';
export interface Facts {
  /** On the stand with the engines stopped. */ parked: boolean; chocked: boolean; powered: boolean; /** Plug in the socket, live or not. */ plugged: boolean;
  /** Shares of the bags, 0 to 1. */ off: number; on: number; /** Share of the meals on board. */ meals: number; gallons: number; /** Fuel is running by itself. */ pumping: boolean; /** Tank empty, rinsed and shut. */ lav: boolean;
  /** Hoses, belts and platforms that still touch the aircraft, in words, by the job they belong to. */ tied: Partial<Record<Job, string>>;
  /** What stands in the way of the push, in words, or ''. */ blocked: string; /** The bar is on. */ hooked: boolean; /** Its nose is on the way: it has moved off the stand. */ rolling: boolean; /** On the lane, brakes set, bar off. */ out: boolean; /** It stands in the box, but does not point the way it leaves. */ askew?: boolean;
  /** Somebody with wands is on the stand. */ minded: boolean;
}
export interface News { who: string; text: string; bad?: boolean; order?: 'storm' | 'open' | 'leave' | 'over' | 'shutdown' }
export interface Item { job: Job; text: string; done: boolean; by: number; note: string; late: boolean; now: boolean; /** Can be left undone. */ skip?: Service }

const at = (h: number, m: number) => h * 60 + m;
/** Clock times, minutes from midnight. */
export const TIMES = { start: at(13, 57), due: at(14, 0), out: at(14, 45), /** Lightning within five miles. */ storm: at(14, 58), /** The crew runs out of duty time. */ last: at(15, 40) };
/** Clock minutes for each second of play. */ export const PACE = 1 / 20;
/** What counts, all of it game rules. `offTime` and `onTime` are minutes the passengers need. */
export const RULES = { bags: 0.995, meals: 0.995, has: 1200, gallons: 3200, offTime: 6, onTime: 8, /** Minutes a crew sits and waits for wands. */ patience: 5, /** Minutes the ramp stays shut. */ closed: 12, /** Minutes on its own generator before anybody minds. */ apu: 8, /** Minutes before departure at which the captain asks what can stay behind. */ ask: 8, /** The list offers it from here on. */ leave: 20, seats: 162, bagCount: 118 };
export const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
export const NAMES: Record<Service, string> = { bags: 'bags', cater: 'meals', lav: 'lav' };

export class Turn {
  /** On a winter's day a blizzard shuts the ramp, not lightning. */ constructor(readonly winter = false) {}
  clock = TIMES.start; /** Share of the passengers off and on. */ off = 0; on = 0; /** What the flight goes without. */ readonly skipped = new Set<Service>();
  /** Clock minute at which it was on the stand, had chocks, and pushed. */ readonly when: { parked?: number; chocked?: number; pushed?: number; out?: number } = {};
  /** Minutes on its own generator. */ apu = 0; /** Minutes it stood at the edge with nobody there. */ alone = 0; storm: 'away' | 'closed' | 'over' = 'away'; reopen = 0; over = false; gone = false; touches = 0; bill = 0; wands: number | null = null; /** Lines the stations add: a spill, a torn hose. */ mess: string[] = [];
  /** Shares as they were when it left. */ private left: Facts | null = null; /** Some of the galleys are full. */ private half = false; private said = new Set<string>(); private news: News[] = [];
  private tell(key: string, n: News) { if (this.said.has(key)) return; this.said.add(key); this.news.push(n); }
  drain() { const n = this.news; this.news = []; return n; }

  get late() { return Math.max(0, (this.when.pushed ?? this.clock) - TIMES.out); }
  has(s: Service, f: Facts) { return this.skipped.has(s) || (s === 'bags' ? f.off >= RULES.bags && f.on >= RULES.bags : s === 'cater' ? f.meals >= RULES.meals : f.lav); }
  fueled(f: Facts) { return f.gallons >= RULES.gallons - 20; }
  /** Everything is on board and the doors can shut. */ ready(f: Facts) { return this.on >= 1 && this.fueled(f) && (['bags', 'cater', 'lav'] as const).every(s => this.has(s, f)); }
  /** What still keeps it here, most pressing first. */
  needs(f: Facts): string[] {
    const n: string[] = []; if (!this.fueled(f)) n.push('fuel'); if (!this.has('bags', f)) n.push('bags'); if (!this.has('cater', f)) n.push('meals'); if (!this.has('lav', f)) n.push('the lav'); if (this.on < 1) n.push('passengers'); for (const t of Object.values(f.tied)) n.push(t); if (f.blocked) n.push(f.blocked); return n;
  }
  /** Leave something behind. */
  skip(s: Service) {
    if (this.skipped.has(s)) return; this.skipped.add(s); this.news.push(s === 'bags' ? { who: 'Captain', text: 'Fine, close the holds. Somebody else can explain it at the carousel.', bad: true } : s === 'cater' ? { who: 'Captain', text: this.half ? 'Half the meals, then. I am not the one who tells row 30.' : 'No meals, then. I am not the one who tells row 30.', bad: true } : { who: 'Captain', text: 'We go with the lav as it is. It is a short flight. I hope.', bad: true });
  }

  step(dt: number, f: Facts) {
    if (this.over) return; const m = dt * PACE; this.clock += m; const t = this.clock, w = this.when; this.half = f.meals > 0 && f.meals < RULES.meals;
    this.tell('hello', { who: 'Boss', text: 'Charter 737, on the ground in a minute. In at 2:00, out at 2:45. It is all yours.' });
    if (!f.parked) {
      if (w.parked === undefined && !f.minded) { this.alone += m; if (this.alone > RULES.patience - 2) this.tell('wands', { who: 'Captain', text: 'We are at the edge of your ramp. Is anybody coming with wands?', bad: true }); if (this.alone > RULES.patience) this.tell('self', { who: 'Captain', text: 'We will sit here until somebody shows up. The clock is yours.', bad: true }); }
    } else if (w.parked === undefined) { w.parked = t; this.tell('in', { who: 'Captain', text: t > TIMES.due + 6 ? 'On the stand at last. Chocks, please.' : 'Nice job. Engines are off. Chocks, please.' }); }
    if (f.chocked && w.chocked === undefined) { w.chocked = t; this.tell('chocks', { who: 'Captain', text: 'Chocks in, brakes off. Doors are opening.' }); }
    const cabin = w.chocked !== undefined && !this.gone && this.storm !== 'closed';
    if (cabin && this.off < 1) { this.off = Math.min(1, this.off + m / RULES.offTime); if (this.off >= 1) this.tell('empty', { who: 'Purser', text: 'Last one is off. We board as soon as both galleys are full, front and back.' }); }
    else if (cabin && this.on < 1 && this.has('cater', f)) { this.tell('board', { who: 'Purser', text: this.skipped.has('cater') && f.meals < RULES.meals ? f.meals > 0 ? 'Boarding, with one galley still empty.' : 'Boarding, with empty galleys.' : 'Galleys are full. We are boarding.' }); this.on = Math.min(1, this.on + m / RULES.onTime); if (this.on >= 1) this.tell('seated', { who: 'Purser', text: `All ${RULES.seats} on board and seated.` }); }
    if (f.chocked && !f.powered && !this.ready(f) && w.pushed === undefined) { this.apu += m; if (this.apu > RULES.apu) this.tell('apu', { who: 'Captain', text: 'We are still burning our own fuel to keep the lights on. Ground power?', bad: true }); }
    if (w.pushed === undefined) {
      if (t > TIMES.out - 15 && !this.fueled(f) && !f.pumping) this.tell('fuel', { who: 'Captain', text: 'Fifteen minutes and we have no fuel. That one I cannot leave without.', bad: true });
      if (t > TIMES.out - RULES.ask) { const open = (['cater', 'bags', 'lav'] as const).filter(s => !this.has(s, f)); if (open.length) this.tell('ask', { who: 'Captain', text: `Will the ${open.map(s => NAMES[s]).join(' and ')} make it? If not, open the list and tell me what we leave behind.`, bad: true }); }
      if (t > TIMES.out) this.tell('late', { who: 'Captain', text: `That was our time. Still waiting for ${this.needs(f)[0] ?? 'the push'}.`, bad: true });
      if (t > TIMES.out + 10) this.tell('miss', { who: 'Front desk', text: 'The first passengers will miss their connection in Denver.', bad: true });
      if (this.ready(f) && !Object.keys(f.tied).length) this.tell('close', { who: 'Captain', text: 'Doors are closed and the paperwork is signed. Ready to push.' });
    }
    if (this.storm === 'away' && t > TIMES.storm - 9 && !this.gone) this.tell('cloud', { who: 'Tower', text: this.winter ? 'Blizzard west of the field, moving this way.' : 'Thunderstorm west of the field, moving this way.', bad: true });
    // Real ramps shut when lightning is close. One that has already pushed is on its way.
    if (this.storm === 'away' && t >= TIMES.storm && !this.gone && !f.rolling) { this.storm = 'closed'; this.reopen = t + RULES.closed; this.news.push({ who: 'Tower', text: `${this.winter ? 'Nobody can see the wingtips in this.' : 'Lightning within five miles.'} The ramp is closed until ${hhmm(this.reopen)}.`, bad: true, order: 'storm' }); }
    if (this.storm === 'closed' && t >= this.reopen) { this.storm = 'over'; this.news.push({ who: 'Tower', text: this.winter ? 'Ramp is open again. Mind the ice.' : 'Ramp is open again. Mind the wet concrete.', order: 'open' }); }
    if (f.rolling && w.pushed === undefined) { w.pushed = t; this.left = { ...f, tied: { ...f.tied } }; }
    if (f.out && !this.gone) { this.gone = true; w.out = t; this.news.push({ who: 'Captain', text: this.late < 1 ? 'Bar is off, salute received. Thank you, Billings.' : `Bar is off. ${Math.round(this.late)} minutes late, but we are going. Thank you.`, order: 'leave' }); }
    if (t >= TIMES.last && !f.rolling) this.finish('The crew ran out of hours. The passengers get a hotel, and you get a phone call.');
  }
  private ending = ''; /** The ramp says it is out of sight, or the crew has timed out. */
  finish(why = '') { if (this.over) return; this.over = true; this.ending = why; this.news.push({ who: 'Boss', text: why ? 'That is it for today. Come inside.' : 'And it is gone. Come and look at the sheet.', order: 'over' }); }
  /** The storm is over the field: the clock jumps to the moment the ramp opens. Things inside the aircraft stand still, as nobody may cross the ramp. */ sit() { this.clock = Math.max(this.clock, this.reopen); }

  /** Minutes the clock may run ahead, or 0 while there is something to do. */
  idle(f: Facts) {
    if (this.over || this.gone || !f.parked || !f.chocked || this.storm === 'closed') return 0; if (this.todo(f).some(i => i.now)) return 0;
    const left = this.off < 1 ? (1 - this.off) * RULES.offTime : this.on < 1 && this.has('cater', f) ? (1 - this.on) * RULES.onTime : 0; return left > 0.7 ? left : 0;
  }
  /** The list, in the order a good lead would take it. */
  todo(f: Facts): Item[] {
    const L: Item[] = [], t = this.clock, w = this.when, O = TIMES.out, add = (job: Job, text: string, done: boolean, by: number, note = '', now = true, skip?: Service) => L.push({ job, text, done, by, note, late: !done && t > by, now: now && !done, ...(skip && !done && t > O - RULES.leave ? { skip } : {}) }), pc = (v: number) => `${Math.floor(v * 100)}%`, gone = w.pushed !== undefined, ready = this.ready(f);
    if (w.parked === undefined) { add('marshal', 'Bring the 737 in', false, TIMES.due + 2); }
    const ch = w.chocked !== undefined; if (!gone && !ready) add('chocks', 'Chock the nose wheel', ch, TIMES.due + 5, '', f.parked);
    if (!ready) add('power', 'Ground power', f.powered || this.on >= 1, TIMES.due + 9, f.plugged && !f.powered ? 'plugged in, still off' : '', ch);
    if (!ready || f.tied.bags) { const b = this.skipped.has('bags'); if (f.off < RULES.bags) add('bags', 'Bags off', b, TIMES.due + 18, pc(f.off), ch && !b, 'bags'); add('bags', 'Bags on', b || f.on >= RULES.bags, O - 8, b ? `${Math.round((1 - f.on) * RULES.bagCount)} left behind` : pc(f.on), ch && !b && f.off >= RULES.bags, f.off >= RULES.bags ? 'bags' : undefined);
      const c = this.skipped.has('cater'); add('cater', 'Meals into the galleys', c || f.meals >= RULES.meals, O - 14, c ? f.meals > 0 ? 'went with one galley' : 'went without' : this.off < 1 ? 'two doors, when the passengers are off' : `${Math.round(f.meals * 2)} of 2 doors`, ch && this.off >= 1, 'cater');
      add('fuel', 'Fuel', this.fueled(f), O - 10, f.pumping ? `running, ${Math.round(f.gallons)} gal` : `${Math.round(f.gallons)} of ${RULES.gallons} gal`, ch && !f.pumping);
      const l = this.skipped.has('lav'); add('lav', 'Empty the lav', l || f.lav, O - 8, l ? 'left as it was' : '', ch, 'lav'); }
    if (w.parked !== undefined && !gone) for (const [job, text] of Object.entries(f.tied) as [Job, string][]) if (job !== 'unplug' && !(job === 'fuel' && f.pumping) && !L.some(i => i.job === job && i.now)) add(job, `Clear away ${text}`, false, O - 4);
    if (ready && !gone) { add('unplug', 'Power off and cart away', !f.plugged && !f.tied.unplug, O - 4); add('push', 'Hook up the pushback tug', f.hooked, O - 3); add('pull', 'Chocks out', !f.chocked, O - 1, f.hooked ? '' : 'after the tug is hooked up', f.hooked && !f.plugged); }
    if (ready || gone) add('push', 'Push it back onto the lane', this.gone, O, f.askew ? 'nose down the lane' : f.blocked ? `${f.blocked} is in the way` : f.chocked ? 'after the chocks' : '', f.hooked && !f.chocked || gone);
    return L;
  }
  /** The boss's sheet, and marks out of six. */
  sheet() {
    const f = this.left, rows: { text: string; value: string; ok: boolean }[] = [], L = Math.round(this.late), add = (text: string, value: string, ok: boolean) => rows.push({ text, value, ok });
    add('Departure, 2:45', !this.gone ? 'Never left' : L < 1 ? 'On time' : `Pushed at ${hhmm(this.when.pushed!)}, ${L} min late`, this.gone && L < 1); if (this.gone && L > 10) add('Missed connections', `${Math.min(RULES.seats, Math.round((L - 10) * 2.6) + 3)} people`, false);
    const lost = f ? Math.round((1 - f.on) * RULES.bagCount) : RULES.bagCount; add('Bags', !this.gone ? 'Still here' : f && f.off < RULES.bags ? 'Went back to where they came from' : lost ? `${lost} left behind` : `All ${RULES.bagCount} on board`, this.gone && !lost);
    add('Meals and lav', !this.gone ? 'Went to waste' : [this.skipped.has('cater') ? f && f.meals > 0 ? 'half the meals' : 'no meals' : '', this.skipped.has('lav') ? 'lav not emptied' : ''].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase()) || 'Both done', this.gone && !this.skipped.has('cater') && !this.skipped.has('lav'));
    add('Own generator', `${Math.round(this.apu)} min`, this.apu <= RULES.apu); add('Parking', this.wands === null ? 'Not marshalled' : ['Off the line', 'Close enough', 'Good', 'On the spot'][Math.max(0, Math.min(3, Math.round(this.wands)))], (this.wands ?? 0) >= 2); add('Damage', this.touches ? `$${this.bill.toLocaleString('en-US')}` : 'None', !this.touches); for (const m of this.mess) add('Noted', m, false);
    const marks = rows.filter(r => r.ok).length, bad = rows.length - marks; return { rows, marks, of: rows.length, verdict: this.ending || (!bad ? 'Textbook. They will ask for you by name.' : L < 1 ? 'Out on time. The rest we can talk about.' : bad <= 2 ? 'A little late, but it was done right.' : L > 25 ? 'It left. Let us never speak of it.' : 'It left. That is what the sheet will say.') };
  }
}
