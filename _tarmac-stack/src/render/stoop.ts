import { rampAt, SLOPED } from '../engine/apron.ts';
/**
 * The concrete walk along the wall of the main building, level with its floors, and the ground that falls away beside it. The ramp drops gently to the
 * east, the way the runway does, and the building stands level: by the laser survey of the state (USGS 3DEP, 1 m) the pavement is as high as the floor at
 * the building's west corner and 0.6 to 0.9 m lower at the east end, and a photo from the ramp shows the same. The player drew the walk: from the corner of
 * the ramp past the lockers' door, then steps down, away from the ramp. x is west, z north, metres.
 * No job comes nearer to the building than `EDGE`: from there on the pavement leaves the even slope of the ramp and meets the walls.
 */
const EDGE = -6, step = (t: number) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
/** How far the ground lies below the floors along the building, x and metres; it comes back up to the level ramp in the east. */
const DROP = [[-9, 0], [-20, 0.36], [-30, 0.76], [-34, 0.86], [-42, 0.84], [-80, 0]];
export function sag(x: number, z: number) {
  if (z >= EDGE || z < -100 || x >= DROP[0][0] || x <= DROP[DROP.length - 1][0]) return 0; let i = 1; while (x < DROP[i][0]) i++; const [a, b] = [DROP[i - 1], DROP[i]];
  return (a[1] + (b[1] - a[1]) * (a[0] - x) / (a[0] - b[0])) * step((EDGE - z) / 17) * step((z + 100) / 34) * /* Behind the wing it lies higher again. */ (1 - 0.28 * step((-34.5 - z) / 6));
}
/** Height of the pavement against the floors: the ramp's even slope, and beside the building what `sag` says. */
export function lay(x: number, z: number) { if (!SLOPED) return -sag(x, z); const k = step((EDGE - z) / (7 + Math.max(0, -32 - x) * 0.4)) * step((z + 100) / 34) * step((x + 74) / 38) * step((30 - x) / 22); return rampAt(x, z) * (1 - k) - sag(x, Math.min(z, -13)) * k; }
/**
 * The walk beside the wing, about 3 ft wide, as the player remembers it: `wall` is the wing's east wall and `x0` the outer edge, `end` is where its steps start and
 * `foot` where they end: right beside the lockers' door, where the player drew them. It is level with the floor all along the wall and just ends at the corner, `face`: from there it is one large step down to the ramp. No railing.
 */
export const WALK = { wall: -30.35, x0: -31.27, face: -14.7, end: -24.6, foot: -26.3, steps: 6 } as const;
/** The one step outside the line crew's door to the ramp: from, to and how far it comes out. */ export const STEP = { x0: -25.85, x1: -24.45, z: -14.1 } as const;
/** Two steps down behind the wing, outside its back door, `run` deep each. */ export const BACK = { x0: -29.5, x1: -28.1, z: -41, run: 0.36, steps: 2 } as const;
/** Height of what one walks on, given the height `y` of the ground there. Steps count as a slope. */
export function onWalk(x: number, z: number, y: number) {
  const { wall, x0, face, end, foot } = WALK;
  if (x > STEP.x0 && x < STEP.x1 && z > face - 0.3 && z < STEP.z + 0.3) return y * Math.min(1, Math.max(0, (z - face - 0.1) / 0.8));
  { const { z: w, run, steps } = BACK; if (x > BACK.x0 && x < BACK.x1 && z < w + 0.3 && z > w - 0.2 - run * (steps + 1)) return y * Math.min(1, Math.max(0, (w - 0.2 - z) / run / (steps + 1))); }
  if (x < x0 || x > wall + 0.3 || z > face || z < foot) return y; return Math.max(y, z < end ? y * (end - z) / (end - foot) : 0);
}
