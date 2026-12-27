import { beforeAll, describe, expect, it } from 'vitest';
import { drive, Gearbox, PEDALS, TowWorld, TUGS, type TugSpec } from '../src/engine/index.ts';
import { TRUCKS } from '../src/fuel/trucks.ts';
import { engineOf, Revs } from '../src/game/engine-sound.ts';
import { SPECS } from '../src/load/gear.ts';
import { CARTED, Drive, DRIVEN } from '../src/walk/rides.ts';

const dt = 1 / 60, on = { drive: 1, steer: 0, brake: false }, stop = { drive: 0, steer: 0, brake: true };
const seat = (s: TugSpec) => { const w = TowWorld.now(), t = w.setTug(s, { x: 0, z: 0, yaw: 0 }); t.gear = 3; return { t, run: (secs: number, ask: typeof on, each?: () => void) => { for (let i = 0; i < secs / dt; i++) { drive(t, dt, ask); w.advance(dt); each?.(); } } }; };
beforeAll(async () => { (await TowWorld.create()).dispose(); });

describe('weight', () => {
  it('leaves the tow tugs as they are: no limits on the brake or the wheel', () => { expect(PEDALS).toEqual({ press: 0.6, lift: 2.5, brake: 3, against: 0.14, rolls: 0.15 }); for (const t of Object.values(TUGS)) { expect(t.pedals).toBeUndefined(); expect(engineOf(t).gears).toBeUndefined(); } });
  it('takes a full tanker longer to stop than a bag tug, and it comes to rest softly', () => {
    const way = (s: TugSpec) => { const { t, run } = seat(s); run(12, on); const x = t.body.pos.x; const v: number[] = []; run(4, stop, () => v.push(t.forwardSpeed)); expect(Math.abs(t.forwardSpeed)).toBeLessThan(0.03); const end = v.findIndex(q => q < 0.1), last = (v[end - 12] - v[end]) / (12 * dt); return { far: t.body.pos.x - x, last }; };
    const truck = way(TRUCKS['JET A']), bags = way(SPECS.tug); expect(truck.far).toBeGreaterThan(bags.far * 1.3); expect(truck.far).toBeLessThan(5); expect(truck.last).toBeLessThan(3);
  });
  it('does not throw a tall truck round a bend, and still turns it on the spot', () => {
    for (const s of [TRUCKS['JET A'], TRUCKS['100LL'], SPECS.cater]) { const { t, run } = seat(s); run(12, on); let most = 0; run(4, { ...on, steer: 1 }, () => { most = Math.max(most, Math.abs(t.forwardSpeed * t.body.ang.y)); }); expect(most, s.name).toBeLessThan(s.pedals!.side! * 1.15); run(4, stop); run(2, { drive: 0, steer: 1, brake: false }); expect(t.steerAngle * 180 / Math.PI, s.name).toBeCloseTo(s.maxSteer, 0); }
  });
});

describe('pedals of the light ones', () => {
  for (const k of [CARTED, DRIVEN]) it(`${k.name}: comes away over a moment, and comes to rest without a jolt`, () => {
    const d = new Drive(k, { x: 0, z: 0, yaw: 0 }), step = (ask: { go: number; turn: number; brake: boolean }) => { const v = d.v; d.step(dt, ask, []); return Math.abs(d.v - v) / dt; }, go = { go: 1, turn: 0, brake: false };
    expect(step(go)).toBeLessThan(k.push * 0.1); for (let i = 0; i < 40; i++) step(go); expect(step(go)).toBeGreaterThan(k.push * 0.5); for (let i = 0; i < 900; i++) step(go); expect(d.v).toBeCloseTo(k.top, 1);
    const b = { go: 0, turn: 0, brake: true }; expect(step(b)).toBeLessThan(k.brake * 0.2); let last = 0, most = 0; for (let i = 0; i < 400 && d.v > 0; i++) { const a = step(b); most = Math.max(most, a); if (d.v > 0) last = a; } expect(d.v).toBe(0); expect(most).toBeGreaterThan(k.brake * 0.95); expect(last).toBeLessThan(k.brake * 0.5);
  });
});

describe('an automatic box', () => {
  it('goes up through the gears once each, and does not hunt between two', () => { const b = new Gearbox([5, 10, 16]); let ups = 0, was = 0; for (let i = 0; i < 900; i++) { b.step(dt, Math.min(12, i * dt) + 0.2 * Math.sin(i)); if (b.gear !== was) ups++; was = b.gear; } expect(ups).toBe(2); for (let i = 0; i < 900; i++) b.step(dt, 12 - i * dt); expect(b.gear).toBe(0); });
  it('is heard: the truck climbs, drops back and climbs again', () => { const { t, run } = seat(TRUCKS['JET A']), r = new Revs(), e = engineOf(t.spec); let top = 0, falls = 0, down = false; run(10, on, () => { const rpm = r.step(e, dt, 'running', t.revShare, t.load, t.forwardSpeed); if (rpm > top) { top = rpm; down = false; } else if (!down && rpm < top - 250) { falls++; down = true; top = rpm; } else if (down) top = Math.min(top, rpm); }); expect(falls).toBe(2); expect(r.rpm).toBeGreaterThan(e.idle * 1.8); });
});
