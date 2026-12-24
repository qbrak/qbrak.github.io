import { describe, expect, it } from 'vitest';
import { HEAVEN, lightUp } from '../src/render/sky.ts';
import { Weather, type SEASONS } from '../src/render/weather.ts';
import type { Kind } from '../src/render/air.ts';

/** Let `to` replace `from`, and return the strongest rainbow, how long it could be seen, and the biggest step between two frames. */
function change(season: keyof typeof SEASONS, from: Kind, to: Kind, hour: number) {
  const w = new Weather(); w.auto = false; w.season(season); w.time(hour); w.jump(from); w.bring(to, 50); let most = 0, seen = 0, jump = 0, last = 0;
  for (let i = 0; i < 3000 && (w.turning || last > 0); i++) { w.step(0.05); lightUp(0.05, 0); const b = HEAVEN.bow.value.x; most = Math.max(most, b); if (b > 0.2) seen += 0.05; jump = Math.max(jump, Math.abs(b - last)); last = b; }
  return { most, seen, jump, last };
}
describe('rainbow', () => {
  it('stands for a while when rain clears in the evening, and comes and goes softly', () => {
    for (const [s, k, h] of [['summer', 'rain', 19.4], ['summer', 'storm', 19.4], ['spring', 'rain', 18.8]] as const) { const r = change(s, k, 'fair', h); expect(r.most).toBeGreaterThan(0.6); expect(r.seen).toBeGreaterThan(20); expect(r.jump).toBeLessThan(0.03); expect(r.last).toBe(0); }
  });
  it('needs a low sun', () => { expect(change('summer', 'rain', 'fair', 13).most).toBe(0); expect(change('summer', 'rain', 'fair', 23).most).toBe(0); });
  it('needs rain that moves off to open sky', () => { for (const [a, b] of [['fair', 'clear'], ['fair', 'rain'], ['rain', 'overcast'], ['rain', 'storm']] as const) expect(change('summer', a, b, 19.4).most).toBe(0); expect(change('winter', 'snow', 'clear', 15.5).most).toBe(0); });
});
