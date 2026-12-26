import { CART, clamp, wrap, type Aircraft, type Obstacle, type TowWorld } from '../engine/index.ts';
import { WalkIn, outlines } from '../game/walk-in.ts';
import { Walkers, type Signal, type Walker } from '../game/walkers.ts';
import type { Arrival } from '../marshal/arrival.ts';
import type { TowScene } from '../render/scene.ts';
import type { Signs } from '../game/signs.ts';
import type { Sound } from '../game/sound.ts';
import type { Hand, RampCrew, Who } from './crew.ts';

type P = { x: number; z: number };
/** On their way out they pass in front of the wing, then go in by the terminal door. West, then east. */ const OUT: Record<-1 | 1, P[]> = { 1: [{ x: 12, z: -34 }, { x: -8, z: -43 }, { x: -9.5, z: -46.5 }], [-1]: [{ x: -14, z: -38 }, { x: -10.5, z: -43 }, { x: -9.5, z: -46.5 }] };
/** They wait at both sides of the last bend, clear of the wing that swings over it. East, then west. */ const MEET: [P, P] = [{ x: -14.5, z: 37 }, { x: 28.5, z: 33 }];
/** Frame and text of a window on a walker, and the ground behind the person. */ const COL: Record<Signal, [string, string]> = { idle: ['#5b615f', '#8d9694'], clear: ['#2f9e5b', '#9fc4ad'], slow: ['#ffc62b', '#5f5a48'], stop: ['#e0301e', '#f3d9d3'] };
const SAY = { wing: 'wing', tail: 'tail', body: 'nose', 'nose wheel': 'nose', tug: 'tug', ice: 'ice' };

/** Two people at the wingtips: they walk the airplane in with the marshaller, go inside, and come back out for the push. They look and signal. Stopping is up to the player. */
export class Wings {
  private crew: readonly Walker[] = []; private inn: WalkIn | null = null; private tow: Walkers | null = null; private stage: 'in' | 'off' | 'away' | 'push' | 'stay' = 'in'; private since = 0; private leg = [0, 0]; private tags: HTMLElement[] = []; /** Something for the radio, once. */ news = '';
  constructor(private world: TowWorld, private plane: Arrival, private scene: TowScene, private sound: Sound, private ui: HTMLElement, private ramp: RampCrew, private signs: Signs) {}
  /** Right after the scene has loaded. */
  show() { const m = this.plane.place(0, 0), w = this.inn = new WalkIn(this.plane.a.spec, { stand: { ...m, yaw: this.plane.plan.stand.yaw }, wait: MEET }, outlines([], this.things())); this.crew = w.walkers; }
  /** For whoever draws them. */ get hands(): Partial<Record<Who, Hand>> { const [a, b] = this.crew; return { ...(a && a.x < 999 ? { left: a } : {}), ...(b && b.x < 999 ? { right: b } : {}) }; }
  /** For their tracks. */ get feet() { return this.crew.filter(m => m.x < 999).map((m, i) => ({ key: `wing${i}`, x: m.x, z: m.z })); }
  /** What stands on the ramp, the machine that is driven too. */
  private things(): Obstacle[] { const w = this.world, t = w.tug, c = w.aircraft.find(a => a.spec === CART); return [...w.obstacles, ...w.standing, { name: 'pushback tug', x: t.body.pos.x, z: t.body.pos.z, yaw: t.body.yaw, w: t.spec.length, d: t.spec.width, h: t.spec.height }, ...(c ? [{ name: 'power cart', x: c.pose.x, z: c.pose.z, yaw: c.pose.yaw, w: CART.length, d: CART.span, h: CART.height }] : [])]; }
  /** Once a frame, after the world has moved. `ask` is the lever of the pushback tug. */
  update(dt: number, ship: Aircraft, ask: number, gone: boolean) {
    if (dt <= 0) return; this.since += dt; const p = this.plane, h = this.world.hooked;
    if (this.stage === 'in') {
      const w = this.inn!, n = w.calls.length; w.update({ spec: ship.spec, pose: ship.pose, speed: p.speed, steer: ship.steer, slowing: p.pilot.p.brake * 0.8 }, p.spot, dt); if (w.whistle) this.sound.whistle(true);
      if (w.calls.length > n) { const c = w.calls[n]; this.news = `Stop, stop! ${c.side < 0 ? 'Left' : 'Right'} ${SAY[c.why]}${c.what ? `, ${c.what}` : ''}.`; }
      if (p.parked) { this.go('off'); for (const m of this.crew) { m.signal = 'idle'; m.held = 0; m.why = null; } }
    } else if (this.stage === 'off') { let left = 0; if (this.since > 3) this.crew.forEach((m, i) => { if (this.stroll(m, i, dt)) left++; }); else left = 2; for (const m of this.crew) m.held += dt; if (!left) { this.go('away'); this.crew = []; } }
    else if (this.stage === 'away') { if (h?.aircraft === ship) { const t = this.tow = new Walkers(); t.place(this.world, ship); this.crew = t.walkers; this.go('push'); } }
    else if (this.stage === 'push') { const t = this.tow!; t.update(this.world, h?.aircraft === ship ? h : null, dt, ask); if (t.whistle) this.sound.whistle(t.whistle === 'long'); if (gone) { this.go('stay'); for (const m of this.crew) { m.signal = 'idle'; m.held = 0; m.speed = 0; } } }
    else for (const m of this.crew) { m.held += dt; const to = Math.atan2(-(ship.pose.z - m.z), ship.pose.x - m.x); m.yaw = wrap(m.yaw + clamp(wrap(to - m.yaw), -1.5 * dt, 1.5 * dt)); }
  }
  private go(s: typeof this.stage) { this.stage = s; this.since = 0; }
  /** One walks along the way out. False once inside. */
  private stroll(m: Walker, i: number, dt: number) {
    const way = OUT[m.side], q = way[this.leg[i]]; if (!q) return false; const dx = q.x - m.x, dz = q.z - m.z, d = Math.hypot(dx, dz); if (d < 0.6) { if (++this.leg[i] === way.length) { m.x = 5000; m.speed = 0; return false; } return true; }
    m.speed += clamp(1.45 - m.speed, -3 * dt, 1.5 * dt); m.yaw = wrap(m.yaw + clamp(wrap(Math.atan2(-dz, dx) - m.yaw), -2.6 * dt, 2.6 * dt)); m.x += dx / d * m.speed * dt; m.z += dz / d * m.speed * dt; return true;
  }
  /** Windows on both of them while the player marshals or pushes, because they stand outside the picture for most of the way. */
  windows(on: boolean): TowScene['insets'] {
    const here = on && this.ramp.here && this.crew.length === 2, show = here && this.stage === 'in', at = (i: number) => ({ x: this.crew[i].x, z: this.crew[i].z, yaw: this.ramp.facing(i ? 'right' : 'left') });
    /* On the tug they are where they are in every other job. */ const tug = this.signs.draw(this.crew, this.scene, here && this.stage === 'push').map(q => ({ ...q, at: at(q.who) })); if (!this.tags.length) { if (!show) return tug; this.tags = [0, 1].map(() => { const d = document.createElement('div'); d.className = 'wing-tag'; d.append(document.createElement('span')); this.ui.prepend(d); return d; }); }
    for (const t of this.tags) t.hidden = !show; if (!show) return tug;
    /* Whoever is further left in the picture is on the left. */ const flip = this.scene.across(this.crew[0]) > this.scene.across(this.crew[1]);
    return this.crew.map((m, i) => { const t = this.tags[(i === 1) !== flip ? 1 : 0], [line, ground] = COL[m.signal]; t.style.setProperty('--c', line); const s = t.firstChild as HTMLElement, say = m.signal === 'stop' ? 'Stop' : m.signal === 'slow' ? 'Slow' : m.signal === 'clear' ? 'Clear' : ''; if (s.textContent !== say) s.textContent = say; const r = t.getBoundingClientRect(); return { who: i, x: r.x + 3, y: r.y + 3, w: r.width - 6, h: r.height - 6, ground, at: at(i) }; });
  }
  dispose() { this.signs.show(false); for (const t of this.tags) t.remove(); }
}
