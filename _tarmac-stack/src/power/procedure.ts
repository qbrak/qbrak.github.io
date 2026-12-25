/**
 * The order of the work: chocks and ground power on an aircraft that has just come in, or off one that is about to leave.
 * No drawing and no browser code here. The game tells it what the player does, and it answers with what comes next and what went wrong.
 *
 * Where the order comes from:
 * - Chocks before anything else: UK CAA, "Application of ground power to live aircraft".
 * - Stay away until the engines have stopped and the red beacon is out: the same, and AC-U-KWIK's advice for FBOs.
 * - Set 28 volts and let the generator settle before it feeds the aircraft: Citation Encore pilot training manual.
 * - Power off while the plug goes in or comes out: King Air (C-12) flight manual.
 * How long things take is a game choice.
 */
export type Work = 'arrive' | 'depart';
export type End = 'front' | 'back';
export type FaultId = 'beacon' | 'early' | 'hot' | 'unsteady' | 'pulled' | 'cut' | 'torn' | 'chockless' | 'blast' | 'late';
/** What the player is to do next. */
export type Need = 'wait' | 'bring' | 'chocks' | 'set' | 'generator' | 'settle' | 'cable' | 'plug' | 'power' | 'signal' | 'off' | 'unplug' | 'stow' | 'clear' | 'left' | 'unchock' | 'show' | 'done';

export const FAULTS: Record<FaultId, string> = {
  beacon: 'You went up to it with the beacon still on',
  early: 'You brought the cart up close before the chocks were in',
  hot: 'You plugged in with the power on, and it arced',
  unsteady: 'You switched the power on before the volts were steady',
  pulled: 'You pulled the plug with the power on, and it arced',
  cut: 'You cut the power before the captain was done with it',
  torn: 'You drove off with the cable still in the aircraft',
  chockless: 'You pulled the chocks before the captain asked',
  blast: 'You walked through the danger area of a running engine',
  late: 'The crew was ready to leave before you were done',
};
/** Seconds until the crew shuts down, and until they are ready to leave. */
export const SHUTDOWN = 2, PATIENCE = 240;
/** Seconds the generator needs to settle, and the voltage it settles at. */
export const SETTLE = 5, VOLTS = 28.5;
/** Seconds in a departure until the first engine is started on the cart's power, and how long that takes. */
const START = 1.5, SPOOL = 8;

export class Procedure {
  time = 0; /** Engine speed, 0 to 1. */ left: number; right: number; beacon = true;
  chocks: Record<End, boolean>; plug: 'cart' | 'hand' | 'aircraft'; generator: 'off' | 'settling' | 'steady'; output: boolean; volts = 0;
  /** The captain has asked for the power off, and later for the chocks. */ released = false; free = false;
  /** The cart is well clear of the aircraft. */ cleared = false; /** The chocks were held up for the captain to see. */ shown = false;
  /** The crew only shuts down once somebody has come to meet them: seconds since then. */ private met = 0; /** Set when the player gets there. */ greeted = false;
  readonly faults: FaultId[] = []; /** What the captain signals, in order, for the game to show. */ readonly said: string[] = []; private since = 0; private leftAt = Infinity; private started = false;
  /** `nominal` is the voltage: 28.5 for business aircraft, 115 for airliners. */
  constructor(readonly work: Work, readonly nominal = VOLTS) {
    const out = work === 'depart'; this.left = this.right = out ? 0 : 1; this.chocks = { front: out, back: out }; this.plug = out ? 'aircraft' : 'cart'; this.generator = out ? 'steady' : 'off'; this.output = out; if (out) this.volts = nominal;
  }
  fault(id: FaultId) { if (this.faults.includes(id)) return false; this.faults.push(id); return true; }
  get chocked() { return this.chocks.front && this.chocks.back; }
  get running() { return Math.max(this.left, this.right) > 0.08; }
  /** Seconds until the crew wants to go, on an arrival. */ get patience() { return this.limit - this.time; } /** Never late when there is no hurry. */ limit = PATIENCE;

  step(dt: number) {
    this.time += dt; if (this.greeted) this.met += dt; const slow = (v: number) => (v < 0.02 ? 0 : v * Math.exp(-dt / 2.6));
    if (this.generator === 'settling') { this.since += dt; this.volts = this.nominal * (1 - Math.exp(-this.since * 1.1)) + (this.since < SETTLE ? Math.sin(this.since * 7) * 0.032 * this.nominal * (1 - this.since / SETTLE) : 0); if (this.since >= SETTLE) { this.generator = 'steady'; this.volts = this.nominal; } }
    else if (this.generator === 'off') this.volts = Math.max(0, this.volts - dt * this.nominal / 2);
    if (this.work === 'arrive') {
      if (this.met > SHUTDOWN) { this.left = slow(this.left); this.right = slow(this.right); } if (this.beacon && !this.running) { this.beacon = false; this.said.push('Engines stopped, beacon out. You can go up to it.'); }
      if (this.patience < 0 && !this.output) this.fault('late');
    } else {
      // The engine away from the socket goes first. Without power it winds down again.
      if (!this.started && this.time > START) { this.started = true; this.said.push('The captain holds up two fingers and circles them: starting the right engine.'); }
      if (this.started) this.right = Math.min(1, this.right + dt / SPOOL);
      if (this.right >= 1 && !this.released) { this.released = true; this.said.push('The captain pulls a fist down off the other palm: ground power off, please.'); }
      if (this.cleared && this.plug === 'cart' && this.leftAt === Infinity) { this.leftAt = this.time + 1.5; this.said.push('The captain starts the left engine too. Keep to the front.'); }
      if (this.time > this.leftAt) { this.left = Math.min(1, this.left + dt / 7); if (this.left >= 1 && !this.free) { this.free = true; this.said.push('Both hands crossed, then swept apart: chocks out, please.'); } }
    }
  }
  /** One chock is in its place. Answers true when that was the second. */
  setChock(e: End) { this.chocks[e] = true; if (this.work === 'arrive' && this.chocked) { this.said.push('The captain sees the chocks, lets the parking brake off and gives a thumbs up.'); return true; } return false; }
  pullChock(e: End) { if (this.work === 'depart' && !this.free) this.fault('chockless'); this.chocks[e] = false; }
  startGenerator() { if (this.generator !== 'off') return; this.generator = 'settling'; this.since = 0; }
  stopGenerator() { if (this.output) this.power(false); this.generator = 'off'; }
  /** The plug is home in the socket. Answers true when it arced. */
  plugIn() { this.plug = 'aircraft'; if (this.output) { this.fault('hot'); this.output = false; return true; } return false; }
  /** The plug is out again. Answers true when it arced. */
  unplug() { this.plug = 'hand'; const live = this.output && this.volts > this.nominal * 0.2; if (live) { this.fault('pulled'); this.output = false; } if (this.work === 'depart' && !this.released) this.cutShort(); return live; }
  /** The switch that puts the generator's power on the cable. */
  power(on: boolean) {
    if (on === this.output || on && this.generator === 'off') return; if (on && this.generator !== 'steady') this.fault('unsteady'); this.output = on;
    if (!on && this.work === 'depart' && this.plug === 'aircraft' && !this.released) this.cutShort(); if (on && this.work === 'arrive' && this.plug === 'aircraft') this.said.push('The power light is on in the cockpit. Thumbs up from the captain.');
  }
  /** The start fails without power, and the crew has to do it on the battery. */
  private cutShort() { if (this.fault('cut')) { this.right *= 0.3; this.said.push('The start died. The captain shakes their head and does it again on the battery.'); } }
  /** The cable was torn out by driving away. */
  tear() { this.fault('torn'); this.plug = 'cart'; this.output = false; if (this.work === 'depart' && !this.released) this.cutShort(); }

  /** `near` is true when the cable reaches the socket from where the cart stands. */
  need(near: boolean, hands: 'chocks' | 'plug' | null, driving: boolean): Need {
    if (this.work === 'arrive') {
      if (!this.chocked) { if (driving) return near ? 'chocks' : 'bring'; return this.beacon ? 'wait' : hands === 'chocks' ? 'set' : 'chocks'; }
      if (!near && this.plug !== 'aircraft') return this.plug === 'hand' ? 'stow' : 'bring'; if (this.output && this.plug === 'aircraft') return 'done';
      if (this.plug === 'aircraft') return this.generator === 'off' ? 'generator' : this.generator === 'settling' ? 'settle' : 'power';
      if (this.output) return 'off'; if (hands === 'plug') return 'plug'; return this.generator === 'off' ? 'generator' : 'cable';
    }
    if (this.plug === 'aircraft') return !this.released ? 'signal' : this.output ? 'off' : 'unplug'; if (this.plug === 'hand') return 'stow';
    if (!this.cleared) return 'clear'; if (!this.free && this.chocked) return 'left'; if (this.chocks.front || this.chocks.back) return 'unchock'; return this.shown ? 'done' : 'show';
  }
}

/** Where the low edge of a chock's sloping face stands, in metres from the point under the hub, when it just touches a tyre of radius `r`. `slope` is in radians. */
export const chockAt = (r: number, slope: number) => r * Math.tan(slope / 2);
