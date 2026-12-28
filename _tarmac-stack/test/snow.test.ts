import { Tracks } from '../src/snow/tracks.ts';
import { deepFor } from '../src/snow/weather-snow.ts';
import { describe, expect, it } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, tugPoseFor } from '../src/engine/index.ts';
import { CELL, DENSITY, FINE, footing, SnowLayer } from '../src/snow/layer.ts';
import { Digger, LOADER, SnowRamp } from '../src/snow/digger.ts';
import { PlaneSnow } from '../src/snow/planes.ts';
import { faceWest } from '../src/game/tie-spots.ts';
import { SNOWS } from '../src/snow/jobs.ts';
import { JobSheet } from '../src/snow/job-sheet.ts';

const total = (s: SnowLayer) => { if (s instanceof JobSheet) /* The model keeps its own books: what lies there beyond what it can account for. */ return s.field.balance(); let m = 0; for (let k = 0; k < s.heap.length; k++) m += s.heap[k] * DENSITY.heap + s.powder[k] * DENSITY.powder + s.pack[k] * DENSITY.pack; return m * CELL * CELL + s.gone * DENSITY.heap; };
async function plow(mix: { powder?: number; pack?: number; ice?: number }, seconds: number, gear: 1 | 2 | 3 = 2) {
  const w = await TowWorld.create(), s = JobSheet.over(-40, -30, 80, 60); s.fill(mix); w.setTug(LOADER, { x: -20, z: 0, yaw: 0 }); w.tug.pickUp = 1.7; w.tug.gear = gear; const r = new SnowRamp(w, s), d = new Digger(r); d.down = true;
  const run = (t: number, go: number, steer = 0) => { for (let i = 0; i < t * 60; i++) { w.tug.throttle = go; w.tug.steer = steer; w.advance(1 / 60); d.step(1 / 60); r.step(1 / 60); } }; run(seconds, 1); return { w, s, d, r, run };
}
describe('snow', () => {
  it('keeps every kilogram while it is pushed about', async () => { const { s } = await plow({ powder: 0.2 }, 0); const was = total(s), q = await plow({ powder: 0.2 }, 9); expect(total(q.s)).toBeCloseTo(was, -2); });
  it('clears a strip as wide as the blade and leaves the rest', async () => { const { s, w } = await plow({ powder: 0.15 }, 7), x = w.tug.body.pos.x - 2; expect(s.depthAt(x, 0)).toBeLessThan(0.03); expect(s.depthAt(x, 1.5)).toBeLessThan(0.03); expect(s.depthAt(x, 6)).toBeGreaterThan(0.14); });
  it('leaves a pile ahead when it backs off', async () => { const { s, d, run } = await plow({ powder: 0.2 }, 8), e = d.here; run(3, -1); let top = 0; for (let u = 0; u < 3; u += 0.25) top = Math.max(top, s.depthAt(e.x + u, 0)); expect(top).toBeGreaterThan(0.6); expect(d.lift).toBeGreaterThan(0.3); });
  it('pushes nearly all of the snow it meets: 15 by 30 feet of 17.5 cm powder fill 60 to 70% of the room they took as they fell', async () => {
    const w = await TowWorld.create(), s = JobSheet.over(-60, -30, 120, 60); s.fill({ powder: 0.175 }, { x: 0, z: 0, w: 9.144, d: 4.572, soft: 0 }); const fell = s.volume * DENSITY.heap / DENSITY.powder, before = total(s);
    w.setTug(LOADER, { x: -11.5, z: 0, yaw: 0 }); w.tug.pickUp = 1.7; w.tug.gear = 2; const r = new SnowRamp(w, s), d = new Digger(r); d.down = true; for (let i = 0; i < 1200 && d.here.x < 5.1; i++) { w.tug.throttle = 1; w.advance(1 / 60); d.step(1 / 60); r.step(1 / 60); }
    expect(d.here.x).toBeGreaterThan(5); expect(fell).toBeGreaterThan(7); expect(s.volume / fell).toBeGreaterThan(0.6); expect(s.volume / fell).toBeLessThan(0.7); expect(total(s)).toBeCloseTo(before, 0);
  });
  it('scrapes packed snow when slow and skips over it when fast', async () => { const f = footing(), slow = await plow({ pack: 0.02 }, 12, 1), fast = await plow({ pack: 0.02 }, 5, 3); slow.s.read(slow.w.tug.body.pos.x, 0, f); const a = f.pack; fast.s.read(fast.w.tug.body.pos.x, 0, f); expect(a).toBeLessThan(0.008); expect(f.pack).toBeGreaterThan(0.012); });
  it('turns the way the wheel is turned, bending in the middle', async () => { const { w, d, run } = await plow({}, 1); const yaw = w.tug.body.yaw; run(3, 1, 0.5); expect(w.tug.body.yaw - yaw).toBeGreaterThan(0.3); expect(d.here.yaw).toBeGreaterThan(w.tug.body.yaw); });
  it('makes a tug with an aircraft take much longer to stop on ice', async () => {
    const stop = async (ice: number) => { const w = await TowWorld.create(), a = AIRCRAFT.pc12, t = TUGS.open5; w.setTug(t, tugPoseFor(a, t, { x: 0, z: 0, yaw: 0 }, 0, 1)); w.addAircraft('a', 'pc12', { x: 0, z: 0, yaw: 0 }); const s = new SnowLayer(-60, -30, 120, 60); s.fill({ ice }); new SnowRamp(w, s); for (let i = 0; i < 60; i++) w.step(); w.hook(); w.aircraft[0].parkingBrake = false; w.tug.gear = 2; for (let i = 0; i < 300; i++) { w.tug.throttle = -0.6; w.advance(1 / 60); } const x = w.tug.body.pos.x; w.tug.throttle = 0; w.tug.brake = 0.7; for (let i = 0; i < 600; i++) w.advance(1 / 60); return Math.abs(w.tug.body.pos.x - x); };
    const dry = await stop(0), ice = await stop(1); expect(ice).toBeGreaterThan(dry * 1.8); expect(ice).toBeLessThan(6);
  });
  /** Metres that the tug gets with full reverse in `sec` seconds, from standing, and how much of it lay on its belly. */
  const haul = async (depth: number, o: { plane?: string; late?: number; dug?: boolean; sec?: number } = {}) => {
    const w = await TowWorld.create(), t = TUGS.open5, at = { x: 0, z: 0, yaw: 0 }, late = o.late ?? 0; w.setTug(t, o.plane ? tugPoseFor(AIRCRAFT[o.plane], t, at, 0, 1) : { x: 5, z: 0, yaw: Math.PI }); if (o.plane) w.addAircraft('a', o.plane, at); const s = new SnowLayer(-60, -30, 120, 60); s.fill({ powder: depth }); if (late) s.fill({ powder: depth + late }); if (o.dug) s.fill({ powder: 0.02 }, { x: 30, z: 0, w: 58, d: 18 }); const r = new SnowRamp(w, s); r.fresh = late; r.wade();
    for (let i = 0; i < 60; i++) w.step(); if (o.plane) { w.hook(); w.aircraft[0].parkingBrake = false; } w.tug.gear = 2; const x = w.tug.body.pos.x; let hang = 0; for (let i = 0; i < 60 * (o.sec ?? 10); i++) { w.tug.throttle = -0.8; w.advance(1 / 60); r.step(1 / 60); hang = Math.max(hang, r.hang); } return { far: Math.abs(w.tug.body.pos.x - x), hang };
  };
  it('lifts the tug off its wheels once the snow is deeper than the gap under it', async () => { const a = await haul(0.12), b = await haul(0.28), c = await haul(0.45); expect(a.hang).toBe(0); expect(a.far).toBeGreaterThan(6); expect(b.hang).toBeGreaterThan(0.2); expect(b.far).toBeLessThan(a.far / 2); expect(c.hang).toBeGreaterThan(0.8); expect(c.far).toBeLessThan(0.3); });
  it('slows and stops a tow that rolls into deep snow, and not one that rolls on along a plowed lane', async () => {
    /* Eight metres of run-up on bare ground, then the snow. */
    const roll = async (depth: number, plane: string) => { const w = await TowWorld.create(), t = TUGS.open5, at = { x: 0, z: 0, yaw: 0 }; w.setTug(t, tugPoseFor(AIRCRAFT[plane], t, at, 0, 1)); w.addAircraft('a', plane, at); const s = new SnowLayer(-60, -30, 120, 60), r = new SnowRamp(w, s); for (let i = 0; i < 60; i++) w.step(); const x = w.tug.body.pos.x, way = Math.sign(x) || 1; s.fill({ powder: depth }, { x: x + way * 33, z: 0, w: 50, d: 40 }); r.wade(); w.hook(); w.aircraft[0].parkingBrake = false; w.tug.gear = 2; for (let i = 0; i < 60 * 24; i++) { w.tug.throttle = -0.8; w.advance(1 / 60); r.step(1 / 60); } return { far: Math.abs(w.tug.body.pos.x - x), v: Math.abs(w.tug.forwardSpeed) }; };
    const bare = await roll(0, 'c560'), thin = await roll(0.03, 'c560'), deep = await roll(0.28, 'c560'); expect(thin.far).toBeGreaterThan(bare.far * 0.9); expect(deep.far).toBeGreaterThan(7); expect(deep.far).toBeLessThan(15); expect(deep.v).toBeLessThan(0.1);
  });
  it('holds tug and Citation in eleven inches of powder, and lets them go on a cleared lane', async () => { expect((await haul(0.28, { plane: 'c560' })).far).toBeLessThan(0.5); expect((await haul(0.28, { plane: 'c560', dug: true })).far).toBeGreaterThan(5); });
  it('does not count what fell since the job began, however long the plow takes', async () => { const late = SNOWS.find(l => l.id === 'snow-storm')!.snow!.fall! * 8; expect((await haul(0.02, { plane: 'c560', late })).far).toBeGreaterThan(5); });
  it('presses snow down without losing any', () => { const s = new SnowLayer(0, 0, 4, 4); s.fill({ powder: 0.3 }); const m = () => s.powder[20] * DENSITY.powder + s.heap[20] * DENSITY.heap, was = m(); s.squash(20, 0.08); expect(m()).toBeCloseTo(was, 5); expect(s.powder[20] + s.heap[20]).toBeCloseTo(0.22, 5); });
  it('turns to ice where wheels keep going over it, and not after one pass', () => {
    const s = new SnowLayer(-10, -5, 20, 10), f = footing(), pass = () => { for (let i = 0; i < 160; i++) s.press(-8 + i * 0.1, 0, -7.9 + i * 0.1, 0, 0.5, 12000, 0, 0.05); }, ice = () => s.read(0, 0, f).ice; s.fill({ powder: 0.16 }); const was = total(s);
    pass(); const one = ice(); for (let i = 0; i < 6; i++) pass(); expect(one).toBeLessThan(0.3); expect(ice()).toBeGreaterThan(0.5); expect(s.read(0, 4, f).ice).toBe(0); expect(Math.abs(total(s) / was - 1)).toBeLessThan(0.02);
  });
  it('is harder to scrape once it is ice, and comes off slow', async () => {
    const left = async (ice: number, gear: 1 | 2) => { const q = await plow({ pack: 0.03, ice }, gear === 1 ? 12 : 7, gear), f = footing(); return q.s.read(q.w.tug.body.pos.x, 0, f).pack; };
    const soft = await left(0, 1), hard = await left(1, 1), fast = await left(1, 2); expect(hard).toBeGreaterThan(soft + 0.002); expect(fast).toBeGreaterThan(hard); expect(hard).toBeLessThan(0.028);
  });
  it('takes a boot print without losing snow', () => { const s = new SnowLayer(-5, -5, 10, 10); s.fill({ powder: 0.12 }); const was = total(s), d = s.depthAt(0.1, 0.1); s.print(0.1, 0.1, 0); expect(s.depthAt(0.1, 0.1)).toBeLessThan(d); expect(Math.abs(total(s) / was - 1)).toBeLessThan(0.001); });
  it('goes along with whoever drives off, and remembers what they left behind', () => {
    const s = new SnowLayer(-64, -64, 128, 128); s.fill({ powder: 0.2 }); s.shelter((x, z) => x > 90 && x < 100 && Math.abs(z) < 5); s.add(10, 10, 1, 2); const pile = s.depthAt(10, 10); for (let i = 0; i < 40; i++) s.press(20 + i * 0.1, 0, 20.1 + i * 0.1, 0, 0.5, 30000); const rut = s.depthAt(22, 0); expect(s.follow(0, 0)).toBe(false);
    for (let x = 0; x < 300; x += 3) { s.follow(x, 0); expect(s.inside(x + 25, 20)).toBe(true); if (x === 60) { expect(s.depthAt(95, 0)).toBe(0); expect(s.depthAt(95, 8)).toBeCloseTo(0.2, 5); } if (x === 150) s.press(150, 0, 150.1, 0, 0.5, 30000); } expect(s.home).toBe(false); expect(s.index(10, 10)).toBe(-1); expect(s.depthAt(290, 3)).toBeCloseTo(0.2, 5);
    s.follow(0, 0); expect(s.home).toBe(true); expect(s.x0).toBe(-64); expect(s.depthAt(10, 10)).toBeCloseTo(pile, 5); expect(s.depthAt(22, 0)).toBeCloseTo(rut, 5); expect(s.depthAt(-40, -40)).toBeCloseTo(0.2, 5);
  });
  it('has jobs with room: nothing parked in the way, and all ground inside the layer', () => { for (const l of SNOWS) { const J = l.snow!, A = J.area; for (const b of [...J.clear, ...J.pile, l.zone]) { expect(Math.abs(b.x - A.x) + b.w / 2).toBeLessThanOrEqual(A.w / 2); expect(Math.abs(b.z - A.z) + b.d / 2).toBeLessThanOrEqual(A.d / 2); } for (const p of l.parked ?? []) { const half = AIRCRAFT[p.type].span / 2; for (const b of J.clear) expect((faceWest(l.site) ? Math.abs(p.pose.z - b.z) - b.d / 2 : Math.abs(p.pose.x - b.x) - b.w / 2) - half).toBeGreaterThan(1); } } });
  it('opens a wall of snow with the blower: what it eats lands on the green, and none is lost', async () => {
    const { Blower } = await import('../src/snow/blower.ts'), L = SNOWS.find(l => l.snow!.wall)!, W = L.snow!.wall!, A = L.snow!.area, s = JobSheet.over(A.x - A.w / 2, A.z - A.d / 2, A.w, A.d); s.fill({ powder: 0.02 }); s.fill({ heap: 0.9 }, { x: W.gap.x, z: W.gap.z - 0.5, w: 24, d: 3 });
    s.settle(); const G = s.field.ledger, ate = G.taken, threw = G.deposited, b = new Blower(s, { gap: W.gap, goal: W.goal, dump: W.dump, keep: L.snow!.clear, yard: W.yard, truck: W.truck, solid: [] }), t = b.truck, h = b.hands;
    for (let i = 0; i < 50 * 60 && !b.done; i++) { const m = b.mouth(), D = t.x < 0 ? W.dump[1] : W.dump[0]; h.steer = Math.max(-1, Math.min(1, (Math.max(-0.5, Math.min(0.5, (t.z - W.gap.z + 0.5) * 0.2)) - t.yaw) * 3)); h.lever = Math.max(0.12, 0.5 - b.fill); h.turn = Math.atan2(-(D.z - m.z), D.x - m.x) - t.yaw; h.far = Math.min(38, Math.hypot(D.x - m.x, D.z - m.z)); b.step(1 / 50); s.dt = 1 / 50; s.settle(); if (t.x > 27) h.lever = 0; }
    expect(b.cleared).toBeGreaterThan(0.8); expect(b.done).toBe(true); expect(b.tally.chokes).toBe(0); expect(b.tally.dump).toBeGreaterThan(6 * (b.tally.back + 1)); /* What it ate and what it threw, in the model's own books. */ expect(G.taken - ate).toBeGreaterThan(1000); expect(Math.abs((G.deposited - threw) / (G.taken - ate) - 1)).toBeLessThan(0.03); expect(Math.abs(s.field.balance())).toBeLessThan(0.001);
  });
});

describe('snow on aircraft', () => {
  const planes = () => new PlaneSnow([{ id: 'p', spec: AIRCRAFT.pc12 }, { id: 'q', spec: AIRCRAFT.c560 }], 5), settle = (s: PlaneSnow) => { for (let i = 0; i < 12; i++) s.step(); };
  it('builds up while it snows, on every aircraft and on every part that looks up', () => {
    const s = planes(), was = s.ids.map(i => s.depth(i)); for (let i = 0; i < 60; i++) { s.fall(0.1); s.step(); } settle(s);
    s.ids.forEach((id, i) => { expect(s.depth(id) - was[i]).toBeGreaterThan(3); expect(s.depth(id) - was[i]).toBeLessThan(7); expect(s.depth(id, 'left wing')).toBeGreaterThan(was[i]); });
    for (const L of s.of('p')!.layers) for (let k = 0; k < L.snow.length; k++) if (!L.surf.area[k]) expect(L.snow[k]).toBeLessThan(12);
  });
  it('can be cleared part by part, and says so', () => {
    const s = planes(); s.freeze(1); settle(s); expect(s.ice('p')).toBeGreaterThan(0.4); s.clear('p', 'left wing'); expect(s.depth('p', 'left wing')).toBe(0); expect(s.depth('p', 'right wing')).toBeGreaterThan(3); expect(s.least('p')).toBe(0); expect(s.least('q')).toBeGreaterThan(1);
    s.clear('p'); expect(s.depth('p')).toBe(0); expect(s.ice('p')).toBe(0); expect(s.depth('q')).toBeGreaterThan(3);
    for (const L of s.of('q')!.layers) L.snow.fill(0); settle(s); expect(s.depth('q')).toBe(0);
  });
  it('sheds snow when jerked, and none when towed gently', () => {
    const s = planes(); s.fall(12); settle(s); const d = s.depth('p'); expect(s.shake('p', 0.08)).toHaveLength(0); let seed = 1; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647, out = s.shake('p', 0.6, dice); expect(out.length).toBeGreaterThan(2); expect(s.depth('p')).toBeLessThan(d); expect(out.every(q => q.volume > 0 && q.y > 0.5)).toBe(true);
  });
});
describe('aircraft that come and go', () => {
  it('leave the hangar clean and gather snow only from then on', () => {
    const s = new PlaneSnow([], 0); s.fall(20); for (let i = 0; i < 9; i++) s.step(); s.add('late', AIRCRAFT.c560); expect(s.depth('late')).toBe(0); s.outside('late', false); s.fall(5); for (let i = 0; i < 9; i++) s.step(); expect(s.depth('late')).toBe(0); s.outside('late', true); s.fall(5); for (let i = 0; i < 9; i++) s.step(); expect(s.depth('late')).toBeGreaterThan(3); s.remove('late'); expect(s.of('late')).toBeNull();
  });
});

describe('boots and snow from the weather', () => {
  const marks = (s: SnowLayer, x: number, z: number) => s.marks[Math.floor((z - s.z0) / CELL * FINE) * s.nx * FINE + Math.floor((x - s.x0) / CELL * FINE)];
  it('prints the shape of a boot: longer than wide, with a ridge before the heel', () => {
    const s = new SnowLayer(0, 0, 32, 32); s.fill({ powder: 0.07 }); s.print(16, 16, 0);
    expect(marks(s, 16.1, 16)).toBeGreaterThan(200); expect(marks(s, 15.9, 16)).toBeGreaterThan(200); expect(marks(s, 15.95, 16)).toBeLessThan(200); expect(marks(s, 16.25, 16)).toBe(0); expect(marks(s, 16.05, 16.13)).toBe(0);
  });
  it('leaves a trail of steps, left and right by turns, and tracks behind wheels', () => {
    const s = new SnowLayer(0, 0, 64, 32), t = new Tracks(); s.fill({ powder: 0.07 }); let steps = 0; const print = s.print.bind(s), sides: number[] = []; s.print = (x, z, yaw) => { steps++; sides.push(Math.sign(z - 10)); print(x, z, yaw); };
    for (let x = 10; x < 20; x += 0.05) t.tread(s, 1 / 30, [{ key: 'a', x, z: 10 }], [{ key: 'w', x, z: 20, wide: 0.2, load: 3000 }]);
    expect(steps).toBeGreaterThan(12); expect(sides.every((q, i) => !i || q === -sides[i - 1])).toBe(true); expect(marks(s, 15, 20)).toBeGreaterThan(95); expect(marks(s, 15, 22)).toBe(0);
  });
  it('throws a ridge and lumps out of a rut, more to the outside of a bend, and none on thin snow', () => {
    const run = (bend: number, deep = 0.1) => { const s = new SnowLayer(0, 0, 32, 32); s.fill({ powder: deep }); for (let i = 0; i < 60; i++) s.press(8 + i * 0.1, 16, 8.1 + i * 0.1, 16, 0.24, 9000, 0, 1 / 60, 'blocks', i * 0.1, bend); const sum = (z0: number, z1: number) => { let n = 0; for (let z = z0; z < z1; z += 0.03) for (let x = 9; x < 13; x += 0.03) { const m = marks(s, x, z); if (m < 92) n += m; } return n; }; return [sum(15.2, 15.85), sum(16.15, 16.8)]; };
    const [a, b] = run(0); expect(a).toBeGreaterThan(0); expect(Math.abs(a - b) / (a + b)).toBeLessThan(0.12); const [c, d] = run(0.3), [e, f] = run(-0.3); expect(c > d * 1.1 !== e > f * 1.1).toBe(true); expect(run(0, 0.01)).toEqual([0, 0]);
  });
  it('fades a rut under new snow without turning it into a ridge, and keeps it as long as the snow round it melts', () => {
    const s = new SnowLayer(0, 0, 32, 32); s.fill({ powder: 0.1 }); for (let i = 0; i < 60; i++) s.press(8 + i * 0.1, 16, 8.1 + i * 0.1, 16, 0.24, 9000, 0, 1 / 60, 'plain'); const k = s.index(11, 16), high = () => s.powder[k] + s.heap[k] + s.dent[k]; s.thaw(0.05); expect(high()).toBeGreaterThan(0.03);
    let last = marks(s, 11, 16); expect(last).toBeGreaterThan(92); for (let i = 0; i < 4000 && last; i++) { s.fall(0.0002); const m = marks(s, 11, 16); expect(m === 0 || m >= 92).toBe(true); expect(m).toBeLessThanOrEqual(last); last = m; } expect(last).toBe(0);
  });
  it('melts evenly, never below nothing, and what lies out of sight melts too', () => {
    const s = new SnowLayer(0, 0, 96, 96); s.fill({ powder: 0.05 }); s.print(5, 5, 0); s.thaw(0.02); expect(s.depthAt(50, 50)).toBeCloseTo(0.03, 5); s.follow(90, 50); expect(s.x0).toBeGreaterThan(0); expect(s.depthAt(s.x0 + s.width - 2, 50)).toBeCloseTo(0.03, 5);
    s.thaw(0.05); expect(s.depthAt(50, 50)).toBe(0); s.follow(s.x0 + 4, 50); expect(s.depthAt(5, 5)).toBe(0);
  });
  it('lies a few centimetres deep after an ordinary snowfall, and thin snow stays paint', () => { expect(deepFor(0.05)).toBe(0); expect(deepFor(0.6)).toBeGreaterThan(0.05); expect(deepFor(0.72)).toBeLessThan(0.1); });
  it('draws every deep tile after the layer has moved with the plow: no square holes', async () => {
    const T = await import('three'), { SnowLook } = await import('../src/snow/look.ts'), { TILE } = await import('../src/snow/layer.ts');
    const s = new SnowLayer(-48, -48, 96, 96); s.fill({ powder: 0.22 }); s.take(-22, 0, Math.PI / 2, 9, 40); const look = new SnowLook(s, new T.Texture(), {}), q = look as unknown as { high: Float32Array; low: Float32Array; settle(): void };
    expect([...q.high].some(h => h < 0.02)).toBe(true); expect(s.follow(-22, 30)).toBe(true); q.settle();
    for (let t = 0; t < s.stale.length; t++) { let top = 0, least = 9; for (let j = 0; j < TILE; j++) for (let i = 0; i < TILE; i++) { const k = (((t / s.tx) | 0) * TILE + j) * s.nx + (t % s.tx) * TILE + i, h = s.powder[k] + s.heap[k] + s.dent[k]; top = Math.max(top, h); least = Math.min(least, h); } expect(q.high[t]).toBeCloseTo(top, 5); expect(q.low[t]).toBeCloseTo(least, 5); }
    look.dispose();
  });
  it('fills the blade from end to end, and the plow still moves it', async () => {
    const { s, w, d } = await plow({ powder: 0.22 }, 9), e = d.here; let m3 = 0; for (let u = 0.1; u < 4; u += CELL) for (let q = -3.4; q < 3.5; q += CELL) { const k = s.index(e.x + u, e.z + q); if (s.heap[k] > 0.02) m3 += (s.powder[k] + s.heap[k]) * CELL * CELL; }
    expect(m3).toBeGreaterThan(8); for (const q of [-2.6, 0, 2.6]) expect(s.depthAt(e.x + 0.45, e.z + q)).toBeGreaterThan(1.1); expect(w.tug.forwardSpeed).toBeGreaterThan(1.8);
  });
  it('holds what fits in front of the blade, and the rest stays behind as ridges beside the lane', async () => {
    const { s, w, d, run } = await plow({ powder: 0.22 }, 7), was = total(s), held = () => { const e = d.here; let m = 0; for (let u = 0.1; u < 5; u += CELL) for (let q = -3.4; q < 3.5; q += CELL) m += s.heap[s.index(e.x + u, e.z + q)]; return m * CELL * CELL; };
    const a = held(), x = d.here.x; expect(d.full).toBeGreaterThan(0.85); run(5, 1); const b = held(), e = d.here; expect(e.x - x).toBeGreaterThan(10); expect(b).toBeLessThan(a * 1.15); expect(d.full).toBeGreaterThan(0.85);
    // Nothing is piled up beyond the reach of the side plates and the slope ahead of them, and nothing towers over the blade.
    for (const q of [-2.6, 0, 2.6]) { expect(s.depthAt(e.x + 2.6, q)).toBeLessThan(0.3); expect(s.depthAt(e.x + 0.4, q)).toBeLessThan(1.5); }
    // A ridge on each side well behind the blade, a lane between them that is as good as clear, and not a kilogram lost.
    for (const side of [-1, 1]) { let top = 0; for (let q = 3.4; q < 6; q += CELL) top = Math.max(top, s.depthAt(x + 2, side * q)); expect(top).toBeGreaterThan(0.5); } let left = 0, n = 0; for (let u = x; u < e.x - 6; u += CELL) for (let q = -3; q <= 3; q += CELL) { left += s.depthAt(u, q); n++; } expect(left / n).toBeLessThan(0.03); expect(left).toBeGreaterThan(0); expect(total(s)).toBeCloseTo(was, -2); expect(w.tug.forwardSpeed).toBeGreaterThan(1.8);
  });
  it('starts again with a full blade, in third gear too', async () => {
    const { w, d, run } = await plow({ powder: 0.28 }, 12); run(4, 0); w.tug.gear = 3; const x = w.tug.body.pos.x; run(6, 1); expect(d.full).toBeGreaterThan(0.85); expect(w.tug.body.pos.x - x).toBeGreaterThan(1.5);
  });
  it('is held back a few metres outside the ground of the job, and drives in again', async () => {
    const { w, d, run } = await plow({ powder: 0.05 }, 0); d.down = false; d.fence = { x: 0, z: 0, w: 50, d: 40 }; w.tug.gear = 3; run(12, -1); expect(w.tug.body.pos.x).toBeGreaterThan(-33); expect(d.far.x).toBe(-1); run(6, 1); expect(w.tug.body.pos.x).toBeGreaterThan(-28); expect(d.far.x).toBe(0);
  });
});
