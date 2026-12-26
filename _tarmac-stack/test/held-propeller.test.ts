import { expect, test } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, propX } from '../src/engine/index.ts';

const HELD = Object.values(AIRCRAFT).filter(s => s.engines.held !== undefined);
/** Can the tug stand under the propeller, its near side `off` metres from the hub's line, without touching it? */
async function touches(type: string, off: number, turning = false) {
  const w = await TowWorld.create(), a = w.addAircraft('p', type, { x: 0, z: 0, yaw: 0 }), s = a.spec, e = s.engines, side = e.z ? 1 : -1; a.parkingBrake = true; a.live = turning;
  w.setTug(TUGS.open5, { x: propX(s) + 1.4, z: side * (e.z + off + TUGS.open5.width / 2), yaw: 0 }); w.drainEvents(); w.step(); const near = w.tugClearance(); for (let i = 0; i < 60; i++) w.step(); const hit = w.drainEvents().some(q => q.type === 'contact' && [q.partA, q.partB].some(n => n.includes('propeller'))); if (!hit) expect(near?.distance ?? 9, `${type} ${off} ${near?.partB}`).toBeGreaterThan(0); w.dispose(); return hit;
}
test('the PC-12 and the King Airs are towed with the propeller held', () => { expect(HELD.map(s => s.id).sort()).toEqual(['b350', 'c90', 'pc12']); });
test('a held propeller leaves the tug the gap beside its low blades, a turning one does not', async () => {
  const pc = AIRCRAFT.pc12.engines.prop! / 2; expect(await touches('pc12', 0.95)).toBe(false); expect(await touches('pc12', 0.95, true)).toBe(true); expect(await touches('pc12', 0.4)).toBe(true); expect(await touches('pc12', pc + 0.1, true)).toBe(false);
  for (const t of ['c90', 'b350']) { expect(await touches(t, 0.6), t).toBe(false); expect(await touches(t, 0.6, true), t).toBe(true); expect(await touches(t, 0), t).toBe(true); }
});
