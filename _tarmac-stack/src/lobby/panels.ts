/** What stands where on the screen of the training desk. No drawing in here, so it can be tested on its own. */
export const PAGE = { w: 1240, h: 800 };
export interface Item { id: string; name: string; done: boolean }
/** Something to press. `id` is `start`, `lesson:hook`, `next`, `job:shift-c90`, `all` or `tab:board`. */
export interface Region { id: string; x: number; y: number; w: number; h: number; name: string; side: string; look: 'go' | 'now' | 'row' | 'done' | 'tab' }
export interface Panel { title: string; side: string; /** What the big button is about. */ about: string; regions: Region[] }
/** The two things the screen can show, on tabs in the bar at the top. A finger gets a little more than what is drawn. */
export const TABS: Region[] = [{ id: 'tab:training', x: 116, y: 0, w: 290, h: 96, name: 'Training', side: '', look: 'tab' }, { id: 'tab:board', x: 406, y: 0, w: 350, h: 96, name: 'Today\'s jobs', side: '', look: 'tab' }];
/** Where the moving picture goes. */ export const FILM = { x: 36, y: 132, w: 660, h: 426 };
const GO = { x: 36, y: 660, w: 660, h: 104 }, LIST = { x: 732, y: 132, w: 472 };

/** The lessons, and a button for the one that comes next. */
export function training(list: Item[]): Panel {
  const n = list.filter(l => l.done).length, next = list.find(l => !l.done) ?? null, row = 632 / list.length;
  return { title: 'Training', side: n ? `${n} of ${list.length} done` : `${list.length} short lessons`, about: next?.name ?? 'All lessons done', regions: [
    { id: 'start', ...GO, name: !next ? 'Open your certificate' : n ? 'Next lesson' : 'Start training', side: '', look: 'go' },
    ...list.map((l, i): Region => ({ id: `lesson:${l.id}`, ...LIST, y: LIST.y + i * row, h: row, name: l.name, side: l.done ? 'Done' : '', look: l.done ? 'done' : l === next ? 'now' : 'row' })) ] };
}
/** Today's jobs: a page of the list round the one that comes next, however long the list is. */
export function planes(list: Item[], rows = 8): Panel {
  const n = list.filter(l => l.done).length, at = list.findIndex(l => !l.done), next = list[at] ?? null, long = list.length > rows, show = long ? rows - 1 : list.length, from = Math.max(0, Math.min(list.length - show, (at < 0 ? 0 : at) - 1)), row = Math.min(80, 632 / (show + (long ? 1 : 0)));
  return { title: 'Today\'s jobs', side: `${n} of ${list.length} done`, about: next?.name ?? 'All done', regions: [
    { id: next ? 'next' : 'all', ...GO, name: next ? 'Start this one' : 'Pick one again', side: '', look: 'go' },
    ...list.slice(from, from + show).map((l, i): Region => ({ id: `job:${l.id}`, ...LIST, y: LIST.y + i * row, h: row, name: l.name, side: l.done ? 'Done' : '', look: l.done ? 'done' : l === next ? 'now' : 'row' })),
    ...(long ? [{ id: 'all', ...LIST, y: LIST.y + show * row, h: row, name: `All ${list.length} jobs`, side: '', look: 'row' } as Region] : []) ] };
}
/** What is under a point of the page. The picture and the name below it belong to the big button, so a finger has all of that side to hit. */
export const under = (p: Panel, x: number, y: number) => (y < 116 ? TABS.find(r => x < r.x + r.w) ?? null : p.regions.find(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) ?? (x < FILM.x + FILM.w && y >= FILM.y ? p.regions[0] : null));
