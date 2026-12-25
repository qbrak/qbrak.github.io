import { describe, expect, test } from 'vitest';
import { AIRCRAFT, SURFACES, TUGS, TowWorld, deg, headX, overhang, rad, styledTug, tugFor, tugPoseFor, type Pose, type Towbar } from '../src/engine/index.ts';
import { HOOKUPS, LEVELS, SHIFT, STACKS, hookupLevel } from '../src/game/levels.ts';

const run = (w: TowWorld, s: number, each?: () => void) => { for (let i = 0; i < s * 240; i++) { each?.(); w.step(); } };
/** A hooked or unhooked rig driven the way the game drives it. */
async function rig(type: string, steer = 0, hook = true, back = 0) {
  const w = await TowWorld.create(), s = AIRCRAFT[type], tug = tugFor(s), pose = { x: 0, z: 0, yaw: 0 }, p = tugPoseFor(s, tug, pose, rad(steer)); p.x += back;
  w.setTug(tug, p); const a = w.addAircraft('p', type, pose); a.steer = rad(steer); run(w, 0.5); if (hook) { w.hook(); a.parkingBrake = false; run(w, 0.2); } w.drainEvents(); return { w, a, tug: w.tug, bar: w.bars.get('p') as Towbar };
}
describe('limits', () => {
  test.each([['v35', 5], ['g58', 8]])('%s: the limit is called at the placard angle, the nose gear stops there, and forcing it breaks the turning pin', async (type, steer) => {
    const { w, a, tug, bar } = await rig(type, steer), max = AIRCRAFT[type].maxTowAngle; tug.steer = 1; tug.throttle = 0.6; let worst = 0, called = 0; const seen: string[] = [];
    run(w, 5, () => { if (bar.hooked) worst = Math.max(worst, deg(Math.abs(a.steer))); for (const e of w.drainEvents()) { seen.push(e.type); if (e.type === 'oversteer' && !called) called = deg(e.value); if (e.type === 'pin-turn') expect(e.cause).toBe('angle'); } });
    expect(called).toBeGreaterThanOrEqual(max); expect(called).toBeLessThan(max + 0.5); expect(worst).toBeLessThan(max + 3); expect(seen).toContain('pin-turn'); expect(bar.hooked).toBe(false);
  });
  test('the Air Tractor has its limit at the ring, and a tug folded right round is called a jackknife', async () => {
    const { w, tug } = await rig('at8t'); tug.steer = 1; tug.throttle = 0.6; run(w, 6.5); const e = w.drainEvents(), at = (t: string) => { const q = e.find(v => v.type === t); return q && 'value' in q ? deg(q.value) : NaN; };
    expect(at('oversteer')).toBeCloseTo(AIRCRAFT.at8t.maxTowAngle, 0); /* A leg of the triangle meets the corner of the tug before the 85 degrees where a plain bar stops. */ expect(at('jackknife')).toBeGreaterThan(75); expect(at('jackknife')).toBeLessThanOrEqual(85);
  });
});
describe('hookup', () => {
  test('the pin stays out while the tug rolls, and hands reach a third of a metre, no more', async () => {
    const { w, tug, bar } = await rig('v35', 0, false), v = tug.body.rb; v.setLinvel({ x: 0.1, y: 0, z: 0 }, true); tug.body.load(); expect(bar.closestRing.fits).toBe(true); expect(w.seated).toBeNull();
    for (const [back, ok] of [[0.3, true], [0.45, false]] as const) { const r = await rig('v35', 0, false, back); expect(!!r.w.hookable).toBe(ok); }
  });
  test('a parked neighbour with its bar put away cannot be hooked', async () => { const { w, bar } = await rig('v35', 0, false); expect(w.seated).toBe(bar); bar.stowed = true; expect(w.seated).toBeNull(); expect(w.hookable).toBeNull(); });
});
describe('the box and the gap', () => {
  test.each(['v35', 'b738'])('%s: overhang is exact on both axes', type => {
    const s = AIRCRAFT[type], big = 500, side = (z: Pose, w: number, d: number) => overhang(s, z, { x: 0, z: 0, w, d }), p = { x: 0, z: 0, yaw: 0 };
    for (const over of [-0.1, 0.1]) { const half = s.span / 2; expect(Math.abs(side(p, big, 2 * (half - over)) - over)).toBeLessThan(0.16); expect(Math.sign(side({ ...p, z: 3 }, big, 2 * (half + 3 - 2 * over)))).toBe(Math.sign(over)); expect(Math.sign(side({ ...p, x: 100 }, 2 * (100 + s.noseOverhang + s.wheelbase - 3 * over), big))).toBe(Math.sign(over)); }
  });
  test('the gap to a wall is measured, and names the part that is close', async () => {
    const { w, a } = await rig('v35', 0, false), half = AIRCRAFT.v35.span / 2; w.addObstacle({ name: 'wall', x: 0, z: half + 1 + 0.25, w: 60, d: 0.5, h: 6 }); w.step(); const c = w.clearance(a, 6)!; expect(Math.abs(c.distance - 1)).toBeLessThan(0.15); expect(c.a === 'p' ? c.partA : c.partB).toMatch(/wing/); expect(c.a === 'p' ? c.b : c.a).toBe('wall');
  });
  test('a knock is reported with the speed of the knock', async () => {
    const { w, tug } = await rig('v35', 0, false, 60); w.addObstacle({ name: 'wall', x: tug.body.pos.x + 6, z: tug.body.pos.z, w: 1, d: 20, h: 5 }); tug.throttle = -1; let hit = 0; run(w, 25, () => { for (const e of w.drainEvents()) if (e.type === 'contact' && !hit) hit = e.speed; }); expect(hit).toBeGreaterThan(0.2);
  });
});
test('a saved place comes back whole', async () => {
  const w = await TowWorld.create(), spec = AIRCRAFT.b738, pose = { x: 4, z: -7, yaw: 0.3 }, tug = { ...styledTug(TUGS.open15, 'green'), ballast: 4321 }; w.setTug(tug, { x: 60, z: 5, yaw: 1 }); const a = w.addAircraft('p', 'b738', pose, 50000); a.steer = rad(12); a.paint = 'x'; a.parkingBrake = false;
  w.surface = SURFACES.ice; w.extraPlay = 0.02; w.tug.gear = 3; const s = JSON.parse(JSON.stringify(w.save())), wall = { name: 'wall', x: 0, z: 40, w: 5, d: 1, h: 3 }, r = await TowWorld.restore(s, [wall]), b = r.aircraft[0];
  expect(r.save()).toEqual(s); expect([b.mass, b.paint, b.parkingBrake, r.surface.id, r.tug.gear, r.tug.spec.ballast]).toEqual([50000, 'x', false, 'ice', 3, 4321]); expect(b.steer).toBeCloseTo(rad(12), 5); expect(r.extraPlay).toBeCloseTo(0.02, 6); expect(r.obstacles).toEqual([wall]);
});
test('a frame moves the clock by its own length, and a long stall is dropped', async () => {
  const w = await TowWorld.create(); w.setTug('open5', { x: 0, z: 0, yaw: 0 }); for (let i = 0; i < 60; i++) w.advance(1 / 60); expect(w.time).toBeCloseTo(1, 1); const t = w.time; w.advance(5); expect(w.time - t).toBeLessThan(0.11); expect(w.advance(1 / 60)).toBeLessThanOrEqual(5);
});
test('wet holds less than dry and more than ice', () => { expect(SURFACES.wet.mu).toBeLessThan(SURFACES.dry.mu * 0.8); expect(SURFACES.wet.mu).toBeGreaterThan(SURFACES.ice.mu * 2); });
test.each([...LEVELS, ...SHIFT, ...STACKS, ...HOOKUPS.map((_, i) => hookupLevel(i))])('$name starts with nothing touching and nothing parked yet', async L => {
  const w = await TowWorld.create(), a = L.aircraft[L.order?.[0] ?? 0]; w.setTug(L.tug, tugPoseFor(AIRCRAFT[a.type], TUGS[L.tug], a.pose)); for (const q of [...L.aircraft, ...L.parked ?? []]) w.addAircraft(q.id, q.type, q.pose); L.obstacles?.forEach(o => w.addObstacle(o)); run(w, 0.25);
  expect(w.drainEvents().filter(e => e.type === 'contact')).toEqual([]); for (const q of w.aircraft) expect(w.clearance(q, 2)?.distance ?? 9).toBeGreaterThan(1); for (const q of L.aircraft) expect(overhang(AIRCRAFT[q.type], q.pose, L.zone)).toBeGreaterThan(0); w.dispose();
});
/** Written out again on purpose: a merge must not change a tow limit without somebody noticing. The sources are in specs.ts. */
test('the tow limits are the ones that were looked up', () => { expect(Object.fromEntries(Object.values(AIRCRAFT).map(a => [a.id, a.maxTowAngle]))).toEqual({ttx: 45, v35: 10, g58: 15, pc12: 70, c208: 56, at8t: 60, p180: 60, c90: 30, b350: 30, c560: 90, c56e: 90, c750: 90, f900: 90, f18: 75, glex: 70, q400: 70, atr72: 60, b738: 78, a20n: 95, b77w: 70}); });
