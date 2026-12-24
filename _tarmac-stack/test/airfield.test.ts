import { describe, expect, it } from 'vitest';
import { MAP } from '../src/render/billings-data.ts';
import { drawn, ground } from '../src/render/billings.ts';
import { RUNWAYS, lengthOf } from '../src/render/runways.ts';

/** Steepness every 20 m along a line of points. */
const slopes = (a: number[]) => { const o: number[] = []; for (let i = 2; i < a.length; i += 2) { const dx = a[i] - a[i - 2], dz = a[i + 1] - a[i - 1], l = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(l / 20)); if (l > 5) for (let k = 0; k < n; k++) { const y = (t: number) => ground(a[i - 2] + dx * t, a[i - 1] + dz * t); o.push((y(k / n) - y((k + 1) / n)) / (l / n)); } } return o; };
const [main, second, third] = RUNWAYS, along = (r: typeof main) => slopes([...r.a, ...r.b]);

describe('the airfield', () => {
  it('has runways of the published size', () => { for (const [r, feet, wide] of [[main, 10518, 150], [second, 5501, 75], [third, 3800, 75]] as const) { expect(Math.abs(lengthOf(r) / 0.3048 / feet - 1)).toBeLessThan(0.005); expect(r.width / 0.3048).toBeCloseTo(wide, 1); } });
  it('gives the main runway one even slope of 0.9 %', () => { for (const s of along(main)) { expect(s).toBeGreaterThan(0.0085); expect(s).toBeLessThan(0.0098); } });
  it('keeps the small runways near their published slopes', () => { /* Where 7-25 crosses the main runway it has to follow that one's slope. */ const up = (ground(...second.a) - ground(...second.b)) / lengthOf(second); expect(up).toBeGreaterThan(0.0175); expect(up).toBeLessThan(0.0195); for (const s of along(second)) { expect(s).toBeGreaterThan(0.0075); expect(s).toBeLessThan(0.026); } const whole = (ground(...third.a) - ground(...third.b)) / lengthOf(third); expect(whole).toBeGreaterThan(0.0118); expect(whole).toBeLessThan(0.0136); for (const s of along(third)) { expect(s).toBeGreaterThan(0.0075); expect(s).toBeLessThan(0.016); } });
  it('has no hill between the ramp and the terminal', () => { for (const z of [20, 60, 100]) for (const s of slopes([150, z, 390, z])) expect(Math.abs(s)).toBeLessThan(0.025); const b = MAP.near.find(q => q[0] > 10000)!; for (let i = 1; i < b.length; i += 2) expect(Math.abs(ground(b[i], b[i + 1]))).toBeLessThan(6); });
  it('keeps the work pads level', () => { for (const [x0, x1, z0, z1] of [[-120, 145, -90, 115], [-395, -205, -180, -5]]) for (let x = x0; x <= x1; x += 20) for (let z = z0; z <= z1; z += 20) expect(Math.abs(ground(x, z) - ground((x0 + x1) / 2, (z0 + z1) / 2)), `${x},${z}`).toBeLessThan(0.02); });
  it('still drops away to the town', () => { for (const x of [0, 200, 600, 1000]) expect(ground(x, -300)).toBeLessThan(-30); });
  it('has ditches between the main runway and its taxiway, and none under the pavement', () => {
    const l = lengthOf(main), at = (along: number, side: number): [number, number] => { const u = [(main.b[0] - main.a[0]) / l, (main.b[1] - main.a[1]) / l]; return [main.a[0] + u[0] * along - u[1] * side, main.a[1] + u[1] * along + u[0] * side]; };
    // Across the runway the drawn ground stays level to the edge lines, or the paint would lie in waves.
    let worst = 0; for (let d = 0; d <= l; d += 10) for (const s of [-20, 0, 20]) worst = Math.max(worst, Math.abs(drawn(...at(d, s)) - ground(...at(d, 0)))); expect(worst).toBeLessThan(0.35);
    let deep = 0; for (let d = 1400; d < 2100; d += 25) for (const side of [-1, 1]) { const edge = ground(...at(d, 0)); let low = 0; for (let s = 30; s < 110; s += 4) low = Math.max(low, edge - ground(...at(d, side * s))); if (low > 1.4) deep++; } expect(deep).toBeGreaterThan(30);
  });
});
