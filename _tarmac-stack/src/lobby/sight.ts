import * as THREE from 'three';
import { BACK_DOOR, EAST_WINDOW, LINE_DOOR, WINDOWS } from '../render/front.ts';
import { BAY } from '../render/bay.ts';
import { GAP, HALL, KITCHEN, LINE, LOCKERS, N, OFFICE, PARTY, S1, W } from './room.ts';

/** Rooms, as far as sight goes. `out` is the airport. */
export type Place = 'shack' | 'lockers' | 'hall' | 'office' | 'kitchen' | 'lobby' | 'out';
export const PLACES: readonly Place[] = ['shack', 'lockers', 'hall', 'office', 'kitchen', 'lobby', 'out'];
/** An opening that can be looked through, as a line on the plan with a bottom and a top. `leaf` is the door in it. Shut, it lets you see `slit` (from, to, bottom, top), or nothing. */
interface Gap { of: [Place, Place]; a: [number, number]; b: [number, number]; y: [number, number]; leaf?: string; slit?: [number, number, number, number] }
const wide = (of: Place, x0: number, z0: number, x1: number, z1: number, lo: number, hi: number): Gap => ({ of: [of, 'out'], a: [x0, z0], b: [x1, z1], y: [lo, hi] });
export const GAPS: Gap[] = [
  { of: ['shack', 'hall'], a: [-24.21, HALL.door[0] - 0.03], b: [-24.21, HALL.door[1] + 0.03], y: [0, 2.15], leaf: 'line' }, { of: ['shack', 'lockers'], a: [LOCKERS.door[0] - 0.03, PARTY], b: [LOCKERS.door[1] + 0.03, PARTY], y: [0, 2.15], leaf: 'lockers' },
  { of: ['hall', 'lobby'], a: [-20.26, GAP.z0 - 0.03], b: [-20.26, GAP.z1 + 0.03], y: [0, 2.23], leaf: 'staff', slit: [0.56, 0.78, 1.02, 1.88] }, { of: ['lobby', 'office'], a: [OFFICE.door[0] - 0.03, -17.96], b: [OFFICE.door[1] + 0.03, -17.96], y: [0, 2.13], leaf: 'office' }, { of: ['lobby', 'kitchen'], a: [KITCHEN.door[0] - 0.03, S1], b: [KITCHEN.door[1] + 0.03, S1], y: [0, 2.15] },
  wide('shack', BAY.x[0] - 0.1, N, BAY.x[3] + 0.1, N, BAY.lo - 0.1, BAY.hi + 0.1), wide('shack', LINE_DOOR[0] - 0.05, N, LINE_DOOR[1] + 0.05, N, 0, 2.25), wide('shack', LINE.x0, EAST_WINDOW.z[0] - 0.1, LINE.x0, EAST_WINDOW.z[1] + 0.1, EAST_WINDOW.lo - 0.1, EAST_WINDOW.hi + 0.1), wide('lockers', LINE.x0, LOCKERS.out[0] - 0.03, LINE.x0, LOCKERS.out[1] + 0.03, 0, 2.2), wide('lockers', BACK_DOOR[0] - 0.05, LOCKERS.z0, BACK_DOOR[1] + 0.05, LOCKERS.z0, 0, 2.2),
  // (The two steel doors let a line of daylight in all round, so they count as open.) The lobby's own windows, the porch, and all of the west wall with its door.
  ...WINDOWS.map(([x0, x1], i) => wide(i ? 'lobby' : 'office', x0 - 0.1, N, x1 + 0.1, N, 0.6, 2.85)), wide('lobby', -10.5, N, -8.25, N, 0, 2.6), wide('lobby', W, S1, W, N, 0, 5.3),
];
/** Which room somebody or something at `x`, `z` is in. */
export function placeAt(x: number, z: number): Place { return x < -24.21 ? (z < PARTY ? 'lockers' : 'shack') : z < S1 ? 'kitchen' : x < OFFICE.side && z > -17.96 ? 'office' : x < -20.26 ? 'hall' : 'lobby'; }
/** Room the points from `lo` to `hi` belong to, or null when they are in or near a doorway, where two rooms see them. */
export function partOf(lo: THREE.Vector3, hi: THREE.Vector3): Place | null {
  for (const { of: [, to], a, b, y } of GAPS) if (to !== 'out' && lo.x < Math.max(a[0], b[0]) + 0.3 && hi.x > Math.min(a[0], b[0]) - 0.3 && lo.z < Math.max(a[1], b[1]) + 0.3 && hi.z > Math.min(a[1], b[1]) - 0.3 && lo.y < y[1] + 0.2) return null;
  const p = placeAt(lo.x, lo.z); return p === placeAt(hi.x, hi.z) && p === placeAt(lo.x, hi.z) && p === placeAt(hi.x, lo.z) ? p : null;
}

const NEAR = 1, box = new THREE.Box3();
/** What can be seen from `eye`, in the frame of the rooms, by a camera with this `view`, whose own frame is `off` away. A door that is `shut` is a wall. Never leaves out anything that shows, and may name a room that does not. */
export function seenFrom(eye: THREE.Vector3, view: THREE.Frustum, off: THREE.Vector3, shut: (leaf: string) => boolean, seen: Set<Place> = new Set()): Set<Place> {
  seen.clear();
  /** On from room `p`, between the directions `l` and `r` (right and left of what is still open), or all round without them. */
  const look = (p: Place, way: readonly Place[], l?: [number, number], r?: [number, number]) => {
    seen.add(p); if (p === 'out') return;
    for (const g of GAPS) {
      const to = g.of[0] === p ? g.of[1] : g.of[1] === p ? g.of[0] : null; if (!to || way.includes(to)) continue; let { a, b } = g, [lo, hi] = g.y;
      if (g.leaf && shut(g.leaf)) { if (!g.slit) continue; const [s, e, u, v] = g.slit, x = a[0], z = a[1]; a = [x, z + s]; b = [x, z + e]; lo = u; hi = v; }
      let A: [number, number] = [a[0] - eye.x, a[1] - eye.z], B: [number, number] = [b[0] - eye.x, b[1] - eye.z]; const d = [B[0] - A[0], B[1] - A[1]], t = Math.max(0, Math.min(1, -(A[0] * d[0] + A[1] * d[1]) / (d[0] * d[0] + d[1] * d[1]))), next = [...way, to];
      // In the doorway itself, or right in front of it: everything beyond is open.
      if (Math.hypot(A[0] + d[0] * t, A[1] + d[1] * t) < NEAR) { look(to, next); continue; }
      box.min.set(Math.min(a[0], b[0]) - 0.45, lo - 0.1, Math.min(a[1], b[1]) - 0.45).add(off); box.max.set(Math.max(a[0], b[0]) + 0.45, hi + 0.1, Math.max(a[1], b[1]) + 0.45).add(off); if (!view.intersectsBox(box)) continue;
      const side = (p: number[], q: number[]) => p[0] * q[1] - p[1] * q[0]; if (side(A, B) < 0) [A, B] = [B, A];
      if (l && r) {
        const cut = (n: [number, number], k: number) => { const sa = side(n, A) * k, sb = side(n, B) * k; if (sa < 0 && sb < 0) return false; if (sa < 0 || sb < 0) { const f = sa / (sa - sb), m: [number, number] = [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f]; if (sa < 0) A = m; else B = m; } return true; };
        if (!cut(l, 1) || !cut(r, -1) || A[0] * l[0] + A[1] * l[1] < 0 && B[0] * l[0] + B[1] * l[1] < 0) continue;
      }
      look(to, next, A, B);
    }
  };
  const at = placeAt(eye.x, eye.z); look(at, [at]); /* The porch has its window and doors behind that opening. */ if (at === 'lobby' && eye.z > N) seen.add('out'); return seen;
}

/** Ways out for sound: the room, the middle of the opening, and the door in it. Windows let a little through. */
const VENTS: { of: Place; x: number; z: number; leaf?: string }[] = [
  { of: 'shack', x: (LINE_DOOR[0] + LINE_DOOR[1]) / 2, z: N, leaf: 'line-door' }, { of: 'shack', x: (BAY.x[0] + BAY.x[3]) / 2, z: N }, { of: 'shack', x: LINE.x0, z: (EAST_WINDOW.z[0] + EAST_WINDOW.z[1]) / 2 }, { of: 'lockers', x: LINE.x0, z: (LOCKERS.out[0] + LOCKERS.out[1]) / 2, leaf: 'locker-door' }, { of: 'lockers', x: (BACK_DOOR[0] + BACK_DOOR[1]) / 2, z: LOCKERS.z0, leaf: 'back-door' },
  { of: 'lobby', x: -11.4, z: -14, leaf: 'ramp' }, { of: 'lobby', x: -8.2, z: -14, leaf: 'ramp-west' }, { of: 'lobby', x: W, z: -21.08, leaf: 'main-door' }, ...WINDOWS.map(([a, c], i) => ({ of: (i ? 'lobby' : 'office') as Place, x: (a + c) / 2, z: N })),
];
/** Share of a sound that gets from room `from` to room `to`, 0 to 1. `open` says how far a door is open, 0 to 1; a shut one still lets some through. */
export function carry(from: Place, to: Place, open: (leaf: string) => number, way: readonly Place[] = [from]): number {
  if (from === to) return 1; let best = 0; for (const g of GAPS) { const next = g.of[0] === from ? g.of[1] : g.of[1] === from ? g.of[0] : null; if (!next || next === 'out' || way.includes(next)) continue; const k = g.leaf ? 0.12 + 0.7 * open(g.leaf) : 0.8; if (k > best) best = Math.max(best, k * carry(next, to, open, [...way, next])); } return best;
}
/** How much of the ramp is heard at `x`, `z` indoors, 0 to 1. */
export function airing(x: number, z: number, open: (leaf: string) => number) { const at = placeAt(x, z); let most = 0; for (const v of VENTS) { const d = Math.hypot(v.x - x, v.z - z); most = Math.max(most, (v.leaf ? 0.05 + 0.95 * open(v.leaf) : 0.13) * carry(v.of, at, open) / (1 + (d / 5) ** 2)); } return Math.min(1, most); }
