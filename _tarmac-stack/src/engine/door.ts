import RAPIER from '@dimforge/rapier3d-compat';
import type { Patch } from './stack.ts';
import type { TowWorld } from './world.ts';
import type { Zone } from './zone.ts';

/** `slide`: four panels, two to a side, that roll out past the jambs one behind the other. `lift`: one leaf hinged along the top that swings out and up. */
export type DoorKind = 'slide' | 'lift';
/** A doorway that faces +z: its middle, its width between the jambs, and its height. */
export interface DoorSpec { kind: DoorKind; x: number; z: number; w: number; h: number }
/** Doorway of a hangar whose walls stand half a metre outside the floor lines. */
export const doorway = (zone: Zone, h: number, kind: DoorKind): DoorSpec => ({ kind, x: zone.x, z: zone.z + zone.d / 2 + 0.5, w: zone.w + 1, h });
export interface DoorState { open: number; run: 1 | 0 | -1 }

/** Thickness of a panel, how far it laps over the next one, and how far in front of the wall the two rails run, m. */
export const PANEL = 0.14, LAP = 0.12, RAILS = [0.17, 0.37] as const;
/** How far the leaf goes, a little past level, and how thick it is. */
export const SWING = 99 * Math.PI / 180, LEAF = 0.2;
/** Leading edge of a sliding panel, m/s, and the lower edge of a lifting leaf on its arc, m/s (game values: real ones take up to a minute). */
const ROLL = 0.95, RISE = 0.72;
/** Seconds to get up to speed and to slow down at the end. */ const EASE = 1.2;
/** The sensor edge: a door never comes closer than this to a person, a tug or an aircraft, m. */ export const SAFE = 0.25;

/** One solid piece of the door in the plane of its movement. `tilt` turns it about the hinge line. */
interface Piece { x: number; y: number; z: number; w: number; h: number; d: number; tilt: number }

/**
 * A hangar door that really stands in the way. It moves between physics steps, so it also works while the job is held.
 * Its own movement never touches anything: it looks ahead, waits while something is in its path, and carries on when that has gone.
 */
export class Door {
  /** 0 shut, 1 all the way open. */ open: number; run: 1 | 0 | -1; /** Share of full speed. */ pace = 0;
  /** Id of what the door is waiting for: an aircraft, `tug` or `walker`. */ blocked: string | null = null; /** A person on foot near the door. */ walker: { x: number; z: number } | null = null; /** Other things that somebody has left about, each with a few points of its outline. */ others: { id: string; at: { x: number; z: number }[] }[] = [];
  /** Seconds from shut to open without the slow start and end. */ readonly time: number; private c: RAPIER.Collider[];
  constructor(private w: TowWorld, readonly spec: DoorSpec, s: DoorState = { open: 0, run: 0 }) {
    this.open = Math.min(1, Math.max(0, s.open)); this.run = s.run; this.time = spec.kind === 'slide' ? spec.w / 2 / ROLL : spec.h * SWING / RISE;
    this.c = this.pieces(this.open).map(p => w.adopt(RAPIER.ColliderDesc.cuboid(p.w / 2, p.h / 2, p.d / 2), 'hangar door')); this.put(this.open);
  }
  /** Width between the leading panels, or the clear height under the leaf, m. */
  get gap() { return this.gapAt(this.open); }
  gapAt(open: number) { const { kind, w, h } = this.spec; return kind === 'slide' ? open * w : open >= 1 ? h : Math.max(0, h * (1 - Math.cos(open * SWING))); }
  /** Where it will be `s` seconds from now if nothing gets in its way. */
  after(s: number) { return Math.min(1, Math.max(0, this.open + this.run * Math.max(0, s - (this.pace < 0.9 ? EASE / 2 : 0)) / this.time)); }

  /** Panels in the order lead, trail for the left side and then the right, or the one leaf. */
  pieces(open: number): Piece[] {
    const { kind, x, z, w, h } = this.spec;
    if (kind === 'lift') { const a = open * SWING, l = h - 0.06, s = Math.sin(a), c = Math.cos(a), t = LEAF / 2; return [{ x, y: h - l / 2 * c + t * s, z: z + 0.1 + l / 2 * s + t * c, w, h: l, d: LEAF, tilt: a }]; }
    const p = w / 4, o = open * w / 2, out: Piece[] = [];
    // The leading panel goes first. When it stands behind the other one, it takes it along.
    for (const e of [-1, 1]) for (const [i, q] of [p / 2 + o, p * 1.5 + Math.max(0, o - p)].entries()) out.push({ x: x + e * (q + (i ? 0 : LAP / 2)), y: h / 2 - 0.02, z: z + RAILS[i], w: p + LAP, h: h - 0.08, d: PANEL, tilt: 0 });
    return out;
  }
  private put(open: number) { this.pieces(open).forEach((p, i) => { this.c[i].setTranslation({ x: p.x, y: p.y, z: p.z }); if (p.tilt || this.spec.kind === 'lift') this.c[i].setRotation({ x: Math.sin(-p.tilt / 2), y: 0, z: 0, w: Math.cos(p.tilt / 2) }); }); }
  /** What the door covers on the ground, and between which heights. A lifted leaf comes in strips, low at its outer edge until it is up. */
  patches(open = this.open): Patch[] {
    const { kind, x, z, w, h } = this.spec, flat = (x0: number, x1: number, z0: number, z1: number, lo: number, hi: number): Patch => ({ name: 'hangar door', pts: [{ x: x0, z: z0 }, { x: x1, z: z0 }, { x: x1, z: z1 }, { x: x0, z: z1 }], lo, hi });
    if (kind === 'slide') return this.pieces(open).map(p => flat(p.x - p.w / 2, p.x + p.w / 2, p.z - p.d / 2, p.z + p.d / 2, 0, h));
    const a = open * SWING, l = h - 0.06, n = 8; return Array.from({ length: n }, (_, i) => { const r0 = l * i / n, r1 = l * (i + 1) / n, y0 = h - r0 * Math.cos(a), y1 = h - r1 * Math.cos(a), z0 = z + 0.1 + r0 * Math.sin(a), z1 = z + 0.1 + r1 * Math.sin(a) + LEAF * Math.cos(a); return flat(x - w / 2, x + w / 2, Math.min(z0, z1), Math.max(z0, z1), Math.min(y0, y1), Math.max(y0, y1) + LEAF); });
  }
  /** Everything the door still sweeps through on its way from `open` until it is up or aside. */
  sweep(open = this.open): Patch[] {
    if (open >= 1 || this.spec.kind === 'slide') return open >= 1 ? this.patches(1) : [...this.patches(open), ...this.patches(1)];
    const { x, z, w, h } = this.spec, l = h - 0.06, a = open * SWING, n = 8, low = (s: number) => { const t = Math.max(a, Math.asin(Math.min(1, s / l))); return t < 1e-3 ? h - l : h - Math.min(l * Math.cos(t), s / Math.tan(t)); };
    return Array.from({ length: n }, (_, i) => { const s0 = l * i / n, s1 = l * (i + 1) / n, z0 = z + 0.1 + s0, z1 = z + 0.1 + s1 + (i === n - 1 ? LEAF : 0); return { name: 'hangar door', pts: [{ x: x - w / 2, z: z0 }, { x: x + w / 2, z: z0 }, { x: x + w / 2, z: z1 }, { x: x - w / 2, z: z1 }], lo: Math.min(low(s0), low((s0 + s1) / 2), low(s1)), hi: h + LEAF }; });
  }
  /** Does the door, as it stands now, cut through something low on the ground between these two points, such as a tow bar? */
  cuts(a: { x: number; z: number }, b: { x: number; z: number }) {
    const low = this.patches().filter(p => p.lo < 0.6), n = 24;
    for (let i = 0; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; if (low.some(({ pts }) => x > pts[0].x && x < pts[2].x && z > pts[0].z - 0.1 && z < pts[2].z + 0.1)) return true; }
    return false;
  }
  /** Where its push buttons are: outside and inside at each jamb. */
  get buttons() { const { kind, x, z, w } = this.spec, e = w / 2 + (kind === 'slide' ? w / 4 + 0.4 : 0.35); return [-1, 1].flatMap(s => [{ x: x + s * e, z: z + 0.5, inside: false }, { x: x + s * (w / 2 - 0.3), z: z - 1, inside: true }]); }

  /** Distance to the nearest aircraft, tug or person with the door at `open`, no further than `range`. */
  private near(open: number, range: number) {
    this.put(open); let best = range, id: string | null = null; const { z, h } = this.spec, reach = this.spec.kind === 'lift' ? h : 1;
    for (const b of [...this.w.aircraft.map(a => ({ id: a.id, r: a.radius, p: a.body.pos, c: a.colliders })), { id: 'tug', r: this.w.tug.spec.length, p: this.w.tug.body.pos, c: [this.w.tug.collider] }]) {
      if (b.p.z - b.r > z + reach + 1 || b.p.z + b.r < z - 1) continue;
      for (const mine of this.c) for (const c of b.c) { const d = mine.contactCollider(c, best)?.distance; if (d !== undefined && d < best) { best = d; id = b.id; } }
    }
    for (const { id: of, p } of [...(this.walker ? [{ id: 'walker', p: this.walker }] : []), ...this.others.flatMap(o => o.at.map(p => ({ id: o.id, p })))]) for (const q of this.patches(open)) if (q.lo < 2) { const xs = q.pts.map(v => v.x), zs = q.pts.map(v => v.z), d = Math.hypot(Math.max(Math.min(...xs) - p.x, 0, p.x - Math.max(...xs)), Math.max(Math.min(...zs) - p.z, 0, p.z - Math.max(...zs))) - 0.1; if (d < best) { best = d; id = of; } }
    return { d: best, id };
  }
  /** What the door would come up against on its way from here to `to`. */
  inPath(to: 0 | 1) { const n = this.spec.kind === 'slide' ? 24 : 16; let hit: string | null = null; for (let i = 1; i <= n && !hit; i++) { const o = this.open + (to - this.open) * i / n, q = this.near(o, SAFE); if (q.id && q.d < this.near(this.open, 1).d) hit = q.id; } this.put(this.open); return hit; }
  /** Set it going. It only starts to shut with nothing in its way. Returns what is there, if anything. */
  move(dir: 1 | -1) { if (dir < 0) { const q = this.inPath(0); if (q) return q; } if (this.run !== dir) this.pace = 0; this.run = dir; this.blocked = null; return null; }

  /** Call once a frame, also while the job is held. */
  tick(dt: number) {
    if (!this.run || dt <= 0) { this.pace = 0; return; }
    const left = (this.run > 0 ? 1 - this.open : this.open) * this.time, goal = Math.min(1, Math.max(0.12, left / EASE)), ahead = this.open + this.run * Math.min(1, 0.3 / this.time + dt / this.time);
    this.pace = Math.min(goal, this.pace + dt / EASE);
    const q = this.near(Math.min(1, Math.max(0, ahead)), this.blocked ? SAFE + 0.15 : SAFE); if (q.id && q.d < this.near(this.open, 1).d) {
      // Opening, it waits. Shutting, it goes back up or back out, like any door with a sensor edge.
      this.blocked = q.id; this.pace = 0; if (this.run < 0) this.run = 1; this.put(this.open); return;
    }
    this.blocked = null; this.open = Math.min(1, Math.max(0, this.open + this.run * this.pace * dt / this.time)); if (this.run > 0 ? this.open > 0.9995 : this.open < 0.0005) { this.open = this.run > 0 ? 1 : 0; this.run = 0; this.pace = 0; } this.put(this.open);
  }
  save(): DoorState { return { open: this.open, run: this.run }; }
}
