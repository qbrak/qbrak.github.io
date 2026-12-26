import { newcomer } from './first-days.ts';
import { JOB_LEVELS } from './jobs/levels.ts';
import { LEVELS, NEW, SHIFT, STACKS, type Level } from './levels.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const SEEN = 'tarmac-seen', TOLD = 'tarmac-told';
/** The maker in front of a job's name, which only makes the lists harder to read. */ export const MAKER = /^(Beechcraft|Cessna|Bombardier|Dassault) /;
const names = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** A stretch of the job order, with a heading when it has a name. */
export interface Part { part: string; jobs: string[]; /** What is new in a job, by its id. */ notes?: Record<string, string> }
/** Something in the menu that is not one of the jobs, such as a turnaround that stands on its own. */
export interface Extra { name: string; what: string; open(): void }

/** The jobs of the order part by part, and of any other list what is not in the order, so that no job stands in two places. */
export function split(order: Part[], all: Level[]) {
  const ids = new Set(order.flatMap(p => p.jobs));
  return { parts: order.map(p => ({ part: p.part, jobs: p.jobs.flatMap(id => all.find(l => l.id === id) ?? []) })), rest: (l: Level[]) => l.filter(q => !ids.has(q.id)) };
}

/** The menu: one short page for each kind of job, and the settings. It also knows which jobs are new to this player. */
export class JobBoard {
  private seen = new Set<string>(); private page = '';
  private readonly ordered: Set<string>; private at = '';
  constructor(private start: (id: string) => void, private snows: Level[], private order: Part[] = [{ part: '', jobs: SHIFT.map(l => l.id) }], private extras: Extra[] = []) {
    this.ordered = new Set(order.flatMap(p => p.jobs));
    try { this.seen = new Set(JSON.parse(localStorage.getItem(SEEN) ?? '[]')); } catch { /* private mode, or damaged */ }
    for (const b of document.querySelectorAll<HTMLElement>('[data-tab]')) b.onclick = () => this.show(b.dataset.tab!);
    $('news').onclick = () => { $('alljobs').click(); this.show('new'); };
  }
  /** Results by job. */ private done: Record<string, number> = {};
  /** Jobs added lately that this player has neither opened nor finished. */
  private get all() { return [...SHIFT, ...STACKS, ...JOB_LEVELS, ...this.snows, ...LEVELS]; }
  private get news() { const all = this.all; return NEW.filter(n => !this.seen.has(n.id) && !this.done[n.id]).flatMap(n => { const level = all.find(l => l.id === n.id); return level ? [{ ...n, level }] : []; }); }
  /** A job was opened, so it is no longer news. */
  open(id: string) { this.at = id; if (this.seen.has(id) || !NEW.some(n => n.id === id)) return; this.seen.add(id); try { localStorage.setItem(SEEN, JSON.stringify([...this.seen])); } catch { /* private mode */ } }
  /** Fill the lists. `done` holds results by job: 1 parked, 2 clean. */
  fill(done: Record<string, number>) {
    this.done = done;
    const row = (l: Level, side: string, note = '') => {
      const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = l.name.replace(MAKER, ''); s.textContent = side; b.append(n, s); if (note) { const p = document.createElement('p'); p.textContent = note; b.append(p); }
      b.className = ['', 'parked', 'clean', 'clean'][done[l.id] ?? 0]; b.onclick = () => this.start(l.id); b.dataset.job = l.id; return b;
    };
    const state = (l: Level) => ['', 'Parked', 'Clean', 'Clean, on time'][done[l.id] ?? 0], many = (l: Level) => state(l) || (l.aircraft.length === 1 ? '1 plane' : `${l.aircraft.length} planes`), news = this.news;
    const { parts, rest } = split(this.order, this.all), next = [...this.ordered].find(id => !done[id]), notes: Record<string, string> = Object.assign({}, ...this.order.map(p => p.notes)), more = rest(SHIFT), head = (t: string) => { const h = document.createElement('h3'); h.textContent = t; return h; };
    $('shift').replaceChildren(...parts.flatMap(p => [...(p.part ? [head(p.part)] : []), ...p.jobs.map(l => row(l, l.id === next ? 'Next' : state(l), notes[l.id]))]), ...(more.length ? [head('Extra planes'), ...more.map(l => row(l, state(l)))] : []));
    // A page with nothing left on it goes.
    const others = (page: string, id: string, l: Level[], side: (l: Level) => string) => { const left = rest(l); $(id).replaceChildren(...left.map(q => row(q, side(q)))); document.querySelector<HTMLElement>(`[data-tab=${page}]`)!.hidden = page !== 'ramp' && !left.length; };
    others('stacks', 'stacks', [...STACKS, ...JOB_LEVELS], many); others('snow', 'snows', this.snows, state); others('ramp', 'levels', LEVELS, many);
    $('extra2').hidden = !this.extras.length; $('extras').replaceChildren(...this.extras.map(x => { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = x.name; s.textContent = x.what; b.append(n, s); b.onclick = () => x.open(); return b; }));
    $('fresh').replaceChildren(...news.map(n => row(n.level, '', n.what)));
    const told = this.told; document.querySelector<HTMLElement>('[data-tab=new]')!.hidden = !news.length; $('news').hidden = newcomer(done) || news.every(n => told.has(n.id)); $('news').querySelector('span')!.textContent = names(news.map(n => n.short));
  }
  /** The banner on the start card has done its work once somebody has looked at the lists. The page New stays until its jobs are opened. */
  private get told() { try { return new Set((localStorage.getItem(TOLD) ?? '').split(' ')); } catch { return new Set<string>(); } }
  private tell() { try { localStorage.setItem(TOLD, this.news.map(n => n.id).join(' ')); } catch { /* private mode */ } $('news').hidden = true; }
  /** Turn to a page. Without a name: the one that `level` is on. */
  show(page: string) {
    if (page === 'new' && !this.news.length) page = 'shift'; if (page !== 'setup' && page !== 'keys') this.tell(); const moved = page !== this.page; this.page = page;
    for (const b of document.querySelectorAll<HTMLElement>('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === page)); for (const s of document.querySelectorAll<HTMLElement>('[data-page]')) s.hidden = s.dataset.page !== page;
    // In a long list, begin at the job that is being played.
    const main = document.querySelector<HTMLElement>('#sheet main')!, here = document.querySelector<HTMLElement>(`[data-page=${page}] [data-job="${this.at}"]`); for (const b of document.querySelectorAll('[data-job]')) b.toggleAttribute('aria-current', b === here);
    if (moved || here) main.scrollTop = here ? Math.max(0, here.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop - main.clientHeight * 0.4) : 0;
  }
  /** The page that lists a job. */
  pageOf(l: Level) { return this.ordered.has(l.id) || SHIFT.includes(l) ? 'shift' : l.stack || l.job ? 'stacks' : l.snow ? 'snow' : 'ramp'; }
}
