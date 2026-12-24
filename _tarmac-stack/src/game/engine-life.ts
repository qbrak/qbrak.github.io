/** What the driver is doing to the engine right now. */
export interface EngineLoad {
  /** Lever, -1..1. */ ask: number;
  /** Speed as a share of what the gear allows, 0 or more. */ pace: number;
  /** An aircraft is on the bar with its brakes off. */ towing: boolean;
  /** Close work, bringing the rings together: the engine holds on until that is over. */ busy: boolean;
}
export type EngineState = 'running' | 'cough' | 'dead' | 'cranking';
export type EngineNews = 'cough' | 'saved' | 'died' | 'started' | null;

/** Seconds standing about before it starts to count, and from then until the first cough. */ const PATIENCE = 8, IDLE = 34;
/** Seconds of full lever against a load that hardly moves until the first cough. */ const LUG = 16;
/** Seconds of ordinary driving that put a tired engine right again. */ const REST = 7;
/** Seconds between the first cough and the end, and what it takes to save it. */ const WARNING = 5, SAVE = 0.5;
/** Strain at which the engine light comes on. */ const HOT = 0.6;
/** Seconds on the starter. */ const CRANK = 1.1;
/** How far below zero a fresh start sets the strain, so that it cannot die again at once. */ const GRACE = -0.8;

/**
 * The burgundy tug's tired engine. It never dies without a reason or a warning: it tires while it idles for long or
 * lugs a load that will not move, coughs, and gives the driver a few seconds to put that right. A dead engine takes
 * away the pull and nothing else, and one tap brings it back.
 */
export class EngineLife {
  state: EngineState = 'running'; /** What tired it. */ cause: 'idle' | 'lug' = 'idle'; deaths = 0;
  /** 0 is happy, 1 coughs. */ strain = 0; private still = 0; private clock = 0; private good = 0; private moved = false;
  /** `on` is false for a tug whose engine just works. */
  constructor(public on = false) {}
  reset(on = this.on) { this.on = on; this.state = 'running'; this.strain = this.still = this.clock = this.good = this.deaths = 0; this.moved = false; }
  /** No pull while it is off. */
  get off() { return this.state === 'dead' || this.state === 'cranking'; }
  /** How hot it runs, 0 to 1, for the dial. */ get heat() { return Math.max(0, Math.min(1, this.strain)); }
  /** It has had enough soon: the light is on, blinking or not. */ get warning() { return this.on && (this.state !== 'running' || this.strain > HOT); }
  /** The engine light at a moment in seconds: steady when hot, and once it coughs it blinks a code, two flashes for idling and three for lugging. */
  light(time: number) { if (!this.warning) return false; if (this.state !== 'cough') return this.state !== 'cranking'; const t = time % 1.6, n = this.cause === 'idle' ? 2 : 3; return t < n * 0.36 && t % 0.36 < 0.2; }
  /** Turn the key. */
  start() { if (this.state !== 'dead') return false; this.state = 'cranking'; this.clock = 0; return true; }
  update(dt: number, l: EngineLoad): EngineNews {
    if (!this.on) return null; const lever = Math.abs(l.ask);
    if (this.state === 'dead') return null;
    if (this.state === 'cranking') { if ((this.clock += dt) < CRANK) return null; this.state = 'running'; this.strain = GRACE; this.still = 0; return 'started'; }
    // It waits for the first touch of the lever, so nobody is punished for reading the screen.
    if (lever > 0.05) this.moved = true; if (!this.moved) return null;
    const idle = lever < 0.05 && l.pace < 0.05, lug = l.towing && lever > 0.75 && l.pace < 0.35; this.still = idle ? this.still + dt : 0;
    if (this.state === 'cough') {
      if (l.busy) return null; this.good = (this.cause === 'idle' ? !idle : !lug) ? this.good + dt : 0;
      if (this.good >= SAVE) { this.state = 'running'; this.strain = 0; return 'saved'; }
      if ((this.clock += dt) < WARNING) return null; this.state = 'dead'; this.deaths++; return 'died';
    }
    if (l.busy) return null;
    if (lug) { this.strain += dt / LUG; this.cause = 'lug'; } else if (this.still > PATIENCE) { this.strain += dt / IDLE; this.cause = 'idle'; } else if (!idle && this.strain > 0) this.strain = Math.max(0, this.strain - dt / REST);
    if (this.strain < 1) return null; this.state = 'cough'; this.clock = this.good = 0; return 'cough';
  }
}
/** What the crew has to say about it, in turn. */
export const LAST_WORDS = ['Too hot. The engine shut itself off, and nobody is surprised.', 'The engine shut itself off. It says it needed a rest.', 'The engine shut itself off. It does that.', 'The engine shut itself off. The white tug would never.'];
