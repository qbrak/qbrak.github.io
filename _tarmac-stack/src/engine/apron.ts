/**
 * How the ramp lies. By the public laser survey (USGS 3DEP, 1 m) the main ramp falls 2.2 % to the east, evenly to within a few centimetres in 25 metres,
 * and hardly at all from north to south. In front of the two big east hangars it falls less, and mostly away from their doors. Hangar floors are level.
 * Everything here is in the airport's own frame: x is west, z is north, metres. No drawing here.
 */
/** The one switch for the slope. False makes the ramp level again, for the picture and for the wheels. */ export const SLOPED: boolean = false;
/** Rise per metre going west and going north. */
export interface Lie { west: number; north: number }
export const RAMP: Lie = SLOPED ? { west: 0.022, north: -0.002 } : { west: 0, north: 0 };
const EAST: Record<string, Lie> = { east1: { west: 0.006, north: -0.011 }, east2: { west: 0.015, north: -0.016 } };
/** Height of the main ramp above the floor of the main building. */
export const rampAt = (x: number, z: number) => RAMP.west * x + RAMP.north * z;
/** The slope that a whole job site lies on, or null where the site belongs to a hangar with a level floor. */
export const lieOf = (site: string): Lie | null => (site in EAST || !SLOPED ? null : RAMP);

/** What the slope does to anything on wheels, as an acceleration along the ground in m/s², at a place in the job's frame. */
export type Pull = (x: number, z: number) => { x: number; z: number };
const G = 9.81, FOOT = 12;
/** `door` is where the hangar floor ends, for a job at a hangar: the ramp takes on its slope over the first metres outside. */
export function pullOf(site: string, door = 0): Pull {
  const l = EAST[site] ?? RAMP, k = -G / Math.hypot(1, l.west, l.north), all = { x: l.west * k, z: l.north * k }; if (!(site in EAST)) return () => all;
  return (_x, z) => { const t = Math.min(1, Math.max(0, (z - door) / FOOT)), e = t * t * (3 - 2 * t); return { x: all.x * e, z: all.z * e }; };
}
/** The part of the slope an aircraft feels along its own length, as a share of its weight: more than its tyres' resistance at rest, and it rolls. Positive is nose first. */
export const along = (p: { x: number; z: number }, yaw: number) => (p.x * Math.cos(yaw) - p.z * Math.sin(yaw)) / G;
