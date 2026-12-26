import * as THREE from 'three';
/**
 * One curve from light to screen, used on every quality level: straight up to about 0.7, then a soft shoulder in which very bright
 * colours lose their colour, as film and eyes do. A slight S gives depth without crushing the shade.
 */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', /* glsl */`
vec3 CustomToneMapping( vec3 color ) { color = max(color * toneMappingExposure, 0.);
  float peak = max(color.r, max(color.g, color.b)); if (peak > .68) { float to = 1. - .1024 / (peak - .36); color *= to / peak; color = mix(vec3(to), color, 1. / (1. + .16 * (peak - to))); }
  float l = dot(color, vec3(.2126, .7152, .0722)), s = l * l * (3. - 2. * l), k = mix(l, mix(l * l * 1.6 + l * .72, s, l), .30) / max(l, 1e-4); return clamp(color * k, 0., 1.); }`);
export const useTone = (r: THREE.WebGLRenderer) => { r.toneMapping = THREE.CustomToneMapping; r.toneMappingExposure = 1; };
/** End of every hand-written fragment shader: `gl_FragColor` in linear light, 1 being white paper in full sun. */
export const FINISH = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
/** The same curve for a single colour, for fog, which three mixes in after the curve. Changes `c`. */
export function toned(c: THREE.Color) {
  const peak = Math.max(c.r, c.g, c.b); if (peak > 0.68) { const to = 1 - 0.1024 / (peak - 0.36), k = 1 / (1 + 0.16 * (peak - to)); c.multiplyScalar(to / peak); c.setRGB(to + (c.r - to) * k, to + (c.g - to) * k, to + (c.b - to) * k); }
  const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722, s = l * l * (3 - 2 * l), a = l * l * 1.6 + l * 0.72; return c.multiplyScalar((l + (a + (s - a) * l - l) * 0.3) / Math.max(l, 1e-4));
}
/** A face without a direction has no light to work out, and one such pixel spreads as a black patch through the mirrored picture and the glow. It takes a plain shade of its own colour instead. */
THREE.ShaderChunk.opaque_fragment = 'if (!(dot(outgoingLight, vec3(1.)) < 6e4)) outgoingLight = min(diffuseColor.rgb, vec3(1.)) * .4;\n' + THREE.ShaderChunk.opaque_fragment;
/** Smooth wet paint throws the sun, or the ramp lamps at night, back so hard that the glow round it hid the aircraft. The glint keeps its shape and its place, and stops at a brightness that suits the light it comes from. */
THREE.ShaderChunk.lights_fragment_end += /* glsl */`
#if NUM_DIR_LIGHTS > 0
{ vec3 glare = reflectedLight.directSpecular; float most = clamp(max(directionalLights[0].color.r, directionalLights[0].color.b) * .45, .2, 1.6); reflectedLight.directSpecular = glare / (1. + max(glare.r, max(glare.g, glare.b)) / most); }
#endif
`;
/**
 * The work light hangs close to what it lights, and as light goes it is as strong as day there: white walls, white paint and snow all ran up
 * into plain white, like a lamp in an old game. An eye does not see that. So the light itself levels off close to the lamp, which keeps white
 * and grey apart, and what a white surface throws back levels off once more, short of white. Dark things and things far away stay as they
 * are. Everything gets this here, so no material needs its own.
 */
const LAMP_NEAR = 1.6, LAMP_WHITE = 1.5; /** The same for one number: the light that falls on a surface, and how much of it the surface throws back. */ export const lampSoft = (light: number, white: number) => { const x = light / (1 + LAMP_NEAR * light) * white; return x / (1 + LAMP_WHITE * x); };
/** The work light: its strength at dusk, what deep night adds, how it fades with distance, and how far it reaches. */ export const WORK_LIGHT = { dusk: 66, night: 50, decay: 1.35, reach: 110 };
{ const all = THREE.ShaderChunk.lights_fragment_begin, at = all.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'), end = all.indexOf('#pragma unroll_loop_end', at), after = end + '#pragma unroll_loop_end'.length, loop = all.indexOf('#pragma unroll_loop_start', at);
  if (at >= 0 && loop > at && end > loop) THREE.ShaderChunk.lights_fragment_begin = `${all.slice(0, loop)}vec3 unlamped = reflectedLight.directDiffuse;\n\t${all.slice(loop, after)}
	{ vec3 lamp = reflectedLight.directDiffuse - unlamped, own = material.diffuseColor; lamp /= 1. + ${LAMP_NEAR.toFixed(2)} * max(lamp.r, max(lamp.g, lamp.b)) / max(max(own.r, max(own.g, own.b)), .02); reflectedLight.directDiffuse = unlamped + lamp / (1. + ${LAMP_WHITE.toFixed(2)} * max(lamp.r, max(lamp.g, lamp.b))); }${all.slice(after)}`; }
