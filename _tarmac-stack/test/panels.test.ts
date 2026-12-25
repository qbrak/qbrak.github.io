import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/training/course.ts';
import { FILM, PAGE, TABS, planes, training, under, type Item, type Panel } from '../src/lobby/panels.ts';

const list = (n: number, done: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: `j${i}`, name: `Plane ${i}`, done: i < done }));
const lessons = (done: number) => LESSONS.map((l, i) => ({ id: l.id, name: l.name, done: i < done }));
/** Everything is on the page and nothing lies over anything else. */
const tidy = (p: Panel) => { for (const [i, r] of p.regions.entries()) { expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= PAGE.w && r.y + r.h <= PAGE.h).toBe(true); expect(r.y >= FILM.y + FILM.h || r.x >= FILM.x + FILM.w).toBe(true); for (const q of p.regions.slice(i + 1)) expect(r.x + r.w <= q.x + 1e-6 || q.x + q.w <= r.x + 1e-6 || r.y + r.h <= q.y + 1e-6 || q.y + q.h <= r.y + 1e-6).toBe(true); } };

describe('the screen on the training desk', () => {
  it('has a row for every lesson and a button for the next one', () => { for (const n of [0, 1, LESSONS.length]) { const p = training(lessons(n)); tidy(p); expect(p.regions.filter(r => r.id.startsWith('lesson:')).map(r => r.id.slice(7))).toEqual(LESSONS.map(l => l.id)); } expect(training(lessons(0)).regions[0].name).toBe('Start training'); expect(training(lessons(2)).about).toBe(LESSONS[2].name); expect(training(lessons(LESSONS.length)).regions[0].name).toBe('Open your certificate'); });
  it('keeps the next plane in sight however long the list is', () => { for (const n of [1, 3, 8, 9, 13, 28]) for (let d = 0; d <= n; d++) { const p = planes(list(n, d)); tidy(p); expect(p.regions[0].id).toBe(d < n ? 'next' : 'all'); if (d < n) expect(p.regions.find(r => r.look === 'now')?.id).toBe(`job:j${d}`); expect(p.regions.some(r => r.id === 'all')).toBe(n > 8 || d === n); } });
  it('finds what is under a finger', () => { const p = training(lessons(1)); for (const r of p.regions) expect(under(p, r.x + r.w / 2, r.y + r.h / 2)).toBe(r); expect(under(p, FILM.x + 50, FILM.y + 50)?.id).toBe('start'); expect(under(p, PAGE.w - 4, PAGE.h - 4)).toBeNull(); for (const t of TABS) { expect(under(p, t.x + t.w / 2, 50)).toBe(t); expect(t.y + t.h).toBeLessThan(FILM.y); } expect(TABS.map(t => t.id)).toEqual(['tab:training', 'tab:board']); });
});
