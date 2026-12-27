import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { Fingers } from '../src/game/fingers.ts';
import { Trouble } from '../src/game/trouble.ts';

describe('a finger that was down when the phone was locked', () => {
  const page = () => { const on: Record<string, (e: unknown) => void> = {}, gone: number[] = []; const f = new Fingers({ addEventListener: (t: string, h: unknown) => { on[t] = h as (e: unknown) => void; } } as never, id => gone.push(id)); return { f, gone, send: (t: string, id: number) => on[t]({ pointerId: id, pointerType: 'touch', target: {} }) }; };
  test('is lifted, each one once', () => { const { f, gone, send } = page(); send('pointerdown', 1); send('pointerdown', 2); f.lift(); f.lift(); expect(gone).toEqual([1, 2]); });
  test('is left alone when it had gone by itself', () => { const { f, gone, send } = page(); send('pointerdown', 1); send('pointerdown', 2); send('pointerdown', 3); send('pointerup', 1); send('pointercancel', 2); f.lift(); expect(gone).toEqual([3]); });
});

/* As much of a page as Trouble looks at. */
type Snap = { level: string };
let page: { hidden: boolean; reloads: number; shown: boolean; store: Record<string, string>; session: Record<string, string>; see(hidden: boolean): void };
const box = (d: Record<string, string>) => ({ getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => { d[k] = v; } });
beforeEach(() => {
  vi.useFakeTimers({ now: 1e12 }); const heard: Record<string, (() => void)[]> = {}, listen = (t: string, h: () => void) => { (heard[t] ??= []).push(h); }, fields: Record<string, Record<string, unknown>> = {}, field = (id: string) => (fields[id] ??= { hidden: true });
  page = { hidden: false, reloads: 0, get shown() { return field('fault').hidden === false; }, store: {}, session: {}, see(hidden) { this.hidden = hidden; heard.visibilitychange.at(-1)!(); } };
  vi.stubGlobal('document', { get hidden() { return page.hidden; }, getElementById: field, addEventListener: listen }); vi.stubGlobal('addEventListener', listen); vi.stubGlobal('location', { reload: () => { page.reloads++; } });
  vi.stubGlobal('localStorage', box(page.store)); vi.stubGlobal('sessionStorage', box(page.session)); vi.stubGlobal('navigator', { userAgent: '' }); vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844); vi.stubGlobal('devicePixelRatio', 3); vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
/** Opens the page with this job on it. `keeps` is false for a job that has no place to go back to. */
const visit = (job: string | null, keeps = true) => { const t = new Trouble<Snap>(); t.attach({ snapshot: () => (job && keeps ? { level: job } : null), job: () => job, freeze: () => {}, recover: async () => {}, extra: () => '' }); return t; };
const HOUR = 3600e3;

describe('quitting and coming back', () => {
  test('the place is there hours later, and gone after a day', () => {
    visit('tow'); page.see(true); vi.setSystemTime(1e12 + 20 * HOUR); expect(new Trouble<Snap>().before?.snap).toEqual({ level: 'tow' });
    visit('tow'); page.see(true); vi.setSystemTime(1e12 + 45 * HOUR); expect(new Trouble<Snap>().before).toBe(null);
  });
  test('a job without a place is still known, and an older place does not come up for it', () => {
    visit('tow'); page.see(true); visit('snow', false); page.see(true); const b = new Trouble<Snap>().before; expect([b?.job, b?.snap]).toEqual(['snow', null]);
  });
  test('a finished job is not offered again', () => { const t = visit('snow', false); vi.advanceTimersByTime(5000); expect(JSON.parse(page.store['tarmac-run']).job).toBe('snow'); t.forget(); const b = new Trouble<Snap>().before; expect([b?.job, b?.snap]).toEqual([null, null]); });
  test('a page that died is news at once, but not hours later', () => { visit('tow'); vi.advanceTimersByTime(5000); const now = Date.now(), kept = page.store['tarmac-run']; vi.setSystemTime(now + 60e3); expect(new Trouble<Snap>().fell).toBe(true); page.store['tarmac-run'] = kept; vi.setSystemTime(now + 2 * HOUR); const t = new Trouble<Snap>(); expect([t.fell, t.before?.snap]).toEqual([false, { level: 'tow' }]); });
});

describe('the device takes the drawing away', () => {
  test('behind a locked screen: a fresh page without a word, once somebody looks', () => { const t = visit('tow'); page.see(true); t.lost(new Error('gone')); expect([page.reloads, page.shown]).toEqual([0, false]); page.see(false); expect([page.reloads, page.shown]).toEqual([1, false]); expect(new Trouble<Snap>().before?.snap).toEqual({ level: 'tow' }); });
  test('told only just after coming back: the same', () => { const t = visit('tow'); page.see(true); page.see(false); vi.advanceTimersByTime(1000); t.lost(new Error('gone')); expect([page.reloads, page.shown]).toEqual([1, false]); });
  test('again within a minute: it says so, and does not go round for ever', () => { let t = visit('tow'); page.see(true); t.lost(new Error('gone')); page.see(false); t = visit('tow'); page.see(true); t.lost(new Error('gone')); page.see(false); expect([page.reloads, page.shown]).toEqual([1, true]); });
  test('in the middle of the game: it says so', () => { const t = visit('tow'); vi.advanceTimersByTime(60e3); t.lost(new Error('gone')); expect([page.reloads, page.shown]).toEqual([0, true]); });
});
