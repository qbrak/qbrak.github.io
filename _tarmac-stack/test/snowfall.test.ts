import { expect, it } from 'vitest';
import { Weather } from '../src/render/weather.ts';

const run = (w: Weather, secs: number) => { for (let i = 0; i < secs * 10; i++) w.step(0.1); };
it('lays more snow for as long as it falls, faster in a blizzard, up to a limit, and none in summer', () => {
  const after = (k: 'snow' | 'blizzard' | 'clear', secs: number) => { const w = new Weather(); w.auto = false; w.season('winter'); w.time(11); w.jump(k); expect(w.air.snowDeep).toBeLessThan(0.001); run(w, secs); return w.air.snowDeep; };
  const a = after('snow', 60), b = after('blizzard', 60); expect(a).toBeGreaterThan(0.005); expect(b).toBeGreaterThan(a * 1.3); expect(after('blizzard', 1200)).toBeCloseTo(0.12, 3); expect(after('clear', 60)).toBe(0);
});
it('lets it melt slowly once it is over and warm', () => {
  const w = new Weather(); w.auto = false; w.season('winter'); w.time(11); w.jump('blizzard'); run(w, 120); const d = w.air.snowDeep; w.air.day = 170; w.bring('clear', 5); run(w, 6); const e = w.air.snowDeep; expect(e).toBeGreaterThan(d * 0.5); run(w, 100); expect(w.air.snowDeep).toBeLessThan(e - 0.002);
});
