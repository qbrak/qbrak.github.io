import { expect, test } from 'vitest';
import { DOORS, type DoorId } from '../src/lobby/doors.ts';
import { OUTER, Swing } from '../src/lobby/leaves.ts';
import { LIGHT, POINTS } from '../src/lobby/light.ts';
import { unpack } from '../src/lobby/pack.ts';
import { DESK, KITCHEN, LINE, LOCKERS, SPOTS, keepIn, room } from '../src/lobby/room.ts';

test('the light was baked for the lobby as it is now', () => {
  const n = [...room().parts.values()].reduce((s, p) => s + p.pos.length / 3, 0); expect(n, 'the room changed: run tools/lobby/bake.ts').toBe(POINTS); expect(unpack(LIGHT).length).toBe(POINTS * 3);
});
test('every door, seat and the job board can be reached on foot from the ramp door', () => {
  const S = 0.15, seen = new Map<string, { x: number; z: number }>(), todo = [[0, 0]], o = keepIn(-9.9, -16); seen.set('0,0', o);
  while (todo.length) { const [i, j] = todo.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${i + a},${j + b}`, x = o.x + (i + a) * S, z = o.z + (j + b) * S; if (seen.has(k)) continue; const q = keepIn(x, z); if (Math.hypot(q.x - x, q.z - z) > 0.01) continue; seen.set(k, { x, z }); todo.push([i + a, j + b]); } }
  const all = [...seen.values()]; expect(all.length).toBeGreaterThan(2000); for (const s of SPOTS) expect(Math.min(...all.map(p => Math.hypot(p.x - s.x, p.z - s.z))), s.id).toBeLessThan(s.reach);
  expect(all.some(p => p.x < LINE.x1 - 0.5), 'line room at the east end').toBe(true); expect(all.some(p => p.x > KITCHEN.x0 && p.x < KITCHEN.x1 && p.z < KITCHEN.z0 + 1.6), 'kitchen').toBe(true); expect(all.some(p => p.x < LINE.x1 && p.z < LOCKERS.z1 - 0.5), 'lockers').toBe(true);
});
test('jobs are picked at the training computer in the line room', () => { const s = SPOTS.find(q => q.id === 'board')!; expect(s.x).toBeGreaterThan(LINE.x0); expect(s.x).toBeLessThan(LINE.x1); expect(s.z).toBeGreaterThan(DESK.z0); expect(s.z).toBeLessThan(DESK.z1); });
test('the picture changes to the inside before the eye is in the doorway', () => {
  // Between the leaf and the inner side of the wall there are only the solid outside walls to see: a flash of plain colour.
  for (const [id, leaf] of Object.entries(OUTER)) { const d = DOORS[id as DoorId], s = new Swing(leaf), out = s.over(d.out).off, at = s.over(d.through).off; expect(at * Math.sign(out), id).toBeGreaterThan(0.11); expect(Math.abs(at), id).toBeLessThan(0.25); }
});
