import { outline, RIDES, rim } from '../src/walk/rides.ts';
import { describe, expect, test } from 'vitest';
import { AIRCRAFT, SAFE, TUGS, TowWorld, patchesAt, patchesHit, tugPoseFor } from '../src/engine/index.ts';
import { HangarDoor } from '../src/game/hangar-door.ts';
import type { Sound } from '../src/game/sound.ts';
import { LEVELS, SHIFT, STACKS, type Level } from '../src/game/levels.ts';

const HANGARS = [...SHIFT, ...LEVELS, ...STACKS].filter(l => l.obstacles?.some(o => /^hangar/.test(o.name)));
async function set(L: Level, at?: (i: number) => { x: number; z: number; yaw: number }, open = 0) {
  const w = await TowWorld.create(), first = L.aircraft[L.order?.[0] ?? 0]; w.setTug(TUGS[L.tug], tugPoseFor(AIRCRAFT[first.type], TUGS[L.tug], first.pose)); L.aircraft.forEach((q, i) => w.addAircraft(q.id, q.type, at?.(i) ?? q.pose)); L.obstacles!.forEach(o => w.addObstacle(o)); const d = w.addDoor(L.door!, { open, run: 0 }); w.step(); return { w, d };
}
const run = (d: { tick(dt: number): void; run: number }, s: number) => { let t = 0; for (; t < s && d.run; t += 1 / 30) d.tick(1 / 30); return t; };

const handle = () => new HangarDoor({ bus: null } as unknown as Sound, { classList: { toggle() {} }, style: { setProperty() {} } } as unknown as HTMLButtonElement, () => {});

describe('hangar doors', () => {
  test('every hangar has one: panels that slide on the small ones, a leaf that lifts on the big ones', () => { expect(HANGARS.length).toBe(9); for (const L of HANGARS) expect(L.door!.kind, L.id).toBe(L.door!.w <= 27 ? 'slide' : 'lift'); });
  test.each(HANGARS)('$id: opens slowly from the start of the job with nothing in its way, and shuts on a full hangar without touching anyone', async L => {
    const a = await set(L); a.d.move(1); const t = run(a.d, 60); expect(a.d.open).toBe(1); expect(t).toBeGreaterThan(10); expect(t).toBeLessThan(30); a.w.dispose();
    // The tug stays where the job began, well outside.
    const b = await set(L, i => L.plan[i], 1); expect(b.d.move(-1)).toBeNull(); run(b.d, 60); expect(b.d.open).toBe(0); b.w.step(); for (const q of b.w.aircraft) expect(b.w.clearance(q, 3, [])?.distance ?? 3).toBeGreaterThan(0.2); expect(b.w.drainEvents().filter(e => e.type === 'contact' && [e.a, e.b].includes('hangar door'))).toEqual([]); b.w.dispose();
  });
  test.each(['shift-c208', 'stack-charter'])('%s: a door half open is solid', async id => {
    const L = HANGARS.find(l => l.id === id)!, i = L.aircraft.findIndex(q => q.type === 'c208'), s = AIRCRAFT.c208, { w, d } = await set(L, undefined, 0.35), a = w.aircraft[i], x = L.door!.x; expect(d.gap).toBeLessThan(id === 'shift-c208' ? s.span : s.height);
    // Straight into the doorway, tail first.
    let hit = 99; for (let z = L.door!.z + 25; z > L.door!.z - 8; z -= 0.25) if (patchesHit(patchesAt(s, { x, z, yaw: -Math.PI / 2 }), d.patches(), 0)) { hit = z; break; } expect(hit).toBeLessThan(99);
    a.body.rb.setTranslation({ ...a.body.rb.translation(), x, z: hit - 0.5 }, true); w.physics.propagateModifiedBodyPositionsToColliders(); a.body.load(); expect(w.clearance(a, 5, [])!.distance).toBeLessThan(0.05); w.dispose();
  });
  test.each(['shift-c208', 'stack-charter'])('%s: never shuts on an aircraft in the doorway, and turns back when one comes', async id => {
    const L = HANGARS.find(l => l.id === id)!, i = L.aircraft.findIndex(q => q.type === 'c208'), { w, d } = await set(L, undefined, 1), a = w.aircraft[i], put = (z: number) => { a.body.rb.setTranslation({ ...a.body.rb.translation(), x: L.door!.x, z }, true); w.physics.propagateModifiedBodyPositionsToColliders(); a.body.load(); };
    put(L.door!.z + 3); expect(d.move(-1)).toBe(a.id); expect(d.run).toBe(0); put(L.door!.z + 45); expect(d.move(-1)).toBeNull(); for (let k = 0; k < 60; k++) d.tick(1 / 30); expect(d.open).toBeLessThan(1); put(L.door!.z + 5); let near = 9; for (let k = 0; k < 1500; k++) { d.tick(1 / 30); near = Math.min(near, w.clearance(a, 5, [])?.distance ?? 9); } expect(d.open).toBe(1); expect(near).toBeGreaterThan(0); w.dispose();
  });
  test('waits for a cart left in the doorway, wherever along its side the door meets it', async () => { for (const l of ['shift-c208']) for (const off of [0, 0.7, -1.1]) { const { w, d } = await set(HANGARS.find(q => q.id === l)!, undefined, 1); d.others = [{ id: 'wagon', at: rim(outline(RIDES.get('wagon')!.kind, { x: d.spec.x, z: d.spec.z + off, yaw: Math.PI / 2 })) }]; d.move(-1); run(d, 60); expect(d.open).toBeGreaterThan(0.05); d.others = []; d.move(-1); run(d, 60); expect(d.open).toBe(0); w.dispose(); } });
  test('waits for someone on foot', async () => { const { w, d } = await set(HANGARS.find(l => l.id === 'shift-c208')!, undefined, 1); d.walker = { x: d.spec.x, z: d.spec.z + 0.2 }; expect(d.move(-1)).toBe('walker'); d.walker = null; expect(d.move(-1)).toBeNull(); run(d, 60); expect(d.open).toBe(0); w.dispose(); });
  test('an aircraft in the swing of the leaf holds it up until it is pulled clear', async () => {
    const L = HANGARS.find(l => l.id === 'stack-charter')!, i = L.aircraft.findIndex(q => q.type === 'c208'), { w, d } = await set(L), a = w.aircraft[i], put = (z: number) => { a.body.rb.setTranslation({ ...a.body.rb.translation(), x: L.door!.x, z }, true); w.physics.propagateModifiedBodyPositionsToColliders(); a.body.load(); };
    put(L.door!.z + 12); expect(patchesHit(patchesAt(AIRCRAFT.c208, a.pose), d.sweep())).toBe(true); d.move(1); run(d, 40); expect(d.blocked).toBe(a.id); expect(d.open).toBeLessThan(1); expect(w.clearance(a, 5, [])!.distance).toBeGreaterThan(SAFE * 0.5); put(L.door!.z + 40); run(d, 40); expect(d.open).toBe(1); w.dispose();
  });
  test('is saved half open and still moving, and an older saved place finds it open', async () => {
    const L = HANGARS[0], { w, d } = await set(L); d.move(1); for (let k = 0; k < 90; k++) d.tick(1 / 30); const s = w.save(), b = await TowWorld.restore(structuredClone(s), L.obstacles, L.door); expect(b.door!.open).toBeCloseTo(d.open, 6); expect(b.door!.run).toBe(1); delete s.door; const c = await TowWorld.restore(s, L.obstacles, L.door); expect(c.door!.open).toBe(1); for (const q of [w, b, c]) q.dispose();
  });
  test('a tow bar that reaches out of the doorway is taken off when the door shuts, and is back when it opens', async () => {
    const L = HANGARS.find(l => l.id === 'stack-charter')!, { w, d } = await set(L, i => L.plan[i], 1), h = handle(); h.begin(w); h.show(true); const out = [...w.bars.values()].filter(b => b.eye.z > L.door!.z + 0.5); expect(out.length).toBeGreaterThan(0); expect(out.every(b => !b.stowed)).toBe(true);
    expect(d.move(-1)).toBeNull(); while (d.run) h.tick(1 / 30, L.door!); expect(d.open).toBe(0); expect(out.every(b => b.stowed)).toBe(true);
    // One that lies well inside is left alone.
    expect([...w.bars.values()].some(b => !b.stowed)).toBe(true); d.move(1); while (d.run) h.tick(1 / 30, L.door!); expect([...w.bars.values()].every(b => !b.stowed)).toBe(true); w.dispose();
  });
  test('the rolling sound ends with the job, also when the next job has no door', async () => {
    const { w, d } = await set(HANGARS[0], undefined, 0), bare = await TowWorld.create(), h = handle(), heard: number[] = []; (h as unknown as { noise: { update(kind: string, pace: number): void } }).noise.update = (_, pace) => { heard.push(pace); };
    h.begin(w); d.move(1); for (let i = 0; i < 60; i++) h.tick(1 / 30, d.spec); expect(heard.at(-1)).toBeGreaterThan(0.5); h.begin(bare); expect(heard.at(-1)).toBe(0); w.dispose(); bare.dispose();
  });
});
