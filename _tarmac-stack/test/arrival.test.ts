import { expect, test } from 'vitest';
import { TowWorld, TUGS, rad, tugPoseFor, type Surface } from '../src/engine/index.ts';
import { Arrival } from '../src/marshal/arrival.ts';
import { Bot } from '../src/marshal/bot.ts';
import { perform, Reader, type Kind } from '../src/marshal/signals.ts';

/** The winter shift's stand: a lane along z 24 from the west, and a PC-12 stand facing south. */
const PLAN = { start: { x: 100, z: 24, yaw: Math.PI }, edge: { x: 62, z: 24 }, stand: { x: 27, z: -8, yaw: rad(90) } }, dt = 1 / 60;
async function setup(surface?: Surface) { const w = await TowWorld.create(); if (surface) w.surface = surface; w.addAircraft('king', 'b350', { x: -27, z: -18, yaw: rad(-90) }); w.addAircraft('next', 'c560', { x: 44, z: -8, yaw: rad(90) }); const a = w.addAircraft('pc12', 'pc12', PLAN.start); w.setTug(Object.keys(TUGS)[0], { x: 0, z: 0, yaw: 0 }); return { w, a, v: new Arrival(w, a, PLAN) }; }
const run = (w: TowWorld, v: Arrival, secs: number, until = () => false) => { let t = 0; for (; t < secs && !until(); t += dt) { v.step(dt); w.advance(dt); w.drainEvents().forEach(e => v.event(e)); } return t; };
/** The steady bot with real hands and the real signal reader. */
function marshal(w: TowWorld, v: Arrival, secs: number, until = () => false) { const bot = new Bot(), reader = new Reader(); let kind: Kind = 'none', at = 0, brisk = 0, t = 0; v.attended = true; for (; t < secs && !v.parked && !until(); t += dt) { const q = bot.pick(v.look, dt); if (q.kind !== kind) { kind = q.kind; at = t; } brisk += (q.brisk - brisk) * dt * 4; const s = reader.read(...perform(kind, t - at, 0.5), dt, v.phase); if (s.kind === kind && /ahead|left|right|slow/.test(kind)) s.rate = brisk; v.signal = s; v.step(dt); w.advance(dt); w.drainEvents().forEach(e => v.event(e)); } v.attended = false; v.signal = null; return t; }

test('it rolls to the edge and waits there', async () => { const { w, a, v } = await setup(); run(w, v, 40, () => v.waiting); expect(v.waiting).toBe(true); expect(Math.abs(a.pose.x - 62)).toBeLessThan(1); expect(Math.abs(a.pose.z - 24)).toBeLessThan(0.4); run(w, v, 10); expect(v.alone).toBeGreaterThan(9); expect(v.moving).toBe(false); expect(Math.abs(a.pose.x - 62)).toBeLessThan(1.1); w.dispose(); });
test('the wands bring it onto the stand', async () => { const { w, v } = await setup(); run(w, v, 40, () => v.waiting); marshal(w, v, 120); console.log('dry', v.state, JSON.stringify(v.grade)); expect(v.parked).toBe(true); expect(v.grade!.wands).toBeGreaterThanOrEqual(2); w.dispose(); });
test('left alone half way it stops, and can be picked up again', async () => { const { w, v } = await setup(); run(w, v, 40, () => v.waiting); marshal(w, v, 12); expect(v.moving).toBe(true); run(w, v, 6); expect(v.waiting).toBe(true); marshal(w, v, 120); console.log('again', v.state, JSON.stringify(v.grade)); expect(v.parked).toBe(true); expect(v.grade!.wands).toBeGreaterThanOrEqual(1); w.dispose(); });
test('shut down in the lane, the tug can hook it up and pull it', async () => {
  const { w, a, v } = await setup(); run(w, v, 40, () => v.waiting); v.shutdown(); run(w, v, 2, () => v.parked); expect(v.parked).toBe(true); expect(v.grade).toBeNull(); expect(a.parkingBrake).toBe(true); expect(Object.hasOwn(a, 'solveMains')).toBe(false);
  w.setTug(w.tug.spec, tugPoseFor(a.spec, w.tug.spec, a.pose, a.steer)); run(w, v, 1); expect(w.bars.get('pc12')!.stowed).toBe(false); expect(w.hook()).toBe(true); a.parkingBrake = false; const x = a.pose.x; w.tug.throttle = -1; run(w, v, 8); expect(Math.abs(a.pose.x - x)).toBeGreaterThan(1); w.dispose();
});
test('changing vehicles while it rolls does not disturb it', async () => { const { w, a, v } = await setup(); run(w, v, 5); w.setTug(w.tug.spec, { x: 0, z: 4, yaw: 1 }); run(w, v, 40, () => v.waiting); expect(v.waiting).toBe(true); expect(Math.abs(a.pose.z - 24)).toBeLessThan(0.4); w.dispose(); });
test('ice under the wheels makes the stop longer', async () => {
  const stop = async (s?: Surface) => { const { w, a, v } = await setup(s); run(w, v, 40, () => v.speed > 1.8); const x = a.pose.x, v0 = v.speed; v.shutdown(); run(w, v, 40, () => v.parked); const d = Math.abs(a.pose.x - x) / v0 ** 2; w.dispose(); return d; };
  const base = { id: 'dry', name: 'Dry', mu: 0.8, rolling: 0.012 }, one = { ...base, id: 'spot' }, icy = { ...base, at: () => Object.assign(one, { mu: 0.05, rolling: 0.012 }) } as Surface; const dry = await stop(), ice = await stop(icy); console.log('stop', dry, ice); expect(ice).toBeGreaterThan(dry * 1.3);
});
test('it gets through snow that drags', async () => { const deep = { id: 'snow', name: 'Snow', mu: 0.3, rolling: 0.03, at: () => ({ id: 'snow', name: 'Snow', mu: 0.3, rolling: 0.09 }) } as Surface; const { w, v } = await setup(deep); run(w, v, 90, () => v.waiting); expect(v.waiting).toBe(true); marshal(w, v, 160); console.log('snow', v.state, JSON.stringify(v.grade)); expect(v.parked).toBe(true); w.dispose(); });
test('stopped by itself in front of the marshaller, it can still set its brakes and be parked', async () => { const { w, v } = await setup(); run(w, v, 40, () => v.waiting); marshal(w, v, 12); v.attended = true; v.halt(true); run(w, v, 6, () => v.phase === 'stopped'); expect(v.phase).toBe('stopped'); expect(v.moving).toBe(false); marshalled(w, v, 'brakes'); expect(v.phase).toBe('braked'); marshalled(w, v, 'cut'); expect(v.parked).toBe(true); w.dispose(); });
function marshalled(w: TowWorld, v: Arrival, kind: Kind) { const s = { kind, rate: 1 }; for (let t = 0; t < 1.5; t += dt) { v.signal = s; v.step(dt); w.advance(dt); w.drainEvents().forEach(e => v.event(e)); } }
test('waved round too far, it stops while it can still see the wands, and comes back', async () => {
  for (const [away, back] of [['left', 'right'], ['right', 'left']] as [Kind, Kind][]) {
    const { w, v } = await setup(); run(w, v, 40, () => v.waiting); marshal(w, v, 12); v.attended = true; v.signal = { kind: away, rate: 1 }; run(w, v, 60, () => !!v.astray && !v.moving && v.phase === 'stopped'); expect(v.touched, away).toBeNull(); expect(v.astray, away).toBe(back === 'left' ? 1 : -1);
    v.signal = { kind: 'ahead', rate: 1 }; run(w, v, 4); expect(v.moving, away).toBe(false); v.signal = { kind: back, rate: 1 }; run(w, v, 40, () => !v.astray); expect(v.astray, back).toBe(0); expect(v.moving, back).toBe(true); w.dispose();
  }
});
test('a hard turn ends when the wands say straight on: no towbar pushes a nose wheel that has none', async () => {
  for (const type of ['v35', 'g58']) for (const mu of [0.8, 0.34]) {
    const w = await TowWorld.create(); w.surface = { id: 'x', name: 'x', mu, rolling: 0.018 }; const a = w.addAircraft('a', type, PLAN.start); w.setTug(Object.keys(TUGS)[0], { x: 0, z: 0, yaw: 0 }); const v = new Arrival(w, a, PLAN), show = (kind: Kind, secs: number) => { v.attended = true; v.signal = { kind, rate: 1 }; run(w, v, secs); };
    run(w, v, 60, () => v.waiting); show('gate', 1); show('ahead', 4); show('right', 1.7); const most = Math.abs(a.body.ang.y); show('ahead', 2); expect(most, type).toBeLessThan(1.1); expect(Math.abs(a.body.ang.y), type).toBeLessThan(0.1); w.dispose();
  }
});
