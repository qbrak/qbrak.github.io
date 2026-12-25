import { make, type SoundId } from './catalogue.ts';
/** Makes one sound at a time away from the game, so nothing stutters. */
const me = self as unknown as { onmessage: (e: { data: SoundId }) => void; postMessage: (m: unknown, give?: Transferable[]) => void };
me.onmessage = e => { const m = make(e.data); me.postMessage({ id: e.data, ...m }, m.data.map(x => x.buffer)); };
