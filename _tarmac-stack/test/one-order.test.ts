import { expect, test } from 'vitest';
import { JOB_LEVELS } from '../src/game/jobs/levels.ts'; import { LEVELS, SHIFT, STACKS } from '../src/game/levels.ts'; import { SNOWS } from '../src/snow/jobs.ts'; import { ORDERED, inOrder } from '../src/game/one-order.ts';
test('the one order names jobs that exist, each once', () => { expect(new Set(ORDERED).size).toBe(ORDERED.length); expect(inOrder([...JOB_LEVELS, ...SHIFT, ...STACKS, ...LEVELS, ...SNOWS]).every(Boolean)).toBe(true); });
