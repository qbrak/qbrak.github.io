import { expect, test, describe } from 'vitest';
import { AIRCRAFT, TowWorld, predictPath, rad, tugFor, tugPoseFor } from '../src/engine/index.ts';
import { holdBend } from '../src/game/bend.ts';

async function rig(type: string, end: 1 | -1, steer: number) {
  const w = await TowWorld.create(), spec = AIRCRAFT[type], tug = tugFor(spec), pose = { x: 0, z: 0, yaw: 0 }; w.setTug(tug, tugPoseFor(spec, tug, pose, steer, end)); const a = w.addAircraft('p', type, pose); a.steer = steer;
  for (let i = 0; i < 120; i++) w.step(); expect(w.hook()).toBe(true); return { w, bar: w.bars.get('p')! };
}
describe('the outline of wings and tail', () => {
  test.each([['ttx', 1], ['pc12', 1], ['pc12', -1], ['c560', 1]] as const)('keeps its length at the limit of the bar: %s, hooked at %i', async (type, end) => {
    const { w, bar } = await rig(type, end, rad(AIRCRAFT[type].maxTowAngle - 2)), dir = end, most = rad(bar.tug.spec.maxSteer);
    for (const wheel of [-most, 0, most]) {
      const rolled = predictPath(bar, wheel, dir, 10), way = holdBend(bar, rolled, dir, 10); expect(way.length).toBeGreaterThanOrEqual(50); expect(way.slice(0, rolled.length)).toEqual(rolled.map(q => q.aircraft));
      // No jump, no change of direction: a push goes on backwards.
      for (let i = rolled.length; i < way.length; i++) { const p = way[i - 1], q = way[i]; expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.21); expect((q.x - p.x) * Math.cos(p.yaw) - (q.z - p.z) * Math.sin(p.yaw)).toBeLessThan(0.001); }
    }
    w.dispose();
  });
  test('leaves a path alone that reaches its end', async () => { const { w, bar } = await rig('pc12', 1, 0), rolled = predictPath(bar, 0, 1, 12); expect(holdBend(bar, rolled, 1, 12)).toEqual(rolled.map(q => q.aircraft)); w.dispose(); });
});
