import { describe, expect, it } from 'vitest';
import { AIR, type Kind, type Season } from '../src/render/air.ts';
import { bodies, sunAt, Weather } from '../src/render/weather.ts';

const KINDS: Kind[] = ['clear', 'fair', 'overcast', 'rain', 'storm', 'fog', 'flurries', 'snow', 'blizzard', 'smoke', 'dust'];
const run = (w: Weather, s: number, each?: () => void) => { for (let i = 0; i < s * 20; i++) { w.step(0.05); each?.(); } };
describe('sun over Billings', () => {
  // Published times for Billings, to within ten minutes: 21 June 5:25 and 21:08, 21 December 7:52 and 16:33.
  it('rises and sets on time', () => { for (const [day, up, down] of [[172, 5.42, 21.13], [355, 7.87, 16.55]]) { expect(Math.abs(sunAt(day, -0.83, false) - up)).toBeLessThan(0.17); expect(Math.abs(sunAt(day, -0.83, true) - down)).toBeLessThan(0.17); } });
  it('sets in the west and stands in the south at noon', () => { const s = bodies(281, sunAt(281, 0, true)).sun; expect(s.x).toBeGreaterThan(0.95); const n = bodies(281, 13).sun; expect(n.z).toBeLessThan(-0.7); expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1, 6); });
});
describe('weather', () => {
  it('keeps every number in range through a long run of its own making', () => {
    const w = new Weather(); w.rate = 10; w.air.day = 1; const seen = new Set<Kind>(); run(w, 9000, () => { seen.add(AIR.kind); for (const k of ['rain', 'snow', 'wet', 'snowLand', 'snowRamp', 'ice', 'lamps', 'through', 'flash', 'green', 'leaf', 'moonLit', 'cover', 'coverIn', 'smoke', 'dust', 'outflow', 'valley'] as const) if (!(AIR[k] >= 0 && AIR[k] <= 1.01)) throw new Error(`${k} ${AIR[k]}`); if (!(AIR.temp > -45 && AIR.temp < 45) || !(AIR.sight > 90) || !(AIR.hour >= 0 && AIR.hour < 24)) throw new Error(JSON.stringify(AIR)); }); expect(seen.size).toBeGreaterThan(5);
  });
  it('never makes snow in July or a thunderstorm in January by itself', () => { const w = new Weather(); for (const [s, no] of [['summer', ['snow', 'flurries', 'blizzard']], ['winter', ['storm', 'rain', 'smoke', 'dust']]] as [Season, Kind[]][]) { w.season(s); for (let i = 0; i <= 400; i++) expect(no).not.toContain(w.pick(i / 400)); } });
  it('rolls a storm in: wind first, then rain, then a wet ramp that dries again', () => {
    const w = new Weather(); w.auto = false; w.rate = 0; w.season('summer'); w.time(16); w.jump('clear'); const calm = AIR.wind; w.bring('storm', 45); let gust = 0, rainAt = 0, gustAt = 0, t = 0; run(w, 50, () => { t += 0.05; if (AIR.wind > gust) { gust = AIR.wind; gustAt = t; } if (!rainAt && AIR.rain > 0.3) rainAt = t; }); expect(gust).toBeGreaterThan(calm + 6); expect(gustAt).toBeLessThan(rainAt + 4); run(w, 20); expect(AIR.kind).toBe('storm'); expect(AIR.wet).toBeGreaterThan(0.8); w.bring('clear', 45); run(w, 260); expect(AIR.wet).toBeLessThan(0.05);
  });
  it('flashes at most three times in any second', () => { const w = new Weather(); w.auto = false; w.season('summer'); w.jump('storm'); const at: number[] = []; let last = 0, up = false, t = 0; run(w, 600, () => { t += 0.05; if (AIR.flash > last + 0.05 && !up) { at.push(t); up = true; } if (AIR.flash < last) up = false; last = AIR.flash; }); expect(at.length).toBeGreaterThan(60); for (let i = 3; i < at.length; i++) expect(at[i] - at[i - 3]).toBeGreaterThan(1); });
  it('comes back as it was saved', () => { const w = new Weather(); for (const k of KINDS) { w.season('winter'); w.jump(k); AIR.wet = 0.4; const s = w.save(); w.jump('clear'); w.load(s); expect(AIR.kind).toBe(k); expect(AIR.wet).toBeCloseTo(0.4, 5); } });
  it('moves a day on in an hour of play, and an old saved pace with it', () => { const w = new Weather(); w.time(10); run(w, 60); expect(AIR.hour).toBeCloseTo(10.4, 2); const s = w.save(); w.load({ ...s, v: undefined, rate: 1 }); expect(w.rate).toBe(0.4); w.load({ ...s, rate: 1 }); expect(w.rate).toBe(1); });
  it('knows how long the light lasts', () => { const w = new Weather(); w.season('summer'); w.time(18); const long = w.light!; w.season('winter'); expect(w.light ?? 0).toBeLessThan(long - 180); w.time(9); expect(w.light).toBeNull(); w.time(sunAt(AIR.day, -4, true) - 0.5); expect(w.light).toBeCloseTo(30, 0); w.time(23); expect(w.light).toBeNull(); });
  it('lifts dust ahead of a summer storm, and the rain lays it again', () => {
    const w = new Weather(); w.auto = false; w.rate = 0; w.season('summer'); w.time(16); w.jump('fair'); w.bring('storm', 45); let dust = 0, dry = 0, last = 0, jump = 0; run(w, 55, () => { if (AIR.dust > dust) { dust = AIR.dust; dry = AIR.rain; } jump = Math.max(jump, Math.abs(AIR.dust - last)); last = AIR.dust; }); expect(dust).toBeGreaterThan(0.3); expect(dry).toBeLessThan(0.3); expect(jump).toBeLessThan(0.05); expect(AIR.dust).toBeLessThan(0.02);
    w.season('spring'); w.jump('rain'); w.bring('storm', 45); dust = 0; run(w, 55, () => { dust = Math.max(dust, AIR.dust); }); expect(dust).toBeLessThan(0.05);
  });
  it('keeps dust off wet and snowy ground', () => { const w = new Weather(); w.season('summer'); w.time(15); w.jump('fair'); const any = () => Array.from({ length: 401 }, (_, i) => w.pick(i / 400)).includes('dust'); AIR.wet = 0; expect(any()).toBe(true); AIR.wet = 0.6; expect(any()).toBe(false); });
  it('lets mist lie in the valley at sunrise only', () => { const w = new Weather(); w.auto = false; w.season('autumn'); w.jump('clear'); w.time(sunAt(AIR.day, 1, false)); expect(AIR.valley).toBeGreaterThan(0.3); w.time(13); expect(AIR.valley).toBe(0); w.time(sunAt(AIR.day, 1, true)); expect(AIR.valley).toBe(0); });
});

it('snow does not follow a warm afternoon, and it does not melt away within one short job', () => {
  const w = new Weather(); w.air.day = 281; w.air.hour = 14; w.jump('fair'); for (let r = 0; r < 1; r += 0.005) expect(['snow', 'flurries', 'blizzard', 'fog']).not.toContain(w.pick(r));
  w.air.day = 20; w.jump('fair'); expect(Array.from({ length: 200 }, (_, i) => w.pick(i / 200))).toContain('snow');
  w.air.day = 281; w.air.hour = 9; w.rate = 0.4; w.auto = false; w.jump('snow'); const t0 = w.air.temp; w.bring('fair', 50); for (let i = 0; i < 120 * 5; i++) w.step(0.2); expect(w.air.temp - t0).toBeLessThan(11); expect(w.air.snowRamp).toBeGreaterThan(0.2);
});
