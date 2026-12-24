/**
 * The line crew's bay window, drawn from the ramp (`billings.ts`, `rooms.ts`) and from inside (`lobby/room.ts`): three flat sides, like part of an octagon.
 * `x` are the four corners from east to west, `out` is how far the middle stands out from the outer wall at `z`. Proportions from a photo, sizes from the door beside it.
 */
export const BAY = { x: [-29.2, -28.62, -27.23, -26.65], z: -14.7, out: 0.52, lo: 0.82, hi: 2.3 } as const;
/** The corners in the plan, `inset` metres inside the outer face. */
export const bayCorners = (inset = 0): [number, number][] => { const { x, z, out } = BAY, k = inset * 0.4142; return [[x[0] + inset * 1.4142, z], [x[1] + k, z + out - inset], [x[2] - k, z + out - inset], [x[3] - inset * 1.4142, z]]; };
