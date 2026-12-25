import type { Pose } from '../engine/index.ts';
export interface Bag { /** Three-letter code on the tag. */ to: string; name: string; /** Pounds. */ lb: number; kind: 'case' | 'duffel' | 'skis' | 'box' }
export type Leg = { do: 'loader' | 'cater'; /** Door, as metres aft of the nose in the drawing of the type. */ door: number } | { do: 'bags'; carts: number; bags: Bag[] } | { do: 'out' };
export interface Job {
  id: string; name: string; type: string; flight: string; to: string; city: string; brief: string; how: string; legs: Leg[];
  /** Something already standing at a door. */ there?: { kind: 'loader' | 'cater'; door: number }[];
  others?: { id: string; type: string; pose: Pose }[]; /** Minutes until it has to be done, for the best result. */ clock?: number;
}
const N = -Math.PI / 2;
/** Last names on the tags are invented. A tag for another city goes back on the cart. */
const bags = (to: string, wrong: Record<number, string>, n: number, seed: number): Bag[] => { const names = ['Olson', 'Reyes', 'Kowalski', 'Bird', 'Hansen', 'Marsh', 'Lindqvist', 'Yellowtail', 'Burke', 'Tran', 'Schmidt', 'Avila', 'Novak', 'Pruitt'], kinds: Bag['kind'][] = ['case', 'duffel', 'case', 'case', 'skis', 'box', 'duffel']; return Array.from({ length: n }, (_, i) => { const k = kinds[(i * 3 + seed) % 7]; return { to: wrong[i] ?? to, name: names[(i * 5 + seed) % 14], lb: k === 'skis' ? 24 + (i * 7) % 9 : 28 + (i * 13 + seed * 5) % 31, kind: k }; }); };

/** Easy to hard. Bags go in on the right side of the aircraft, meals too, behind and ahead of the holds. */
export const JOBS: Job[] = [
  { id: 'first-bags', name: 'First bags', type: 'a20n', flight: '514', to: 'LAS', city: 'Las Vegas', brief: 'Bags for Las Vegas, into the forward hold of an A320. Bring the belt loader, then the carts, then load.', how: 'Stop about 3 m off and check your brakes. Then raise the belt to the sill, and creep in until the end is a hand off the skin.',
    legs: [{ do: 'loader', door: 8.9 }, { do: 'bags', carts: 2, bags: bags('LAS', { 4: 'PHX' }, 8, 1) }, { do: 'out' }] },
  { id: 'breakfast', name: 'Breakfast for 180', type: 'a20n', flight: '622', to: 'AZA', city: 'Phoenix', brief: 'The front galley needs its trolleys. You drive the catering truck to the forward door on the right side.', how: 'Stop short, legs down, box up to just under the sill, then slide the bridge out. The door swings out over your platform, so stay below it.',
    legs: [{ do: 'cater', door: 5.13 }, { do: 'out' }] },
  { id: 'aft-hold', name: 'Behind the wing', type: 'b738', flight: '1187', to: 'MSP', city: 'Minneapolis', brief: 'A 737 with everything in the aft hold. The door is low and the wing is in the way on one side.', how: 'Come from the tail side. Carts cut the corner, so swing wide, and never plan on backing them up.',
    legs: [{ do: 'loader', door: 27.97 }, { do: 'bags', carts: 3, bags: bags('MSP', { 2: 'MSO', 7: 'DEN' }, 10, 3) }, { do: 'out' }] },
  { id: 'slot', name: 'Next to the loader', type: 'b738', flight: '1190', to: 'SLC', city: 'Salt Lake City', brief: 'The belt loader is still at the aft hold, and the aft galley is right beside it. There is less than two meters to spare.', how: 'Get square to the aircraft early. From 5 m out it is too late to fix the angle.',
    there: [{ kind: 'loader', door: 27.97 }], legs: [{ do: 'cater', door: 31.9 }, { do: 'out' }] },
  { id: 'full-turn', name: 'Full turn', type: 'a20n', flight: '518', to: 'LAS', city: 'Las Vegas', brief: 'Bags and meals, both at the back, with a full ramp around you and a departure to make.', how: 'The loader stays at the hold while you bring the truck in next to it.', clock: 7,
    others: [{ id: 'p1', type: 'c560', pose: { x: -34, z: -4, yaw: N } }, { id: 'p2', type: 'pc12', pose: { x: -33, z: 15, yaw: N } }, { id: 'p3', type: 'b350', pose: { x: 33, z: -2, yaw: N } }],
    legs: [{ do: 'loader', door: 24.7 }, { do: 'bags', carts: 3, bags: bags('LAS', { 1: 'LAX', 5: 'PHX', 9: 'LAX' }, 12, 5) }, { do: 'cater', door: 29.6 }, { do: 'out' }] },
];
