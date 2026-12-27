import * as THREE from 'three';
import { Skin, type Layer } from '../deice/skin.ts';
import type { AircraftSpec } from '../engine/specs.ts';

/**
 * Snow and ice lying on aircraft. The truth is one `Skin` for each aircraft, the same one the deicing truck sprays: every layer is a part
 * (left wing, tail, fuselage) with snow in centimetres and ice in millimetres for each cell of its upper skin. This adds weather to it,
 * answers how much lies there, and draws the snow with its real depth. The ramp's own snow, in layer.ts, is kept in metres.
 */
/** Deepest snow that stays on a wing, cm. More slides off by itself. */ const MOST = 32;
/** Cells of skin between two corners of the drawing. */ const STEP = 2;
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
interface Coat { skin: Skin; mesh: SnowCoat | null; /** Weather already put on each layer, cm and mm. */ snow: number[]; ice: number[]; /** Averages for each layer over the skin that looks up. */ deep: Float32Array; glaze: Float32Array; area: Float32Array; next: number; /** Nothing falls on it under a roof. */ out: boolean }
/** How much of what falls stays on a cell, 0 to 1: level skin keeps it all, steep sides nothing. */
const lies = (L: Layer, k: number) => { const up = L.surf.nor[k * 3 + 1]; return up > 0.12 && L.surf.area[k] > 0 && L.surf.kind !== 'fin' ? (up - 0.12) / 0.88 : 0; };

export class PlaneSnow {
  private coats = new Map<string, Coat>(); private snowed = 0; private iced = 0;
  /** `cm` of snow lie on every aircraft to begin with. */
  constructor(planes: { id: string; spec: AircraftSpec }[], cm = 0, private seed = 3) { for (const p of planes) this.add(p.id, p.spec, cm); }
  /** An aircraft that comes out of the hangar or lands later, clean unless `cm` says otherwise. Snow that fell before does not count for it. */
  add(id: string, spec: AircraftSpec, cm = 0) {
    this.remove(id); const skin = new Skin(spec, { snowfall: 0, drizzle: 0, hot1: 11, hot4: 80, dry: 0.8 }, { snow: cm }, false, 1, undefined, this.seed++), n = skin.layers.length, c: Coat = { skin, mesh: null, snow: Array(n).fill(this.snowed), ice: Array(n).fill(this.iced), deep: new Float32Array(n), glaze: new Float32Array(n), area: new Float32Array(n), next: 0, out: true };
    skin.layers.forEach((_, q) => this.weigh(c, q)); this.coats.set(id, c); return skin;
  }
  remove(id: string) { const c = this.coats.get(id); c?.mesh?.mesh.removeFromParent(); c?.mesh?.mesh.geometry.dispose(); this.coats.delete(id); }
  /** Under a roof or out in the open: nothing falls on it in there. */ outside(id: string, out: boolean) { const c = this.coats.get(id); if (c) c.out = out; }
  /** The cells of one aircraft. Whoever sprays or wipes changes `layers[i].snow` and `.ice` directly; the drawing follows by itself. */ of(id: string) { return this.coats.get(id)?.skin ?? null; }
  get ids() { return [...this.coats.keys()]; }
  /** More snow, cm of fresh powder. Call it as often as you like. */ fall(cm: number) { this.snowed += cm; }
  /** Melts this many cm away everywhere. */ thaw(cm: number) { for (const c of this.coats.values()) c.skin.layers.forEach((L, q) => { for (let k = 0; k < L.snow.length; k++) if (L.snow[k]) L.snow[k] = Math.max(0, L.snow[k] - cm); this.weigh(c, q); }); }
  /** More ice, mm: freezing rain or frost. */ freeze(mm: number) { this.iced += mm; }
  /** Average snow on the skin that looks up, cm. With `part` only on that layer, such as 'left wing'. */ depth(id: string, part?: string) { return this.mean(id, 'deep', part); }
  /** The same for ice, mm. */ ice(id: string, part?: string) { return this.mean(id, 'glaze', part); }
  /** Take everything off, or off one part. */
  clear(id: string, part?: string) { const c = this.coats.get(id); c?.skin.layers.forEach((L, q) => { if (part && L.surf.name !== part) return; L.snow.fill(0); L.ice.fill(0); this.weigh(c, q); }); }
  private mean(id: string, what: 'deep' | 'glaze', part?: string) { const c = this.coats.get(id); if (!c) return 0; let s = 0, a = 0; c.skin.layers.forEach((L, q) => { if (part ? L.surf.name !== part : L.surf.kind === 'fin') return; s += c[what][q] * c.area[q]; a += c.area[q]; }); return a ? s / a : 0; }
  /** The least covered of wings and tail, cm: nothing as soon as one part has been cleaned. */ least(id: string) { const c = this.coats.get(id); let m = Infinity; c?.skin.layers.forEach((L, q) => { if (L.surf.kind === 'wing' || L.surf.kind === 'tail') m = Math.min(m, c.deep[q]); }); return Number.isFinite(m) ? m : 0; }
  private weigh(c: Coat, q: number) { const L = c.skin.layers[q], a = L.surf.area; let s = 0, i = 0, n = 0; for (let k = 0; k < a.length; k++) { const w = a[k] * lies(L, k); if (!w) continue; s += L.snow[k] * w; i += L.ice[k] * w; n += w; } c.deep[q] = n ? s / n : 0; c.glaze[q] = n ? i / n : 0; c.area[q] = n; }

  /** Once a frame. One part of each aircraft at a time, so it costs next to nothing. */
  step() {
    for (const c of this.coats.values()) {
      const q = c.next = (c.next + 1) % c.skin.layers.length, L = c.skin.layers[q], cm = this.snowed - c.snow[q], mm = this.iced - c.ice[q]; c.snow[q] = this.snowed; c.ice[q] = this.iced;
      if (c.out && (cm > 0 || mm > 0)) for (let k = 0; k < L.snow.length; k++) { const l = lies(L, k); if (!l) continue; if (cm > 0 && L.snow[k] < MOST * l) L.snow[k] += cm * l * L.wear[k]; if (mm > 0) L.ice[k] += mm * l; }
      this.weigh(c, q); c.mesh?.draw(q);
    }
  }
  /**
   * The aircraft was jerked: `g` is how hard, in g. Loose snow slides off in slabs, more of it the deeper it lies. Returns where, in the
   * aircraft's own frame, with the m3 that came down.
   */
  shake(id: string, g: number, dice = Math.random): { x: number; y: number; z: number; volume: number }[] {
    const c = this.coats.get(id), out: { x: number; y: number; z: number; volume: number }[] = []; if (!c || g < 0.12) return out;
    c.skin.layers.forEach((L, q) => { if (L.surf.kind === 'fin' || c.deep[q] < 3) return; const s = L.surf, chance = clamp((g - 0.1) * c.deep[q] / 40, 0, 0.35), go = new Map<number, [number, number, number, number, number]>(); for (let p = 0; p < s.patches; p++) if (dice() < chance) go.set(p, [0, 0, 0, 0, 0]); if (!go.size) return;
      for (let k = 0; k < L.snow.length; k++) { const e = go.get(s.patch[k]); if (!e || L.snow[k] < 1.5 || !s.area[k]) continue; const v = (L.snow[k] - 1) / 100 * s.area[k]; L.snow[k] = 1; e[0] += s.pos[k * 3]; e[1] += s.pos[k * 3 + 1]; e[2] += s.pos[k * 3 + 2]; e[3]++; e[4] += v; } for (const e of go.values()) if (e[3]) out.push({ x: e[0] / e[3], y: e[1] / e[3], z: e[2] / e[3], volume: e[4] }); this.weigh(c, q); });
    return out;
  }
  /** The drawing of one aircraft's snow, to hang on its model. Made on first use. Hide it to draw the skin some other way. */
  mesh(id: string): THREE.Mesh | null { const c = this.coats.get(id); if (!c) return null; if (!c.mesh) c.mesh = new SnowCoat(c.skin.layers); return c.mesh.mesh; }
  /** Models are thrown away with every change of machine; the snow stays. */ undraw() { for (const c of this.coats.values()) { c.mesh?.mesh.geometry.dispose(); c.mesh = null; } }
}

/** One material for all: snow with a soft, lumpy surface that breaks up into patches where it is thin. */
let stuff: THREE.MeshStandardMaterial | null = null;
function snowy() {
  if (stuff) return stuff; const m = stuff = new THREE.MeshStandardMaterial({ name: 'snow on aircraft', color: '#fff', roughness: 0.94 }); m.userData.bare = true; m.customProgramCacheKey = () => 'snow-coat';
  m.onBeforeCompile = p => {
    p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute float deep; varying float cD; varying vec3 cP;').replace('#include <begin_vertex>', '#include <begin_vertex>\ncD = deep; cP = position;');
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>
      varying float cD; varying vec3 cP; float s1(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.); }
      float s2(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(s1(i), s1(i + vec2(1., 0.)), f.x), mix(s1(i + vec2(0., 1.)), s1(i + 1.), f.x), f.y); }`)
      .replace('#include <color_fragment>', `vec2 q = cP.xz + 40.; float a = s2(q * 3.1), b = s2(q * 13. + 7.), lump = a * .6 + b * .4; if (cD < .35 + lump * 1.5) discard; diffuseColor.rgb = vec3(.80, .85, .91) * (.93 + .12 * lump);`)
      .replace('#include <normal_fragment_maps>', '{ float far = smoothstep(26., 8., vViewPosition.z); vec2 g = vec2(s2(q * 13. + vec2(7.3, 7.)) - b, s2(q * 13. + vec2(7., 7.3)) - b) * .32 * far; normal = normalize(normal + (viewMatrix * vec4(-g.x, 0., -g.y, 0.)).xyz); }');
  };
  return m;
}
/** The snow of one aircraft as one mesh. Every part is a grid of its own, lifted off the skin by what lies there, with round edges. */
class SnowCoat {
  readonly mesh: THREE.Mesh; private parts: { L: Layer; from: number; is: number[]; js: number[]; sum: number }[] = []; private pos: THREE.BufferAttribute; private nor: THREE.BufferAttribute; private deep: THREE.BufferAttribute; private h = new Float32Array(1); private ready = false;
  constructor(layers: Layer[]) {
    const cut = (n: number) => { const a: number[] = []; for (let i = 0; i < n - 1; i += STEP) a.push(i); a.push(n - 1); return a; }, idx: number[] = []; let n = 0, most = 0;
    for (const L of layers) { const s = L.surf, is = cut(s.nu), js = cut(s.nv), w = is.length; this.parts.push({ L, from: n, is, js, sum: -1 }); if (s.kind !== 'fin') { // Which way round the corners go: outwards is up.
        const at = (i: number, j: number) => { const k = (j * s.nu + i) * 3; return new THREE.Vector3(s.pos[k], s.pos[k + 1], s.pos[k + 2]); }, mi = s.nu >> 1, mj = s.nv >> 1, a = at(mi, mj), k = (mj * s.nu + mi) * 3, flip = at(mi + 1, mj).sub(a).cross(at(mi, mj + 1).sub(a)).dot(new THREE.Vector3(s.nor[k], s.nor[k + 1], s.nor[k + 2])) < 0;
        for (let j = 0; j < js.length - 1; j++) for (let i = 0; i < w - 1; i++) { const p = n + j * w + i, q = [p, p + 1, p + w, p + w + 1]; if (flip) idx.push(q[0], q[2], q[1], q[1], q[2], q[3]); else idx.push(q[0], q[1], q[2], q[1], q[3], q[2]); } }
      n += w * js.length; most = Math.max(most, w * js.length); }
    this.h = new Float32Array(most); const g = new THREE.BufferGeometry(), mk = (k: number) => new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos = mk(3)); g.setAttribute('normal', this.nor = mk(3)); g.setAttribute('deep', this.deep = mk(1)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, snowy()); this.mesh.name = 'snow'; this.mesh.receiveShadow = true; this.mesh.userData.moves = true; this.parts.forEach((_, q) => this.draw(q)); g.computeBoundingSphere(); g.boundingSphere!.radius += 0.4; this.ready = true;
  }
  /** Lay one part again, if its snow has changed. */
  draw(q: number) {
    const P = this.parts[q], { L, is, js, from } = P, s = L.surf, w = is.length, d = js.length, H = this.h, S = L.snow; if (s.kind === 'fin') return; let sum = 0; for (let k = 0; k < S.length; k++) sum += S[k] * (1 + (k & 7)); if (Math.abs(sum - P.sum) < 0.004 * Math.max(40, S.length)) return; P.sum = sum;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { let v = 0; if (i && j && i < w - 1 && j < d - 1) { const k = js[j] * s.nu + is[i]; v = (S[k] * 2 + S[k - 1] + S[k + 1] + S[k - s.nu] + S[k + s.nu]) / 6; } H[j * w + i] = v; }
    const p = this.pos.array as Float32Array, n = this.nor.array as Float32Array, e = this.deep.array as Float32Array;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const v = H[j * w + i], k = (js[j] * s.nu + is[i]) * 3, o = (from + j * w + i) * 3, up = 0.65, rise = v / 100 + (v > 0.2 ? 0.006 : -0.01); /* Snow stands up, whatever the skin does under it. */ p[o] = s.pos[k] + s.nor[k] * rise * (1 - up); p[o + 1] = s.pos[k + 1] + (s.nor[k + 1] * (1 - up) + up) * rise; p[o + 2] = s.pos[k + 2] + s.nor[k + 2] * rise * (1 - up); e[o / 3] = v; }
    const at = (i: number, j: number) => (from + clamp(j, 0, d - 1) * w + clamp(i, 0, w - 1)) * 3;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const a = at(i - 1, j), b = at(i + 1, j), c = at(i, j - 1), f = at(i, j + 1), ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[f] - p[c], vy = p[f + 1] - p[c + 1], vz = p[f + 2] - p[c + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const k = (js[j] * s.nu + is[i]) * 3, l = (Math.hypot(x, y, z) || 1) * (x * s.nor[k] + y * s.nor[k + 1] + z * s.nor[k + 2] < 0 ? -1 : 1), o = at(i, j); x /= l; y /= l; z /= l; n[o] = x; n[o + 1] = y; n[o + 2] = z; }
    if (this.ready) for (const a of [this.pos, this.nor, this.deep]) { a.addUpdateRange(from * a.itemSize, w * d * a.itemSize); a.needsUpdate = true; }
  }
}
