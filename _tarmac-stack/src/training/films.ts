import { AIRCRAFT, TUGS, TowWorld, tugPoseFor, type Aircraft, type Pose, type WorldEvent } from '../engine/index.ts';
import { STACKS, between, type Level } from '../game/levels.ts';
import { onSpot, tied } from '../game/tie-spots.ts';
import type { View } from '../render/scene.ts';
import { Pilot } from './pilot.ts';

/**
 * The training films. Nothing is recorded: each one is a short script for the game's own tug, planes and physics, played live on the screen of the training
 * computer, so the seven of them weigh a few kilobytes. A script is a generator, and every `yield` is a sixtieth of a second, so it plays the same on every device.
 */
export type Noise = 'pin' | 'snap' | 'thud';
/** What a film may ask of the camera, the captions and the speaker. The tests hand in one that only listens. */
export interface Crew { say(text: string): void; /** Cut to one of the game's own views, turned by `az` and `el` and moved closer or away by `zoom`. */ look(view: View, az?: number, el?: number, zoom?: number): void; /** Cut to a camera standing at `at` and pointed at `to`, both x, height, z. `airport` counts from the workshop instead of from the job. */ eye(at: V3, to: V3, fov?: number, airport?: boolean): void; /** Show or hide the driver's steering wheel in the corner. */ wheel(on: boolean): void; /** Show or hide the smallest gap. */ gap(on: boolean): void; noise(n: Noise): void; /** Let falling things fall this much slower, 1 is as they do. */ slow(k: number): void }
export type V3 = [number, number, number];
type Play = Generator<void, void, void>;
export interface Film { title: string; /** Seconds, for the bar under the picture. The tests measure it. */ length: number; level: Level; /** The tug starts with the pin in, instead of so many metres short of the bar. */ back: number; play(s: Set): Play }

/** A film in progress: the world it happens in, and what a script can do with it. */
export class Set {
  t = 0; done = false; readonly pilot: Pilot; /** Everything that went wrong, on purpose or not. */ readonly log: WorldEvent[] = []; private script: Play; private acc = 0;
  private constructor(readonly film: Film, readonly w: TowWorld, readonly crew: Crew) { this.pilot = new Pilot(w); this.script = film.play(this); }
  static async open(film: Film, crew: Crew) {
    const w = await TowWorld.create(), L = film.level, a = L.aircraft[0], s = AIRCRAFT[a.type], spec = TUGS[L.tug], p = tugPoseFor(s, spec, a.pose); p.x -= Math.cos(p.yaw) * film.back; p.z += Math.sin(p.yaw) * film.back;
    w.setTug(spec, p); for (const q of [...L.aircraft, ...(L.parked ?? [])]) w.addAircraft(q.id, q.type, q.pose); for (const o of L.obstacles ?? []) w.addObstacle(o); for (const q of L.parked ?? []) w.bars.get(q.id)!.stowed = true; for (let i = 0; i < 60; i++) w.step(); if (!film.back) w.hook(); w.drainEvents(); return new Set(film, w, crew);
  }
  get plane(): Aircraft { return this.w.aircraft[0]; }
  /** Move on by `dt` seconds of film. */
  advance(dt: number) { this.acc = Math.min(this.acc + dt, 0.12); while (this.acc >= 1 / 60 && !this.done) { this.acc -= 1 / 60; this.tick(); } }
  tick() { this.t += 1 / 60; if (this.script.next().done) this.done = true; for (let i = 0; i < 4; i++) this.w.step(); this.log.push(...this.w.drainEvents()); }
  saw(type: WorldEvent['type']) { return this.log.some(e => e.type === type); }
  *wait(s: number, each?: () => void): Play { for (let i = 0; i < s * 60; i++) { each?.(); yield; } }
  /** Go on until `f` holds, or for `most` seconds. */
  *until(f: () => boolean, most: number, each?: () => void): Play { for (let i = 0; i < most * 60 && !f(); i++) { each?.(); yield; } }
  *stop(): Play { yield* this.until(() => Math.abs(this.w.tug.forwardSpeed) < 0.02 && this.plane.speed < 0.02, 4, () => this.pilot.speed(0)); }
  dispose() { this.w.dispose(); }
}

const N = Math.PI / 2, one = (id: string, type: string, pose: Pose, tug = 'open5'): Level => ({ id, name: '', brief: '', how: '', tug, zone: { x: 0, z: -9000, w: 1, d: 1 }, aircraft: [{ id: 'p', type, pose }], plan: [] });
/** Pulled west onto a tie-down of the small row, or already on it: `short` metres are left to go. */ const west = (id: string, type: string, short = 0): Level => { const p = tied('small', type); return { ...one(id, type, { ...p, x: p.x - short }), site: 'small' }; };
const row = (id: string, type: string, sides: [string, string], spare: number) => between(id, type, sides, 'push', { back: 0, side: 0, yaw: 0, bar: 0 }, { brief: '', how: '' }, spare);
const beside = (L: Level, x: number, far: number, yaw = 0): Level => ({ ...L, aircraft: [{ ...L.aircraft[0], pose: { x, z: L.aircraft[0].pose.z + far, yaw: L.aircraft[0].pose.yaw + yaw } }] });
const club = STACKS[0];

/** After something let go: stand beside the end of the towbar and watch the tug leave without it. */
const split = (s: Set) => { const { eye: e, head: h, spec } = s.w.bars.get('p')!, ux = (e.x - h.x) / spec.length, uz = (e.z - h.z) / spec.length, k = 4.6; s.crew.eye([e.x - uz * k + ux * 0.8, 2, e.z + ux * k + uz * 0.8], [e.x + ux * 0.8, 0.4, e.z + uz * 0.8], 50); };

export const FILMS = {
  hook: { title: 'Hooking Up and You', length: 36, back: 2.3, level: west('film-hook', 'v35'), *play(s) {
    const { crew: c, pilot: p, w } = s, bar = w.bars.get('p')!, near = (): void => { const e = bar.eye; c.eye([e.x - 0.42, e.y + 0.5, e.z + 0.62], [e.x - 0.04, e.y - 0.02, e.z], 44); }; c.look('chase', 0.9, -0.2, 0.62); c.say('The truck is the tug. It has a ring at both ends. The front one faces the airplane.'); yield* s.wait(4.4);
    c.look('chase', 0.25, -0.05, 0.5); c.say('The long red pole is the towbar. Drive straight at the end of it. Slowly.'); yield* s.until(() => bar.closestRing.ahead < 0.62, 11, () => p.speed(0.36));
    near(); c.say('The yellow ring is yours. It goes in between the towbar\'s two rings.'); yield* s.until(() => bar.closestRing.ahead < 0.004, 14, () => p.speed(Math.max(0.05, Math.min(0.2, bar.closestRing.ahead * 0.5)))); yield* s.stop();
    c.say('In the middle. Now stop.'); yield* s.wait(2.6); c.say('A steel pin with a loop on top drops through all three rings.'); yield* s.wait(1.2); c.slow(0.2); bar.hook(); yield* s.wait(1.3); c.noise('pin'); c.slow(1); yield* s.wait(2.4); c.say('Now they cannot come apart. That is hooking up.'); yield* s.wait(3);
    s.plane.parkingBrake = false; c.look('chase', 0.9, -0.15, 0.7); c.say('Reverse, very slowly, until the airplane moves too. Then a little faster.'); yield* s.wait(1.4, () => p.speed(-0.06)); yield* s.wait(4.6, () => { p.speed(-1); p.bend(0, -1); }); yield* s.stop();
  } },
  brakes: { title: 'Brakes: On or Off?', length: 28, back: 0, level: west('film-brakes', 'v35', 4), *play(s) {
    const { crew: c, pilot: p, w } = s, at = () => s.plane.pose, low = (): void => c.eye([at().x - 1.6, 1.1, at().z + 4.2], [at().x, 0.45, at().z + 0.7], 40); low(); c.say('See the yellow wedges at the wheel? Those are the chocks. The brakes are on too.'); yield* s.wait(4.4);
    s.plane.parkingBrake = false; c.say('The tug is hooked up, so now they come off. Not before.'); yield* s.wait(3.6); c.look('chase', 0.8, -0.1, 0.8); c.say('Reverse. The tug pulls the airplane along.'); yield* s.wait(1, () => p.speed(-0.06)); yield* s.wait(4.4, () => { p.speed(-1.1); p.bend(0, -1); }); yield* s.stop();
    low(); s.plane.parkingBrake = true; c.say('Stopped. Brakes and chocks back on. Now the towbar may come off.'); yield* s.wait(4.4); c.look('chase', 1.1, -0.14, 0.55); c.say('This employee forgot that the brakes are on.'); yield* s.wait(2.8);
    yield* s.until(() => !w.hooked, 5, () => { w.tug.gear = 1; w.tug.pace = 2.1; w.tug.pickUp = 50; w.tug.speedLimit = w.tug.spec.maxSpeed; w.tug.brake = 0; w.tug.throttle = -1; }); if (!w.hooked) c.noise('snap'); split(s); c.say('Bang. The weak bolt snapped and the towbar came off. The airplane has not moved.'); yield* s.wait(2.2, () => p.speed(-0.9)); yield* s.stop(); yield* s.wait(3.4);
  } },
  limit: { title: 'Ten Degrees: A Story', length: 27, back: 0, level: west('film-limit', 'v35', 34), *play(s) {
    const { crew: c, pilot: p, w } = s, deg = () => Math.round(Math.abs(s.plane.steer) * 180 / Math.PI); let turn = 0; s.plane.parkingBrake = false; c.look('top', -N, -0.35, 0.42); c.say('From above. The towbar turns the front wheel. Straight is 0 degrees.'); yield* s.wait(1.4, () => p.speed(-0.06)); yield* s.wait(3, () => { p.speed(-0.8); p.bend(0, -1); });
    yield* s.wait(6.4, () => { p.speed(-0.8); p.bend(Math.min(0.12, (turn += 1 / 60) * 0.06), -1, 0.7); c.say(`Turning. The towbar is at ${deg()} degrees. This airplane allows 10. Fine.`); }); c.look('pov'); yield* s.wait(4.4, () => { p.speed(-0.8); p.bend(0.12, -1, 0.7); c.say(`The same, from the seat. ${deg()} of 10 degrees.`); });
    c.look('top', -N, -0.35, 0.42); c.say('This employee has nobody to stop them, and turns all the way.'); yield* s.until(() => !w.hooked, 9, () => { p.speed(-0.9); p.bend(0.6, -1); w.tug.steer = Math.sign(w.tug.steer || 1); }); if (!w.hooked) c.noise('snap'); c.say('Past 10 degrees the towbar broke. The tug and the airplane now have separate plans.'); yield* s.wait(4.4, () => { p.speed(-0.9); w.tug.steer = 0; }); yield* s.stop(); yield* s.wait(0.8);
  } },
  back: { title: 'Backing In With Confidence', length: 43, back: 0, level: onSpot(beside(row('film-back', 'g58', ['ttx', 'v35'], 2), 2.4, 1), 'small', [['ttx', 1], ['v35', -1]], 13.2), *play(s) {
    const { crew: c, pilot: p } = s, to = s.film.level.plan[0], go = (v: number) => () => { const left = p.along(to, 1, 0.5); p.speed(Math.min(v, 0.12 + left * 0.35)); }, far = () => (s.plane.pose.x - to.x); s.plane.parkingBrake = false;
    c.wheel(true); c.look('top'); c.say('From above. The airplane has to go into the blue space, tail first.'); yield* s.wait(4); c.say('The space is to the left. Steer left for a moment, and the tail goes left.'); yield* s.wait(2.4, () => { s.w.tug.steer = 0.7; }); yield* s.until(() => s.w.tug.steer < -0.05, 6, go(0.6));
    c.say('Then, at once, a little right to catch it. Or it would turn more and more.'); yield* s.until(() => far() < 13, 12, go(0.9)); c.say('And so on. Small corrections, slowly, all the way in.'); yield* s.until(() => far() < 2.6, 24, go(0.9)); c.wheel(false); c.look('chase', 0.5, 0.1, 0.9); c.say('Straight. Now the last bit, slowly.'); yield* s.until(() => far() < 0.05, 24, go(0.8)); yield* s.stop(); s.plane.parkingBrake = true; c.say('Parked. Nobody clapped. That is normal.'); yield* s.wait(3);
  } },
  wing: { title: 'The Wing Is Wider Than You', length: 28, back: 0, level: onSpot(beside(row('film-wing', 'g58', ['ttx', 'v35'], 1.5), 3.5, -6), 'small', [['ttx', 1], ['v35', -1]], 13.2), *play(s) {
    const { crew: c, pilot: p, w } = s, L = s.film.level, to = { ...L.plan[0], z: -3.5 }, q = L.parked![1].pose, room = () => { const g = w.clearance(s.plane, 12); return g ? Math.max(0, g.distance).toFixed(1) : '?'; }; s.plane.parkingBrake = false; c.gap(true);
    c.look('chase', 0, 0.1, 0.9); c.say('The space is between two airplanes. The employee watches the tug. The tug fits.'); yield* s.until(() => s.plane.pose.x < L.zone.x + 8.5, 12, () => { p.along(to, 1); p.speed(0.9); });
    c.eye([q.x + 10, 3.6, q.z + 1.5], [q.x + 1, 1, q.z + AIRCRAFT[L.parked![1].type].span / 2], 46); yield* s.until(() => s.saw('contact'), 24, () => { p.along(to, 1); p.speed(0.7); c.say(`Nobody watches the wingtips. ${room()} meters left.`); });
    c.noise('thud'); c.say('They touched. The dent is small. The bill is not.'); yield* s.stop(); yield* s.wait(3.8); c.look('top'); c.say('At one meter: stop, and look at both wingtips. Looking costs nothing.'); yield* s.wait(4);
  } },
  stack: { title: 'Everything Fits If You Let It', length: 25, back: 0, level: { ...club, aircraft: club.aircraft.map(a => ({ ...a, pose: { ...a.pose, z: 400 + a.pose.x * 4 } })) }, *play(s) {
    // Too long to watch at the real pace, so here the planes are slid along the way they would be pushed.
    const { crew: c, w } = s, L = s.film.level, z = L.zone, tug = w.tug; w.unhook(); for (const b of w.bars.values()) b.stowed = true; c.eye([z.x + 3, 33, z.z + 27], [z.x, 0, z.z + 5], 46); c.say('An empty hangar, from above. Three airplanes have to go in.'); yield* s.wait(3.4);
    const put = (b: Aircraft['body'], at: Pose) => { b.rb.setTranslation({ x: at.x, y: 0, z: at.z }, true); b.rb.setRotation({ x: 0, y: Math.sin(at.yaw / 2), z: 0, w: Math.cos(at.yaw / 2) }, true); b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); b.load(); };
    const words = ['First the one that goes all the way to the back.', 'Then the next. This is about eight times faster than real life.', 'The last one has its wing on top. It goes over the low wings.'], T = 5.2;
    for (const [n, i] of L.order!.entries()) { const a = w.aircraft[i], to = L.plan[i], b = w.bars.get(a.id)!; b.stowed = false; c.say(words[n]); for (let k = 0; k <= T * 60; k++) { const u = k / (T * 60), e = 1 - (1 - u) ** 2.2, at = { ...to, z: to.z + (1 - e) * 36 }; put(a.body, at); put(tug.body, tugPoseFor(a.spec, tug.spec, at)); yield; } b.stowed = true; for (let k = 0; k < 50; k++) { const at = tugPoseFor(a.spec, tug.spec, to); put(tug.body, { ...at, z: at.z + (k / 50) ** 2 * 26 }); yield; } }
    put(tug.body, { x: 0, z: 300, yaw: 0 }); c.say('Three in. The last one in is the first one out tomorrow.'); yield* s.wait(3.6);
  } },
  ropes: { title: 'Rope', length: 24, back: 0, level: one('film-ropes', 'v35', { x: 60, z: 260, yaw: N }), *play(s) {
    // Planes that stand tied down on the ramp all day anyway.
    const c = s.crew; c.eye([12.5, 2.6, 56], [3, 1, 62.6], 46, true); c.say('This airplane is parked. The wind does not know that.'); yield* s.wait(4.2); c.eye([-1.5, 1.3, 71.2], [2.8, 0.9, 67.2], 40, true); c.say('One rope from each wing, down to a ring in the ground.'); yield* s.wait(5);
    c.eye([-5.6, 1.5, 59.4], [0, 0.7, 62.4], 38, true); c.say('One at the tail. That makes three.'); yield* s.wait(4.6); c.eye([-3.4, 1.3, 17.8], [3.6, 0.75, 22.2], 40, true); c.say('The ropes slant, and they are a little loose.'); yield* s.wait(4.8); c.eye([-13, 5.5, 74], [4, 0.8, 58], 46, true); c.say('Nose into the wind. This concludes the video about rope.'); yield* s.wait(5);
  } },
} satisfies Record<string, Film>;
export type FilmId = keyof typeof FILMS;
