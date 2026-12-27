import { clamp, EASED, headX, overlaps, patchesAt, planHull, predictPath, rad, SLICK, toWorld, wrap, type Aircraft, type Patch, type RigState, type TowWorld, type Towbar } from '../engine/index.ts';

/**
 * The two people walking at the wingtips. They only look and signal: nothing here touches the tug.
 * No drawing and no browser code, so any people model can act out `walkers`.
 */
export type Signal = 'idle' | 'clear' | 'slow' | 'stop';
export type Trouble = 'wing' | 'tail' | 'body' | 'nose wheel' | 'tug' | 'ice';
type P = { x: number; z: number };
export interface Walker {
  /** Which wing of the aircraft: -1 its left, 1 its right. */ readonly side: -1 | 1;
  x: number; z: number; /** Facing, radians. */ yaw: number; /** Walking speed over the ground, m/s. */ speed: number;
  /** What the arms are showing now. */ signal: Signal; /** What it is about, while slow or stop. */ why: Trouble | null; /** The other thing involved, by its id. */ what: string | null;
  /** Seconds since the signal changed. */ held: number;
  /** Metres of travel left before the trouble, as last judged. */ room: number;
}
/** One stop call, for the result card and for judging whether it was fair. */
export interface StopCall { at: number; why: Trouble; what: string | null; /** Tug speed when called, m/s. */ speed: number; /** Metres left when called. */ room: number; /** Seconds until the tug stood still, or null if it never did. */ took: number | null; side: -1 | 1 }
interface View { /** Still avoidable by steering. */ fix?: boolean; d: number; near: number; why: Trouble; what: string | null }

/** Seconds from seeing something to showing it: a person's reaction. */
export const REACT = 0.35;
/** Seconds the walkers give the driver to notice and lift off. */
export const DRIVER = 0.9;
/** A wing passing closer than this is trouble, m. */
const TOUCH = 0.3;
/** Passing this close is worth a slow, m. */
const TIGHT = 0.75;
/** How far ahead they look along the path at a walk, m, and in what steps. A faster tow makes them look further. */
const AHEAD = 10, STEP = 0.4;
/** Share of the grip that the tug's front wheels need for the turn they are held in: from here on it may slide, and it does. */
const SKID = 0.45, SLIDE = 0.9;
/** On ice steering back may not work, so they count on it only with this share of a stop's length left. */ const SURE = 1;
/** Faster than this on ice, a turn ends in a slide, m/s. */ const ICE = 1;
/** Seconds that pass unseen: between two looks, and while the engine lets go after the lever is up. */
const LAG = 0.3;
/** Seconds between two looks. */ const LOOK = 0.1;
const WALK = 1.7, JOG = 3.6;
/** Shortest time a signal is shown, so the arms never flutter. */
const HOLD: Record<Signal, number> = { idle: 0.3, clear: 0.5, slow: 0.9, stop: 0.7 };
/** Lowest a wing can be for a person to walk under it, m. */
const HEAD = 1.95;

/** Rolls the rig on along the ground until the bar jams, which is well past every limit. */
function roll(bar: Towbar, wheel: number | ((metres: number) => number), dir: 1 | -1, metres: number): RigState[] {
  const p = predictPath(bar, wheel, dir, metres, STEP, true), jam = p.findIndex((s, i) => i > 0 && (Math.abs(s.steer) > 1.55 || Math.abs(wrap(s.tugYaw + (bar.end === 1 ? Math.PI : 0) - s.aircraft.yaw - s.steer)) > 1.55)); return jam < 0 ? p : p.slice(0, jam);
}
/** Squared. */ const gapTo = (p: P, a: P, b: P) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); const u = p.x - a.x - t * dx, v = p.z - a.z - t * dz; return u * u + v * v; };
/** Distance between two convex outlines, and the point on `a` where it is measured. Zero when they overlap. */
function between(a: P[], b: P[]) {
  let d = Infinity, at = a[0];
  for (const p of a) for (let i = 0; i < b.length; i++) { const q = gapTo(p, b[i], b[(i + 1) % b.length]); if (q < d) { d = q; at = p; } }
  for (const p of b) for (let i = 0; i < a.length; i++) { const q = gapTo(p, a[i], a[(i + 1) % a.length]); if (q < d) { d = q; at = p; } }
  return { d: d < 9 && overlaps(a, b) ? 0 : Math.sqrt(d), at };
}
const round = (pts: P[]) => {
  let x = 0, z = 0, r = 0, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const p of pts) { x += p.x / pts.length; z += p.z / pts.length; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  for (const p of pts) r = Math.max(r, Math.hypot(p.x - x, p.z - z)); return { x, z, r, x0, x1, z0, z1 };
};
interface Block extends ReturnType<typeof round> { id: string; pts: P[]; lo: number; hi: number }

export class Walkers {
  readonly walkers: [Walker, Walker];
  /** Every stop called on this job. */ readonly calls: StopCall[] = [];
  /** Set for one update when someone blows the whistle: long for a stop, short when it is being ignored. */ whistle: 'long' | 'short' | null = null;
  /** How to get an angle back once the tug stands: which way to drive and to steer (positive left). */ wayOut: { drive: 1 | -1; steer: 1 | -1 | 0 } | null = null;
  private seen: [View | null, View | null] = [null, null]; private want: [Signal, Signal] = ['idle', 'idle']; private since = [0, 0]; private look = 0; private dir: 1 | -1 = -1; private again = 0; private open: (StopCall | null)[] = [null, null];
  private plane: Aircraft | null = null; private blocks: Block[] = []; private stale = 0; private time = 0; /** How far ahead they look now, m. */ private far = AHEAD;
  constructor() { const w = (side: -1 | 1): Walker => ({ side, x: 0, z: 0, yaw: 0, speed: 0, signal: 'idle', why: null, what: null, held: 9, room: Infinity }); this.walkers = [w(-1), w(1)]; }

  /** Put both at the wingtips of an aircraft, standing. */
  place(w: TowWorld, plane: Aircraft) {
    this.plane = plane; this.calls.length = 0; this.wayOut = null; this.open = [null, null]; this.whistle = null; this.time = 0; this.survey(w);
    this.walkers.forEach((m, i) => { const g = this.post(m, w); m.x = g.x; m.z = g.z; m.speed = 0; m.signal = 'idle'; m.why = m.what = null; m.held = 9; m.room = Infinity; m.yaw = this.toDriver(m, w); this.want[i] = 'idle'; this.since[i] = 9; this.seen[i] = null; });
  }
  /** `ask` is the lever, -1..1, so they can judge a tug that is about to move. */
  update(w: TowWorld, bar: Towbar | null, dt: number, ask: number) {
    this.whistle = null; if (dt <= 0) return; const hooked = bar?.hooked ? bar : null; if (hooked && hooked.aircraft !== this.plane) { this.plane = hooked.aircraft; this.stale = 0; } if (!this.plane) return;
    this.time += dt; this.stale -= dt; if (this.stale <= 0) { this.stale = 0.5; this.survey(w); }
    const v = w.tug.forwardSpeed; if (Math.abs(v) > 0.06) this.dir = v > 0 ? 1 : -1; else if (Math.abs(ask) > 0.04) this.dir = ask > 0 ? 1 : -1;
    this.look -= dt; if (this.look <= 0) { this.look = LOOK; if (hooked && !this.plane.parkingBrake) this.judge(w, hooked); else { this.seen = [null, null]; this.wayOut = null; } }
    this.again -= dt;
    this.walkers.forEach((m, i) => {
      const s = this.decide(m, this.seen[i], !!hooked && !this.plane!.parkingBrake, Math.abs(v), w, ask); m.held += dt;
      if (s !== this.want[i]) { this.want[i] = s; this.since[i] = 0; } else this.since[i] += dt;
      if (s !== m.signal && this.since[i] >= REACT && (m.held >= HOLD[m.signal] || s === 'stop')) this.show(m, i, s, v);
      if (m.signal === 'slow' || m.signal === 'stop') { const q = this.seen[i]; if (q && s === m.signal) { m.why = q.why; m.what = q.what; } } else m.why = m.what = null;
      const c = this.open[i]; if (c) { if (Math.abs(v) < 0.05) { c.took = this.time - c.at; this.open[i] = null; } else if (m.signal !== 'stop') this.open[i] = null; else if (m.held > DRIVER + 0.5 && Math.abs(v) > 0.2 && ask * v > 0 && this.again <= 0) { this.whistle = 'short'; this.again = 0.8; } }
      this.walk(m, w, dt);
    });
  }
  private show(m: Walker, i: number, s: Signal, v: number) {
    m.signal = s; m.held = 0; if (s !== 'stop') return; const q = this.seen[i]; this.again = 1;
    if (this.whistle !== 'long' && !this.walkers.some((o, j) => j !== i && o.signal === 'stop' && o.held < 1)) this.whistle = 'long';
    this.calls.push(this.open[i] = { at: this.time, why: q?.why ?? 'wing', what: q?.what ?? null, speed: Math.abs(v), room: q?.d ?? 0, took: null, side: m.side });
  }
  /** What this person would signal for what they see. Slower tugs may come closer, so a crawl is always allowed until the very end. */
  private decide(m: Walker, q: View | null, on: boolean, v: number, w: TowWorld, ask: number): Signal {
    m.room = q?.d ?? Infinity; if (!on) return 'idle'; /* An angle runs away faster and faster, so those calls come earlier. */ const early = q && !q.what && q.d < Infinity ? 1.4 : 1, stop = this.stopping(w, v) * early, d = q?.d ?? Infinity;
    // Once called, a stop stands until the tug stands or is out of it.
    if (m.signal === 'stop' && d < stop * 1.4 && !q?.fix && v > 0.05) return 'stop';
    if (d < stop && !q?.fix && (v > 0.05 || Math.abs(ask) > 0.04)) return 'stop';
    if (d < (q?.fix ? stop * 0.9 : stop * 1.5 + 1.3) || q && q.near < TIGHT && v > 0.35) return 'slow';
    return 'clear';
  }
  /** Slowing they count on, m/s²: the driver lifting off, not stamping on the brake. */
  private slowing(w: TowWorld) { const m = w.tug.mass + (this.plane?.mass ?? 0); return clamp(Math.min(0.18 * w.tug.spec.brakeForce, /* On snow a lifted foot leaves some of the grip for steering. */ (w.tug.spec.slides && w.surface.mu < SLICK ? EASED : 0.9) * w.surface.mu * w.tug.mass * 9.81) / m + 9.81 * w.surface.rolling, 0.1, 0.9) * 0.9; }
  /** Metres from the signal to standing still, for a driver who lifts off as late as they allow for. */
  private stopping(w: TowWorld, v: number) { return v * (REACT + DRIVER + LAG) + v * v / (2 * this.slowing(w)) + 0.2; }

  /** Roll the rig forward the way it is steering now, and find the first trouble on each side. */
  private judge(w: TowWorld, bar: Towbar) {
    // Far enough to say slow first, and a second later stop.
    this.far = Math.min(40, Math.max(AHEAD, this.stopping(w, Math.abs(w.tug.forwardSpeed)) * 1.5 + 2));
    const a = bar.aircraft, path = roll(bar, w.tug.steerAngle, this.dir, this.far), out: [View | null, View | null] = [null, null];
    const near = this.blocks.filter(b => b.id !== a.id && Math.hypot(b.x - a.body.pos.x, b.z - a.body.pos.z) < b.r + a.radius + this.far);
    const note = (i: number, d: number, gap: number, why: Trouble, what: string | null) => { const q = out[i]; if (!q) out[i] = { d, near: gap, why, what }; else { if (d < q.d) { q.fix = false; q.d = d; q.why = why; q.what = what; } else if (gap < q.near && q.d === Infinity) { q.why = why; q.what = what; } q.near = Math.min(q.near, gap); } };
    if (near.length) {
      const now = [Infinity, Infinity], done = [false, false], reach = a.radius + bar.spec.length + w.tug.spec.length + TIGHT;
      path.forEach((s, k) => {
        if (done[0] && done[1]) return; const d = k * STEP;
        if (k && !near.some(b => (b.x - s.aircraft.x) ** 2 + (b.z - s.aircraft.z) ** 2 < (b.r + reach) ** 2)) return;
        const c = Math.cos(s.aircraft.yaw), n = Math.sin(s.aircraft.yaw);
        for (const p of [...patchesAt(a.spec, s.aircraft), this.tugPatch(w, bar, s)]) {
          const o = round(p.pts);
          for (const b of near) {
            if (o.x0 > b.x1 + TIGHT || b.x0 > o.x1 + TIGHT || o.z0 > b.z1 + TIGHT || b.z0 > o.z1 + TIGHT || p.lo > b.hi + 0.1 || b.lo > p.hi + 0.1) continue;
            const g = between(p.pts, b.pts); if (g.d > TIGHT) continue;
            // Whoever is on that side of the aircraft calls it.
            const lz = (g.at.x - s.aircraft.x) * n + (g.at.z - s.aircraft.z) * c, i = lz < 0 ? 0 : 1; if (done[i]) continue;
            if (k === 0) now[i] = Math.min(now[i], g.d); const limit = Math.max(0.06, Math.min(TOUCH, now[i] - 0.12));
            const why: Trouble = p.name === 'tug' ? 'tug' : /wing|engine/.test(p.name) ? 'wing' : /tail|fin/.test(p.name) ? 'tail' : 'body', bad = g.d < limit;
            note(i, bad ? d : Infinity, d <= 4 ? g.d : Infinity, why, b.id); if (bad) done[i] = true;
          }
        }
      });
    }
    // Red marks on the nose gear door show its limit, and the tug folding against the bar is plain to see. The walker on
    // the side it swings to calls it. If the driver can still steer out of it, that is worth a slow, not a stop.
    const bad = this.angles(bar, path), stands = Math.abs(w.tug.forwardSpeed) < 0.08;
    if (stands && this.walkers.some(m => m.signal === 'stop' && (m.why === 'nose wheel' || m.why === 'tug' && !m.what))) this.wayOut = this.escape(w, bar); else if (this.wayOut && Math.abs(bar.limit.angle) < bar.limit.max * 0.6 && Math.abs(bar.tugAngle) < rad(40)) this.wayOut = null;
    if (bad) {
      const v = Math.max(0.3, Math.abs(w.tug.forwardSpeed)), full = rad(w.tug.spec.maxSteer), now = w.tug.steerAngle, late = v * (REACT + 0.35);
      const saved = [-full, full].some(to => this.saves(bar, bad.why, roll(bar, m => { const turned = rad(38) * Math.max(0, m - late) / v; return now + clamp(to - now, -turned, turned); }, this.dir, AHEAD)));
      note(a.steer > 0 ? 0 : 1, bad.d, Infinity, bad.why, null); const q = out[a.steer > 0 ? 0 : 1]!; if (q.d === bad.d) q.fix = saved && (w.surface.mu > 0.3 || bad.d > this.stopping(w, Math.abs(w.tug.forwardSpeed)) * SURE);
    }
    // On ice a tug at a run cannot be turned: it slides round on the bar, and once it does no signal comes in time. So they hold the speed down before it, and call stop when the wheels ask for more grip than there is.
    const v = Math.abs(w.tug.forwardSpeed), turn = v * v * Math.abs(Math.tan(w.tug.steerAngle)) / w.tug.spec.wheelbase / (w.surface.mu * 9.81), slide = v > 0.7 && turn > SLIDE;
    if (slide || v > 0.7 && turn > SKID || w.surface.mu < 0.3 && v > ICE) for (const i of [0, 1]) if (slide ? i === (w.tug.steerAngle * bar.end > 0 ? 0 : 1) : !out[i] || out[i]!.d === Infinity) out[i] = { d: 0, near: Infinity, why: 'ice', what: null, fix: !slide };
    for (const q of out) if (q && q.d === Infinity && q.near === Infinity) q.near = 9; this.seen = [out[0]?.near === 9 ? null : out[0], out[1]?.near === 9 ? null : out[1]];
  }
  /** First trouble with the nose wheel's limit or the fold at the ring along a path, if it gets worse. */
  private angles(bar: Towbar, path: RigState[]): { d: number; why: Trouble } | null {
    const tri = bar.aircraft.triangle, max = bar.limit.max, top = Math.min(rad(74), tri ? max : 9), fold = (s: RigState) => Math.abs(wrap(s.tugYaw + (bar.end === 1 ? Math.PI : 0) - s.aircraft.yaw - s.steer)), s0 = path[0], a0 = Math.abs(s0.steer), f0 = fold(s0);
    for (let i = 1; i < path.length; i++) { const s = path[i], a = Math.abs(s.steer), f = fold(s); if (!tri && a > max - Math.min(rad(3), max * 0.12) && a > a0 + rad(0.2)) return { d: (i - 1) * STEP, why: 'nose wheel' }; if (f > top && f > f0 + rad(0.5)) return { d: (i - 1) * STEP, why: 'tug' }; }
    // The path also ends where the bar would jam against the tug.
    const e = path[path.length - 1]; return path.length <= this.far / STEP && fold(e) >= f0 && fold(e) > rad(35) ? { d: (path.length - 1) * STEP, why: 'tug' } : null;
  }
  /** True if along this path the angle in question comes back down before anything reaches its limit. */
  private saves(bar: Towbar, why: Trouble, path: RigState[]) {
    const tri = bar.aircraft.triangle, max = bar.limit.max, bend = (s: RigState) => wrap(s.tugYaw + (bar.end === 1 ? Math.PI : 0) - s.aircraft.yaw - s.steer), read = (s: RigState) => (why === 'nose wheel' ? s.steer : bend(s)); const start = read(path[0]); let top = 0, side = Math.sign(start);
    for (const s of path) { if (!tri && Math.abs(s.steer) > Math.max(max - Math.min(rad(6), max * 0.22), Math.abs(path[0].steer) + rad(0.3)) || Math.abs(bend(s)) > Math.max(rad(76), Math.abs(bend(path[0])) + rad(0.3))) return false; const v = read(s); if (Math.abs(v) > top) { top = Math.abs(v); side = Math.sign(v); } else if (v * side < top - rad(3)) return true; }
    return path.length > AHEAD / STEP;
  }
  /** Pulling straightens by itself more often than pushing does, so that is tried first. */
  private escape(w: TowWorld, bar: Towbar) {
    const full = rad(w.tug.spec.maxSteer), pull = -bar.end as 1 | -1, now = w.tug.steerAngle, worst: Trouble = Math.abs(bar.limit.angle) / bar.limit.max > Math.abs(bar.tugAngle) / rad(76) ? 'nose wheel' : 'tug';
    for (const drive of [pull, -pull as 1 | -1]) for (const steer of [0, 1, -1] as const) if (this.saves(bar, worst, roll(bar, m => now + clamp(steer * full - now, -m * 1.5, m * 1.5), drive, AHEAD))) return { drive, steer }; return null;
  }
  private tugPatch(w: TowWorld, bar: Towbar, s: RigState): Patch {
    const t = w.tug.spec, b = s.aircraft.yaw + (bar.aircraft.triangle ? 0 : s.steer), h = headX(bar.aircraft.spec), r = bar.spec.length, back = bar.end * (t.length / 2 + 0.12), x = s.aircraft.x + Math.cos(s.aircraft.yaw) * h + Math.cos(b) * r - Math.cos(s.tugYaw) * back, z = s.aircraft.z - Math.sin(s.aircraft.yaw) * h - Math.sin(b) * r + Math.sin(s.tugYaw) * back;
    return { name: 'tug', lo: 0.2, hi: t.height + 0.4, pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => toWorld({ x: i * t.length / 2, z: j * t.width / 2 }, { x, z, yaw: s.tugYaw })) };
  }
  /** Everything standing on the ramp, piece by piece. */
  private survey(w: TowWorld) {
    this.blocks = w.aircraft.flatMap(a => patchesAt(a.spec, a.pose).map(p => ({ id: a.id, pts: p.pts, lo: p.lo, hi: p.hi, ...round(p.pts) })));
    for (const o of w.obstacles) { const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => toWorld({ x: i * o.w / 2, z: j * o.d / 2 }, { x: o.x, z: o.z, yaw: o.yaw ?? 0 })); this.blocks.push({ id: o.name, pts, lo: 0, hi: o.h, ...round(pts) }); }
    if (w.door) for (const p of w.door.patches()) this.blocks.push({ id: p.name, pts: p.pts, lo: p.lo, hi: p.hi, ...round(p.pts) });
  }

  /** Where this person should be: outside the wingtip and a little to the nose side, in sight of the driver. */
  private post(m: Walker, w: TowWorld): P {
    const a = this.plane!, tip = planHull(a.spec).reduce((s, p) => (p.z * m.side > s.z * m.side ? p : s)), pose = a.pose;
    // If something stands there, come in along the front of the wing until there is room.
    for (let k = 0; k < 10; k++) { const g = toWorld({ x: tip.x + 1.6 + k * 0.25, z: tip.z + m.side * (1.1 - k * 0.7) }, pose); if (this.free(g, 0.45, w)) return g; }
    return toWorld({ x: tip.x + 4, z: tip.z - m.side * 2 }, pose);
  }
  private free(p: P, r: number, w: TowWorld) { return this.inside(p, r, w) === null; }
  /** The outline a person at `p` would be standing in, or null. */
  private inside(p: P, r: number, w: TowWorld): P[] | null {
    const t = w.tug, box = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => toWorld({ x: i * (t.spec.length / 2 + 0.3), z: j * (t.spec.width / 2 + 0.3) }, { x: t.body.pos.x, z: t.body.pos.z, yaw: t.body.yaw })), dot = [{ x: p.x - r, z: p.z }, { x: p.x, z: p.z + r }, { x: p.x + r, z: p.z }, { x: p.x, z: p.z - r }];
    if (Math.hypot(p.x - t.body.pos.x, p.z - t.body.pos.z) < 5 && overlaps(dot, box)) return box;
    for (const b of this.blocks) if (b.lo < HEAD && Math.hypot(p.x - b.x, p.z - b.z) < b.r + r && overlaps(dot, b.pts)) return b.pts; return null;
  }
  private toDriver(m: Walker, w: TowWorld) { const t = w.tug.body.pos; return Math.atan2(-(t.z - m.z), t.x - m.x); }
  private walk(m: Walker, w: TowWorld, dt: number) {
    const g = this.post(m, w), dx = g.x - m.x, dz = g.z - m.z, d = Math.hypot(dx, dz), want = d < 0.35 && m.speed < 0.1 || d < 0.08 ? 0 : Math.min(d * 1.6, d > 2 ? JOG : WALK + this.plane!.speed);
    m.speed += clamp(want - m.speed, -4 * dt, 2.5 * dt); if (d > 1e-3) { const s = Math.min(d, m.speed * dt); m.x += dx / d * s; m.z += dz / d * s; }
    // Step out of the way of anything that would be walked into.
    const hit = this.inside(m, 0.3, w); if (hit) { const c = round(hit); let best = Infinity, nx = 0, nz = 0; hit.forEach((p, i) => { const q = hit[(i + 1) % hit.length], l = Math.hypot(q.x - p.x, q.z - p.z) || 1; let ax = (q.z - p.z) / l, az = -(q.x - p.x) / l; if ((c.x - p.x) * ax + (c.z - p.z) * az > 0) { ax = -ax; az = -az; } const depth = -((m.x - p.x) * ax + (m.z - p.z) * az); if (depth < best) { best = depth; nx = ax; nz = az; } }); m.x += nx * 2.6 * dt; m.z += nz * 2.6 * dt; }
    // Face the driver while signalling; turn into the walk only when hurrying.
    const face = m.speed > 2.2 && d > 1.5 ? Math.atan2(-dz, dx) : this.toDriver(m, w); m.yaw = wrap(m.yaw + clamp(wrap(face - m.yaw), -5 * dt, 5 * dt));
  }
}
