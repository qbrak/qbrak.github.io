import { expect, it } from 'vitest';
import * as THREE from 'three';
import { coverCar } from '../src/render/car-snow.ts';
import { measures } from '../src/render/cars.ts';
import { DEEP, Drifts, pile } from '../src/render/snowdrift.ts';
import { Weather } from '../src/render/weather.ts';

const run = (w: Weather, secs: number) => { for (let i = 0; i < secs * 10; i++) w.step(0.1); };
it('lays more snow for as long as it falls, faster in a blizzard, up to a limit, and none in summer', () => {
  const after = (k: 'snow' | 'blizzard' | 'clear', secs: number) => { const w = new Weather(); w.auto = false; w.season('winter'); w.time(11); w.jump(k); expect(w.air.snowDeep).toBeLessThan(0.001); run(w, secs); return w.air.snowDeep; };
  const a = after('snow', 60), b = after('blizzard', 60); expect(a).toBeGreaterThan(0.005); expect(b).toBeGreaterThan(a * 1.3); expect(after('blizzard', 1200)).toBeCloseTo(0.12, 3); expect(after('clear', 60)).toBe(0);
});
it('lets it melt slowly once it is over and warm', () => {
  const w = new Weather(); w.auto = false; w.season('winter'); w.time(11); w.jump('blizzard'); run(w, 120); const d = w.air.snowDeep; w.air.day = 170; w.bring('clear', 5); run(w, 6); const e = w.air.snowDeep; expect(e).toBeGreaterThan(d * 0.5); run(w, 100); expect(w.air.snowDeep).toBeLessThan(e - 0.002);
});
it('piles up on roofs and cars as well, also where the ramp is plowed, and melts off from the top before the white goes', () => {
  const w = new Weather(); w.auto = false; w.season('winter'); w.time(11); w.jump('blizzard'); w.air.snowRamp = 0; run(w, 60); const d = w.air.snowTop; expect(d).toBeGreaterThan(0.02); pile(w.air.snowLand, 0); const thin = DEEP.value; pile(w.air.snowLand, d); expect(DEEP.value).toBeGreaterThan(thin * 1.15);
  w.air.day = 170; w.bring('clear', 5); let whole = true; for (let i = 0; i < 400; i++) { run(w, 1); if (w.air.snowTop > 0.003 && w.air.snowLand < 0.84) whole = false; } expect(whole).toBe(true); expect(w.air.snowTop).toBe(0); expect(w.air.snowLand).toBeLessThan(0.1); pile(w.air.snowLand, w.air.snowTop); expect(DEEP.value).toBe(0);
});
it('lies on every kind of car, above the metal and inside its outline', () => {
  for (const name of ['sedan', 'saloon', 'hatch', 'crossover', 'wagon', 'suv', 'boxy', 'van', 'crew', 'trail', 'work', 'capped'] as const) {
    const b = measures(name), d = new Drifts(); coverCar(d, b, new THREE.Matrix4(), 1); const g = d.mesh().geometry, p = g.attributes.position, r = g.attributes.rise; let top = 0; for (let i = 0; i < p.count; i++) { expect(Number.isFinite(p.getY(i)), name).toBe(true); expect(Math.abs(p.getX(i)), name).toBeLessThan(b.l / 2 + 0.02); expect(Math.abs(p.getZ(i)), name).toBeLessThan(b.w / 2 + 0.05); expect(r.getX(i)).toBeGreaterThanOrEqual(0); top = Math.max(top, p.getY(i)); }
    expect(top - Math.max(b.cab[1][1], b.cab[2][1]), name).toBeGreaterThan(0.06); expect(g.index!.count / 3, name).toBeLessThan(400);
  }
});
