import { expect, test } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, tugFor, tugPoseFor } from '../src/engine/index.ts';

test.each(Object.keys(TUGS))('%s with the lever at rest stands where it stopped', async id => {
  const w = await TowWorld.create(); w.setTug(TUGS[id], { x: 0, z: 0, yaw: 0.7 }); for (let i = 0; i < 240; i++) w.step(); w.tug.throttle = 0.4; for (let i = 0; i < 240; i++) w.step(); w.tug.throttle = 0; for (let i = 0; i < 480; i++) w.step();
  const a = { ...w.tug.body.pos }; for (let i = 0; i < 2400; i++) w.step(); const b = w.tug.body.pos; expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeLessThan(0.001); w.dispose();
});
test.each(['c90', 'pc12', 'glex'])('%s: a pin that fits still fits ten seconds later', async type => {
  const s = AIRCRAFT[type], t = tugFor(s), pose = { x: 0, z: 0, yaw: 0 }, w = await TowWorld.create(); w.setTug(t, tugPoseFor(s, t, pose, 0, 1)); w.addAircraft('p', type, pose); for (let i = 0; i < 240; i++) w.step();
  const b = w.bars.get('p')!, r = b.closestRing; w.tug.body.rb.setTranslation({ ...w.tug.body.rb.translation(), x: w.tug.body.pos.x + r.ahead * Math.cos(w.tug.body.yaw) * r.end - 0.012 * Math.cos(w.tug.body.yaw) * r.end }, true); for (let i = 0; i < 60; i++) w.step();
  expect(w.seated).toBe(b); for (let i = 0; i < 2400; i++) { w.step(); expect(w.seated).toBe(b); } w.hook(); expect(w.hooked).toBe(b); w.dispose();
}, 20000);
