import { beforeAll, describe, expect, it } from 'vitest';
import { AIR, type Kind, type V3 } from '../src/render/air.ts';
import { cloudMap, DRIFT, gloom, through } from '../src/render/cloud.ts';
import { cloudNoise } from '../src/render/gfx/ground.ts';
import { HEAVEN, LIGHT, lightUp } from '../src/render/sky.ts';
import { sunAt, Weather } from '../src/render/weather.ts';

// The real noise that the clouds in the picture are cut from, so that a gap here is a gap on the screen.
beforeAll(() => { const n = 1024, soft = cloudNoise(n), d = new Uint8Array(n * n * 4); for (let i = 0; i < soft.length; i++) d[i * 4 + 2] = soft[i]; cloudMap(d, n); });
const DIRS: V3[] = []; for (let e = 1; e < 90; e += 4) for (let a = 0; a < 360; a += 7) { const r = Math.PI / 180, c = Math.cos(e * r); DIRS.push({ x: Math.sin(a * r) * c, y: Math.sin(e * r), z: Math.cos(a * r) * c }); }
const clearest = () => Math.max(...DIRS.map(v => through(v))), still = (k: Kind, hour = 0.5) => { const w = new Weather(); w.auto = false; w.rate = 0; w.season(k === 'snow' || k === 'blizzard' || k === 'flurries' ? 'winter' : 'summer'); w.time(hour); w.jump(k); return w; };
/** Too faint to see: a star is about half as bright as white paper. */ const GONE = 0.01;
const CLOSED: Kind[] = ['overcast', 'rain', 'storm', 'fog', 'flurries', 'snow', 'blizzard'];

describe('the sky', () => {
  it('never shows a star, the moon or the sun through closed cloud, wherever the wind has blown it', () => {
    for (const k of CLOSED) { still(k); for (let i = 0; i < 12; i++) { DRIFT.x = i * 7.3; DRIFT.y = i * -4.1; expect(clearest(), k).toBeLessThan(GONE); } }
  });
  it('shows no star while it rains or snows, not even as the weather changes', () => {
    for (const [a, b] of [['fair', 'rain'], ['rain', 'clear'], ['clear', 'snow'], ['snow', 'fair'], ['fair', 'flurries'], ['storm', 'clear'], ['clear', 'storm']] as [Kind, Kind][]) {
      const w = still(a); w.bring(b, 45); for (let i = 0; i < 480; i++) { w.step(0.1); if (i % 8 || Math.max(AIR.rain, AIR.snow) < 0.1) continue; const up = Math.max(...DIRS.filter(v => v.y > 0.85).map(v => through(v))); expect(up, `${a} to ${b}`).toBeLessThan(GONE); }
    }
  });
  it('shows them through real gaps: many in a clear sky, some between clouds', () => {
    still('clear'); expect(DIRS.filter(v => through(v) > 0.9).length / DIRS.length).toBeGreaterThan(0.85); still('fair'); const open = DIRS.filter(v => through(v) > 0.8).length / DIRS.length; expect(open).toBeGreaterThan(0.35); expect(open).toBeLessThan(0.9); expect(Math.min(...DIRS.map(v => through(v)))).toBeLessThan(0.05);
    still('smoke'); expect(clearest()).toBeLessThan(0.15);
  });
  it('throws no shadows without a sun, and brings them back with it', () => {
    for (const k of CLOSED) { still(k, 13); lightUp(0, 0); expect(LIGHT.power, k).toBeLessThan(0.02); expect(AIR.through).toBeLessThan(GONE); }
    still('clear', 13); lightUp(0, 0); expect(LIGHT.power).toBeGreaterThan(2.5);
  });
  it('dims the sun just when a cloud stands in front of it, slowly enough to follow', () => {
    const w = still('fair', 13); let lit = 0, last = AIR.through, jump = 0, low = 1, off = 0; const n = 24000; for (let i = 0; i < n; i++) { w.step(0.05); lightUp(0.05, 0); off += Math.abs(AIR.through - through(AIR.sun, true)); jump = Math.max(jump, Math.abs(AIR.through - last)); last = AIR.through; low = Math.min(low, last); if (last > 0.6) lit++; }
    expect(off / n).toBeLessThan(0.02); expect(jump).toBeLessThan(0.04); expect(lit / n).toBeGreaterThan(0.5); expect(low).toBeLessThan(0.3);
  });
  it('gets darker the thicker a closed cloud is, and lights it from the town at night only', () => {
    const d = (['flurries', 'overcast', 'rain', 'storm'] as Kind[]).map(k => { still(k); return AIR.dark; }); for (let i = 1; i < d.length; i++) expect(d[i]).toBeGreaterThan(d[i - 1]); expect(gloom(0.5, 40)).toBe(0);
    still('overcast'); lightUp(0, 0); expect(HEAVEN.deepV.value.w).toBeGreaterThan(0.05); still('overcast', 13); lightUp(0, 0); expect(HEAVEN.deepV.value.w).toBe(0);
  });
  it('changes light without a jump, whatever follows what, at any hour', () => {
    const all: Kind[] = ['clear', 'fair', 'overcast', 'rain', 'storm', 'fog', 'flurries', 'snow', 'blizzard', 'smoke', 'dust']; const day = new Weather(); day.season('autumn');
    for (const hour of [0.5, 13, sunAt(AIR.day, 3, true)]) for (const a of all) for (const b of all) { if (a === b) continue; const w = still(a, hour); w.bring(b, 45); lightUp(0, 0); let v = [LIGHT.fill, LIGHT.env, HEAVEN.hazeC.value.g, HEAVEN.mist.value.w]; for (let i = 0; i < 460; i++) { w.step(0.1); AIR.flash = 0; lightUp(0.1, 0); const n = [LIGHT.fill, LIGHT.env, HEAVEN.hazeC.value.g, HEAVEN.mist.value.w]; n.forEach((x, k) => { if (Math.abs(x - v[k]) > 0.09 * Math.max(1, v[k])) throw new Error(`${a} to ${b} at ${hour.toFixed(1)}, number ${k}: ${v[k]} to ${x}`); }); v = n; } }
  });
});
