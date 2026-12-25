import { AIR, type V3 } from './air.ts';

/**
 * One physical picture of the sky, from which everything else follows. Between you and the sun, the moon or a star lies cloud, and
 * under it air with fog, rain, snow, smoke or dust in it. Each has an optical depth: 1 lets a third of the light straight through, 5 less than a hundredth.
 * The same sum decides which stars show, whether there is a sun with shadows, and how solid a cloud looks. The shaders do it for every
 * direction (`CLOUD_GLSL`), and the functions below do it for one direction at a time with the same noise, so the shadows on the ramp go when the cloud in the
 * picture covers the sun. Change both together: test/sky.test.ts holds the rules.
 */
const clamp = (v: number) => Math.min(1, Math.max(0, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Cloud shifted by the wind, in cloud heights. */ export const DRIFT = { x: 0, y: 0 };
/** The clouds' noise, a tile of `n` by `n` pixels with four bytes each, of which they use the third. */ let map: Uint8Array | null = null, side = 0;
export function cloudMap(data: Uint8Array | null, n = 0) { map = data; side = n; }
/** One look at the tile, blended between pixels as the graphics chip does it. */
function tile(u: number, v: number) {
  const x = (u - Math.floor(u)) * side - 0.5, y = (v - Math.floor(v)) * side - 0.5, i = Math.floor(x), j = Math.floor(y), at = (a: number, b: number) => map![(((b + side) % side) * side + (a + side) % side) * 4 + 2];
  return mix(mix(at(i, j), at(i + 1, j), x - i), mix(at(i, j + 1), at(i + 1, j + 1), x - i), y - j) / 255;
}
/** Tenths of the noise, from low to high, for the average over a whole sky. */ const TENTHS = [0.33, 0.378, 0.41, 0.435, 0.457, 0.48, 0.503, 0.53, 0.565, 0.62];
/** No gaps are left from here on. */ const sealed = (cover: number) => step(0.7, 0.8, cover);
/** Depth of cloud where the noise is `m`. */
const deep = (m: number, cover: number, depth: number) => { const t = mix(0.735, 0.3, cover); return depth * Math.max(step(t, t + 0.3, m), sealed(cover) * (0.6 + 0.8 * (m - 0.3))); };
/** How dark a cloud looks from below, 0 to 1. Only a closed one is: broken clouds are lit from all sides. */
export const gloom = (cover: number, depth: number) => sealed(cover) * Math.min(1, Math.log(1 + depth / 8) / 3.157);
/** Length of the way through a level layer. It stops growing near the horizon, for clouds have edges. */ const slant = (y: number) => 1 / (0.36 + 0.64 * clamp(y));

const front = (along: number) => step(AIR.front - 1.6, AIR.front + 1.6, along);
/** Optical depth of the clouds in direction `v`, or null when their noise is not there. */
export function cloudDepth(v: V3) {
  if (!map) return null; const a = AIR, h = Math.max(v.y, 0) + 0.09, qx = v.x / h, qz = v.z / h, x = qx + DRIFT.x, y = qz + DRIFT.y;
  const m = tile(x * 0.041 + 0.3, y * 0.088 + 0.3) * 0.58 + tile(y * 0.21 + 0.7, x * 0.13 + 0.7) * 0.29 + tile(x * 0.47, y * 0.61) * 0.13, k = front(qx * a.from.x + qz * a.from.z + (m - 0.5) * 7);
  return deep(m, mix(a.cover, a.coverIn, k), mix(a.depth, a.depthIn, k));
}
/** Smoke and dust scatter light mostly forwards, so the sun gets further than the stars. */ const HAZY = 2.6, DUSTY = 4, FORWARD = 0.16;
/** Share of the light that comes straight through from `v`: from a star, or with `sun` from something as strong as the sun or moon. */
export function through(v: V3, sun = false) {
  const a = AIR, h = Math.max(v.y, 0) + 0.09, k = front((v.x * a.from.x + v.z * a.from.z) / h), s = slant(v.y), murk = (mix(a.smoke, a.smokeIn, k) * HAZY + mix(a.dust, a.dustIn, k) * DUSTY) * (sun ? FORWARD : 1), d = cloudDepth(v);
  return Math.exp(-(a.veil + murk) * s) * (d === null ? broken(v) : Math.exp(-d * s));
}
/** The average share that gets through the clouds round direction `v`, gaps and all: what the land as a whole gets. */
export function broken(v: V3) {
  const a = AIR, h = Math.max(v.y, 0) + 0.09, at = (v.x * a.from.x + v.z * a.from.z) / h, s = slant(v.y); let n = 0;
  // Each tenth also stands for land a little nearer or further under the edge of the weather, which is as ragged as in the picture.
  for (let i = 0; i < 30; i++) { const k = front(at + ((i * 7) % 30 - 14.5) * 0.35), c = mix(a.cover, a.coverIn, k); n += Math.exp(-deep(TENTHS[i % 10], c, mix(a.depth, a.depthIn, k)) * s); } return n / 30;
}

/** The same for shaders. Needs COLOURS and `inFront`. */
export const CLOUD_GLSL = /* glsl */`
float cloudM(vec2 p, sampler2D n) { return texture2D(n, p * vec2(.041, .088) + .3).b * .58 + texture2D(n, p.yx * vec2(.21, .13) + .7).b * .29 + texture2D(n, p * vec2(.47, .61)).b * .13; }
float cloudDeep(float m, float cover, float depth) { float t = mix(.735, .30, cover); return depth * max(smoothstep(t, t + .30, m), smoothstep(.70, .80, cover) * (.6 + .8 * (m - .3))); }
float slant(float y) { return 1. / (.36 + .64 * clamp(y, 0., 1.)); }
/** Light of the town and the ramp on the underside of cloud, lit as a lamp lights a ceiling: \`base\` metres up, brightest over the middle of the town. */
vec3 townOn(vec3 v, float base) { vec2 at = v.xz * base / (max(v.y, 0.) + .05), town = at - vec2(-900., -3300.), city = town / vec2(1.7, 1.); float b = base * base;
  return vec3(1., .78, .58) * (1. / (1. + dot(city, city) / (b * 1.5 + 1.4e7)) + .20 / (1. + dot(at, at) / (b + 2.e5))); }
`;
export const MURK_GLSL = `#define HAZY ${HAZY.toFixed(1)}\n#define DUSTY ${DUSTY.toFixed(1)}\n`;
