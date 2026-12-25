/** What the training computer remembers of each lesson. */
export type Mark = { quiz?: boolean; tried?: boolean };
const KEY = 'tarmac-training';
export const load = (): Record<string, Mark> => { try { const m = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return m && typeof m === 'object' ? m : {}; } catch { return {}; /* private mode */ } };
export const store = (m: Record<string, Mark>) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* private mode */ } };
/** A lesson counts once its quiz or its practical is passed. */
export const done = (m: Record<string, Mark>, id: string) => !!(m[id]?.quiz || m[id]?.tried);
