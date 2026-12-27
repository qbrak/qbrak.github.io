import { AIR, EXTRAS, type Air, type Kind, type Season, type V3 } from './air.ts';
import { gloom, through } from './cloud.ts';

/**
 * The clock, the calendar and the weather of Billings, Montana (45.81 N, 108.54 W). No drawing code. Once a frame it moves
 * `AIR` on. Sun and moon stand where they really do for the date. Weather follows the months: monthly temperatures are the
 * 1991-2020 normals of the airport, wind and snow follow its climate summary, and how often each kind comes is a game choice
 * shaped on those (thunderstorms on summer afternoons, most snow in late winter and spring, smoke in August, blowing dust in the dry months).
 */
const LAT = 45.8077 * Math.PI / 180, LON = -108.5428, R = Math.PI / 180;
/** Mean high and low by month, Celsius, and mean wind, m/s. */
const HIGH = [2.8, 2.8, 9.8, 13.9, 19.2, 25.7, 31.5, 29.9, 23.8, 14.7, 8.1, 1.7], LOW = [-7.1, -7.9, -2.5, 1.6, 6.7, 11.7, 15.7, 14.3, 9.5, 2.9, -2.7, -7.5], WIND = [5.8, 5.4, 4.9, 4.9, 4.9, 4.5, 4, 4, 4.5, 4.9, 5.4, 5.8];
export const SEASONS: Record<Season, number> = { winter: 20, spring: 135, summer: 200, autumn: 281 };
/** `depth`, `base` and `tall` are the clouds' optical depth, the height of their base, and the depth of the layer that the fog, rain or snow under them fills, in metres. How dark they are, the sun, the stars and the glow at night all follow from these. */
interface Sky { cover: number; depth: number; base: number; tall: number; rain: number; snow: number; sight: number; smoke: number; dust?: number; /** Wind on top of the month's own, and how much it gusts. */ blow: number; gusty: number; /** Where it comes from, degrees from north. */ from: number; /** Degrees taken off, or a ceiling on the temperature. */ cool: number; max?: number }
const SKIES: Record<Kind, Sky> = {
  clear: { cover: 0.06, depth: 2, base: 6000, tall: 0, rain: 0, snow: 0, sight: 90000, smoke: 0, blow: -1, gusty: 0.2, from: 245, cool: 0 },
  fair: { cover: 0.47, depth: 7, base: 1800, tall: 0, rain: 0, snow: 0, sight: 90000, smoke: 0, blow: 0.5, gusty: 0.35, from: 245, cool: 0 },
  overcast: { cover: 0.92, depth: 15, base: 1300, tall: 0, rain: 0, snow: 0, sight: 45000, smoke: 0, blow: 0, gusty: 0.25, from: 280, cool: 3 },
  rain: { cover: 0.98, depth: 35, base: 900, tall: 1000, rain: 0.42, snow: 0, sight: 9000, smoke: 0, blow: 1, gusty: 0.3, from: 290, cool: 7 },
  storm: { cover: 1, depth: 150, base: 1000, tall: 1200, rain: 1, snow: 0, sight: 4200, smoke: 0, blow: 9, gusty: 0.6, from: 262, cool: 11 },
  fog: { cover: 0.8, depth: 5, base: 900, tall: 250, rain: 0, snow: 0, sight: 170, smoke: 0, blow: -4, gusty: 0.05, from: 50, cool: 6, max: 5 },
  flurries: { cover: 0.9, depth: 8, base: 1200, tall: 900, rain: 0, snow: 0.2, sight: 12000, smoke: 0, blow: 0.5, gusty: 0.4, from: 330, cool: 6, max: -1 },
  snow: { cover: 1, depth: 16, base: 700, tall: 1200, rain: 0, snow: 0.62, sight: 1300, smoke: 0, blow: 0, gusty: 0.25, from: 25, cool: 8, max: -2 },
  blizzard: { cover: 1, depth: 26, base: 500, tall: 300, rain: 0, snow: 1, sight: 170, smoke: 0, blow: 12, gusty: 0.4, from: 345, cool: 14, max: -9 },
  smoke: { cover: 0.12, depth: 2, base: 6000, tall: 0, rain: 0, snow: 0, sight: 4200, smoke: 0.9, blow: -1.5, gusty: 0.1, from: 270, cool: 1 },
  dust: { cover: 0.2, depth: 2, base: 3000, tall: 0, rain: 0, snow: 0, sight: 480, smoke: 0, dust: 0.9, blow: 9, gusty: 0.5, from: 250, cool: 1 },
};
/** How often each kind follows, by month. */
const ODDS: Partial<Record<Kind, number[]>> = {
  clear: [3, 3, 3, 3, 3, 4, 7, 6, 5, 4, 3, 3], fair: [4, 4, 4, 5, 6, 7, 7, 6, 5, 5, 4, 4], overcast: [3, 3, 3, 3, 3, 1.5, 0.5, 0.7, 1.5, 2.5, 3, 3],
  rain: [0, 0, 0.6, 2, 3.4, 2, 0.8, 0.9, 1.7, 1.6, 0.4, 0], storm: [0, 0, 0, 0.4, 2, 4, 4.5, 3.5, 1.2, 0.1, 0, 0], fog: [0.7, 0.6, 0.5, 0.3, 0.2, 0.05, 0, 0, 0.2, 0.4, 0.7, 0.7],
  flurries: [3, 2.6, 2.4, 1, 0.1, 0, 0, 0, 0.1, 0.7, 2, 2.8], snow: [2.2, 1.7, 2.3, 1.7, 0.3, 0, 0, 0, 0.2, 0.8, 1.6, 2], blizzard: [0.7, 0.6, 0.4, 0.15, 0, 0, 0, 0, 0, 0.05, 0.3, 0.6], smoke: [0, 0, 0, 0, 0, 0.1, 1, 2, 1, 0.1, 0, 0], dust: [0, 0, 0.2, 0.5, 0.4, 0.4, 0.5, 0.6, 0.5, 0.3, 0, 0],
};
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** A bump over the year: up from a to b, down from c to d. */ const spell = (d: number, a: number, b: number, c: number, e: number) => ease(a, b, d) * (1 - ease(c, e, d));
const seasonOf = (d: number): Season => (d < 79 || d >= 355 ? 'winter' : d < 172 ? 'spring' : d < 266 ? 'summer' : 'autumn');
/** Reads a value given for the middle of each month at any day. */
const monthly = (a: number[], day: number) => { const f = ((day - 15) / 30.42 + 12) % 12, i = Math.floor(f); return mix(a[i], a[(i + 1) % 12], f - i); };
const summerTime = (day: number) => day >= 67 && day < 305;
/** Unit vector for a compass bearing and a height, both in degrees. */
const aim = (az: number, alt: number): V3 => ({ x: -Math.sin(az * R) * Math.cos(alt * R), y: Math.sin(alt * R), z: Math.cos(az * R) * Math.cos(alt * R) });
/** Direction of a body at declination `dec` and hour angle `ha`, radians. */
function place(dec: number, ha: number) {
  const alt = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(ha)), az = Math.atan2(-Math.sin(ha) * Math.cos(dec), Math.sin(dec) * Math.cos(LAT) - Math.cos(dec) * Math.sin(LAT) * Math.cos(ha));
  return { ...aim(az / R, alt / R), alt: alt / R };
}
/** Where the sun and moon stand at a clock time in Billings. */
export function bodies(day: number, hour: number) {
  const n = day + hour / 24 - 81, B = 2 * Math.PI * n / 364, eq = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B), solar = hour + (eq / 60) + (LON - (summerTime(day) ? -90 : -105)) / 15, ha = (solar - 12) * 15 * R;
  // The moon keeps to the sun's path, further along it by its phase. New moon on 18 January, as in 2026.
  const long = 2 * Math.PI * n / 365.25, dec = (l: number) => Math.asin(Math.sin(23.44 * R) * Math.sin(l)), ra = (l: number) => Math.atan2(Math.cos(23.44 * R) * Math.sin(l), Math.cos(l)), phase = (((day + hour / 24 - 18.8) / 29.53) % 1 + 1) % 1, m = long + phase * 2 * Math.PI;
  return { sun: place(dec(long), ha), moon: place(dec(m), ha - (ra(m) - ra(long))), lit: (1 - Math.cos(phase * 2 * Math.PI)) / 2 };
}
/** Clock time when the sun passes a height, in the morning or the evening. */
export function sunAt(day: number, alt: number, evening: boolean) { let a = evening ? 13 : 1, b = evening ? 23.9 : 13; for (let i = 0; i < 24; i++) { const m = (a + b) / 2, up = bodies(day, m).sun.alt > alt; if (up === evening) a = m; else b = m; } return (a + b) / 2; }

/** Smooth wander between -1 and 1. */
const wander = (t: number) => (Math.sin(t) + Math.sin(t * 2.3 + 1.7) * 0.6 + Math.sin(t * 5.1 + 4.2) * 0.3) / 1.9;
/** Most that the weather lays on top of its first cover, metres. More would bury the tug. */ const MOST_DEEP = 0.12;
export interface Kept { /** 2 since the clock runs slower to begin with. */ v?: number; day: number; hour: number; kind: Kind; rate: number; auto: boolean; wet: number; land: number; ramp: number; ice: number }

export class Weather {
  readonly air: Air = AIR;
  /** Game minutes for each real second: 1 is a day in 24 minutes, 1/60 is real time, 0 stands still. To begin with an hour of play is a day, so that one plane takes about an hour on the clock. */ rate = 0.4;
  /** New weather comes by itself. */ auto = true;
  /** Gentler lightning, for eyes that need it. */ soft = false;
  /** Called at each strike: direction as atan2(x, z), distance in metres, and strength 0 to 1. */ onStrike: (azimuth: number, metres: number, power: number) => void = () => {};
  private was: Sky = SKIES.fair; private next: Sky = SKIES.fair; private then: Kind = 'fair'; private rolling = false; private roll = 45; private left = 70; private t = Math.random() * 500; private bolt = 4; private age = 9; private power = 0; private az = 0;
  constructor() { this.settle('fair'); }
  /** Seconds since the last flash began, its direction and strength, for the sky. */ get lastBolt() { return { age: this.age, power: this.power, az: this.az }; }
  get turning() { return this.rolling; }
  /** The next weather on its way, or null. */ get coming(): Kind | null { return this.rolling ? this.then : null; }

  /** Put the weather there at once, with the ground as it would be after a while of it. */
  jump(k: Kind) { this.settle(k); this.left = 150; }
  private settle(k: Kind) {
    const a = this.air, s = SKIES[k]; this.was = this.next = s; this.then = k; this.rolling = false; a.kind = k; a.front = 20; a.temp = this.heat(s);
    a.wet = s.rain ? Math.min(1, 0.55 + s.rain * 0.45) : k === 'fog' ? 0.35 : 0; a.ice = 0; const cold = spell((a.day + 180) % 365, 130, 170, 215, 262);
    a.snowLand = k === 'blizzard' ? 0.95 : k === 'snow' ? 0.9 : k === 'flurries' ? 0.5 : s.rain ? 0 : cold * 0.72; a.snowDeep = a.snowTop = 0; a.snowRamp = k === 'blizzard' ? 0.62 : k === 'snow' ? 0.6 : k === 'flurries' ? 0.22 : s.rain ? 0 : cold * 0.12; this.step(0);
  }
  /** Bring weather in from where it really comes from, over `seconds`. */
  bring(k: Kind, seconds = 50) { if (this.rolling && this.air.front <= 0) this.pass(); this.then = k; this.next = SKIES[k]; this.roll = seconds; this.rolling = true; this.air.front = 20; const s = this.air.sun, sunAz = Math.atan2(-s.x, s.z) / R + 360; /* An evening sky breaks open more or less where the sun is going down. */
    const f = aim(this.clearing && s.x > 0 ? mix(this.next.from, sunAz, 0.75) : this.next.from, 0); this.air.from = { x: f.x, z: f.z }; }
  /** Rain is giving way to open sky under a low sun. It takes its time then, for that is when it is worth looking up. */
  private get clearing() { return this.rolling && this.was.rain > 0 && this.next.cover < 0.7 && this.air.sunAlt > 0 && this.air.sunAlt < 32; }
  private pass() { this.was = this.next; this.rolling = false; this.air.front = 20; this.air.kind = this.then; this.left = this.hold(this.then); }
  private hold(k: Kind) { return ({ clear: 280, fair: 300, storm: 100, blizzard: 130, dust: 80 } as Partial<Record<Kind, number>>)[k] ?? 210; }
  /** Turn the calendar to a season and keep the hour. The weather stays if it can happen then. */
  season(s: Season) { this.air.day = SEASONS[s]; const m = this.month, k = this.air.kind; this.jump((ODDS[k]?.[m] ?? 0) > 0.09 ? k : s === 'winter' ? 'clear' : 'fair'); }
  /** Minutes on the clock until it is dark, or null when it is dark already or still before noon. */
  get light() { const a = this.air; if (this.dark.day !== a.day) this.dark = { day: a.day, at: sunAt(a.day, -4, true) }; const m = (this.dark.at - a.hour) * 60; return a.hour < 12 || m <= 0 ? null : m; }
  private dark = { day: 0, at: 0 };
  time(hour: number) { this.air.hour = ((hour % 24) + 24) % 24; this.step(0); }
  private get month() { return Math.min(11, Math.floor((this.air.day - 1) / 30.42)); }
  /** Would it take this weather more than one job to get so cold? Then it does not come by itself. Snow and freezing fog wait for a cold night, a cold morning or winter. */
  private tooWarm(k: Kind) { const s = SKIES[k]; return s.max !== undefined && Math.min(this.heat({ ...s, max: undefined }), this.air.temp) > s.max + 4; }
  /** What may come after the present weather, by month and hour. */
  pick(roll = Math.random()): Kind {
    const h = this.air.hour, m = this.month, now = this.then, list = (Object.keys(ODDS) as Kind[]).map(k => { let w = ODDS[k]![m]; if (k === now || this.tooWarm(k)) w = 0; if (k === 'storm') w *= 0.15 + 1.5 * spell(h, 12, 15, 20, 23.5); if (k === 'fog') w *= h < 10 || h > 22 ? 3 : 0.1; if (now === 'storm' && k === 'fair') w *= 5; if (now === 'snow' && k === 'clear') w *= 2; if (k === 'dust') w *= !EXTRAS.dust || this.air.wet > 0.2 || this.air.snowLand > 0.1 ? 0 : h > 10 && h < 21 ? 1.4 : 0.3; if (k === 'blizzard' && now !== 'snow' && now !== 'overcast') w *= 0.3; return [k, w] as const; });
    let r = roll * list.reduce((s, q) => s + q[1], 0); for (const [k, w] of list) { r -= w; if (r <= 0 && w > 0) return k; } return 'fair';
  }
  private heat(s: Sky) { const a = this.air, t = 0.5 - 0.5 * Math.cos((((a.hour - 5) % 24 + 24) % 24 < 11 ? ((a.hour - 5 + 24) % 24) / 11 : 1 - ((a.hour - 16 + 24) % 24) / 13) * Math.PI), c = mix(monthly(LOW, a.day), monthly(HIGH, a.day), t) - s.cool; return s.max === undefined ? c : Math.min(c, s.max); }

  /** Move everything on by `dt` real seconds. The clock runs at `rate`; clouds and wind always move at their own pace. `held` stops the clock while a card is open, but not the weather. */
  step(dt: number, held = false) {
    const a = this.air; this.t += dt; if (!held) a.hour += dt * this.rate / 60;
    // Each night turns the calendar on ten days, so a long game sees the year go round.
    if (a.hour >= 24) { a.hour -= 24; a.day = (a.day + 9) % 365 + 1; } a.season = seasonOf(a.day);
    if (this.rolling) { a.front -= dt * 38 / this.roll * (this.clearing && a.front < 5 && a.front > -11 ? 0.45 : 1); if (a.front <= -18) this.pass(); } else if (this.auto && !held) { this.left -= dt; if (this.left <= 0) this.bring(this.pick(), 42 + Math.random() * 22); }
    const w = this.was, n = this.next, here = this.rolling ? 1 - ease(-2.5, 2.5, a.front) : 0, /* Rain and snow start after their cloud has come over, and stop before it has gone. */ stops = Math.max(w.rain, w.snow) > Math.max(n.rain, n.snow) && n.cover < 0.7, late = this.rolling ? stops ? 1 - ease(1, 6, a.front) : 1 - ease(-7, -0.5, a.front) : 0, to = (k: 'sight' | 'smoke' | 'blow' | 'gusty' | 'cool') => mix(w[k], n[k], here);
    a.clearing = this.rolling && w.rain > 0 && n.cover < 0.7 ? 1 : 0; a.kind = here > 0.5 ? this.then : a.kind; { const o = this.rolling ? n : w; a.cover = w.cover; a.depth = w.depth; a.base = w.base; a.dark = gloom(w.cover, w.depth); a.coverIn = o.cover; a.depthIn = o.depth; a.baseIn = o.base; a.darkIn = gloom(o.cover, o.depth); }
    // Showers come and go a little within the hour.
    const lull = 0.82 + 0.18 * wander(this.t * 0.11); a.rain = mix(w.rain, n.rain, late) * lull; a.snow = mix(w.snow, n.snow, late) * lull; a.smoke = to('smoke'); a.smokeIn = EXTRAS.plume ? this.rolling ? n.smoke : w.smoke : a.smoke; a.dustIn = this.rolling ? n.dust ?? 0 : w.dust ?? 0;
    // The cold wind that runs ahead of a summer storm lifts dust off dry fields. The first rain lays it again.
    a.outflow = EXTRAS.dust && this.rolling && this.then === 'storm' ? ease(12, 20, a.temp) * (1 - ease(0.1, 0.4, a.wet)) * (1 - ease(0.02, 0.2, a.snowLand)) : 0; a.dust = Math.max(mix(w.dust ?? 0, n.dust ?? 0, here), a.outflow * 0.55 * Math.exp(-(((a.front - 0.6) / 1.5) ** 2)));
    // Thick fog and blowing snow take the whole change to close in or lift. As they lift, sight grows slowly at first.
    { const lift = this.rolling ? 1 - ease(-17, 12, a.front) : 0, slow = Math.min(w.sight, n.sight) < 1000; a.sight = Math.exp(mix(Math.log(Math.min(w.sight, slow ? 30000 : 1e6)), Math.log(Math.min(n.sight, slow ? 30000 : 1e6)), slow ? (n.dust || w.dust ? here : lift) : late)); if (a.outflow && a.dust > 0.02) a.sight = Math.min(a.sight, Math.exp(mix(Math.log(30000), Math.log(900), Math.min(1, a.dust / 0.5)))); }
    // Wind: the month's own, the weather's own, and a gust front that runs ahead of a storm.
    const push = this.rolling && this.then === 'storm' ? 7 * Math.exp(-(((a.front - 2.5) / 2.2) ** 2)) : 0; a.wind = Math.max(0.4, monthly(WIND, a.day) * 0.75 + to('blow') + push); a.gust = Math.max(0, a.wind * (1 + to('gusty') * wander(this.t * 0.55) + to('gusty') * 0.35 * wander(this.t * 1.9 + 9)));
    const fw = aim(w.from + 14 * wander(this.t * 0.05), 0), fn = aim(n.from + 14 * wander(this.t * 0.05), 0), bx = mix(fw.x, fn.x, here), bz = mix(fw.z, fn.z, here), bl = Math.hypot(bx, bz) || 1; a.windX = -bx / bl * a.gust; a.windZ = -bz / bl * a.gust;
    { const goal = mix(this.heat(w), this.heat(n), here); /* Cold air arrives with its cloud. Warming up again takes the sun an hour or two on the clock, so snow leaves slowly. */ a.temp += (goal - a.temp) * (dt ? 1 - Math.exp(-dt * (goal < a.temp ? 0.05 : 0.008)) : 1); }
    // Sun and moon.
    const b = bodies(a.day, a.hour); a.sun = b.sun; a.moon = b.moon; a.sunAlt = b.sun.alt; a.moonLit = b.lit;
    const over = mix(w.cover, n.cover, here), thick = mix(a.dark, a.darkIn, here); /* Three depths make the distance at which nothing is left to see. */ a.veil = 3 / a.sight * mix(w.tall, n.tall, late); { /* The edge of a cloud's shadow takes a second or two to cross the ramp. */ const goal = through(a.sunAlt < -5.5 ? a.moon : a.sun, true); a.through += (goal - a.through) * (dt ? 1 - Math.exp(-dt * 1.3) : 1); }
    a.lamps = Math.max(ease(4, -2.5, a.sunAlt), ease(0.6, 0.9, thick) * 0.85, ease(900, 250, a.sight) * 0.8);
    // On still, dry mornings mist lies in the Yellowstone valley until the sun has warmed it, thicker on some days than on others.
    a.valley = EXTRAS.mist && a.sun.x < 0 ? ease(-9, -3, a.sunAlt) * (1 - ease(7, 17, a.sunAlt)) * (0.45 + 0.55 * ((a.day * 0.618) % 1)) * (1 - ease(0.6, 0.85, over)) * (1 - ease(0.1, 0.5, Math.max(a.rain, a.snow, a.dust, a.smoke))) * (1 - ease(7, 11, a.wind)) : 0;
    this.ground(dt); this.storm(dt, here);
    // The light that throws shadows: the sun until it is well down, then the moon.
    const night = a.sunAlt < -5.5, src = night ? a.moon : a.sun, low = Math.sin(7 * R), y = Math.max(low, src.y), f = Math.hypot(src.x, src.z) || 1, q = Math.sqrt(1 - y * y) / f; a.light = { x: src.x * q, y, z: src.z * q };
    if (a.flash > 0.25) { const e = aim(0, 32), c = e.z; a.light = { x: Math.sin(this.az) * c, y: e.y, z: Math.cos(this.az) * c }; }
    const d = a.day; a.green = spell(d, 98, 140, 165, 212) * 0.95 + 0.05; a.leaf = spell(d, 112, 140, 282, 306); a.turned = ease(255, 280, d); a.snowLine = mix(2650, 250, clamp(0.5 + 0.62 * Math.cos((d - 32) / 365 * 2 * Math.PI)));
  }
  private ground(dt: number) {
    const a = this.air, dry = 0.003 + 0.00018 * clamp(a.temp, 0, 35) + 0.0002 * a.wind + 0.003 * clamp(a.sunAlt / 30) * a.through, melt = clamp((a.temp - 0.5) / 12), frost = clamp(-a.temp / 6);
    const gone = (v: number, k: number) => Math.min(v, k * melt * dt), /* Snow with some depth keeps for a few minutes, so that tracks in it do too. */ m1 = gone(a.snowRamp, 0.018), m2 = gone(a.snowLand, 0.02), bare = clamp((a.temp + 9) / 10) * a.sunAlt > 5 ? 0.0012 * dt : 0;
    a.snowLand = clamp(a.snowLand + a.snow * 0.016 * dt - m2, 0, 1); a.snowRamp = clamp(a.snowRamp + a.snow * (0.013 + 0.002 * frost) * dt - m1 - (a.snow ? 0 : bare), 0, 0.72);
    /* From a real cover on it keeps growing: about 2 cm a minute in snow, 4 in a blizzard. In the warmth the top goes first. */ if (a.snowRamp > 0.5) a.snowDeep = Math.min(MOST_DEEP, a.snowDeep + a.snow ** 1.4 * 0.0007 * dt); a.snowDeep = Math.max(0, a.snowDeep - 0.0009 * melt * dt * (a.snow ? 0 : 1)); if (a.snowRamp < 0.3) a.snowDeep = 0; if (a.snowDeep > 0.002) a.snowRamp = Math.max(a.snowRamp, 0.5);
    if (a.snowLand > 0.85) a.snowTop = Math.min(MOST_DEEP, a.snowTop + a.snow ** 1.4 * 0.0007 * dt); a.snowTop = Math.max(0, a.snowTop - 0.0009 * melt * dt * (a.snow ? 0 : 1)); /* What lies deep goes first, then the last white. */ if (a.snowTop > 0.002) a.snowLand = Math.max(a.snowLand, 0.85);
    const most = 0.35 + 0.65 * ease(0.02, 0.35, a.rain); a.wet = clamp(a.wet + (a.wet < most ? a.rain * 0.045 * dt : 0) + m1 * 1.6 - (a.rain > 0.02 ? 0 : dry * dt), 0, 1); const ice = a.temp < -0.5 ? Math.min(a.wet, 0.02 * frost * dt) : 0; a.wet -= ice; a.ice = clamp(a.ice + ice - 0.05 * melt * dt, 0, 1);
  }
  /** Lightning. Never more than two flickers in a strike, and strikes at least 1.7 seconds apart. */
  private storm(dt: number, here: number) {
    const a = this.air, live = this.then === 'storm' && (!this.rolling || a.front < 13) || this.was === SKIES.storm && this.rolling && a.front > -12; this.age += dt; if (live) this.bolt -= dt;
    if (live && this.bolt <= 0) {
      this.bolt = 1.7 + -Math.log(1 - Math.random() * 0.98) * (here || !this.rolling ? 5 : 7); const arriving = this.rolling && this.then === 'storm', off = arriving ? Math.max(0, a.front) : this.rolling ? Math.max(0, -a.front) : 0, metres = 900 + off * 1400 + Math.random() ** 1.5 * 6500, c = Math.atan2(a.from.x, a.from.z) + (arriving ? 0 : this.rolling ? Math.PI : 0);
      this.az = c + (Math.random() - 0.5) * (off > 1 ? 1.1 : 5.5); this.age = 0; this.power = clamp(1.15 - metres / 16000, 0.25, 1); this.onStrike(this.az, metres, this.power);
    }
    const e = this.age, pulse = Math.exp(-e / 0.09) + (e > 0.36 ? 0.75 * Math.exp(-(e - 0.36) / 0.16) : 0); a.flash = e < 1.3 ? pulse * this.power * (this.soft ? 0.22 : 1) : 0;
  }
  /** The player's own weather, put by for as long as the training wants a dry morning. */ private aside: Kept | null = null;
  /** Hold a fine October morning, or bring the real weather back as it was. */
  still(on: boolean, hour = 10) { if (on) { this.aside ??= this.save(); this.load({ ...this.aside, day: SEASONS.autumn, hour, kind: 'fair', rate: 0, auto: false, wet: 0, land: 0, ramp: 0, ice: 0 }); this.step(0); } else if (this.aside) { const k = this.aside; this.aside = null; this.load(k); this.step(0); } }
  save(): Kept { if (this.aside) return this.aside; const a = this.air; return { v: 2, day: a.day, hour: a.hour, kind: this.then, rate: this.rate, auto: this.auto, wet: a.wet, land: a.snowLand, ramp: a.snowRamp, ice: a.ice }; }
  load(k: Kept) {
    if (![k.day, k.hour, k.rate, k.wet, k.land, k.ramp, k.ice].every(Number.isFinite) || !SKIES[k.kind]) return; const a = this.air; a.day = clamp(Math.round(k.day), 1, 365); a.hour = clamp(k.hour, 0, 23.99); this.rate = (k.v ?? 1) < 2 && k.rate === 1 ? 0.4 : clamp(k.rate, 0, 10); this.auto = !!k.auto; this.settle(k.kind); this.left = this.hold(k.kind); a.wet = clamp(k.wet); a.snowLand = clamp(k.land); a.snowRamp = clamp(k.ramp); a.ice = clamp(k.ice);
  }
}
