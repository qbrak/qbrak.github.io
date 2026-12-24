import { AIRCRAFT, clamp, patches, patchesAt, patchesHit, type Aircraft, type Door, type Pose, type TowWorld } from '../engine/index.ts';
import { DoorSound } from './door-sound.ts';
import type { Sound } from './sound.ts';

const tallest = (type: string) => Math.max(...patches(AIRCRAFT[type]).map(p => p.hi)), m = (v: number) => (v < 9.95 ? v.toFixed(1) : String(Math.round(v)));
/** Pace assumed for a rig that is not rolling yet, m/s. */ const CREEP = 0.8;

/** The hangar door of the job being played: its button, what the panel says about it, the crew's warning, and its sound. */
export class HangarDoor {
  private world: TowWorld | null = null; private noise: DoorSound; private shouted = -99; private told = -99; /** All parked, so the button may shut the door as well. */ private over = false; /** Bars that the crew took off because the door came down across them. */ private bars = new Set<string>(); private was = -1;
  constructor(sound: Sound, private button: HTMLButtonElement, private say: (t: string, s?: number, bad?: boolean) => void) {
    this.noise = new DoorSound(sound); button.onpointerdown = e => { if (e.button === 0) this.press(); }; button.onclick = e => { if (e.detail === 0) this.press(); };
  }
  get door(): Door | null { return this.world?.door ?? null; }
  begin(world: TowWorld) { /* The door of the last job may still have been moving. */ this.quiet(); this.world = world; this.bars.clear(); this.was = -1; this.shouted = -99; this.told = -99; this.over = false; this.show(false); }
  /** The button by the driver. During a job it only ever opens, so a stray tap cannot bring the door down in front of an aircraft. */
  press() { const d = this.door; if (!d || d.run) return; if (d.open < 1) d.move(1); else if (this.over) this.shut(this.say); this.show(this.over); }
  /** On foot, at the door: both ways. `say` puts a line on the walker's screen. */
  use(say: (t: string) => void) { const d = this.door; if (!d) return; if (d.run ? d.run < 0 : d.open < 1) d.move(1); else if (!d.run) this.shut(say); }
  private shut(say: (t: string) => void) { const q = this.door!.move(-1); if (q) say(`The door stays open: ${this.what(q)} in its way.`); }
  /** What the push buttons at the door offer to someone standing at `p`, or null when they are out of reach. */
  offer(p: { x: number; z: number }) { const d = this.door; if (!d || !d.buttons.some(b => Math.hypot(b.x - p.x, b.z - p.z) < 2.6)) return null; return d.run ? (d.run < 0 ? 'Open door' : null) : d.open < 1 ? 'Open door' : 'Close door'; }
  private what(id: string) { return id === 'tug' ? 'the tug is' : id === 'walker' ? 'you are' : `the ${this.world!.aircraft.find(a => a.id === id)?.spec.name ?? id} is`; }
  /** Every frame that the door may move. `far` is how far away the listener is. */
  tick(dt: number, eye: { x: number; z: number }) { const d = this.door; if (!d) return; d.tick(dt); if (d.open !== this.was) { this.was = d.open; this.clearBars(); } this.noise.update(d.spec.kind, d.pace, Math.max(0, Math.hypot(eye.x - d.spec.x, eye.z - d.spec.z) - d.spec.w / 4), dt); }
  /** A bar left on a parked aircraft may reach out past the doorway. The crew takes it off before the door goes through it, and puts it back once there is room. */
  private clearBars() { const w = this.world!, d = w.door!; for (const [id, b] of w.bars) { if (b.hooked || b.stowed && !this.bars.has(id)) continue; b.stowed = d.cuts(b.head, b.eye); if (b.stowed) this.bars.add(id); else this.bars.delete(id); } }
  /** Nothing moves for now. */ quiet() { const d = this.door; if (d) this.noise.update(d.spec.kind, 0, 99, 0); }
  /** A few times a second. */
  show(over: boolean) {
    this.over = over; const d = this.door, b = this.button; b.hidden = !d || d.open === 1 && !d.run && !over; if (!d) return; this.clearBars();
    const t = d.blocked ? 'Door waits' : d.run > 0 ? 'Opening' : d.run < 0 ? 'Closing' : d.open < 1 ? 'Open door' : 'Close door'; if (b.textContent !== t) b.textContent = t; b.disabled = !!d.run; b.classList.toggle('go', !d.run && !over); b.style.setProperty('--open', `${Math.round(d.open * 100)}%`); b.classList.toggle('moving', !!d.run);
    if (d.blocked && this.world!.time - this.told > 12) { this.told = this.world!.time; this.say(`The door waits: ${this.what(d.blocked)} in its way.`, 5, true); }
  }
  /** What to do about the door with this aircraft on the bar, or null when it fits through. */
  advice(a: Aircraft): string | null {
    const d = this.door; if (!d || d.open === 1 && !d.run) return null; if (d.blocked === a.id) return 'Pull it away from the door to give the door room.'; const wide = d.spec.kind === 'slide', need = wide ? a.spec.span + 0.6 : tallest(a.spec.id) + 0.15; if (d.gap >= need) return null;
    if (a.body.pos.z < d.spec.z) return null; return d.run > 0 ? 'The door is still opening.' : !d.run && d.open === 0 ? 'The hangar is shut. Tap Open door.' : wide ? `Door ${m(d.gap)} m wide. Wings are ${m(a.spec.span)} m.` : `Door ${m(d.gap)} m high. The tail is ${m(tallest(a.spec.id))} m.`;
  }
  /** Would an aircraft that comes to this place `s` seconds from now touch the door, or be in the way of the rest of its travel? */
  meets(a: Aircraft, pose: Pose, s: number) { const d = this.door; if (!d || d.open === 1 && d.spec.kind === 'lift') return false; const r = a.radius + d.spec.h; return Math.abs(pose.z - d.spec.z) < r && patchesHit(patchesAt(a.spec, pose), d.sweep(d.after(s)), 0.02); }
  /** The same for a point `metres` further along the way it is being driven. */
  ahead(a: Aircraft, pose: Pose, metres: number, speed: number) { return this.meets(a, pose, metres / Math.max(CREEP, Math.abs(speed))); }
  /** The crew looks past the wings. They shout while there is still room to stop, and not when the door will be out of the way in time. */
  watch(a: Aircraft) {
    const d = this.door, w = this.world; if (!d || !w || d.open === 1 && !d.run || a.speed < 0.12 || w.time - this.shouted < 7) return; const p = a.pose, v = a.body.vel, u = a.speed, look = 0.3 + u * 1.2 + u * u;
    for (let s = 0.25; s <= look + 0.24; s += 0.25) { const q = Math.min(s, look); if (!this.meets(a, { x: p.x + v.x / u * q, z: p.z + v.z / u * q, yaw: p.yaw }, clamp(q / u, 0, 9))) continue; this.shouted = w.time; this.say(d.open === 0 && !d.run ? d.spec.kind === 'lift' ? 'Stop! The door is shut, and it swings out.' : 'Stop! The door is shut.' : d.spec.kind === 'slide' ? `Stop! The door is only ${m(d.gap)} m wide so far.` : 'Stop! Leave the door room to swing up.', 4, true); return; }
  }
}
