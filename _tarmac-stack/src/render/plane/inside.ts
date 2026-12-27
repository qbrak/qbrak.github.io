import * as THREE from 'three';
import { noseX, rad, type AircraftSpec } from '../../engine/index.ts';
import { FRAME } from '../gfx/frame.ts';
import type { Look } from './looks.ts';
import { finish, std } from './parts.ts';

/**
 * Rooms without any walls to draw. The glass and the wheel wells work out, for each pixel, what a sight line would meet behind them:
 * seats, floor and the windows across the aisle, or ribs and pipes. It costs no corners, and nothing at all from further off than FAR.
 */
const FAR = 20;
/** The cabin of one type. Distances aft of the nose, heights above the ground. Anything left out is worked out from the windows. */
export interface Cabin { floor?: number; from?: number; to?: number; /** First seat row and the space between rows. */ seat?: number; pitch?: number; color?: string; /** False for a cabin packed with freight or a hopper. */ rows?: number }

const VERTEX = /* glsl */`varying vec3 inP; varying vec3 inEye;`;
const PLACE = /* glsl */`inP = transformed; inEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;`;
const hook = <M extends THREE.MeshStandardMaterial>(m: M, key: string, uniforms: Record<string, THREE.IUniform>, head: string, at: string, code: string) => {
  m.onBeforeCompile = p => {
    Object.assign(p.uniforms, uniforms); p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX}`).replace('#include <project_vertex>', `${PLACE}\n#include <project_vertex>`);
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\n${VERTEX}\n${head}`).replace(`#include <${at}>`, `#include <${at}>\n${code}`);
  };
  m.customProgramCacheKey = () => key; return m;
};

const SEATS = /* glsl */`
uniform vec4 cabBox, cabSeat, cabWin; uniform vec3 cabCloth, cabSun; uniform vec4 cabSit; uniform float cabHalf, cabRows, cabDash;
float slab(vec3 o, vec3 r, vec3 c, vec3 h) { vec3 a = (c - o) * r, k = abs(r) * h, n = a - k, f = a + k; float t = max(max(n.x, n.y), n.z); return t < min(min(f.x, f.y), f.z) && t > 0. ? t : 1e3; }
vec3 cabin(vec3 p, vec3 d) {
  d += vec3(lessThan(abs(d), vec3(1e-4))) * 1e-4; vec3 r = 1. / d; float top = cabBox.w, floor_ = cabBox.z;
  vec3 k = (vec3(d.x > 0. ? cabBox.x : cabBox.y, d.y > 0. ? top : floor_, d.z > 0. ? cabHalf : -cabHalf) - p) * r; k = mix(k, vec3(1e3), vec3(lessThan(k, vec3(0.)))); float t = min(k.x, min(k.y, k.z)), out_ = 0.; vec3 q = p + d * t, c;
  if (t == k.y) c = d.y > 0. ? vec3(.26, .25, .23) : vec3(.05, .05, .055); else if (t == k.x) c = vec3(.13, .12, .11); else {
    c = vec3(.20, .19, .17); vec2 w = vec2(abs(fract((q.x - cabWin.x) / cabWin.y + .5) - .5) * cabWin.y / .13, (q.y - cabWin.z) / cabWin.w); if (cabWin.w > 0. && dot(w, w) < 1. && q.x < cabWin.x + .2) { c = vec3(1.7, 1.85, 2.); out_ = 1.; } }
  float row = floor((cabSeat.x - p.x) / cabSeat.y + .5), way = d.x > 0. ? -1. : 1., z = cabSeat.z;
  for (int i = -1; i < 4; i++) { float n = row + way * float(i); if (n < -.5 || n > cabRows - .5) continue; float x = cabSeat.x - n * cabSeat.y; for (int j = 0; j < 2; j++) { float s = j == 0 ? z : -z;
    float a = slab(p, r, vec3(x - .24, floor_ + .72, s), vec3(.065, .37, cabSeat.w)), b = slab(p, r, vec3(x, floor_ + .38, s), vec3(.24, .09, cabSeat.w)), h = slab(p, r, vec3(x - .27, floor_ + 1.16, s), vec3(.05, .10, cabSeat.w * .55));
    float m = min(a, min(b, h)); if (m < t) { t = m; out_ = 0.; q = p + d * t; float seam = smoothstep(.0, .012, abs(abs(q.z - s) - cabSeat.w * .62)); c = cabCloth * (.75 + .5 * seam) * (h == m ? 1.12 : 1.); } } }
  if (cabDash > 0.) { float m = slab(p, r, vec3(cabBox.x - .16, cabDash - .17, 0.), vec3(.14, .17, cabHalf)); if (m < t) { t = m; out_ = 0.; q = p + d * t; vec2 g = abs(fract(vec2(q.z / .24, (q.y - cabDash) / .17)) - .5); c = max(g.x, g.y) < .36 && q.y < cabDash - .03 ? vec3(.03, .05, .07) : vec3(.075); } }
  // By day a cabin is far darker than the ramp: seats are shapes in the dark. Daylight comes in at window height and hardly reaches the floor. The ramp behind the far windows is seen through two panes.
  return c * cabSun * mix(.23 * (.25 + .75 * smoothstep(floor_ + .3, floor_ + 1.2, q.y)) * (1. - .5 * smoothstep(.5, 4., t)), .42, out_);
}`;
const seatsAt = (s: AircraftSpec, look: Look) => {
  const c = look.inside ?? {}, all = look.panes.flatMap(p => p.at), y = Math.max(...all.filter(q => q.length === 2).map(q => q[1])), front = Math.min(...all.map(q => q[0])), row = look.cabin?.[0], last = look.cabin?.at(-1), first = look.panes[0].at.reduce((m, q) => Math.max(m, q[0]), 0);
  const roof = y + 0.12, big = s.fuselage.width > 2.4, from = c.from ?? front + 0.1, seat = c.seat ?? first + (s.length > 9 ? 0.4 : 0.28), pitch = c.pitch ?? (big ? 0.8 : 0.95), to = c.to ?? (last ? Math.min(last.to + 0.6, s.length * 0.78) : Math.max(...all.map(q => q[0])) + 0.2), half = s.fuselage.width / 2 - 0.05, n = noseX(s), floor = c.floor ?? Math.max(roof - (big ? 2.0 : 1.5), s.fuselage.centreY - s.fuselage.height * 0.42);
  const tilt = rad(s.taildragger ?? 0);
  return { cabBox: { value: new THREE.Vector4(n - from, n - to, floor, roof) }, cabSeat: { value: new THREE.Vector4(n - seat, pitch, big ? half * 0.6 : half * 0.52, big ? half * 0.34 : Math.min(0.25, half * 0.4)) }, cabWin: { value: new THREE.Vector4(row ? n - row.from : 0, row?.pitch ?? 1, row?.y ?? 0, row ? row.h / 2 : 0) }, cabCloth: { value: new THREE.Color(c.color ?? '#a58d70') }, cabHalf: { value: half }, cabRows: { value: c.rows ?? Math.max(1, Math.floor((to - seat) / pitch) + 1) }, cabDash: { value: Math.min(...look.panes[0].at.filter(q => q.length === 2).map(q => q[1]), y - 0.42) }, cabSun: FRAME.groundGlow, cabSit: { value: new THREE.Vector4(Math.cos(tilt), Math.sin(tilt), Math.sin(tilt) * s.gear.mainR, s.gear.mainR * (1 - Math.cos(tilt))) } };
};
/** Window glass for one type, with its cabin behind it. */
export const cabinGlass = (s: AircraftSpec, look: Look) => hook(finish(std('#0e1a24', 0.06, 0.35, { envMapIntensity: 1.7 }), 'glass'), 'cabin', seatsAt(s, look), SEATS, 'emissivemap_fragment', /* glsl */`
  { float far = length(inP - inEye), show = 1. - smoothstep(${(FAR * 0.6).toFixed(1)}, ${FAR.toFixed(1)}, far); if (show > 0.) { vec3 d = (inP - inEye) / far; float face = 1. - pow(1. - abs(dot(normalize(vNormal), normalize(vViewPosition))), 3.); vec2 q = inP.xy - cabSit.zw; totalEmissiveRadiance += cabin(vec3(dot(q, cabSit.xy), dot(q, vec2(-cabSit.y, cabSit.x)), inP.z), vec3(dot(d.xy, cabSit.xy), dot(d.xy, vec2(-cabSit.y, cabSit.x)), d.z)) * show * face * 1.15 * vec3(.86, .97, 1.); } }`);

const RIBS = /* glsl */`uniform vec4 wellBox; uniform vec2 wellSide;`;
/** The inside of a wheel well: x from and to, and how far out it runs, all in the aircraft's own frame. Wells left and right share one. `top` is its roof, metres up. */
export const wellPaint = (x0: number, x1: number, z0: number, z1: number, top: number) => hook(finish(std('#0d0f12', 0.8), 'plain'), 'well', { wellBox: { value: new THREE.Vector4(x0, x1, z0, z1) }, wellSide: { value: new THREE.Vector2(top, 0) } }, RIBS, 'color_fragment', /* glsl */`
  { float far = length(inP - inEye), show = 1. - smoothstep(${(FAR * 0.6).toFixed(1)}, ${FAR.toFixed(1)}, far); if (show > 0.) {
    vec3 p = inP, d = (inP - inEye) / far; if (p.z < 0. && wellBox.z >= 0.) { p.z = -p.z; d.z = -d.z; } d += vec3(lessThan(abs(d), vec3(1e-4))) * 1e-4;
    vec3 k = (vec3(d.x > 0. ? wellBox.y : wellBox.x, wellSide.x, d.z > 0. ? wellBox.w : wellBox.z) - p) / d; if (d.y < .02) k.y = 1e3; k = max(k, 0.); float t = min(k.x, min(k.y, k.z)); vec3 q = p + d * t;
    float rib = smoothstep(.030, .022, abs(fract(q.x / .23) - .5) * .23), pipe = t == k.y ? smoothstep(.016, .010, abs(q.z - mix(wellBox.z, wellBox.w, .28))) + smoothstep(.012, .007, abs(q.z - mix(wellBox.z, wellBox.w, .72))) : smoothstep(.014, .008, abs(q.y - wellSide.x + .10));
    vec3 c = mix(vec3(.34, .35, .32), vec3(.52, .53, .50), rib); c = mix(c, vec3(.16, .15, .14), clamp(pipe, 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, c * (.52 - .36 * smoothstep(0., .7, q.y - p.y)), show); } }`);
