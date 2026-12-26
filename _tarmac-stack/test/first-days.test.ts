import { expect, test } from 'vitest';
import { ARRIVALS } from '../src/game/arrivals.ts'; import { calmJob, moody, newcomer } from '../src/game/first-days.ts'; import { ORDERED } from '../src/game/one-order.ts';
test('a new player tows, plows and waves one in, in that order', () => { expect(ORDERED.slice(0, 5)).toEqual(['shift-g36', 'snow-first', 'shift-g36-tie', 'shift-at8t', 'shift-c90']); expect(ARRIVALS[0].after).toBe(ORDERED[1]); });
test('only the first tow is calm, and only until it is done', () => { expect(calmJob('shift-g36', {})).toBe(true); expect(calmJob('shift-g36', { 'shift-g36': 1 })).toBe(false); expect(calmJob('shift-at8t', {})).toBe(false); });
test('the engine can die once two jobs are done', () => { expect(moody({ a: 1 })).toBe(false); expect(moody({ a: 1, b: 2 })).toBe(true); });
test('what is new on the ramp waits until five jobs are done', () => { expect(newcomer({})).toBe(true); expect(newcomer({ a: 1, b: 1, c: 1, d: 1, e: 1 })).toBe(false); });
