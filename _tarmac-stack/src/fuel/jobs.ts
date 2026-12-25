import type { Obstacle, Pose } from '../engine/index.ts';
import type { Grade } from './trucks.ts';

export interface Order {
  /** Aircraft id in the job. */ plane: string; /** As written on the slip. */ text: string; /** One line about the aircraft or the spot, or nothing. */ note?: string;
  /** US gallons wanted at each cap, or 'top' to fill it to the neck. */ want: Record<string, number | 'top'>; /** US gallons in the tank before you start. */ has: Record<string, number>;
}
export interface Job {
  id: string; name: string; brief: string; how: string;
  planes: { id: string; type: string; tail: string; pose: Pose; /** Fuel it takes, when that is not what the type normally takes. */ grade?: Grade }[];
  orders: Order[]; cones?: { x: number; z: number }[]; walls?: Obstacle[];
}
const S = -Math.PI / 2, N = Math.PI / 2, E = 0, W = Math.PI;
/** Where the trucks stand between jobs. The small avgas truck is along the road fence to the south, the big Jet A truck by the gate to the west. */
export const YARDS: Record<Grade, { fence: { x: number; z: number; yaw: number; w: number }; pose: Pose; name: string }> = {
  '100LL': { fence: { x: 14, z: 38, yaw: N, w: 34 }, pose: { x: 11, z: 31.4, yaw: N }, name: 'by the road fence' },
  'JET A': { fence: { x: -46, z: 4, yaw: E, w: 28 }, pose: { x: -39, z: 1, yaw: E }, name: 'by the gate' },
};
const p = (id: string, type: string, tail: string, x: number, z: number, yaw: number, grade?: Grade) => ({ id, type, tail, pose: { x, z, yaw }, grade });
/** Roughly easy to tight. Every one has a spot that reaches both sides, keeps 3 m off and leaves forwards: scripts/fuel-plan.ts finds it and the tests check it. */
export const JOBS: Job[] = [
  { id: 'bonanza', name: 'Bonanza on the line', brief: 'Pistons burn avgas, turbines burn Jet A. Fetch the right truck, stop where the hose reaches both wings, and stand at least 3 m off.', how: 'The hose comes off the back, so drive past the nose before you stop.',
    planes: [p('a', 'v35', 'N35BT', 0, -4, S), p('b', 'ttx', 'N418CT', 13.5, -4, S), p('c', 'c208', 'N208LS', -16, -5, S)],
    orders: [{ plane: 'a', text: '20 gallons a side', want: { L: 20, R: 20 }, has: { L: 9, R: 11 } }] },
  { id: 'kingair', name: 'King Air in the lane', brief: 'Two rows of aircraft, nose to nose. The King Air is in the middle of one of them.', how: 'Pick the lane before you leave the gate. The big truck needs room to swing.',
    planes: [p('a', 'c90', 'N90GT', 0, -10, S), p('b', 'pc12', 'N412PC', -18, -7.2, S), p('c', 'g58', 'N58KB', 16, -10, S), p('d', 'v35', 'N7236V', -13, 11.5, N), p('e', 'ttx', 'N33TX', 0, 11.8, N)],
    orders: [{ plane: 'a', text: '60 gallons a side', want: { L: 60, R: 60 }, has: { L: 30, R: 30 } }], cones: [{ x: 7, z: 4.5 }] },
  { id: 'citation-x', name: 'Citation X, single point', brief: 'Big jets take their fuel through one hose, low on the right side by the wing root. The wing sweeps back a long way behind it.', how: 'Come up along the right side. You only need to reach the panel, not the wings.',
    planes: [p('a', 'c750', 'N750BL', -3, -20, S), p('b', 'pc12', 'N412PC', 17.5, -13, S), p('c', 'c56e', 'N56EN', -23, -16, S), p('d', 'c90', 'N90EE', 13, 11, N), p('e', 'v35', 'N35GP', -12, 14, N)],
    orders: [{ plane: 'a', text: '600 gallons', note: 'Single point, right side', want: { P: 600 }, has: { P: 420 } }], cones: [{ x: -14, z: -26 }, { x: 8, z: -27 }] },
  { id: 'back-row', name: 'Second row back', brief: 'The TTx is behind two parked Caravans. There is a way in on each side, and only one is wide enough.', how: 'Look from the top first. A wing can pass over your roof only if it is higher than the truck.',
    planes: [p('a', 'ttx', 'N552TX', 1, -21, S), p('b', 'c208', 'N208MT', -9, 0, S), p('c', 'c208', 'N991CA', 10, 0, S), p('d', 'g58', 'N158B', -14, -22, S), p('e', 'v35', 'N35GP', 16, -20, S)],
    orders: [{ plane: 'a', text: 'Top off both sides', want: { L: 'top', R: 'top' }, has: { L: 27, R: 31 } }] },
  { id: 'caravan', name: 'Caravan by the wall', brief: 'The Caravan is parked nose to the wall. Its wing tips clear the roof of the big truck by less than half a meter.', how: 'So stay out from under them. Plan how you will leave before you drive in.',
    planes: [p('a', 'c208', 'N950FE', 4, -22, N), p('b', 'c90', 'N90MV', -15, -23, N), p('c', 'pc12', 'N612NG', 23, -22, N), p('d', 'g58', 'N4458B', 4, 1, S), p('e', 'v35', 'N1836K', -11, 0, S)],
    walls: [{ name: 'the hangar', x: 3, z: -42, w: 60, d: 8, h: 8 }],
    orders: [{ plane: 'a', text: '55 left, 30 right', want: { L: 55, R: 30 }, has: { L: 28, R: 53 } }] },
  { id: 'odd-one', name: 'The odd one out', brief: 'A row of twins and turboprops. Yours is the Baron in the middle, and it is the only one in that row that burns avgas.', how: 'The small truck comes from the road side, so you have to get past the front row first.',
    planes: [p('a', 'g58', 'N58RR', 5.5, -8, S), p('b', 'c90', 'N90DS', -9, -8, S), p('c', 'pc12', 'N12MT', 21, -8, S), p('d', 'pc12', 'N471KA', -2, 11.5, N), p('e', 'c90', 'N771KA', -20, 13, N), p('f', 'v35', 'N35TP', 14, 9.5, N)],
    orders: [{ plane: 'a', text: '35 gallons a side', want: { L: 35, R: 35 }, has: { L: 30, R: 30 } }] },
  { id: 'avanti', name: 'Avanti in the corner', brief: 'The Avanti has one cap for the whole aircraft, on top of the cabin on the right side.', how: 'You only need the hose on one side, but the corner is tight. Both engines are turbines.',
    planes: [p('a', 'p180', 'N180HM', 13, -14, W), p('b', 'c560', 'N560MT', 15, -34, W), p('c', 'c90', 'N90QT', -8, -27, S), p('d', 'g58', 'N585B', 13, 5, W), p('e', 'pc12', 'N712PC', -14, 8, E)],
    walls: [{ name: 'the hangar', x: 32, z: -16, w: 8, d: 60, h: 9 }],
    orders: [{ plane: 'a', text: '150 gallons', want: { T: 150 }, has: { T: 120 } }] },
  { id: 'both', name: 'One of each', brief: 'A Baron and a King Air, on the same ramp. You need both trucks, and whatever you leave parked is in the way.', how: 'Think about where the first truck will stand while you use the second.',
    planes: [p('a', 'g58', 'N58JA', -6, -14, S), p('b', 'b350', 'N350BZ', 12.5, -14, S), p('c', 'c208', 'N208YK', -23, -13, S), p('d', 'c90', 'N90EE', -8, 9, N), p('e', 'v35', 'N35WY', 8, 8.5, N)],
    orders: [{ plane: 'a', text: '40 gallons a side', want: { L: 40, R: 40 }, has: { L: 30, R: 30 } }, { plane: 'b', text: '80 gallons a side', want: { L: 80, R: 80 }, has: { L: 60, R: 60 } }] },
  { id: 'global', name: 'Global before a long leg', brief: 'A Global Express going a long way. Its right wing hangs over most of the lane.', how: 'The panel is low on the right side, just ahead of the wing. You have 60 feet of hose, so there is no need to go under the wing.',
    planes: [p('a', 'glex', 'N700MT', -4, -26, S), p('b', 'c750', 'N750XX', -28, -22, S), p('c', 'pc12', 'N612NG', 20, -8, S), p('d', 'g58', 'N585B', 8.5, 12, N), p('e', 'c90', 'N90QT', -9, 14.5, N)],
    orders: [{ plane: 'a', text: '1,800 gallons', note: 'Single point, right side', want: { P: 1800 }, has: { P: 1500 } }], cones: [{ x: 11.5, z: -33 }, { x: -19.5, z: -33 }] },
];
