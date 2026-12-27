import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Quality } from '../src/render/gfx/quality.ts';
/** A phone whose frame takes `cost(pixels)` ms, shown on a screen of 60 a second. */
const drive = (q: Quality, seconds: number, cost: (pixels: number) => number, cap = 16.7) => { for (let t = 0; t < seconds * 1000;) { const ms = Math.max(cap, Math.ceil(cost(q.settings.pixels) / 16.7 - 1e-6) * 16.7); q.frame(ms); t += ms; } return q.settings.pixels; };
describe('drawing quality on a phone', () => {
  beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) }); });
  it('starts one step from the top and earns the last, at a stop', () => { const q = new Quality(true, 0); expect(q.settings.pixels).toBe(1.75); drive(q, 3, () => 5); expect(q.settings.pixels).toBe(1.75); expect(drive(q, 40, () => 5)).toBe(1.75); q.pause(); expect(q.settings.pixels).toBe(2); });
  it('steps down within two seconds and does not try that step again', () => { const q = new Quality(true, 0), cost = (p: number) => p * p * 7; drive(q, 60, cost); expect(q.settings.pixels).toBe(1.5); let up = 0; q.on(() => { up++; }); drive(q, 60, cost); expect(up).toBe(1); });
  it('goes to the lowest step on a slow phone', () => { const q = new Quality(true, 0); expect(drive(q, 8, p => p * p * 15)).toBe(1); });
  it('keeps its pixels when a phone saving power runs at 30', () => { const q = new Quality(true, 0); expect(drive(q, 20, () => 5, 33.3)).toBe(1.75); });
  it('remembers what the phone could do', () => { drive(new Quality(true, 0), 60, p => p * p * 7); expect(new Quality(true, 0).settings.pixels).toBe(1.5); });
  it('never changes what shaders need', () => { const q = new Quality(true, 0), seen = new Set<string>(); q.on((_, s) => seen.add([s.lean, s.relief, s.post, s.mirror, s.shadow].join())); drive(q, 60, () => 5); drive(q, 60, () => 40); expect(seen.size).toBe(1); });
});

describe('the best quality', () => {
  it('is only ever the player\'s own choice', () => {
    for (const phone of [true, false]) { const q = new Quality(phone, phone ? 0 : 2); for (let i = 0; i < 20000; i++) { q.frame(8); if (i % 500 === 0) q.pause(); } expect(q.level).toBeLessThan(3); expect(q.settings.best).toBe(false); }
  });
  it('stays when frames come slowly, and leaves with the choice', () => {
    for (const phone of [true, false]) { const q = new Quality(phone, phone ? 0 : 2); q.choose(3); expect(q.settings.best).toBe(true); expect(q.settings.shadow).toBe(4096); for (let i = 0; i < 2000; i++) q.frame(45); expect(q.level).toBe(3); q.choose(null); expect(q.level).toBeLessThan(3); expect(q.settings.best).toBe(false); }
  });
});
