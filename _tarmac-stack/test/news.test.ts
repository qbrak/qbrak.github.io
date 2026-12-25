import { describe, expect, test } from 'vitest';
import { JOB_LEVELS } from '../src/game/jobs/levels.ts';
import { LEVELS, NEW, SHIFT, STACKS } from '../src/game/levels.ts';

describe('new jobs', () => {
  test('each one announced is a job that exists', () => { const ids = [...JOB_LEVELS, ...SHIFT, ...STACKS, ...LEVELS].map(l => l.id); for (const n of NEW) expect(ids).toContain(n.id); });
});
