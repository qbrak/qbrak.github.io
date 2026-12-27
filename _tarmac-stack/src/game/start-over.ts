/**
 * Everything the game keeps in the browser, by name. The website shares that storage with other pages, so nothing is ever cleared as a whole.
 * A new name goes into one of these two lists; a test finds any that is in neither.
 */
/** What somebody has done in the game. "Start over" erases it. */
export const PROGRESS = ['tarmac-done', 'tarmac-places', 'tarmac-plans', 'tarmac-run', 'tarmac-fresh', 'tarmac-seen', 'tarmac-told', 'tarmac-first', 'tarmac-training', 'tarmac-walk', 'tarmac-snow-best', 'tarmac-wands', 'tarmac-dartin', 'tarmac-coach-pushes', 'tarmac-coach-hangars'];
/** How somebody likes the game to be. It stays. */
export const SETTINGS = ['tarmac-chatter', 'tarmac-coach', 'tarmac-crew', 'tarmac-details', 'tarmac-dial', 'tarmac-folding', 'tarmac-grip', 'tarmac-guide', 'tarmac-headlights', 'tarmac-people', 'tarmac-pixels', 'tarmac-power', 'tarmac-precise', 'tarmac-quality', 'tarmac-ride-view', 'tarmac-sky', 'tarmac-soft', 'tarmac-tug', 'tarmac-view', 'tarmac-volume'];

export function erase(store: Pick<Storage, 'removeItem'>) { for (const k of PROGRESS) store.removeItem(k); }
