/** What the airport's snow blower can do, for `src/snow/blower.ts`, which drives it. No drawing here. */
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Kilograms a second through the blower at full revs: the 5,000 tonnes an hour of the largest class. */ export const MOST = 1390;
/** Fastest forwards and backwards, m/s. */ export const FAST = 8, BACK = 3;

/** Snow leaving the chute so that it comes down `far` metres away, `drop` metres below the mouth: speed out, speed up, and seconds in the air. The plume is drawn with the same sums. */
export function jet(far: number, drop: number) { const t = 1.25 + 1.75 * clamp((far - 5) / 33, 0, 1), q = (1 - Math.exp(-0.22 * t)) / 0.22; return { out: far / q, up: (4.905 * t * t * (1 - 0.066 * t) - drop) / q, t }; }
/** Metres that the wind moves it on the way. */ export const drift = (wind: number, t: number) => wind * 0.16 * t * t;

/** What the driver does. */
export interface Hands { /** Left is positive, -1 to 1. */ steer: number; /** The speed lever, -1 to 1. It stays where it is put. */ lever: number; /** Where the chute should point, radians from straight ahead, left is positive. */ turn: number; /** How far it should throw, m. */ far: number }
