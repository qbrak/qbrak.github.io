import { expect, test } from 'vitest';
import { AIRCRAFT, TowWorld, tugFor, tugPoseFor } from '../src/engine/index.ts';
import { LEVELS, SHIFT } from '../src/game/levels.ts';
import { WALKS } from '../src/render/billings.ts';
import { GATE, LOT, SEAT, SPRAYER, free, path, growWeeds, scatter, settle, survey, type Block, type P } from '../src/walk/place.ts';

/** Every place on the ramp a person can walk to from `from`, on a half-metre grid. The airfield beyond it is left out: nothing looked for is there, and it is four times as large. */
function reach(from: P, blocks: Block[]) {
  const S = 0.5, key = (i: number, j: number) => i * 4096 + j, seen = new Set<number>(), s0 = settle(from, blocks), todo: [number, number][] = []; const i0 = Math.round(s0.x / S), j0 = Math.round(s0.z / S);
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (free({ x: (i0 + a) * S, z: (j0 + b) * S }, blocks)) { todo.push([i0 + a, j0 + b]); seen.add(key(i0 + a, j0 + b)); }
  while (todo.length) { const [i, j] = todo.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if ((j + b) * S <= WALKS.north && !seen.has(k) && free({ x: (i + a) * S, z: (j + b) * S }, blocks)) { seen.add(k); todo.push([i + a, j + b]); } } }
  return (p: P, r: number) => { const i = Math.round(p.x / S), j = Math.round(p.z / S), n = Math.ceil(r / S); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) if (Math.hypot(a, b) * S <= r && seen.has(key(i + a, j + b))) return true; return false; };
}
for (const id of ['slot', 'laststand', 'shift-glex']) test(`on foot in ${id}: the gate, the rock, every weed and every part can be reached`, async () => {
  const L = [...LEVELS, ...SHIFT].find(l => l.id === id)!, w = await TowWorld.create(), a = L.aircraft[0], s = AIRCRAFT[a.type], tug = tugFor(s), p = tugPoseFor(s, tug, a.pose);
  w.setTug(tug, p); for (const q of [...L.aircraft, ...L.parked ?? []]) w.addAircraft(q.id, q.type, q.pose); w.step();
  const at = { x: 0, z: Math.min(0, L.zone.z - L.zone.d / 2 + 5) }, blocks = survey(w.aircraft, { pose: p, length: tug.length, width: tug.width }, at), start = settle({ x: p.x - at.x, z: p.z - at.z + 2 }, blocks), can = reach(start, blocks);
  expect(can(GATE, 1), 'gate').toBe(true); expect(can({ x: SEAT.x, z: SEAT.z + 1 }, 1), 'rock').toBe(true); expect(can({ x: LOT[0].x + 5, z: LOT[0].z - 8.6 }, 0.7), 'pickup').toBe(true); expect(path(start, SEAT, 1.7, blocks), 'way to the rock').not.toBeNull();
  expect(free(SPRAYER, blocks, 0.12) && can(SPRAYER, 1.2), 'the sprayer behind the shack').toBe(true); expect(can({ x: -28.8, z: -42.8 }, 0.5), 'the steps out the back').toBe(true); for (const q of [{ x: -29.6, z: -30 }, { x: -25, z: -39 }, { x: 0, z: -40 }, { x: -10, z: -63 }]) expect(free(q, blocks), 'inside the building').toBe(false);
  for (const q of growWeeds(3)) if (q.run === 3) expect(free(q, blocks, 0), 'weed outside the shack').toBe(true);
  for (const q of growWeeds(3)) if (free(q, blocks, 0)) expect(can(q, 1.8), `weed ${q.x.toFixed(1)} ${q.z.toFixed(1)}`).toBe(true);
  for (let seed = 1; seed < 8; seed++) { const near = w.aircraft.map(q => ({ x: q.pose.x - at.x, z: q.pose.z - at.z })), parts = scatter(12, seed, blocks, near); expect(parts.length).toBe(12); for (const q of parts) expect(can(q, 1.8), `part ${q.x.toFixed(1)} ${q.z.toFixed(1)}`).toBe(true); }
  w.dispose();
}, 180000);
