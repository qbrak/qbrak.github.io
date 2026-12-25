import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { AIRCRAFT, TUGS, TowWorld, collisionParts, deg, tugFor, tugPoseFor } from '../src/engine/index.ts';
import { faceWest } from '../src/game/tie-spots.ts';
import { LEVELS, SHIFT } from '../src/game/levels.ts';
import { AIR } from '../src/render/air.ts';
import { Skin, door } from '../src/render/plane/skin.ts';
import { LOOKS } from '../src/render/plane/types/index.ts';
import { singing } from '../src/walk/noise.ts';
import { path, stride, type Block, type P } from '../src/walk/place.ts';

const run = (w: TowWorld, s: number, each?: () => void) => { for (let i = 0; i < s * 240; i++) { each?.(); w.step(); } };
async function rig(type: string) {
  const w = await TowWorld.create(), s = AIRCRAFT[type], tug = tugFor(s), pose = { x: 0, z: 0, yaw: 0 }; w.setTug(tug, tugPoseFor(s, tug, pose));
  const a = w.addAircraft('p', type, pose); return { w, a, tug: w.tug, bar: w.bars.get('p')! };
}
describe('at rest', () => {
  test.each([['open5', 0], ['open5', 0.8], ['open15', 0], ['open15', 0.8]])('%s stopped on its brakes with the wheel at %f stays where it is', async (id, wheel) => {
    const w = await TowWorld.create(); w.setTug(id, { x: 0, z: 0, yaw: 0 }); const t = w.tug; t.steer = wheel; t.throttle = 0.4; run(w, 4); t.throttle = 0; t.brake = 0.7; run(w, 6);
    const at = { ...t.body.pos }, yaw = t.body.yaw; run(w, 10); expect(Math.hypot(t.body.pos.x - at.x, t.body.pos.z - at.z)).toBeLessThan(0.001); expect(Math.abs(deg(t.body.yaw - yaw))).toBeLessThan(0.05); w.dispose();
  });
  test.each(['v35', 'at8t', 'glex'])('%s stays put on its own brakes with the bar on', async type => {
    const { w, a } = await rig(type); run(w, 0.5); expect(w.hook()).toBe(true); run(w, 6); const at = { ...a.body.pos }; run(w, 10); expect(Math.hypot(a.body.pos.x - at.x, a.body.pos.z - at.z)).toBeLessThan(0.005); w.dispose();
  });
});
test('a tug that comes back into the side of the bar is not thrown, also after it has touched the end', async () => {
  for (const first of [false, true]) {
    const { w, tug, bar } = await rig('b738'), rb = tug.body.rb, y = rb.translation().y, at = { ...tug.body.pos }, half = tug.spec.width / 2, put = (past: number, z: number) => { rb.setTranslation({ x: at.x - past, y, z }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); tug.body.load(); };
    if (first) { put(0.06, 0); w.step(); put(0.3, half + 0.4); w.step(); } put(0.4, half - 0.05); expect(bar.touching).toBe(true);
    let most = 0; for (let k = 0; k < 480; k++) { const v = { ...tug.body.vel }; w.step(); most = Math.max(most, Math.hypot(tug.body.vel.x - v.x, tug.body.vel.z - v.z)); } expect(most).toBeLessThan(0.05); w.dispose();
  }
});
test('taking the slack out in the middle of a tow does not break the pin', async () => {
  for (const type of ['v35', 'b738']) { const { w, a, tug, bar } = await rig(type); w.extraPlay = 0.04; run(w, 0.5); w.hook(); a.parkingBrake = false; run(w, 8, () => { tug.throttle = Math.max(-0.3, tug.throttle - 0.3 / 240); }); expect(bar.hooked).toBe(true); w.drainEvents(); w.extraPlay = 0; run(w, 3); expect(bar.hooked, type).toBe(true); expect(w.drainEvents().filter(e => /^pin/.test(e.type))).toEqual([]); w.dispose(); }
});
test('a heavy tug that stands in the way of the bar has to back up first, then draws the light plane in, and full lever does not break the pin', async () => {
  const w = await TowWorld.create(), s = AIRCRAFT.ttx, at = tugPoseFor(s, TUGS.open8, { x: 0, z: 0, yaw: 0 }); w.setTug('open8', { ...at, x: at.x - 0.25, z: 0.12 }); const p = w.tug.body.rb.translation(); const a = w.addAircraft('p', 'ttx', { x: 0, z: 0, yaw: 0 }), bar = w.bars.get('p')!;
  expect(w.hook(), 'the ring would stand in the bar').toBe(false); w.tug.body.rb.setTranslation({ x: p.x + 0.22, y: p.y, z: p.z }, true); w.tug.body.load();
  expect(w.hook()).toBe(true); run(w, 4); a.parkingBrake = false; w.drainEvents(); run(w, 7, () => { w.tug.throttle = Math.max(-1, w.tug.throttle - 1 / 400); }); expect(w.drainEvents().filter(e => /^pin/.test(e.type))).toEqual([]); expect(bar.hooked).toBe(true); w.dispose();
});
test('the main gear legs of a high-wing turboprop are there to be hit', () => { expect(collisionParts(AIRCRAFT.q400).map(p => p.name)).toContain('left main gear leg'); });
test.each(['f18', 'glex', 'a20n', 'b77w'])('the nose gear of a parked %s stops a tug', async type => {
  const w = await TowWorld.create(), s = AIRCRAFT[type]; w.addAircraft('p', type, { x: 0, z: 0, yaw: 0 }); w.setTug('open5', { x: s.wheelbase, z: 7, yaw: Math.PI / 2 }); let hit = false; w.tug.gear = 2; w.tug.throttle = 1; run(w, 14, () => { for (const e of w.drainEvents()) hit ||= e.type === 'contact'; }); expect(hit).toBe(true); w.dispose();
});
test('a job with one aircraft wants it square to its space', () => {
  for (const l of [...LEVELS, ...SHIFT]) if (l.aircraft.length === 1 && l.plan.length) expect(Math.abs(faceWest(l.site) ? Math.sin(l.plan[0].yaw) : Math.cos(l.plan[0].yaw)), l.id).toBeLessThan(0.02);
});
test('doors on every aircraft have corners for all their triangles and a direction for all their corners', () => {
  const m = new THREE.MeshStandardMaterial(); for (const [id, look] of Object.entries(LOOKS)) for (const d of look.doors ?? []) door(Skin.of(AIRCRAFT[id]), d, m).traverse(o => { const g = (o as THREE.Mesh).geometry; if (!g) return; const n = g.attributes.position.count; expect(Math.max(...Array.from(g.index?.array ?? [0])), id).toBeLessThan(n); expect(Array.from(g.attributes.normal.array).every(Number.isFinite), id).toBe(true); });
});
describe('on foot', () => {
  const box = (x: number, z: number, w: number, d: number): Block => ({ x, z, r: Math.hypot(w, d) / 2, pts: [{ x: x - w / 2, z: z - d / 2 }, { x: x + w / 2, z: z - d / 2 }, { x: x + w / 2, z: z + d / 2 }, { x: x - w / 2, z: z + d / 2 }] });
  test('a slow frame does not carry a jogger through a fence', () => { const f = box(-100, 0, 40, 0.12); for (const step of [0.1, 0.35, 0.54, 0.9]) { let p: P = { x: -100, z: 3 }; for (let i = 0; i < 40; i++) p = stride(p, { x: p.x, z: p.z - step }, [f]); expect(p.z).toBeGreaterThan(0); } });
  test('a way to somewhere closed off is given up soon', () => { const walls = [box(-100, 4, 9, 0.5), box(-100, -4, 9, 0.5), box(-104, 0, 0.5, 9), box(-96, 0, 0.5, 9)], many = Array.from({ length: 300 }, (_, i) => box(-300 + (i % 20) * 3, -90 + Math.floor(i / 20) * 3, 1, 1)); let looks = 0; const all = [...walls, ...many].map(b => { const r = b.r; return Object.defineProperty({ ...b }, 'r', { get() { looks++; return r; } }) as Block; }); expect(path({ x: -60, z: 0 }, { x: -100, z: 0 }, 0.35, all)).toBeNull(); expect(looks).toBeLessThan(1e6); });
  test('no larks in the rain or in winter, and no crickets in the snow or by day', () => {
    const day = { ...AIR, sunAlt: 30, rain: 0, snow: 0, snowLand: 0, sight: 30000, season: 'autumn' as const, temp: 14 }; expect(singing(day)).toEqual({ crickets: false, larks: true }); expect(singing({ ...day, rain: 0.3 }).larks).toBe(false); expect(singing({ ...day, season: 'winter' }).larks).toBe(false);
    const night = { ...day, sunAlt: -20 }; expect(singing(night)).toEqual({ crickets: true, larks: false }); expect(singing({ ...night, snow: 0.5 }).crickets).toBe(false); expect(singing({ ...night, temp: -5 }).crickets).toBe(false);
  });
});
describe('the bar is solid along its whole length', () => {
  const put = (w: TowWorld, x: number, z: number, yaw: number) => { const b = w.tug.body, rb = b.rb; rb.setTranslation({ x, y: rb.translation().y, z }, true); rb.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true); rb.setLinvel({ x: 0, y: 0, z: 0 }, true); rb.setAngvel({ x: 0, y: 0, z: 0 }, true); b.load(); };
  test.each(['v35', 'b350', 'b738'])('the ring runs into the side of the %s bar, pushes it aside and never comes out behind it', async type => {
    const { w, a, tug, bar } = await rig(type), L = bar.spec.length, m = { x: bar.head.x + Math.cos(bar.yaw) * L * 0.6, z: bar.head.z - Math.sin(bar.yaw) * L * 0.6 }, reach = tug.spec.length / 2 + 0.12; put(w, m.x, m.z + reach + 0.7, Math.PI / 2); w.drainEvents();
    let bump = 0, deep = 0; tug.speedLimit = 0.4; run(w, 6, () => { tug.throttle = 0.5; const q = tug.hitch(1), u = { x: Math.cos(bar.yaw), z: -Math.sin(bar.yaw) }, off = (q.x - bar.head.x) * -u.z + (q.z - bar.head.z) * u.x; if (tug.hitch(1).z < m.z + 0.3) deep = Math.min(deep, off); const e = w.drainEvents().find(q => q.type === 'bar-bump'); if (e && !bump) bump = (e as { value: number }).value; });
    expect(bump).toBeGreaterThan(0.05); expect(Math.abs(deg(a.steer))).toBeGreaterThan(3); expect(deep, 'the ring stays on its side').toBeGreaterThan(-0.02); w.dispose();
  });
  test('driving by next to the bar touches nothing', async () => {
    const { w, a, tug, bar } = await rig('v35'); put(w, bar.eye.x + 3, bar.eye.z + tug.spec.width / 2 + 0.15, Math.PI); w.drainEvents(); run(w, 4, () => { tug.throttle = 0.3; }); expect(w.drainEvents().filter(e => e.type === 'bar-bump')).toEqual([]); expect(Math.abs(deg(a.steer))).toBeLessThan(0.1); w.dispose();
  });
});
