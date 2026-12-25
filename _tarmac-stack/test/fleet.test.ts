import { expect, it } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, tugPoseFor } from '../src/engine/index.ts';
import { LOADER } from '../src/snow/digger.ts';

it('leaves each machine where it was, solid, and drives on with the next', async () => {
  const w = await TowWorld.create(), at = { x: 0, z: 0, yaw: 0 }; w.addAircraft('c', 'c560', at); w.park('tug', TUGS.open5, tugPoseFor(AIRCRAFT.c560, TUGS.open5, at), true); w.park('plow', LOADER, { x: 40, z: 0, yaw: 0 });
  w.board('tug'); for (let i = 0; i < 60; i++) w.step(); expect(w.hook()).toBe(true); w.aircraft[0].parkingBrake = false; w.tug.throttle = -0.4; for (let i = 0; i < 2400; i++) w.step(); const left = { ...w.tug.body.pos }; expect(Math.abs(w.aircraft[0].body.pos.x)).toBeGreaterThan(0.5); w.aircraft[0].parkingBrake = true;
  w.board('plow'); expect(w.hooked).toBeNull(); w.tug.gear = 3; w.tug.throttle = 1; const from = w.tug.body.pos.x; for (let i = 0; i < 2400; i++) w.step(); expect(Math.abs(w.tug.body.pos.x - from)).toBeGreaterThan(3); expect(w.machine('tug')!.body.pos.x).toBeCloseTo(left.x, 1); expect(w.standing.map(o => o.name)).toEqual(['tug']);
  w.board('tug'); w.tug.throttle = 0; for (let i = 0; i < 240; i++) w.step(); expect(w.tug.body.pos.x).toBeCloseTo(left.x, 0); expect(w.bars.get('c')!.stowed).toBe(false);
});
it('reports driving into a standing machine by its name', async () => {
  const w = await TowWorld.create(); w.addAircraft('c', 'c560', { x: 100, z: 0, yaw: 0 }); w.park('tug', TUGS.open5, { x: 0, z: 0, yaw: 0 }, true); w.park('plow', LOADER, { x: 9, z: 0, yaw: 0 }); w.board('tug'); w.tug.gear = 3; w.tug.throttle = 1; for (let i = 0; i < 2400; i++) w.step();
  expect(w.drainEvents().some(e => e.type === 'contact' && [e.a, e.b].includes('plow'))).toBe(true); expect(w.machine('plow')!.body.pos.x).toBeCloseTo(9, 1);
});
