import type { Approach, Level } from './levels.ts';
/**
 * One way through the handmade jobs: each brings one problem the player has not had before, or puts two known ones together. `news` names the problem on
 * the start card, never the answer. The first two parts teach the hands, so they show their tip at once; after that the player asks for it.
 */
export const STEPS: { part: string; /** Tips are shown without asking. */ taught?: boolean; jobs: [id: string, news: string][] }[] = [
  { part: 'One plane outside', taught: true, jobs: [
    ['shift-g36', 'a plane on a tow bar'],
    ['shift-g36-tie', 'tie-downs to hit, and standing straight'],
    ['shift-at8t', 'a gap, and a plane without a nose wheel'],
    ['shift-c90', 'pushing instead of pulling'],
    ['snow-first', 'snow, and a plow to move it'],
  ] },
  { part: 'Pushing into tight places', taught: true, jobs: [
    ['shift-b350', 'a turn on the way in'],
    ['j-under', 'walls, and somebody already inside'],
    ['j-duck', 'the tug has to come out too'],
    ['j-tri', 'pushing a plane without a nose wheel'],
    ['j-diamond', 'a wing wider than the box'],
  ] },
  { part: 'Who goes where', jobs: [
    ['j-low', 'two planes and a low beam'],
    ['j-corner', 'no room outside the door'],
    ['j-ten', 'a bad place to start from'],
    ['snow-tracks', 'snow that turns to ice under your wheels'],
    ['snow-row', 'old packed snow, and wings beside the lane'],
    ['j-dig', 'getting one out again'],
    ['j-parallel', 'one free place in a row along a fence'],
  ] },
  { part: 'Bigger and longer', jobs: [
    ['j-six', 'one of them leaves early'],
    ['j-mast', 'something in the way outside'],
    ['j-beam4', 'four planes'],
    ['snow-storm', 'snow that keeps coming down'],
    ['j-beside', 'a jet from wall to wall'],
  ] },
  { part: 'Everything you know', jobs: [
    ['j-full', 'five planes, and one leaves early'],
    ['stack-q400', 'an airliner that shares its hangar with four others'],
    ['stack-packed', 'seven planes, hardly a metre to spare'],
  ] },
];
export const ORDERED = STEPS.flatMap(s => s.jobs.map(([id]) => id));
export const NEWS = STEPS.flatMap(s => s.jobs.map(([, news]) => news));
/** Is the tip on the start card from the beginning? */
export const TAUGHT = new Set(STEPS.filter(s => s.taught).flatMap(s => s.jobs.map(([id]) => id)));
/** Where the tug starts, for jobs that would all begin with the same hookup. With `back` 0 it is on the bar already: those jobs are about the push. */
const ON = { back: 0, side: 0, yaw: 0, bar: 0 };
export const STARTS: Record<string, Approach> = {
  ...Object.fromEntries(['j-ten', 'j-corner', 'j-mast', 'j-diamond', 'j-parallel', 'j-duck'].map(id => [id, ON])),
  'j-low': { back: 5, side: 0.8, yaw: 8, bar: 0 },
  'j-six': { back: 4, side: -0.4, yaw: -5, bar: 0 }, 'j-beside': { back: 4, side: 0.5, yaw: 6, bar: 0 }, 'j-beam4': { back: 4, side: -0.6, yaw: -7, bar: 0 }, 'stack-q400': { back: 5, side: 0, yaw: 0, bar: 0 }, 'j-full': { back: 3.5, side: 0.6, yaw: 6, bar: 0 }, 'stack-packed': { back: 2.5, side: -0.2, yaw: -3, bar: 0 },
};
export const inOrder = (all: Level[]) => ORDERED.map(id => all.find(l => l.id === id)!);
