import { expect, test } from 'vitest';
// @ts-expect-error The project carries no types for Node.
import { readdirSync, readFileSync } from 'node:fs';
import { erase, PROGRESS, SETTINGS } from '../src/game/start-over.ts';

test('every name the game stores something under is either progress or a setting', () => {
  const found = new Set<string>(); for (const f of readdirSync('src', { recursive: true }) as string[]) if (f.endsWith('.ts') && !f.endsWith('start-over.ts')) for (const [, k] of readFileSync(`src/${f}`, 'utf8').matchAll(/['"`](tarmac-[^'"`]*)['"`]/g)) found.add(k);
  expect([...found].sort()).toEqual([...PROGRESS, ...SETTINGS].sort());
});
test('starting over erases what was played and nothing else, not even what other pages keep', () => {
  const kept = new Map([...PROGRESS, ...SETTINGS, 'theme', 'another-page'].map(k => [k, '1'])); erase({ removeItem: k => void kept.delete(k) });
  expect([...kept.keys()].sort()).toEqual([...SETTINGS, 'theme', 'another-page'].sort());
});
