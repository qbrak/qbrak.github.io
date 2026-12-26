import { describe, expect, it } from 'vitest';
import { JOBS } from '../src/lav/jobs.ts';
import { HOSE, Plumbing, STROKE } from '../src/lav/plumbing.ts';
import { CART, Trailer } from '../src/lav/trailer.ts';

const run = (p: Plumbing, s: number) => { for (let i = 0; i < s * 30; i++) p.step(1 / 30); };
/** Do what the advice says until it says to go. */
function follow(p: Plumbing) {
  const log: string[] = []; for (let i = 0; i < 400; i++) { const n = p.next(); log.push(n.do); if (n.do === 'go') return log; if (n.do === 'twist') p.twist = 1; else if (n.do === 'pull') p.handle = 1; else if (n.do === 'push') p.handle = 0; else if (n.do === 'pump') p.stroke(); else if (n.do !== 'wait') expect(p.act(n.do), n.do).toBe(true); run(p, 0.3); } throw new Error(`Never done: ${log.slice(-8)}`);
}
const ready = (id = 'sun') => { const p = new Plumbing(JOBS.find(j => j.id === id)!.lav); p.act('gloves'); p.act('panel'); p.act('crack'); p.act('cap'); p.act('hose'); return p; };

describe('lav service', () => {
  for (const j of JOBS) it(`the advice does ${j.name} without spilling`, () => {
    const p = new Plumbing(j.lav); follow(p); expect(p.ground).toBeLessThan(0.1); expect(p.splash).toBeLessThan(0.05); expect(p.serviced).toBe(true); expect(p.left).toEqual([]); expect(p.slips.size).toBe(0);
  });
  it('nothing is lost: what was in the toilet is in the cart, on the ramp or still there', () => {
    const p = ready(); p.valve = true; p.fill = true; p.twist = 0.4; p.handle = 1; run(p, 3); p.stroke(); run(p, 20); expect(p.cart + p.ground + p.h + p.tank).toBeCloseTo(7 + STROKE, 2); expect(p.ground).toBeGreaterThan(0.1); expect(p.slips.has('leak')).toBe(true);
  });
  it('a loose coupling with the cart valve shut comes off', () => { const p = ready(); p.twist = 0.5; p.handle = 1; run(p, 12); expect(p.slips.has('pop')).toBe(true); expect(p.hose).toBe(false); expect(p.ground).toBeGreaterThan(2); });
  it('a locked one only backs up', () => { const p = ready(); p.twist = 1; p.handle = 1; run(p, 20); expect(p.h).toBeCloseTo(HOSE, 1); expect(p.ground).toBe(0); expect(p.drain()).toContain('backed'); });
  it('taking a full hose off empties it on your boots', () => { const p = ready(); p.twist = 1; p.handle = 1; run(p, 20); p.handle = 0; p.act('hose'); expect(p.ground).toBeCloseTo(HOSE, 1); });
  it('the donut holds everything back until it is pulled', () => { const p = ready('donut'); p.twist = 1; p.valve = true; p.handle = 1; run(p, 5); expect(p.waste).toBe(6); expect(p.drain()).toContain('nothing'); p.act('plug'); run(p, 25); expect(p.waste).toBeLessThan(0.05); });
  it('with the tank run empty and the T-handle nearly all the way, the advice goes on to rinsing', () => {
    const p = ready(); p.act('fill'); p.twist = 1; if (!p.valve) p.act('valve'); p.handle = 0.84; expect(p.next().do).toBe('pull'); run(p, 60); expect(p.next().do).toBe('pump');
  });
  it('day shift\'s present gets you if you do not look', () => { const p = new Plumbing(JOBS[2].lav); p.act('panel'); p.act('crack'); p.act('cap'); run(p, 5); expect(p.splash).toBeGreaterThan(0.9); expect(p.slips.has('shower')).toBe(true); });
  it('ice holds the hose', () => { const p = ready('denver'); p.twist = 1; p.valve = true; p.handle = 1; run(p, 6); expect(p.cart).toBe(0); for (let i = 0; i < 4; i++) p.act('kick'); run(p, 40); expect(p.cart).toBeCloseTo(38, 0); });
  it('too much blue comes up inside', () => { const p = ready(); p.fill = true; for (let i = 0; i < 40; i++) p.stroke(); expect(p.inside).toBeGreaterThan(1); });
  it('the cart keeps its drawbar length, cuts corners forward and folds going back', () => {
    const t = new Trailer(); t.set({ x: 0, z: 0 }, 0); for (let i = 1; i <= 200; i++) { const a = Math.min(Math.PI / 2, i * 0.01); t.follow({ x: 5 * Math.sin(a), z: -5 * (1 - Math.cos(a)) }, a); } expect(t.pose.yaw).toBeGreaterThan(1); expect(t.folded).toBe(false);
    const b = new Trailer(); b.set({ x: 0, z: 0 }, 0.12); let n = 0; while (!b.folded && n++ < 2000) b.follow({ x: -n * 0.01, z: 0 }, 0); expect(n * 0.01).toBeLessThan(12); void CART;
  });
});
