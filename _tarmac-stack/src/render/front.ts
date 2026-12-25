/**
 * The ramp side of the main building in metres from the airport's zero, x to the west: measured on a photo from the ramp, whose camera was worked out from
 * the corners of the building (they line up to about a pixel, 0.1 m). The same numbers serve the outside, the rooms behind the glass and the lobby itself.
 */
/** Ground-floor windows: from, to, panes. The first belongs to the line manager's office. */
export const WINDOWS: [number, number, number][] = [[-17.6, -14.92, 2], [-14.4, -11.8, 2], [-7.72, -5.45, 2], [-4.72, -2.2, 2], [-1.42, 1.04, 2], [1.76, 4.26, 2], [4.9, 5.94, 1]];
/** Middle of each stone pier but the corner one, and half its width. */
export const PIERS: [number, number][] = [[-17.85, 0.17], [-14.66, 0.17], [-11.68, 0.12], [-7.86, 0.12], [-5.08, 0.17], [-1.8, 0.17], [1.4, 0.17], [4.58, 0.17]], /** Where the corner pier starts. */ CORNER = 6.05;
/** Where the ribbed metal ends and the plaster starts. */ export const METAL = -18.05;
/** The band upstairs: eight pairs of panes, `pitch` apart. */ export const BAND = { x: -17.68, pitch: 3.162, lo: 4.37, hi: 5.6 };
/** The porch: its outer walls, its window, and the awning over it. */ export const PORCH = { a: -11.56, b: -8, window: [-10.47, -9.17] as [number, number], awning: [-12.4, -7.25, 3.1, 4.24] as [number, number, number, number] };
/** The door out the back of the same wing, in its south wall, `BACK_WALL`: from the player's drawing. */ export const BACK_DOOR: [number, number] = [-29.25, -28.35], BACK_WALL = -41;
/** The window in the east wall of the line crew's room, beside their desk: from, to, bottom, top and panes. From the player's drawing; a photo from the road has it just as wide. */ export const EAST_WINDOW = { z: [-18.12, -15.75] as [number, number], lo: 1.24, hi: 2.6, panes: 2 };
/** The ramp door of the line crew's room. */ export const LINE_DOOR: [number, number] = [-25.62, -24.67];
