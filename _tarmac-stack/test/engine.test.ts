import { ENGINES, Revs, firing, strokes } from '../src/game/engine-sound.ts';
import { expect, test, describe } from 'vitest';
import { GREEN, styledTug, AIRCRAFT, SURFACES, TUGS, TowWorld, clamp, collisionParts, deg, overhang, heading, Stacker, predictPath, rad, towLoad, tugFor, tugPoseFor, betterGear, haste, PICK_UP, type Gear, type Towbar } from '../src/engine/index.ts';
import { Crew } from '../src/game/crew.ts';
import { LEVELS, SHIFT, STACKS } from '../src/game/levels.ts';

async function rig(type = 'a20n', { end = 1 as 1 | -1, steer = 0, hook = true, big = false, tugId = '' } = {}) {
  const w = await TowWorld.create(), spec = AIRCRAFT[type], tug = tugId ? TUGS[tugId] : big ? TUGS.tmx450 : tugFor(spec), pose = { x: 0, z: 0, yaw: 0 };
  // A hard-driven tug, so the hook sees the loads a careless driver can make.
  w.setTug(tug, tugPoseFor(spec, tug, pose, steer, end)); w.tug.pace = 2.1; w.tug.pickUp = 50; const a = w.addAircraft('p', type, pose); a.steer = steer;
  run(w, 0.5); if (hook) { expect(w.hook()).toBe(true); a.parkingBrake = false; run(w, 0.5); w.drainEvents(); }
  return { w, a, tug: w.tug, bar: w.bars.get('p') as Towbar };
}
function run(w: TowWorld, s: number, each?: (t: number) => void) { for (let i = 0; i < s * 240; i++) { each?.(i / 240); w.step(); } }

const DRIVE = [2, 2, -3];
describe('data', () => {
  test('tow loads follow 14 CFR 25.509', () => { expect(towLoad(79000) / (79000 * 9.81)).toBeCloseTo(0.15, 5); expect(towLoad(10000) / (10000 * 9.81)).toBeCloseTo(0.3, 5); });
  test.each(Object.values(AIRCRAFT))('$name collision model matches published size', s => {
    const p = collisionParts(s).flatMap(q => q.points), size = (k: 'x' | 'y' | 'z') => Math.max(...p.map(q => q[k])) - Math.min(...p.map(q => q[k]));
    expect(Math.abs(size('x') - s.length)).toBeLessThan(0.3); expect(Math.abs(size('z') - s.span)).toBeLessThan(0.3);
    expect(Math.abs(Math.max(...p.map(q => q.y)) - s.height)).toBeLessThan(0.3);
  });
});
describe('towing', () => {
  test.each(Object.keys(AIRCRAFT))('%s settles level, carries its weight and stays put', async t => {
    const { w, a } = await rig(t, { hook: false }); run(w, 3);
    const load = a.nose.load + a.mains[0].load + a.mains[1].load;
    expect(load / (a.mass * 9.81)).toBeCloseTo(1, 1); expect(a.nose.load / load).toBeGreaterThan(0.06); expect(a.nose.load / load).toBeLessThan(0.24);
    expect(Math.hypot(a.pose.x, a.pose.z)).toBeLessThan(0.02);
  });
  test.each(Object.keys(AIRCRAFT))('%s tows gently without shearing a pin', async t => {
    const { w, a, tug, bar } = await rig(t); tug.speedLimit = 1.5;
    run(w, 25, s => { tug.throttle = -Math.min(1, 0.1 + s / 12); });
    expect(w.drainEvents().filter(e => e.type.startsWith('pin'))).toEqual([]); expect(bar.hooked).toBe(true);
    expect(a.pose.x).toBeGreaterThan(5); expect(a.speed).toBeGreaterThan(1);
  });
  test('the hook is loose: no force until the slack is taken up', async () => {
    const { w, a, tug, bar } = await rig(); w.extraPlay = 0.03;
    const x0 = a.pose.x; let moved = 0, free = 0;
    tug.throttle = -0.3; const t0 = tug.body.pos.x;
    run(w, 6, () => { if (bar.force === 0 && Math.abs(tug.body.pos.x - t0) > free && moved === 0) free = Math.abs(tug.body.pos.x - t0); if (bar.force > 0) moved = 1; });
    expect(free).toBeGreaterThan(0.01); expect(free).toBeLessThan(0.09); expect(a.pose.x).toBeGreaterThan(x0 + 0.05);
  });
  // Heavier tugs on light bars: the rig used to be drawn in ever faster, and broke the bolt with nobody at the lever.
  test.each(['v35', 'ttx', 'g58', 'c90', 'pc12'].flatMap(type => ['open5', 'open8', 'open15'].flatMap(tug => [0, 1].map(brake => [type, tug, brake] as const))))('%s is drawn in gently after a hookup with a gap, %s, tug brake %s', async (type, tugId, brake) => {
    const { w, a, tug, bar } = await rig(type, { hook: false, tugId }); const lost: string[] = []; let fast = 0;
    for (const gap of [0.15, 0.2, 0.25]) {
      const h = heading(tug.body.yaw), p = tug.body.pos; const away = Math.sign((p.x - a.pose.x) * h.x + (p.z - a.pose.z) * h.z); if (bar.hooked) w.unhook(); a.parkingBrake = true;
      tug.body.rb.setTranslation({ x: p.x + h.x * away * gap, y: p.y, z: p.z + h.z * away * gap }, true); run(w, 0.3); if (!w.hook()) continue;
      tug.brake = brake; run(w, 0.4); a.parkingBrake = false; run(w, 5, () => { fast = Math.max(fast, a.speed); }); tug.brake = 0; lost.push(...w.drainEvents().filter(e => e.type.startsWith('pin')).map(e => `${gap} ${e.type}`)); if (lost.length) break;
    }
    expect(lost).toEqual([]); expect(fast).toBeLessThan(0.3);
  });
  test.each(['v35', 'ttx', 'g58', 'pc12', 'c56e'].flatMap(type => ['open5', 'open8', 'open15'].map(tug => [type, tug] as const)))('%s lines up after a hookup a little to one side, %s', async (type, tugId) => {
    const { w, a, tug, bar } = await rig(type, { hook: false, tugId }), home = { ...tug.body.pos }, yaw = tug.body.yaw, h = heading(yaw), away = Math.sign((home.x - a.pose.x) * h.x + (home.z - a.pose.z) * h.z), bad: string[] = []; let tried = 0;
    for (const gap of [0, 0.1, 0.2]) for (const side of [-0.2, -0.1, 0.1, 0.2]) {
      if (bar.hooked) w.unhook(); a.parkingBrake = true; a.steer = 0; const o = { x: h.x * away * gap + h.z * side, z: h.z * away * gap - h.x * side };
      tug.body.rb.setTranslation({ x: home.x + o.x, y: home.y, z: home.z + o.z }, true); tug.body.rb.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true); tug.body.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); run(w, 0.3); if (!w.hook()) continue;
      tried++; run(w, 6); if (bar.aligning) bad.push(`${gap} ${side} not in line`); a.parkingBrake = false; run(w, 3); bad.push(...w.drainEvents().filter(e => e.type.startsWith('pin')).map(e => `${gap} ${side} ${e.type}`)); if (!bar.hooked) break;
    }
    expect(tried).toBeGreaterThan(3); expect(bad).toEqual([]);
  });
  test.each(['v35', 'ttx', 'g58', 'pc12'].flatMap(type => ['open5', 'open8', 'open15', 'tmx450'].map(tug => [type, tug] as const)))('%s drives off after any hookup that holds, %s', async (type, tugId) => {
    const bad: string[] = []; let tried = 0;
    for (const gap of [-0.1, 0.05, 0.13, 0.2, 0.28]) for (const side of [0, 0.1, 0.25]) for (const nose of [0, 0.12]) {
      const { w, a, tug, bar } = await rig(type, { hook: false, tugId, steer: nose }), p = tug.body.pos, h = heading(tug.body.yaw), away = Math.sign((p.x - a.pose.x) * h.x + (p.z - a.pose.z) * h.z);
      tug.pace = 1; tug.pickUp = 0.28; tug.body.rb.setTranslation({ x: p.x + h.x * away * gap + h.z * side, y: p.y, z: p.z + h.z * away * gap - h.x * side }, true); run(w, 0.2); if (!w.hook()) continue; tried++;
      const at = `${gap} ${side} ${nose}`; run(w, 4.5); if (bar.aligning) bad.push(`${at} still drawing in`); a.parkingBrake = false; run(w, 1); const x = a.pose.x, z = a.pose.z; tug.throttle = -0.5; run(w, 6);
      if (Math.hypot(a.pose.x - x, a.pose.z - z) < 0.3) bad.push(`${at} did not move`); bad.push(...w.drainEvents().filter(e => e.type.startsWith('pin')).map(e => `${at} ${e.type}`)); w.dispose();
    }
    expect(tried).toBeGreaterThan(5); expect(bad).toEqual([]);
  }, 60000);
  test('more slack means a harder snatch', async () => {
    const peaks: number[] = [];
    for (const play of [0, 0.05]) { const { w, a, tug, bar } = await rig(); w.extraPlay = play; tug.pace = 1; tug.pickUp = 0.28; tug.gear = 2; a.parkingBrake = true; tug.throttle = 0.05; run(w, 3); tug.throttle = 0; run(w, 1); a.parkingBrake = false; run(w, 0.2); bar.peak = 0; tug.throttle = -0.2; run(w, 2); expect(bar.hooked).toBe(true); peaks.push(bar.peak); }
    expect(peaks[1]).toBeGreaterThan(peaks[0] * 1.05);
  });
  test('slamming the pedal with too big a tug shears the pin at its rating', async () => {
    const { w, tug, bar } = await rig('a20n', { big: true }); tug.throttle = -1; run(w, 3);
    const e = w.drainEvents().find(q => q.type === 'pin-axial'); expect(e).toBeTruthy(); expect((e as { value: number }).value).toBeGreaterThanOrEqual(bar.spec.pinAxial); expect(bar.hooked).toBe(false);
  });
  test('snatching a light aircraft can rock it onto its tail', async () => {
    const { w, a, tug } = await rig('v35'); tug.throttle = -0.8; let nose = Infinity; run(w, 1, () => { nose = Math.min(nose, a.nose.load); });
    expect(nose).toBeLessThan(1148 * 9.81 * 0.15);
  });
  test('three gears trade pull for speed, and each has its own reverse', async () => {
    const drive = async (gear: Gear, dir = 1) => {
      const free = await rig('v35', { hook: false }); free.w.tug.body.rb.setTranslation({ x: 200, y: 0, z: 50 }, true); free.tug.gear = gear; free.tug.throttle = dir; run(free.w, 12);
      const { w, a, tug, bar } = await rig('b77w'); a.parkingBrake = true; tug.gear = gear; tug.throttle = dir * 0.5; let pull = 0; run(w, 3, t => { if (t > 2) pull = Math.max(pull, bar.force); });
      return { top: Math.abs(free.tug.forwardSpeed), pull };
    };
    const [a, b, c] = [await drive(1), await drive(2), await drive(3)];
    expect(a.top).toBeLessThan(1.6); expect(b.top).toBeGreaterThan(a.top * 1.8); expect(c.top).toBeGreaterThan(b.top * 1.6);
    expect(b.pull).toBeLessThan(a.pull * 0.8); expect(c.pull).toBeLessThan(b.pull * 0.8); expect(c.pull).toBeGreaterThan(0);
    const back = await drive(1, -1), quick = await drive(2, -1), most = await drive(3, -1); expect(quick.top).toBeGreaterThan(back.top * 1.3); expect(most.top).toBeGreaterThan(quick.top * 1.1); expect(quick.pull).toBeLessThan(back.pull * 0.85); expect(most.pull).toBeLessThan(quick.pull * 0.85); expect(back.top).toBeGreaterThan(a.top * 1.5); expect(back.pull).toBeLessThan(a.pull); expect(back.pull).toBeGreaterThan(b.pull);
  });
  test('a higher gear is quicker, forward and back, by itself and with a light airplane in tow', async () => {
    const far = async (gear: Gear, dir: number, hook: boolean) => { const { w, tug, bar } = await rig('c90', { hook }); if (!hook) tug.body.rb.setTranslation({ x: 200, y: 0, z: 50 }, true); tug.gear = gear; tug.pace = 1; run(w, 0.1); const p = { ...tug.body.pos }; run(w, 6, () => { tug.pickUp = PICK_UP * haste(tug.gear, tug.forwardSpeed, !!bar.hooked); tug.throttle = dir * Math.min(1, Math.abs(tug.throttle) + 0.6 / 240); }); const d = Math.hypot(tug.body.pos.x - p.x, tug.body.pos.z - p.z); expect(w.drainEvents().filter(e => e.type.startsWith('pin'))).toEqual([]); w.dispose(); return d; };
    const out: number[][] = []; for (const hook of [false, true]) for (const dir of [1, -1]) out.push([await far(1, dir, hook), await far(2, dir, hook), await far(3, dir, hook)]); for (const [a, b, c] of out) { expect(b, JSON.stringify(out)).toBeGreaterThan(a * 1.04); expect(c, JSON.stringify(out)).toBeGreaterThan(b * 1.02); }
  });
  test.each(Object.keys(AIRCRAFT))('%s: going up and down through the gears with it in tow never breaks a pin', async t => {
    for (const dir of [1, -1]) { const { w, tug, bar } = await rig(t), gears = [1, 2, 3, 2, 1, 3, 1] as Gear[]; tug.pace = 1; run(w, 17, s => { tug.gear = gears[Math.min(6, Math.floor(s / 2.4))]; tug.pickUp = PICK_UP * haste(tug.gear, tug.forwardSpeed, !!bar.hooked); tug.throttle = dir * Math.min(1, s * 0.6); }); expect(w.drainEvents().filter(e => e.type === 'pin-axial' || dir < 0 && e.type === 'pin-turn') /* Pushed straight on without steering, the bar folds in the end in any gear. */, `${dir}`).toEqual([]); w.dispose(); }
  });
  test('the lever follows the pedal into reverse and keeps the gear', async () => {
    const { w, tug } = await rig('v35', { hook: false }); expect(tug.lever).toBe(1); tug.throttle = -0.5; run(w, 0.2); expect(tug.lever).toBe('R'); expect(tug.tractive).toBe(0); run(w, 0.4); expect(tug.tractive).toBeLessThan(0);
    tug.gear = 2; expect(tug.lever).toBe('R'); tug.throttle = 0; run(w, 1); expect(tug.lever).toBe('R'); tug.throttle = 0.5; run(w, 0.1); expect(tug.lever).toBe(2);
  });
  test('low gears hold the tug back with the pedal up, high ones let it coast', async () => {
    const lost = async (gear: Gear) => { const { w, tug } = await rig('v35', { hook: false }); tug.body.rb.setTranslation({ x: 200, y: 0, z: 50 }, true); tug.gear = 3; tug.throttle = 1; run(w, 8); tug.gear = gear; tug.throttle = 0; run(w, 0.4); const v = tug.forwardSpeed; run(w, 1); return v - tug.forwardSpeed; };
    expect(await lost(1)).toBeGreaterThan((await lost(3)) * 1.3);
  });
  test('says when another gear suits the work', async () => {
    const { w, tug } = await rig('v35', { hook: false }); tug.body.rb.setTranslation({ x: 200, y: 0, z: 50 }, true); tug.throttle = 1; run(w, 6); expect(betterGear(tug, false)).toBe(2); expect(betterGear(tug, true)).toBe(0);
    const h = await rig('b77w'); h.a.parkingBrake = true; h.tug.gear = 3; h.tug.throttle = 0.7; run(h.w, 3); expect(betterGear(h.tug, true)).toBe(2);
  });
  test('changing gear cuts drive for a moment', async () => {
    const { w, tug } = await rig('pc12'); tug.throttle = 0.4; run(w, 1); tug.gear = 2; run(w, 0.2); expect(tug.tractive).toBe(0); run(w, 0.6); expect(Math.abs(tug.tractive)).toBeGreaterThan(500);
  });
  test.each(Object.keys(AIRCRAFT))('%s: backing up with the lever eased to three quarters never breaks a pin', async t => {
    for (const gear of [1, 2, 3] as Gear[]) { const { w, tug } = await rig(t); tug.gear = gear; run(w, 4, s => { tug.throttle = -Math.min(0.75, s * 0.8); }); expect(w.drainEvents().filter(e => e.type.startsWith('pin'))).toEqual([]); w.dispose(); }
  });
  test('a broken pin says why', async () => {
    const why = async (go: (r: Awaited<ReturnType<typeof rig>>) => void) => { const r = await rig('v35'); go(r); const e = r.w.drainEvents().find(q => q.type === 'pin-axial'); return e && 'cause' in e ? e.cause : null; };
    expect(await why(({ w, a, tug }) => { a.parkingBrake = true; run(w, 3, s => { tug.throttle = -Math.min(1, s); }); })).toBe('aircraft-brakes');
    expect(await why(({ w, tug }) => { w.extraPlay = 0.15; tug.throttle = 1; run(w, 0.8); tug.throttle = -1; run(w, 3); })).toBe('snatch');
    expect(await why(({ w, tug }) => { tug.gear = 3; tug.throttle = -1; run(w, 6); tug.throttle = 0; tug.brake = 1; run(w, 3); })).toBe('tug-braked');
  });
  test('concrete ballast buys pull: a light tug spins its wheels first', async () => {
    const pull = async (ballast: number) => { const { w, a, tug, bar } = await rig('glex'); w.surface = SURFACES.ice; w.setBallast(ballast); a.parkingBrake = true; void tug; void bar; let max = 0, spun = false; w.tug.throttle = -0.6; run(w, 4, t => { const b = w.bars.get('p')!; if (t > 2) max = Math.max(max, b.axial); spun ||= w.tug.spinning; }); return { max, spun }; };
    const light = await pull(0), heavy = await pull(7000); expect(light.spun).toBe(true); expect(heavy.max).toBeGreaterThan(light.max * 1.4);
  });
  test('the bar hinges freely at the ring but turns the nose wheel at the plane, pulling and pushing', async () => {
    for (const type of ['ttx', 'g58']) for (const dir of [-1, 1]) {
      const { w, a, tug, bar } = await rig(type); tug.speedLimit = 0.8; tug.steer = 0.5; tug.throttle = 0.4 * dir; run(w, 3);
      expect(bar.hooked).toBe(true); expect(a.nose.steer).toBeCloseTo(a.steer, 1); expect(Math.abs(bar.tugAngle)).toBeGreaterThan(rad(4)); expect(Math.abs(a.steer)).toBeGreaterThan(rad(1.5)); expect(Math.sign(a.body.vel.x)).toBe(-dir);
    }
  });
  test('towing against the parking brake does not move the aircraft', async () => {
    const { w, a, tug } = await rig(); a.parkingBrake = true; const x = a.pose.x; tug.throttle = -0.1; run(w, 4); expect(Math.abs(a.pose.x - x)).toBeLessThan(0.05);
  });
  test('swinging the bar steers the nose wheels, and the tail goes the other way in a push', async () => {
    const { w, a, tug } = await rig('a20n', { steer: rad(20) }); tug.speedLimit = 1; tug.throttle = 0.7; run(w, 14);
    expect(a.pose.yaw).not.toBeCloseTo(0, 1); expect(a.pose.x).toBeLessThan(-3);
  });
  test('main wheels roll without skidding sideways', async () => {
    const { w, a, tug } = await rig('a20n', { end: -1, steer: rad(30) }); tug.speedLimit = 1.2; tug.throttle = 0.6; let worst = 0;
    run(w, 15, s => { if (s > 3) { const v = a.body.velAt(a.body.world({ x: 0, y: 0, z: 0 })), y = a.pose.yaw; worst = Math.max(worst, Math.abs(v.x * Math.sin(y) + v.z * Math.cos(y))); } });
    expect(a.speed).toBeGreaterThan(0.3); expect(worst).toBeLessThan(0.08);
  });
  test('pulling is self-straightening, pushing is not', async () => {
    const pull = await rig('a20n', { end: -1, steer: rad(8) }), push = await rig('a20n', { end: 1, steer: rad(8) });
    for (const r of [pull, push]) { r.tug.speedLimit = 1; r.tug.throttle = 0.8; run(r.w, 16); }
    expect(Math.abs(deg(pull.a.steer))).toBeLessThan(5); expect(Math.abs(deg(push.a.steer)) + Math.abs(deg(push.bar.tugAngle))).toBeGreaterThan(9);
  });
  test.each([['v35', 0.8], ['pc12', 0.8], ['f18', 0.8], ['a20n', 0.9]])('a driver can push the %s straight back and correct an offset', async (type, speed) => {
    const { w, a, tug, bar } = await rig(type as string, { steer: rad(6) }); tug.speedLimit = speed as number; let worst = 0;
    run(w, 40, s => {
      // Steer the way a driver does: heading error asks for bar angle, bar angle error asks for a fold at the ring.
      tug.throttle = Math.min(0.9, 0.1 + s / 6); const psi = clamp(DRIVE[0] * a.pose.yaw, -rad(18), rad(18)), fold = clamp(DRIVE[1] * (psi - a.steer), -rad(35), rad(35)); tug.steer = clamp(DRIVE[2] * (fold - bar.tugAngle), -1, 1); worst = Math.max(worst, Math.abs(a.steer));
    });
    expect(bar.hooked).toBe(true); expect(Math.abs(deg(a.pose.yaw))).toBeLessThan(3); expect(a.pose.x).toBeLessThan(-18); expect(deg(worst)).toBeLessThan(28);
  });
  test('forcing past the nose gear limit is reported', async () => {
    const { w, tug } = await rig('atr72', { steer: rad(50) }); tug.speedLimit = 1; tug.steer = 1; tug.throttle = 0.6; run(w, 6); tug.steer = -1; run(w, 8);
    expect(w.drainEvents().some(e => e.type === 'oversteer' || e.type === 'jackknife')).toBe(true);
  });
  test('the crew speaks once, not over and over, while a driver keeps pushing a folding bar', async () => {
    const { w, tug, bar } = await rig('c560', { steer: rad(20) }), crew = new Crew(), said: string[] = []; let t = 0; tug.pace = 1; tug.pickUp = 0.28;
    // Thirty seconds of shoving with the wheel hard over, letting go now and then.
    run(w, 30, () => { t += 1 / 240; const ask = t % 3 < 2.6 ? 0.8 : 0, c = crew.watch(bar, 1 / 240, ask); tug.steer = 1; tug.throttle = c.stop ? 0 : ask; tug.brake = c.stop ? 0.35 : 0; tug.speedLimit = Math.min(c.cap, tug.spec.maxSpeed); if (c.say) said.push(c.say); });
    expect(said.length).toBeLessThanOrEqual(2); expect(Math.abs(deg(bar.tugAngle))).toBeLessThan(84); expect(w.drainEvents().some(e => e.type === 'pin-turn' || e.type === 'jackknife')).toBe(false);
  });
  // Players of a first tow turned the wheel for a few seconds while pulling, and then went forward and back for a minute with the aircraft standing still.
  test.each(['v35', 'g58', 'c90'].flatMap(type => [1, -1, 0.5].flatMap(turn => [4, 8].map(hold => [type, turn, hold] as const))))('a tug that folds while it pulls the %s comes straight in one go, wheel at %f for %i s', async (type, turn, hold) => {
    const { w, a, tug, bar } = await rig(type), crew = new Crew(), dt = 1 / 60, seen: { out: string | null; wheel: number }[] = []; tug.pace = 1; tug.pickUp = 0.28; let stops = 0, was = false, rolled = 0, at = a.pose;
    for (let f = 0; f < 60 * 45 && rolled < 3; f++) {
      // Someone who does what the panel says, 0.8 s late, and pulls on with the wheel straight when it says nothing.
      const t = f * dt, told = seen[f - 48] ?? { out: null, wheel: 0 }, ask = told.out === 'Go forward' ? 0.7 : -0.7, wheel = t < 3 ? 0 : t < 3 + hold ? turn : told.out ? told.wheel : 0, c = crew.watch(bar, dt, ask, wheel); seen.push(c); if (c.out && !was) stops++; was = !!c.out;
      tug.steer += clamp((c.help ? c.wheel : wheel) - tug.steer, -1.5 * dt, 1.5 * dt); tug.throttle = c.stop ? 0 : Math.sign(ask) * Math.min(0.7, (tug.throttle * ask < 0 ? 0 : Math.abs(tug.throttle)) + 0.6 * dt); tug.speedLimit = Math.min(c.cap, tug.spec.maxSpeed); tug.brake = c.stop || Math.abs(tug.forwardSpeed) > c.cap + 0.12 || ask * tug.forwardSpeed < -0.1 ? 0.35 : 0;
      for (let i = 0; i < 4; i++) w.step(); rolled = t > 3 + hold && !c.out && Math.abs(deg(bar.tugAngle)) < 15 ? rolled + Math.hypot(a.pose.x - at.x, a.pose.z - at.z) : 0; at = a.pose;
    }
    expect(rolled).toBeGreaterThanOrEqual(3); expect(stops).toBeLessThanOrEqual(1); expect(w.drainEvents().filter(e => /^pin|oversteer|jackknife/.test(e.type))).toEqual([]);
  });
  test.each(SHIFT.map(l => l.aircraft[0].type))('there is always a way out once the crew has stopped the %s, whatever the wheel does', async type => {
    for (const wheel of [1, 0, -1]) {
      const { w, tug, bar } = await rig(type), crew = new Crew(); tug.pace = 1; tug.pickUp = 0.28; let stopped = -1, way = '', turns = 0, free = -1, t = 0;
      // Push with the wheel hard over until the crew steps in, then do what the panel says, with the wheel held any way at all.
      run(w, 40, () => {
        if (free >= 0) return; t += 1 / 240; const ask = way === 'Reverse' ? -0.8 : 0.8, turn = stopped < 0 ? 1 : wheel, c = crew.watch(bar, 1 / 240, ask, turn);
        if (c.out && c.out !== way) { if (way) turns++; else stopped = t; way = c.out; } if (stopped >= 0 && !c.out) { free = t - stopped; tug.throttle = 0; tug.brake = 0.35; return; }
        tug.steer += clamp((c.help ? c.wheel : turn) - tug.steer, -1.5 / 240, 1.5 / 240); tug.throttle = c.stop ? 0 : ask; tug.brake = c.stop ? 0.35 : 0; tug.speedLimit = Math.min(c.cap, tug.spec.maxSpeed);
      });
      expect(stopped).toBeGreaterThan(0); expect(turns).toBe(0); expect(free).toBeGreaterThan(0); expect(free).toBeLessThan(10); expect(w.drainEvents().filter(e => e.type === 'pin-turn' || e.type === 'pin-axial' || e.type === 'contact')).toEqual([]);
    }
  });
  test.each(['c560', 'c90', 'p180', 'pc12', 'atr72', 'b738'])('the way out leads out near the tow limit of the %s, with the tug folded to either side', async type => {
    for (const fold of [-28, 0, 28]) for (const wheel of [null, 0, 1, -1]) {
      const { w, a, tug, bar } = await rig(type, { steer: rad(AIRCRAFT[type].maxTowAngle * 0.92), hook: false }), e = bar.eye, y = bar.yaw + Math.PI + rad(fold), r = tug.spec.length / 2 + 0.12, crew = new Crew();
      tug.body.rb.setTranslation({ x: e.x - Math.cos(y) * r, y: tug.body.rb.translation().y, z: e.z + Math.sin(y) * r }, true); tug.body.rb.setRotation({ x: 0, y: Math.sin(y / 2), z: 0, w: Math.cos(y / 2) }, true); tug.body.load(); expect(w.hook()).toBe(true); a.parkingBrake = false; run(w, 0.4); w.drainEvents(); tug.pace = 1; tug.pickUp = 0.28;
      // Push on until the crew steps in, then do what the panel says. `null` turns the wheel as told, the others hold it.
      let way = '', turns = 0, told = 0, t = 0, free = -1; run(w, 45, () => {
        if (free >= 0) return; t += 1 / 240; const ask = way === 'Reverse' ? -0.8 : 0.8, turn = way ? wheel ?? told : 0, c = crew.watch(bar, 1 / 240, ask, turn); told = c.wheel; if (c.out && c.out !== way) { if (way) turns++; way = c.out; } if (way && !c.out) { free = t; tug.throttle = 0; tug.brake = 0; return; }
        tug.steer += clamp((c.help ? c.wheel : turn) - tug.steer, -1.5 / 240, 1.5 / 240); tug.throttle = c.stop ? 0 : ask; tug.brake = c.stop ? 0.35 : 0; tug.speedLimit = Math.min(c.cap, tug.spec.maxSpeed);
      });
      expect([type, fold, wheel, !!way, turns, free > 0 || !way, w.drainEvents().filter(q => /^pin|oversteer|jackknife/.test(q.type)).map(q => q.type)]).toEqual([type, fold, wheel, !!way, 0, true, []]);
    }
  }, 60000);
  test.each([['b350', 2, 1.5], ['b350', 3, 3], ['c90', 3, 3], ['c90', 2, 1.5], ['v35', 3, 3], ['v35', 2, 1.5], ['g58', 3, 1.5], ['c560', 3, 3]] as [string, Gear, number][])('the crew slows the %s in gear %i in time with the wheel thrown over every %f s', async (type, gear, every) => {
    const { w, tug, bar } = await rig(type), crew = new Crew(), dt = 1 / 60, limit = bar.limit.max; let worst = 0; tug.pace = 1; tug.gear = gear;
    // Lever held forward, frame by frame as the game does it.
    for (let f = 0; f < 60 * 25; f++) {
      tug.pickUp = PICK_UP * haste(gear, tug.forwardSpeed, true);
      const wheel = Math.floor(f * dt / every) % 2 ? -1 : 1, c = crew.watch(bar, dt, 0.8, wheel); tug.steer += clamp((c.help ? c.wheel : wheel) - tug.steer, -1.5 * dt, 1.5 * dt); tug.throttle = c.stop ? 0 : Math.min(0.8, tug.throttle + 0.6 * dt); tug.speedLimit = Math.min(c.cap, tug.spec.maxSpeed);
      tug.brake = c.stop || Math.abs(tug.forwardSpeed) > c.cap + 0.12 ? Math.min(c.stop ? 0.35 : 0.14, tug.brake + dt * 1.2) : 0; for (let i = 0; i < 4; i++) w.step(); worst = Math.max(worst, Math.abs(bar.limit.angle));
    }
    expect(deg(worst)).toBeLessThan(deg(limit)); expect(w.drainEvents().filter(q => /^pin|oversteer|jackknife/.test(q.type))).toEqual([]);
  });
  test.each([['b350', 3], ['c90', 3], ['c560', 3], ['c560', 2], ['v35', 3], ['g58', 3], ['c750', 3]] as [string, Gear][])('the crew slows the %s in reverse in gear %i in time with the wheel thrown over', async (type, gear) => {
    for (const every of [1.5, 3]) { const { w, tug, bar } = await rig(type), crew = new Crew(), dt = 1 / 60; tug.pace = 1; tug.gear = gear;
      for (let f = 0; f < 60 * 25; f++) { const wheel = Math.floor(f * dt / every) % 2 ? -1 : 1, c = crew.watch(bar, dt, -1, wheel); tug.pickUp = PICK_UP * haste(gear, tug.forwardSpeed, true); tug.steer += clamp((c.help ? c.wheel : wheel) - tug.steer, -1.5 * dt, 1.5 * dt); tug.throttle = c.stop ? 0 : -Math.min(1, Math.abs(tug.throttle) + 0.6 * dt); tug.speedLimit = Math.min(c.cap, tug.spec.maxSpeed); tug.brake = c.stop || Math.abs(tug.forwardSpeed) > c.cap + 0.12 ? Math.min(c.stop ? 0.35 : 0.14, tug.brake + dt * 1.2) : 0; for (let i = 0; i < 4; i++) w.step(); }
      expect(w.drainEvents().filter(q => /^pin|oversteer|jackknife/.test(q.type)), `${every}`).toEqual([]); w.dispose(); }
  });
  test('the way out works wherever a careless driver ends up with a King Air on the green tug', async () => {
    let seed = 5, held = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, stuck: string[] = [], d = 1 / 240;
    for (let k = 0; k < 24 && held < 5; k++) {
      const w = await TowWorld.create(), spec = AIRCRAFT.b350, kind = styledTug(tugFor(spec), 'green'), pose = { x: 0, z: 0, yaw: 0 }; w.setTug(kind, tugPoseFor(spec, kind, pose, 0, 1)); const a = w.addAircraft('p', 'b350', pose), tug = w.tug, crew = new Crew(); tug.pace = 1; tug.pickUp = 0.28; run(w, 0.5); w.hook(); a.parkingBrake = false; run(w, 0.3);
      const bar = w.bars.get('p') as Towbar; let t = 0, ask = 0, turn = 0, due = 0, wait = 0, since = -1, free = false;
      run(w, 70, () => {
        if (free) return; t += d; if (since < 0 && t > due) { due = t + 1 + rnd() * 4; ask = rnd() < 0.5 ? 0.8 : -0.8; turn = [-1, 1, 0, 1, -1][Math.floor(rnd() * 5)]; }
        const c = crew.watch(bar, d, ask, turn); if (c.stop && c.out) wait += d; if (since < 0 && wait > 1.5) { since = t; held++; }
        // Held for a moment: from here on do what the panel says.
        if (since >= 0) { if (!c.out) { free = true; return; } ask = c.out === 'Reverse' ? -0.8 : 0.8; turn = c.wheel; }
        tug.steer += clamp((c.help ? c.wheel : turn) - tug.steer, -1.5 * d, 1.5 * d); tug.throttle = c.stop ? 0 : ask; tug.brake = c.stop ? 0.35 : 0; tug.speedLimit = Math.min(c.cap, tug.spec.maxSpeed);
      });
      if (since >= 0 && !free && t - since > 15) stuck.push(`run ${k}: nose ${deg(a.steer).toFixed(0)}, tug ${deg(bar.tugAngle).toFixed(0)}`);
    }
    expect(held).toBeGreaterThan(3); expect(stuck).toEqual([]);
  }, 60000);
  test('the ring at the end of the bar stands well clear of the nose on every plane in the shift', () => { for (const s of SHIFT.map(l => AIRCRAFT[l.aircraft[0].type])) if (!s.taildragger) expect(s.towbar.length - s.noseOverhang).toBeGreaterThan(0.4); });
  test.each(Object.keys(AIRCRAFT))('a tug folded as far as the crew allows does not touch %s', async type => {
    for (const side of [-1, 1]) { const { w, a, tug, bar } = await rig(type, { hook: false }), e = bar.eye, y = bar.yaw + Math.PI + side * rad(78), r = tug.spec.length / 2 + 0.12; tug.body.rb.setTranslation({ x: e.x - Math.cos(y) * r, y: tug.body.rb.translation().y, z: e.z + Math.sin(y) * r }, true); tug.body.rb.setRotation({ x: 0, y: Math.sin(y / 2), z: 0, w: Math.cos(y / 2) }, true); run(w, 0.2); expect(w.drainEvents().filter(q => q.type === 'contact')).toEqual([]); void a; }
  });
  test.each(STACKS)('$id can be filled: every aircraft goes straight in, in the listed order, and its tug gets out', async L => {
    const S = await Stacker.create(L.aircraft, L.zone, L.obstacles); L.plan.forEach((p, i) => S.place(i, p)); expect([...L.order!].sort()).toEqual(L.aircraft.map((_, i) => i));
    for (let i = 0; i < L.plan.length; i++) { expect(S.fits(i, 0.5)).toBe(true); expect(S.wallsClear(i)).toBe(true); }
    L.order!.forEach((i, k) => { for (const j of L.order!.slice(0, k)) expect(S.blocks(i, j)).toBe(false); }); S.dispose();
  });
  test('a Bonanza wing goes under a Caravan wing, but not through its strut or under a Bonanza', async () => {
    const at = async (other: string, dx: number, dz = 0) => { const S = await Stacker.create([{ id: 'a', type: 'v35' }, { id: 'b', type: other }], { x: 0, z: 0, w: 90, d: 90 }); S.place(0, { x: 0, z: 0, yaw: -Math.PI / 2 }); S.place(1, { x: dx, z: dz, yaw: -Math.PI / 2 }); const r = S.fits(0); S.dispose(); return r; };
    expect(await at('c208', 11)).toBe(true); expect(await at('c208', 4.8)).toBe(false); expect(await at('v35', 8)).toBe(false);
  });
  test('ice cuts available traction', async () => {
    const go = async (s: string) => { const { w, a, tug } = await rig('b77w'); w.surface = SURFACES[s]; tug.gear = 2; tug.throttle = 0.8; run(w, 4); return a.speed; };
    expect(await go('ice')).toBeLessThan((await go('dry')) * 0.8);
  });
  test.each(['v35', 'at8t', 'q400'])('the pin drops only when the rings line up (%s)', async type => {
    for (const [ahead, ok] of [[0, true], [0.012, true], [0.017, false]] as const) { const { w, a, tug } = await rig(type, { hook: false }); void a; const p = tug.body.rb.translation(); tug.body.rb.setTranslation({ x: p.x + ahead, y: p.y, z: p.z }, true); run(w, 0.3); expect(!!w.seated).toBe(ok); expect(w.bars.get('p')!.closestRing.ahead).toBeCloseTo(ahead, 1); }
    const { w, tug } = await rig(type, { hook: false }), p = tug.body.rb.translation(), r = tug.spec.length / 2 + 0.12, y = Math.PI + rad(42); tug.body.rb.setTranslation({ x: p.x - r - Math.cos(y) * r, y: p.y, z: p.z + Math.sin(y) * r }, true); tug.body.rb.setRotation({ x: 0, y: Math.sin(y / 2), z: 0, w: Math.cos(y / 2) }, true); run(w, 0.2); expect(w.bars.get('p')!.closestRing.off).toBeLessThan(0.02); expect(w.seated).toBeNull();
  });
  test('the opening is the widest circle inside both ring holes, and it takes the pin exactly while the joint has play', async () => {
    const { bar, w } = await rig('v35', { hook: false }), p = bar.tug.spec.pintle;
    for (const wear of [0, 0.01]) { w.extraPlay = wear; const R = bar.bores.bar / 2, r = bar.bores.tug / 2;
      for (const off of [0, 0.004, 0.013, 0.015, 0.03]) { let best = 0; for (let x = -0.05; x <= 0.05; x += 0.0001) best = Math.max(best, 2 * Math.min(R - Math.abs(x), r - Math.abs(x - off))); expect(bar.opening(off)).toBeCloseTo(best, 3); }
      expect(bar.opening(bar.play - 1e-6) >= p).toBe(true); expect(bar.opening(bar.play + 1e-6) >= p).toBe(false); }
  });
  test.each(['ttx', 'v35', 'pc12', 'at8t', 'c750', 'b738'])('connecting off centre stores no force: %s stays put when its brakes come off', async type => {
    const { w, a, tug, bar } = await rig(type, { hook: false }), p = tug.body.rb.translation(); tug.body.rb.setTranslation({ x: p.x + 0.009, y: p.y, z: p.z + 0.009 }, true); run(w, 0.5); expect(w.seated).toBeTruthy(); w.hook();
    const x0 = a.pose.x, s0 = a.steer; run(w, 0.5); a.parkingBrake = false; let v = 0; run(w, 4, () => { v = Math.max(v, a.speed); }); expect(bar.hooked).toBe(true); expect(v).toBeLessThan(0.03); expect(Math.abs(a.pose.x - x0)).toBeLessThan(0.02); expect(Math.abs(a.steer - s0)).toBeLessThan(rad(0.3));
  });
  test.each(Object.keys(AIRCRAFT))('%s and the tug stand dead still, brakes on or off', async type => {
    for (const brake of [true, false]) { const { w, a, tug } = await rig(type, { hook: false }); tug.body.rb.setTranslation({ x: 80, y: 0, z: 0 }, true); a.parkingBrake = brake; run(w, 1, () => a.body.rb.wakeUp()); const x = a.pose.x, z = a.pose.z, t = tug.body.pos.x; run(w, 5, () => a.body.rb.wakeUp()); expect(Math.hypot(a.pose.x - x, a.pose.z - z)).toBeLessThan(0.002); expect(Math.abs(tug.body.pos.x - t)).toBeLessThan(0.002); }
  });
  test('driving past the rings bumps the bar, harder when faster', async () => {
    const hit = async (v: number) => { const { w, a, tug } = await rig('v35', { hook: false }); const p = tug.body.rb.translation(); tug.body.rb.setTranslation({ x: p.x + 0.6, y: p.y, z: p.z }, true); tug.pace = 1; tug.pickUp = 0.28; tug.speedLimit = v; let bump = 0; run(w, 12, () => { tug.throttle = bump ? 0 : 1; const e = w.drainEvents().find(q => q.type === 'bar-bump'); if (e && !bump) bump = (e as { value: number }).value; }); expect(w.bars.get('p')!.closestRing.ahead).toBeGreaterThan(-0.15); expect(Math.abs(a.pose.x)).toBeLessThan(0.3); return bump; };
    const slow = await hit(0.1), fast = await hit(0.35); expect(slow).toBeGreaterThan(0.03); expect(fast).toBeGreaterThan(slow * 2);
  });
  test('a triangle bar cannot swing: the hook is the only joint', async () => {
    const { w, a, tug, bar } = await rig('at8t'); tug.speedLimit = 1.2; tug.throttle = -0.6; tug.steer = 0.4; run(w, 14);
    expect(a.steer).toBe(0); expect(bar.hooked).toBe(true); expect(Math.abs(bar.tugAngle)).toBeGreaterThan(rad(3)); expect(Math.abs(a.pose.yaw)).toBeGreaterThan(rad(3));
  });
  test('wing contact is detected and named', async () => {
    const { w, tug } = await rig('a20n', { end: -1 }); w.addAircraft('q', 'b738', { x: 24, z: 33, yaw: 0 }); w.step(); w.drainEvents(); tug.speedLimit = 1.5; tug.throttle = 0.7; run(w, 40);
    const hit = w.drainEvents().find(e => e.type === 'contact'); expect(hit).toBeTruthy(); expect(JSON.stringify(hit)).toMatch(/wing/);
  });
  test('same input gives the same result', async () => {
    const go = async () => { const { w, tug, a } = await rig('b738'); run(w, 8, s => { tug.throttle = 0.3; tug.steer = Math.sin(s); }); return [a.pose, a.steer]; };
    expect(await go()).toEqual(await go());
  });
  test('save and restore', async () => {
    const { w } = await rig('b738'); const r = await TowWorld.restore(JSON.parse(JSON.stringify(w.save())));
    expect(r.hooked?.aircraft.id).toBe('p'); expect(r.tug.spec).toEqual(TUGS.open15);
  });
});

describe('hooking up near the tow limit', () => {
  test.each([['v35', 9.8], ['v35', 10.3], ['c560', 88]])('the pin goes back in with the %s bar left at %d degrees', async (type, angle) => {
    const { w, a, bar } = await rig(type as string, { steer: rad(angle as number), hook: false }); expect(w.seated).toBe(bar); expect(bar.hook()).toBe(true); expect(Math.abs(deg(a.steer) - (angle as number))).toBeLessThan(0.6);
  });
  test('the crew still does not swing a straight bar out to the limit', async () => {
    const { w, a, bar } = await rig('v35', { steer: rad(9.8), hook: false }); a.steer = 0; expect(bar.check(1).ok).toBe(false); expect(w.hookable).toBe(null);
  });
  test.each([['v35', 9.8, 0], ['v35', 10.2, 0], ['c560', 20, 80], ['at8t', 0, 80]])('a saved %s tow comes back hooked up with the bar at %d and the tug folded %d degrees', async (type, angle, fold) => {
    const { w, bar, tug } = await rig(type as string, { steer: rad(angle as number), hook: false }), e = bar.eye, y = bar.yaw + Math.PI + rad(fold as number), r = tug.spec.length / 2 + 0.12;
    const s = w.save(); s.hooked = 'p'; s.tug.pose = { x: e.x - Math.cos(y) * r, z: e.z + Math.sin(y) * r, yaw: y };
    const n = await TowWorld.restore(JSON.parse(JSON.stringify(s))); expect(n.hooked?.aircraft.id).toBe('p'); run(n, 1); expect(n.hooked?.aircraft.id).toBe('p'); expect(n.drainEvents().filter(q => q.type === 'oversteer' || q.type.startsWith('pin'))).toEqual([]);
  });
});

describe('levels', () => {
  test.each([['v35', 1], ['v35', -1], ['pc12', 1], ['at8t', -1]] as const)('the drawn path matches where the %s really goes (direction %i)', async (type, dir) => {
    const { w, a, tug, bar } = await rig(type); tug.speedLimit = 0.7; tug.pickUp = 0.3; tug.steer = 0.05; run(w, 1); const far = type === 'v35' && dir === 1 ? 1.6 : 4;
    const path = predictPath(bar, rad(tug.spec.maxSteer) * 0.05, dir, 5), x0 = tug.body.pos.x, z0 = tug.body.pos.z; tug.throttle = dir;
    let t = 0; while (Math.hypot(tug.body.pos.x - x0, tug.body.pos.z - z0) < far && t++ < 4000) w.step();
    const p = path[Math.round(far / 0.2)].aircraft; expect(Math.hypot(p.x - a.pose.x, p.z - a.pose.z)).toBeLessThan(0.35); expect(Math.abs(p.yaw - a.pose.yaw)).toBeLessThan(0.08);
  });
  test.each([...LEVELS, ...SHIFT, ...STACKS])('$id has a parking plan that fits without contact', async L => {
    const w = await TowWorld.create(); w.setTug('open5', { x: 900, z: 900, yaw: 0 }); L.obstacles?.forEach(o => w.addObstacle(o)); L.parked?.forEach(p => w.addAircraft(p.id, p.type, p.pose));
    L.aircraft.forEach((a, i) => w.addAircraft(a.id, a.type, L.plan[i])); run(w, 0.1);
    for (const a of w.aircraft.filter(q => L.aircraft.some(m => m.id === q.id))) { expect(overhang(a.spec, a.pose, L.zone)).toBeLessThan(0); expect(w.clearance(a, 5)?.distance ?? 9).toBeGreaterThan(0.5); }
  });

  test('the green tug pulls harder and comes on more sharply, turns the same, and a saved game keeps it', async () => {
    const pull = async (style: 'burgundy' | 'green') => { const w = await TowWorld.create(), spec = AIRCRAFT.b77w, pose = { x: 0, z: 0, yaw: 0 }, tug = styledTug(TUGS.open8, style); w.setTug(tug, tugPoseFor(spec, tug, pose)); w.addAircraft('p', 'b77w', pose); w.step(); w.hook(); w.tug.throttle = -1; let early = 0, top = 0; run(w, 4, t => { const f = Math.abs(w.tug.tractive); if (t < 0.4) early = f; top = Math.max(top, f); }); w.dispose(); return { early, top }; };
    const a = await pull('burgundy'), b = await pull('green'); expect(b.top / a.top).toBeCloseTo(GREEN.pull, 1); expect(b.early / a.early).toBeGreaterThan(1.3);
    const w = await TowWorld.create(), spec = styledTug(TUGS.open15, 'green'); w.setTug(spec, { x: 0, z: 0, yaw: 0 }); expect(spec.maxSteer).toBe(TUGS.open15.maxSteer); expect((await TowWorld.restore(w.save())).tug.spec).toEqual(spec);
  });
  test.each(Object.keys(AIRCRAFT))('the green tug pulls %s without breaking a pin', async type => {
    { const w = await TowWorld.create(), spec = AIRCRAFT[type], pose = { x: 0, z: 0, yaw: 0 }, tug = styledTug(tugFor(spec), 'green'); w.setTug(tug, tugPoseFor(spec, tug, pose)); const a = w.addAircraft('p', type, pose); w.step(); w.hook(); a.parkingBrake = false; run(w, 6, s => { w.tug.throttle = -Math.min(0.75, s * 0.8); }); expect(w.drainEvents().filter(e => e.type.startsWith('pin'))).toEqual([]); expect(Math.hypot(a.pose.x, a.pose.z)).toBeGreaterThan(0.2); w.dispose(); }
  });
});

describe('engine sound', () => {
  const settle = (share: number, load: number, e = ENGINES.burgundy) => { const r = new Revs(); for (let i = 0; i < 200; i++) r.step(e, 0.05, 'running', share, load); return r.rpm; };
  test('fires each cylinder once in two turns', () => { expect(firing(ENGINES.burgundy, 780)).toBeCloseTo(26); expect(firing({ ...ENGINES.burgundy, cylinders: 6 }, 800)).toBeCloseTo(40); });
  test('idles, stays under the governor and drops under load', () => {
    for (const e of Object.values(ENGINES)) { expect(settle(0, 0, e)).toBeCloseTo(e.idle, 0); expect(settle(1, 0, e)).toBeLessThanOrEqual(e.governed + 1); expect(settle(1, 1, e)).toBeLessThan(settle(1, 0, e) * 0.92); }
  });
  test('spins down when it dies and comes back', () => { const e = ENGINES.burgundy, r = new Revs(); r.step(e, 0.05, 'running', 0, 0); for (let i = 0; i < 60; i++) r.step(e, 0.05, 'dead', 0, 0); expect(r.rpm).toBe(0); for (let i = 0; i < 80; i++) r.step(e, 0.05, 'running', 0, 0); expect(r.rpm).toBeCloseTo(e.idle, 0); });
  test('makes a loop without a step in it', () => { for (const e of Object.values(ENGINES)) { const d = strokes(e); expect(Math.max(...d.map(Math.abs))).toBeCloseTo(1); expect(Math.abs(d[0] - d[d.length - 1])).toBeLessThan(0.1); } });
});
