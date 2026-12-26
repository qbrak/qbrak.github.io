import { describe, expect, test } from 'vitest';
import { offer, rests, words, type Moment } from '../src/game/buttons.ts';
import type { RiderState } from '../src/game/rider.ts';

const at = (m: Partial<Moment>) => offer({ done: false, card: false, loose: false, ready: false, off: false, hooked: null, near: null, bar: '', still: 0, ...m });
const bar = (h: Partial<NonNullable<Moment['hooked']>>) => ({ aligning: false, brakes: false, speed: 0, home: false, ...h });

describe('buttons', () => {
  test('driving alone: none', () => expect(at({ near: true })).toEqual({ hook: '', brakes: '' }));
  test('hooking up: the pin lights up once it fits', () => { expect(at({ near: true, bar: 'close' }).hook).toBe('use'); expect(at({ near: true, bar: 'fits' }).hook).toBe('now'); });
  test('pin just in: brakes first', () => expect(at({ hooked: bar({ brakes: true }) })).toEqual({ hook: 'use', brakes: 'now' }));
  test('towing: none while it moves, brakes once it stands', () => { expect(at({ hooked: bar({ speed: 1 }) })).toEqual({ hook: '', brakes: '' }); expect(at({ hooked: bar({}), still: 1 }).brakes).toBe('use'); });
  test('standing with the brakes off: the bar can come off on a slope only', () => {
    for (const slope of [false, true]) { const hook = slope ? 'use' : ''; expect(at({ slope, hooked: bar({}), still: 1 })).toEqual({ hook, brakes: 'use' }); expect(at({ slope, hooked: bar({ home: true }), still: 1 })).toEqual({ hook, brakes: 'now' }); expect(at({ slope, hooked: bar({}), still: 1, crew: { state: 'off', rolling: false } })).toEqual({ hook, brakes: 'use' }); }
    expect(at({ slope: true, hooked: bar({ speed: 1 }) }).hook).toBe(''); expect(at({ slope: true, hooked: bar({}), still: 1, crew: { state: 'braking', rolling: false } }).hook).toBe('');
  });
  test('in the box: brakes, then the bar', () => { expect(at({ hooked: bar({ home: true }) }).brakes).toBe('now'); expect(at({ hooked: bar({ home: true, brakes: true }) })).toEqual({ hook: 'now', brakes: 'use' }); });
  test('rolling free: brakes above all else', () => expect(at({ loose: true, off: true, bar: 'fits' })).toEqual({ hook: '', brakes: 'alert' }));
  test('dead engine: only the key', () => expect(at({ off: true, hooked: bar({ brakes: true }) })).toEqual({ hook: '', brakes: '' }));
  test('result card up: none', () => expect(at({ done: true, card: true, hooked: bar({ brakes: true }) })).toEqual({ hook: '', brakes: '' }));
  test('looking around after the job: both stay within reach', () => { expect(at({ done: true, hooked: bar({ brakes: true }) })).toEqual({ hook: 'use', brakes: 'use' }); expect(at({ done: true, near: true, bar: 'fits' }).hook).toBe('use'); expect(at({ done: true, loose: true }).brakes).toBe('alert'); });
  test('in a hangar to fill one press parks it, but only where it stands inside and still', () => {
    expect(at({ park: true, hooked: bar({ home: true }) })).toEqual({ hook: 'now', brakes: 'use' }); expect(at({ park: true, hooked: bar({ home: true, speed: 1 }) }).hook).toBe(''); expect(at({ park: true, hooked: bar({}) }).hook).toBe('');
  });
  test('somebody in the cockpit: a call is always there on the bar, and the bar only drops once the brakes hold', () => {
    const crew = (state: RiderState, rolling = false) => ({ state, rolling });
    expect(at({ hooked: bar({ speed: 1 }), crew: crew('off', true) })).toEqual({ hook: '', brakes: 'use' }); expect(at({ hooked: bar({ brakes: true }), crew: crew('set') })).toEqual({ hook: 'use', brakes: 'now' });
    expect(at({ hooked: bar({ home: true }), crew: crew('off') })).toEqual({ hook: '', brakes: 'now' }); expect(at({ hooked: bar({ home: true, brakes: true }), crew: crew('set') })).toEqual({ hook: 'now', brakes: 'use' });
    expect(at({ crew: crew('off', true) }).brakes).toBe('alert'); expect(at({ near: true, crew: crew('set') }).brakes).toBe('');
  });
});

describe('words', () => {
  test('a lit button is not named as well', () => { expect(words('The hangar is shut. Tap Open door.')).toBe('The hangar is shut.'); expect(words('Tap Release brakes.')).toBe(''); expect(words('Let it stop.')).toBe('Let it stop.'); });
  test('plain words leave, numbers and trouble stay', () => { expect(rests('Put it in the blue box.', 5, false)).toBe(false); expect(rests('Put it in the blue box.', 7, false)).toBe(true); expect(rests('Forward 1.6 m.', 60, false)).toBe(false); expect(rests('The engine died.', 60, true)).toBe(false); expect(rests('', 0, false)).toBe(true); });
});
