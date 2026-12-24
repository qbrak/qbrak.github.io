/** What the driver is doing to the engine right now. */
export interface EngineLoad {
  /** Lever, -1..1. */ ask: number;
  /** Speed as a share of what the gear allows, 0 or more. */ pace: number;
  /** An aircraft is on the bar with its brakes off. */ towing: boolean;
  /** Weight of that aircraft as a share of the tug's own. */ heavy?: number;
  /** Close work, bringing the rings together: the engine holds on until that is over. */ busy: boolean;
}
export type EngineState = 'running' | 'cough' | 'dead' | 'cranking';
export type EngineNews = 'cough' | 'saved' | 'died' | 'started' | null;

/** Seconds standing about before it starts to count, and from then until the first cough. */ const PATIENCE = 8, IDLE = 34;
/** Seconds of full lever against a load that hardly moves until the first cough. */ const LUG = 16;
/** Seconds of towing it can take before it has had enough, drawn anew for every job and after every stop, for an aircraft as heavy as the tug. A light one tires it at about half that rate, a very heavy one a little faster. */ const HAUL = [130, 380];
/** Seconds of towing that one second of rest makes good, with the lever let go and with the tug driving alone. */ const COOL = [3, 1];
/** Share of all that at which the light comes on, and what is left of it after a cough that was caught in time. */ const WARM = 0.85, SPARED = 0.6;
/** Seconds of ordinary driving that put a tired engine right again. */ const REST = 7;
/** Seconds between the first cough and the end, and what it takes to save it. */ const WARNING = 5, SAVE = 0.5, LET_GO = 1.2;
/** Strain at which the engine light comes on. */ const HOT = 0.6;
/** Seconds on the starter. */ const CRANK = 1.1;
/** How far below zero a fresh start sets the strain, so that it cannot die again at once. */ const GRACE = -0.8;

/**
 * The burgundy tug's tired engine. It never dies without a reason or a warning: it tires on a long or heavy tow, and while
 * it idles for long or lugs a load that will not move. Then it coughs, and gives the driver a few seconds to put that right. A dead engine takes
 * away the pull and nothing else, and one tap brings it back.
 */
export class EngineLife {
  state: EngineState = 'running'; /** What tired it. */ cause: 'idle' | 'lug' | 'haul' = 'idle'; deaths = 0;
  /** 0 is happy, 1 coughs. */ strain = 0; private still = 0; private clock = 0; private good = 0; private moved = false;
  /** Towing it has done without a rest, and how much it will take today, both in seconds. */ haul = 0; private limit = 0;
  /** `on` is false for a tug whose engine just works. `luck` gives 0 to 1. */
  constructor(public on = false, private luck: () => number = Math.random) { this.draw(); }
  private draw() { this.haul = 0; this.limit = HAUL[0] + (HAUL[1] - HAUL[0]) * this.luck(); }
  reset(on = this.on) { this.on = on; this.state = 'running'; this.strain = this.still = this.clock = this.good = this.deaths = 0; this.moved = false; this.draw(); }
  /** No pull while it is off. */
  get off() { return this.state === 'dead' || this.state === 'cranking'; }
  /** How hot it runs, 0 to 1, for the dial. */ get heat() { return Math.max(0, Math.min(1, Math.max(this.strain, this.haul / this.limit))); }
  /** It has had enough soon: the light is on, blinking or not. */ get warning() { return this.on && (this.state !== 'running' || this.strain > HOT || this.haul > this.limit * WARM); }
  /** The engine light at a moment in seconds: steady when hot, and once it coughs it blinks a code, two flashes for idling and three for too much work. */
  light(time: number) { if (!this.warning) return false; if (this.state !== 'cough') return this.state !== 'cranking'; const t = time % 1.6, n = this.cause === 'idle' ? 2 : 3; return t < n * 0.36 && t % 0.36 < 0.2; }
  /** Turn the key. */
  start() { if (this.state !== 'dead') return false; this.state = 'cranking'; this.clock = 0; return true; }
  update(dt: number, l: EngineLoad): EngineNews {
    if (!this.on) return null; const lever = Math.abs(l.ask);
    if (this.state === 'dead') return null;
    if (this.state === 'cranking') { if ((this.clock += dt) < CRANK) return null; this.state = 'running'; this.strain = GRACE; this.still = 0; this.draw(); return 'started'; }
    // It waits for the first touch of the lever, so nobody is punished for reading the screen.
    if (lever > 0.05) this.moved = true; if (!this.moved) return null;
    const idle = lever < 0.05 && l.pace < 0.05, lug = l.towing && lever > 0.75 && l.pace < 0.35; this.still = idle ? this.still + dt : 0;
    if (this.state === 'cough') {
      if (l.busy) return null; this.good = (this.cause === 'idle' ? !idle : this.cause === 'lug' ? !lug : lever < 0.2) ? this.good + dt : 0;
      if (this.good >= (this.cause === 'haul' ? LET_GO : SAVE)) { this.state = 'running'; this.strain = 0; this.haul = Math.min(this.haul, this.limit * SPARED); return 'saved'; }
      if ((this.clock += dt) < WARNING) return null; this.state = 'dead'; this.deaths++; return 'died';
    }
    if (l.busy) return null;
    if (lug) { this.strain += dt / LUG; this.cause = 'lug'; } else if (this.still > PATIENCE) { this.strain += dt / IDLE; this.cause = 'idle'; } else if (!idle && this.strain > 0) this.strain = Math.max(0, this.strain - dt / REST);
    // A tow warms it up by its length and its weight, and a rest cools it down.
    if (l.towing && lever > 0.05) this.haul += dt * (0.4 + 0.6 * Math.min(1.4, l.heavy ?? 1)); else this.haul = Math.max(0, this.haul - dt * COOL[lever < 0.05 ? 0 : 1]);
    if (this.haul >= this.limit) this.cause = 'haul'; else if (this.strain < 1) return null; this.state = 'cough'; this.clock = this.good = 0; return 'cough';
  }
}
/** What the crew has to say about it, in turn. */
export const LAST_WORDS = ['Too hot. The engine shut itself off, and nobody is surprised.', 'The engine shut itself off. It says it needed a rest.', 'The engine shut itself off. It does that.', 'The engine shut itself off. The white tug would never.'];
