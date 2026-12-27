/** Catches errors, shows them, and remembers what the game was doing in case the page itself dies. */
const KEY = 'tarmac-run', /** How long a place is kept. */ KEEP = 24 * 3600e3, /** An end that is longer ago is no news. */ AWAY = 10 * 60e3, /** Fresh pages without a word, at most one in this time. */ AGAIN = 60e3, /** The system often tells of what it took only once the page is back. */ BACK = 5e3;
interface Run<S> { /** Still true on the next visit if the page went away without saying so. */ open: boolean; at: number; steps: string[]; snap: S | null; /** The job that was open, also one that has no place to go back to. */ job?: string | null; /** Unexpected ends in a row. */ falls: number }
export interface Hooks<S> { /** State to come back to, or null when there is nothing worth keeping. */ snapshot(): S | null; /** The job that is open, or null. */ job(): string | null; freeze(on: boolean): void; /** Put things right after an error. `again` when the last try did not help. */ recover(snap: S | null, again: boolean): Promise<void>; extra(): string }
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class Trouble<S> {
  /** What the last visit left behind, if it was recent. */ readonly before: Run<S> | null; /** The last visit ended without warning. */ readonly fell: boolean;
  private run: Run<S>; private hooks: Hooks<S> | null = null; private showing = false; private broken = false; private lastBreak = -Infinity; private backAt = -Infinity; private stale: Error | null = null; private reload = false; private t0 = performance.now();
  constructor() {
    let b: Run<S> | null = null; try { b = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { /* no storage, or damaged */ }
    this.before = b && Array.isArray(b.steps) && Date.now() - b.at < KEEP ? b : null; this.fell = !!this.before?.open && Date.now() - this.before.at < AWAY;
    this.run = { open: true, at: Date.now(), steps: [], snap: this.before?.snap ?? null, job: this.before?.job ?? null, falls: this.fell ? this.before!.falls + 1 : 0 };
    addEventListener('error', e => { if (e.error) this.caught('The game hit an error', e.error); });
    addEventListener('unhandledrejection', e => { const r = e.reason; if (!/NotAllowed|Abort/.test(r?.name ?? '')) this.caught('The game hit an error', r); });
    addEventListener('pagehide', () => this.leave(true)); addEventListener('pageshow', () => this.leave(false));
    document.addEventListener('visibilitychange', () => { this.leave(document.hidden); if (document.hidden) return; this.backAt = performance.now(); if (this.stale) this.renew(this.stale); });
    $('faultgo').onclick = () => void this.carryOn(); $('faultcopy').onclick = () => void this.copy();
  }
  attach(h: Hooks<S>) { this.hooks = h; setInterval(() => this.keep(), 4000); }
  /** Note one step, straight to storage, so it is there even if the next thing kills the page. */
  step(text: string) { const s = Math.round((performance.now() - this.t0) / 1000); this.run.steps = [...this.run.steps.slice(-11), `${s}s ${text}`]; this.keep(); }
  /** Drop the saved place, once a job is finished. */
  forget() { this.run.snap = this.run.job = null; this.write(); }
  private keep() { if (this.showing) return; const n = this.hooks?.snapshot(), job = this.hooks?.job(); if (job && job !== this.run.job) { this.run.job = job; this.run.snap = null; /* The place of another job. */ } if (n) this.run.snap = n; if (performance.now() - this.t0 > 120e3) this.run.falls = 0; this.write(); }
  private leave(gone: boolean) { this.run.open = !gone; if (gone) this.keep(); this.write(); }
  /** Save nothing more: the page is about to load afresh. */ hush() { this.quiet = true; } private quiet = false;
  private write() { if (this.quiet) return; this.run.at = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(this.run)); } catch { /* no storage */ } }

  /** `broken`: the game loop itself failed, so go back to the last good moment. `reload`: only a fresh page will do. */
  caught(what: string, err: unknown, { broken = false, reload = false } = {}) {
    if (this.showing) { this.reload ||= reload; this.broken ||= broken; return; } const e = err instanceof Error ? err : new Error(String(err)); this.broken = broken; this.reload = reload; console.warn('caught', e);
    this.show(what, 'Copy the details and send them, then carry on.', `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').filter(l => !l.includes(e.message)).slice(0, 5).map(l => l.trim()).join('\n')}`, this.run.steps);
  }
  /** The device took the drawing away. It does that to pages nobody looks at: then a fresh page carries on without a word, once somebody looks again. In the middle of the game, or soon after the last time, the player is told. */
  lost(err: Error) { if (document.hidden) { this.stale = err; return; } if (performance.now() - this.backAt < BACK) this.renew(err); else this.taken(err); }
  private taken(err: Error) { this.caught('The device took the graphics away', err, { reload: true }); }
  private renew(err: Error) {
    this.stale = null; let last = 0; try { last = Number(sessionStorage.getItem('tarmac-fresh')); if (Date.now() - last > AGAIN) sessionStorage.setItem('tarmac-fresh', String(Date.now())); } catch { last = Date.now(); /* It could go round for ever. */ }
    if (Date.now() - last <= AGAIN) { this.taken(err); return; } this.leave(true); this.hush(); location.reload();
  }
  /** After a page that ended without warning: say what it was doing. */
  tellFall() { const s = this.before!.steps; this.broken = this.reload = false; this.show('The page closed or reloaded by itself', `The last thing the game did: ${s.at(-1)?.replace(/^\d+s /, '') ?? 'starting up'}. Copy the details and send them, then carry on.`, 'The page ended without an error that could be caught.', s); }
  private show(title: string, text: string, detail: string, steps: string[]) {
    this.showing = true; this.hooks?.freeze(true); let extra = ''; try { extra = this.hooks?.extra() ?? ''; } catch { /* best effort */ }
    $('faultt').textContent = title; $('faultp').textContent = text; $<HTMLTextAreaElement>('faultd').value = `Tarmac Stack: ${title}\n${detail}\n\nSteps before it:\n${steps.join('\n')}\n\n${extra}\n${innerWidth}x${innerHeight} at ${devicePixelRatio}, ${navigator.userAgent}`;
    $('faultcopy').textContent = 'Copy details'; $('fault').hidden = false;
  }
  private async copy() { const t = $<HTMLTextAreaElement>('faultd'); let ok = false; try { await navigator.clipboard.writeText(t.value); ok = true; } catch { t.focus(); t.setSelectionRange(0, t.value.length); try { ok = document.execCommand('copy'); } catch { /* selected at least */ } } $('faultcopy').textContent = ok ? 'Copied' : 'Selected, now copy'; }
  private async carryOn() {
    if (this.reload || !this.hooks) { this.leave(true); location.reload(); return; }
    $('fault').hidden = true; this.showing = false; const again = performance.now() - this.lastBreak < 15e3;
    if (this.broken) { this.lastBreak = performance.now(); try { await this.hooks.recover(this.run.snap, again); } catch (e) { this.caught('The game could not restart', e, { reload: true }); return; } }
    this.hooks.freeze(false);
  }
}
