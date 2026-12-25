/** What the game and tools/crowd agree on. */
/** What a corner of a passenger belongs to. The shader knows them by number. */
export const ZONE = { own: 0, top: 1, legs: 2, hair: 3, shoes: 4, cap: 5, vest: 6, skin: 7, pack: 8, tote: 9, roller: 10, pole: 11, phone: 12, glasses: 13, wand: 14, ears: 15, metal: 16 } as const;
/** Ways to move. The first eight and `clear` and `slow` go round; `clear` to `lift` are only for those who work on the ramp. */
export const CLIPS = ['walk', 'roll', 'phone', 'strap', 'down', 'downbag', 'up', 'upbag', 'stand', 'wait', 'hold', 'clear', 'slow', 'still', 'pat', 'stop', 'lift'] as const;
export type Clip = (typeof CLIPS)[number];
/** Pictures in one round. */ export const FRAMES = 16;
/** The stairs they were taught to walk, metres. The steps at the airliner's door are built to the same numbers. */ export const TREAD = 4.25 / 11, RISE = 2.51 / 12;
