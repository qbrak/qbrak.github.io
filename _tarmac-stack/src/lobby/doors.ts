/** Doors in the outside walls: where to stand outside, where you come in, and which way you then look (0 is west, a quarter turn is south). Kept apart from the rooms, so that the walk knows its doors before the rooms are loaded. */
export const DOORS = {
  ramp: { text: 'Go into the lobby', out: { x: -12, z: -14 }, outYaw: Math.PI, in: { x: -9.9, z: -16 }, yaw: 0.7 },
  'line-door': { text: 'Go into the line room', out: { x: -25.47, z: -13.9 }, outYaw: -Math.PI / 2, in: { x: -25.47, z: -15.7 }, yaw: Math.PI / 2 + 0.12 },
  'main-door': { text: 'Go into the lobby', out: { x: 8.7, z: -17.7 }, outYaw: 0, in: { x: 6.6, z: -21.08 }, yaw: Math.PI - 0.2 },
} as const;
export type DoorId = keyof typeof DOORS;
