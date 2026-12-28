import plans from './plans.json' with { type: 'json' };
import stacks from './stacks.json' with { type: 'json' };
import type { Site } from '../render/billings.ts';
import { AIRCRAFT, bayOf, doorway, trackOf, tugFor, type DoorSpec, type Obstacle, Pose, Zone } from '../engine/index.ts';
import { fromNorth, inBox, lineOf, onSpot, onTies, tied } from './tie-spots.ts';
/** Where the tug starts: `back` metres short of the bar, `side` metres off line, `yaw` degrees crooked, bar swung `bar` degrees. */
export interface Approach { back: number; side: number; yaw: number; bar: number }

import type { SnowJob } from '../snow/jobs.ts';
/** Extra rules for a job from the job pack. */
export interface JobRules {
  /** 1 to 4. */ part: number; idea: string; /** The place to fill is a hangar, not lines on the ramp. */ hall: boolean;
  /** Tows it can be done in. */ tows: number; /** The aircraft the tug starts at. */ begin: string; /** Second place, out on the ramp, for the aircraft in `out`. */ box?: Zone; out: string[];
  /** This one has to be able to come straight out with nobody else moved. */ first?: string; /** The tug has to be out of the hangar too. */ tugOut?: boolean;
  /** The hangar door stands open at the start, because the tug begins at an aircraft inside. */ opened?: boolean; /** The way in goes round something, which the wheel hint does not know about. */ noHint?: boolean; /** The tip is on the start card without asking. */ told?: boolean; /** Parked across the corners: either diagonal is straight. */ diagonal?: boolean;
}
export interface Level {
  id: string; name: string; brief: string; tug: string; zone: Zone;
  aircraft: { id: string; type: string; pose: Pose }[];
  obstacles?: Obstacle[];
  /** The hangar's door, shut when the job starts. Its panels slide to the right. */ door?: DoorSpec;
  /** Aircraft already on stand. They stay where they are and must not be touched. */ parked?: { id: string; type: string; pose: Pose }[];
  /** Which Edwards hangar the job stands at, which row of tie-downs it ends on, or the open ramp. */ site?: Site; /** A hangar to fill: the player chooses the order and the places. */ stack?: boolean; /** An order that works for `plan`, as indexes into `aircraft`. */ order?: number[];
  /** Set on shift levels: the job opens with this hookup, then moves the same aircraft. */ hookup?: Approach;

  /** Set on the jobs in src/game/jobs. */ job?: JobRules;
  /** Two people walk at the wingtips and one sits in the cockpit, in place of the automatic crew. */ walkers?: boolean;
  /** The job is done only when the tug is out of the hangar again. */ tugOut?: boolean;
  /** Metres the real buildings stand further back than usual, negative, for a job that needs the whole ramp. */ back?: number;
  /** How to do it, one line for the start card. */ how: string;
  /** One arrangement that fits, found by scripts/solve.ts and checked by the tests. Shown as the parking plan. */
  plan: Pose[];
  /** Snow to clear first. */ snow?: SnowJob;
}
const N = Math.PI / 2;
/** Line aircraft up facing the parking area, `gap` metres between wingtips. */
function row(types: [string, number][], z: number, gap: number, yaw = N) {
  const total = types.reduce((s, [, w]) => s + w, 0) + gap * (types.length - 1); let x = -total / 2;
  return types.map(([type, w], i) => { const p = { id: `${type}-${i}`, type, pose: { x: x + w / 2, z, yaw } }; x += w + gap; return p; });
}
/** Three walls. The right one is as wide as the bay that the open door panels stand in, and both sides reach past the door's rails. */
export function hangar(z: Zone, h: number): Obstacle[] {
  const t = 0.6, m = 0.5, bay = bayOf(z.w + 2 * m), track = trackOf(z.w + 2 * m);
  return [
    { name: 'hangar back wall', x: z.x, z: z.z - z.d / 2 - m - t / 2, w: z.w + 2 * m + 2 * t, d: t, h },
    { name: 'hangar left wall', x: z.x - z.w / 2 - m - t / 2, z: z.z + track / 2, w: t, d: z.d + 2 * m + track, h },
    { name: 'hangar right wall', x: z.x + z.w / 2 + m + (t + bay) / 2, z: z.z + track / 2, w: t + bay, d: z.d + 2 * m + track, h },
  ];
}
const P = plans as Record<string, Pose[]>;
const lvl = (l: Omit<Level, 'plan' | 'how'> & { plan?: Pose[]; how?: string }): Level => ({ how: 'Pull it back or push it in, whichever suits the spot.', ...l, plan: l.plan ?? P[l.id] ?? [] });
/** Pose that centres an aircraft on (x, z) with its nose pointing out of the stand. */
function onStand(type: string, x: number, z: number): Pose { const s = AIRCRAFT[type]; return { x, z: z - (s.noseOverhang + (s.taildragger ? 0 : s.wheelbase) - s.length / 2), yaw: -N }; }
/** The same, with its nose pointing into the stand. */
function noseIn(type: string, x: number, z: number): Pose { return { x, z: 2 * z - onStand(type, x, z).z, yaw: N }; }
const stand = (type: string, x: number, z: number) => ({ id: `parked-${type}-${Math.round(x)}`, type, pose: onStand(type, x, z) });
const hz: Zone = { x: 0, z: -30, w: 27, d: 26 };
/** Hookup game: one aircraft after another. The tug starts `back` metres short, `side` metres off line and `yaw` degrees crooked, with the bar swung `bar` degrees. */
export const HOOKUPS: (Approach & { name: string; type: string })[] = [
  { name: 'Bonanza', type: 'v35', back: 1.6, side: 0.25, yaw: 4, bar: 0 }, { name: 'PC-12', type: 'pc12', back: 2.2, side: -0.5, yaw: -7, bar: 8 }, { name: 'Air Tractor', type: 'at8t', back: 3.2, side: 0.6, yaw: 9, bar: 0 },
  { name: 'Citation 560', type: 'c560', back: 4.2, side: -0.8, yaw: -12, bar: -15 }, { name: 'Q400', type: 'q400', back: 5.5, side: 1, yaw: 14, bar: 22 },
];
/** One aircraft on its own line, or on the open ramp when it has none. */
const standing = (type: string): Pick<Level, 'site' | 'aircraft'> => { const line = lineOf(type); return { site: line, aircraft: [{ id: 'p', type, pose: line === 'apron' ? { x: 0, z: 0, yaw: N } : tied(line, type) }] }; };
export const hookupLevel = (round: number): Level => ({ id: 'hookup', hookup: HOOKUPS[round], name: `Hookup ${round + 1} of ${HOOKUPS.length}`, brief: 'Drive slowly until the ring on the front of your tug sits between the two rings of the towbar. Stop, then drop the pin.', how: 'The pin only drops when all three rings are in one line. The button Drop pin turns white when it fits. A touch or a missed pin costs 5 seconds. Ram the bar three times and you are sent home.', tug: tugFor(AIRCRAFT[HOOKUPS[round].type]).id, zone: { x: 0, z: -9000, w: 1, d: 1 }, ...standing(HOOKUPS[round].type), plan: [] });
/** Any aircraft on the open ramp, with no job to do. */
export function freeLevel(type: string): Level {
  const s = AIRCRAFT[type], tug = tugFor(s).id; return { id: 'free', name: s.name, brief: 'Open ramp. Pull it, push it, find its limits.', how: 'No rush and no rules here.', tug, site: 'apron', zone: { x: 0, z: -45 - s.length, w: s.span + 5, d: s.length + 5 }, aircraft: [{ id: type, type, pose: { x: 0, z: 10, yaw: Math.PI / 2 } }], plan: [{ x: 0, z: -45 - s.length + (s.noseOverhang + (s.taildragger ? 0 : s.wheelbase)) - s.length / 2, yaw: Math.PI / 2 }] };
}
export const LEVELS: Level[] = [
  inBox(onSpot(lvl({ id: 'first', name: 'First tow', brief: 'Pull the Bonanza into the painted box. Start in first, lever gently to Reverse, and go very slowly until the airplane moves too.', tug: 'open5', zone: { x: 8, z: -24, w: 13, d: 12 }, aircraft: [{ id: 'v35-0', type: 'v35', pose: { x: 6, z: 9, yaw: N } }], plan: [noseIn('v35', 8, -24)] }), 'small')),
  onTies(onSpot(lvl({ id: 'slot', name: 'Fill the gap', brief: 'One tie-down left in the row. Push the Bonanza in tail first, between the TTx and the Baron.', how: 'Push gently forward. The nose wheel only allows 10 degrees, so steer the tug very little, and pull out again if you are off line.', tug: 'open5', zone: { x: 0, z: -16, w: 13, d: 11 },
    aircraft: [{ id: 'v35-0', type: 'v35', pose: { x: 1.5, z: 9, yaw: -N } }], plan: [onStand('v35', 0, -16)] }), 'small', [['ttx', 1], ['g58', -1], ['v35', 2], ['ttx', -2]])),
  onTies(lvl({ id: 'pistons', name: 'Piston row', brief: 'Three light aircraft stand on the King Air line. Take them to three tie-downs side by side in the row for small ones.', how: 'Pull each one straight west and stop with its wings over the two outer spots and its tail over the one behind.', tug: 'open5', site: 'small', zone: { x: -1, z: 0, w: 12, d: 38 }, aircraft: ['ttx', 'v35', 'g58'].map((type, i) => ({ id: `${type}-${i}`, type, pose: { x: -34, z: (i - 1) * 19.5, yaw: 0 } })), plan: ['ttx', 'v35', 'g58'].map((type, i) => tied('small', type, i - 1)) })),
  lvl({ id: 'triangle', name: 'Crop dusters', brief: 'Two Air Tractors for the third line, at the back. They tow on a triangle fixed to both main legs, so only the hook pivots.', how: 'Pull each one straight west into the blue box, side by side.', tug: 'open5', site: 'back', zone: { x: tied('back', 'at8t').x - 2.3, z: 0, w: 14, d: 47 }, aircraft: [-1, 1].map((i, k) => ({ id: `at8t-${k}`, type: 'at8t', pose: { ...tied('back', 'at8t', i), x: -18 } })), plan: [-1, 1].map(i => tied('back', 'at8t', i)) }),
  onSpot(lvl({ id: 'laststand', name: 'Turn into the gap', brief: 'The PC-12 is out on the taxi lane. Turn it off the lane and push it back onto its tie-downs between the Caravan and the Avanti.', how: 'Push along the lane, swing the tail towards the box early, and watch both wingtip tracks on the ground.', tug: 'open5', zone: { x: 0, z: -20, w: 18.6, d: 17.5 },
    aircraft: [{ id: 'pc12-0', type: 'pc12', pose: { x: 13, z: 10, yaw: 0 } }], plan: [onStand('pc12', 0, -20)] }), 'king', [['c208', 1], ['p180', -1], ['b350', 2], ['c560', -2]]),
  lvl({ id: 'hangar', name: 'Turboprop hangar', brief: 'Push three turboprops into the hangar, tail first. The walls do not move.', tug: 'open5', zone: hz, aircraft: row([['c208', 15.9], ['p180', 14.1], ['pc12', 16.3]], 12, 6, -N), obstacles: hangar(hz, 7.5), door: doorway(hz, 7.5) }),
  lvl({ id: 'jets', name: 'Jet ramp', brief: 'The Global fits only if the Citations tuck in around it.', how: 'One way: turn each one round and push it in tail first, the Citation 560 at the very back.', tug: 'open8', zone: { x: 0, z: -44, w: 38.6, d: 37.6 }, aircraft: row([['c560', 15.9], ['glex', 28.7], ['c750', 19.4]], 26, 8) }),
  lvl({ id: 'full', name: 'Full stack', brief: 'A Q400, a Global, an Avanti, a Caravan and a Baron. Work out the order first.', tug: 'open8', zone: { x: 0, z: -48, w: 49.4, d: 42.7 }, aircraft: row([['c208', 15.9], ['q400', 28.5], ['glex', 28.7], ['p180', 14.1], ['g58', 11.5]], 18, 8) }),
  lvl({ id: 'airliners', name: 'Night stop', brief: 'Two narrowbodies and an ATR on one stand. The ATR has the high wing.', how: 'One way: turn each one round and push it in tail first, the ATR at the very back.', tug: 'open15', zone: { x: 0, z: -57.5, w: 68, d: 60 }, back: -82, aircraft: row([['a20n', 35.8], ['atr72', 27.1], ['b738', 35.8]], 27, 10) }),
];

/** One aircraft pushed tail first into a space between two parked ones. `turn` starts it out on the taxi lane, side on to the space; `pull` has it nose first and pulled through instead. `out` starts it that many metres further out, for more room to begin the turn, or closer in when it is negative and something stands behind it. */
export function between(id: string, type: string, sides: [string, string], start: 'push' | 'turn' | 'pull', hookup: Approach, text: { brief: string; how: string }, spare = 1.2, visitor?: string, out = 0): Level {
  const s = AIRCRAFT[type], w = s.span + 2 * spare, d = s.length + 3, z = -20, front = z + d / 2, [l, r] = sides;
  // Smallest circle the nose wheel comfortably allows. A plane with a tiny tow limit starts further out.
  const R = s.wheelbase / Math.tan(s.maxTowAngle * 0.6 * Math.PI / 180);
  const at = (t: string, dir: number) => stand(t, dir * (w / 2 + 1 + AIRCRAFT[t].span / 2), front - AIRCRAFT[t].length / 2 - 1.5);
  // A visitor stands one place further along the row, on the side the job never swings through.
  const guest = visitor ? [stand(visitor, -(w / 2 + 1 + AIRCRAFT[l].span + 3 + AIRCRAFT[visitor].span / 2), front - AIRCRAFT[visitor].length / 2 - 1.5)] : [];
  return lvl({ id, name: s.name, tug: tugFor(s).id, hookup, ...text, zone: { x: 0, z, w, d }, plan: [start === 'pull' ? noseIn(type, 0, z) : onStand(type, 0, z)], parked: [at(l, -1), at(r, 1), ...guest],
    aircraft: [{ id: 'p', type, pose: start === 'turn' ? { x: Math.max(s.length * 0.9, R * 1.05) + out, z: front + Math.max(s.length * 1.55, R * 1.1 + s.length * 0.5), yaw: 0 } : { x: s.span * (start === 'pull' ? 0.12 : 0.25), z: front + s.length + 4 + out, yaw: start === 'pull' ? N : -N } }] });
}
const shed: Zone = { x: 0, z: -22, w: 19.5, d: 15 };
/** The large hangar at the east end, deep enough to pull an airliner in nose first and still drive the tug out past its nose. */
const large: Zone = { x: 0, z: -33, w: 40, d: 46 };
const shove = 'Push gently forward. Steer the tug a little, then straighten early.', swing = 'Push along the lane, swing the tail towards the box early, and watch both wingtip tracks on the ground.';
/** What stands behind the opening: the tug on the open ramp in front of the building, with nothing parked between it and the camera. It is no job and not in any list. */
export const OPENING: Level = lvl({ id: 'opening', name: 'Evening', brief: '', tug: 'open5', hookup: { back: 1.6, side: 0.25, yaw: 4, bar: 0 }, zone: { x: 4, z: -24, w: 14, d: 13 }, aircraft: [{ id: 'p', type: 'v35', pose: { x: 0, z: 10, yaw: N } }], plan: [noseIn('v35', 4, -24)] });
/** The shift: hook up an aircraft, move that aircraft, then on to the next one. Both halves get harder. */
export const SHIFT: Level[] = [
  inBox(onSpot(lvl({ id: 'shift-g36', name: 'Bonanza', brief: 'Pull it into the painted box. Anywhere inside the lines is fine, as long as all of it is in.', how: 'Lever gently to Reverse, very slowly until the airplane moves too. Steer very little.', tug: 'open5', hookup: { back: 1.6, side: 0.25, yaw: 4, bar: 0 }, zone: { x: 4, z: -24, w: 14, d: 13 }, aircraft: [{ id: 'p', type: 'v35', pose: { x: 2, z: 10, yaw: N } }], plan: [noseIn('v35', 4, -24)] }), 'small')),
  onTies(onSpot(lvl({ id: 'shift-g36-tie', name: 'Bonanza, tied down', brief: 'Good job with the box. Now try to put the same Bonanza right over the tie-downs: both wings and the tail, and straight. Crooked does not count.', how: 'Put the three dots in the three rings. Crooked? Pull on a few meters: it straightens out behind you. Then push it back.', tug: 'open5', hookup: { back: 1.6, side: -0.25, yaw: -4, bar: 0 }, zone: { x: 4, z: -24, w: 14, d: 13 }, aircraft: [{ id: 'p', type: 'v35', pose: { x: 2, z: 10, yaw: N } }], plan: [noseIn('v35', 4, -24)] }), 'small')),
  onSpot(between('shift-c90', 'c90', ['v35', 'ttx'], 'push', { back: 1.8, side: -0.3, yaw: -5, bar: 3 }, { brief: 'Push it back onto its tie-downs on the King Air line, between the PC-12 and the other King Air 90.', how: `${shove} The yellow lines show where the wings will go.` }, 2.2), 'king', [['pc12', 1], ['c90', -1], ['b350', 2]]),
  onSpot(between('shift-at8t', 'at8t', ['at8t', 'at8t'], 'pull', { back: 3.2, side: 0.6, yaw: 9, bar: 0 }, { brief: 'It has no nose wheel, so it tows on a triangle fixed to the main wheels, and trails behind you like a caravan. Air Tractors park on the third line, at the back. Pull it nose first between the other two, and stop in the box.', how: 'Pull straight before you reach the gap. The wings follow the main wheels, not the tug.' }, 2.2, undefined, -6), 'back', [['at8t', -2], ['at8t', 2]], 21.4),
  onSpot(between('shift-b350', 'b350', ['c90', 'pc12'], 'turn', { back: 3.8, side: 0.75, yaw: 11, bar: -13 }, { brief: 'It blocks the taxi lane. Turn it off the lane and push it in between the King Air 90 and the PC-12.', how: swing }, 1.7), 'king', [['c90', 1], ['pc12', -1]]),
  onTies(onSpot(between('shift-g58', 'g58', ['ttx', 'v35'], 'turn', { back: 2, side: -0.4, yaw: -6, bar: 5 }, { brief: 'It is out on the taxi lane. Turn it off the lane and push it in between the TTx and the Bonanza.', how: 'The nose wheel only allows 15 degrees, so make the turn wide and start it early. Then watch both wingtip tracks on the ground.' }, 1.5), 'small', [['ttx', 1], ['v35', -1]], 13.2)),
  lvl({ id: 'shift-c208', name: 'Caravan', brief: 'Push it into the hangar, tail first. The walls do not move.', how: shove, tug: 'open5', hookup: { back: 2.4, side: 0.5, yaw: 8, bar: -8 }, zone: shed, aircraft: [{ id: 'p', type: 'c208', pose: { x: 3, z: 6, yaw: -N } }], plan: [onStand('c208', 0, -22)], obstacles: hangar(shed, 7.5), door: doorway(shed, 7.5) }),
  onSpot(between('shift-pc12', 'pc12', ['c208', 'p180'], 'turn', { back: 3.2, side: -0.6, yaw: -9, bar: 8 }, { brief: 'It is out on the taxi lane. Turn it off the lane and push it in between the Caravan and the Avanti.', how: swing }, 2.4, undefined, 6), 'king', [['c208', 1], ['p180', -1]]),
  onSpot(between('shift-c560', 'c560', ['p180', 'pc12'], 'turn', { back: 4.2, side: -0.8, yaw: -12, bar: -15 }, { brief: 'Turn it off the taxi lane and push it in between the Avanti and the PC-12.', how: swing }, 1.2), 'king', [['p180', 1], ['pc12', -1], ['c90', 2]]),
  onSpot(between('shift-c56e', 'c56e', ['b350', 'c560'], 'turn', { back: 4.4, side: 0.85, yaw: 12, bar: 16 }, { brief: "Jacob's own Encore, so mind the paint. Turn it off the taxi lane and push it in between the King Air 350 and the Citation 560.", how: swing }, 1.15), 'king', [['b350', 1], ['c560', -1]]),
  between('shift-f900', 'f900', ['f900', 'c750'], 'turn', { back: 4.8, side: 0.9, yaw: 13, bar: 18 }, { brief: 'Three engines and a drooped tailplane. Turn it off the taxi lane and push it in between the other Falcon and the Citation X.', how: swing }),
  /* From the north, because a light pole stands beside the lane to the south. */ fromNorth(onSpot(between('shift-f18', 'f18', ['at8t', 'at8t'], 'turn', { back: 5.2, side: -0.9, yaw: -13, bar: -20 }, { brief: 'The Navy visitor is staying the night. Turn it off the taxi lane and push it in between the two Air Tractors on the third line, at the back.', how: 'Short wings, but the tail sticks out well behind the wheels. Swing it towards the box early and watch the tailplane.' }, 1.4, undefined, 6), 'back', [['at8t', 2], ['at8t', -2]])),
  lvl({ id: 'shift-q400', name: AIRCRAFT.q400.name, brief: 'Pull it into the large hangar at the east end, nose first. Then unhook, and drive your tug out again.', how: 'Pull it in straight and stop when the tail is inside. Leave room ahead of the nose, or your tug is locked in. On the way out the tug fits under the wing: go outside the propeller and the wheels.', tug: tugFor(AIRCRAFT.q400).id, site: 'east2', tugOut: true, hookup: { back: 5.5, side: 1, yaw: 14, bar: 22 },
    zone: large, aircraft: [{ id: 'p', type: 'q400', pose: { x: 3, z: 22, yaw: N } }], plan: [noseIn('q400', 0, large.z + large.d / 2 - AIRCRAFT.q400.length / 2 - 2)], obstacles: hangar(large, 10), door: doorway(large, 10) }),
  between('shift-glex', 'glex', ['c750', 'q400'], 'turn', { back: 6, side: -1.1, yaw: -15, bar: -25 }, { brief: 'The most expensive one of all. Turn it off the lane and push it in between the Citation X and the Q400.', how: swing }, 1.1),
];

/** From the first jet on, people watch the wings. The seven before it teach the hookup, the tow limit and the tight turn. */
for (const l of SHIFT.slice(SHIFT.findIndex(l => l.id === 'shift-c560'))) l.walkers = true;

const SOLVED = stacks as Record<string, { plan: Pose[]; order: number[] }>;
/** A hangar to fill, with the door towards the ramp. Aircraft wait outside in one line, tails to the door. */
function stack(id: string, name: string, w: number, d: number, h: number, types: string[], brief: string, how: string, /** Pulled in nose first, so they wait with the nose to the door. */ pulled: string[] = []): Level {
  const zone: Zone = { x: 0, z: -d / 2 - 10, w, d }, done = SOLVED[id], line = done && done.order.length === types.length ? done.order : types.map((_, i) => i), gap = 8;
  // Each waits on the side where it can go in, so none has to cross in front of the others: a nose wheel that turns 10 degrees
  // needs a long way to move sideways, so it also waits a little further out. A long line is split in two rows, with the first ones to go in the front row.
  const at = new Map<number, { x: number; z: number }>(), half = line.length > 3 ? Math.floor(line.length / 2) : line.length; /* The Q400 and Full house keep their long run-up: closer in, a wide wing is still off its line when it reaches the door. */ const far = id === 'stack-q400' || id === 'stack-packed'; let z0 = far ? 30 : 18;
  for (const row of [line.slice(0, half), line.slice(half)]) {
    const slots = [...row].sort((a, b) => (done?.plan[a]?.x ?? 0) - (done?.plan[b]?.x ?? 0)); let x = -(slots.reduce((s, i) => s + AIRCRAFT[types[i]].span, 0) + gap * (slots.length - 1)) / 2;
    for (const i of slots) { const s = AIRCRAFT[types[i]]; at.set(i, { x: x + s.span / 2, z: z0 + (!far && s.maxTowAngle < 12 ? 6 : 0) + (pulled.includes(types[i]) ? s.noseOverhang : s.length - s.noseOverhang - s.wheelbase) }); x += s.span + gap; } z0 += Math.max(0, ...row.map(i => AIRCRAFT[types[i]].length)) + (far ? 28 : 14);
  }
  const heavy = types.reduce((a, b) => (AIRCRAFT[a].mtow > AIRCRAFT[b].mtow ? a : b));
  return lvl({ id, name, brief, stack: true, site: d > 25 ? 'east2' : 'east1', tug: tugFor(AIRCRAFT[heavy]).id, zone, obstacles: hangar(zone, h), door: doorway(zone, h), aircraft: types.map((type, i) => ({ id: `${type}-${i}`, type, pose: { ...at.get(i)!, yaw: pulled.includes(type) ? N : -N } })),
    how, plan: done?.plan ?? [], order: done?.order ?? [] });
}
/** Hangars to fill, easy to packed. Each has a proven arrangement and order in stacks.json (scripts/stack.ts). */
export const STACKS: Level[] = [
  stack('stack-club', 'Club hangar', 27, 21.5, 7.5, ['v35', 'ttx', 'c208'], 'A Bonanza, a TTx and a Caravan. Each has a place, but not in every order.', 'Push them in tail first, and start with the one that stands furthest from the door. Tap Plan to try it out on paper.'),
  stack('stack-charter', 'Charter hangar', 27.5, 23.5, 7.5, ['pc12', 'c208', 'g58', 'v35'], 'Four for the night, and hardly any floor to waste.', 'Low wings can stand behind each other like roof tiles. The Caravan\'s wing is 2.6 m up, so a Bonanza or a Baron fits under it, but not a tail.'),
  stack('stack-mixed', 'Mixed hangar', 31.5, 26.8, 7.5, ['p180', 'c560', 'c208', 'g58', 'v35'], 'Five in. Think about which one goes to the back.', 'The Avanti\'s wing sits far back, so it leaves room beside its nose.'),
  stack('stack-jacob', "Jacob's hangar", 28, 25, 7.5, ['c56e', 'pc12', 'c90', 'g58', 'v35'], "The Encore is the boss's jet. Put it away with four customers, and do not scratch it.", 'Find the place for the two biggest first, then fill the corners.'),
  stack('stack-q400', 'Under the Q400', large.w, large.d, 10, ['q400', 'pc12', 'c208', 'v35', 'ttx'], 'The Q400 goes in nose first, and there is a lot of space under its wings for the other four.', 'Pull the Q400 in first, and leave room ahead of its nose to unhook and drive out. The others go in tail first. The Q400\'s wing is 3.6 m up and its propellers hang down to 1.2 m. The PC-12\'s fin is 4.3 m and the Caravan\'s 4.7 m, so those two fit beside it, not under it.', ['q400']),
  stack('stack-packed', 'Full house', 37, 32, 8, ['c750', 'c560', 'p180', 'c208', 'g58', 'v35', 'ttx'], 'Seven aircraft, and hardly a metre to spare.', 'The front row outside can go straight in, and has to be gone before the row behind it can. So plan the back of the hangar with those.'),
];
/** Hangar jobs stand at the big east hangars, so that the main building on the ramp is always there. What has no line of its own stands on the open ramp, clear of the tie-downs. */
for (const l of [...LEVELS, ...SHIFT]) l.site ??= l.obstacles?.some(o => /^hangar /.test(o.name)) ? 'east1' : 'apron';
/** Jobs added lately, newest first. They are shown on the start card and on a page of their own until the player opens them. */
export const NEW: { id: string; /** For the start card. */ short: string; what: string }[] = [
  { id: 'shift-g36-tie', short: 'Bonanza, tied down', what: 'The first plane again, this time exactly on its tie-downs.' },
  { id: 'j-under', short: 'Tight hangars', what: 'Walls, beams and planes already inside. They come one by one in the order.' },
  { id: 'shift-f18', short: 'Navy Hornet', what: 'Tow the two-seat F/A-18 onto the third line for the night.' },
  { id: 'stack-jacob', short: 'Jacob’s hangar', what: 'Put the boss’s jet away with four customers.' },
];
