/**
 * The landing outside the side door of the lockers, and its steps down to the pavement, by what the player says of the place: the door is about 3 ft up.
 * Drawn in `billings.ts`, walked on in `walk/`. x is west, z north: the landing runs from the wall at `wall` east to `x1`, the steps from there to `x0`.
 * The ground of the ramp is level on both sides of the building and so are its floors, so `up` is only so on the outside: see `Lobby.lift`.
 */
export const STOOP = { wall: -30.35, x1: -31.9, x0: -33.02, z0: -23.63, z1: -22.13, up: 0.9, steps: 5 } as const;
/** Height of what one walks on there above the ground, 0 beside it. The steps count as a slope. */
export const stoop = (x: number, z: number) => { const { wall, x0, x1, z0, z1, up } = STOOP; return z < z0 || z > z1 || x < x0 || x > wall + 0.3 ? 0 : x >= x1 ? up + 0.04 : (up + 0.04) * (x - x0) / (x1 - x0); };
