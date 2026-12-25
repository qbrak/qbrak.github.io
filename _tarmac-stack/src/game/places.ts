/** Where a hangar job stood when a plane was last parked. Kept in the browser, one place for each job, so a long job can wait until tomorrow. */
const KEY = 'tarmac-places', MOST = 6;
export interface Place<S> { snap: S; /** Planes that are in, out of so many. */ inside: number; of: number }
type Shelf = Pick<Storage, 'getItem' | 'setItem'>;

export class Places<S> {
  constructor(private store: () => Shelf, private usable: (s: S) => boolean) {}
  private read(): Record<string, Place<S>> { try { const v = JSON.parse(this.store().getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; /* private mode, or damaged */ } }
  private write(all: Record<string, Place<S>>) { try { this.store().setItem(KEY, JSON.stringify(all)); } catch { /* private mode or full */ } }
  /** The newest goes last, and the oldest make room. */
  keep(id: string, p: Place<S>) { const { [id]: _, ...rest } = this.read(); this.write(Object.fromEntries([...Object.entries(rest).slice(1 - MOST), [id, p]])); }
  /** An update of the game may have changed the job. Then the place is no good any more. */
  get(id: string): Place<S> | null { const p = this.read()[id]; return p && p.inside > 0 && p.inside < p.of && this.usable(p.snap) ? p : null; }
  drop(id: string) { const all = this.read(); if (id in all) { delete all[id]; this.write(all); } }
}
