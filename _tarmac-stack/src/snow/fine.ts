import { PEBBLES } from '../render/gfx/close.ts';
import { FINE } from './layer.ts';
/**
 * Snow as the quality "Best" draws it: ruts with clean, broken edges and shadows, crumbs beside them, grain and crystals. It reads the
 * same pictures as the plain look and changes nothing about where the snow lies.
 */
/** The marks are kept every 3 cm. This reads a smooth curve through them, where straight lines between them would show as facets. `nx`, `nz`: cells of the layer. */
export const marksAt = (nx: number, nz: number) => /* glsl */`float marksAt(vec2 q) { vec2 N = vec2(${nx * FINE}., ${nz * FINE}.), p = q * N - .5, i = floor(p), f = p - i, a = f * (-.5 + f * (1. - .5 * f)), b = 1. + f * f * (-2.5 + 1.5 * f), c = f * (.5 + f * (2. - 1.5 * f)), d = f * f * (-.5 + .5 * f), m = b + c, u = (i + .5 + c / m) / N, v = (i - .5) / N, w = (i + 2.5) / N;
  float s = textureLod(tMarks, u, 0.).r * m.x * m.y + textureLod(tMarks, vec2(u.x, v.y), 0.).r * m.x * a.y + textureLod(tMarks, vec2(v.x, u.y), 0.).r * a.x * m.y + textureLod(tMarks, vec2(w.x, u.y), 0.).r * d.x * m.y + textureLod(tMarks, vec2(u.x, w.y), 0.).r * m.x * d.y; return clamp(s / (m.x * m.y + (a.y + d.y) * m.x + (a.x + d.x) * m.y), 0., 1.); }
`;
/** Height of what tyres and boots left, for the quality "Best". */
export const fineTrack = (nx: number, nz: number) => /* glsl */`${PEBBLES}
vec2 frost(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(dice3(i).xy, dice3(i + vec2(1., 0.)).xy, f.x), mix(dice3(i + vec2(0., 1.)).xy, dice3(i + 1.).xy, f.x), f.y) - .5; }
${marksAt(nx, nz)}/** Snow breaks, it does not bend: the edge of a rut is nibbled by lumps of every size. Set once for a pixel, and then every look around it agrees. */ float nibble = 0.;
float track(vec2 q) { float m; if (nibble > .01) { vec2 W = q / snowR.zw; m = marksAt(q + (frost(W * 31.) * .015 + frost(W * 83.) * .006) * nibble * snowR.zw); } else m = textureLod(tMarks, q, 0.).r; float up = 1. - rut(m); up *= up; return bump(m) * min(.055, vN.z * .6) - (1. - up * up) * min(vN.z * 1.2, vN.z * .9 + .02); }`;

/** Shadows of walls, ridges and lumps, in small steps. Goes where the plain look takes four. */
export const FINE_SHADE = /* glsl */`if (far < 34.) { vec3 L = (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz; float up = max(L.y, .12) / max(length(L.xz), .05), /* Each grain begins its steps elsewhere, or their ends would show as rings. */ s = .012 * (1. + .36 * speck(floor(sW.xz * 220.))); vec2 to = normalize(L.xz + 1e-5) * snowR.zw; for (int i = 0; i < 11; i++) { sunk = max(sunk, smoothstep(-.001, .005 + .03 * s + wide_ * .6, track(vS + to * s) - h - s * up)); s *= 1.36; } sunk *= clear_ * smoothstep(34., 24., far) * mix(.2, 1., (1. - snowS.z) / .45); }`;

/** Crumbs, packed floor and grain. Runs once the plain look has its slope \`g\`; changes slope and color. */
export const FINE_GRAIN = /* glsl */`{ float px_ = length(fwidth(sW.xz)) * .7; vec2 W = P;
  // Broken crumbs where snow was thrown or cut, and in the wall of a rut: big ones first, small ones between them.
  float wall_ = smoothstep(.12, .6, length(g)) * smoothstep(.0, .25, mark + thrown), loose_ = max(max(smoothstep(.10, .55, thrown), wall_ * .8), pushed * .9), a_ = loose_ * (1. - smoothstep(.004, .015, px_)), b_ = (.25 * mark + loose_) * (1. - smoothstep(.002, .007, px_));
  if (a_ > .01) { vec4 s = pebbles(W * 34. + n2 * 2.); float on = step(.30, s.w) * a_; g += s.xy * 1.1 * s.z * on; c *= 1. - .20 * on * (1. - smoothstep(.0, .4, s.z)) * vec3(1.15, 1., .8); }
  if (b_ > .01) { vec4 s = pebbles(W * 96. + 5.); g += s.xy * .8 * s.z * b_; c *= 1. - .16 * b_ * (1. - smoothstep(.0, .35, s.z)) * vec3(1.15, 1., .8); }
  // Grain: snow is a heap of crystals, a millimetre or two wide, settled in soft clumps.
  float c_ = 1. - smoothstep(.001, .003, px_), d_ = 1. - smoothstep(.006, .022, px_); if (d_ > .01) { g += frost(W * 23.) * .12 * d_ * (1. - .5 * mark) + frost(W * 105.) * .17 * smoothstep(.007, .002, px_); if (c_ > .01) { vec2 r_ = frost(W * 330.); g += r_ * .55 * c_; c *= 1. + r_.x * .12 * c_; } }
  // Where a tyre pressed it, it is smooth and a little glazed on the lugs.
  c = mix(c, c * vec3(.93, .97, 1.02), mark * .3); }`;
/** More crystals, finer than the ones that show from afar. */
export const FINE_GLEAM = /* glsl */`if (far < 12.) { float z = exp2(floor(log2(max(far, 1.) * .007))); vec2 p = sW.xz / z, i = floor(p); vec3 h = dice3(i + 7.); if (h.x > .90) { vec2 o = p - i - .25 - .5 * h.yz; vec3 v = normalize(cameraPosition - sW); float turn = sin(dot(v, dice3(i + 3.) - .5) * 120. + h.y * 400.); gleam = max(gleam, smoothstep(.22, .06, length(o)) * smoothstep(.80, .99, turn) * smoothstep(12., 7., far) * (1. - .7 * mark)); } }`;
