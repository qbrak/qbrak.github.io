import type { Extra } from './jobboard.ts';

/** Aircraft that come in under their own power, for the player to wave onto their spot. Each takes about a minute. The jobs themselves, in `src/marshal`, load when one is opened. */
export interface Incoming { /** The job in `src/marshal/levels.ts`. */ id: string; plane: string; /** It comes up once the player has done this job of the one order. */ after?: string }
export const ARRIVALS: Incoming[] = [
  { id: 'bonanza', plane: 'Bonanza', after: 'snow-first' }, { id: 'global', plane: 'Global Express', after: 'j-diamond' }, { id: 'skyhawk', plane: 'Skyhawk', after: 'j-parallel' }, { id: 'kingair', plane: 'King Air 90', after: 'j-ten' },
  { id: 'baron', plane: 'Baron' },
];
/** Under this name the game keeps that it was done: 1 parked, 2 clean. */ export const arrivalKey = (id: string) => `visit-${id}`;
/** The arrival to wave in between `job` and the next one, until it has been done. */
export const comingAfter = (job: string, done: Record<string, number>) => ARRIVALS.find(a => a.after === job && !done[arrivalKey(a.id)]) ?? null;
/** For the menu. */
export const arrivalRows = (done: () => Record<string, number>, open: (a: Incoming) => void): Extra[] => ARRIVALS.map(a => ({ name: `Wave in a ${a.plane}`, get what() { return ['', 'Parked', 'Clean'][done()[arrivalKey(a.id)] ?? 0]; }, open: () => open(a) }));
