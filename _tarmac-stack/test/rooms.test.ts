import { expect, test } from 'vitest';
import { SHEET } from '../src/render/rooms-picture.ts';
import { ROOMS, SLICES } from '../src/render/rooms.ts';

test('the pictures behind the windows match the rooms they are laid on', () => {
  expect(SHEET.at.length).toBe(SLICES.length); expect(SHEET.w * SHEET.h * 4, 'memory on a phone').toBeLessThan(6e6);
  SLICES.forEach((s, i) => { const { lo, hi } = ROOMS[s.room], [x, y, w, h] = SHEET.at[i], size = [0, 1, 2].map(k => hi[k] - lo[k]), up = s.up.findIndex(v => v), side = [0, 1, 2].find(k => !s.up[k] && !s.look[k])!; expect(w, `slice ${i}`).toBe(Math.round(size[side] * s.rate)); expect(h, `slice ${i}`).toBe(Math.round(size[up] * s.rate)); expect(Math.min(x, y)).toBeGreaterThanOrEqual(0); expect(x + w).toBeLessThanOrEqual(SHEET.w); expect(y + h).toBeLessThanOrEqual(SHEET.h); });
});
