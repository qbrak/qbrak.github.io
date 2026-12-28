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
