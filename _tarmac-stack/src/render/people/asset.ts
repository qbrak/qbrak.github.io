import * as THREE from 'three';

/** Everyone at Jacob's, in the order they stand in the line-up. Shapes and pictures are baked by tools/people. */
export const NAMES = ['marlene', 'dot', 'walt', 'lou', 'cody', 'roz', 'vance', 'merle', 'neil', 'dartin'] as const;
export type Name = (typeof NAMES)[number];
/** Everybody who has a figure. The woman at the front desk stays in her room and is not in the line-up. */ export type Body = Name | 'reception' | `${Name}-winter` | `${Name}-rain`;
/** Everybody who has a winter coat. Dot stays indoors. */ export const COATS: readonly Name[] = ['marlene', 'walt', 'lou', 'cody', 'roz', 'vance', 'merle', 'neil', 'dartin'];
/** Those with a rain jacket: the line crew that works outside. */ export const JACKETS: readonly Name[] = ['lou', 'cody', 'roz'];
export interface PersonBone { name: string; parent: number; head: [number, number, number] }
export interface PersonAsset { rig: PersonBone[]; morphs: string[]; /** Left eye at rest. */ eye: [number, number, number]; palm: Record<'L' | 'R', [number, number, number]>; tall: number; /** Close, across the ramp, far off. They share their corners; only the first has a face that moves. */ levels: THREE.BufferGeometry[]; mat: THREE.MeshStandardMaterial; pictures: Pictures }
type Run = [at: number, length: number];
interface Head { rig: PersonBone[]; morphs: string[]; eye: [number, number, number]; palm: PersonAsset['palm']; tall: number; n: number; P: Run; N: Run; U: Run; J: Run; W: Run; L: Run[]; M: Record<string, { i: Run; p: Run; n: Run }> }

interface Packed { head: unknown; data: string; map: string; normal: string; /** The full pictures, where the others are half as wide. */ fine?: [string, string] }
/** The woman at the front desk is a part of the game. The others are files beside the page, so nobody waits for people who are not on the ramp today. */
const fetched = async (n: Body): Promise<Packed> => { if (n === 'reception') return import('./reception-data.ts'); const at = `people/${n}`, res = await fetch(`${at}.json`); if (!res.ok) throw new Error(`${n}: ${res.status}`); return { ...((await res.json()) as { head: unknown; data: string }), map: `${at}-s.webp`, normal: `${at}N-s.webp`, fine: [`${at}.webp`, `${at}N.webp`] }; };
const got = new Map<Body, Promise<PersonAsset>>(), ready = new Map<Body, PersonAsset>();
/** Somebody who has been fetched already, or undefined. */ export const person = (n: Body) => ready.get(n);
/** How many figures of each body there are, so that nobody is taken away while they are being drawn. */ const used = new Map<Body, number>();
export const using = (n: Body, d: 1 | -1) => { used.set(n, (used.get(n) ?? 0) + d); if (!used.get(n)) ready.get(n)?.pictures.rest(); };
/** Gives back the pictures and shapes of everybody who has no figure now and is not wanted. Each takes about 3 MB on the graphics chip, and 12 MB more close by. */
export function letGo(keep: readonly Body[]) { for (const [n, a] of ready) if (!used.get(n) && !keep.includes(n) && n !== 'reception') { ready.delete(n); got.delete(n); for (const g of a.levels) g.dispose(); a.pictures.dispose(); a.mat.dispose(); } }
/** Fetches a person once. */
export function loadPerson(n: Body) {
  let p = got.get(n); if (!p) { p = unpack(n).then(a => { ready.set(n, a); return a; }); p.catch(() => got.delete(n)); got.set(n, p); } return p;
}
/** Puts pictures on the graphics chip ahead of their first use, one a frame, because a phone stands still for each. The game sets it; without it they go when they are first drawn. */ export const chip: { send(t: readonly THREE.Texture[]): Promise<void> } = { send: () => Promise.resolve() };
/** Within this distance somebody wears the full pictures, and past the second one they go back to the small ones. Further off a phone's screen cannot show the difference. */ export const SHARP = 6, SOFT = 8;
/** What somebody looks like: small pictures that always stay, and full ones four times as big that come when somebody is near and go again. */
class Pictures {
  readonly mats = new Set<THREE.MeshStandardMaterial>(); private full: [THREE.Texture, THREE.Texture] | null = null; private coming: Promise<void> | null = null; private gone = false; private last = 0;
  constructor(private small: [THREE.Texture, THREE.Texture], private urls?: [string, string]) {}
  private wear([map, normal]: [THREE.Texture, THREE.Texture]) { for (const m of this.mats) { m.map = map; m.normalMap = normal; } }
  /** Their distance to the camera. More than one figure can share the pictures, so the nearest counts. */
  seen(far: number) { if (!this.urls) return; const now = performance.now(); if (far < SHARP) { this.last = now; void this.sharp(); } else if (far < SOFT) this.last = now; else if (this.full && now - this.last > 3000) this.blur(); }
  /** Gets the full pictures. Resolves without them when they cannot be had. */
  sharp(): Promise<void> {
    const u = this.urls; if (!u || this.full) return Promise.resolve(); this.last = performance.now();
    return this.coming ??= Promise.all([picture(u[0]), picture(u[1])]).then(async ([m, n]) => { m.colorSpace = THREE.SRGBColorSpace; if (!this.gone) await chip.send([m, n]); if (this.gone) { m.dispose(); n.dispose(); return; } this.wear(this.full = [m, n]); }, () => { this.urls = undefined; }).finally(() => { this.coming = null; });
  }
  private blur() { const f = this.full; if (!f) return; this.full = null; this.wear(this.small); for (const t of f) t.dispose(); }
  /** Nobody wears them now. Small ones are kept in the computer's memory only, and go back to the graphics chip when somebody comes. */
  rest() { this.blur(); for (const t of this.small) t.dispose(); }
  now() { return this.full ?? this.small; }
  dispose() { this.gone = true; this.rest(); }
}
async function picture(url: string) { const im = new Image(); im.src = url; await im.decode(); const t = new THREE.Texture(im); t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; return t; }

/** The baked shoes hang two thirds on the shin, so a heel would smear along the ground with every step. Here they go on to the foot: the front bends with the toes, and only what is above the ankle follows the shin. Shoes are known by their corner of the picture. */
export function laces(P: ArrayLike<number>, uv: ArrayLike<number>, J: Uint8Array | number[], W: Uint8Array | number[], rig: PersonBone[], rows: number) {
  const id = (n: string) => rig.findIndex(r => r.name === n), soft = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, legs = (['R', 'L'] as const).map(s => ({ foot: id('foot' + s), toe: id('toe' + s), shin: id('shin' + s) }));
  for (let i = 0; i < P.length / 3; i++) {
    const u = uv[i * 2] * 1024, v = uv[i * 2 + 1] * rows; if (u < 640 || u > 768 || v < 1216 || v > 1344) continue; const { foot, toe, shin } = legs[P[i * 3 + 2] > 0 ? 0 : 1], F = rig[foot].head, T = rig[toe].head, dx = T[0] - F[0], dz = T[2] - F[2], l = Math.hypot(dx, dz), along = ((P[i * 3] - F[0]) * dx + (P[i * 3 + 2] - F[2]) * dz) / l, up = soft(F[1] + 0.01, F[1] + 0.09, P[i * 3 + 1]), front = (1 - up) * soft(l - 0.03, l + 0.02, along);
    const a = Math.round(up * 255), b = Math.round(front * 255), k = i * 4; J[k] = shin; J[k + 1] = toe; J[k + 2] = J[k + 3] = foot; W[k] = a; W[k + 1] = b; W[k + 2] = 255 - a - b; W[k + 3] = 0;
  }
}
async function unpack(name: Body): Promise<PersonAsset> {
  const from = await fetched(name), [map, normal] = await Promise.all([picture(from.map), picture(from.normal)]), h = from.head as unknown as Head, { data } = from, s = atob(data), raw = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) raw[i] = s.charCodeAt(i); const b = raw.buffer, n = h.n;
  const near = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), q = new Int16Array(b, h.P[0], n * 3), nor = new Float32Array(n * 3), qn = new Int8Array(b, h.N[0], n * 3); for (let i = 0; i < n * 3; i++) { pos[i] = q[i] * 2.2 / 32767; nor[i] = qn[i] / 127; }
  near.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3)).setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, h.U[0], n * 2), 2, true)).setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(b, h.J[0], n * 4), 4)).setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(b, h.W[0], n * 4), 4, true));
  laces(pos, Float32Array.from(new Uint16Array(b, h.U[0], n * 2), v => v / 65535), near.getAttribute('skinIndex').array as Uint8Array, near.getAttribute('skinWeight').array as Uint8Array, h.rig, (map.image as HTMLImageElement).height * 1024 / (map.image as HTMLImageElement).width);
  const levels = h.L.map((l, i) => { const g = i ? new THREE.BufferGeometry() : near; if (i) for (const [k, a] of Object.entries(near.attributes)) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, l[0], l[1]), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.5); return g; });
  const mp: THREE.BufferAttribute[] = [], mn: THREE.BufferAttribute[] = [];
  for (const k of h.morphs) { const p = new Float32Array(n * 3), o = new Float32Array(n * 3), m = h.M[k], i = new Uint16Array(b, m.i[0], m.i[1]), dp = new Int16Array(b, m.p[0], m.p[1]), dn = new Int8Array(b, m.n[0], m.n[1]); for (let j = 0; j < i.length; j++) for (let c = 0; c < 3; c++) { p[i[j] * 3 + c] = dp[j * 3 + c] * 0.1 / 32767; o[i[j] * 3 + c] = dn[j * 3 + c] / 63; } mp.push(new THREE.BufferAttribute(p, 3)); mn.push(new THREE.BufferAttribute(o, 3)); }
  near.morphAttributes.position = mp; near.morphAttributes.normal = mn; near.morphTargetsRelative = true;
  map.colorSpace = THREE.SRGBColorSpace; const pictures = new Pictures([map, normal], from.fine), mat = material(map, normal); pictures.mats.add(mat); return { rig: h.rig, morphs: h.morphs, eye: h.eye, palm: h.palm, tall: h.tall, levels, mat, pictures };
}

/** Shapes without a body, near and far, that need the same shaders as everybody. Drawn once while the game loads, so that nobody's first step on to the ramp has to wait for them. Never thrown away, or the shaders would go too. */
export function standIns() {
  const dot = (v: number[]) => { const t = new THREE.DataTexture(new Uint8Array(v), 1, 1); t.needsUpdate = true; return t; }, map = dot([128, 128, 128, 255]), mat = material(map, dot([128, 128, 200, 255])), root = new THREE.Group(), bone = new THREE.Bone(), sk = new THREE.Skeleton([bone]); map.colorSpace = THREE.SRGBColorSpace; root.add(bone);
  for (const near of [true, false]) {
    const g = new THREE.BufferGeometry(), zero = () => new THREE.BufferAttribute(new Float32Array(9), 3); g.setAttribute('position', zero()).setAttribute('normal', zero()).setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(6), 2, true)).setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(12), 4)).setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(12), 4, true));
    if (near) { g.morphAttributes.position = Array.from({ length: FACES }, zero); g.morphAttributes.normal = Array.from({ length: FACES }, zero); g.morphTargetsRelative = true; } const m = new THREE.SkinnedMesh(g, mat); m.bind(sk, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; root.add(m);
  }
  // And the plain things people bring: the spare tug and the fuel hose, and the chair, which is seen from both sides.
  for (const m of [new THREE.MeshStandardMaterial({ vertexColors: true }), new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide })]) { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(9), 3)); const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; root.add(q); }
  return root;
}
/** How many ways a face can move. The shaders depend on it. */ export const FACES = 7;

/** The light in a room of the main building, shared with its walls. `window` points from the person to it. */
export interface RoomLight { lamp: { value: number }; sky: { value: THREE.Color }; window: THREE.Vector3; /** Adds the soft light that comes back from walls and counter, 0 to 1. For a face that is looked at from close by. */ soft?: number }
/** The same person, lit by a room instead of the sun. */ export const inside = (a: PersonAsset, room: RoomLight) => { const m = material(...a.pictures.now(), room); a.pictures.mats.add(m); m.addEventListener('dispose', () => a.pictures.mats.delete(m)); return m; };
/**
 * One material for skin, cloth, hair and eyes. The second picture holds the slope of the surface in red and green and the
 * roughness in blue. Skin lies in the top 832 rows of the first, and light bleeds a little way past the edge of shade on it.
 */
function material(map: THREE.Texture, normal: THREE.Texture, room?: RoomLight) {
  const m = new THREE.MeshStandardMaterial({ map, normalMap: normal, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 1, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true }), im = map.image as HTMLImageElement, rows = im.height * 1024 / im.width;
  m.customProgramCacheKey = () => (room ? 'person-inside' : 'person'); m.onBeforeCompile = s => {
    s.uniforms.skinEnd = { value: 832 / rows }; const chunk = THREE.ShaderChunk.lights_physical_pars_fragment, at = chunk.indexOf('void RE_Direct_Physical'), from = 'reflectedLight.directDiffuse += irradiance *';
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float skinEnd; vec3 bleed = vec3(0.);')
      .replace('#include <lights_physical_pars_fragment>', at >= 0 && chunk.indexOf(from, at) > 0 ? chunk.slice(0, at) + chunk.slice(at).replace(from, 'reflectedLight.directDiffuse += saturate((vec3(dot(geometryNormal, directLight.direction)) + bleed) / (1. + bleed)) * directLight.color *') : chunk)
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vMapUv.y < skinEnd) bleed = vec3(.34, .13, .07);')
      .replace('#include <roughnessmap_fragment>', 'vec3 slope = texture2D(normalMap, vNormalMapUv).xyz; float roughnessFactor = slope.b;')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = texture2D\([^;]*;/, 'vec3 mapN = vec3(slope.xy * 2. - 1., 0.); mapN.z = sqrt(max(.05, 1. - dot(mapN.xy, mapN.xy)));'));
    if (room) { // The room's light is baked into its walls. Here it is made up again from the same lamps and the same sky: panels above, the window on one side, a little back from the floor.
      s.uniforms.lamp = room.lamp; s.uniforms.sky = room.sky; s.uniforms.pane = { value: room.window }; s.uniforms.gentle = { value: room.soft ?? 0 }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float tall, lap;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntall = position.y; lap = smoothstep(.17, .02, abs(position.z)) * smoothstep(.62, .82, tall) * smoothstep(1.20, 1.06, tall);');
      s.fragmentShader = s.fragmentShader.replace('uniform float skinEnd;', 'uniform float skinEnd, lamp, gentle; uniform vec3 sky, pane; varying float tall, lap;').replace('#include <opaque_fragment>', `vec3 wn = inverseTransformDirection(normal, viewMatrix); float soft = bleed.r, up = wn.y * .5 + .5, win = saturate((dot(wn, pane) + soft) / (1. + soft)), open = mix(.45, 1., smoothstep(.1, 1., tall)) * (1. - mix(.85, .45, gentle) * lap);
        outgoingLight = diffuseColor.rgb * open * ((.10 + .62 * up * up + .12 * win) * lamp * vec3(1.24, 1.28, 1.26) + (.03 + .34 * win) * sky);
        if (gentle > 0.) { vec3 to = normalize(vViewPosition), key = normalize(pane * .55 + vec3(0., .75, 0.) + inverseTransformDirection(to, viewMatrix) * .8); float d = dot(wn, key), k = saturate((d + soft * .8) / (1. + soft * .8)), rim = pow(1. - saturate(dot(normal, to)), 3.), gloss = 1. - slope.b, shine = pow(saturate(dot(normalize(reflect(-to, normal)), normalize((viewMatrix * vec4(key, 0.)).xyz))), mix(6., 60., gloss * gloss));
          vec3 warm = lamp * vec3(1.26, 1.12, .95) + sky * .25; outgoingLight = mix(outgoingLight, diffuseColor.rgb * open * ((.15 + .08 * up + .14 * k * k + .27 * k) * warm + (.03 + .24 * win) * sky) + diffuseColor.rgb * soft * vec3(.09, .02, .01) * (1. - k) * lamp + (shine * gloss * .10 + rim * diffuseColor.rgb * .16) * warm * open, gentle); }
        #include <opaque_fragment>`);
    }
  };
  return m;
}
