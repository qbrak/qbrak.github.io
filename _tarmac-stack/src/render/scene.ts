import { DEPTH, finer } from './gfx/depth.ts';
import { AngleDial } from './angle-dial.ts';
import { pastEaves } from './eaves.ts';
import type { Mood } from './driver.ts';
import { lean } from './lean.ts';
import { BarMesh } from './bar-mesh.ts';
import { TugMesh, tailpipe, type Rig } from './tug-mesh.ts';
import type { Lamps } from './headlights.ts';
import { LoaderMesh, STACK } from '../snow/loader.ts';
import type { Digger } from '../snow/digger.ts';
import type { DashReading } from './dash.ts';
import { ready } from './climb.ts';
import { Smoke } from './smoke.ts';
import * as THREE from 'three';
import { clamp, heading, patches, patchesAt, headX, planHull, rad, toWorld, type Aircraft, type AircraftSpec, type Pose, type Towbar, type TowWorld, type Tug, type Zone } from '../engine/index.ts';
import { AircraftMesh, cyl, dark, metal, rubber, std, wheel } from './aircraft-mesh.ts';
import { AIR } from './air.ts';
import type { Parked } from './parked-planes.ts';
import { Airfield, frontOf, stood, SUN, type Site } from './billings.ts';
import { Laid, layAt, layBoth } from './swell.ts';
import { Precip, type Shelter } from './precip.ts';
import { HEAVEN, LIGHT, YEAR, lightUp, settle } from './sky.ts';
import { Soup } from './soup.ts';
import { Hangar, hangarWall } from './hangar.ts';
import { beam, mast } from './beams.ts';
import { CREW, FRAME, MIRROR } from './gfx/frame.ts';
import { LIE } from './gfx/mirror.ts';
import { WalkerFigure, type Signal as Arms } from './walker/figure.ts';
import { CartMesh } from './cart-mesh.ts';
import { dress } from './gfx/finish.ts';
import { Gfx } from './gfx/gfx.ts';
import { toned, WORK_LIGHT } from './gfx/tone.ts';
import { onQuality, quality } from './gfx/quality.ts';
import { Contact, PRESS, tyreWidth, type Foot } from './contact.ts';
import { SNOW, type SnowLook } from '../snow/look.ts';
import { standIns } from './people/asset.ts';
import type { SnowLayer } from '../snow/layer.ts';
import { NEAR, faceWest } from '../game/tie-spots.ts';
import type { PlaneSnow } from '../snow/planes.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const WHITE = new THREE.Color(1, 1, 1);

const flat = (pts: { x: number; z: number }[]) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p.x, -p.z))), g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g; };

/** Mesh fence on steel posts, for obstacles that are not a building. */
function fence(o: { x: number; z: number; w: number; d: number; h: number; yaw?: number }) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.strokeStyle = 'rgba(196,202,206,.95)'; g.lineWidth = 3; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } const t = new THREE.CanvasTexture(c), l = Math.max(o.w, o.d); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(l / 0.35, o.h / 0.35);
  const s = new Soup(), a = new THREE.Group(); for (let x = -l / 2; x <= l / 2 + 0.01; x += 3) s.box(x - 0.04, 0, -0.04, x + 0.04, o.h, 0.04, '#aab0b3', 'y'); s.box(-l / 2, o.h - 0.06, -0.03, l / 2, o.h, 0.03, '#aab0b3'); const thick = Math.min(o.w, o.d) / 2; s.box(-l / 2, 0, -thick, l / 2, 0.12, thick, '#e2b52a', 'y');
  const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })), n = new THREE.Mesh(new THREE.PlaneGeometry(l, o.h), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.castShadow = true; n.position.y = o.h / 2; n.renderOrder = 1; a.add(m, n); a.position.set(o.x, 0, o.z); a.rotation.y = (o.yaw ?? 0) + (o.d > o.w ? Math.PI / 2 : 0); return a;
}
type Shade = { t: THREE.Texture; size: number; x: number }; const softs = new Map<string, Shade>();
/** A picture of shade, drawn far off the canvas so that only its blurred shadow lands on it. Works in every browser, unlike a filter. */
function shade(key: string, size: number, x: number, draw: (put: (blur: number, dark: number, pts: { x: number; z: number }[]) => void) => void) {
  let k = softs.get(key); if (k) return k; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, f = n / size; g.shadowColor = '#000'; g.shadowOffsetX = 1000;
  draw((blur, dark, pts) => { g.shadowBlur = f * blur; g.globalAlpha = dark; g.beginPath(); for (const p of pts) g.lineTo((p.x - x) * f + n / 2 - 1000, p.z * f + n / 2); g.fill(); }); k = { t: new THREE.CanvasTexture(c), size, x }; k.t.flipY = false; softs.set(key, k); return k;
}
const pad = (x: number, z: number, a: number, b: number) => [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => ({ x: x + p, z: z + q }));
/** Under an aircraft: wide and faint below the wing, tight and dark where a tyre meets the ground. */
const underPlane = (s: AircraftSpec) => { const h = planHull(s), x0 = Math.min(...h.map(p => p.x)), x1 = Math.max(...h.map(p => p.x)); return shade(s.id, Math.max(x1 - x0, s.span) + 3, (x0 + x1) / 2, put => { for (const q of patches(s)) if (!/propeller/.test(q.name)) put(q.lo < 0.1 ? 0.3 : Math.max(0.4, Math.min(1.9, q.lo * 0.62)), Math.max(0.3, 0.95 - q.lo * 0.16), q.pts); }); };
/** Under the tug, whose floor is a hand's breadth or two off the ground: nearly black in the middle, and at each tyre. */
const underTug = (t: Tug) => { const s = t.spec; return shade(`tug ${s.length} ${s.width}`, s.length + 2.4, 0, put => { put(0.55, 0.8, pad(0, 0, s.length / 2 - 0.12, s.width / 2 - 0.1)); put(0.25, 0.55, pad(0, 0, s.length / 2 - 0.3, s.width / 2 - 0.25)); for (const w of t.wheels) put(0.12, 0.9, pad(w.at.x, w.at.z, s.wheelR * 0.42, s.wheelR * 0.33)); }); };
/** Soft shade on the ground under an aircraft or the tug: faint in the open, stronger under a hangar's lamps, where the sun does not reach. On snow it lies on top, in the shape of the snow. */
const FOLDS = 20;
class Soft {
  private high = false; private laid = { x: NaN, z: 0, yaw: 0, n: 0 };
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  constructor(readonly a: { pose: Pose }, k: Shade) {
    const g = new THREE.PlaneGeometry(k.size, k.size, FOLDS, FOLDS); g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); g.translate(k.x, 0, 0); this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#14171c', alphaMap: null, map: null, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2.5 })); this.mesh.material.map = k.t; this.mesh.position.y = 0.01; this.mesh.renderOrder = -1;
  }
  update(inside: boolean, dt: number, snow: ((x: number, z: number) => number) | null = null) { /* Under a grey sky all light comes from above and this is the only shadow there is. */ const flat = 0.42 + 0.30 * (1 - AIR.through); const p = this.a.pose, m = this.mesh; m.position.x = p.x; m.position.z = p.z; m.rotation.y = p.yaw; const q = m.material; q.opacity += ((inside ? 0.9 : flat) - q.opacity) * (dt ? 1 - Math.exp(-dt * 3) : 1);
    if (!snow && !this.high) return; const L = this.laid; /* Standing still it only follows the falling snow, now and then. */ if (snow && this.high && dt && ++L.n < 20 && Math.abs(p.x - L.x) + Math.abs(p.z - L.z) + Math.abs(p.yaw - L.yaw) < 0.01) return; Object.assign(L, { x: p.x, z: p.z, yaw: p.yaw, n: 0 }); this.high = !!snow; const at = m.geometry.attributes.position as THREE.BufferAttribute, c = Math.cos(p.yaw), s = Math.sin(p.yaw); for (let i = 0; i < at.count; i++) { const x = at.getX(i), z = at.getZ(i), h = snow ? snow(p.x + x * c + z * s, p.z - x * s + z * c) : 0; at.setY(i, h > 0.02 ? h + 0.012 : 0); } at.needsUpdate = true; m.geometry.computeBoundingSphere();
  }
}
/** One walker as `Walkers` in the game keeps them. */
export interface Shown { x: number; z: number; yaw: number; speed: number; signal: Arms; held: number }

/** Paint of the limit arcs, kept for good: a paint thrown away takes its shader with it, and that would be built again while driving. */
const ARCS = new Map<string, THREE.MeshBasicMaterial>(), arcPaint = (color: string, opacity: number) => { let m = ARCS.get(color); if (!m) ARCS.set(color, m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 })); return m; };
/** Limit lines on the ground for the driver. */ const LANE: THREE.MeshBasicMaterialParameters = { vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -5 };
const NEEDLE = new THREE.MeshBasicMaterial({ color: '#fff', polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -6 });
const UP = V(0, 1, 0);
export type View = 'chase' | 'top' | 'wing' | 'pov';
/** The nearest thing that is still drawn for somebody on foot, metres: in the lobby and out on the ramp. */ export const CLOSE = { room: 0.04, out: 0.1 };
export class TowScene {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(48, 1, 0.1, 4000); readonly renderer: THREE.WebGLRenderer;
  private gfx: Gfx; private sky = new THREE.HemisphereLight('#c4d8ec', '#8f8270', 1.0); private dyn = new THREE.Group(); private planes: (AircraftMesh | CartMesh)[] = []; private bars = new Map<string, BarMesh>(); tug!: Rig; private sun: THREE.DirectionalLight; private zoneMat!: THREE.MeshBasicMaterial; private zoneFill!: THREE.MeshBasicMaterial;
  /** Arrow hanging over the parking box. */ private marker: THREE.Mesh | null = null; private markerY = 0; private plan = new THREE.Group(); private limit = new THREE.Group(); private needle!: THREE.Mesh; private gap: THREE.Line; private limitFor: Towbar | null = null; private target = V(0, 1, 0); private cam = { az: 0, el: 0.42, dist: 14 };
  /** Billings Logan, around the ramp. */ private field: Airfield; private hangar: Hangar | null = null; private soft: Soft[] = []; private contact = new Contact(); /** Floodlight over the work, on at sunset. */ private flood = new THREE.PointLight('#e6f1ff', 0, WORK_LIGHT.reach, WORK_LIGHT.decay); private fill = 1; private env = 0.42;
  view: View = 'chase'; orbit: { az: number; el: number; zoom: number; /** Turned round to look back, on top of what a finger has turned. */ back?: number } = { az: 0, el: 0, zoom: 1 }; world!: TowWorld;
  constructor(canvas: HTMLCanvasElement) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, ...DEPTH, powerPreference: 'high-performance' }); finer(r);
    this.field = new Airfield(r, this.scene); this.scene.environmentIntensity = 0.42;
    this.scene.add(this.sky); const sun = this.sun = new THREE.DirectionalLight('#ffd9a6', 3.4); sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; this.scene.add(sun, sun.target); this.gfx = new Gfx(r, sun);

    this.flood.castShadow = false; this.scene.add(this.job, this.precip.root); this.job.add(this.flood); this.scene.fog = this.fog;
    // A lean picture has flat clouds and few drops: weather gets simpler before driving gets slower.
    onQuality((l, q) => { const n = q.lean ? 0 : l > 1 ? 2 : 1; this.precip.setLevel(n); this.precip.light = q.post; this.field.thrift = q.lean; this.glowing = q.post; });

    this.track.frustumCulled = false; this.track.visible = false; this.job.add(this.contact.mesh, this.heads.glow, this.dyn, this.plan, this.limit, this.track, this.smoke.root, this.dial.root); this.gfx.over = this.dial.root;
    this.gap = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 0, 0)]), new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false })); this.gap.frustumCulled = false; this.gap.renderOrder = 5; this.gap.visible = false; this.job.add(this.gap);
  }
  /** Metres the real buildings stand further back than usual (negative) for the next `load`, or null to work it out from the job. */ back: number | null = null;
  /** Which hangar row the work is at. */ site: Site = 'ramp';
  load(world: TowWorld, zone: Zone | null, plan: { pose: Pose; id: string }[], site: Site = 'ramp', box: Zone | null = null) {
    this.hangar?.dispose(); this.hangar = null;
    this.tug?.driver.dispose(); this.danger = null; this.zoneAt = zone; this.world = world; this.dyn.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const q = m.material as THREE.MeshStandardMaterial; q.map?.dispose(); } }); this.dyn.clear(); this.setPlan([]); this.bars.clear(); this.clearLimit(); this.limitFor = null;
    this.planes = world.aircraft.map(a => { const m = a.spec.cart ? new CartMesh(a) : new AircraftMesh(a); this.dyn.add(m.root); return m; }); for (const [k, b] of world.bars) { const m = new BarMesh(b); this.bars.set(k, m); this.dyn.add(m.root); }
    this.hand = null; this.climbed = 0; this.tug = world.tug.spec.id === 'loader' ? new LoaderMesh(world.tug, this.digger) : new TugMesh(world.tug); this.dyn.add(this.tug.root);
    this.planes.forEach((p, i) => dress(p.root, undefined, this.loads[i] ??= { value: 0 })); for (const b of this.bars.values()) dress(b.root); dress(this.tug.root, o => o === this.tug.driver.root, this.tugLoad);
    const walls = world.obstacles.filter(hangarWall); if (zone && walls.length === 3) { this.hangar = new Hangar(zone, walls, world.door); this.job.add(this.hangar.root); }
    // In front of the hangar line: the job's back edge lies along the front of the real buildings.
    const a0 = world.aircraft[0], front = this.back ?? (this.hangar ? 0 : frontOf(zone, headX(a0.spec) + world.bars.get(a0.id)!.spec.length + world.tug.spec.length)), mid = this.hangar?.middle; this.front = this.hangar ? null : front; this.flood.position.set(mid?.x ?? 0, (this.hangar?.eave ?? 8) + 1, mid ? Math.max(...walls.map(o => o.z + o.d / 2)) + 9 : front - 6);
    if (this.hangar) this.hangar.light(FRAME.hall.value, FRAME.hallTop.value); else FRAME.hall.value.set(1, 1, -1, -1);
    // Ground the job needs: every aircraft and the space, with room for the longest one to swing round.
    const long = Math.max(0, ...world.aircraft.map(a => a.spec.length)), on = [...world.aircraft.map(a => a.pose), ...(zone && Math.abs(zone.z) < 1000 ? [zone] : []), ...(box ? [box] : [])], busy = on.length ? [{ x0: Math.min(...on.map(p => p.x)) - long * 0.8, x1: Math.max(...on.map(p => p.x)) + long * 0.8, z0: Math.min(...on.map(p => p.z)) - long * 0.8, z1: Math.max(...on.map(p => p.z)) + long * 0.8 }] : []; if (faceWest(site)) for (const b of busy) b.x1 += 10; /* The tug works on that side. */ if (this.spare) busy.push(this.spare); /* On a tie-down nothing crosses the ground beyond the planes themselves. */ const tight = faceWest(site) ? [...world.aircraft.map(a => { const r = Math.max(a.spec.length, a.spec.span) / 2; return { x0: a.pose.x - r, x1: a.pose.x + r, z0: a.pose.z - r, z1: a.pose.z + r }; }), ...(zone ? [{ x0: zone.x - zone.w / 2, x1: zone.x + zone.w / 2, z0: zone.z - zone.d / 2, z1: zone.z + zone.d / 2 }] : []), ...(this.spare ? [this.spare] : [])] : busy; this.busy = busy;
    this.site = site;
    this.stage = () => { this.field.place(site, front, !!this.hangar, this.flood.position, busy, tight); this.upright(this.field.upright); lean(this.field.root); }; this.stage(); quality.pause();
    { const z = zone, h = this.hangar, on = h && z; YEAR.roofV.value.set(on ? z.x - z.w / 2 - 0.45 : 1, on ? z.x + z.w / 2 + 0.45 : -1, on ? z.z - z.d / 2 - 0.45 : 1, on ? z.z + z.d / 2 - 0.02 : -1); YEAR.roofY.value = h?.eave ?? 0; const r = YEAR.roofV.value; this.roof = on ? { x0: r.x, x1: r.y, z0: r.z, z1: r.w, top: h.eave + z.w / 18 } : null; this.precip.shelter(this.roof); }
    /* Kept from job to job, because tyres and propellers share their materials. */ this.planes.forEach((p, i) => settle(p.root, this.loads[i])); settle(this.tug.root, this.tugLoad); if (this.hangar) settle(this.hangar.root, this.roofLoad); this.air(0, true);

    this.soft = [...this.planes.map(p => new Soft(p.a, underPlane(p.a.spec))), new Soft({ get pose() { const b = world.tug.body; return { x: b.pos.x, z: b.pos.z, yaw: b.yaw }; } }, underTug(world.tug))]; for (const q of this.soft) this.dyn.add(q.mesh);
    /* A tyre is pressed a little flat by what stands on it. */ for (const p of this.planes) for (const w of p.wheels) w.m.position.y -= w.r * PRESS;
    this.contact.set([...this.planes.flatMap(p => p.wheels), ...this.tug.wheels].map(({ m, r }) => ({ m, r, w: tyreWidth(m) })).concat([...this.bars.values()].flatMap(b => b.wheels)));
    for (const o of world.obstacles) if (!hangarWall(o) && o.name !== 'door head' && !o.unseen) this.dyn.add(o.name === 'low beam' ? beam(o) : o.name === 'light mast' ? mast(o) : fence(o)); // The hangar draws its own door head.
    this.zonePaint = new THREE.Group(); this.dyn.add(this.zonePaint); this.zoneArea = null;
    if (zone) {
      this.zoneArea = zone; this.zoneMat = new THREE.MeshBasicMaterial({ color: '#fff', polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -3 }); this.zoneFill = new THREE.MeshBasicMaterial({ color: '#2f79c4', transparent: true, opacity: this.hangar ? 0.07 : 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 });
      const q = (w: number, d: number, x: number, z: number, m: THREE.Material) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, 0.012, z); this.zonePaint.add(p); }, t = 0.28, { x, z, w, d } = zone;
      if (zone.ties) this.paintTies(zone.ties); else { q(w, d, x, z, this.zoneFill); q(w + t, t, x, z - d / 2, this.zoneMat); q(w + t, t, x, z + d / 2, this.zoneMat); q(t, d, x - w / 2, z, this.zoneMat); q(t, d, x + w / 2, z, this.zoneMat); }
      if (box) { const e = this.zoneMat, { x, z, w, d } = box; q(w, d, x, z, new THREE.MeshBasicMaterial({ color: '#2f79c4', transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -2 })); q(w + t, t, x, z - d / 2, e); q(w + t, t, x, z + d / 2, e); q(t, d, x - w / 2, z, e); q(t, d, x + w / 2, z, e); }
    }
    this.marker = null; if (zone) { const r = Math.min(zone.w, zone.d) * (this.hangar ? 0.05 : 0.09); this.marker = new THREE.Mesh(new THREE.ConeGeometry(r, r * 2.2, 4), new THREE.MeshBasicMaterial({ color: '#2f8fe8' })); this.marker.rotation.x = Math.PI; this.markerY = Math.max(6, ...world.aircraft.map(a => a.spec.height)) + r * 1.6; if (this.hangar) this.markerY = this.hangar.eave + zone.w * 0.06 + r * 1.8; this.marker.position.set(zone.x, this.markerY, zone.z); this.dyn.add(this.marker); }
    lean(this.dyn); if (this.hangar) lean(this.hangar.root);
    this.setPlan(plan);
    this.smoke.clear();
    this.plan.visible = false; this.orbit = { az: 0, el: 0, zoom: 1 }; this.update(0, 0, null, true);
  }
  /** The picture is made in light first, and toned at the end. */ private glowing = false; private stage = () => {};
  /** Follow AIR: sun or moon, sky light, fog, lamps, falling rain and snow, and the snow that settles. The one place where the light changes. */
  private air(dt: number, now: boolean) {
    // New weather costs something else to draw, so the frame time is judged afresh.
    if (AIR.kind !== this.kind) { this.kind = AIR.kind; quality.pause(); }
    lightUp(dt, this.bolt); const l = AIR.light, k = 0.0035, keep = !now && AIR.flash < 0.2 && SUN.distanceToSquared(this.aimed.set(l.x, l.y, l.z)) < k * k; if (!keep) SUN.set(l.x, l.y, l.z);
    this.sun.color.copy(LIGHT.sun); this.sun.intensity = LIGHT.power; this.sky.color.copy(LIGHT.up); this.sky.groundColor.copy(LIGHT.down); 
    // By day the picture of the sky gives nearly all the soft light, so that things show form; after sunset the plain sky light helps.
    const day = THREE.MathUtils.smoothstep(AIR.sunAlt, -3, 14), H = HEAVEN; this.sun.intensity *= 1.04 + 0.08 * day; this.sun.shadow.intensity = 0.75 + 0.25 * day; this.fill = (LIGHT.fill - AIR.flash * 1.6) * (0.65 - 0.5 * day) + AIR.flash * 1.6; this.env = LIGHT.env * (1.1 + 0.8 * day); /* In clear sunshine most light comes from the sun itself, and shade is a third or less as bright. With more sky light than that, walls look flat and airplanes seem to float. Under cloud nothing changes. */ const crisp = THREE.MathUtils.smoothstep(AIR.sunAlt, 6, 22) * AIR.through; /* A low sun gets more, or the ground would go dark, and snow keeps more of the sky, for it throws light back into every shade. */ this.sun.intensity *= 1 + crisp * (0.30 + 0.28 * (1 - THREE.MathUtils.smoothstep(AIR.sunAlt, 22, 50))); this.env *= 1 - 0.42 * crisp * (1 - 0.5 * Math.max(AIR.snowLand, AIR.snowRamp));
    // What glossy things see below the horizon, and what comes in through a hangar's door.
    const door = FRAME.doorGlow.value.copy(H.skyLow.value).lerp(H.skyMid.value, 0.6).multiplyScalar(0.8); door.r += H.glowB.value.r * 0.12; door.g += H.glowB.value.g * 0.12; door.b += H.glowB.value.b * 0.12; door.lerp(H.hazeC.value, H.mist.value.x);
    FRAME.groundGlow.value.copy(LIGHT.sun).multiplyScalar(this.sun.intensity * Math.max(0, l.y) * 0.1).add(this.drops.copy(door).multiplyScalar(0.3)).multiplyScalar(1 + 2 * AIR.snowRamp); FRAME.wet.value = Math.max(AIR.wet, AIR.ice * 0.02); FRAME.rain.value = AIR.rain;
    this.fog.color.copy(H.hazeC.value); if (!this.glowing) toned(this.fog.color); /* Up above a big aircraft the camera stands further off than one can see in a blizzard. Fog may veil what the driver works with, not hide it. */ HEAVEN.sight.value = Math.max(AIR.sight, this.walked || this.gaze || this.view === 'pov' ? 0 : this.cam.dist * 4.5); this.fog.density = 1.73 / HEAVEN.sight.value;
    // The lamp stays in the scene and only dims, because taking a light away would compile every shader again in the middle of a tow.
    this.flood.intensity = AIR.lamps * (WORK_LIGHT.dusk + WORK_LIGHT.night * THREE.MathUtils.smoothstep(-AIR.sunAlt, 5, 12)); this.field.weather(dt, now);
    const out = (a: Aircraft) => !this.hangar?.covers(a.pose.x, a.pose.z), cold = AIR.temp < 1; this.planes.forEach((p, i) => { const q = this.loads[i]; if (now) q.value = out(p.a) && cold && AIR.snow > 0.05 ? AIR.snowLand * 0.5 : 0; else q.value = Math.min(0.55, Math.max(0, q.value + dt * (out(p.a) ? AIR.snow * 0.011 - Math.max(0, AIR.temp - 0.5) * 0.004 - (AIR.rain > 0.05 ? 0.03 : 0) - (AIR.gust > 9 && !AIR.snow ? 0.006 : 0) - Math.min(0.012, p.a.speed * 0.004) : -0.004))); }); this.roofLoad.value = AIR.snowLand; { const v = Math.abs(this.tug.t.forwardSpeed); /* What lies on the tug blows and shakes off while it drives, and gathers again while it stands. */ this.shed = Math.min(1, Math.max(0, this.shed + (now ? 0 : dt * (v > 0.5 ? v * 0.006 : -0.015)))); } this.tugLoad.value = this.tug instanceof LoaderMesh ? /* It stood outside all night, and its engine has melted some of it off the hood. */ AIR.snowLand * 0.34 : this.loads[0] ? this.loads[0].value * 0.7 * (1 - 0.75 * this.shed) : 0;
    if (this.coats) this.planes.forEach((p, i) => { this.loads[i].value = Math.min(0.42, this.coats!.least(p.a.id) * 0.06); });

  }
  private fog = new THREE.FogExp2('#ffffff', 0); private aimed = new THREE.Vector3(); private loads: { value: number }[] = []; private tugLoad = { value: 0 }; /** How much of its snow the tug has lost, 0 to 1. It has been driven today. */ private shed = 0.65; private roofLoad = { value: 0 }; private bolt = 0; readonly precip = new Precip(); private drops = new THREE.Color(); private kind = '';

  /** A lightning strike: `azimuth` as atan2(x, z). */ strike(azimuth: number, metres: number, soft: boolean) { this.bolt = azimuth; this.precip.strike(azimuth, metres, soft); }
  /** Is this point under the hangar roof? */ covered(x: number, z: number) { return !!this.hangar?.covers(x, z); }
  /** Look at the sky, in this part of the canvas in CSS pixels, while the player chooses the weather. */ gaze: { x: number; y: number; w: number; h: number } | null = null;
  /** 1 with the camera's subject under the hangar roof, 0 outside. */ get indoors() { if (this.lobby) return 1; const h = this.hangar, p = this.walked || this.view === 'pov' ? this.camera.position : this.target; return h?.covers(p.x, p.z) ? 1 : 0; }
  /** The weather was changed by hand: bring the sky, its reflections and the ground up to date at once. */ refresh() { this.air(0, true); }
  /** Paint where each aircraft should end up on the ground, shaped like the aircraft. */
  setPlan(plan: { pose: Pose; id: string }[]) {
    for (const o of this.plan.children) { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); } this.plan.clear();
    for (const p of plan) {
      const a = this.world.aircraft.find(q => q.id === p.id); if (!a) continue; const shapes = patchesAt(a.spec, p.pose).filter(q => !/gear|propeller/.test(q.name)).map(q => new THREE.Shape(q.pts.map(v => new THREE.Vector2(v.x, -v.z)))), g = new THREE.ShapeGeometry(shapes); g.rotateX(-Math.PI / 2);
      const f = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 })); f.position.y = 0.012; this.plan.add(f);
      const n = heading(p.pose.yaw), c = V(p.pose.x, 0.07, p.pose.z); this.plan.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(planHull(a.spec).map(q => { const v = toWorld(q, p.pose); return V(v.x, 0.06, v.z); })), new THREE.LineBasicMaterial({ color: '#ffe27a' }))); this.plan.add(new THREE.ArrowHelper(V(n.x, 0, n.z), c, a.spec.length * 0.35, '#ffe27a', a.spec.length * 0.08, a.spec.length * 0.06));
    }
  }
  private plans = false; set showPlan(v: boolean) { this.plans = this.plan.visible = v; } get showPlan() { return this.plans; }
  private track = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 }));
  /** Ground tracks of the wingtips and tail for a predicted path. Frames from `hit` on are drawn red. */
  /** Where the driver is looking in the driver's-eye view, radians from straight ahead. */ glance = 0; private look = 0; private lean = 0;
  /** Show the driver's face, for the start and result cards. */ portrait = false; /** Somebody standing on the ramp to look at instead, and how tall they are. */ visit: { x: number; z: number; tall: number } | null = null; /** Line of the buildings in this job, or null at a hangar. */ front: number | null = 0;
  private shot = ''; private since = 9; /** The next picture is taken from where the camera should be, without gliding there. */ cut() { this.jump = true; } private jump = false; private from = { az: 0, el: 0, dist: 1, x: 0, y: 0, z: 0 };
  /** Bar to show in close-up while hooking up. */ close: Towbar | null = null;
  /** Set on tight-stand jobs so the top view frames the spot. */ spot: Zone | null = null;
  /** Watch this spot from this side instead of following the tug. */ stand: { x: number; z: number; az: number; dist: number } | null = null;
  /** Another point the top view keeps in sight. */ also: { x: number; z: number } | null = null;
  setPath(spec: AircraftSpec | null, path: Pose[], hit: number) {
    this.track.visible = !!spec && path.length > 2; if (!spec || path.length < 3) return;
    const hull = planHull(spec), by = (f: (p: { x: number; z: number }) => number) => hull.reduce((a, b) => (f(b) > f(a) ? b : a)), pts = [by(p => p.z), by(p => -p.z), by(p => -p.x)], pos: number[] = [], col: number[] = [], w = 0.09 + spec.span * 0.003;
    const quad = (a: { x: number; z: number }, b: { x: number; z: number }, red: boolean) => { const l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 1e-3) return; const nx = -(b.z - a.z) / l * w, nz = (b.x - a.x) / l * w, c = red ? [0.95, 0.12, 0.06] : [1, 0.72, 0.05]; for (const [p, s] of [[a, 1], [b, 1], [b, -1], [a, 1], [b, -1], [a, -1]] as const) { pos.push(p.x + nx * s, 0.013, p.z + nz * s); col.push(...c); } };
    for (const p of pts) for (let i = 1; i < path.length; i++) quad(toWorld(p, path[i - 1]), toWorld(p, path[i]), i >= hit);
    const end = path[Math.min(hit, path.length - 1)], h = hull.map(p => toWorld(p, end)); h.forEach((p, i) => quad(p, h[(i + 1) % h.length], hit < path.length));
    // Sixteen times a second while towing, so the same buffers are filled again. They are only made anew when a longer path needs more room.
    const g = this.track.geometry, n = pos.length / 3; let p = g.attributes.position as THREE.BufferAttribute | undefined, c = g.attributes.color as THREE.BufferAttribute | undefined;
    if (!p || !c || p.count < n) { g.dispose(); const make = () => new THREE.BufferAttribute(new Float32Array(Math.ceil(n * 1.5) * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', p = make()).setAttribute('color', c = make()); }
    for (const [a, v] of [[p, pos], [c, col]] as const) { (a.array as Float32Array).set(v); a.clearUpdateRanges(); a.addUpdateRange(0, v.length); a.needsUpdate = true; } g.setDrawRange(0, n);
  }
  /** Hang the arrow over another place. */ aim(z: Zone) { if (this.marker) { this.marker.position.x = z.x; this.marker.position.z = z.z; } }
  /** The painted space, and where it is. On snow it floats up to the top of what lies there. */ private zonePaint = new THREE.Group(); private zoneArea: Zone | null = null; private zoneOver = 0;
  /** Move the paint of the parking box somewhere else on the ramp. */ moveZone(from: Zone, to: Zone) { const r = this.zonePaint; r.scale.set(to.w / from.w, 1, to.d / from.d); r.position.set(to.x - from.x * r.scale.x, r.position.y, to.z - from.z * r.scale.z); this.zoneAt = to; this.zoneArea = to; this.marker?.position.set(to.x, this.markerY, to.z); }
  /** The target of a job that ends on the tie-downs themselves: a ring round each hole, joined by a thin line from wing to wing and one back to the tail. They show through the wing above them, or nobody could see how close it is. */
  private paintTies(ties: { x: number; z: number }[][]) {
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, z: number, turn = 0) => { const p = new THREE.Mesh(g, m); p.rotation.set(-Math.PI / 2, 0, turn); p.position.set(x, 0.03, z); p.renderOrder = 3; this.zonePaint.add(p); }; this.zoneMat.transparent = true; this.zoneMat.depthTest = this.zoneFill.depthTest = false; this.zoneFill.opacity = 0.5;
    const line = (a: { x: number; z: number }, b: { x: number; z: number }) => { const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz); put(new THREE.PlaneGeometry(l - 2 * NEAR, 0.09), this.zoneMat, (a.x + b.x) / 2, (a.z + b.z) / 2, Math.atan2(-dz, dx)); };
    for (const [l, r, t] of ties) { for (const h of [l, r, t]) { put(new THREE.CircleGeometry(NEAR, 40), this.zoneFill, h.x, h.z); put(new THREE.RingGeometry(NEAR, NEAR + 0.13, 40), this.zoneMat, h.x, h.z); } line(l, r); line({ x: (l.x + r.x) / 2 + NEAR, z: (l.z + r.z) / 2 }, t); }
  }
  private dots: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>[] = [];
  /** The points of the aircraft that belong in those rings: orange, and green once they are in. */
  setTies(at: { x: number; z: number; ok: boolean; shown: boolean }[]) {
    if (this.dots.length && this.dots[0].parent !== this.zonePaint) this.dots = []; while (this.dots.length < at.length) { const p = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false })); p.rotation.x = -Math.PI / 2; p.renderOrder = 4; this.dots.push(p); this.zonePaint.add(p); }
    this.dots.forEach((p, i) => { const q = at[i]; p.visible = !!q?.shown; if (q) { p.position.set(q.x, 0.04, q.z); p.material.color.set(q.ok ? '#3dff7c' : '#ff9a1f'); } });
  }
  private zoneOk = false; setZone(ok: boolean) { this.zoneOk = ok; const snow = !!this.snow; /* White lines do not show on snow, so there they are dark. */ this.zoneMat?.color.set(ok ? snow ? '#0f8f3c' : '#7dff9a' : snow ? '#0d4fb0' : '#ffffff'); this.zoneFill?.color.set(ok ? '#36c26a' : '#2f79c4'); if (snow && this.zoneMat) { /* The snow lies lumpier than its own height map says, and pulls itself forward: outdo it. */ this.zoneFill.opacity = 0.3; for (const m of [this.zoneMat, this.zoneFill]) { m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -40; } } }
  /** Direct the driver by hand, for a preview or a scripted moment. `look` is in his own frame. */ act: { look?: THREE.Vector3 | null; mood?: Mood | null; thumb?: boolean } | null = null;
  get driver() { return this.tug.driver; }
  /** Exhaust from the tug: `dark` 0 is steam, 1 is soot. */ private smoke = new Smoke(); puff(dark = 0.6, size = 1) { this.tug.place(); this.smoke.puff(this.tug.root.localToWorld(this.tug instanceof LoaderMesh ? STACK.clone() : tailpipe(this.world.tug.spec).add(V(0, 0, 0.12))), dark, size); }
  /** What the tug's instruments show. */ dash(dt: number, r: DashReading) { this.tug.dash.update(dt, r); }
  /** Things that stand there for this job only. They go with the next `load`. */ prop(o: THREE.Object3D) { this.dyn.add(o); lean(o); settle(o, { value: 0 }); }
  /** The blade of the snow plow, set before `load` when that is what gets driven. */ digger: Digger | null = null; /** Ground where no parked plane may stand, set before `load`: it is worked with snow. */ spare: { x0: number; x1: number; z0: number; z1: number } | null = null; private get plowing() { return this.tug instanceof LoaderMesh; }
  /** Shake the tug, 0 to 1. */ set shake(v: number) { this.tug.shake = v; }
  /** Turn a point in the driver's frame into the world. */ seatFrame = (p: THREE.Vector3) => this.tug.root.localToWorld(p.clone().add(this.tug.seat));
  /** Pull the shadow map in tight around a point, for close-ups. */
  /** Everything that belongs to the job. It lies on the ramp, whose slope only shows against the buildings: see `Airfield.stand`. */ private job = new THREE.Group(); /** Something that stays from job to job, in the frame of the job. */ live(o: THREE.Object3D) { this.job.add(o); }
  /** Hold the camera upright, as the buildings are. */ level() { this.camera.up.set(0, 1, 0); if (!this.field.upright) this.camera.up.applyQuaternion(this.field.tilt); }
  /** Go by the level floors, for someone on foot, or by the ramp. The picture stays as it is. */
  private upright(on: boolean) {
    const f = this.field, was = f.upright, c = this.camera, w = f.pivot; f.stand(on); this.job.quaternion.identity(); this.job.position.set(0, 0, 0); if (on) { this.job.quaternion.copy(f.tilt).invert(); this.job.position.copy(w).sub(w.clone().applyQuaternion(this.job.quaternion)); }
    this.job.updateMatrixWorld(true); LIE.copy(this.job.matrixWorld); this.precip.lie(LIE); this.level(); if (on === was) return;
    const q = on ? f.tilt.clone().invert() : f.tilt, move = (p: THREE.Vector3, r: THREE.Quaternion) => { p.sub(w).applyQuaternion(q).add(w); r.premultiply(q); }; move(c.position, c.quaternion); c.updateMatrixWorld(true); if (this.hand) move(this.hand.at, this.hand.rot);
  }
  /** Seen on foot: hides what belongs to the towing, and the driver, who is the one walking. `foot` is false for someone who drives something else on the ramp. */
  setWalk(on: boolean, foot = on) {
    this.upright(foot);
    this.field.cars.visible = !on; this.smallGate(0);
    for (const c of this.tug.driver.root.children) if (c !== this.tug.driver.cockpit.root) c.visible = !on; this.track.visible = this.limit.visible = this.gap.visible = this.dial.root.visible = false; this.plan.visible = !on && this.plans; if (this.marker) this.marker.visible = !on; for (const [, b] of this.bars) if (on && (b.root.visible = !b.b.stowed)) b.update(0); /* One that was too far off to be drawn until now has no place yet. */
    for (const m of [this.zoneMat, this.zoneFill]) if (m) m.visible = !on; if (on) for (const q of this.soft) q.update(!!this.hangar?.covers(q.a.pose.x, q.a.pose.z), 0, this.snow?.top);
  }
  /** The driver seen getting off or on, while the walk has the picture: see `climb.ts`. */
  climb(u: number, dt: number, on = false) { const g = this.tug, d = g.driver; this.climbed = u + 1; g.place(); if (d.climb === null) for (const c of d.root.children) c.visible = true; d.climb = u; d.boarding = on; d.lookAt = d.mood = null; d.thumbsUp(false); d.update(dt); }
  /** Where to stand to get on, in the driver's frame. */ get mounting() { return ready(this.tug.hood); }
  /** Back in the seat for good, or gone for a walk. */ climbOver() { this.tug.driver.climb = null; this.climbed = 0; this.tug.driver.pov = false; }
  private climbed = 0;
  /** Bring the picture from where it is now over to the towing camera. */
  handOver() { const c = this.camera; this.shift.x = this.shift.y = 0; this.hand = { t: 0, at: c.position.clone(), rot: c.quaternion.clone(), fov: c.fov }; }
  /** The point of a line of sight that comes closest to `p`. */ onLine(eye: THREE.Vector3, dir: THREE.Vector3, p: THREE.Vector3) { return eye.clone().addScaledVector(dir, Math.max(1.5, p.clone().sub(eye).dot(dir))); }
  private hand: { t: number; at: THREE.Vector3; rot: THREE.Quaternion; fov: number } | null = null;
  /** The lit windows of the main building, for the walk. */ get rooms() { return this.field.rooms; }
  /** Get the shaders of something ready that is about to be seen, one a frame, because Safari stands still while it builds each. `also` is a second picture that it is drawn into, by a camera that sees no lamps: that takes shaders of its own. Show it only after this. */
  async ready(o: THREE.Object3D, also: { target: THREE.WebGLRenderTarget; camera: THREE.Camera } | null = null) {
    const r = this.renderer, first = new Map<THREE.Material, THREE.Object3D>(); o.traverse(q => { const m = (q as THREE.Mesh).material; for (const k of Array.isArray(m) ? m : m ? [m] : []) if (!first.has(k)) first.set(k, q); });
    for (const { target, camera } of [{ target: null, camera: this.camera }, ...(also ? [also] : [])]) for (const [m, q] of first) {
      if (target && !q.layers.test(camera.layers)) continue;
      const had = r.info.programs!.length, kids = q.children, was = r.getRenderTarget(); q.children = []; r.setRenderTarget(target); try { r.compile(q, camera, this.scene); } finally { q.children = kids; r.setRenderTarget(was); }
      if (r.info.programs!.length === had) continue; /* The game has this one already. */ const p = (r.properties.get(m) as { currentProgram?: { isReady(): boolean; getUniforms(): unknown } }).currentProgram; for (const end = performance.now() + 4000; p && !p.isReady() && performance.now() < end;) await new Promise(f => setTimeout(f, 8));
      /* The first use reads the finished shader back, which also takes a moment. */ p?.getUniforms(); await new Promise(f => setTimeout(f, 16));
    }
  }
  /** Whatever waits its turn for the graphics chip. */ private queue: Promise<unknown> = Promise.resolve();
  /** Put pictures on the graphics chip one a frame, instead of all in the frame that first shows them. */
  send(pictures: readonly THREE.Texture[]) { return this.turn(async () => { const r = this.renderer; for (const t of pictures) { if (!t.image || (r.properties.get(t) as { __version?: number }).__version === t.version) continue; r.initTexture(t); await new Promise(f => setTimeout(f, 16)); } }); }
  /** Get somebody who joins during play ready, shaders and pictures. Show them only after this. */
  async settle(o: THREE.Object3D) { const pictures = new Set<THREE.Texture>(); o.traverse(q => { const m = (q as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; for (const t of [m?.map, m?.normalMap]) if (t) pictures.add(t); }); await this.turn(() => this.ready(o)); await this.send([...pictures]); }
  private turn(f: () => Promise<void>) { const mine = this.queue.then(f).catch(e => { console.warn(e); /* Then it goes when it is first drawn. */ }); this.queue = mine; return mine; }
  /** Draw from a pair of eyes at `eye`, instead of from the towing cameras. */
  /** A view from anywhere, with the job's marks off the ground and the driver on the tug. For the opening of the game, after `update`. */
  vista(eye: { x: number; y: number; z: number }, yaw: number, pitch: number, fov: number, time: number) {
    if (!this.field.upright) this.upright(true);
    if (this.marker) this.marker.visible = false; for (const m of [this.zoneMat, this.zoneFill]) if (m) m.visible = false; this.track.visible = this.limit.visible = this.gap.visible = this.plan.visible = this.dial.root.visible = false; const d = this.tug.driver; d.pov = d.far = false; this.walkView(V(eye.x, eye.y, eye.z), yaw, pitch, 0, fov, time); this.camera.updateMatrixWorld();
  }
  endVista() { for (const m of [this.zoneMat, this.zoneFill]) if (m) m.visible = true; this.track.visible = true; this.upright(false); this.endWalk(); this.cut(); }
  walkView(eye: THREE.Vector3, yaw: number, pitch: number, roll: number, fov: number, time: number, /** With the hangar's roof off. */ open = false) {
    for (const [, m] of this.bars) if (m.b.stowed) m.root.visible = false;
    const c = this.camera, f = heading(yaw), cp = Math.cos(pitch); if (c.view?.enabled) c.clearViewOffset(); /* Out on the ramp the nearest thing is farther off than in the lobby, and what is far away gets a finer depth for it, so that it does not flicker. */ const near = this.lobby ? CLOSE.room : CLOSE.out; if (c.fov !== fov || c.near !== near) { c.fov = fov; c.near = near; c.updateProjectionMatrix(); } this.level(); c.position.copy(eye); c.lookAt(eye.x + f.x * cp, eye.y + Math.sin(pitch), eye.z + f.z * cp); if (roll) c.rotateZ(roll);
    const r = 26, sh = this.sun.shadow.camera, aim = this.sun.target.position.set(eye.x + f.x * r * 0.6, 0, eye.z + f.z * r * 0.6), texel = r * 2 / this.sun.shadow.mapSize.x, side = V(SUN.z, 0, -SUN.x).normalize(), up = side.clone().cross(SUN); for (const ax of [side, up]) { const v = aim.dot(ax); aim.addScaledVector(ax, Math.round(v / texel) * texel - v); } this.sun.position.copy(aim).addScaledVector(SUN, 130);
    if (sh.right !== r) { sh.left = sh.bottom = -r; sh.right = sh.top = r; sh.near = 1; sh.far = 290; sh.updateProjectionMatrix(); } this.sky.intensity = this.fill; this.scene.environmentIntensity = this.env; this.field.update(c, time);
    // The weather goes on outside, and stays out of the lobby.
    const o = this.field.root.position, x = eye.x - o.x, z = eye.z - o.z, inside = x > -30.6 && x < 7.7 && z > -30 && z < -14.8; if (inside !== this.lobby) { this.lobby = inside; this.precip.shelter(inside ? { x0: o.x - 30.6, x1: o.x + 7.7, z0: o.z - 30, z1: o.z - 14.8, top: o.y + 3.4 } : this.roof); }
    const dt = this.walked ? Math.min(0.1, Math.max(0, time - this.walked)) : 0; this.walked = time; this.air(dt, false); this.fall(dt); this.smoke.update(dt); this.hangar?.update(eye, this.aimed.set(1e6, 0, 1e6), open, 0, true);
  }
  /** The shelter of this job's hangar. */ private roof: Shelter | null = null; private lobby = false; private walked = 0;
  private fall(dt: number) { this.precip.update(this.camera, dt, AIR, toned(this.drops.copy(HEAVEN.hazeC.value)).convertLinearToSRGB().lerp(WHITE, AIR.snow > 0.01 ? 0.1 + 0.42 * AIR.lamps : 0), this.flood.position, AIR.lamps); }
  /** The camera behind the plow keeps north of this line, or it would look through the sign on the building. */ rear: number | null = null; /** From above, south is up: the way this tow goes. */ south = false;
  /** Snow with depth on one aircraft. It takes the place of the painted cover, which then only follows it. */ coat(id: string, s: PlaneSnow) { const p = this.planes.find(q => q.a.id === id), m = s.mesh(id); if (p && m) p.root.add(m); this.coats = s; }
  private coats: PlaneSnow | null = null;
  /** Take away only the arrow over the parking box. */ clearArrow() { if (this.marker) { this.dyn.remove(this.marker); this.marker = null; } }
  /** Take away the arrow and the paint of the parking box. */
  clearMarks(paint = true) { if (this.marker) { this.dyn.remove(this.marker); this.marker = null; } if (paint) for (const m of [this.zoneMat, this.zoneFill]) if (m) m.visible = false; }
  /** Open the small gate in the fence, 0 to 1. */ smallGate(k: number) { this.field.leaf.rotation.y = -1.65 * k * k * (3 - 2 * k); }
  /** Leave the walk: the next `update` takes the camera back. */
  endWalk() { this.camera.near = 0.1; this.camera.fov = this.camera.aspect < 1 ? 62 : 46; /* Never 0: the view from above divides by it. */ this.camera.updateProjectionMatrix(); this.walked = 0; this.lobby = false; this.precip.shelter(this.roof); }
  /** Ground that the job needs. */ busy: { x0: number; x1: number; z0: number; z1: number }[] = [];
  /** The airport's own frame: x is west, z is north, metres from the workshop. */ get airport() { return this.field.root; } /** These parked planes have their engines running from now on, and no others. */ engines(on: Parked[]) { this.field.running(on); } /** The parked planes that are there now. */ get standing() { return this.field.parked.standing; }
  closeShadows(p: THREE.Vector3, r: number) { const c = this.sun.shadow.camera; this.sun.target.position.copy(p); this.sun.position.copy(p).addScaledVector(SUN, 110); if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 260; c.updateProjectionMatrix(); } }
  /** How a result card should find the driver. */ cheer: 'plain' | 'good' | 'bad' = 'plain'; private danger: { at: THREE.Vector3; d: number } | null = null;
  /** Something was touched, rammed or snapped. */ flinch() { this.tug.driver.mind.bump(); }
  /** Tell the driver where everything is, in his own frame, and what to do for a card. */
  private brief(focus: Towbar | null) {
    const g = this.tug, d = g.driver, s = d.scene; g.place(); const own = (x: number, y: number, z: number) => g.root.worldToLocal(V(x, y, z)).sub(g.seat), a = focus?.aircraft; s.nose = s.tipL = s.tipR = s.tail = undefined;
    if (focus && a) {
      if (this.tipsFor !== a.id + a.spec.id) { const h = planHull(a.spec), by = (f: (p: { x: number; z: number }) => number) => h.reduce((m, q) => (f(q) > f(m) ? q : m)); this.tipsFor = a.id + a.spec.id; this.tips = [by(q => q.z), by(q => -q.z), by(q => -q.x)]; }
      const y = a.spec.fuselage.centreY, [p, q, t] = this.tips.map(v => { const w = toWorld(v, a.pose); return own(w.x, y, w.z); }); [s.tipL, s.tipR] = p.z < q.z ? [p, q] : [q, p]; s.tail = t; const n = focus.hooked ? focus.head : focus.eye; s.nose = own(n.x, 0.45, n.z);
    }
    s.hooked = !!focus?.hooked; s.hooking = !!focus && !focus.hooked && focus.closestRing.off < 2; const z = this.zoneAt; s.goal = z ? own(z.x, 0.3, z.z) : undefined; s.danger = this.danger ? own(this.danger.at.x, this.danger.at.y, this.danger.at.z) : undefined; s.gap = this.danger?.d;
    const card = this.portrait; const act = this.act; d.lookAt = act?.look ? act.look : card ? own(this.camera.position.x, this.camera.position.y, this.camera.position.z) : null; d.mood = act?.mood ? act.mood : card ? (this.cheer === 'bad' ? 'worry' : 'grin') : null; d.thumbsUp(act?.thumb ?? (card && this.cheer === 'good'));
  }
  /** Cards see the driver against the light, so they lift the shade, as a reflector would. */ private lift = 0; private tips: { x: number; z: number }[] = []; private tipsFor = ''; private zoneAt: Zone | null = null;
  setGap(c: { from: { x: number; y: number; z: number }; to: { x: number; y: number; z: number }; distance: number } | null) { this.gap.visible = !!c; this.danger = c ? { at: V(c.from.x, c.from.y, c.from.z), d: c.distance } : null; if (!c) return; this.gap.geometry.setFromPoints([V(c.from.x, c.from.y, c.from.z), V(c.to.x, c.to.y, c.to.z)]); const m = this.gap.material as THREE.LineBasicMaterial; /* From the seat the tug covers it, or it would run across the hood. */ m.depthTest = this.view !== 'pov'; m.color.set(c.distance < 0.5 ? '#ff4b3a' : c.distance < 1.5 ? '#ffc93a' : '#ffffff'); }
  /** Painted arc on the ground: green inside the tow limit, amber near it, red past it. */
  private clearLimit() { this.limit.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.limit.clear(); }
  private fan: THREE.Mesh[] = [];
  private buildLimit(b: Towbar) {
    this.clearLimit(); this.fan = []; const R = b.spec.length * (b.aircraft.triangle ? 0.55 : 0.92), max = b.limit.max, warn = Math.min(rad(15), max * 0.25);
    const arc = (a: number, c: number, col: string, op: number) => { const g = new THREE.RingGeometry(R * 0.42, R, 32, 1, a, c - a); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, arcPaint(col, op)); m.position.y = 0.013; this.fan.push(m); this.limit.add(m); };
    arc(-max + warn, max - warn, '#39c46f', 0.34); for (const s of [1, -1]) { const q = (a: number, c: number) => s > 0 ? [a, c] : [-c, -a]; const [a, c] = q(max - warn, max), [d, e] = q(max, max + rad(18)); arc(a, c, '#ffc02e', 0.6); arc(d, e, '#e8392b', 0.72); }
    this.needle = new THREE.Mesh(new THREE.PlaneGeometry(R, 0.05 + R * 0.012), NEEDLE); this.needle.geometry.rotateX(-Math.PI / 2); this.needle.geometry.translate(R * 0.5, 0.018, 0); this.limit.add(this.needle); this.lanes(b, max, warn); this.dial.build(max);
  }
  /** The same limits for the driver, who sits over the arc and cannot see it: they run on past the tug on both sides. Every line is moved out by half the
   * tug's width, so with the tug square behind the bar the white line runs along its side, and where white meets red the nose gear is at its limit. */
  /** The same angle again, upright by the nose wheel. */ readonly dial = new AngleDial();
  private lane = new THREE.Group(); private edge!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private lanes(b: Towbar, max: number, warn: number) {
    const t = b.tug.spec, h = t.width / 2 + 0.12, from = b.aircraft.triangle ? -3 : Math.max(0.6, b.spec.length * 0.45, Math.min(b.spec.length + 1.5, 2.2 / Math.max(0.1, Math.PI - 2 * max))) /* clear of the ones ahead, or they cross */, to = (b.aircraft.triangle ? 0 : b.spec.length) + t.length + 9, step = 0.4; this.lane = new THREE.Group();
    const make = (lift: number, draw: (strip: (side: number, a: (r: number) => number, c: (r: number) => number, col: string, op: (r: number) => number) => void) => void) => {
      const pos: number[] = [], col: number[] = [], C = new THREE.Color(); draw((side, a, c, tint, op) => { C.set(tint); const at = (r: number, q: number) => { const e = side * q; return [r * Math.cos(e) - side * h * Math.sin(e), -r * Math.sin(e) - side * h * Math.cos(e)]; }; for (let r = from; r < to - 1e-6; r += step) { const n = Math.min(to, r + step), P = [at(r, a(r)), at(n, a(n)), at(n, c(n)), at(r, c(r))]; for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(P[k][0], lift, P[k][1]); const q = k === 0 || k === 3 ? r : n; col.push(C.r, C.g, C.b, op(r + 1e-6) * Math.min(1, (to - q) / 4)); } } });
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 4)), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial(LANE)); this.lane.add(m); return m;
    };
    /** An angle a little outside `a` everywhere, by `w` metres along the ground. */ const out = (a: number, w: number) => (r: number) => a + w / Math.max(1.2, Math.abs(r));
    make(0.014, strip => { for (const s of [1, -1]) { strip(s, () => max - warn, () => max, '#ffc02e', () => 0.5); strip(s, () => max, out(max, 0.16), '#ff2a1c', () => 0.95); strip(s, out(max, 0.16), out(max, 0.8), '#ff2a1c', r => (Math.round((r - from) / step) % 2 ? 0.2 : 0.6)); } });
    // From the seat the hood hides the ground around a small nose gear, so the limits also run ahead of it, under the belly: there the bar's own line, carried on, is the needle.
    this.ahead(b, max, warn);
    this.edge = make(0.018, strip => { for (const s of [1, -1]) strip(s, out(0, -0.05), out(0, 0.05), '#ffffff', () => 1); }); this.edge.renderOrder = 1; this.limit.add(this.lane);
  }
  private sight: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private ahead(b: Towbar, max: number, warn: number) {
    this.sight = null; if (b.aircraft.triangle) return; const far = 2.5 + b.aircraft.spec.wheelbase * 0.9, near = 0.25, step = 0.35;
    const make = (lift: number, parts: [side: number, a: (r: number) => number, c: (r: number) => number, col: string, op: (i: number) => number][]) => {
      const pos: number[] = [], col: number[] = [], C = new THREE.Color(); for (const [side, a, c, tint, op] of parts) { C.set(tint); const at = (r: number, q: number) => [-r * Math.cos(side * q), r * Math.sin(side * q)]; for (let i = 0, r = near; r < far; i++, r += step) { const n = r + step, P = [at(r, a(r)), at(n, a(n)), at(n, c(n)), at(r, c(r))]; for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(P[k][0], lift, P[k][1]); col.push(C.r, C.g, C.b, op(i) * Math.min(1, (far + step - (k === 0 || k === 3 ? r : n)) / 1.5)); } } }
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 4)), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial(LANE)); this.lane.add(m); return m;
    };
    const out = (a: number, w: number) => (r: number) => a + w / Math.max(0.4, r), S = [1, -1];
    make(0.014, S.flatMap(s => [[s, () => 0, () => max - warn, '#39c46f', () => 0.38], [s, () => max - warn, () => max, '#ffc02e', () => 0.6], [s, () => max, out(max, 0.12), '#ff2a1c', () => 0.95], [s, out(max, 0.12), out(max, 0.6), '#ff2a1c', i => (i % 2 ? 0.2 : 0.6)]] as [number, (r: number) => number, (r: number) => number, string, (i: number) => number][]));
    this.sight = make(0.018, S.map(s => [s, () => 0, out(0, 0.045), '#ffffff', () => 1])); this.sight.renderOrder = 1;
  }
  /** Bar of the aircraft the driver is on the way to, for the view from above. */ fetch: { x: number; z: number } | null = null;
  /** The aircraft is pulled to the spot, away from where the driver looks. */ spotBehind = false;
  /** Part of the canvas that no control covers, in CSS pixels, or null for all of it. The shot is centred there. */ free: { x: number; y: number; w: number; h: number } | null = null; private shift = { x: 0, y: 0 }; private size = { w: 1, h: 1 };
  /** Direction to a ground point as seen on screen, clockwise from straight ahead. */
  /** Show the pin landing on the ring instead of going through. */
  /** A hangar to look down into, instead of following the tug. */ admire: Zone | null = null; /** An aircraft drawn this far ahead of where it stands, as it leaves in the morning. The tug is gone by then. */ away: { id: string; far: number } | null = null;
  /** The slack ran out and the rings slammed together: when, how hard (0 to 1), which way, and on which aircraft. */ private hit = { t: 9, k: 0, pull: 1, id: '' };
  private still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Show a jolt through the bar. `v` is the speed at which the rings met, m/s. */
  jolt(id: string, v: number, pull: boolean) { const k = Math.min(1, Math.max(0, v - 0.04) / 0.22), h = this.hit; if (k < h.k * Math.exp(-4 * h.t)) return; this.hit = { t: 0, k, pull: pull ? 1 : -1, id }; }
  missPin(b: Towbar) { for (const [, m] of this.bars) if (m.b === b) m.miss(); }
  /** Where a point in the world is on the screen, in CSS pixels. `front` is false behind the camera. */
  project(x: number, y: number, z: number) { const p = V(x, y, z).applyMatrix4(this.camera.matrixWorldInverse), front = p.z < -0.1; p.applyMatrix4(this.camera.projectionMatrix); return { x: (p.x + 1) / 2 * this.size.w, y: (1 - p.y) / 2 * this.size.h, front }; }
  bearing(p: { x: number; z: number }) { return this.cam.az + Math.PI - Math.atan2(-(p.z - this.target.z), p.x - this.target.x); }
  /** How deep the weather's snow lies around the player, metres. What a job paints on the ground goes on top of it. */ lies = 0;
  /** How deep the snow is around the tug, metres. */ private over = 0;
  /** Snow on this job's ramp, or none. `around` is how white the land beyond it is, 0 to 1. */ snow: SnowLook | null = null;
  setSnow(s: SnowLayer | null, around = 1) { if (!s) this.coats = null; if (this.snow) { this.job.remove(this.snow.root); this.snow.dispose(); this.snow = null; } if (!s) return; this.snow = this.field.snow(s); SNOW.snowK.value.y = around; this.job.add(this.snow.root); }
  /** Numbers that change whenever something else in the picture moves, so that its shadow is drawn anew. */ stir: number[] = [];
 planeOf(i: number) { return this.planes[i]; }
  /** How an aircraft of this job is drawn. */ meshOf(id: string) { return this.planes.find(p => p.a.id === id) as AircraftMesh | undefined; }
  /** Draw the towbars of the machine that is driven now, after the player has changed to another one that tows. */
  rebar() { for (const b of this.bars.values()) { b.root.removeFromParent(); b.root.traverse(o => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose(); }); } this.bars.clear(); this.clearLimit(); this.limitFor = null; for (const [k, b] of this.world.bars) { const m = new BarMesh(b); this.bars.set(k, m); this.dyn.add(m.root); dress(m.root); lean(m.root); settle(m.root, { value: 0 }); } }
  /** Metres the camera stands further back, for a long truck. */ far = 0; /** Radians the camera looks down more steeply, over a high box. */ steep = 0; /** The player is in another machine: the tug is only parked there. */ private out = false;
  rider(out: boolean) { this.out = out; this.tug.driver.root.visible = !out; this.close = null; }
  resize(w: number, h: number) { this.size = { w, h }; this.gfx.resize(w, h); this.camera.aspect = w / h; this.camera.fov = w < h ? 62 : 46; this.camera.updateProjectionMatrix(); }
  update(dt: number, time: number, focus: Towbar | null, snap = false) { if (this.jump) { snap = true; this.jump = false; }

    this.air(dt, false);
    // The nose strut gives and comes back twice. A heavy aircraft hardly notices.
    const J = this.hit; J.t += dt; for (const p of this.planes) p.nod = p.a.id === J.id && J.t < 1.6 ? J.k * J.pull * 0.017 * Math.min(1, 3.2 / p.a.spec.wheelbase) * Math.exp(-3 * J.t) * Math.sin(J.t * 13) : 0;
    const w = this.world; for (const p of this.planes) p.update(w.bars.get(p.a.id)!.caster); { const o = this.away, p = o && this.planes.find(q => q.a.id === o.id); if (o && p) { const f = heading(p.a.pose.yaw); p.root.position.x += f.x * o.far; p.root.position.z += f.z * o.far; } this.tug.root.visible = !o; } this.lift += ((this.portrait || this.visit ? 1 : 0) - this.lift) * (snap ? 1 : 1 - Math.exp(-dt * 3)); this.sky.intensity = this.fill + this.lift * 1.6; this.scene.environmentIntensity = this.env + this.lift * 0.35; if (!this.out) this.brief(focus); this.walk(dt, time); this.tug.update(dt, time); this.smoke.update(dt); if (this.marker) { this.marker.visible = !this.admire && !this.zoneOk && this.view !== 'top' /* From above it is a blue square that hides the tug and the very gap it points at, and the box is in sight anyway. */; this.marker.position.y = this.markerY + Math.sin(time * 2) * 0.35; this.marker.rotation.y = time * 0.8; }
    let out = 0; for (const [, m] of this.bars) { const b = m.b, near = Math.hypot(b.head.x - w.tug.body.pos.x, b.head.z - w.tug.body.pos.z) < b.spec.length + (w.obstacles.length ? 5 : 16); m.root.visible = !b.stowed && (b.hooked || near || b === focus) && !this.away; if (m.root.visible) m.update(dt, b.tug === this.tug.t ? this.tug.root : undefined /* The bar of a machine from the yard: its own ring, not that of the tug drawn here. */); if (m.pinShown) out = b.hooked ? b.end : b.closestRing.end; } this.tug.pinOut(out); this.tug.wear(w.tug.spec.ringBore + w.extraPlay);
    this.limit.visible = !!focus && !focus.aircraft.spec.cart; if (focus && !focus.aircraft.spec.cart) { if (this.limitFor !== focus) { this.buildLimit(focus); this.limitFor = focus; } const tri = focus.aircraft.triangle, c = tri ? focus.eye : focus.head; this.limit.position.set(c.x, this.over, c.z); this.limit.rotation.y = focus.aircraft.body.yaw; this.needle.rotation.y = tri ? -focus.limit.angle : focus.limit.angle; this.lane.visible = focus.hooked && this.view === 'pov' && !this.portrait; /* One set of guides at a time: on top of each other they made streaks. A triangle bar has none ahead, so it keeps its fan. */ for (const q of this.fan) q.visible = tri || !this.lane.visible; this.needle.visible = tri || !this.lane.visible; this.edge.rotation.y = this.needle.rotation.y; const m = focus.limit.max, q = Math.abs(focus.limit.angle); this.sight?.rotation.set(0, this.edge.rotation.y, 0); this.sight?.material.color.set(q > m ? '#ff4b3a' : '#ffffff'); this.edge.material.color.set(q > m ? '#ff4b3a' : '#ffffff'); }
    // Guides painted on the ground lie on top of the snow.
    if (this.snow) { const f = heading(w.tug.body.yaw), b = w.tug.body.pos, s = this.snow; let top = 0; for (const k of [-5, 0, 5]) top = Math.max(top, s.rise(b.x + f.x * k, b.z + f.z * k)); if (focus) top = Math.max(top, s.rise(focus.eye.x, focus.eye.z)); this.over += (Math.min(0.5, top) - this.over) * Math.min(1, dt * 3); } else this.over = 0; if (this.snow && this.zoneArea) { const { x, z, w, d } = this.zoneArea; let top = 0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) top = Math.max(top, this.snow.rise(x + i * w / 4, z + j * d / 4)); this.zoneOver += (Math.min(0.7, top) - this.zoneOver) * Math.min(1, dt * 3); } else this.zoneOver = 0; /* The box lies on its own snow, which may be deeper than what is left round the tug. */ this.zonePaint.position.y = this.zoneOver && this.zoneOver + 0.08; this.track.position.y = this.over; this.plan.position.y = Math.max(this.over, this.zoneOver);
    const t = w.tug.body, a = focus?.hooked ? focus.aircraft : null, k = snap ? 1 : 1 - Math.exp(-dt * 4), o = this.orbit, hooked = !!a;
    let c = V(t.pos.x, 1, t.pos.z), dist = this.plowing ? 17 : 11 + this.far, el = this.plowing ? 0.62 : 0.4 + this.steep, az = t.yaw + Math.PI;
    if (a) { const s = a.spec, f = heading(a.body.yaw); c = V(t.pos.x * 0.55 + (a.body.pos.x + f.x * s.wheelbase * 0.4) * 0.45, 1, t.pos.z * 0.55 + (a.body.pos.z + f.z * s.wheelbase * 0.4) * 0.45); dist = 6 + Math.max(s.length, s.span) * 0.95; el = focus!.end === -1 ? 0.72 : 0.56; if (s.cart) { dist += 2.5; el = 0.42; } }
    if (this.view === 'top') { el = 1.5; az = Math.PI * 1.5 + Math.PI; dist = a ? 12 + Math.max(a.spec.length, a.spec.span) * 1.35 : this.plowing ? 44 : 34; if (this.camera.aspect < 1) dist *= 1.25; /* The plow looks ahead: more of the snow it drives at, less of what lies behind it. Driving down the screen, that keeps the work out from under the controls. */ if (this.plowing && this.camera.aspect < 1) { const f = heading(t.yaw); c.x += f.x * 9; c.z += f.z * 9; } }
    // On a phone the controls take much of the screen: stand further back when little is left, so nothing slides under a button.
    const free = this.gaze ?? (this.portrait || this.admire || this.visit ? null : this.free), S = this.size; if (free) dist *= Math.max(1, 0.38 * S.h / Math.max(60, Math.min(free.w, free.h)));
    if (this.view === 'top' && this.spot) {
      // Tight stands: keep the aircraft, the tug and the spot in the part of the screen the controls leave free, spot at the top.
      const west = faceWest(this.site), z = this.spot, lone = a ?? (this.planes.length === 1 ? this.planes[0].a : w.obstacles.length ? null : focus?.aircraft ?? null), p = lone?.body.pos ?? t.pos, r = lone ? lone.spec.span / 2 : 4, tall = this.camera.aspect < 1, xs = [p.x - r, p.x + r, t.pos.x, z.x - z.w / 2 - 3, z.x + z.w / 2 + 3], zs = [p.z - r, p.z + r, t.pos.z + (lone ? 2 : 6), z.z - z.d / 2 - 1]; if (west) { xs.push(t.pos.x + 6, t.pos.x - 2, z.x - z.w / 2 - 1); zs.push(t.pos.z - 2, z.z - z.d / 2 - 3, z.z + z.d / 2 + 3); }
      /* On the way to the next aircraft: the tug and that aircraft, not the space it goes to. */ const n = a ? null : this.fetch; if (n) { xs.splice(0, 9, t.pos.x - 4, t.pos.x + 4, n.x - 8, n.x + 8); zs.splice(0, 9, t.pos.z - 4, t.pos.z + 4, n.z - 9, n.z + 5); }
      let x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), long = west ? x1 - x0 : z1 - z0, wide = west ? z1 - z0 : x1 - x0, high = free ? Math.max(long / (0.94 * free.h / S.h), wide / (0.94 * free.w / S.h)) : Math.max(long / (tall ? 0.37 : 0.92), wide / this.camera.aspect / (tall ? 0.94 : 0.5));
      /* Sideways on a phone the dial and the words lie over the top of the picture: keep that much of it empty. */ const roof = !tall && free && a ? Math.min(0.3, 112 / S.h) : 0; high /= 1 - roof; dist = high / 2 / Math.tan(this.camera.fov * Math.PI / 360); /* The driver faces up the screen, so left is left: for a pull the spot is at the bottom. */ const up = this.spotBehind && !west ? -1 : 1; az = Math.PI * ((west ? 2 : 1.5) + (up < 0 ? 1 : 0)); { /* The space lies east of a tie-down job's aircraft lane, and south of any other. */ const aside = up * (tall || free ? 0 : 0.13 * high * this.camera.aspect), on = up * (tall && !free ? 0.036 : roof / 2) * high; c = V((x0 + x1) / 2 - (west ? on : aside), 0, (z0 + z1) / 2 + (west ? aside : -on)); }
    }
    if (this.view === 'wing' && focus) { // Steeply down over the driver, as the close view is, so no nose or wing hides the rings.
      const r = focus.closestRing, e = focus.eye, q = w.tug.hitch(focus.hooked ? focus.end : r.end), off = Math.hypot(e.x - q.x, e.z - q.z); c = V((e.x + q.x) / 2, 0.5, (e.z + q.z) / 2); dist = Math.min(9, 3.4 + off * 1.1) * (this.camera.aspect < 1 ? 1.45 : 1); el = 1.36; az = t.yaw + ((focus.hooked ? focus.end : r.end) === 1 ? Math.PI : 0); }
    if (this.close && this.view !== 'pov' && !this.gaze && !this.visit) {
      // Over the driver's shoulder and down onto the rings: up the screen is forward, left is left. For the last bit it
      // looks straight down the pin, so the opening on screen is the true one.
      const b = this.close, r = b.closestRing, e = b.eye, q = w.tug.hitch(r.end); c = V((e.x + q.x) / 2, q.y, (e.z + q.z) / 2); const over = 1 - clamp((r.off - 0.12) / 0.4, 0, 1); dist = (1.3 - over * 0.62 + r.off * 1.4) * (this.camera.aspect < 1 ? 1.45 : 1); el = 1.36 + over * 0.18; az = t.yaw + (r.end === 1 ? Math.PI : 0);
    }
    this.plan.visible = this.plans && !this.admire;
    if (this.admire) {
      // The finished hangar from outside the door, in the part of the screen the result card leaves free.
      const z = this.admire, tall = this.camera.aspect < 1, high = Math.max(z.d / (tall ? 0.42 : 0.85), z.w / this.camera.aspect / (tall ? 0.86 : 0.42)); az = Math.PI * 1.5; el = 1.05;
      dist = high / 2 / Math.tan(this.camera.fov * Math.PI / 360); c = V(z.x + (tall ? 0 : 0.2 * high * this.camera.aspect), 0, z.z + (tall ? 0.23 * high : 0));
    }
    if (this.portrait) {
      // Looking back at the driver. With a card open, hold the face in the free part of the screen above it.
      const p = this.tug.root.localToWorld(this.tug.seat.clone().add(V(0.02, this.portrait ? 0.66 : 0.5, 0))), tall = this.camera.aspect < 1, /* A short phone has less room above the card. */ low = this.camera.aspect > 0.52 ? 1.35 : 1; dist = this.portrait ? (tall ? 2 * low : 2.1) : 1.9; el = this.portrait && (tall || this.plowing) ? 0.42 : 0.12; az = t.yaw + 0.42; c = p; if (this.portrait) { /* Upright the card takes the lower part: the driver sits above it. Sideways it lies on the right. */ if (tall) c.y += 0.17 - 0.89 * low; else if (this.plowing) { /* Beside the driver's line a post of the cab is in the way, so the camera stays in front and turns its head. */ const g = heading(az), o = heading(az -= 0.38), k = Math.cos(el) * dist; c.x += (g.x - o.x) * k; c.z += (g.z - o.z) * k; } else { const g = heading(az + Math.PI / 2); c.x += g.x * 0.84; c.z += g.z * 0.84; } }
    }
    if (this.gaze) { // Low and wide, towards the sun when it is near the horizon and otherwise to the west, where the weather comes from.
      const s = AIR.sun, low = AIR.sunAlt > -9 && AIR.sunAlt < 32, l = Math.hypot(s.x, s.z) || 1, x = low ? s.x / l : 0.98, z = low ? s.z / l : 0.18; c = V(t.pos.x, 2.4, t.pos.z); dist = 13; el = 0.09; az = Math.atan2(z, -x); }
    if (this.view === 'top' && this.also) {
      // Keep the tug and the place it is going to in the free part of the screen, with the place at the top.
      const q = this.also, w = Math.abs(q.x - t.pos.x) + 14, d = Math.abs(q.z - t.pos.z) + 13, high = free ? Math.max(d / (free.h / S.h), w / this.camera.aspect / (free.w / S.w)) : d; c = V((q.x + t.pos.x) / 2, 0, (q.z + t.pos.z) / 2); dist = high / 2 / Math.tan(this.camera.fov * Math.PI / 360); az = Math.PI * 1.5;
    }
    if (this.stand) { const q = this.stand; c = V(q.x, 1, q.z); dist = q.dist; az = q.az; el = 0.3; }
    void hooked; dist *= o.zoom; el = Math.max(0.08, Math.min(1.52, el + o.el)); az += o.az + (this.view === 'top' ? 0 : o.back ?? 0);
    // Changing shot is one smooth move of about a second and a half, not a whip round.
    if (this.visit) {
      // From the knees up, clear of the card below or beside.
      const v = this.visit, tall = this.camera.aspect < 1, high = tall ? 2.75 : 1.75; dist = high / 2 / Math.tan((tall ? 62 : 46) * Math.PI / 360); el = 0.1; az = 1.9; c = V(v.x, v.tall + (tall ? 0.16 : 0.1) - high / 2, v.z); if (!tall) { const g = heading(az + Math.PI / 2), k = high * (this.camera.aspect / 2 - 0.62); c.x += g.x * k; c.z += g.z * k; }
    }
    const shot = `${this.view}${!!this.visit}${this.portrait}${!!this.close}${hooked}${!!this.gaze}${!!this.stand}`; if (shot !== this.shot) { this.shot = shot; this.since = 0; this.from = { ...this.cam, x: this.target.x, y: this.target.y, z: this.target.z }; }
    this.since = snap ? 9 : this.since + dt; const u = Math.min(1, this.since / 1.6), moving = !snap && u < 1;
    if (moving) {
      const e = u * u * u * (u * (6 * u - 15) + 10), f = this.from, turn = Math.atan2(Math.sin(az - f.az), Math.cos(az - f.az));
      this.target.set(f.x + (c.x - f.x) * e, f.y + (c.y - f.y) * e, f.z + (c.z - f.z) * e); this.cam.az = f.az + turn * e; this.cam.el = f.el + (el - f.el) * e; this.cam.dist = f.dist * (dist / f.dist) ** e;
    } else { this.target.lerp(c, k); this.cam.el += (el - this.cam.el) * k; this.cam.dist += (dist - this.cam.dist) * k; const d = Math.atan2(Math.sin(az - this.cam.az), Math.cos(az - this.cam.az)), quick = this.plowing && w.tug.forwardSpeed < 0.3 ? 0.9 /* Backing up, the plow swings about; the picture stays calm. */ : 2.5; this.cam.az += d * (snap ? 1 : 1 - Math.exp(-dt * quick)); }
    const h = heading(this.cam.az), ce = Math.cos(this.cam.el); /* Upright is what the buildings say, but looking down on the job it is the job's own, or the picture would be turned. */ this.level(); this.camera.up.lerp(UP, THREE.MathUtils.smoothstep(this.view === 'pov' ? 0 : this.cam.el, 0.5, 1)).normalize(); this.camera.position.set(this.target.x + h.x * ce * this.cam.dist, this.target.y + Math.sin(this.cam.el) * this.cam.dist, this.target.z + h.z * ce * this.cam.dist); if (this.rear !== null && this.view === 'chase' && !this.portrait) { /* Too close behind: look further ahead instead of down at the roof. */ const q = Math.max(0, this.rear - this.camera.position.z); this.camera.position.z += q; this.camera.lookAt(this.target.x, this.target.y, this.target.z + q * 0.55); } else {
      // Backed up to the jet center: look down over its front, from as far away as before, instead of at its roof.
      if (this.view === 'chase' && !this.portrait && !this.gaze && !this.admire && !this.close && !this.visit) { const p = this.camera.position, g = this.target, far = p.distanceTo(g), q = Math.min(pastEaves(p, t.pos, this.field.root.position), g.z - p.z - far * 0.12); if (q > 0) { p.z += q; p.y = g.y + Math.sqrt(Math.max(0, far * far - (p.x - g.x) ** 2 - (p.z - g.z) ** 2)); } }
      // Between an aircraft and a door that is still shut: look down over the tug from this side of the door, not at its inside.
      { const door = this.world.door; if (this.view === 'chase' && !this.portrait && !this.gaze && !this.admire && !this.visit && door && door.open < 0.95) { const p = this.camera.position, g = this.target, line = door.spec.z + 1.8; if (t.pos.z > line && p.z < line) { const far = p.distanceTo(g), z = Math.min(line, g.z - 0.6); p.z = z; p.y = g.y + Math.sqrt(Math.max(1, far * far - (p.x - g.x) ** 2 - (z - g.z) ** 2)); } } }
      this.camera.lookAt(this.target);
    }
    const pov = this.view === 'pov' && !this.portrait && !this.gaze && !this.visit, fov = pov ? (this.camera.aspect < 1 ? 78 : 56) : this.camera.aspect < 1 ? 62 : 46; this.tug.driver.pov = pov; this.tug.driver.far = !pov && !this.portrait && this.cam.dist > 9;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    if (pov) {
      // From the seat. Coming up to the rings the driver half stands and leans out over the nose to see them.
      const near = this.close ? Math.max(0, Math.min(1, (2.6 - this.close.closestRing.off) / 0.9)) : 0, want = this.glance + o.az + (o.back ?? 0); this.lean += (near - this.lean) * (snap ? 1 : 1 - Math.exp(-dt * 3)); this.look += (want - this.look) * (snap ? 1 : 1 - Math.exp(-dt * 9));
      const eye = this.tug.seat.clone().add(V(0.1, 0.76 + (this.tug instanceof LoaderMesh ? this.tug.eyes : 0), 0)).lerp(this.tug.lean, this.lean); this.tug.root.localToWorld(eye);
      // The tug is stopped short and the driver is not: a lurch the way it was going, and a short shudder.
      const J = this.hit, s = this.still || J.t > 0.9 ? 0 : J.k * Math.exp(-6 * J.t), on = heading(t.yaw), go = -(focus?.end ?? 1) * J.pull * s * Math.sin(Math.min(Math.PI, J.t * 11)) * 0.09; eye.x += on.x * go; eye.z += on.z * go; eye.y += Math.sin(J.t * 78) * s * 0.014;
      const yaw = t.yaw + this.look, pitch = -0.14 - this.lean * 1.1 - (o.el) + Math.sin(J.t * 62) * s * 0.016, f = heading(yaw), cp = Math.cos(pitch); this.cam.az = yaw + Math.PI; this.camera.position.copy(eye); this.camera.lookAt(eye.x + f.x * cp, eye.y + Math.sin(pitch), eye.z + f.z * cp);
    }
    if (this.hand) { const a = this.hand, cam = this.camera; a.t += dt / 0.9; const e = a.t >= 1 ? 1 : a.t * a.t * (3 - 2 * a.t), d = this.tug.driver; const seat = this.seatFrame(V(0.1, 0.12, -0.42)), far = cam.position.distanceTo(seat) > 6, to = this.onLine(cam.position, cam.getWorldDirection(V(0, 0, 0)), seat), aim = this.onLine(a.at, V(0, 0, -1).applyQuaternion(a.rot), seat); cam.position.lerpVectors(a.at, cam.position, e); if (pov) { /* Round past his shoulder and in from the front, not through his neck. */ const f = heading(t.yaw), k = Math.sin(Math.PI * e) * 0.9; cam.position.x += f.x * k; cam.position.z += f.z * k; } /* A long way keeps the tug in the picture. */ if (far) cam.lookAt(aim.lerp(to, e)); else cam.quaternion.slerpQuaternions(a.rot, cam.quaternion, e); cam.fov = a.fov + (fov - a.fov) * e; cam.updateProjectionMatrix(); /* His head is gone only once the camera is in it. */ d.pov = pov && cam.position.distanceTo(this.seatFrame(d.eye)) < 0.4; if (a.t >= 1) this.hand = null; }
    { const f = focus?.hooked && pov && this.lean < 0.35 ? focus : null; let at: { x: number; z: number } = f?.head ?? this.target, seen = !!f; if (f) { /* With the tug folded far round, the nose wheel leaves a narrow picture: the dial then waits at its edge. */ const h = heading(t.yaw + this.look), e = this.camera.position, ahead = (at.x - e.x) * h.x + (at.z - e.z) * h.z, side = (at.x - e.x) * -h.z + (at.z - e.z) * h.x, half = Math.tan(this.camera.fov * Math.PI / 360) * this.camera.aspect, wide = Math.max(0.05, half * Math.min(1, 1 - Math.sign(side) * 2 * this.shift.x / S.w) - 0.2) * ahead; seen = ahead > Math.abs(side) * 0.8; /* Not while looking off to the side. */ if (seen && Math.abs(side) > wide) { const q = Math.sign(side) * wide - side; at = { x: at.x - h.z * q, z: at.z + h.x * q }; } }
      this.dial.update(seen, at, f?.aircraft.triangle ? 0.5 : f?.aircraft.spec.gear.noseR ?? 0.2, this.camera.position, f ? f.limit.angle * f.end : 0); }
    { const x = free ? free.x + free.w / 2 - S.w / 2 : 0, y = free ? free.y + free.h / 2 - S.h / 2 : 0, q = snap ? 1 : 1 - Math.exp(-dt * 5); this.shift.x += (x - this.shift.x) * q; this.shift.y += (y - this.shift.y) * q; if (Math.hypot(this.shift.x, this.shift.y) > 0.5) this.camera.setViewOffset(S.w, S.h, -this.shift.x, -this.shift.y, S.w, S.h); else if (this.camera.view?.enabled) this.camera.clearViewOffset(); }
    const hall = this.hangar, tight = this.view === 'wing' || !!this.close || this.portrait || !!this.visit; if (hall) hall.update(this.camera.position, this.target, !!this.admire || this.view === 'top' && !pov, dt, snap); this.field.update(this.camera, time); this.fall(dt); for (const q of this.soft) q.update(!!hall?.covers(q.a.pose.x, q.a.pose.z), snap ? 0 : dt, this.snow?.top); { const n = this.away ? this.planes.findIndex(p => p.a.id === this.away!.id) : -1; this.soft.forEach((q, i) => { q.mesh.visible = i !== n; }); }
    // With a hangar about, the shadows reach over all of it, so the light inside is the same from near and far. They move in whole texels, or edges crawl.
    const e = hall && !tight ? 72 : Math.max(14, Math.min(80, this.cam.dist * 1.1)), sh = this.sun.shadow.camera, aim = this.sun.target.position.copy(this.target); if (hall && !tight) aim.z = (aim.z + hall.middle.z) / 2; const texel = sh.right * 2 / this.sun.shadow.mapSize.x, side = V(SUN.z, 0, -SUN.x).normalize(), up = side.clone().cross(SUN); for (const ax of [side, up]) { const v = aim.dot(ax); aim.addScaledVector(ax, Math.round(v / texel) * texel - v); } this.sun.position.copy(aim).addScaledVector(SUN, 130); if (Math.abs(sh.right - e) > 2) { sh.left = sh.bottom = -e; sh.right = sh.top = e; sh.near = 1; sh.far = 290; sh.updateProjectionMatrix(); }
  }
  /** Get everything ready to draw. Await it after `load`, before play. */
  private blanks: THREE.Group | null = null;
  /** `seen`: only what is in view, to get the first screen up. Call `rest` after it. */
  async warm(seen = false) { this.calls++; if (seen) { await this.gfx.warm(this.scene, this.camera, true); return; } const w = this.world, b = this.limitFor ?? [...w.bars.values()].find(q => !q.stowed); if (b && !this.limitFor) { this.buildLimit(b); this.limitFor = b; } this.blanks ??= standIns(); this.scene.add(this.blanks); try { await this.gfx.warm(this.scene, this.camera); } finally { this.scene.remove(this.blanks); } if (this.crew.length) { this.insets = this.crew.map((_, who) => ({ who, x: 0, y: 0, w: 8, h: 8, ground: '#000' })); this.windows(); this.insets = []; } }

  private calls = 0;
  /** The shaders and pictures that a short `warm` left out, one at a time, while somebody looks at the first screen. Stops when a job is being set up, because that brings them all. */
  async rest() {
    const mine = ++this.calls, r = this.renderer, first = new Map<THREE.Material, THREE.Object3D>(), pictures = new Set<THREE.Texture>(); this.blanks ??= standIns();
    for (const o of [this.blanks, this.scene]) o.traverse(q => { const m = (q as THREE.Mesh).material; for (const k of Array.isArray(m) ? m : m ? [m] : []) if (!first.has(k)) first.set(k, q); });
    let since = performance.now(); const pause = () => new Promise(f => setTimeout(f, 60)); await pause();
    for (const [m, q] of first) {
      if (mine !== this.calls) return; const had = r.info.programs!.length; const one = new THREE.Object3D(); one.traverse = f => f(q); await this.turn(() => this.ready(one));
      for (const t of [(m as THREE.MeshStandardMaterial).map, (m as THREE.MeshStandardMaterial).normalMap]) if (t) pictures.add(t);
      if (r.info.programs!.length !== had || performance.now() - since > 5) { await pause(); since = performance.now(); }
    }
    for (const t of pictures) { if (mine !== this.calls) return; await this.send([t]); }
  }

  /** The tug's headlights. */ get heads() { return this.field.heads; }
  /** Milliseconds the last call to the graphics driver took. */ cost = 0;
  private drawnAt = 0;
  /** Where tyres and shoes meet the ground. */
  /** Shoes of the people who work here. Last in line, so theirs are the first to go without when there are too many. */ shoes: () => Iterable<{ x: number; z: number; yaw: number; lift: number; pitch: number }> = () => [];
  private touch(out: boolean) { const c = this.contact; const snow = this.snow; c.begin(1 - AIR.through, snow ? (x, z) => snow.rut(x, z) + (out ? this.rise(x, z) : 0) : out ? this.rise : null); /* With the heel up only the ball of the foot is near the ground. */ const sole = (f: { x: number; z: number; yaw: number; lift: number; pitch: number }, mid: number) => { const k = Math.sin(Math.min(1.5, Math.max(0, f.pitch))), at = mid + 0.075 * k; c.put(f.x + Math.cos(f.yaw) * at, f.z - Math.sin(f.yaw) * at, f.yaw, 0.2 - 0.1 * k, 0.1, f.lift); }; for (const p of this.people) if (p.root.visible) for (const f of p.gait.feet) sole(f, 0.04); for (const f of this.shoes()) sole(f, 0.075); c.end(); }
  /** Height of the real ground over the job's plane. Nothing near the job, where everything was built to be flat, and all of it from 60 m on. */
  private rise = (x: number, z: number) => {
    let far = Infinity; for (const b of this.busy) far = Math.min(far, Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1))); if (!this.busy.length) far = Math.hypot(x, z); const k = THREE.MathUtils.smoothstep(far, 20, 60); if (!k) return 0;
    const r = this.field.root, p = r.worldToLocal(V(x, 0, z)); p.y = stood(p.x, p.z); const h = r.localToWorld(p).y; return h * k * THREE.MathUtils.smoothstep(Math.abs(h), 0.004, 0.03);
  };
  private laid = new Laid();
  /** Out on the airfield the job's things are drawn on the ground as it is there, and the camera goes along. See `swell.ts`. */
  private lay() {
    const w = this.world, t = w.tug.body.pos, h = w.hooked, a = h?.aircraft, own = a ? layBoth(this.rise, t, a.pose) : layAt(this.rise, t), L = this.laid, bar = h && [...this.bars.values()].find(m => m.b === h), mine = new Set<THREE.Object3D>([this.tug.root, this.track, this.gap, this.smoke.root]); if (a) mine.add(this.meshOf(a.id)!.root); if (bar) mine.add(bar.root);
    for (const o of [...this.job.children, ...this.dyn.children]) { if (o === this.dyn || o === this.contact.mesh || !o.visible) continue; const p = o.position; if (mine.has(o)) L.put(o, own); else if (p.x || p.z) L.put(o, layAt(this.rise, p)); }
    if (this.walked || !own) return; const c = this.camera, up = V(t.x, 0, t.z).applyMatrix4(own).y;
    if (this.view === 'pov' && !this.portrait && !this.gaze && !this.visit || this.portrait) L.put(c, own); else L.put(c, new THREE.Matrix4().makeTranslation(0, up, 0)); const least = this.rise(c.position.x, c.position.z) + 0.6; if (c.position.y < least) { c.position.y = least; c.updateMatrixWorld(true); }
  }
  render() { this.lay(); try { this.drawAll(this.laid.some); } finally { this.laid.back(); } }
  private drawAll(out: boolean) { /* The last picture ended with its shadows, and three.js takes this one for the same moment. It would then draw moving crowds where they stood before. */ this.renderer.info.render.frame++; this.lights(); this.touch(out); this.snow?.update(this.renderer, this.camera); const began = performance.now(); this.hangar?.swing(Math.min(0.1, (began - this.drawnAt) / 1000)); this.drawnAt = began; const i = this.renderer.info, k = this.gfx.key, w = this.world, t = this.sun.target.position; k.length = 0; k.push(t.x, t.z, this.sun.shadow.camera.right, SUN.x, w.tug.body.pos.x, w.tug.body.pos.z, w.tug.body.yaw, w.door?.open ?? 0, this.climbed); for (const a of w.aircraft) k.push(a.body.pos.x, a.body.pos.z, a.body.yaw); k.push(...this.stir); if (this.driven) k.push(...this.driven.root.matrixWorld.elements);
    this.gfx.shiny = FRAME.wet.value > 0.3 || !!this.hangar; this.gfx.draw(this.scene, this.camera); if (this.insets.length) this.windows(); this.drawn = { calls: i.render.calls, tris: i.render.triangles }; i.reset(); this.cost = performance.now() - began; }
  /** People on foot: where they are and what they signal. */ private crew: readonly Shown[] = []; private people: WalkerFigure[] = []; /** People take short, flat steps. */ icy = false;
  /** Show the walkers, or nobody. Call it before `warm`, so that nothing about them is built during play. */
  setCrew(crew: readonly Shown[] | null) {
    this.crew = crew ?? []; while (this.people.length < this.crew.length) { const p = new WalkerFigure(this.people.length); p.root.traverse(o => { o.layers.enable(CREW); o.layers.enable(MIRROR); }); this.people.push(p); this.job.add(p.root); } this.people.forEach((p, i) => { p.root.visible = i < this.crew.length; }); if (!crew) this.insets = [];
    // The same lights in the windows as in the big picture, or three.js would look every material over again twice a frame.
    this.scene.traverse(o => { if ((o as THREE.Light).isLight) o.layers.enable(CREW); });
  }
  /** Out of the wind under the hangar roof. By night the wands glow; by day they are bright plastic. */
  private walk(dt: number, time: number) { const day = clamp((AIR.sunAlt + 3) / 9, 0, 1); this.crew.forEach((c, i) => { const p = this.people[i], still = this.covered(c.x, c.z); p.root.position.set(c.x, 0, c.z); p.root.rotation.y = c.yaw; p.day = day; p.update(dt, time, { speed: c.speed, signal: c.signal, since: c.held, wind: still ? { x: 0, z: 0 } : { x: AIR.windX, z: AIR.windZ }, ice: this.icy && !still }); }); }
  /** How far to the right of the camera's middle a ground point is, m. */
  across(p: { x: number; z: number }) { return V(p.x, 1, p.z).applyMatrix4(this.camera.matrixWorldInverse).x; }
  /** Windows onto the walkers, in CSS pixels from the top left. `ground` fills the window behind the person. */ insets: { who: number; x: number; y: number; w: number; h: number; ground: string; /** Somebody else than the walkers of `setCrew`. */ at?: { x: number; z: number; yaw: number } }[] = [];
  private near2 = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  /** Only the people are drawn in the windows, straight on to the screen after everything else. */
  private windows() {
    const r = this.renderer, c = this.near2, size = r.getSize(new THREE.Vector2()), old = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), sky = this.scene.background; c.layers.set(CREW); r.setScissorTest(true); r.shadowMap.needsUpdate = false; this.scene.background = null;
    for (const q of this.insets) { const r0 = this.people[q.who]?.root, p = q.at ?? (r0 && { x: r0.position.x, z: r0.position.z, yaw: r0.rotation.y }); if (!p) continue; const f = heading(p.yaw), y = size.y - q.y - q.h; c.aspect = q.w / q.h; c.updateProjectionMatrix(); c.position.set(p.x + f.x * 4.4, 1.75, p.z + f.z * 4.4); c.lookAt(p.x, 1.47, p.z); r.setViewport(q.x, y, q.w, q.h); r.setScissor(q.x, y, q.w, q.h); r.setClearColor(q.ground, 1); r.clear(); r.render(this.scene, c); }
    r.setScissorTest(false); r.setViewport(0, 0, size.x, size.y); r.setClearColor(old, alpha); this.scene.background = sky;
  }
  /** Something else that somebody drives on the ramp: it has the headlights then, and its shadow moves. */ driven: { root: THREE.Object3D; lamps: Lamps } | null = null;
  private lights() { if (this.driven) { this.heads.update(this.driven, this.driven.root, null, performance.now() / 1000); return; } const w = this.world, p = w.tug.body.pos; let b = w.hooked, d = 20; if (!b) for (const q of w.bars.values()) { const l = Math.hypot(q.head.x - p.x, q.head.z - p.z); if (!q.stowed && l < d) { d = l; b = q; } } this.heads.update(w.tug, this.tug.root, b, performance.now() / 1000); }
  /** What the last frame took, with the sky's strip, reflections and shadows. */ private drawn = { calls: 0, tris: 0 };
  /** For the hidden readout. */
  get facts() { const r = this.renderer, i = r.info, c = r.domElement; return { w: c.width, h: c.height, ratio: r.getPixelRatio(), level: quality.level, ...this.drawn, textures: i.memory.textures, shapes: i.memory.geometries, programs: i.programs?.length ?? 0, view: this.view, look: `${AIR.kind} ${AIR.hour.toFixed(1)} h` }; }
}
void rubber;
