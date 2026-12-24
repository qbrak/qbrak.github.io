import { expect, test, describe } from 'vitest';
import { AIRCRAFT, SURFACES, TUGS, TowWorld, tugFor, tugPoseFor, type Gear } from '../src/engine/index.ts';
import { DRIVER, Walkers } from '../src/game/walkers.ts';
import { Rider, brakeTarget } from '../src/game/rider.ts';
import { SHIFT, type Level } from '../src/game/levels.ts';

/** Tow straight ahead past a parked aircraft whose wingtip lies `overlap` metres into the way (negative: clear of it). The driver lifts off as late as the walkers allow for. */
async function pass(type: string, gear: Gear, surface: string, overlap: number, run = 45) {
  const w = await TowWorld.create(), s = AIRCRAFT[type], pose = { x: 0, z: 0, yaw: 0 }, tug = tugFor(s); w.surface = SURFACES[surface]; w.setTug(tug, tugPoseFor(s, tug, pose, 0, 1)); w.tug.gear = gear;
  const a = w.addAircraft('p', type, pose), o = s; w.addAircraft('parked', type, { x: run, z: s.span / 2 + o.span / 2 - overlap, yaw: 0 });
  for (let i = 0; i < 120; i++) w.step(); w.hook(); a.parkingBrake = false; w.drainEvents();
  const crew = new Walkers(); crew.place(w, a); let stopAt = -1, slowAt = -1, hit = false; const dt = 1 / 60;
  for (let t = 0; t < 90 && !hit; t += dt) {
    const go = stopAt < 0 || t < stopAt + DRIVER; w.tug.throttle = go ? -1 : 0; for (let k = 0; k < 4; k++) w.step(); crew.update(w, w.hooked, dt, go ? -1 : 0);
    if (slowAt < 0 && crew.walkers.some(m => m.signal === 'slow')) slowAt = t; if (stopAt < 0 && crew.walkers.some(m => m.signal === 'stop')) stopAt = t; hit = w.drainEvents().some(e => e.type === 'contact');
    if (stopAt >= 0 && !go && Math.abs(w.tug.forwardSpeed) < 0.03 || a.pose.x > run + 25) break;
  }
  return { hit, stop: stopAt >= 0, slow: slowAt >= 0 ? (stopAt >= 0 ? stopAt - slowAt : 0) : -1, call: crew.calls[0], left: run - a.pose.x };
}
/** Pull away on ice at full lever, and turn the wheel after 14 s and hold it there. The lever comes back for as long as they signal "slow", and to nothing on a "stop", as late as the walkers allow for. */
async function iceTurn(type: string, gear: Gear, wheel: number) {
  const w = await TowWorld.create(), s = AIRCRAFT[type], pose = { x: 0, z: 0, yaw: 0 }, tug = tugFor(s); w.surface = SURFACES.ice; w.setTug(tug, tugPoseFor(s, tug, pose, 0, 1)); w.tug.gear = gear; const a = w.addAircraft('p', type, pose);
  for (let i = 0; i < 120; i++) w.step(); w.hook(); a.parkingBrake = false; w.drainEvents(); const crew = new Walkers(); crew.place(w, a); let slowAt = -1, stopAt = -1, turned = -1, pin = false, low = 0, fold = 0; const dt = 1 / 60;
  for (let t = 0; t < 30 && !pin; t += dt) {
    if (turned < 0 && t > 14) turned = t; const lever = stopAt >= 0 && t > stopAt + DRIVER ? 0 : slowAt >= 0 && t > slowAt + DRIVER ? Math.max(0.2, 0.35 - low * 0.1) : 1; if (lever < 1 && crew.walkers.some(m => m.signal === 'slow')) low += dt; w.tug.throttle = -lever; w.tug.steer = turned >= 0 ? wheel : 0; for (let k = 0; k < 4; k++) w.step(); crew.update(w, w.hooked, dt, -lever); fold = Math.max(fold, Math.abs(w.hooked?.tugAngle ?? 0));
    if (slowAt < 0 && crew.walkers.some(m => m.signal === 'slow')) slowAt = t; if (stopAt < 0 && crew.walkers.some(m => m.signal === 'stop')) stopAt = t; pin = w.drainEvents().some(e => /^pin/.test(e.type));
  }
  w.dispose(); return { pin, slowAt, turned, fold };
}
/** Push the Caravan straight back at its hangar. */
async function atDoor(open: number) {
  const L0 = SHIFT.find(l => l.door)!, L = { ...L0, aircraft: [{ ...L0.aircraft[0], pose: { ...L0.aircraft[0].pose, x: L0.door!.x } }] }, w = await start(L, open), a = w.hooked!.aircraft; a.parkingBrake = false; const crew = new Walkers(); crew.place(w, a); let stop = false, hit = false; const from = a.pose.z;
  for (let t = 0; t < 40 && !stop && !hit && a.pose.z > L.door!.z - 4; t += 1 / 60) { w.tug.throttle = 0.6; for (let k = 0; k < 4; k++) w.step(); crew.update(w, w.hooked, 1 / 60, 0.6); stop = crew.walkers.some(m => m.signal === 'stop'); hit = w.drainEvents().some(e => e.type === 'contact'); }
  const r = { stop, hit, what: crew.calls[0]?.what, went: from - a.pose.z }; w.dispose(); return r;
}
/** A shift job as the game sets it up, with the bar on. */
async function start(L: Level, open = 0) {
  const w = await TowWorld.create(), q = L.aircraft[0], s = AIRCRAFT[q.type]; w.setTug(TUGS[L.tug], tugPoseFor(s, TUGS[L.tug], q.pose, 0, 1)); for (const p of [...L.aircraft, ...(L.parked ?? [])]) w.addAircraft(p.id, p.type, p.pose); L.obstacles?.forEach(o => w.addObstacle(o)); if (L.door) w.addDoor(L.door, { open, run: 0 });
  for (let i = 0; i < 60; i++) w.step(); w.hook(); for (let i = 0; i < 240; i++) w.step(); w.drainEvents(); return w;
}
describe('wing walkers', { timeout: 30000 }, () => {
  const ice = ['glex', 'c90', 'ttx'].flatMap(t => ([2, 3] as Gear[]).flatMap(g => [0.3, 0.6, 1].map(wheel => [t, g, wheel] as const)));
  test.each(ice)('%s on ice in gear %i, wheel at %d: slow comes before the turn, and the pin holds for a driver who listens', async (t, g, wheel) => { const r = await iceTurn(t, g, wheel); expect(r.slowAt).toBeGreaterThan(0); expect(r.slowAt).toBeLessThan(r.turned); expect(r.fold).toBeGreaterThan(0.3); expect(r.pin).toBe(false); });
  test('the hangar door: shut gives a stop, open gives none', async () => { const shut = await atDoor(0); expect(shut.stop).toBe(true); expect(shut.hit).toBe(false); expect(shut.what).toBe('hangar door'); const open = await atDoor(1); expect(open.stop).toBe(false); expect(open.went).toBeGreaterThan(8); });
  test('they join the shift when the aircraft get big, and stay', () => { expect(SHIFT.map(l => !!l.walkers)).toEqual(SHIFT.map((_, i) => i >= 7)); expect(SHIFT[7].id).toBe('shift-c560'); });
  test.each(SHIFT.filter(l => l.walkers))('$id: with the pin in, nobody signals stop before it moves', async L => { const w = await start(L), a = w.hooked!.aircraft; expect(a.id).toBe(L.aircraft[0].id); a.parkingBrake = false; const crew = new Walkers(); crew.place(w, a); for (let i = 0; i < 60; i++) { for (let k = 0; k < 4; k++) w.step(); crew.update(w, w.hooked, 1 / 60, 0); expect(crew.walkers.some(m => m.signal === 'stop')).toBe(false); } w.dispose(); });
  const cases = ['c90', 'ttx', 'glex'].flatMap(t => ([1, 2, 3] as Gear[]).flatMap(g => ['dry', 'ice'].map(s => [t, g, s] as const)));
  test.each(cases)('%s in gear %i on %s: a driver who lifts off when told to touches nothing', async (t, g, s) => { const r = await pass(t, g, s, 2, g === 3 ? 60 : 30); expect(r.stop).toBe(true); expect(r.hit).toBe(false); expect(r.slow).toBeGreaterThan(0.5); });
  test.each([1, 2, 3] as Gear[])('gear %i: 1.5 m to spare is no reason to stop', async g => { const r = await pass('c90', g, 'dry', -1.5); expect(r.stop).toBe(false); expect(r.hit).toBe(false); });
});
describe('the person on the brakes', () => {
  test('the button is about a loose aircraft first, and a call only where someone sits', () => {
    expect(brakeTarget('loose', 'bar', 'near', 'bar')).toEqual({ aircraft: 'loose', person: false }); expect(brakeTarget('bar', 'bar', 'near', 'bar')).toEqual({ aircraft: 'bar', person: true });
    expect(brakeTarget(null, 'bar', 'near', 'bar')).toEqual({ aircraft: 'bar', person: true }); expect(brakeTarget(null, null, 'near', 'bar')).toEqual({ aircraft: 'near', person: false }); expect(brakeTarget(null, null, null, null)).toEqual({ aircraft: null, person: false });
  });
  test.each(['c90', 'c208', 'glex'])('%s with someone aboard and the brakes set stands still for a hookup, nose wheel turned or not', async type => {
    for (const steer of [0, -0.4]) { const w = await TowWorld.create(), a = w.addAircraft('p', type, { x: 0, z: 0, yaw: 0 }), r = new Rider(); w.setTug(TUGS.open8, { x: 40, z: 40, yaw: 0 }); a.steer = steer; r.reset(a); for (let i = 0; i < 240; i++) { w.step(); if (i % 4 === 0) r.update(a, 1 / 60); }
      const eye = { ...w.bars.get('p')!.eye }; for (let i = 0; i < 7200; i++) { w.step(); if (i % 4 === 0) r.update(a, 1 / 60); } const now = w.bars.get('p')!.eye; expect(Math.hypot(now.x - eye.x, now.z - eye.z)).toBeLessThan(0.002); w.dispose(); }
  }, 30000);
  test('who sits down with the brakes off knows it: the first call puts them on', async () => { const w = await TowWorld.create(), a = w.addAircraft('p', 'c90', { x: 0, z: 0, yaw: 0 }), r = new Rider(); a.parkingBrake = true; r.reset(a); expect(r.state).toBe('set'); a.parkingBrake = false; r.reset(a); expect(r.call(a)).toBe('on'); w.dispose(); });
  test('moves half a second to three quarters after the call, and sets the brakes at the end', async () => {
    const w = await TowWorld.create(), s = AIRCRAFT.c90, pose = { x: 0, z: 0, yaw: 0 }, tug = tugFor(s); w.setTug(tug, tugPoseFor(s, tug, pose, 0, 1)); const a = w.addAircraft('p', 'c90', pose), r = new Rider(); a.parkingBrake = false; r.reset(a);
    expect(r.call(a)).toBe('on'); let feet = -1, t = 0; for (; t < 5 && r.state !== 'set'; t += 1 / 60) { for (let k = 0; k < 4; k++) w.step(); r.update(a, 1 / 60, 0.8); if (feet < 0 && r.pedal > 0) { feet = t; expect(r.call(a)).toBeNull(); } }
    expect(feet).toBeGreaterThan(0.4); expect(feet).toBeLessThan(0.78); expect(r.state).toBe('set'); expect(a.parkingBrake).toBe(true); expect(r.call(a)).toBe('off');
  });
});
