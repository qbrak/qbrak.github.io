import { expect, test } from 'vitest';
import { DOORS, FOLD, porchDoor, roundPier, type DoorId } from '../src/lobby/doors.ts';
import { INNER, OUTER, Swing } from '../src/lobby/leaves.ts';
import { LIGHT, POINTS } from '../src/lobby/light.ts';
import { unpack } from '../src/lobby/pack.ts';
import { BAR, BLOCKS, BOOKS, CHAIRS, DESK, HOLE, KITCHEN, LINE, LOCKERS, SPOTS, STAND, keepIn, room } from '../src/lobby/room.ts';
import { Build } from '../src/lobby/build.ts';
import { BOOK, TITLES } from '../src/lobby/books.ts';
import { TOYS, toy } from '../src/lobby/toys.ts';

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
test('the back door inside meets the one outside', () => {
  const leaf = OUTER['back-door'], d = DOORS['back-door'], z = leaf.z + FOLD; expect(z).toBeLessThan(LOCKERS.z0 - 0.25); expect(z).toBeGreaterThan(LOCKERS.z0 - 0.5);
  // Where you come in is a place to stand in the small room, and the way out starts there.
  room(); const at = { x: d.in.x, z: d.in.z + FOLD }, p = keepIn(at.x, at.z); expect(p.x).toBeCloseTo(at.x, 5); expect(p.z).toBeCloseTo(at.z, 5); expect(LOCKERS.back[0]).toBeLessThan(d.in.x); expect(LOCKERS.back[1]).toBeGreaterThan(d.in.x);
});
test('the chairs stand along the sides and leave the middle of the line room free', () => {
  room(); for (const c of CHAIRS) { expect(BLOCKS.filter(b => 'r' in b && b.x === c.x && b.z === c.z).length).toBe(1); for (const o of CHAIRS) if (o !== c) expect(Math.hypot(o.x - c.x, o.z - c.z)).toBeGreaterThan(1.2); }
  for (let x = -28.9; x < -27.2; x += 0.1) for (let z = -18; z < -15.8; z += 0.1) { const p = keepIn(x, z); expect(Math.hypot(p.x - x, p.z - z), `${x}, ${z}`).toBeLessThan(1e-6); }
  // The marked hole is opposite the door to the ramp.
  expect(Math.abs(HOLE.x - DOORS['line-door'].through.x)).toBeLessThan(0.3);
});
test('nothing stands in the way: every place to do something can be walked to', () => {
  room(); const S = 0.1, seen = new Set<string>(), key = (i: number, j: number) => `${i},${j}`, free = (i: number, j: number) => { const x = i * S, z = j * S, p = keepIn(x, z); return Math.hypot(p.x - x, p.z - z) < 1e-6; }, start: [number, number] = [-96, -190], next = [start]; expect(free(...start)).toBe(true); seen.add(key(...start));
  while (next.length) { const [i, j] = next.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if (seen.has(k) || !free(i + a, j + b)) continue; seen.add(k); next.push([i + a, j + b]); } }
  const at = [...seen].map(k => k.split(',').map(v => Number(v) * S)); for (const s of SPOTS) expect(at.some(([x, z]) => Math.hypot(x - s.x, z - s.z) < s.reach - 0.1), s.id).toBe(true);
});
test('every point of the rooms has a direction, or it would be drawn black', () => { for (const [m, p] of room().parts) for (let i = 0; i < p.nor.length; i += 3) if (!(Math.hypot(p.nor[i], p.nor[i + 1], p.nor[i + 2]) > 0.9)) throw new Error(`${m} ${p.pos.slice(i, i + 3)}`); });
test('from the ramp the way in goes round the stone corner of the porch and to the middle of the inner door', () => {
  const porch = new Swing(INNER.find(l => l.id === 'porch')!); for (const id of ['ramp', 'ramp-west'] as const) expect(Math.abs(porch.over(DOORS[id].in).along - porch.leaf.w / 2), id).toBeLessThan(0.1);
  // Walking on against the glass goes in by the nearer door, along it or away from it does not.
  expect(porchDoor({ x: -11, z: -12.58 }, 1)).toBe('ramp'); expect(porchDoor({ x: -8.2, z: -12.58 }, 1)).toBe('ramp-west'); expect(porchDoor({ x: -9.8, z: -12.58 }, 0.3)).toBeNull(); expect(porchDoor({ x: -9.8, z: -11 }, 1)).toBeNull(); expect(porchDoor({ x: -14, z: -12.58 }, 1)).toBeNull();
  // The eye keeps clear of the corners, at x -11.8 and -7.74 and z -12.86.
  for (const [id, x, k] of [['ramp', -11.8, -1], ['ramp-west', -7.74, 1]] as const) for (const from of [-11.9, -10, -7.6]) { const p = { x: from, z: -12.4 }, r = roundPier(id, p)!, o = DOORS[id].out; for (const [a, b] of [[p, r], [r, o]]) for (let t = 0; t <= 1; t += 0.05) { const q = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, dx = (q.x - x) * k, dz = q.z + 12.86; expect(Math.hypot(Math.max(0, dx), Math.max(0, dz)), `${id} ${from}`).toBeGreaterThan(0.4); } }
  expect(roundPier('ramp', { x: -14.5, z: -13.9 })).toBeNull();
});
test('the cabinet holds toy airplanes on every shelf, each inside it', () => {
  for (let n = 0; n < TOYS; n++) for (const lift of STAND.includes(n) ? [0, 0.17] : [0.17]) { const b = new Build(); toy(b, n, 0.225, -0.7, lift, 0.1); for (const p of b.parts.values()) { expect(p.pos.every(Number.isFinite) && p.nor.every(Number.isFinite), `toy ${n}`).toBe(true); for (let i = 1; i < p.pos.length; i += 3) { expect(p.pos[i], `toy ${n}`).toBeGreaterThan(-0.004); expect(p.pos[i], `toy ${n}`).toBeLessThan(0.285); } } }
  for (const n of STAND) expect(n).toBeLessThan(TOYS);
});
test('the two books stand on the shelves under the bar, inside them, with their covers to the ramp door side', () => {
  expect(TITLES).toEqual(['Catching Fire', 'Mockingjay']); const p = room().parts.get('cover')!; let fronts = 0;
  for (let i = 0; i < p.pos.length; i += 3) { const [x, y, z] = p.pos.slice(i, i + 3); expect(x).toBeGreaterThan(BAR.x0 + 0.28); expect(x).toBeLessThan(BAR.x1 - 0.03); expect(y).toBeGreaterThan(BOOKS.y); expect(y).toBeLessThan(BAR.h - 0.1); expect(Math.min(...BOOKS.z.map(q => Math.abs(q - z)))).toBeLessThan(BOOK.w / 2 + 1e-6); if (p.nor[i] > 0.9) fronts++; }
  expect(fronts).toBeGreaterThan(7); expect(Math.abs(BOOKS.z[0] - BOOKS.z[1])).toBeGreaterThan(BOOK.w + 0.05);
});
