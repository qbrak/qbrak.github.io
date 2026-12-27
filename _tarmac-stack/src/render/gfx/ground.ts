import * as THREE from 'three';
import { FRAME, FRAME_GLSL } from './frame.ts';
import { onQuality } from './quality.ts';
import { PEBBLES } from './close.ts';
import { SKY_MAP, SKY_MAP_GLSL } from './sky-map.ts';
import { GROUND, HEAD, ON_GROUND } from '../headlights.ts';
import { RUNWAY_GLSL } from '../runways.ts';
import { cloudMap } from '../cloud.ts';
import { LAND, LOW, YEAR } from '../sky.ts';
import { SNOW, SNOW_GLSL } from '../../snow/look.ts';
/** Most lamps that can draw a streak on the wet ramp when there is no mirrored picture. */ export const STREAKS = 8; /** Buildings that phones mirror in wet ground, as plain boxes. */ export const BOXES = 5;
/** Smooth tiling noise added into `to`: an `m` by `m` lattice stretched over the picture. Row and column weights are worked out once, which makes it quick. */
function noise(to: Float32Array, n: number, m: number, gain: number, r: () => number) {
  const v = Float32Array.from({ length: m * m }, r), at = new Int32Array(n), w = new Float32Array(n), row = new Float32Array(m + 1); for (let i = 0; i < n; i++) { const f = i / n * m, k = Math.floor(f), u = f - k; at[i] = k; w[i] = u * u * (3 - 2 * u); }
  for (let y = 0, o = 0; y < n; y++) { const a = at[y] * m, b = (at[y] + 1) % m * m, q = w[y]; for (let i = 0; i <= m; i++) row[i] = (v[a + i % m] * (1 - q) + v[b + i % m] * q) * gain; for (let x = 0; x < n; x++, o++) { const k = at[x], p = w[x]; to[o] += row[k] + (row[k + 1] - row[k]) * p; } }
}
const random = (s: number) => () => (s = (s * 16807) % 2147483647) / 2147483647;
const tiled = (d: Uint8Array<ArrayBuffer>, n: number, sharp: number) => { const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = sharp; t.needsUpdate = true; return t; };
/** Soft blotches for the clouds, 0 to 255. */
export function cloudNoise(n = 1024, r = random(77)) { for (let i = 0; i < 468; i++) r(); /* Keeps the clouds in their old places. */ const soft = new Float32Array(n * n); noise(soft, n, 8, 127.5, r); noise(soft, n, 21, 76.5, r); noise(soft, n, 55, 51, r); return soft; }
/** Large marks, one tile some 40 m: red tyre scuffs, green cracks as a ramp that falls to nothing 5 pixels away (so the shader can cut a clean edge), blue soft blotches (the clouds use them too), alpha drips. */
export function detailTexture() {
  const n = 1024, d = new Uint8Array(n * n * 4), r = random(77), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true })!;
  const soft = cloudNoise(n, r);
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.lineCap = g.lineJoin = 'round'; g.globalCompositeOperation = 'lighten';
  /* Draws a path wherever it shows on the tile, wrapped round the edges. */ const wrap = (p: number[], draw: () => void) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); } for (let ox = -n; ox <= n; ox += n) for (let oy = -n; oy <= n; oy += n) { if (x1 + ox < -30 || x0 + ox > n + 30 || y1 + oy < -30 || y0 + oy > n + 30) continue; g.setTransform(1, 0, 0, 1, ox, oy); g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); draw(); } };
  // Cracks run for metres about one heading, jagged at every size, and fork now and then. They open and close along the way and thin out to nothing at both ends.
  const crack = (x: number, y: number, way: number, len: number, wide: number, root = false) => { const p = [x, y]; let a = way, lean = 0; for (let i = 0; i < len; i++) { if (i % 9 === 0) lean = (r() - 0.5) * 0.9; a = way + lean + (r() - 0.5) * 1.5; x += Math.cos(a) * 3.5; y += Math.sin(a) * 3.5; p.push(x, y); if (len > 40 && r() < 0.016) crack(x, y, way + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.8), 12 + r() * 34, wide * 0.8, true); }
    const run = 6, all = p.length / 2 - 1; for (let i = 0; i < all; i += run) { const t = (i + run / 2) / all, end = Math.min(1, (1 - t) * 4, root ? 1 : t * 4), open = wide * (0.8 + 0.2 * r()) * (0.45 + 0.55 * end), q = p.slice(i * 2, (Math.min(i + run, all) + 1) * 2); wrap(q, () => { for (let k = 1; k <= 6; k++) { g.lineWidth = (6.5 - k) * 2 * open; g.strokeStyle = `rgb(0,${Math.round(k / 6 * 255)},0)`; g.stroke(); } }); } };
  for (let k = 0; k < 15; k++) crack(r() * n, r() * n, Math.floor(r() * 4) * Math.PI / 2 + (r() - 0.5) * 0.7, 50 + r() * 150, 0.75 + r() * 0.4);
  // Tyres turning: two marks side by side, uneven along their length.
  for (let k = 0; k < 9; k++) { const x = r() * n, y = r() * n, R = 90 + r() * r() * 420, a0 = r() * 7, sweep = 0.5 + r() * 1.1, gap = 34 + r() * 14, w = 2.2 + r() * 2.6, v = 90 + r() * 130; for (const q of [R, R + gap]) for (let i = 0; i < 24; i++) { const p: number[] = [], e = Math.sin((i + 0.5) / 24 * Math.PI) * (0.55 + 0.45 * r()); for (let j = 0; j < 5; j++) { const a = a0 + sweep * (i + j / 4) / 24; p.push(x + Math.cos(a) * q, y + Math.sin(a) * q); } wrap(p, () => { for (const [f, l] of [[1.5, 0.4], [1, 0.8], [0.6, 1]]) { g.lineWidth = w * f; g.strokeStyle = `rgb(${Math.round(v * e * l)},0,0)`; g.stroke(); } }); } }
  // Drips gather under where engines stood: a faint wide stain, a few heavy spots, and small ones strewn round them.
  const spot = (x: number, y: number, R: number, v: number) => wrap([x, y], () => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, `rgb(0,0,${v})`); q.addColorStop(0.55, `rgb(0,0,${Math.round(v * 0.8)})`); q.addColorStop(1, 'rgb(0,0,0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); });
  for (let k = 0; k < 15; k++) { const x = r() * n, y = r() * n, big = r(), a = r() * 7; spot(x, y, 8 + big * 16, 60 + big * 40); for (let i = 0; i < 5 + big * 26; i++) { const l = (r() + r() - 1) * (14 + big * 26), t = (r() - 0.5) * 12; spot(x + Math.cos(a) * l - Math.sin(a) * t, y + Math.sin(a) * l + Math.cos(a) * t, 1.4 + r() * r() * 5, 110 + r() * 140); } }
  const p = g.getImageData(0, 0, n, n).data; for (let i = 0, k = 0; i < d.length; i += 4, k++) { d[i] = p[i]; d[i + 1] = p[i + 1]; d[i + 2] = soft[k]; d[i + 3] = p[i + 2]; }
  cloudMap(d, n); return tiled(d, n, 4);
}
/** Stones in their binder, one tile 1.7 m: red and green slope, blue how light each stone is, alpha height. Far off, the smaller copies of it average to flat by themselves. */
function stoneTexture() {
  const n = 1024, r = random(4242), h = new Float32Array(n * n), tone = new Float32Array(n * n).fill(0.40), d = new Uint8Array(n * n * 4), rough = new Float32Array(n * n); noise(rough, n, 256, 0.16, r); noise(rough, n, 512, 0.16, r);
  for (let k = 0; k < 42000; k++) { const x = r() * n, y = r() * n, big = r(), R = 1.5 + big * big * 3.6, top = 0.45 + r() * 0.55, t = 0.5 + (r() - 0.5) * (r() < 0.2 ? 0.9 : 0.4), e = 0.7 + r() * 0.6, tx = (r() - 0.5) * 0.12, ty = (r() - 0.5) * 0.12, i0 = Math.ceil(x - R * 1.3), i1 = x + R * 1.3, j0 = Math.ceil(y - R * 1.3), j1 = y + R * 1.3;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const u = (i - x) / e, v = (j - y) * e, q = (u * u + v * v) / (R * R); if (q > 1) continue; const z = top * (1 - q * q) + tx * u + ty * v, o = ((j + n) % n) * n + (i + n) % n; if (z > h[o]) { h[o] = z; tone[o] = t; } } }
  for (let i = 0; i < h.length; i++) h[i] = h[i] * 0.72 + rough[i];
  // Take out what is lighter or higher over a hand's breadth and more, or its repeats would show as rows from the chase camera.
  for (let i = 0; i < h.length; i++) tone[i] = tone[i] * 0.8 + h[i] * 0.22; for (const a of [tone, h]) { const m = 32, k = n / m, low = new Float32Array(m * m); let all = 0; for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o++) low[Math.floor(y / k) * m + Math.floor(x / k)] += a[o]; for (let i = 0; i < low.length; i++) { low[i] /= k * k; all += low[i] / low.length; }
    for (let y = 0, o = 0; y < n; y++) { const f = (y + 0.5) / k - 0.5 + m, j = Math.floor(f), q = f - j, A = j % m * m, B = (j + 1) % m * m; for (let x = 0; x < n; x++, o++) { const g = (x + 0.5) / k - 0.5 + m, i = Math.floor(g), p = g - i, u = i % m, v = (i + 1) % m; a[o] += all - ((low[A + u] * (1 - p) + low[A + v] * p) * (1 - q) + (low[B + u] * (1 - p) + low[B + v] * p) * q); } } }
  const byte = (v: number) => v < 0 ? 0 : v > 255 ? 255 : v; for (let y = 0, o = 0; y < n; y++) { const up = ((y + n - 1) % n) * n, dn = ((y + 1) % n) * n, me = y * n; for (let x = 0; x < n; x++, o++) { const i = o * 4; d[i] = byte(127.5 + (h[me + (x + 1) % n] - h[me + (x + n - 1) % n]) * 110); d[i + 1] = byte(127.5 + (h[dn + x] - h[up + x]) * 110); d[i + 2] = byte(255 * tone[o]); d[i + 3] = byte(255 * h[o]); } }
  return tiled(d, n, 2);
}

/** What years of sun, frost and tyres do, one tile 9.1 m: red worn patches with ragged edges, green a net of hair cracks as a ramp towards each crack, blue specks and pits the size of a hand. Far off it averages to flat. */
function wearTexture() {
  const n = 512, r = random(1901), d = new Uint8Array(n * n * 4), a = new Float32Array(n * n), b = new Float32Array(n * n), u = new Float32Array(n * n), v = new Float32Array(n * n);
  for (const [m, g] of [[7, 0.30], [17, 0.26], [41, 0.20], [97, 0.14], [211, 0.10]]) noise(a, n, m, g, r); for (const [m, g] of [[60, 0.35], [131, 0.35], [256, 0.30]]) noise(b, n, m, g, r); for (const q of [u, v]) { noise(q, n, 24, 14, r); noise(q, n, 90, 7, r); }
  const m = 13, side = n / m, at = Float32Array.from({ length: m * m * 2 }, r), clip = (x: number) => x < 0 ? 0 : x > 1 ? 255 : x * 255;
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o++) {
    const p = (x + u[o]) / side, q = (y + v[o]) / side, I = Math.floor(p), J = Math.floor(q); let one = 9, two = 9; for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) { const k = (((j + m) % m) * m + (i + m) % m) * 2, e = i + at[k] - p, f = j + at[k + 1] - q, l = e * e + f * f; if (l < one) { two = one; one = l; } else if (l < two) two = l; }
    const i = o * 4; d[i] = clip(0.5 + (a[o] - 0.5) * 2.6); d[i + 1] = clip(1 - (Math.sqrt(two) - Math.sqrt(one)) * side / 7); d[i + 2] = clip(0.5 + (b[o] - 0.5) * 2); d[i + 3] = 255; }
  return tiled(d, n, 2);
}

export interface GroundInputs { /** Those buildings: x0, z0, x1, z1, and how high they are. */ boxes: THREE.IUniform; boxTop: THREE.IUniform; sat: THREE.Texture; pic: THREE.Texture; detail: THREE.Texture; area: { x: number; z: number; size: number; px: number }; /** How far the lamps are lit. */ dusk: THREE.IUniform; /** Mirrored lamps as the camera sees them: direction, and how narrow the streak is. */ lampDir: THREE.IUniform; lampCol: THREE.IUniform; /** Strength of the light from the sky, as scene.environmentIntensity. */ env: THREE.IUniform; /** Shadows of the buildings over the same square as `pic`, and how clear they are. */ shade: THREE.Texture; shadeK: THREE.IUniform }
/** Small helpers of the ground shader. */
const PAVE = /* glsl */`
${RUNWAY_GLSL}vec3 hash3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
/** Share of the pixel covered by a line of half width \`w\` that is \`d\` away, when the pixel is \`f\` across. All in metres. */ float ln(float d, float w, float f) { return clamp(.5 + (w - d) / f, 0., 1.) * min(1., 2. * w / f); }
/** The mirrored picture smeared as rough wet ground smears it: hardly to the sides, long towards the eye, but never past the horizon. All in screen heights: \`to\` the way to the true mirrored direction, \`len\` the smear, \`room\` the way left to the horizon. */
vec3 smear(vec2 bend, float to, float len, float room) { vec2 u = gl_FragCoord.xy * px; u.x = 1. - u.x; u += bend; u.y += to; float z = min(len, room), a = -.22 * z - .02 * len; float l = max(1.5, log2((z - a) * float(textureSize(tMirror, 0).y) * (TAPS < 5 ? .36 : .22))); vec3 c = vec3(0.); float w = 0.;
  for (int i = 0; i < TAPS; i++) { float t = float(i) / float(TAPS - 1), k = exp(-t * 2.); c += textureLod(tMirror, vec2(u.x, u.y + mix(a, z, t)), l).rgb * k; w += k; } return c / w; }
`;
/** Side of the squares that each take their own piece of the crack picture. Their edges fall on a joint or a paving seam, where cracks do stop in life. Three slabs, or four paver widths. */ const CELL = 18.3;
/**
 * Open land, tarmac and concrete, dry or wet. The painted picture says where pavement is and how light it is; everything finer is added here.
 * Joints, slabs, seams and patches are worked out rather than looked up, so they are sharp from the seat and never shimmer. Dry it takes 6 lookups, on phones 5.
 */
export class Ground {
  private lean = false; private level = 1; private full = new THREE.MeshStandardMaterial({ roughness: 0.96 }); private plain = new THREE.MeshLambertMaterial();
  constructor(private mesh: THREE.Mesh, q: GroundInputs) {
    const stone = stoneTexture(), worn = wearTexture(); for (const m of [this.full, this.plain]) { m.userData.bare = true; this.hook(m, q, stone, worn); }
    onQuality((l, s) => { this.lean = s.lean; if (!s.lean && l !== this.level) { this.level = l; this.full.needsUpdate = true; } this.mesh.material = this.material; });
  }
  /** Phones and the lowest level use the lean one: matte light worked out once for the whole ground, the sky from a small picture. */
  get material(): THREE.Material { return this.lean ? this.plain : this.full; }
  private hook(mat: THREE.Material, q: GroundInputs, stone: THREE.Texture, worn: THREE.Texture) {
  const lean = mat === this.plain, O = `vec2(${q.area.x.toFixed(1)},${q.area.z.toFixed(1)})`; mat.customProgramCacheKey = () => `ground ${lean ? 'lean' : this.level}`;
  mat.onBeforeCompile = p => {
    Object.assign(p.uniforms, FRAME, SKY_MAP, YEAR, HEAD, SNOW, { tSat: { value: q.sat }, tPic: { value: q.pic }, tDet: { value: q.detail }, tStone: { value: stone }, tWear: { value: worn }, tShade: { value: q.shade }, shadeK: q.shadeK, dusk: q.dusk, boxes: q.boxes, boxTop: q.boxTop, lampDir: q.lampDir, lampCol: q.lampCol });
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 turf; varying vec2 gUv, gTurf; varying vec3 gP, gW;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngUv = uv; gTurf = turf; gP = position; gW = (modelMatrix * vec4(position, 1.)).xyz;');
    p.fragmentShader = `#define TAPS ${this.level > 1 ? 5 : 3}\n${!lean && this.level > 2 ? '#define BEST\n' : ''}#define SHORE ${lean ? '.08\n#define PLAIN\n#define SOAK .25\n#define DEEP 1.\n#define NEAR 1.\n#define GLOSS .34' : '.02\n// In steady rain water covers all of the ramp, not only the hollows.\n#define SOAK mix(.25, .62, smoothstep(.65, .95, wet))\n#define GLOSS mix(.34, .78, smoothstep(.65, .95, wet))\n#define DEEP mix(1., .66, smoothstep(.65, .95, wet))\n#define NEAR mix(1., .26, smoothstep(.65, .95, wet))'}\n` + p.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 gUv, gTurf; varying vec3 gP, gW; uniform sampler2D tSat, tPic, tDet, tStone, tWear, tShade; uniform float dusk, shadeK, boxTop[${BOXES}]; uniform vec4 boxes[${BOXES}]; uniform vec4 lampDir[${STREAKS}]; uniform vec3 lampCol[${STREAKS}]; ${FRAME_GLSL}${SKY_MAP_GLSL}${LOW}${LAND}${PAVE}${GROUND}${SNOW_GLSL}${this.level > 2 && !lean ? PEBBLES : ''}
      /** x: how much of the surface is water film, y: standing water, zw: slope of the surface. */ vec4 gWet = vec4(0.); float gRough = .95;
      /** By day the shade on bare ground is gray with a hint of blue: walls, clouds and the lit ramp round about throw light into it too. Snow keeps its blue shade, and so do sunset and dusk. */
      vec3 shaded(vec3 c) { return mix(c, vec3(dot(c, vec3(.3, .6, .1))) * vec3(1.02, 1., .99), snowK.x > .5 || lieV.y > .002 ? 0. : .6 * smoothstep(.10, .30, sunD.y)); }`)
    .replace('#include <color_fragment>', `{
        vec2 P = gP.xz, q = (P - ${O}) / ${q.area.size.toFixed(1)}; vec2 e = min(q, 1. - q); float inside = smoothstep(0., .04, min(e.x, e.y)); vec4 pic = texture2D(tPic, q); vec2 rwy = runway(P); float strip = rwy.x; pic.rgb = mix(pic.rgb, vec3(.170,.165,.155) * (1. - .72 * rwy.y), strip); float pave = max(pic.a * inside, strip), r = length(P);
        vec2 fw = abs(dFdx(P)) + abs(dFdy(P)) + 1e-4; float fm = max(fw.x, fw.y);
        // Two slow waves stand for age and wear over tens of metres, so that no tile of the pictures looks like the next.
        float wear = .5 + .25 * (sin(P.x * .091 + 1.7 * sin(P.y * .061)) + sin(P.y * .083 + 2.1 * sin(P.x * .047 + 1.))), use = .5 + .5 * sin(P.x * .057 - P.y * .113 + 2.3 * sin(P.y * .039 + P.x * .028));
        vec2 uB = vec2(P.x * .879 + P.y * .477, P.y * .879 - P.x * .477) / 47.3 + .37;
        #ifdef PLAIN
        vec4 b = textureLod(tDet, uB, log2(fm * 21.6) - .9); // Soft marks do not need the slow, sharp kind of lookup.
        #else
        vec4 b = texture2D(tDet, uB);
        #endif
        vec4 f = texture2D(tStone, vec2(P.x * .951 + P.y * .309, P.y * .951 - P.x * .309) / 1.7), mo = texture2D(tWear, P / 9.1); /* Far off the patches calm down, or they would crawl while you drive. */ mo.rb = mix(mo.rb, vec2(.5), .75 * smoothstep(.05, .32, fm));
        #ifdef PLAIN
        vec4 m = vec4(.5, .5, mix(f.b, b.b, .5), .5);
        #else
        vec4 m = texture2D(tStone, vec2(P.x * .8 - P.y * .6, P.y * .8 + P.x * .6) / 13.7);
        #endif
        vec2 dx = dFdx(gUv), dy = dFdy(gUv); vec3 land = vec3(.17,.13,.09); if (pave < .996) { /* None of this is worked out where only pavement shows. */ if (r >= 60.) { land = textureGrad(tSat, gUv, dx, dy).rgb;
          // The airfield's prairie: cured straw in stands, worn dun between them, and greener where the ditches keep the rain. The satellite's own tones still show through.
          float wide = textureGrad(tDet, P.yx / 613. + .23, dFdx(P.yx) / 613., dFdy(P.yx) / 613.).b, stand = smoothstep(.34, .66, wide * .62 + b.b * .22 + m.b * .16), damp = smoothstep(.35, .95, gTurf.y + (b.b - .5) * .4); vec3 dry = mix(vec3(.205,.158,.088), vec3(.345,.262,.140), stand); land = mix(land, mix(dry, vec3(.105,.112,.044), damp * .85) * (.80 + .4 * smoothstep(.02, .22, land.g)), gTurf.x * .9); } if (gP.y < -9.) { float steep = 1. - smoothstep(.80, .93, inverseTransformDirection(normalize(vNormal), viewMatrix).y); land = mix(land, mix(vec3(.33,.22,.12), vec3(.56,.41,.25), .5 + .32 * sin(gP.y * .62 + b.b * 13.)) * (.45 + 1.1 * m.b), steep * .8); } land = landColour(land, 0., b.b * .6 + m.b * .4); land *= .45 + .46 * mix(f.b, .5, gTurf.x * .65) + .52 * m.b + .60 * (b.b - .5); } vec3 c = max(pic.a, strip) > .004 ? pic.rgb : vec3(.3);
        // Light grey is old concrete, dark is asphalt. A painted building shadow is dark and blue, and must not turn one into the other.
        float shade = smoothstep(1.2, 1.45, c.b / max(c.r, .002)), old = smoothstep(mix(.20, .041, shade), mix(.26, .049, shade), c.g), grain = f.b + m.b * .35 - .675;
        vec2 cell = floor(P / ${CELL}), in_ = P - cell * ${CELL}; vec3 h = hash3(cell + 71.), k = hash3(cell + 19.); float mark = 0., tone = 1., seal = 0., slab = 9., bare = 0.; 
        // Seams run straight from end to end, but up close they wander by a few centimetres over a few metres, and the edges have crumbled: here narrow, there wide.
        vec2 wob = P + (mo.rb - .5) * .012 + .034 * sin(P.yx * vec2(1.31, 1.17) + 2.2 * sin(P.yx * vec2(.47, .53) + P * .23)) + .009 * sin(P.yx * vec2(3.7, 4.1) + 2. * sin(P.yx * 1.63 + 1.)); float worn = .50 + .60 * mo.r + .55 * mo.b;
        #ifdef PLAIN
        // On phones rain leaves little to spare, and cracks hardly show on black ground: they fade as it gets wet, and then the lookup is saved.
        float seen = 1. - smoothstep(.45, .75, wet); if (seen > 0.)
        #else
        const float seen = 1.;
        #endif
        { vec2 t = h.x > .5 ? vec2(-in_.y, in_.x) : in_; if (h.y > .5) t.x = -t.x; /* Where two squares meet the card picks a blurred copy, in which no crack is left, under the seam. */ vec4 a = texture2D(tDet, t / 36.6 + h.zx * 7.); /* Short of the edge of its square a crack closes, instead of being cut off there. */ vec2 rim = min(in_, ${CELL} - in_); mark = a.g + (mo.b - .5) * .13 - .55 * smoothstep(1.6, 0., min(rim.x, rim.y) + (mo.r - .5) * 1.4) - .22 * smoothstep(.45, .9, k.x) - .6 * (1. - seen); }
        if (old < .99) { // Asphalt: paver widths with their seams, some sealed; cut-out patches; sealed cracks.
          float w = wob.x / ${(CELL / 4).toFixed(3)}, id = floor(w + .5), d = abs(w - id) * ${(CELL / 4).toFixed(3)}; vec3 s1 = hash3(vec2(id, 5.)); float seam = ln(d, s1.x > .6 ? .024 + .009 * worn : .006 * worn, fw.x); seal = seam * (s1.x > .6 ? 1. : .55); tone = .955 + .09 * hash3(vec2(floor(w), 11.)).y;
          /* One square in four had its cracks filled with tar: wide and smooth. The others gape, thin and ragged. */ float cut = k.z > .75 ? .80 : .87 + .04 * k.x, soft = clamp(fm * 28. * .16, .05, .5); seal = max(seal, smoothstep(cut - soft, cut + soft, mark + soft * .5) * (1. - .35 * smoothstep(.1, .5, soft)));
          if (k.y > .45) { vec2 half_ = vec2(.8 + 1.5 * h.z, .6 + 3. * k.z * k.z), o = abs(in_ - ${CELL} * (.25 + .5 * vec2(h.y, k.x)) + (m.rg - .5) * .03) - half_; float far = max(o.x, o.y), on = clamp(.5 - far / fm, 0., 1.); tone *= mix(1., k.y > .72 ? .80 : 1.10, on); seal = max(seal * (1. - on), ln(abs(far), .028, fm)); }
          tone *= .90 + .20 * wear; /* Where the wear is worst a net of hair cracks has opened. */ float net = smoothstep(.62, .92, mo.g) * smoothstep(.52, .72, b.b + (wear - .5) * .4 + (mo.r - .5) * .3) * (1. - clamp(fm * 7., 0., 1.)); seal = max(seal, net * .5); }
        float dark = seal * (1. - old), joint = 0.;
        if (old > .01) { // Concrete: slabs of 6.1 m, each its own shade, sawn joints with sealant, a few broken corners and chipped edges.
          vec2 g = wob / 6.1, id = floor(g), at = (g - id) * 6.1, d = min(at, 6.1 - at); vec3 s1 = hash3(id + 3.), s2 = hash3(id + 57.); slab = min(d.x, d.y); float near_ = slab == d.x ? fw.x : fw.y; joint = max(ln(d.x, .011 * worn, fw.x), ln(d.y, .011 * worn, fw.y));
          bare = max(ln(slab, .011 * worn + .008 * mo.b + .05 * smoothstep(.60, .78, b.b * .4 + m.b * .7) * step(.4, s2.z), near_) - joint, 0.); float crack = 0.;
          if (s1.y > .80) { vec2 o = vec2(s1.z > .5 ? at.x : 6.1 - at.x, s2.x > .5 ? at.y : 6.1 - at.y); float far = o.x * (.7 + s2.y * .6) + o.y - (.5 + 1.3 * s2.z) + (b.b - .5) * 1.1 + (mo.g - .5) * .06; crack = ln(abs(far), .005, fm) * .9; tone = mix(tone, tone * .95, old * step(far, 0.)); }
          float hair = smoothstep(.93 - clamp(fm * 3., .02, .4), .97, mark) * step(.45, k.z) * (1. - clamp(fm * 4., 0., .8)); joint = max(joint, max(crack, hair) * .75); float own = .86 + .22 * s1.x; own = mix(own, .97, smoothstep(2., 9., fm)); tone = mix(tone, own * (.95 + .10 * wear), old); joint *= old; bare *= old; }
        #ifdef BEST
        // Underfoot every stone is there, broken and pressed into the binder, with the gaps between them dark. In concrete it is sand and pits.
        vec2 lay = vec2(0.); float fine_ = 1. - smoothstep(.0035, .0115, sqrt(fw.x * fw.y)); if (fine_ > .01) { vec2 T = vec2(P.x * .8 + P.y * .6, P.y * .8 - P.x * .6); vec4 s = pebbles(T * mix(88., 210., old)), t = pebbles(T * mix(205., 420., old) + 31.7); bool big = s.z > .16 + .3 * (1. - f.a); vec4 o = big ? s : t * vec4(1., 1., .5, 1.);
          float gap = smoothstep(.0, .42, o.z), odd = (o.w - .5) * (big ? 1. : .6); grain = mix(grain, grain * .35 + mix((gap - .74) * .55 + odd * .80, (gap - .8) * .16 + odd * .12, old), fine_); lay = o.xy * o.z * mix(.85, .16, old) * fine_; }
        // Joints and cracks are cut into the ground, sealant lies on top of it.
        { vec2 a = dFdx(P), b = dFdy(P); float up = dark * .0035 - joint * .010 - bare * .003, k = a.x * b.y - a.y * b.x; lay += clamp((vec2(b.y, -a.y) * dFdx(up) + vec2(-b.x, a.x) * dFdy(up)) / (abs(k) < 1e-9 ? 1e-9 : k), -.9, .9) * (1. - smoothstep(.006, .03, fm)); }
        #endif
        // Tone: stones, blotches, then marks left by use. Each kind has its own places, so the ramp is not dirty all over.
        // Asphalt that has lain in the sun for years is a warm light grey, not blue: the binder has worn off the stones.
        c *= mix(vec3(1.30, 1.25, 1.17), vec3(1.), old); c *= tone * (1. + grain * mix(.82, .55, old));
        // Worn asphalt is mottled: ragged light patches where the fines are gone, darker where the binder still holds.
        float bald = smoothstep(.34, .66, b.b * .6 + .2 + (mo.r - .5) * .50 + (wear - .5) * .16); c *= mix(.875 + .22 * bald, .93 + .14 * b.b + (mo.r - .5) * .10, old) * (1. + (mo.b - .5) * mix(.16, .09, old)); c *= mix(vec3(1.), vec3(1.05,1.,.93), old * (b.b - .3));
        float rub = b.r * smoothstep(.35, .75, use) * (.35 + .5 * f.a + .8 * mo.r), oil = b.a * smoothstep(.62, .25, use + (wear - .5) * .5); c *= 1. - min(rub * .85, .62) * mix(.62, 1., old); vec3 spill = mix(vec3(.30,.27,.24), vec3(.74,.46,.27), step(.86, k.x) * old); c *= mix(vec3(1.), spill, smoothstep(.04, .75, oil));
        c = mix(c, vec3(.026,.026,.028), dark * .74); c = mix(c, vec3(.030,.029,.028), joint * .80); c *= 1. + bare * .28;
        /* The rim of a painted lawn is half green, which pavement never is. */ c.g = min(c.g, max(c.r, c.b) * 1.03);
        // On the public side and along the road nobody sprays the cracks: grass and dry weeds stand in them, in tufts.
        float weeds = max(smoothstep(-95., -108., P.y), smoothstep(60., 70., P.x) * step(P.x, 158.5) * smoothstep(-44., -52., P.y)) * smoothstep(-255., -235., P.x) * pave * (1. - strip); if (weeds > 0.) { float tuft = max(smoothstep(.64, .84, mark + (mo.r - .5) * .5), max(joint, dark * .5) * smoothstep(.35, .6, mo.r)) * smoothstep(.30, .50, b.b * .6 + m.b * .4); c = mix(c, mix(vec3(.070, .100, .022), vec3(.16, .15, .05), smoothstep(.35, .7, f.b)), weeds * tuft * .95); }
        // A lawn is painted into the picture of the pavement, but it has no cracks, seams or oil: only blades, thicker here and thinner there.
        float lawn = smoothstep(1.07, 1.20, pic.g / max(max(pic.r, pic.b), .002) + (mo.r - .5) * .08) * step(.004, pic.a) * (1. - strip); if (lawn > 0.) { land = mix(land, landColour(mix(vec3(.058, .080, .026), vec3(.112, .118, .046), clamp(b.b * .7 + (m.b - .5) * .9 + (mo.r - .5) * .5, 0., 1.)), 0., b.b) * (.78 + .88 * f.b), lawn); pave *= 1. - lawn; }
        gRough = mix(.93, .88, old) - .12 * rub - .10 * smoothstep(.1, .8, oil) - .10 * dark; gRough = mix(.96, gRough, pave);
        f.rg = vec2(f.r * .951 - f.g * .309, f.g * .951 + f.r * .309) - vec2(.321, .630); vec2 slope = f.rg * mix(1.05, .45, old) + (m.rg - .5) * mix(.16, .10, old); slope = mix((f.rg * (1. - .75 * gTurf.x) + (m.rg - .5) * .6) * 1.2, slope, pave); slope *= 1. - .75 * dark;
        #ifdef BEST
        slope = slope * (1. - .6 * fine_ * pave) + lay * pave;
        #endif
        float film = 0., pool = 0.;
        if (wet > .004) { // One height for the whole surface decides where water goes: long hollows and joints hold it, stones and sealant stand proud.
        float hollow = clamp((b.b - .5) * 1.9 + .5 + (wear - .5) * .55 + (m.a - .45) * .10 + .16 * old * smoothstep(.30, .02, slab), 0., 1.), dry = 1. - hollow;
        float damp = smoothstep(0., .55, wet * 1.9 - dry - (f.a - .5) * .25) * pave;
        // Water stands only in shallow trails along the paving and in a few hollows, broken up by the stones. All the rest is dark, damp and dull.
        vec2 T = vec2(P.x * .951 + P.y * .309, P.y * .951 - P.x * .309); float trail = texture2D(tDet, T * vec2(.0067, .034) + .61).b * .72 + b.b * .28;
        float brim = trail + (hollow - .5) * .10 - (f.a - .5) * .05 - mix(.80, .575, smoothstep(.45, 1., wet)); pool = smoothstep(-.012, max(SHORE, fm * .5), brim) * step(.5, pave);
        film = max(damp * smoothstep(.30, .75, wet) * mix(SOAK, 1., smoothstep(-.16, .02, brim)), pool); damp = max(damp, pool);
        c *= mix(vec3(1.), mix(vec3(.50,.50,.53) * DEEP, vec3(.56,.54,.53) * DEEP, old), damp); gRough = mix(gRough, mix(.85, .70, film), damp); }
        vec2 lieN = vec2(0.); if (lieV.y + lieV.z > .002) { vec2 n = vec2(texture2D(tDet, round_(P * vec2(.021, .0062) + .11)).b, texture2D(tDet, round_(P / 7.3)).b); lieN = vec2(n.x, b.b * .5 + n.y * .5); }
        if (snowK.x > .5) { vec4 o = vec4(c, gRough); vec2 w = vec2(film, pool); float in_ = onSnow(gW.xz, c, gRough, film, pool, b.b, f.b * .45 + m.b * .55, pave);
          /* Past the edge of snow from the weather lies the painted kind. */ if (in_ < 1.) { lying(o.rgb, o.a, w.x, lieN.x, lieN.y, f.a, pave); o.rgb = combed(o.rgb, crust(gW.xz, distance(gW, cameraPosition)) * smoothstep(.12, .27, lieV.y)); o.rgb *= snowC; c = mix(o.rgb, c, in_); gRough = mix(o.a, gRough, in_); film = mix(w.x, film, in_); pool = mix(w.y, pool, in_); } slope *= 1. - .6 * film; }
        else if (lieV.y + lieV.z > .002) { lying(c, gRough, film, lieN.x, lieN.y, f.a, pave); c = combed(c, crust(gW.xz, distance(gW, cameraPosition)) * smoothstep(.12, .27, lieV.y)); slope *= 1. - .8 * smoothstep(0., .5, lieV.y); }
        pool = min(pool, film);
        diffuseColor.rgb = mix(land, c, pave); if (shadeK > .004) diffuseColor.rgb *= mix(vec3(1.), vec3(.27, .30, .37), textureLod(tShade, q, 0.).r * shadeK * inside); gWet = vec4(film, pool, slope * (1. - .92 * pool) * (1. - .25 * film)); }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
    .replace('#include <normal_fragment_maps>', '#ifndef PLAIN\nnormal = normalize(normal - (viewMatrix * vec4(gWet.z, 0., gWet.w, 0.)).xyz * 1.3);\n#endif')
    .replace('#include <lights_fragment_end>', `#if defined(USE_ENVMAP) && !defined(PLAIN)
        iblIrradiance = shaded(iblIrradiance);
        radiance *= 1. - gWet.x; // The mirrored picture stands for the sky here.
        #endif
        #include <lights_fragment_end>`)
    .replace('#include <opaque_fragment>', `${ON_GROUND}
        // The two floodlights on the roof of the jet center throw a warm pool on the ramp in front of it.
        if (dusk > .01 && abs(gP.z - 15.) < 45. && abs(gP.x + 8.) < 55.) { vec4 d = vec4(gP.x + 17.85, gP.x - 1.95, gP.z + 13.1, 7.8); vec2 r = d.xy * d.xy + d.z * d.z + 61.; vec2 k = 61. * 7.8 / (r * sqrt(r)) * (1. + .10 * max(d.z, 0.)); float rim = smoothstep(45., 30., abs(gP.z - 15.)) * smoothstep(55., 40., abs(gP.x + 8.)); vec3 warm = diffuseColor.rgb * vec3(1., .72, .38) * (k.x + k.y) * rim * dusk * 1.5; outgoingLight += warm / (1. + .8 * warm.r); }
        if (gWet.x > .01) { vec3 off = gW - cameraPosition, e = normalize(off), N = inverseTransformDirection(normalize(vNormal), viewMatrix); float up = max(-dot(e, N), .002), pool = gWet.y, film = gWet.x * (1. - pool), low = pow(1. - up, 5.), F = mix(.012 + GLOSS * low * gWet.x, .02 + .80 * low, pool); vec2 rip = gWet.zw; vec3 m = vec3(0.);
          #ifdef PLAIN
          { // No mirrored picture. Damp ground only takes on the mean light of the sky at low angles; it draws no image.
            m = vUp * upLight; float t = (hall.w - gW.z) / min(e.z, -1e-4), front = e.z < 0. && gW.z > hall.w ? 1. : 0.;
            if (pool > .01) { // Standing water: the sky from its small copy, the buildings that stand in front of it, the lit doorway as a soft box.
              rip *= .10 + .25 * up; vec3 v = normalize(vec3(e.x + rip.x, up + .02 + abs(rip.y), e.z + rip.y)), s = skyMap(v); float wall = 0.;
              { vec2 d = v.xz + vec2(v.x < 0. ? -1e-5 : 1e-5, v.z < 0. ? -1e-5 : 1e-5); for (int i = 0; i < ${BOXES}; i++) { vec2 a = (boxes[i].xy - gW.xz) / d, b = (boxes[i].zw - gW.xz) / d, lo = min(a, b), hi = max(a, b); float n = max(lo.x, lo.y), f = min(hi.x, hi.y); if (f > max(n, 0.) && n > -.2) { float h = boxTop[i]; wall = max(wall, (1. - smoothstep(h * .8, h * 1.15 + .04 * n, up * n)) * smoothstep(0., .5 + .05 * n, f - n)); } } s = mix(s, vUp * upLight * .45, wall); }
              m = mix(m, s, pool); }
            if (front > 0. && t < 60. && (dusk > .01 || pool > .01)) { float x = gW.x + e.x * t, y = up * t, bx = .3 + .10 * t, by = .4 + .22 * t; m = mix(m, vec3(.80,.77,.70), (.35 + .5 * pool) * (.4 + .6 * dusk) * smoothstep(60., 25., t) * smoothstep(-bx, bx, x - hall.x) * smoothstep(-bx, bx, hall.z - x) * (1. - smoothstep(-by, by, y - hallTop.y * .7))); }
            if (dusk > .01) for (int i = 0; i < 4; i++) { vec3 l = lampDir[i].xyz; float u = (e.x * l.z - e.z * l.x) * lampDir[i].w * .7, k = e.y - l.y; if (dot(e.xz, l.xz) > 0.) m += lampCol[i] * (.30 + .55 * pool) * dusk * exp(-u * u - abs(k) * (k < 0. ? 6.2 : 20.)); } }
          #else
          // Where the ground tilts or lies above the ramp the picture is off by twice the tilt; \`deg\` turns an angle into screen heights at any zoom.
          float deg = px.y / max(length(dFdy(e)), 1e-6), rise = max(reflect(e, N).y, .006), to = (-e.y - rise) * deg;
          if (mirrorOn > .5) { if (pool < .99) m = smear(vec2(rip.x * .030, -abs(rip.y) * .05) * (1. - .6 * up), to, (.16 + .30 * (1. - up)) * NEAR * deg, max(rise - .012, 0.) * deg); if (pool > .01) m = mix(m, textureLod(tMirror, vec2(1. - gl_FragCoord.x * px.x, gl_FragCoord.y * px.y) + rip * .02 * (1. + rain * 6.) + vec2(0., to), .8).rgb, pool); }
          else { float still = 1. - .8 * pool; rip *= (.10 + .25 * up) * still; vec3 v = normalize(vec3(e.x + rip.x, up + (.07 * still + abs(rip.y)) , e.z + rip.y)); m = skyMap(v);
            for (int i = 0; i < ${STREAKS}; i++) { vec3 l = lampDir[i].xyz; float u = (e.x * l.z - e.z * l.x) * lampDir[i].w + rip.x * 6.; if (abs(u) < 2.6 && dot(e.xz, l.xz) > 0.) { float k = e.y - l.y; m += lampCol[i] * dusk * exp(-u * u - abs(k) / (k < 0. ? .16 : .05)) * .5; } } }
          #endif
          outgoingLight = mix(outgoingLight, outgoingLight * (1. - F) + m * F, gWet.x); }
        if (valley + bank.x > .004 && dot(gP.xz, gP.xz) > 40000.) outgoingLight = lowMist(outgoingLight, gW - cameraPosition);
        #include <opaque_fragment>`);
    if (!lean) return;
    // Level ground takes the same light from the whole sky everywhere, so it is worked out once per corner and the sky picture is never read for it.
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tUp; varying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = texture2D(tUp, vec2(.5)).rgb;'); p.uniforms.upLight = q.env;
    p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vUp; uniform float upLight;').replace('#include <cube_uv_reflection_fragment>', '').replace('#include <envmap_pars_fragment>', '').replace('#include <envmap_physical_pars_fragment>', '').replace('#include <envmap_fragment>', '')
      .replace('#include <lights_fragment_maps>', 'irradiance += shaded(vUp) * upLight * PI;').replace('#include <opaque_fragment>', 'outgoingLight += vUp * upLight * .03 * (1. - gWet.x);\n#include <opaque_fragment>');
  };
  }
}
