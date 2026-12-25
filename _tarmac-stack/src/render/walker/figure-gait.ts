import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), TAU = Math.PI * 2;
/** One boot. While it carries weight it stays where it landed in the world, so it cannot skate. */
export interface Foot { side: 1 | -1; /** World place under the ankle, for a boot that stands flat. */ x: number; z: number; yaw: number; /** 0 planted, up to 1 through the air. */ swing: number; /** Of the ball while the heel is up, of the heel while the toes are up. */ lift: number; /** Heel up is positive, radians. */ pitch: number; fromX: number; fromZ: number; fromYaw: number; air: boolean; /** Share of the body's weight on it. */ load: number; /** How far the knee over it gives, radians. */ knee: number; /** How many times it has come down. */ steps: number }
/** How somebody walks: 1 is like most people. */
export interface Manner { /** Length of the steps. */ step: number; arms: number; /** Side to side, in the hips. */ sway: number; /** Between the feet. */ wide: number; /** Toes turned out, radians. */ out: number; /** Old bones, 0 to 1: short steps, and knees that never quite straighten. */ stiff: number }
const PLAIN: Manner = { step: 1, arms: 1, sway: 1, wide: 1, out: 0.10, stiff: 0 };
/** Above this speed a leg of average length breaks into a jog, m/s. A real one does at about 2. */ export const JOG = 2.05;
/**
 * Steps from how the body really moves, whichever way it faces. The hips turn part of the way towards the walk
 * and the chest stays on the driver, as people do when they walk along a wing and watch the tug.
 * The timing and the bend of the joints follow the curves of ordinary gait measurements: heel first, the knee gives a little under
 * the weight, the heel comes up before the other foot lands, and the hips ride highest over the standing leg.
 */
export class Gait {
  readonly feet: Foot[] = ([1, -1] as const).map(side => ({ side, x: 0, z: 0, yaw: 0, swing: 0, lift: 0, pitch: 0, fromX: 0, fromZ: 0, fromYaw: 0, air: false, load: 0.5, knee: 0, steps: 0 }));
  /** Ground velocity in the world, smoothed. */ vx = 0; vz = 0; v = 0; /** 0 when the right heel comes down, 0.5 when the left one does. */ phase = 0; /** Hips against the figure's own heading. */ hip = 0; /** 0 standing, 1 walking. */ go = 0; /** 0 walking, 1 jogging. */ run = 0; back = false; /** How far ahead of the hips a heel comes down, metres, and how far its toes are up then. */ reach = 0; heel = 0; readonly manner: Manner;
  private x = NaN; private z = 0; private settle = 0; private jog = false;
  /** `leg` is the length from hip to ankle, metres. */
  constructor(phase: number, private leg = 0.86, manner: Partial<Manner> = {}) { this.phase = phase; this.manner = { ...PLAIN, ...manner }; }
  /** The next update starts afresh wherever the body then is. */
  forget() { this.x = NaN; this.sunk = this.sinking = 0; }
  /** `y` lowered as far as the legs need while somebody sets off, turns or stops. It comes and goes gently, so the body never drops or pops up. */
  sink(y: number, legs: Leg[], leg: number, dt: number) { const o = over(y, this, legs, leg), d = this.sunk - o, w = 20, j = this.sinking + w * d, e = Math.exp(-w * dt); this.sunk = o + (d + j * dt) * e; this.sinking = (this.sinking - w * j * dt) * e; return y - this.sunk; }
  private sunk = 0; private sinking = 0;
  /** The bones of a stride, for the hips and the shoulders: radians, and metres to the right and ahead. `arm` is how far the right shoulder swings the arm forward. */
  get stride() {
    const { manner: m, go, run, v } = this, ph = this.phase * TAU, big = clamp(v / 1.3, 0.35, 1.5) * go, k = this.back ? -1 : 1, tame = 1 - 0.5 * m.stiff;
    return { turn: Math.cos(ph - 0.1) * k * tame * (0.095 + 0.03 * run) * big, list: Math.sin(ph + 0.35) * m.sway * (0.062 + 0.01 * run) * Math.min(1, big), sway: Math.sin(ph - 0.25) * m.sway * mix(0.027, 0.012, run) * go * (1 + 0.5 * m.stiff), surge: Math.sin(ph * 2 + 0.6) * 0.008 * big, arm: -Math.cos(ph - 0.3) * k * m.arms * tame * mix(0.14 + 0.19 * Math.min(v, 1.7), 0.46, run) * go };
  }
  private home(f: Foot, x: number, z: number, h: number, wide: number) { return { x: x + Math.sin(h) * f.side * wide, z: z + Math.cos(h) * f.side * wide }; }
  update(dt: number, x: number, z: number, yaw: number, run: boolean, ice: boolean) {
    const m = this.manner; if (!(Math.hypot(x - this.x, z - this.z) < 1)) { this.x = x; this.z = z; this.vx = this.vz = this.v = this.hip = 0; this.settle = 0; for (const f of this.feet) { const h = this.home(f, x, z, yaw, ice ? 0.155 : 0.115); f.x = h.x; f.z = h.z; f.yaw = yaw - f.side * m.out; f.swing = f.lift = f.pitch = f.knee = 0; f.load = 0.5; f.air = false; } }
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), k = 1 - Math.exp(-14 * dt); this.x = x; this.z = z; if (dt <= 0) return;
    this.vx += (dx / dt - this.vx) * k; this.vz += (dz / dt - this.vz) * k; const v = this.v = Math.hypot(this.vx, this.vz), size = this.leg / 0.86, pace = v / Math.sqrt(size); this.jog = !ice && (pace > (this.jog ? JOG - 0.25 : JOG) || run && v > 1.5);
    this.run += ((this.jog ? 1 : 0) - this.run) * (1 - Math.exp(-6 * dt)); this.go += (clamp((v - 0.05) / 0.45, 0, 1) - this.go) * (1 - Math.exp(-9 * dt)); const r = this.run, wide = mix(ice ? 0.155 : 0.115, ice ? 0.12 : mix(0.066, 0.045, r), this.go) * size * m.wide;
    // Which way the walk goes, seen from the figure. Past square-on he backs up instead.
    const way = v > 0.08 ? wrap(Math.atan2(-this.vz, this.vx) - yaw) : 0; if (Math.abs(way) > 1.95) this.back = true; else if (Math.abs(way) < 1.5) this.back = false; const turn = this.back ? wrap(way + Math.PI) : way, want = v > 0.12 ? clamp(turn, -1.05, 1.05) : 0;
    this.hip += (want - this.hip) * (1 - Math.exp(-5 * dt)); const h = yaw + this.hip, off = Math.abs(Math.sin(wrap(way - this.hip)));
    // Faster means longer steps and quicker ones, about half of each. Short flat steps on ice; shorter ones sideways and backwards.
    const step = 0.72 * size * (Math.max(pace, 0.1) / 1.3) ** 0.42 * m.step * (1 - 0.24 * m.stiff) * (ice ? 0.6 : 1) * (1 - 0.35 * off) * (this.back ? 0.8 : 1), duty = ice ? 0.68 : mix(clamp(0.655 - 0.035 * v, 0.585, 0.65), 0.42, r), both = Math.max(0.05, duty - 0.5), cycle = step * 2;
    const astray = (f: Foot) => { const q = this.home(f, x, z, h, wide); return Math.hypot(q.x - f.x, q.z - f.z) + 0.25 * Math.abs(wrap(h - f.side * m.out - f.yaw)); }, was = this.settle; if (this.feet.some(f => !f.air && astray(f) > 0.13)) this.settle = 0.5; else this.settle = Math.max(0, this.settle - dt);
    const up = this.feet.some(f => f.air), busy = v > 0.12 || this.settle > 0 || up;
    // Setting off, the foot that is furthest behind goes first.
    if (busy && !up && this.go < 0.12 && !this.still && was <= 0) { const [a, b] = this.feet, far = (f: Foot) => (v > 0.05 ? (x - f.x) * this.vx + (z - f.z) * this.vz : astray(f)), f = far(a) >= far(b) ? a : b; this.phase = (duty - 0.02 + (f.side > 0 ? 0 : 0.5)) % 1; this.first = 2; } this.still = busy;
    /* A foot that is left far behind while somebody picks up speed is fetched sooner, or they would lunge. */ const trail = Math.max(0.5, duty * cycle * mix(0.60, 0.67, r) / this.leg + 0.02), left = Math.max(0, ...this.feet.map(f => (f.air ? 0 : (Math.hypot(x - f.x, z - f.z) - d) / this.leg - trail)));
    const rate = busy ? 30 * left * left + Math.max(d / dt / cycle, this.first ? 0.7 + 0.2 * this.first : mix(1.1, 0.48, clamp((v - 0.1) / 0.3, 0, 1))) : 0; this.phase = (this.phase + rate * dt) % 1;
    const fast = clamp((v - 0.1) / 1.0, 0, 1) * (1 - 0.35 * m.stiff) * (ice ? 0.12 : 1), flat = this.back ? 0.35 : 1, heel = 0.34 * fast * flat * (1 - r * 0.75), toe = (0.45 + 0.6 * fast) * Math.min(1, fast * 3) * (this.back ? 0.5 : 1) * (1 + 0.12 * r), hold = duty / Math.max(rate, 0.45), away = (1 - duty) / Math.max(rate, 0.45), soon = 1 - Math.exp(-45 * dt), ahead = mix(0.40, 0.33, r); const slow = 1 - Math.exp(-8 * dt); this.reach += (v * hold * ahead - this.reach) * slow; this.heel += (heel - this.heel) * slow;
    for (const f of this.feet) {
      const p = (this.phase + (f.side > 0 ? 0 : 0.5)) % 1;
      if (p < duty || !busy) {
        if (f.air) { f.air = false; f.swing = 0; f.lift = 0; f.steps++; this.first = Math.max(0, this.first - 1); }
        // Heel first, then flat, then up on the ball of the foot.
        const s = p / duty, on = busy ? -heel * (1 - ease(s / 0.15)) + toe * clamp((s - 0.52) / 0.48, 0, 1) ** 1.4 : 0; f.pitch += (on - f.pitch) * soon;
        const load = busy ? Math.min(ease(p / both), ease((duty - p) / both)) : 0.5; f.load += (load - f.load) * soon;
        const give = 0.05 + 0.22 * m.stiff + (ice ? 0.16 : 0) + fast * (0.27 * Math.sin(Math.PI * clamp(s / 0.5, 0, 1) ** 0.8) + 0.24 * ease((s - 0.6) / 0.4)); f.knee += ((busy ? mix(give, 0.30 + 0.42 * Math.sin(Math.PI * s), r) : 0.03) * Math.max(this.go, 0.2) - f.knee) * soon;
      } else {
        const s = (p - duty) / (1 - duty); if (!f.air) { f.air = true; f.fromX = f.x; f.fromZ = f.z; f.fromYaw = f.yaw; } f.load = 0;
        const lead = (1 - s) * away + hold * ahead, q = this.home(f, x + this.vx * lead, z + this.vz * lead, h, wide), e = ease(s), hop = Math.sin(Math.PI * s);
        f.swing = s; f.x = f.fromX + (q.x - f.fromX) * e; f.z = f.fromZ + (q.z - f.fromZ) * e; f.yaw = f.fromYaw + wrap(h - f.side * m.out - f.fromYaw) * e;
        // The toes clear the ground by a finger's width at the narrowest.
        f.lift = ice ? 0.025 * hop : (0.05 + 0.012 * fast) * s * (1 - s) ** 2 * 6.75 * (1 - 0.35 * m.stiff) + 0.012 * hop + 0.03 * r * hop;
        f.pitch = toe * (1 - ease((s - 0.06) / mix(0.62, 0.78, r))) - heel * ease((s - 0.6) / 0.38) + 0.30 * r * Math.sin(Math.PI * clamp(s / 0.7, 0, 1));
      }
    }
  }
  private still = false; /** The first two steps are quick ones. */ private first = 0;
}
/** A shoe about its ankle, metres: how high the joint is, how far ahead the ball lies and how far back the heel. */ export interface Shoe { up: number; ball: number; heel: number }
const BOOT: Shoe = { up: 0.095, ball: 0.13, heel: 0.075 };
/** Ankle joint above the sole's place, for a boot pitched about its ball or its heel. */
export function ankle(pitch: number, out = V(), { up, ball, heel }: Shoe = BOOT) { const px = pitch > 0 ? ball : -heel, py = 0.012, ax = -px, ay = up - py, c = Math.cos(pitch), s = Math.sin(pitch); return out.set(px + ax * c + ay * s, py - ax * s + ay * c, 0); }
/** How far hips at height `y` are above where every leg that carries weight reaches the ground, metres. */
export function over(y: number, g: Pick<Gait, 'feet'>, legs: Leg[], leg: number) { let o = 0; g.feet.forEach((f, i) => { const { flat, foot, drop } = legs[i]; if (!f.air) o = Math.max(o, (y - foot - drop - Math.sqrt(Math.max(0.04, leg * leg - flat * flat))) * ease((f.load - 0.3) / 0.6)); }); return o; }
/** `flat` is the distance on the ground between a hip joint and its ankle, `foot` the height of that ankle, `drop` how far that hip lies below the middle. */ export interface Leg { flat: number; foot: number; drop: number }
/** The height of the hips over a stride: one smooth wave for each step, lowest just after a heel comes down as far ahead as the leg reaches, highest over the standing leg. */
export function ride(g: Pick<Gait, 'feet' | 'phase' | 'run' | 'reach' | 'heel' | 'manner'>, legs: Leg[], leg: number, up = BOOT.up) {
  const drop = legs.reduce((s, l) => s + l.drop, 0) / 2, tall = leg * Math.cos(0.11 + 0.11 * g.manner.stiff), high = up + tall, low = Math.min(high - 0.006, up + 0.045 * g.heel + Math.sqrt(Math.max(0.04, (leg * 0.996) ** 2 - (g.reach * 0.86) ** 2)));
  /* In a jog the body falls on to the leg and is thrown off it again. */ const walk = mix(low, high, 0.5 - 0.5 * Math.cos((g.phase - 0.045) * 2 * TAU)), jog = up + leg * 0.928 - 0.026 * Math.cos((g.phase * 2 - 0.42) * TAU);
  return mix(walk, jog, g.run) + drop;
}
