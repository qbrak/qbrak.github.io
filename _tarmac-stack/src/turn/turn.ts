import * as THREE from 'three';
import { CART, SURFACES, TUGS, clamp, overhang, styledTug, type Aircraft, type TowWorld, type Tug, type TugSpec, type WorldEvent, type Zone, type Pose } from '../engine/index.ts';
import type { Weather, Kept } from '../render/weather.ts';
import type { TowScene } from '../render/scene.ts';
import { TugMesh } from '../render/tug-mesh.ts';
import { DriverMesh } from '../render/driver.ts';
import { FuelPart, machine as FUEL } from '../fuel/part.ts';
import { LavPart, machine as LAV } from '../lav/part.ts';
import { LavSound } from '../lav/sound.ts';
import { CART as TANK } from '../lav/trailer.ts';
import { Arrival } from '../marshal/arrival.ts';
import { ArrivalLook, MarshalPart } from '../marshal/part.ts';
import { PILOTS } from '../marshal/pilot.ts';
import { ChocksPart, PowerPart } from '../power/part.ts';
import type { Signs } from '../game/signs.ts';
import type { Sound } from '../game/sound.ts';
import { BagsPart, CateringPart, PART_CSS, bagtug, catering, loader } from '../load/part.ts';
import type { Bag } from '../load/jobs.ts';
import type { CrewPerson } from '../load/person.ts';
import type { Host, Input, Look, Machine, Part } from '../shift/part.ts';
import { Roll, inTheWay } from '../shift/taxi.ts';
import { PACE, RULES, TIMES, Turn, hhmm, type Facts, type Item, type Job, type Service } from './clock.ts';
import { Cabin } from './cabin.ts';
import { BERTH, BOX, PLACES } from './level.ts';
import { closePage, openPage } from './page.ts';
import { RampCrew, type Hand } from './crew.ts';
import { Wings } from './wings.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** What the turnaround needs from the game around it. */
export interface Game { world: TowWorld; readonly scene: TowScene; readonly weather: Weather; readonly sound: Sound; readonly signs: Signs; paused: boolean; toast(t: string, s?: number, bad?: boolean): void; readonly stats: { touches: number; bill: number }; ended(verdict: string, rows: [string, string, boolean?][]): void }
/** Where the player is. In `push` the game's own towing controls are on; everywhere else a part has them. */
type Seat = 'wands' | 'chocks' | 'power' | 'bags' | 'cater' | 'fuel' | 'lav' | 'push';
const SEAT: Record<Job, Seat> = { marshal: 'wands', chocks: 'chocks', power: 'power', bags: 'bags', cater: 'cater', fuel: 'fuel', lav: 'lav', unplug: 'power', pull: 'chocks', push: 'push' };
const TO: Record<Seat, string> = { wands: 'the stand', chocks: 'the nose wheel', power: 'the ground power cart', bags: 'the belt loader', cater: 'the catering truck', fuel: 'the fuel truck', lav: 'the lav cart', push: 'the pushback tug' };
const GO: Record<Job, string> = { marshal: 'Take the wands', chocks: 'To the nose wheel', power: 'To the power cart', bags: 'To the bags', cater: 'To the catering truck', fuel: 'To the fuel truck', lav: 'To the lav cart', unplug: 'To the power cart', pull: 'Pull the chocks', push: 'To the pushback tug' };
/** The machine each seat drives. On foot the last one stays boarded and stands still. */ const DRIVES: Partial<Record<Seat, string>> = { power: 'tug', bags: 'loader', cater: 'catering', fuel: 'fuel', lav: 'lav', push: 'pusher' };
const NAMES: Record<string, string> = { tug: 'the power cart\'s tug', cart: 'the power cart', loader: 'the belt loader', bagtug: 'the bag tug', catering: 'the catering truck', fuel: 'the fuel truck', lav: 'the lav cart', tank: 'the lav cart', carts: 'the train of bag carts', pusher: 'the pushback tug', stairs: 'the airstair' };
/** Who gets sent to move a machine that is in the way. */ const MOVES: Record<string, Job> = { tug: 'power', cart: 'power', loader: 'bags', bagtug: 'bags', catering: 'cater', fuel: 'fuel', lav: 'lav', tank: 'lav', carts: 'bags' };
/** The side the departure is watched from. */ const WATCH = -2.3;
/** Walking pace on the clock, metres a minute. */ const WALK = 85;

const bag = (to: string, name: string, lb: number, kind: Bag['kind'] = 'case'): Bag => ({ to, name, lb, kind });
/** The aft hold; the rest of the crew has the other one. */ const BAGS = {
  off: [bag('BIL', 'Lindqvist', 44), bag('GATE', 'Stroller, row 12', 21, 'duffel'), bag('BIL', 'Whitehorse', 61), bag('BIL', 'Marsh, fly rods', 28, 'skis'), bag('GATE', 'Wheelchair, row 4', 38, 'box'), bag('BIL', 'Osei', 47)],
  on: [bag('DEN', 'Halvorsen', 49), bag('DEN', 'Reyes', 33, 'duffel'), bag('SLC', 'Tran', 45), bag('DEN', 'Kowalczyk', 58), bag('DEN', 'Bighorn Brewing', 40, 'box'), bag('DEN', 'Ellison', 36), bag('MSP', 'Duarte', 29, 'duffel'), bag('DEN', 'Novak', 52)],
};
const tractor = (name: string, spec: TugSpec): Machine => ({ name, spec, look(tug: Tug) { const m = new TugMesh(tug); return { root: m.root, update: (dt, time) => m.update(dt, time) }; } });

/** Further out than they came from: the loader would stand on the way to the rear galley, the catering truck behind the fuel truck. */ const PARKED: Record<string, Pose> = { loader: { x: 45, z: 3, yaw: Math.PI }, catering: { x: 47, z: -12, yaw: Math.PI } };
/** A good place for the fuel truck: the hose reaches, and nothing is within 3 m. */ const SPOT = { x: 16.3, z: -12.8 };
/** How it stands in the box after a tidy push. */ const OUT: Pose = { x: -13, z: 28, yaw: 0 };
/** Runs one turnaround: the clock and the news, who sits in what, the arrival and the push. The stations do their own work. */
export class Turnaround {
  /** It was snowing when the player came: then it is a winter's day here too. */ readonly winter: boolean; readonly day: Turn; seat: Seat = 'wands'; part: Part | null = null; readonly facts: Facts; readonly ship: Aircraft; readonly plane: Arrival; private wands: MarshalPart; private signs: ArrivalLook | null = null; private cabin: Cabin; private wings: Wings; private crew = new RampCrew();
  private looks = new Map<string, Look>(); private machines: Machine[]; /** Sits on whatever of the loading machines is driven. */ private man = new DriverMesh(); private parts: Record<Exclude<Seat, 'wands' | 'push'>, Part>; private kept: Kept; private ui: HTMLElement; private open = false; private busy = false; private slow = 0; private radioAt = 0; private queue: { who: string; text: string; bad?: boolean; order?: string }[] = []; private roll: Roll | null = null; private clouds = false; private get chocked() { return this.chocks.chocked; } private told = 0; private began = false;
  private chocks: ChocksPart; private power: PowerPart; private tank: LavPart; private bags = new BagsPart({ door: 27.97, to: 'DEN', carts: 3, ...BAGS }); private meals = new CateringPart({ doors: [5, 31.9] });
  private fuel = new FuelPart({ want: { P: RULES.gallons - RULES.has }, has: { P: RULES.has }, seconds: 50, helper: true, where: 'Drive to the blue ring beside the right wing.' });
  constructor(private g: Game, tug: TugSpec) {
    const w = g.world; this.winter = g.weather.air.snow > 0.05 || g.weather.air.snowRamp > 0.2; this.day = new Turn(this.winter); this.kept = g.weather.save(); this.sky(); this.ship = w.aircraft[0]; this.ship.served = true; w.addAircraft('cart', CART, PLACES.cart);
    this.machines = [tractor('tug', styledTug(TUGS.open5, 'white')), loader, bagtug, catering, FUEL, LAV];
    w.park('pusher', tug, PLACES.pusher, true); for (const m of this.machines) w.park(m.name, m.spec, PLACES[m.name as 'tug' | 'loader' | 'bagtug' | 'catering' | 'fuel' | 'lav'], m.name === 'tug');
    w.board('tug'); w.bars.get('ship')!.stowed = true; w.board('pusher'); w.bars.get('cart')!.stowed = true; w.tug.gear = 1; /* A gear stays as it was left, on each machine. Across the open ramp third is right. */ for (const m of this.machines) w.machine(m.name)!.gear = 3; w.surface = SURFACES.dry;
    this.plane = new Arrival(w, this.ship, { start: PLACES.start, edge: PLACES.edge, stand: PLACES.stand, /* No faster than the wing walkers walk. */ pilot: { ...PILOTS.june, taxi: 1.9 } }); this.wands = new MarshalPart(this.plane);
    this.facts = { parked: false, chocked: false, powered: false, plugged: false, off: 0, on: 0, meals: 0, gallons: RULES.has, pumping: false, lav: false, tied: {}, blocked: '', hooked: false, rolling: false, out: false, minded: false };
    const sound = g.sound; this.chocks = new ChocksPart({ sound, ready: way => way === 'on' ? this.plane.parked : this.facts.hooked && !this.power.plugged });
    this.power = new PowerPart({ sound, cart: 'cart', chocked: () => this.chocked, ready: () => this.leaving });
    this.tank = new LavPart(undefined, { sound: new LavSound(sound) }); this.tank.stand(w, w.machine('lav')!);
    this.parts = { chocks: this.chocks, power: this.power,
      bags: this.bags, cater: this.meals, fuel: this.fuel,
      lav: this.tank,
    };
    this.cabin = new Cabin(w, this.ship, o => g.scene.ready(o)); openPage(); this.ui = document.createElement('div'); this.ui.id = 'work'; $('shiftbar').before(this.ui); this.wings = new Wings(w, this.plane, g.scene, sound, this.ui, this.crew, g.signs); document.body.classList.add('ramp-job', 'turn'); if (!document.getElementById('loadcss')) { const c = document.createElement('style'); c.id = 'loadcss'; c.textContent = PART_CSS; document.head.append(c); } $('shiftbar').onclick = () => this.sheet(!this.open); $('shiftclose').onclick = () => this.sheet(false); $('shiftradio').onclick = () => { this.radioAt = 0; };
  }
  /** Things are on their way out again: power off, chocks out, push. */ private get leaving() { return this.day.ready(this.facts); }
  /** A hot afternoon in July, or a white one in January, with something building in the west. */
  private sky() { const w = this.g.weather, a = w.air; a.day = this.winter ? 20 : 200; a.hour = TIMES.start / 60; w.auto = false; w.rate = 0; w.jump(this.winter ? 'snow' : 'fair'); a.wet = a.ice = 0; if (!this.winter) a.snowLand = a.snowRamp = 0; }
  /** After the scene has loaded the ramp. */
  show() {
    /* Behind the start card it is coming in. */ this.g.scene.stand = { x: PLACES.start.x, z: PLACES.start.z - 6, az: -2.6, dist: 50 };
    const s = this.g.scene, w = this.g.world; for (const m of this.machines) { const l = m.look(w.machine(m.name)!); l.update(0, 0); this.looks.set(m.name, l); s.prop(l.root); } s.prop(this.cabin.root); this.bags.show({ world: w, scene: s }); this.solid(true); this.signs = new ArrivalLook({ scene: s }, this.plane); s.moveZone(BOX, BOX); this.zone(false); s.rider(true); document.body.dataset.seat = 'wands'; this.wings.show(); void this.crew.ready.then(o => o && s.ready(o).then(() => s.prop(o))); this.bar();
  }
  /** The box on the lane is only shown for the push. */ private zone(on: boolean) { this.g.scene.moveZone(BOX, on ? BOX : { ...BOX, x: 5000 }); }

  /** The part of the screen that no control covers, for the camera. Null on a computer and on foot. */
  free() {
    const R = (id: string) => $(id).getBoundingClientRect(), steer = R('steer'); if (!steer.width) return null; const W = innerWidth, H = innerHeight, bar = R('shiftbar').bottom, tall = W < H, y = tall ? bar + (this.away ? 56 : 92) : bar + 6, x = tall ? 0 : steer.right + 8, low = tall ? this.away ? R('brake').top : R('acts').top : H;
    return { x, y, w: Math.max(60, (tall ? W : R('brake').left - 8) - x), h: Math.max(60, low - 8 - y) };
  }

  /** The player sits at the wheel of something, so there is a gear to pick. */ get driving() { const p = this.part; return !this.busy && (this.seat === 'push' || !!p && !p.foot && this.seat !== 'chocks' && this.seat !== 'wands'); }
  /** The player is not on the pushback tug: the game's own towing controls stand aside. */ get away() { return this.seat !== 'push'; }
  get elsewhere() { const n = this.next; return !this.g.world.hooked && !!n && n.job !== 'push'; }
  /** Once a frame, before the world moves. */
  before(dt: number, input: Input) { if (!this.began) { this.began = true; this.g.scene.stand = null; void this.go('marshal'); } /* Nobody drives on the walk over, or while lightning keeps everybody inside. */ if (this.busy) input = { steer: 0, drive: 0, brake: true }; this.wands.active ? this.wands.step(dt) : this.part?.step(dt, input); this.plane.step(dt); if (this.seat !== 'fuel') this.fuel.away(dt); }
  event(e: WorldEvent) { this.plane.event(e); if (e.type === 'contact' && (e.a === 'tug' || e.b === 'tug')) this.seat === 'lav' ? this.tank.touched(e.speed, e.a === 'tug' ? e.b : e.a) : this.part === this.bags || this.part === this.meals ? (this.part as BagsPart | CateringPart).touched(e.a === 'tug' ? e.b : e.a) : this.part?.touched?.(); }
  view(dt: number, time: number) { if (!this.wands.active) return false; this.wands.view(dt, time); return true; }
  /** Everybody on foot, for their tracks. */ get feet() { const p = this.part, a = p?.foot ? (p as { stands?: { x: number; z: number } | null }).stands : null; return [...this.wands.feet, ...this.wings.feet, ...(a ? [{ key: 'player', x: a.x, z: a.z }] : [])]; }
  look(dt: number) { this.showAim(); if (this.away) this.part?.look?.(dt); }
  /** The guide at the door and the one at the belt. */
  private get helpers() { const p = this.part === this.bags ? this.bags.helpers : this.part === this.meals ? this.meals.helpers : null, at = (q?: CrewPerson): Hand | null => { if (!q?.root.visible) return null; if (this.crew.here) q.bare(); return { x: q.root.position.x, z: q.root.position.z, yaw: q.root.rotation.y, signal: q.pose }; }; return { guide: at(p?.guide), loader: at(p?.hand) }; }
  /** Small pictures of the wing walkers. */ get windows() { return this.wings.windows(!this.busy && !this.open && !this.g.paused && (this.wands.active || this.seat === 'push') && !this.roll); }
  hear(dt: number) { this.wands.hear(dt); }
  /** Once a frame, after the world has moved. */
  after(dt: number, time: number) {
    const d = this.day, g = this.g, air = g.weather.air; d.step(dt, this.facts); air.hour = d.clock / 60; this.signs!.update(dt, time);
    if (!this.clouds && d.clock > TIMES.storm - 16) { this.clouds = true; g.weather.bring(this.winter ? 'blizzard' : 'storm', (TIMES.storm - d.clock) / PACE * 1.2); }
    this.cabin.update(dt, d.off, d.on, d.when.chocked !== undefined); this.cabin.view(g.scene.camera, dt); this.wings.update(dt, this.ship, g.world.tug.throttle, !!this.roll); if (this.wings.news) { this.queue.unshift({ who: 'Wing walker', text: this.wings.news, bad: true }); this.radioAt = 0; this.wings.news = ''; } this.crew.draw(g.scene.camera, dt, { ...this.wings.hands, ...this.helpers }); const drive = this.drives(this.seat); if (drive && drive !== 'pusher') { this.looks.get(drive)?.update(dt, time); this.sit(drive, dt); } else this.man.root.visible = false;
    // Nobody lets the brakes off with a chock behind the wheel.
    if (this.chocked && !this.ship.parkingBrake) { this.ship.parkingBrake = true; if (time - this.told > 4) { this.told = time; g.toast('The chocks are still in. Pull them first.', 4, true); } }
    if (this.roll) { this.roll.step(dt); this.watch(); if (this.roll.done) { this.roll = null; d.finish(); } }
    for (const n of d.drain()) { /* What the tower said about closing is old news once it is open again. */ if (n.order === 'open') this.queue = this.queue.filter(q => q.order !== 'storm'); this.queue.push(n); if (n.order === 'storm') void this.shut(); if (n.order === 'open') { if (this.winter) g.weather.bring('snow', 20); else g.world.surface = SURFACES.wet; } if (n.order === 'leave') this.leave(); if (n.order === 'over') this.finish(); }
    { const a = String(this.part === this.bags ? this.bags.steer : this.part === this.meals ? this.meals.steer : 0), e = $('steer').dataset; if (e.turn !== a) e.turn = a; }
    this.radio(time); this.slow -= dt; if (this.slow <= 0) { this.slow = 0.2; this.read(); this.bar(); }
  }
  private sit(drive: string, dt: number) {
    const l = this.looks.get(drive) as (Look & { seat?: THREE.Vector3; body?: THREE.Object3D; /** The camera is in the driver's seat. Left out, the view of the scene says so. */ inside?: boolean; /** Something of its own stands between the driver and the camera. */ hides?(eye: THREE.Vector3): boolean }) | undefined, m = this.man, on = !!l?.seat && !!this.part && !(drive === 'bagtug' && this.part.foot) && this.drives(this.seat) === this.g.world.driving && !l.hides?.(this.g.scene.camera.position); m.root.visible = on; if (!on) return;
    const to = l!.body ?? l!.root; if (m.root.parent !== to) { to.add(m.root); m.root.position.copy(l!.seat!); /* Each machine has a seat and a wheel of its own, for when nobody drives it. */ m.cockpit.root.visible = false; } const t = this.g.world.tug, s = m.scene; s.steer = t.steerAngle; s.drive = t.throttle; s.brake = t.brake; s.speed = t.forwardSpeed; /* From the seat the camera is inside his head, which is not drawn then. */ m.pov = l!.inside ?? this.g.scene.view === 'pov'; m.far = !!l!.hides && !m.pov; m.update(dt);
  }
  /** Where a machine that is done here goes, chosen once for each job. */ private exit: { key: string; at: { x: number; z: number } | null } = { key: '', at: null };
  /** The first of these places where nothing stands. */
  private room(...list: { x: number; z: number }[]) { const w = this.g.world, c = this.bags.carts; return list.find(p => ![...w.standing, ...(this.seat === 'bags' && w.driving === 'bagtug' ? [] : c)].some(o => Math.hypot(o.x - p.x, o.z - p.z) < 7)) ?? list[0]; }
  /** The job is done and the machine only has to get out of the way: where to. */
  private get exitAt() {
    const w = this.g.world, p = this.part, b = w.tug.body, h = { x: Math.cos(b.yaw), z: -Math.sin(b.yaw) }, tug = this.seat === 'push' && this.day.when.pushed !== undefined && !this.facts.hooked && !!this.facts.blocked && ['pusher', 'tug'].includes(this.blocker) && w.driving === 'pusher', key = tug && !this.busy ? 'pusher' : !p || p.foot || p.done || this.busy ? '' : p === this.bags && !this.swap && (this.bags.stage === 'away' && !this.bags.settled || this.bags.stage === 'out') ? this.bags.stage : p === this.meals && this.meals.stage === 'out' && this.meals.meals ? 'cater' : p === this.fuel && !this.fuel.left.length ? 'fuel' : p === this.power && this.power.way === 'off' && !this.power.plugged ? 'power' : p === this.tank && this.tank.served && this.tank.plumb.finished ? 'lav' : '';
    if (key === this.exit.key) return this.exit.at; const { x, z } = b.pos, straight = { x: 29, z: z + h.z / (h.x || 1) * (29 - x) }; let at = null;
    if (key === 'away') at = this.room({ x: 44, z: z + 12 }, { x: 44, z: z + 20 }); else if (key === 'out' || key === 'cater') at = this.room(straight, { x: 29, z: z + 7 }, { x: 36, z }); else if (key === 'fuel') at = this.room({ x: 34, z: -16 }, { x: 34, z: -24 }, { x: 34, z: -8 }); else if (key === 'pusher') at = this.room({ x: 4, z: 0 }, { x: -6, z: -4 }, { x: 14, z: -4 }); else if (key === 'lav') at = { x: -9, z: 24 }; /* Straight along the belly, away from the nose: to the right the cart would meet the belly. */
    else if (key === 'power') at = this.room(...[{ x: 31, z: -27 }, { x: -30, z: -24 }].sort((p, q) => { const on = (r: typeof p) => ((r.x - x) * h.x + (r.z - z) * h.z) / Math.hypot(r.x - x, r.z - z); return on(q) - on(p); })); this.exit = { key, at }; return at;
  }
  /** How far it is to the place where this machine has to go, and which way from the driver's seat. Close by, the words of the job itself are better. */
  private get whither() {
    const out = this.exitAt, p = this.part, b = this.g.world.tug.body, n = this.ship.pose, q = this.busy || p?.foot ? null : out ? { at: out, name: 'Blue ring', near: 4 } : p === this.bags && this.bags.aim ? { ...this.bags.aim, near: 9 } : p === this.meals && this.meals.aim && !this.meals.steer ? { ...this.meals.aim, near: 9 } : p === this.power && this.power.way === 'on' && !this.power.powered ? { at: { x: n.x + Math.cos(n.yaw) * this.ship.spec.wheelbase, z: n.z - Math.sin(n.yaw) * this.ship.spec.wheelbase }, name: 'The nose', near: 14 } : p === this.tank && this.tank.aim ? { ...this.tank.aim, near: 10 } : p === this.fuel && this.fuel.left.length ? { at: SPOT, name: 'Blue ring', near: 6 } : null;
    if (!q) return ''; const d = Math.hypot(q.at.x - b.pos.x, q.at.z - b.pos.z), a = Math.atan2(-(q.at.z - b.pos.z), q.at.x - b.pos.x) - b.yaw, t = Math.atan2(Math.sin(a), Math.cos(a)); return d < q.near ? '' : ` ${q.name}: ${Math.round(d)} m ${Math.abs(t) < 0.35 ? 'ahead' : Math.abs(t) > 2.5 ? 'behind you' : t > 0 ? 'to the left' : 'to the right'}.`;
  }
  /** Where the machine goes: a ring on the ground with an arrow over it, seen from far off, and arrows on the ground toward it when it is on the way out. */ private aim: THREE.Group | null = null;
  private showAim() {
    const out = this.exitAt, on = !!out || this.seat === 'fuel' && !this.busy && !!this.fuel.left.length && !this.fuel.foot, to = out ?? SPOT; if (!this.aim) {
      if (!on) return; const g = this.aim = new THREE.Group(), blue = new THREE.MeshBasicMaterial({ color: '#3f9bf0', transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), ring = new THREE.Mesh(new THREE.RingGeometry(2.7, 3.05, 56).rotateX(-Math.PI / 2), blue), tip = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.7, 4).rotateX(Math.PI), blue);
      ring.position.y = 0.05; tip.name = 'tip'; const v = new THREE.Shape([[0.6, 0], [-0.3, 0.75], [-0.6, 0.75], [0.1, 0], [-0.6, -0.75], [-0.3, -0.75]].map(([x, y]) => new THREE.Vector2(x, y))), way = new THREE.InstancedMesh(new THREE.ShapeGeometry(v).rotateX(-Math.PI / 2), blue, 20); way.name = 'way'; way.frustumCulled = false; g.add(ring, tip, way); this.g.scene.scene.add(g);
    } this.aim.visible = on; if (!on) return; this.aim.position.set(to.x, this.g.scene.lies, to.z); const t = this.g.world.tug.body.pos, dx = to.x - t.x, dz = to.z - t.z, far = Math.hypot(dx, dz), tip = this.aim.getObjectByName('tip')!, way = this.aim.getObjectByName('way') as THREE.InstancedMesh; tip.visible = far >= 7; tip.position.y = 5 + Math.sin(this.g.world.time * 3) * 0.35;
    way.count = out && this.seat !== 'lav' /* It has arrows of its own. */ ? Math.max(0, Math.min(20, Math.floor((far - 4) / 2.6))) : 0; const m = new THREE.Matrix4().makeRotationY(Math.atan2(-dz, dx)); for (let i = 0; i < way.count; i++) { const d = 4.4 + i * 2.6; way.setMatrixAt(i, m.setPosition(-dx / far * d, 0.05, -dz / far * d)); } way.instanceMatrix.needsUpdate = true;
  }
  /** Where the airplane stood when the first chocks went in. */ private stood: { x: number; z: number } | null = null;
  /** Read the ramp. */
  private read() {
    const f = this.facts, w = this.g.world, a = this.ship, d = this.day, q = this.fuel; f.minded = this.wands.active || this.plane.moving; f.parked = this.plane.parked; f.chocked = this.chocked; f.plugged = this.power.plugged; f.powered = this.power.powered; f.off = this.bags.unloaded; f.on = this.bags.loaded; f.meals = this.meals.share; f.lav = this.tank.served && this.tank.plumb.finished; f.gallons = q.tanks.P?.gal ?? RULES.has; f.pumping = q.pumping;
    /* Whoever still stands at the cart when the captain is done with the power goes straight on to taking it off. */ if (this.leaving && this.seat === 'power') this.chocks.way = this.power.way = 'off';
    f.tied = {}; if (this.leaving && (f.plugged || !this.power.cartClear)) f.tied.unplug = 'the power cart'; if (q.tied.chocks || q.tied.wire || q.hoseOut) f.tied.fuel = 'the fuel truck'; else if (this.seat === 'fuel' && !q.left.length && !q.done) f.tied.fuel = 'the fuel truck'; if (this.tank.open.length || this.tank.foot) f.tied.lav = 'the lav cart'; if (this.bags.tied) f.tied.bags = 'the belt loader'; if (this.meals.tied || this.meals.stage === 'out' && this.meals.meals) f.tied.cater = 'the catering truck'; f.hooked = w.hooked?.aircraft === a; /* From where it was chocked, which may be metres short of the mark. */ if (d.when.chocked !== undefined) this.stood ??= { x: a.body.pos.x, z: a.body.pos.z }; f.rolling ||= !!this.stood && Math.hypot(a.body.pos.x - this.stood.x, a.body.pos.z - this.stood.z) > 4;
    if (f.parked && !f.rolling) { const p = a.pose, back = Array.from({ length: 13 }, (_, i) => ({ ...p, x: p.x - Math.cos(p.yaw) * i * 2, z: p.z + Math.sin(p.yaw) * i * 2 })), /* From the stand into the box, and from there out along the lane: whatever stands there has to go before the push. */ skip = ['pusher', ...this.finished.flatMap(n => (n === 'bagtug' ? [n, 'carts'] : n === 'lav' ? [n, 'tank'] : [n]))], n = this.clash(back, 0.5, skip) || (this.leaving ? this.clash(this.ahead(4, OUT), 0.8, skip) : ''); f.blocked = n || (d.on >= 1 && !this.cabin.away ? NAMES.stairs : ''); }
    if (f.rolling && !d.gone) { const inside = overhang(a.spec, a.pose, BOX) <= 0, home = inside && this.square && a.parkingBrake && !f.hooked; f.askew = inside && !this.square; f.blocked = home ? this.clash(this.ahead(), 0.8) : ''; f.out = home && !f.blocked; }
    for (const m of [...this.power.mistakes, ...this.chocks.mistakes]) if (!d.mess.includes(m)) d.mess.push(m); d.touches = this.g.stats.touches; d.bill = this.g.stats.bill; d.wands = this.plane.grade?.wands ?? null;
  }
  /** Its nose points down the lane, or near enough to steer onto it. */ get square() { return Math.abs(Math.atan2(Math.sin(this.ship.pose.yaw - OUT.yaw), Math.cos(this.ship.pose.yaw - OUT.yaw))) < 0.7; }
  /** What stands in the way along a path. */
  private clash(path: { x: number; z: number; yaw: number }[], room: number, skip: string[] = []) { const c = this.tank.cart.pose, n = inTheWay(this.g.world, this.ship, path.flatMap(p => [p, p, p, p, p, p]), room, 130, skip, [{ name: 'tank', x: c.x, z: c.z, yaw: c.yaw, w: TANK.length, d: TANK.width }, ...this.bags.carts.map(q => ({ ...q, name: 'carts' }))]); this.blocker = n; return n ? NAMES[n] ?? n : ''; }
  /** The machine that stands in the way, by its own name. */ private blocker = '';
  /** Its own way out: ease onto the lane, then west until it is out of sight. */
  private ahead(step = 4, from: Pose = this.ship.pose) { const p = { ...from }, out = [{ ...p }]; while (p.x < 170 && out.length < 900) { const want = clamp((BOX.z - p.z) * -0.02, -0.25, 0.25), turn = clamp(Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)), -0.03 * step, 0.03 * step); p.yaw += turn; p.x += Math.cos(p.yaw) * step; p.z -= Math.sin(p.yaw) * step; out.push({ ...p }); } return out; }
  private leave() { const b = this.g.world.bars.get('ship'); if (b) b.stowed = true; this.roll = new Roll(this.ship, this.ahead(0.5)); this.leaveSeat(); this.sheet(false);
    // The work is over: step aside and watch it go.
    const t = this.g.world.tug, s = this.g.scene; t.throttle = t.steer = 0; t.brake = 1; this.seat = 'wands'; document.body.dataset.seat = 'wands'; s.rider(true); s.far = 0; this.zone(false); s.stand = { x: this.ship.pose.x, z: this.ship.pose.z, az: WATCH, dist: 62 }; }
  /** The camera walks a few steps with it, then stays behind. */ private watch() { const q = this.g.scene.stand, p = this.ship.pose; if (q) { q.x = p.x; q.z = p.z; q.dist = 62 + clamp(p.x + 10, 0, 160) * 0.55; } }

  /** Walk over to another station. The clock runs on by the time it takes. */
  async go(job: Job) {
    if (this.busy) return; const seat = SEAT[job], w = this.g.world, same = seat === this.seat && !this.swap && (this.part || this.wands.active || seat === 'push'); this.busy = true; this.sheet(false); const to = this.where(seat), from = this.where(this.seat), veil = $('veil');
    if (!same && this.began && (this.part || this.wands.active || this.seat === 'push')) { veil.textContent = `Walking over to ${TO[seat]}`; veil.classList.add('on'); await new Promise(r => setTimeout(r, 420)); if (this.gone) return; this.day.clock += Math.hypot(from.x - to.x, from.z - to.z) / WALK; }
    this.leaveSeat(); if (job === 'pull' || job === 'unplug') this.chocks.way = this.power.way = 'off'; const drive = this.drives(seat); if (drive && w.driving !== drive) { w.board(drive); if (drive === 'tug') w.bars.get('cart')!.hook(true); this.g.scene.rebar(); } this.tidy(); this.seat = seat; const s = this.g.scene; s.rider(seat !== 'push'); s.far = seat === 'push' ? 0 : 6; document.body.dataset.seat = seat === 'push' ? 'tug' : seat; this.zone(seat === 'push');
    if (seat === 'wands') await this.wands.begin(this.host); else if (seat !== 'push') { this.part = this.parts[seat]; if (drive === 'bagtug') this.solid(false); await this.part.begin(this.host, 'ship'); } /* What the new place shows for the first time is made ready while the screen still covers it. */ if (veil.classList.contains('on')) { await (seat === 'push' ? s.warm() : s.ready(s.scene)); await new Promise(f => setTimeout(f, 80)); } if (this.gone) return; veil.classList.remove('on'); this.busy = false; this.bar();
  }
  /** Where the push ends, for the frame on the steering strip. */ get berth(): Pose | null { return this.seat === 'push' && this.facts.hooked && !this.facts.chocked ? BERTH : null; }
  /** On the pushback tug: what the towing advice does not know about. */
  get hint(): string {
    const f = this.facts, d = this.day; if (this.away) return ''; if (f.hooked && f.chocked) return f.plugged ? 'Ground power is still plugged in. Take it off first.' : 'The chocks are still in. Pull them first.';
    if (f.rolling && f.askew && !d.gone) { const far = this.ship.pose.x - BERTH.x > 2; return !f.hooked ? 'In the box, but the nose has to point down the lane. Hook up again and turn it.' : this.ship.parkingBrake ? 'The nose has to point down the lane. Release the brakes and turn it some more.' : far ? 'The nose has to point down the lane. Keep pushing, with the diamond in the yellow frame.' : 'The nose has to point down the lane. Pull it forward a little, then push again.'; }
    if (f.hooked && !f.rolling && f.blocked) return `${f.blocked.replace(/^./, c => c.toUpperCase())} is still in the way.`;
    if (!f.rolling || f.hooked || !this.ship.parkingBrake || overhang(this.ship.spec, this.ship.pose, BOX) > 0 || d.gone || !f.blocked) return ''; return this.blocker === 'pusher' || this.blocker === 'tug' && this.g.world.driving === 'pusher' ? `Drive the tug toward the terminal, clear of the wings.${this.whither}` : `${f.blocked.replace(/^./, c => c.toUpperCase())} is in the way. Open the list to move it.`;
  }
  /** The bags take two machines, one after the other. */ private drives(seat: Seat) { return seat === 'bags' ? this.bags.needs ?? 'loader' : DRIVES[seat]; }
  /** Time to climb onto the other machine of the same job. */ private get swap() { return this.seat === 'bags' && !!this.bags.needs && this.bags.needs !== this.g.world.driving; }
  /** The bag carts are only drawn. While nobody pulls them they are made solid here. */
  private solid(on: boolean) { const w = this.g.world; w.removeObstacle('bag cart'); if (on) for (const q of this.bags.carts) w.addObstacle({ ...q, name: 'bag cart', unseen: true }); }
  /** Machines nobody needs any more. */ private get finished() { const b = this.bags, q = this.fuel, done = { bagtug: b.emptied || ['pack', 'out', 'done'].includes(b.stage), loader: b.done, catering: this.meals.done, fuel: !q.left.length && !q.tied.chocks && !q.tied.wire && !q.hoseOut, lav: this.tank.done }; return Object.entries(done).filter(e => e[1]).map(e => e[0]); }
  /** While you walk to the next job a colleague parks what is finished where it came from, so nothing is left in the way of the push. */
  private tidy() {
    const w = this.g.world, b = this.bags, went: string[] = [];
    for (const name of this.finished) {
      const m = w.machine(name), to = PARKED[name] ?? PLACES[name as 'fuel']; if (!m || w.driving === name || Math.hypot(m.body.pos.x - to.x, m.body.pos.z - to.z) < 2) continue; if (w.standing.some(o => o.name !== name && Math.hypot(o.x - to.x, o.z - to.z) < 5)) continue;
      const rb = m.body.rb; rb.setTranslation({ x: to.x, y: rb.translation().y, z: to.z }, false); rb.setRotation({ x: 0, y: Math.sin(to.yaw / 2), z: 0, w: Math.cos(to.yaw / 2) }, false); m.body.load(); if (name === 'bagtug') { b.cleared(); b.follow(w); this.solid(true); } if (name === 'lav') this.tank.stand(w, m); this.looks.get(name)?.update(0, 0); went.push(NAMES[name]);
    }
    if (went.length) this.g.toast(`A colleague parks ${went.join(' and ')}.`, 3);
  }
  private leaveSeat() { this.part?.end(); this.part = null; if (this.seat === 'bags') this.solid(true); if (this.wands.active) this.wands.end(); }
  private where(seat: Seat) { const p = this.ship.body.pos, m = this.drives(seat); return m ? this.g.world.machine(m)!.body.pos : seat === 'wands' ? this.plane.spot : p; }
  private get host(): Host { return { world: this.g.world, scene: this.g.scene, ui: this.ui, toast: (t, s, b) => this.g.toast(t, s, b), snow: null, skins: null }; }
  /** Lightning: everybody waits inside, and the clock does not. */
  private async shut() { const v = $('veil'), t = this.g.world.tug; t.throttle = 0; t.brake = 1; this.busy = true; v.textContent = `${this.winter ? 'A blizzard' : 'Lightning'}. The ramp is closed until ${hhmm(this.day.reopen)}, and everybody waits inside.`; v.classList.add('on'); await new Promise(r => setTimeout(r, 3600)); if (this.gone) return; this.day.sit(); v.classList.remove('on'); this.busy = false; }

  // The screen: a bar with the clock and the next thing, the list behind it, and the radio.
  private get items(): Item[] {
    const L = this.day.todo(this.facts), who = this.facts.blocked && this.blocker, job = who && MOVES[who]; if (!job || !this.day.ready(this.facts) || L.some(i => i.job === job && i.now)) return L;
    return [{ job, text: `Move ${this.facts.blocked} out of the way`, done: false, by: TIMES.out - 5, note: '', late: this.day.clock > TIMES.out - 5, now: true }, ...L];
  }
  /** The job in hand if it is not finished, or the most pressing one. */ private get next(): Item | undefined { const L = this.items.filter(i => i.now); if (L[0]?.job && this.day.when.pushed !== undefined && MOVES[this.blocker] === L[0].job) return L[0]; return L.find(i => SEAT[i.job] === this.seat) ?? L.sort((a, b) => a.by - b.by)[0]; }
  private bar() {
    const d = this.day, n = this.next, idle = d.idle(this.facts); $('shiftclock').textContent = hhmm(d.clock); $('shiftnow').textContent = n ? `${n.text}${n.note ? `, ${n.note}` : ''}` : this.roll ? 'Stand clear, it is leaving' : d.on > 0 && d.on < 1 ? `Boarding, ${Math.floor(d.on * 162)} of 162` : d.off < 1 ? 'Passengers are getting off' : 'Nothing to do right now'; $('shiftby').textContent = n ? n.late ? 'late' : `by ${hhmm(n.by)}` : `out ${hhmm(TIMES.out)}`; $('shiftbar').classList.toggle('late', !!n?.late);
    /* The steps of these jobs are new to most people, so the words stay up. */ if (this.away) { const e = $('goal'); e.textContent = (this.part?.say ?? '') + this.whither; e.classList.remove('rest'); } document.body.classList.toggle('afoot', !!this.part?.foot);
    const swap = this.swap && (!n || SEAT[n.job] === 'bags'), go = $<HTMLButtonElement>('shiftgo'), other = swap || n && SEAT[n.job] !== this.seat, wait = idle > 1; go.hidden = !(other || wait || this.roll) || this.busy; go.textContent = this.roll ? 'To the result' : wait ? `Skip to ${hhmm(d.clock + idle)}` : swap ? this.bags.needs === 'loader' ? 'To the belt loader' : 'To the bag tug' : n ? GO[n.job] : ''; go.onclick = () => { if (this.roll) { /* Nobody has to watch it go. */ this.roll = null; d.finish(); } else if (wait) this.skip(idle); else if (swap) void this.go('bags'); else if (n) void this.go(n.job); }; if (this.open) this.list();
  }
  /** Let the time go by until something is due. */ private skip(m: number) { for (let left = m; left > 0; left -= 0.5) this.day.step(Math.min(0.5, left) / PACE, this.facts); this.bar(); }
  private drawn = ''; /** Tapped once on Leave it. */ private sure: Service | null = null;
  private list() {
    const L = this.items, key = JSON.stringify([L, this.sure]); if (key === this.drawn) return; this.drawn = key;
    $('shiftlist').replaceChildren(...L.map(i => { const row = document.createElement('div'), b = document.createElement('button'), t = document.createElement('b'), s = document.createElement('span'); row.className = 'line'; t.textContent = i.text; s.textContent = i.done ? `Done${i.note ? `, ${i.note}` : ''}` : `${i.late ? 'Late, was due' : 'By'} ${hhmm(i.by)}${i.note ? `, ${i.note}` : ''}`; b.className = i.done ? 'done' : i.late ? 'late' : ''; b.disabled = !i.now; b.append(t, s); b.onclick = () => void this.go(i.job); row.append(b); if (i.skip) { const k = document.createElement('button'), what = i.skip; k.className = 'skip'; k.textContent = this.sure === what ? 'Sure? Leave it' : 'Leave it'; k.onclick = () => { if (this.sure !== what) { this.sure = what; this.list(); return; } this.sure = null; this.day.skip(what); this.giveUp(what); this.bar(); }; row.append(k); } return row; }));
  }
  /** What was under way for it is packed up again. */
  private giveUp(what: Service) { const q = what === 'bags' ? this.bags : what === 'cater' ? this.meals : null; if (!q) return; const here = this.part === q; q.end(); q.stop(); if (here) void this.go(what as Job); }
  private sheet(on: boolean) { this.open = on; this.drawn = ''; this.sure = null; if (on) $('shiftradio').classList.remove('on'); $('shiftsheet').hidden = !on; if (on) this.list(); }
  /** Chocks or the power cable still hold the airliner on the bar, so its brakes are not the next thing. */ get tiedDown() { const f = this.facts; return f.hooked && (f.chocked || f.plugged); }
  private radio(time: number) { const e = $('shiftradio'); if (time > this.radioAt && this.queue.length) { const n = this.queue.shift()!; e.querySelector('b')!.textContent = n.who; e.querySelector('span')!.textContent = n.text; e.classList.toggle('bad', !!n.bad); e.classList.add('on'); this.radioAt = time + clamp(1.8 + n.text.length * 0.055, 3, 6); } else if (time > this.radioAt) e.classList.remove('on'); }
  private finish() { this.leaveSeat(); const t = this.tank, q = Math.round(t.spilled); if (q >= 1) this.day.mess.push(`${q} gallon${q > 1 ? 's' : ''} of lav on the ramp`); if (t.splashed > 0.25) this.day.mess.push('You are blue, and it does not wash off'); this.g.scene.stand = null; const s = this.day.sheet(); this.g.ended(s.verdict, [['Marks', `${s.marks} of ${s.of}`], ...s.rows.map(r => [r.text, r.value, !r.ok] as [string, string, boolean])]); }
  /** Somebody went on to another job. */ private gone = false;
  dispose() { this.gone = true; this.leaveSeat(); this.wands.end(); this.cabin.dispose(); this.wings.dispose(); this.crew.dispose(); this.signs?.dispose(); this.wands.dispose(); this.plane.dispose(); this.ui.remove(); this.man.root.removeFromParent(); this.g.scene.stand = null; document.body.classList.remove('ramp-job', 'turn', 'afoot'); delete document.body.dataset.seat; closePage(); this.g.scene.rider(false); this.g.scene.far = 0; this.g.weather.load(this.kept); }
}
void ({} as Zone);
