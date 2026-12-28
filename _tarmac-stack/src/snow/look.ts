import * as THREE from 'three';
import { AIR } from '../render/air.ts';
import { Crumbs } from './crumbs.ts';
import { close } from '../render/gfx/close.ts';
import { FINE_GLEAM, FINE_GRAIN, FINE_SHADE, fineTrack, marksAt } from './fine.ts';
import { CELL, FINE, TILE, type SnowLayer } from './layer.ts';

/**
 * Draws a `SnowLayer`. Deep snow is a real surface, made of small square pieces that are only sent where there is snow, with fewer
 * corners further away. What is left on the pavement, packed snow, ice and a thin dusting, is painted by the ground itself: see
 * `SNOW_GLSL`, which `gfx/ground.ts` includes. Both read the same pictures, so they always agree.
 */
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export const SNOW = {
  /** Loose metres, packed metres, ice, and how much of the loose snow has been pushed about. */ tSnow: { value: null as THREE.Texture | null }, /** Tyre marks. */ tMarks: { value: null as THREE.Texture | null },
  /** What a job wants: red is ground to clear, green is where snow may be piled. */ tNeed: { value: null as THREE.Texture | null },
  /** Where the pictures begin, x and z, and 1/width, 1/depth. They wrap round: the layer moves across the ground, a point of the ground keeps its place in them. */ snowR: { value: new THREE.Vector4(0, 0, 1, 1) }, /** 1 with a layer, else 0; snow around the layer, 0 to 1, or below 0 where the painted snow of the weather goes on; strength of the job's colours; metres that fell since the job began, which the colours leave out. */ snowK: { value: new THREE.Vector4() }, /** x0, z0, width and depth of what the layer covers now. */ snowW: { value: new THREE.Vector4(0, 0, 1, 1) }, /** What full sun leaves of the white of the snow. Without it, snow in the sun is brighter than the picture can show, and all its shape is lost. */ snowC: { value: new THREE.Vector3(1, 1, 1) }, /** Which way the light comes from over the ground, x and z, for the relief of level snow, and how strong that is. */ snowS: { value: new THREE.Vector3(-0.8, 0.6, 1) }, /** See `comb`. */ tComb: { value: null as THREE.Texture | null }, /** Height of the ground under it, a value every 2 m. */ tLie: { value: null as THREE.Texture | null },
};
/** The slopes of snow that the wind has combed, as a picture that repeats: along the wind in red, across it in green. Worked out once, so that a phone only has to look it up. */
function comb() {
  const N = 256, h = new Float32Array(N * N), lot = (i: number, j: number, s: number) => { const v = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const soft = (u: number, v: number, a: number, b: number, s: number) => { const x = u * a, y = v * b, i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, f = p * p * (3 - 2 * p), g = q * q * (3 - 2 * q), at = (m: number, n: number) => lot((i + m) % a, (j + n) % b, s); return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g; };
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N, v = j / N, a = soft(u, v, 5, 9, 1) * 0.55 + soft(u, v, 11, 21, 2) * 0.3 + soft(u, v, 23, 44, 3) * 0.15, b = soft(u, v, 14, 26, 4) * 0.6 + soft(u, v, 31, 58, 5) * 0.4; h[j * N + i] = a * 1.6 + (1 - Math.abs(b - 0.5) * 4) * 0.34 * THREE.MathUtils.smoothstep(a, 0.42, 0.62) + soft(u, v, 60, 110, 6) * 0.05; }
  const g = new Float32Array(N * N * 2); let sum = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const at = (x: number, y: number) => h[(y + N) % N * N + (x + N) % N], o = (j * N + i) * 2; g[o] = (at(i + 1, j) - at(i - 1, j)) * N / 36; g[o + 1] = (at(i, j + 1) - at(i, j - 1)) * N / 18; sum += g[o] ** 2 + g[o + 1] ** 2; }
  const k = 0.17 / Math.sqrt(sum / (N * N)), d = new Uint8Array(N * N * 4); for (let o = 0; o < N * N; o++) { d[o * 4] = clamp(0.5 + g[o * 2] * k, 0, 1) * 255; d[o * 4 + 1] = clamp(0.5 + g[o * 2 + 1] * k, 0, 1) * 255; d[o * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
const blank = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
SNOW.tComb.value = comb();
/** `onSnow(c, rough, film, pool, noise)`: paints what lies flat on the pavement at `gW`. Returns 1, or with snow from the weather how far inside the layer it is. */
/** Where deep snow ends beside bare ground. The very foot of such an edge follows the 25 cm cells like stairs, a line some way up it is smooth. So beside deep snow the edge is drawn there. */
const EDGE = /* glsl */`/* The deepest snow beside the last place that was asked for. */ float most_ = 0.; float shore(vec2 q, vec2 d, float h) { vec4 a = vec4(textureLod(tSnow, q + d, 0.).r, textureLod(tSnow, q - d, 0.).r, textureLod(tSnow, q + vec2(d.x, -d.y), 0.).r, textureLod(tSnow, q + vec2(-d.x, d.y), 0.).r); float most = max(max(a.x, a.y), max(a.z, a.w)), least = min(min(a.x, a.y), min(a.z, a.w)); most_ = most; return h - .32 * clamp(most - .05, 0., .5) * smoothstep(.013, .003, least); }`;
/**
 * Level snow is never quite level: the wind leaves long low drifts, and hard little ridges on them. Under clouds nothing throws a shadow,
 * and without this all of it is one even white. Returns light and shade, about -1 to 1. The marks on both sides of an edge between
 * two ways of drawing are the same, because it only asks for the place.
 */
const CRUST = /* glsl */`uniform sampler2D tComb; float crust(vec2 W, float far) { vec2 w = vec2(W.x * .94 + W.y * .34, W.y * .94 - W.x * .34), l = vec2(snowS.x * .94 + snowS.y * .34, snowS.y * .94 - snowS.x * .34); vec2 g = (texture2D(tComb, w / vec2(36., 18.)).rg - .5) + (texture2D(tComb, w / vec2(233., 117.) + .3).rg - .5) * .7;
  if (far < 34.) g += (texture2D(tComb, w / vec2(5.2, 2.6) + .6).rg - .5) * .55 * smoothstep(34., 8., far); return clamp(-dot(g, l) * 1.6, -1., 1.) * snowS.z; }
vec3 combed(vec3 c, float k) { return c * (k < 0. ? 1. + k * vec3(.30, .235, .15) : vec3(1. + k * .07)); }`;
export const SNOW_GLSL = /* glsl */`uniform sampler2D tSnow, tMarks, tNeed; uniform vec4 snowR, snowK, snowW; uniform vec3 snowC, snowS;
${CRUST}
${EDGE}
float onSnow(vec2 W, inout vec3 c, inout float rough, inout float film, inout float pool, float a, float b, float pave) { if (snowK.x < .5) return 0.; vec2 q = (W - snowR.xy) * snowR.zw, e = (W - snowW.xy) / snowW.zw; e = min(e, 1. - e); float in_ = smoothstep(0., snowK.y < 0. ? .05 : .012, min(e.x, e.y)), far_ = in_; /* The painted snow takes over from the full depth of this one. */ if (snowK.y < 0.) in_ = 1.;
  vec4 s = min(e.x, e.y) > 0. ? textureLod(tSnow, q, 0.) : vec4(0.); float foot = 0.; if (s.r > .001) { float h = max(0., shore(q, snowR.zw * ${CELL}, s.r)); foot = smoothstep(.0, .05, s.r - h); s.r = h; } float m = textureLod(tMarks, q, 0.).r, n = a * .5 + b * .5;
  /* What a blade leaves is a millimetre or two, and covers more than it weighs. */ float cover = s.g + min(s.g * 1.8, .0035) * (1. - smoothstep(.002, .014, s.g));
  float pack = smoothstep(.003, .013, cover + (n - .5) * .009 * step(.0002, s.g)) * in_, thin = smoothstep(.10, .55, s.r * 44. + (n - .5) * .7 * step(.001, s.r)) * /* The foot of a plowed edge breaks up into crumbs. As one even band it looked like a paper cut-out. */ mix(1., smoothstep(.018, .032, s.r + (n - .5) * .014), foot) * in_ * (1. - .8 * smoothstep(.4, .8, m)), ice = s.b * (1. - thin) * in_;
  // Ice: the pavement shows through dark, with pale frosted veins, and it shines. Packed snow: grey, squeezed, a little dirty.
  vec3 glaze = mix(c * .50 + vec3(.02, .045, .065), vec3(.36, .46, .55), smoothstep(.44, .66, b) * .6); c = mix(c, glaze, smoothstep(.08, .7, ice) * (1. - pack)); c = mix(c, mix(vec3(.42, .46, .51), vec3(.78, .83, .89), smoothstep(.1, .9, n)) * mix(vec3(1.), vec3(.66, .78, .88), ice), pack * .94); float comb_ = max(thin, step(in_, .999)) > .01 ? crust(W, distance(vec3(W.x, 0., W.y), cameraPosition)) : 0.; c = mix(c, combed(vec3(.97, 1.0, 1.03) * snowC * (.93 + .12 * n) * /* Under the edge of a heap it lies in its shade. */ mix(1., .80 + .12 * n, smoothstep(.02, .14, most_ - s.r)), comb_ * (1. - m)), thin);
  { /* The film a blade leaves: white streaks along its way, bare lines between. */ float film_ = in_ * step(.0002, s.g) * (1. - smoothstep(.009, .014, cover)) * (1. - thin), lines = smoothstep(.05, .30, m); /* Where a wheel went over it, its tread shows. */ lines *= .7 + .3 * smoothstep(.25, .6, a); lines = mix(lines, .15 + .75 * smoothstep(.62, .85, m), smoothstep(.34, .38, m)); c = mix(c, vec3(.74, .79, .85), film_ * max(lines, .22 + .3 * smoothstep(.35, .65, b)) * .84 * (1. - ice)); }
  { float bad = snowK.z * textureLod(tNeed, q, 0.).b * step(0., min(min(q.x, q.y), min(1. - q.x, 1. - q.y))) * in_ * (1. - thin); c = mix(c, c * vec3(1.35, .56, .44), bad * .6); }
  float shine = smoothstep(.2, .85, ice) * mix(1., .6, pack) * smoothstep(.75, .5, b), dull = max(pack, thin); film = max(film * (1. - dull), shine * .9); pool = max(pool * (1. - dull), shine * .55); rough = mix(rough, .94, dull); rough = mix(rough, .3, shine);
  float out_ = (1. - in_) * max(0., snowK.y) * smoothstep(.05, .5, n + snowK.y * .8 - .4); c = mix(c, combed(vec3(1.02, 1.05, 1.09) * snowC * (.95 + .10 * a), comb_), out_); rough = mix(rough, .96, out_); film *= 1. - out_; return snowK.y < 0. ? far_ : 1.; }`;

/**
 * Light goes into snow and comes out again a little further on, so a small slope that faces away from the sun is dim blue, not black, and one that faces it
 * is not much brighter than the level snow. Level snow keeps exactly the light it had, so nothing changes where this snow meets the painted one.
 */
const DEEP = THREE.ShaderChunk.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', /* glsl */`float up_ = max(.06, dot(viewMatrix[1].xyz, directLight.direction)), dotNL = max(0., dot(geometryNormal, directLight.direction) + .75) * up_ / (up_ + .75);`);
/** Thinner than this, in metres, the ground paints the snow by itself, and nothing is drawn on top of it. */ const HIDE = 0.03;
const DETAIL = [2.8, 7, 15, 34]; /** Corners along one side of the picture of the ground's height, for each tile. */ const LIE = 2;
/** A square of (n + 1) x (n + 1) corners, `step` cells apart, with a rim that dips under its neighbours so that no gap shows beside a coarser one. */
function piece(step: number) {
  const n = TILE / step, pos: number[] = [], idx: number[] = [], w = n + 3; for (let j = -1; j <= n + 1; j++) for (let i = -1; i <= n + 1; i++) { const a = Math.min(n, Math.max(0, i)), b = Math.min(n, Math.max(0, j)); pos.push(a * step + (i - a) * 0.5, a === i && b === j ? 0 : 1, b * step + (j - b) * 0.5); }
  for (let j = 0; j < w - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if ((i === 0 || i === w - 2) && (j === 0 || j === w - 2)) continue; if ((i + j) % 2) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
export class SnowLook {
  readonly root = new THREE.Group(); private tex: THREE.DataTexture; private marks: THREE.DataTexture; private data: Uint16Array<ArrayBuffer>; private low: Float32Array; private kinds: { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; at: THREE.InstancedBufferAttribute; n: number }[] = [];
  /** Heaps and ridges once more, for the picture of the shadows alone. */ private caster!: { mesh: THREE.Mesh<THREE.InstancedBufferGeometry>; at: THREE.InstancedBufferAttribute; n: number };
  private high: Float32Array; /** 1 for tiles with marks in them. All others are drawn without looking for any. */ private trod: Uint8Array; private ready = false; private frustum = new THREE.Frustum(); private m = new THREE.Matrix4(); private box = new THREE.Box3(); private next = 0; private lie: Float32Array | null = null; private lieTex: THREE.DataTexture | null = null; private lies: Uint16Array<ArrayBuffer> | null = null; private lieAt = [NaN, NaN]; readonly mat: THREE.MeshLambertMaterial; /** For ground that is partly bare: this one leaves holes, which costs a phone more. */ readonly torn: THREE.MeshLambertMaterial;
  /** `light` is the ground's small picture of the light from the sky, `upLight` its strength, `detail` the soft noise in its blue channel. */
  /** Broken lumps that lie on it. */ readonly crumbs: Crumbs;
  constructor(readonly s: SnowLayer, detail: THREE.Texture, up: Record<string, THREE.IUniform>, /** Height of the ground, where it is not level. */ private ground: ((x: number, z: number) => number) | null = null) {
    const n = s.nx * s.nz; this.data = new Uint16Array(n * 4); this.tex = new THREE.DataTexture(this.data, s.nx, s.nz, THREE.RGBAFormat, THREE.HalfFloatType); this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.wrapS = this.tex.wrapT = THREE.RepeatWrapping;
    this.marks = new THREE.DataTexture(s.marks as Uint8Array<ArrayBuffer>, s.nx * FINE, s.nz * FINE, THREE.RedFormat); this.marks.magFilter = this.marks.minFilter = THREE.LinearFilter; this.marks.wrapS = this.marks.wrapT = THREE.RepeatWrapping; this.marks.unpackAlignment = 1; this.trod = new Uint8Array(s.tx * s.tz); this.high = new Float32Array(s.tx * s.tz); this.low = new Float32Array(s.tx * s.tz);
    for (let t = 0; t < s.stale.length; t++) { this.pack(t); this.feel(t); } s.stale.fill(0); this.tex.needsUpdate = this.marks.needsUpdate = true;
    SNOW.tSnow.value = this.tex; SNOW.tMarks.value = this.marks; SNOW.tNeed.value ??= blank(); SNOW.snowR.value.set(s.x0 - s.ox * TILE * CELL, s.z0 - s.oz * TILE * CELL, 1 / s.width, 1 / s.depth); SNOW.snowK.value.x = 1; this.settle();
    const stuff = (torn: boolean) => { const m = new THREE.MeshLambertMaterial({ color: '#fff', polygonOffset: true, /* No share for the slope: it would lift the rims of the pieces, which run down steeply, through their neighbours and draw lines like joints. */ polygonOffsetFactor: 0, polygonOffsetUnits: -12 }); m.userData.bare = true; this.hook(m, detail, up, torn); return close(m); }; this.mat = stuff(false); this.torn = stuff(true);
    for (const mat of [this.mat, this.torn]) for (const step of [0.25, 0.5, 1, 2, 4]) { const g = piece(step), /* Where it lies, and whether anybody has been there. */ at = new THREE.InstancedBufferAttribute(new Float32Array(s.tx * s.tz * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', at); g.instanceCount = 0; const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 0.5; /* After the cab and the aircraft, which cover much of it, and before the ground under it. */ mesh.name = 'snow'; mesh.userData.moves = true; this.root.add(mesh); this.kinds.push({ mesh, at, n: 0 }); }
    { const g = piece(2), at = new THREE.InstancedBufferAttribute(new Float32Array(s.tx * s.tz * 2), 2).setUsage(THREE.DynamicDrawUsage), mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })), dark = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); g.setAttribute('at', at); g.instanceCount = 0;
      /* A little lower than the snow itself, or it would shade itself in stripes. */ dark.customProgramCacheKey = () => 'snow shadow'; dark.onBeforeCompile = p => { Object.assign(p.uniforms, SNOW); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 at; uniform sampler2D tSnow, tLie; uniform vec4 snowR, snowW;').replace('#include <begin_vertex>', `vec2 W = at + position.xz * ${CELL}; vec2 T = snowW.zw / 2. + 2.; vec3 transformed = vec3(W.x, textureLod(tLie, ((W - snowW.xy) / 2. + .5) / T, 0.).r + textureLod(tSnow, (W - snowR.xy) * snowR.zw, 0.).r - .08, W.y);`); };
      mesh.customDepthMaterial = dark; mesh.castShadow = true; mesh.frustumCulled = false; mesh.name = 'snow shadow'; mesh.userData.moves = true; mesh.raycast = () => {}; const c = this.caster = { mesh, at, n: 0 }; mesh.onBeforeRender = () => { g.instanceCount = 0; }; mesh.onBeforeShadow = () => { g.instanceCount = c.n; }; this.root.add(mesh); }
    const m = new THREE.MeshLambertMaterial({ color: new THREE.Color(1, 1.03, 1.07) }); m.customProgramCacheKey = () => 'snow lumps'; m.onBeforeCompile = p => { Object.assign(p.uniforms, up); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tUp; varying vec3 vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUp = texture2D(tUp, vec2(.5)).rgb;'); p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nuniform float upLight; varying vec3 vUp;').replace('#include <lights_fragment_maps>', 'irradiance += vUp * upLight * PI * (.74 + .26 * inverseTransformDirection(normal, viewMatrix).y);').replace('#include <envmap_fragment>', ''); };
    this.crumbs = new Crumbs(m, this.ground ?? (() => 0)); this.root.add(this.crumbs.mesh);
  }
  /** The layer has moved: say where it lies, and how high the ground under it is. */
  private settle() {
    const s = this.s, step = TILE * CELL / LIE, /* Two more than tiles, so that a row is a whole number of four bytes. */ w = s.tx * LIE + 2, d = s.tz * LIE + 2, [ax, az] = this.lieAt; if (ax === s.ox && az === s.oz) return; if (!Number.isNaN(ax)) this.gauge(); SNOW.snowW.value.set(s.x0, s.z0, s.width, s.depth);
    const was = this.lie, now = new Float32Array(w * d), a = (s.ox - ax) * LIE, b = (s.oz - az) * LIE; if (this.ground) for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const p = i + a, q = j + b; now[j * w + i] = was && p >= 0 && p < w && q >= 0 && q < d ? was[q * w + p] : this.ground(s.x0 + i * step, s.z0 + j * step); }
    this.lie = now; this.lieAt = [s.ox, s.oz]; if (!this.lieTex) { this.lies = new Uint16Array(w * d); this.lieTex = new THREE.DataTexture(this.lies, w, d, THREE.RedFormat, THREE.HalfFloatType); this.lieTex.magFilter = this.lieTex.minFilter = THREE.LinearFilter; this.lieTex.unpackAlignment = 1; SNOW.tLie.value = this.lieTex; } for (let k = 0; k < now.length; k++) this.lies![k] = THREE.DataUtils.toHalfFloat(now[k]); this.lieTex.needsUpdate = true;
  }
  /** After a move every tile number stands for another piece of ground, so take its highest and lowest snow anew. With the old numbers, deep tiles counted as bare were not drawn: square holes. */
  private gauge() {
    const s = this.s; this.high.fill(0); this.low.fill(9); for (let t = 0; t < this.trod.length; t++) this.feel(t);
    for (let j = 0, k = 0; j < s.nz; j++) for (let i = 0; i < s.nx; i++, k++) { const t = ((j / TILE) | 0) * s.tx + ((i / TILE) | 0), h = s.powder[k] + s.heap[k] + s.dent[k]; if (h > this.high[t]) this.high[t] = h; if (h < this.low[t]) this.low[t] = h; }
  }
  private feel(t: number) { const s = this.s, W = s.nx * FINE, F = TILE * FINE, o = ((t / s.tx) | 0) * F * W + t % s.tx * F, m = s.marks; this.trod[t] = 0; for (let j = 0; j < F; j++) for (let i = o + j * W, e = i + F; i < e; i++) if (m[i]) { this.trod[t] = 1; return; } }
  private pack(t: number) {
    const s = this.s, i0 = t % s.tx * TILE, j0 = ((t / s.tx) | 0) * TILE, H = THREE.DataUtils.toHalfFloat, d = this.data; let top = 0, least = 9;
    for (let j = j0; j < j0 + TILE; j++) for (let i = i0; i < i0 + TILE; i++) { const k = j * s.nx + i, a = s.powder[k], b = s.heap[k], h = a + b + s.dent[k], o = k * 4; if (h > top) top = h; if (h < least) least = h; d[o] = H(h); d[o + 1] = H(s.pack[k]); d[o + 2] = H(s.ice[k]); /* Lumps on top of level snow show too. */ d[o + 3] = H(h > 1e-4 ? Math.max(b / h, Math.min(0.75, b * 12)) : 0); }
    this.high[t] = top; this.low[t] = least;
  }
  /** Where the drawn snow ends, metres, evenly between the cells. */ top = (x: number, z: number) => { const s = this.s, u = (x - s.x0) / CELL - 0.5, v = (z - s.z0) / CELL - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= s.nx - 1 || j >= s.nz - 1) return 0; const p = u - i, q = v - j, k = j * s.nx + i, h = (n: number) => s.powder[n] + s.heap[n] + s.dent[n]; return (h(k) * (1 - p) + h(k + 1) * p) * (1 - q) + (h(k + s.nx) * (1 - p) + h(k + s.nx + 1) * p) * q; };
  /** The bottom of a rut there. */ rut = (x: number, z: number) => { const h = this.top(x, z); return h < HIDE ? 0 : h * 0.18; };
  /** Metres of loose snow, for things drawn on top of it. */ rise = (x: number, z: number) => this.s.depthAt(x, z);
  /** Most tiles sent to the chip in one frame, so that falling snow never costs a frame much. */ budget = 48;
  /** Send what changed. Call once a frame, before drawing. */
  update(r: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    { const k = AIR.through * THREE.MathUtils.smoothstep(AIR.sunAlt, 2, 16); SNOW.snowC.value.set(0.89 - 0.10 * k, 0.915 - 0.065 * k, 0.955 - 0.005 * k); }
    { const l = AIR.sun, d = Math.hypot(l.x, l.z); if (d > 0.05) SNOW.snowS.value.set(l.x / d, l.z / d, 1 - 0.45 * AIR.through); }
    this.settle(); const s = this.s, gl = r.getContext() as WebGL2RenderingContext, T = s.stale.length; if (!this.ready) { r.initTexture(this.tex); r.initTexture(this.marks); this.ready = true; }
    const own = (t: THREE.Texture) => (r.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture; let sent = 0, open = false; const state = r.state as unknown as { bindTexture(t: number, w: WebGLTexture): void; activeTexture(u?: number): void };
    for (const urgent of [4, 0]) for (const what of [1, 2]) { let bound = false; for (let q = 0; q < T && sent < this.budget; q++) {
      const t = what === 1 ? (this.next + q) % T : q; if (!(s.stale[t] & what) || (s.stale[t] & 4) < urgent) continue; if (what === 1) this.pack(t); else this.feel(t); if (!bound) { state.activeTexture(); state.bindTexture(gl.TEXTURE_2D, own(what === 1 ? this.tex : this.marks)); bound = true; if (!open) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); open = true; } gl.pixelStorei(gl.UNPACK_ALIGNMENT, what === 1 ? 4 : 1); }
      const f = what === 1 ? 1 : FINE, i = t % s.tx * TILE * f, j = ((t / s.tx) | 0) * TILE * f, n = TILE * f, to = (((t % s.tx + s.ox) % s.tx) + s.tx) % s.tx * n, up = (((((t / s.tx) | 0) + s.oz) % s.tz) + s.tz) % s.tz * n; gl.pixelStorei(gl.UNPACK_ROW_LENGTH, s.nx * f); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, i); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, j);
      if (what === 1) gl.texSubImage2D(gl.TEXTURE_2D, 0, to, up, n, n, gl.RGBA, gl.HALF_FLOAT, this.data); else gl.texSubImage2D(gl.TEXTURE_2D, 0, to, up, n, n, gl.RED, gl.UNSIGNED_BYTE, s.marks); s.stale[t] &= ~what; if (!(s.stale[t] & 3)) s.stale[t] = 0; sent++; if (!urgent && what === 1 && sent >= this.budget) this.next = t + 1;
    } }
    if (open) { gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
    // Pieces in view that have snow on them.
    cam.updateMatrixWorld(); this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.frustum.setFromProjectionMatrix(this.m); const p = cam.position, S = TILE * CELL; this.caster.n = 0; for (const k of this.kinds) k.n = 0;
    for (let t = 0; t < T; t++) { const h = this.high[t]; if (h < HIDE) continue; const x = s.x0 + t % s.tx * S, z = s.z0 + ((t / s.tx) | 0) * S; const y = this.lie![(((t / s.tx) | 0) * LIE + 1) * (s.tx * LIE + 2) + t % s.tx * LIE + 1]; this.box.min.set(x, y - 0.4, z); this.box.max.set(x + S, y + h + 0.4, z + S); if (!this.frustum.intersectsBox(this.box)) continue; const d = Math.hypot(Math.max(x - p.x, p.x - x - S, 0), Math.max(0, p.y - y) * 0.8, Math.max(z - p.z, p.z - z - S, 0)), rough = h - this.low[t] > 0.3, /* A thin cover has no shape worth fine pieces, a heap or a ridge has more than most. */ thin = h < 0.07 ? 1 : h - this.low[t] > 0.75 ? -1 : 0, k = this.kinds[clamp((d < DETAIL[0] ? 0 : d < DETAIL[1] ? 1 : d < DETAIL[2] ? 2 : d < DETAIL[3] ? 3 : 4) + thin, 0, 4) + (this.low[t] < HIDE * 1.5 ? 5 : 0)]; k.at.array[k.n * 3] = x; k.at.array[k.n * 3 + 1] = z; k.at.array[k.n * 3 + 2] = this.trod[t]; k.n++; if (rough && d < 60) { const c = this.caster; c.at.array[c.n * 2] = x; c.at.array[c.n * 2 + 1] = z; c.n++; } }
    for (const k of [...this.kinds, this.caster]) { k.mesh.visible = k.n > 0; k.mesh.geometry.instanceCount = k === this.caster ? 0 : k.n; if (k.n) { k.at.clearUpdateRanges(); k.at.addUpdateRange(0, k.n * k.at.itemSize); k.at.needsUpdate = true; } }
  }
  /** How many triangles were drawn last. */ get triangles() { return this.kinds.reduce((t, k) => t + k.n * (k.mesh.geometry.index!.count / 3), 0); }
  dispose() { this.crumbs.dispose(); this.caster.mesh.geometry.dispose(); (this.caster.mesh.material as THREE.Material).dispose(); this.caster.mesh.customDepthMaterial!.dispose(); for (const k of this.kinds) k.mesh.geometry.dispose(); this.mat.dispose(); this.torn.dispose(); this.tex.dispose(); this.marks.dispose(); this.lieTex?.dispose(); SNOW.snowK.value.x = 0; SNOW.tSnow.value = SNOW.tMarks.value = SNOW.tLie.value = null; }

  private hook(m: THREE.MeshLambertMaterial, detail: THREE.Texture, up: Record<string, THREE.IUniform>, torn: boolean) {
    m.customProgramCacheKey = () => `snow${torn ? ' torn' : ''}`; m.onBeforeCompile = p => {
      Object.assign(p.uniforms, SNOW, up, { tDet: { value: detail } });
      p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>
        attribute vec3 at; varying float vT; uniform sampler2D tSnow, tUp, tMarks, tDet, tLie; uniform vec4 snowR, snowW; varying vec3 sW, vUp, vB; varying vec2 vS; varying vec4 vN;
        // A smooth curve through the 25 cm cells, or every rut that runs at an angle would have teeth.
        vec4 soft4(vec2 w) { vec2 N = vec2(${this.s.nx}., ${this.s.nz}.), p = (w - snowR.xy) * snowR.zw * N - .5, i = floor(p), f = p - i, f2 = f * f, f3 = f2 * f, a = (1. - f) * (1. - f) * (1. - f) / 6., d = f3 / 6., b = (4. - 6. * f2 + 3. * f3) / 6., c = 1. - a - b - d, g0 = a + b, g1 = c + d, h0 = i - 1. + b / g0 + .5, h1 = i + 1. + d / g1 + .5;
          return (textureLod(tSnow, vec2(h0.x, h0.y) / N, 0.) * g0.x + textureLod(tSnow, vec2(h1.x, h0.y) / N, 0.) * g1.x) * g0.y + (textureLod(tSnow, vec2(h0.x, h1.y) / N, 0.) * g0.x + textureLod(tSnow, vec2(h1.x, h1.y) / N, 0.) * g1.x) * g1.y; }
        float rut(float m) { return max(0., m * 1.5625 - .5625); } float bump(float m) { return min(m * 5., max(0., (.36 - m) * 6.25)); }
        // The bottom of a rut, taken over a corner's surroundings: single points of the fine marks would give the rut teeth. Further off the shading alone shows it.
        vec2 sunk(vec2 w) { if (distance(w, cameraPosition.xz) > 17.) return vec2(0.); vec2 m = vec2(0.); float wide = mix(.08, .17, smoothstep(3., 9., distance(w, cameraPosition.xz))); for (int i = 0; i < 9; i++) { float q = textureLod(tMarks, (w + vec2(float(i % 3) - 1., float(i / 3) - 1.) * wide - snowR.xy) * snowR.zw, 0.).r; m += vec2(rut(q), bump(q)); } return m / 9.; }
        float high(vec2 w) { return textureLod(tSnow, (w - snowR.xy) * snowR.zw, 0.).r; }`)
        .replace('#include <beginnormal_vertex>', `vT = at.z; vec2 W = at.xy + position.xz * ${CELL}; vec4 S = soft4(W); float e = ${CELL};
        vec2 tilt = vec2(high(W + vec2(e, 0.)) - high(W - vec2(e, 0.)), high(W + vec2(0., e)) - high(W - vec2(0., e))) / (2. * e);
        // The outer rim runs down to the ground, where the land's own snow goes on.
        vec2 rim = min(W - snowW.xy, snowW.zw - (W - snowW.xy)); float fade = smoothstep(.2, 5., min(rim.x, rim.y)); tilt *= fade; vN = vec4(tilt, S.r, S.a); vUp = texture2D(tUp, vec2(.5)).rgb;
        // Snow that a blade has turned over lies in lumps.
        float bump = 0.; vB = vec3(0., 0., fade); { float d = distance(W, cameraPosition.xz), k = smoothstep(.35, .9, S.a) * smoothstep(.08, .4, S.r) * smoothstep(26., 12., d) * fade; if (k > 0.) { vec2 w = W / 2.3, o = vec2(.11, 0.); float a = textureLod(tDet, w, 0.).b, b = textureLod(tDet, w + o, 0.).b, c = textureLod(tDet, w + o.yx, 0.).b; bump = (a - .5) * .24 * k; vB.xy = vec2(b - a, c - a) * .9 * k; tilt += vB.xy; vN.xy = tilt; } }
        vec3 objectNormal = normalize(vec3(-tilt.x, 1., -tilt.y));`)
        .replace('#include <begin_vertex>', `vec2 sk = at.z < .5 ? vec2(0.) : sunk(W) * smoothstep(17., 9., distance(W, cameraPosition.xz)) * fade; /* The curve through the cells is still a hand high where a heap ends beside bare ground, and its edge hung over a flat strip. So the foot comes down to the ground. */ float low = high(W); S.r *= mix(pow(min(1., low / max(S.r, .001)), 2.2), 1., smoothstep(.10, .22, low)); float h = S.r * fade * (1. - .82 * sk.x) + min(.06, S.r * .6) * sk.y * (1. - smoothstep(.2, .55, S.a)); h = max(h + bump, h * .5); vec2 T = snowW.zw / 2. + 2.; float lie = textureLod(tLie, ((W - snowW.xy) / 2. + .5) / T, 0.).r; vec3 transformed = vec3(W.x, lie + h + .006 - position.y * .16, W.y); sW = transformed; vS = (W - snowR.xy) * snowR.zw;`);
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D tSnow, tMarks, tDet, tNeed; uniform vec4 snowK, snowR; uniform vec3 snowC, snowS; uniform float upLight; varying vec3 sW, vUp, vB; varying vec2 vS; varying vec4 vN; varying float vT; float gleam = 0.; vec2 lean_ = vec2(0.); float rut(float m) { return max(0., m * 1.5625 - .5625); } /* Not on a heap: the streaks that a blade left on the pavement stay in the picture, and would come through the snow lying on them as grooves. */ float bump(float m) { return min(m * 5., max(0., (.36 - m) * 6.25)) * (1. - smoothstep(.2, .55, vN.w)); } /** Height of what tyres and boots left there, metres above the level snow. */ 
#ifdef BEST
${fineTrack(this.s.nx, this.s.nz)}
#else
${marksAt(this.s.nx, this.s.nz)}float close_ = 0., ridge_ = 1.; float track(vec2 q) { float m = close_ > .5 ? marksAt(q) : textureLod(tMarks, q, 0.).r, up = 1. - rut(m); up *= up; /* The floor is packed nearly level, with only a faint tread. */ return ridge_ * bump(m) * min(.055, vN.z * .6) - (1. - up * up) * min(vN.z * 1.2, vN.z * .9 + .02); }
#endif

        ${EDGE}
        ${CRUST}
        float speck(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.); }
        // Lumps: round balls of snow of all sizes, half sunk into the heap. Gives the slope in xy and how high it stands in z, 0 between the lumps.
        // They are added up and each ends without an edge. Anything with a crease in it makes a heap look like crumpled paper.
        vec3 clods(vec2 p, float some) { vec2 i = floor(p), f = p - i; vec3 all = vec3(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y), c = i + o; float s = speck(c + 41.7); if (s >= some) continue; vec2 q = o + .15 + .7 * vec2(speck(c), speck(c + 17.3)) - f; /* The fewer there are here, the smaller: each grows from nothing, or it would be cut off where they get fewer. */ float R = (.30 + .40 * fract(s * 37.)) * smoothstep(0., .22, some - s) + .01, t = max(0., 1. - dot(q, q) / (R * R)); all += vec3(q * t * 3.2 / R, t * t * R); } return all; }`)
      .replace('#include <color_fragment>', `${torn ? `{ float a = texture2D(tDet, sW.xz / 1.3 + .4).b; /* For every pixel, or the edge of a plowed strip would show the coarse corners of a far piece as stairs. */ if (shore(vS, snowR.zw * ${CELL}, textureLod(tSnow, vS, 0.).r) < ${HIDE} * (.35 + .7 * a)) discard; }` : ''} float far = distance(sW, cameraPosition), /* A cut or shoveled slope is as lumpy as a heap; snow that fell there lies level. */ pushed = max(smoothstep(.15, .8, vN.w), .75 * smoothstep(.05, .20, length(vN.xy))), near = smoothstep(30., 14., far); vec4 n1 = texture2D(tDet, sW.xz * vec2(.053, .041)); vec2 n2 = vec2(texture2D(tDet, sW.zx / 1.9).b, texture2D(tDet, sW.xz / 1.3 + .4).b); float mark = 0., sunk = 0., edge = 0., hollow = 0.; vec2 g = vec2(0.); lean_ = vN.xy;
        // The slope is taken for every pixel, not for every corner: so a coarse piece looks the same as the fine one beside it, and heaps keep their shape from afar.
        /* Level snow does without. */ if (far < 70. && dot(vN.xy, vN.xy) > .0004) { /* Taken wide, or the 25 cm cells would show as steps along a heap. */ vec2 d = snowR_ * 1.5, e = vec2(textureLod(tSnow, vS + vec2(d.x, 0.), 0.).r, textureLod(tSnow, vS + vec2(0., d.y), 0.).r), w = vec2(textureLod(tSnow, vS - vec2(d.x, 0.), 0.).r, textureLod(tSnow, vS - vec2(0., d.y), 0.).r); lean_ = mix((e - w) * ${(0.5 / 1.5 / CELL).toFixed(3)} * vB.z + vB.xy, lean_, smoothstep(50., 70., far)); hollow = clamp((e.x + e.y + w.x + w.y - 4. * textureLod(tSnow, vS, 0.).r) * .5 * vB.z * smoothstep(70., 50., far), -.35, .7); }
        // On a slope the grain is measured along it, not from above, or it would run down in streaks.
        vec2 P = sW.xz, n0 = n2; { vec2 s = abs(lean_); if (max(s.x, s.y) > .45 && pushed > .05) { P += sW.y * .8 * (s.x > s.y ? vec2(sign(lean_.x), 0.) : vec2(0., sign(lean_.y))); n2 = vec2(texture2D(tDet, P.yx / 1.9).b, texture2D(tDet, P / 1.3 + .4).b); } }
        // Tyre marks have sharp edges, finer than the snow itself.
        // Beside them lies what was thrown out: ridges and lumps. Seen from high up it is still there, measured over the width of a pixel.
        float wide_ = length(fwidth(sW.xz)) * .7, clear_ = smoothstep(.22, .09, wide_) * vN.z, thrown = 0.; if (vT > .5 && clear_ > 0.) { vec2 d = snowR_ / ${FINE}.; vec2 L_ = snowS.xy * snowR.zw; float m = textureLod(tMarks, vS, 0.).r, o1 = textureLod(tMarks, vS + d * vec2(3., 0.), 0.).r + textureLod(tMarks, vS - d * vec2(3., 0.), 0.).r + textureLod(tMarks, vS + d * vec2(0., 3.), 0.).r + textureLod(tMarks, vS - d * vec2(0., 3.), 0.).r + textureLod(tMarks, vS + L_ * .16, 0.).r; if (m + o1 > .004) {
          #ifdef BEST
          nibble = smoothstep(20., 11., far); float w = max(.22, 1.3 * wide_ / ${CELL / FINE}), h = track(vS);
          #else
          /* Close by along a smooth curve, or the 3 cm squares of the picture would show. The looks around it can do without. */ close_ = step(far, 9.); float w = max(1., wide_ / ${CELL / FINE}), h = track(vS);
          #endif
           float soft_ = texture2D(tDet, sW.xz * 2.7).b; mark = rut(m); thrown = bump(m); clear_ = min(1., clear_ / max(vN.z, .01));
          float a = track(vS + vec2(d.x, 0.) * w), b = track(vS + vec2(0., d.y) * w); g = clamp(vec2(a - h, b - h) / (${CELL / FINE} * w), -1.5, 1.5) * vN.z / max(vN.z, .02) * clear_; mark *= clear_; thrown *= clear_;
          #ifndef BEST
          close_ = 0.; /* Between a hole and the level snow beside it the picture passes through what means a ridge. It is thin as a finger, and at full height its shadow lay round every print as rings. */ ridge_ = .35;
          #endif
          { /* What lies lower than its surroundings gets less of the sky: the foot of a wall is darkest, a crest is bright. */ float all = 0.; for (int i = 0; i < 4; i++) all += track(vS + d * max(2.2, w) * /* Uneven, or the edge would show again as a ring. */ (1. + (soft_ - .5) * (i % 3 == 0 ? .7 : -.7)) * vec2(float(i % 2) * 2. - 1., float(i / 2) * 2. - 1.)); edge = (h - all * .25) * 13.; /* Softly up to its most, or a bright patch with a rim would lie round every print. */ edge = (edge > 0. ? .16 * edge / (edge + .5) : max(edge, -.8)) * clear_; }
          #if NUM_DIR_LIGHTS > 0
          
#ifdef BEST
${FINE_SHADE}
#else
if (far < 34.) { /* Walls, ridges and lumps throw their shadows. */ vec3 L = (vec4(directionalLights[0].direction, 0.) * viewMatrix).xyz; float up = max(L.y, .12) / max(length(L.xz), .05); vec2 to = normalize(L.xz + 1e-5); float s = far < 12. ? .028 * (.85 + .3 * soft_) : .04, wider = far < 12. ? 1.5 : 1.9; for (int i = 0; i < 6; i++) { /* Added up: a wall shades several steps in full, a ridge as narrow as a finger only a little at one. The darkest step alone would show that ridge again as rings. */ if (i > 3 && far > 12.) break; sunk += smoothstep(0., .014 + s * .2, track(vS + to * s * snowR.zw) - h - s * up); s *= wider; } sunk = min(1., sunk * .5); /* Under clouds only a trace of it. */ sunk *= clear_ * smoothstep(34., 24., far) * mix(.2, 1., (1. - snowS.z) / .45); }
#endif
          #endif
        } }
        // Pushed snow is lumpy, fallen snow is combed by the wind.
        g -= (n1.bb - .5) * vec2(.32, .20) * (1. - pushed) * vB.z + (n2 - .5) * mix(.22, .30, pushed) * (.3 + .7 * near);
        /* Grain, a centimetre or two: without it snow up close is a blur. */ if (near > 0. && (pushed > .05 || far < 18.)) { vec2 n3 = vec2(texture2D(tDet, P * 2.9).b, texture2D(tDet, P.yx * 3.3 + .37).b) - .5; g += n3 * mix(.45, .55, pushed) * near * max(pushed, smoothstep(18., 12., far)) * (1. - .6 * mark); }
        vec3 c = mix(vec3(1.02, 1.05, 1.09), vec3(.97, 1.0, 1.04), pushed) * snowC; c *= .95 + .10 * n1.b; c = combed(c, crust(sW.xz, far) * (1. - pushed) * (1. - mark)); { float k = max(pushed, .7 * smoothstep(.15, .6, thrown)) * smoothstep(26., 12., far) * (1. - mark); if (k > .01) { /* Seen from above, also on a slope: turning it to face the slope left a fold wherever the slope turns. In some places many lumps lie, in others hardly any. */ vec2 p = sW.xz + (n0 - .5) * .10; float many = smoothstep(.30, .70, n1.b * .5 + n0.x * .5); vec3 a = clods(p * 2.3, .25 + .45 * many), b = far < 14. ? clods(p * 7.9 + 5., .15 + .60 * many) * smoothstep(14., 8., far) : vec3(0.); g += (a.xy * .75 + b.xy * .62 * (1. - .5 * min(1., a.z * 2.))) * k; /* It is dimmer down between them. */ c *= 1. + k * (.14 * min(1., a.z * 1.8 + b.z * .8) - .07); } }
        #ifdef BEST
        ${FINE_GRAIN}
        #endif
        c = mix(c, mix(vec3(.84, .90, .98), vec3(.66, .75, .88), smoothstep(.05, .14, wide_)) * snowC, mark * .6); c *= 1. - vec3(.50, .42, .30) * sunk; c *= 1. + vec3(.68, .62, .52) * edge; { /* Under clouds the light still comes more from one side. */ float s = dot(g, -snowS.xy) * (mark + thrown); c = combed(c, clamp(s * .55, -1., 1.) * snowS.z); } c *= mix(vec3(1.), vec3(.93, .92, .90), pushed * n2.x);
        c *= mix(1., .82, pushed * smoothstep(.5, 1.6, length(lean_))); /* Hollows get less of the sky, crests more. */ c *= 1. - .55 * hollow * vec3(1.12, 1., .84); if (snowK.z > .0) { vec4 need = texture2D(tNeed, clamp(vS, 0., 1.)) * step(0., min(min(vS.x, vS.y), min(1. - vS.x, 1. - vS.y))); need.rg *= vec2(smoothstep(snowK.w + .02, snowK.w + .06, vN.z), 1.); float line = smoothstep(.5, .35, abs(fract((sW.x + sW.z) * .33) - .5)); c = mix(c, c * vec3(.42, .70, 1.16), need.r * snowK.z * .46 * (1. - .7 * smoothstep(.15, .8, vN.w))); c = mix(c, vec3(.10, .38, .95), smoothstep(.12, .4, need.r) * smoothstep(.88, .6, need.r) * snowK.z * .75 * smoothstep(.5, .1, vN.w)); c = mix(c, c * vec3(.62, 1.05, .66), need.g * snowK.z * (.10 + .34 * line) * (1. - .6 * pushed) * (1. - .8 * smoothstep(.35, .8, vN.z))); c = mix(c, c * vec3(1.18, .55, .42), need.b * snowK.z * .7); }
        /* Crystals that catch the sun: round points about as wide as a pixel at any distance. Each lights up from its own few directions, so they come and go as the eye moves. */
        if (near > 0.) { float z = exp2(floor(log2(max(far, 1.5) * .02))); vec2 p = sW.xz / z, i = floor(p); float s = speck(i + 7.); if (s > .86) { vec2 o = p - i - .2 - .6 * vec2(speck(i + 31.), speck(i + 57.)); vec3 v = normalize(cameraPosition - sW); float turn = sin(dot(v, vec3(speck(i + 3.), speck(i + 11.), speck(i + 19.)) - .5) * 90. + s * 400.); gleam = smoothstep(.16, .05, length(o)) * smoothstep(.72, .98, turn) * near * (1. - .8 * pushed) * (1. - mark); } }
        #ifdef BEST
        ${FINE_GLEAM}
        #endif
         diffuseColor.rgb = c;`.replaceAll('snowR_', `vec2(${(1 / this.s.nx).toFixed(8)}, ${(1 / this.s.nz).toFixed(8)})`))
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(-lean_.x, 1., -lean_.y)) - vec3(g.x, 0., g.y), 0.)).xyz);')
      .replace('#include <lights_fragment_maps>', 'irradiance += vUp * upLight * PI * (.64 + .36 * inversesqrt(1. + dot(lean_ + g, lean_ + g)));')
      .replace('#include <lights_lambert_pars_fragment>', DEEP).replace('#include <envmap_fragment>', '').replace('#include <opaque_fragment>', `outgoingLight += gleam * reflectedLight.directDiffuse * 1.6; #include <opaque_fragment>`.replace('; #include', ';\n#include'));
    };
  }
}
