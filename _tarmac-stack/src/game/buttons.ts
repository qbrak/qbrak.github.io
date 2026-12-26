import type { RiderState } from './rider.ts';

/** Which buttons the driver gets, and which words. No page and no world in here, so it can be tested on its own. */
/** Hidden, there to use, the thing to do now, or urgent. */
export type State = '' | 'use' | 'now' | 'alert';
/** What the brakes button says while somebody sits in the cockpit. */
export const CALL: Record<RiderState, string> = { off: 'Call brakes', called: 'Called', braking: 'Braking', set: 'Release brakes', 'letting go': 'Letting go' };
export interface Moment {
  /** The job is over. `card`: and its result card is up, which has the buttons. */ done: boolean; card: boolean;
  /** An aircraft is rolling free with its brakes off. */ loose: boolean;
  /** The pin is in and the next round waits. */ ready: boolean;
  /** The engine died, or is starting. */ off: boolean;
  /** A hangar to fill: one press sets the brakes and drops the bar. */ park?: boolean;
  /** The aircraft on the bar. */ hooked: { aligning: boolean; brakes: boolean; speed: number; /** All of it is where it should go. */ home: boolean } | null;
  /** Brakes of the nearest aircraft while none is on the bar, or null without one. */ near: boolean | null;
  /** The bar can be taken now: not at all, close to it, or it fits. */ bar: '' | 'close' | 'fits';
  /** Seconds since tug and aircraft last moved. */ still: number;
  /** The ramp slopes here. */ slope?: boolean;
  /** Somebody sits in the cockpit, so the brakes button is a call to that person. `rolling`: their aircraft moves. */ crew?: { state: RiderState; rolling: boolean } | null;
}

export function offer(m: Moment): { hook: State; brakes: State } {
  let hook: State = '', brakes: State = ''; const h = m.hooked;
  if (m.card) return { hook, brakes };
  if (m.loose) brakes = 'alert';
  else if (m.ready) { hook = 'now'; if (h) brakes = 'use'; }
  else if (m.off) { /* Only the key. */ }
  else if (m.crew) {
    // A call takes the person a second, so the button is there for the whole tow, and the bar only once the aircraft stands.
    const { state, rolling } = m.crew, set = state === 'set'; if (h?.aligning) return { hook, brakes };
    if (h) { brakes = set ? h.home ? 'use' : 'now' : state === 'off' && h.home ? 'now' : 'use'; if (set) hook = h.home ? 'now' : 'use'; else if (m.slope && state === 'off' && m.still > 0.7) hook = 'use'; }
    else { if (rolling && state === 'off') brakes = 'alert'; else if (state !== 'set') brakes = 'use'; if (m.bar) hook = m.bar === 'fits' ? 'now' : 'use'; }
  }
  else if (h) { if (h.aligning) return { hook, brakes }; if (h.brakes) { hook = h.home ? 'now' : 'use'; brakes = h.home ? 'use' : 'now'; } else { if (h.home && h.speed < 0.15) { if (m.park) { hook = 'now'; brakes = 'use'; } else brakes = 'now'; } else if (m.still > 0.7) brakes = 'use'; /* On a slope the bar may come off with the brakes off, and then the aircraft rolls. */ if (m.slope && m.still > 0.7 && !hook) hook = 'use'; } }
  else { if (m.near === false) brakes = 'now'; if (m.bar) hook = m.bar === 'fits' ? 'now' : 'use'; }
  // With the job over nothing has to be done any more, but the tug still drives, so everything stays within reach.
  if (m.done) { if (hook === 'now') hook = 'use'; if (brakes === 'now') brakes = 'use'; }
  return { hook, brakes };
}

/** The next step without its "Tap ...": the button for it is lit, so the words need not name it as well. */
export const words = (step: string) => step.replace(/\s*Tap [A-Z][^.]*\.$/, '');
/** May this line leave the view alone after `shown` seconds? Not while it counts something or something is wrong. */
export const rests = (line: string, shown: number, urgent: boolean) => !line || !/\d/.test(line) && !urgent && shown > 6;
