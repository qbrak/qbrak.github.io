import { describe, expect, it } from 'vitest';
import { AIRCRAFT, SLOPED, TUGS, TowWorld, clamp, overhang, pullOf, rad, styledTug, tugPoseFor } from '../src/engine/index.ts';
import { TRUCKS } from '../src/fuel/trucks.ts';
import { Arrival } from '../src/marshal/arrival.ts';
import { Bot } from '../src/marshal/bot.ts';
import { JOBS } from '../src/marshal/levels.ts';
import { PILOTS } from '../src/marshal/pilot.ts';
import { Reader, perform, type Kind } from '../src/marshal/signals.ts';
import { BOX, PLACES, SPEC, TYPE } from '../src/turn/level.ts';

const dt = 1 / 60;
/** The steady bot with real hands and the real signal reader. */
function marshal(w: TowWorld, v: Arrival, secs: number) {
  const bot = new Bot(), reader = new Reader(); let kind: Kind = 'none', at = 0, brisk = 0, t = 0; v.attended = true;
  for (; t < secs && !v.parked; t += dt) { const q = bot.pick(v.look, dt); if (q.kind !== kind) { kind = q.kind; at = t; } brisk += (q.brisk - brisk) * dt * 4; const s = reader.read(...perform(kind, t - at, 0.5), dt, v.phase); if (s.kind === kind && /ahead|left|right|slow/.test(kind)) s.rate = brisk; v.signal = s; v.step(dt); w.advance(dt); for (const e of w.drainEvents()) v.event(e); }
  return t;
}
describe.skipIf(!SLOPED)('arrivals and the turnaround on the slope', () => {
  it('every arrival can be waved in about as well as on level ground', async () => {
    for (const job of JOBS.filter(j => !j.truck)) {
      const got: { wands: number; t: number }[] = [];
      for (const slope of [null, pullOf('king')]) {
        const w = await TowWorld.create(), s = AIRCRAFT[job.type], y = job.start.yaw, start = { x: job.start.x - Math.cos(y) * s.wheelbase, z: job.start.z + Math.sin(y) * s.wheelbase, yaw: y }; w.slope = slope; const a = w.addAircraft('a', job.type, start); w.setTug('open5', { x: 60, z: -60, yaw: 0 });
        for (const [i, p] of job.parked.entries()) { w.addAircraft(`p${i}`, p.type, p.pose); w.bars.get(`p${i}`)!.stowed = true; } const v = new Arrival(w, a, { start, stand: { x: -s.wheelbase, z: 0, yaw: 0 }, pilot: PILOTS[job.pilot] }), t = marshal(w, v, 240); expect(v.parked, job.id).toBe(true); got.push({ wands: v.grade!.touched ? 0 : v.grade!.wands, t }); w.dispose();
      }
      console.log(job.id, JSON.stringify(got)); expect(got[1].wands, job.id).toBeGreaterThanOrEqual(Math.min(got[0].wands, 2));
    }
  }, 180000);
  it('a pilot who waits holds it on the slope, both ways, and so do the brakes afterwards', async () => {
    for (const yaw of [0, Math.PI]) { const w = await TowWorld.create(), p = { x: 0, z: 0, yaw }; w.slope = pullOf('ramp'); w.setTug('open5', { x: 80, z: 80, yaw: 0 }); const a = w.addAircraft('a', 'b738', p), v = new Arrival(w, a, { start: p, stand: { x: 40, z: 0, yaw } }); for (let t = 0; t < 40; t += dt) { v.step(dt); w.advance(dt); } expect(Math.abs(a.pose.x)).toBeLessThan(0.1); w.dispose(); }
  });
  it('waves the 737 in past the parked machines', async () => {
    const w = await TowWorld.create(), a = w.addAircraft('ship', TYPE, PLACES.start), kind = styledTug(TUGS.open15, 'burgundy'); w.slope = pullOf('ramp', BOX.z + BOX.d / 2 + 0.5); w.park('pusher', kind, tugPoseFor(SPEC, kind, PLACES.stand, 0, 1), true); for (const n of ['tug', 'loader', 'bagtug', 'catering', 'fuel', 'lav'] as const) w.park(n, n === 'tug' ? TUGS.open5 : TRUCKS['JET A'], PLACES[n]); w.board('tug');
    const v = new Arrival(w, a, { start: PLACES.start, edge: PLACES.edge, stand: PLACES.stand }); marshal(w, v, 240); expect(v.grade!.wands).toBeGreaterThanOrEqual(2); w.dispose();
  }, 60000);
  it('pushes the 737 off the stand, and it rolls off if the bar is dropped in the lane with the brakes off', async () => {
    const w = await TowWorld.create(), a = w.addAircraft('ship', TYPE, PLACES.stand), kind = styledTug(TUGS.open15, 'burgundy'); w.slope = pullOf('ramp', BOX.z + BOX.d / 2 + 0.5); w.park('pusher', kind, tugPoseFor(SPEC, kind, PLACES.stand, 0, 1), true); w.board('pusher'); for (let i = 0; i < 60; i++) w.advance(dt); expect(w.hook()).toBe(true); a.parkingBrake = false;
    const t = w.tug, bar = w.bars.get('ship')!, wrong: string[] = []; t.gear = 1; let s = 0, home = false;
    for (; s < 130 && !(home && a.speed < 0.02); s += dt) {
      const turning = a.pose.z > 10, err = a.pose.yaw - (turning ? 0 : Math.PI / 2), nose = clamp(2 * err, -rad(40), rad(40)), fold = clamp(2 * (nose - a.steer), -rad(35), rad(35)); home ||= overhang(SPEC, a.pose, BOX) <= -0.2 && Math.abs(err) < 0.2;
      t.steer = clamp(-3 * (fold - bar.tugAngle), -1, 1); t.throttle = home ? 0 : Math.min(0.9, 0.1 + s / 6); w.advance(dt); wrong.push(...w.drainEvents().filter(e => e.type !== 'clunk').map(e => e.type));
    }
    expect(wrong).toEqual([]); expect(overhang(SPEC, a.pose, BOX)).toBeLessThanOrEqual(0); expect(s).toBeLessThan(120);
    w.unhook(); bar.stowed = true; const x = a.pose.x; for (let i = 0; i < 900; i++) w.advance(dt); console.log('push', s.toFixed(0), 'rolled', (a.pose.x - x).toFixed(1)); expect(a.pose.x).toBeLessThan(x - 5); w.dispose();
  }, 60000);
});
