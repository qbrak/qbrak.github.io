import { expect, test } from 'vitest';
import { LINES, hello } from '../src/lobby/reception.ts';
import { DESK, HER, keepIn } from '../src/lobby/room.ts';
import { POSES, type Hold } from '../src/render/people/poses.ts';
import { head } from '../src/render/people/reception-data.ts';
import { VOICE } from '../src/lobby/voice-data.ts';

test('everything the front desk says has a voice', () => { expect(Object.keys(VOICE).sort()).toEqual(Object.keys(LINES).sort()); for (const v of Object.values(VOICE)) expect(v.length).toBeGreaterThan(4000); });
test('her hello fits the time of day, and the next visit sounds different', () => {
  expect(hello(8, 0)).toBe('morning'); expect(hello(8, 1)).toBe('coffee'); expect(hello(13, 0)).toBe('day'); expect(hello(18.5, 0)).toBe('evening'); expect(hello(23, 0)).toBe('night'); expect(hello(2, 5)).toBe('night');
  for (let h = 0; h < 24; h += 0.5) for (let v = 0; v < 4; v++) expect(LINES[hello(h, v)]).toBeTruthy();
});
test('nobody walks through her', () => { const q = keepIn(HER.x, HER.z); expect(Math.hypot(q.x - HER.x, q.z - HER.z)).toBeGreaterThan(0.25); expect(HER.x).toBeGreaterThan(DESK.x1); });
test('she has every finger by itself, and her hands rest on the desk and not in it', () => {
  const at = new Set(head.rig.map(b => b.name)); for (const s of 'LR') for (const n of ['index', 'fing', 'ring', 'small', 'thumb']) for (const j of 'ABC') expect(at.has(n + j + s)).toBe(true);
  // The top of the desk is at 0.76, and she sits 0.04 above the floor.
  for (const p of ['sitdesk', 'paperwork', 'sitwave', 'sittell'] as const) for (const h of [POSES[p].r, POSES[p].l] as (Hold | ((t: number) => Hold))[]) for (let t = 0; t < 3; t += 0.1) { const q = typeof h === 'function' ? h(t) : h; expect(q.on![1]).toBeGreaterThan(0.74); }
});
