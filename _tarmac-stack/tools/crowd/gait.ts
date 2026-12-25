import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (t: number) => t * t * (3 - 2 * t);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** One boot. While it carries weight it stays where it landed in the world, so it cannot skate. */
export interface Foot { side: 1 | -1; /** World place under the ankle. */ x: number; z: number; yaw: number; /** 0 planted, up to 1 through the air. */ swing: number; lift: number; /** Heel up is positive, radians. */ pitch: number; fromX: number; fromZ: number; fromYaw: number; air: boolean }
/**
 * Steps from how the body really moves, whichever way it faces. The hips turn part of the way towards the walk
 * and the chest stays on the driver, as people do when they walk along a wing and watch the tug.
 */
export class Gait {
  readonly feet: Foot[] = ([1, -1] as const).map(side => ({ side, x: 0, z: 0, yaw: 0, swing: 0, lift: 0, pitch: 0, fromX: 0, fromZ: 0, fromYaw: 0, air: false }));
  /** Ground velocity in the world, smoothed. */ vx = 0; vz = 0; v = 0; phase = 0; /** Hips against the figure's own heading. */ hip = 0; /** 0 standing, 1 walking. */ go = 0; run = 0; back = false;
  private x = NaN; private z = 0; private yaw = 0; private settle = 0;
  constructor(phase: number) { this.phase = phase; }
  /** The next update starts afresh wherever the body then is. */
  forget() { this.x = NaN; }
  private home(f: Foot, x: number, z: number, h: number, wide: number) { return { x: x + Math.sin(h) * f.side * wide, z: z + Math.cos(h) * f.side * wide }; }
  update(dt: number, x: number, z: number, yaw: number, run: boolean, ice: boolean) {
    const wide = ice ? 0.155 : 0.115;
    if (!(Math.hypot(x - this.x, z - this.z) < 1)) { this.x = x; this.z = z; this.yaw = yaw; this.vx = this.vz = this.v = this.hip = 0; for (const f of this.feet) { const h = this.home(f, x, z, yaw, wide); f.x = h.x; f.z = h.z; f.yaw = yaw - f.side * 0.13; f.swing = f.lift = f.pitch = 0; f.air = false; } }
    const dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), k = 1 - Math.exp(-10 * dt); this.x = x; this.z = z; this.yaw = yaw; if (dt <= 0) return;
    this.vx += (dx / dt - this.vx) * k; this.vz += (dz / dt - this.vz) * k; const v = this.v = Math.hypot(this.vx, this.vz); this.run += ((run && v > 0.5 ? 1 : 0) - this.run) * (1 - Math.exp(-6 * dt)); this.go += (clamp(v / 0.5, 0, 1) - this.go) * (1 - Math.exp(-8 * dt));
    // Which way the walk goes, seen from the figure. Past square-on he backs up instead.
    const way = v > 0.08 ? wrap(Math.atan2(-this.vz, this.vx) - yaw) : 0; if (Math.abs(way) > 1.95) this.back = true; else if (Math.abs(way) < 1.5) this.back = false; const turn = this.back ? wrap(way + Math.PI) : way, want = v > 0.12 ? clamp(turn, -1.05, 1.05) : 0;
    this.hip += (want - this.hip) * (1 - Math.exp(-5 * dt)); const h = yaw + this.hip, off = Math.abs(Math.sin(wrap(way - this.hip)));
    // Short flat steps on ice; shorter ones sideways and backwards.
    const step = (0.36 + 0.29 * v) * (ice ? 0.58 : 1) * (1 - 0.35 * off) * (this.back ? 0.8 : 1) * (1 + 0.12 * this.run), duty = ice ? 0.66 : 0.6 - 0.14 * this.run, cycle = step * 2;
    const lost = this.feet.some(f => { const q = this.home(f, x, z, h, wide); return !f.air && (Math.hypot(q.x - f.x, q.z - f.z) > 0.11 || Math.abs(wrap(h - f.yaw)) > 0.4); }); this.settle = lost ? 0.5 : Math.max(0, this.settle - dt);
    const busy = v > 0.12 || this.settle > 0 || this.feet.some(f => f.air), rate = busy ? Math.max(d / dt / cycle, v > 0.5 ? 0.6 : 1.05) : 0; this.phase = (this.phase + rate * dt) % 1;
    for (const f of this.feet) {
      const p = (this.phase + (f.side > 0 ? 0 : 0.5)) % 1, hold = duty / Math.max(rate, 0.6), away = (1 - duty) / Math.max(rate, 0.6);
      if (p < duty || !busy) {
        if (f.air) { f.air = false; f.swing = 0; f.lift = 0; }
        // Heel first, then flat, then up on the ball of the foot.
        const s = p / duty, fast = clamp((v - 0.35) / 0.8, 0, 1) * (ice ? 0.12 : 1) * (this.back ? 0.3 : 1), heel = -0.32 * Math.max(0, 1 - s / 0.18) * fast * (1 - this.run * 0.7), toe = 0.62 * ease(clamp((s - 0.62) / 0.38, 0, 1)) * fast;
        f.pitch += ((busy ? heel + toe : 0) - f.pitch) * (1 - Math.exp(-22 * dt));
      } else {
        const s = (p - duty) / (1 - duty); if (!f.air) { f.air = true; f.fromX = f.x; f.fromZ = f.z; f.fromYaw = f.yaw; }
        const lead = (1 - s) * away + hold * 0.5, q = this.home(f, x + this.vx * lead, z + this.vz * lead, h, wide), e = ease(clamp(s * 1.04, 0, 1)), a = clamp(v / 1.2, 0.25, 1), fast = clamp((v - 0.35) / 0.8, 0, 1);
        f.swing = s; f.x = f.fromX + (q.x - f.fromX) * e; f.z = f.fromZ + (q.z - f.fromZ) * e; f.yaw = f.fromYaw + wrap(h - f.side * 0.13 - f.fromYaw) * e;
        f.lift = Math.sin(Math.PI * Math.min(1, s * 1.05)) ** 1 * (ice ? 0.028 : (0.05 + 0.05 * this.run) * a + 0.015) + Math.sin(Math.PI * s) * (1 - s) * this.run * 0.16;
        const up = 0.62 * (1 - ease(clamp(s / 0.55, 0, 1))) + this.run * 0.7 * Math.sin(Math.PI * clamp(s * 1.3, 0, 1)), down = -0.32 * ease(clamp((s - 0.55) / 0.45, 0, 1)); f.pitch = (up + down * (1 - this.run * 0.7)) * fast * (ice ? 0.12 : 1) * (this.back ? 0.3 : 1);
      }
    }
  }
}
/** Ankle joint above the sole's place, for a boot pitched about its ball or its heel. */
export function ankle(pitch: number, out = V()) { const px = pitch > 0 ? 0.13 : -0.075, py = 0.012, ax = -px, ay = 0.095 - py, c = Math.cos(pitch), s = Math.sin(pitch); return out.set(px + ax * c + ay * s, py - ax * s + ay * c, 0); }
