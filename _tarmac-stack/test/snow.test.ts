import { describe, expect, it } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, tugPoseFor } from '../src/engine/index.ts';
import { CELL, DENSITY, footing, SnowLayer } from '../src/snow/layer.ts';
import { Digger, LOADER, SnowRamp } from '../src/snow/digger.ts';
import { PlaneSnow } from '../src/snow/planes.ts';
import { faceWest } from '../src/game/tie-spots.ts';
import { SNOWS } from '../src/snow/jobs.ts';

const total = (s: SnowLayer) => { let m = 0; for (let k = 0; k < s.heap.length; k++) m += s.heap[k] * DENSITY.heap + s.powder[k] * DENSITY.powder + s.pack[k] * DENSITY.pack; return m * CELL * CELL + s.gone * DENSITY.heap; };
async function plow(mix: { powder?: number; pack?: number; ice?: number }, seconds: number, gear: 1 | 2 | 3 = 2) {
  const w = await TowWorld.create(), s = new SnowLayer(-40, -30, 80, 60); s.fill(mix); w.setTug(LOADER, { x: -20, z: 0, yaw: 0 }); w.tug.pickUp = 1.7; w.tug.gear = gear; const r = new SnowRamp(w, s), d = new Digger(r); d.down = true;
  const run = (t: number, go: number, steer = 0) => { for (let i = 0; i < t * 60; i++) { w.tug.throttle = go; w.tug.steer = steer; w.advance(1 / 60); d.step(1 / 60); r.step(1 / 60); } }; run(seconds, 1); return { w, s, d, r, run };
}
describe('snow', () => {
  it('keeps every kilogram while it is pushed about', async () => { const { s } = await plow({ powder: 0.2 }, 0); const was = total(s), q = await plow({ powder: 0.2 }, 9); expect(total(q.s)).toBeCloseTo(was, -2); });
  it('clears a strip as wide as the blade and leaves the rest', async () => { const { s, w } = await plow({ powder: 0.15 }, 7), x = w.tug.body.pos.x - 2; expect(s.depthAt(x, 0)).toBeLessThan(0.03); expect(s.depthAt(x, 1.5)).toBeLessThan(0.03); expect(s.depthAt(x, 6)).toBeGreaterThan(0.14); });
  it('leaves a pile ahead when it backs off', async () => { const { s, d, run } = await plow({ powder: 0.2 }, 8), e = d.here; run(3, -1); let top = 0; for (let u = 0; u < 3; u += 0.25) top = Math.max(top, s.depthAt(e.x + u, 0)); expect(top).toBeGreaterThan(0.6); expect(d.lift).toBeGreaterThan(0.3); });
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
  it('presses snow down without losing any', () => { const s = new SnowLayer(0, 0, 4, 4); s.fill({ powder: 0.3 }); const m = () => s.powder[20] * DENSITY.powder + s.heap[20] * DENSITY.heap, was = m(); s.squash(20, 0.1); expect(m()).toBeCloseTo(was, 5); expect(s.powder[20] + s.heap[20]).toBeCloseTo(0.2, 5); });
  it('turns to ice where wheels keep going over it, and not after one pass', () => {
    const s = new SnowLayer(-10, -5, 20, 10), f = footing(), pass = () => { for (let i = 0; i < 160; i++) s.press(-8 + i * 0.1, 0, -7.9 + i * 0.1, 0, 0.5, 12000, 0, 0.05); }, ice = () => s.read(0, 0, f).ice; s.fill({ powder: 0.16 }); const was = total(s);
    pass(); const one = ice(); for (let i = 0; i < 6; i++) pass(); expect(one).toBeLessThan(0.3); expect(ice()).toBeGreaterThan(0.5); expect(s.read(0, 4, f).ice).toBe(0); expect(Math.abs(total(s) / was - 1)).toBeLessThan(0.02);
  });
  it('is harder to scrape once it is ice, and comes off slow', async () => {
    const left = async (ice: number, gear: 1 | 2) => { const q = await plow({ pack: 0.03, ice }, gear === 1 ? 12 : 7, gear), f = footing(); return q.s.read(q.w.tug.body.pos.x, 0, f).pack; };
    const soft = await left(0, 1), hard = await left(1, 1), fast = await left(1, 2); expect(hard).toBeGreaterThan(soft + 0.002); expect(fast).toBeGreaterThan(hard); expect(hard).toBeLessThan(0.028);
  });
  it('takes a boot print without losing snow', () => { const s = new SnowLayer(-5, -5, 10, 10); s.fill({ powder: 0.12 }); const was = total(s), d = s.depthAt(0.1, 0.1); s.print(0.1, 0.1, 0); expect(s.depthAt(0.1, 0.1)).toBeLessThan(d); expect(Math.abs(total(s) / was - 1)).toBeLessThan(0.001); });
  it('has jobs with room: nothing parked in the way, and all ground inside the layer', () => { for (const l of SNOWS) { const J = l.snow!, A = J.area; for (const b of [...J.clear, ...J.pile, l.zone]) { expect(Math.abs(b.x - A.x) + b.w / 2).toBeLessThanOrEqual(A.w / 2); expect(Math.abs(b.z - A.z) + b.d / 2).toBeLessThanOrEqual(A.d / 2); } for (const p of l.parked ?? []) { const half = AIRCRAFT[p.type].span / 2; for (const b of J.clear) expect((faceWest(l.site) ? Math.abs(p.pose.z - b.z) - b.d / 2 : Math.abs(p.pose.x - b.x) - b.w / 2) - half).toBeGreaterThan(1); } } });
  it('opens a wall of snow with the blower: what it eats lands on the green, and none is lost', async () => {
    const { Blower } = await import('../src/snow/blower.ts'), L = SNOWS.find(l => l.snow!.wall)!, W = L.snow!.wall!, A = L.snow!.area, s = new SnowLayer(A.x - A.w / 2, A.z - A.d / 2, A.w, A.d); s.fill({ powder: 0.02 }); s.fill({ heap: 0.9 }, { x: W.gap.x, z: W.gap.z - 0.5, w: 24, d: 3 });
    const mass = () => { let m = 0; for (let k = 0; k < s.heap.length; k++) m += s.heap[k] * DENSITY.heap + s.powder[k] * DENSITY.powder + s.pack[k] * DENSITY.pack; return m * CELL * CELL; }, before = mass(), b = new Blower(s, { gap: W.gap, goal: W.goal, dump: W.dump, keep: L.snow!.clear, yard: W.yard, truck: W.truck, solid: [] }), t = b.truck, h = b.hands;
    for (let i = 0; i < 50 * 60 && !b.done; i++) { const m = b.mouth(), D = t.x < 0 ? W.dump[1] : W.dump[0]; h.steer = Math.max(-1, Math.min(1, (Math.max(-0.5, Math.min(0.5, (t.z - W.gap.z + 0.5) * 0.2)) - t.yaw) * 3)); h.lever = Math.max(0.12, 0.5 - b.fill); h.turn = Math.atan2(-(D.z - m.z), D.x - m.x) - t.yaw; h.far = Math.min(38, Math.hypot(D.x - m.x, D.z - m.z)); b.step(1 / 50); s.settle(); if (t.x > 27) h.lever = 0; }
    expect(b.cleared).toBeGreaterThan(0.8); expect(b.done).toBe(true); expect(b.tally.chokes).toBe(0); expect(b.tally.dump).toBeGreaterThan(6 * (b.tally.back + 1)); expect(Math.abs(mass() / before - 1)).toBeLessThan(0.03);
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
