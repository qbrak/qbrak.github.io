/** Doors in the outside walls: where to stand outside, where you come in, the middle of the doorway, just outside the leaf, and which way you then look (0 is west, a quarter turn is south). `near` is how close to `out` the button shows, if it is not the usual distance. There the picture changes from the inside seen through an opening to the inside itself, and the other way round. It has to be outside the leaf: past it the eye would be in the thick of the wall. Kept apart from the rooms, so that the walk knows its doors before the rooms are loaded. */
export const DOORS = {
  ramp: { text: 'Go into the lobby', out: { x: -12.5, z: -13.85 }, outYaw: Math.PI, in: { x: -9.3, z: -13.95 }, yaw: Math.PI / 2, through: { x: -11.37, z: -14 } },
  'ramp-west': { text: 'Go into the lobby', out: { x: -6.1, z: -13.85 }, outYaw: 0, in: { x: -9.3, z: -13.95 }, yaw: Math.PI / 2, through: { x: -7.25, z: -14 } },
  'line-door': { text: 'Go into the line room', out: { x: -25.62, z: -13.3 }, outYaw: -Math.PI / 2, in: { x: -25.5, z: -15.9 }, yaw: Math.PI / 2 + 0.12, through: { x: -25.47, z: -14.38 } },
  'locker-door': { text: 'Go into the locker room', near: 0.75, out: { x: -31.6, z: -22.9 }, outYaw: Math.PI, in: { x: -28.9, z: -22.95 }, yaw: 0, through: { x: -30.65, z: -22.88 } },
  'main-door': { text: 'Go into the lobby', out: { x: 9.25, z: -21.2 }, outYaw: 0, in: { x: 6.2, z: -21.08 }, yaw: Math.PI - 0.2, through: { x: 8.09, z: -21.08 } },
} as const;
export type DoorId = keyof typeof DOORS;
