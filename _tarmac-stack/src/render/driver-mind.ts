import * as THREE from 'three';
import type { Mood } from './driver.ts';

/** What is going on around the driver. Points are in the driver's frame: +X ahead, +Y up, +Z right, metres. */
export interface Scene {
  /** Road wheel angle, radians, positive left. */ steer: number; /** Pedal, -1..1, sign is direction. */ drive: number; /** Forward speed, m/s. */ speed: number; /** 0..1 */ brake: number;
  /** Nose gear or tow rings: whatever is being lined up or towed by. */ nose?: THREE.Vector3; tipL?: THREE.Vector3; tipR?: THREE.Vector3; tail?: THREE.Vector3;
  /** Where the job ends: the parking box or the stand. */ goal?: THREE.Vector3;
  /** Closest thing that could be hit, and how far off it is. */ danger?: THREE.Vector3; gap?: number;
  /** Close work, bringing the rings together. */ hooking?: boolean; hooked?: boolean;
}
export interface Intent { point: THREE.Vector3; mood: Mood; /** Head speed, 1 is normal. */ quick: number; lean: number; tilt: number; cross: number }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Decides where to look next: mostly where the tug is going, with checks on the nose gear, wingtips and tail. */
export class Mind {
  /** What the driver is watching now. */ on = 'ahead'; private left = 0; private step = 0; private drift = V(); private driftAt = 0; private time = 0; private point = V(6, 0.5, 0); private hit = 9;
  private out: Intent = { point: this.point, mood: 'calm', quick: 1, lean: 0, tilt: 0, cross: 0 };
  /** Something was hit: wince for a moment. */
  bump() { this.hit = 0; }
  private find(k: string, s: Scene): THREE.Vector3 | undefined {
    const far = s.speed < -0.05 || s.drive < -0.05 ? -1 : 1, a = s.steer;
    switch (k) { case 'nose': return s.nose; case 'left wingtip': return s.tipL; case 'right wingtip': return s.tipR; case 'tail': return s.tail; case 'goal': return s.goal; case 'gap': return s.danger; case 'camera': return undefined;
      // Along the curve the tug is about to drive.
      case 'path': return far > 0 ? V(7 * Math.cos(a * 0.9), 0.1, -7 * Math.sin(a * 0.9)) : V(-7 * Math.cos(a * 0.9), 0.1, (Math.abs(a) > 0.05 ? -Math.sign(a) : 1) * Math.max(2.4, 7 * Math.abs(Math.sin(a * 0.9)))); default: return V(9, 0.7, 0); }
  }
  update(dt: number, s: Scene, eye: THREE.Vector3): Intent {
    this.time += dt; this.left -= dt; this.hit += dt; const o = this.out, moving = Math.abs(s.speed) > 0.05 || Math.abs(s.drive) > 0.05, back = moving && (s.speed || s.drive) < 0, close = s.gap !== undefined && s.gap < 1.5 && !!s.danger;
    const plan: [string, number][] = s.hooking ? [['nose', 3.2], ['nose', 2.4], ['path', 0.6]] : !moving ? [['nose', 2.4], ['ahead', 2.2], ['left wingtip', 1.3], ['right wingtip', 1.3], ['goal', 1.6]]
      : back ? [['path', 2.4], ['nose', 1.1], ['path', 1.8], [s.steer > 0 ? 'right wingtip' : 'left wingtip', 1], ['nose', 0.9], [s.steer > 0 ? 'left wingtip' : 'right wingtip', 0.8]]
      : [['nose', 1.3], ['left wingtip', 0.9], ['path', 1.2], ['right wingtip', 0.9], ['tail', 0.8]];
    if (close && this.on !== 'gap' && this.on !== 'nose' && this.left < 1.2) this.left = 0;
    if (this.left <= 0) { for (let i = 0; i < plan.length; i++) { const [k, t] = close && this.on !== 'gap' ? (['gap', 1.7] as [string, number]) : plan[this.step++ % plan.length]; if (this.find(k, s) && k !== this.on) { this.on = k; this.left = t * (0.8 + 0.4 * Math.abs(Math.sin(this.time * 7.7))); break; } } if (this.left <= 0) this.left = 1; }
    const p = this.find(this.on, s) ?? V(9, 0.7, 0); this.driftAt -= dt; if (this.driftAt < 0) { this.driftAt = 0.35 + 0.6 * Math.abs(Math.sin(this.time * 31)); const d = p.distanceTo(eye) * 0.018; this.drift.set(0, Math.sin(this.time * 91) * d * 0.6, Math.sin(this.time * 57) * d); }
    this.point.copy(p).add(this.drift); o.cross = Math.min(0.06, 0.031 / Math.max(0.4, p.distanceTo(eye)));
    o.quick = close ? 1.7 : 1; const lean = s.hooking ? -0.2 : back && this.on === 'path' ? -0.03 : 0; o.lean += (lean - o.lean) * (1 - Math.exp(-3 * dt)); const tilt = this.on.includes('wingtip') ? 0.03 : 0; o.tilt += (tilt - o.tilt) * (1 - Math.exp(-4 * dt));
    o.mood = this.hit < 1.4 ? 'wince' : close && s.gap! < 0.8 ? 'worry' : s.hooking || close ? 'focus' : moving ? 'calm' : 'smile'; return o;
  }
}
