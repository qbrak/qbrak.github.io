import { describe, expect, it } from 'vitest';
import { AIRCRAFT, CART, GEARS, REVERSE, TUGS, TowWorld, drive, haste, tugPoseFor, type Gear, type TugSpec } from '../src/engine/index.ts';
import { TRUCKS } from '../src/fuel/trucks.ts';
import { SPECS } from '../src/load/gear.ts';
import { creep } from '../src/load/coach.ts';
import { TruckDrive } from '../src/truck/drive.ts';
import { CartDrive } from '../src/power/drive.ts';
import { LOADER } from '../src/snow/digger.ts';
const dt = 1 / 60, ALL: Record<string, TugSpec> = { tug: TUGS.open5, fuel: TRUCKS['JET A'], avgas: TRUCKS['100LL'], loader: SPECS.loader, bags: SPECS.tug, cater: SPECS.cater };
const seat = async (s: TugSpec, gear: Gear) => { const w = await TowWorld.create(); w.setTug(s, { x: 0, z: 0, yaw: 0 }); w.tug.gear = gear; const d = new TruckDrive(), run = (t: number, ask: number, steer = 0, brake = false, gap = 50, each?: () => void) => { for (let i = 0; i < t / dt; i++) { d.step(dt, w.tug, { drive: ask, steer, brake }, gap); w.advance(dt); each?.(); } }; run(0.3, 0); return { w, t: w.tug, d, run }; };
/** Seconds for so many metres from a standstill. */
const over = async (s: TugSpec, gear: Gear, dir: number, m: number) => { const { t, run } = await seat(s, gear), x = t.body.pos.x; let n = 0; run(120, dir, 0, false, 50, () => { if (Math.abs(t.body.pos.x - x) < m) n++; }); return n * dt; };

describe('service machines drive like the tugs', () => {
  for (const [name, s] of Object.entries(ALL)) it(`${name}: every gear reaches its own speed, both ways, also close to something`, async () => {
    for (const gear of [1, 2, 3] as Gear[]) for (const dir of [1, -1]) { const { t, run } = await seat(s, gear); run(16, dir, 0, false, 0.8); const top = dir > 0 ? s.maxSpeed * GEARS[gear].speed : (s.reverse ?? s.maxSpeed) * REVERSE[gear].speed; expect(t.forwardSpeed * dir, `${gear} ${dir}`).toBeGreaterThan(top * 0.93); expect(t.forwardSpeed * dir).toBeLessThan(top * 1.05); expect(t.pickUp).toBeCloseTo(0.28 * haste(gear, t.forwardSpeed, false)); }
  });
  it('a heavy truck gathers speed more slowly than a light one', async () => { const [f, b] = [await over(ALL.fuel, 3, 1, 10), await over(ALL.bags, 3, 1, 10)]; expect(f).toBeGreaterThan(b * 1.1); });
  it('none is slow over the ramp', async () => { for (const [n, s] of Object.entries(ALL)) { const t = await over(s, 3, 1, 45); expect(t, n).toBeLessThan(19); } });
  it('stands on its wheels with the wheel hard over in third, and stops', async () => {
    for (const [n, s] of Object.entries(ALL)) { const { t, run } = await seat(s, 3); run(8, 1); const v = t.forwardSpeed, x = t.body.pos.x; run(3, 0, 0, true); expect(Math.abs(t.forwardSpeed)).toBeLessThan(0.05); expect(t.body.pos.x - x, n).toBeLessThan(5); run(8, 1); let lean = 0; run(5, 1, 1, false, 50, () => { const q = t.body.rb.rotation(); lean = Math.max(lean, Math.acos(Math.min(1, 1 - 2 * (q.x * q.x + q.z * q.z)))); }); expect(lean, n).toBeLessThan(0.1); }
  });
  it('comes to a door in third with the lever held, and does not hit it', async () => {
    for (const kind of ['loader', 'cater'] as const) { const { w, t, d } = await seat(ALL[kind], 3), door = 30; let v = 0, n = 0; for (; n < 60 / dt && door - t.body.pos.x > 0.12; n++) { const g = door - t.body.pos.x; d.step(dt, t, { drive: 1, steer: 0, brake: false }, g, g < 4.5 ? creep(kind, g) : undefined); w.advance(dt); if (g < 0.5) v = Math.max(v, t.forwardSpeed); } expect(v, kind).toBeLessThan(0.5); expect(n * dt, kind).toBeLessThan(25); }
  });
  it('comes to a door with a light push on the lever too, as fast as with a full one', async () => {
    for (const kind of ['loader', 'cater'] as const) for (const ask of [0.3, 1]) { const { w, t, d } = await seat(ALL[kind], 3), v: number[] = []; w.surface = { ...w.surface, mu: 0.34, rolling: 0.018 }; for (let i = 0; i < 6 / dt; i++) { d.step(dt, t, { drive: ask, steer: 0, brake: false }, 2, 0.7); w.advance(dt); v.push(t.forwardSpeed); } expect(v.at(-1), `${kind} ${ask}`).toBeGreaterThan(0.6); expect(Math.max(...v)).toBeLessThan(1); }
  });
  it('after a touch only the way out is open', async () => { const { t, d, run } = await seat(ALL.fuel, 1); run(4, 1); d.touched(t); run(2, 1, 0, false, 0.05); expect(Math.abs(t.forwardSpeed)).toBeLessThan(0.02); run(4, -1, 0, false, 0.05); expect(t.forwardSpeed).toBeLessThan(-0.5); });
  it('the power cart follows in every gear, and the help keeps it straight going back', async () => {
    for (const gear of [1, 2, 3] as Gear[]) { const w = await TowWorld.create(), at = { x: 0, z: 0, yaw: 0 }; w.setTug(TUGS.open5, tugPoseFor(CART, TUGS.open5, at, 0, -1)); w.addAircraft('cart', CART, at); for (let i = 0; i < 30; i++) w.advance(dt); expect(w.hook()).toBe(true); const c = w.hooked!; c.aircraft.parkingBrake = false; w.tug.gear = gear; const rig = new CartDrive(w.tug, c);
      let folds = 0, worst = 0; const run = (t: number, ask: number, steer: number) => { for (let i = 0; i < t / dt; i++) { if (rig.step(dt, { drive: ask, steer, brake: false })) folds++; w.advance(dt); worst = Math.max(worst, Math.abs(c.tugAngle)); } };
      run(6, 1, 0); run(3, 1, 0.5); run(3, 1, 0); run(2, 0, 0); run(8, -1, 0); run(4, -1, 0.6); run(4, -1, -1); run(4, -1, 0); expect(folds, `${gear}`).toBe(0); expect(w.hooked).toBeTruthy(); }
  });
  it('the shared pedal is what the towing tug always had', async () => { const { t } = await seat(TUGS.open5, 2); drive(t, 0.1, { drive: 1, steer: 1, brake: false }, { towing: true, strength: 1.2 }); expect(t.throttle).toBeCloseTo(0.06); expect(t.steer).toBeCloseTo(0.15); expect(t.pace).toBe(1.2); expect(t.pickUp).toBeCloseTo(0.28 * 1.2 * haste(2, 0, true)); expect(t.brake).toBe(0); });
  it('the snow plow goes by the same pedal, with its own quicker boots', async () => {
    const { t, run, w } = await seat(LOADER, 2); drive(t, 0.1, { drive: 1, steer: 1, brake: false }, { strength: 1.6, hands: 1.2 }); expect(t.throttle).toBeCloseTo(0.16); expect(t.steer).toBeCloseTo(0.12); expect(t.pace).toBe(1.6); expect(t.pickUp).toBe(1.7); drive(t, 0.1, { drive: 0, steer: 0, brake: true }); expect(t.throttle).toBe(0); expect(t.brake).toBeCloseTo(0.4);
    run(5, 1); const v = t.forwardSpeed; expect(v).toBeGreaterThan(2.5); for (let i = 0; i < 30; i++) { drive(t, dt, { drive: -1, steer: 0, brake: false }); w.advance(dt); if (t.forwardSpeed > 0.4) expect(t.brake).toBeLessThanOrEqual(0.35); } expect(t.forwardSpeed).toBeLessThan(v - 0.5);
  });
});

describe('from pushing at something solid straight into reverse', () => {
  it('the tug backs away at once, in every gear and both ways', async () => {
    for (const gear of [1, 2, 3] as Gear[]) for (const way of [1, -1]) { const { w, t, run } = await seat(TUGS.open5, gear); w.addObstacle({ name: 'wall', x: way * 8, z: 0, w: 4, d: 10, h: 3 }); run(16, way); expect(Math.abs(t.forwardSpeed)).toBeLessThan(0.05); const x = t.body.pos.x; let n = 0, on = 0; run(6, -way, 0, false, 50, () => { if (Math.abs(t.body.pos.x - x) < 0.1) n++; if (t.tractive * way > 100) on++; }); expect(n * dt, `${gear} ${way}`).toBeLessThan(1.6); expect(on * dt, `${gear} ${way}`).toBeLessThan(0.1); }
  });
  it('also with an airplane on the bar that has its brakes set', async () => {
    const w = await TowWorld.create(), at = { x: 0, z: 0, yaw: 0 }; w.setTug(TUGS.open5, tugPoseFor(AIRCRAFT.b350, TUGS.open5, at, 0, 1)); const a = w.addAircraft('a', 'b350', at); for (let i = 0; i < 60; i++) w.step(); expect(w.hook()).toBe(true); w.tug.gear = 1; a.parkingBrake = true;
    const go = (s: number, d: number) => { let on = 0; for (let i = 0; i < s / dt; i++) { drive(w.tug, dt, { drive: d, steer: 0, brake: false }, { towing: true }); w.advance(dt); if (w.tug.tractive > 100) on++; } return on * dt; }; go(6, 0.4); expect(go(4, -0.4)).toBeLessThan(0.2); w.dispose();
  });
});
