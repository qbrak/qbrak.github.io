import { describe, expect, it, test } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, tugFor, tugPoseFor, type Pose, type Surface } from '../src/engine/index.ts';
import { JOBS } from '../src/game/jobs/defs.ts';
import { PROOFS } from '../src/game/jobs/levels.ts';
import { LEVELS, SHIFT, STACKS } from '../src/game/levels.ts';
import proofs from '../scripts/jobs/proofs.json' with { type: 'json' };
import { driveJob, planJob } from '../scripts/jobs/solve.ts';
import { SnowLayer } from '../src/snow/layer.ts';
import { rolling, WeatherSnow } from '../src/snow/weather-snow.ts';
import { WeatherField } from '../src/snow/weather-field.ts';
import { Drive, DRIVEN, ROAD, wrap } from '../src/walk/rides.ts';

/** As slippery as snow from the weather ever gets, everywhere. */
const WORST: Surface = { id: 'snow', name: 'Snow', mu: 0.2, rolling: 0.018, slide: 0.9 };
/** The real thing, on 9 cm of snow. */
const lie = () => { const q = new WeatherSnow(); q.layer = new SnowLayer(-48, -48, 96, 96); q.layer.fill({ powder: 0.09 }); q.model = new WeatherField(x => x <= 30 || x > 48, 0.09); return q; };

declare const process: { env: Record<string, string | undefined> };
describe('jobs on a snowy ramp', () => {
  const some = [JOBS[0].id, JOBS[Math.floor(JOBS.length / 2)].id];
  test.each(process.env.ALL_JOBS ? JOBS.map(j => j.id) : some)('%s can still be driven, with nothing touched and no pin broken', async id => {
    const J = JOBS.find(j => j.id === id)!, legs = (proofs as unknown as Record<string, { i: number; path: number[][] }[]>)[id].map(l => ({ i: l.i, path: l.path.map(([x, z, yaw, d, dir]) => ({ x, z, yaw, d, dir })) })), P = AIRCRAFT[J.planes[0].type].taildragger ? planJob(J)! : { start: PROOFS[id].start, legs };
    const D = await driveJob(J, P, WORST); expect(D.why).toBeUndefined(); expect(D.events).toEqual([]);
  }, 90000);
  it('every tug still moves and stops every airplane it is given', async () => {
    const seen = new Set<string>(); for (const L of [...SHIFT, ...LEVELS, ...STACKS]) for (const q of L.aircraft) {
      const key = `${L.tug} ${q.type}`; if (seen.has(key)) continue; seen.add(key); const w = await TowWorld.create(), s = AIRCRAFT[q.type], a = w.addAircraft('a', q.type, { x: 0, z: 0, yaw: 0 }), t = TUGS[L.tug] ?? tugFor(s); w.surface = WORST; w.setTug(t, tugPoseFor(s, t, { x: 0, z: 0, yaw: 0 }, 0, 1)); for (let i = 0; i < 60; i++) w.step(); w.hook(); a.parkingBrake = false; w.tug.gear = 1;
      for (let i = 0; i < 12 * 60; i++) { w.tug.throttle = Math.min(0.8, i / 120); w.advance(1 / 60); } const v = a.speed, x = a.pose.x; expect(v, key).toBeGreaterThan(0.25); w.tug.throttle = 0; let n = 0; for (; n < 25 * 60 && a.speed > 0.03; n++) { w.tug.brake = Math.min(1, n / 60); w.advance(1 / 60); } expect(a.speed, key).toBeLessThan(0.04); expect(Math.abs(a.pose.x - x), key).toBeLessThan(8); w.dispose();
    }
  }, 120000);
});
describe('grip on the weather\'s snow', () => {
  it('is lower where wheels have been, never as low as bare ice, and dry under a roof', () => {
    const q = lie(), at = (x: number, z: number) => ({ ...q.surface.at!(x, z) }); q.layer!.shelter((x, z) => x > 30); const fresh = at(0, 0); expect(fresh.mu).toBeCloseTo(0.34, 2); expect(at(35, 0).mu).toBe(0.8); expect(at(500, 0).mu).toBeCloseTo(0.34, 2);
    for (let n = 0; n < 60; n++) for (let x = -5; x < 5; x += 0.1) q.model!.tread(1 / 60, [], [{ key: 'w', x: n % 2 ? -x : x, z: 0, wide: 0.3, load: 15000 }]); const worn = at(0, 0); expect(worn.mu).toBeLessThan(fresh.mu - 0.02); expect(worn.mu).toBeGreaterThanOrEqual(0.2);
  });
  it('makes a tow longer to stop', async () => {
    const stop = async (s?: Surface) => { const w = await TowWorld.create(), at: Pose = { x: 0, z: 0, yaw: 0 }, t = TUGS.open5, a = w.addAircraft('a', 'b350', at); if (s) w.surface = s; w.setTug(t, tugPoseFor(a.spec, t, at, 0, 1)); for (let i = 0; i < 60; i++) w.step(); w.hook(); a.parkingBrake = false; w.tug.gear = 2; for (let i = 0; i < 7 * 60; i++) { w.tug.throttle = -Math.min(0.9, i / 120); w.advance(1 / 60); } const v = a.speed, x = a.pose.x; expect(w.hooked).toBeTruthy(); w.tug.throttle = 0; w.tug.brake = 0.8; for (let i = 0; i < 600 && a.speed > 0.05; i++) w.advance(1 / 60); w.dispose(); return Math.abs(a.pose.x - x) / v ** 2; };
    const dry = await stop(), snow = await stop(lie().surface); console.log('stop, m per (m/s)²: dry', dry.toFixed(2), 'snow', snow.toFixed(2)); expect(snow).toBeGreaterThan(dry * 1.2);
  });
  it('gives every wheel of the tug and the airplanes a track of its own', async () => { const w = await TowWorld.create(); w.addAircraft('a', 'b350', { x: 0, z: 0, yaw: 0 }); w.setTug(TUGS.open5, { x: 9, z: 0, yaw: 0 }); const r = rolling(w); expect(new Set(r.map(q => q.key)).size).toBe(r.length); expect(r.length).toBeGreaterThanOrEqual(7); w.dispose(); });
});
describe('driving about on snow', () => {
  const run = (mu: number | null, secs: number, ask: (t: number) => { go: number; turn: number; brake: boolean }, v = 0) => { ROAD.mu = mu === null ? null : () => mu; const d = new Drive(DRIVEN, { x: 0, z: 0, yaw: 0 }); d.v = v; let turned = 0, slid = 0, yaw = 0; for (let t = 0; t < secs; t += 1 / 60) { d.step(1 / 60, ask(t), []); turned += Math.abs(wrap(d.at.yaw - yaw)); yaw = d.at.yaw; slid = Math.max(slid, Math.abs(d.slide)); if (ask(t).brake && Math.abs(d.v) < 0.01) break; } ROAD.mu = null; return { d, turned, slid }; };
  it('the Subaru does donuts', () => { const q = run(0.34, 12, () => ({ go: 0.6, turn: 1, brake: false })); expect(q.slid).toBeGreaterThan(1); expect(q.turned).toBeGreaterThan(2 * Math.PI); expect(Math.hypot(q.d.at.x, q.d.at.z)).toBeLessThan(45); });
  it('takes longer to stop, and on dry ground nothing slides', () => { const b = () => ({ go: 0, turn: 0, brake: true }), snow = run(0.34, 20, b, 12), dry = run(null, 20, b, 12); expect(snow.d.at.x).toBeGreaterThan(dry.d.at.x * 2); expect(run(null, 8, () => ({ go: 1, turn: 1, brake: false })).slid).toBe(0); });
  it('catches itself once the wheel is straight', () => { const q = run(0.34, 9, t => ({ go: t < 5 ? 0.6 : 0.2, turn: t < 5 ? 1 : 0, brake: false })); expect(Math.abs(q.d.slide)).toBeLessThan(0.1); });
});
