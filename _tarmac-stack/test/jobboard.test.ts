import { expect, test } from 'vitest';
import { LEVELS, SHIFT, STACKS } from '../src/game/levels.ts';
import { split } from '../src/game/jobboard.ts';

test('a job in the order stands in the order only', () => {
  const order = [{ part: 'One', jobs: [SHIFT[0].id, LEVELS[0].id] }, { part: 'Two', jobs: [STACKS[0].id, 'gone'] }], s = split(order, [...SHIFT, ...STACKS, ...LEVELS]);
  expect(s.parts.map(p => p.jobs.map(l => l.id))).toEqual([[SHIFT[0].id, LEVELS[0].id], [STACKS[0].id]]);
  expect(s.rest(STACKS)).toEqual(STACKS.slice(1)); expect(s.rest(LEVELS)).toEqual(LEVELS.slice(1));
});
