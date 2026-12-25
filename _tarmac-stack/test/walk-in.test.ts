import { expect, test } from 'vitest';
import { AIRCRAFT, type Pose } from '../src/engine/index.ts';
import { outlines, WalkIn, walksIn } from '../src/game/walk-in.ts';

const tip = (t: string) => { const q = AIRCRAFT[t]; return q.wing.rootLeX - q.span / 2 * Math.tan(q.wing.sweep * Math.PI / 180); };
const spec = AIRCRAFT.glex, me = { x: 14, z: -1.5 };
/** Rolls a Global Express straight in at 1.6 m/s, `off` metres beside the line, and brakes 1.3 s after a stop is shown. */
function come(off: number, gap = 1.25, type = 'f900') {
  const z = spec.span / 2 + AIRCRAFT[type].span / 2 + gap, w = new WalkIn(spec, { stand: { x: 0, z: 0, yaw: 0 } }, outlines([-1, 1].map(k => ({ id: `n${k}`, spec: AIRCRAFT[type], pose: { x: tip('glex') - spec.wheelbase - tip(type) - 3, z: k * z, yaw: 0 } })))), dt = 1 / 30;
  let x = -90, v = 0, told = 0, apart = 0; const seen = new Set<string>(); for (let t = 0; t < 90 && x < 0; t += dt) { told = w.stopped ? told + dt : 0; v = told > 1.3 ? Math.max(0, v - 0.6 * dt) : Math.min(1.6, v + 0.4 * dt); x += v * dt; const pose: Pose = { x: x - spec.wheelbase, z: off, yaw: 0 }; w.update({ spec, pose, speed: v, steer: 0 }, me, dt); w.walkers.forEach(q => seen.add(q.signal)); if (x > -25 && v > 1) apart = Math.max(apart, ...w.walkers.map(q => Math.abs(q.x - (pose.x + 1)))); if (v === 0 && told > 3) break; }
  return { w, x, v, seen, apart };
}
test('only big aircraft are walked in', () => { expect(['glex', 'q400', 'atr72', 'b738', 'a20n', 'b77w'].every(t => walksIn(AIRCRAFT[t]))).toBe(true); expect(['v35', 'c90', 'b350', 'c56e', 'c750', 'f900', 'f18'].some(t => walksIn(AIRCRAFT[t]))).toBe(false); });
test('on the line it stays clear all the way, and they keep up with the wingtips', () => { const r = come(0); expect([...r.seen]).toEqual(['clear']); expect(r.x).toBeGreaterThan(-0.1); expect(r.apart).toBeLessThan(9); expect(r.w.walkers.map(q => Math.sign(q.z))).toEqual([-1, 1]); });
test.each([[1.6, 1], [-1.6, -1]] as const)('%s m beside the line the walker on that side calls stop, and it stops short of the wing', (off, side) => { const r = come(off); expect(r.w.calls[0]?.side).toBe(side); expect(r.w.calls[0].why).toBe('wing'); expect(r.v).toBe(0); expect(r.w.calls[0].took).toBeLessThan(6); expect(r.w.walkers[side < 0 ? 0 : 1].room).toBeGreaterThan(0); });
test('a tight fit gets a slow, not a stop', () => { const r = come(0, 0.6); expect(r.seen.has('slow')).toBe(true); expect(r.seen.has('stop')).toBe(false); });
