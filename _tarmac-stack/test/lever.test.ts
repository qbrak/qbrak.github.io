import { describe, expect, it } from 'vitest';
import { LeverHand } from '../src/game/lever.ts';

describe('the hand on the lever', () => {
  /** Moves the lever along these points, [seconds, where], and tells whether it counts as rolling to a stop at the end. */
  const run = (...at: [number, number][]) => { const h = new LeverHand(); for (let t = 0; t <= at.at(-1)![0] + 1e-9; t += 1 / 60) { const i = Math.max(1, at.findIndex(q => q[0] >= t)), [a, x] = at[i - 1], [b, y] = at[i]; h.move(x + (y - x) * Math.min(1, (t - a) / (b - a)), t); } return h.coming(at.at(-1)![0]); };
  it('eased home counts like let go, whichever way it was pushed and however slowly', () => {
    for (const s of [1, -1]) { expect(run([0, 0], [0.3, s * 0.39], [2, s * 0.39], [2.55, s * 0.02])).toBe(true); expect(run([0, 0], [0.3, s * 0.39], [2, s * 0.39], [5, s * 0.05])).toBe(true); expect(run([0, 0], [0.3, s * 0.39], [2, s * 0.39], [2.02, 0])).toBe(true); }
  });
  it('held still, pushed on, or thrown the other way does not', () => { expect(run([0, 0], [0.3, 0.39], [3, 0.39])).toBe(false); expect(run([0, 0], [2, 0.2], [2.5, 0.8])).toBe(false); expect(run([0, 0], [0.3, 0.4], [2, 0.4], [2.3, -0.4])).toBe(false); });
  it('a short dip before pushing on does not', () => expect(run([0, 0], [0.3, 0.5], [2, 0.5], [2.1, 0.4], [2.3, 0.8])).toBe(false));
});
