/**
 * The wing goes back further outside than the small locker room does inside, and the player remembers the back door right there in the small room. So on the way
 * through that door the rooms are this many metres further south, where their wall meets the outer one. Nothing else can be seen from there, so nobody notices.
 */
export const FOLD = 12.35;
/** Doors in the outside walls: where to stand outside, where you come in, the middle of the doorway, just outside the leaf, and which way you then look (0 is west, a quarter turn is south). `near` is how close to `out` the button shows, if it is not the usual distance. There the picture changes from the inside seen through an opening to the inside itself, and the other way round. It has to be outside the leaf: past it the eye would be in the thick of the wall. Kept apart from the rooms, so that the walk knows its doors before the rooms are loaded. */
export const DOORS = {
  ramp: { text: 'Go into the lobby', out: { x: -12.97, z: -13.85 }, outYaw: Math.PI, in: { x: -9.1, z: -13.55 }, yaw: Math.PI / 2, through: { x: -11.84, z: -14 } },
  'ramp-west': { text: 'Go into the lobby', out: { x: -6.57, z: -13.85 }, outYaw: 0, in: { x: -9.1, z: -13.55 }, yaw: Math.PI / 2, through: { x: -7.72, z: -14 } },
  'line-door': { text: 'Go into the line room', out: { x: -25.29, z: -13.3 }, outYaw: -Math.PI / 2, in: { x: -25.17, z: -15.9 }, yaw: Math.PI / 2 + 0.12, through: { x: -25.14, z: -14.38 } },
  'locker-door': { text: 'Go into the locker room', near: 0.75, out: { x: -30.95, z: -22.9 }, outYaw: Math.PI, in: { x: -28.9, z: -22.95 }, yaw: 0, through: { x: -30.65, z: -22.88 } },
  'back-door': { text: 'Go into the locker room', near: 1.2, out: { x: -28.8, z: -42.75 }, outYaw: Math.PI / 2, in: { x: -28.8, z: -39.5 }, yaw: -Math.PI / 2, through: { x: -28.8, z: -41.36 } },
  'main-door': { text: 'Go into the lobby', out: { x: 9.25, z: -21.2 }, outYaw: 0, in: { x: 6.2, z: -21.08 }, yaw: Math.PI - 0.2, through: { x: 8.09, z: -21.08 } },
} as const;
export type DoorId = keyof typeof DOORS;
/** The front of the porch is glass, with its two doors round the corners. Whoever walks on against that glass wants to go in: by which door, or null. `south` is how much of the step goes that way. */
export const porchDoor = (p: { x: number; z: number }, south: number): DoorId | null => (south > 0.8 && p.z < -12.2 && p.z > -12.9 && p.x > -12.1 && p.x < -7.45 ? (p.x < -9.77 ? 'ramp' : 'ramp-west') : null);
/** From in front of the porch, the point to walk round on the way to one of its doors, clear of the stone pier on the corner. */
export const roundPier = (id: DoorId, p: { x: number; z: number }) => (id === 'ramp' && p.z > -13.2 && p.x > -12.6 ? { x: -12.95, z: -12.15 } : id === 'ramp-west' && p.z > -13.2 && p.x < -6.95 ? { x: -6.6, z: -12.15 } : null);
