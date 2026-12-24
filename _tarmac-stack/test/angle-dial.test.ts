import { describe, expect, it } from 'vitest';
import { AIRCRAFT, rad } from '../src/engine/index.ts';
import { place, reach } from '../src/render/angle-looks.ts';

describe('tow angle plate', () => {
  it('puts the limit of every aircraft where the red begins', () => {
    for (const a of Object.values(AIRCRAFT)) { const max = rad(a.maxTowAngle), S = reach(max), f = { max, warn: 0 };
      expect(place({ ...f, angle: max }, S, 0.3)).toBeCloseTo(S); expect(place({ ...f, angle: -max }, S, 0.3)).toBeCloseTo(-S); expect(place({ ...f, angle: max * 1.05 }, S, 0.3)).toBeGreaterThan(S); expect(S).toBeLessThanOrEqual(rad(80.01)); }
  });
  it('keeps the pointer on the plate however far the wheel is turned', () => { for (const s of [-1, 1]) expect(Math.abs(place({ angle: s * 3, max: 0.3, warn: 0 }, 1, 0.28))).toBeCloseTo(1.28); });
});
