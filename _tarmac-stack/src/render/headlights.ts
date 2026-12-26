import * as THREE from 'three';
import type { Aircraft, Tug, TugSpec } from '../engine/index.ts';
import { AIR } from './air.ts';
import { headlamps } from './tug-mesh.ts';

/**
 * The tug's headlights, worked out in the shaders that are there already: no light of three.js, no shadow picture, no extra pass.
 * Two warm-white low beams ahead, a dim work light and red tail lamps behind. `lamplit` hooks them into a material, `STREAK_OF_TUG` into
 * the wet ground, `Headlights.update` moves them once a frame. By day every shader skips them at one uniform.
 */
export type HeadMode = 'auto' | 'on' | 'off';
/** How far the lamps are up, 0 to 1. `lamps` is AIR.lamps: how far the ramp's own lamps are lit. */
export const wanted = (mode: HeadMode, lamps: number) => mode === 'on' ? 1 : mode === 'off' ? 0 : Math.min(1, Math.max(0, lamps / 0.8));
/** Where the lamps sit on a tug, in its own frame: x ahead, y up, z either side. The tug's bodywork decides. */
export interface Lamps { x: number; y: number; z: number; backY: number; backZ: number; /** Tail lamps, if they are not as far behind the middle as the front ones are ahead of it. */ backX?: number }
export function lampsOf(s: TugSpec) { const l = headlamps(s); return { x: l.x, y: l.y, z: l.z, w: l.size, h: l.size, /** Tail lamps. */ backY: l.backY, backZ: l.backZ }; }

/** Strength of the beams in the units of the picture, 1 being white paper in full sun, at one metre straight ahead. */ const FRONT = new THREE.Color(1, 0.86, 0.66).multiplyScalar(38), WORK = new THREE.Color(1, 0.72, 0.45).multiplyScalar(0.5), TAIL = new THREE.Color(1, 0.03, 0.02).multiplyScalar(0.16);
const v4 = () => ({ value: new THREE.Vector4() }), v3 = () => ({ value: new THREE.Vector3() });
/** Shared by every hooked shader. */
export const HEAD = {
  /** Middle of the front lamps in the world, and half the distance between them. */ headAt: v4(), /** Way ahead on the ground (x, z), distance back to the tail lamps, half the distance between those. */ headTo: v4(),
  /** Light of the beams; 0 is off. */ headFore: v3(), headWork: v3(), headTail: v3(),
  /** Wheels that stand in the beams, from the lamps: ahead, to the side, radius, height. The last number is 0 when there is none. */ headGear: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  /** Shadow of the towbar on the ground from the left and right lamp: from and to. */ headBar: { value: [new THREE.Vector4(), new THREE.Vector4()] },
};
/** The beam. `q` is ahead, up and to the side of the middle of the lamps. Give each lamp's share of light on a surface that looks along `n`, for the two lamps at once. */
const BEAM = /* glsl */`uniform vec4 headAt, headTo; uniform vec3 headFore, headWork, headTail;
vec3 headFrame(vec3 v) { return vec3(dot(v.xz, headTo.xy), v.y, dot(v.xz, vec2(-headTo.y, headTo.x))); }
/** Shape of a low beam: wide and flat, brightest a little under level, a soft edge above it and some stray light over that. \`a\` sideways and \`e\` upwards, as slopes. */
vec2 headShape(vec2 a, float e) { vec2 w = 1. / (1. + a * a * 3.6); e += .075; float under = min(e, 0.), over = max(e, 0.); return w * w * (1. / (1. + under * under * 190.)) * (.11 / (1. + over * over * 2.5) + .89 * exp(-over * over * 260.)); }
`;
/** Light of the headlights on a surface at `p` that looks along `n`. */
const LIT = /* glsl */`${BEAM}
/** Where the light comes from, kept for the highlight. */ vec3 headQ; vec2 headE;
/** Light falls on the ground at a very flat angle and fades fast with distance. The eye opens up for that; a picture with one exposure needs this instead. */ float headEye() { return headQ.x > 0. ? 8. + 2.3 * headQ.x : 1.; }
/** Can the light reach \`p\` at all? Most of the picture, and the whole tug, stops here. */
bool headNear(vec3 p) { vec3 q = headFrame(p - headAt.xyz); headQ = q; headE = vec2(0.); return q.x < 60. && q.x > -headTo.z - 7. && (q.x > .02 || q.x < -headTo.z - .01) && abs(q.z) < .9 + 2.3 * abs(q.x); }
/** Ask \`headNear\` first. */ vec3 headlight(vec3 n) { vec3 q = headQ, m = headFrame(normalize(n));
  if (q.x > .02) { vec2 z = q.z + vec2(headAt.w, -headAt.w), i = 1. / (q.x * q.x + q.y * q.y + z * z);
    headE = headShape(z / q.x, q.y / q.x) * i; return headFore * dot(headE, max(-(m.x * q.x + m.y * q.y + m.z * z) * sqrt(i), 0.)); }
  float x = -q.x - headTo.z; vec2 z = q.z + vec2(headTo.w, -headTo.w), i = 1. / (x * x + q.y * q.y + z * z + .05), c = max(m.x * x - m.y * q.y - m.z * z, 0.) * sqrt(i) * i, w = z / x; w = smoothstep(0., .9, x) * (1. - x / 7.) / (1. + w * w); return headWork * dot(c, w) + headTail * (c.x + c.y) * smoothstep(0., .5, x) * (1. - x / 7.); }
`;

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
/** Hook the headlights into a standard material whose shader knows its place in the world as `at`. Safe to call twice on one shader. */
export function lamplit(p: Shader, at: string) {
  if (p.fragmentShader.includes('headlight(')) return; Object.assign(p.uniforms, HEAD);
  p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\n${LIT}`).replace('#include <opaque_fragment>', `if (headTo.z > 0. && headNear(${at})) { vec3 hN = inverseTransformDirection(normal, viewMatrix), hL = headlight(hN); if (hN.y > .97 && ${at}.y < .2) hL *= headEye(); hL /= 1. + 1.15 * hL.r; hL *= diffuseColor.rgb * (1. - .8 * metalnessFactor); /* Snow and white paint close ahead stay short of plain white. */ outgoingLight += hL / (1. + .8 * hL.r);
    // The lamps mirrored in paint, glass and metal.
    if (headE.x + headE.y > 0. && roughnessFactor < .6) { vec3 v = headFrame(normalize(cameraPosition - ${at})), m = headFrame(hN), l = normalize(-headQ), h = normalize(l + v); float a = max(roughnessFactor * roughnessFactor, .02), k = max(dot(m, h), 0.); k = a / (k * k * (a * a - 1.) + 1.); vec3 hS = headFore * (headE.x + headE.y) * min(k * k * .3, 9.) * mix(vec3(.045), diffuseColor.rgb, metalnessFactor) * step(0., dot(m, l)); /* A glint, not a second lamp: held low enough that the glow round bright spots stays small. */ outgoingLight += hS / (1. + 1.6 * hS.r); } }
  #include <opaque_fragment>`);
}
/** For the ground, which has its own shader: put `GROUND` with the functions, and `ON_GROUND` before the reflections are added. */
export const GROUND = /* glsl */`${LIT}uniform vec4 headGear[3], headBar[2];
float headSpan(vec2 p, vec4 s) { vec2 b = s.zw - s.xy, d = p - s.xy; d -= b * clamp(dot(d, b) / max(dot(b, b), 1e-4), 0., 1.); return dot(d, d); }
/** Share of the light that gets past the wheels and the towbar, for each lamp. */
vec2 headShade(vec2 p) { vec2 z = p.y + vec2(headAt.w, -headAt.w), s = vec2(1.);
  for (int k = 0; k < 3; k++) { vec4 g = headGear[k]; float past = p.x / g.x; /* Off to the side of both shadows, as most of the ground is. */ if (g.w == 0. || p.x < g.x - g.z || p.x > 30. || abs(p.y - g.y * past) > .3 + headAt.w * abs(past - 1.) + g.z * past * 1.3) continue; float r = g.z * mix(1., .35, smoothstep(g.w, g.w * 1.25, past)), soft = .015 + .05 * max(past - 1., 0.); s *= 1. - (1. - smoothstep(vec2(r - soft), vec2(r + soft), abs(p.x * (g.y + vec2(headAt.w, -headAt.w)) - z * g.x) * inversesqrt(p.x * p.x + z * z))) * smoothstep(-g.z, g.z * .5, p.x - g.x) * (1. - p.x / 30.) * .94; }
  if (headBar[0].z > 0. && p.x < headBar[0].z + .3) s *= smoothstep(vec2(.0006), vec2(.008), vec2(headSpan(p, headBar[0]), headSpan(p, headBar[1]))) * .8 + .2; return s; }
`;
export const ON_GROUND = /* glsl */`if (headTo.z > 0. && headNear(gW)) { vec3 hL = headlight(vec3(-gWet.z * .5, 1., -gWet.w * .5)); if (headE.x + headE.y > 0.) { vec2 s = headShade(headQ.xz); hL *= dot(headE, s) / (headE.x + headE.y) * headEye(); } hL /= 1. + .42 * hL.r; outgoingLight += hL * diffuseColor.rgb; }`;
/** For rain and snow, worked out once a drop: what the beam lights at `p`, brighter when it shines towards the eye. */
export const IN_AIR = /* glsl */`${BEAM}
vec3 headAir(vec3 p) { if (headTo.z <= 0.) return vec3(0.); vec3 q = headFrame(p - headAt.xyz); if (q.x < .3) return vec3(0.); vec2 z = q.z + vec2(headAt.w, -headAt.w), i = 1. / (q.x * q.x + q.y * q.y + z * z + 4.); float f = max(dot(normalize(p - headAt.xyz), normalize(cameraPosition - p)), 0.); return headFore * dot(headShape(z / q.x, q.y / q.x), i) * (.35 + 2.5 * f * f * f); }
`;

/** Glass of the lamps. The same for every tug, so nothing is built when a job changes. By day they look as they always did. */
const DAY = { front: new THREE.Color('#fff3d2'), back: new THREE.Color('#b3141a') };
export const LENS = { front: new THREE.MeshBasicMaterial({ color: DAY.front }), back: new THREE.MeshBasicMaterial({ color: DAY.back }) }; for (const m of Object.values(LENS)) m.userData.finish = 'glass';
const KEEP = 'tarmac-headlights', V = () => new THREE.Vector3();

export class Headlights {
  private pick: HeadMode = 'auto'; /** How far they are lit now. */ level = 0; private then = 0;
  /** Glow round each lamp that looks towards the eye. One draw, left out by day. */ readonly glow: THREE.Mesh; private g = { murk: { value: 0 }, sight: { value: 1e5 }, tall: { value: 800 }, headBackY: { value: 0 } };
  private a = V(); private b = V(); private fwd = new THREE.Vector2();
  constructor() {
    try { const v = localStorage.getItem(KEEP); if (v === 'on' || v === 'off') this.pick = v; } catch { /* private mode */ }
    const p: number[] = [], ix: number[] = []; for (let k = 0; k < 4; k++) { for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p.push(x, y, k); ix.push(...[0, 1, 2, 0, 2, 3].map(i => i + k * 4)); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    this.glow = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...HEAD, ...this.g }, vertexShader: /* glsl */`uniform vec4 headAt, headTo; uniform vec3 headFore, headTail; uniform float murk, sight, tall, headBackY; varying vec2 q; varying vec3 c;
      void main() { bool back = position.z > 1.5; float side = mod(position.z, 2.) < .5 ? -1. : 1.; vec2 f = headTo.xy, r = vec2(-f.y, f.x) * side * (back ? headTo.w : headAt.w) - (back ? f * headTo.z : vec2(0.)); vec3 at = headAt.xyz + vec3(r.x, back ? headBackY : 0., r.y), to = cameraPosition - at; float d = length(to), face = dot(to.xz, f) / d * (back ? -1. : 1.), air = d * 1.1 / sight;
        face = back ? smoothstep(0., .5, face) : smoothstep(.0, .35, face) * (.35 + .65 * face * face * face * face); vec4 v = viewMatrix * vec4(at + to / d * min(.2, d * .2), 1.); float R = (back ? .16 : .42) * (1. + 1.8 * murk) * (.55 + .45 * face), least = 5. * d / tall; v.xy += position.xy * max(R, least); q = position.xy;
        c = (back ? headTail * 3.2 : headFore * .022) * face * exp(-air * air) * (.7 + .3 * murk); gl_Position = face > .003 && headTo.z > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.); }`,
      fragmentShader: 'varying vec2 q; varying vec3 c; void main() { float r = length(q); if (r > 1.) discard; float f = 1. - r; gl_FragColor = vec4(c * (f * f * f * .55 + 1.6 * exp(-r * r * 60.)), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
    this.glow.frustumCulled = false; this.glow.renderOrder = 7; this.glow.visible = false; this.glow.name = 'headlight glow';
  }
  get mode() { return this.pick; }
  set mode(m: HeadMode) { this.pick = m; try { localStorage.setItem(KEEP, m); } catch { /* private mode */ } }
  /** The switch on the dash: whatever they are now, the other way. Back on automatic where that gives the same. */
  toggle() { const on = this.level < 0.5; this.mode = wanted('auto', AIR.lamps) >= 0.5 === on ? 'auto' : on ? 'on' : 'off'; return on; }
  /** Follow the tug. Call once a frame before drawing, with everything in its place. `now` is in seconds. */
  update(tug: { spec: Tug['spec'] } | { lamps: Lamps }, root: THREE.Object3D, bar: { head: { x: number; y: number; z: number }; aircraft: Aircraft } | null, now: number) {
    const dt = Math.min(0.1, Math.max(0, now - this.then)), want = wanted(this.pick, AIR.lamps), H = HEAD; this.level = Math.abs(now - this.then) > 1 ? want : this.level + Math.max(-dt * 5, Math.min(dt * 5, want - this.level)); this.then = now; const k = this.level, dark = AIR.lamps;
    LENS.front.color.copy(DAY.front).multiplyScalar(1 + dark * (2.6 * k - 0.82 * (1 - k))); LENS.back.color.copy(DAY.back).multiplyScalar(1 + dark * (1.2 * k - 0.6 * (1 - k)));
    this.glow.visible = k > 0.01; if (k <= 0.01) { H.headTo.value.z = 0; return; }
    const L: Lamps = 'lamps' in tug ? tug.lamps : lampsOf(tug.spec), m = root.matrixWorld, a = this.a.set(L.x, L.y, 0).applyMatrix4(m), f = this.b.set(1, 0, 0).transformDirection(m), n = Math.hypot(f.x, f.z) || 1; this.fwd.set(f.x / n, f.z / n);
    H.headAt.value.set(a.x, a.y, a.z, L.z); H.headTo.value.set(this.fwd.x, this.fwd.y, L.x - (L.backX ?? -L.x), L.backZ);
    const put = (v: THREE.Vector3, c: THREE.Color) => v.set(c.r, c.g, c.b).multiplyScalar(k); put(H.headFore.value, FRONT); put(H.headWork.value, WORK); put(H.headTail.value, TAIL);
    this.g.headBackY.value = L.backY - L.y; this.g.sight.value = AIR.sight; this.g.murk.value = Math.min(1, AIR.rain * 0.5 + AIR.snow * 0.7 + (1 - THREE.MathUtils.smoothstep(AIR.sight, 200, 3000)));
    this.stand(bar, 'spec' in tug ? tug.spec.hitchHeight : 0, L);
  }
  /** Wheels and towbar in the beams, seen from the lamps. */
  private stand(bar: { head: { x: number; y: number; z: number }; aircraft: Aircraft } | null, hitch: number, L: Lamps) {
    const g = HEAD.headGear.value, b = HEAD.headBar.value, o = HEAD.headAt.value, f = this.fwd, own = (x: number, z: number): [number, number] => [(x - o.x) * f.x + (z - o.z) * f.y, (z - o.z) * f.x - (x - o.x) * f.y]; for (const v of g) v.w = 0; b[0].z = 0; if (!bar) return;
    const s = bar.aircraft.spec, wheels = [[bar.aircraft.triangle ? -1e3 : s.wheelbase, 0, s.gear.noseR * 0.42, s.gear.noseR * 2], ...[-1, 1].map(e => [0, e * s.track / 2, s.gear.mainR * (s.gear.dual ? 0.9 : 0.42), s.gear.mainR * 2])];
    wheels.forEach(([x, z, r, h], i) => { const w = bar.aircraft.body.world({ x, y: 0, z }), [q, side] = own(w.x, w.z); /* How far on, as a share of the way to the wheel, its top still throws shade. */ if (q > 0.3 && q < 30) g[i].set(q, side, Math.max(0.05, r), h < o.y * 0.8 ? 1 / (1 - h / o.y) : 9); });
    const [hx, hz] = own(bar.head.x, bar.head.z); if (hx < 0.3 || bar.aircraft.triangle) return; const t0 = o.y / (o.y - hitch), t1 = o.y / Math.max(0.1, o.y - bar.head.y); for (const [i, e] of [-L.z, L.z].entries()) b[i].set(0.12 * t0, e - e * t0, hx * t1, e + (hz - e) * t1);
  }
  /** The lamps mirrored in wet ground, in the last two places of the list phones draw: direction from the eye to the mirrored lamp, and how narrow the streak is. */
  streaks(eye: THREE.Vector3, dir: THREE.Vector4[], col: THREE.Color[]) {
    if (this.level <= 0.01) return; const H = HEAD, o = H.headAt.value, t = H.headTo.value, away = (eye.x - o.x) * t.x + (eye.z - o.z) * t.y, front = away > -t.z / 2, half = front ? o.w : t.w, d = front ? 0 : -t.z;
    for (const [i, e] of [-half, half].entries()) { const x = o.x + t.x * d - t.y * e - eye.x, y = -(o.y + (front ? 0 : this.g.headBackY.value)) - eye.y, z = o.z + t.y * d + t.x * e - eye.z, far = Math.hypot(x, y, z), face = Math.max(0, (front ? -1 : 1) * (x * t.x + z * t.y) / far); dir[2 + i].set(x / far, y / far, z / far, 1 / (0.0035 + 0.12 / far)); col[2 + i].copy(front ? FRONT : TAIL).multiplyScalar((front ? 0.035 : 4) * this.level * Math.min(1, face * 1.5)); }
  }
}
