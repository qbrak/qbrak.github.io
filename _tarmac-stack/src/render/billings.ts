import * as THREE from 'three';
import { COLOUR, DOTS, FAR, MAP, NEAR } from './billings-data.ts';
import { LitRooms } from './rooms.ts';
import { ParkedPlanes, type Area } from './parked-planes.ts';
import { drawDessna, drawEmblem, drawName } from './sign.ts';
import { Soup, type Cell, type P3 } from './soup.ts';

/**
 * Billings Logan International (KBIL), seen from the ramp at Edwards Jet Center. x is west, z is north, metres.
 * Ground heights, land colour, runways, taxiways, roads and building outlines are real (see billings-data.ts).
 * Estimated: building heights other than the tower, wall colours, where doors are, and everything parked.
 */
export type Look = 'day' | 'sunset';
/** Unit vectors towards the light. Day: 27 degrees up in the south-east, about 10:20 on 8 October, the day of the satellite
 * picture. Sunset: the glow just right of the tower as seen from Edwards, drawn 11 degrees up so that it still rakes the ramp. */
const LIGHT: Record<Look, THREE.Vector3> = { day: new THREE.Vector3(-0.766 * 0.891, 0.454, -0.643 * 0.891).normalize(), sunset: new THREE.Vector3(0.94, 0.2, 0.3).normalize() };
/** Towards the light of the look in use. */ export const SUN = LIGHT.day.clone();
/** 1 at sunset, for every shader that draws sky or stands in it. */ export const DUSK = { value: 0 };
/** Mountains beyond 60 km are drawn this many times taller than they are, because a phone's wide view shrinks them. 1 is true scale. */
export const LIFT = 1.6;
/**
 * Where a job can stand, all Edwards: `ramp` is in front of the workshop at the FBO sign, `east1` and `east2` are the two big
 * hangars at the east end, where the stacking is done. x and z are the middle of the real door. `take` is the real
 * building, known by its floor area, that the game's own hangar replaces.
 */
export const SITES = { ramp: { x: 0, z: -10, take: 1709 }, east1: { x: -272.6, z: -126, take: 2032 }, east2: { x: -332.2, z: -135.4, take: 2102 } };
export type Site = keyof typeof SITES;
/** The airport fence around the line crew's building, as straight runs: the grass strip on its west side, then from the gate east and down to the barriers along the road. */
export const FENCE: [number, number][][] = [[[12.2, -107], [6.6, -107]], [[6.6, -107], [6.6, -134]], [[6.6, -134], [-2.8, -134]], [[-19.95, -134], [-51.5, -134]], [[-51.5, -134], [-51.5, -148]]];
/** Eaves of the line crew's building. */ const CREW_TOP = () => ground(-10.6, -121.8) + 4.6;
/** Level pads the aircraft are towed on. Between and around them the ground takes its real shape. */
const PADS = [{ x0: -125, x1: 150, z0: -125, z1: 215, x: 0, z: 0 }, { x0: -400, x1: -200, z0: -200, z1: 45, x: -300, z: -80 }];
/** The small gate for people in the airport fence, at the southeast corner of the line crew's metal building: middle of the door, which is 1.05 m wide and lies along x. */ export const GATE = { x: -19.2, z: -134 };
/** The line crew's pickups outside it, nose to the building: x and paint. */ export const CREW = [[-6.2, '#e9eae8'], [-10.6, '#8d2a2a'], [-15.2, '#aeb4b8'], [-27.6, '#2b3f5c'], [-31.2, '#f0f0ed']] as const, CREW_Z = -138.2;
/** Metres taken off the grass edge above the town. 0 is the surveyed ground. */ export const BRINK = 7;
/** Area of the painted ground picture. */ const PIC = { x: -500, z: -500, size: 1120, px: 2048 };

const bytes = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const near16 = new Int16Array(bytes(NEAR.y).buffer), far16 = new Int16Array(bytes(FAR.y).buffer);
const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const ring = (g: { r0: number; r1: number; rings: number }, i: number) => g.r0 * (g.r1 / g.r0) ** (i / (g.rings - 1));
/** Height of the ground above the workshop ramp. The pads are level in the game; the real ramp falls about 1 in 75. */
export function ground(x: number, z: number) {
  let y = natural(x, z), free = 1, flat = 0; for (const p of pads()) { const w = Math.min(free, 1 - step(0, 65, Math.hypot(Math.max(0, p.x0 - x, x - p.x1), Math.max(0, p.z0 - z, z - p.z1)))); flat += w * p.y; free -= w; }
  // Past the road the strip before the cliff falls away a little more than it does in life, or the town would hide from a driver's low seat.
  return y * free + flat - BRINK * step(0, 36, -139 + x * 0.19 - z) * step(420, 200, Math.hypot(x + 120, z + 120));
}
let levels: ((typeof PADS)[number] & { y: number })[] | null = null; const pads = () => levels ??= PADS.map((p, i) => ({ ...p, y: i ? natural(p.x, p.z) : 0 }));
function natural(x: number, z: number) {
  const r = Math.max(NEAR.r0, Math.min(NEAR.r1 * 0.999, Math.hypot(x, z))), f = Math.log(r / NEAR.r0) / Math.log(NEAR.r1 / NEAR.r0) * (NEAR.rings - 1), i = Math.floor(f), t = f - i, a = ((Math.atan2(-x, z) / (2 * Math.PI) + 1) % 1) * NEAR.az, j = Math.floor(a), u = a - j, at = (k: number, l: number) => near16[k * NEAR.az + l % NEAR.az];
  return ((at(i, j) * (1 - u) + at(i, j + 1) * u) * (1 - t) + (at(i + 1, j) * (1 - u) + at(i + 1, j + 1) * u) * t) * NEAR.unit;
}

/** Tiling noise: red fine grain, green sealed cracks, blue soft blotches, alpha slab joints. One tile is six slabs of 6.1 m. */
export function detailTexture() {
  const n = 1024, d = new Uint8Array(n * n * 4); let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n); g.lineCap = 'round'; g.strokeStyle = '#fff';
  for (let k = 0; k < 26; k++) { let x = r() * n, y = r() * n, a = r() * 7; g.lineWidth = 1.5 + r() * 2.2; for (let i = 0; i < 14; i++) { const x1 = x + Math.cos(a) * 26, y1 = y + Math.sin(a) * 26; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x1 + ox, y1 + oy); g.stroke(); } x = x1; y = y1; a += (r() - 0.5) * 1.3; } }
  const crack = g.getImageData(0, 0, n, n).data, lat = (m: number) => { const v = Float32Array.from({ length: m * m }, r); return (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j, p = u * u * (3 - 2 * u), q = w * w * (3 - 2 * w), a = (b: number, e: number) => v[(e % m) * m + b % m]; return (a(i, j) * (1 - p) + a(i + 1, j) * p) * (1 - q) + (a(i, j + 1) * (1 - p) + a(i + 1, j + 1) * p) * q; }; };
  const a = lat(8), b = lat(21), e = lat(55), f = lat(256), joint = n / 6;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, u = x / n, v = y / n, jx = Math.abs(((x + joint / 2) % joint) - joint / 2), jy = Math.abs(((y + joint / 2) % joint) - joint / 2); d[i] = 255 * (0.55 * f(u * 256, v * 256) + 0.45 * r()); d[i + 1] = crack[i]; d[i + 2] = 255 * (0.5 * a(u * 8, v * 8) + 0.3 * b(u * 21, v * 21) + 0.2 * e(u * 55, v * 55)); d[i + 3] = 255 * Math.max(0, 1 - Math.min(jx, jy) / 1.8); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return t;
}

/** Sky as the eye sees it, shared by the dome, the haze over distant land and the reflections. Needs `dusk`. */
const SKY = /* glsl */`uniform float dusk;
vec3 skyAt(vec3 n, vec3 s) { float h = max(n.y, 0.);
  if (dusk > .5) { float g = dot(n.xz, s.xz) / (length(n.xz) * length(s.xz) + 1e-4), w = max(g, 0.); vec3 c = mix(vec3(.050,.056,.165), vec3(.018,.020,.075), smoothstep(0., .7, h));
    c += vec3(.135,.026,.085) * smoothstep(-.35, .95, g) * exp(-h * 2.6); c += vec3(.80,.13,.09) * w * w * w * exp(-h * 6.5); c += vec3(1.05,.58,.20) * pow(w, 16.) * exp(-h * 15.); return c + vec3(.8,.72,.5) * pow(w, 60.) * exp(-h * 26.); }
  vec3 c = mix(vec3(.70,.80,.875), vec3(.40,.60,.82), smoothstep(0., .20, h)); c = mix(c, vec3(.13,.31,.60), smoothstep(.12, .85, h)); float a = max(dot(n, s), 0.); return c + vec3(1.,.80,.55) * (pow(a, 6.) * .13 + pow(a, 60.) * .22); }`;
/** The same sky with its clouds: thin streaks by day, a broken sheet lit from below at sunset. `n` is the tiling noise. */
const CLOUDS = /* glsl */`
vec3 cloudsAt(vec3 v, vec3 s, sampler2D n, float t) { vec3 c = skyAt(v, s); vec2 p = v.xz / (v.y + .09) + t * .0006; float a = texture2D(n, p * vec2(.045, .13) + .3).b, b = texture2D(n, p * vec2(.11, .31) + .7).b, e = texture2D(n, p * vec2(.35, .8)).b, m = a * .55 + b * .3 + e * .15;
  if (dusk > .5) { float g = dot(v.xz, s.xz) / (length(v.xz) * length(s.xz) + 1e-4), w = smoothstep(-.15, 1., g), k = smoothstep(.36, .66, m) * smoothstep(.02, .10, v.y); vec3 hot = mix(vec3(.62,.07,.09), vec3(1.,.30,.09), smoothstep(.45, .75, b * .6 + e * .4)); vec3 q = mix(vec3(.040,.036,.085), hot, w * w * exp(-v.y * 1.9)); return mix(c, q, k * .82); }
  return mix(c, vec3(.97,.97,.96), smoothstep(.50, .84, m + .03) * smoothstep(.015, .16, v.y) * .75); }`;
/** The sunset clouds again for the wet ground, where ripples hide the finest layer: one texture read in place of three. */
const PUDDLE = CLOUDS.replace('cloudsAt', 'cloudsNear').replace(/float a = texture2D.*?, m = [^;]*;/, 'float b = texture2D(n, p * vec2(.045, .13) + .3).b, e = b, m = b;');
/** Most lamps that can draw a streak on the wet ramp. */ const STREAKS = 12; /** Most buildings that the wet ramp mirrors. */ const WALLS = 5;
/** Upright box round a building, in world metres. `open` is a lit doorway in its north face. */
export interface Mirrored { x0: number; z0: number; x1: number; z1: number; h: number; open?: boolean }

/** The six-sided or simpler outline of a mapped building, as points. */
const outline = (b: number[]) => { const o: { x: number; z: number }[] = []; for (let i = 1; i < b.length; i += 2) o.push({ x: b[i], z: b[i + 1] }); return o; };
const pairs = (a: number[], from = 0) => { const o: [number, number][] = []; for (let i = from; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
const bounds = (o: { x: number; z: number }[]) => ({ x0: Math.min(...o.map(p => p.x)), x1: Math.max(...o.map(p => p.x)), z0: Math.min(...o.map(p => p.z)), z1: Math.max(...o.map(p => p.z)) });
/** Tower base, a mapped building beside the terminal. The FAA diagram puts the top at 3707 ft. */ const TOWER = { x: 686, z: 48, h: 37 };
const heightOf = (area: number, b: ReturnType<typeof bounds>) => area > 10000 ? 13 : area === 1157 ? 7.6 : b.x0 > 660 && b.x1 < 710 ? 8 : area > 1500 ? 10.5 : area > 600 ? 8.5 : 5;

/** Terminal windows after dark, laid out like the wall picture. */
function litWindows() { const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 256); for (let i = 0; i < 11; i++) { const y = g.createLinearGradient(0, 70, 0, 215); y.addColorStop(0, i % 4 === 2 ? '#3a2c18' : '#8a6a3c'); y.addColorStop(1, i % 3 ? '#d9a860' : '#6f5836'); g.fillStyle = y; g.fillRect(658 + i * 32, 74, 28, 138); } for (const [x, a, b] of [[1010, '#8a6048', '#e6b26a'], [1017, '#33202c', '#5a3a35']] as const) { const y = g.createLinearGradient(0, 0, 0, 256); y.addColorStop(0, a); y.addColorStop(1, b); g.fillStyle = y; g.fillRect(x, 0, 7, 256); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

/** The letters standing on the roof of the main building on their frame, the emblem on its wall and the small sign on the wing. */
function signs() {
  const c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = e.width = 1024; c.height = e.height = 512; const g = c.getContext('2d')!, l = e.getContext('2d')!;
  // The name, then the same letters darker for their sides, then the emblem and the line crew's sign.
  drawName(g, 14, 200, 996, '#25483b'); const board = (q: CanvasRenderingContext2D, on: boolean) => { drawEmblem(q, 128, 384, 126); q.fillStyle = on ? '#1a1410' : '#23262a'; q.fillRect(300, 280, 420, 110); drawEmblem(q, 352, 335, 42); drawEmblem(q, 668, 335, 42); q.fillStyle = '#e59a4a'; q.font = 'bold 74px Georgia, serif'; q.textAlign = 'center'; q.fillText('LINE', 510, 361, 200); }; board(g, false); l.fillStyle = '#000'; l.fillRect(0, 0, 1024, 512); board(l, true); g.fillStyle = '#5d6567'; g.fillRect(900, 400, 40, 40);
  const tex = (q: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(q); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }, w = 8.2, y = 8.0, x = -8.2, z = -15.3, s = new Soup([0.898, 0.18, 0.898, 0.18]), quad = (x0: number, x1: number, y0: number, y1: number, d: number, col: string, u: Cell) => s.quad([x0, y0, d], [x1, y0, d], [x1, y1, d], [x0, y1, d], col, u);
  for (let i = 0; i < 5; i++) quad(x - w / 2, x + w / 2, y, y + w * 0.24, z + i * 0.045, i === 4 ? '#fff' : '#8a8f8c', [0, 0.52, 1, 1]);
  const bar = (a: P3, b: P3, t = 0.03) => s.quad([a[0] - t, a[1], a[2]], [a[0] + t, a[1], a[2]], [b[0] + t, b[1], b[2]], [b[0] - t, b[1], b[2]], '#fff'); for (let i = 0; i <= 8; i++) { const v = x - w / 2 + 0.3 + (w - 0.6) * i / 8; bar([v, 7.3, z - 0.05], [v, 8.5, z - 0.05]); if (i < 8 && i % 2 === 0) bar([v, 7.4, z - 0.06], [v + 0.95, 8.4, z - 0.06]); if (i % 4 === 0) bar([v, 7.2, z - 1.6], [v, 9.2, z - 0.06]); } s.box(x - w / 2 + 0.2, 8.08, z - 0.1, x + w / 2 - 0.2, 8.14, z - 0.06, '#fff');
  const ex = -20.66, ey = 4.45, r = 1.34; quad(ex - r, ex + r, ey - r, ey + r, -14.5, '#fff', [0, 0, 0.25, 0.5]); { const d = -24.9, q = 1.1, X = 7.92; s.quad([X, 3 - q, d + q], [X, 3 - q, d - q], [X, 3 + q, d - q], [X, 3 + q, d + q], '#fff', [0, 0, 0.25, 0.5]); } quad(-26.3 - 0.95, -26.3 + 0.95, 2.72, 3.22, -14.6, '#fff', [301 / 1024, 123 / 512, 719 / 1024, 231 / 512]);
  const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.9, envMapIntensity: 0.4, side: THREE.DoubleSide, transparent: true, alphaTest: 0.35, vertexColors: true, emissive: '#fff', emissiveMap: tex(e), emissiveIntensity: 0 })); m.onBeforeRender = () => { m.material.emissiveIntensity = DUSK.value * 0.85; }; return m;
}

export class Airfield {
  readonly root = new THREE.Group(); private dome: THREE.Mesh; private far = new THREE.Group(); private owned = new Map<number, THREE.Mesh>(); readonly parked = new ParkedPlanes(ground); private rooms = new LitRooms(); private paper = document.createElement('canvas'); private pic = new THREE.CanvasTexture(this.paper); private drawn = -1; readonly detail = detailTexture(); private time = { value: 0 };
  /** What only shows at sunset: lamps, lit doors. */ private night = new THREE.Group(); /** The wet-ground code is compiled in only when it is wet. */ private ground!: THREE.MeshStandardMaterial; private wall!: THREE.MeshStandardMaterial; private lampAt = { value: Array.from({ length: STREAKS }, () => new THREE.Vector4()) }; /** Mirrored lamps as the camera sees them: direction, and how narrow the streak is. The same for every pixel, so worked out here once a frame. */ private lampDir = { value: Array.from({ length: STREAKS }, () => new THREE.Vector4()) }; /** Footprints of the buildings in the mirror, and their height with 1 for an open lit door. */ private wallAt = { value: Array.from({ length: WALLS }, () => new THREE.Vector4()) }; private wallTop = { value: Array.from({ length: WALLS }, () => new THREE.Vector2()) }; private near: (Mirrored & { take: number })[] = []; private lampCol = { value: Array.from({ length: STREAKS }, () => new THREE.Color(0)) }; private streaks: { x: number; y: number; z: number; c: string; w: number }[] = [];
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene) {
    const sun = { value: SUN }, tex = new THREE.Texture(), img = new Image(); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = THREE.RepeatWrapping; tex.flipY = false; tex.anisotropy = 4; img.onload = () => { tex.image = img; tex.needsUpdate = true; }; img.src = `data:image/webp;base64,${COLOUR.webp}`;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { s: sun, n: { value: this.detail }, t: this.time, dusk: DUSK }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.999999;}', fragmentShader: `varying vec3 d;uniform vec3 s;uniform sampler2D n;uniform float t;${SKY}${CLOUDS}
      void main(){ vec3 v=normalize(d); vec3 c=v.y<0.?mix(skyAt(v,s),mix(vec3(.36,.31,.25),vec3(.030,.024,.040),dusk),smoothstep(0.,-.12,v.y)):cloudsAt(v,s,n,t);
        c+=vec3(1.,.93,.8)*pow(max(dot(v,s),0.),1800.)*3.*(1.-dusk); gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`.replace('#include <colorspace_fragment>', '\n#include <colorspace_fragment>\n') })); /* Sky and distant land come after everything near, so hidden pixels cost nothing. */ this.dome.renderOrder = 2; this.dome.frustumCulled = false; this.dome.name = 'sky';
    // Reflections and fill light come from this same sky, not from a studio.
    scene.add(this.dome);
    this.land(tex, sun); this.root.add(this.far); this.buildings(); this.lines(); this.ramp(); this.dots(); this.lights(); this.root.add(this.rooms.mesh); scene.add(this.root); this.look('day');
  }
  private skies = new Map<Look, THREE.Texture>(); private now: Look | null = null;
  /** Change the time of day. Reflections and fill light are taken from the new sky the first time it is used. */
  look(l: Look) {
    if (l === this.now) return; this.now = l; SUN.copy(LIGHT[l]); DUSK.value = l === 'sunset' ? 1 : 0; this.night.visible = l === 'sunset'; this.wall.emissiveIntensity = DUSK.value; this.ground.defines = l === 'sunset' ? { ...this.ground.defines, WET: '' } : { STANDARD: '' }; this.ground.needsUpdate = true; this.drawn = -1; this.parked.look(SUN, l === 'sunset'); this.rooms.look(l === 'sunset');
    let t = this.skies.get(l); if (!t) { const pm = new THREE.PMREMGenerator(this.renderer), box = new THREE.Scene(); this.dome.position.set(0, 0, 0); box.add(this.dome); t = pm.fromScene(box, 0.02, 0.1, 100).texture; pm.dispose(); this.scene.add(this.dome); this.skies.set(l, t); } this.scene.environment = t;
  }
  /** Put the job at a site: `z` slides it further back, and `hangar` means the game draws its own building there. Parked planes keep out of the `busy` ground, given in the job's coordinates. */
  place(site: Site, z: number, hangar: boolean, flood: THREE.Vector3, busy: Area[] = [], hall: Mirrored | null = null) { const q = SITES[site]; this.root.position.set(-q.x, -ground(q.x, q.z + 60), z - 10 - q.z); for (const [k, m] of this.owned) m.visible = !hangar || q.take !== k; const gone = hangar ? q.take : 0; if (gone !== this.drawn) { this.picture(gone); this.pic.needsUpdate = true; } { const { x, z: d } = this.root.position; this.parked.clear(busy.map(a => ({ x0: a.x0 - x, x1: a.x1 - x, z0: a.z0 - d, z1: a.z1 - d })), site === 'ramp' ? [] : ['east'], Math.round(busy.reduce((v, a) => v + a.x1 - a.z0, 0))); }
    { const o = this.root.position, away = (b: Mirrored) => Math.hypot(Math.max(b.x0, -b.x1, 0), Math.max(b.z0, -b.z1, 0)), all: Mirrored[] = this.near.filter(b => !hangar || b.take !== q.take).map(b => ({ ...b, x0: b.x0 + o.x, x1: b.x1 + o.x, z0: b.z0 + o.z, z1: b.z1 + o.z, h: b.h + o.y })).sort((a, b) => away(a) - away(b)); if (hall) all.unshift(hall); this.wallAt.value.forEach((v, i) => { const b = all[i]; if (b) v.set(b.x0, b.z0, b.x1, b.z1); this.wallTop.value[i].set(b?.h ?? 0, b?.open ? 1 : 0); }); }
    // The nearest lamps leave a streak on the wet ground. The first is the floodlight over the work.
    const o = this.root.position, all = this.streaks.map(l => ({ ...l, x: l.x + o.x, y: l.y + o.y, z: l.z + o.z })).sort((a, b) => Math.hypot(a.x, a.z) / a.w - Math.hypot(b.x, b.z) / b.w); all.unshift({ x: flood.x, y: flood.y, z: flood.z, c: '#eaf4ff', w: 1.6 }); for (let i = 0; i < STREAKS; i++) { const l = all[i]; this.lampAt.value[i].set(l.x, l.y, l.z, l.w); this.lampCol.value[i].set(l.c).multiplyScalar(Math.min(1, l.w)); } }
  /** Parts that this job cannot show: lamps by day, and the real building that the game's own hangar stands in for. */
  get idle(): THREE.Object3D[] { return [...(this.night.visible ? [] : [this.night]), ...[...this.owned.values()].filter(m => !m.visible)]; }
  update(camera: THREE.Camera, time: number) { const p = camera.position; this.dome.position.copy(p); this.time.value = time; if (DUSK.value) this.lampAt.value.forEach((l, i) => { const x = l.x - p.x, y = -l.y - p.y, z = l.z - p.z, far = Math.hypot(x, y, z); this.lampDir.value[i].set(x / far, y / far, z / far, 1 / (0.0035 + 0.9 * l.w / far)); }); }

  private land(tex: THREE.Texture, sun: { value: THREE.Vector3 }) {
    // Once the picture is on the graphics chip, the canvas gives back its 16 MB. Painting sets its size again.
    this.pic.onUpdate = () => { this.paper.width = this.paper.height = 1; }; this.pic.colorSpace = THREE.SRGBColorSpace; this.pic.flipY = false; this.pic.anisotropy = 4; this.picture();
    const uvAt = (a: number, r: number) => [a, Math.log(r / COLOUR.r0) / Math.log(COLOUR.r1 / COLOUR.r0)];
    const mesh = (g: typeof NEAR, h: Int16Array, y: (v: number, x: number, z: number, r: number) => number, fill: boolean) => {
      const pos: number[] = [], uv: number[] = [], idx: number[] = [], w = g.az + 1;
      for (let i = 0; i < g.rings; i++) for (let j = 0; j < w; j++) { const r = ring(g, i), a = j / g.az * 2 * Math.PI, x = -Math.sin(a) * r, z = Math.cos(a) * r; pos.push(x, y(h[i * g.az + j % g.az], x, z, r), z); uv.push(...uvAt(j / g.az, r)); }
      if (fill) { const c = pos.length / 3; pos.push(0, 0, 0); uv.push(0, 0); for (let j = 0; j < g.az; j++) idx.push(c, j + 1, j); }
      // Furthest first, so distant land can be painted without a depth buffer that reaches 175 km.
      for (let i = g.rings - 2; i >= 0; i--) for (let j = 0; j < g.az; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1, hid = (k: number) => h[Math.floor(k / w) * g.az + (k % w) % g.az] === -32768; if (hid(a) || hid(b) || hid(c) || hid(d)) continue; idx.push(a, b, c, b, d, c); }
      const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(idx); o.computeVertexNormals(); return o;
    };
    const farMat = new THREE.ShaderMaterial({ depthWrite: false, uniforms: { s: sun, m: { value: tex }, dusk: DUSK }, vertexShader: `varying vec2 u;varying vec3 w,q;void main(){u=uv;q=normal;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*p;gl_Position.z=gl_Position.w*.99999;}`,
      fragmentShader: `varying vec2 u;varying vec3 w,q;uniform vec3 s;uniform sampler2D m;${SKY}
        void main(){ vec3 a=texture2D(m,u).rgb; float l=max(dot(normalize(q),s),0.); vec3 c=a*mix(vec3(1.,.9,.74)*l*1.15+vec3(.30,.36,.46),vec3(.55,.20,.16)*l+vec3(.060,.050,.115),dusk); c=c*1.35/(1.+c*.45);
          float d=length(w); vec3 t=exp(-d/vec3(125000.,95000.,70000.)); vec3 e=normalize(vec3(w.x,0.,w.z)); gl_FragColor=vec4(c*t+skyAt(e,s)*mix(vec3(.80,.87,.96),vec3(.36,.38,.62),dusk)*(1.-t),1.);
          #include <colorspace_fragment>
        }` });
    const f = new THREE.Mesh(mesh(FAR, far16, (v, _x, _z, r) => (v === -32768 ? 0 : v * FAR.unit * (1 + (LIFT - 1) * step(15000, 60000, r))), false), farMat); f.renderOrder = 3; f.frustumCulled = false; this.far.add(f);
    const g = mesh(NEAR, near16, (_v, x, z) => ground(x, z), true), mat = new THREE.MeshStandardMaterial({ roughness: 0.96, envMapIntensity: 0.55 }), pic = this.pic, O = `vec2(${PIC.x.toFixed(1)},${PIC.z.toFixed(1)})`;
    mat.onBeforeCompile = p => {
      Object.assign(p.uniforms, { tSat: { value: tex }, tPic: { value: pic }, tDet: { value: this.detail }, s: sun, dusk: DUSK, time: this.time, wallAt: this.wallAt, wallTop: this.wallTop, lampAt: this.lampAt, lampDir: this.lampDir, lampCol: this.lampCol });
      p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 gUv; varying vec3 gP, gW;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngUv = uv; gP = position; gW = (modelMatrix * vec4(position, 1.)).xyz;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 gUv; varying vec3 gP, gW; uniform sampler2D tSat, tPic, tDet; uniform vec3 s; uniform float time; uniform vec4 lampDir[${STREAKS}]; uniform vec4 lampAt[${STREAKS}]; uniform vec4 wallAt[${WALLS}]; uniform vec2 wallTop[${WALLS}]; uniform vec3 lampCol[${STREAKS}]; vec4 gWet;${SKY}${PUDDLE}`).replace('#include <opaque_fragment>', `
        // After rain, at sunset: the tarmac mirrors the sky, and each lamp draws a long streak towards the eye.
        #ifdef WET
        if (gWet.x > .01) { vec3 e = normalize(gW - cameraPosition); float up = max(-e.y, .002), F = .025 + .975 * pow(1. - up, 5.); vec2 rip = (gWet.yz - .5) * (.03 + .10 * up); vec3 v = normalize(vec3(e.x + rip.x, up + .015 + abs(rip.y) * .5, e.z + rip.y)); 
          // A building stands in the way of the sky behind it, in the mirror too.
          float hit = 1e6; vec3 m = vec3(0.); vec2 inv = 1. / (v.xz + vec2(equal(v.xz, vec2(0.))) * 1e-5);
          for (int i = 0; i < ${WALLS}; i++) { vec4 b = wallAt[i]; vec2 p = (b.xy - gW.xz) * inv, q = (b.zw - gW.xz) * inv, lo = min(p, q), hi = max(p, q); float n = max(lo.x, lo.y), y = gW.y + n * v.y; if (n > 0. && n < hit && n < min(hi.x, hi.y) && y < wallTop[i].x) { hit = n; m = wallTop[i].y > .5 && v.z < 0. && lo.y > lo.x && y < wallTop[i].x - 1.7 ? vec3(.36, .345, .325) : vec3(.085, .070, .125); } }
          if (hit > 9e5) m = cloudsNear(v, s, tDet, time); m *= F * .74 + .03;
          for (int i = 0; i < ${STREAKS}; i++) { if (hit < 9e5 && distance(lampAt[i].xz, gW.xz) > hit * length(v.xz) + 1.) continue; vec3 l = lampDir[i].xyz; float u = (e.x * l.z - e.z * l.x) * lampDir[i].w + (gWet.y - .5) * 1.2; if (abs(u) < 2.6 && dot(e.xz, l.xz) > 0.) { float k = e.y - l.y; m += lampCol[i] * exp(-u * u - abs(k) / (k < 0. ? .11 : .05)) * (F * .9 + .10); } }
          outgoingLight = mix(outgoingLight, outgoingLight * (1.05 - .75 * F) + m, gWet.x); }
        #endif
        #include <opaque_fragment>`).replace('#include <color_fragment>', `{
        vec2 q = (gP.xz - ${O}) / ${PIC.size.toFixed(1)}; vec2 e = min(q, 1. - q); float inside = smoothstep(0., .04, min(e.x, e.y)); vec4 pic = texture2D(tPic, q); float pave = pic.a * inside; float r = length(gP.xz);
        vec4 a = texture2D(tDet, gP.xz / 36.6), b = texture2D(tDet, gP.zx / 151. + .37); vec4 f = texture2D(tDet, gP.xz / 7.3);
        vec2 dx = dFdx(gUv), dy = dFdy(gUv); vec3 land = vec3(.17,.13,.09); if (r >= 60. && pave < .996) land = textureGrad(tSat, gUv, dx, dy).rgb; /* Most of the ramp is paved and needs no look at the satellite picture. */ land *= .72 + .34 * f.r + .30 * b.b * a.b * 2.; vec3 c = pic.a > .004 ? pic.rgb : vec3(.3);
        float old = smoothstep(.19, .28, c.g); c *= .80 + .16 * a.r + .17 * f.r; c *= .78 + .44 * mix(a.b, b.b, .6); float close = smoothstep(9., 1.5, length(gW - cameraPosition)); if (close > 0.) { vec4 n = texture2D(tDet, gP.xz / 1.9); c *= mix(1., .74 + .40 * n.r + .16 * n.b, close); }
        c *= 1. - a.g * mix(.10, .26, old); c *= 1. - a.a * mix(.12, .36, old);
        diffuseColor.rgb = mix(land, c, pave); gWet = vec4(pave * (.55 + .45 * smoothstep(.40, .60, a.b * .5 + b.b * .5)), f.b, a.b, 0.); }`);
    };
    this.ground = mat; const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 1; m.name = 'ground'; this.root.add(m);
  }

  /** Pavement, paint and building shadows around the ramp, painted once. Clear where there is grass. */
  private picture(without = 0) {
    const c = this.paper; c.width = c.height = PIC.px; const g = c.getContext('2d')!, k = PIC.px / PIC.size; g.setTransform(k, 0, 0, k, -PIC.x * k, -PIC.z * k); g.lineJoin = 'round';
    const path = (a: number[], from = 0) => { g.beginPath(); pairs(a, from).forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); }, fill = (a: number[], s: string) => { path(a); g.closePath(); g.fillStyle = s; g.fill(); }, line = (a: number[], w: number, s: string, from = 0, dash: number[] = []) => { path(a, from); g.lineWidth = w; g.strokeStyle = s; g.setLineDash(dash); g.stroke(); g.setLineDash([]); };
    // The watered strip of grass between Aviation Place and Airport Road.
    line([110, -128, -70, -164, -190, -188], 15, '#4c5f2f');
    for (const a of MAP.park) fill(a, '#75746f'); for (const a of MAP.road) line(a, a[0], a[0] > 11 ? '#7b7974' : '#827f78', 1);
    for (const a of MAP.lane) line(a, 14, '#8a867d'); for (const a of MAP.taxi) line(a, 23, '#8d8a83'); for (const a of MAP.apron) fill(a, '#98948a');
    // Room for the largest jobs, then the ramps as the satellite picture shows them: old patched pavement, and new asphalt in front of Edwards.
    fill([-128, 130, -128, -128, 60, -112, 118, -100, 118, 130], '#98948a'); fill([-131, 40, -131, -118, -40, -106, -36, 30], '#918e87'); fill([-46, 98, -46, 26, -34, -14, 74, -4, 88, 128, 40, 128], '#6e7073'); fill([-125, -40, -60, -28, -60, -100, -125, -112], '#7f7f7e'); fill([-398, 40, -398, -120, -205, -120, -205, 40], '#98948a'); fill([-238, -50, -238, -186, -374, -204, -374, -86, -300, 6], '#6a6c70');
    for (const a of MAP.runway) { line(a, 46, '#6d6b68'); line(a, 0.9, '#e9e7df', 0, [36, 24]); const [[x0, z0], [x1, z1]] = pairs(a).slice(0, 2), l = Math.hypot(x1 - x0, z1 - z0), nx = -(z1 - z0) / l * 21.5, nz = (x1 - x0) / l * 21.5; for (const s of [1, -1]) line([x0 + nx * s, z0 + nz * s, x1 + nx * s, z1 + nz * s], 0.9, '#e9e7df'); }
    // Stall lines in the car parks and tie-down rows.
    for (const b of MAP.near) { const o = outline(b), q = bounds(o); if (b[0] === without) continue; if (DUSK.value) continue; const h = heightOf(b[0], q), dx = -SUN.x / SUN.y * h, dz = -SUN.z / SUN.y * h; g.fillStyle = 'rgba(14,24,44,.66)'; for (let i = 0; i < o.length; i++) { const p = o[i], n = o[(i + 1) % o.length]; g.beginPath(); g.moveTo(p.x, p.z); g.lineTo(n.x, n.z); g.lineTo(n.x + dx, n.z + dz); g.lineTo(p.x + dx, p.z + dz); g.fill(); } }
    this.drawn = without;
  }

  /** Yellow lines of the mapped taxiways, as real strips so they stay sharp up close, and the tie-down spots. The ramp itself has no painted lines. */
  private lines() {
    const s = new Soup(), strip = (a: [number, number][], w: number, col: string) => { for (let i = 1; i < a.length; i++) { const [p, q] = [a[i - 1], a[i]], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 12)); for (let k = 0; k < n; k++) { const at = (t: number) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], [x0, z0] = at(k / n), [x1, z1] = at((k + 1) / n), l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / l * w / 2, nz = (x1 - x0) / l * w / 2, y0 = ground(x0, z0) + 0.012, y1 = ground(x1, z1) + 0.012; s.quad([x0 + nx, y0, z0 + nz], [x1 + nx, y1, z1 + nz], [x1 - nx, y1, z1 - nz], [x0 - nx, y0, z0 - nz], col); } } };
    for (const a of MAP.taxi) { const p = pairs(a).filter(([x, z]) => Math.hypot(x, z) < 520); if (p.length > 1) strip(p, 0.35, '#d9a51c'); }
    // The wide tie-down line on the main ramp, for King Air sized aircraft standing wing to wing with their noses west: two wing points
    // and a tail point each, painted as yellow spots with a hole. The spots and the direction are known; places and spacing are estimates.
    // The second line, further west, and the back lane have the same spots closer together, for small aircraft. The second line starts right by the building.
    for (const [x, z0, step, wing, tail, n] of [[-30, 11, 19.5, 3.7, 7.2, 5], [4, -0.4, 12.6, 2.74, 4.7, 8], [-98, -100.2, 12.6, 2.74, 4.7, 5]]) for (let i = 0; i < n; i++) for (const [dx, dz] of [[0.3, -wing], [0.3, wing], [-tail, 0]])
      for (const [q, c, h] of [[0.42, '#d08f3c', 0.014], [0.15, '#1b1b1b', 0.02]] as const) s.add(new THREE.CircleGeometry(q, 16), new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x + dx, h, z0 + i * step + dz), c);
    const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide })); m.receiveShadow = true; m.name = 'line'; this.root.add(m);
  }

  private buildings() {
    // One small picture holds every wall finish: ribbed metal, sliding hangar doors, terminal glass.
    const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 256);
    for (let x = 64; x < 320; x += 8) { g.fillStyle = 'rgba(60,70,80,.20)'; g.fillRect(x, 0, 2, 256); g.fillStyle = 'rgba(60,70,80,.07)'; g.fillRect(x + 2, 0, 3, 256); }
    for (let i = 0; i < 6; i++) { const x = 336 + i * 50; g.fillStyle = i % 2 ? '#e3e6e8' : '#d9dde0'; g.fillRect(x, 40, 48, 216); for (let y = 52; y < 250; y += 9) { g.fillStyle = 'rgba(60,70,80,.16)'; g.fillRect(x, y, 48, 2); } g.fillStyle = '#6b7d8c'; g.fillRect(x + 13, 118, 22, 20); g.fillStyle = 'rgba(30,36,44,.7)'; g.fillRect(x + 48, 40, 2, 216); } g.fillStyle = 'rgba(40,46,54,.5)'; g.fillRect(336, 34, 300, 6);
    g.fillStyle = '#b9ab95'; g.fillRect(656, 0, 352, 256); for (let i = 0; i < 11; i++) { const y = g.createLinearGradient(0, 70, 0, 215); y.addColorStop(0, '#7d9db4'); y.addColorStop(1, '#25333f'); g.fillStyle = y; g.fillRect(658 + i * 32, 70, 28, 145); } g.fillStyle = '#8f8371'; g.fillRect(656, 236, 352, 20);
    // Office glass: the sky in the top, the bright ramp along the bottom.
    { const y = g.createLinearGradient(0, 0, 0, 256); y.addColorStop(0, '#5b7c9f'); y.addColorStop(0.62, '#8fa9bd'); y.addColorStop(0.72, '#33414c'); y.addColorStop(0.86, '#4a565e'); y.addColorStop(1, '#a9adac'); g.fillStyle = y; g.fillRect(1010, 0, 14, 256); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const u = (x0: number, x1: number): [number, number, number, number] => [x0 / 1024, 0.01, x1 / 1024, 0.99], RIB = u(66, 318), DOOR = u(336, 636), GLASS = u(658, 1006), PANE = u(1012, 1014), DIM = u(1019, 1021), plain: [number, number, number, number] = [0.02, 0.5, 0.02, 0.5];
    const all = new Soup(plain), own = new Map(Object.values(SITES).map(q => [q.take, new Soup(plain)])), mat = this.wall = new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.88, metalness: 0.05, emissive: '#fff', emissiveMap: litWindows(), emissiveIntensity: 0 });
    this.near = MAP.near.filter(b => b[0] > 600).map(b => { const q = bounds(outline(b)), h = heightOf(b[0], q); return { ...q, take: b[0], h: Math.max(0, ground((q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2)) + h }; });
    for (const b of MAP.near) {
      if (b[0] === SITES.ramp.take) { this.office(own.get(b[0])!, RIB, PANE, DIM); continue; }
      let o = outline(b); const q = bounds(o), mine = own.has(b[0]), s = own.get(b[0]) ?? all, area = b[0], h = heightOf(area, q), cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, y0 = Math.min(ground(cx, cz), ...o.map(p => ground(p.x, p.z))) - 0.3, top = area === 380 ? CREW_TOP() : Math.max(0, ground(cx, cz)) + h, terminal = area > 10000, shedLike = area > 600 && area !== 1157 && !terminal && o.length < 9; if (shedLike) o = [{ x: q.x0, z: q.z0 }, { x: q.x1, z: q.z0 }, { x: q.x1, z: q.z1 }, { x: q.x0, z: q.z1 }];
      const cargo = area === 1157, wide = q.x1 - q.x0 > q.z1 - q.z0, wall = cargo ? '#c2a886' : terminal ? '#ffffff' : area > 2000 && q.x1 < -240 ? '#cfd4d3' : area > 600 ? ['#eceeed', '#e4e2da', '#d9dcdd'][Math.round(area) % 3] : '#cfc8ba', jet = cx < 60 && cz < 40, area2 = o.reduce((v, p, i) => { const n = o[(i + 1) % o.length]; return v + p.x * n.z - n.x * p.z; }, 0); if (area2 > 0) o = [...o].reverse();
      // Edwards' long hangar has a dark blue roof on its north half; the doors of the others face the ramp on the east side.
      const pair = area > 2000 && q.x1 < -240, green = '#2f5c46'; const split = jet && q.x1 - q.x0 < 25 && area > 1200, rise = Math.min(q.x1 - q.x0, q.z1 - q.z0) / 2 * 0.09;
      for (let i = 0; i < o.length; i++) { const p = o[i], n = o[(i + 1) % o.length], l = Math.hypot(n.x - p.x, n.z - p.z), k = Math.max(1, Math.round(l / (terminal ? 40 : 26))), nx = (n.z - p.z) / l, nz = -(n.x - p.x) / l, east = nx < -0.8, north = nz > 0.8, door = shedLike && l > 22 && (jet && !mine && !split ? east : north);
        for (let j = 0; j < k; j++) { const a = j / k, e = (j + 1) / k; s.quad([p.x + (n.x - p.x) * a, y0, p.z + (n.z - p.z) * a], [p.x + (n.x - p.x) * e, y0, p.z + (n.z - p.z) * e], [p.x + (n.x - p.x) * e, top, p.z + (n.z - p.z) * e], [p.x + (n.x - p.x) * a, top, p.z + (n.z - p.z) * a], split && (p.z + n.z) / 2 > cz && !north ? '#c9d2dc' : area === 380 ? '#dcddd3' : wall, terminal ? GLASS : door || area === 383 && north ? DOOR : area > 250 && !cargo ? RIB : plain); } }
      // The cargo building: flat roof, tan brick with dark red bands and a large blue-grey door on the ramp side.
      if (cargo) { for (const [a, e] of [[top - 1.5, top - 1.05], [top - 0.4, top + 0.25]]) s.box(q.x0 - 0.05, a, q.z0 - 0.05, q.x1 + 0.05, e, q.z1 + 0.05, '#6b3029', 'yY'); s.box(q.x0 - 0.06, y0, q.z1 - 13, q.x0, 5.2, q.z1 - 4, '#5f7688'); s.box(q.x0 + 8, y0, q.z1, q.x0 + 14, 5.2, q.z1 + 0.06, '#5f7688'); }
      if (shedLike) {
        const e = 0.5, roof = '#e9ebec', dark = '#2d4568', { x0, x1, z0, z1 } = q, mid = wide ? cz : cx;
        if (wide) { s.quad([x0 - e, top, z1 + e], [x1 + e, top, z1 + e], [x1 + e, top + rise, mid], [x0 - e, top + rise, mid], roof); s.quad([x1 + e, top, z0 - e], [x0 - e, top, z0 - e], [x0 - e, top + rise, mid], [x1 + e, top + rise, mid], roof); }
        else for (const [a, d, col] of (split ? [[z0 - e, cz, roof], [cz, z1 + e, dark]] : [[z0 - e, z1 + e, roof]]) as [number, number, string][]) { s.quad([x1 + e, top, d], [x1 + e, top, a], [mid, top + rise, a], [mid, top + rise, d], col); s.quad([x0 - e, top, a], [x0 - e, top, d], [mid, top + rise, d], [mid, top + rise, a], col); }
        if (wide) for (const [x, f] of [[x0, -1], [x1, 1]]) { const a: [number, number, number] = [x, top, z0], d: [number, number, number] = [x, top, z1], m: [number, number, number] = [x, top + rise, mid]; f < 0 ? s.quad(a, d, m, m, wall) : s.quad(d, a, m, m, wall); } else for (const [z, f] of [[z0, -1], [z1, 1]]) { const a: [number, number, number] = [x0, top, z], d: [number, number, number] = [x1, top, z], m: [number, number, number] = [mid, top + rise, z]; f > 0 ? s.quad(a, d, m, m, wall) : s.quad(d, a, m, m, wall); }
        // Dark green eaves on the two newer hangars, and doors standing open like canopies on the older ones.
        if (pair) for (const x of [x0 - e, x1 + e]) s.box(x - 0.06, top - 0.35, z0 - e, x + 0.06, top + 0.05, z1 + e, green); if (area === 1763) { s.quad([x0 - 0.06, y0, cz - 13], [x0 - 0.06, y0, cz + 13], [x0 - 0.06, 7.4, cz + 13], [x0 - 0.06, 7.4, cz - 13], '#1c1f22'); s.box(x0 - 6.6, 7.5, cz - 13, x0, 7.8, cz + 13, '#dfe2e2'); }
      } else { s.lid(o, top, terminal ? '#d8d6cf' : '#bdbbb5'); if (terminal) s.box(q.x0 + 70, top, q.z0 + 45, q.x1 - 45, top + 3.5, q.z0 + 75, '#c9c3b6', 'y'); }
    }
    // Control tower: a plain concrete shaft with a glass cab, 37 m.
    const tw = new THREE.Matrix4().setPosition(TOWER.x, 0, TOWER.z), y = ground(TOWER.x, TOWER.z), cyl = (a: number, b: number, h: number, at: number, col: string, n = 8) => all.add(new THREE.CylinderGeometry(a, b, h, n), new THREE.Matrix4().makeTranslation(0, y + at, 0).premultiply(tw), col); cyl(3.6, 4.2, 27, 13.5, '#cfc6b4'); cyl(5.6, 3.8, 3, 28, '#b8ad99'); cyl(5.7, 5.7, 1.2, 29.8, '#e6e2d8'); cyl(6.2, 5.3, 3.6, 32, '#2c3d49'); cyl(6.6, 6.6, 0.7, 34.1, '#e6e2d8'); cyl(0.12, 0.12, 5, 36.5, '#888', 5);
    // Everything parked stands where the list in parked-planes.ts says.
    this.root.add(this.parked.root);
    const add = (q: Soup) => { const m = new THREE.Mesh(q.geometry(), mat); this.root.add(m); return m; }; add(all).name = 'buildings'; for (const [k, q] of own) this.owned.set(k, add(q)); this.owned.get(SITES.ramp.take)!.add(signs()); this.town();
  }

  /**
   * The main Edwards building, with the offices in front and the maintenance hangars behind. Outline is mapped. The ramp side
   * follows photos: a low tan front under a very shallow gable, two bands of windows, stone piers, and a green awning over the door.
   * Heights are scaled from the front door in that photo, so within about half a metre. The back is a guess.
   */
  private office(s: Soup, rib: Cell, lit: Cell, dim: Cell) {
    let count = 0; const pane = () => (count++ * 7 % 5 < 2 ? dim : lit), X0 = -24.1, X1 = 7.7, Z = -14.7, B = -61.3, mid = (X0 + X1) / 2, E = 6, R = 7.5, W = 3.5, TAN = '#b8b0a0', FLAT = '#ac9f8b', TRIM = '#352c26', FRAME = '#241e1a', STONE = '#a48a5c', GREEN = '#1f4a3c', y0 = -0.3, k = (X1 - X0) / 1430, at = (px: number) => X0 + (px - 255) * k, over = 2.3, top = (x: number) => R - (R - E) * Math.abs(x - mid) / ((X1 - X0) / 2);
    // Walls in short lengths, so that the ribs of the metal stay about 0.4 m apart.
    const wall = (a: [number, number], b: [number, number], h: number) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 13)); for (let i = 0; i < n; i++) { const f = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [p, q] = [f(i / n), f((i + 1) / n)]; s.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], h, q[1]], [p[0], h, p[1]], TAN, rib); } };
    wall([X0, Z], [at(548), Z], E); s.quad([at(548), y0, Z], [X1, y0, Z], [X1, E, Z], [at(548), E, Z], FLAT); wall([X1, Z], [X1, B], E); wall([X1, B], [X0, B], E); wall([X0, B], [X0, Z], E); for (const [z, f] of [[Z, 1], [B, -1]]) { const a: P3 = [X0, E, z], b: P3 = [X1, E, z], c: P3 = [mid, R, z]; f > 0 ? s.quad(a, b, c, c, FLAT) : s.quad(b, a, c, c, TAN); }
    // Roof with wide eaves: dark edge, pale underside.
    for (const [a, b] of [[X0 - over, mid], [mid, X1 + over]]) { const z1 = Z + 1.5, z0 = B - 0.6; s.quad([a, top(a) + 0.3, z1], [b, top(b) + 0.3, z1], [b, top(b) + 0.3, z0], [a, top(a) + 0.3, z0], '#d9dad6'); s.quad([a, top(a), z0], [b, top(b), z0], [b, top(b), z1], [a, top(a), z1], '#a99f90'); s.quad([a, top(a), z1], [b, top(b), z1], [b, top(b) + 0.3, z1], [a, top(a) + 0.3, z1], TRIM); s.quad([b, top(b), z0], [a, top(a), z0], [a, top(a) + 0.3, z0], [b, top(b) + 0.3, z0], TRIM); }
    { const z1 = Z + 1.5, z0 = B - 0.6, l = X0 - over, g = X1 + over; s.quad([l, top(l), z0], [l, top(l), z1], [l, top(l) + 0.3, z1], [l, top(l) + 0.3, z0], TRIM); s.quad([g, top(g), z1], [g, top(g), z0], [g, top(g) + 0.3, z0], [g, top(g) + 0.3, z1], TRIM); }
    // The low wing on the east side, and the small lean-to at the back.
    wall([-28.9, Z], [X0, Z], W); wall([X0, -42.6], [-28.9, -42.6], W); wall([-28.9, -42.6], [-28.9, Z], W); s.box(-29.3, W, -43, X0, W + 0.22, Z + 0.35, TRIM, 'XY'); s.quad([-29.3, W + 0.22, Z + 0.35], [X0, W + 0.22, Z + 0.35], [X0, W + 0.22, -43], [-29.3, W + 0.22, -43], '#d9dad6'); s.box(-20.6, y0, -65.2, 3.9, 3.4, B, TAN, 'yZ');
    // A window is a dark frame with panes set in front of it, each layer clear of the last so that none flickers.
    const window = (a: number, b: number, lo: number, hi: number, panes: number) => { s.box(a - 0.09, lo - 0.09, Z, b + 0.09, hi + 0.09, Z + 0.07, FRAME, 'z'); const w = (b - a) / panes; for (let i = 0; i < panes; i++) s.quad([a + w * i + (i ? 0.04 : 0), lo, Z + 0.1], [a + w * (i + 1) - (i < panes - 1 ? 0.04 : 0), lo, Z + 0.1], [a + w * (i + 1) - (i < panes - 1 ? 0.04 : 0), hi, Z + 0.1], [a + w * i + (i ? 0.04 : 0), hi, Z + 0.1], '#fff', pane()); };
    for (let i = 0; i < 8; i++) window(at(566 + i * 140), at(566 + i * 140 + 126), 4.15, 5.3, 2); for (const [a, b, n] of [[562, 684, 2], [710, 824, 2], [1012, 1112, 2], [1138, 1252, 2], [1282, 1392, 2], [1424, 1530, 2], [1560, 1604, 1]]) window(at(a), at(b), 0.75, 2.75, n);
    for (const px of [548, 697, 836, 996, 1125, 1267, 1408, 1545]) s.box(at(px) - 0.17, 0, Z, at(px) + 0.17, 3, Z + 0.28, STONE, 'zy'); s.box(at(1612), 0, Z, X1 + 0.02, 3, Z + 0.3, STONE, 'zy');
    // The porch: a window to the ramp, a glass door on either side, stone at the corners, and a sloping green awning.
    { const a = at(840), b = at(1000), F = Z + 1.8, hi = 4.05, lo = 3.1, z1 = Z + 2.6, l = at(790), g = at(1050); s.box(a, 0, Z, b, 3.1, F, FLAT, 'zy'); for (const x of [a, b]) s.box(x - 0.16, 0, F - 0.5, x + 0.16, 3.05, F + 0.05, STONE, 'yY'); s.box(at(880), 0.85, F, at(952), 2.5, F + 0.05, FRAME, 'z'); s.quad([at(886), 0.93, F + 0.08], [at(946), 0.93, F + 0.08], [at(946), 2.42, F + 0.08], [at(886), 2.42, F + 0.08], '#fff', lit); s.box(a - 0.05, 0, Z + 0.15, a, 2.5, F - 0.55, FRAME, 'y'); s.quad([a - 0.08, 0.1, Z + 0.25], [a - 0.08, 0.1, F - 0.65], [a - 0.08, 2.4, F - 0.65], [a - 0.08, 2.4, Z + 0.25], '#fff', lit); s.box(b, 0, Z + 0.15, b + 0.05, 2.5, F - 0.55, FRAME, 'y'); s.quad([b + 0.08, 0.1, F - 0.65], [b + 0.08, 0.1, Z + 0.25], [b + 0.08, 2.4, Z + 0.25], [b + 0.08, 2.4, F - 0.65], '#fff', lit);
      const ribs = 12; for (let i = 0; i < ribs; i++) { const p = l + (g - l) * i / ribs, q = l + (g - l) * (i + 1) / ribs; s.quad([p, lo, z1], [q, lo, z1], [q, hi, Z + 0.12], [p, hi, Z + 0.12], i % 2 ? GREEN : '#245443'); } const n = 22; for (let i = 0; i < n; i++) { const p = l + (g - l) * i / n, q = l + (g - l) * (i + 1) / n; s.quad([p, lo - 0.32, z1], [q, lo - 0.32, z1], [q, lo, z1], [p, lo, z1], i % 2 ? '#1d4a3b' : '#173a2f'); } for (const [x, f] of [[l, -1], [g, 1]]) { const p: P3 = [x, lo - 0.32, Z + 0.12], q: P3 = [x, lo - 0.32, z1], m: P3 = [x, lo, z1], n: P3 = [x, hi, Z + 0.12]; f < 0 ? s.quad(p, q, m, n, GREEN) : s.quad(q, p, n, m, GREEN); } s.quad([l, lo - 0.01, Z + 0.12], [g, lo - 0.01, Z + 0.12], [g, lo - 0.01, z1], [l, lo - 0.01, z1], '#12281f'); }
    // The customers' side by the car park, at the north corner: a band of windows, stone with a dark door between two narrow windows under a green awning, then plain panels with the emblem.
    { const face = (d0: number, d1: number, lo: number, hi: number, out: number, c: string, u?: Cell) => s.quad([X1 + out, lo, Z - d0], [X1 + out, lo, Z - d1], [X1 + out, hi, Z - d1], [X1 + out, hi, Z - d0], c, u), slab = (d0: number, d1: number, lo: number, hi: number, out: number, c: string) => s.box(X1, lo, Z - d1, X1 + out, hi, Z - d0, c, 'x');
      face(0, 14, y0, E, 0.03, FLAT); for (const d of [6.3, 10.1, 14]) face(d - 0.02, d + 0.02, 0, E, 0.05, '#857b6c'); slab(0.1, 6, 4.05, 5.35, 0.07, FRAME); for (let i = 0; i < 5; i++) face(0.2 + i * 1.16, 0.2 + i * 1.16 + 1.06, 4.15, 5.25, 0.1, '#fff', pane()); slab(0, 6, 0, 2.95, 0.12, STONE); for (const d of [1.1, 4.5]) { slab(d, d + 0.95, 0.35, 2.7, 0.16, FRAME); face(d + 0.08, d + 0.87, 0.43, 2.62, 0.19, '#fff', lit); } slab(2.45, 3.6, 0, 2.6, 0.16, '#2c2723'); face(2.6, 3.45, 0.15, 2.45, 0.19, '#4a3f38');
      const a = 1, b = 5, o = 1.3; for (let i = 0; i < 12; i++) { const u = a + (b - a) * i / 12, v = a + (b - a) * (i + 1) / 12; s.quad([X1 + o, 3, Z - u], [X1 + o, 3, Z - v], [X1 + 0.1, 3.9, Z - v], [X1 + 0.1, 3.9, Z - u], i % 2 ? GREEN : '#245443'); } face(a, b, 2.65, 3, o, '#173a2f'); s.quad([X1 + 0.1, 2.65, Z - a], [X1 + o, 2.65, Z - a], [X1 + o, 3, Z - a], [X1 + 0.1, 3.9, Z - a], GREEN); s.quad([X1 + o, 2.65, Z - b], [X1 + 0.1, 2.65, Z - b], [X1 + 0.1, 3.9, Z - b], [X1 + o, 3, Z - b], GREEN); s.quad([X1 + 0.1, 2.99, Z - b], [X1 + o, 2.99, Z - b], [X1 + o, 2.99, Z - a], [X1 + 0.1, 2.99, Z - a], '#12281f'); for (const d of [1.95, 4.05]) { s.add(new THREE.CylinderGeometry(0.3, 0.2, 0.8, 10), new THREE.Matrix4().makeTranslation(X1 + 0.75, 0.4, Z - d), '#201d1c'); s.add(new THREE.IcosahedronGeometry(0.38, 1), new THREE.Matrix4().makeTranslation(X1 + 0.75, 1.05, Z - d), '#7d8a2e'); } }
    // Downpipe under the west eave, and the box behind the emblem.
    { const h = top(X1 + over); s.quad([X1 + over - 0.1, h - 0.05, Z + 1.2], [X1 + over, h - 0.05, Z + 1.2], [X1 + 0.12, h - 1.6, Z + 0.1], [X1 + 0.02, h - 1.6, Z + 0.1], TRIM); s.box(X1, 0, Z + 0.02, X1 + 0.1, h - 1.55, Z + 0.12, TRIM, 'yx'); const x = -20.66, y = 4.45, q = 1.3; for (const [a, b] of [[[x - q, y], [x, y - q]], [[x, y - q], [x + q, y]], [[x + q, y], [x, y + q]], [[x, y + q], [x - q, y]]]) s.quad([a[0], a[1], Z], [b[0], b[1], Z], [b[0], b[1], Z + 0.18], [a[0], a[1], Z + 0.18], TRIM); s.box(-27.27, 2.7, Z, -25.33, 3.24, Z + 0.08, '#23262a', 'z'); }
    // The room at the east end where the line crew sit: a bay window, a dark door in a red frame, and cones by the wall.
    s.box(-26, 0, Z, -24.95, 2.3, Z + 0.07, '#7c2f28', 'zy'); s.box(-25.87, 0, Z, -25.08, 2.15, Z + 0.1, '#1c1a19', 'zy'); s.box(-28.6, 0.95, Z, -26.5, 2.45, Z + 0.4, FRAME, 'z'); for (let i = 0; i < 3; i++) s.quad([-28.52 + i * 0.66, 1.03, Z + 0.43], [-27.92 + i * 0.66 + 0.02, 1.03, Z + 0.43], [-27.92 + i * 0.66 + 0.02, 2.37, Z + 0.43], [-28.52 + i * 0.66, 2.37, Z + 0.43], '#fff', i === 1 ? dim : lit); for (let i = 0; i < 4; i++) { const x = -23.7 + i * 0.5; s.add(new THREE.ConeGeometry(0.15, 0.7, 10), new THREE.Matrix4().makeTranslation(x, 0.38, Z + 0.4), '#e8622a'); s.box(x - 0.19, 0, Z + 0.21, x + 0.19, 0.04, Z + 0.59, '#e8622a', 'y'); }
    // Lamps on the roof edge, aerials.
    for (const px of [540, 1445]) { const x = at(px), y = top(x) + 0.3; s.box(x - 0.04, y, Z + 1.2, x + 0.04, y + 0.45, Z + 1.28, '#3b3f42', 'y'); s.box(x - 0.22, y + 0.4, Z + 1.1, x + 0.22, y + 0.75, Z + 1.35, '#3b3f42'); } for (const [px, h] of [[934, 2.9], [998, 3.4], [1088, 2.8]]) s.box(at(px) - 0.025, top(at(px)) + 0.3, Z - 1.5, at(px) + 0.025, top(at(px)) + h, Z - 1.45, '#6d7377', 'y');
    // Planters by the door and a golf cart at the wall.
{ const pot = (x: number, z: number, q: number, c: string, leaf: string) => { s.add(new THREE.CylinderGeometry(q, q * 0.7, q * 1.7, 12), new THREE.Matrix4().makeTranslation(x, q * 0.85, z), c); s.add(new THREE.IcosahedronGeometry(q * 1.1, 1), new THREE.Matrix4().makeTranslation(x, q * 2.2, z), leaf); }; pot(at(815), Z + 2.4, 0.38, '#24262a', '#5d7034'); pot(at(870), Z + 2.7, 0.38, '#24262a', '#7d7a34'); pot(at(1062), Z + 0.75, 0.24, '#b5531f', '#c9a22e'); pot(at(655), Z + 0.7, 0.3, '#24262a', '#4d5f35');
      // Panel joints over the piers, a stack of cones and yellow chocks at the west end.
      for (const px of [697, 1125, 1267, 1408, 1545]) for (const e of [-0.14, 0.14]) for (const [lo, hi] of [[3, 3.98], [5.42, 5.95]]) s.quad([at(px) + e - 0.012, lo, Z + 0.02], [at(px) + e + 0.012, lo, Z + 0.02], [at(px) + e + 0.012, hi, Z + 0.02], [at(px) + e - 0.012, hi, Z + 0.02], '#85796a'); const x = at(1592); for (let i = 0; i < 5; i++) s.box(x - 0.2, i * 0.07, Z + 0.45, x + 0.2, i * 0.07 + 0.05, Z + 0.85, '#d9551f', 'y'); s.add(new THREE.ConeGeometry(0.16, 0.8, 10), new THREE.Matrix4().makeTranslation(x, 0.72, Z + 0.65), '#e8622a'); for (const e of [0.7, 1.05, 1.5]) s.box(x + e - 0.13, 0, Z + 0.4, x + e + 0.13, 0.14, Z + 0.55, '#e0a81e', 'y'); }
    { const x = at(415), z = Z + 2, b = (a: number, c: number, e: number, w: number, h: number, d: number, col: string) => s.box(x + a - w / 2, c, z + e - d / 2, x + a + w / 2, c + h, z + e + d / 2, col); b(0, 0.32, 0, 2.9, 0.14, 1.1, '#2b2e30'); b(1.2, 0.46, 0, 0.6, 0.42, 1.1, '#eceeec'); b(-1.05, 0.46, 0, 0.8, 0.34, 1.1, '#eceeec'); for (const e of [-0.85, 0.25]) { b(e, 0.46, 0, 0.5, 0.36, 1.02, '#c9bfae'); b(e - 0.27, 0.8, 0, 0.1, 0.5, 1.02, '#c9bfae'); } b(0, 1.92, 0, 3, 0.07, 1.24, '#f2f3f1'); for (const e of [-1.35, 0.98]) for (const d of [-0.52, 0.52]) b(e, 0.46, d, 0.04, 1.46, 0.04, '#33373a'); for (const e of [-1, 1.05]) for (const d of [-0.5, 0.5]) s.add(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x + e, 0.24, z + d), '#17191a'); }
  }

  /** Larger buildings of the city below the rims. Heights are mapped where known, otherwise 8 m. */
  private town() {
    const near = new Soup(), far: { d: number; add: (s: Soup) => void }[] = [], cols = ['#b9ab98', '#a8a49c', '#c8c2b6', '#8f7466', '#d2d0ca', '#97a0a6'];
    for (let i = 0; i < MAP.city.length; i += 6) { const [x, z, w, d, a, h] = MAP.city.slice(i, i + 6), r = Math.hypot(x, z); if (r > 6500) continue; const m = new THREE.Matrix4().makeRotationY(a / 100).setPosition(x, heightFar(x, z) + h / 2, z), add = (s: Soup) => { s.add(new THREE.BoxGeometry(w, h, d), m, cols[(i / 6) % cols.length]); }; if (r < 3000) add(near); else if (h >= 14) far.push({ d: r, add }); }
    const n = new THREE.Mesh(near.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); this.root.add(n);
    const f = new Soup(); far.sort((a, b) => b.d - a.d).forEach(q => q.add(f)); const o = new THREE.Mesh(f.geometry(), new THREE.ShaderMaterial({ depthWrite: false, vertexColors: true, uniforms: { s: { value: SUN }, dusk: DUSK }, vertexShader: 'varying vec3 c;varying vec3 w;uniform vec3 s;uniform float dusk;void main(){c=color*mix(vec3(max(dot(normal,s),0.)*.9+.35),vec3(.5,.18,.15)*max(dot(normal,s),0.)+vec3(.06,.05,.11),dusk);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*p;gl_Position.z=min(gl_Position.z,gl_Position.w*.99998);}', fragmentShader: `varying vec3 c,w;uniform vec3 s;${SKY}void main(){float t=exp(-length(w)/90000.);gl_FragColor=vec4(mix(skyAt(normalize(vec3(w.x,0.,w.z)),s),c,t),1.);\n#include <colorspace_fragment>\n}` })); o.renderOrder = 5; o.frustumCulled = false; this.far.add(o);
  }

  /** The town's trees and roofs as round and square dots a few metres across: from the ramp it is seen edge on, where a flat picture would smear. */
  private dots() {
    const pos: number[] = [], kind: number[] = []; for (const [k, s] of [DOTS.trees, DOTS.roofs].entries()) { const a = new Int16Array(bytes(s).buffer); for (let i = 0; i < a.length; i += 2) { pos.push(a[i], heightFar(a[i], a[i + 1]) + (k ? 4 : 5), a[i + 1]); kind.push(k + ((i * 0.0709) % 1) * 0.9); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1)); const size = { value: 1 };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { s: { value: SUN }, size, dusk: DUSK }, vertexShader: 'attribute float kind;varying float k;varying vec3 w;uniform float size;void main(){k=kind;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz-cameraPosition;gl_Position=projectionMatrix*viewMatrix*p;gl_PointSize=clamp(size*projectionMatrix[1][1]*(k<1.?13.+k*7.:9.+(k-1.)*9.)/gl_Position.w,1.2,40.);gl_Position.z=min(gl_Position.z,gl_Position.w*.99998);}', fragmentShader: `varying float k;varying vec3 w;uniform vec3 s;${SKY}void main(){vec2 q=gl_PointCoord*2.-1.;bool roof=k>=1.;if(roof?abs(q.y)>.55:dot(q,q)>1.)discard;float f=fract(k*7.3);vec3 c=roof?mix(vec3(.62,.60,.56),vec3(.92,.91,.88),f)*(q.y<0.?1.:.62):mix(vec3(.20,.27,.12),vec3(.40,.37,.15),f*f)*(1.1-.45*q.y-.25*q.x);if(dusk>.5)c=roof&&f>.45?mix(vec3(1.,.55,.20),vec3(.95,.90,.75),step(.8,f))*(1.2-f*.5):c*vec3(.085,.065,.12);float t=exp(-length(w)/60000.);gl_FragColor=vec4(mix(skyAt(normalize(vec3(w.x,0.,w.z)),s),c,t),1.);\n#include <colorspace_fragment>\n}` }));
    m.onBeforeRender = r => { size.value = r.domElement.height / 2; }; m.renderOrder = 4; m.frustumCulled = false; this.far.add(m);
  }

  /** Fence, concrete barriers, fuel trucks and light poles along Aviation Place, after street photos. */
  private ramp() {
    const s = new Soup(), M = (x: number, y: number, z: number, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), a = [-51.5, -148], b = [-215, -178], len = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, ry = Math.atan2(-dz, dx);
    for (let d = 0; d < len; d += 3) { const x = a[0] + dx * d, z = a[1] + dz * d, y = ground(x, z); s.add(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 5), M(x, y + 1.1, z), '#9ba1a5'); for (const [w, h] of [[0.5, 0.3], [0.24, 0.82]]) s.add(new THREE.BoxGeometry(2.96, h, w), M(x + dx * 1.5, y + h / 2, z + dz * 1.5 + 0.9, ry), Math.floor(d / 3) % 5 === 1 || Math.floor(d / 3) % 7 === 3 ? '#86aaa2' : '#a9a59d'); }
    const truck = (x: number, z: number, yaw: number, cab = '#f3f3f1', tank = '#f1f1ee') => { const m = M(x, ground(x, z), z, yaw), at = (g: THREE.BufferGeometry, px: number, py: number, pz: number, c: string, rx = 0, rz = 0) => s.add(g, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)).setPosition(px, py, pz).premultiply(m), c); at(new THREE.BoxGeometry(7.4, 0.3, 2), 0, 0.85, 0, '#2b2e31'); at(new THREE.CylinderGeometry(1.05, 1.05, 4.4, 14), -1.2, 1.95, 0, tank, 0, Math.PI / 2); at(new THREE.BoxGeometry(1.7, 1.7, 2.1), 2.1, 1.7, 0, cab); at(new THREE.BoxGeometry(1.2, 0.9, 1.9), 3.4, 1.2, 0, cab); at(new THREE.BoxGeometry(0.1, 0.7, 1.8), 2.98, 2.1, 0, '#27323b'); at(new THREE.BoxGeometry(0.3, 0.5, 2.05), -3.6, 1.2, 0, '#c8402c'); for (const px of [-2.4, -1.3, 2.9]) for (const pz of [-0.9, 0.9]) at(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 14), px, 0.48, pz, '#17181a', Math.PI / 2); };
    truck(-66, -138, 0.2); truck(-79, -139, 1.7); truck(-91, -143, 0.2, '#a8322b', '#c3c9ce'); s.add(new THREE.CylinderGeometry(0.13, 0.18, 12, 7), M(-84, ground(-84, -145.5) + 6, -145.5), '#5d4a3a');
    this.crew(s, M);
    // The fuel farm at the east end, where the trucks fill up: a slab with low white pipes, pumps, a shed and tanks. Simple shapes, places read off a satellite picture.
    { const y = ground(-494, -205), b = (x: number, h: number, z: number, w: number, t: number, d: number, c: string) => s.add(new THREE.BoxGeometry(w, t, d), M(-494 + x, y + h, -205 + z), c); b(0, -0.8, 0, 56, 2.1, 36, '#b9b5aa'); b(20, 1.6, 4, 2.6, 2.7, 2.6, '#d9d8d2'); for (let i = 0; i < 9; i++) { b(-22 + i * 4.6, 0.95, 0, 0.16, 0.16, 26, '#f2f2ee'); b(-22 + i * 4.6, 0.6, (i % 3) * 8 - 8, 0.5, 1.4, 0.5, '#e6e6e0'); } for (const z of [-11, 0, 11]) b(-4, 1.25, z, 40, 0.18, 0.18, '#f2f2ee'); for (const x of [-14, -3]) s.add(new THREE.CylinderGeometry(0.11, 0.11, 5.5, 6), M(-494 + x, y + 2.7, -198), '#c9ccce'); } truck(-458, -200, 0.1);
    // Where the fuel trucks stand by day: inside the gate at the south edge of the ramp, west of the workshop, with wheel stops and cones.
    for (const [i, x] of [30, 36.5, 43, 55].entries()) { if (i < 3) truck(x, -17, Math.PI / 2 + (i - 1) * 0.03); s.add(new THREE.BoxGeometry(2.6, 0.16, 0.22), M(x, ground(x, -21.8) + 0.08, -21.8), '#e2b52a'); for (const e of [-1.7, 1.7]) { const y = ground(x + e, -20.4); s.add(new THREE.ConeGeometry(0.17, 0.62, 10), M(x + e, y + 0.33, -20.4), '#e8622a'); s.add(new THREE.BoxGeometry(0.4, 0.04, 0.4), M(x + e, y + 0.02, -20.4), '#e8622a'); } }
    for (let x = 21; x <= 66; x += 3) s.add(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 5), M(x, ground(x, -24) + 1.1, -24), '#9ba1a5'); for (const x of [57, 66]) s.add(new THREE.CylinderGeometry(0.11, 0.11, 1.2, 8), M(x, ground(x, -25) + 0.6, -25), '#e2b52a');
    // The tall two-post sign beside the car park, left blank.
    { const y = ground(24, -28); for (const e of [-1.35, 1.35]) s.add(new THREE.BoxGeometry(0.28, 8.4, 0.28), M(24 + e, y + 4.2, -28), '#1d2022'); s.add(new THREE.BoxGeometry(3, 2.2, 0.36), M(24, y + 7.4, -28), '#1d2022'); s.add(new THREE.BoxGeometry(2.4, 1.7, 0.4), M(24, y + 7.4, -28), '#eef0ef'); }
    for (const [x, z] of [[-62, -20], [92, 6], [-120, -122], [26, -112]]) { const y = ground(x, z); s.add(new THREE.CylinderGeometry(0.09, 0.15, 11, 8), M(x, y + 5.5, z), '#a4a9ac'); s.add(new THREE.CylinderGeometry(0.5, 0.5, 0.9, 10), M(x, y + 0.45, z), '#d8b73a'); for (const e of [-1, 1]) { s.add(new THREE.BoxGeometry(2, 0.07, 0.07), new THREE.Matrix4().makeRotationZ(e * 0.18).setPosition(x + e, y + 11.1, z), '#a4a9ac'); s.add(new THREE.BoxGeometry(0.8, 0.13, 0.3), M(x + e * 2.2, y + 11.3, z), '#d5d8d9'); } }
    const mesh = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); mesh.castShadow = mesh.receiveShadow = true; this.root.add(mesh);
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.strokeStyle = 'rgba(190,196,200,.9)'; g.lineWidth = 3; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(1, 6);
    const mesh2 = (len: number, at: (d: number) => [number, number]) => { const net = new THREE.PlaneGeometry(len, 2.1, 40, 1), p = net.attributes.position, uv = net.attributes.uv; for (let i = 0; i < p.count; i++) { const d = p.getX(i) + len / 2, [x, z] = at(d); p.setXYZ(i, x, ground(x, z) + 1.05 + p.getY(i), z); uv.setX(i, d / 0.35); } net.computeVertexNormals(); this.root.add(new THREE.Mesh(net, wire)); }, wire = new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6 });
    mesh2(len, d => [a[0] + dx * d, a[1] + dz * d]); for (const [p, q] of FENCE) mesh2(Math.hypot(q[0] - p[0], q[1] - p[1]), d => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) * d / l, p[1] + (q[1] - p[1]) * d / l]; }); { const net = new THREE.PlaneGeometry(0.95, 2.1), uv = net.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2.7); const m = new THREE.Mesh(net, wire); m.position.set(0.475, 1.05, 0); this.leaf.add(m); } mesh2(36, d => [21 + d, -24]);
  }
  /** The door of the small gate, hung on its hinge: turn it about y to open it. */ readonly leaf = new THREE.Group(); /** The line crew's pickups, drawn simply. Someone on foot sees better ones. */ cars!: THREE.Mesh;
  private solid(s: Soup) { const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); m.castShadow = m.receiveShadow = true; return m; }

  /** The line crew's metal building by the road: windows, vents, an annex with its door open, the crew's pickups outside, and the small gate in the fence. Outline and fence are mapped or read off a satellite picture, heights estimated from street photos. */
  private crew(s: Soup, M: (x: number, y: number, z: number, ry?: number) => THREE.Matrix4) {
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) => s.add(new THREE.BoxGeometry(w, h, d), M(x, y, z), c), post = (x: number, z: number, h: number, c = '#9ba1a5', q = 0.035) => s.add(new THREE.CylinderGeometry(q, q, h, 6), M(x, ground(x, z) + h / 2, z), c);
    const x0 = -18.4, x1 = -2.8, z0 = -134.1, z1 = -109.5, mid = (x0 + x1) / 2, top = CREW_TOP(), g = ground(mid, z0 - 1), roof = '#eceeed', wall = '#dcddd3';
    s.quad([x0 - 0.3, top, z0 - 0.3], [x0 - 0.3, top, z1 + 0.3], [mid, top + 0.7, z1 + 0.3], [mid, top + 0.7, z0 - 0.3], roof); s.quad([x1 + 0.3, top, z1 + 0.3], [x1 + 0.3, top, z0 - 0.3], [mid, top + 0.7, z0 - 0.3], [mid, top + 0.7, z1 + 0.3], roof);
    s.quad([x1, top, z0], [x0, top, z0], [mid, top + 0.7, z0], [mid, top + 0.7, z0], wall); s.quad([x0, top, z1], [x1, top, z1], [mid, top + 0.7, z1], [mid, top + 0.7, z1], wall);
    for (const x of [-16.6, -14, -9.4, -4.6]) { box(x, g + 1.75, z0 - 0.03, 1.7, 1.05, 0.08, '#e8e8e2'); box(x, g + 1.75, z0 - 0.06, 1.56, 0.92, 0.08, '#2a343b'); box(x, g + 1.75, z0 - 0.08, 0.05, 0.92, 0.08, '#8b8f8e'); } box(-14.3, g + 1.5, z0 - 0.25, 0.65, 0.45, 0.5, '#d9d8cf'); post(-17.9, z0 - 0.3, 4.6, '#c4c4ba', 0.09); box(-17.6, g + 1.3, z0 - 0.12, 0.3, 0.55, 0.2, '#cfcfc6');
    for (const [x, h] of [[-5, 1.5], [-9, 0.9], [-10, 1.1]]) s.add(new THREE.CylinderGeometry(0.16, 0.16, h, 8), M(x, top + 0.4 + h / 2, z0 + 3), '#c9ccce');
    const ay = ground(-21, -122); box(-19.5, ay + 1.75, -122.45, 2.2, 3.5, 12.5, '#efefea'); box(-20.6, ay + 1.4, -125, 0.06, 2.8, 3.4, '#1d2023'); box(-20.6, ay + 1.2, -119.5, 0.06, 2.1, 1, '#5b4a3f'); for (const x of [-19.1, -20]) box(x, ay + 1.7, -128.72, 0.4, 1.5, 0.06, '#4a4038');
    // The fence with its barbed wire, then the gate: a rusty steel frame, a grey wire door and a keypad box, with no number on it.
    for (const [p, q] of FENCE) { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 3)), ry = Math.atan2(p[1] - q[1], q[0] - p[0]); for (let i = 0; i <= n; i++) post(p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n, 2.6); for (let i = 0; i < n; i++) { const x = p[0] + (q[0] - p[0]) * (i + 0.5) / n, z = p[1] + (q[1] - p[1]) * (i + 0.5) / n; for (const h of [2.1, 2.3, 2.5]) s.add(new THREE.BoxGeometry(l / n, h < 2.2 ? 0.05 : 0.015, 0.02), M(x, ground(x, z) + h, z, ry), '#9ba1a5'); } }
    const { x, z } = GATE, y = ground(x, z), rust = '#6e4a35', bar = '#a9adad'; for (const e of [-0.58, 0.58]) box(x + e, y + 1.2, z, 0.1, 2.4, 0.1, rust); box(x, y + 2.36, z, 1.26, 0.09, 0.1, rust); const door = new Soup(), part = (a: number, b: number, c: number, w: number, h: number, d: number, col: string) => door.add(new THREE.BoxGeometry(w, h, d), M(a, b, c), col); for (const e of [-0.49, 0.49]) part(0.475 + e, 1.17, 0, 0.05, 2.2, 0.05, bar); for (const h of [0.1, 1.05, 2.25]) part(0.475, h, 0, 1, 0.05, 0.05, bar); part(0.83, 1.1, -0.06, 0.16, 0.32, 0.1, '#8d9294'); this.leaf.position.set(x - 0.475, y, z); this.leaf.add(this.solid(door)); this.root.add(this.leaf); post(x - 0.72, z, 2.9, '#a9adad', 0.05);
    // The line crew's pickups, noses to the building, with the way to the gate left clear.
    const cars = new Soup();
    for (const [px, c] of CREW) { const pz = CREW_Z, m = M(px, ground(px, pz), pz, (px * 7 % 1) * 0.05), at = (o: THREE.BufferGeometry, ax: number, ay2: number, az: number, col: string, rz = 0) => cars.add(o, new THREE.Matrix4().makeRotationZ(rz).setPosition(ax, ay2, az).premultiply(m), col);
      at(new THREE.BoxGeometry(1.95, 0.5, 5.7), 0, 0.72, 0, c); at(new THREE.BoxGeometry(1.9, 0.3, 1.5), 0, 1.1, 2, c); at(new THREE.BoxGeometry(1.7, 0.62, 1.9), 0, 1.45, 0.35, '#20282e'); at(new THREE.BoxGeometry(1.62, 0.07, 1.75), 0, 1.79, 0.3, c); for (const e of [-0.9, 0.9]) { at(new THREE.BoxGeometry(0.12, 0.42, 2), e, 1.16, -1.75, c); at(new THREE.BoxGeometry(0.2, 0.3, 0.06), e * 0.95, 0.95, -2.86, '#a3221c'); for (const w of [-1.75, 1.85]) at(new THREE.CylinderGeometry(0.4, 0.4, 0.28, 14), e, 0.4, w, '#17181a', Math.PI / 2); } at(new THREE.BoxGeometry(1.8, 0.42, 0.1), 0, 1.16, -2.78, c); at(new THREE.BoxGeometry(1.9, 0.16, 0.14), 0, 0.55, -2.92, '#b9bcbd'); at(new THREE.BoxGeometry(1.66, 0.03, 1.95), 0, 0.985, -1.75, '#33373a'); }
    this.cars = this.solid(cars); this.root.add(this.cars);
    // A pole sign near the gate, seen from both ways along the road and lit at sunset.
    const [sx, sz] = [-24.4, -134.8], sy = ground(sx, sz), c = document.createElement('canvas'); c.width = 512; c.height = 640; drawDessna(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; post(sx, sz, 4.6, '#8f979b', 0.11); s.add(new THREE.BoxGeometry(2.08, 2.58, 0.26), M(sx, sy + 5.8, sz, 2.2), '#c3c8ca');
    const face = new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, emissive: '#fff', emissiveMap: t, emissiveIntensity: 0 }); face.onBeforeRender = () => { face.emissiveIntensity = DUSK.value * 0.7; }; for (const e of [0, Math.PI]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.5), face); q.rotation.y = 2.2 + e; q.position.set(sx + Math.sin(2.2 + e) * 0.14, sy + 5.8, sz + Math.cos(2.2 + e) * 0.14); q.name = 'dessna'; this.root.add(q); }
  }

  /** Lamps of the airport at sunset: floodlights, the terminal's apron, blue taxiway edges, white runway edges, and two lit doors. Places are estimated. */
  private lights() {
    const pos: number[] = [], col: number[] = [], size: number[] = [], put = (x: number, up: number, z: number, c: string, m: number, streak = 0) => { const y = ground(x, z) + up, q = new THREE.Color(c); pos.push(x, y, z); col.push(q.r, q.g, q.b); size.push(m); if (streak) this.streaks.push({ x, y, z, c, w: streak }); };
    put(113, 8.2, -9.6, '#d8fff2', 7, 1.5); for (const x of [-17.8, 2.4]) put(x, 7.4, -13.1, '#ffd98a', 4.2, x > 0 ? 0.8 : 0.7); put(113, 3, -18, '#c9ffe8', 0.1, 1.1); for (const [x, z] of [[-62, -20], [92, 6], [-120, -122], [26, -112]]) for (const e of [-1, 1]) put(x + e * 2.2, 11.1, z, '#ffe0ae', 2.4, e > 0 && z > -100 ? 0.7 : 0);
    for (let x = 398; x <= 604; x += 26) put(x, 14, 124, '#fff0d2', 3.4, x % 52 < 26 ? 0.9 : 0); for (const x of [650, 700, 760, 830, 900]) put(x, 13, 40, '#ffd9a0', 3, 0.8); put(TOWER.x, 39, TOWER.z, '#ff3524', 2.4); for (const [x, z] of [[-240, -118], [-300, -124], [-150, -60], [-205, -70]]) put(x, 9, z, '#e9f2ff', 2.6, 0.9); for (const x of [150, 230, 300, 360]) put(x, 8, -120, '#ffbf73', 1.8);
    const edge = (a: number[], from: number, off: number, gap: number, reach: number, c: string, m: number) => { const p = pairs(a, from); for (let i = 1; i < p.length; i++) { const [u, v] = [p[i - 1], p[i]], l = Math.hypot(v[0] - u[0], v[1] - u[1]); for (let d = gap / 2; d < l; d += gap) for (const e of [-off, off]) { const x = u[0] + (v[0] - u[0]) * d / l - (v[1] - u[1]) / l * e, z = u[1] + (v[1] - u[1]) * d / l + (v[0] - u[0]) / l * e; if (Math.hypot(x, z) < reach && Math.hypot(x, z) > 130) put(x, 0.45, z, c, m); } } };
    for (const a of MAP.taxi) edge(a, 0, 13, 34, 1100, '#2f5dff', 0.7); for (const a of MAP.runway) edge(a, 0, 24, 60, 2600, '#fff3d6', 0.9);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1)); const k = { value: 1 };
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { k }, vertexShader: 'attribute float size;varying vec3 c;uniform float k;void main(){c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(k*projectionMatrix[1][1]*size/gl_Position.w,2.5,160.);}', fragmentShader: 'varying vec3 c;void main(){float r=length(gl_PointCoord*2.-1.);float a=smoothstep(1.,0.,r);gl_FragColor=vec4(c*a*a*.5+(c*.5+.5)*smoothstep(.32,.08,r),1.);\n#include <colorspace_fragment>\n}' }));
    m.onBeforeRender = r => { k.value = r.domElement.height / 2; }; m.frustumCulled = false; m.renderOrder = 6; this.night.add(m);
    // The cargo door standing open, and the main hangar with people still at work.
    const s = new Soup(), y = Math.min(ground(114, -42), ground(114, -10)); s.quad([113.9, y, -23], [113.9, y, -14.6], [113.9, y + 5.1, -14.6], [113.9, y + 5.1, -23], '#e6fff3'); s.quad([12.05, 0, -97], [12.05, 0, -71.5], [12.05, 7.3, -71.5], [12.05, 7.3, -97], '#ffe9c4');
    const lit = new THREE.Mesh(s.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false })); this.night.add(lit); this.root.add(this.night);
  }
}
/** Ground height out to the edge of town, from whichever grid covers the point. */
function heightFar(x: number, z: number) { const r = Math.hypot(x, z); if (r < NEAR.r1 * 0.98) return ground(x, z); const i = Math.min(FAR.rings - 1, Math.round(Math.log(r / FAR.r0) / Math.log(FAR.r1 / FAR.r0) * (FAR.rings - 1))), v = far16[i * FAR.az + Math.round(((Math.atan2(-x, z) / (2 * Math.PI) + 1) % 1) * FAR.az) % FAR.az]; return v === -32768 ? -140 : v * FAR.unit; }
