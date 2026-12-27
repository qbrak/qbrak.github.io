import { describe, expect, it } from 'vitest';
import { MAP } from '../src/render/billings-data.ts';
import { drawn, ground } from '../src/render/billings.ts';
import { PARKED, pitchOf, specOf } from '../src/render/parked-planes.ts';
import { RAMP, rampAt } from '../src/engine/index.ts';
import { sag } from '../src/render/stoop.ts';
import { footing } from '../src/walk/place.ts';
import { RUNWAYS, lengthOf } from '../src/render/runways.ts';

/** Steepness every 20 m along a line of points. */
const slopes = (a: number[]) => { const o: number[] = []; for (let i = 2; i < a.length; i += 2) { const dx = a[i] - a[i - 2], dz = a[i + 1] - a[i - 1], l = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(l / 20)); if (l > 5) for (let k = 0; k < n; k++) { const y = (t: number) => ground(a[i - 2] + dx * t, a[i - 1] + dz * t); o.push((y(k / n) - y((k + 1) / n)) / (l / n)); } } return o; };
const [main, second, third] = RUNWAYS, along = (r: typeof main) => slopes([...r.a, ...r.b]);

describe('the airfield', () => {
  it('has runways of the published size', () => { for (const [r, feet, wide] of [[main, 10518, 150], [second, 5501, 75], [third, 3800, 75]] as const) { expect(Math.abs(lengthOf(r) / 0.3048 / feet - 1)).toBeLessThan(0.005); expect(r.width / 0.3048).toBeCloseTo(wide, 1); } });
  it('gives the main runway one even slope of 0.9 %', () => { for (const s of along(main)) { expect(s).toBeGreaterThan(0.0085); expect(s).toBeLessThan(0.0098); } });
  it('keeps the small runways near their published slopes', () => { /* Where 7-25 crosses the main runway it has to follow that one's slope. */ const up = (ground(...second.a) - ground(...second.b)) / lengthOf(second); expect(up).toBeGreaterThan(0.0175); expect(up).toBeLessThan(0.0195); for (const s of along(second)) { expect(s).toBeGreaterThan(0.0075); expect(s).toBeLessThan(0.026); } const whole = (ground(...third.a) - ground(...third.b)) / lengthOf(third); expect(whole).toBeGreaterThan(0.0118); expect(whole).toBeLessThan(0.0136); for (const s of along(third)) { expect(s).toBeGreaterThan(0.0075); expect(s).toBeLessThan(0.016); } });
  it('has no hill between the ramp and the terminal', () => { for (const z of [20, 60, 100]) for (const s of slopes([150, z, 390, z])) expect(Math.abs(s)).toBeLessThan(0.025); const b = MAP.near.find(q => q[0] > 10000)!; for (let i = 1; i < b.length; i += 2) expect(Math.abs(ground(b[i], b[i + 1]))).toBeLessThan(6); });
  it('lets the ground fall away beside the main building, and nowhere a job is played or a plane is parked', () => {
    for (let x = -120; x <= 145; x += 5) for (let z = -6; z <= 115; z += 5) expect(sag(x, z), `${x},${z}`).toBe(0); for (const p of PARKED) if (!p.leans) for (const a of [-6, 0, 6]) for (const b of [-6, 0, 6]) expect(sag(p.x + a, p.z + b), `${p.type} ${p.x},${p.z}`).toBe(0);
    /* Those that lean with the ground have all their wheels on it, within 4 cm. */ for (const p of PARKED.filter(q => q.leans)) { const s = specOf(p.type), k = Math.tan(pitchOf(p, ground)); for (const [a, b] of [[s.wheelbase, 0], [0, s.track / 2], [0, -s.track / 2]]) expect(Math.abs(ground(p.x + a, p.z + b) - ground(p.x, p.z) - a * k), `${p.type} ${p.x},${p.z}`).toBeLessThan(0.04); }
    // About 3 ft at the lockers' door, nothing at the corner by the car park, and no step anywhere.
    expect(ground(-32.5, -22.9)).toBeCloseTo(-0.82, 1); expect(ground(6, -14)).toBeCloseTo(0, 2); for (let x = -79; x < -9; x++) for (let z = -99; z < -6; z++) expect(Math.hypot(sag(x + 1, z) - sag(x, z), sag(x, z + 1) - sag(x, z)), `${x},${z}`).toBeLessThan(0.09);
  });
  it('keeps the walk level with the floor at the side door, with steps at the far end, one large step off the near end, and one step at the shack door', () => {
    for (let z = -24.6; z <= -14.7; z += 0.3) expect(footing(-30.9, z), `beside the wing, ${z}`).toBeCloseTo(0, 5);
    const down = (x: number, z: number, n: number, dz: number) => { for (let i = 0; i < n; i++) expect(Math.abs(footing(x, z + dz * (i + 1)) - footing(x, z + dz * i)), `${x},${z + dz * i}`).toBeLessThan(0.09); }; down(-30.9, -23.5, 40, -0.1); const off = footing(-30.9, -14.75) - footing(-30.9, -14.6); expect(off).toBeGreaterThan(0.3); expect(off).toBeLessThan(0.5); expect(footing(-30.9, -14.6)).toBe(ground(-30.9, -14.6)); down(-25.15, -14.6, 40, 0.1); expect(footing(-30.9, -26.6)).toBeLessThan(-0.7); for (let i = 0; i < 20; i++) expect(Math.abs(footing(-28.8, -41 - i * 0.1) - footing(-28.8, -41.1 - i * 0.1)), 'out the back').toBeLessThan(0.09); expect(footing(-28.8, -41)).toBeCloseTo(0, 5); expect(footing(-28.8, -43)).toBeCloseTo(-0.51, 1); expect(footing(-28, -14)).toBe(ground(-28, -14));
  });
  it('lets the ramp fall evenly to the east by the survey, and keeps the pad of the big hangars level', () => {
    for (let x = -120; x < 145; x += 5) for (let z = -4; z <= 115; z += 7) { expect(ground(x + 5, z) - ground(x, z), `${x},${z}`).toBeCloseTo(RAMP.west * 5, 4); expect(ground(x, z), `${x},${z}`).toBeCloseTo(rampAt(x, z), 4); }
    for (let x = -395; x <= -205; x += 20) for (let z = -180; z <= -5; z += 20) expect(Math.abs(ground(x, z) - ground(-300, -90)), `${x},${z}`).toBeLessThan(0.02);
    // It meets the building without a step: nowhere steeper than a kerb ramp.
    for (let x = -79; x < 40; x++) for (let z = -99; z < 0; z++) expect(Math.hypot(ground(x + 1, z) - ground(x, z), ground(x, z + 1) - ground(x, z)), `${x},${z}`).toBeLessThan(0.11);
  });
  it('still drops away to the town', () => { for (const x of [0, 200, 600, 1000]) expect(ground(x, -300)).toBeLessThan(-30); });
  it('has ditches between the main runway and its taxiway, and none under the pavement', () => {
    const l = lengthOf(main), at = (along: number, side: number): [number, number] => { const u = [(main.b[0] - main.a[0]) / l, (main.b[1] - main.a[1]) / l]; return [main.a[0] + u[0] * along - u[1] * side, main.a[1] + u[1] * along + u[0] * side]; };
    // Across the runway the drawn ground stays level to the edge lines, or the paint would lie in waves.
    let worst = 0; for (let d = 0; d <= l; d += 10) for (const s of [-20, 0, 20]) worst = Math.max(worst, Math.abs(drawn(...at(d, s)) - ground(...at(d, 0)))); expect(worst).toBeLessThan(0.35);
    let deep = 0; for (let d = 1400; d < 2100; d += 25) for (const side of [-1, 1]) { const edge = ground(...at(d, 0)); let low = 0; for (let s = 30; s < 110; s += 4) low = Math.max(low, edge - ground(...at(d, side * s))); if (low > 1.4) deep++; } expect(deep).toBeGreaterThan(30);
  });
});
