import { expect, test } from 'vitest';
import { ARRIVALS, arrivalKey, arrivalRows, comingAfter } from '../src/game/arrivals.ts';
import { ORDERED } from '../src/game/one-order.ts';
import { AIRCRAFT, TowWorld } from '../src/engine/index.ts';
import { Arrival } from '../src/marshal/arrival.ts';
import { Bot } from '../src/marshal/bot.ts';
import { PILOTS } from '../src/marshal/pilot.ts';
import { perform, Reader, type Kind } from '../src/marshal/signals.ts';
import { JOBS } from '../src/marshal/levels.ts';
test('every arrival of the menu is a job, and comes up after a job of the order', () => { for (const a of ARRIVALS) { expect(JOBS.some(j => j.id === a.id), a.id).toBe(true); if (a.after) expect(ORDERED).toContain(a.after); } });
test('an arrival comes up until it has been done', () => { expect(comingAfter('snow-first', {})?.id).toBe('bonanza'); expect(comingAfter('snow-first', { [arrivalKey('bonanza')]: 1 })).toBeNull(); expect(comingAfter('shift-c90', {})).toBeNull(); });
test('the menu says how it went', () => { const done: Record<string, number> = {}, [row] = arrivalRows(() => done, () => {}); expect(row.what).toBe(''); done[arrivalKey('bonanza')] = 2; expect(row.what).toBe('Clean'); });

/** Someone who does exactly what the coach says, `lag` seconds later. */
async function follow(id: string, lag: number) {
  const job = JOBS.find(j => j.id === id)!, s = AIRCRAFT[job.type], w = await TowWorld.create(), y = job.start.yaw, start = { x: job.start.x - Math.cos(y) * s.wheelbase, z: job.start.z + Math.sin(y) * s.wheelbase, yaw: y }, a = w.addAircraft('arrival', job.type, start); w.setTug('open5', { x: 21, z: -13, yaw: Math.PI / 2 });
  job.parked.forEach((p, i) => { const q = w.addAircraft(`p${i}`, p.type, p.pose); q.parkingBrake = true; w.bars.get(q.id)!.stowed = true; });
  const v = new Arrival(w, a, { start, stand: { x: -s.wheelbase, z: 0, yaw: 0 }, pilot: PILOTS[job.pilot], seed: 37 }), coach = new Bot(true), r = new Reader(), dt = 1 / 60, line: [number, Kind][] = []; v.attended = true; let k: Kind = 'none', at = 0, was: Kind = 'none', react = 0.6, asked = 0, turns = 0;
  for (let t = 0; t < 120 && !v.parked && !v.touched; t += dt) {
    const n = coach.pick({ ...v.look, react }, dt).kind; if (n !== was) { if (/left|right/.test(n)) turns++; was = n; asked = t; line.push([t + lag, n]); } while (line.length && line[0][0] <= t) { k = line.shift()![1]; at = t; }
    v.signal = r.read(...perform(k, t - at, 0.5), dt, v.phase); if (asked && v.signal.kind === was) { react += (Math.min(2, Math.max(0.2, t - asked)) - react) * 0.4; asked = 0; } v.step(dt); w.advance(dt); for (const e of w.drainEvents()) v.event(e);
  }
  const out = { wands: v.grade?.wands ?? 0, touched: v.touched, turns }; w.dispose(); return out;
}
test.each(['bonanza', 'skyhawk', 'kingair', 'baron'].flatMap(id => [0.4, 0.8, 1.2, 1.6].map(lag => ({ id, lag }))))('$id: a player $lag s behind the coach touches nothing', async ({ id, lag }) => { const r = await follow(id, lag); expect(r.touched).toBeNull(); expect(r.wands).toBeGreaterThan(0); if (lag < 0.5) expect(r.wands).toBe(3); expect(r.turns).toBeLessThan(5); });
/** Holds the turn `over` seconds too long (99: until the pilot stops alone), then does what the screen says. */
async function overturn(id: string, over: number) {
  const job = JOBS.find(j => j.id === id)!, s = AIRCRAFT[job.type], w = await TowWorld.create(), y = job.start.yaw, start = { x: job.start.x - Math.cos(y) * s.wheelbase, z: job.start.z + Math.sin(y) * s.wheelbase, yaw: y }, a = w.addAircraft('arrival', job.type, start); w.setTug('open5', { x: 21, z: -13, yaw: Math.PI / 2 });
  job.parked.forEach((p, i) => { const q = w.addAircraft(`p${i}`, p.type, p.pose); q.parkingBrake = true; w.bars.get(q.id)!.stowed = true; });
  const v = new Arrival(w, a, { start, stand: { x: -s.wheelbase, z: 0, yaw: 0 }, pilot: PILOTS[job.pilot], seed: 11 }), coach = new Bot(true), r = new Reader(), dt = 1 / 60, line: [number, Kind][] = [], way = { '1': 'left', '-1': 'right', '0': 'ahead' } as Record<string, Kind>; v.attended = true; let k: Kind = 'none', at = 0, was: Kind = 'none', turn: Kind | null = null, ended = 0, back = false;
  for (let t = 0; t < 120 && !v.parked && !v.touched; t += dt) {
    let n = coach.pick({ ...v.look, react: 0.5 }, dt).kind; if (!back) { if (!turn && /left|right/.test(n)) turn = n; else if (turn && n !== turn && !ended) ended = t; const past = ended && t > ended + over; if (turn && !past) n = turn; back = !!past || !!turn && !!v.astray && !v.moving; }
    if (back && v.astray) n = way[v.astray]; if (v.tight && !v.moving) n = v.stuck || !v.out.length ? (v.phase === 'braked' ? 'cut' : 'brakes') : v.out.some(o => way[o] === n) ? n : way[v.out[0]];
    if (n !== was) { was = n; line.push([t + 0.5, n]); } while (line.length && line[0][0] <= t) { k = line.shift()![1]; at = t; } v.signal = r.read(...perform(k, t - at, 0.5), dt, v.phase); v.step(dt); w.advance(dt); for (const e of w.drainEvents()) v.event(e);
  }
  const out = { touched: v.touched, parked: v.parked }; w.dispose(); return out;
}
test.each(['skyhawk', 'kingair', 'baron', 'global'].flatMap(id => [3, 4, 5, 6, 99].map(over => ({ id, over }))))('$id: turned $over s too long, it comes back or is parked where it is, and touches nothing', async ({ id, over }) => { expect(await overturn(id, over)).toEqual({ touched: null, parked: true }); });
test('once the marshaller has jumped, the pilot does not roll on, whatever the wands say, and can still be parked', async () => {
  const w = await TowWorld.create(), a = w.addAircraft('arrival', 'v35', { x: -12, z: 0, yaw: 0 }); w.setTug('open5', { x: 21, z: -13, yaw: 0 }); const v = new Arrival(w, a, { start: { x: -12, z: 0, yaw: 0 }, stand: { x: -2, z: 0, yaw: 0 }, pilot: PILOTS.ruth }), dt = 1 / 60; v.attended = true; const show = (kind: Kind, secs: number, until = () => false) => { for (let t = 0; t < secs && !until(); t += dt) { v.signal = { kind, rate: 1 }; v.step(dt); w.advance(dt); } };
  const near = () => Math.hypot(v.nose.x - v.spot.x, v.nose.z - v.spot.z), first = v.reach(v.spot); show('gate', 1); show('ahead', 40, () => near() < 2.6); expect(v.reach(v.spot)).toBeLessThan(first); v.jump(); show('ahead', 2); const x = v.nose.x; expect(near()).toBeGreaterThan(1); expect(v.phase).toBe('stopped'); show('ahead', 8); show('left', 4); expect(v.nose.x - x).toBeLessThan(0.05); show('brakes', 1); show('cut', 2); expect(v.parked).toBe(true); expect(v.grade!.wands).toBe(0); w.dispose();
});
