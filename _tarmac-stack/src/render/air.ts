/**
 * The one shared picture of the outdoors: time, sun, sky, weather, ground and season. Plain numbers, no drawing code.
 * `Weather` in weather.ts writes it once a frame. Everything else only reads it.
 * Axes are the game's: x west, y up, z north, metres. Rates and amounts run 0 to 1 unless a unit is given.
 */
export interface V3 { x: number; y: number; z: number }
export type Season = 'winter' | 'spring' | 'summer' | 'autumn';
export type Kind = 'clear' | 'fair' | 'overcast' | 'rain' | 'storm' | 'fog' | 'flurries' | 'snow' | 'blizzard' | 'smoke' | 'dust';
export interface Air {
  /** Day of the year, 1 to 365. */ day: number; /** Billings clock time in hours, 0 to 24. */ hour: number; season: Season; /** What the weather is, or is turning into. */ kind: Kind;
  /** Unit vectors towards the real sun and moon, which may be below the ground. */ sun: V3; moon: V3; /** Height of the sun, degrees. */ sunAlt: number; /** Lit part of the moon. */ moonLit: number;
  /** Towards whatever casts the shadows now (sun, moon or a lightning flash); never lower than 7 degrees. */ light: V3;
  /** Clouds over the ramp. */ cover: number; /** Their optical depth where there is cloud: 15 is a grey lid, 150 a thunderstorm. */ depth: number; /** How dark that looks from below, 0 to 1. It follows from the two. */ dark: number; /** Height of the cloud base, metres. */ base: number; /** Optical depth, straight up, of the fog, rain or snow under the clouds. */ veil: number;
  /** Clouds and darkness of the weather on its way in. */ coverIn: number; depthIn: number; darkIn: number; baseIn: number;
  /** Edge of the incoming weather, in cloud heights along `from`: +14 is below the horizon, 0 overhead, -14 gone past. */ front: number; /** Unit vector, on the ground, towards where the weather comes from. */ from: { x: number; z: number };
  /** Falling now. */ rain: number; snow: number;
  /** How far you can see, metres. */ sight: number; /** Wildfire smoke, and dust in the wind. */ smoke: number; dust: number; /** The same in the weather on its way in. */ smokeIn: number; dustIn: number; /** Dust that wind kicks up ahead of a storm. */ outflow: number; /** Morning mist in the valley below the airport. */ valley: number; /** 1 while rain gives way to open sky, for the rainbow. */ clearing: number;
  /** Shine of the ground: 0 dry, 0.5 damp, 1 standing water. */ wet: number; /** Snow lying on grass and roofs, and on the ramp. */ snowLand: number; snowRamp: number; /** What fell on top of that, metres: it grows for as long as it snows. */ snowDeep: number; /** The same on roofs and parked cars, where nobody drives or plows. */ snowTop: number; /** Ice on the ramp. */ ice: number;
  /** Wind as a push, metres per second, gusts included. */ windX: number; windZ: number; /** Steady speed and the present gust speed, m/s. */ wind: number; gust: number;
  /** Air temperature, Celsius. */ temp: number;
  /** Brightness of a lightning flash this instant. */ flash: number; /** Ramp and building lamps lit. */ lamps: number;
  /** Share of the sunlight, or by night the moonlight, that gets straight through cloud and air to the ramp. */ through: number;
  /** Grass: 1 spring green, 0 straw. */ green: number; /** Leaves on the trees, and how far they have turned yellow. */ leaf: number; turned: number; /** Height above the airport where lying snow starts on the mountains, metres. */ snowLine: number;
}
/** What came with the sky of 24 December: mist in the valley at sunrise, blowing dust and the wall of it ahead of a storm, and the plume and ash of a wildfire. Each can be switched off here on its own. */
export const EXTRAS = { mist: true, dust: true, plume: true };
export const AIR: Air = {
  day: 281, hour: 10.33, season: 'autumn', kind: 'fair', sun: { x: -0.68, y: 0.45, z: -0.57 }, moon: { x: 0, y: -1, z: 0 }, sunAlt: 27, moonLit: 0.5, light: { x: -0.68, y: 0.45, z: -0.57 },
  cover: 0.3, depth: 7, dark: 0, base: 1800, veil: 0, coverIn: 0.3, depthIn: 7, darkIn: 0, baseIn: 1800, front: 14, from: { x: 1, z: 0 }, rain: 0, snow: 0, sight: 90000, smoke: 0, dust: 0, smokeIn: 0, dustIn: 0, outflow: 0, valley: 0, clearing: 0, wet: 0, snowLand: 0, snowRamp: 0, snowDeep: 0, snowTop: 0, ice: 0,
  windX: -3, windZ: 1, wind: 4, gust: 4, temp: 12, flash: 0, lamps: 0, through: 1, green: 0.2, leaf: 1, turned: 0.6, snowLine: 1500,
};
