import { describe, expect, it } from 'vitest';
import { Clocks, DIALS, MPH, turnOf } from '../src/render/clocks.ts';

describe("the Subaru's instruments", () => {
  const run = (c: Clocks, s: number, r: { rpm: number; speed: number }) => { for (let t = 0; t < s; t += 1 / 60) c.update(1 / 60, r); };
  it('shows the speed in miles an hour and the engine in rpm', () => { const c = new Clocks(); run(c, 2, { rpm: 2600, speed: 16 }); expect(c.shown.mph).toBeCloseTo(35.8, 1); expect(c.shown.rpm).toBeCloseTo(2600, 0); expect(MPH * 26.8224).toBeCloseTo(60, 3); });
  it('follows within a moment, and not in a jump', () => { const c = new Clocks(); c.update(1 / 60, { rpm: 3000, speed: 10 }); expect(c.shown.rpm).toBeGreaterThan(0); expect(c.shown.rpm).toBeLessThan(1000); run(c, 0.4, { rpm: 3000, speed: 10 }); expect(c.shown.rpm).toBeGreaterThan(2900); });
  it('reads the same backwards, and goes back to nothing when the engine is off', () => { const c = new Clocks(); run(c, 2, { rpm: 1500, speed: -4 }); expect(c.shown.mph).toBeCloseTo(4 * MPH, 1); c.update(9, { rpm: 0, speed: 0 }); expect(c.shown.mph).toBeCloseTo(0, 3); expect(c.shown.rpm).toBeCloseTo(0, 3); });
  it('has room on both scales, and stops at their ends', () => { expect(DIALS.speed.end).toBeGreaterThan(16 * MPH); expect(DIALS.revs.end * 1000).toBeGreaterThan(3600); expect(turnOf(2)).toBe(turnOf(1)); expect(turnOf(-1)).toBe(turnOf(0)); /* Clockwise. */ expect(turnOf(0.5)).toBeLessThan(turnOf(0.2)); });
});
