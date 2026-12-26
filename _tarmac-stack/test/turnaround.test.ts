import { expect, test } from 'vitest';
import { CART, TUGS, TowWorld, clamp, overhang, predictPath, rad, styledTug, tugPoseFor, type RigState, type Surface, type WorldEvent } from '../src/engine/index.ts';
import { Coach } from '../src/game/coach.ts';
import { Arrival } from '../src/marshal/arrival.ts';
import { Bot } from '../src/marshal/bot.ts';
import { Reader, perform, type Kind } from '../src/marshal/signals.ts';
import { TRUCKS } from '../src/fuel/trucks.ts';
import { inTheWay } from '../src/shift/taxi.ts';
import { PACE, RULES, TIMES, Turn, type Facts } from '../src/turn/clock.ts';
import { BERTH, BOX, PLACES, SPEC, TURN, TYPE } from '../src/turn/level.ts';

/** Dry, and on snow at its most slippery. */ const GROUND: [string, Surface | null][] = [['dry', null], ['in snow', { id: 'snow', name: 'Snow', mu: 0.2, rolling: 0.018, slide: 0.9 }]];
const blank = (): Facts => ({ parked: false, chocked: false, powered: false, plugged: false, off: 0, on: 0, meals: 0, gallons: RULES.has, pumping: false, lav: false, tied: {}, blocked: '', hooked: false, rolling: false, out: false, minded: true });
/** Lets the clock run to a time of day. */
const until = (t: Turn, f: Facts, clock: number) => { while (t.clock < clock && !t.over) t.step(0.5, f); };
const full = (f: Facts) => Object.assign(f, { off: 1, on: 1, meals: 1, lav: true, gallons: RULES.gallons });

test.each(GROUND)('the 737 is waved from the lane onto the stand past every parked machine, %s', async (_, ground) => {
  const w = await TowWorld.create(); if (ground) w.surface = ground; const a = w.addAircraft('ship', TYPE, PLACES.start); w.park('pusher', TUGS.open15, PLACES.pusher, true); for (const n of ['tug', 'loader', 'bagtug', 'catering', 'fuel', 'lav'] as const) w.park(n, n === 'tug' ? TUGS.open5 : TRUCKS['JET A'], PLACES[n]); w.board('pusher');
  const v = new Arrival(w, a, { start: PLACES.start, edge: PLACES.edge, stand: PLACES.stand }), bot = new Bot(), reader = new Reader(), dt = 1 / 60, hits: WorldEvent[] = []; let kind: Kind = 'none', at = 0, brisk = 0, t = 0; v.attended = true;
  for (; t < 240 && !v.parked; t += dt) { const q = bot.pick(v.look, dt); if (q.kind !== kind) { kind = q.kind; at = t; } brisk += (q.brisk - brisk) * dt * 4; const s = reader.read(...perform(kind, t - at, 0.5), dt, v.phase); if (s.kind === kind && /ahead|left|right|slow/.test(kind)) s.rate = brisk; v.signal = s; v.step(dt); w.advance(dt); for (const e of w.drainEvents()) { v.event(e); if (e.type === 'contact') hits.push(e); } }
  console.log('parked after', t.toFixed(0), 's', JSON.stringify(v.grade)); expect(hits).toEqual([]); expect(v.parked).toBe(true); expect(v.grade!.wands).toBeGreaterThanOrEqual(2); expect(t).toBeLessThan(110);
  const p = a.pose, back = Array.from({ length: 80 }, (_, i) => ({ ...p, x: p.x - Math.cos(p.yaw) * i * 0.3, z: p.z + Math.sin(p.yaw) * i * 0.3 })); expect(inTheWay(w, a, back, 0.5, 130, ['pusher'])).toBe(''); w.dispose();
}, 60000);
test('a clean turn leaves on time and gets every mark', () => {
  const t = new Turn(), f = blank(); until(t, f, TIMES.due); f.parked = true; until(t, f, TIMES.due + 2); f.chocked = true; until(t, f, TIMES.due + 5); f.plugged = f.powered = true; until(t, f, TIMES.due + 24); full(f); until(t, f, TIMES.out - 5); expect(t.ready(f)).toBe(true);
  f.plugged = f.powered = false; f.hooked = true; f.chocked = false; until(t, f, TIMES.out - 1); f.rolling = true; until(t, f, TIMES.out + 4); f.hooked = false; f.out = true; t.wands = 3; t.step(0.1, f); expect(t.gone).toBe(true); t.finish(); const s = t.sheet(); expect(s.marks).toBe(s.of); expect(s.verdict).toMatch(/Textbook/);
});
test('nobody boards before the galleys are full, and leaving the meals behind lets them on', () => { const t = new Turn(), f = blank(); f.parked = f.chocked = true; until(t, f, TIMES.out - 5); expect(t.off).toBe(1); expect(t.on).toBe(0); t.skip('cater'); until(t, f, TIMES.out + 4); expect(t.on).toBe(1); });
test('it can go without bags, meals and a clean lav, but not without fuel', () => { const t = new Turn(), f = blank(); f.parked = f.chocked = true; until(t, f, TIMES.out - 9); for (const s of ['bags', 'cater', 'lav'] as const) t.skip(s); until(t, f, TIMES.out); expect(t.needs(f)).toEqual(['fuel']); expect(t.ready(f)).toBe(false); f.gallons = RULES.gallons; expect(t.ready(f)).toBe(true); });
test('late enough and lightning shuts the ramp, then it opens again', () => { const t = new Turn(), f = blank(); f.parked = f.chocked = true; until(t, f, TIMES.storm + 0.1); expect(t.storm).toBe('closed'); expect(t.drain().some(n => n.order === 'storm')).toBe(true); t.sit(); t.step(0.1, f); expect(t.storm).toBe('over'); expect(t.over).toBe(false); });
test('a flight that never leaves still gets a sheet, late', () => { const t = new Turn(), f = blank(); until(t, f, TIMES.last + 1); expect(t.over).toBe(true); const s = t.sheet(); expect(s.marks).toBeLessThan(3); expect(s.verdict).toMatch(/hours/); });
test('there is time for all of it', () => { const secs = (TIMES.out - TIMES.start) / PACE; expect(secs).toBeGreaterThan(880); expect(secs).toBeLessThan(1020); });
test.each(GROUND)('a plain driver pushes it off the stand and into the box on the lane, %s', async (_, ground) => {
  const w = await TowWorld.create(); if (ground) w.surface = ground; const a = w.addAircraft('ship', TYPE, PLACES.stand), kind = styledTug(TUGS.open15, 'burgundy'), dt = 1 / 60, wrong: string[] = []; w.park('pusher', kind, tugPoseFor(SPEC, kind, PLACES.stand, 0, 1), true); for (const n of ['tug', 'loader', 'bagtug', 'catering', 'fuel', 'lav'] as const) w.park(n, n === 'tug' ? TUGS.open5 : TRUCKS['JET A'], PLACES[n]); w.board('pusher');
  for (let i = 0; i < 60; i++) w.advance(dt); expect(w.hook()).toBe(true); a.parkingBrake = false; const t = w.tug, bar = w.bars.get('ship')!; t.gear = 1; let s = 0, home = false;
  for (; s < 130 && !(home && a.speed < 0.02); s += dt) {
    const turning = a.pose.z > 10, err = a.pose.yaw - (turning ? 0 : Math.PI / 2), nose = clamp(2 * err, -rad(40), rad(40)), fold = clamp(2 * (nose - a.steer), -rad(35), rad(35)); home ||= overhang(SPEC, a.pose, BOX) <= -0.2 && Math.abs(err) < 0.2;
    t.steer = clamp(-3 * (fold - bar.tugAngle), -1, 1); t.throttle = home ? 0 : Math.min(0.9, 0.1 + s / 6); w.advance(dt); wrong.push(...w.drainEvents().filter(e => e.type !== 'clunk').map(e => JSON.stringify(e)));
  }
  console.log('pushed in', s.toFixed(0), 's, inside by', (-overhang(SPEC, a.pose, BOX)).toFixed(1), 'm'); expect(wrong).toEqual([]); expect(home).toBe(true); expect(overhang(SPEC, a.pose, BOX)).toBeLessThanOrEqual(0); expect(s).toBeLessThan(110); w.dispose();
}, 60000);
test('the ground power cart hangs on its tug from the start, and again after a walk to another machine', async () => {
  const w = await TowWorld.create(); w.addAircraft('ship', TYPE, PLACES.stand); const c = w.addAircraft('cart', CART, PLACES.cart); w.park('tug', TUGS.open5, PLACES.tug, true); w.park('fuel', TRUCKS['JET A'], PLACES.fuel);
  for (let n = 0; n < 2; n++) { w.board('tug'); expect(w.bars.get('cart')!.hook(true)).toBe(true); c.parkingBrake = false; const x = c.pose.x, tx = w.tug.body.pos.x; w.tug.gear = 2; w.tug.throttle = 0.6; w.tug.brake = 0; for (let i = 0; i < 180; i++) w.advance(1 / 60); expect(x - c.pose.x).toBeGreaterThan(0.8); expect(Math.abs(x - c.pose.x - (tx - w.tug.body.pos.x))).toBeLessThan(0.3); c.parkingBrake = true; w.tug.throttle = 0; w.tug.brake = 1; for (let i = 0; i < 90; i++) w.advance(1 / 60); w.board('fuel'); } w.dispose();
}, 30000);
test('with one of two galleys filled nobody talks of empty galleys, and the list counts doors', () => { const t = new Turn(), f = blank(), heard: string[] = []; f.parked = f.chocked = true; until(t, f, TIMES.out - 5); expect(t.todo(f).find(i => i.job === 'cater')!.note).toBe('0 of 2 doors'); f.meals = 0.5; until(t, f, TIMES.out - 4); expect(t.todo(f).find(i => i.job === 'cater')!.note).toBe('1 of 2 doors'); t.drain(); t.skip('cater'); heard.push(...t.drain().map(n => n.text)); t.step(1, f); heard.push(...t.drain().map(n => n.text)); expect(heard).toContain('Boarding, with one galley still empty.'); expect(heard.join(' ')).toMatch(/Half the meals/); });
test('the wheel hint brings the 737 round into the box, also for somebody who is late with it', async () => {
  const w = await TowWorld.create(), tug = TUGS[TURN.tug], a = w.addAircraft('ship', TYPE, PLACES.stand); w.setTug(tug, tugPoseFor(SPEC, tug, PLACES.stand, 0, 1)); const bar = w.bars.get('ship')!; bar.hook(true);
  for (const late of [4, 14]) { let q: RigState = { aircraft: a.pose, steer: 0, tugYaw: w.tug.body.yaw }, act = 0, out = Infinity, bent = 0; const asked: number[] = []; expect(Coach.rollout(bar, BERTH, q)).toBeLessThan((BOX.d - SPEC.span) / 2);
    for (let m = 0; m < 80 && out > 0; m += 0.1) { asked.push(Coach.wheel(bar, predictPath(bar, rad(tug.maxSteer) * act, 1, 0.3, 0.1, true, q).at(-1)!, BERTH)); act += Math.max(-0.1, Math.min(0.1, asked[Math.max(0, asked.length - late)] - act)); q = predictPath(bar, rad(tug.maxSteer) * act, 1, 0.1, 0.1, true, q).at(-1)!; bent = Math.max(bent, Math.abs(q.steer)); out = overhang(SPEC, q.aircraft, BOX); }
    expect(out).toBeLessThanOrEqual(0); expect(bent).toBeLessThan(bar.limit.max); }
  w.dispose();
});
test('the list offers to leave something behind twenty minutes before the end, and a plane that points the wrong way is told so', () => { const t = new Turn(), f = blank(); f.parked = f.chocked = true; until(t, f, TIMES.out - 21); expect(t.todo(f).some(i => i.skip)).toBe(false); until(t, f, TIMES.out - 19); expect(t.todo(f).some(i => i.skip)).toBe(true); full(f); f.chocked = false; f.hooked = f.rolling = f.askew = true; until(t, f, TIMES.out + 5); expect(t.todo(f).find(i => i.text.startsWith('Push it'))!.note).toBe('nose down the lane'); f.askew = f.hooked = false; f.out = true; t.step(1, f); expect(t.sheet().rows[0].value).toMatch(/^Pushed at 14:\d\d|On time/); });

test('on a snowy day a blizzard shuts the ramp and nobody speaks of lightning', () => { const t = new Turn(true), f = blank(), said: string[] = []; f.parked = f.chocked = true; for (let i = 0; i < 9 && t.storm !== 'over'; i++) { until(t, f, TIMES.storm - 8 + i * 4); said.push(...t.drain().map(n => n.text)); } expect(t.storm).toBe('over'); expect(said.join(' ')).toMatch(/Blizzard/); expect(said.join(' ')).not.toMatch(/ightning|hunder|wet/); });
