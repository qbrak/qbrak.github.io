import * as THREE from 'three';
/** Things to be seen in the mirrored picture of wet ground and glossy floors: `object.layers.enable(MIRROR)`. */ export const MIRROR = 1;
/** The people on foot, who are also drawn on their own in small windows. Every light is on it too. */ export const CREW = 2;
/** Uniforms shared by every surface. Written once a frame by the scene, read by the shaders in this folder. */
export const FRAME = {
  /** Mirrored picture, and 1 when it is fresh. */ tMirror: { value: null as THREE.Texture | null }, mirrorOn: { value: 0 },
  /** One over the canvas size in pixels. */ px: { value: new THREE.Vector2(1, 1) },
  /** Wetness of things outdoors, 0 to 1, and rain falling now. */ wet: { value: 0 }, rain: { value: 0 },
  /** Light leaving the ramp, for the underside of anything glossy. */ groundGlow: { value: new THREE.Color(0.2, 0.2, 0.2) }, /** Light coming in through a hangar's door. */ doorGlow: { value: new THREE.Color(0.6, 0.7, 0.85) },
  /** Inside of the hangar: x0, z0, x1, z1. */ hall: { value: new THREE.Vector4(1, 1, -1, -1) }, /** Lamp height, wall height, lamp spacing across and along. */ hallTop: { value: new THREE.Vector4(8, 8, 9, 6) },
  time: { value: 0 },
};
/** GLSL for the above. Include once per fragment shader. */
export const FRAME_GLSL = /* glsl */`
uniform sampler2D tMirror; uniform float mirrorOn, wet, rain, time; uniform vec2 px; uniform vec3 groundGlow, doorGlow; uniform vec4 hall, hallTop;
/** What the ground plane mirrors at this pixel. \`bend\` moves the picture (screen heights), \`blur\` is 0 to 1 and smears mostly up and down, as rough wet ground does. */
vec3 mirrorAt(vec2 bend, float blur) { vec2 u = gl_FragCoord.xy * px; u.x = 1. - u.x; u += bend; float l = blur * 5., s = blur * .11; vec3 c = textureLod(tMirror, u, l).rgb * .34;
  c += (textureLod(tMirror, u + vec2(0., s * .5), l).rgb + textureLod(tMirror, u - vec2(0., s * .5), l).rgb) * .21 + (textureLod(tMirror, u + vec2(0., s), l).rgb + textureLod(tMirror, u - vec2(0., s), l).rgb) * .12; return c; }
/** 1 well inside the hangar, 0 outside, with a soft edge at the door. */
float indoors(vec3 p) { return step(hall.x - .5, p.x) * step(p.x, hall.z + .5) * step(hall.y - .5, p.z) * (1. - smoothstep(hall.w - 3., hall.w + 1.5, p.z)) * step(p.y, hallTop.y + 3.); }
/** Light arriving along \`r\` at \`p\` inside the hangar: rows of square lamps and dark rafters on a white ceiling, pale walls and floor, daylight at the door. \`rough\` 0 to 1 blurs it. */
vec3 hallAt(vec3 p, vec3 r, float rough) {
  // How far to the side wall and to the end wall or door, and how high the ray is when it gets there.
  vec2 s = vec2(r.x < 0. ? hall.x : hall.z, r.z < 0. ? hall.y : hall.w), k = max((s - p.xz) / (r.xz + vec2(r.x < 0. ? -1e-4 : 1e-4, r.z < 0. ? -1e-4 : 1e-4)), .2); float t = min(k.x, k.y), y = p.y + r.y * t, b = .15 + rough * t * .8;
  float door = step(0., r.z) * smoothstep(-.12 - rough, .12 + rough, (k.x - k.y) / (k.x + k.y)); vec3 wall = mix(vec3(.60,.59,.56) * (.80 + .20 * clamp(y / hallTop.y, 0., 1.)), doorGlow, door), c = mix(vec3(.62,.61,.57), wall, smoothstep(-b, b, y)); if (r.y < .02) return c;
  float g = max(hallTop.x - p.y, .1) / r.y; vec2 q = p.xz + r.xz * g, cell = hallTop.zw, f = abs(fract((q - hall.xy) / cell) - .5) * cell; float soft = .04 + rough * 3.5, over = smoothstep(-b, b, y - hallTop.y);
  float beam = (1. - smoothstep(.14, .22 + soft, cell.y * .5 - f.y)) / (1. + rough * 5.), lit = 1. - smoothstep(-soft * .35, soft, max(f.x, f.y) - .5); c = mix(c, vec3(.62,.61,.575) * (1. - .75 * beam), over);
  return c + vec3(1.,.985,.94) * lit * step(hall.x, q.x) * step(q.x, hall.z) * step(hall.y, q.y) * step(q.y, hall.w) * (5. / (1. + rough * 9.)); }
`;
