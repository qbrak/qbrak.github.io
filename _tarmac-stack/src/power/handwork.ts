import * as THREE from 'three';
import { heading, toWorld, wrap } from '../engine/index.ts';
import type { Sound } from '../game/sound.ts';
import type { PowerKit } from './kit.ts';
import type { Noise } from './noise.ts';
import type { End, Procedure } from './procedure.ts';
import { Panel, Slide } from './work.ts';

/** Where the eyes are and where they look. */ export interface Look { eye: THREE.Vector3; yaw: number; pitch: number }
interface Close { look(): Look; frame(dt: number): void; end(): void }
/** How far a chock starts from the tyre, how fast it slides, and the gap that still holds, metres. */ const CHOCK_FROM = 0.34, CHOCK_SPEED = 0.15, SNUG = 0.025;
/** Seconds of pushing on after the chock touches before it is jammed. */ const JAM = 0.35;
/** The plug: where it starts, where the pins start to grip, and its speed before and after that. */ const PLUG_FROM = 0.2, GRIP = 0.045, PLUG_FREE = 0.24, PLUG_STIFF = 0.032;
const ease = (t: number) => t * t * (3 - 2 * t), tall = () => innerWidth < innerHeight;

/**
 * The close-ups: pushing a chock to the tyre, the plug into its socket, and the generator's panel. Each brings its own card with one big button and moves the eyes there and back.
 * The game asks `frame` every frame where the eyes are. What was done is in the `Procedure`.
 */
export class Handwork {
  /** Chocks pushed too hard. */ jams = 0; slide: Slide | null = null; panel: Panel | null = null; private close: Close | null = null; private shown: Look = { eye: new THREE.Vector3(), yaw: 0, pitch: 0 }; private from: Look | null = null; private blend = 1; private seen = 0;
  constructor(readonly kit: PowerKit, readonly work: Procedure, private sound: Sound, private noise: Noise, private on: { /** A close-up starts. */ begin?(): void; /** The last one is over: draw things where they are now. */ end?(): void; /** The order was wrong. */ fault?(): void }) {}
  get busy() { return !!this.close; } get now() { return this.shown; }
  /** The eyes for this frame. `base` is where they are when nothing is being done. */
  frame(dt: number, base: Look): Look {
    this.close?.frame(dt); const to = this.close ? this.close.look() : base; if (this.blend < 1 && this.from) { this.blend = Math.min(1, this.blend + dt / 0.5); const e = ease(this.blend), a = this.from; this.shown = { eye: a.eye.clone().lerp(to.eye, e), yaw: a.yaw + wrap(to.yaw - a.yaw) * e, pitch: a.pitch + (to.pitch - a.pitch) * e }; } else this.shown = to; return this.shown;
  }
  /** Go straight to a view, without moving there. */ jump(l: Look) { this.shown = l; this.blend = 1; }
  /** Stop with whatever is being done. A half pushed chock or plug is not in. */
  end() { const c = this.close; if (!c) return; this.close = null; c.end(); this.slide?.close(); this.panel?.close(); this.slide = this.panel = null; this.ease(); this.on.end?.(); }

  private ease() { this.from = { eye: this.shown.eye.clone(), yaw: this.shown.yaw, pitch: this.shown.pitch }; this.blend = 0; }
  private begin(c: Close) { const on = !!this.close; this.ease(); this.close = c; if (!on) this.on.begin?.(); }
  /** With a phone on its side the card is at the right, so what matters has to stand left of the middle. */
  private view(eye: THREE.Vector3, at: THREE.Vector3): Look { const d = at.clone().sub(eye); return { eye, yaw: Math.atan2(-d.z, d.x) - (tall() || innerHeight > 560 ? 0 : 0.42), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)) }; }
  /** On a phone held upright the card takes the lower third, so what matters has to sit above the middle. */ private get lift() { return tall() ? 0.2 : 0.04; }
  private faults() { const n = this.work.faults.length; if (n > this.seen) this.on.fault?.(); this.seen = n; }

  /** Both chocks, starting with `e`: in when `set`, else out. `side` is where the person kneels, -1 left of the aircraft. */
  chock(e: End, set: boolean, side: -1 | 1, then?: () => void) {
    const { kit, work: w } = this, s = kit.jet.spec, k = e === 'front' ? 1 : -1, big = Math.max(1, s.gear.noseR / 0.23); let gap = set ? CHOCK_FROM : 0, press = 0, held = false, over = 0, done = false; const top = CHOCK_FROM * 1.12, at = (g: number, p: number) => (CHOCK_FROM - g + p * 0.08) / top; this.seen = w.faults.length; this.slide?.close();
    const ui = this.slide = new Slide({ title: `${e === 'front' ? 'Front' : 'Back'} chock`, text: set ? 'Hold to slide it in. Let go when it touches the tire.' : 'Hold to pull it out.', button: set ? 'Push' : 'Pull', good: set ? [at(SNUG, 0), at(0, JAM)] : [0.85, 1], over: set });
    const show = () => { kit.slide(e, gap); const m = kit.chocks[e === 'front' ? 'back' : 'front']; if (m.visible) { kit.chocks[e].updateMatrixWorld(true); kit.tie(); } ui.at = set ? at(gap, press) : gap / CHOCK_FROM; }, eye = kit.at(s.wheelbase + k * 0.75 * big, 0.82 * Math.min(1.2, big), side * 1.25 * big), look = kit.at(s.wheelbase + k * 0.14 * big, 0.1 * big - this.lift, 0);
    const next = () => { const other: End = e === 'front' ? 'back' : 'front'; if (w.chocks[other] !== set) this.chock(other, set, side, then); else { then?.(); this.end(); } };
    this.begin({ look: () => this.view(eye, look), end: () => {}, frame: dt => {
      if (done) { over -= dt; if (over <= 0) { done = false; next(); } return; } if (this.blend < 0.6) { show(); return; }
      if (ui.held) { const was = gap; if (set) { gap = Math.max(0, gap - CHOCK_SPEED * dt); if (!gap) press += dt; if (was > 0 && !gap) this.noise.rubber(); } else gap = Math.min(CHOCK_FROM, gap + CHOCK_SPEED * 1.7 * dt); if (Math.floor(was / 0.05) !== Math.floor(gap / 0.05)) this.noise.scrape(); if (press > JAM) ui.say('Too hard. Let go.', true); else if (set) ui.say(gap ? `${Math.ceil(gap * 100)} cm to the tire` : 'Touching. Let go.'); }
      if (held && !ui.held && set) { if (press > JAM) { this.jams++; gap = 0.1; press = 0; ui.say('Jammed. Nobody gets that out by hand. Set it again, softer.', true); this.noise.scrape(); } else if (gap <= SNUG) { w.setChock(e); done = true; over = 0.45; ui.say('Snug.'); this.sound.clunk(0.05); } else ui.say(`Still ${Math.ceil(gap * 100)} cm away. Push it up to the tire.`); }
      if (!set && gap >= CHOCK_FROM - 0.001) { w.pullChock(e); this.faults(); done = true; over = 0.25; ui.say('Out.'); } held = ui.held; show();
    } }); show();
  }
  /** The plug: in when `put`, else out. `then` runs once it is home or free. */
  plug(put: boolean, then?: () => void) {
    const { kit, work: w } = this, under = kit.o.socket?.out !== undefined, f = heading(kit.jet.pose.yaw), big = kit.o.plug ?? 1; let d = put ? PLUG_FROM : 0, held = false, done = false, over = 0; this.seen = w.faults.length; const ui = this.slide = new Slide({ title: put ? 'Plug in' : 'Pull the plug', text: put ? 'Hold until it is all the way home. It gets stiff at the end.' : 'Hold and pull it straight out.', button: put ? 'Push' : 'Pull', good: put ? [0.97, 1] : [0.9, 1], over: false });
    const eye = under ? kit.socket.clone().add(new THREE.Vector3(-f.x * 0.72, -0.42, -f.z * 0.72)) : kit.socket.clone().addScaledVector(new THREE.Vector3(kit.out.x, 0, kit.out.z).normalize(), 0.78 * big).add(new THREE.Vector3(-f.x * 0.42 * big, 0.2, -f.z * 0.42 * big)), look = kit.socket.clone().addScaledVector(kit.out, under ? 0.1 : 0.06).add(new THREE.Vector3(0, -this.lift * 0.8 * big, 0)); if (put) w.plug = 'hand'; if (eye.y > 1.8) eye.y = 1.8;
    this.begin({ look: () => this.view(eye, look), end: () => {}, frame: dt => {
      if (done) { over -= dt; if (over <= 0) this.end(); return; } if (this.blend >= 0.6) {
        if (ui.held) { const was = d; d = Math.min(PLUG_FROM, Math.max(0, d + (put ? -1 : 1) * (d < GRIP ? PLUG_STIFF : PLUG_FREE) * dt)); if (put && was >= GRIP && d < GRIP) { this.noise.scrape(); ui.say('The pins are in. Keep pushing.'); if (w.output) this.arc(); } if (!put && was < GRIP && d >= GRIP) this.noise.seat(); }
        else if (held) { if (put && d < GRIP) { d = GRIP - 0.001; ui.say('Not all the way in. The short pin has no contact yet.', true); } else if (!put && d < GRIP) { d = 0; ui.say('Still in. Keep pulling.', true); } }
        if (put && d <= 0) { if (w.plugIn()) this.arc(); this.faults(); this.noise.seat(); done = true; over = 0.5; ui.say('Home.'); then?.(); } else if (!put && d >= PLUG_FROM) { if (w.unplug()) this.arc(); this.faults(); done = true; over = 0.2; then?.(); }
      } held = ui.held; ui.at = put ? 1 - d / PLUG_FROM : d / PLUG_FROM; kit.seat(d);
    } }); kit.seat(d);
  }
  /** The generator's panel. `next` names the button that comes next. */
  switches(next: () => 'gen' | 'out' | 'shut' | '') {
    const w = this.work, c = this.kit.o.cart!.pose, p = (x: number, y: number) => { const q = toWorld({ x, z: 0 }, c); return new THREE.Vector3(q.x, y, q.z); }, eye = p(tall() ? -1.75 : -1.35, 1.6), look = p(-0.38, tall() ? 1.31 : 1.38); this.seen = w.faults.length;
    this.panel = new Panel(w, { generator: () => { this.noise.toggle(); if (w.generator === 'off') { this.sound.crank(); w.startGenerator(); } else w.stopGenerator(); this.faults(); }, power: () => { this.noise.toggle(); w.power(!w.output); this.sound.clunk(0.12); this.faults(); }, shut: () => this.end() });
    this.begin({ look: () => this.view(eye, look), end: () => {}, frame: () => { this.panel?.update(next()); this.kit.dials(w); } });
  }
  private arc() { this.kit.arc(); this.noise.arc(); }
}
