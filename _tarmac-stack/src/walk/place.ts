import { patchesAt, type Aircraft, type Obstacle, type Pose } from '../engine/index.ts';
import { AIRFIELD, airfield, keepIn, CARTS, stood, CREW, CREW_Z, DUMPSTER, FENCE, FUEL, FUEL_Z, GATE, ground, PYLON, WALKS } from '../render/billings.ts';
import { MAP } from '../render/billings-data.ts';
import { CARS, PARK_LAMPS } from '../render/car-park.ts';
import { SIZE } from '../render/cars.ts';
import { EAST_SOLIDS } from '../render/east-side.ts';
import { WALL_SOLIDS } from '../render/walls.ts';
import { TANKER } from '../render/fuel-truck.ts';
import { BACK, onWalk, STEP, WALK } from '../render/stoop.ts';
import { PARKED, specOf, type Parked } from '../render/parked-planes.ts';
import { BOLLARDS, ISLAND, SIDE_BOLLARDS } from '../render/roadside.ts';
import { WEST_FENCE, WEST_GATES, WEST_SOLIDS } from '../render/west-ramp.ts';
import { CORNER, FOOTPRINTS, LAMPS } from '../render/yard.ts';
import { outline, RIDES } from './rides.ts';

/**
 * Where a person on foot can go around the workshop ramp, and where weeds grow and parts lie. No drawing here.
 * Everything is in the airport's own frame: x is west, z is north, metres from the workshop.
 */
export interface P { x: number; z: number }
/** Something solid: a convex outline, with a circle round it for a quick look. */
export interface Block { pts: P[]; x: number; z: number; r: number; /** Part of an airplane. */ plane?: boolean; /** Where the airport ends for wheels. Nothing can be seen there. */ edge?: boolean; /** Something that can be driven away: its name in `RIDES`. */ ride?: string }
/** Radius of a person, m, and the height below which a wing cannot be walked under. */
export const GIRTH = 0.32, HEAD = 1.72;
/** The rock to sit on, in the grass across Aviation Place. */
export const SEAT = { x: -34, z: -160.6 };
/** The line crew's wing, east of the main building, and where the weed sprayer is kept: behind it, between its back door and the main building. */
const SHACK = { x0: -30.35, x1: -24, z0: -41, z1: -14.7 };
/** The main building without that wing, and the lower one at its back, as `office()` in billings.ts puts them up: its outline on the map is not a box. */
const MAIN = { id: 1709, boxes: [[-24.1, 7.7, -61.4, -14.7], [-20.6, 3.9, -65.2, -61]] };
export const SPRAYER = { x: SHACK.x1 - 2.6, z: SHACK.z0 - 0.3 };
/** Where the line crew parks, nose to the fence outside the small gate: the first is the walker's own pickup. */
export const LOT = [{ x: -35.4, z: CREW_Z + 0.2, paint: '#efece2', low: '#31506e' }, ...CREW.map(([x, paint]) => ({ x, z: CREW_Z, paint, low: undefined }))].map(c => ({ ...c, yaw: -Math.PI / 2 + (c.x * 7 % 1) * 0.05 }));
/** Spacing of the joints between the concrete slabs, as drawn. */
const SLAB = 6.1;

/** Height of what someone on foot stands on: the ground, or the walk beside the building. */
export const footing = (x: number, z: number) => onWalk(x, z, stood(x, z));

export const block = (pts: P[]): Block => { const x = pts.reduce((s, p) => s + p.x, 0) / pts.length, z = pts.reduce((s, p) => s + p.z, 0) / pts.length; return { pts, x, z, r: Math.max(...pts.map(p => Math.hypot(p.x - x, p.z - z))) }; };
export const box = (x: number, z: number, l: number, w: number, yaw = 0): Block => { const c = Math.cos(yaw), s = Math.sin(yaw); return block([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: x + i * l / 2 * c + j * w / 2 * s, z: z - i * l / 2 * s + j * w / 2 * c }))); };
/** The barriers along the road, east of the fence's last corner. */ const ROAD = { a: { x: -51.5, z: -148 }, b: { x: -215, z: -178 } };
/** How far south the airport goes at `x`: the grass strip, the fence by the line crew's building, then the barriers. */
const edge = (x: number) => x > 6.6 ? -106.5 : x > -51.5 ? GATE.z : ROAD.a.z + (ROAD.a.x - x) * (ROAD.b.z - ROAD.a.z) / (ROAD.a.x - ROAD.b.x);
/** On the airport's side of the fence. */ const inside = (p: P) => p.z >= edge(p.x);

/** Things that are out only in this job, in the airport's frame: a fuel truck beside an airplane. */ export const GUESTS: Block[] = [];
/** Everything that stands in the way of someone on foot. `at` is where the towing frame starts in the airport's frame, `walls` stand in that frame, and `without` is the footprint of a building that the game has replaced by an open hangar. Whatever has more than `tall` metres above it does not count. */
export function survey(planes: readonly Aircraft[], tug: { pose: Pose; length: number; width: number } | null, at: P, standing: readonly Parked[] = PARKED.filter(p => p.line !== 'east' && p.line !== 'gates'), walls: readonly Obstacle[] = [], without = 0, tall = HEAD): Block[] {
  const out: Block[] = [...GUESTS], plane = (t: string, pose: Pose, open = false) => { for (const p of patchesAt(specOf(t), pose)) if (p.lo < tall && !(open && p.name.endsWith('propeller'))) out.push({ ...block(p.pts), plane: true }); };
  for (const b of MAP.near) { if (b[0] === without) continue; if (b[0] === MAIN.id) { for (const [x0, x1, z0, z1] of MAIN.boxes) out.push(box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0)); continue; } const xs = b.filter((_, i) => i % 2), zs = b.filter((_, i) => i && !(i % 2)), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); if (x1 > -420 && x0 < 260 && z1 > -230 && z0 < 200) out.push(box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0)); }
  for (const p of standing) if (p.x > -420 && p.x < 260) plane(p.type, p, /* A turning propeller stops nobody: see danger.ts. */ p.runs);
  for (const o of walls) out.push(box(o.x - at.x, o.z - at.z, o.w, o.d, o.yaw ?? 0));
  for (const a of planes) plane(a.spec.id, { x: a.pose.x - at.x, z: a.pose.z - at.z, yaw: a.pose.yaw });
  if (tug) out.push(box(tug.pose.x - at.x, tug.pose.z - at.z, tug.length, tug.width, tug.pose.yaw));
  // Fuel trucks, light poles and fences, as `ramp()` in billings.ts puts them up.
  for (const x of FUEL) out.push(box(x, FUEL_Z, TANKER.l, TANKER.w, Math.PI / 2)); for (const x of CARTS) out.push(box(x, -12.7, 1.4, 3.3)); out.push(box(PYLON.x + 0.3, -15.5, 2.2, 1.2)); for (const c of CARS) out.push(box(c.x, c.z, ...SIZE[c.kind], c.yaw)); for (const [x, z] of PARK_LAMPS) out.push(box(x, z, 0.6, 0.6)); for (const e of [-1, 1]) out.push(box(PYLON.x + e * (PYLON.w / 2 + 0.2), PYLON.z, 0.4, 0.4)); for (const f of [...FOOTPRINTS, ...WEST_SOLIDS, ...EAST_SOLIDS, ...WALL_SOLIDS]) out.push(box(f.x, f.z, f.l, f.w, f.yaw));
  for (const [x, z] of [...LAMPS, CORNER.hydrant, ...CORNER.posts]) out.push(box(x, z, 0.8, 0.8)); out.push(box(CORNER.cabinet[0], CORNER.cabinet[1], 1, 2));
  /* The gates for trucks. */ out.push(box(ISLAND.x, ISLAND.z, ISLAND.w, ISLAND.l)); for (const [x, z] of [...BOLLARDS, ...SIDE_BOLLARDS]) out.push(box(x, z, 0.2, 0.2));
  // The fence, the gate's posts, the annex and sign of the line crew's building, and the barriers by the road.
  const wall = (a: P, b: P, w: number) => { const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 30); for (let i = 0; i < n; i++) out.push(box(a.x + (b.x - a.x) * (i + 0.5) / n, a.z + (b.z - a.z) * (i + 0.5) / n, l / n + 0.1, w, Math.atan2(a.z - b.z, b.x - a.x))); };
  for (const [a, b] of FENCE) wall({ x: a[0], z: a[1] }, { x: b[0], z: b[1] }, 0.12); for (const l of WEST_FENCE) for (let i = 1; i < l.length; i++) if (l[i - 1][0] < 260) wall({ x: l[i - 1][0], z: l[i - 1][1] }, { x: l[i][0], z: l[i][1] }, 0.12); for (const g of WEST_GATES) out.push(box(g.x, g.z, g.w + 0.6, 0.3)); wall(ROAD.a, ROAD.b, 1.6); for (const e of [-0.65, 0.65]) out.push(box(GATE.x + e, GATE.z, 0.14, 0.14)); out.push(box(-19.5, -122.45, 2.2, 12.5), box(-24.4, -134.8, 0.4, 0.4));
  for (const c of LOT) out.push(box(c.x, c.z, 5.7, 2, c.yaw)); out.push(box(SEAT.x, SEAT.z - 0.35, 2.3, 0.9, 0.12));
  out.push(box((SHACK.x0 + SHACK.x1) / 2, (SHACK.z0 + SHACK.z1) / 2, SHACK.x1 - SHACK.x0, SHACK.z1 - SHACK.z0));
  /* The high edge of the walk at the side door: nobody steps off it but at its two ends. */ out.push(box(WALK.x0 - 0.25, (WALK.foot + 0.3 + WALK.face) / 2, 0.06, WALK.face - WALK.foot - 0.3));
  /* The golf cart, the spare tugs: wherever they stand now. */ for (const r of RIDES.values()) out.push({ ...outline(r.kind, r.at), ride: r.id });
  /* At the back. */ out.push(box(DUMPSTER.x, DUMPSTER.z, DUMPSTER.l, DUMPSTER.w));
  /* The porch of the main building. */ out.push(box(-9.78, -13.8, 3.6, 1.8)); return out;
}
/** Ground that no snow reaches: under a roof, and the walk that the crew keeps clear. `x` and `z` in the airport's frame. */
export const roofed = (() => {
  let all: { x0: number; x1: number; z0: number; z1: number; ring: number[] | null }[] | null = null; const rect = (x0: number, x1: number, z0: number, z1: number) => ({ x0, x1, z0, z1, ring: null });
  return (x: number, z: number) => {
    all ??= [...MAIN.boxes.map(([a, b, c, d]) => rect(a, b, c, d)), rect(SHACK.x0, SHACK.x1, SHACK.z0, SHACK.z1), rect(WALK.x0, WALK.wall, WALK.foot, WALK.face), rect(STEP.x0, STEP.x1, WALK.face, STEP.z), ...MAP.near.filter(b => b[0] !== MAIN.id).map(b => { const ring = b.slice(1), xs = ring.filter((_, i) => !(i % 2)), zs = ring.filter((_, i) => i % 2); return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), ring }; })];
    for (const b of all) { if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue; const r = b.ring; if (!r) return true; let in_ = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) in_ = !in_; if (in_) return true; }
    return false;
  };
})();
/** What stops wheels and not feet: the steps at the doors, the walk, and the edges of the airport, where `settle` keeps people in. */
export function curbs(): Block[] {
  return [box((STEP.x0 + STEP.x1) / 2, (WALK.face + STEP.z) / 2, STEP.x1 - STEP.x0, STEP.z - WALK.face), box((BACK.x0 + BACK.x1) / 2, BACK.z - BACK.run * 1.5, BACK.x1 - BACK.x0, BACK.run * 3), box((WALK.x0 + WALK.wall) / 2, (WALK.face + WALK.foot) / 2, WALK.wall - WALK.x0, WALK.face - WALK.foot),
    ...[...limits(), box(130, edge(75) - 5, 247, 10), block([ROAD.a, { x: -400, z: edge(-400) }, { x: -400, z: edge(-400) - 20 }, { x: ROAD.a.x, z: ROAD.a.z - 20 }])].map(b => ({ ...b, edge: true }))];
}
/** The edges of the ramp and of the airfield, `keepIn` in blocks ten metres thick. */
function limits(): Block[] {
  const { east, west, gates, clear } = AIRFIELD, S = -320, N = WALKS.north, strip = (a: number, b: number, z: (x: number) => number, d: number) => block([{ x: a, z: z(a) }, { x: b, z: z(b) }, { x: b, z: z(b) + d }, { x: a, z: z(a) + d }]), rect = (x0: number, x1: number, z0: number, z1: number) => box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0), low = (x: number) => airfield(Math.min(x, WALKS.east - 1e-6)).low, high = (x: number) => airfield(x).high;
  return [strip(east, west, high, 10), rect(east - 10, east, low(east) - 10, high(east) + 10), rect(west, west + 10, clear - 10, high(west) + 10), rect(gates, west, clear - 10, clear), rect(gates, gates + 10, N - 10, clear), rect(WALKS.west, gates, N - 10, N), rect(WALKS.west, WALKS.west + 10, S, N), rect(WALKS.east - 10, WALKS.east, S, low(WALKS.east)), strip(east, WALKS.east, low, -10)];
}
/** True when something solid touches a circle of radius `r`. */ export const hits = (p: P, blocks: Block[], r: number) => blocks.some(b => push(b, p, r));
/** Nearest way out of a block for a circle of radius `r`, or null when they do not touch. */
function push(b: Block, p: P, r: number): P | null {
  if (Math.hypot(p.x - b.x, p.z - b.z) > b.r + r) return null; const n = b.pts.length; let area = 0; for (let i = 0; i < n; i++) { const a = b.pts[i], c = b.pts[(i + 1) % n]; area += a.x * c.z - c.x * a.z; } const w = Math.sign(area);
  let best = Infinity, at = p, within = true, nx = 0, nz = 0;
  for (let i = 0; i < n; i++) { const a = b.pts[i], c = b.pts[(i + 1) % n], dx = c.x - a.x, dz = c.z - a.z, l2 = dx * dx + dz * dz; if (l2 < 1e-8) continue; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)), q = { x: a.x + dx * t, z: a.z + dz * t }, d = Math.hypot(p.x - q.x, p.z - q.z), l = Math.sqrt(l2); if (((p.x - a.x) * dz - (p.z - a.z) * dx) * w > 0) within = false; if (d < best) { best = d; at = q; nx = dz / l * w; nz = -dx / l * w; } }
  if (within) return { x: at.x + nx * r, z: at.z + nz * r }; if (best >= r) return null; const k = best < 1e-6 ? 0 : r / best; return k ? { x: at.x + (p.x - at.x) * k, z: at.z + (p.z - at.z) * k } : { x: at.x + nx * r, z: at.z + nz * r };
}
/** Slide a person out of everything solid and back inside the airport. */
export function settle(p: P, blocks: Block[], r = GIRTH): P {
  let q = { ...p }; for (let k = 0; k < 4; k++) { let moved = false; for (const b of blocks) { const o = push(b, q, r); if (o) { q = o; moved = true; } } if (!moved) break; }
  if (!inside(q)) { if (q.x > 5.5 || q.x < -51.5) { if (p.z > -112 && q.x > 5.5) q.z = edge(q.x); else q.x = Math.max(-51, Math.min(5.5, q.x)); } q.z = Math.max(-162.5, q.z); } else { q = keepIn(q.x, q.z); } return q;
}
/** A step from one place to another, taken in pieces short enough that a slow frame cannot carry anyone through a fence. */
export function stride(from: P, to: P, blocks: Block[]): P { const n = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / GIRTH)), d = { x: (to.x - from.x) / n, z: (to.z - from.z) / n }; let q = from; for (let i = 0; i < n; i++) q = settle({ x: q.x + d.x, z: q.z + d.z }, blocks); return q; }
export const free = (p: P, blocks: Block[], r = GIRTH) => { const q = settle(p, blocks, r); return Math.hypot(q.x - p.x, q.z - p.z) < 1e-6; };
/** True when nothing as tall as a building or an aircraft stands between two points. */
export function sees(a: P, b: P, blocks: Block[]) { const l = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(l / 0.5); for (let i = 1; i < n - 1; i++) { const p = { x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }; for (const k of blocks) if (k.r > 6 && push(k, p, 0.01)) return false; } return true; }

/** The same numbers every time for the same seed. */
export const dice = (seed: number) => { let s = (seed * 48271 + 11) % 2147483647 || 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
export type Kind = 'grass' | 'dandelion' | 'kochia' | 'goathead';
export interface Weed extends P { y: number; kind: Kind; size: number; yaw: number; /** Seconds of spray it takes. */ need: number; got: number; /** 0 fresh, 1 dead and brown. */ wilt: number; done: boolean; run: number }
/** Stretches where weeds come up: slab joints on the open ramp, then the foot of the workshop wall and of the fence, leading to the gate. */
export const RUNS: { a: P; b: P; n: number; kinds: Kind[]; big: number }[] = [
  { a: { x: 4, z: 2 * SLAB }, b: { x: 14.5, z: 2 * SLAB }, n: 11, kinds: ['grass', 'dandelion', 'goathead'], big: 0.8 },
  { a: { x: -3 * SLAB, z: 3 }, b: { x: -3 * SLAB, z: -7 }, n: 10, kinds: ['dandelion', 'grass', 'grass'], big: 0.9 },
  { a: { x: 10, z: -16 }, b: { x: 26, z: -16 }, n: 9, kinds: ['kochia', 'grass'], big: 0.9 },
  /* Along the foot of the walk, and past its stairs along the wall itself. */ { a: { x: WALK.x0 - 0.42, z: -18 }, b: { x: WALK.x0 - 0.42, z: WALK.end }, n: 6, kinds: ['kochia', 'grass', 'dandelion', 'kochia'], big: 1.25 },
  { a: { x: WALK.wall - 0.3, z: WALK.foot - 1.2 }, b: { x: WALK.wall - 0.3, z: -40 }, n: 11, kinds: ['kochia', 'grass', 'dandelion', 'kochia'], big: 1.25 },
  { a: { x: -7 * SLAB, z: -58 }, b: { x: -7 * SLAB, z: -70 }, n: 12, kinds: ['goathead', 'grass', 'goathead'], big: 1 },
  { a: { x: -23, z: -133.5 }, b: { x: -39, z: -133.5 }, n: 13, kinds: ['kochia', 'grass', 'kochia', 'dandelion'], big: 1.35 },
];
export function growWeeds(seed: number, at: P[] = []): Weed[] {
  const r = dice(seed), out: Weed[] = []; RUNS.forEach((q, run) => { for (let i = 0; i < q.n; i++) {
    // Bunched, not evenly spaced, and a little off the line, as roots find their own way.
    const t = Math.max(0, Math.min(1, (i + 0.5 + (r() - 0.5) * 1.3) / q.n)), x = q.a.x + (q.b.x - q.a.x) * t + (r() - 0.5) * 0.09, z = q.a.z + (q.b.z - q.a.z) * t + (r() - 0.5) * 0.09, size = (0.85 + r() * 0.85) * q.big, kind = q.kinds[Math.floor(r() * q.kinds.length)];
    if (at.some(p => Math.hypot(p.x - x, p.z - z) < 0.8)) continue; out.push({ x, z, y: ground(x, z), kind, size, yaw: r() * 7, need: 0.22 + size * 0.3, got: 0, wilt: 0, done: false, run });
  } }); return out;
}
/** Places where parts end up: under noses and tails, by the trucks, along walls and fences. */
const SPOTS: P[] = [[9, 30], [-14, 26], [22, 14], [-24, 10], [18, -2], [33.2, -9.5], [45.7, -10], [52.6, -10], [-10, -13.6], [-31, -13], [-61, -18.6], [-52, -30], [-31.5, -50], [-36, -66], [-55, -52], [-70, -64], [-92, -47], [-96, -84], [-50, -88], [-38, -100], [-24, -112], [-58, -108], [-46, -124], [-30, -131.5], [-49.5, -131], [-60, -146], [-23, -145.5], [-21.8, -118], [66, 12], [88, 28]].map(([x, z]) => ({ x, z }));
/** `n` places from near the tug to the gate, with `near` (under the parked aircraft) mixed in. */
export function scatter(n: number, seed: number, blocks: Block[], near: P[]): P[] {
  const r = dice(seed + 5), pick = (a: P[], k: number) => { const o: P[] = [], b = a.filter(p => free(p, blocks, 0.12)); while (o.length < k && b.length) o.push(b.splice(Math.floor(r() * b.length), 1)[0]); return o.map(p => ({ x: p.x + (r() - 0.5) * 1.2, z: p.z + (r() - 0.5) * 1.2 })).map(p => settle(p, blocks, 0.12)); };
  const a = Math.min(3, near.length), first = pick(near, a), ramp = pick(SPOTS.filter(p => p.z > -30), Math.ceil((n - a) * 0.5)), rest = pick(SPOTS.filter(p => p.z <= -30), n - first.length - ramp.length); return [...first, ...ramp, ...rest].slice(0, n);
}
/** The solid things near a point, looked up by square, for a search that asks about thousands of points. */
export function near(blocks: Block[]): (p: P) => Block[] {
  const S = 8, m = new Map<number, Block[]>(), sq = (v: number) => Math.floor(v / S) + 512, none: Block[] = [];
  for (const b of blocks) { const r = b.r + GIRTH; for (let i = sq(b.x - r); i <= sq(b.x + r); i++) for (let j = sq(b.z - r); j <= sq(b.z + r); j++) { const k = i * 1024 + j, l = m.get(k); if (l) l.push(b); else m.set(k, [b]); } }
  return p => m.get(sq(p.x) * 1024 + sq(p.z)) ?? none;
}
const CAP = 60000;
/** A way on foot between two places as a list of corners, or null. A* on a half-metre grid. */
export function path(from: P, to: P, reach: number, blocks: Block[]): P[] | null {
  const at = near(blocks), S = 0.5, W = 4096, key = (i: number, j: number) => (i + 2048) * W + j + 2048, i0 = Math.round(from.x / S), j0 = Math.round(from.z / S), open: [number, number, number][] = [], g = new Map<number, number>(), back = new Map<number, number>(), h = (i: number, j: number) => Math.hypot(i * S - to.x, j * S - to.z);
  const put = (q: [number, number, number]) => { let a = open.push(q) - 1; while (a) { const b = (a - 1) >> 1; if (open[b][0] <= q[0]) break; open[a] = open[b]; a = b; } open[a] = q; }, pop = () => { const top = open[0], q = open.pop()!; if (open.length) { let a = 0; for (;;) { let b = 2 * a + 1; if (b >= open.length) break; if (b + 1 < open.length && open[b + 1][0] < open[b][0]) b++; if (open[b][0] >= q[0]) break; open[a] = open[b]; a = b; } open[a] = q; } return top; };
  g.set(key(i0, j0), 0); put([h(i0, j0), i0, j0]); const shut = new Set<number>(), ok = new Map<number, boolean>(), can = (i: number, j: number) => { const k = key(i, j); let v = ok.get(k); if (v === undefined) ok.set(k, v = free({ x: i * S, z: j * S }, at({ x: i * S, z: j * S }))); return v; };
  for (let n = 0; open.length && n < CAP; n++) { const [, i, j] = pop(), k = key(i, j); if (shut.has(k)) continue; shut.add(k);
    if (h(i, j) <= Math.max(reach, 0.45)) { const all: P[] = []; for (let q: number | undefined = k; q !== undefined; q = back.get(q)) all.push({ x: (Math.floor(q / W) - 2048) * S, z: (q % W - 2048) * S }); all.reverse(); all[0] = { ...from };
      // Cut the corners wherever a straight line is clear.
      const out: P[] = []; for (let a = 0; a < all.length - 1;) { let b = all.length - 1; while (b > a + 1 && !clear(all[a], all[b], at)) b--; out.push(all[b]); a = b; } return out; }
    for (const [a, b, c] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.42], [1, -1, 1.42], [-1, 1, 1.42], [-1, -1, 1.42]]) { const e = i + a, f = j + b, q = key(e, f); if (shut.has(q) || !can(e, f)) continue; const d = g.get(k)! + c * S; if (d < (g.get(q) ?? Infinity)) { g.set(q, d); back.set(q, k); put([d + h(e, f) * 1.25, e, f]); } } }
  return null;
}
/** True when a person can walk straight from one point to the other. */
export function clear(a: P, b: P, near: Block[] | ((p: P) => Block[])) { const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25); for (let i = 1; i <= n; i++) { const p = { x: a.x + (b.x - a.x) * i / n, z: a.z + (b.z - a.z) * i / n }; if (!free(p, typeof near === 'function' ? near(p) : near)) return false; } return true; }
export { GATE, ground };
