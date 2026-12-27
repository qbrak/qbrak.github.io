import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { drive, SURFACES, TowWorld } from '../src/engine/index.ts';
import { SPARES } from '../src/render/people/yard.ts';
import { block, curbs, free, hits, settle, survey, type Block } from '../src/walk/place.ts';
import { Object3D, Vector3 } from 'three';
import { airfield, ground, keepIn } from '../src/render/billings.ts';
import { Carriage, Road, rough, Springs } from '../src/walk/springs.ts';
import { WAGON, wagon } from '../src/render/wagon.ts';
import { takeWheel, TugDrive } from '../src/walk/tug-drive.ts';
import { blocks, CARTED, clash, doorstep, Drive, DRIVEN, gap, isHome, keepTug, outline, park, resume, RIDES, ROAD, soften, solidify, stance, stay, tidy, tugSpec, type Ask, type AtWheel, type Ride } from '../src/walk/rides.ts';

const go: Ask = { go: 1, turn: 0, brake: false }, still: Ask = { go: 0, turn: 0, brake: false };
const world = (but?: Ride): Block[] => [...survey([], null, { x: 0, z: 0 }, undefined, [], 0, 2.1), ...curbs()].filter(b => !b.ride || b.ride !== but?.id);
const run = <D extends AtWheel>(d: D, ask: Ask | ((t: number) => Ask), s: number, solid: Block[] = [], people: { x: number; z: number }[] = []) => { for (let t = 0; t < s; t += 1 / 60) d.step(1 / 60, typeof ask === 'function' ? ask(t) : ask, solid, people); return d; };
const square = (x: number, z: number, r: number) => block([{ x: x - r, z: z - r }, { x: x + r, z: z - r }, { x: x + r, z: z + r }, { x: x - r, z: z + r }]);
beforeAll(async () => { (await TowWorld.create()).dispose(); });
afterEach(tidy);

describe('driving what stands about', () => {
  const cart = { kind: CARTED }, fresh = (at = { x: 0, z: 40, yaw: 0 }) => new Drive(cart.kind, { ...at });
  it('gathers speed, rolls out and brakes', () => { const d = run(fresh(), go, 8); expect(d.v).toBeGreaterThan(cart.kind.top * 0.95); expect(d.v).toBeLessThanOrEqual(cart.kind.top); expect(d.at.z).toBeCloseTo(40, 6); const x = d.at.x; run(d, { ...still, brake: true }, 2); expect(d.v).toBe(0); expect(d.at.x - x).toBeLessThan(5); });
  it('steers to the side it is asked to, also backwards', () => { /* West is ahead, so left is south. */ const a = run(fresh(), { ...go, turn: 1 }, 1.5); expect(a.at.yaw).toBeGreaterThan(0.1); expect(a.at.z).toBeLessThan(40); const b = run(fresh(), { go: -1, turn: 1, brake: false }, 2); expect(b.at.x).toBeLessThan(0); expect(b.at.yaw).toBeLessThan(-0.1); });
  it('stops before it goes the other way', () => { const d = run(fresh(), go, 3); let least = d.v; run(d, () => { least = Math.min(least, d.v); return { go: -1, turn: 0, brake: false }; }, 0.5); expect(least).toBeGreaterThan(0); run(d, { go: -1, turn: 0, brake: false }, 4); expect(d.v).toBeCloseTo(-cart.kind.back, 1); });
  it('does not go through a wall, at any speed or in a slow frame', () => { const wall = square(20, 40, 5); for (const dt of [1 / 60, 0.1]) { const d = fresh(); for (let t = 0; t < 8; t += dt) { d.step(dt, go, [wall]); expect(clash(outline(d.kind, d.at), wall)).toBeNull(); } expect(d.at.x).toBeGreaterThan(12); expect(d.at.x).toBeLessThan(15 - cart.kind.l / 2 + 0.01); } });
  it('slides along a wall that it meets at a slant, and can back away from it', () => { const d = run(fresh({ x: 0, z: 40, yaw: 0.2 }), go, 5, [square(8, 28, 10)]); expect(d.at.x).toBeGreaterThan(8); const e = fresh(); run(e, go, 5, [square(12, 40, 5)]); const x = e.at.x; run(e, { go: -1, turn: 0.5, brake: false }, 2, [square(12, 40, 5)]); expect(e.at.x).toBeLessThan(x - 1); });
  it('stops for people', () => { const d = run(fresh(), go, 12, [], [{ x: 25, z: 40.2 }]); expect(gap(d.kind, d.at, { x: 25, z: 40.2 })).toBeGreaterThan(0.5); expect(d.v).toBeLessThan(0.05); expect(d.shy).toBe(true); });
});

describe('where they stand', () => {
  const all = () => { SPARES.forEach((p, i) => keepTug((['white', 'green'] as const)[i], { ...p, yaw: -Math.PI / 2 })); return [...RIDES.values()]; };
  it('each stands clear, can be got into and out of, and drives off onto the ramp', () => {
    for (const r of all()) {
      const solid = world(r), me = outline(r.kind, r.home), people = survey([], null, { x: 0, z: 0 }); expect(solid.some(b => clash(me, b)), `${r.id} stands in something`).toBe(false); const out = doorstep(r.kind, r.home, p => free(p, people)); expect(out, `${r.id}: no way in`).not.toBeNull(); expect(gap(r.kind, r.home, out!)).toBeLessThan(1);
      const d = takeWheel(r.kind, { ...r.home }), to = r.id === 'wagon' ? { x: -45, z: 0 } : { x: -20, z: 20 }, way = [to]; if (r.id === 'wagon') { /* The tugs are in front of it: back up, and round them. */ run(d, { go: -1, turn: 0, brake: false }, 2.5, solid); way.unshift({ x: -46, z: -18 }); }
      for (let t = 0; t < 40; t += 1 / 60) { const to = way[0]; if (Math.hypot(d.at.x - to.x, d.at.z - to.z) < (way.length > 1 ? 6 : 3) && (way.shift(), !way.length)) break; const off = Math.atan2(-(to.z - d.at.z), to.x - d.at.x) - d.at.yaw; d.step(1 / 60, { go: 0.7, turn: Math.max(-1, Math.min(1, Math.atan2(Math.sin(off), Math.cos(off)) * 2)), brake: false }, solid); } expect(Math.hypot(d.at.x - to.x, d.at.z - to.z), `${r.id} got to ${d.at.x.toFixed(1)} ${d.at.z.toFixed(1)}`).toBeLessThan(3.2);
    }
  });
  it('drives the Subaru like a car, and the rest as before', () => {
    const car = DRIVEN, tug = all().find(r => r.style)!.kind, at = { x: 0, z: 40, yaw: 0 }, till = (k: typeof tug, v: number) => { const d = takeWheel(k, { ...at }); let t = 0; for (; d.v < v && t < 30; t += 1 / 60) d.step(1 / 60, go, []); return t; };
    expect(car.name).toBe('Subaru'); expect(till(car, 3)).toBeLessThan(till(tug, 3) / 3); expect(till(car, 13)).toBeLessThan(7);
    const d = run(new Drive(car, { ...at }), go, 12), x = d.at.x; expect(d.v).toBeGreaterThan(15); run(d, { go: 0, turn: 0, brake: true }, 3); expect(d.v).toBe(0); expect(d.at.x - x).toBeLessThan(18);
    // Never more than its tyres hold, and steady at the wheel at any speed.
    const e = run(new Drive(car, { ...at }), go, 12); let most = 0; run(e, () => { most = Math.max(most, Math.abs(e.bend)); return { go: 1, turn: 1, brake: false }; }, 4); expect(most).toBeGreaterThan(5); expect(most).toBeLessThan(car.grip * 1.02);
    // It stops for somebody, also from full speed.
    const f = run(new Drive(car, { ...at }), go, 12), man = { x: f.at.x + 45, z: 40 }; run(f, go, 8, [], [man]); expect(f.v).toBeLessThan(0.05); expect(man.x - f.at.x - car.l / 2).toBeGreaterThan(0.5);
  });
  it("a tug is the job's tug: the same feet and hands take it to the same place, in each gear, on dry ground and on ice", async () => {
    const r = all().find(q => q.style)!; for (const mu of [null, SURFACES.ice.mu]) for (const gear of [1, 2, 3] as const) for (const way of [1, -1]) {
      const w = await TowWorld.create(), t = w.setTug(tugSpec(r.style!), { x: 0, z: 40, yaw: 0 }), d = new TugDrive(r.kind, { x: 0, z: 40, yaw: 0 }); ROAD.mu = mu === null ? null : () => mu; w.surface = { ...SURFACES.dry, mu: mu ?? SURFACES.dry.mu, slide: mu === null ? 1 : 0.9 }; t.gear = 3; t.brake = 1; for (let i = 0; i < 60; i++) w.step(); t.gear = d.gear = gear;
      const both = (s: number, a: Ask) => { for (let i = 0; i < s * 60; i++) { drive(t, 1 / 60, { drive: a.go, steer: a.turn, brake: a.brake }); w.advance(1 / 60); d.step(1 / 60, a, []); } }; both(5, { ...still, go: way }); expect(Math.abs(d.v)).toBeGreaterThan(0.5); both(3, { go: way, turn: 0.7, brake: false }); both(1, { go: -way, turn: 0, brake: false }); both(2, { ...still, brake: true });
      expect(d.at.x, `${gear} ${way} ${mu}`).toBeCloseTo(t.body.pos.x, 2); expect(d.at.z).toBeCloseTo(t.body.pos.z, 2); expect(d.at.yaw).toBeCloseTo(t.body.yaw, 2); d.dispose(); w.dispose(); ROAD.mu = null;
    }
  }, 60000);
  it('a tug stops at a wall in every gear and at any pace of the picture, says how hard, and backs away again', () => {
    const r = all().find(q => q.style)!, wall = square(20, 40, 5); for (const dt of [1 / 60, 0.1]) for (const gear of [1, 2, 3] as const) for (const yaw of [0, 0.25]) {
      const d = new TugDrive(r.kind, { x: 7, z: 40, yaw }); d.gear = gear; let hit = 0; for (let t = 0; t < 14; t += dt) { d.step(dt, go, [wall]); if (d.hit) { hit = Math.max(hit, d.hit); expect(d.struck).toBe(wall); } expect(clash(outline(d.kind, d.at), wall)?.d ?? 0, `${gear} ${yaw} ${dt}`).toBeLessThan(0.05); }
      expect(hit).toBeGreaterThan(0.3); expect(hit).toBeLessThan(5); if (!yaw) { const x = d.at.x; run(d, { ...still, go: -1 }, 4, [wall]); expect(d.at.x).toBeLessThan(x - 1); } d.dispose();
    }
  }, 60000);
  it('a tug stops for people in every gear, ahead and back, also on ice, and drives away from them', () => {
    const r = all().find(q => q.style)!; for (const mu of [null, 0.2]) for (const gear of [1, 2, 3] as const) for (const way of [1, -1]) {
      ROAD.mu = mu === null ? null : () => mu; const d = new TugDrive(r.kind, { x: 0, z: 40, yaw: 0 }), man = { x: way * 16, z: 40.2 }; d.gear = gear; run(d, { ...still, go: way }, 40, [], [man]); const left = gap(d.kind, d.at, man); expect(left, `${gear} ${way} ${mu}`).toBeGreaterThan(0.4); expect(left, `${gear} ${way} ${mu}`).toBeLessThan(3); expect(Math.abs(d.v)).toBeLessThan(0.05); expect(d.shy).toBe(true);
      run(d, { ...still, go: -way }, 4, [], [man]); expect(gap(d.kind, d.at, man)).toBeGreaterThan(left + 0.5); d.dispose(); ROAD.mu = null;
    }
  }, 60000);
  it('a tug cannot be driven off the airport or through anything, and stays on its wheels', () => {
    const r = all().find(q => q.style)!, solid = world(r); for (let i = 0; i < 10; i++) { const d = new TugDrive(r.kind, { x: -20, z: 15, yaw: i * Math.PI / 5 }); for (let t = 0; t < 90; t += 1 / 20) { d.step(1 / 20, { go: t % 30 > 25 ? -1 : 1, turn: Math.sin(t * 0.23 + i) * 0.5, brake: false }, solid); if (t % 1 < 0.05) { const me = outline(d.kind, d.at); for (const b of solid) expect(clash(me, b)?.d ?? 0, `${i} ${t.toFixed(0)} in something at ${d.at.x.toFixed(0)} ${d.at.z.toFixed(0)}`).toBeLessThan(0.08); expect(Number.isFinite(d.v)).toBe(true); } } d.dispose(); }
  }, 60000);
  it('a tug goes past a door that has opened, and not through one that has shut', () => { const r = all().find(q => q.style)!, d = new TugDrive(r.kind, { x: 0, z: 40, yaw: 0 }), door = square(10, 40, 1); run(d, go, 8, [door]); expect(d.at.x).toBeLessThan(9); run(d, go, 8, []); expect(d.at.x).toBeGreaterThan(12); d.dispose(); });
  it('carries a truck body over the same ground whichever way it is headed, and level when it stands', () => {
    const run = (yaw: number, v: number) => { const root = new Object3D(), body = new Object3D(), c = new Carriage(root, body, 2, -2, 1), at: number[] = []; root.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), yaw); for (let i = 0; i < 240; i++) { root.position.x += Math.cos(yaw) * v / 60; root.position.z -= Math.sin(yaw) * v / 60; c.update(1 / 60, v, 0); at.push(body.position.y); } return at; };
    /* Up a line and up the same line again. */ expect(run(2.5, 5)).toEqual(run(2.5, 5)); for (const yaw of [0, 2.5, -2.5]) { const y = run(yaw, 5); expect(Math.max(...y) - Math.min(...y)).toBeGreaterThan(0.001); expect(Math.max(...y.map(Math.abs))).toBeLessThan(0.02); } expect(Math.max(...run(1, 0).map(Math.abs))).toBeLessThan(1e-9);
  });
  it('rides the ramp in small bumps that grow with speed, and stands level', () => {
    const most = (v: number) => { const r = new Road(); let up = 0, tip = 0; for (let i = 0; i < 1200; i++) { const x = i * v / 60; r.step(1 / 60, rough(x + 1, 0), rough(x - 1, 0), v, 2, 1); up = Math.max(up, Math.abs(r.up)); tip = Math.max(tip, Math.abs(r.tip)); } return { up, tip }; };
    expect(most(0)).toEqual({ up: 0, tip: 0 }); const slow = most(1), fast = most(6); expect(fast.up).toBeGreaterThan(slow.up); expect(fast.up).toBeGreaterThan(0.001); expect(fast.up).toBeLessThan(0.013); expect(fast.tip).toBeLessThan(0.013);
  });
  it('leans out of a bend, dips when it brakes, and comes to rest level', () => { const s = new Springs(); s.step(2, 6, 0); expect(s.roll).toBeGreaterThan(0.05); expect(s.roll).toBeLessThan(0.1); s.step(0.3, 0, -8); expect(s.pitch).toBeLessThan(-0.015); s.step(4, 0, 0); expect(Math.abs(s.roll) + Math.abs(s.pitch)).toBeLessThan(1e-3); });
  it('shows the wagon where it stands, on its four wheels', () => {
    const r = RIDES.get('wagon')!, { root, wheels } = wagon(); r.mesh = root; park(r, { x: -45, z: 0, yaw: 0.7 }); for (const w of wheels) { const p = w.m.getWorldPosition(new Vector3()); expect(p.y - w.r - ground(p.x, p.z)).toBeCloseTo(0, 1); } tidy(); expect(Math.hypot(root.position.x - WAGON.x, root.position.z - WAGON.z)).toBeLessThan(1e-6); r.mesh = null;
  });
  it('is solid where it was left, and not where it was', () => { const r = RIDES.get('cart')!; park(r, { x: -14, z: 12, yaw: 1 }); const all = survey([], null, { x: 0, z: 0 }); expect(free({ x: -14, z: 12 }, all)).toBe(false); expect(free(r.home, all)).toBe(true); expect(isHome(r)).toBe(false); tidy(); expect(isHome(r)).toBe(true); expect(free(r.home, survey([], null, { x: 0, z: 0 }))).toBe(false); });
  it('stays where it was left when the job goes on, and is solid there until somebody walks again', async () => {
    const w = await TowWorld.create(), r = RIDES.get('cart')!, at = { x: 5, z: -20 }; w.setTug('open5', { x: 0, z: 0, yaw: 0 }); solidify(w, at); expect(w.obstacles.length).toBe(0); park(r, { x: 5, z: 20, yaw: 0 }); solidify(w, at); solidify(w, at); expect(w.obstacles.length).toBe(1); expect(w.obstacles[0]).toMatchObject({ name: 'golf cart', x: 10, z: 0 });
    w.tug.brake = 0; w.tug.gear = 3; w.tug.throttle = 1; for (let i = 0; i < 3000; i++) w.step(); expect(w.tug.body.pos.x).toBeLessThan(10); expect(w.drainEvents().some(e => e.type === 'contact' && [e.a, e.b].includes('golf cart'))).toBe(true);
    soften(w); expect(w.obstacles.length).toBe(0); expect(r.at.x).toBe(5); w.tug.brake = 0; w.tug.throttle = 1; for (let i = 0; i < 3000; i++) w.step(); expect(w.tug.body.pos.x).toBeGreaterThan(12);
  });
  it('stays also when the job is set up again around the player, unless something else stands there now', () => {
    const c = RIDES.get('cart')!, w = RIDES.get('wagon')!; park(c, { x: 5, z: 20, yaw: 1 }); park(w, { x: 30, z: 20, yaw: 0 }); stay(); tidy(); expect(isHome(c) && isHome(w)).toBe(true); resume([square(30, 20, 2)], () => {}); expect(c.at.x).toBe(5); expect(isHome(w)).toBe(true); tidy(); resume([], () => {}); expect(isHome(c)).toBe(true);
  });
  it('knows when it stands on ground that a job needs', () => { const r = RIDES.get('cart')!; park(r, { x: 0, z: 30, yaw: 0 }); expect(blocks(r, [{ x0: 1, x1: 9, z0: 20, z1: 40 }])).toBe(true); expect(blocks(r, [{ x0: 9, x1: 19, z0: 20, z1: 40 }])).toBe(false); });
  it('cannot be driven off the airport or up the walk', () => {
    const r = { kind: CARTED }, solid = world(RIDES.get('cart')!); for (let i = 0; i < 24; i++) { const d = new Drive(r.kind, { x: -20, z: 15, yaw: i * Math.PI / 12 }); for (let t = 0; t < 160; t += 1 / 20) { d.step(1 / 20, { go: 1, turn: Math.sin(t * 0.23 + i) * 0.5, brake: false }, solid); if (t % 1 < 0.05) { const p = { x: d.at.x, z: d.at.z }, q = settle(p, []); expect(Math.hypot(p.x - q.x, p.z - q.z), `out at ${p.x.toFixed(0)} ${p.z.toFixed(0)}`).toBeLessThan(0.01); } } }
  }, 60000);
  it('goes out to the long runway, from the flight school across the taxiway and from the ramp, and stays on the airfield', () => {
    const r = { kind: DRIVEN }, solid = world(RIDES.get('wagon')!); for (const x of [225, 160, 0, -200]) { const d = new Drive(r.kind, { x, z: 105, yaw: -Math.PI / 2 }); run(d, go, 60, solid); const { high } = airfield(d.at.x); expect(d.at.z, `from ${x}`).toBeGreaterThan(high - 12); expect(d.at.z).toBeLessThan(high); }
    for (let i = 0; i < 24; i++) { const d = new Drive(r.kind, { x: [-900, -380, 240, 380, 900][i % 5], z: [-60, 118, 118, 215, 600][i % 5], yaw: i * Math.PI / 12 }); for (let t = 0; t < 160; t += 1 / 20) { d.step(1 / 20, { go: 1, turn: Math.sin(t * 0.23 + i) * 0.5, brake: false }, solid); if (t % 1 < 0.05) { const p = { x: d.at.x, z: d.at.z }, q = settle(p, []); expect(Math.hypot(p.x - q.x, p.z - q.z), `out at ${p.x.toFixed(0)} ${p.z.toFixed(0)}`).toBeLessThan(0.01); } } }
  }, 60000);
  it('keeps the camera where it is at an edge that nobody can see', () => { const walls = curbs().filter(b => !b.edge); for (let x = -390; x < 300; x += 5) for (const z of [100, 107, 112, 117, 125, 143, 160]) expect(hits({ x, z }, walls, 0.25), `at ${x} ${z}`).toBe(false); expect(curbs().filter(b => b.edge).length).toBeGreaterThan(9); });
  it('brings somebody who is off the airfield back to the nearest edge', () => { for (let x = -1200; x <= 1200; x += 37) for (let z = -90; z <= 900; z += 23) { const q = keepIn(x, z), again = keepIn(q.x, q.z); expect(Math.hypot(again.x - q.x, again.z - q.z), `${x} ${z}`).toBeLessThan(1e-6); } expect(keepIn(0, 60)).toEqual({ x: 0, z: 60 }); expect(keepIn(225, 143)).toEqual({ x: 225, z: 143 }); expect(keepIn(470, 150).z).toBe(200); });
  it('leans with the ground', () => { const s = stance(RIDES.get('cart')!.kind, { x: 100, z: 60, yaw: 0 }); expect(Math.abs(s.pitch) + Math.abs(s.roll)).toBeLessThan(0.1); });
});
