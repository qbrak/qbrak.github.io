import { describe, expect, test } from 'vitest';
import { AIRCRAFT, REVS, TUGS, TowWorld, styledTug, tugFor, tugPoseFor, type Gear } from '../src/engine/index.ts';
import { EngineLife, type EngineLoad, type EngineNews } from '../src/game/engine-life.ts';

const idle: EngineLoad = { ask: 0, pace: 0, towing: false, busy: false }, drive = { ...idle, ask: 0.6, pace: 0.6 }, lug = { ...idle, ask: 1, pace: 0.05, towing: true };
/** Seconds until some news, or the limit. */
const until = (e: EngineLife, l: EngineLoad, s: number): [EngineNews, number] => { for (let t = 0; t < s; t += 0.05) { const n = e.update(0.05, l); if (n) return [n, t]; } return [null, s]; };
const warm = () => { const e = new EngineLife(true); e.update(0.05, drive); return e; };

describe('the tired engine', () => {
  test('ordinary driving never kills it, and neither does reading the screen before the first move', () => {
    expect(until(warm(), drive, 900)[0]).toBeNull(); expect(until(new EngineLife(true), idle, 900)[0]).toBeNull();
    const e = warm(); for (let i = 0; i < 40; i++) { expect(until(e, idle, 15)[0]).toBeNull(); expect(until(e, drive, 8)[0]).toBeNull(); }
  });
  test('it coughs before it dies, and the right answer saves it', () => {
    const e = warm(), [a, t] = until(e, idle, 120); expect(a).toBe('cough'); expect(t).toBeGreaterThan(30); expect(until(e, drive, 5)[0]).toBe('saved');
    const f = warm(); expect(until(f, lug, 60)[0]).toBe('cough'); expect(f.cause).toBe('lug'); expect(until(f, { ...lug, ask: 0.5 }, 5)[0]).toBe('saved');
  });
  test('a cough that is ignored kills it, one tap restarts it, and it cannot die again at once', () => {
    const e = warm(); until(e, idle, 120); const [d, w] = until(e, idle, 20); expect(d).toBe('died'); expect(w).toBeGreaterThan(4); expect(e.off).toBe(true); expect(until(e, drive, 60)[0]).toBeNull();
    expect(e.start()).toBe(true); expect(e.start()).toBe(false); const [s, c] = until(e, drive, 5); expect(s).toBe('started'); expect(c).toBeLessThan(1.5); expect(e.off).toBe(false); expect(until(e, idle, 60)[0]).toBeNull();
  });
  test('it holds on during close work, and the other tugs never cough', () => {
    const e = warm(); expect(until(e, { ...idle, busy: true }, 600)[0]).toBeNull(); until(e, idle, 120); expect(e.state).toBe('cough'); expect(until(e, { ...idle, busy: true }, 600)[0]).toBeNull();
    const f = new EngineLife(false); f.update(0.05, drive); expect(until(f, idle, 900)[0]).toBeNull(); expect(until(f, lug, 900)[0]).toBeNull();
  });
  test.each(['pc12', 'c750', 'b77w'])('dying in the middle of a tow breaks nothing: %s', async type => {
    for (const gear of [1, 2, 3] as Gear[]) {
      const w = await TowWorld.create(), s = AIRCRAFT[type], tug = tugFor(s), pose = { x: 0, z: 0, yaw: 0 }; w.setTug(tug, tugPoseFor(s, tug, pose)); const a = w.addAircraft('p', type, pose); w.step(); w.hook(); a.parkingBrake = false; w.tug.gear = gear;
      const run = (t: number, f: () => void) => { for (let i = 0; i < t * 240; i++) { f(); w.step(); } }; run(9, () => { w.tug.throttle = Math.max(-0.6, w.tug.throttle - 0.6 / 240); }); const v = Math.abs(w.tug.forwardSpeed); expect(v).toBeGreaterThan(0.1);
      // As the game does it: the pull goes in under half a second and the crew's gentle brake comes on.
      run(25, () => { w.tug.throttle = Math.min(0, w.tug.throttle + 2.5 / 240); w.tug.brake = Math.min(0.35, w.tug.brake + 1.2 / 240); }); expect(Math.abs(w.tug.forwardSpeed)).toBeLessThan(0.05); expect(w.drainEvents().filter(e => e.type.startsWith('pin') || e.type === 'contact')).toEqual([]);
    }
  }, 30000);
  test('the white tug drives exactly like the burgundy one', () => { const { style, ...white } = styledTug(TUGS.open8, 'white'); expect(style).toBe('white'); expect(white).toEqual(TUGS.open8); });
});

describe('long and heavy tows', () => {
  const haul: EngineLoad = { ask: 0.6, pace: 0.6, towing: true, heavy: 1, busy: false }, tired = (luck: number) => { const e = new EngineLife(true, () => luck); e.update(0.05, drive); return e; };
  test('a short or light tow never tires it, a long heavy one does now and then', () => {
    for (const luck of [0, 0.5, 1]) { expect(until(tired(luck), haul, 120)[0]).toBeNull(); expect(until(tired(luck), { ...haul, heavy: 0.2 }, 240)[0]).toBeNull(); }
    let n = 0; for (let i = 0; i < 100; i++) if (until(tired(i / 100), haul, 200)[0] === 'cough') n++; expect(n).toBeGreaterThan(15); expect(n).toBeLessThan(45);
  });
  test('the light comes on well before the cough, and the engine dies if nobody lets go', () => {
    const e = tired(0.2); let lit = 0; while (e.state === 'running') { e.update(0.05, haul); if (e.warning) lit += 0.05; } expect(lit).toBeGreaterThan(15); expect(e.cause).toBe('haul'); expect(until(e, { ...haul, ask: 0.4 }, 20)[0]).toBe('died');
    e.start(); expect(until(e, haul, 5)[0]).toBe('started'); expect(until(e, haul, 120)[0]).toBeNull();
  });
  test('letting go of the lever saves it, and a rest in good time stops it from coughing at all', () => {
    const e = tired(0); until(e, haul, 400); expect(e.state).toBe('cough'); expect(until(e, { ...haul, ask: 0 }, 5)[0]).toBe('saved'); expect(e.warning).toBe(false); expect(until(e, haul, 40)[0]).toBeNull();
    const f = tired(0); for (let i = 0; i < 20; i++) { expect(until(f, haul, 60)[0]).toBeNull(); expect(until(f, { ...haul, ask: 0, pace: 0 }, 21)[0]).toBeNull(); }
  });
});

test('the engine light is steady when it gets hot, then blinks two for idling and three for lugging', () => {
  const flashes = (e: EngineLife) => { let n = 0, was = false; for (let t = 0; t < 1.6; t += 0.01) { const on = e.light(t); if (on && !was) n++; was = on; } return n; };
  const e = warm(); expect(e.warning).toBe(false); while (e.strain < 0.7) e.update(0.05, idle); expect(e.light(0.3)).toBe(true); expect(flashes(e)).toBe(1); until(e, idle, 60); expect(flashes(e)).toBe(2);
  const f = warm(); until(f, lug, 60); expect(flashes(f)).toBe(3); expect(new EngineLife(false).warning).toBe(false);
});
test('the revs rise first and the pull follows, and the engine idles at a standstill', async () => {
  const w = await TowWorld.create(); w.setTug('open5', { x: 0, z: 0, yaw: 0 }); const run = (s: number) => { for (let i = 0; i < s * 240; i++) w.step(); }; run(1); expect(w.tug.rpm).toBeCloseTo(REVS.idle, 0);
  w.tug.throttle = 1; run(0.15); expect(w.tug.rpm).toBeGreaterThan(REVS.idle + 500); expect(Math.abs(w.tug.forwardSpeed)).toBeLessThan(0.05); run(4); expect(w.tug.forwardSpeed).toBeGreaterThan(0.5); expect(w.tug.rpm).toBeLessThanOrEqual(REVS.top); w.tug.throttle = 0; run(3); expect(w.tug.rpm).toBeLessThan(REVS.idle + 20);
});
