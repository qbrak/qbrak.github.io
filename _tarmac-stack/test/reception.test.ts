import { expect, test } from 'vitest';
import { LINES, hello } from '../src/lobby/reception.ts';
import { DESK, HER, keepIn } from '../src/lobby/room.ts';
import { VOICE } from '../src/lobby/voice-data.ts';

test('everything the front desk says has a voice', () => { expect(Object.keys(VOICE).sort()).toEqual(Object.keys(LINES).sort()); for (const v of Object.values(VOICE)) expect(v.length).toBeGreaterThan(4000); });
test('her hello fits the time of day, and the next visit sounds different', () => {
  expect(hello(8, 0)).toBe('morning'); expect(hello(8, 1)).toBe('coffee'); expect(hello(13, 0)).toBe('day'); expect(hello(18.5, 0)).toBe('evening'); expect(hello(23, 0)).toBe('night'); expect(hello(2, 5)).toBe('night');
  for (let h = 0; h < 24; h += 0.5) for (let v = 0; v < 4; v++) expect(LINES[hello(h, v)]).toBeTruthy();
});
test('nobody walks through her', () => { const q = keepIn(HER.x, HER.z); expect(Math.hypot(q.x - HER.x, q.z - HER.z)).toBeGreaterThan(0.25); expect(HER.x).toBeGreaterThan(DESK.x1); });
