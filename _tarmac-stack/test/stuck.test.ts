import { expect, it } from 'vitest';
import { SnowGame } from '../src/snow/dig.ts';
import { Weather } from '../src/render/weather.ts';
import { SNOWS } from '../src/snow/jobs.ts';

it('says every plow job by its colors', () => { for (const l of SNOWS) { expect(l.how, l.id).toContain('blue snow'); expect(l.how, l.id).toContain('green'); } });
it('offers first gear before it calls the tug stuck fast', () => {
  const g = new SnowGame(new Weather()) as any, tug = { gear: 2, forwardSpeed: 0, throttle: -0.8 }; g.world = { tug, hooked: { aircraft: { nose: { at: {} }, mains: [], body: { world: () => ({ x: 0, z: 0 }) } } } }; g.layer = { depthAt: () => 0.2 }; g.ramp = { hang: 0, under: 'powder', deep: 0.2 };
  const pull = (s: number) => { for (let i = 0; i < s * 60; i++) g.bog(1 / 60); }; pull(3); expect(g.stuck).toBe(true); expect(g.plight).toContain('first');
  tug.gear = 1; pull(0.1); expect(g.stuck).toBe(false); pull(3); expect(g.plight).toContain('Stuck fast');
});
/** A plow on the snow job, with everything round it as told. */
const plowing = (o: { yaw?: number; back: number; behind?: number; speed?: number; throttle?: number }) => {
  const g = new SnowGame(new Weather()) as any, tug = { gear: 2, forwardSpeed: o.speed ?? 0, throttle: o.throttle ?? 0, body: { pos: { x: 0, z: 0 }, yaw: o.yaw ?? 0 } };
  g.world = { tug }; g.digger = { far: { x: 0, z: 0 }, fence: { x: 0, z: 0, w: 90, d: 70 }, here: { x: 3, z: 0, yaw: 0 }, down: true, full: 0, working: true }; g.layer = { home: false }; g.map = { image: { data: [] } }; g.job = { goal: 0.7 }; g.count = () => {}; g.lane = { c: 1, s: 0, off: 0, from: 0, to: 20 };
  for (const [k, v] of Object.entries({ stray: { back: o.back, side: 0 }, behind: o.behind === undefined ? null : { name: 'The Citation', far: o.behind }, blocked: null })) Object.defineProperty(g, k, { value: v }); return g.advice() as string;
};
it('never asks the plow to back up farther than there is room', () => {
  expect(plowing({ back: 9, throttle: -1 })).toContain('Back up 9 m more, to where the orange lane starts'); expect(plowing({ back: 9, throttle: -1, behind: 7 })).toContain('Back up 3 m more'); expect(plowing({ back: 9, throttle: -1, behind: 3.5 })).toContain('Go forward');
});
it('turns a plow that is across its lane by going forward where there is no room behind it', () => { expect(plowing({ back: 5, yaw: 1.5 })).toContain('Back up and turn round'); expect(plowing({ back: 5, yaw: 1.5, behind: 3 })).toContain('Go forward and steer right'); });
it('says once that a full blade has spilled onto cleared ground', () => {
  const g = new SnowGame(new Weather()) as any; g.world = { tug: { forwardSpeed: 1 } }; g.digger = { down: true }; g.job = {}; g.ramp = {}; g.spilled = true; Object.defineProperty(g, 'plowing', { value: true }); expect(g.hint()).toContain('ran off the full blade'); expect(g.hint()).toBeNull();
});
