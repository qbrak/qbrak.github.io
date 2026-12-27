import type { Object3D } from 'three';
import { Gearbox, heading, styledTug, TUGS, type Gear, type Lever, type TugSpec, type Pose, type TowWorld, type TugStyle } from '../engine/index.ts';
import { stood } from '../render/billings.ts';
import { CART, CART_AXLES } from '../render/golf-cart.ts';
import { WAGON } from '../render/wagon.ts';
import type { Block, P } from './place.ts';
import { Slip, type Patch } from './slip.ts';

/**
 * What somebody on foot can get into and drive: the line crew's golf cart, their old Subaru (`WAGON`), and the tugs that are not in use. This file knows what they are, where they
 * stand and how they move. No drawing here: that is `garage.ts`. Everything is in the airport's frame: x is west, z is north, metres.
 */
export interface Kind {
  /** As in "Drive the golf cart". */ name: string; l: number; w: number; h: number; /** Front and rear axle, ahead of the middle. */ axles: readonly [number, number]; track: number;
  /** A tug is the job's tug, and drives like it: see `tug-drive.ts`. Left out for what is lighter. */ gears?: TugSpec;
}
/** Something lighter than a tug, with a simple way of moving of its own: see `Drive`. */
export interface Light extends Kind {
  /** Most the front wheels turn, radians, and how fast, radians a second. */ lock: number; turn: number;
  /** Top speed ahead and back, m/s. */ top: number; back: number; /** Gathering speed, rolling out with the pedal up, and braking, m/s². */ push: number; drag: number; brake: number; /** Hardest it goes round a corner, m/s². */ grip: number;
  /** Seconds from straight ahead to as far as the wheels may turn at that speed, or null for one that turns them at one pace. */ ease?: number;
  /** How fast a boot brings the pedal and the brake down, shares of the way a second. */ press: number; bite: number; /** Below this speed, m/s, the brake eases off, so that it comes to rest without a jolt. */ soft: number;
  /** Share of the engine that goes to the front wheels, and how high its weight is, m. */ front: number; high: number;
  /** Where each gear of an automatic box ends, m/s. Left out for a motor without one. */ shifts?: readonly number[];
}
export const light = (k: Kind): k is Light => !k.gears;
/** Speeds are estimates: a fleet golf cart is held to about 13 mph. */
export const CARTED: Light = { name: 'golf cart', l: CART.l, w: CART.w, h: 2.08, axles: CART_AXLES, track: 1.02, lock: 0.56, turn: 1.6, top: 5.8, back: 2.6, push: 1.7, drag: 1.5, brake: 4.2, grip: 3.2, ease: 0.3, press: 2.2, bite: 5, soft: 0.8, front: 0, high: 0.6 };
/** A light car with a two and a half litre engine: it pulls away and stops harder than anything else here, rolls on when the pedal is up, and holds the road. On the open ramp it does 36 mph. The numbers are estimates. */
export const DRIVEN: Light = { name: 'Subaru', l: WAGON.l, w: WAGON.w, h: WAGON.h, axles: WAGON.axles, track: 1.51, lock: 0.6, turn: 2.6, top: 16, back: 4.8, push: 4.4, drag: 1.2, brake: 8.5, grip: 7, ease: 0.28, press: 4, bite: 6, soft: 1.6, front: 0.3, high: 0.52, shifts: [5, 10, 16.8] };
const T = TUGS.open5, TUG: Kind = { name: 'tug', l: T.length, w: T.width, h: 1.75, axles: [T.wheelbase / 2, -T.wheelbase / 2], track: T.track };
export interface Ride { readonly id: string; readonly kind: Kind; /** For a tug, which of the three. */ readonly style?: TugStyle; /** Where it is kept, and where it stands now. */ readonly home: Pose; at: Pose; /** The still picture of it, to be moved along. */ mesh: Object3D | null }
/** Everything there is to drive just now. The tugs come and go with the job. */
export const RIDES = new Map<string, Ride>();
export function keep(id: string, kind: Kind, home: Pose, style?: TugStyle, mesh: Object3D | null = null): Ride { const r: Ride = { id, kind, style, home, at: { ...home }, mesh }; RIDES.set(id, r); return r; }
export const keepTug = (style: TugStyle, home: Pose) => keep(`tug-${style}`, { ...TUG, name: `${style === 'burgundy' ? 'red' : style} tug`, gears: tugSpec(style) }, home, style);
export const tugSpec = (style: TugStyle) => styledTug(TUGS.open5, style);
keep('cart', CARTED, { x: CART.x, z: CART.z, yaw: 0 }); keep('wagon', DRIVEN, { x: WAGON.x, z: WAGON.z, yaw: WAGON.yaw });

export const isHome = (r: Ride) => Math.hypot(r.at.x - r.home.x, r.at.z - r.home.z) < 0.05 && Math.abs(r.at.yaw - r.home.yaw) < 0.02;
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** A point `f` ahead of the middle and `s` to the right. */ export const on = (p: Pose, f: number, s = 0): P => { const h = heading(p.yaw); return { x: p.x + h.x * f - h.z * s, z: p.z + h.z * f + h.x * s }; };
/** The ground under it: how high the middle stands, nose up, and right side down, radians. */
export function stance(k: Kind, p: Pose) {
  const [a, b] = k.axles, t = k.track / 2, y = (f: number, s: number) => { const q = on(p, f, s); return stood(q.x, q.z); }, front = (y(a, -t) + y(a, t)) / 2, rear = (y(b, -t) + y(b, t)) / 2, m = (front - rear) / (a - b), left = (y(a, -t) + y(b, -t)) / 2, right = (y(a, t) + y(b, t)) / 2;
  return { y: rear - m * b, pitch: Math.atan(m), roll: Math.atan2(left - right, k.track) };
}
/** Put a picture of it on the ground on all four wheels. */
export function stand(o: Object3D, k: Kind, p: Pose) { const s = stance(k, p); o.position.set(p.x, s.y, p.z); o.rotation.set(s.roll, p.yaw, s.pitch, 'YZX'); o.updateMatrixWorld(); }
/** Leave it somewhere. */
export function park(r: Ride, at: Pose) { r.at = { x: at.x, z: at.z, yaw: wrap(at.yaw) }; if (r.mesh) stand(r.mesh, r.kind, r.at); }

/** A new job: the tugs of the last one are gone, and the rest is back where it is kept. */
export function tidy() { for (const [id, r] of RIDES) if (r.style) RIDES.delete(id); else if (!isHome(r)) park(r, r.home); }

/** Its outline, `room` larger all round. */
export function outline(k: Kind, p: Pose, room = 0): Block { const l = k.l / 2 + room, w = k.w / 2 + room; return { pts: [on(p, l, -w), on(p, l, w), on(p, -l, w), on(p, -l, -w)], x: p.x, z: p.z, r: Math.hypot(l, w) }; }
/** Points along an outline, near enough to each other that no door leaf goes between them. */
export const rim = (b: Block): P[] => b.pts.flatMap((p, i) => { const q = b.pts[(i + 1) % b.pts.length], n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.2); return Array.from({ length: n }, (_, k) => ({ x: p.x + (q.x - p.x) * k / n, z: p.z + (q.z - p.z) * k / n })); });
/** Distance to that outline, 0 inside it. */
export function gap(k: { l: number; w: number }, at: Pose, p: P) { const h = heading(at.yaw), dx = p.x - at.x, dz = p.z - at.z; return Math.hypot(Math.max(0, Math.abs(dx * h.x + dz * h.z) - k.l / 2), Math.max(0, Math.abs(dz * h.x - dx * h.z) - k.w / 2)); }
/** How `a` has to move to get out of `b`: the direction and how far, or null when they do not touch. Both are convex. */
export function clash(a: Block, b: Block): { x: number; z: number; d: number } | null {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.r + b.r) return null; let best = Infinity, nx = 0, nz = 0;
  for (const s of [a, b]) for (let i = 0; i < s.pts.length; i++) {
    const p = s.pts[i], q = s.pts[(i + 1) % s.pts.length], l = Math.hypot(q.x - p.x, q.z - p.z); if (l < 1e-4) continue; const x = (q.z - p.z) / l, z = (p.x - q.x) / l;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const v of a.pts) { const d = v.x * x + v.z * z; a0 = Math.min(a0, d); a1 = Math.max(a1, d); } for (const v of b.pts) { const d = v.x * x + v.z * z; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    const up = b1 - a0, down = a1 - b0; if (up <= 0 || down <= 0) return null; if (up < best) { best = up; nx = x; nz = z; } if (down < best) { best = down; nx = -x; nz = -z; }
  }
  return { x: nx, z: nz, d: best };
}

/** Friction of the ground at a place on the airport, or nothing on a dry one. */ export const ROAD: { mu: ((x: number, z: number) => number) | null; /** Rolling drag there, as a share of the weight: deep loose snow has a lot. */ drag: ((x: number, z: number) => number) | null } = { mu: null, drag: null };
/** Less friction than this and tyres let go sideways. */ const SLICK = 0.45; /** Ground like this rolls as if it were dry pavement. */ const DRY = 0.8;
/** How much of a slide the front wheels take up by themselves, and how fast a spin dies down with nobody steering, shares a second. */ const LEAD = 0.8, CALM = 1.5;
/** What the driver's hands and feet ask for. */ export interface Ask { /** -1 to 1, ahead. */ go: number; /** -1 to 1, to the left. */ turn: number; brake: boolean; /** Pedal strength from the menu, for a tug. */ strength?: number }
/** Seen as far as it takes to stop, for people in the way: how much closer than that it still creeps, m. */ const SHY = 0.9;
/** Fastest it may go now with somebody in the way `way` it rolls, m/s, or Infinity. `stop` is how hard it can brake, m/s², and `late` how far it still goes before it does. */
export function room(k: Kind, at: Pose, way: number, v: number, stop: number, people: readonly P[], late = 0) {
  let most = Infinity; const h = heading(at.yaw); for (const p of people) { const dx = p.x - at.x, dz = p.z - at.z, a = (dx * h.x + dz * h.z) * way - k.l / 2, s = Math.abs(dz * h.x - dx * h.z) - k.w / 2; if (s > 0.45 || a < -0.6 || a > Math.max(12, v * v / stop + 2)) continue; most = Math.min(most, Math.sqrt(2 * stop * 0.6 * Math.max(0, a - SHY - late))); } return most;
}
/** Whatever is being driven, as the picture and the sound see it. */
export interface AtWheel {
  readonly kind: Kind; readonly at: Pose; /** Speed ahead, m/s. */ readonly v: number; /** Angle of the front wheels, positive to the left. */ readonly steer: number; /** How hard the pedal is pressed, 0 to 1, and the brake. */ readonly foot: number; readonly braking: number;
  /** Speed at which it ran into something in the last step, m/s, and what that was. */ readonly hit: number; readonly struck: Block | null; /** Somebody stands in the way. */ readonly shy: boolean; /** Top speed the way it goes now. */ readonly top: number; /** How hard it goes round the bend, to the left, m/s². */ readonly bend: number;
  /** The gear picked and the lever, for a tug. */ gear?: Gear; readonly lever?: Lever; /** How fast the engine turns and how hard it works, 0 to 1, where that is worked out. */ readonly engine?: { share: number; load: number };
  /** Where tyres can let go: how fast it goes sideways, m/s to the left, how fast the treads of the front and the rear wheels go round, m/s, and metres each tread slid in the last step, front left, front right, rear left, rear right. */ readonly slide?: number; readonly tread?: readonly [number, number]; readonly slid?: readonly number[] | null;
  step(dt: number, ask: Ask, solid: readonly Block[], people?: readonly P[]): void; dispose?(): void;
}
/** One of the light ones being driven. The rear wheels follow the front ones without slipping, and it does not go through anything solid: it stops, or slides along. */
export class Drive implements AtWheel {
  /** Speed ahead, m/s. */ v = 0; /** Angle of the front wheels, positive to the left. */ steer = 0; /** How hard the pedal is pressed, 0 to 1, and the brake. */ foot = 0; braking = 0; private boot = 0; /** Speed at which it ran into something in the last step, m/s, and what that was. */ hit = 0; struck: Block | null = null; /** Somebody stands in the way. */ shy = false;
  /** Where tyres let go, it moves by what they still hold. Null while it only rolls. */ private slip: Slip | null = null; private under: Patch[] = [0, 1, 2, 3].map(() => ({ mu: DRY, drag: 0.012 }));
  /** How fast it goes sideways, m/s, positive to the left. */ get slide() { return this.slip?.side ?? 0; } /** Metres each tread slid over the ground in the last step: front left, front right, rear left, rear right. */ get slid(): readonly number[] | null { return this.slip?.slid ?? null; }
  /** How fast the treads of the front and the rear wheels go round, m/s. */ get tread(): readonly [number, number] { return this.slip?.tread ?? [this.v, this.v]; }
  private box: Gearbox | null;
  constructor(readonly kind: Light, readonly at: Pose) { this.box = kind.shifts ? new Gearbox(kind.shifts) : null; }
  /** How fast the engine turns, and how hard it works, 0 to 1. A motor without gears has nothing to tell. */
  get engine() { const b = this.box, foot = b?.changing ? 0 : this.foot; return b ? { share: Math.min(1, (b.gear ? 0.06 : 0) + 0.46 * b.turns(this.tread[1]) + 0.3 * foot), load: foot * (1 - 0.6 * Math.abs(this.v) / this.kind.top) } : undefined; }
  /** Top speed the way it goes now. */ get top() { return this.kind.top; }
  step(dt: number, ask: Ask, solid: readonly Block[], people: readonly P[] = []) {
    const back = ask.go < 0, k = this.kind, want = ask.go * (back ? k.back : k.top); this.hit = 0; this.struck = null; dt = Math.min(dt, 0.1); if (dt <= 0) return; const hold = this.feel(), slick = !!this.slip;
    // Against the way it rolls the pedal is the brake. It stands before it goes the other way.
    /* Sliding backwards out of a spin, the gas pulls it round again. */ const against = want * this.v < 0 && Math.abs(this.v) > 0.05 && !(slick && want > 0), brake = ask.brake || against, goal = brake ? 0 : want, press = brake ? 0 : Math.abs(ask.go), on = Math.abs(this.v) > 0.05;
    // A boot on a pedal, not a switch. Off it comes at once.
    this.foot = press > this.foot ? Math.min(press, this.foot + k.press * dt) : press; this.boot = brake ? Math.min(1, this.boot + k.bite * dt) : 0; this.box?.step(dt, this.tread[1]);
    const base = k.axles[0] - k.axles[1], pull = k.push * (1 - (slick ? 0.35 : 0.55) * Math.abs(this.tread[1]) / k.top) * (press ? this.foot / press : 1) * (this.box?.changing ? 0.25 : 1), halt = k.brake * this.boot * Math.min(1, 0.3 + 0.7 * Math.abs(this.v) / k.soft); this.braking = brake && on ? this.boot : ask.brake ? 0.6 : 0;
    if (slick) { this.glide(dt, ask, { pull: brake || !press ? 0 : Math.sign(want) * pull * (0.3 + 0.7 * press), upto: Math.abs(goal), coast: k.drag * 0.45, brake: brake ? halt : 0 }, hold, solid, people); return; }
    const rate = brake ? halt : Math.abs(goal) > Math.abs(this.v) ? pull : k.drag; this.v += Math.max(-rate * dt, Math.min(rate * dt, goal - this.v));
    // For people it brakes by itself.
    const way = Math.sign(this.v || want), safe = room(k, this.at, way, this.v, k.brake, people); this.shy = Math.abs(this.v) > safe; if (this.shy) this.v = way * safe;
    // Fast, the wheel turns less: nobody rolls a golf cart here.
    this.wheel(dt, ask.turn, k.grip, 0);
    const n = Math.max(1, Math.ceil(Math.abs(this.v) * dt / 0.06)), t = dt / n; for (let i = 0; i < n && Math.abs(this.v) > 1e-3; i++) this.move(t, base, solid);
  }
  /** The front wheels: as far as `grip` allows at this speed, and never at once. `lead` is where they stand by themselves. */
  private wheel(dt: number, turn: number, grip: number, lead: number) {
    const k = this.kind, base = k.axles[0] - k.axles[1], most = Math.min(k.lock, Math.atan(grip * base / Math.max(0.5, this.v * this.v))), to = Math.max(-k.lock, Math.min(k.lock, lead + Math.max(-1, Math.min(1, turn)) * most)), pace = Math.min(k.turn, k.ease ? (lead ? k.lock : most) / (k.ease * (1 + 0.6 * Math.abs(this.v) / k.top)) : Infinity) * dt;
    this.steer += Math.max(-pace, Math.min(pace, to - this.steer)); if (!this.slip) this.steer = Math.max(-most, Math.min(most, this.steer));
  }
  /** What is under the four tyres. Any of them on slippery ground, and it moves by what they hold, until all grip again and nothing slides any more. Returns the friction of the four together. */
  private feel() {
    const k = this.kind, u = this.under; if (!ROAD.mu && !this.slip) return DRY; let sum = 0, slick = false;
    for (let i = 0; i < 4; i++) { const q = on(this.at, k.axles[i >> 1], (i & 1 ? 0.5 : -0.5) * k.track), mu = Math.min(DRY, ROAD.mu?.(q.x, q.z) ?? DRY); u[i].mu = mu; u[i].drag = ROAD.drag?.(q.x, q.z) ?? 0.012; sum += mu / 4; slick ||= mu < SLICK; }
    if (slick && !this.slip) { this.slip = new Slip(k); this.slip.begin(this.v, this.steer); } else if (!slick && this.slip?.caught) this.slip = null; return sum;
  }
  /** On snow and ice. */
  private glide(dt: number, ask: Ask, feet: { pull: number; upto: number; coast: number; brake: number }, mu: number, solid: readonly Block[], people: readonly P[]) {
    const s = this.slip!, k = this.kind, p = this.at; s.v = this.v;
    /* The front wheels trail toward where the car goes, as on any car. With the thumb off, they catch a small slide by themselves; a big one needs steering. */ this.wheel(dt, ask.turn, Math.min(k.grip, mu * 9.81 * 1.9), this.v > 1 ? s.drift * LEAD : 0); /* A phone has no wheel to feel: with the thumb near the middle a spin dies down a little sooner. */ s.turn *= Math.exp(-(1 - Math.min(1, 2 * Math.abs(ask.turn))) * CALM * dt); /* Far round and still fast, the tail is slower to come round the rest of the way: there is time for the thumb to catch it. */ { const wide = Math.atan2(s.side, Math.abs(s.v)), late = Math.max(0, Math.min(1, (Math.abs(wide) - 0.5) / 0.4)) * Math.max(0, Math.min(1, (Math.hypot(s.v, s.side) / k.top - 0.25) / 0.2)); if (wide * s.turn < 0) s.turn *= Math.exp(-late * 4 * dt); }
    // For people it brakes by itself, whichever way it slides.
    const fast = Math.hypot(s.v, s.side), way = Math.sign(s.v || ask.go), safe = room({ ...k, w: k.w + (Math.abs(s.side) > 0.5 ? k.l * 0.5 : 0) }, { ...p, yaw: fast > 0.5 ? p.yaw + (way < 0 ? -1 : 1) * Math.atan2(s.side, Math.abs(s.v)) : p.yaw }, way, fast, Math.min(k.brake, mu * 9.81), people); this.shy = fast > safe; if (this.shy) { const q = safe / fast; s.v *= q; s.side *= q; s.turn *= q; s.tread[0] *= q; s.tread[1] *= q; feet.pull = 0; feet.brake = k.brake; }
    const was = { ...p }; let far = 0; s.step(dt, { ...feet, steer: this.steer }, this.under, (a, l, t) => { const h = heading(p.yaw); p.x += h.x * a + h.z * l; p.z += h.z * a - h.x * l; p.yaw = wrap(p.yaw + t); far += Math.hypot(a, l) + Math.abs(t) * k.l / 2; if (far > 0.05) { this.knock(far / Math.max(0.5, fast), solid, was, s); far = 0; Object.assign(was, p); } }); if (far) this.knock(dt, solid, was, s);
    /* Nearly still, and nobody asks for anything. */ if (!feet.pull && Math.hypot(s.v, s.side) < 0.04) { s.v = s.side = s.turn = 0; s.tread.fill(0); } this.v = s.v;
  }
  /** How hard it goes round the bend, to the left, m/s². */ get bend() { return this.slip ? this.slip.pull : this.v * this.v * Math.tan(this.steer) / (this.kind.axles[0] - this.kind.axles[1]); }
  /** Seconds since it last touched something: scraping along is one knock, not one a frame. */ private apart = 9;
  private move(dt: number, base: number, solid: readonly Block[]) {
    const k = this.kind, p = this.at, was = { ...p }, r = on(p, k.axles[1]), f = heading(p.yaw), d = this.v * dt; r.x += f.x * d; r.z += f.z * d; p.yaw = wrap(p.yaw + d * Math.tan(this.steer) / base); { const q = on({ ...r, yaw: p.yaw }, -k.axles[1]); p.x = q.x; p.z = q.z; }
    this.knock(dt, solid, was);
  }
  /** Out of whatever is solid. `was` is where it stood before the last move. */
  private knock(dt: number, solid: readonly Block[], was: Pose, s: Slip | null = null) {
    const k = this.kind, p = this.at; this.apart += dt; let out = 0; for (let i = 0; i < 5; i++) {
      const me = outline(k, p); let worst: ReturnType<typeof clash> = null, of: Block | null = null; for (const b of solid) { const c = clash(me, b); if (c && (!worst || c.d > worst.d)) { worst = c; of = b; } } if (!worst) return;
      const h = heading(p.yaw); if (s) { /* Sliding, it loses what goes into the wall, keeps most of what goes along it, and the end that hit is turned away. */ const X = h.x * s.v + h.z * s.side, Z = h.z * s.v - h.x * s.side, n = X * worst.x + Z * worst.z; if (this.apart > 0.25 && -n > this.hit) { this.hit = -n; this.struck = of; } if (n < 0) { const a = X - worst.x * n * 1.1, b = Z - worst.z * n * 1.1; s.v = (a * h.x + b * h.z) * 0.98; s.side = (a * h.z - b * h.x) * 0.98; s.turn *= 0.6; } p.x += worst.x * (worst.d + 0.002); p.z += worst.z * (worst.d + 0.002); out += worst.d; this.apart = 0; if (out > 0.4) break; continue; }
      const into = Math.max(0, -(worst.x * h.x + worst.z * h.z) * Math.sign(this.v)), bump = Math.abs(this.v) * into; if (this.apart > 0.25 && bump > this.hit) { this.hit = bump; this.struck = of; }
      /* Head on it stops. At a slant it scrapes along, and the wall turns it. */ if (!i) { if (into > 0.75) this.v *= 1 - into; else { this.v *= Math.exp(-into * 5 * dt); p.yaw = wrap(p.yaw + Math.sign((-Math.sin(p.yaw) * worst.x - Math.cos(p.yaw) * worst.z) * this.v) * Math.abs(this.v) * into * dt * 0.6); } } p.x += worst.x * (worst.d + 0.002); p.z += worst.z * (worst.d + 0.002); out += worst.d; this.apart = 0; if (out > 0.4) break;
    }
    /* Wedged between two things: back to where it was. */ Object.assign(p, was); this.v = 0; if (s) { s.v = s.side = s.turn = 0; s.tread.fill(0); }
  }
}

/** Where to step off: beside the driver on the left if there is room, then the right, then behind and ahead. `free` says whether a person fits. */
export function doorstep(k: Kind, p: Pose, free: (p: P) => boolean, driver = 0): P | null {
  for (const room of [0.55, 0.4, 0.9]) for (const q of [on(p, driver, -k.w / 2 - room), on(p, driver, k.w / 2 + room), on(p, -k.l / 4, -k.w / 2 - room), on(p, -k.l / 4, k.w / 2 + room), on(p, -k.l / 2 - room), on(p, k.l / 2 + room)]) if (free(q)) return q; return null;
}
/** Does it stand on ground that a job needs? The areas are in the airport's frame. */
export const blocks = (r: Ride, busy: readonly { x0: number; x1: number; z0: number; z1: number }[]) => busy.some(a => outline(r.kind, r.at, 1).pts.some(p => p.x > a.x0 && p.x < a.x1 && p.z > a.z0 && p.z < a.z1) || r.at.x > a.x0 && r.at.x < a.x1 && r.at.z > a.z0 && r.at.z < a.z1);
/** While the job goes on, what has been left somewhere is as solid for it as a mast. Where things are kept nobody tows. `at` is the airport's zero in the towing frame. */
export function solidify(world: TowWorld, at: P) { soften(world); for (const r of RIDES.values()) if (!isHome(r)) world.addObstacle({ name: r.kind.name, x: r.at.x + at.x, z: r.at.z + at.z, yaw: r.at.yaw, w: r.kind.l - 0.06, d: r.kind.w - 0.06, h: r.kind.h, unseen: true }); }
/** Not any more: somebody is about to drive it, or it has been put back. */
export function soften(world: TowWorld) { for (const r of RIDES.values()) if (world.obstacles.some(o => o.name === r.kind.name)) world.removeObstacle(r.kind.name); }
let left: [string, Pose][] = [];
/** Remember where everything has been left, for a job that is set up again around the player: they saw it stand there. */
export function stay() { left = [...RIDES.values()].filter(r => !isHome(r)).map(r => [r.id, { ...r.at }]); }
/** Put it back there, all but what would now stand in something. `loose` is called before a tug is moved. Once only. */
export function resume(solid: readonly Block[], loose: () => void) {
  for (const [id, at] of left.splice(0)) { const r = RIDES.get(id); if (!r) continue; const o = outline(r.kind, at, 0.3); if (solid.some(b => !b.ride && clash(o, b)) || [...RIDES.values()].some(q => q !== r && clash(o, outline(q.kind, q.at)))) continue; if (r.style) loose(); park(r, at); }
}
