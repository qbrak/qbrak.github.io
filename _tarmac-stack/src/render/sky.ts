import { atDepth } from './gfx/depth.ts';
import * as THREE from 'three';
import { AIR } from './air.ts';
import { broken, CLOUD_GLSL, DRIFT, MURK_GLSL } from './cloud.ts';
import { MIRROR } from './gfx/frame.ts';
import { lamplit } from './headlights.ts';

/**
 * How the sky, the haze and the season look. Colours come from tables by the height of the sun, worked out here once a frame
 * and shared by every shader that draws sky or stands in it, so the dome, the far land, the wet ground and the fog agree.
 */
type C3 = [number, number, number];
/** Linear colours by sun height in degrees: straight up, middle, horizon; then the glow round the sun, wide, warm and tight. */
const HOURS: [number, C3, C3, C3, C3, C3, C3][] = [
  [-18, [0.0020, 0.0026, 0.0050], [0.0040, 0.0049, 0.0085], [0.0095, 0.0102, 0.0145], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
  [-10, [0.004, 0.0068, 0.021], [0.009, 0.0125, 0.034], [0.019, 0.024, 0.052], [0.02, 0.008, 0.026], [0.09, 0.022, 0.026], [0.08, 0.03, 0.012]],
  [-5, [0.010, 0.021, 0.072], [0.020, 0.040, 0.115], [0.042, 0.062, 0.145], [0.075, 0.028, 0.038], [0.52, 0.09, 0.07], [0.70, 0.27, 0.08]],
  [-2, [0.019, 0.042, 0.128], [0.042, 0.078, 0.188], [0.080, 0.112, 0.205], [0.125, 0.050, 0.052], [0.82, 0.17, 0.09], [1.15, 0.58, 0.19]],
  [1, [0.037, 0.085, 0.22], [0.09, 0.16, 0.30], [0.19, 0.24, 0.31], [0.15, 0.075, 0.045], [0.70, 0.24, 0.09], [1.1, 0.66, 0.26]],
  [6, [0.07, 0.155, 0.37], [0.19, 0.30, 0.49], [0.44, 0.47, 0.50], [0.13, 0.075, 0.03], [0.36, 0.19, 0.07], [0.65, 0.45, 0.2]],
  [15, [0.10, 0.25, 0.52], [0.32, 0.51, 0.74], [0.63, 0.71, 0.77], [0.03, 0.02, 0], [0.09, 0.055, 0.02], [0.18, 0.13, 0.07]],
  [30, [0.13, 0.31, 0.60], [0.40, 0.60, 0.82], [0.70, 0.80, 0.875], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
  [65, [0.11, 0.29, 0.60], [0.38, 0.59, 0.83], [0.72, 0.82, 0.89], [0, 0, 0], [0, 0, 0], [0, 0, 0]],
];
/** Clouds by sun height: the lit side, the side in shade, and the fire under them near the sun, then the pink of the rest of the sky. */
const CLOUD: [number, C3, C3, C3, C3][] = [
  [-18, [0.0108, 0.0112, 0.0135], [0.0058, 0.0061, 0.0078], [0, 0, 0], [0, 0, 0]],
  [-9, [0.019, 0.020, 0.032], [0.010, 0.011, 0.019], [0.06, 0.012, 0.016], [0.012, 0.006, 0.014]],
  [-5, [0.05, 0.042, 0.10], [0.026, 0.026, 0.064], [0.62, 0.09, 0.07], [0.13, 0.05, 0.08]],
  [-2.5, [0.11, 0.075, 0.17], [0.045, 0.045, 0.115], [1.05, 0.22, 0.10], [0.46, 0.20, 0.17]],
  [0.5, [0.36, 0.24, 0.30], [0.095, 0.095, 0.19], [1.15, 0.46, 0.17], [0.54, 0.28, 0.21]],
  [5, [0.86, 0.66, 0.50], [0.27, 0.28, 0.37], [0.42, 0.22, 0.08], [0.10, 0.05, 0.03]],
  [15, [0.97, 0.90, 0.81], [0.47, 0.51, 0.59], [0.06, 0.04, 0.01], [0, 0, 0]],
  [30, [0.98, 0.98, 0.97], [0.56, 0.61, 0.69], [0, 0, 0], [0, 0, 0]],
  [65, [1, 1, 1], [0.58, 0.63, 0.71], [0, 0, 0], [0, 0, 0]],
];
/** Sunlight on things: colour and strength. Moonlight takes over well after sunset. */
const SUNLIGHT: [number, C3, C3][] = [[-5.5, [1, 0.10, 0.10], [0, 0, 0]], [-3, [1, 0.12, 0.09], [0.55, 0, 0]], [0, [1, 0.17, 0.06], [1.5, 0, 0]], [4, [1, 0.36, 0.13], [2.5, 0, 0]], [10, [1, 0.55, 0.27], [3.1, 0, 0]], [27, [1, 0.84, 0.64], [3.2, 0, 0]], [60, [1, 0.92, 0.80], [3.6, 0, 0]]];
/** Light from the whole sky and off the ground, its strength, and how much of the reflected sky is used. */
const FILL: [number, C3, C3, C3][] = [[-14, [0.225, 0.235, 0.31], [0.105, 0.10, 0.105], [1.0, 5.5, 0]], [-6, [0.29, 0.30, 0.46], [0.125, 0.11, 0.14], [1.1, 2.5, 0]], [-2, [0.50, 0.43, 0.49], [0.125, 0.10, 0.095], [1.6, 1.4, 0]], [4, [0.58, 0.55, 0.62], [0.24, 0.19, 0.145], [1.25, 0.75, 0]], [14, [0.55, 0.69, 0.85], [0.27, 0.22, 0.16], [1.0, 0.45, 0]], [60, [0.58, 0.72, 0.86], [0.29, 0.24, 0.17], [1.0, 0.42, 0]]];
function read<T extends [number, ...C3[]]>(table: T[], at: number, out: THREE.Color[]) {
  let i = 0; while (i < table.length - 2 && at > table[i + 1][0]) i++; const a = table[i], b = table[i + 1], t = Math.min(1, Math.max(0, (at - a[0]) / (b[0] - a[0])));
  out.forEach((c, k) => { const p = a[k + 1] as C3, q = b[k + 1] as C3; c.setRGB(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t); });
}
const col = () => ({ value: new THREE.Color() });

/** Uniforms every sky shader shares. Pass the whole object, or spread it. */
export const HEAVEN = {
  skyUp: col(), skyMid: col(), skyLow: col(), glowA: col(), glowB: col(), glowC: col(), cLit: col(), cShade: col(), cHot: col(), cPink: col(), hazeC: col(),
  /** True direction of the sun and moon. */ sunD: { value: new THREE.Vector3() }, moonD: { value: new THREE.Vector3() },
  /** Cover and darkness now, and of what is coming. */ cov: { value: new THREE.Vector4() }, /** Optical depth of the clouds, now and coming, and of the fog, rain or snow under them; and how much light the lamps below throw up. */ deepV: { value: new THREE.Vector4() }, /** Height of the cloud base, now and coming. */ baseV: { value: new THREE.Vector2() }, /** Where the weather comes from (x, z), its edge, and how much of it is rain or snow. */ frontV: { value: new THREE.Vector4() },
  /** Haze over the whole view, wildfire smoke, night (stars), and light through thin cloud. */ mist: { value: new THREE.Vector4() }, /** Lightning: direction x, z and strength. */ boltV: { value: new THREE.Vector3() }, drift: { value: new THREE.Vector2() },
  /** Rain under a low sun, the lit part of the moon, and the turn of the stars in radians. */ bow: { value: new THREE.Vector3() }, /** Metres over which distance fades. */ sight: { value: 90000 }, /** Low golden sun on the clouds as rain moves off. */ gold: { value: 0 },
  /** Smoke and dust now, and in what is coming. */ murk: { value: new THREE.Vector4() }, /** A bank rolling in: how solid, how high, and from how many metres on it hides the land; and its colour. */ bank: { value: new THREE.Vector3() }, bankC: col(), /** Mist in the valley, and beams of a low sun. */ valley: { value: 0 }, rays: { value: 0 },
};
export type Heaven = typeof HEAVEN;
/** Ends a sky shader. Both lines are there so that it is right whatever draws the last pass. */
export const FINISH = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

/** Declares the uniforms and `vec3 skyAt(vec3 dir)`: the open sky with no clouds in it, veiled where the sky is overcast. */
/** `smoothstep` with its edges the other way round is undefined in GLSL, so falling edges have their own name. */ export const FALL = '\n#define fall(a, b, x) (1. - smoothstep(b, a, x))\n';
/** Everything in HEAVEN, for a shader. */ export const COLOURS = `${FALL}uniform vec3 skyUp, skyMid, skyLow, glowA, glowB, glowC, cLit, cShade, cHot, cPink, hazeC, sunD, moonD, boltV; uniform vec4 cov, deepV, frontV, mist; uniform vec2 baseV; uniform vec2 drift; uniform vec3 bow; uniform float gold, valley, rays; uniform vec4 murk; uniform vec3 bank, bankC;
`;
const SKY = /* glsl */`float inFront(float along) { return smoothstep(frontV.z - 1.6, frontV.z + 1.6, along); }
vec3 skyAt(vec3 n) { float h = max(n.y, 0.), g = dot(n.xz, sunD.xz) / (length(n.xz) * length(sunD.xz) + 1e-4), w = max(g, 0.);
  vec3 c = mix(skyLow, skyMid, smoothstep(0., .20, h)); c = mix(c, skyUp, smoothstep(.12, .85, h));
  c += glowA * smoothstep(-.35, .95, g) * exp(-h * 2.6) + glowB * w * w * w * exp(-h * 6.5) + glowC * pow(w, 14.) * exp(-h * 14.);
  // The pink band and the blue shadow of the Earth, across from the low sun.
  c += cPink * .30 * fall(.1, -1., g) * (exp(-(h - .16) * (h - .16) * 123.) - .35 * exp(-h * 14.));
  float a = max(dot(n, sunD), 0.); c += vec3(1., .80, .55) * (pow(a, 6.) * .13 + pow(a, 60.) * .22) * mist.w;
  float v = inFront(dot(n.xz, frontV.xy) / (h + .09)), k = smoothstep(.62, 1., mix(cov.x, cov.z, v)), d = mix(cov.y, cov.w, v);
  vec3 veil = mix(cLit, cShade, .55 + .4 * d) * (1. - .74 * d) * mix(vec3(1.), vec3(.84, .94, 1.06), d) + glowB * .22 * w * w * w * (1. - d) * (1. - d); float open = fall(9., -1., degrees(asin(sunD.y))) * w * w * exp(-h * 9.) * (1. - .75 * d); c = mix(c, veil, k * (.62 + .25 * smoothstep(0., .1, h)) * (1. - open)) + (glowC * .55 + glowB * .4) * k * open * w * w;
  return c; }
`;
/** Clouds, from the tiling noise of billings.ts. A second look towards the sun gives them body. */
const CLOUDS = CLOUD_GLSL + MURK_GLSL + /* glsl */`
/** Colour and cover of the clouds, and their optical depth in \`od\`. */
vec4 cloudLayer(vec3 v, sampler2D n, out float od) {
  vec2 q = v.xz / (v.y + .09), p = q + drift; float m = cloudM(p, n), in_ = inFront(dot(q, frontV.xy) + (m - .5) * 7.), cover = mix(cov.x, cov.z, in_), dark = mix(cov.y, cov.w, in_), g = dot(v.xz, sunD.xz) / (length(v.xz) * length(sunD.xz) + 1e-4), t = mix(.735, .30, cover); od = cloudDeep(m, cover, mix(deepV.x, deepV.y, in_)); float k = 1. - exp(-od); float thick = smoothstep(t + .02, t + .30, m), relief = (m - cloudM(p + sunD.xz * .32, n)) * 5.;
  // By day light falls on them from above and the thick parts are grey below. Near sunset it comes in underneath, and it is the thin edges and hollows that burn.
  float low = fall(9., -1., degrees(asin(clamp(sunD.y, -1., 1.)))), w = smoothstep(-.25, 1., g);
  vec3 day = mix(cLit, cShade, clamp(thick * .75 + dark * .5 - relief * .55, 0., 1.)) * (1. - .76 * dark) * mix(vec3(1.), vec3(.84, .94, 1.06), dark), base = mix(cShade * 1.15, cShade * .7, thick), lid = vec3(.96, .98, 1.06) * dot(cShade, vec3(.3, .5, .2)) * (1.1 - .3 * m);
  // Under a closed lid the low sun gets in by its far edge only, and less of it the thicker the lid and the more falls out of it. Its hollows are grey, not blue: they are no gaps.
  float closed = smoothstep(.70, .80, cover), under = mix(1., exp(-mix(deepV.x, deepV.y, in_) * .05 - deepV.z * 1.2), closed); base = mix(base, lid, closed * .85);
  float lick = clamp(1.05 - thick * .95 + relief * .7, 0., 1.4); float near = w * w * exp(-v.y * 2.1); vec3 ember = mix(vec3(1.10, .78, .86), vec3(1., 1.05, .55), smoothstep(-.1, .9, g) * exp(-v.y * .9));
  vec3 fire = base + cPink * ember * lick * (.55 + .55 * w) + (cHot * lick * lick * near + vec3(1., .62, .16) * dot(cHot, vec3(.33)) * smoothstep(.45, 1.2, lick) * near * near * near) * 1.05; fire = mix(fire, base * (1. - .6 * dark) * vec3(.80, .95, 1.08), smoothstep(.38, .85, dark)); fire = mix(base, fire, under);
  // Rain moving off a low sun: the thin parts and the sides that face it turn gold against blue grey.
  if (gold > .003) { float sunny = clamp(.75 - thick * .8 + relief * 1.1, 0., 1.) * (.45 + .55 * exp(-v.y * 2.5)) * smoothstep(.32, .62, texture2D(n, p * vec2(.09, .16) + .55).b); day = mix(day * mix(vec3(1.), vec3(.78, .90, 1.04), gold), vec3(1.05, .82, .50) * dot(cLit, vec3(.38)), gold * sunny); }
  vec3 c = mix(day, fire, low); c += cLit * pow(max(dot(v, sunD), 0.), 24.) * (1. - thick) * .5 * mist.w;
  // A darker shelf along the edge of weather on its way in, and swirls under a storm.
  float edge = in_ * (1. - in_) * 4. * smoothstep(.5, .9, cov.w); c *= 1. - .45 * edge; c *= mix(vec3(1.), vec3(.90, 1.01, .93), smoothstep(.75, .95, dark) * (1. - low)); /* Deep storm cloud lets green through. */ c *= 1. - dark * .5 * (1. - smoothstep(.25, .75, m)) + dark * .25 * (m - .5);
  // At night cloud hangs over the town like a ceiling over a lamp. The lower and thicker, the brighter.
  if (deepV.w > .001) c += townOn(v, mix(baseV.x, baseV.y, in_)) * deepV.w * (1. - exp(-od * .16)) * (.72 + .7 * m);
  return vec4(c, k * smoothstep(.012, mix(.15, .05, cover), v.y)); }
`;
/** Mists a colour over by distance in metres. Used by everything that three's own fog does not reach. */
/** Mist lying in the valley and the foot of a bank of dust, over a colour at `w` metres from the eye. Only the land below and beyond the airport takes it. */
export const LOW = /* glsl */`vec3 lowMist(vec3 c, vec3 w) { float d = length(w);
  if (valley > .004) { vec3 P = w + cameraPosition; float top = -30. + 9. * sin(P.x * .0021 + 1.3 * sin(P.z * .0017 + drift.x)) + 6. * sin(P.z * .0046 + P.x * .0033 + drift.y * 2.), deep = top - P.y; if (deep > 0.) { float part = clamp(deep / max(cameraPosition.y - P.y, 1.), 0., 1.), k = valley * (1. - exp(-d * part / 430.)) * smoothstep(0., 30., deep), g = max(dot(w.xz, sunD.xz) / (d * length(sunD.xz) + 1e-3), 0.); c = mix(c, hazeC * .62 + cLit * .26 + (glowB * .30 + glowC * .10) * g * g * g, k); } }
  if (bank.x > .003) c = mix(c, bankC * .85, bank.x * smoothstep(bank.z * .85, bank.z * 1.3, dot(w.xz, frontV.xy)));
  return c; }`;
export const HAZE = /* glsl */`uniform float sight; vec3 hazed(vec3 c, float d, vec3 far) { float k = d * 1.73 / sight; return mix(far, c, exp(-k * k)); }`;

/** The whole sky but for what is too small or too quick for the picture of it: `vec4 domeAt(vec3 v, sampler2D n)`, with how clear the way through to the stars is. */
const DOME = /* glsl */`
/** Rainbow colours from violet at 0 to red at 1, and how much of them there is. */
vec3 spread(float i) { return clamp(vec3(smoothstep(.42, .72, i) + .28 * fall(.22, .02, i), smoothstep(.18, .45, i) * fall(.92, .62, i), fall(.52, .24, i)), 0., 1.); }
float band(float i) { return smoothstep(-.12, .25, i) * fall(1.12, .82, i); }
vec4 domeAt(vec3 v, sampler2D n) {
  vec3 c = skyAt(v); float h = max(v.y, 0.), od = 0., way = slant(v.y), through = 1.;
  vec4 l = cloudLayer(v, n, od); c = mix(c, l.rgb, l.a * mix(.86, 1., smoothstep(.7, .95, max(cov.x, cov.z)))); through = exp(-(od + deepV.z) * way);
  // A thunderhead stands over the horizon before the storm arrives, bright on the side towards the sun, with its anvil spreading.
  float rise = fall(19.5, 7., frontV.z), grow = rise * step(.6, cov.w) * step(.001, abs(cov.w - cov.y)), pale = smoothstep(-1.5, 4., frontV.z);
  if (grow > .01) { float near = mix(1.15, .62, fall(12., 1., frontV.z)), el = v.y / (length(v.xz) + 1e-3) * near, az = atan(v.x * frontV.y - v.z * frontV.x, dot(v.xz, frontV.xy)) * near, bump = texture2D(n, vec2(az, el) * .62 + .13).b * .55 + texture2D(n, vec2(az, el) * 1.7 + .41).b * .3 + texture2D(n, vec2(az, el) * 4.3 + .2).b * .15, r = abs(az) - .06 + (.5 - bump) * .75, H = mix(.05, .33, fall(.42, .06, r)) * grow + (bump - .5) * .08, spread = .42 + el * .7 + (bump - .5) * .5, anvil = fall(spread, spread - .35, abs(az)) * smoothstep(.255, .30, el + (bump - .5) * .09) * fall(.385, .345, el + (bump - .5) * .04);
    float k = max(fall(H + .008, H - .008, el) * fall(1., .5, abs(az)), anvil * .92 * smoothstep(.75, 1., grow)); float side = clamp(.5 + dot(normalize(vec2(sunD.x, sunD.z) + 1e-4), vec2(frontV.y, -frontV.x)) * az * 1.3 + (bump - .5) * 3.2, 0., 1.), low = fall(9., -1., degrees(asin(clamp(sunD.y, -1., 1.))));
    vec3 q = mix(cShade * .62, cLit * .97, side * smoothstep(.02, .30, el)); q = mix(q, cShade * .8 + (cPink + cHot * .35) * (side * .9 + .1) * smoothstep(.0, .2, h), low); k *= pale * .96; c = mix(c, q, k); k = min(k * 1.06, 1.); through *= (1. - k) * (1. - k); }
  // The town's own haze stands over it at night, and shows best where cloud throws its light back.
  if (deepV.w > .001) c += vec3(1., .78, .58) * deepV.w * exp(-h * 9.) * mix(.10, .62, smoothstep(.55, .85, mix(cov.x, cov.z, inFront(dot(v.xz, frontV.xy) / (h + .09))))) * (.25 + .75 * smoothstep(-.5, 1., dot(v.xz, vec2(-.26, -.965)) / (length(v.xz) + 1e-4)));
  // Rain hanging under it: darker, streaked, slanting.
  { vec2 way = v.xz / (length(v.xz) + 1e-4); float along = dot(way, frontV.xy), az = atan(v.x * frontV.y - v.z * frontV.x, along) * (along < -.96 ? 0. : 1.), over = inFront(along * 10. + (texture2D(n, vec2(az * .9, .3)).b - .5) * 5.), wetd = smoothstep(.42, .88, mix(cov.y, cov.w, over)), st = texture2D(n, vec2(az * 3.1 + h * .5, .7 + h * .12)).b; float k = frontV.w * wetd * exp(-h * mix(8., 17., smoothstep(-1., 7., frontV.z) * (1. - smoothstep(.42, .88, cov.y)))) * (.45 + .8 * st); c = mix(c, cShade * vec3(.86, .95, 1.05) * mix(.30, .50, st), clamp(k, 0., .9)); }
  // A rainbow, and outside it a second, fainter one with its colours the other way round and darker sky between the two. They stand where rain still falls, so the top goes first as it moves off, and a bright foot on the horizon is the last to fade.
  if (bow.x > .003) { float a = degrees(acos(clamp(dot(v, -sunD), -1., 1.))); if (a < 58.) { float rain = smoothstep(.15, .5, mix(cov.y, cov.w, inFront(dot(v.xz, frontV.xy) / (v.y + .09)))), k = bow.x * rain * (.42 + .58 * exp(-h * 3.5)) * (.72 + .56 * texture2D(n, vec2(v.x * v.z * 1.3, h * .4)).b);
    c *= 1. - k * .14 * smoothstep(41.8, 43., a) * fall(50.6, 49.4, a); c += (vec3(1., .86, .62) * .06 * fall(41., 36., a)) * k;
    c = mix(c, c * .8 + spread((a - 40.2) / 2.4) * vec3(1., .86, .74) * .62, k * band((a - 40.2) / 2.4)); c = mix(c, c * .92 + spread((53.8 - a) / 3.4) * vec3(1., .86, .74) * .24, k * band((53.8 - a) / 3.4)); } }
  float level = length(v.xz) + 1e-4, sunK = dot(v.xz, sunD.xz) / (level * length(sunD.xz) + 1e-4), sunH = degrees(asin(clamp(sunD.y, -1., 1.))), day = .05 + 1.1 * dot(cLit, vec3(.33));
  // Beams fan out from a sun low behind broken cloud.
  if (rays > .01) { float az = atan(v.x * sunD.z - v.z * sunD.x, dot(v.xz, sunD.xz)), up = asin(h) - asin(sunD.y) + .07, a = atan(az, max(up, .01)), s = texture2D(n, vec2(a * .22, .37)).b * .8 + texture2D(n, vec2(a * .6, .81)).b * .2, k = rays * smoothstep(0., .22, up) * exp(-length(vec2(az, up)) * 2.1); c *= 1. - k * .20 * fall(.62, .32, s); c += (glowC * .16 + glowB * .20) * k * smoothstep(.36, .78, s); }
  // Wildfire smoke: brown and thick low down, thinner overhead, orange round a low sun. Before it arrives its plume leans over the horizon; at night the fire shows under it.
  { float over = inFront(dot(v.xz, frontV.xy) / (h + .09)), sm = mix(murk.x, murk.z, over), du = mix(murk.y, murk.w, over), az = atan(v.x * frontV.y - v.z * frontV.x, dot(v.xz, frontV.xy)), el = v.y / level;
    vec3 brown = mix(vec3(.47, .33, .20), vec3(1.02, .38, .11), clamp(fall(16., -2., sunH) * .55 * smoothstep(-.35, 1., sunK) + fall(40., 6., sunH) * .22, 0., 1.)) * day, tan_ = mix(vec3(.50, .37, .24), vec3(.85, .46, .22), fall(12., 0., sunH) * smoothstep(-.35, 1., sunK)) * day;
    float grow = fall(19.5, 6., frontV.z) * step(.2, murk.z - murk.x) * smoothstep(-2., 3., frontV.z); if (grow > .01) { float mid = .05 + el * el * 5.2, wide = .035 + el * .75, b = texture2D(n, vec2(az, el) * vec2(1.6, 1.9) + vec2(.13, -drift.y * .3)).b * .6 + texture2D(n, vec2(az, el) * 5.3 + .4).b * .4, k = fall(wide * 1.15, wide * .55, abs(az - mid) + (b - .5) * wide * 1.5) * fall(.36 * grow, .20 * grow, el + (b - .5) * .1); c = mix(c, brown * mix(.50, 1.05, clamp(.5 + (az - mid) / wide * .35 + (b - .5) * 2.6, 0., 1.)), k * .9); through *= 1. - k; }
    if (sm > .003) { /* Whole turns of the noise, so that it meets itself all the way round. */ float st = textureLod(n, vec2(az * .47746, h * 2.1 + .3), 1.).b * .6 + textureLod(n, vec2(az * 1.27324, h * 5.) + .6, 1.).b * .4; c = mix(c, brown * mix(1., .72 + .56 * st, .25 + .75 * exp(-h * 6.)), sm * (.80 + .16 * exp(-h * 1.7))); through *= exp(-sm * HAZY * way); }
    c += vec3(.55, .13, .02) * .5 * max(murk.x, murk.z * grow) * mist.z * exp(-az * az * 9. - h * 16.) * (.35 + 1.1 * texture2D(n, vec2(az * 1.3, h + .2)).b);
    if (du > .003) { float st = textureLod(n, vec2(az * .79577, h * 1.4 + .3), 1.).b; c = mix(c, tan_ * (.70 + .60 * st) * mix(.92, 1.12, h), du * (.62 + .36 * exp(-h * 1.6))); through *= exp(-du * DUSTY * way); }
    // A wall of dust comes over the plain, billowing at the top, and stands higher the nearer it is.
    if (bank.x > .003) { float near = 1. / (max(frontV.z, 0.) * .42 + .55), H = .34 * near * bank.y, slow = drift.x * .8 + drift.y * .8; vec2 q = vec2(az * 1.05, el / H * .22 + slow * .2); float b = texture2D(n, q).b * .5 + texture2D(n, q * vec2(3.3, 3.) + .37 - slow).b * .32 + texture2D(n, q * vec2(8.1, 7.) + .71).b * .18, l = texture2D(n, q + vec2(.03, .06)).b * .5 + texture2D(n, (q + vec2(.012, .03)) * vec2(3.3, 3.) + .37 - slow).b * .32 + texture2D(n, q * vec2(8.1, 7.) + .71).b * .18;
      float top = H * (.25 + 1.45 * b) * fall(1.0 + near * .7, .45 + near * .5, abs(az)), k = bank.x * fall(top + .006, top * .86 - .012, el), lit = clamp(.55 + (b - l) * 5.5 + .25 * sunK, 0., 1.4); c = mix(c, bankC * mix(vec3(.55, .54, .56), vec3(1.22, 1.17, 1.10), lit) * mix(.86, 1.1, clamp(el / max(top, .01), 0., 1.)), k); through *= 1. - k; } }
  float fog = clamp(mist.x * exp(-h * mix(9., .0, smoothstep(.6, 1., mist.x))), 0., 1.); /* What falls hides the clouds it falls from. */ fog = max(fog, 1. - exp(-deepV.z * way * .42)); return vec4(mix(c, hazeC, fog), through); }
`;

/** Brightness of low cloud right over the town, against 1 for a white cloud at noon. */ const TOWN = 0.075;
/** Lights for the rest of the scene, worked out with the sky. */
export const LIGHT = { sun: new THREE.Color(), power: 0, up: new THREE.Color(), down: new THREE.Color(), fill: 1, env: 0.42, /** The horizon as shown on screen, for rain, snow and fog. */ mist: new THREE.Color() };
const tmp = [new THREE.Color(), new THREE.Color(), new THREE.Color()], WHITE = new THREE.Color(1, 1, 1), g3 = new THREE.Color(), power = new THREE.Color(), flashC = new THREE.Color(0.72, 0.78, 1);
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const luma = (c: THREE.Color) => c.r * 0.3 + c.g * 0.6 + c.b * 0.1;
/** Work out every colour for the present AIR. `bolt` is the direction of the last flash; `dt` moves the clouds. */
export function lightUp(dt: number, bolt: number) {
  const a = AIR, H = HEAVEN, alt = a.sunAlt; read(HOURS, alt, [H.skyUp.value, H.skyMid.value, H.skyLow.value, H.glowA.value, H.glowB.value, H.glowC.value]); read(CLOUD, alt, [H.cLit.value, H.cShade.value, H.cHot.value, H.cPink.value]);
  H.sunD.value.set(a.sun.x, a.sun.y, a.sun.z); H.moonD.value.set(a.moon.x, a.moon.y, a.moon.z); H.cov.value.set(a.cover, a.dark, a.coverIn, a.darkIn);
  const here = 1 - step(-2.5, 2.5, a.front), cover = mix(a.cover, a.coverIn, here), dark = mix(a.dark, a.darkIn, here), thick = step(0.6, 0.85, cover);
  H.frontV.value.set(a.from.x, a.from.z, a.front, 0.9); H.boltV.value.set(Math.sin(bolt), Math.cos(bolt), a.flash); H.sight.value = a.sight;
  // Clouds drift with the wind, quicker than life so that it can be seen.
  const d = H.drift.value; d.x -= a.windX * dt * 0.0011; d.y -= a.windZ * dt * 0.0011; DRIFT.x = d.x; DRIFT.y = d.y;
  const fog = 1 - Math.exp(-3 * (620 / a.sight) ** 1.2), night = step(-5, -13, alt); H.mist.value.set(fog, a.smoke, night, step(-1.5, 0.5, alt) * broken(a.sun) * (1 - fog * 0.9));
  // The town lights up as it gets dark. Snow on the ground throws its light back up.
  const town = step(1, -9, alt) * TOWN * (1 + 0.7 * a.snowLand); H.deepV.value.set(a.depth, a.depthIn, a.veil, town); H.baseV.value.set(a.base, a.baseIn);
  // Rain that clears from the side of a low sun: what still falls across from it carries a rainbow, and the clouds turn gold. Nothing else brings either.
  const flat = Math.hypot(a.sun.x, a.sun.z) + 1e-4, leaving = a.clearing ? step(6, -3, a.front) * step(-17.5, -11, a.front) * step(-0.1, 0.45, (a.sun.x * a.from.x + a.sun.z * a.from.z) / flat) * (1 - fog) : 0;
  H.gold.value = leaving * step(27, 13, alt) * step(1, 5, alt); H.bow.value.set(leaving * step(38, 26, alt) * step(0.5, 4, alt), a.moonLit, a.hour * Math.PI / 12);
  // Sunrise is clearer and more golden than sunset, when the day's dust hangs in the air.
  const morning = step(0.1, 0.4, -a.sun.x) * step(-11, -4, alt) * step(24, 12, alt); if (morning) { const warm = (c: THREE.Color, r: number, g: number, b: number, k: number) => { const l = luma(c); g3.setRGB(r, g, b); c.lerp(g3.multiplyScalar(l / luma(g3)), morning * k); }; warm(H.glowA.value, 0.62, 0.36, 0.30, 0.6); warm(H.glowB.value, 0.95, 0.46, 0.13, 0.62); warm(H.glowC.value, 1.2, 0.8, 0.32, 0.6); warm(H.cHot.value, 1.15, 0.55, 0.18, 0.5); warm(H.cPink.value, 0.62, 0.34, 0.24, 0.6); }
  H.rays.value = step(-5, -1, alt) * step(14, 7, alt) * step(0.2, 0.45, cover) * (1 - step(0.75, 0.9, cover)) * (1 - fog) * (1 - a.smoke) * (0.55 + 0.45 * morning); H.valley.value = a.valley; H.murk.value.set(a.smoke, a.dust, a.smokeIn, a.dustIn);
  { const lit = 0.05 + 1.1 * (H.cLit.value.r + H.cLit.value.g + H.cLit.value.b) * 0.33, dust = Math.max(0, a.dustIn - a.dust * 0.6) * (a.front < 19 ? 1 : 0), storm = a.outflow * 0.8, come = step(17, 10, a.front) * step(-1.5, 0.5, a.front); H.bank.value.set(Math.min(1, Math.max(dust, storm) * 1.15) * come, dust > storm ? 1 : 0.42, 250 + Math.max(0, a.front) * 480); H.bankC.value.setRGB(0.47, 0.34, 0.22).multiplyScalar(lit * (1 - 0.45 * a.darkIn)); }
  if (a.smoke > 0) { H.glowB.value.lerp(g3.setRGB(0.55, 0.16, 0.04), a.smoke * 0.5 * step(20, 3, alt) * step(-7, -1, alt)); }
  // The colour distance fades to: the horizon, greyer in fog, darker under a storm.
  const hz = H.hazeC.value.copy(H.skyLow.value).lerp(g3.copy(H.cLit.value).lerp(H.cShade.value, 0.5 + 0.25 * dark), Math.max(thick, fog) * 0.9).multiplyScalar(1 - 0.62 * dark); if (a.smoke) hz.lerp(g3.setRGB(0.49, 0.35, 0.215).multiplyScalar(luma(H.cLit.value) * 1.05), a.smoke * 0.85); if (a.dust) hz.lerp(g3.setRGB(0.50, 0.37, 0.24).multiplyScalar(luma(H.cLit.value) * 1.05), Math.min(1, a.dust * 1.05));
  /* Fog, rain and low cloud glow with it all round. */ if (town > 0) hz.add(g3.setRGB(1, 0.78, 0.56).multiplyScalar(town * (0.16 * thick + 0.24 * fog))); hz.add(g3.copy(flashC).multiplyScalar(a.flash * 0.22)); LIGHT.mist.copy(hz).convertLinearToSRGB();
  // Sun, or moon once it is dark, and the light of the whole sky.
  read(SUNLIGHT, alt, [LIGHT.sun, power]); LIGHT.power = power.r * a.through; if (a.smoke || a.dust) LIGHT.sun.lerp(g3.setRGB(1, 0.40, 0.13), Math.min(1, a.smoke * 0.75 + a.dust * 0.4));
  if (alt < -5.5) { LIGHT.sun.setRGB(0.50, 0.62, 1); LIGHT.power = 0.55 * a.moonLit * a.through * step(-5.5, -9, alt) * step(0, 0.2, a.moon.y); }
  read(FILL, alt, tmp); LIGHT.up.copy(tmp[0]); LIGHT.down.copy(tmp[1]); LIGHT.fill = tmp[2].r * (1 + 0.55 * thick * step(-3, 8, alt)) * (1 - 0.42 * dark); LIGHT.env = tmp[2].g * (1 + 0.5 * thick * step(-3, 8, alt));
  { const grey = luma(LIGHT.up); LIGHT.up.lerp(g3.setRGB(grey, grey * 1.02, grey * 1.08), thick * 0.75); } LIGHT.down.lerp(g3.copy(WHITE).multiplyScalar(luma(LIGHT.up) * 0.9), Math.max(a.snowLand, a.snowRamp) * 0.7);
  if (a.smoke || a.dust) { const k = Math.min(1, a.smoke * 0.6 + a.dust * 0.75), l = luma(LIGHT.up); LIGHT.up.lerp(g3.setRGB(1.25, 0.95, 0.66).multiplyScalar(l), k); }
  if (a.flash > 0.01) { LIGHT.up.lerp(flashC, Math.min(1, a.flash)); LIGHT.fill += a.flash * 1.6; if (a.flash > 0.25) { LIGHT.sun.copy(flashC); LIGHT.power = a.flash * 2.4; } }
}

/** The two latest pictures of the sky, and how far to blend from one to the other. */
export const PICTURE = { skyA: { value: null as THREE.Texture | null }, skyB: { value: null as THREE.Texture | null }, skyT: { value: 1 } };
/** `vec4 skyPic(vec3 v)`: the painted sky in direction `v`, and in alpha how clear it is. One look where working it out would take hundreds of steps. */
export const LOOKUP = /* glsl */`uniform sampler2D skyA, skyB; uniform float skyT;
vec4 skyPic(vec3 v) { vec2 p = vec2(atan(v.x, v.z) * .15915494 + .5, sqrt(max(v.y, 0.))); return mix(texture2D(skyA, p), texture2D(skyB, p), skyT); }
vec3 flash(vec3 v, float clear) { float b = max(dot(v.xz, boltV.xy) / (length(v.xz) + 1e-4), 0.); return boltV.z * (vec3(.5, .55, .85) * .10 + vec3(.62, .66, 1.) * (.10 + 1.3 * pow(b, 6.) * exp(-max(v.y, 0.) * 2.)) * (1. - clear)); }
`;
/**
 * The sky is too much work to do for every pixel of every frame on a phone, and it changes slowly. So it is painted into a picture
 * a strip at a time, and the screen, the wet ground and the far land all read that. Compass across, square root of height upwards.
 */
class SkyPainter {
  private pics = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(WIDE, TALL, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, wrapS: THREE.RepeatWrapping })); private at = 0; private room = new THREE.Scene(); private eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private held: Record<string, { value: unknown }> = {};
  constructor(private renderer: THREE.WebGLRenderer, noise: THREE.Texture) {
    for (const [k, u] of Object.entries(HEAVEN)) this.held[k] = { value: typeof u.value === 'number' ? u.value : u.value.clone() };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...this.held, n: { value: noise } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u;uniform sampler2D n;${COLOURS}${SKY}${CLOUDS}${DOME}void main(){float a=(u.x-.5)*6.2831853,h=u.y*u.y,r=sqrt(max(1.-h*h,1e-6));gl_FragColor=domeAt(vec3(sin(a)*r,h,cos(a)*r),n);}` })); m.frustumCulled = false; this.room.add(m);
  }
  /** All strips of one picture show the same moment, or there would be a seam between the first and the last. */
  private hold() { for (const [k, u] of Object.entries(HEAVEN)) { const h = this.held[k]; if (typeof u.value === 'number') h.value = u.value; else (h.value as THREE.Vector3).copy(u.value as THREE.Vector3); } }
  /** Paint the next strip, or with `now` the whole sky. */
  step(now: boolean) {
    const r = this.renderer, was = r.getRenderTarget(), clear = r.autoClear, back = this.pics[2]; if (now) this.at = 0; if (!this.at) this.hold();
    back.scissorTest = true; back.scissor.set(now ? 0 : this.at * WIDE / STRIPS, 0, now ? WIDE : WIDE / STRIPS, TALL); r.autoClear = false; r.setRenderTarget(back); r.render(this.room, this.eye); r.setRenderTarget(was); r.autoClear = clear;
    this.at = now ? STRIPS : this.at + 1; if (this.at === STRIPS) { this.at = 0; this.pics = [this.pics[1], back, this.pics[0]]; PICTURE.skyA.value = now ? back.texture : this.pics[0].texture; PICTURE.skyB.value = back.texture; } PICTURE.skyT.value = this.at / STRIPS;
  }
}
const WIDE = 1536, TALL = 384, STRIPS = 16;

/** The dome of the sky. */
export class SkyDome {
  readonly mesh: THREE.Mesh; private painter: SkyPainter; private pm: THREE.PMREMGenerator; private box = new THREE.Scene(); private key: number[] = []; private since = 99; /** The last two pictures of the sky, newest first, and how bright the sky was in each. */ private shots: { t: THREE.WebGLRenderTarget; bright: number }[] = []; /** What is shown: the older picture turning into the newer. */ private shown: THREE.WebGLRenderTarget | null = null; private blend = 1; private mixed = [-1, -1]; private mixer = new Mixer();
  constructor(private renderer: THREE.WebGLRenderer, noise: THREE.Texture) {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...HEAVEN, ...PICTURE, n: { value: noise } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*mat4(mat3(viewMatrix)*mat3(modelMatrix))*vec4(position,1.);' + atDepth(0.999999) + '}',
      fragmentShader: `varying vec3 d;uniform sampler2D n;${COLOURS}${LOOKUP}
float hash3(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 look(vec3 v) { vec4 pic = skyPic(v); vec3 c = vec3(0.); float h = max(v.y, 0.), through = pic.a;
  if (mist.z > .01 && v.y > 0.) { // Stars turn round the pole with the hours; the moon has a phase.
    vec3 pole = vec3(0., .717, .697), u = (v * cos(bow.z) + cross(pole, v) * sin(bow.z) + pole * dot(pole, v) * (1. - cos(bow.z))) * 190., f = fract(u) - .5; float s = hash3(floor(u)); s = smoothstep(.9925, 1., s) * fall(.45, .05, length(f)); c += vec3(.85, .9, 1.) * s * mist.z * smoothstep(0., .25, h) * .9;
    vec3 m = moonD; float a = dot(v, m); if (a > .999) { vec3 r = normalize(cross(m, vec3(0., 1., 0.))), o = cross(r, m); vec2 q = vec2(dot(v, r), dot(v, o)) / .0115; float R = length(q), lit = smoothstep(-.12, .12, dot(vec3(q, sqrt(max(1. - R * R, 0.))), normalize(vec3(dot(sunD, r), dot(sunD, o), -dot(sunD, m))))); c += vec3(1., .96, .88) * fall(1., .93, R) * lit * (.75 + .25 * texture2D(n, q * .04 + .2).b * 1.6) * mist.z; } c += vec3(.25, .30, .42) * pow(max(a, 0.), 90.) * .35 * mist.z * bow.y; }
  { float a = max(dot(v, sunD), 0.), vis = smoothstep(-.026, .009, sunD.y); c += mix(vec3(1., .45, .16), vec3(1., .93, .8), smoothstep(-.02, .18, sunD.y)) * mix(vec3(1.), vec3(1., .30, .10), mist.y) * (pow(a, 2600.) * .8 + smoothstep(.99993, .99997, a) * 6. + smoothstep(.99984, .99989, a) * mist.y * 2.2) * vis * smoothstep(-.012, .0, v.y); }
  return pic.rgb + c * through + flash(v, through); }
void main(){vec3 v=normalize(d);vec3 c=look(v);if(v.y<0.)c=mix(c,cShade*vec3(.5,.45,.4),fall(0.,-.12,v.y)*(1.-mist.x));gl_FragColor=vec4(c,1.);${FINISH}}` });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), m); this.mesh.renderOrder = 2; this.mesh.frustumCulled = false; this.mesh.layers.enable(MIRROR); this.mesh.name = 'sky'; this.painter = new SkyPainter(renderer, noise); this.painter.step(true);
    this.box.add(new THREE.Mesh(this.mesh.geometry, m)); this.pm = new THREE.PMREMGenerator(renderer);
  }
  /** Go on with the picture of the sky, or paint all of it `now`. */ paint(now: boolean) { this.painter.step(now); }
  /** Roughly how much light the whole sky gives, clouds and what is rolling in included. */
  private glow() {
    const H = HEAVEN, a = AIR, here = 1 - step(-6, 6, a.front), dark = mix(a.dark, a.darkIn, here), thick = step(0.6, 1, mix(a.cover, a.coverIn, here)), clear = luma(H.skyUp.value) + luma(H.skyMid.value) + luma(H.skyLow.value);
    return mix(clear, 3 * mix(luma(H.cLit.value), luma(H.cShade.value), 0.55 + 0.4 * dark) * (1 - 0.74 * dark), thick * 0.85) + 0.02;
  }
  /**
   * Reflections and fill light come from this same sky. They are taken again when it has changed enough to see, at most every
   * two and a half seconds, or twice as often while a front passes overhead, and small, since it costs a few milliseconds. A new picture fades in over `FADE` seconds, and both follow the brightness of the sky until the next, or the light on everything would change in
   * jumps. Returns the picture to use if it has changed since the last call, or null.
   */
  reflect(dt: number, now = false): THREE.Texture | null {
    this.since += dt; this.blend = Math.min(1, this.blend + dt / FADE); this.take(now); const [a, b = a] = this.shots, glow = this.glow(), k = this.blend, of = (s: typeof a) => Math.min(1.6, Math.max(0.5, glow / s.bright)), ka = of(a) * k, kb = of(b) * (1 - k);
    if (!now && Math.abs(ka - this.mixed[0]) + Math.abs(kb - this.mixed[1]) < 0.001) return null; this.mixed = [ka, kb];
    this.shown ??= this.mixer.like(a.t); this.mixer.draw(this.renderer, this.shown, a.t.texture, ka, b.t.texture, kb); return this.shown.texture;
  }
  /** Take a new picture of the sky if it is time. */
  private take(now: boolean) {
    if (!now && (this.since < (AIR.front < 7 && AIR.front > -9 ? 1.2 : 2.5) || AIR.flash > 0.02)) return; const H = HEAVEN, k = [Math.cbrt(luma(H.skyUp.value)) * 4, Math.cbrt(luma(H.skyLow.value)) * 4, H.skyLow.value.r - H.skyLow.value.b, H.sunD.value.x * 1.5, H.sunD.value.z * 1.5, H.sunD.value.y * 3, AIR.cover, AIR.dark, AIR.front < 19 ? Math.max(-12, Math.min(12, AIR.front)) / 7 : 0, AIR.coverIn, H.mist.value.x, AIR.smoke, AIR.dust, luma(H.glowB.value) * 3];
    if (!now && k.every((v, i) => Math.abs(v - this.key[i]) < 0.09)) return;
    this.key = k; this.since = 0; const f = H.boltV.value.z; H.boltV.value.z = 0; const t = this.pm.fromScene(this.box, 0.03, 0.1, 100, { size: 64 } as object); H.boltV.value.z = f; this.shots.unshift({ t, bright: this.glow() }); while (this.shots.length > 2) this.shots.pop()!.t.dispose(); this.blend = now ? 1 : 0;
  }
}
/** Seconds in which new reflections replace the old. Shorter than the least time between two takes. */
const FADE = 1.15;
/** Adds up two pictures of the surroundings, each with its own strength. They are laid out alike, so it goes pixel by pixel. */
class Mixer {
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private of = { a: { value: null as THREE.Texture | null }, b: { value: null as THREE.Texture | null }, k: { value: new THREE.Vector2() } };
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.of, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: 'uniform sampler2D a,b;uniform vec2 k;void main(){ivec2 p=ivec2(gl_FragCoord.xy);gl_FragColor=vec4(texelFetch(a,p,0).rgb*k.x+texelFetch(b,p,0).rgb*k.y,1.);}' }));
  constructor() { this.quad.frustumCulled = false; }
  /** An empty picture that three.js reads the way it reads `t`. */
  like(t: THREE.WebGLRenderTarget) { const s = t.texture, o = new THREE.WebGLRenderTarget(t.width, t.height, { type: s.type, magFilter: s.magFilter, minFilter: s.minFilter, generateMipmaps: false, depthBuffer: false }); Object.assign(o.texture, { mapping: s.mapping, format: s.format, colorSpace: s.colorSpace, name: s.name }); return o; }
  draw(r: THREE.WebGLRenderer, to: THREE.WebGLRenderTarget, a: THREE.Texture, ka: number, b: THREE.Texture, kb: number) {
    const was = r.getRenderTarget(); this.of.a.value = a; this.of.b.value = b; this.of.k.value.set(ka, kb); r.setRenderTarget(to); r.render(this.quad, this.cam); r.setRenderTarget(was);
  }
}

/* ---- Seasons and weather on the ground and on things ---- */
export const YEAR = { /** Green, leaves, turned, and snow line in metres. */ yearV: { value: new THREE.Vector4() }, /** Snow on the land, on the ramp, ice, wetness. */ lieV: { value: new THREE.Vector4() }, /** Space under the hangar roof: x0, x1, z0, z1. */ roofV: { value: new THREE.Vector4(1, -1, 1, -1) }, roofY: { value: 0 } };
/** Copy the ground's part of AIR to the shaders. */
export function season() { const a = AIR; YEAR.yearV.value.set(a.green, a.leaf, a.turned, a.snowLine); YEAR.lieV.value.set(a.snowLand, a.snowRamp, a.ice, a.wet); }
/**
 * `landColour(land, high, grain)`: the satellite picture was taken on 8 October. This turns its straw to the green of early summer
 * or the dun of winter, and lays snow above the snow line and on the plains. `high` is metres above the airport, `grain` noise 0 to 1.
 */
export const LAND = /* glsl */`${FALL}uniform vec4 yearV, lieV;
vec3 landColour(vec3 c, float high, float grain) { float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), live = smoothstep(.10, .34, (hi - lo) / (hi + 1e-3)), l = dot(c, vec3(.3, .6, .1));
  c = mix(c, mix(vec3(l * .62, l * 1.12, l * .34), c * vec3(.72, 1.12, .62), .35), live * yearV.x * .85); c = mix(c, vec3(l) * vec3(1.05, .98, .88), (1. - yearV.y) * live * .45);
  float cap = smoothstep(yearV.w - 260., yearV.w + 420., high + (grain - .5) * 700.) * smoothstep(300., 900., high), lie = smoothstep(1. - lieV.x * 1.15, 1.25 - lieV.x * 1.15, grain * .8 + .1) * step(.001, lieV.x); float k = max(cap * .92, lie * mix(.90, .55, fall(.12, .03, l)));
  return mix(c, vec3(.74, .79, .86), k); }
/** Close up, a texel of the noise is as wide as a boot. This rounds the squares off, so that an edge drawn through them stays smooth. */
vec2 round_(vec2 p) { p = p * 1024. + .5; vec2 i = floor(p), f = p - i, w = fwidth(p); return (i + mix(f, f * f * (3. - 2. * f), 1. - smoothstep(.3, .8, max(w.x, w.y))) - .5) / 1024.; }
/** Snow and ice on the pavement. \`a\` and \`b\` are noise at two scales; the wind combs the snow into long drifts. */
void lying(inout vec3 c, inout float rough, inout float wet, float a, float b, float grit, float pave) { float s = lieV.y, /* From a few centimetres on no pavement shows, and it is as bright as the snow that lies for real around the player. */ full = smoothstep(.12, .27, s), n = a * .55 + b * .45, deep = n * 1.25 - .10 - (.90 - s * .74) + (grit - .5) * .16 + .6 * full; // Metres of snow, so to speak: below nothing lies a dusting between the stones, above it a skin that soon hides the ground.
  float skin = smoothstep(-.015, .05, deep), dust = smoothstep(-.34, .02, deep) * smoothstep(.72, .30, grit + .25 * (1. - s)) * .62, k = max(skin, dust) * step(.001, s) * pave; c = mix(c, mix(vec3(.70, .74, .80), vec3(1.05, 1.08, 1.12), full) * (.88 + .12 * smoothstep(.0, .22, deep) + .10 * (b - .5) + .10 * (grit - .5)), k); wet *= 1. - k; rough = mix(rough, .93, k);
  float ice = lieV.z * smoothstep(.35, .65, b) * pave * (1. - k); c = mix(c, c * .72 + vec3(.05, .065, .08), ice); wet = max(wet, ice * .55); }`;

const dressed = new WeakSet<THREE.Material>();
/**
 * Lets weather settle on a ready-made material: snow on faces that look up, and a darker, shinier coat when wet. Nothing settles
 * under the hangar roof. `load` is how much snow this thing carries; leave it out for things that carry as much as the land.
 */
export function settle(root: THREE.Object3D, load: { value: number }) {
  root.traverse(o => {
    const m = o as THREE.Mesh, q = m.material as THREE.MeshStandardMaterial; if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material) || !q.isMeshStandardMaterial || q.transparent || q.userData.bare || dressed.has(q)) return; dressed.add(q);
    const before = q.onBeforeCompile, key = Object.hasOwn(q, 'customProgramCacheKey') ? q.customProgramCacheKey() : ''; q.onBeforeCompile = (p, r) => {
      before.call(q, p, r); Object.assign(p.uniforms, YEAR, { load });
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 dW, dP;').replace('#include <begin_vertex>', '#include <begin_vertex>\ndP = position; dW = (modelMatrix * vec4(position, 1.)).xyz;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 dW, dP; uniform vec4 lieV, roofV; uniform float load, roofY;\nfloat speck(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.); } float heap(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(speck(i), speck(i + vec2(1., 0.)), f.x), mix(speck(i + vec2(0., 1.)), speck(i + 1.), f.x), f.y); }').replace('#include <lights_physical_fragment>', `{
        if (load > .002 || lieV.w > .01) { float up = (vec4(normal, 0.) * viewMatrix).y, out_ = dW.x > roofV.x && dW.x < roofV.y && dW.z > roofV.z && dW.z < roofV.w && dW.y < roofY ? 0. : 1.;
        float wet = lieV.w * out_ * (.45 + .55 * smoothstep(-.2, .6, up)); diffuseColor.rgb *= 1. - .22 * wet * smoothstep(.42, .66, roughnessFactor); /* Smooth paint takes a clear coat of water. Coarse coatings, rubber and ribbed walls only turn dark. */ roughnessFactor = mix(roughnessFactor, mix(min(roughnessFactor, .22), max(roughnessFactor * .8, .55), smoothstep(.42, .66, roughnessFactor)), wet * .8);
        if (load > .002) { vec2 w = dP.xz * 2.3 + dP.y; float g = .1 + .8 * (heap(w) * .6 + heap(w * 3.1) * .28 + heap(w * 9.7) * .12);
        float s = ${q.name === 'paint' ? 'smoothstep(0., .85, load) * out_' : /* It lies thick or not at all: half covered paint looks dirty, not snowed on. */ 'smoothstep(.44, .60, up + (g - .5) * .5) * smoothstep(.96 - load * 1.9, 1.10 - load * 1.9, g * .8 + .1) * step(.002, load) * out_'}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.84, .88, .94) * (.86 + .22 * g) * mix(.74, 1., smoothstep(.35, 1., s)), s * .97); roughnessFactor = mix(roughnessFactor, .95, s); metalnessFactor *= 1. - s; } } }
        #include <lights_physical_fragment>`); lamplit(p, 'dW');
    }; q.customProgramCacheKey = () => `dress${q.name === 'paint' ? 1 : 0}${key}`; q.needsUpdate = true;
  });
}
