import { expect, test } from 'vitest';
import { TUGS } from '../src/engine/index.ts';
import { LANDS, LIFTS, SILL, STAND, STEPS, board, climb, ready } from '../src/render/climb.ts';
import { tugLayout } from '../src/render/tug-mesh.ts';

/** Hip bone to ankle, straight, and how far the ankle is above the sole. */
const LEG = 0.858, ANKLE = 0.088;
for (const s of Object.values(TUGS)) test(`getting off the ${s.name}: feet stay out of the floor and the ground, and end up under the driver`, () => {
  const seat = tugLayout(s).seat, at = climb(seat.y); expect(seat.z - (-s.width / 2), 'the open side').toBeCloseTo(-SILL, 5);
  for (let i = 0; i <= 200; i++) {
    const u = i / 200, q = at(u);
    for (const k of ['L', 'R'] as const) { const [, y, z] = q.feet[k].heel; expect(y, `${k} ${u} ground`).toBeGreaterThanOrEqual(-seat.y - 1e-6); if (z > SILL - 0.04) expect(y, `${k} ${u} floor`).toBeGreaterThanOrEqual(-0.3); }
    // Whatever carries the weight is within reach of the hip. From the tallest tug the left foot hangs for a moment first.
    if (u > (seat.y > 1 ? 0.62 : LANDS.L + 0.05)) { const [x, y, z] = q.feet.L.heel; expect(Math.hypot(q.hip[0] - x - 0.05, q.hip[1] - 0.016 - y - ANKLE, q.hip[2] - 0.08 - z), `left leg ${u}`).toBeLessThan(LEG + 0.03); }
    if (u < LIFTS) { const [x, y, z] = q.feet.R.heel; expect(Math.hypot(q.hip[0] - x - 0.05, q.hip[1] - y - ANKLE, q.hip[2] + 0.08 - z), `right leg ${u}`).toBeLessThan(LEG); }
  }
  const sit = at(0), up = at(1); expect(sit.away).toBe(0); expect(sit.hip).toEqual([0, 0.086, 0]); expect(sit.free).toEqual({ L: 0, R: 0 }); expect(up.hip[2]).toBe(STAND.z); expect(up.feet.L.heel[1]).toBeCloseTo(-seat.y, 6); expect(up.feet.R.heel[1]).toBeCloseTo(-seat.y, 6);
});
for (const s of Object.values(TUGS)) test(`getting on the ${s.name}: feet stay out of the floor and the ground, and it joins up with standing and sitting`, () => {
  const o = tugLayout(s), seat = o.seat, hood = o.front - seat.x, on = board(seat.y, hood), off = climb(seat.y);
  for (let i = 0; i <= 200; i++) {
    const v = i / 200, q = on(1 - v);
    for (const k of ['L', 'R'] as const) { const [, y, z] = q.feet[k].heel; expect(y, `${k} ${v} ground`).toBeGreaterThanOrEqual(-seat.y - 1e-6); if (z > SILL - 0.04) expect(y, `${k} ${v} floor`).toBeGreaterThanOrEqual(-0.3); }
    if (v < (seat.y > 1 ? 0.55 : 0.58)) { const [x, y, z] = q.feet.L.heel; expect(Math.hypot(q.hip[0] - x - 0.05, q.hip[1] - 0.016 - y - ANKLE, q.hip[2] - 0.1 - z), `left leg ${v}`).toBeLessThan(LEG + 0.07); /* The heel is off the ground, which gives that much. */ }
    if (v > STEPS.R) { const [x, y, z] = q.feet.R.heel; expect(Math.hypot(q.hip[0] - x - 0.05, q.hip[1] - y - ANKLE, q.hip[2] + 0.1 - z), `right leg ${v}`).toBeLessThan(LEG); }
  }
  // Sitting it is the same as before getting off, and standing it is the same body, a little further ahead.
  for (const u of [0, 1]) { const a = on(u), b = off(u), dx = u ? ready(hood).x - STAND.x : 0; expect(a.away).toBe(b.away); a.hip.forEach((x, i) => expect(x).toBeCloseTo(b.hip[i] + (i ? 0 : dx), 6)); expect(a.yaw).toBeCloseTo(b.yaw, 6); expect(a.lean).toBeCloseTo(b.lean, 6); expect(a.free).toEqual(b.free); for (const k of ['L', 'R'] as const) a.feet[k].heel.forEach((x, i) => expect(x).toBeCloseTo(b.feet[k].heel[i] + (i ? 0 : dx), 1)); }
  // He leans on the hood with both feet still on the ground, before the first step up.
  const q = on(1 - 0.25); expect(q.prop!.on).toBeGreaterThan(0.95); expect(q.free.R).toBe(0); for (const k of ['L', 'R'] as const) expect(q.feet[k].heel[1]).toBeCloseTo(-seat.y, 6); expect(q.lean).toBeLessThan(-0.3);
});
