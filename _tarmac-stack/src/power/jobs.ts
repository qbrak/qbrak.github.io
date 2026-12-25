import { CART, TUGS, TowWorld, styledTug, tugPoseFor, type Obstacle, type Pose, type TugStyle } from '../engine/index.ts';
import type { Kept } from '../render/weather.ts';
import type { Work } from './procedure.ts';

export interface PowerJob {
  id: string; name: string; work: Work; brief: string; /** The order it is done in. */ steps: string[]; tip: string;
  /** Parked aircraft. The first one gets the work. */ jets: { type: string; pose: Pose }[];
  /** Where the cable plugs in, in the first aircraft's own frame. `side` is -1 left, 1 right. On the body at height `y`, or in the underside of the wing `out` metres from the middle. */ socket: { x: number; side: -1 | 1; y?: number; out?: number };
  /** The cabin door on the left side: middle, in metres forward of the main wheels, sill, top and width. */ door: { x: number; y0: number; y1: number; w: number };
  /** Length of the cable, metres. */ cable: number; cart: Pose; /** Where the cart has to go when it leaves. */ park?: { x: number; z: number; r: number }; fences?: Obstacle[]; sky: Kept;
}
/** Nose away from the hangars. */ const OUT = -Math.PI / 2;
const sky = (day: number, hour: number, kind: Kept['kind'], land = 0): Kept => ({ v: 2, day, hour, kind, rate: 0, auto: false, wet: 0, land, ramp: 0, ice: 0 });
/** The Encore's socket is in the body below the left engine (its pilot training manual), the King Air's under the right wing just outboard of the engine (C-12 flight manual). Heights and exact spots are estimates. */
const ENCORE = { socket: { x: -1.95, side: -1, y: 1.12 }, door: { x: 3.81, y0: 0.74, y1: 2.1, w: 0.62 } } as const, KING = { socket: { x: 0.45, side: 1, out: 3.2 }, door: { x: -2.58, y0: 1.22, y1: 2.48, w: 0.66 } } as const;
const ON = ['Wait until the engines stop and the beacon is out', 'Chock the nose wheel, front and back', 'Start the generator and let the volts settle', 'Plug in with the power still off', 'Power on'];
export const JOBS: PowerJob[] = [
  { id: 'encore', name: 'Encore just in', work: 'arrive', brief: 'The Encore has just rolled in. Chock it and give it power before the crew walks off.', steps: ON, tip: 'The socket is in the body, under the left engine. Come in behind the left wing.', jets: [{ type: 'c56e', pose: { x: 0, z: 19, yaw: OUT } }], ...ENCORE, cable: 10, cart: { x: 14.5, z: 43, yaw: Math.PI / 2 }, sky: sky(281, 15.6, 'fair') },
  { id: 'king', name: 'King Air at sunset', work: 'arrive', brief: 'A King Air 350 parks next to a Citation. Bring the cart in between the two wings.', steps: ON, tip: 'The socket is under the right wing, outboard of the engine. Reach it from behind the wing and stay away from the propellers.', jets: [{ type: 'b350', pose: { x: 0, z: 19, yaw: OUT } }, { type: 'c560', pose: { x: -23.5, z: 20, yaw: OUT } }], ...KING, cable: 9, cart: { x: -12.6, z: 45, yaw: Math.PI / 2 }, sky: sky(281, 18.1, 'fair') },
  { id: 'leave', name: 'Encore on its way', work: 'depart', brief: 'A cold morning. The Encore starts its first engine on your power. Then everything has to come off, in the right order.', steps: ['Wait for the captain to ask', 'Power off, then pull the plug and hang it up', 'Take the cart to the white ring', 'Chocks out when the captain asks', 'Step out in front and show the chocks'], tip: 'Walk round the front, never behind a running engine.', jets: [{ type: 'c56e', pose: { x: 0, z: 19, yaw: OUT } }], ...ENCORE, cable: 8, cart: { x: 7, z: 14.6, yaw: 0 }, park: { x: 21, z: 27, r: 4.5 }, sky: sky(20, 8.7, 'clear', 0.7) },
];

export async function setUp(j: PowerJob, style: TugStyle = 'white') {
  const w = await TowWorld.create(), tug = styledTug(TUGS.open5, style); w.setTug(tug, tugPoseFor(CART, tug, j.cart, 0, -1));
  const cart = w.addAircraft('cart', CART, j.cart); j.jets.forEach((q, i) => { const a = w.addAircraft(`jet${i}`, q.type, q.pose); a.served = i === 0; w.bars.get(`jet${i}`)!.stowed = true; }); j.fences?.forEach(f => w.addObstacle(f));
  w.step(); w.hook(); cart.parkingBrake = false; w.tug.gear = 2; return w;
}
