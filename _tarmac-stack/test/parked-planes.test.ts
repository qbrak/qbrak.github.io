import { describe, expect, it } from 'vitest';
import { PARKED, specOf } from '../src/render/parked-planes.ts';

describe('parked planes', () => {
  it('all have a known type and fit in the paint picture', () => {
    for (const p of PARKED) expect(specOf(p.type), p.type).toBeDefined();
    expect(new Set(PARKED.map(p => `${p.type} ${p.paint} ${!!p.shades}`)).size).toBeLessThanOrEqual(20); expect(PARKED.length).toBeLessThanOrEqual(25);
  });
  it('include one King Air of the jet center, by the line crew\'s window', () => { const own = PARKED.filter(p => p.paint === 'jacob'); expect(own.length).toBe(1); expect(own[0]).toMatchObject({ type: 'b350', line: 'king', z: 11 }); });
  it('stand clear of each other', () => {
    PARKED.forEach((p, i) => PARKED.slice(i + 1).forEach(q => {
      const a = specOf(p.type), b = specOf(q.type), wide = (a.span + b.span) / 2, long = (a.length + b.length) / 2, gap = Math.max(Math.abs(p.x - q.x) - Math.max(long, p.line === 'gates' ? wide : 0), Math.abs(p.z - q.z) - (p.line === 'gates' ? Math.max(wide, long) : wide));
      expect(Math.max(gap, p.line === 'gates' ? Math.hypot(p.x - q.x, p.z - q.z) - wide : gap), `${p.type} at ${p.x}, ${p.z} and ${q.type} at ${q.x}, ${q.z}`).toBeGreaterThan(1);
    }));
  });
  it('point west on the ramps', () => { for (const p of PARKED) if (p.line !== 'gates') expect(Math.abs(p.yaw)).toBeLessThan(0.1); });
});
