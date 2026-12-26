import type { Name } from '../../render/people/asset.ts';
import type { Line } from './lines.ts';

/** What the crew shouts at somebody on foot who comes close to a running engine: first a warning, then the last one. No jokes here. */
export const DANGER: Record<'propeller' | 'intake', [Line[], Line[]]> = {
  propeller: [
    [{ who: 'lou', text: 'Hey! That propeller is turning. Stay back!', mood: 'stern', act: 'stop' }, { who: 'roz', text: 'Propeller! Go around, behind the wing!', mood: 'stern', act: 'stop' }, { who: 'cody', text: 'Watch out! The engines are running!', mood: 'worry', act: 'stop' }],
    [{ who: 'lou', text: 'Stop! Stop right there!', mood: 'surprise', act: 'stop' }, { who: 'roz', text: 'Stop! Back up, now!', mood: 'surprise', act: 'stop' }, { who: 'cody', text: 'Stop! Stop!', mood: 'surprise', act: 'stop' }],
  ],
  intake: [
    [{ who: 'lou', text: 'Hey! Engines running on that jet. Stay out from in front!', mood: 'stern', act: 'stop' }, { who: 'roz', text: 'Not in front of that engine! It pulls you in!', mood: 'stern', act: 'stop' }, { who: 'cody', text: 'Watch out! That jet is running!', mood: 'worry', act: 'stop' }],
    [{ who: 'lou', text: 'Stop! Get away from that engine!', mood: 'surprise', act: 'stop' }, { who: 'roz', text: 'Stop! Back up, now!', mood: 'surprise', act: 'stop' }, { who: 'cody', text: 'Stop! Stop!', mood: 'surprise', act: 'stop' }],
  ],
};
/** Who calls: the first of those `near`, or Lou over the radio, who sees everything. */
export const caller = (kind: 'propeller' | 'intake', last: boolean, near: readonly Name[]): Line => { const all = DANGER[kind][last ? 1 : 0]; return near.map(n => all.find(q => q.who === n)).find(q => !!q) ?? all[0]; };
