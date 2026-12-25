import * as THREE from 'three';
import { heading, type TowWorld } from '../engine/index.ts';
import type { Regular } from '../lobby/lobby.ts';
import type { Sound } from '../game/sound.ts';
import type { HangarDoor } from '../game/hangar-door.ts';
import { DUSK, SITES } from '../render/billings.ts';
import type { TowScene } from '../render/scene.ts';
import { Life } from './life.ts';
import { Quiet, type Floor } from './noise.ts';
import { Pad, dress } from './pad.ts';
import { THINGS, type Thing } from './parts.ts';
import { SEAT, SPRAYER, clear, footing, free, ground, growWeeds, path, scatter, sees, settle, stride, survey, type Block, type P, type Weed } from './place.ts';
import { Tools, sprayer } from './tools.ts';
import { WeedBed } from './weeds.ts';

/** What the walk needs from the game round it. */
export interface Host { readonly scene: TowScene; readonly world: TowWorld; readonly sound: Sound; /** The door of the job's hangar. */ readonly hangar: HangarDoor; /** The walk may start: right site, no card or menu up. */ readonly walkable: boolean; hold(on: boolean): void; /** Whoever sits in the line room. */ readonly regular?: Regular; /** The jobs in their order, for the screen in the line room, and how to start one. */ readonly jobs: { id: string; type: string; name: string; done: boolean }[]; /** Types that have been towed in. */ readonly models: string[]; play(id: string): void; /** Sit down at the training computer. */ train(walk: Walk, lesson?: string): Promise<void> }
/** Somewhere to go into on foot, such as a lobby. `near` answers with the button's text when the walker, in the airport's frame, stands at its door. */
export interface Door { near(p: P): string | null; enter(): void }
/** A point on a walk without the stick: see `glide`. */
export interface Step extends P { look?: P; wait?(): boolean; /** Only passed this close, without slowing down. */ pass?: number; then?(): void }
/** An inside the walker is in, set by a door. It takes the place of the ramp's walls, ground and jobs. Everything is in the airport's frame. */
export interface Room {
  /** Share of the walking pace. */ readonly pace: number; /** Where a walker may stand, the nearest to `p`. */ settle(p: P): P; /** Height of the floor above the airport's zero. */ floor(p: P): number; /** How the floor sounds. */ indoors(p: P): Floor; /** Share of the noise outside that gets in, 0 to 1. */ readonly air?: number;
  /** Eye while sitting, or null. A push on the stick calls `stand`. */ readonly seat: { x: number; y: number; z: number } | null; stand(): void;
  prompt(p: P, yaw: number): string | null; act(p: P, yaw: number): void; /** What a tap on a point means, if anything. */ target(at: THREE.Vector3): { at: P; reach: number; then: () => void } | null;
  frame(dt: number, eye: THREE.Vector3): void; dispose(): void; /** Sitting at a window. */ readonly watching?: boolean;
}
interface Part { thing: Thing; at: P; y: number; mesh: THREE.Group; glint: THREE.Sprite; phase: number; taken: boolean }
type Goal = { at: P; reach: number; then?: () => void; best: number; stuck: number; /** Corners still to come. */ way: P[] };

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (t: number) => t * t * (3 - 2 * t);
/** Eye height, walking pace at full thumb, and how far the grabber reaches, m and m/s. */
export const EYE = 1.68, PACE = 3.3, REACH = 2.2;
const PARTS = 12, KEY = 'tarmac-walk';
interface Memory { walks: number; found: Record<string, number> }
const memory = (): Memory => { try { const m = JSON.parse(localStorage.getItem(KEY) ?? ''); if (m && typeof m.walks === 'number' && m.found) return m; } catch { /* first walk, or private mode */ } return { walks: 0, found: {} }; };

export class Walk {
  active = false; /** Where the walker stands, in the airport's frame (x west, z north), and which way they look: 0 is west, a quarter turn is south. */ readonly at: P = { x: 0, z: 0 }; yaw = 0; pitch = -0.2; /** Extra doors. */ readonly doors: Door[] = []; /** Set while indoors. */ room: Room | null = null; /** What has been built for this walk, let go at its end. */ private visited: Room | null = null; private sat = 0; private seatAt = new THREE.Vector3(); private turnTo: { yaw: number; pitch: number } | null = null; private cutting = false;
  private pad!: Pad; private tools!: Tools; private bed!: WeedBed; private life!: Life; private noise!: Quiet; private root = new THREE.Group(); private blocks: Block[] = []; private parts: Part[] = []; private v = { x: 0, z: 0 }; private turn = 0; private stride = 0; private bob = { x: 0, y: 0 }; private eyeY = EYE; /** Where the feet were last, and how high. */ private stood = { x: 0, y: 0, z: 0 }; private time = 0; private tank = 1; /** The weed sprayer: standing somewhere on the ground, or in the hand. */ private can!: ReturnType<typeof sprayer>; private canAt: P = { ...SPRAYER }; private holding = false; private pumpAt = 0; private aim: P | null = null; private goal: Goal | null = null; private take: { p: Part; t: number; from: THREE.Vector3 } | null = null; private found: Thing[] = []; private target: Part | null = null; private dye = 0; private aimed: Weed | null = null; private rows = new Set<number>(); private seat = 0; private sitting = false; private since = 0; private tally = false; private dusk = false; private hinted = 0; private leaving = false; private calm = matchMedia('(prefers-reduced-motion: reduce)').matches; private toward: { weed: Weed; t: number } | null = null; private tug: P = { x: 0, z: 0 }; /** From this close to its middle the walker can get on. */ private mount = 2.6;
  constructor(private host: Host) { dress(); }
  /** The walker is busy at the training computer, and the game has the picture. */ away = false; /** Go and sit at that computer. */ study = () => {};
  suspend() { if (!this.active) return; const { scene } = this.host; this.away = true; document.body.classList.remove('walking'); this.pad.root.hidden = this.pad.asleep = true; this.root.visible = this.tools.world.visible = this.tools.hand.visible = false; scene.rooms.real(0); /* The films see the building with the pictures in its windows. */ scene.setWalk(false); scene.endWalk(); }
  resume() { if (!this.active) return; this.away = false; document.body.classList.add('walking'); this.pad.root.hidden = this.pad.asleep = false; this.root.visible = true; this.host.scene.driver.pov = this.host.scene.driver.far = false; this.host.scene.setWalk(true); }
  /** Called every frame of the walk. */ readonly each: ((dt: number) => void)[] = []; private still: Block[] = []; /** Solid things that have moved since the walk began. */ moved(b: Block[]) { this.blocks = [...this.still, ...b]; }

  /** Where to stand to get on, in the airport's frame, or null when that cannot be shown. `aboard` shows it, from the walker's eyes or, coming from far off, from nothing. */ step: () => P | null = () => null; aboard: ((from: { eye: THREE.Vector3; yaw: number; pitch: number; fov: number } | null) => void) | null = null;
  /** Off the tug. The job stops where it is, hooked up or not, and goes on when the walker sits down again. `from` is where getting off left them. */
  start(from?: P) {
    if (this.active) return; const { scene, world, sound } = this.host, o = scene.airport.position; this.host.hold(true); this.active = true; scene.act = null; document.body.classList.add('walking'); scene.driver.pov = scene.driver.far = false; scene.setWalk(true);
    const t = world.tug.body, s = world.tug.spec, m = memory(); m.walks++; this.save(m); this.tug = { x: t.pos.x - o.x, z: t.pos.z - o.z }; this.mount = Math.hypot(s.length, s.width) / 2 + 1.1; const site = SITES[scene.site];
    this.blocks = this.still = survey(world.aircraft, { pose: { x: t.pos.x, z: t.pos.z, yaw: t.yaw }, length: s.length, width: s.width }, { x: o.x, z: o.z }, scene.standing, world.obstacles.filter(o => !((o.lo ?? 0) > 2)) /* Beams are high enough to walk under. */, scene.site === 'ramp' ? 0 : site.take);
    this.root = new THREE.Group(); this.root.position.copy(o); this.bed = new WeedBed(growWeeds(m.walks * 7 + 3)); this.life = new Life(); this.tools = new Tools(); this.can = sprayer(); this.holding = false; this.stand({ ...SPRAYER }, Math.PI + 0.5); this.root.add(this.bed.root, this.life.root, this.can.root); scene.scene.add(this.root, this.tools.world, scene.camera); scene.camera.add(this.tools.hand);
    // Off on the side with the most room, looking along the tug towards the workshop.
    const f = heading(t.yaw), side = [-1, 1].map(k => ({ x: this.tug.x - f.z * k * (s.width / 2 + 0.75), z: this.tug.z + f.x * k * (s.width / 2 + 0.75) })), pick = side.find(p => free(p, this.blocks)) ?? side[0]; Object.assign(this.at, settle(from ?? pick, this.blocks)); this.yaw = wrap(t.yaw); this.pitch = -0.16; this.eyeY = EYE + (from ? 0 : 0.45); this.v = { x: 0, z: 0 };
    this.hide(world, o, m); this.pad = new Pad(); this.pad.onTap = (x, y) => this.tap(x, y); this.pad.onAct = () => this.act(); this.pad.onLeave = () => this.leave(); this.pad.onRise = () => this.rise(); this.pad.onDown = () => this.putDown(); this.noise = new Quiet(sound); this.life.onGate = () => this.noise.gate();
    this.tank = 1; this.found = []; this.rows.clear(); this.sitting = this.tally = this.leaving = false; this.dusk = DUSK.value > 0.5; this.seat = 0; this.time = 0; this.hinted = 0; this.take = null; this.goal = null; this.toward = null; this.aim = null; this.counts(); this.pad.say(world.hooked ? 'Parking brake on. The job waits for you.' : 'Parking brake on. The tug waits for you.', 5);
  }
  /** The sprayer is in the hand. */ get carrying() { return this.holding; }
  /** For rooms: the group everything on foot stands in, in the airport's frame. */ get ground() { return this.root; }
  /** Stand the walker somewhere at once. */
  place(at: P, yaw: number, pitch = -0.1) { Object.assign(this.at, at); this.yaw = yaw; this.pitch = pitch; this.v = { x: 0, z: 0 }; this.turn = 0; this.goal = this.toward = null; this.aim = null; this.eyeY = EYE; this.sat = 0; this.turnTo = null; this.slide = null; if (this.room) this.visited = this.room; this.pad.indoors(!!this.room); }
  /** Step into a room, or out of it, without a cut: the eyes stay where they are. */
  inside(room: Room | null) { if (room === this.room) return; const y = (r: Room | null) => (r ? r.floor(this.at) : footing(this.at.x, this.at.z)); this.eyeY += y(this.room) - y(room); this.room = room; if (room) this.visited = room; this.goal = this.toward = this.aim = null; this.sat = 0; this.pad.indoors(!!room); }
  /** A room made ready before anybody goes in. It is let go with the walk. */ keep(room: Room) { this.visited = room; }
  /** Walk along some points without the stick, through a door for instance: past walls, and looking `yaw` at the end. A point with `wait` is where to stand until that is over, one with `then` calls it on arrival. */
  glide(way: Step[], yaw: number) { this.goal = this.toward = null; this.turnTo = null; this.slide = { way: [...way], yaw, t: 0 }; }
  /** On such a walk, or in a cut. */ get busy() { return !!this.slide || this.cutting || this.leaving; }
  /** The stick says forward, or a tapped place lies ahead. */ get pushing() { const f = heading(this.yaw); return this.v.x * f.x + this.v.z * f.z > 0.45; }
  /** What doors sound like. */ door(...a: Parameters<Quiet['door']>) { this.noise.door(...a); }
  private slide: { way: Step[]; yaw: number; t: number } | null = null;
  private along(dt: number, k: (r: number) => number) {
    const s = this.slide!, n = s.way[0], dx = n.x - this.at.x, dz = n.z - this.at.z, d = Math.hypot(dx, dz), last = s.way.length < 2, to = last && d < 0.9 ? s.yaw : Math.atan2(-(n.look ?? n).z + this.at.z, (n.look ?? n).x - this.at.x); s.t += dt;
    if (d < (n.pass ?? 0.07) || s.t > 6) { if (!n.pass || s.t > 6) Object.assign(this.at, { x: n.x, z: n.z }); if (n.wait?.() && s.t < 6) { this.v = { x: 0, z: 0 }; } else { n.then?.(); s.way.shift(); s.t = 0; if (!s.way.length) { this.slide = null; return; } } }
    else { const go = n.pass ? 1.9 : Math.min(1.9, 0.5 + d * 2.6), m = Math.min(d, go * dt); this.v = { x: dx / d * go, z: dz / d * go }; this.at.x += dx / d * m; this.at.z += dz / d * m; const was = Math.floor(this.stride / 0.78); this.stride += m; if (Math.floor(this.stride / 0.78) !== was) this.noise.step(this.room?.indoors(this.at) ?? 'hard', go / PACE); }
    if (Number.isFinite(to) && (d > 0.12 || last || n.look)) this.yaw = wrap(this.yaw + wrap(to - this.yaw) * k(4.5)); this.pitch += (-0.07 - this.pitch) * k(2.5); this.turn = 0; const ph = this.stride / 0.78 * Math.PI, m = this.calm ? 0 : 0.7; this.bob.y += (Math.abs(Math.sin(ph)) * 0.034 * m - this.bob.y) * k(16); this.bob.x += (Math.sin(ph) * 0.017 * m - this.bob.x) * k(16); this.eyeY += (EYE - this.eyeY) * k(6);
  }
  /** Turn the head, unhurried. */ face(yaw: number, pitch: number) { this.turnTo = { yaw, pitch }; }
  /** Leave the keys to a card. */ sleep(on: boolean) { this.pad.asleep = on; if (on) this.pad.letGo(); }
  tell(text: string, s = 4) { this.pad.say(text, s); }
  /** Through a door: the picture goes dark for a moment while `f` changes the place. */
  /** Changes whenever a walk ends, so that what was fetched for one walk is not used in the next. */ run = 0; private sheet: HTMLElement | null = null;
  cut(f: () => void | Promise<void>) {
    if (this.leaving || this.cutting) return; this.cutting = true; const run = this.run, c = this.sheet = document.createElement('div'); c.id = 'walkfade'; c.style.background = '#14161a'; document.body.append(c); c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, fill: 'forwards' }).onfinish = async () => { if (this.run !== run) return; try { await f(); } finally { if (this.run === run) this.cutting = false; } c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, delay: 90, fill: 'forwards' }).onfinish = () => c.remove(); };
  }
  private watched = 0;
  private save(m: Memory) { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* private mode */ } }
  /** Lay out today's parts: ones never found come first, and the socket is always the last place you look. */
  private hide(world: TowWorld, o: P, m: Memory) {
    const near = world.aircraft.map(a => { const h = heading(a.pose.yaw), k = a.spec.length * 0.22; return { x: a.pose.x - o.x + h.x * k + h.z * 1.1, z: a.pose.z - o.z + h.z * k - h.x * 1.1 }; }), spots = scatter(PARTS, m.walks * 13 + 1, this.blocks, near), rest = THINGS.filter(t => t.id !== 'socket').sort((a, b) => (m.found[a.id] ?? 0) - (m.found[b.id] ?? 0) || ((a.id.charCodeAt(1) * 7 + m.walks * 31) % 13) - ((b.id.charCodeAt(1) * 7 + m.walks * 31) % 13)).slice(0, PARTS - 1), socket = THINGS.find(t => t.id === 'socket')!;
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!; g.translate(32, 32); for (const a of [0, Math.PI / 2]) { g.save(); g.rotate(a); const l = g.createLinearGradient(-32, 0, 32, 0); l.addColorStop(0, 'rgba(255,236,190,0)'); l.addColorStop(0.5, 'rgba(255,250,235,1)'); l.addColorStop(1, 'rgba(255,236,190,0)'); g.fillStyle = l; g.beginPath(); g.moveTo(-32, 0); g.quadraticCurveTo(0, -2, 0, -4); g.quadraticCurveTo(0, -2, 32, 0); g.quadraticCurveTo(0, 2, 0, 4); g.quadraticCurveTo(0, 2, -32, 0); g.fill(); g.restore(); } const tex = new THREE.CanvasTexture(c);
    const far = spots.reduce((a, p, i) => (p.z < spots[a].z ? i : a), 0); let k = 0; this.parts = spots.map((p, i) => { const thing = i === far ? socket : rest[k++], mesh = thing.build(), y = ground(p.x, p.z); mesh.scale.setScalar(thing.grow); mesh.position.set(p.x, y + 0.002, p.z); mesh.rotation.y = i * 2.4; const glint = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); glint.position.set(p.x, y + 0.06, p.z); this.root.add(mesh, glint); return { thing, at: p, y, mesh, glint, phase: i * 1.7, taken: false }; });
  }
  private get sprayed() { return this.bed.weeds.reduce((n, w) => n + (w.done ? 1 : 0), 0); }
  private counts() { this.pad.count(`${this.found.length}/${this.parts.length}`, `${this.sprayed}/${this.bed.weeds.length}`); }

  frame(dt: number, ms: number) {
    if (!this.active) return; this.time += dt; for (const f of this.each) f(dt); const { scene } = this.host, cam = scene.camera, p = this.pad.read(), tall = innerWidth < innerHeight, near = this.room?.watching ? ease(this.sat) : 0, fov = tall ? 80 - 18 * near : 58 - 14 * near, k = (r: number) => 1 - Math.exp(-dt * r);
    // Looking: a drag turns the head as far as the picture moves under the finger.
    const per = fov * Math.PI / 180 / innerHeight * 1.25; this.yaw += p.dx * per; this.pitch = clamp(this.pitch + p.dy * per, -1.35, 0.9); if (p.dx || p.dy) this.since = 0; else this.since += dt; const manual = Math.hypot(p.x, p.y) > 0.05; if (manual || p.dx * p.dx + p.dy * p.dy > 30) { if (manual) this.goal = null; this.toward = null; }
    const room = this.room; if (room?.seat && Math.hypot(p.x, p.y) > 0.4) room.stand(); if (p.dx || p.dy || manual || this.goal) this.turnTo = null; if (this.turnTo) { this.yaw = wrap(this.yaw + wrap(this.turnTo.yaw - this.yaw) * k(3)); this.pitch += (this.turnTo.pitch - this.pitch) * k(3); }
    if (this.sitting) this.sit(dt, k); else if (this.slide) this.along(dt, k); else {
      let go = p.y * PACE * (room ? room.pace : 1 + 0.65 * p.run), side = p.x * Math.abs(p.x) * 0.9, turn = -p.x * (0.35 + 0.65 * Math.abs(p.x)) * (tall ? 1.7 : 1.9);
      if (go < 0) go *= 0.6; /* Nobody hurries past a weed they are spraying. */ if (p.spray && this.holding && !room && this.aimed && this.tank > 0.02) go *= 0.42; if (this.goal) { const g = this.goal, n = g.way[0], last = g.way.length < 2; if (!last && Math.hypot(n.x - this.at.x, n.z - this.at.z) < 0.35) { g.way.shift(); g.best = Infinity; } const a = g.way.length > 1 ? g.way[0] : g.at, dx = a.x - this.at.x, dz = a.z - this.at.z, d = Math.hypot(dx, dz), off = wrap(Math.atan2(-dz, dx) - this.yaw); turn = clamp(off * 3.2, -2.4, 2.4); go = Math.abs(off) > 1 ? 0.3 : Math.min(PACE * (d > 14 ? 1.65 : 1), 0.7 + (d - (last ? g.reach : 0)) * 1.8); side = 0; if (d < g.best - 0.12) { g.best = d; g.stuck = 0; } else g.stuck += dt; if (Math.hypot(g.at.x - this.at.x, g.at.z - this.at.z) <= g.reach) { this.goal = null; go = 0; g.then?.(); } else if (g.stuck > 1.6) { this.goal = null; go = 0; } }
      if (this.toward) { const w = this.toward; w.t += dt; turn = clamp(wrap(Math.atan2(-(w.weed.z - this.at.z), w.weed.x - this.at.x) - this.yaw) * 3, -2, 2); if (w.weed.done && w.t > 0.4) { const n = this.nearestWeed(w.weed, 3.6, w.weed.run); this.toward = n ? { weed: n, t: 0 } : null; if (n && Math.hypot(n.x - this.at.x, n.z - this.at.z) > 2.3) go = 1.3; } else if (Math.hypot(w.weed.x - this.at.x, w.weed.z - this.at.z) > 2.3) go = 1.2; if (w.t > 6) this.toward = null; }
      if (this.take && this.take.t < 0.75) { go *= 0.15; side *= 0.15; } if (room) { go = Math.min(go, PACE * room.pace); if (room.seat) { go = side = 0; if (!this.goal) turn = 0; } }
      this.turn += (turn - this.turn) * k(10); this.yaw = wrap(this.yaw + this.turn * dt); const f = heading(this.yaw), want = { x: f.x * go - f.z * side, z: f.z * go + f.x * side }; this.v.x += (want.x - this.v.x) * k(7); this.v.z += (want.z - this.v.z) * k(7);
      const before = { ...this.at }, to = { x: this.at.x + this.v.x * dt, z: this.at.z + this.v.z * dt }, q = room ? room.settle(to) : stride(before, to, this.blocks); this.at.x = q.x; this.at.z = q.z; const real = Math.hypot(q.x - before.x, q.z - before.z), speed = dt ? real / dt : 0, was = Math.floor(this.stride / 0.78); this.stride += real * Math.min(1, 3.8 / Math.max(speed, 1)); if (speed > 0.3 && Math.floor(this.stride / 0.78) !== was) this.noise.step(room ? room.indoors(this.at) : this.soft() ? 'soft' : 'hard', speed / PACE);
      // The eyes settle a little down on the walk, where the parts are, unless a finger says otherwise.
      if (this.since > 1.2 && !p.looking && speed > 0.8 && !this.take && !this.turnTo) this.pitch += ((room ? -0.07 : -0.24) - this.pitch) * k(0.8); const m = this.calm ? 0 : Math.min(1, speed / 2), ph = this.stride / 0.78 * Math.PI; this.bob.y += (Math.abs(Math.sin(ph)) * 0.034 * m - this.bob.y) * k(16); this.bob.x += (Math.sin(ph) * 0.017 * m - this.bob.x) * k(16); this.eyeY += ((this.take && this.take.t < 0.7 ? 1.42 : EYE) - this.eyeY) * k(this.eyeY > EYE + 0.02 ? 3 : 6);
    }
    const f = heading(this.yaw), y = room ? room.floor(this.at) : footing(this.at.x, this.at.z), o = this.root.position; /* Off the end of the walk, or up onto it: the eyes follow the feet, they don't jump with them. */ if (!room && Math.abs(y - this.stood.y) > 0.15 && Math.hypot(this.at.x - this.stood.x, this.at.z - this.stood.z) < 0.5) this.eyeY += this.stood.y - y; Object.assign(this.stood, { x: this.at.x, y, z: this.at.z }); const eye = V(this.at.x + o.x - f.z * this.bob.x, y + o.y + this.eyeY + this.bob.y, this.at.z + o.z + f.x * this.bob.x); if (this.seat > 0) { const e = ease(this.seat); eye.lerp(V(SEAT.x + o.x, ground(SEAT.x, SEAT.z) + o.y + 1.36, SEAT.z - 0.45 + o.z), e); }
    if (room) { const s = room.seat; if (s) this.seatAt.set(s.x, s.y, s.z); this.sat = clamp(this.sat + (s ? dt : -dt) / 0.9, 0, 1); if (this.sat > 0) eye.lerp(V(this.seatAt.x, this.seatAt.y, this.seatAt.z).add(o), ease(this.sat)); room.frame(dt, eye.clone().sub(o)); }
    scene.walkView(eye, this.yaw, this.pitch, 0, fov, ms / 1000); cam.updateMatrixWorld(); const half = Math.tan(fov * Math.PI / 360) * cam.aspect;
    if (room) { this.tools.world.visible = this.tools.hand.visible = false; this.noise.muffled = true; this.noise.air = room.air ?? 0; /* Outside, things go on. */ if (room.watching && !this.life.departure.flying) { this.watched += dt; if (this.watched > 5) { this.watched = -20; this.life.departure.go(true); } } this.noise.dusk = this.dusk; this.noise.engine(this.life.update(dt, this.at, this.blocks, false) * (0.35 + 0.65 * (room.air ?? 0))); this.noise.update(dt, 0); this.pad.act(this.busy ? null : room.prompt(this.at, this.yaw)); this.pad.way(null); this.pad.tick(); return; } this.tools.world.visible = this.tools.hand.visible = true; this.noise.muffled = false;
    const force = this.water(dt, p.spray || !!this.toward && this.near(this.toward.weed) < 2.5, k), aim = this.aim ? V(this.aim.x + o.x, ground(this.aim.x, this.aim.z) + o.y, this.aim.z + o.z) : null; this.tools.update(dt, aim && force > 0 ? cam.worldToLocal(aim.clone()) : null, half, this.bob, this.turn, this.seat > 0 || !!this.take || !this.holding); this.tools.hand.updateMatrixWorld(true); this.tools.spray(dt, force > 0 ? aim : null, force);
    this.bed.update(dt); this.host.scene.smallGate(this.life.gate); this.noise.dusk = this.dusk; this.noise.engine(this.life.update(dt, this.at, this.blocks, this.sitting)); this.noise.update(dt, force); this.pick(dt, cam); this.glints(cam); this.prompt(); this.pad.tick();
  }
  /** The sprayer stands behind the line crew's room until somebody fetches it, and then wherever they left it. */
  private stand(at: P, yaw: number) { this.canAt = at; this.can.root.position.set(at.x, ground(at.x, at.z), at.z); this.can.root.rotation.y = yaw; this.can.root.visible = true; }
  private get byCan() { const c = this.canAt, d = this.near(c), f = heading(this.yaw); return !this.holding && d < 1.9 && (d < 0.7 || ((c.x - this.at.x) * f.x + (c.z - this.at.z) * f.z) / d > 0.35); }
  private fetch() { if (this.holding || this.take) return; this.holding = true; this.can.root.visible = false; this.goal = null; this.pad.hold(true); this.pad.act(null); this.counts(); this.noise.grab(); this.pad.say('Weed killer. Hold Spray and follow the cracks.', 4); }
  private putDown() { if (!this.holding || this.sitting || this.room || this.cutting) return; const f = heading(this.yaw), to = { x: this.at.x + f.x * 0.75, z: this.at.z + f.z * 0.75 }; this.holding = false; this.toward = null; this.stand(settle(to, this.blocks, 0.16), this.yaw - Math.PI / 2); this.pad.hold(false); this.noise.drop('tap'); }
  /** Grass and gravel underfoot, by the fence and beyond it. */ private soft() { return this.at.z < -156; }
  private near(w: P) { return Math.hypot(w.x - this.at.x, w.z - this.at.z); }
  private nearestWeed(p: P, r: number, run?: number) { let b: Weed | null = null, d = r; for (const w of this.bed.weeds) { if (w.done || run !== undefined && w.run !== run) continue; const q = Math.hypot(w.x - p.x, w.z - p.z); if (q < d) { d = q; b = w; } } return b; }
  /** The sprayer: where it points, what it wets, and the pressure. Let go and the free hand pumps it up again. */
  private water(dt: number, on: boolean, k: (r: number) => number) {
    if (this.seat > 0 || this.take || !this.holding) on = false; const f = heading(this.yaw), d = clamp(EYE / Math.tan(Math.max(0.35, -this.pitch + 0.17)), 1.2, 2.9), mid = { x: this.at.x + f.x * d, z: this.at.z + f.z * d }; let to: P = mid;
    // The hand leans to the nearest live weed in front, so a thumb need not be exact.
    const w = this.toward?.weed && !this.toward.weed.done ? this.toward.weed : this.nearestWeed(mid, 1.15); this.aimed = w; if (w && this.near(w) < 3.5) to = w; if (!this.aim) this.aim = { ...to }; this.aim.x += (to.x - this.aim.x) * k(on ? 11 : 30); this.aim.z += (to.z - this.aim.z) * k(on ? 11 : 30);
    if (!on || this.tank <= 0.02) { if (!on) { this.pumpAt -= dt; if (this.tank < 0.985 && this.pumpAt <= 0) { this.pumpAt = 0.36; this.tank = Math.min(1, this.tank + 0.2); this.tools.pump = 1; this.noise.pump(); } } else if (this.hinted < 9 && this.tank <= 0.02) { this.hinted = 9; this.pad.say('Out of pressure. Let go and it gets pumped up again.', 4); } if (this.tank <= 0.02) this.pumpAt = Math.max(this.pumpAt, 0.2); this.pad.pressure(this.tank); return 0; }
    this.pumpAt = 0.35; this.tank = Math.max(0, this.tank - dt / 14); this.pad.pressure(this.tank); const force = this.tank > 0.25 ? 1 : 0.35 + this.tank * 2.6, a = this.aim; for (const q of this.bed.weeds) { if (q.done) continue; const l = Math.hypot(q.x - a.x, q.z - a.z); if (l > 0.48) continue; q.got += dt * force * (l < 0.25 ? 1 : 0.55); if (q.got >= q.need) { q.done = true; const n = this.sprayed; this.noise.done(n); this.counts(); this.rowDone(q.run); } }
    this.dye -= dt; if (this.dye <= 0) { this.dye = 0.09; const r = Math.random() * 6.3, l = Math.random() * 0.12; this.bed.stain(a.x + Math.cos(r) * l, ground(a.x, a.z), a.z + Math.sin(r) * l, 0.4 + Math.random() * 0.25); } return force;
  }
  private rowDone(run: number) { if (this.rows.has(run) || this.bed.weeds.some(w => w.run === run && !w.done)) return; this.rows.add(run); this.noise.row(); const n = this.bed.weeds.length - this.sprayed; if (!this.take) this.pad.say(n ? ['That crack is done.', 'Clean. Brown by Thursday.', 'Nothing left alive in this one.'][this.rows.size % 3] : 'Every last weed. Nobody will ever notice, and that is the job.', n ? 3 : 6); }

  /** Things catch the low sun: from afar a part is a wink of light, more so looking towards the sun. */
  private glints(cam: THREE.Camera) { const h = this.dusk ? 0.35 : 0.8; for (const p of this.parts) { const g = p.glint; if (p.taken) { g.visible = false; continue; } const dx = p.at.x - this.at.x, dz = p.at.z - this.at.z, d = Math.hypot(dx, dz), sun = 0.55 + 0.45 * Math.max(0, dx / (d || 1)), w = Math.sin(this.time * 1.5 + p.phase) * Math.sin(this.time * 0.73 + p.phase * 2.1), tw = Math.max(0, w) ** 2.2; g.visible = d < 48; g.material.opacity = h * sun * (0.12 + tw) * clamp(d / 3, 0.25, 1) * clamp((48 - d) / 14, 0, 1); g.scale.setScalar((0.11 + 0.022 * d) * (0.55 + 0.6 * tw)); } void cam; }
  private prompt() {
    let best: Part | null = null, bd = REACH; const f = heading(this.yaw); if (!this.take && this.seat === 0) for (const p of this.parts) { if (p.taken) continue; const dx = p.at.x - this.at.x, dz = p.at.z - this.at.z, d = Math.hypot(dx, dz); if (d < bd && (d < 0.7 || (dx * f.x + dz * f.z) / d > 0.35)) { bd = d; best = p; } } this.target = best;
    const rock = Math.hypot(SEAT.x - this.at.x, SEAT.z - this.at.z), door = this.doors.map(d => ({ d, t: d.near(this.at) })).find(d => d.t); this.pad.act(this.seat > 0 || this.take || this.busy ? null : best ? 'Pick up' : this.byCan ? 'Take the sprayer' : door ? door.t : rock < 3.2 ? 'Sit down' : this.byTug ? 'Get on the tug' : null);
    // Once a good part of the work is done, point the way to the view.
    const parts = this.found.length / this.parts.length, done = Math.max(parts, (parts + this.sprayed / this.bed.weeds.length) / 2), on = !this.sitting && !this.room && done > 0.4; if (on && this.hinted === 0 && !this.take) { this.hinted = 1; this.pad.say('Time for a break. The rocks across the street have the best seat in Billings.', 7); } this.pad.way(on && rock > 8 ? `The Rims ${Math.round(rock)} m` : null, -wrap(Math.atan2(-(SEAT.z - this.at.z), SEAT.x - this.at.x) - this.yaw));
  }
  private act() { if (this.busy) return; if (this.room) { this.room.act(this.at, this.yaw); return; } const door = this.doors.find(d => d.near(this.at)); if (this.target) this.pickUp(this.target); else if (this.byCan && !this.sitting) this.fetch(); else if (door) door.enter(); else if (Math.hypot(SEAT.x - this.at.x, SEAT.z - this.at.z) < 3.2) this.sitDown(); else if (this.byTug) this.leave(); }
  private get byTug() { return Math.hypot(this.tug.x - this.at.x, this.tug.z - this.at.z) < this.mount; }
  private pickUp(p: Part) { if (this.take || p.taken) return; this.goal = this.toward = null; this.take = { p, t: 0, from: p.mesh.position.clone() }; this.pad.act(null); }
  /** The grabber goes out, shuts, and brings the part up to be looked at, then into the bucket. */
  private pick(dt: number, cam: THREE.PerspectiveCamera) {
    const k = this.take; if (!k) { this.tools.grabber(null, 0, 0); return; } const was = k.t; k.t += dt; const o = this.root.position, there = cam.worldToLocal(V(k.from.x + o.x, k.from.y + o.y + 0.03, k.from.z + o.z)), m = k.p.mesh, crossed = (t: number) => was < t && k.t >= t, half = Math.tan(cam.fov * Math.PI / 360);
    if (k.t < 0.45) { const a = -Math.atan2(k.from.y + 0.03 - (cam.position.y - o.y), Math.hypot(k.from.x - this.at.x, k.from.z - this.at.z)); this.pitch += (-Math.min(1.1, a * 0.86) - this.pitch) * (1 - Math.exp(-dt * 7)); this.yaw = wrap(this.yaw + clamp(wrap(Math.atan2(-(k.from.z - this.at.z), k.from.x - this.at.x) - this.yaw), -1, 1) * (1 - Math.exp(-dt * 7))); }
    if (crossed(0.42)) { this.noise.grab(); } if (crossed(0.5)) { k.p.taken = true; cam.add(m); m.position.copy(there); this.found.push(k.p.thing); const mem = memory(), first = !mem.found[k.p.thing.id]; mem.found[k.p.thing.id] = (mem.found[k.p.thing.id] ?? 0) + 1; this.save(mem); this.pad.say(k.p.thing.line, 2.7, k.p.thing.name); void first; if (k.p.thing.id === 'socket') this.noise.row(); }
    if (k.t < 0.5) { this.tools.grabber(there, k.t / 0.38, clamp((k.t - 0.36) / 0.08, 0, 1)); return; }
    // Held up to the light, as big as a thing you turn over in your fingers.
    const size = new THREE.Box3().setFromObject(m.children[0] ?? m), show = V(0, 0.03, -0.42), bucket = V(-half * cam.aspect * 0.5, -0.52, -0.34), u = ease(clamp((k.t - 0.5) / 0.5, 0, 1)), v = ease(clamp((k.t - 2.7) / 0.35, 0, 1)); void size; if (was < 0.5) { const b = new THREE.Box3(); m.updateMatrixWorld(true); b.setFromObject(m); m.userData.fit = 0.42 * 2 * half * Math.min(0.62 * cam.aspect, 0.36) / Math.max(0.004, b.getSize(V()).length()) * m.scale.x; m.userData.from = m.position.clone(); m.userData.s = m.scale.x; }
    const a = (m.userData.from as THREE.Vector3).clone().lerp(show, u).lerp(bucket, v); m.position.copy(a); m.scale.setScalar(THREE.MathUtils.lerp(m.userData.s, m.userData.fit, u) * (1 - 0.5 * v)); m.rotation.set(0.6 * u, Math.sin((k.t - 1) * 1.7) * 0.75, 0.12); this.tools.grabber(a.clone().add(V(0, -0.02 - 0.1 * u, 0.02)), 1 - ease(clamp((k.t - 0.62) / 0.4, 0, 1)), k.t < 0.8 ? 1 : 0.2);
    if (crossed(2.98)) { this.noise.drop(k.p.thing.ring); this.counts(); if (this.found.length === this.parts.length) this.pad.say('That is the last one. The ramp is clean.', 5); } if (k.t > 3.05) { cam.remove(m); this.take = null; }
  }
  /** A tap goes where it points: to a part, a weed, the rock, the tug, or just over there. */
  private tap(x: number, y: number) {
    if (this.sitting || this.busy) { return; } if (this.take) { if (this.take.t > 1) { this.take.t = Math.max(this.take.t, 2.7); this.pad.hush(); } return; } const cam = this.host.scene.camera, o = this.root.position, ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam);
    if (this.room) { const room = this.room, hit = ray.intersectObjects(this.root.children, true).find(h => h.object.name !== 'glass'); if (!hit) return; const at = hit.point.sub(o), t = room.target(at); if (room.seat) { /* From a chair only a screen can be reached. */ t?.then(); return; } if (t) { if (Math.hypot(t.at.x - this.at.x, t.at.z - this.at.z) < t.reach) t.then(); else this.walkTo(t.at, t.reach, t.then); } else this.walkTo({ x: at.x, z: at.z }, 0.35); return; }
    const on = (p: P, up: number) => { const v = V(p.x + o.x, ground(p.x, p.z) + o.y + up, p.z + o.z), d = v.distanceTo(cam.position); v.project(cam); return v.z > 1 || d > 60 ? Infinity : Math.hypot((v.x + 1) / 2 * innerWidth - x, (1 - v.y) / 2 * innerHeight - y); };
    let part: Part | null = null, best = 46; for (const p of this.parts) { const d = p.taken ? Infinity : on(p.at, 0.04); if (d < best && sees(this.at, p.at, this.blocks)) { best = d; part = p; } } if (part) { const p = part; this.walkTo(p.at, REACH - 0.5, () => this.pickUp(p)); return; }
    if (on(this.tug, 0.7) < 70) { this.walkTo(this.tug, this.mount - 0.15, () => this.leave()); return; }
    if (on(SEAT, 0.5) < 60) { this.walkTo(SEAT, 1.7, () => this.sitDown()); return; } if (!this.holding && on(this.canAt, 0.3) < 50 && sees(this.at, this.canAt, this.blocks)) { this.walkTo(this.canAt, 1.4, () => this.fetch()); return; }
    let weed: Weed | null = null; best = 38; if (this.holding) for (const w of this.bed.weeds) { const d = w.done ? Infinity : on(w, 0.1); if (d < best) { best = d; weed = w; } } if (weed) { const w = weed; this.walkTo(w, 1.9, () => { this.toward = { weed: w, t: 0 }; }); return; }
    const p = ray.ray.origin.clone(), d = ray.ray.direction; if (d.y > -0.012) return; let l = 0; for (let i = 0; i < 40; i++) { const h = p.y + d.y * l - o.y - ground(p.x + d.x * l - o.x, p.z + d.z * l - o.z); if (h < 0.02) break; l += h / -d.y * 0.7; } if (l < 60) this.walkTo({ x: p.x + d.x * l - o.x, z: p.z + d.z * l - o.z }, 0.35);
  }
  /** Walk to a place by itself. The thumb takes over at any time. */
  walkTo(at: P, reach: number, then?: () => void) { this.toward = null; if (this.room) { this.goal = { at: { ...at }, reach, then, best: Infinity, stuck: 0, way: [at] }; return; } this.goal = { at: { ...at }, reach, then, best: Infinity, stuck: 0, way: clear(this.at, at, this.blocks) ? [at] : path(this.at, at, reach, this.blocks) ?? [at] }; }

  private sitDown() { if (this.sitting) return; this.goal = this.toward = null; this.sitting = true; this.since = 0; this.time = Math.max(this.time, 1); this.seatTime = 0; this.v = { x: 0, z: 0 }; this.turn = 0; this.pad.sit(true); this.pad.act(null); this.pad.way(null); this.pad.hush(); if (!this.dusk) this.noise.meadowlark(0.06); }
  private seatTime = 0;
  /** On the rock: the head comes round to the view, and the world goes by. */
  private sit(dt: number, k: (r: number) => number) {
    this.seat = Math.min(1, this.seat + dt / 1.5); const was = this.seatTime; this.seatTime += dt; const t = this.seatTime, crossed = (a: number) => was < a && t >= a, tall = innerWidth < innerHeight; if (t < 4.5 || this.since > 9) { const breathe = Math.sin(t * 0.13) * 0.1; this.yaw = wrap(this.yaw + wrap((tall ? 0.6 : 0.78) + (t > 4.5 ? breathe : 0) - this.yaw) * k(t < 4.5 ? 1.7 : 0.35)); this.pitch += (-0.015 - this.pitch) * k(t < 4.5 ? 1.7 : 0.35); } this.bob.x = this.bob.y = 0; this.eyeY += (EYE - this.eyeY) * k(5); if (crossed(11)) this.life.departure.go();
    if (!this.tally && t > 13) { this.tally = true; const n = this.found.length, w = this.sprayed, all = n === this.parts.length && w === this.bed.weeds.length; this.pad.end({ big: all ? 'A clean ramp. Good shift.' : 'Good shift.', found: !n && !w ? 'Nothing picked up. That is fine too.' : `${n} ${n === 1 ? 'part' : 'parts'} in the bucket${w ? `, ${w} ${w === 1 ? 'weed' : 'weeds'} sprayed` : ''}.${this.found.some(q => q.id === 'socket') ? ' And you found the 10 mm socket.' : ''}` }); }
  }
  private rise() { if (!this.sitting) return; this.sitting = false; this.tally = false; this.seat = 0; Object.assign(this.at, { x: SEAT.x + 0.3, z: SEAT.z + 0.8 }); this.eyeY = 1.25; this.pad.sit(false); }
  leave() {
    if (this.leaving) return; const to = this.aboard && this.step(), { scene } = this.host;
    if (to && !this.room && !this.sitting && !this.take && this.byTug) {
      // Round the tug to its open side, and up. The way there is short, so the stick waits.
      const way = this.near(to) < 0.5 || clear(this.at, to, this.blocks) ? [to] : path(this.at, to, 0.6, this.blocks);
      if (way) { this.leaving = true; this.goal = this.toward = null; this.pad.act(null); if (this.holding) { this.leaving = false; this.putDown(); this.leaving = true; } this.glide([...way.slice(0, -1), { ...to, then: () => { const c = scene.camera, from = { eye: c.position.clone(), yaw: this.yaw, pitch: this.pitch, fov: c.fov }; this.stop(); this.aboard!(from); } }], this.host.world.tug.body.yaw); return; }
    }
    this.leaving = true; const c = document.createElement('div'); c.id = 'walkfade'; c.style.background = '#14161a'; document.body.append(c); c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, fill: 'forwards' }).onfinish = () => { this.stop(); if (to) this.aboard!(null); c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, delay: 120, fill: 'forwards' }).onfinish = () => c.remove(); };
  }
  /** Back on the tug, with everything as it was. */
  stop() {
    if (!this.active) return; const { scene } = this.host; this.active = this.away = this.cutting = false; this.slide = null; this.run++; this.sheet?.remove(); this.sheet = null; document.body.classList.remove('walking'); this.noise.stop(); this.pad.dispose(); this.visited?.dispose(); this.visited = this.room = null; if (this.take) scene.camera.remove(this.take.p.mesh); this.take = null; scene.camera.remove(this.tools.hand); scene.scene.remove(this.root, this.tools.world, scene.camera); this.tools.dispose(); this.bed.dispose(); this.can.dispose(); this.life.dispose(); for (const p of this.parts) { p.mesh.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); p.glint.material.map?.dispose(); p.glint.material.dispose(); } scene.setWalk(false); scene.endWalk(); this.host.hold(false);
  }
}
