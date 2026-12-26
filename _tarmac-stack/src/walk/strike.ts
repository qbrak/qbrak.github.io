import type { Harm } from './danger.ts';

/** The one thing to remember from it. */
export const LESSON: Record<Harm, string> = { propeller: 'Never walk into a propeller arc.', intake: 'Never walk in front of a running jet engine.' };
const CSS = `#strike{position:fixed;inset:0;z-index:5;background:#000;color:#f4f2ea;display:grid;place-content:center;justify-items:center;gap:14px;text-align:center;padding:24px max(24px,env(safe-area-inset-right)) 24px max(24px,env(safe-area-inset-left));touch-action:none}
#strike>*{opacity:0;transition:opacity .9s;margin:0;max-width:30ch;text-wrap:balance}#strike.on>*{opacity:1}#strike h1{font-size:26px;line-height:1.25;padding:0}#strike p{font-size:17px;color:#c9ccc6}#strike .row{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:14px;max-width:none;pointer-events:none}#strike.on .row{pointer-events:auto}#strike button{min-height:52px}`;
/** Seconds of black and silence before the words. */ const PAUSE = 1.3;

/** The screen after somebody walked into a running engine: black at once, silence, then one calm line. Nothing is shown of what happened. */
export class Strike {
  private root = document.createElement('div'); private timer: number; private off = new AbortController();
  /** `failed` says that a job was going on, which this has ended badly. */
  constructor(kind: Harm, failed: boolean, back: () => void, again: () => void) {
    if (!document.getElementById('strikecss')) { const s = document.createElement('style'); s.id = 'strikecss'; s.textContent = CSS; document.head.append(s); }
    const add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, k: K, text: string) => { const e = document.createElement(k); e.textContent = text; to.append(e); return e; }, r = this.root; r.id = 'strike'; r.setAttribute('role', 'alertdialog'); r.setAttribute('aria-label', LESSON[kind]);
    add(r, 'h1', LESSON[kind]); if (failed) add(r, 'p', 'This job is marked as failed for safety. You can still finish it, or start it again.'); const row = add(r, 'div', ''); row.className = 'row'; const go = add(row, 'button', 'Back to the ramp'); go.className = 'go'; go.onclick = back; if (failed) add(row, 'button', 'Start the job again').onclick = again;
    document.body.append(r); this.timer = window.setTimeout(() => { r.classList.add('on'); go.focus({ preventScroll: true }); }, PAUSE * 1000);
    // The keys that walked in here must not press anything, and nothing behind the black hears them.
    const key = (e: KeyboardEvent) => { e.stopImmediatePropagation(); if (!r.classList.contains('on') || e.repeat || !(e.code === 'Enter' || e.code === 'Space' || e.code === 'Tab')) e.preventDefault(); }; for (const t of ['keydown', 'keyup'] as const) addEventListener(t, key, { capture: true, signal: this.off.signal });
  }
  close() { clearTimeout(this.timer); this.off.abort(); this.root.remove(); }
}
