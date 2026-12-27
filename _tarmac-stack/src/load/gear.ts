import { patchesAt, toWorld, type AircraftSpec, type Pose, type TugSpec } from '../engine/index.ts';
import { Skin, type Door } from '../render/plane/skin.ts';
import { apart, boxAt, type Block, type P2 } from '../truck/nav.ts';

/** What the player drives. Frames: +x forward, +y up, +z right, origin on the ground in the middle. */
export type Kind = 'loader' | 'tug' | 'cater';
const joint = { pintle: 0.05, ringBore: 0.064, hitchHeight: 0.45 };
/**
 * Belt loader: 8.1 x 2.14 m with a belt front end of 1.10 to 4.56 m, from the Avro GSE BL30 manual. The box is the low chassis; the belt reaches past it.
 * Bag tractor and catering truck: usual sizes for the class. Pull and weights are set for a prompt answer to the lever.
 */
export const SPECS: Record<Kind, TugSpec> = {
  loader: { id: 'beltloader', name: 'Belt loader', chassis: 2300, ballast: 900, length: 6.2, width: 2.1, height: 1.0, wheelbase: 2.9, track: 1.7, wheelR: 0.33, maxForce: 36000, power: 90000, maxSpeed: 9.2, reverse: 5, brakeForce: 24000, maxSteer: 42, pedals: { press: 0.8, against: 0.3, most: 0.75, soft: 1.2, side: 3.2 }, ...joint },
  tug: { id: 'bagtug', name: 'Bag tug', chassis: 2200, ballast: 1100, length: 3.0, width: 1.55, height: 1.5, wheelbase: 1.75, track: 1.25, wheelR: 0.32, maxForce: 38000, power: 90000, maxSpeed: 10.6, reverse: 6.2, response: 1.3, brakeForce: 25000, maxSteer: 44, /* The nimble one. */ pedals: { press: 1.1, lift: 3.5, brake: 4, against: 0.35, most: 0.85, soft: 0.8, side: 4.4 }, ...joint },
  cater: { id: 'cater', name: 'Catering truck', chassis: 5200, ballast: 3800, length: 8.0, width: 2.4, height: 3.5, wheelbase: 4.5, axle: 0.8, track: 1.95, wheelR: 0.44, maxForce: 95000, power: 210000, maxSpeed: 9.6, reverse: 4.8, response: 0.9, brakeForce: 68000, maxSteer: 42, /* Tall, with the box high up. */ pedals: { press: 0.7, brake: 2, against: 0.25, most: 0.55, soft: 1.8, side: 2.4 }, ...joint },
};

export const BELT = { /** Foot of the belt. */ foot: { x: -4.05, y: 0.78 }, length: 8.12, /** The belt runs right of the driver. */ z: 0.3, width: 0.62, frame: 0.92, low: 1.1, high: 4.56, /** Belt speed, m/s: the fast end of the range in the same manual. */ speed: 0.5 };
/** Where the belt ends when its front stands at height `h`. It swings on its foot, so it draws back a little as it climbs. */
export const beltEnd = (h: number) => BELT.foot.x + Math.sqrt(BELT.length ** 2 - (h - BELT.foot.y) ** 2);
export const PLATFORM = { /** Front edge, past the cab. */ x: 4.45, back: 2.1, half: 1.15, low: 1.15, high: 4.7, /** The bridge slides out this far. */ reach: 1.4, bridge: 0.5 };

/** The door being worked, in the frame of the aircraft and on the ramp. */
export interface Gate { skin: Skin; door: Door; side: 1 | -1; /** Height of the sill. */ sill: number; x: number; /** Sill, middle, on the skin. */ at: { x: number; y: number; z: number }; pose: Pose }
export function gateOf(spec: AircraftSpec, pose: Pose, door: Door, side: 1 | -1 = door.side ?? 1): Gate {
  const skin = Skin.of(spec), sill = door.y - door.h / 2, z = side * Math.abs(skin.corner([door.d, sill]).z), p = toWorld({ x: skin.nose - door.d, z }, pose); return { skin, door, side, sill, x: skin.nose - door.d, at: { x: p.x, y: sill, z: p.z }, pose };
}
/** A ramp point in the frame of the aircraft. */
export function toLocal(p: P2, o: Pose) { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), dx = p.x - o.x, dz = p.z - o.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
/** Level distance from a point to the side of the body: negative is inside it. Far off the ends it is Infinity. */
export function skinGap(g: Gate, p: P2, y: number) {
  const q = toLocal(p, g.pose), d = g.skin.nose - q.x, r = g.skin.at(d); if (d < 0.6 || d > g.skin.nose - g.skin.rings[g.skin.rings.length - 1].x - 0.6) return Infinity;
  const v = Math.min(r.y + r.ry * 0.98, Math.max(r.y - r.ry * 0.98, y)); return Math.abs(q.z) - Math.abs(g.skin.corner([d, v]).z) + (Math.abs(v - y) > 0.12 ? 0.3 : 0);
}
/** How the front of the vehicle stands to the door. `off` is along the body, positive when the vehicle has to go to its right; `turn` is how far it is from square. */
export interface Stand { /** Beyond the tail or the nose, where it cannot touch the side. */ past: boolean; gap: number; off: number; turn: number; high: number }
export function standAt(g: Gate, kind: 'loader' | 'cater', pose: Pose, h: number, slide = 0): Stand {
  const front = kind === 'loader' ? beltEnd(h) : PLATFORM.x + slide, z = kind === 'loader' ? BELT.z : 0, half = kind === 'loader' ? BELT.frame / 2 : slide > 0 ? PLATFORM.bridge : PLATFORM.half;
  let gap = Infinity; for (const e of [-1, 0, 1]) for (const y of kind === 'loader' ? [h - 0.2, h] : [kind === 'cater' && h < g.sill - 0.5 ? g.sill - 0.06 : h - 0.1, h < g.sill - 0.5 ? g.sill : h]) gap = Math.min(gap, skinGap(g, toWorld({ x: front, z: z + e * half }, pose), y));
  const n = toWorld({ x: front, z }, pose), ahead = pose.yaw - g.pose.yaw, k = Math.cos(ahead), s = Math.sin(ahead);
  // Heading of the vehicle in the frame of the aircraft is (k, -s); square to the door it is (0, -side).
  const turn = Math.atan2(k * g.side, s * g.side), l = toLocal(n, g.pose); /* Past the tail or the nose there is no side to measure to: count to the line of the door. */ const past = gap === Infinity; if (past) gap = Math.max(1, Math.abs(l.z) - Math.abs(toLocal(g.at, g.pose).z)); return { past, gap, off: (g.x - l.x) * g.side, turn, high: h - g.sill };
}

export interface Shape { pts: P2[]; lo: number; hi: number; /** The part that is meant to come close to the door. */ tip?: boolean; name: string }
/** The outline of a vehicle on the ramp, with everything that sticks out. */
export function shapesOf(kind: Kind, pose: Pose, h = BELT.low, slide = 0): Shape[] {
  const t = SPECS[kind], body = { pts: boxAt(pose, t.length, t.width), lo: 0.1, hi: t.height, name: t.name.toLowerCase() }; if (kind === 'tug') return [body];
  // The low chassis passes under the curve of the body, so there the belt end is what counts.
  if (kind === 'loader') { const a = BELT.foot.x, b = beltEnd(h), m = toWorld({ x: (a + b) / 2, z: BELT.z }, pose); return [{ ...body, tip: true }, { pts: boxAt({ ...m, yaw: pose.yaw }, b - a, BELT.frame), lo: 0.5, hi: h, tip: true, name: 'belt' }]; }
  const up = h > 2.4, m = toWorld({ x: (PLATFORM.back + PLATFORM.x + slide) / 2, z: 0 }, pose), box = toWorld({ x: -0.95, z: 0 }, pose);
  return [{ ...body, hi: up ? 2.3 : t.height }, ...(up ? [{ pts: boxAt({ ...box, yaw: pose.yaw }, 6.1, t.width), lo: h, hi: h + 2.4, tip: true, name: 'box' }, { pts: boxAt({ ...m, yaw: pose.yaw }, PLATFORM.x + slide - PLATFORM.back, PLATFORM.half * 2), lo: h - 0.15, hi: h + 1.1, tip: true, name: 'platform' }] : [])];
}
export type Solid = Block & { part: string };
export const solidsOf = (id: string, spec: AircraftSpec, pose: Pose): Solid[] => patchesAt(spec, pose).filter(q => q.pts.length > 2).map(q => ({ pts: q.pts, lo: q.lo, hi: q.hi, id, part: q.name }));
export const parked = (id: string, kind: Kind, pose: Pose, h?: number, slide?: number): Solid[] => shapesOf(kind, pose, h, slide).map(s => ({ pts: s.pts, lo: s.lo, hi: s.hi, id, part: s.name }));
/** The nearest thing to any of these shapes, among things at the same height. Parts made to reach the door leave the body of the aircraft at that door to `standAt`. */
export function nearest(shapes: Shape[], solids: Solid[], home: string, range = 12, air = 0.35): { d: number; id: string; part: string; mine: string } {
  let best = { d: range, id: '', part: '', mine: '' };
  for (const s of shapes) { const cx = s.pts.reduce((a, p) => a + p.x, 0) / s.pts.length, cz = s.pts.reduce((a, p) => a + p.z, 0) / s.pts.length, R = Math.max(...s.pts.map(p => Math.hypot(p.x - cx, p.z - cz)));
    for (const b of solids) { if (b.lo > s.hi + air || b.hi < s.lo - air || s.tip && b.id === home && /fuselage|nose$|tail cone/.test(b.part)) continue; let far = -Infinity; const n = b.pts.length; let lowx = Infinity, highx = -Infinity, lowz = Infinity, highz = -Infinity; for (let i = 0; i < n; i++) { const p = b.pts[i]; lowx = Math.min(lowx, p.x); highx = Math.max(highx, p.x); lowz = Math.min(lowz, p.z); highz = Math.max(highz, p.z); } far = Math.hypot(Math.max(lowx - cx, 0, cx - highx), Math.max(lowz - cz, 0, cz - highz)) - R; if (far > best.d) continue; const d = apart(s.pts, b.pts); if (d < best.d) best = { d, id: b.id, part: b.part, mine: s.name }; } }
  return best;
}

/** What counts as well parked. */
export const OK = {
  /** The first stop, metres off the aircraft: the brake check. */ stop: [1.6, 6] as const,
  /** Belt end off the body: 2 to 4 inches is the usual rule, with a little give. */ belt: [0.03, 0.155] as const, beltHigh: [-0.1, 0.05] as const,
  /** Edge of the platform off the body before it goes up. */ cab: [0.3, 0.95] as const, /** Bridge off the body. */ bridge: [0.015, 0.12] as const, /** The door swings out over the platform, so that stays under the sill. */ floorHigh: [-0.12, 0] as const,
  turn: 0.14, /** A bridge is narrower than a belt frame is long, so the truck may stand a little further round. */ turnCab: 0.19,
};
/** How far off the middle of the door is still good: the belt has to be inside the opening, a platform is wider than its door. */
export const offOk = (kind: Kind, g: Gate) => (kind === 'loader' ? Math.min(0.5, g.door.w / 2 - BELT.width / 2 - 0.02) : 0.45);
export const within = (v: number, r: readonly [number, number]) => v >= r[0] && v <= r[1];
