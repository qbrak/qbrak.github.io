/** What the game holds back while a player is new. `done` holds the results by job. */
const TOW = 'shift-g36';
/** The very first tow: weather that stays as it is, nobody on the radio, and a look at the whole job before the close-up of the rings. */
export const calmJob = (id: string, done: Record<string, number>) => id === TOW && !done[TOW];
/** The burgundy tug keeps its moods to itself until this many jobs are done. */ const SETTLED = 2;
export const moody = (done: Record<string, number>) => Object.keys(done).length >= SETTLED;
/** Somebody who has not finished the first five jobs has no use for what is new on the ramp. */
export const newcomer = (done: Record<string, number>) => Object.keys(done).length < 5;
/** Seconds for the look at the whole job. */ export const LOOK = 4.5;
