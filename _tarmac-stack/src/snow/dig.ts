import * as THREE from 'three';
import { panels } from '../engine/airframe.ts';
import { AIRCRAFT, drive, tugPoseFor, type Pose, type TowWorld, type TugSpec } from '../engine/index.ts';
import type { Level } from '../game/levels.ts';
import type { TowScene } from '../render/scene.ts';
import { TugMesh } from '../render/tug-mesh.ts';
import type { Kept, Weather } from '../render/weather.ts';
import { within, type Site } from './blower.ts';
import { Digger, BLADE, LOADER, SnowRamp } from './digger.ts';
import type { SnowJob } from './jobs.ts';
import { CELL, DENSITY, footing, SnowLayer } from './layer.ts';
import { JobSheet } from './job-sheet.ts';
import { LoaderMesh } from './loader.ts';
import { SNOW, type SnowLook } from './look.ts';
import { faceWest } from '../game/tie-spots.ts';
import { roofed } from '../walk/place.ts';
import { PlaneSnow } from './planes.ts';
import { Powder } from './powder.ts';
import { Tracks, type Foot, type Wheel } from './tracks.ts';
import { WheelSnow } from './wheels.ts';

/** The snow with depth covers at least this much, metres each way, and goes along with whoever drives or walks off across the airfield. */ const WIDE = 128;
/** Seconds that the crew needs to look a wing over. */ const CHECK = 10;
/** Seconds it costs when the plow has to pull tug and aircraft back out of deep snow. */ export const RESCUE = 60;
/** Share of its speed that the plow loses with a full blade. */ export const SLOWS = 0.24;
const WAITING = 'waiting tug', PARKED = 'snow plow', WALL = 'building', NOTE = 'tarmac-snow-best';
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v, clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, bests = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(NOTE) ?? '{}'); } catch { return {}; /* private mode */ } };
/** The strip painted ahead of the blade: pieces, and metres each. */ const STEPS = 16, GO = 0.9;
/** Loose snow this thin counts as cleared, and packed snow this thin as bare, metres. */ const THIN = 0.03, BARE = 0.016;
const WORDS = { bare: 'on bare ground', powder: 'powder', pack: 'packed snow', ice: 'ice' };
/** Loose snow this deep stops the tug, metres. It is shown red during the tow. */ const BOG = 0.24;

/** A snow job: first the plow, then the tug. The game asks it what to do at a few points and stays out of the rest. */
export class SnowGame {
  /** Driving the plow now. */ plowing = false; job: SnowJob | null = null; layer: SnowLayer | null = null; ramp: SnowRamp | null = null; digger: Digger | null = null;
  /** Share of the job's ground that is clear, 0 to 1. */ clean = 0; /** Seconds at the plow. */ seconds = 0; /** m3 pushed up against parked aircraft. */ against = 0;
  private world!: TowWorld; private tow: TugSpec | null = null; private idle: THREE.Object3D | null = null; private before: Kept | null = null; private cells: Uint32Array = new Uint32Array(); private near: Uint32Array = new Uint32Array(); private nearAt = 0; private map: THREE.DataTexture | null = null; private owed = 0; private told = new Set<string>(); private foot = footing(); /** The biggest patch still to clear, once most of it is done. */ rest: { x: number; z: number } | null = null; private bins = new Float32Array(1); private guide: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null; private from = 0; private low = false; private won = ''; private look: SnowLook | null = null; private tipped = 0; private id = '';
  /** Snow on the aircraft, for as long as the job lasts. */ planes: PlaneSnow | null = null; private powder: Powder | null = null; /** Metres of powder that have come down since the start. It never counts against the driver. */ fallen = 0; private rate = 1; private speeds = new Map<string, number>(); private rest_ = new Map<string, number>();
  constructor(private weather: Weather) {}
  get on() { return !!this.job; }
  /** The player's own weather back, for a job that brings its own right after. */ leaveSky() { if (this.before) { this.weather.load(this.before); this.before = null; } }
  /** A new world is ready, and nothing is drawn yet. */
  begin(w: TowWorld, L: Level) {
    this.planes?.undraw(); this.planes = null; this.powder = null; this.fallen = 0; this.speeds.clear(); this.world = w; this.plowing = false; this.layer = this.ramp = this.digger = this.idle = null; this.map?.dispose(); this.map = null; const J = this.job = L.snow ?? null;
    if (!J) { if (this.before) { this.weather.load(this.before); this.before = null; } return; }
    this.before ??= this.weather.save(); const a = this.weather.air; a.day = 20; a.hour = J.hour; this.weather.jump(J.sky); this.weather.auto = false; /* It snows for as long as the job says so. */ a.snowLand = Math.max(a.snowLand, 0.9); a.snowRamp = 0; a.wet = a.ice = 0; this.rate = 1 / Math.max(0.05, a.snow); this.planes = new PlaneSnow(w.aircraft, (J.onPlanes ?? 0) * 100);
    this.seconds = this.clean = this.against = this.shout = this.full = 0; this.reached = false; this.told.clear(); this.vain.length = 0; const A = J.area, W = Math.max(A.w, WIDE), D = Math.max(A.d, WIDE), s = this.layer = JobSheet.over(A.x - W / 2, A.z - D / 2, W, D); s.fill(J.mix); for (const [m, p] of J.patches ?? []) s.fill(m, p); for (const q of J.tracks ?? []) this.drove(s, q); this.survey(s, J);
    if (w.hooked) w.unhook(); for (const q of w.aircraft) q.parkingBrake = true; const t = w.tug; this.tow = t.spec; const m = new TugMesh(t); m.place(); m.driver.root.visible = false; this.idle = m.root; w.addObstacle({ name: WAITING, x: t.body.pos.x, z: t.body.pos.z, yaw: t.body.yaw, w: t.spec.length, d: t.spec.width, h: t.spec.height, unseen: true });
    this.zoned = L.zone; this.site = L.site; this.wall(w);
    this.id = L.id; this.site = L.site; this.from = this.tipped = 0; this.low = false; this.won = ''; this.rest = null; this.blown = null; this.hauled = this.brushed = this.touching = this.look_ = 0; this.warned = 0; this.span = []; this.snagged = '';
    { const b = w.aircraft[0].body.rb, p = b.translation(), q = b.rotation(); this.start = { p: { ...p }, q: { ...q }, steer: w.aircraft[0].steer }; } this.stuck = this.nearly = this.spilled = false; this.geared = this.peak = 0; this.rescues = this.tried = this.held = this.freed = 0; this.tugLeft = this.plowLeft = null; this.steps.clear(); this.ices = this.iceAt = 0; this.tails(w, s); this.shovel(t.body.pos); this.mount(w, s); for (let i = 0; i < 30; i++) w.step(); w.drainEvents(); this.post(w); this.count();
  }
  /** Tyre tracks of somebody who came through before. */
  private drove(s: SnowLayer, q: NonNullable<SnowJob['tracks']>[number]) {
    const { x: x0, z: z0 } = q.from, dx = q.to.x - x0, dz = q.to.z - z0, l = Math.hypot(dx, dz), c = dx / l, n = dz / l; for (let t = 0; t < q.times; t++) for (const side of [-1, 1]) for (let u = 0; u + 0.05 < l; u += 0.05) { const o = side * q.apart / 2 + Math.sin(u * 0.07) * 0.8 + t * 0.06, x = x0 + c * u - n * o, z = z0 + n * u + c * o; s.press(x, z, x + c * 0.05, z + n * 0.05, 0.5, 24000); }
  }
  /** The cells of the job's own ground: the first and last along each way. Good only while the layer lies there. */
  private get plot() { const s = this.layer!, A = this.job!.area, i = (v: number, o: number, n: number) => clamp(Math.round((v - o) / CELL), 0, n); return { i0: i(A.x - A.w / 2, s.x0, s.nx), i1: i(A.x + A.w / 2, s.x0, s.nx), j0: i(A.z - A.d / 2, s.z0, s.nz), j1: i(A.z + A.d / 2, s.z0, s.nz) }; }
  private site: string | undefined; /** Before `scene.load`. */ prepare(scene: TowScene) { scene.digger = this.plowing ? this.digger : null; const J = this.job; scene.rear = J && this.plowing && !faceWest(this.site) ? Math.min(...J.clear.map(q => q.z - q.d / 2), J.plow.z) - 4 : null; scene.south = !!J?.wall && !this.plowing; if (!J) { scene.spare = null; return; } const b = [...J.clear, ...J.pile, /* No airplane stands where the plow waits. */ { x: J.park.x, z: J.park.z, w: 6, d: 6 }, ...(J.wall ? [J.wall.yard, ...J.wall.dump] : [])]; scene.spare = { x0: Math.min(...b.map(q => q.x - q.w / 2)) - 6, x1: Math.max(...b.map(q => q.x + q.w / 2)) + 6, z0: Math.min(...b.map(q => q.z - q.d / 2)), z1: Math.max(...b.map(q => q.z + q.d / 2)) + 6 }; }
  /** Into the plow, where the job starts. */
  private mount(w: TowWorld, s: SnowLayer, at?: Pose) { w.setTug(LOADER, at ?? this.job!.plow); w.tug.pickUp = 1.7; w.tug.gear = 2; for (const b of w.bars.values()) b.stowed = true; const fresh = this.ramp?.fresh ?? 0; this.ramp = new SnowRamp(w, s); this.ramp.fresh = fresh; this.digger = new Digger(this.ramp); this.digger.fence = this.job!.area; this.plowing = true; }
  /** The crew has shoveled a path for the tug, from where it stands to the ground that the plow clears. */
  private shovel(p: { x: number; z: number }) {
    const J = this.job!, S = this.start!.p, l = Math.hypot(p.x - S.x, p.z - S.z), c = (p.x - S.x) / l, n = (p.z - S.z) / l; if (J.wall || !(l > 0.1)) return; let far = 0; while (far < 12 && !J.clear.some(b => within({ x: p.x + c * far, z: p.z + n * far }, b))) far += 0.25; if (far >= 12) return;
    // Shovel by shovel, so that its edge is soft and never quite straight. A part of the snow lies beside it, low enough for the wheels.
    const L = this.layer!, end = far + 0.4, before = L.volume, banks: number[] = []; for (let u = -2.2, i = 0; u <= end; u += 0.5, i++) { const a = Math.sin(i * 2.4 + p.x), b = Math.sin(i * 1.7 + p.z), o = a * 0.16; L.fill({ powder: 0.02, heap: 0 }, { x: p.x + c * u - n * o, z: p.z + n * u + c * o, w: 1.1, d: 3.5 + b * 0.35, yaw: Math.atan2(-n, c), soft: 0.8 }); for (const q of [-1, 1]) if (Math.sin(i * 3.1 + q) > -0.5) { const w = q * (2.95 + 0.3 * a * q), x = p.x + c * u - n * w, z = p.z + n * u + c * w; if (!J.clear.some(b => within({ x, z }, b))) banks.push(x, z, 0.95 + 0.15 * b, 1 + 0.4 * a); } }
    /* All that was dug out lies beside it, thrown wide. */ let sum = 0; const dug = before - L.volume; for (let i = 3; i < banks.length; i += 4) sum += banks[i]; if (dug > 0) for (let i = 0; i < banks.length; i += 4) L.add(banks[i], banks[i + 1], banks[i + 2], dug * banks[i + 3] / sum);
  }
  private start: { p: { x: number; y: number; z: number }; q: { x: number; y: number; z: number; w: number }; steer: number } | null = null;
  /** The tug sits on its belly in deep snow and gets nowhere. */ stuck = false; private held = 0; private freed = 0; /** How often the plow had to pull it out. */ rescues = 0;
  /** Pedal down and no way on, for a while: then it is stuck, until it has really moved again. */
  private bog(dt: number) {
    const t = this.world.tug, r = this.ramp!, v = Math.abs(t.forwardSpeed); /* A lower gear pulls harder: that is a new try. */ if (t.gear < this.geared) { this.held = this.tried = 0; this.stuck = false; } this.geared = t.gear; const low = r.hang > 0.1 || r.under === 'powder' && r.deep > 0.1 || this.haul > 0.1; if (v < 0.12 && Math.abs(t.throttle) > 0.15 && low) { /* Half a lever tells as much as a full one, only later. */ this.held += dt * Math.min(1, Math.abs(t.throttle) / 0.35); this.freed = 0; } else if (v > 0.3) { this.held = 0; this.freed += dt; } if (this.held > 1.4) { this.stuck = true; this.tried |= t.throttle > 0 ? 1 : 2; } else if (this.freed > 1.5) { this.stuck = false; this.tried = 0; }
  }
  /** Loose snow round the wheels of the aircraft on the bar, metres. */
  private get haul() { const a = this.world.hooked?.aircraft; if (!a) return 0; let d = 0; const q = [a.nose, ...a.mains]; for (const t of q) { const p = a.body.world(t.at); d += this.layer!.depthAt(p.x, p.z) / q.length; } return d; }
  /** Why it is stuck and what helps, for the panel. */
  get plight() {
    if (!this.stuck) return ''; { const g = this.world.tug.gear; if (g > 1) return `Too much snow for ${g === 3 ? 'third' : 'second'} gear. Tap the gear button for first, it pulls harder.`; } const r = this.ramp!, a = this.haul, plow = 'ap Back to the plow', way = `Drive ${this.drew < 0 ? 'forward' : 'back'} in your own tracks, or t${plow}.`, cm = Math.round(Math.max(r.deep, a) * 100);
    if (r.hang > 0.5 || this.tried === 3 || this.world.hooked /* With an aircraft on the bar there is no way back either: it needs more to start than the tug has left. */) return `Stuck fast: ${r.hang > 0.12 ? 'the tug sits on its belly in the snow and the wheels only spin' : 'the snow holds more than the tug can pull'}. T${plow}.`;
    return r.hang > 0.12 ? `Stuck: the belly of the tug sits on the snow and the wheels only spin. ${way}` : `Stuck: ${cm > 9 ? `${cm} cm of snow` : 'the snow'} round the ${a > r.deep ? 'aircraft holds more than the tug can pull' : 'wheels takes all the grip'}. ${way}`;
  }
  private geared = 0; /** Most of the ground is clear, or was once. */ private nearly = false;
  /** Ways it was tried in vain: 1 forward, 2 back. */ private tried = 0;
  private drew = 0; private reds = 0; private redAt = 0;
  /** During the tow only snow that would stop the tug is tinted, in red, on the way to the box: twice a second. */
  private redden(dt: number) {
    const J = this.job!, s = this.layer!, plow = this.plowing; if (J.wall || !s.home || (this.redAt -= dt) > 0) return; this.redAt = 0.5; const d = this.map!.image.data as Uint8Array, S = this.start!.p, ways = [...J.clear], lane = 1.8; let n = 0;
    /* From where the aircraft started to the ground that was to be cleared. Only that ground counts before the first try. */ if (!plow || this.rescues) { const q = J.clear[0], west = faceWest(this.site), x1 = clamp(S.x, q.x - q.w / 2, q.x + q.w / 2), z1 = clamp(S.z, q.z - q.d / 2, q.z + q.d / 2); ways.push(west ? { x: (S.x + x1) / 2, z: S.z, w: Math.abs(S.x - x1) + 1, d: lane * 2 } : { x: S.x, z: (S.z + z1) / 2, w: lane * 2, d: Math.abs(S.z - z1) + 1 }); }
    const { i0, i1, j0, j1 } = this.plot; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * s.nx + i, o = k * 4; let red = 0; if (s.powder[k] + s.heap[k] - this.fallen > BOG) { const p = { x: s.x0 + (i + 0.5) * CELL, z: s.z0 + (j + 0.5) * CELL }; if (ways.some(b => within(p, b))) { red = 255; n++; } } if (!plow) d[o] = d[o + 1] = 0; d[o + 2] = red; } this.reds = n; this.map!.needsUpdate = true;
  }
  /** Drifts that the wind has laid behind whatever stood in its way overnight: hollow in front of each wheel, a tail behind it. */
  private tails(w: TowWorld, s: SnowLayer) {
    const A = this.weather.air, l = Math.hypot(A.windX, A.windZ) || 1, c = A.windX / l, n = A.windZ / l; for (const a of w.aircraft) for (const [i, t] of [a.nose, ...a.mains].entries()) { const p = a.body.world(t.at), k = i ? 1 : 0.7, deep = this.job!.mix.powder ?? 0; if (deep < 0.05) continue; s.take(p.x - c * 0.35, p.z - n * 0.35, Math.atan2(-n, c), 0.8 * k, 0.7 * k, 0.75);
      for (let u = 0.5; u < 2.6; u += 0.35) s.add(p.x + c * u, p.z + n * u, 0.55 * k * (1.15 - u * 0.2), deep * 0.16 * k * (1 - u / 3), 'powder'); }
  }
  /** The plow pulls both back out to where the aircraft started, and the player is in the plow again. */
  back(w: TowWorld) {
    const a = w.aircraft[0], b = a.body.rb, S = this.start!, z = { x: 0, y: 0, z: 0 }; if (w.hooked) w.unhook(); b.setTranslation(S.p, true); b.setRotation(S.q, true); b.setLinvel(z, true); b.setAngvel(z, true); a.parkingBrake = true; a.steer = S.steer; w.extra = null; w.step(); this.rescues++; this.tugLeft = null; this.plowLeft = null;
    w.removeObstacle(PARKED); w.setTug(this.tow!, this.hitchPose()); for (let i = 0; i < 20; i++) w.step(); this.shovel(w.tug.body.pos); this.toPlow(w);
  }
  /** Where the tug stands with its ring at the end of the bar. */ private hitchPose() { const a = this.world.aircraft[0]; return tugPoseFor(AIRCRAFT[a.spec.id] ?? a.spec, this.tow!, a.pose, a.steer, this.job!.wall ? -1 : 1); }
  /** The tug, as the driver left it for the plow: where, in which gear, and what hung on its pin. */ private tugLeft: { pose: Pose; gear: TowWorld['tug']['gear']; on: string; braked: boolean } | null = null;
  /** The plow, as it was left. */ private plowLeft: { pose: Pose; down: boolean; lift: number } | null = null;
  /** The machine that stands and waits, for somebody on foot: where it is, how big, and what it is called. */
  get other() { if (!this.job || this.job.wall) return null; const w = this.world, o = w.obstacles.find(q => q.name === (this.plowing ? WAITING : PARKED)); return o ? { x: o.x, z: o.z, yaw: o.yaw ?? 0, l: o.w, w: o.d, name: this.plowing ? 'tug' : 'plow' } : null; }
  /** The blade of the plow that somebody just got off, solid for people and wheels. */
  get blade() { const e = this.plowing && this.digger ? this.digger.here : null; return e && { x: e.x + Math.cos(e.yaw) * 0.4, z: e.z - Math.sin(e.yaw) * 0.4, yaw: e.yaw, w: 1.4, d: BLADE.wide }; }
  /** On foot from one machine to the other. Both stay where they are, with whatever they hold. */
  trade(w: TowWorld) { if (this.plowing) this.toTug(w, false); else { this.leave(w); this.toPlow(w); } }
  /** Out of the tug: it stands, and so does what it tows. */
  private leave(w: TowWorld) {
    const t = w.tug, h = w.hooked, b = t.body, z = { x: 0, y: 0, z: 0 }; this.tugLeft = { pose: { x: b.pos.x, z: b.pos.z, yaw: b.yaw }, gear: t.gear, on: h?.aircraft.id ?? '', braked: !!h?.aircraft.parkingBrake }; if (!h) return; h.aircraft.body.rb.setLinvel(z, false); h.aircraft.body.rb.setAngvel(z, false); w.unhook(); h.aircraft.parkingBrake = true;
  }
  /** Into the plow, where it was left or where the job starts, while the tug waits. */
  private toPlow(w: TowWorld) {
    const t = w.tug, on = this.tugLeft?.on, m = new TugMesh(t); m.place(); m.driver.root.visible = false; this.idle = m.root; w.extra = null; w.removeObstacle(PARKED); w.addObstacle({ name: WAITING, x: t.body.pos.x, z: t.body.pos.z, yaw: t.body.yaw, w: t.spec.length, d: t.spec.width, h: t.spec.height, unseen: true }); this.wall(w); this.tint(); const was = this.plowLeft; this.mount(w, this.layer!, was?.pose);
    if (was) { this.digger!.down = was.down; this.digger!.lift = was.lift; } /* The bar stays on the nose wheel. */ if (on) w.bars.get(on)!.stowed = false; this.stuck = false; this.held = this.tried = 0; this.low = false; this.from = this.clean; this.lane = null; for (let i = 0; i < 30; i++) w.step(); w.drainEvents(); this.post(w); this.count();
  }
  private wall(w: TowWorld) { /* Nobody drives under the roof of the building behind the job. */ if (faceWest(this.site)) return; const z = this.zoned!, face = Math.min(0, z.z - z.d / 2 + 5) - 9; w.addObstacle({ name: WALL, x: 0, z: face - 0.5, w: 130, d: 1, h: 4, unseen: true }); }
  private zoned: { z: number; d: number } | null = null; private wheels: WheelSnow | null = null;
  /** After `scene.load`: the snow, and what stands around in it. */
  show(scene: TowScene) {
    { /* The big plow is not at the gate while it is out working. */ const m = scene.airport.getObjectByName('plow-big'); if (m) m.visible = !this.job; /* So are the painted spots, under the snow. */ const o = scene.airport.getObjectByName('spots'); if (o) o.visible = !this.job; if (this.job && !this.plowing) scene.clearArrow(); }
    if (!this.job || !this.layer) { scene.setSnow(null); return; } if (this.idle) scene.prop(this.idle);
    this.planes!.undraw(); for (const id of this.planes!.ids) scene.coat(id, this.planes!); this.powder = new Powder(); scene.prop(this.powder.mesh);
    if (!this.layer.cover) { const o = scene.airport.position, X = o.x, Z = o.z; this.layer.shelter((x, z) => roofed(x - X, z - Z)); } if (!scene.snow || scene.snow.s !== this.layer) scene.setSnow(this.layer, 1); this.look = scene.snow; this.wheels = new WheelSnow(this.world.tug, scene.tug.hubs, this.layer, scene.snow!.crumbs); SNOW.tNeed.value = this.map; SNOW.snowK.value.z = 1; if (this.plowing) { scene.clearMarks(); const g = new THREE.BufferGeometry(), n = STEPS + 1; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6 * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 6 * 4 }, (_, k) => k % 4 < 3 ? 1 : ([1, 1, 0.05, 0.05, 1, 1][(k >> 2) % 6]) * (1 - ((k / 24) | 0) / STEPS)), 4)); const idx: number[] = []; for (let i = 0; i < STEPS; i++) for (const q of [0, 2, 4]) { const a = i * 6 + q, b = a + 6; idx.push(a, b, a + 1, a + 1, b, b + 1); } g.setIndex(idx); const m = this.guide = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffd84a', vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = 3; m.userData.moves = true; scene.prop(m); const w = this.road = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: '#ff7a14', depthWrite: false, side: THREE.DoubleSide, fog: false })); w.frustumCulled = false; w.renderOrder = 3; w.userData.moves = true; this.pave(); scene.prop(w); this.point(); } else this.guide = this.road = null;
  }
  /** Paint the strip that the blade would take from here: two lines and a faint fill, on top of the snow. */
  private point() {
    const d = this.digger, m = this.guide; if (!d || !m) return; const e = d.here, p = m.geometry.attributes.position as THREE.BufferAttribute, a = this.world.tug.steerAngle, bend = 2 * Math.tan(a / 2) / LOADER.wheelbase, L = this.layer!; let x = e.x, z = e.z, yaw = e.yaw; const W = e.half, across = [-W - 0.08, -W + 0.08, -W, W, W - 0.08, W + 0.08];
    for (let i = 0; i <= STEPS; i++) { const c = Math.cos(yaw), s = -Math.sin(yaw); for (let q = 0; q < 6; q++) { const u = BLADE.plate + 0.1, px = x + c * u - s * across[q], pz = z + s * u + c * across[q]; p.setXYZ(i * 6 + q, px, Math.min(1.2, L.depthAt(px, pz)) + 0.07, pz); } x += c * GO; z += s * GO; yaw += bend * GO; } p.needsUpdate = true;
  }
  /** How hard the snow on the blade is to push, 0 to 1. The more there is, the lower the engine pulls down and the slower the plow goes, so that a full blade can be felt and heard. */ get toil() { const d = this.digger, t = this.world.tug; return d?.working && t.throttle > 0.05 ? Math.min(1, d.full) ** 1.5 : 0; }
  /** Lever and wheel, made easy to hold a line with: the wheel turns less at speed, and let go near a straight line it finds that line by itself. */
  drive(dt: number, go: number, turn: number, foot: boolean, strength: number) {
    const t = this.world.tug, v = t.forwardSpeed, way = v < -0.1 ? -1 : 1, max = LOADER.maxSteer * Math.PI / 180, lock = clamp(Math.atan(2.6 * LOADER.wheelbase / Math.max(0.5, v * v)) / max, 0.12, 1);
    if (Math.abs(turn) < 0.02 && Math.abs(v) > 0.3) { const q = Math.PI / 2, off = t.body.yaw - Math.round(t.body.yaw / q) * q; if (Math.abs(off) < 0.3) turn = clamp(-off * way * 2.2, -0.6, 0.6); }
    drive(t, dt, { drive: go, steer: clamp(turn * Math.sqrt(Math.abs(turn)), -lock, lock), brake: foot }, { strength: strength * (go < 0 ? this.ramp!.under === 'ice' ? 1.2 : 2.2 : 1.6 * (1 - SLOWS * this.toil)), hands: Math.abs(turn) < Math.abs(t.steer) ? 3 : 1.2 });
  }
  /** Work out once which cells have to be cleared, and print the map that tints them. */
  private survey(s: SnowLayer, J: SnowJob) {
    const d = new Uint8Array(s.nx * s.nz * 4), c: number[] = [], near: number[] = [], within = (x: number, z: number, b: { x: number; z: number; w: number; d: number }) => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2, parked = this.world.aircraft.slice(1).map(a => a.pose), { i0, i1, j0, j1 } = this.plot;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * s.nx + i, x = s.x0 + (i + 0.5) / s.nx * s.width, z = s.z0 + (j + 0.5) / s.nz * s.depth; if (J.clear.some(b => within(x, z, b))) { c.push(k); d[k * 4] = 255; } else if (J.pile.some(b => within(x, z, b))) d[k * 4 + 1] = 255; if (parked.some(p => Math.hypot(x - p.x, z - p.z) < 4.5)) near.push(k); }
    const t = this.map = new THREE.DataTexture(d, s.nx, s.nz); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.cells = Uint32Array.from(c); this.near = Uint32Array.from(near); this.nearAt = this.heaped();
  }
  /** Blue and green again, for another go with the plow. */ private tint() { const J = this.job!, s = this.layer!, d = this.map!.image.data as Uint8Array; this.homeward(); const { i0, i1, j0, j1 } = this.plot; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const p = { x: s.x0 + (i + 0.5) * CELL, z: s.z0 + (j + 0.5) * CELL }, o = (j * s.nx + i) * 4, c = J.clear.some(b => within(p, b)); d[o] = c ? 255 : 0; d[o + 1] = !c && J.pile.some(b => within(p, b)) ? 255 : 0; d[o + 2] = 0; } this.map!.needsUpdate = true; }
  private heaped() { let v = 0; if (!this.layer!.home) return this.nearAt; for (const k of this.near) v += this.layer!.heap[k]; return v / 16; }
  /** Bare or iced ground counts in full, packed snow for half, loose snow not at all. */
  /** Enough is clear: the crew shovels what the plow left across the way to the box, so no ridge traps the tug there. */
  private finish() {
    const J = this.job!, s = this.layer!, q = J.clear[0], S = this.start; this.helped = false; if (!S || !this.enough || !s.home || J.wall && !this.blown) return; const W = J.wall?.gap, west = !W && faceWest(this.site), /* Where a wall stood, the gap that the blower opened. Elsewhere as wide as the main wheels of this aircraft, with room to steer. */ half = W ? W.w / 2 : Math.max(1.7, ...this.world.aircraft[0].mains.map(m => Math.abs(m.at.z) + 0.7)), aside: number[] = []; let m3 = 0;
    /* From in front of the aircraft to the far side of the ground that was to be cleared, so the ridge along its edge goes too. */
    const from = W ? W.z + W.d / 2 + 9 : west ? S.p.x : S.p.z, to = west ? q.x : q.z, way = Math.sign(to - from) || 1, end = to + way * (west ? q.w : q.d) / 2, line = W ? W.x : west ? S.p.z : S.p.x, { i0, i1, j0, j1 } = this.plot;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const x = s.x0 + (i + 0.5) * CELL, z = s.z0 + (j + 0.5) * CELL, a = west ? x : z, k = j * s.nx + i, h = s.powder[k] + s.heap[k]; if (h < 0.1 || Math.abs((west ? z : x) - line) > half || (a - from) * way < 3 || (a - end) * way > 0) continue;
      m3 += h * CELL * CELL; const off = (west ? z : x) - line, at = line + (off < 0 ? -1 : 1) * (half + 1.5), m = s.skim(k, 0.03); if (m > 0) aside.push(west ? x : at, west ? at : z, m);
    }
    /* It goes to the sides of the way. */ for (let i = 0; i < aside.length; i += 3) s.add(aside[i], aside[i + 1], 1.1, aside[i + 2]); if (m3) s.stale.fill(3); this.helped = m3 > 0.3;
  }
  private helped = false;
  /** The snow map back to where the job is, wherever the driver went. */ private homeward() { const A = this.job!.area; if (!this.layer!.home) this.layer!.follow(A.x, A.z); }
  /** Packed or iced, where that does not do. */ private icy(k: number) { const s = this.layer!; return s.pack[k] >= BARE || s.ice[k] > 0.5; }
  /** Such ground in red, twice a second, while there is something to be done about it. Returns the share of it. */
  private ices = 0; private iceAt = 0;
  private flag(dt: number) { if (!this.job!.bare || !this.layer!.home || (this.iceAt -= dt) > 0) return; this.iceAt = 0.5; const s = this.layer!, d = this.map!.image.data as Uint8Array; let n = 0, new_ = false; for (const k of this.cells) { const v = this.icy(k) ? 255 : 0; if (v) n++; if (d[k * 4 + 2] !== v && s.powder[k] + s.heap[k] < THIN + this.fallen || d[k * 4 + 2] && !v) { d[k * 4 + 2] = v; new_ = true; } } this.ices = n / Math.max(1, this.cells.length); if (new_) this.map!.needsUpdate = true; }
  private count() { const s = this.layer!; if (this.blown || !s.home) return; /* What the blower spills is on its own bill. */ let n = 0; for (const k of this.cells) if (s.powder[k] + s.heap[k] < THIN + this.fallen) n += this.job!.bare ? this.icy(k) ? 0 : 1 : s.pack[k] < BARE ? 1 : 0.5; this.clean = n / Math.max(1, this.cells.length); if (this.plowing) { if (this.clean >= this.job!.goal) this.reached = true; const D = this.digger; if (!D?.working || this.clean > this.peak) this.peak = this.clean; else if (this.peak - this.clean > 0.015 && D.full > 0.6) this.spilled = true; } this.seek(); this.against = Math.max(0, this.heaped() - this.nearAt); }
  /** The most that was clear since the blade came down, and whether a full blade has let some of that be snowed over again. */ private peak = 0; private spilled = false;
  /** The strip to take next: a lane as wide as the blade along the way the plow set out, `from` to `to` metres along it, with its middle `off` to the side. */
  lane: { c: number; s: number; off: number; from: number; to: number } | null = null; private road: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  /** Find the lane with the most snow in it, near ones first. It stays put while the blade is at work in it. */
  private seek() {
    const L = this.layer!, J = this.job!; if (!this.plowing || this.clean > 0.97) { this.lane = this.rest = null; this.pave(); return; } const t = this.world.tug, d = this.digger, yaw = Math.round(J.plow.yaw / (Math.PI / 2)) * Math.PI / 2, c = Math.round(Math.cos(yaw)), s = -Math.round(Math.sin(yaw)), q = J.clear[0], half = Math.abs(c) ? q.d / 2 : q.w / 2, long = Math.abs(c) ? q.w / 2 : q.d / 2, mid = q.x * c + q.z * s, side = -q.x * s + q.z * c, p = t.body.pos, at = -p.x * s + p.z * c;
    if (!this.lane || !d?.working || t.forwardSpeed < 0.3) {
      const n = Math.ceil(half * 2), b = this.bins.length === n ? this.bins.fill(0) : this.bins = new Float32Array(n); for (const k of this.cells) { const h = Math.max(L.powder[k] + L.heap[k] - this.fallen, J.bare && this.icy(k) ? 0.05 : 0); if (h > THIN) b[clamp(Math.floor(-(L.x0 + (k % L.nx + 0.5) * CELL) * s + (L.z0 + (((k / L.nx) | 0) + 0.5) * CELL) * c - side + half), 0, n - 1)] += /* What counts is the ground that gets clear, not how high a ridge on it is. */ 0.3 + Math.min(h, 0.2); }
      let best = 6, off = NaN; const W = BLADE.wide / 2; for (let o = -half + W - 0.6; o <= half - W + 0.6; o += 0.5) { let v = 0; for (let i = 0; i < n; i++) { const e = W - Math.abs(i + 0.5 - half - o); /* Nobody drives to the inch: snow under the last bit of the blade counts for less, so that a ridge ends up well inside it. */ if (e > 0) v += b[i] * Math.min(1, 0.35 + e); } v /= 1 + Math.abs(side + o - at) / 25; /* Straight ahead is easiest. */ if (Math.abs(side + o - at) < 0.3) v *= 1.15; if (this.lane && Math.abs(side + o - this.lane.off) < 1) v *= 1.3; for (const w of this.vain) if (Math.abs(side + o - w) < 1.2) v *= 0.6; if (v > best) { best = v; off = side + o; } }
      const old = this.lane; this.lane = Number.isNaN(off) ? null : { c, s, off, from: mid - long, to: mid + long }; if (this.lane && (!old || Math.abs(old.off - off) > 0.3)) this.pave(); if (!this.lane) this.pave();
    }
    const l = this.lane; if (this.road) this.road.visible = !!l && !(d?.working && (Math.abs(this.stray.side) < 1.3 || this.stray.back >= 2)); this.rest = l && !d?.working ? { x: l.c * (l.from - 3) - l.s * l.off, z: l.s * (l.from - 3) + l.c * l.off } : null; if (this.guide) this.guide.visible = t.forwardSpeed > -0.2;
  }
  /** Points on everything that stands near the plow while it works: wings, tails and bodies of the aircraft, and the waiting tug. */ private posts: { name: string; x: number; z: number }[] = [];
  private post(w: TowWorld) {
    const out = this.posts = [] as { name: string; x: number; z: number }[];
    for (const a of w.aircraft) { const add = (x: number, z: number) => { const p = a.body.world({ x, y: 1, z }); out.push({ name: `The ${a.spec.name}`, x: p.x, z: p.z }); }, xs: number[] = []; for (const q of panels(a.spec)) for (let i = 0; i <= 10; i++) { const u = i / 10, x = q.root.le.x + (q.tip.le.x - q.root.le.x) * u, z = q.root.le.z + (q.tip.le.z - q.root.le.z) * u, c = q.root.chord + (q.tip.chord - q.root.chord) * u; add(x, z); add(x - c, z); xs.push(x, x - c); } const x0 = Math.min(...xs), x1 = Math.max(a.nose.at.x, ...xs); for (let x = x0; x <= x1; x += 0.8) add(x, 0); }
    const t = w.obstacles.find(o => o.name === WAITING); if (t) out.push({ name: 'The tug', x: t.x, z: t.z });
  }
  /** What the plow would back into, and how many metres there are left. */
  private get behind() {
    const b = this.world.tug.body, p = b.pos, c = Math.cos(b.yaw), n = -Math.sin(b.yaw); let best: { name: string; far: number } | null = null; for (const q of this.posts) { const x = q.x - p.x, z = q.z - p.z, u = -(x * c + z * n), v = Math.abs(z * c - x * n), /* The blade follows on the same path, and is far wider than the machine. */ far = v < LOADER.width / 2 + 0.8 ? u - LOADER.length / 2 : v < BLADE.wide / 2 + 0.5 ? u + BLADE.reach - 0.4 : -9; if (far > -1 && far < 14 && (!best || far < best.far)) best = { name: q.name, far: Math.max(0, far) }; } return best;
  }
  /** No room to back up and turn: something stands there, or it is the end of the ground of the job. */
  private get cramped() { const q = this.behind, A = this.digger!.fence, b = this.world.tug.body, far = (at: number, mid: number, wide: number) => Math.abs(at - mid) > wide / 2 + 4; return !!q && q.far < 8 || !!A && (far(b.pos.x - Math.cos(b.yaw) * 8, A.x, A.w) || far(b.pos.z + Math.sin(b.yaw) * 8, A.z, A.d)); }
  /** The waiting tug in the way of the blade: how many metres there are left, and the side with more room. */
  private get blocked() {
    const q = this.posts.find(o => o.name === 'The tug'), h = this.digger?.here; if (!q || !h) return null; const c = Math.cos(h.yaw), n = -Math.sin(h.yaw), x = q.x - h.x, z = q.z - h.z, far = x * c + z * n - 2.2, v = z * c - x * n; return far > -3 && far < 7 && Math.abs(v) < h.half + 1.9 ? { far: Math.max(0, far), hand: v > 0 ? 'left' : 'right' } : null;
  }
  /** Where the plow is in its lane: metres still to back up, and metres to the side (right is positive). */
  private get stray() { const l = this.lane, p = this.world.tug.body.pos; return l ? { back: p.x * l.c + p.z * l.s + BLADE.reach - l.from, side: -p.x * l.s + p.z * l.c - l.off } : { back: 0, side: 0 }; }
  /** Draw the lane on the snow: broken lines at both sides and arrows down the middle. */
  private pave() {
    const m = this.road, l = this.lane, L = this.layer!; if (!m) return; m.visible = !!l; if (!l) return; const pos: number[] = [], quad = (...q: [number, number][]) => { for (const i of [0, 1, 2, 0, 2, 3]) { const [u, v] = q[i], x = l.c * u - l.s * (l.off + v), z = l.s * u + l.c * (l.off + v); pos.push(x, Math.min(1.3, L.depthAt(x, z)) + 0.09, z); } }, W = BLADE.wide / 2;
    for (let u = l.from - 5; u < l.to; u += 2.2) { for (const v of [-W, W]) quad([u, v - 0.13], [u + 1.3, v - 0.13], [u + 1.3, v + 0.13], [u, v + 0.13]); } for (let u = l.from - 3; u < l.to - 2; u += 6.6) for (const k of [-1, 1]) quad([u, k * 1.5], [u + 0.7, k * 1.5], [u + 2.0, 0], [u + 1.3, 0]);
    m.geometry.dispose(); m.geometry = new THREE.BufferGeometry(); m.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  }
  /** As shown: never rounded up to a goal that is not reached yet. */ get percent() { return Math.floor(this.clean * 100 + 0.01); }
  /** Lanes that were driven for nothing. Others come first from then on. */ private vain: number[] = [];
  /** Praise for a strip that is done, once, when the blade comes up. */
  strip(): string { const d = this.digger!, low = d.working; if (low && !this.low) this.from = this.percent; /* In the numbers the panel shows, so that they add up. */ const won = this.low && !low ? this.percent - this.from : 0; if (this.low && !low && this.lane && this.stray.back > 5) { if (won < 2) this.vain.push(this.lane.off); else this.vain.length = 0; } this.low = low; return won < 3 ? '' : won >= 14 ? `Beautiful strip: +${won}%` : won >= 8 ? `Good strip: +${won}%` : `+${won}%`; }
  /** Once the goal was reached a little may fall back in: driving about spills some, and nobody should lose the way they cleared over that. */ private reached = false;
  get enough() { return !!this.job && (this.clean >= this.job.goal || this.reached && this.clean >= this.job.goal - 0.1) && (!this.job.wall || this.plowing || !this.blown || this.blown.share >= this.job.wall.goal); }
  /** Once a frame, after the world has moved. */
  step(dt: number) { if (!this.job) return; this.sky(dt); { const p = this.world.tug.body.pos; this.layer!.follow(p.x, p.z); } if (this.plowing) { this.seconds += dt; this.digger!.step(dt); /* What would stop the tug shows from the plow as well, once most of the ground is done, or when the tug got stuck. */ if (this.clean >= this.job.goal - 0.2) this.nearly = true; if ((this.rescues || this.nearly) && !this.job.bare) this.redden(dt); else this.flag(dt); this.strain(dt); this.point(); this.upright(dt); } else if (this.job.wall && !this.world.aircraft[0].parkingBrake) { this.hauled += dt; if (this.world.hooked) this.wings(dt); } this.ramp!.step(dt); if (!this.plowing) { const t = this.world.tug; if (Math.abs(t.throttle) > 0.1) { if (this.drew !== Math.sign(t.throttle)) this.held = 0; this.drew = Math.sign(t.throttle); } this.bog(dt); if (!this.job.wall) this.redden(dt); } if (this.wheels && this.powder) this.wheels.step(dt, this.powder); }
  /** Weather and loose snow, whoever is working. Once a frame, also while the blower runs. */
  sky(dt: number) {
    const J = this.job; if (!J) return; SNOW.snowK.value.w = this.fallen; const air = this.weather.air, P = this.planes!; if (J.fall && air.snow > 0.01) { const m = J.fall * air.snow * this.rate * dt / 60; this.owed += m; if (this.owed > 8e-6) { this.layer!.fall(this.owed); this.fallen += this.owed; if (this.ramp) this.ramp.fresh = this.fallen; P.fall(this.owed * 100); this.owed = 0; } } P.step(); if (this.ramp) this.ramp.crumbs = this.look?.crumbs ?? null; if (this.powder) { this.dust(dt, this.powder); this.powder.update(dt); if (this.look) { const D = this.digger; if (this.plowing && D?.working && dt > 0) this.look.crumbs.shove(dt, D.here, this.world.tug.forwardSpeed, D.full, this.layer!); this.look.crumbs.update(dt, this.layer!); } }
  }
  /** Loose snow that machines and jolts throw into the air. */
  private dust(dt: number, d: Powder) {
    const w = this.world, t = w.tug, r = Math.random, D = this.digger, v = t.forwardSpeed, L = this.layer!;
    if (this.plowing && D?.working && v > 0.7 && D.full > 0.04) { const e = D.here, c = Math.cos(e.yaw), s = -Math.sin(e.yaw); for (let n = d.due(Math.min(44, v * (8 + 14 * D.full)), dt); n > 0; n--) { /* It curls over the top of the pile, and most of it leaves past the ends. */ const end = r() < 0.45, q = end ? (r() < 0.5 ? -1 : 1) * e.half : (r() * 2 - 1) * e.half, x = e.x + c * (0.4 + r()) - s * q, z = e.z + s * (0.4 + r()) + c * q; d.puff(x, 0.25 + D.full * (end ? 0.5 : 1.1) * r(), z, c * v * 0.9 - s * Math.sign(q) * (end ? 1.6 : 0.3) * r(), 0.9 + r() * 1.5, s * v * 0.9 + c * Math.sign(q) * (end ? 1.6 : 0.3) * r(), 0.6 + 0.75 * r()); d.clumps(2, x, 0.3 + D.full * 0.9, z, c * v * 1.25 - s * Math.sign(q) * (end ? 1.4 : 0), 1.6 + 0.4 * v, s * v * 1.25 + c * Math.sign(q) * (end ? 1.4 : 0), 0.8, 2.2); } }
    else if (Math.abs(v) > 1.2 || this.ramp!.spin > 0.8) for (let n = d.due(Math.min(16, 3 * Math.abs(v) + 6 * this.ramp!.spin), dt); n > 0; n--) { const p = t.body.world(t.wheels[(r() * 4) | 0].at), g = v < 0 ? 1 : -1; if (L.depthAt(p.x, p.z) < 0.02) continue; const c = Math.cos(t.body.yaw), s = -Math.sin(t.body.yaw); d.puff(p.x + c * g * 0.4, 0.15, p.z + s * g * 0.4, c * g * 1.4 + r() - 0.5, 0.6 + r() * 0.7, s * g * 1.4 + r() - 0.5, 0.25 + 0.3 * r()); d.clumps(2, p.x + c * g * 0.4, 0.2, p.z + s * g * 0.4, c * g * (0.8 + Math.abs(v) * 0.5), 1.3 + 0.2 * Math.abs(v), s * g * (0.8 + Math.abs(v) * 0.5), 0.3, 1.2); }
    // The wind takes powder off the crests of piles near the tug, and off wings.
    if (dt > 0) { const A = this.weather.air, l = Math.hypot(A.windX, A.windZ), g = clamp((l - 4) / 9, 0, 1), p = t.body.pos; if (g > 0) for (let n = 0; n < 5; n++) { const x = p.x + (r() - 0.5) * 34, z = p.z + (r() - 0.5) * 34, h = L.depthAt(x, z); if (h < 0.55 || r() > g * dt * 34 * Math.min(1, h - 0.3)) continue; const k = 0.5 + 0.5 * r(); d.puff(x, h + 0.02, z, A.windX * k, 0.25 + 0.4 * r(), A.windZ * k, 0.35 + 0.5 * r()); }
      if (g > 0) for (const a of w.aircraft) if (r() < g * dt * 2.2 && this.planes!.depth(a.id) > 1) { const e = r() < 0.5 ? 'left wing' : 'right wing', q = panels(a.spec).find(q => q.name === e); if (!q || !this.planes!.depth(a.id, e)) continue; const u = 0.25 + 0.75 * r(), at = (m: 'x' | 'y' | 'z') => q.root.le[m] + (q.tip.le[m] - q.root.le[m]) * u, o = a.body.world({ x: at('x') - 0.7 * (q.root.chord + (q.tip.chord - q.root.chord) * u), y: at('y') + 0.12, z: at('z') }); d.puff(o.x, o.y, o.z, A.windX * 0.8, 0.1, A.windZ * 0.8, 0.3 + 0.4 * r()); } }
    // An aircraft that is jerked sheds snow from wings and tail.
    if (dt > 0) for (const a of w.aircraft) { const now = a.speed, was = this.speeds.get(a.id) ?? now, soft = was + (now - was) * Math.min(1, dt * 12); this.speeds.set(a.id, soft); const wait = (this.rest_.get(a.id) ?? 0) - dt; this.rest_.set(a.id, wait); if (wait > 0) continue; const g = Math.abs(now - was) * 12 / 9.81; if (g < 0.12) continue; this.rest_.set(a.id, 0.6);
      for (const q of this.planes!.shake(a.id, g)) { const p = a.body.world(q); L.add(p.x, p.z, 0.7, q.volume / 2.2); for (let i = 0; i < 4; i++) d.puff(p.x + r() - 0.5, p.y * (0.3 + 0.7 * r()), p.z + r() - 0.5, (r() - 0.5) * 1.2, -0.8 * r(), (r() - 0.5) * 1.2, 0.5 + 0.4 * r()); d.clumps(9, p.x, p.y, p.z, 0, 0, 0, 1.2, 0.8); } }
  }
  /** Seconds at the tug, and how often a wing went through a pile. */ hauled = 0; brushed = 0; private span: { x: number; y: number; z: number }[] = []; private low_ = 0; private touching = 0; private look_ = 0; private snagged = ''; private warned = 0;
  /** Snow under the wings of the aircraft on the bar: a pile that is too high for them is knocked down, holds the aircraft back, and counts. */
  private wings(dt: number) {
    const a = this.world.aircraft[0], s = this.layer!, moving = a.speed > 0.05; this.touching = Math.max(0, this.touching - dt); if (!this.span.length) { for (const p of panels(a.spec)) if (/wing$/.test(p.name)) for (let i = 0; i <= 8; i++) { const t = i / 8, at = (k: 'x' | 'y' | 'z') => p.root.le[k] + (p.tip.le[k] - p.root.le[k]) * t, c = p.root.chord + (p.tip.chord - p.root.chord) * t; if (Math.abs(at('z')) > a.spec.fuselage.width / 2) for (const u of [0.1, 0.55]) this.span.push({ x: at('x') - c * u, y: at('y') - 0.12, z: at('z') }); } this.low_ = Math.min(...this.span.map(p => p.y)); }
    let push = 0, side = 0; if (moving) for (const q of this.span) { const p = a.body.world(q), over = s.depthAt(p.x, p.z) - p.y; if (over <= 0.03) continue; s.take(p.x, p.z, a.body.yaw, 0.6, 0.6, Math.min(1, (over + 0.05) / (over + p.y))); push += over; side = q.z; }
    if (push > 0) { const v = a.speed, f = Math.min(26000 * push, a.mass * v / Math.max(dt, 1 / 60) * 0.3) * dt, m = a.body.rb.linvel(), l = Math.hypot(m.x, m.z) || 1; a.body.impulse({ x: -m.x / l * f, y: 0, z: -m.z / l * f }, a.body.world({ x: 0, y: 1, z: side * 0.4 })); if (!this.touching) { this.brushed++; this.hauled += CHECK; this.snagged = `The ${side < 0 ? 'left' : 'right'} wing went through snow. The crew looks it over: ${CHECK} seconds lost.`; } this.touching = 2.5; }
    if (moving && !this.touching && (this.warned -= dt) <= 0) { /* Seven metres ahead: a gentle turn of the tug is enough then. */ const v = a.body.rb.linvel(), l = Math.hypot(v.x, v.z) || 1, q = this.span.find(q => { const p = a.body.world(q); return s.depthAt(p.x + v.x / l * 7, p.z + v.z / l * 7) > p.y + 0.03; }); if (q) { this.warned = 5; this.snagged = `Red snow ahead of the ${q.z < 0 ? 'left' : 'right'} wing. Steer ${q.z < 0 ? 'right' : 'left'}, or stop.`; } }
    if ((this.look_ -= dt) > 0 || !s.home) return; this.look_ = 0.5; /* Red: higher than the lowest part of the wing. */ const d = this.map!.image.data as Uint8Array; const { i0, i1, j0, j1 } = this.plot; for (let j = j0; j < j1; j++) for (let k = j * s.nx + i0; k < j * s.nx + i1; k++) { d[k * 4] = d[k * 4 + 1] = 0; d[k * 4 + 2] = s.heap[k] + s.powder[k] > this.low_ ? 255 : 0; } this.map!.needsUpdate = true;
  }
  /** Words for the panel during the tow, when somebody waits. */
  get waiting() { const w = this.job?.wall; if (!w || this.plowing) return ''; const s = w.board - this.hauled; return s >= 0 ? `Boarding in ${clock(s)}` : `Boarding, ${clock(-s)} late`; }
  /** Seconds with the pedal down and the plow standing still. */ private full = 0;
  private strain(dt: number) { const t = this.world.tug, d = this.digger!; this.full = d.working && t.throttle > 0.3 && Math.abs(t.forwardSpeed) < 0.25 ? this.full + dt : Math.max(0, this.full - dt * 2); }
  /** On its side? Then it is set on its wheels again after a moment. */
  private upright(dt: number) { const b = this.world.tug.body, q = b.rot, up = 1 - 2 * (q.x * q.x + q.z * q.z); this.tipped = up < 0.6 ? this.tipped + dt : 0; if (this.tipped < 1.2) return; this.tipped = 0; b.rb.setRotation({ x: 0, y: Math.sin(b.yaw / 2), z: 0, w: Math.cos(b.yaw / 2) }, true); b.rb.setTranslation({ x: b.pos.x, y: 0.1, z: b.pos.z }, true); b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); b.rb.setAngvel({ x: 0, y: 0, z: 0 }, true); this.ramp!.lift(); this.told.delete('tipped'); this.fell = true; }
  /** The plow drives off to the side, and the snow blower gets its marks on the ground. */
  blowing(): Site {
    const J = this.job!, W = J.wall!, s = this.layer!, d = this.map!.image.data as Uint8Array, a = this.world.aircraft[0], t = this.world.obstacles.find(o => o.name === WAITING)!; this.count(); this.aside(); this.ramp!.lift(); this.rest = null; if (this.guide) this.guide.visible = false; if (this.road) this.road.visible = false;
    for (let j = 0; j < s.nz; j++) for (let i = 0; i < s.nx; i++) { const p = { x: s.x0 + (i + 0.5) * CELL, z: s.z0 + (j + 0.5) * CELL }, k = (j * s.nx + i) * 4; d[k] = within(p, W.gap) ? 255 : 0; d[k + 1] = W.dump.some(b => within(p, b)) ? 255 : 0; } this.map!.needsUpdate = true;
    return { gap: W.gap, goal: W.goal, dump: W.dump, keep: J.clear, yard: W.yard, truck: W.truck, solid: [{ x: t.x, z: t.z, r: 1.8 }, { x: a.pose.x, z: a.pose.z, r: a.spec.span / 2, plane: true }, { x: J.park.x, z: J.park.z, r: 4 }] };
  }
  private aside() { const P = this.job!.park, t = this.world.tug, r = t.body.rb; r.setTranslation({ x: P.x, y: 0, z: P.z }, true); r.setRotation({ x: 0, y: Math.sin(P.yaw / 2), z: 0, w: Math.cos(P.yaw / 2) }, true); r.setLinvel({ x: 0, y: 0, z: 0 }, true); r.setAngvel({ x: 0, y: 0, z: 0 }, true); t.steer = t.steerAngle = 0; t.throttle = 0; this.world.step(); this.digger!.down = false; this.digger!.lift = 0; }
  private fell = false; /** What the snow blower did, once it was there: kg thrown, seconds, share of the wall that is gone. */ blown: { kg: number; sec: number; share: number } | null = null; /** The plow is done and the wall of snow is next. */ get walled() { return !!this.job?.wall && this.plowing && !this.blown; }
  toggle() { const d = this.digger; if (d) d.down = !d.down; return !!d?.down; }
  /** Climb down from the plow, and into the tug with the bar already on. The plow is driven off to the side. */
  swap(w: TowWorld) { this.toTug(w, true); }
  private toTug(w: TowWorld, aside: boolean) {
    const d = this.digger, t = w.tug, J = this.job; if (!d || !this.tow || !J) return; if (aside) this.aside(); const at = t.body.pos, P = { x: at.x, z: at.z, yaw: t.body.yaw }, e = d.here, a = w.aircraft[0], was = this.tugLeft; this.plowLeft = { pose: P, down: d.down, lift: d.lift }; const mesh = new LoaderMesh(t, d); mesh.update(0, 0); mesh.driver.root.visible = false; this.idle = mesh.root;
    const o = w.obstacles.find(q => q.name === WAITING); w.extra = null; /* The crew has kept the path open meanwhile. */ this.homeward(); if (o && !was) this.shovel(o); this.count(); this.finish(); w.removeObstacle(WAITING); w.removeObstacle(WALL); w.setTug(this.tow, was?.pose ?? (aside || !o ? this.hitchPose() : { x: o.x, z: o.z, yaw: o.yaw ?? 0 }));
    w.addObstacle({ name: PARKED, ...P, w: LOADER.length, d: LOADER.width, h: LOADER.height, unseen: true }); w.addObstacle({ name: PARKED, x: e.x + Math.cos(e.yaw) * 0.4, z: e.z - Math.sin(e.yaw) * 0.4, yaw: e.yaw, w: 1.4, d: BLADE.wide, h: e.tall, unseen: true });
    for (const q of w.aircraft.slice(1)) w.bars.get(q.id)!.stowed = true; this.ramp!.lift(); w.tug.gear = was?.gear ?? 2; for (let i = 0; i < 30; i++) w.step();
    if (was) { /* As it was, on the pin or off it. */ const b = was.on && w.bars.get(was.on); if (b) { if (!b.hook()) b.hook(true); b.aircraft.parkingBrake = was.braked; } } else if (w.hook()) a.parkingBrake = false;
    this.tugLeft = null; w.drainEvents(); this.count(); this.plowing = false; this.digger = null; this.stuck = false; this.held = this.tried = 0; this.ramp!.wade(); this.reds = -1; this.redden(0); if (J.then) this.weather.bring(J.then, 45);
  }
  /** Marks in the snow from everything that is not a machine of the job: boots, and the wheels of whatever else drives about. In the job's own metres. */
  private steps = new Tracks();
  tread(dt: number, feet: Iterable<Foot>, wheels: Iterable<Wheel> = [], /** Where the player is. */ at: { x: number; z: number } | null = null) {
    const L = this.layer; if (!L) return; if (at) L.follow(at.x, at.z); this.steps.tread(L, dt, feet, wheels, this.powder, this.look?.crumbs); if (dt > 0 && this.powder) { this.powder.update(dt); this.look?.crumbs.update(dt, L); }
  }
  private tinted = true;
  /** From straight above the zones are far off and flat, so there their colours are stronger. */ fromAbove(on: boolean) { if (this.tinted && this.plowing) SNOW.snowK.value.z = on ? 1.45 : 1; }
  /** On foot the snow is just snow, without the colours of the job. */ afoot(on: boolean) { this.tinted = !on; SNOW.snowK.value.z = on ? 0 : 1; if (this.guide) this.guide.visible = !on; if (this.road) this.road.visible = !on && !!this.lane; }
  /** Loose snow at a point, metres. */ deepAt(x: number, z: number) { return this.layer?.depthAt(x, z) ?? 0; }
  /** What the ground is like under the wheels, in words, or nothing on bare ground. */
  get under() { const r = this.ramp; return r && r.hang > 0.3 ? 'deep snow' : r && r.under !== 'bare' ? WORDS[r.under] : ''; }
  /** The one thing to do now, for the panel. Also counts. */
  advice(): string {
    this.count(); const gear = this.world.tug.gear; if (gear === 1 || this.seconds > this.slowTill) this.slower = false; if (this.full > 1.2) { if (gear > 1) this.slow(); return gear > 1 ? `The snow is too heavy for ${gear === 3 ? 'third' : 'second'} gear. Tap the gear button for first.` : 'The plow cannot push any more. Back off, then take the rest in a new strip.'; }
    { const D = this.digger!, b = this.world.tug.body, x = D.far.x, z = D.far.z; if (x || z) return `The snow job is the other way. Go ${Math.cos(b.yaw) * x - Math.sin(b.yaw) * z > 0 ? 'back' : 'forward'}.`; }
    const d = this.digger!, t = this.world.tug, here = d.here, L = this.layer!, green = this.zone(here.x + Math.cos(here.yaw) * 2, here.z - Math.sin(here.yaw) * 2);
    { const f = t.forwardSpeed > 0.1 || t.throttle > 0.05 ? this.blocked : null; if (f) return `The tug is ${f.far < 1 ? 'right' : `${Math.floor(f.far)} m`} in front of the blade. Steer ${f.hand}, or back up.`; }
    const gap = 4 + 1.2 * Math.max(0, -t.forwardSpeed), near = t.forwardSpeed < -0.1 || t.throttle < -0.05 ? this.behind : null; if (near && near.far < gap) return `${near.name} is ${near.far < 1 ? 'right' : `${Math.floor(near.far)} m`} behind you. Go forward.`;
    if (this.enough) return this.walled ? 'Clear enough. Finish it off, or tap Get in the blower.' : 'Clear enough to tow. Finish it off, or tap Get in the tug.'; const p = this.stray, l = this.lane, off = this.outside = Math.abs(p.side) > (this.outside ? 0.9 : 1.4), back = t.throttle < -0.05 || t.forwardSpeed < -0.3; if (back || green === 1 || d.full < 0.12) this.piled = false; const full = this.brim = d.full > (this.brim ? 0.7 : 0.85), /* A pile at the near end of the lane is where the strip starts, not where it goes. */ begun = !l || p.back > 5 || off; if (l) {
      /* Moving over takes a run-up: a metre for every metre to the side, and one more. */ const run = off ? Math.min(8, Math.abs(p.side) + 1) : 0, way = this.aim(l), across = Math.abs(way.turned) > 1.1, /* Never further than up to where the words about what stands behind take over. */ room = near ? near.far - gap : Infinity, ask = Math.ceil(Math.min(p.back + run, room));
      if (back) return across ? `Back up and steer ${way.turned > 0 ? 'left' : 'right'}, until you face along the orange lane.` : p.back > 0.5 ? `Back up ${ask} m more, ${off || room < p.back ? 'so you have room to steer into the orange lane' : 'to where the orange lane starts'}.` : p.back + run > 0.5 ? `Back up ${ask} m more, so you have room to steer into the orange lane.` : off ? `Far enough. Go forward and steer ${p.side > 0 ? 'left' : 'right'} into the orange lane.` : 'Far enough. Go forward along the orange lane.';
      if (d.down && !this.piled && !full && across) return this.cramped ? `You are across the orange lane. Go forward and steer ${way.turned > 0 ? 'right' : 'left'}, until you face along it.` : 'You are across the orange lane. Back up and turn round to it.';
      if (!d.down && p.back > 4) return 'The blade is up. Back up to where the orange lane starts.'; if (off && (!d.down || p.back < 2 || d.full < 0.3 && p.back < l.to - l.from - 6)) return way.steer ? `Steer ${way.steer > 0 ? 'left' : 'right'}${/* On the way there but turned too far, the wheel goes the other way for a moment. */ way.steer * p.side > 0 ? ', towards the orange lane' : ' to straighten out'}.` : 'Good. Hold the wheel straight, into the orange lane.';
      if (!off && d.down && way.steer && (Math.abs(way.turned) > 0.35 && !this.piled && p.back < l.to - l.from - 2 || Math.abs(way.turned) > 0.16 && !full && p.back < l.to - l.from - 6)) return `You are in the lane. Steer ${way.steer > 0 ? 'left' : 'right'} to straighten out.`;
      if (d.down && Math.abs(p.side) > BLADE.wide && !green && !this.zone(here.x, here.z)) return `This snow may stay. Back up, then steer ${p.side > 0 ? 'left' : 'right'} into the orange lane.`; } if (!d.down) return 'Tap Blade down and push the blue snow away.';
    if (this.piled || d.full > 0.25 && green === 2 && begun || full && l && p.back > l.to - l.from) { this.piled = true; return 'A good pile. Leave it here, back off and take the next strip.'; } if (full) return 'The blade is full. Push it over to the green.';
    if (d.working) { L.read(here.x, here.z, this.foot); if (this.foot.pack > BARE && Math.abs(t.forwardSpeed) > 2.2 && gear > 1) this.slow(); if (this.slower) return 'Packed snow. Tap the gear button for first gear, to scrape it off.'; if (this.job!.bare && this.foot.ice > 0.5 && this.foot.depth < THIN) return 'Ice. Stay in first gear, and go over it again.'; } return 'Push the blue snow over to the green.';
  }
  /** The pile on the blade is where it belongs. Stays so until the plow backs off, so that the words do not flicker. */ private piled = false; /** Outside the lane, and a full blade: both with some play, for the same reason. */ private outside = false; private brim = false;
  /** The work asks for first gear. Stays so for a moment, long enough to tap the button. */ slower = false; private slowTill = 0; private slow() { this.slower = true; this.slowTill = this.seconds + 2.5; }
  /** Which way to turn the wheel to end up in the lane: 1 left, -1 right, 0 hold it. And how far the plow is turned from the lane, left is positive. */ private wheel = 0; /** The last hand that was called. The other one needs more of a reason. */ private turnedBy = 0;
  private aim(l: { c: number; s: number }) {
    const e = this.world.tug.body.yaw - Math.atan2(-l.s, l.c), turned = Math.atan2(Math.sin(e), Math.cos(e)), /* Towards a point in the middle of the lane, some way ahead. */ to = clamp(Math.atan2(this.stray.side, 9), -0.65, 0.65) - turned, k = Math.sign(to);
    if (Math.abs(to) > (k === -this.turnedBy ? 0.3 : 0.19)) this.wheel = this.turnedBy = k; else if (Math.abs(to) < 0.07 || k !== this.wheel) this.wheel = 0; return { steer: this.wheel, turned };
  }
  /** 1 to clear, 2 for piles, 0 neither. */ private zone(x: number, z: number) { const k = this.layer!.home ? this.layer!.index(x, z) : -1, d = this.map!.image.data as Uint8Array; return k < 0 ? 0 : d[k * 4] ? 1 : d[k * 4 + 1] ? 2 : 0; }
  /** Metres that the aircraft is farther from the cleared ground than where it stood at first. */ private get away() { const C = this.job!.clear[0], s = this.start, a = this.world.aircraft[0].body.pos; return s ? Math.hypot(a.x - C.x, a.z - C.z) - Math.hypot(s.p.x - C.x, s.p.z - C.z) : 0; }
  private shout = 0;
  /** Things worth saying once. */
  hint(): string | null {
    const say = (k: string, t: string) => (this.told.has(k) ? null : (this.told.add(k), t)), r = this.ramp!; if (this.plowing) { if (this.fell) { this.fell = false; return 'The plow fell over. It is back on its wheels: turn less at that speed.'; } { const v = -this.world.tug.forwardSpeed, q = v > 0.3 ? this.behind : null; if (q && q.far < 2.5 + 2.5 * v && this.seconds > this.shout) { this.shout = this.seconds + 4; return `Stop! ${q.name} is ${q.far < 1.5 ? 'right' : `${Math.floor(q.far)} m`} behind you.`; } if (v > 0.3 && this.digger!.down) { const t = say('lifts', 'The blade lifts by itself when you back up, and comes down again when you go forward.'); if (t) return t; } if (v > 0.3 && this.seconds > 15) { const t = say('above', 'Tap the camera button for a view from above. It shows what is behind you.'); if (t) return t; } } if (this.job!.bare && this.ices > 0.12 && this.seconds > 20) { const t = say('ices', 'Your wheels are packing snow you have not plowed yet, and it turns to ice. Back up on cleared ground.'); if (t) return t; } if (this.nearly && this.reds > 12 && !this.enough) { const t = say('left', 'Red snow is still too deep for the tug.'); if (t) return t; } if (this.spilled) { const t = say('spill', 'Some snow ran off the full blade onto ground you had cleared. The next strip takes it along.'); if (t) return t; } if (this.fallen > 0.05) { const t = say('new', 'Two inches of new snow already. It does not count against you.'); if (t) return t; } if (this.against > 0.5) return say('against', 'You are pushing snow against a parked aircraft. Somebody has to dig that out.'); return null; }
    if (this.job?.wall && this.hauled > this.job.wall.board) { const t = say('late', 'The passengers are at the door now. Bring it in, late is better than never.'); if (t) return t; } if (this.snagged) { const t = this.snagged; this.snagged = ''; return t; } const v = Math.abs(this.world.tug.forwardSpeed); if (this.stuck) return null; if (!this.job?.wall && this.world.hooked && this.world.tug.throttle > 0.1 && this.world.tug.forwardSpeed > 0.1 && this.away > 0.25) { const t = say('away', 'That pushes the aircraft away from its box. Hold Reverse to pull it.'); if (t) return t; } if (this.helped) { const t = say('helped', 'The crew has shoveled away what the plow left in your way.'); if (t) return t; } if (r.hang > 0.2) return say('belly', 'Deep snow. The belly of the tug drags on it and the wheels lose their grip. Steer round the red snow.'); if (this.reds > 12) { const t = say('red', 'Red snow is too deep for the tug.'); if (t) return t; } { const h = this.world.hooked; if (h && Math.abs(h.axial) > 0.3 * h.spec.pinAxial && this.haul > 0.1) return say('strain', 'Hear the towbar? The snow round the aircraft holds it back. Pull gently.'); } if (v > 0.3 && r.under === 'ice') return say('ice', 'Ice. Brake early, steer gently, and the aircraft may push you along.'); if (v > 0.3 && r.under === 'pack') return say('pack', 'Packed snow. Less grip than you are used to.'); return null;
  }
  /** Rows for the result card. */
  rows(): [string, string][] { /* As the plow left it: the crew's shovels and the tow do not change it. */ if (this.plowing) this.count(); const b = bests()[this.id], J = this.job!; this.won = this.enough && (!b || this.seconds < b) ? 'new best' : ''; return [['Ramp clear', `${this.percent}%`], ...(J.bare ? [['Packed to ice', `${Math.round(this.ices * 100)}%`]] as [string, string][] : []), ...(this.rescues ? [['Pulled out by the plow', this.rescues === 1 ? 'Once' : `${this.rescues} times`]] as [string, string][] : []), ['At the plow', `${clock(this.seconds)}${this.won ? `, ${this.won}` : b ? `, best ${clock(b)}` : ''}`], ['Target', `${clock(J.par)}${this.enough && this.seconds <= J.par ? ', beaten' : ''}`], ...(this.blown ? [['At the blower', clock(this.blown.sec)], ['Wall blown away', `${Math.floor(this.blown.share * 100)}%, ${(this.blown.kg / 1000).toFixed(1)} t`]] as [string, string][] : []), ...(J.wall ? [['Boarding', this.hauled <= J.wall.board ? `On time, ${clock(J.wall.board - this.hauled)} to spare` : `${clock(this.hauled - J.wall.board)} late`], ['Wing through snow', ['Never', 'Once'][this.brushed] ?? `${this.brushed} times`]] as [string, string][] : []), ...(this.against > 0.5 ? [['Snow against parked aircraft', `${this.against.toFixed(1)} m³`]] as [string, string][] : [])]; }
  /** Remember a best time. */
  keep(id: string) { if (!this.won) return; try { const b = bests(); b[id] = Math.round(this.seconds * 10) / 10; localStorage.setItem(NOTE, JSON.stringify(b)); } catch { /* private mode */ } }
  /** Share of the ramp that has to be clear. */ get goal() { return this.job?.goal ?? 0; } /** At the plow so far. */ get time() { return this.seconds; }
  /** For the start card. */ get target() { const b = bests()[this.id]; return `${clock(this.job?.par ?? 0)} at the plow${b ? `, your best is ${clock(b)}` : ''}`; }
  /** The panel while plowing: how clean the ramp is, how full the blade is, and the grip. */
  draw(cv: HTMLCanvasElement) {
    const r = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight, J = this.job, d = this.digger; if (!W || !J || !d) return; if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
    const g = cv.getContext('2d')!, F = 'B612, "Segoe UI", sans-serif', ink = '#f4f2ea', dim = '#b4b7b1'; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H); const text = (t: string, x: number, y: number, s: number, c = ink, a: CanvasTextAlign = 'left', b = false) => { g.font = `${b ? '700 ' : ''}${s}px ${F}`; g.fillStyle = c; g.textAlign = a; g.fillText(t, x, y); };
    const bar = (y: number, name: string, v: number, c: string, end: string, mark?: number) => { text(name, 0, y, 14, dim); text(end, W, y, 14, ink, 'right', true); g.fillStyle = '#3f4341'; g.fillRect(0, y + 7, W, 12); g.fillStyle = c; g.fillRect(0, y + 7, W * Math.min(1, v), 12); if (mark) { g.fillStyle = ink; g.fillRect(W * mark - 1.5, y + 3, 3, 20); } };
    const k = H / 150; bar(20 * k, 'Ramp clear', this.clean, this.enough ? '#4fd17f' : '#5aa9e6', `${this.percent}% of ${Math.round(J.goal * 100)}%`, J.goal); bar(68 * k, 'Snow on the blade', d.full, d.full > 0.85 ? '#ffc62b' : '#dfe7f0', d.full > 0.85 ? 'Full' : `${Math.round(d.full * 100)}%`); text('Time at the plow', 0, 122 * k, 14, dim); text(`${clock(this.seconds)} of ${clock(J.par)}`, W, 122 * k, 14, ink, 'right', true); text('Blade', 0, 142 * k, 14, dim); text(d.down ? (d.working ? 'Down' : 'Lifted while backing') : 'Up', W, 142 * k, 14, d.down ? '#ffc62b' : ink, 'right', true);
  }
}
