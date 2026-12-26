import { clamp, rad } from '../engine/math.ts';
import type { Kind, Signal } from './signals.ts';

/** How one pilot flies a taxi. All of it is invented; the lags are in the range people report for seeing and acting on a hand signal. */
export interface PilotSpec {
  name: string; about: string;
  /** Seconds from a signal to feet and hands moving. */ delay: number;
  /** m/s at an ordinary beat, and when told to slow down. */ taxi: number; creep: number;
  /** m/s² on an ordinary stop. */ brake: number;
  /** Share of the steering used, and how quickly it goes in, degrees a second. */ steer: number; hands: number;
  /** Seconds of rolling on without a signal before the pilot gives up and stops. */ patience: number;
  /** Stops by themself when a wingtip gets this close, metres. */ nerve: number;
  /** Steering wanders by up to this much, degrees. */ wander: number;
  /** How well they pick up a painted line once nearly on it, 0 to 1. */ line: number;
  /** How far ahead on the line they look, m. A short aircraft gets back onto it in less room. */ aim?: number;
  /** Looks down at the panel about this often, seconds, and misses what is shown meanwhile. */ glance?: number;
  /** Eases off for a moment whenever the signal changes. */ ease?: boolean;
  /** Follows the first `slow` only after this long. */ stubborn?: number;
  says: Partial<Record<'go' | 'slow' | 'stop' | 'estop' | 'lost' | 'tight' | 'good' | 'bad' | 'left' | 'right', string>>;
}
export const PILOTS: Record<string, PilotSpec> = {
  ruth: { name: 'Ruth', about: 'Thirty years in the left seat. Smooth, unhurried and does exactly what you show.', delay: 0.45, taxi: 2.3, creep: 0.9, brake: 0.9, steer: 0.8, hands: 34, patience: 5, nerve: 0, wander: 0.3, line: 1, says: { go: 'I have you. Coming in.', stop: 'Stopping.', estop: 'Whoa. What was that for?', lost: 'I need a signal. Holding here.', good: 'Lovely. Right on the mark.', bad: 'I had better light at midnight in Fargo.' } },
  theo: { name: 'Theo', about: 'New in jets, second week. Slow to react, then turns too hard.', delay: 0.85, taxi: 2.0, creep: 0.8, brake: 1.3, steer: 1, hands: 48, patience: 3.5, nerve: 1.2, wander: 1.3, line: 0.45, says: { go: 'Okay. Okay, I see you.', left: 'Left. My left?', right: 'Right. Yes. Right.', slow: 'Slower, sure.', stop: 'Stopping!', estop: 'Sorry! Sorry!', lost: 'Um. Where do I go?', tight: 'That wing looks close. I stopped.', good: 'Did I do it? I did it!', bad: 'Please don’t tell my captain.' } },
  cass: { name: 'Cass', about: 'Late for a meeting. Carries speed and hates slowing down.', delay: 0.45, taxi: 3.1, creep: 1.25, brake: 1.1, steer: 0.9, hands: 45, patience: 7, nerve: 0, wander: 0.5, line: 0.6, stubborn: 1.1, says: { go: 'Finally. Let’s go.', slow: 'Slower? Fine.', stop: 'Stopping, stopping.', estop: 'My coffee!', lost: 'Hello? Anyone?', good: 'Quick and clean. Thanks.', bad: 'I could have parked it worse on my own.' } },
  marv: { name: 'Marv', about: 'Corporate captain, the boss is in the back. Brakes gently, so tell him early.', delay: 0.6, taxi: 2.6, creep: 1.0, brake: 0.55, steer: 0.85, hands: 28, patience: 5, nerve: 0.7, wander: 0.3, line: 0.9, says: { go: 'In sight.', slow: 'Slowing.', stop: 'Easing to a stop.', estop: 'The boss just met the bulkhead.', lost: 'No marshaller. Stopping.', tight: 'Not with that wingtip. Holding.', good: 'Very tidy. The boss never woke up.', bad: 'We’ll be walking from here, then.' } },
  boone: { name: 'Boone', about: 'Navy, on the way home. Does it the moment you show it.', delay: 0.3, taxi: 3.0, creep: 1.0, brake: 1.7, steer: 1, hands: 56, patience: 5, nerve: 0, wander: 0.3, line: 0.85, says: { go: 'Tally your wands.', stop: 'Stopping.', estop: 'Good brakes. What did I miss?', lost: 'No signal. Holding.', good: 'Better than the boat. Thanks.', bad: 'I’ve seen it done straighter at sea.' } },
  lena: { name: 'Lena', about: 'Student pilot, eleven hours. Careful, a little late, and tells you everything.', delay: 0.75, taxi: 1.9, creep: 0.8, brake: 1.2, steer: 0.95, hands: 44, patience: 4, nerve: 0.9, wander: 1.0, line: 0.6, says: { go: 'Oh, that’s me! Coming.', left: 'Left pedal.', right: 'Right pedal.', slow: 'Slowing down.', stop: 'Toes on the brakes.', estop: 'Oh! Stopped! Stopped!', lost: 'Do I wait here?', tight: 'That’s close to my wing. I stopped.', good: 'My instructor won’t believe that.', bad: 'Could we push it straight, please?' } },
  june: { name: 'June', about: 'Flies charters at night. Quick on the pedals, short on small talk.', delay: 0.35, taxi: 2.9, creep: 1.0, brake: 1.5, steer: 1, hands: 50, patience: 6, nerve: 0, wander: 0.6, line: 0.75, says: { go: 'Got you.', stop: 'Stop.', estop: 'Stopped. What is it?', lost: 'Lost your wands.', good: 'Good. Everyone off.', bad: 'They won’t notice. I do.' } },
  walt: { name: 'Walt', about: 'Sprays crops all summer. Smooth hands, but looks down at the panel every few seconds and misses what you show meanwhile.', delay: 0.5, taxi: 2.3, creep: 0.9, brake: 1.0, steer: 0.9, hands: 38, patience: 7, nerve: 0, wander: 0.4, line: 0.9, glance: 6, says: { go: 'There you are. Mornin’.', slow: 'Easy does it.', stop: 'Whoa, girl.', estop: 'I was looking at the oil!', lost: 'You still there?', good: 'Neat as a row of beets.', bad: 'I’ve parked straighter in a ditch.' } },
  nadia: { name: 'Nadia', about: 'Flight instructor. Slows down at every new signal until it is clear what you mean.', delay: 0.4, taxi: 2.2, creep: 0.85, brake: 1.2, steer: 0.9, hands: 40, patience: 4, nerve: 0.8, wander: 0.2, line: 0.95, ease: true, says: { go: 'Marshaller in sight.', left: 'Coming left.', right: 'Coming right.', slow: 'Slowing.', stop: 'And stop.', estop: 'Stopped! Good call?', lost: 'I need a clear signal, please.', tight: 'I don’t like that wing. Holding.', good: 'I’ll show that one to my students.', bad: 'Let’s call that a learning experience.' } },
};
/** Big aircraft are steered gently: the nose wheel goes over slowly and the pilot thinks about the wings. */
export const seat = (p: PilotSpec, length: number): PilotSpec => ({ ...p, hands: p.hands * clamp(17 / length, 0.42, 1), aim: clamp(length * 0.4, 3.2, 5.5) });
export interface Eyes { /** Metres right of the lead-in line, and radians left of its direction. `paint` is how plainly it shows, 0 to 1. */ off: number; skew: number; paint: number; t: number; speed: number; /** The marshaller is in view from the seat. */ sees: boolean; /** Closest wingtip gap, metres. */ gap: number; /** Grip and weight lengthen the stop. */ slippery: boolean; /** Radians the wind pushes the nose wheel off, positive left. */ gust?: number }

/** Watches the wands, late, and asks for a speed and a nose wheel angle. */
export class Pilot {
  /** What the pilot believes the signal is. */ seen: Signal = { kind: 'none', rate: 0 }; /** m/s wanted. */ want = 0; /** Radians wanted at the nose wheel, positive left. */ turn = 0; /** m/s² allowed when slowing. */ firm = 1; said = ''; saidAt = -9;
  /** Emergency stops this approach. */ jolts = 0; /** Times the pilot stopped for want of a signal. */ lost = 0; balked = 0;
  private line: { at: number; s: Signal }[] = []; private last: Kind = 'none'; private base = 0; private quiet = 0; private slowFor = 0; private brave = 0; private hard = false; private rnd: () => number; private phase: number; private slowed = false; private waiting = false; private pause = 0; private going = false; private halted = false; private lookUp = 0; private lookAt = 0; private easing = 0; /** Eyes on the panel. */ down = false; private easy = 0;
  constructor(readonly p: PilotSpec, /** Radians. */ readonly maxSteer: number, seed = 1) { let s = seed * 7919 + 13; this.rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; this.rnd(); this.phase = this.rnd() * 6; }
  say(k: keyof PilotSpec['says'], t: number) { const w = this.p.says[k]; if (w && (w !== this.said || t - this.saidAt > 6)) { this.said = w; this.saidAt = t; } }
  /** Forgets how fast it was asked to come: nobody has to say stop again. */ rest() { this.want = this.base = 0; }
  update(dt: number, s: Signal, e: Eyes) {
    // Each change of signal reaches the pilot after their own delay. The pace of the beat comes through with the same lag.
    const shown: Signal = e.sees ? { ...s } : { kind: 'none', rate: 0 }; if (this.p.glance) { if (!this.lookAt) this.lookAt = e.t + this.p.glance * (0.5 + this.rnd()); if (e.t > this.lookAt) { this.lookUp = e.t + 0.8 + 0.5 * this.rnd(); this.lookAt = this.lookUp + this.p.glance * (0.6 + 0.8 * this.rnd()); } this.down = e.t < this.lookUp && this.going; }
    if (shown.kind !== this.last && !this.down) { this.last = shown.kind; this.line.push({ at: e.t + this.p.delay * (shown.kind === 'estop' ? 0.55 : /stop|closing/.test(shown.kind) ? 0.7 : 0.8 + 0.4 * this.rnd()), s: shown }); }
    while (this.line.length && this.line[0].at <= e.t) { const q = this.line.shift()!; this.seen = { ...q.s }; this.heard(this.seen.kind, e); }
    if (!this.line.length && this.seen.kind === shown.kind) this.seen.rate += (shown.rate - this.seen.rate) * (1 - Math.exp(-dt / 0.25));
    const p = this.p, k = this.seen.kind, r = this.seen.rate; let want = this.base, turn = 0; this.firm = p.brake; this.quiet = k === 'none' ? this.quiet + dt : 0; this.brave -= dt;
    if (k === 'ahead') { this.base = p.creep + (p.taxi - p.creep) * clamp(0.35 + r * 1.3, 0, 1.35); this.slowFor = 0; want = this.base; }
    // A wide beat turns harder. The pilot comes off the power for a tight turn.
    if (k === 'left' || k === 'right') { if (this.base < p.creep) this.base = p.creep * 1.2; turn = (k === 'left' ? 1 : -1) * this.maxSteer * p.steer * (0.3 + 0.7 * r); want = Math.min(this.base, p.taxi * 0.8); }
    if (k === 'slow') { this.slowFor += dt; if (this.slowed || this.slowFor > (p.stubborn ?? 0)) { this.slowed = true; if (this.base > 0) this.base = Math.min(this.base, p.creep); } want = this.base; }
    if (k === 'closing') want = Math.min(this.base, p.creep * 1.25) * Math.pow(1 - r, 0.8);
    if (k === 'stop' || k === 'estop' || k === 'brakes' || k === 'cut') { want = this.base = 0; if (k === 'estop') this.firm = Math.max(this.firm, e.speed > 1.3 || this.hard ? 3.2 : 1.5); this.hard = k === 'estop' && (this.hard || e.speed > 1.3) && e.speed > 0.05; }
    if (k === 'none' && this.base > 0) { if (this.quiet > 1.2) want = Math.min(want, p.creep); if (this.quiet > p.patience) { this.base = want = 0; this.lost++; this.say('lost', e.t); } }
    if (p.nerve && e.gap < p.nerve && e.speed > 0.05 && this.brave <= 0 && want > 0) { this.waiting = true; this.pause = 1.2; this.balked++; this.brave = 1e9; this.say('tight', e.t); }
    // Stays put until shown something new, then creeps. With the wing nearly touching, not at all.
    this.pause -= dt; if (this.waiting) { want = 0; this.firm = 1.6; } if (this.brave > 0 && e.gap < p.nerve) want = e.gap < 0.3 ? 0 : Math.min(want, 0.6);
    if (e.gap > p.nerve + 1) { this.brave = 0; this.waiting = false; }
    // Stopped short and waved on again, a pilot lets it roll at a walk first: the mark may be a foot away.
    if (this.going && e.speed < 0.05 && want === 0) { this.halted = true; this.easy = 3.5; } else if (this.halted && want > 0) { this.easy -= dt; if (this.easy > 0) want = Math.min(want, p.creep * 0.6); else this.halted = false; }
    // Shown straight ahead and close to the painted line, a pilot follows it without being told.
    const on = p.line * e.paint; if (on && (k === 'ahead' || k === 'slow' || k === 'closing') && Math.abs(e.off) < 5 && Math.abs(e.skew) < 1.1) turn = clamp(Math.atan2(e.off, p.aim ?? 5.5) - e.skew, -0.45, 0.45) * 1.3 * on;
    const drift = rad(p.wander) * (Math.sin(e.t * 0.43 + this.phase) + 0.5 * Math.sin(e.t * 1.1 + this.phase * 2));
    if (p.ease && this.easing > 0) { this.easing -= dt; want = Math.min(want, p.creep); }
    this.want = want; const goal = clamp(turn + (want > 0 ? drift + (e.gust ?? 0) : 0), -this.maxSteer, this.maxSteer), step = rad(p.hands) * dt; this.turn += clamp(goal - this.turn, -step, step);
  }
  private heard(k: Kind, e: Eyes) {
    this.easing = 0.9;
    if (this.pause <= 0 && /ahead|left|right/.test(k)) this.waiting = false; if (k !== 'none') this.saidAt = Math.min(this.saidAt, e.t - 2.2);
    if (k === 'ahead' && !this.going) { this.going = true; this.say('go', e.t); }
    if (k === 'slow' || k === 'left' || k === 'right') this.say(k, e.t); if (k === 'stop' && e.speed > 0.2) this.say('stop', e.t);
    // Already slow, a snapped stop is just a stop.
    if (k === 'estop' && e.speed > 1.3) { this.jolts++; this.say('estop', e.t); }
  }
}
