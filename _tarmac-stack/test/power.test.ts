import { describe, expect, it } from 'vitest';
import { JOBS, setUp } from '../src/power/jobs.ts';
import { Procedure, SHUTDOWN, chockAt } from '../src/power/procedure.ts';

const run = (p: Procedure, s: number) => { for (let t = 0; t < s; t += 0.05) p.step(0.05); };
const chocked = () => { const p = new Procedure('arrive'); p.greeted = true; run(p, SHUTDOWN + 30); p.setChock('front'); p.setChock('back'); return p; };

describe('ground power and chocks', () => {
  it('asks for the chocks first, then power with the switch still off', () => {
    const p = new Procedure('arrive'); run(p, 60); expect(p.beacon).toBe(true); /* The crew shuts down once somebody is there. */ p.greeted = true; run(p, SHUTDOWN + 30); expect(p.beacon).toBe(false); expect(p.need(true, null, false)).toBe('chocks');
    p.setChock('front'); expect(p.chocked).toBe(false); p.setChock('back'); expect(p.need(false, null, false)).toBe('bring'); expect(p.need(true, null, false)).toBe('generator');
    p.startGenerator(); expect(p.need(true, null, false)).toBe('cable'); /* It settles while the cable is carried over. */ run(p, 8); p.plug = 'hand'; expect(p.need(true, 'plug', false)).toBe('plug');
    expect(p.plugIn()).toBe(false); expect(p.need(true, null, false)).toBe('power'); p.power(true); expect(p.need(true, null, false)).toBe('done'); expect(p.faults).toEqual([]);
  });
  it('arcs when the plug goes in live', () => { const p = chocked(); p.startGenerator(); run(p, 8); p.power(true); p.plug = 'hand'; expect(p.plugIn()).toBe(true); expect(p.faults.length).toBe(1); });
  it('counts each mistake once', () => { const p = new Procedure('arrive'); expect(p.fault('beacon')).toBe(true); expect(p.fault('beacon')).toBe(false); expect(p.faults).toEqual(['beacon']); });
  it('goes backwards when the aircraft leaves', () => {
    const p = new Procedure('depart'); for (let i = 0; i < 2000 && p.need(true, null, false) === 'signal'; i++) p.step(0.05); expect(p.need(true, null, false)).toBe('off'); p.power(false); p.stopGenerator(); expect(p.need(true, null, false)).toBe('unplug'); expect(p.unplug()).toBe(false);
    p.plug = 'cart'; expect(p.need(true, null, false)).toBe('clear'); p.cleared = true; for (let i = 0; i < 2000 && !p.free; i++) p.step(0.05); expect(p.need(true, null, false)).toBe('unchock'); p.pullChock('front'); p.pullChock('back'); expect(p.need(true, 'chocks', false)).toBe('show'); expect(p.faults).toEqual([]);
  });
  it('puts the chock where its slope touches the tyre', () => { const r = 0.23, a = 0.98, x = chockAt(r, a); /* The distance from the hub to the sloping face is the radius. */ expect(Math.abs(x * Math.sin(a) + r * Math.cos(a))).toBeCloseTo(r, 3); });
  it('starts every job with nothing touching', async () => { for (const j of JOBS) { const w = await setUp(j); for (let i = 0; i < 60; i++) w.advance(1 / 60); expect(w.drainEvents().filter(e => e.type === 'contact')).toEqual([]); w.dispose(); } });
});
