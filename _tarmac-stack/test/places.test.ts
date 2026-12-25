import { describe, expect, test } from 'vitest';
import { LESSONS, Lessons } from '../src/game/coach.ts';
import { Places } from '../src/game/places.ts';

const box = (d: Record<string, string> = {}) => ({ getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => { d[k] = v; } });

describe('a hangar job can wait until tomorrow', () => {
  test('the last place is there again, for each job on its own', () => {
    const b = box(), p = new Places<number>(() => b, () => true); p.keep('a', { snap: 1, inside: 1, of: 3 }); p.keep('b', { snap: 5, inside: 1, of: 2 }); p.keep('a', { snap: 2, inside: 2, of: 3 });
    const later = new Places<number>(() => b, () => true); expect([later.get('a'), later.get('b'), later.get('c')]).toEqual([{ snap: 2, inside: 2, of: 3 }, { snap: 5, inside: 1, of: 2 }, null]);
    later.drop('a'); expect([later.get('a'), later.get('b')?.snap]).toEqual([null, 5]);
  });
  test('six jobs at most, and the oldest make room', () => {
    const b = box(), p = new Places<number>(() => b, () => true); for (let i = 0; i < 8; i++) p.keep(`j${i}`, { snap: i, inside: 1, of: 2 });
    expect([0, 1, 2, 3, 4, 5, 6, 7].filter(i => p.get(`j${i}`))).toEqual([2, 3, 4, 5, 6, 7]);
  });
  test('no place from a full or an empty hangar, or from a job that has changed', () => {
    const b = box(), p = new Places<number>(() => b, s => s !== 9); p.keep('empty', { snap: 1, inside: 0, of: 3 }); p.keep('full', { snap: 1, inside: 3, of: 3 }); p.keep('old', { snap: 9, inside: 1, of: 3 });
    expect([p.get('empty'), p.get('full'), p.get('old')]).toEqual([null, null, null]);
  });
  test('damaged or missing storage does no harm', () => {
    expect(new Places(() => box({ 'tarmac-places': '{nonsense' }), () => true).get('a')).toBe(null);
    const p = new Places<number>(() => { throw new Error('refused'); }, () => true); p.keep('a', { snap: 1, inside: 1, of: 2 }); p.drop('a'); expect(p.get('a')).toBe(null);
  });
});

test('the wheel hint counts hangars apart from single pushes', () => {
  const b = box({ 'tarmac-coach-pushes': '3' }), q = new Lessons(() => b); expect([q.on, q.over]).toEqual([false, true]);
  q.hall = true; expect([q.on, q.over]).toEqual([true, false]); for (let i = 0; i < LESSONS; i++) q.parked(); expect(q.on).toBe(false);
  const later = new Lessons(() => b); later.hall = true; expect(later.on).toBe(false); later.choose(true); expect(later.on).toBe(true); later.hall = false; expect(later.on).toBe(true);
});
