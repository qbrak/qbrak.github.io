import * as THREE from 'three';
import { BYTES, SHAPE } from './figure-data.ts';

/** The baked wing walker: one vertex buffer holding every garment, thinned to phone size. Rest pose: standing, arms 50 degrees out, facing +X. */
interface Shape { n: number; i: number; ranges: Record<string, [number, number]>; bones: [string, number, [number, number, number]][]; wand: Record<'at' | 'ax' | 'f' | 't' | 's' | 'ad' | 'e', number[]> }
export const shape = JSON.parse(SHAPE) as Shape;
/** Colours and clothes of one walker. */
interface Look { parts: string[]; coat: string; trim: string; edge: string; trousers: string; hat: string; cup: string; glove: string; gaiter: string; skin: string; eye: string; beard: number; /** Widest and tallest first. */ build: [number, number] }
const BODY = ['coat', 'collar', 'trousers', 'bootR', 'bootL', 'gloveR', 'gloveL', 'handleR', 'handleL', 'head', 'eyes'], HAT = ['beanie', 'cups', 'hoodDown'];
export const LOOKS: Look[] = [
  { parts: [...BODY, ...HAT], coat: '#b9dc12', trim: '#15181d', edge: '#ff5a12', trousers: '#1b2230', hat: '#1d2126', cup: '#c4261a', glove: '#23262b', gaiter: '#1b1e24', skin: '#ffffff', eye: '#4a3320', beard: 0.5, build: [1.0, 1.0] },
  { parts: [...BODY, 'hoodUp', 'gaiter'], coat: '#c2de16', trim: '#1a2030', edge: '#c2de16', trousers: '#23262a', hat: '#c2de16', cup: '#22262b', glove: '#8a5a22', gaiter: '#20242c', skin: '#ad988c', eye: '#2a1a10', beard: 0, build: [1.04, 1.022] },
  { parts: [...BODY, ...HAT, 'gaiter'], coat: '#aed410', trim: '#14171b', edge: '#ff5a12', trousers: '#2a2c30', hat: '#d4541a', cup: '#1f2a4a', glove: '#1d1f23', gaiter: '#3a2024', skin: '#f6e8de', eye: '#39506a', beard: 0, build: [0.965, 0.972] },
];

let base: THREE.BufferGeometry | null = null; const geos: THREE.BufferGeometry[] = [];
/** The three looks share every vertex; each has its own list of triangles. Built once and kept, because the next night job wants them again. */
export function geometry(k: number) {
  if (geos[k]) return geos[k];
  if (!base) {
    const s = atob(BYTES), raw = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) raw[i] = s.charCodeAt(i); const b = raw.buffer, n = shape.n; let at = 0; base = new THREE.BufferGeometry();
    const take = <T>(size: number, make: (o: number) => T) => { const r = make(at); at += size; return r; }, q = take(n * 8, o => new Int16Array(b, o, n * 4)), pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) pos[i * 3 + c] = q[i * 4 + c] * 2 / 32767;
    base.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', take(n * 4, o => new THREE.BufferAttribute(new Int8Array(b, o, n * 4), 4, true)));
    base.setAttribute('ink', take(n * 4, o => new THREE.BufferAttribute(new Uint8Array(b, o, n * 4), 4, true))).setAttribute('aux', take(n * 4, o => new THREE.BufferAttribute(new Uint8Array(b, o, n * 4), 4)));
    base.setAttribute('skinIndex', take(n * 4, o => new THREE.BufferAttribute(new Uint8Array(b, o, n * 4), 4))).setAttribute('skinWeight', take(n * 4, o => new THREE.BufferAttribute(new Uint8Array(b, o, n * 4), 4, true)));
    base.setIndex(new THREE.BufferAttribute(new Uint16Array(b, at, shape.i), 1));
  }
  const g = (geos[k] = new THREE.BufferGeometry()), all = base.index!.array; for (const [n, a] of Object.entries(base.attributes)) g.setAttribute(n, a);
  const R = LOOKS[k].parts.map(p => shape.ranges[p]), out = new Uint16Array(R.reduce((m, r) => m + r[1], 0)); let o = 0; for (const [s, n] of R) { out.set(all.subarray(s, s + n), o); o += n; } g.setIndex(new THREE.BufferAttribute(out, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.4); return g;
}

export interface Cloth { mat: THREE.MeshStandardMaterial; /** Both wands, ends in view space. */ ends: THREE.Vector3[]; glow: THREE.Color; /** Hem push, metres. */ gust: THREE.Vector3 }
const spare = new Map<number, Cloth[]>(), vec = (a: number[]) => `vec3(${a.map(x => x.toFixed(4)).join(',')})`;
/** Tape, trim, zip and eyes are drawn from the place on the garment, so they stay sharp at any distance without a texture. */
const PAINT = `
vec3 q = vec3(vRest.xy, abs(vRest.z)); retro = 0.; rough = .86; int id = int(vPart + .5); vec3 ink = vInk.rgb * vInk.rgb, c = vBase; float px = fwidth(vRest.y) + fwidth(q.z) + fwidth(vRest.x);
#define TAPE(x, half) (1. - smoothstep((half) - px * .5, (half) + px * .5, abs(x)))
if (id == 0) {
  float along = dot(q - ${vec(shape.wand.s)}, ${vec(shape.wand.ad)}), arm = step(.5, vArm);
  float band = min(abs(q.y - .985), abs(q.y - 1.17)), brace = q.y > 1.17 ? abs(q.z - .098) : 9., cuff = min(abs(along - .17), abs(along - .37)), t = mix(min(band, brace), cuff, arm);
  float low = mix(1. - smoothstep(.835 - px, .835 + px, q.y), smoothstep(.455 - px, .455 + px, along), arm), front = step(0., vRest.x) * (1. - arm);
  c = mix(c, palette[1], low); c = mix(c, palette[11], TAPE(t, .040) * (1. - low)); retro = TAPE(t, .0255); float zip = front * TAPE(q.z, .006), flap = front * TAPE(abs(q.z - .100) - .045, .003) * step(abs(q.y - .905), .035) + front * TAPE(q.y - .94, .003) * step(abs(q.z - .100), .045), seam = front * TAPE(q.z - .035, .002);
  retro *= 1. - zip; c *= 1. - .45 * max(flap, seam); c = mix(c, vec3(.02), zip); c = mix(c, vec3(.62, .64, .66), retro);
} else if (id == 1) { c = mix(c, vec3(.02), TAPE(q.z, .005) * step(.06, vRest.x) * step(q.y, 1.56)); }
else if (id == 2) { retro = max(TAPE(q.y - .345, .025), TAPE(q.y - .235, .025)); c = mix(c, vec3(.62, .64, .66), retro); rough = .8; }
else if (id == 3) { c *= mix(.45, 1., smoothstep(.028, .032, q.y)); rough = .6; }
else if (id == 6) { c *= .82 + .26 * sin(atan(q.z, vRest.x - .052) * 72.) * (1. - smoothstep(.002, .007, px)); rough = .95; }
else if (id == 7) { c = mix(vec3(.015), c, step(.1075, q.z) * step(q.y, 1.665)); rough = .42; }
else if (id == 9) { c *= ink; float jaw = smoothstep(1.592, 1.572, q.y + .22 * (.15 - q.x)) * smoothstep(.04, .075, q.x); c = mix(c, vec3(.045, .032, .024), jaw * beard * step(ink.g * 1.9, ink.r + .12)); rough = .55; }
else if (id == 10) { float r = length(vec2(q.y - 1.6329, q.z - .0293)); c = mix(vec3(.62, .57, .54), c, smoothstep(.0064, .0056, r)); c *= smoothstep(.0022, .0029, r); c *= mix(1., .4, smoothstep(1.635, 1.6405, q.y)); rough = .12; }
float mesh = 1. - .16 * (step(.5, fract((vRest.x + vRest.z) * 90. + vRest.y * 90.)) + step(.5, fract((vRest.x + vRest.z) * 90. - vRest.y * 90.))) * (1. - smoothstep(.003, .007, px)); weave = mesh; if (retro > 0.) c *= mix(1., mesh, retro); float ao = vInk.a; diffuseColor.rgb = c * mix(1., ao, .8);
`;
/** Cloth, skin and tape in one material. Each walker has its own because the wands light it; used ones are kept for the next job so nothing recompiles. */
export function cloth(k: number): Cloth {
  const old = spare.get(k)?.pop(); if (old) return old;
  const L = LOOKS[k], col = (c: string) => new THREE.Color(c), mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), ends = [0, 1, 2, 3].map(() => new THREE.Vector3()), glow = new THREE.Color(0), gust = new THREE.Vector3();
  const palette = [L.coat, L.trim, L.trousers, '#201c19', L.glove, L.gaiter, L.hat, L.cup, '#101214', L.skin, L.eye, L.edge].map(col); if (L.parts.includes('hoodUp')) palette[1] = col(L.coat);
  mat.customProgramCacheKey = () => 'wing-walker';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { palette: { value: palette }, trim: { value: col(L.trim) }, ends: { value: ends }, glow: { value: glow }, gust: { value: gust }, beard: { value: L.beard } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 ink, aux; uniform vec3 palette[12], gust; varying vec4 vInk; varying vec3 vRest, vBase; varying float vPart, vArm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInk = ink; vPart = aux.x; vArm = aux.z / 255.; vRest = position; vBase = palette[int(aux.x + .5)]; { float h = aux.y / 255.; transformed += gust * h * h * (.55 + .45 * sin(gust.y * 900. + position.x * 14. + position.z * 11.)); }');
    const pars = THREE.ShaderChunk.lights_physical_pars_fragment.replace(/void RE_Direct_Physical\([^{]*\{/, m => m + '\n tapeLight += directLight.color * smoothstep(.55, .98, dot(directLight.direction, geometryViewDir));');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 palette[12], ends[4], glow, trim; uniform float beard; varying vec4 vInk; varying vec3 vRest, vBase; varying float vPart, vArm; float retro, rough, weave;\n' +
      'float crease(vec3 p) { vec3 q = p * 11. + 1.7 * sin(p.yzx * 17. + vec3(0., 2., 4.)); float a = sin(q.x + 1.6 * sin(q.y * 1.3 + q.z)), b = sin(q.y * 2.3 + 1.4 * sin(q.z * 1.7 - q.x)); return (1. - abs(a)) * .8 + (1. - abs(b)) * .6 + .25 * sin(q.z * 3.1 + q.y * 2.); }\n vec3 tapeLight = vec3(0.);')
      .replace('#include <lights_physical_pars_fragment>', pars).replace('#include <color_fragment>', PAINT.replace('palette[1], low', 'trim, low')).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = rough;')
      // Light from each wand: the nearest point on the tube, wrapped a little because the tube is a soft source.
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (vPart < 2.5) { float fade = 1. - smoothstep(.004, .02, fwidth(vRest.x) + fwidth(vRest.y) + fwidth(vRest.z)), h = crease(vRest) * .006 * fade;
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1); normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
for (int i = 0; i < 4; i += 2) { vec3 a = ends[i], d = ends[i + 1] - a, p = -vViewPosition - a, to = d * clamp(dot(p, d) / max(dot(d, d), 1e-5), 0., 1.) - p;
  float r2 = dot(to, to); totalEmissiveRadiance += diffuseColor.rgb * glow * max(0., dot(normal, to / sqrt(r2 + 1e-6)) * .75 + .25) * .055 / (r2 + .012) * mix(1., vInk.a, .7); }`)
      // Tape throws light straight back at its source, so it blazes for whoever stands beside the lamp.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\ntotalEmissiveRadiance += retro * weave * (.55 + .45 * smoothstep(.2, .9, dot(normal, normalize(vViewPosition)))) * (tapeLight * .42 + .035 * smoothstep(.1, .8, dot(normal, normalize(vViewPosition))));');
  };
  return { mat, ends, glow, gust };
}
export function giveBack(k: number, c: Cloth) { const l = spare.get(k) ?? []; l.push(c); spare.set(k, l); }
