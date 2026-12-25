import { AIRCRAFT, bayOf, doorway, trackOf, tugFor, type DoorSpec, type Obstacle, type Pose, type Zone } from '../../engine/index.ts';

/** A beam across a hangar with `lo` metres under it. With a slot, it is missing for `w` metres around `x`, so that a fin can pass. */
export interface Beam { z: number; lo: number; slot?: { x: number; w: number } }
/** `stay`: stands there and cannot be hooked up. `in`: has to end inside the hangar or box. `box`: has to end in the box on the ramp. */
export type Goal = 'stay' | 'in' | 'box';
export interface JobPlane { type: string; goal: Goal; /** Where it stands at the start. Left out, the solver finds a place outside: see jobs.json. */ at?: Pose }
export interface JobDef {
  id: string; name: string; /** 1 to 4. */ part: number; /** The one thing this job is about, for the menu. */ idea: string;
  brief: string; how: string; planes: JobPlane[];
  /** The place to fill. `h` makes it a hangar with that much clear height, or else it is lines painted on the ramp. */ zone: Zone; h?: number; beams?: Beam[];
  /** Second place, out on the ramp. */ box?: Zone; /** Fences and masts. */ things?: Obstacle[];
  /** This one has to be able to leave first: pulled straight out with nobody else moved. */ first?: number;
  /** The tug has to be outside too. */ tugOut?: boolean; /** Goes in across the corners, so either diagonal counts as straight. */ diagonal?: boolean; /** The way in goes round something, which the wheel hint does not know about. */ noHint?: boolean; /** Work for the hands more than for the head: the tip is on the card from the start. */ told?: boolean;
}
const OUT = -Math.PI / 2, IN = Math.PI / 2, DOOR = -10;
/** A hangar floor with its door at z = -10. */
const hall = (w: number, d: number): Zone => ({ x: 0, z: DOOR - d / 2, w, d });
const p = (x: number, z: number, yaw = OUT): Pose => ({ x, z, yaw });
export const fence = (x: number, z: number, w: number, side = false): Obstacle => ({ name: 'fence', x, z, w: side ? 0.4 : w, d: side ? w : 0.4, h: 2.4 });
export const mast = (x: number, z: number): Obstacle => ({ name: 'light mast', x, z, w: 0.6, d: 0.6, h: 12 });

export const PARTS = ['One plane, one trick', 'Tight moves', 'Who goes where', 'A full house'];

export const JOBS: JobDef[] = [
  { id: 'j-under', part: 1, name: 'One More In', idea: 'Hardly any floor left', zone: hall(22.2, 13.2), h: 6,
    brief: 'The Caravan is already in and there is hardly any floor left. The Bonanza has to sleep here too.', how: 'The Caravan\'s wing is over 2.6 m up at the tip. The Bonanza\'s is 1.3 m. Come in straight and close to the right wall.',
    planes: [{ type: 'v35', goal: 'in' }, { type: 'c208', goal: 'stay', at: p(-2.9, -15.55) }] },
  { id: 'j-ten', noHint: true, part: 1, name: 'Ten Degrees', idea: 'Left in an awkward place', zone: { x: 0, z: -20, w: 12.6, d: 10 },
    brief: 'The Bonanza was left close to its spot, but well off to the side. Its nose wheel only takes 10 degrees.', how: 'Do not try to save it from here. Pull it away from the row until you are lined up, then push straight back.',
    planes: [{ type: 'v35', goal: 'in', at: p(-7, -5.5) }, { type: 'g58', goal: 'stay', at: p(-13.2, -18.9) }, { type: 'ttx', goal: 'stay', at: p(13, -18.9) }, { type: 'c208', goal: 'stay', at: p(-28.6, -18.5) }] },
  { id: 'j-corner', told: true, part: 1, name: 'Right Angle', idea: 'A fence in front of the door', zone: hall(18.2, 17.5), h: 6, things: [fence(6, 16.5, 60)],
    brief: 'A fence runs right along the front of the hangar. The Citation comes in sideways and has to turn straight through the door.', how: 'The Citation takes 90 degrees at the nose wheel. It swings around its main wheels, and swinging takes room: start a few metres before they are level with the door.',
    planes: [{ type: 'c560', goal: 'in', at: p(16, 3, 0) }] },
  { id: 'j-tri', told: true, part: 1, name: 'Crop Duster Backwards', idea: 'Pushing on the triangle', zone: hall(20.4, 13), h: 6,
    brief: 'The Air Tractor tows on the triangle, so there is no nose wheel to help you. Push it in tail first.', how: 'Only the hook pivots, so it folds quickly. Steer to the side the yellow line curls to, and pull out until it is straight if it folds.',
    planes: [{ type: 'at8t', goal: 'in' }] },

  { id: 'j-mast', noHint: true, told: true, part: 2, name: 'The Light Mast', idea: 'A mast in the way', zone: hall(18.6, 16.4), h: 6, things: [mast(-0.5, 13)],
    brief: 'Somebody put a light mast right in front of this door. The PC-12 has to go round it and in.', how: 'You cannot be straight outside. Pass the mast at an angle and straighten up as the wings go through the door.',
    planes: [{ type: 'pc12', goal: 'in' }] },
  { id: 'j-duck', part: 2, name: 'Duck Out', idea: 'Mind your own way out', zone: hall(18.4, 24), h: 6, beams: [{ z: -14.7, lo: 3.3 }], tugOut: true,
    brief: 'The beam is 3.3 m up and the Caravan\'s fin is 4.7 m. Get the Caravan in, and then get your tug out again.', how: 'Nose first, with the fin just short of the beam. The way out for the tug is under the Caravan\'s own wing, outside the strut.',
    planes: [{ type: 'c208', goal: 'in' }] },
  { id: 'j-diamond', diagonal: true, part: 2, name: 'Corner to Corner', idea: 'A box smaller than the wing', zone: { x: 0, z: -20, w: 15, d: 15 }, things: [fence(0, -28, 17), fence(-8.3, -20.5, 15, true)],
    brief: 'The box is 15 m wide. The PC-12\'s wing is 16.3 m. It still goes in, all of it.', how: 'A plane seen from above is a cross. Stand it at 45 degrees, with its tail in the corner of the fence.',
    planes: [{ type: 'pc12', goal: 'in' }] },
  { id: 'j-parallel', part: 2, name: 'Parallel Park', idea: 'One free place along the fence', zone: { x: -0.7, z: -18, w: 13.4, d: 13 }, things: [fence(0, -25.6, 60)],
    brief: 'Three planes stand nose to tail along the fence, and one place is free. Put the TTx in it, side on, just like a car.', how: 'Back in at an angle. Once the tail is in, turn the nose wheel hard, but stay just under its 45 degrees.',
    planes: [{ type: 'ttx', goal: 'in' }, { type: 'g58', goal: 'stay', at: p(-11.5, -18, 0) }, { type: 'v35', goal: 'stay', at: p(18.3, -18, 0) }, { type: 'c90', goal: 'stay', at: p(30.8, -17, 0) }] },

  { id: 'j-low', part: 3, name: 'The Low Room', idea: 'A beam over the back half', zone: hall(18.4, 22.4), h: 6, beams: [{ z: -22, lo: 3.3 }],
    brief: 'The back half of this hangar has a beam at 3.3 m. A King Air 90 and a Baron both have to sleep here.', how: 'The King Air\'s fin is 4.3 m, the Baron\'s 3.0 m. Decide who goes first before you hook up.',
    planes: [{ type: 'g58', goal: 'in' }, { type: 'c90', goal: 'in' }] },
  { id: 'j-six', part: 3, name: 'Wheels Up at Six', idea: 'One leaves early', zone: hall(26, 26), h: 7, first: 0,
    brief: 'Three planes for the night. The Encore leaves at six in the morning, so nobody may stand in its way.', how: 'It has to come straight out without anyone else being moved. Fill the hangar around that.',
    planes: [{ type: 'c56e', goal: 'in' }, { type: 'pc12', goal: 'in' }, { type: 'g58', goal: 'in' }] },
  { id: 'j-dig', part: 3, name: 'The One at the Back', idea: 'The one you need is at the back', zone: hall(25.6, 30.6), h: 7, box: { x: -22, z: 12, w: 20, d: 20 },
    brief: 'The Avanti at the back is wanted on the ramp. Do both of the others really have to move? At the end those two are inside again.', how: 'Only the Caravan is in the way. The Avanti\'s wing is 1.8 m up and passes over the Baron\'s wing, which is 1.4 m.',
    planes: [{ type: 'c208', goal: 'in', at: p(-3.4, -15.7) }, { type: 'p180', goal: 'box', at: p(-4.7, -30.8) }, { type: 'g58', goal: 'in', at: p(6.4, -14.2) }] },

  { id: 'j-beside', part: 4, name: 'Either Side of the Tail', idea: 'One jet fills the whole hangar', zone: hall(33, 32.4), h: 9.4, first: 2,
    brief: 'The Global fills this hangar from wall to wall, and it leaves first in the morning. Two Barons have to go in too.', how: 'Behind a swept wing there is an empty corner on each side of the tail. Put the small ones there first.',
    planes: [{ type: 'g58', goal: 'in' }, { type: 'g58', goal: 'in' }, { type: 'glex', goal: 'in' }] },
  { id: 'j-four', part: 4, name: 'Four for the Night', idea: 'Four planes, and the order matters', zone: hall(26.3, 24.6), h: 7,
    brief: 'A PC-12, a Caravan, a Baron and a Bonanza, and hardly any floor to spare.', how: 'The Caravan is the only one that others can hide under, and the PC-12 has the only high tail.',
    planes: [{ type: 'pc12', goal: 'in' }, { type: 'c208', goal: 'in' }, { type: 'g58', goal: 'in' }, { type: 'v35', goal: 'in' }] },
  { id: 'j-beam4', part: 4, name: 'Room for Four', idea: 'A low beam and four planes', zone: hall(30, 26), h: 6, beams: [{ z: -24.5, lo: 3.3 }],
    brief: 'A beam at 3.3 m over the back. A King Air 90, a Caravan, a Baron and a TTx.', how: 'Two of them fit under the beam. The other two have to share the front, and one has a high wing.',
    planes: [{ type: 'g58', goal: 'in' }, { type: 'ttx', goal: 'in' }, { type: 'c90', goal: 'in' }, { type: 'c208', goal: 'in' }] },
  { id: 'j-full', part: 4, name: 'Full Board', idea: 'Everything you know', zone: hall(30.5, 29.5), h: 7, first: 0,
    brief: 'Five planes, one hangar, and the Encore leaves first.', how: 'Plan it before you hook up. Start with the lane the Encore needs, then find room for the rest around it.',
    planes: [{ type: 'c56e', goal: 'in' }, { type: 'pc12', goal: 'in' }, { type: 'c208', goal: 'in' }, { type: 'g58', goal: 'in' }, { type: 'v35', goal: 'in' }] },
];

/** The tug for the heaviest aircraft that has to be moved. */
export const tugOf = (j: JobDef) => tugFor(j.planes.filter(q => q.goal !== 'stay').map(q => AIRCRAFT[q.type]).reduce((a, b) => (a.mtow > b.mtow ? a : b)));
export const doorOf = (j: JobDef): DoorSpec | undefined => (j.h ? doorway(j.zone, j.h) : undefined);
/** The tug begins at an aircraft that is already in the hangar, or at one so close that the doors could not open past its wing. */ export const opened = (j: JobDef, begin: number) => j.id === 'j-corner' || !!j.h && !!j.planes[begin].at && j.planes[begin].at!.z < j.zone.z + j.zone.d / 2;
/** Walls, door head and beams, then whatever stands on the ramp. */
export function solids(j: JobDef): Obstacle[] {
  const { x, z, w, d } = j.zone, h = j.h, t = 0.6, m = 0.5, out: Obstacle[] = []; if (h) {
    const top = h + 1.5, y = z + d / 2 + m, l = x - w / 2 - m, r = x + w / 2 + m, bay = bayOf(w + 2 * m), track = trackOf(w + 2 * m);
    out.push({ name: 'hangar back wall', x, z: z - d / 2 - m - t / 2, w: w + 2 * m + 2 * t, d: t, h }, { name: 'hangar left wall', x: l - t / 2, z: z + track / 2, w: t, d: d + 2 * m + track, h }, { name: 'hangar right wall', x: r + (t + bay) / 2, z: z + track / 2, w: t + bay, d: d + 2 * m + track, h }, { name: 'door head', x, z: y - 0.15, w: w + 2 * m, d: 0.3, lo: h, h: top });
    for (const b of j.beams ?? []) { const put = (a: number, c: number) => { if (c - a > 0.05) out.push({ name: 'low beam', x: (a + c) / 2, z: b.z, w: c - a, d: 0.35, lo: b.lo, h: top }); }; if (b.slot) { put(l, b.slot.x - b.slot.w / 2); put(b.slot.x + b.slot.w / 2, r); } else put(l, r); }
  } return [...out, ...(j.things ?? [])];
}
