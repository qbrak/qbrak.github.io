import { expect, it } from 'vitest';
import { EVENING } from '../src/game/opening.ts';
import { DOORS } from '../src/lobby/doors.ts';
import { free, sees, survey } from '../src/walk/place.ts';

const walls = survey([], null, { x: 0, z: 0 }), { shot, walk } = EVENING;
it('the walk from the opening begins on open ground, with a door in plain sight', () => {
  expect(free(walk.at, walls)).toBe(true);
  expect(Object.values(DOORS).some(d => Math.hypot(d.out.x - walk.at.x, d.out.z - walk.at.z) < 25 && sees(walk.at, d.out, walls))).toBe(true);
});
it('the camera of the opening never drifts into a wall or the ground', () => {
  for (const v of [shot, shot.tall]) for (let k = 0; k <= 10; k++) { const [x, y, z] = v.eye.map((q, i) => q + shot.drift[i] * k / 10); expect(y).toBeGreaterThan(1); expect(free({ x, z }, walls)).toBe(true); }
});
