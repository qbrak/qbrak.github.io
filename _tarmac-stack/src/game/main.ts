import { ROAD, stay } from '../walk/rides.ts';
import { along, pullOf, SLICK, SLOPED, START, heading, light, type Lever, betterGear, drive, furthestOut, type TugStyle, styledTug, AIRCRAFT, SURFACES, TUGS, TowWorld, SQUARE, clamp, deg, obstaclePatch, overhang, overlaps, planHull, patchesAt, patchesHit, predictPath, rad, toWorld, wrap, tugFor, tugPoseFor, type Aircraft, type Clearance, type Gear, type Patch, type Pose, type SavedState, type Towbar, type WorldEvent } from '../engine/index.ts';
import { loadDriver } from '../render/driver.ts';
import times from './times.json' with { type: 'json' };
import { AIR } from '../render/air.ts';
import { Weather } from '../render/weather.ts';
import { People } from './people/people.ts';
import { SkyPanel } from './sky-panel.ts';
import type { HeadMode } from '../render/headlights.ts';
import { TowScene, type View } from '../render/scene.ts';
import { quality, type Level as Detail } from '../render/gfx/quality.ts';
import { Gauge } from './instruments.ts';
import { JobBoard, MAKER } from './jobboard.ts';
import { CALL, offer, rests, words } from './buttons.ts';
import { Board } from './board.ts';
import { OPENING, HOOKUPS, LEVELS, SHIFT, STACKS, freeLevel, hookupLevel, type Level } from './levels.ts';
import { Places } from './places.ts';
import { NEWS, ORDERED, STARTS, STEPS, TAUGHT, inOrder } from './one-order.ts';
import { erase } from './start-over.ts';
import { calmJob, LOOK, moody } from './first-days.ts';
import { JOB_LEVELS, offLine, placeOf, unfinished } from './jobs/levels.ts';
import { LeverHand } from './lever.ts';
import { Coach, type Gate, LESSONS, Lessons, onStrip, say, type Advice } from './coach.ts';
import { holdBend } from './bend.ts';
import { Crew, FOLD, STEERS, wheelWord, type CrewCall } from './crew.ts';
import { Rider, brakeTarget } from './rider.ts';
import { Signs } from './signs.ts';
import { Walkers, type StopCall } from './walkers.ts';
import { EngineLife, LAST_WORDS } from './engine-life.ts';
import { Trouble } from './trouble.ts';
import { Fingers } from './fingers.ts';
import { Sound } from './sound.ts';
import { Revs, engineOf } from './engine-sound.ts';
import { Readout } from './readout.ts';
import type { Walk } from '../walk/walk.ts';
import type { Visit } from '../marshal/visit.ts';
import { arrivalKey, arrivalRows, comingAfter, type Incoming } from './arrivals.ts';
import { HangarDoor } from './hangar-door.ts';
import { Foot } from '../walk/foot.ts';
import { Opening, type Arrival } from './opening.ts';
import { School } from '../training/school.ts';
import type { BlowerCab } from '../snow/blower-cab.ts';
import { RESCUE, SLOWS, SnowGame } from '../snow/dig.ts';
import { footing } from '../snow/layer.ts';
import { across, faceWest, tiesOf } from './tie-spots.ts';
import { SNOWS } from '../snow/jobs.ts';
import type { Foot as Boot, Wheel } from '../snow/tracks.ts';
import { rolling, WeatherSnow } from '../snow/weather-snow.ts';
import { TURN } from '../turn/level.ts';
import type { Turnaround } from '../turn/turn.ts';


const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** When people watch the wings: on the big aircraft of the shift, on every job, or never. */ type Crewed = 'big' | 'always' | 'never';
interface Stats { touches: number; pins: number; limits: number; tips: number; time: number; minGap: number; bumps: number; rams: number; misses: number; bill: number; hooks: number; offs: number[]; /** Times the engine died. */ stalls?: number; /** Times the slack was taken up too fast. */ slams?: number; /** Times the driver went back to the last parked plane. */ backs?: number; /** What the crew brought in. */ crew?: string; /** Times the driver, on foot, walked into a running engine. The job no longer counts. */ struck?: number }
interface Snap { level: string; free: string; world: SavedState; stats: Stats; round?: number; pinning?: boolean; planned?: (Pose | null)[]; moved?: string[]; /** Row of tie-downs the job stood on, if any: places from before a job moved there mean nothing now. */ site?: string; /** The job was over, and the player was looking around. */ done?: boolean; /** The start card was still up. */ card?: boolean; /** What the crew has said so far. */ crew?: { calls: StopCall[] } }
/** The rings meeting faster than this is a hard hit, m/s. */ const HARD = 0.18; /** The same with nobody on the lever or the brake. */ const COASTING = 0.3;
/** This close to its place in a hangar plan, along its way in, an aircraft has arrived, m. */
const THERE = 0.4;
const fresh = (): Stats => ({ touches: 0, pins: 0, limits: 0, tips: 0, time: 0, minGap: Infinity, bumps: 0, rams: 0, misses: 0, bill: 0, hooks: 0, offs: [] });
/** Results by level id: 1 parked, 2 clean. */
const saved = (): Record<string, number> => { try { const v = JSON.parse(localStorage.getItem('tarmac-done') ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; /* private mode */ } };
/** Target times in seconds, by job. Beating one is a third mark on top of parked and clean; missing one costs nothing. */ const target = (l: Level): number => (times as Record<string, number>)[l.id] ?? 0;
/** After so many seconds on one tow in a hangar the way back is offered without a hit too: the plane may be jammed. */ const JAMMED = 240;
const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
/** Repair bill for a touch, in dollars: more for a bigger aircraft and a harder knock (game rule, not real prices). */
const PRICE: Record<string, number> = { Pistons: 1, Turboprops: 3, Jets: 8, Airliners: 14 };
const repair = (group: string, speed: number) => Math.round(PRICE[group] * (900 + 22000 * Math.min(speed, 2)) / 100) * 100;
const money = (v: number) => `$${v.toLocaleString('en-US')}`;
/** The name as people on the ramp say it. */ const short = (a: Aircraft) => a.spec.name.replace(/^(Beechcraft|Cessna|Bombardier|Dassault|Pilatus|Piaggio) /, '');
/** What the clock charges for a lift to the next plane, m/s. */ const LIFT_PACE = 2;
const nameOf = (w: TowWorld, id: string) => w.aircraft.find(a => a.id === id)?.spec.name ?? (id === 'tug' ? w.tug.spec.id === 'loader' ? 'the plow' : 'the tug' : `the ${id}`);

/** Camera buttons, in order. */
const CAMS: [string, View][] = [['cpov', 'pov'], ['cchase', 'chase'], ['ctop', 'top'], ['cring', 'wing']];
/** Contact speed that counts as ramming the bar, m/s (game rule). */
const RAM = 0.12;
/** Metres to pull a plane out again when it stands crooked on its tie-downs. */ const OUT = 8;
/** Degrees off the line that still count as parked straight. */ const STRAIGHT = 10;
/** Where the driver can look: ahead, left, behind, right. The two arrows step round it. */
const GLANCES = [0, 0.9, 2.95, -0.9];


/** Every job there is, whichever list it is in. */ const ALL: Level[] = [...JOB_LEVELS, ...SHIFT, ...STACKS, ...LEVELS, ...SNOWS];
/** What the menu keeps under the one order, list by list: jobs that are not in it. */ const extra = (l: Level) => !ORDERED.includes(l.id), EXTRA = { shift: SHIFT.filter(extra), halls: [...STACKS, ...JOB_LEVELS].filter(extra), ramp: LEVELS.filter(extra) };
/** Set by the build of a separate try-out page, to the job that it opens on. */ declare const PREVIEW: string;
/** The snow jobs of the menu. The one with the snow blower is only on try-out pages: fresh players did not enjoy that truck enough yet. */
const snowJobs = () => SNOWS.filter(l => !l.snow!.wall || typeof PREVIEW !== 'undefined');
class Game {
  /** Two people at the wingtips and one in the cockpit, in place of the automatic crew stop. In the shift they join when the aircraft get big; the menu can have them always or never. */ crewed: Crewed = 'big'; readonly walkers = new Walkers(); readonly rider = new Rider(); /** The aircraft that person sits in. */ private riding: Aircraft | null = null; readonly signs = new Signs();
  readonly weather = new Weather(); /** Snow jobs: see src/snow. */ readonly snow = new SnowGame(this.weather); private sky!: SkyPanel; /** Rain, snow and ice change how the tyres hold. The player's choice, off to begin with. */ private grip = false;
  readonly board = new Board(); private readonly menus = new JobBoard(id => { this.along = ORDERED.includes(id); void this.start(id); }, snowJobs(), STEPS.map(p => ({ part: p.part, jobs: p.jobs.map(([id]) => id), notes: Object.fromEntries(p.jobs) })), [{ name: 'One 737 turnaround', get what() { const n = saved()[TURN.id]; return n ? `Best: ${n - 1} mark${n === 2 ? '' : 's'}` : 'In at 2:00, out at 2:45'; }, open: () => void this.start(TURN.id) }, ...arrivalRows(saved, a => void this.wave(a))]); private readonly gauge = new Gauge(); /** The player's own plan for a hangar, by aircraft. */ private planned: (Pose | null)[] = [];
  /** An error is on screen: nothing moves. */ frozen = false; /** A job is being set up, so the world and the level do not match yet. */ private loading = false;
  /** In a hookup round: the hookup game itself, or the first half of a shift job. */ private pinning = false; /** How the hookup half of this shift job went. */ private pinned = '';
  world!: TowWorld; level!: Level; stats = fresh(); done = false; paused = true; readonly scene: TowScene; readonly sound = new Sound(); private revs = new Revs(); private readout = new Readout(document.querySelector<HTMLElement>('#sheet h1')!); readonly crew = new Crew(); /** Says where the wheel belongs while pushing. */ private coach = new Coach(); private readonly lessons = new Lessons(() => localStorage); private tip: Advice | null = null; private word = ''; private wordAge = 0; /** Call out when the bar is folding while the wheel hint is off. */ private warns = true; /** Share of its limit that the bar had used a moment ago. */ private bent = 0; /** Pulled back far enough, and still pulling. */ private again = false; /** Throttle strength from the menu. */ strength = 1;
  private keys = new Set<string>(); private pad = { steer: 0, drive: 0, brake: false }; private last = 0; private hud = 0; private slow = 0; private near: Towbar | null = null; private toastAt = 0; /** Said once about the aircraft brakes since the lever was last let go. */ private told = false; private call: CrewCall | null = null; private hushed = new Map<string, number>(); private keepUntil = 0; private free = 'c208'; private get movers() { return this.world.aircraft.filter(a => this.level.aircraft.some(q => q.id === a.id)); } private round = 0; private precise = true; private bumped = false; private ready = false; private pathAt = 0; private heading: 1 | -1 = -1; private guide = true; private inside = new Set<string>(); /** Aircraft that have been towed in this job, so one that stands just outside is a miss and not a start. */ private towed = new Set<string>(); private touched = new Map<string, number>(); private slack = 0; private ballast: number | null = null; private surface = 'dry';
  constructor() {
    this.weather.air.hour = matchMedia('(pointer: coarse)').matches ? 9.5 : 16.85; /* First visit: a fine October afternoon with the sunset on its way. On a phone or tablet it is morning, with the whole day before the sunset. */ this.weather.step(0);
    try { const v = localStorage.getItem('tarmac-view'); this.pick = CAMS.find(c => c[1] === v)?.[1] ?? null; } catch { /* private mode */ }
    try { const t = localStorage.getItem('tarmac-tug'); if (t === 'green' || t === 'white') this.style = t; } catch { /* private mode */ }
    this.scene = new TowScene($<HTMLCanvasElement>('view')); this.cast = new People(this.scene, this.sound, on => { this.paused = on; this.last = 0; document.body.classList.toggle('face', on); }); addEventListener('resize', () => { this.fit(); /* A phone that is being turned may still give the old size. */ setTimeout(() => this.fit(true), 400); }); this.fit(); this.bind(); this.fillMenu(); this.foot = new Foot(this, $('getup'), t => this.toast(t, 5));
  }
  /** The picture fills the window, unless the training computer has it. */
  private fitted = ''; fit(/** Only if that is something new. */ late = false) { const b = this.school.box, w = b?.clientWidth || innerWidth, h = b?.clientHeight || innerHeight; if (late && this.fitted === `${w} ${h}`) return; this.fitted = `${w} ${h}`; this.scene.resize(w, h); }
  /** The training computer in the line room: see src/training. */ readonly school = new School<Snap>(this);
  /** Sit down at it. */ train(walk: Walk, lesson?: string) { return this.school.open(walk, lesson); }
  /** On foot: see src/walk. */ readonly foot: Foot; /** The hangar's door, for the driver and the walker. */ readonly hangar = new HangarDoor(this.sound, $<HTMLButtonElement>('door'), (t, s, bad) => { if (bad) this.sound.shout(); this.toast(t, s, bad); });
  /** For the job board in the line room. */ get jobs() { const d = saved(); return inOrder(ALL).map(l => ({ id: l.id, type: l.aircraft[0].type, name: l.name.replace(MAKER, ''), done: !!d[l.id] })); }
  /** Types that have been towed in, for the models in the lobby's cabinet. */ get models() { const d = saved(); return [...new Set(SHIFT.filter(l => d[l.id]).map(l => l.aircraft[0].type))]; }
  /** An arrival to wave in, between two jobs. */ private guest: Visit | null = null;
  /** The arrival that comes before the next job. */ private get coming() { return this.along ? comingAfter(this.level.id, saved()) : null; }
  /** Wave one in. After it the game goes on with the job `next`, or where it was. */
  async wave(a: Incoming, next?: string) {
    if (this.loading) return; const anew = !!this.blower; this.getBack(); const snap = next ? undefined : this.snapshot(), id = next ?? this.level.id, card = this.waved ?? this.carded; this.waved = null; this.loading = true; this.paused = true; this.hush(); this.hangar.quiet(); this.pad.drive = this.pad.steer = 0; trouble.step(`arrival ${a.id}`); this.cast.clear(); this.face(false); for (const q of ['sheet', 'job', 'result']) $(q).hidden = true;
    const over = (wands: number | null, again = false) => { const v = this.guest; if (!v) return; v.dispose(); this.guest = null; if (wands !== null) try { const d = saved(), k = arrivalKey(a.id); d[k] = Math.max(d[k] ?? 0, wands > 1 ? 2 : 1); localStorage.setItem('tarmac-done', JSON.stringify(d)); } catch { /* private mode */ } if (again) { this.waved = card; void this.wave(a, next); return; } if (next) this.along = ORDERED.includes(next); void (next || anew || !this.snow.on ? this.start(id, snap) : this.resume(card)); };
    if (this.calm) { this.calm = this.cast.mute = false; this.weather.still(false); } this.lying.drop(this.scene); try { this.guest = await (await import('../marshal/visit.ts')).Visit.open(a.id, this.scene, this.ground(), over); } catch (e) { console.warn(e); this.guest = null; this.loading = false; await this.start(id, snap); } finally { this.loading = false; } this.last = 0;
  }
  /** Again: whether the start card was up before the first try. */ private waved: boolean | null = null;
  /** Back from an arrival to a snow job. Snow is not in a snapshot, but nothing has touched it, or the tug: only the picture is built anew. */
  private async resume(card: boolean) {
    const L = this.level; this.loading = true; this.snow.prepare(this.scene); this.scene.back = L.back ?? null; this.scene.load(this.world, L.zone, this.ghosts(), L.site, L.job?.box ?? null); this.snow.show(this.scene); this.lay(); this.scene.view = this.pick ?? 'chase'; this.lookTo(0); this.showView(); await this.scene.warm();
    this.loading = false; $('back').hidden = !this.done; this.fromCard = false; this.paused = false; this.last = 0; this.fillMenu(); this.cast.job(L, this.world); if (card && !this.done) this.startCard();
  }
  play(id: string) { this.along = ORDERED.includes(id); void this.start(id); }
  /** Getting up is possible with no card open. */
  /** The crew, the owners and the front desk. */ readonly cast: People;
  get regular() { return this.cast.regular; }
  /** On foot, too close to a running engine. */ caution(by: 'propeller' | 'intake', last: boolean) { this.cast.caution(by, last); }
  /** On foot, into one. The job that waits is failed, whatever comes of it, also when it is taken up again from an earlier moment. */
  struck(by: 'propeller' | 'intake') {
    trouble.step(`walked into a ${by}`); this.cast.silence(); if (this.waiting || this.done || this.turn || this.level.id === 'free' || this.level.id === 'hookup') return false; const n = this.stats.struck = (this.stats.struck ?? 0) + 1; if (this.last_) this.last_.stats.struck = n;
    const p = this.places.get(this.level.id); if (p) { p.snap.stats.struck = n; this.places.keep(this.level.id, p); } return true;
  }
  restart() { void this.start(this.level.id); }
  get walkable() { return !!this.world && !this.guest && !this.school.task && !this.blower && !(this.snow.plowing && this.level.snow?.wall) && !this.loading && !this.frozen && !this.paused && ['sheet', 'job', 'result', 'board', 'fault'].every(id => $(id).hidden); }
  /** The job stands still while the driver is off the tug, exactly as it was left. */
  /** The first view of the game, and the job that waits behind it. */
  readonly opening = new Opening({ game: this, weather: this.weather, play: () => this.toJob(), visit: a => this.visit(a), refresh: () => this.scene.refresh() }); private waiting = '';
  /** Open the game on the jet center, with job `id` behind Play. The picture is always that of the first job. */
  async welcome(id: string) { this.brief = true; try { await this.start(OPENING.id); } finally { this.brief = false; } $('job').hidden = true; this.face(false); this.paused = true; this.waiting = id; const L = [...SHIFT, ...STACKS, ...LEVELS, ...SNOWS, TURN].find(l => l.id === id) ?? SHIFT[0]; this.opening.open(L === SHIFT[0] ? `First tow: the ${L.name}` : `${ORDERED.includes(L.id) ? `Job ${ORDERED.indexOf(L.id) + 1}` : 'Next'}: ${L.name.replace(MAKER, '')}`); void this.scene.rest(); }
  /** Only the first screen is being set up. */ private brief = false;
  /** Straight into the job. One that is planned or read about first still shows its card. */
  private async toJob() { const id = this.waiting; this.waiting = ''; this.opening.close(); this.along = ORDERED.includes(id); await this.start(id); if (!this.level.stack && !this.level.snow) { this.begin(); this.scene.cut(); } }
  /** In on foot. The job waits until they sit on the tug. */
  private async visit(a: Arrival) { const id = this.waiting; await this.foot.visit(a.at, a.yaw, a.say); this.opening.close(true); this.waiting = id; }
  /** For whoever drives something on the ramp. */ readonly yard = { people: () => this.cast.ramp.names.map(n => this.cast.ramp.who(n)!.root.position), loosen: () => this.cast.ramp.yard.loosen(), moved: (close: string[] = []) => { this.cast.ramp.yard.moved(); if (close.length) this.toast(`Mind the ${close.join(' and the ')} you left on the ramp. Get up to move ${close.length > 1 ? 'them' : 'it'}.`, 5); } };
  hold(on: boolean) { if (!on && this.waiting) { /* Back from looking around: now the job. */ const id = this.waiting; this.waiting = ''; this.opening.daylight(); if (id !== this.level.id) setTimeout(() => { if (!this.loading) { stay(); void this.start(id); } }); else this.toast(this.level.how, 6); }
    if (!on && this.world?.door) this.world.door.walker = null; trouble.step(on ? 'off the tug, on foot' : 'back on the tug'); this.paused = on; this.last = 0; this.keys.clear(); if (this.snow.on) this.snow.afoot(on); if (on) { this.pad = { steer: 0, drive: 0, brake: false }; this.hush(); } }
  /** Engine down to a faint idle, tyres and brakes silent: nothing moves for now. */
  hush() { if (this.world) try { const e = engineOf(this.world.tug.spec); this.revs.step(e, 0.2, this.life.state, 0, 0); this.sound.bed(e, this.revs.rpm, 0, 0, 0, false); this.sound.weather(AIR, this.scene.indoors, false); this.hangar.quiet(); } catch (e) { console.warn(e); /* Silence is never worth a card that does not come up. */ } }
  private turning: typeof import('../turn/turn.ts') | null = null;
  /** The airliner turnaround, while it is on. It runs itself, and is fetched when somebody opens it. */ turn: Turnaround | null = null;
  /** Esc shuts what is open on top, and otherwise always means the menu: open it, or go back to where the player was. */
  private escape() {
    if (!this.world || this.loading || !$('fault').hidden) return;
    if (!$('erase').hidden) $('erase').hidden = true; else if (!$('about').hidden) $('about').hidden = true; else if (this.school.task) document.querySelector<HTMLElement>('.practice .desk')?.click(); else if (!$('board').hidden) $('bdone').click(); else if (!$('meet').hidden) $('meetback').click(); else if (!$('job').hidden) $('alljobs').click(); else this.menu(!this.menuUp);
  }
  get menuUp() { return !$('sheet').hidden; }
  /** Opens or closes the menu from anywhere. */ menu: (on: boolean) => void = () => {};
  /** Something else was picked in the menu: whoever is on foot, in the blower or out with the wands leaves that first. */
  private getBack() {
    if (this.guest) { this.guest.dispose(); this.guest = null; } if (this.blower) { this.blower.dispose(); this.blower = null; }
    if (this.foot?.active) { if (this.waiting) { this.waiting = ''; this.opening.daylight(); } this.foot.end(); }
  }
  async start(id: string, snap?: Snap, keep = false) {
    if (this.loading) return; this.getBack(); this.loading = true; trouble.step(`set up ${id}${snap ? ' from a saved place' : ''}`);
    try { if (id === TURN.id) { try { this.turning ??= await import('../turn/turn.ts'); } catch (e) { console.warn(e); this.toast('The turnaround could not be fetched. Check your connection and try again.', 5, true); return; } snap = undefined; } await this.setUp(id, snap, keep); } finally { this.loading = false; } trouble.step(`ready: ${this.level.name}`);
  }
  /** The ramp falls to the east, and a hangar's floor is level. Lessons at the training computer keep to level ground, one thing at a time. */
  private slope() { const { site = 'ramp', zone: z } = this.level; return this.school.task || !SLOPED ? null : pullOf(site, z ? z.z + z.d / 2 + 0.5 : 0); }
  private async setUp(id: string, snap?: Snap, keep = false) {
    this.turn?.dispose(); this.turn = null; this.endRoll(false); this.cancelHold(); this.hush(); this.hangar.quiet(); if (this.sky.shown) this.sky.open(false); if (snap && SNOWS.some(l => l.id === id)) snap = undefined; /* The snow itself is not kept, so a snow job starts over. */ if (id === 'free' && snap) this.free = snap.free;
    if (snap) this.round = snap.round ?? 0; else if (id !== 'hookup' || !keep) this.round = 0;
    const L = this.level = id === 'hookup' ? hookupLevel(this.round) : id === 'free' ? freeLevel(this.free) : this.school.task?.level ?? (id === OPENING.id ? OPENING : id === TURN.id ? TURN : ALL.find(l => l.id === id)) ?? SHIFT[0], old = this.world; this.paused = true; this.along = ORDERED.includes(L.id); this.adrift = null;
    if (snap) { stay(); this.world = await TowWorld.restore(snap.world, L.obstacles, L.door); this.world.slope = this.slope(); this.stats = { ...fresh(), ...snap.stats, minGap: snap.stats.minGap ?? Infinity }; this.surface = snap.world.surface; this.slack = snap.world.extraPlay; const b = this.world.tug.spec.ballast / this.base.ballast; this.ballast = Math.abs(b - 1) < 0.005 ? null : b; }
    else {
      const w = this.world = await TowWorld.create(), a = L.aircraft.find(q => q.id === L.job?.begin) ?? L.aircraft[L.order?.[0] ?? 0], base = styledTug(TUGS[L.tug], this.style), spec = { ...base, ballast: this.ballast === null ? base.ballast : this.ballast * base.ballast };
      const H = L.hookup ?? STARTS[L.id] ?? { back: L.snow || id === 'first' || id === 'free' ? 0 : 3, side: 0.35, yaw: 4, bar: 0 }, gap = H.back, bar = rad(H.bar), p = tugPoseFor(AIRCRAFT[a.type], spec, a.pose, bar, 1);
      if (gap) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); p.x -= c * gap + s * H.side; p.z += s * gap - c * H.side; p.yaw += rad(H.yaw); }
      w.slope = this.slope(); if (L !== TURN) w.setTug(spec, p); for (const q of [...L.aircraft, ...(L.parked ?? [])]) w.addAircraft(q.id, q.type, q.pose).paint = `${L.id} ${q.id}`; L.obstacles?.forEach(o => w.addObstacle(o)); if (L.door) w.addDoor(L.door, L.job?.opened ? { open: 1, run: 0 } : undefined); w.extraPlay = this.slack; w.aircraft[0].steer = AIRCRAFT[a.type].taildragger ? 0 : bar; if (L === TURN) this.snow.leaveSky(); if (L === TURN) this.turn = new this.turning!.Turnaround(this, spec); for (let i = 0; i < 60; i++) w.step();
      if (!gap && !this.turn) { w.hook(); w.aircraft[0].parkingBrake = false; } if (!keep) this.stats = fresh();
    }
    this.lessons.hall = !!L.stack; this.saved_ = -1; this.last_ = null; this.planned = snap?.planned ?? (L.stack ? keptPlan(L) : null) ?? L.aircraft.map(() => null); this.moved.clear(); if (snap?.moved) for (const m of snap.moved) this.moved.add(m); this.rule = { key: '', text: null }; this.reminded = ''; this.board.close(); $('planit').hidden = $('jobplan').hidden = !L.stack;
    this.blower?.dispose(); this.blower = null; if (this.calm) this.weather.still(false); this.calm = this.cast.mute = calmJob(L.id, saved()); this.overview = 0; this.shown = false; this.snow.begin(this.world, L); if (this.calm) this.weather.still(true); this.snow.prepare(this.scene); this.pinning = snap ? id === 'hookup' || !!snap.pinning && !this.world.hooked : !!L.hookup?.back; this.pinned = '';
    for (const q of L.parked ?? []) this.world.bars.get(q.id)!.stowed = true;
    this.near = this.world.hooked ?? this.closest(); this.world.drainEvents(); this.hangar.begin(this.world); this.done = !!snap?.done; this.keepUntil = 0; this.crew.reset(); this.coach.reset(); this.redo = false; this.tip = null; this.word = ''; this.call = null; this.hushed.clear(); this.inside.clear(); this.towed.clear(); this.shifted.clear(); this.touched.clear(); this.scene.spot = !L.snow && (L.parked || L.stack || L.aircraft.length === 1 || !L.door) && id !== 'hookup' && id !== 'free' ? L.zone : null; this.scene.spotBehind = L.aircraft.length === 1 && !L.stack && !!L.plan[0] && Coach.off(L.aircraft[0].pose, L.plan[0]).front < 0; old?.dispose(); this.ready = this.bumped = false; this.against = null; this.stood_ = 0; this.wrong.until = -1; this.left = ''; this.slamAt = this.gaveAt = -9; $('toast').classList.remove('on'); if (snap && id === 'hookup') this.ready = !this.done && !!this.world.hooked; /* Nothing said or done in the last job counts in this one. */ this.face(false); this.scene.back = L.back ?? null; this.scene.load(this.world, id === 'hookup' ? null : L.zone, this.ghosts(), L.site, L.job?.box ?? null); this.snow.show(this.scene); this.lay(); this.away = false; this.turn?.show(); this.scene.view = this.turn || this.school.task ? this.scene.spotBehind ? 'top' : 'chase' : this.pick ?? (L.parked && !this.pinning && !L.snow && !this.people ? 'top' : 'chase'); this.lookTo(0); this.showView(); this.world.surface = this.ground(); this.muster(); if (snap?.crew) this.walkers.calls.push(...snap.crew.calls); await this.scene.warm(this.brief); this.scene.showPlan = (!!L.parked || !!L.stack) && !L.snow; $('result').hidden = $('sheet').hidden = $('job').hidden = true; $('back').className = 'now'; $('back').hidden = !this.done; this.fromCard = false; this.cameras(false); this.paused = false; this.last = 0; this.syncSettings(); this.life.reset(this.style === 'burgundy' && !this.school.task && !this.turn && moody(saved())); this.showGear(); this.menus.open(id); this.fillMenu(); this.parked = 0; this.slowTick(); this.cast.job(L, this.world, !!this.school.task || !!this.turn); if (this.done) return; if (snap && !snap.card || keep || this.school.task) this.toast(L.brief, 6); else this.startCard();
  }
  /** Does this job have people at the wingtips and in the cockpit? A round of hookups and a lesson at the training computer are about the towbar, so nobody comes along there. */
  private get people() { return !this.turn && this.crewed !== 'never' && this.level.id !== 'hookup' && !this.school.task && (this.crewed === 'always' || !!this.level.walkers) && !this.level.aircraft.every(q => light(AIRCRAFT[q.type])); }
  /** The player's very first tow, see first-days.ts. */ private calm = false; /** Seconds left of the look at the whole job. */ private overview = 0; /** The yellow outline has been explained. */ private shown = false;
  /** What the weather or the menu puts under the tyres. */
  private ground() { const own = SURFACES[this.surface], w = !this.grip ? own : this.lying?.layer ? this.lying.surface : this.footing(); return own.mu < w.mu ? own : w; }
  /** Send the crew to the aircraft: walkers to the wingtips, someone up into the cockpit. */
  private muster() {
    const a = this.world.hooked?.aircraft ?? this.movers[0], on = this.people && !light(a.spec); this.riding = on ? a : null; this.rider.reset(this.riding); for (const q of this.world.aircraft) if (q !== a) q.pedal = 0;
    this.scene.icy = this.world.surface.mu < 0.3; if (on) this.walkers.place(this.world, a); if (!this.turn) this.scene.setCrew(on ? this.walkers.walkers : null); this.signs.show(on); document.body.classList.toggle('people', on);
  }
  /** Change who watches the wings, on the same spot. */
  private setCrewed(v: Crewed) { this.crewed = v; try { localStorage.setItem('tarmac-people', v); } catch { /* private mode */ } if (!this.world) return; for (const a of this.world.aircraft) a.pedal = 0; this.call = null; this.crew.reset(); this.muster(); this.slowTick(); }
  /** With people out there nothing stops the tug but the driver. It only runs a little slower while the nose wheel nears its limit, as a careful foot would. */
  private easeOnly(c: CrewCall): CrewCall { return { cap: Math.max(c.cap, 0.45), stop: false, out: null, wheel: 0, help: false, say: null }; }
  /** One frame of the crew: what they see, signal and do. */
  private crewWork(dt: number, ask: number) {
    const h = this.world.hooked; if (this.people && h && light(h.aircraft.spec) === !!this.riding) { /* From a small plane to a big one or back: they come along, or stay behind. */ if (this.riding && !this.riding.parkingBrake) { this.riding.parkingBrake = true; this.riding.body.rb.wakeUp(); } this.muster(); this.slowTick(); }
    if (!this.riding) return; if (h && h.aircraft !== this.riding) { /* Whoever climbs out leaves the brakes on. */ this.riding.pedal = 0; if (!this.riding.parkingBrake) { this.riding.parkingBrake = true; this.riding.body.rb.wakeUp(); } this.riding = h.aircraft; this.rider.reset(h.aircraft); }
    this.scene.icy = this.world.surface.mu < 0.3; this.walkers.update(this.world, h, dt, ask); if (this.walkers.whistle) this.sound.whistle(this.walkers.whistle === 'long');
    const did = this.rider.update(this.riding, dt, this.world.surface.mu); if (did) { this.sound.radio(); this.slowTick(); }
  }
  /** The brakes button speaks to this aircraft, and to the person in it if there is one. */
  private get braked() { return brakeTarget(this.runaway ?? null, this.world.hooked?.aircraft ?? null, this.near?.aircraft ?? null, this.riding); }
  /** In the middle of a job, not on a card. */
  get playing() { return !!this.world && !this.guest && !this.loading && !this.paused && !this.done; }
  /** On the start card of a job. */ get carded() { return !!this.world && !this.loading && (!$('job').hidden || this.fromCard); }
  snapshot(): Snap { return this.school.kept ?? { level: this.level.id, site: faceWest(this.level.site) ? this.level.site : undefined, free: this.free, world: { ...this.world.save(), surface: this.surface }, stats: this.stats, round: this.round, pinning: this.pinning, planned: this.planned, moved: [...this.moved], done: this.done, card: this.carded, crew: { calls: this.walkers.calls.map(c => ({ ...c })) } }; }
  /** Aircraft that have been on the bar in this job. */ private moved = new Set<string>(); /** The last answer to "is it done", for as long as nothing moves. */ private rule: { key: string; text: string | null } = { key: '', text: null }; private reminded = '';
  /** It stands inside, so one press may set its brakes and take the bar off. */ private get parkable() { const h = this.world.hooked; return !!h && this.parks && !h.aligning && !this.braked.person && this.inside.has(h.aircraft.id) && !this.blocks(h.aircraft) && h.aircraft.speed < 0.15 && Math.abs(this.world.tug.forwardSpeed) < 0.15; }
  /** What a job still asks for once everyone is parked. */
  private get missing() { const w = this.world, t = w.tug.body.pos, key = w.aircraft.map(a => `${a.pose.x.toFixed(2)},${a.pose.z.toFixed(2)},${a.pose.yaw.toFixed(3)}`).join() + (this.level.tugOut || this.level.job?.tugOut ? `${t.x.toFixed(1)},${t.z.toFixed(1)}` : ''); if (key !== this.rule.key) this.rule = { key, text: unfinished(this.level, w) }; return this.rule.text; }
  private ghosts() { const L = this.level; return (L.stack ? this.planned : L.plan).flatMap((pose, i) => (pose ? [{ pose, id: L.aircraft[i].id }] : [])); }
  /** Which one to fetch first, once there is a plan. */ private get first() { const a = this.nextUp; return a && this.planned.filter(q => q).length > 1 ? this.inside.size ? `Next: the ${short(a)}.` : `Start with the ${a.spec.name}. After that you hear which one is next.` : ''; }
  /** Open the plan board. Play stops while it is up. */
  private openBoard() {
    const L = this.level; if (!L.stack || this.loading) return; trouble.step('plan board open'); const was = this.paused; this.paused = true;
    const parked = new Map<number, Pose>(); L.aircraft.forEach((q, i) => { const a = this.world.aircraft.find(b => b.id === q.id)!; if (this.inside.has(q.id) && a.parkingBrake && this.world.hooked?.aircraft !== a && (!L.job || this.moved.has(q.id))) parked.set(i, { ...a.pose }); });
    // An aircraft that has to end up on the ramp is not on the plan, and one that was inside from the start can still be moved about.
    const on = L.aircraft.map((_, i) => i).filter(i => !L.job?.out.includes(L.aircraft[i].id)), of = (i: number) => on.indexOf(i), from = L.aircraft.map((q, i) => { const a = this.world.aircraft.find(b => b.id === q.id)!; return this.planned[i] ?? (L.job && this.inside.has(q.id) ? { ...a.pose } : null); });
    void this.board.open({ zone: L.zone, room: placeOf(L, ''), obstacles: L.obstacles ?? [], aircraft: on.map(i => ({ ...L.aircraft[i], into: !L.job && Math.sin(L.aircraft[i].pose.yaw) > 0.7 })), solution: on.map(i => L.plan[i]), order: (L.order ?? []).map(of).filter(i => i >= 0), first: L.job?.first ? of(L.aircraft.findIndex(q => q.id === L.job!.first)) : undefined, others: L.aircraft.filter((q, i) => of(i) < 0 && this.world.aircraft.find(b => b.id === q.id)!.pose.z < L.zone.z + L.zone.d / 2).map(q => ({ type: q.type, pose: { ...this.world.aircraft.find(b => b.id === q.id)!.pose } })), outside: on.map(i => { const q = L.aircraft[i], a = this.world.aircraft.find(b => b.id === q.id)!; return this.inside.has(q.id) ? null : { x: a.pose.x, z: a.pose.z }; }) }, on.map(i => from[i]), new Map([...parked].filter(([i]) => of(i) >= 0).map(([i, p]) => [of(i), p])), p => { this.planned = L.aircraft.map((_, i) => (parked.has(i) || of(i) < 0 ? null : p[of(i)])); if (!parked.size) keepPlan(L.id, this.planned); /* The way back keeps the plan, also one that was made after it was noted. */ if (this.last_) this.last_.planned = this.planned; this.scene.setPlan(this.ghosts()); this.scene.showPlan = true; this.paused = was; this.last = 0; this.showLessons(); trouble.step('plan board done');
      // Which one goes first is half the puzzle, and the plan does not show it: whatever stands in front blocks the way for the ones behind.
      const first = this.first; if (first) this.toast(first, 6); });
  }
  /** What makes the message on screen out of date, so that it goes as soon as the driver has done it. */ private obeyed: (() => boolean) | null = null; private toastFrom = 0;
  /** `gone` says when the message no longer holds. */
  toast(t: string, s = 3, bad = false, keep = false, gone?: () => boolean) { if (performance.now() < this.keepUntil && !keep || !keep && !bad && $('toast').classList.contains('on') && $('toast').textContent === t) return; this.obeyed = gone ?? null; this.toastFrom = performance.now(); if (keep) this.keepUntil = performance.now() + s * 1000; const e = $('toast'); e.textContent = t; e.className = bad ? 'bad on' : 'on'; this.toastAt = performance.now() + s * 1000; }

  frame(ms: number) {

    const began = performance.now();
    const dt = this.last ? Math.max(0, Math.min(0.1, (ms - this.last) / 1000)) : 0; if (this.last && this.playing) quality.frame(ms - this.last); this.last = ms; if (!this.world || this.loading || this.frozen) return;
    /* The menu stands over the walk, the blower or an arrival: all of it waits. */ if (this.menuUp && (this.foot.active || this.blower || this.guest)) { this.last = 0; return; }
    if (this.guest) { this.weather.step(dt, false); this.guest.frame(dt, ms); if (this.guest) { this.lay(); this.marks(dt); this.scene.render(); if (ms - this.hud > 45) { this.hud = ms; this.sound.bed(engineOf(this.world.tug.spec), 0, 0, 0, 0, false); this.sound.weather(AIR, 0, true); } } return; }
    if (this.blower) { this.weather.step(dt, false); this.snow.sky(dt); this.blower.frame(dt, ms); if (this.blower) { this.scene.render(); if (ms - this.hud > 45) { this.hud = ms; this.sound.bed(engineOf(this.world.tug.spec), 0, 0, 0, 0, false); this.sound.weather(AIR, 0, true); } } return; }
    this.weather.step(dt, this.paused && !this.foot.active); this.lay();
    if (this.school.show) { this.school.show(dt, ms); return; }
    if (this.opening.active && !this.foot.active) { this.scene.update(dt, ms / 1000, null); this.opening.frame(dt, ms / 1000); this.scene.render(); if (ms - this.hud > 45) { this.hud = ms; this.sound.weather(AIR, 0, true); } return; }
    if (this.foot.active) { this.hangar.tick(dt, this.scene.camera.position); this.foot.frame(dt, ms); if (this.foot.active) { this.cast.stroll(dt, this.foot.walk); this.marks(dt); this.scene.render(); if (ms - this.hud > 45) { this.hud = ms; this.sound.weather(AIR, this.scene.indoors, true); } } else this.cast.home(); return; } this.foot.watch(ms);
    this.rolling(dt); if (this.paused) this.hangar.quiet(); else { const own = this.turn; if (!own?.away) this.input(dt); if (own && !this.done) own.before(dt, this.hands()); this.hangar.tick(dt, this.scene.camera.position); this.world.advance(dt); this.chase(); this.snow.step(dt); this.marks(dt); if (this.overview > 0) this.looking(dt); else if (!this.done) this.stats.time += dt; for (const e of this.world.drainEvents()) { this.event(e); own?.event(e); } }
    const own = this.turn; if (own && !this.paused) own.after(dt, ms / 1000);
    this.near = own?.away ? null : this.world.hooked ?? this.closest(); if (own && !this.done && own.view(this.paused ? 0 : dt, ms / 1000)) this.near = null; else { this.scene.setTies(this.level.zone.ties && !this.pinning ? this.movers.flatMap(a => tiesOf(this.level, a.spec.id, a.pose)!.at.map(q => ({ ...q, shown: this.towed.has(a.id) || this.world.hooked?.aircraft === a }))) : []); this.scene.update(dt, ms / 1000, this.near); if (own && !this.paused) own.look(dt); } this.cast.update(dt, this.playing, this.busyTurn, this.pad.drive !== 0 || this.pad.steer !== 0 || this.keys.size > 0); this.scene.insets = this.riding ? this.signs.draw(this.walkers.walkers, this.scene, this.playing && !this.pinning, this.voiceTop()) : own && !this.done ? own.windows : []; this.scene.render(); own?.hear(this.paused ? 0 : dt);
    if (ms - this.hud > 45) { const gap = Math.min(0.2, (ms - this.hud) / 1000); this.hud = ms; this.gauges(); { const t = this.world.tug, e = engineOf(t.spec), D = this.snow.digger; if (D) this.sound.plow(this.paused ? 0 : t.forwardSpeed, D.scrape, D.full); else this.sound.plow(this.paused || !this.snow.under ? 0 : t.forwardSpeed, 0, 0); const v = Math.abs(t.forwardSpeed), run = !this.paused, toil = this.snow.toil; this.revs.step(e, gap, this.life.state, run ? t.revShare * (1 - SLOWS * toil) : 0, run ? Math.max(t.load, toil) : 0, v); this.sound.bed(e, this.revs.rpm, this.revs.load, v, t.brake, run); this.sound.weather(AIR, this.scene.indoors, run || this.sky.shown); if (!this.foot.active) this.sound.skid(run ? Math.min(1, Math.max(0, t.sliding - 0.3) / 2.5) : 0); if (run) this.slides(gap); } if (ms > this.toastAt) $('toast').classList.remove('on'); }
    this.showEngine(dt, ms / 1000); this.pointer(); if (ms - this.pathAt > 60) { this.pathAt = ms; this.path(); }
    this.followLever(); if (ms - this.slow > 160) { this.adviseGear(this.paused ? 0 : Math.min(0.5, (ms - this.slow) / 1000)); this.slow = ms; this.slowTick(); }

    this.readout.frame(ms, performance.now() - began, this.scene, `${this.level.id} ${this.style}`);
  }
  /** The driver keeps the wheel in the frame. */ private led = false;
  /** Where the wings and tail will go if the wheel stays as it is. A guide only: it never touches the physics. */
  private path() {
    const w = this.world, h = w.hooked, t = w.tug, v = t.forwardSpeed; if (Math.abs(t.throttle) > 0.03) this.heading = t.throttle > 0 ? 1 : -1; else if (Math.abs(v) > 0.1) this.heading = v > 0 ? 1 : -1;
    if (!this.guide || !h || h.aligning || this.done || this.again && !!this.tip && this.heading === -h.end /* Backing off to come in straighter: where the wings would go from here is not where they are going, and red next to "Good" is no help. */) { this.scene.setPath(null, [], 0); return; }
    const a = h.aircraft, hull = planHull(a.spec), tight = this.place(h), to = tight ?? (this.movers.length === 1 && !this.level.job ? this.level.plan[0] ?? null : null), front = to ? Coach.off(a.pose, to).front : 0, pull = !tight && front < 0, left = to ? tight ? front : Math.max(2, Math.abs(front)) : Infinity, on = this.heading === (pull ? -h.end : h.end); if (tight && on && left <= THERE) { this.scene.setPath(null, [], 0); return; }
    // With the wheel in the frame the line goes where the frame leads, which is not where this one turn of the wheel would. When the hint says to pull back, there is no line that runs on into the space.
    const tip = $('mark').hidden ? null : this.tip, berth = tip && on ? this.berth : null; if (berth && tip!.pull) { this.scene.setPath(null, [], 0); return; }
    this.led = !!berth && Math.abs(onStrip(t.steerAngle / rad(t.spec.maxSteer)) - onStrip(tip!.wheel)) < (this.led ? 0.4 : 0.25);
    /* On the way to its place it goes no further than that, so whatever stands behind the place is nothing to warn about. */ const far = Math.min(clamp(a.spec.span, 9, 30), on ? Math.max(left, 1) : Infinity), poses: Pose[] = this.led ? Coach.path(h, berth!, { aircraft: a.pose, steer: a.steer, tugYaw: t.body.yaw }, far, this.doorOn(berth!)).map(q => q.aircraft) : holdBend(h, predictPath(h, t.steerAngle, this.heading, far), this.heading, far); /* With the bar well folded the way ahead curls up into loops, which tell nobody anything. */ const curl = poses.findIndex(q => Math.abs(wrap(q.yaw - a.pose.yaw)) > 1.5); if (curl > 0) poses.length = curl;
    const reach = a.radius + 30, near = w.aircraft.filter(q => q !== a && Math.hypot(q.body.pos.x - a.body.pos.x, q.body.pos.z - a.body.pos.z) < q.radius + reach).map(q => this.outline(q));
    const walls = w.obstacles.filter(o => o.lo === undefined).map(o => { const c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: o.x + i * o.w / 2 * c + j * o.d / 2 * s, z: o.z - i * o.w / 2 * s + j * o.d / 2 * c })); });
    for (const o of w.obstacles) if (o.lo !== undefined) { const p = obstaclePatch(o); near.push({ key: '', hull: p.pts, parts: [p] }); }
    // Outlines first, which is quick. Where they cross, piece by piece with heights, so a low wing may pass under a high one.
    let hit = Infinity; for (let i = 0; i < poses.length && hit === Infinity; i += 3) { const p = hull.map(q => toWorld(q, poses[i])), close = near.filter(o => overlaps(p, o.hull)); if (walls.some(o => overlaps(p, o)) || close.length && close.some(o => patchesHit(patchesAt(a.spec, poses[i]), o.parts)) || this.hangar.ahead(a, poses[i], i * 0.2, v)) hit = i; }
    this.scene.setPath(a.spec, poses, hit);
  }
  private outlines = new Map<string, { key: string; hull: { x: number; z: number }[]; parts: Patch[] }>();
  /** Ground outline and pieces of a standing aircraft, worked out again only when it has moved. */
  private outline(q: Aircraft) { const p = q.pose, key = `${q.spec.id} ${p.x.toFixed(2)} ${p.z.toFixed(2)} ${p.yaw.toFixed(3)}`; let o = this.outlines.get(q.id); if (o?.key !== key) this.outlines.set(q.id, o = { key, hull: planHull(q.spec).map(v => toWorld(v, p)), parts: patchesAt(q.spec, p) }); return o; }
  /** Tags in the view: the distance to the space while it is out of sight, on the edge of the screen nearest to it, and the tightest gap, right where it is. */
  private pointer() {
    const w = this.world, a = w.hooked?.aircraft, rest = this.snow.plowing ? this.snow.rest : null, z = rest ? { x: rest.x, z: rest.z, w: 0, d: 0 } : a ? placeOf(this.level, a.id) : this.level.zone, hall = this.level.stack || this.level.job?.hall, p = w.tug.body.pos, out = a ? overhang(a.spec, a.pose, z) : Math.max(Math.abs(p.x - z.x) - z.w / 2, Math.abs(p.z - z.z) - z.d / 2), box = $('box'), gap = $('gap'), g = this.nearest, S = this.scene, idle = this.paused || this.done; if (!this.snow.plowing && !this.pinning && !this.done && !this.turn && this.level.id !== 'hookup') S.aim(z);
    const f = S.free ?? { x: 0, y: 70, w: innerWidth, h: innerHeight - 150 }, wide = innerWidth > innerHeight && !!S.free, extra = ['door', 'back', 'undo', 'bring', 'ride'].some(id => !$(id).hidden), /* Room for that row and the camera buttons. */ left = wide ? extra ? 156 : 74 : f.x + 12, right = wide ? innerWidth - 74 : f.x + f.w - 12, top = Math.max(f.y + (wide ? 132 : 46), wide ? 0 : this.signEnd() + 8), low = Math.min(f.y + f.h - (wide ? 28 : extra ? 116 : 64), this.voiceTop() - 10);
    // On the way to the edge in the direction it lies, clockwise from straight up.
    const rim = (q: { x: number; z: number }) => { const cx = (left + right) / 2, cy = (top + low) / 2, v = S.view === 'top' ? S.project(q.x, 0, q.z) : null, /* From above, what is off the screen lies just where its place on the picture would be. */ a = v?.front ? Math.atan2(v.x - cx, cy - v.y) : S.bearing(q), dx = Math.sin(a), dy = -Math.cos(a), k = Math.min((right - left) / 2 / Math.max(1e-3, Math.abs(dx)), (low - top) / 2 / Math.max(1e-3, Math.abs(dy))); return { a, x: cx + dx * k, y: cy + dy * k }; };
    const put = (e: HTMLElement, x: number, y: number) => { const [W, H] = this.sizes.get(e.id)!.wh, Y = clamp(y - H / 2, top, Math.max(top, (e === box && !wide ? Math.min(low, this.signs.top - 10) /* Never in front of the wing walkers. */ : low) - H)), side = wide && Y + H > innerHeight * 0.4 /* Beside the controls. */, l = side ? Math.max(left, f.x) : left, r = side ? f.x + f.w : !wide && Y + H > this.lever.top ? Math.min(right, this.lever.left) : right; e.style.transform = `translate(${Math.round(clamp(x - W / 2, l, Math.max(l, r - W)))}px,${Math.round(Y)}px)`; };
    // Measured only when the words or the screen change: asking for a size makes the browser lay out the page.
    const text = (e: HTMLElement, tag: string, t: string, more = '') => { const key = `${t}|${more}|${innerWidth}`; if (this.sizes.get(e.id)?.key === key) return; e.querySelector(tag)!.textContent = t; if (tag === 'b') e.querySelector('span')!.textContent = more; this.sizes.set(e.id, { key, wh: [e.offsetWidth, e.offsetHeight] }); };
    // On the way to the next aircraft the tag leads there, not to the hangar.
    const next = a || rest || this.away ? null : !hall ? this.fetchNext : this.nextUp ?? (this.movers.filter(q => !this.inside.has(q.id)).length === 1 ? this.movers.find(q => !this.inside.has(q.id))! : null), ring = next && w.bars.get(next.id)?.eye, far = ring ? Math.hypot(ring.x - p.x, ring.z - p.z) : 0; S.fetch = ring && far > 6 && !idle && !this.pinning && !(S.spotBehind && this.inTheWay) /* First out of the hangar. */ ? { x: ring.x, z: ring.z } : null;
    const goal = ring ?? z, at = S.project(goal.x, 0, goal.z), seen = at.front && at.x > left && at.x < right && at.y > top - (wide ? 120 : 40) && at.y < low + 30;
    box.hidden = idle || this.pinning || !!this.turn && !w.hooked || this.level.id === 'hookup' || this.snow.plowing && !rest || (ring ? far < 6 : out <= 0) || seen; if (!box.hidden) { const e = rim(goal); text(box, 'span', ring ? `${next!.spec.name.replace(/^(Beechcraft|Cessna|Pilatus|Piaggio|Bombardier) /, '')} ${Math.round(far)} m` : `${rest ? 'Next strip' : hall && z !== this.level.job?.box ? 'Hangar' : this.level.zone.ties ? 'Tie-downs' : 'Box'}${this.school.task ? '' : ` ${out < 1 ? '< 1' : Math.round(out)} m`}`); box.querySelector('svg')!.style.transform = `rotate(${e.a}rad)`; put(box, e.x, e.y); }
    gap.hidden = idle || !g; if (!g) return; const m = { x: (g.from.x + g.to.x) / 2, y: (g.from.y + g.to.y) / 2, z: (g.from.z + g.to.z) / 2 }, q = S.project(m.x, m.y, m.z), here = q.front && q.x > left && q.x < right && q.y > top && q.y < low, e = here ? null : rim(m), h = w.hooked, over = this.stacked(g);
    gap.className = `tagged${over ? '' : g.distance < 0.5 ? ' bad' : g.distance < 1.2 ? ' warn' : ''}`; text(gap, 'b', `${Math.max(0, g.distance).toFixed(1)} m`, over ? over > 0 ? 'above' : 'below' : here ? '' : h ? this.side(g.a === h.aircraft.id ? g.partA : g.partB, h.end) : g.partB); put(gap, e ? e.x : q.x, e ? e.y + (box.hidden ? 0 : 44) : q.y - 30);
  }
  /** Where the card of somebody who is talking begins, so that no tag lies over the words. Measured only when what is said or the screen changes. */
  private voiceTop() {
    const e = $('radio'); if (!e.classList.contains('on') || e.classList.contains('hold') || this.paused) return Infinity;
    const key = `${e.textContent}|${innerWidth}|${innerHeight}`; if (this.voice.key !== key) this.voice = { key, top: e.getBoundingClientRect().top - 6 }; return this.voice.top;
  }
  /** Where the sign with the next step ends: two lines of it reach further down than one. Measured only when it changes. */
  private signEnd() { const e = $('goal'), key = `${this.saying}|${$('tow').hidden}|${$('toast').className}|${$('toast').textContent}|${innerWidth}|${innerHeight}`; if (this.sign.key !== key) this.sign = { key, end: ($('toast').classList.contains('on') ? $('toast') : e).getBoundingClientRect().bottom }; return this.saying || $('toast').classList.contains('on') ? this.sign.end : 0; }
  private sign = { key: '', end: 0 };
  private voice = { key: '', top: Infinity };
  /** Upright, the gear and Stop buttons stand higher than the rest on the right: tags stay left of them. */
  private get lever() { const key = `${innerWidth}|${innerHeight}`; if (this.leverAt.key !== key) { const q = $('gear').getBoundingClientRect(), b = $('brake').getBoundingClientRect(); if (q.width) this.leverAt = { key, top: q.top - 8, left: (b.width ? b : q).left - 8 }; } return this.leverAt; }
  private leverAt = { key: '', top: Infinity, left: Infinity };
  /** One above the other: how far, or 0 when they are side by side. That gap does not close by driving on, and seen from the top it looks like a crash. */
  private stacked(c: Clearance) { const d = c.from.y - c.to.y; return c.distance > 0.1 && Math.abs(d) > 0.85 * c.distance ? d : 0; }
  /** The tightest gap, while it is worth watching. */ private nearest: Clearance | null = null; private sizes = new Map<string, { key: string; wh: [number, number] }>(); /** Aircraft put away so far. */ private parked = 0;
  /** What the hands do now, for a machine that is not the tug. */
  private hands() { const k = this.keys, on = (...c: string[]) => c.some(x => k.has(x)) ? 1 : 0, gentle = on('ShiftLeft', 'ShiftRight') ? 0.35 : 1; return { steer: this.pad.steer || (on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight')) * gentle, drive: this.pad.drive || (on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown')) * gentle, brake: this.pad.brake || !!on('Space'), strength: this.strength }; }
  /** The turnaround is over: show its own result. */
  ended(verdict: string, rows: [string, string, boolean?][]) {
    /* The best sheet so far, for the menu. One more than its marks, so that a sheet without any counts too. */ const marks = parseInt(rows[0]?.[1] ?? ''); if (marks >= 0) try { const d = saved(); d[TURN.id] = Math.max(d[TURN.id] ?? 0, marks + 1); localStorage.setItem('tarmac-done', JSON.stringify(d)); } catch { /* private mode */ }
    this.over(); $('verdict').textContent = verdict; this.results(rows.slice(0, 2).map(r => [r[0], r[1]]), [], rows.slice(2)); this.cast.end(null, $('resultsaid')); $('next').hidden = true; this.scene.rider(false); this.face(true); this.showResult();
  }
  private closest() { let b: Towbar | null = null, d = 14; for (const q of this.world.bars.values()) { if (q.stowed) continue; const e = q.eye, t = this.world.tug.body.pos, m = Math.hypot(e.x - t.x, e.z - t.z); if (m < d) { d = m; b = q; } } return b; }
  /** Seconds that the lever has been on with the tug standing still, and what the rig ran into last, with where the tug stood then. */ private stood_ = 0; private against: { what: string; x: number; z: number } | null = null;
  /** The lever never goes silent: when the tug does not move, say what holds it and which way is out. */
  /** Seconds that the crew keeps its hands off the brakes: the airplane pushes a sliding tug round, and braking for the driver would only push it further. Not when the driver backs against the way it goes. */ private letBe = 0;
  private skids(dt: number, h: Towbar | null, raw: number) { const t = this.world.tug; if (!h || h.aligning || raw * t.forwardSpeed < 0) return !!(this.letBe = 0); this.letBe = t.sliding > 0.3 && Math.abs(t.forwardSpeed) > 0.15 ? 1.5 : Math.max(0, this.letBe - dt); return this.letBe > 0; }
  /** What a slide needs from the driver, once a job each: the way out is never the one that a boot takes by itself. */ private slid = { of: null as TowWorld | null, locked: 0, spun: 0 };
  private slides(dt: number) {
    const t = this.world.tug, s = this.slid; if (s.of !== this.world) { s.of = this.world; s.locked = s.spun = 0; } if (this.done || this.snow.plowing) return;
    if (s.locked < 0.35) { s.locked = t.locked ? s.locked + dt : 0; if (s.locked >= 0.35) this.toast(this.world.hooked ? 'The wheels are locked, and the airplane pushes the tug round. Let go of the brake and drive on gently.' : 'The wheels are locked and the tug slides. Let go of the brake to steer again.', 5); }
    if (s.spun < 1.2) { s.spun = t.spinning && t.sliding > 0.6 && /* At a light lever that moves it along there is nothing to do. */ (Math.abs(t.throttle) > 0.5 || Math.abs(t.forwardSpeed) < 0.4) ? s.spun + dt : 0; if (s.spun >= 1.2) this.toast('The wheels spin. Ease off the lever and they hold again.', 4); }
  }
  private stuck(dt: number, raw: number, h: Towbar | null, call: CrewCall | null) {
    const t = this.world.tug, p = t.body.pos, q = this.against; if (q && Math.hypot(p.x - q.x, p.z - q.z) > 0.6) this.against = null;
    if (Math.abs(raw) < 0.25 || Math.abs(t.forwardSpeed) > (this.against ? 0.12 : 0.04) || t.brake > 0.05 && !call?.stop || this.life.off || h?.aligning || this.school.task || this.snow.plowing) { this.stood_ = 0; return; }
    const was = this.stood_; this.stood_ += dt; if (was < 2 && this.stood_ >= 2 || was < 8 && this.stood_ >= 8) { const why = this.holding(raw, h, call); if (why) this.toast(why, 5, true, false, () => Math.abs(t.forwardSpeed) > 0.1); }
  }
  private holding(raw: number, h: Towbar | null, call: CrewCall | null) {
    const back = raw > 0 ? 'Reverse' : 'Go forward', r = h ? null : this.near?.closestRing; if (h?.aircraft.parkingBrake) return `The aircraft brakes are still on. Tap ${$('brakes').textContent}.`;
    if (r && raw * r.end > 0 && (this.bumped || this.near!.touching)) return `You are up against the towbar. ${back} a little.`;
    if (call?.stop && call.out) return `The crew holds the tug. ${this.wayOut(call)}`; if (this.against) return `The ${this.against.what.replace(/^the /, '')} is in the way. ${back}${h ? ' with small turns of the wheel' : ''}.`; return null;
  }
  /** Why the crew holds the tug, said for a moment in front of the way out. */ private wrong = { text: '', until: -1 };
  private input(dt: number) {
    const k = this.keys, t = this.world.tug, on = (...c: string[]) => c.some(x => k.has(x)) ? 1 : 0, kd = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), ks = on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight');
    if (this.snow.plowing) { this.snow.drive(dt, this.pad.drive || kd, this.pad.steer || ks, this.pad.brake || k.has('Space'), this.strength); return; }
    // Nosing up to the bar: the driver rides the pedal, and lifts off when the bar is hit.
    const nosing = this.precise && !this.world.hooked && this.near ? this.near.closestRing : null, slow = !!nosing && nosing.off < 1.3;
    const gentle = on('ShiftLeft', 'ShiftRight') ? 0.35 : 1;
    const h = this.world.hooked, held = !!h?.aircraft.parkingBrake, raw = this.pad.drive || kd * gentle, turn = this.pad.steer || ks * gentle, ask = this.bumped && raw * (nosing?.end ?? 1) > 0 ? 0 : raw, call = this.call = h && !h.aligning ? this.riding ? this.easeOnly(this.crew.watch(h, dt, ask, turn)) : this.crew.watch(h, dt, ask, turn) : null, loose = this.skids(dt, h, raw), goal = this.engine(dt, raw, h, call, nosing?.off ?? 9) ? 0 : held ? clamp(ask, -0.3, 0.3) : call?.stop && !loose ? 0 : ask;
    this.hand.move(raw, this.world.time); if (Math.abs(raw) < 0.02 || raw * (nosing?.end ?? 1) < 0) this.bumped = false;
    if (this.steered && h && !call?.steers && !call?.out) this.toast(this.isPush ? 'The tug is straight again.' : `Straight again. ${h.end === 1 ? 'Reverse' : 'Drive on'}, with small turns of the wheel.`, 3); this.steered = !!call?.steers;
    this.crewWork(dt, ask);
    if (call?.say) { this.sound.shout(); /* What is wrong and the way out share the sign at the top. A message there would hide the way out. */ this.wrong = { text: call.say, until: this.world.time + 5 }; if (performance.now() > this.keepUntil) $('toast').classList.remove('on'); }
    if (Math.abs(raw) < 0.02) this.told = false; /* Not to a thumb that is still on the lever from lining up. */ if (held && Math.abs(ask) > 0.05 && !this.told && performance.now() > this.watchPin + 1500) { this.told = true; const b = $('brakes'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); this.toast('The aircraft brakes are still on.', 3, true, false, () => !this.world.hooked?.aircraft.parkingBrake); }
    if (Math.abs(goal) > Math.abs(t.throttle) + 0.01) this.gaveAt = this.world.time; const v = t.forwardSpeed, over = !!call && Math.abs(v) > call.cap + 0.12, back = ask * v < 0 && Math.abs(v) > 0.15;
    // Over the crew's speed the tug brakes itself, and for a stop a little harder.
    drive(t, dt, { drive: goal, steer: call?.help ? call.wheel : turn, brake: !!this.pad.brake || k.has('Space') }, { strength: this.strength, towing: !!h, limit: call && call.cap < t.spec.maxSpeed ? (loose ? Math.max(call.cap, 1.2) : call.cap) : slow ? nosing!.off < 0.2 ? 0.15 : 0.36 : t.spec.maxSpeed, check: loose && !this.life.off ? 0 : call?.stop || this.life.off ? 0.35 : over || back ? 0.14 : 0 }); this.stuck(dt, raw, h, call);
  }
  /** The burgundy tug's moods. The other two always run. */ readonly life = new EngineLife(); private puffAt = 0; /** The light explains itself in words twice, and after that it is on its own. */ private hints = 2;
  /** Follow the engine for a moment, and tell the driver what it is up to. True while there is no pull. */
  private engine(dt: number, ask: number, h: Towbar | null, call: CrewCall | null, near: number) {
    const e = this.life, t = this.world.tug, news = e.update(this.done ? 0 : dt, { ask, pace: Math.abs(t.forwardSpeed) / Math.max(0.1, t.gearSpeed), towing: !!h && !h.aircraft.parkingBrake, heavy: h ? h.aircraft.mass / t.mass : 0, busy: near < 3 || !!h?.aligning || !!call?.stop || !!call?.out });
    if (news === 'cough' || news === 'died') this.cast.cue(news); if (news === 'cough') { this.puffAt = 0; if (this.hints-- > 0) this.toast(e.cause === 'idle' ? 'The engine light is blinking: too long at idle. Drive a little.' : e.cause === 'haul' ? 'The engine light is blinking: it is too hot. Let go of the lever for a moment.' : 'The engine light is blinking: too much strain. Ease off the lever.', 5, true); }
    if (news === 'saved') this.toast('Saved it. The engine is running again.', 2.5);
    if (news === 'died') { trouble.step('engine died'); /* The words below come first, and the reminder after them. */ this.fresh('engine off', 6); this.stats.stalls = (this.stats.stalls ?? 0) + 1; this.sound.dies(); this.scene.flinch(); this.scene.puff(1, 1.7); this.scene.puff(0.2, 1.3); this.toast(LAST_WORDS[(this.stats.stalls - 1) % LAST_WORDS.length], 4, true); }
    if (news === 'started') { trouble.step('engine started'); this.sound.clunk(0.2); for (let i = 0; i < 3; i++) this.scene.puff(0.8, 1.2); }
    if (e.state === 'cough' && (this.puffAt -= dt) < 0) { this.puffAt = 0.45 + Math.random() * 0.5; this.sound.cough(); this.scene.puff(0.9); this.scene.puff(0.6, 0.7); }
    this.scene.shake = e.state === 'cough' ? 1 : e.state === 'cranking' ? 0.7 : 0; if (e.state === 'dead' && Math.abs(ask) > 0.05 && this.fresh('engine off', 6)) this.toast('The engine is off.', 2, true, false, () => this.life.state !== 'dead');
    return e.off;
  }
  /** Turn the key. */
  private ignite() { if (this.paused || !this.life.start()) return; this.sound.crank(); }
  private showEngine(dt: number, now: number) { if (this.snow.plowing) { $('mil').hidden = $('ignite').hidden = true; this.scene.shake = 0; this.scene.dash(dt, { rpm: this.world.tug.rpm, heat: 0.4, warn: false }); return; } const e = this.life, lit = e.light(now), m = $('mil'); m.hidden = !e.warning || this.done || this.paused; m.classList.toggle('lit', lit); this.scene.dash(dt, { rpm: e.off ? 0 : this.world.tug.rpm, heat: e.heat, warn: lit }); const s = this.life.state, b = $<HTMLButtonElement>('ignite'), on = this.life.off && !this.done; b.hidden = !on; b.className = 'now'; b.disabled = s === 'cranking'; b.textContent = s === 'cranking' ? 'Starting' : 'Start engine'; }
  /** True at most once every `s` seconds for each key, so a warning is not repeated while nothing has changed. */
  private fresh(key: string, s = 20) { const now = performance.now(); if (now < (this.hushed.get(key) ?? 0)) return false; this.hushed.set(key, now + s * 1000); return true; }
  /** Times the player has been told what a slam is. */ private taught = 0; private slamAt = -9; /** When the lever last asked for more. */ private gaveAt = -9; private hand = new LeverHand();
  /** The slack ran out. Everything here follows from the speed at which the rings met, and the load on the pin is in the physics already. */
  private slam(id: string, v: number, pull: boolean) {
    const b = this.world.bars.get(id); if (!b) return; this.sound.clang(v, b.spec.length); this.scene.jolt(id, v, pull); /* A thumb that just comes off the lever rolls to a stop, and the airplane catches up with a clunk. That is how everybody stops. */ const coasts = this.hand.coming(this.world.time) && !this.pad.brake && !this.keys.size && !(this.world.time - this.changedDown < 3); if (v < (coasts ? COASTING : HARD) || this.world.time - this.slamAt < 0.5) return; /* Nobody grades the power cart. */ if (this.turn && id !== 'ship') return; this.slamAt = this.world.time; this.stats.slams = (this.stats.slams ?? 0) + 1; this.scene.flinch();
    try { navigator.vibrate?.(Math.round(20 + 160 * v)); } catch { /* not allowed here */ }
    const t = this.world.tug, since = this.world.time - this.changedDown, geared = since >= 0 && since < 3, pushed = this.pad.drive || (['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].some(k => this.keys.has(k)) ? 1 : 0); /* Letting go is a jerk too, and then the advice would be the wrong way round. */
    if (this.taught < 2 && Math.abs(pushed) >= Math.abs(t.throttle) - 0.05 && Math.abs(t.throttle) > 0.05 && /* Nothing to say about the lever when it has not been going on. */ (geared || this.world.time - this.gaveAt < 1.5) && !this.pad.brake && !this.keys.has('Space')) { this.taught++; this.toast(geared ? 'That was a hard jerk on the bar. Slow down before you change to a lower gear.' : `That was a hard jerk on the bar. ${this.pad.drive ? 'Ease the lever on' : 'Hold Shift, which is gentle,'} until the airplane moves with you. Then faster.`, 4, true); } else if (this.fresh('slam', 6)) this.toast('Hard hit on the bar.', 2); /* It goes on the card, so it is said when it happens. */
  }
  private event(e: WorldEvent) {
    this.cast.event(e, RAM);
    if (e.type === 'contact' || e.type === 'pin-axial' || e.type === 'pin-turn' || (e.type === 'bar-bump' && e.value > 0.02)) this.scene.flinch();
    if (e.type === 'contact') {
      const key = [e.a, e.b].sort().join(), now = this.world.time, last = this.touched.get(key) ?? -9; this.touched.set(key, now); if (now - last < 2) return;
      if (this.snow.plowing && (e.a === 'building' || e.b === 'building')) { const t = this.world.tug, ahead = Math.sin(t.body.yaw) > 0; /* It stands north of the job. */ if (t.throttle * (ahead ? 1 : -1) < -0.05) return; this.sound.thud(e.speed); this.toast(ahead ? 'That is the building. Back up.' : 'That is the building behind you. Go forward.', 3); return; }
      this.stats.touches++; let bill = 0; for (const id of [e.a, e.b]) { const q = this.world.aircraft.find(p => p.id === id); if (q) bill += repair(q.spec.group, e.speed); } this.stats.bill += bill; this.sound.thud(e.speed); { const mine = [e.a, e.b].find(id => id === 'tug' || id === this.world.hooked?.aircraft.id), it = mine === e.a ? e.b : e.a, p = this.world.tug.body.pos; if (mine) this.against = { what: nameOf(this.world, it), x: p.x, z: p.z }; } const [a, b] = e.a === 'tug' ? [e.b, e.a] : [e.a, e.b], part = e.a === 'tug' ? e.partB : e.partA; const h = this.world.hooked, own = h?.aircraft.id === a ? this.side(part, h.end) : part; this.hit = { t: now, text: `Contact: ${nameOf(this.world, a)}${part === a ? '' : `, ${own},`} touched ${nameOf(this.world, b)}${b === 'tug' || !this.world.aircraft.some(q => q.id === b) ? '' : ' ' + (e.a === 'tug' ? e.partA : e.partB)}${this.level.stack && bill ? `. Repair ${money(bill)}` : ''}${this.riding && this.walkers.walkers.some(q => q.signal === 'stop' && q.held > 0.6) ? '. They were signalling stop.' : ''}` }; const cut = now >= this.cut.t && now - this.cut.t < 1.5 ? this.cut.text : ''; this.toast(cut ? `${this.hit.text.replace(/\.?$/, '.')} ${cut}` : this.hit.text, cut ? 8 : 4, true, !!cut);
    } else if (e.type === 'clunk') this.slam(e.aircraft, e.value, e.pull);
    else if (e.type === 'bar-bump') { this.bumped = true; this.sound.clunk(0.2 + Math.min(2, e.value * 2)); if (e.value > RAM) {
        this.stats.rams++; const left = 3 - this.stats.rams, game = this.pinning && !this.done;
        if (game && left <= 0) { this.sentHome(); return; }
        this.toast(`You rammed the bar at ${(e.value * 3.6).toFixed(1)} km/h. Line up again, slower.${game ? ` ${left} more and you are sent home.` : ''}`, 5, true);
      } else if (e.value > 0.02 && !(this.left && this.left === this.near?.aircraft.id)) { this.stats.bumps++; this.stats.time += 5; this.toast('You touched the bar. 5 seconds added. Back up and line up again.', 3, true); }
    }
    else if (e.type === 'pin-axial') { this.stats.pins++; this.sound.snap(); this.snapped(this.why(e) + this.after(e.aircraft)); }
    else if (e.type === 'pin-turn') { this.stats.pins++; this.sound.snap(); this.snapped(`The towbar broke: it was turned past its limit.${this.after(e.aircraft)}`); }
    else if (e.type === 'oversteer') { /* A plane that rolls free swings its own nose wheel. Nobody is towing it. Nor is it the driver's doing when the bar settles as the pin goes in. */ if (this.world.hooked?.aircraft.id !== e.aircraft || performance.now() < this.watchPin) return; this.stats.limits++; if (this.fresh('limit')) this.toast(`Tow limit exceeded on the ${nameOf(this.world, e.aircraft)}`, 4, true); }
    else if (e.type === 'jackknife') { if (this.fresh('fold')) this.toast('Jackknifed. Drive the other way to straighten.', 3, true); }
    else if (e.type === 'tail-tip') { this.stats.tips++; if (this.fresh('tip')) this.toast('Nose wheel off the ground. Too much pull for this aircraft.', 4, true); }
  }
  /** What to do after a pin has gone. An aircraft with its brakes off comes first. */
  /** The bar gave way. A plane that ran into something often breaks the bolt in the same moment: then the touch, and its bill, come first. */
  private hit = { t: -9, text: '' }; private cut = { t: -9, text: '' };
  private snapped(text: string) { const now = this.world.time; this.cut = { t: now, text }; this.toast(now - this.hit.t >= 0 && now - this.hit.t < 1.5 ? `${this.hit.text.replace(/\.?$/, '.')} ${text}` : text, 8, true, true); }
  private after(id: string) { return this.world.aircraft.find(a => a.id === id)?.parkingBrake === false ? ' The aircraft is loose: set its brakes, then hook up again.' : ' Line up and hook up again.'; }
  private why(e: Extract<WorldEvent, { type: 'pin-axial' | 'pin-turn' }>) {
    const g = this.world.tug.lever;
    if (e.cause === 'aircraft-brakes') return 'The weak bolt in the towbar broke: the airplane\'s brakes were still on.';
    if (e.cause === 'tug-braked') return 'The weak bolt in the towbar broke: the tug braked hard and the aircraft kept rolling. Slow down earlier.';
    if (e.cause === 'swing') return 'The weak bolt in the towbar broke: the tug swung round too fast and wrenched the bar sideways. Slow down before you turn.';
    if (e.cause === 'snatch') return `The weak bolt in the towbar broke: the bar was jerked at ${(e.closing * 3.6).toFixed(1)} km/h. Start slower.`;
    if (this.against) return `The weak bolt in the towbar broke: you were up against ${this.against.what} and could go no further.`;
    return `The weak bolt in the towbar broke: too much ${g === 1 ? 'pull in first' : g === 'R' ? 'pull in reverse' : `load in gear ${g}`}. Use less lever${g === 1 || g === 2 ? ' or a higher gear' : ''}.`;
  }
  /** The day the driver was last told that the light is going. */ private duskDay = -1;
  /** Says once a day, some two minutes of play ahead, that it will get dark. */
  private watchLight() {
    const w = this.weather, left = w.light; if (left === null || w.rate <= 0 || this.paused || this.done || this.duskDay === w.air.day || left > Math.max(20, 110 * w.rate) || performance.now() < this.toastAt) return;
    this.duskDay = w.air.day; this.toast(`The light is going. Dark in about ${Math.max(5, Math.round(left / 5) * 5)} minutes on the clock.`, 5);
  }
  private dropToast() { this.toastAt = this.keepUntil = 0; this.obeyed = null; $('toast').classList.remove('on'); }
  private slowTick() {
    if (this.obeyed && performance.now() - this.toastFrom > 700 && this.obeyed()) this.dropToast();
    this.sky.roll(this.world.tug.forwardSpeed); this.watchLight();
    { const p = this.world.tug.body.pos, a = this.near?.aircraft.body.pos; if (!Number.isFinite(p.x + p.y + p.z + (a ? a.x + a.y + a.z : 0))) throw new Error('The physics lost track of the tug or the aircraft'); }
    this.sky.tick(); if (this.turn?.away) { this.scene.free = this.clear(); this.scene.close = null; this.scene.setGap(null); this.nearest = null; this.saying = ''; return; } if (this.snow.on) { this.world.surface = this.snow.ramp!.surface; const t = this.paused ? null : this.snow.hint(); if (t) this.toast(t, 5); } else if (this.grip && !this.turn) { this.world.surface = this.ground(); if ((this.lying.layer || this.world.surface.mu < SLICK) && this.warned !== this.world && this.playing && Math.abs(this.world.tug.forwardSpeed) > (this.lying.layer ? 0.6 : 0.3)) { this.warned = this.world; this.toast(`${this.lying.layer ? 'Snow on the ramp' : 'The ground is icy'}. The tyres slide, so drive slowly and brake early.`, 4); } } if (this.snow.plowing) { this.plowTick(); return; }
    const w = this.world, L = this.level, h = w.hooked; const c: Clearance | null = h ? w.clearance(h.aircraft, 6) : null;
    if (h) { if (c) this.stats.minGap = Math.min(this.stats.minGap, Math.max(0, c.distance)); if (c && c.distance < 0.6 && h.aircraft.speed > 0.05) this.cast.cue('tight', 'tight'); } this.scene.setGap(this.riding ? null : c); this.nearest = c && !this.riding && c.distance < 3 ? c : null; if (c && c.distance < 1.2 && !this.stacked(c) && !this.riding && !this.paused && h && h.aircraft.speed > 0.05 && w.tug.forwardSpeed > 0.05 /* Never while backing up. */) this.sound.beep(c.distance);
    this.faceAbout(); let n = 0, parked = 0; const movers = this.movers; for (const a of movers) { if (this.placed(a)) { n++; if (a.parkingBrake && h?.aircraft !== a) parked++; if (!this.inside.has(a.id)) { this.inside.add(a.id); this.cast.cue('inside', `in ${a.id}`); } } else this.inside.delete(a.id); }
    if (L.stack && !this.paused && !this.done) this.keepPlace(parked, movers.length);
    if (h && !this.paused) this.hangar.watch(h.aircraft); this.hangar.show(this.done); this.scene.setZone(n === movers.length); if (L.stack && parked !== this.parked) { this.parked = parked; if (parked && parked < movers.length) this.toast(`${parked} of ${movers.length} in${this.stats.bill ? `, ${money(this.stats.bill)} damage` : ''}.`, 3); } this.steerTip(0.16); { const step = this.turn?.elsewhere ? '' : this.nextStep(n); this.say(step); $('door').classList.toggle('now', step.includes('Tap Open door')); }
    if (h && !this.pinning && h.aircraft.speed > 0.1) { this.towed.add(h.aircraft.id); if (L.job && !this.untouched(h.aircraft)) this.shifted.add(h.aircraft.id); }
    if (this.calm && !this.shown && h && h.aircraft.speed > 0.4) { this.shown = true; this.toast('The yellow outline shows where the airplane is going. Steer that into the box.', 5); }
    this.scene.free = this.clear(); const b = this.near, loose = this.runaway; if (loose && loose !== this.riding && this.fresh(`loose ${loose.id}`, 12)) { this.cast.cue('loose'); this.sound.shout(); if (performance.now() > this.keepUntil) this.toast(`The ${loose.spec.name} is rolling with its brakes off.`, 5, true, false, () => !this.runaway); }
    if (h) this.strayed = false; else if (this.near && this.near.closestRing.off > 0.5) this.strayed = true;
    if (this.left && (h || !this.near || this.near.aircraft.id !== this.left || this.near.closestRing.off > 3)) this.left = '';
    const by = !this.left && (!h || performance.now() < this.watchPin) && this.precise && this.near && this.near.closestRing.off < 2.8 ? this.near : null; if (!by) this.away = false; this.scene.close = this.overview > 0 || this.away && this.scene.view !== 'pov' ? null : by; this.showView();
    this.offer(this.braked.aircraft ?? undefined, !!loose && loose !== this.riding);
    if (this.level.id !== 'hookup' && !this.turn && !this.done && (h && L.stack ? n === movers.length && movers.every(a => a.parkingBrake) && h.aircraft.speed < 0.05 : parked === movers.length && !h) && Math.abs(w.tug.forwardSpeed) < 6) { const m = this.missing; if (!m) { /* The last one is in: nothing is left to do with the bar. */ if (h) w.unhook(); this.finish(); } else if (m !== this.reminded) { this.reminded = m; this.toast(m, 6, false, true, () => Math.abs(w.tug.forwardSpeed) > 0.4); } }
  }
  /** The words and buttons while the player drives the snow plow. */
  private plowTick() {
    const s = this.snow, n = s.strip(); if (n) { this.toast(n, 2.2); this.sound.clunk(0.05); } s.fromAbove(this.scene.view === 'top'); this.say(s.advice()); this.scene.setGap(null); this.nearest = null; this.scene.free = this.clear(); this.scene.close = null; this.showView(); this.offer(undefined, false);
  }
  /** In the snow blower, between the plow and the tug. */ private blower: BlowerCab | null = null;
  /** The plow has left a wall of snow: open it with the snow blower. */
  private async toBlower() {
    if (this.loading || this.blower) return; this.loading = true; let Cab: typeof BlowerCab; try { Cab = (await import('../snow/blower-cab.ts')).BlowerCab; } finally { this.loading = false; } trouble.step('out of the plow, into the snow blower'); this.pad.drive = this.pad.steer = 0; const s = this.snow, site = s.blowing(); this.scene.update(0, performance.now() / 1000, this.near); this.sound.plow(0, 0, 0); $('box').hidden = true; $('toast').classList.remove('on');
    this.blower = new Cab(this.scene, this.sound, s.layer!, site, () => { const b = this.blower; if (!b) return; s.blown = { kg: b.rules.tally.dump, sec: b.rules.time, share: b.rules.cleared }; this.stats.time += b.rules.time; this.stats.touches += b.rules.tally.bumps; b.dispose(); this.blower = null; void this.toTug(); }, () => this.menu(true));
  }
  /** Until when a second tap means it. */ private meant = 0;
  /** The ramp is clear enough: from the plow into the tug, with the bar already on. */
  private async toTug() {
    if (this.loading) return; this.loading = true; trouble.step('out of the plow, into the tug');
    try { const L = this.level, v = this.scene.view; this.pad.drive = this.pad.steer = 0; this.snow.swap(this.world); this.scene.spot = L.zone; this.snow.prepare(this.scene); this.scene.load(this.world, L.zone, this.ghosts(), L.site); this.snow.show(this.scene); this.scene.view = v; if (L.snow?.wall) { /* Look further ahead, at the gap. */ this.scene.view = 'chase'; this.scene.orbit = { az: 0, el: -0.26, zoom: 1.15 }; } this.scene.showPlan = !!L.parked; await this.scene.warm(); $('brakes').classList.remove('go'); this.touched.clear(); this.last = 0; this.life.reset(this.style === 'burgundy' && !this.school.task && moody(saved())); this.showGear(); this.slowTick(); this.toast(`Now the tug. The bar is on. ${this.snow.job?.wall ? "Hold Forward, through the gap. Red snow is higher than the wings." : "Hold Reverse to pull."} ${this.snow.enough ? 'Take it to the box.' : 'There is still snow in the way, so go easy.'}`, 6); } finally { this.loading = false; }
  }
  /** On foot from the tug to the plow, or back. Both stay as they were left. */
  async trade() {
    if (this.loading || !this.snow.on) return; this.loading = true; const s = this.snow; trouble.step(s.plowing ? 'on foot from the plow to the tug' : 'on foot from the tug to the plow');
    try { const L = this.level, v = this.scene.view; this.pad.drive = this.pad.steer = 0; s.trade(this.world); this.scene.spot = s.plowing ? null : L.zone; s.prepare(this.scene); this.scene.load(this.world, L.zone, this.ghosts(), L.site); s.show(this.scene); this.scene.view = v; this.scene.showPlan = !s.plowing && !!L.parked; await this.scene.warm(); $('brakes').classList.remove('go'); this.touched.clear(); this.inside.clear(); this.last = 0; this.life.reset(false); this.showGear(); this.slowTick(); const h = this.world.hooked;
      this.toast(s.plowing ? `Back on the plow. ${s.percent}% is clear.` : h ? `On the tug, and the bar is on. ${h.aircraft.parkingBrake ? 'The aircraft brakes are set.' : 'Hold Reverse to pull.'}` : 'On the tug. The bar is off.', 5); } finally { this.loading = false; }
  }
  /** Snow from the weather, where the job brings none of its own. */ private lying = new WeatherSnow();
  /** The job in which the driver has heard that it is slippery. */ private warned: TowWorld | null = null; private under = footing();
  /** The weather's snow around the player, and how it grips. */
  private lay() {
    const o = this.scene.airport.position, w = this.foot?.active ? this.foot.walk : null, g = this.guest, at = w?.active ? w.garage.driving?.at ?? w.at : null; /* Arrivals and the turnaround stay on one stand: there the snow lies still, and it is ready before anything rolls in. */ this.lying.update(this.scene, AIR.snowRamp, !this.snow.on && !this.blower && !this.school.task, g ? g.arrival.spot : this.turn ? { x: 0, z: 0 } : at ? { x: at.x + o.x, z: at.z + o.z } : this.world.tug.body.pos, AIR.snowDeep);
    if (this.lying.layer && this.grip) { if (g) g.world.surface = this.lying.surface; else if (this.turn) this.world.surface = this.lying.surface; }
    const S = this.snow.on ? this.snow.layer : this.lying.layer; /* What tyres find where somebody drives about. This is the only place that asks the snow, so another kind of snow can answer instead. */ const M = this.snow.on ? null : this.lying.model, on = S && (this.grip || this.snow.on) ? M ? /* Weather snow answers from the model that stands apart from the game. */ (x: number, z: number) => M.under(x + o.x, z + o.z) : (x: number, z: number) => (S.inside(x + o.x, z + o.z) ? S.read(x + o.x, z + o.z, this.under) : null) : null; ROAD.mu = on && ((x, z) => Math.max(0.15, on(x, z)?.mu ?? 0.34)); ROAD.drag = on && ((x, z) => on(x, z)?.rolling ?? 0.03);
  }
  /** Boots and wheels leave marks in the snow, whoever they belong to. */
  private marks(dt: number) {
    const s = this.snow.on ? this.snow : this.lying.layer ? this.lying : null; if (!s || this.blower || this.loading) return; const o = this.scene.airport.position, w = this.foot.active ? this.foot.walk : null, r = w?.active ? w.garage.driving : null, feet: Boot[] = this.cast.ramp.names.flatMap(n => this.cast.ramp.who(n)!.prints.map((f, i) => ({ key: `${n}${i}`, ...f }))); if (w?.active && !r && !w.room) feet.push({ key: 'walker', x: w.at.x + o.x, z: w.at.z + o.z }); const own = this.guest ?? this.turn; if (own) feet.push(...own.feet);
    /* The crew at the wings. */ if (this.riding && !own) this.walkers.walkers.forEach((q, i) => feet.push({ key: `wing${i}`, x: q.x, z: q.z }));
    const f = r && heading(r.at.yaw), k = r?.kind, wheels: Wheel[] = r && f && k ? k.axles.flatMap((a, i) => [-1, 1].map(s => ({ key: `${r.id}${i}${s}`, x: r.at.x + o.x + f.x * a - f.z * s * k.track / 2, z: r.at.z + o.z + f.z * a + f.x * s * k.track / 2, wide: r.style ? 0.24 : 0.2, load: r.style ? 9000 : r.id === 'wagon' ? 3800 : 1300, slip: w!.garage.slid?.[i * 2 + (s > 0 ? 1 : 0)], yaw: w!.garage.slid ? r.at.yaw + (i ? 0 : w!.garage.steer) : undefined }))) : []; if (s === this.lying) { if (!w) wheels.push(...rolling(this.guest?.world ?? this.world, dt)); this.lying.tread(dt, feet, wheels); if (!own) this.lying.coat(this.scene, this.world, dt, AIR.snow > 0.05); } else this.snow.tread(dt, feet, wheels, w?.active ? { x: (r ? r.at.x : w.at.x) + o.x, z: (r ? r.at.z : w.at.z) + o.z } : null);
  }
  /** Stuck in deep snow with the aircraft still short of the box. Once it is in, the brakes are what is needed and not the plow. */ private get bogged() { const h = this.world.hooked; return this.snow.stuck && !(h && this.inside.has(h.aircraft.id)); }
  /** Stuck in deep snow: the plow pulls the tug and the aircraft back out, and there is more to clear. */
  private async toPlow() {
    if (this.loading) return; this.loading = true; trouble.step('out of the stuck tug, back into the plow');
    try { const L = this.level; this.pad.drive = this.pad.steer = 0; this.snow.back(this.world); this.stats.time += RESCUE; this.scene.spot = null; this.snow.prepare(this.scene); this.scene.load(this.world, L.zone, this.ghosts(), L.site); this.snow.show(this.scene); await this.scene.warm(); $('brakes').classList.remove('go'); this.touched.clear(); this.inside.clear(); this.last = 0; this.life.reset(false); this.showGear(); this.slowTick(); this.toast(`The plow pulled you both back out. That took a minute. Clear the way first, then try again.`, 6); } finally { this.loading = false; }
  }
  /** What the tyres stand on under this weather. Under the hangar roof it stays dry. */
  private footing() { const a = AIR, dry = SURFACES.dry; const t = this.world.tug.body.pos; if (this.scene.covered(t.x, t.z)) return dry; const wet = Math.min(1, a.wet * 1.6), mu = Math.min(dry.mu + (SURFACES.wet.mu - dry.mu) * wet, dry.mu + (0.34 - dry.mu) * Math.min(1, a.snowRamp * 3), dry.mu + (0.2 - dry.mu) * Math.min(1, a.ice * 1.3)); return { id: mu < 0.3 ? 'ice' : mu < 0.7 ? 'wet' : 'dry', name: 'Weather', mu, rolling: dry.rolling + 0.012 * a.snowRamp }; }
  private bindSky() {
    const w = this.weather, box = (id: string) => $<HTMLInputElement>(id), note = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } }, read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
    let was = false, orbit = this.scene.orbit, due = 0; /* Dragging the hour changes the sky many times a second; the slow parts follow a few times a second. */ const follow = () => { due = 0; this.scene.refresh(); }; this.sky = new SkyPanel({ weather: w, ready: () => !this.loading, changed: () => { due ||= window.setTimeout(follow, 120); }, shown: on => { if (on) { was = this.paused; this.paused = true; orbit = this.scene.orbit; this.scene.orbit = { az: 0, el: 0, zoom: 1 }; if (this.carded) this.face(false); } else { this.scene.orbit = orbit; this.paused = was; this.last = 0; this.scene.gaze = null; if (this.carded) this.startCard(); } }, moved: r => { /* The horizon sits low in what the panel leaves free. */ const side = r.left > 40, w = side ? r.left : innerWidth, h = side || r.top < 40 ? innerHeight : r.top; this.scene.gaze = { x: 0, y: h * 0.3, w, h }; } }, $('skyat')); $('skyset').onclick = () => { $('close').click(); this.sky.open(true); };
    w.onStrike = (az, m, p) => { this.scene.strike(az, m, w.soft); this.sound.thunder(m, p); };
    const rate = $<HTMLSelectElement>('dayrate'); rate.value = [...rate.options].reduce((a, b) => (Math.abs(+b.value - w.rate) < Math.abs(+a.value - w.rate) ? b : a)).value; rate.onchange = () => { w.rate = +rate.value; };
    const auto = box('autosky'); auto.checked = w.auto; auto.onchange = () => { w.auto = auto.checked; };
    const grip = box('skygrip'); this.grip = grip.checked = (read('tarmac-grip') ?? '1') === '1' /* On, unless somebody has switched it off. */; grip.onchange = () => { this.grip = grip.checked; note('tarmac-grip', this.grip ? '1' : ''); $<HTMLSelectElement>('surface').value = this.surface; if (!this.snow.on) this.world.surface = this.ground(); };
    const soft = box('softsky'), s = read('tarmac-soft'); w.soft = soft.checked = s === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : s === '1'; soft.onchange = () => { w.soft = soft.checked; note('tarmac-soft', w.soft ? '1' : '0'); };
  }
  /** A part of the towed plane in the driver's words. The plane faces a tug hooked on by its front, so its left wing is on the driver's right. */
  private side(part: string, end: number) { const m = /^(left|right) (.+)$/.exec(part); return m ? `${m[2]} on your ${(m[1] === 'left') === (end === 1) ? 'right' : 'left'}` : part; }
  private sayAt = 0; private saying = '';
  /** Show the next step. Once a line without a number in it has been up for a while, it leaves the view alone. */
  private say(step: string) {
    const t = words(step), now = performance.now(), e = $('goal'); if (t !== this.saying) { this.saying = t; this.sayAt = now; if (t) e.textContent = t; }
    e.classList.toggle('rest', rests(t, (now - this.sayAt) / 1000, /* Who stops the plow wants to read. */ this.snow.plowing && Math.abs(this.world.tug.forwardSpeed) < 0.15 && Math.abs(this.world.tug.throttle) < 0.05 || !!this.runaway || this.life.off || !!this.school.task || !!this.tip?.pull || /* Nothing else tells why the job is not over. */ /(drive|get) your tug out/.test(t)));
  }
  private stillAt = 0; /** When each button last changed what it does. A tap right after that was meant for the old one. */ private swapped: Record<string, number> = {};
  /** Only the buttons that make sense at this moment, the expected one in cream. */
  private offer(a: Aircraft | undefined, loose: boolean) {
    const w = this.world, h = w.hooked, now = performance.now(), b = this.near;
    if (!h || h.aircraft.speed > 0.05 || Math.abs(w.tug.forwardSpeed) > 0.05 || Math.abs(w.tug.throttle) > 0.03) this.stillAt = now;
    const { hook, brakes } = offer({ done: this.done, card: !$('result').hidden, loose, ready: this.ready, off: this.life.off, hooked: h && { aligning: !!h.aligning, brakes: h.aircraft.parkingBrake, speed: h.aircraft.speed, home: this.inside.has(h.aircraft.id) && !this.blocks(h.aircraft) && !this.tip /* Inside the hangar, but not yet in its place. */ }, near: a?.parkingBrake ?? null, bar: this.left || !b || !(this.precise ? b.closestRing.opening > 0 : w.hookable) ? '' : !this.precise || this.sure ? 'fits' : 'close', still: (now - this.stillAt) / 1000, slope: !!w.slope, park: this.parks, crew: this.braked.person ? { state: this.rider.state, rolling: (this.riding?.speed ?? 0) > 0.08 } : null });
    const set = (id: string, state: string, text: string) => { const e = $<HTMLButtonElement>(id), hold = e.classList.contains('hold'), was = `${e.hidden}${e.textContent}`; e.hidden = !state && !hold; if (state) e.textContent = text; for (const c of ['now', 'alert']) e.classList.toggle(c, state === c); if (was !== `${e.hidden}${e.textContent}`) this.swapped[id] = now; };
    /* Being inside is not yet being there: as long as the words lead on to its place, the brakes are not the next step. */ const next = brakes === 'now' && !!h && !h.aircraft.parkingBrake && !!this.tip && !this.braked.person && this.berth || brakes === 'now' && this.turn?.tiedDown ? 'use' : brakes;
    /* For the style sheet: longer button words and orders in the plow. */ document.body.classList.toggle('plow', this.snow.plowing);
    if (this.snow.plowing) { const s = this.snow, d = s.digger!; set('hook', d.down || s.enough ? 'use' : 'now', d.down ? 'Blade up' : 'Blade down'); set('brakes', s.enough ? 'now' : 'use', s.walled ? 'Get in the blower' : 'Get in the tug'); return; }
    const inn = !!h && this.parks && hook === 'now' && !h.aircraft.parkingBrake; /* On the way to its place in the plan it may stop here, but need not. */ set('hook', inn && this.tip && this.berth ? 'use' : hook, this.ready ? this.onward : inn ? 'Park it here' : h ? w.slope && !h.aircraft.parkingBrake ? 'Hold to drop bar' : 'Drop bar' : this.precise ? 'Drop pin' : 'Hook up'); if (this.bogged) set('brakes', 'now', 'Back to the plow'); else set('brakes', next, this.braked.person ? CALL[this.rider.state] : a?.parkingBrake === false ? 'Set brakes' : 'Release brakes');
  }
  /** Stood in the hangar from the start, not moved yet, and hooked up because something behind it must come out. */ private blocks(a: Aircraft) { const J = this.level.job; return !!J?.hall && this.inside.has(a.id) && !J.out.includes(a.id) && this.untouched(a) && !this.shifted.has(a.id); }
  /** Filling a hangar: brakes on and bar off are one press, for the driver has more to fetch. */ private get parks() { return !!this.level.stack && !this.turn && !this.school.task; }
  /** The place to park is a hangar, not lines on the ramp. */ private get indoors() { const L = this.level; return !!L.stack || !!L.job?.hall || !!L.door; }
  /** Where the one aircraft goes, in a few words. */ private get goal() { const h = this.world.hooked; return !this.indoors || h && this.level.job?.out.includes(h.aircraft.id) ? 'Put it in the blue box.' : this.scene.spotBehind || h && this.pulled(h.aircraft) ? 'Pull it into the hangar.' : 'Push it into the hangar.'; }
  /** The one thing to do now. */
  private nextStep(inside: number) {
    const h = this.world.hooked, movers = this.movers, a = h?.aircraft;
    const loose = this.runaway; if (loose && loose === this.riding) return this.rider.state === 'off' ? 'It is rolling away. Call brakes!' : 'Brakes are coming on.'; if (loose) return `The ${loose.spec.name} is rolling. Tap Set brakes.`; if (this.life.off && !this.done) return this.life.state === 'dead' ? 'The engine died. Tap Start engine.' : 'Starting the engine.'; if (this.done) return 'Job done.'; if (this.turn?.hint) return this.turn.hint; if (this.ready && h) return `Hooked up. Tap ${this.onward}.`;
    if (!h && this.near && this.towed.has(this.near.aircraft.id) && !this.inside.has(this.near.aircraft.id) && this.near.aircraft.parkingBrake && this.near.closestRing.off < 0.3) { const off = this.offTies(this.near.aircraft); if (off) return `${off} Hook up again.`; const out = this.sticksOut(this.near.aircraft); if (out) return `Not all in the ${this.level.stack && !this.level.job?.out.includes(this.near.aircraft.id) ? 'hangar' : 'box'}: the ${out}. Hook up again.`; }
    if (!h && inside === movers.length && movers.every(q => q.parkingBrake)) return this.missing || 'All parked.';
    const out = this.goesOut; if (!h && out && this.near && this.near.aircraft !== out && this.towed.has(this.near.aircraft.id)) return this.near.aircraft.parkingBrake ? `Now the ${out.spec.name}.` : `Set the brakes on the ${this.near.aircraft.spec.name}.`;
    /* The first thing after a pull into the hangar. */ if (!h && this.level.stack && this.scene.spotBehind && this.inTheWay && (!this.near || this.near.aircraft.parkingBrake)) return 'Now drive your tug out, under the wing and outside the propeller.';
    // One that is parked where it belongs is finished, so nobody is sent back to it.
    const done = !h && !!this.near && this.towed.has(this.near.aircraft.id) && this.inside.has(this.near.aircraft.id) && this.near.aircraft.parkingBrake;
    const next = h ? null : this.nextUp, other = !!next && this.near?.aircraft.id !== next.id; if (next && other && !this.left && !(this.near && !done && !this.inside.has(this.near.aircraft.id) && this.near.closestRing.off < 6)) return `${inside ? `${inside} of ${movers.length} in. ` : ''}Next in your plan: the ${short(next)}, ${this.bearing(next)}.`;
    if (!h && this.precise && this.near && !this.left && !done) {
      if (this.sure) return this.school.again ?? 'The pin fits. Tap Drop pin.'; /* `ring` is told from where the tug's ring looks. The driver always looks over the front, so for the ring at the back it is the other way round. */ const r = this.near.closestRing, onward = (r.ahead > 0) === (r.end === 1), side = r.left * r.end > 0 ? 'left' : 'right', cm = (v: number) => r.off < 0.1 ? `${Math.round(Math.abs(v) * 1000)} mm` : Math.abs(v) < 0.995 ? `${Math.round(Math.abs(v) * 100)} cm` : `${Math.abs(v).toFixed(1)} m`;
      if (r.fits && !r.square) return 'You are coming in at an angle. Back up, and come in straight.'; if (r.fits && !r.still) return 'It fits. Stop there.';
      const coach = !(this.strayed && this.school.again) && this.school.coach(); if (coach) return coach; if (r.off > 0.8 && r.off < 10 && r.ahead > 0 && Math.abs(r.left) > r.ahead * 0.4) return `Towbar ${cm(r.left)} to your ${side}, a long way over. ${r.end === 1 ? 'Back up' : 'Drive forward'} a little, then line up with it.`; if (r.off < 10) return `${this.snow.on ? onward ? 'Drive forward' : 'Drive back' : onward ? 'Forward' : 'Back'} ${cm(r.ahead)}. ${Math.abs(r.left) > (r.off < 0.1 ? 0.004 : 0.01) ? `Towbar ${cm(r.left)} to your ${side}.` : 'In line with the towbar.'}${r.off < 0.1 && this.lessons.on ? ' Drop pin has to turn white first.' : ''}`;
    }
    if (a && this.riding === a) {
      const s = this.rider.state, where = this.indoors ? 'hangar' : 'box'; if (s === 'called' || s === 'braking') return 'Lift off the lever.'; if (s === 'letting go') return 'Brakes coming off.';
      const o = this.walkers.wayOut; if (o && s === 'off') return `${o.drive > 0 ? 'Forward' : 'Reverse'} ${o.steer ? `and steer ${o.steer > 0 ? 'left' : 'right'}` : 'with the wheel straight'} to straighten the bar.`;
      if (this.inside.has(a.id)) return s === 'set' ? 'Brakes set. Tap Drop bar.' : !this.level.stack && this.crooked(a) > STRAIGHT && a.speed < 0.15 ? `${this.indoors ? 'Inside' : 'In the box'}, but ${Math.round(this.crooked(a))}° crooked. Straighten it, or call brakes.` : 'All of it is in. Call brakes.';
      const out = this.pinning || a.speed > 0.15 || !this.moved.has(a.id) ? null : this.sticksOut(a); if (s === 'set') return out ? `Not all in the ${where}: the ${out}. Tap Release brakes.` : 'Tap Release brakes.';
      return this.hangar.advice(a) ?? (this.word || null) ?? (this.lead(a) ?? this.goal) + (out ? ` The ${out}.` : '');
    }
    if (a) {
      // The way out of a folded bar comes before everything else, wherever the aircraft stands.
      if (this.call?.out && !a.parkingBrake) return `${this.world.time < this.wrong.until ? `${this.wrong.text} ` : ''}${this.school.wayOut(this.call.out, this.call.wheel) ?? this.wayOut(this.call)}`;
      if (!a.parkingBrake && this.blocks(a)) return 'This one was inside already, but it is in the way.';
      if (this.level.zone.ties && this.inside.has(a.id)) return a.parkingBrake ? 'On its tie-downs, and straight. Tap Drop bar.' : a.speed > 0.15 ? 'Over its tie-downs. Stop there.' : 'On its tie-downs. Tap Set brakes.';
      if (this.inside.has(a.id)) return a.parkingBrake ? this.crooked(a) > STRAIGHT ? `Parked ${Math.round(this.crooked(a))}° crooked. Release the brakes to straighten it, or tap Drop bar.` : `${this.indoors ? 'Inside' : 'In the box'}. Tap Drop bar.` : a.speed > 0.15 ? this.level.stack && !this.level.job?.out.includes(a.id) ? this.berth ? this.word || `Inside. ${Coach.off(a.pose, this.berth).front.toFixed(1)} m more to its place in your plan.` : movers.length - inside > 0 ? 'Inside. Leave room for the next one.' : 'Inside. Stop where you like the spot.' : `${this.indoors ? 'Inside' : 'In the box'}. Let it stop.` : this.level.stack && !this.level.job?.out.includes(a.id) ? this.word || (this.berth ? `Inside. ${Coach.off(a.pose, this.berth).front.toFixed(1)} m more to its place in your plan.` : this.planned.some(q => q) ? 'In its place. Tap Park it here.' : 'Inside. Park it when you like the spot.') : !this.school.task && this.crooked(a) > STRAIGHT ? `${this.indoors ? 'Inside' : 'In the box'}, but ${Math.round(this.crooked(a))}° crooked. Straighten it, or tap Set brakes.` : `${this.indoors ? 'Inside' : 'In the box'}. Tap Set brakes.`;
      // Before the crew has to hold the tug: the bar folds slowly at first and then all at once.
      if (this.warns && !this.tip && this.world.tug.throttle * h!.end > 0.05 && this.tight(h!)) return 'The bar is folding. Go back a little to straighten it.';
      const next = this.behind(a); if (next) return !a.parkingBrake ? `Park it out of the way for the ${next.spec.name}. It comes back in later.` : this.towed.has(a.id) && !this.inside.has(a.id) ? `Drop the bar, then fetch the ${next.spec.name}.` : 'Tap Release brakes.';
      const off = !this.pinning && a.speed < 0.15 && this.towed.has(a.id) ? this.offTies(a) : null; if (off && !this.redo && tiesOf(this.level, a.spec.id, a.pose)!.worst !== 'ahead') this.redo = true; if (off && (a.parkingBrake || Math.abs(this.world.tug.throttle) < 0.05)) return a.parkingBrake ? `${off} Tap Release brakes.` : off;
      if (this.redo) { const t = tiesOf(this.level, a.spec.id, a.pose); if (!t || t.ok || t.ahead < -OUT || t.ahead > 3) this.redo = false; else return this.lead(a) ?? 'Pull it out again, slowly, with the wheel straight.'; }
      const short = this.pinning || a.speed > 0.15 || this.level.zone.ties ? null : this.sticksOut(a), where = this.indoors && !this.level.job?.out.includes(a.id) ? 'hangar' : 'box';
      if (a.parkingBrake) return this.school.coach() ?? (short && this.towed.has(a.id) ? `Not all in the ${where}: the ${short}. Tap Release brakes.` : 'Tap Release brakes.');
      /* Standing almost in its place: say what is still outside, or it looks parked and nobody knows why it does not count. */ const almost = short && a.speed < 0.05 && Math.abs(this.world.tug.throttle) < 0.05 && overhang(a.spec, a.pose, placeOf(this.level, a.id)) < 1.5 ? `Not all in the ${where}: the ${short}.` : null;
      return (this.school.task && this.word || null) ?? this.school.coach() ?? this.hangar.advice(a) ?? almost ?? (this.word || null) ?? (this.level.job?.hall && !this.level.job.out.includes(a.id) ? this.level.job.noHint && this.lessons.on && !this.towed.has(a.id) ? 'Get it into the hangar. No wheel hint here: find your own way in.' : 'Get it into the hangar.' : this.level.stack && !this.level.job ? this.lead(a) ?? (this.givenUp(a) ?? (this.planned.some(p => p) ? this.goal : `${this.goal} Tap Plan for help with the wheel.`)) : this.snow.on ? this.toBox(a) : this.lead(a) ?? (this.level.zone.ties ? 'Wings and tail over the three tie-downs.' : this.goal)) + (short && !almost ? ` The ${short}.` : '');
    }
    const open = movers.find(q => this.inside.has(q.id) && !q.parkingBrake); if (open) return `Set the brakes on the ${open.spec.name}.`;
    if (inside === movers.length) return this.missing || 'All parked.'; if (this.level.job && !this.stats.hooks && inside) return 'Choose which one to move first.';
    if (!h && !this.precise && this.near && !this.left && !done && !this.world.hookable) { const e = this.near.closestRing.end, gap = this.near.check(e).gap, way = e === 1 ? 'Reverse' : 'Go forward'; if (gap < 0 && gap > -1) return `Too close to the towbar. ${way} ${Math.max(5, Math.ceil(-gap * 20) * 5)} cm.`; }
    const ahead = this.fetchNext;
    return this.world.hookable && !this.left && !done ? 'Tap Hook up.' : next ? `Next in your plan: the ${short(next)}, ${this.bearing(next)}.` : ahead ? `Drive to the ${short(ahead)}, ${this.bearing(ahead)}.` : movers.length - inside === 1 ? `Drive to the ${movers.find(q => !this.inside.has(q.id))!.spec.name}.` : out && this.towed.size ? `Drive to the ${out.spec.name}.` : this.level.stack && inside ? `${inside} of ${movers.length} in. Fetch any plane that is still outside.` : this.near && !this.left && !done ? `Drive up to the ${short(this.near.aircraft)}.` : 'Drive to the next aircraft.';
  }
  /** The next aircraft to fetch by the hangar plan: the ones at the back go in first, and the plan of Show one way comes with an order that works. */
  private get nextUp() { const L = this.level; if (!L.stack) return null; const shown = !!L.order?.length && this.planned.every((q, k) => !q || Math.hypot(q.x - L.plan[k].x, q.z - L.plan[k].z) < 0.05), i = L.aircraft.map((q, k) => k).filter(k => this.planned[k] && !this.inside.has(L.aircraft[k].id)).sort((a, b) => (shown ? L.order!.indexOf(a) - L.order!.indexOf(b) : this.planned[a]!.z - this.planned[b]!.z))[0]; const next = i === undefined ? null : this.world.aircraft.find(q => q.id === L.aircraft[i].id) ?? null; /* One that was only moved out of the way goes back in after the one it was in the way of has left. */ return next && this.moved.has(next.id) ? this.behind(next) ?? next : next; }
  /** On the open ramp any order will do: the nearest one that is not in the box yet, once the tug is clear of it. It stays the same one until another is a good deal nearer, so the tag does not jump about on the way. */
  private get fetchNext(): Aircraft | null {
    if (this.movers.length < 2 || this.snow.on) return null; const t = this.world.tug.body.pos, far = (q: Aircraft) => { const e = this.world.bars.get(q.id)!.eye; return Math.hypot(e.x - t.x, e.z - t.z); }, out = this.movers.filter(q => !this.inside.has(q.id)).sort((p, q) => far(p) - far(q)); if (!out.length) return null;
    const old = out.find(q => q.id === this.toFetch), to = old && far(old) < far(out[0]) + 8 ? old : out[0]; this.toFetch = to.id; return far(to) > 6 ? to : null;
  }
  private toFetch = '';
  /** Where the towbar of an aircraft is, as seen from the seat. */
  private bearing(a: Aircraft) {
    const t = this.world.tug.body, e = this.world.bars.get(a.id)?.eye ?? a.body.pos, f = heading(t.yaw), dx = e.x - t.pos.x, dz = e.z - t.pos.z, front = dx * f.x + dz * f.z, left = dx * f.z - dz * f.x;
    return `${Math.round(Math.hypot(dx, dz))} m ${Math.abs(left) > Math.abs(front) ? `to your ${left > 0 ? 'left' : 'right'}` : front > 0 ? 'ahead' : 'behind you'}`;
  }
  /** Those that have been more than a metre from where the job began: one of them back in its old place is put away, not left behind. */ private shifted = new Set<string>();
  /** Still within a metre of where the job began. */ private untouched(a: Aircraft) { const p = this.level.aircraft.find(q => q.id === a.id)?.pose; return !!p && Math.hypot(p.x - a.pose.x, p.z - a.pose.z) < 1; }
  /** The first pulls get the same words as the practices do, for as long as the wheel hint is on. */
  /** An aircraft that goes into a hangar with others nose first, behind the tug: its place, or without a plan the way it stands, says so. */
  private pulled(a: Aircraft) { const L = this.level; if (!L.stack || L.job) return false; const to = this.planned[L.aircraft.findIndex(q => q.id === a.id)], n = Math.sin(a.pose.yaw); return n > 0.7 && (!to || Math.sin(to.yaw) > 0.7); }
  /** The view of a pull has the hangar at the bottom, where the driver is going. */
  private faceAbout() { const h = this.world.hooked, on = !!h && this.pulled(h.aircraft); if (!this.level.stack || this.level.job || !on && !this.scene.spotBehind || on === this.scene.spotBehind || !h && this.inTheWay) return; this.scene.spotBehind = on; if (this.pick) return; this.scene.view = on ? 'top' : 'chase'; this.lookTo(0); this.showView(); }
  /** The tug is still in the hangar, ahead of what it pulled in. */ private get inTheWay() { const p = this.world.tug.body.pos, z = this.level.zone; return p.z < z.z + z.d / 2 + 2 && Math.abs(p.x - z.x) < z.w / 2; }
  private lead(a: Aircraft) { if (this.pulled(a)) { const to = this.planned[this.level.aircraft.findIndex(q => q.id === a.id)]; return this.lessons.on && to ? this.school.lead(a, to) : null; } const p = this.level.plan[0], to = p && this.redo ? { ...p, x: p.x + OUT } : p; return this.lessons.on && this.shift >= 0 && this.scene.spotBehind && !a.triangle && to ? this.school.lead(a, to) : null; }
  /** One aircraft to push tail first into one space: the jobs that have the wheel hint. */
  private get isPush() { const L = this.level; return !L.stack && !L.job?.noHint && L.aircraft.length === 1 && !!L.plan[0] && !AIRCRAFT[L.aircraft[0].type].taildragger && Coach.off(L.aircraft[0].pose, L.plan[0]).front > 0; }
  private showLessons() { const q = this.lessons; for (const id of ['coach', 'coach2']) $<HTMLInputElement>(id).checked = q.on; /* One filled button: what is best to do now. */ const best = !$('goon').hidden ? 'goon' : this.level?.stack && q.on && !this.planned.some(p => p) ? 'jobplan' : 'begin'; for (const id of ['goon', 'jobplan', 'begin']) $(id).classList.toggle('go', id === best); $('coachsay').textContent = this.level?.stack && !q.over ? !$('goon').hidden || this.planned.some(p => p) ? 'Wheel hint: leads each plane to its place in your plan' : 'Wheel hint: tap Plan it first, then it leads each plane to its place' : q.over ? `Wheel hint, off after ${LESSONS} ${q.hall ? 'hangars' : 'good pushes'}` : 'Wheel hint: steer into the frame'; }
  /** Where the player's own plan of the hangar has the aircraft on the bar, or null. */
  private place(h: Towbar) { if (!this.level.stack) return null; const to = this.planned[this.level.aircraft.findIndex(q => q.id === h.aircraft.id)] ?? null; return to && !this.taken(h.aircraft, to) ? to : null; }
  /** The plan is only a suggestion: a plane that was parked somewhere else may stand where this one was going. Which one, or null. */
  private taken(a: Aircraft, to: Pose): Aircraft | null { const key = `${a.id} ${to.x} ${to.z} ${to.yaw} ${[...this.inside].join()} ${this.parked}`; if (key !== this.took.key) { const mine = patchesAt(a.spec, to); this.took = { key, by: this.world.aircraft.find(q => q !== a && this.inside.has(q.id) && q.parkingBrake && !this.asPlanned(q) && patchesHit(mine, patchesAt(q.spec, q.pose))) ?? null }; } return this.took.by; }
  /** Parked where the plan has it, so the rest of the plan holds. The quick look at outlines is stricter than the planner: it takes a wing over a wing for a crash. */ private asPlanned(q: Aircraft) { const i = this.level.aircraft.findIndex(l => l.id === q.id), to = this.planned[i] ?? this.level.plan[i]; return !!to && Math.hypot(to.x - q.pose.x, to.z - q.pose.z) < 0.45 && Math.abs(wrap(to.yaw - q.pose.yaw)) < 0.05; }
  private givenUp(a: Aircraft) { const to = this.planned[this.level.aircraft.findIndex(q => q.id === a.id)], by = to && this.taken(a, to); return by ? `The ${short(by)} stands where the ${short(a)} was planned. Put it anywhere it fits.` : null; }
  private took: { key: string; by: Aircraft | null } = { key: '', by: null };
  /** Where the aircraft on the bar has to end up: the one space of a push, or in a hangar its place in the player's plan. Else null. */
  private get berth() {
    const h = this.world.hooked, L = this.level; if (!h || !!this.school.task && !this.isPush || this.pinning || this.done || L.job && (L.job.noHint || L.job.out.includes(h.aircraft.id) || this.behind(h.aircraft))) return null;
    if (this.turn) return this.inside.has(h.aircraft.id) && this.turn.square ? null : this.turn.berth;
    if (L.stack) { /* Being inside the hangar is not yet being there. */ const to = this.place(h); /* Close to its place, but with a nose still in the door, there is a little further to go. */ if (!to) return null; const { front } = Coach.off(h.aircraft.pose, to); return front > THERE || front > 0.03 && !this.inside.has(h.aircraft.id) ? to : null; }
    return this.inside.has(h.aircraft.id) || this.redo || L.aircraft.length !== 1 || L.zone.ties && Coach.off(h.aircraft.pose, L.plan[0]).front <= 0 ? null : L.plan[0] ?? null;
  }
  /** The hangar door on the way to its place, if it goes in straight. */
  private doorOn(to: Pose): Gate | undefined { const d = this.level.door, f = -Math.sin(to.yaw), post = (e: number) => (d!.x - to.x) * f + e * d!.w / 2; return d && Math.abs(f) > 0.98 && (d.z - to.z) * f > 0 ? { front: (d.z - to.z) * f, left: post(1), right: post(-1) } : undefined; }
  /** Where the frame stands while words lead the aircraft to its place. */ private aimed = 0;
  /** Ask the coach, show the answer on the steering strip, and settle on words that do not flicker. */
  private steerTip(dt: number) {
    const h = this.world.hooked, on = this.lessons.on || !!this.school.task || !!this.turn /* Nobody has pushed a 737 out of here before. */, grown = !on && this.warns, to = on || grown ? this.berth : null; if (!h || !to) this.coach.reset();
    const t = h && to ? this.coach.advise(h, to, this.level.stack ? 0.8 : Math.max(1, (across(this.level) - h.aircraft.spec.span) / 2), dt, this.doorOn(to)) : null, away = !!h && this.world.tug.throttle * h.end < -0.03;
    /* A stop from the walkers comes before any hint to push on. */ const halt = !!this.riding && (!!this.walkers.wayOut || this.walkers.walkers.some(m => m.signal === 'stop')); this.tip = t && !halt && !this.call?.out && (t.pull || !away || this.again) ? t : null; if (t?.pull) this.again = true; else if (!away || !t) this.again = false; const e = $('mark'), strip = $('steer').clientWidth / 2 - 36, /* Being led to its place by words: the same frame, for the same wheel. */ aim = h && !this.tip && this.world.tug.throttle * (this.school.aim?.drive ?? 0) > -0.03 ? this.school.aim : null; this.school.aim = null; e.hidden = !aim && (!this.tip || grown); if (aim) { this.aimed += (aim.wheel - this.aimed) * 0.6; e.style.transform = `translateX(${-onStrip(this.aimed) * strip}px)`; } else this.aimed = 0; if (!this.tip) { this.word = ''; return; }
    if (grown) { /* After the first pushes the driver steers alone. Only when the bar is well on its way to folding does somebody call out. */ const now = Math.max(Math.abs(h!.limit.angle) / h!.limit.max, Math.abs(h!.tugAngle) / FOLD), rising = now > this.bent + 0.002; this.bent = now; this.word = now > (this.word ? 0.4 : 0.55) && (rising || this.word) && !this.tip.pull ? `The bar is folding. ${say(this.tip.wheel)}.` : ''; return; }
    e.style.transform = `translateX(${-onStrip(this.tip.wheel) * strip}px)`;
    const word = this.tip.pull ? 'Off line. Pull back with the wheel straight, until this says push.' : this.again ? 'Good. Now push again, with the diamond in the yellow frame.' : 'Push slowly, with the diamond in the yellow frame.'; if (word === this.word) this.wordAge = 0; else if (!this.word || (this.wordAge += dt) > 0.3) { this.word = word; this.wordAge = 0; }
  }
  /** It stopped by its tie-downs, but crooked or to one side: first out again, for `OUT` metres past them, and then back. */ private redo = false;
  /** Is it where the job wants it: on its tie-downs, or with all of it inside the box? */
  private placed(a: Aircraft) { return tiesOf(this.level, a.spec.id, a.pose)?.ok ?? overhang(a.spec, a.pose, placeOf(this.level, a.id)) <= 0; }
  /** What still keeps an aircraft from standing right on the tie-downs, once it is close to them. Null if nothing does, or if the job has a box. */
  private offTies(a: Aircraft) {
    const t = tiesOf(this.level, a.spec.id, a.pose), w = t?.worst; if (!t || !w || Math.max(...t.at.map(q => q.off)) > 3) return null; const cm = (v: number) => (v < 0.995 ? `${Math.max(1, Math.round(v * 20)) * 5} cm` : `${v.toFixed(1)} m`);
    if (w === 'ahead') { /* Said by the lever when it is on the bar: "pull it forward" with the lever in Reverse sent people the wrong way. */ const h = this.world.hooked, pull = t.ahead > 0; return h?.aircraft === a ? `${cm(Math.abs(t.ahead))} more, lever ${pull === (h.end === 1) ? 'to Reverse' : 'Forward'}.` : `${pull ? 'Pull it forward' : 'Push it back'} ${cm(Math.abs(t.ahead))} more.`; } if (w === 'turn') return `It stands ${Math.round(t.turn)}° crooked. Pull it out ${OUT} meters, then push it back.`;
    return `The ${this.side(w.part, this.world.hooked?.aircraft === a ? this.world.hooked.end : 1)} is ${cm(w.off)} off its tie-down. Pull it out ${OUT} meters, then push it back.`;
  }
  /** Which end of an aircraft is still outside, and how far, or null when it is all inside or not near yet. */
  private sticksOut(a: Aircraft) {
    const o = furthestOut(a.spec, a.pose, placeOf(this.level, a.id)); if (o.out <= 0 || o.out > a.spec.length) return null;
    return `${this.side(o.part, this.world.hooked?.aircraft === a ? this.world.hooked.end : 1)} is ${o.out < 0.995 ? `${Math.max(1, Math.round(o.out * 100))} cm` : `${o.out.toFixed(1)} m`} outside`;
  }
  /** How far the aircraft still has to go into the box, and which way. The boxes of the snow jobs lie ahead of it, nose first: south, or west on the tie-downs. */
  private toBox(a: Aircraft) {
    const p = this.snow.plight; if (p) return p;
    if (this.level.zone.ties) { const o = this.offTies(a), m = tiesOf(this.level, a.spec.id, a.pose)!.ahead; return o ?? (m > 0 ? `${m.toFixed(m < 5 ? 1 : 0)} m more, to its tie-downs.` : 'Back over its tie-downs.'); }
    const Z = this.level.zone, f = heading(this.level.plan[0].yaw), h = planHull(a.spec).map(p => toWorld(p, a.pose)).map(p => ({ on: (p.x - Z.x) * f.x + (p.z - Z.z) * f.z, right: (p.z - Z.z) * f.x - (p.x - Z.x) * f.z })), far = (v: number) => `${v < 1 ? Math.max(10, Math.round(v * 10) * 10) + ' cm' : v.toFixed(v < 5 ? 1 : 0) + ' m'}`, wide = across(this.level) / 2, long = (Z.w + Z.d) / 2 - wide, tail = -long - Math.min(...h.map(p => p.on)), nose = Math.max(...h.map(p => p.on)) - long, right = Math.max(...h.map(p => p.right)) - wide, left = -wide - Math.min(...h.map(p => p.right)), side = Math.max(right, left), [toRight, toLeft] = faceWest(this.level.site) ? ['north', 'south'] : ['west', 'east'];
    if (nose > 0) return `Too far. Push it back ${far(nose)}.`; if (side > 0 && tail < 6) return `${far(side)} too far ${right > left ? toRight : toLeft}, a wing is over the line.`; return tail > 0 ? `${far(tail)} more, until the tail is inside the blue box.` : 'Put it in the blue box.';
  }
  /** Close to a limit of the nose wheel or of the fold. */
  /** An aircraft on the bar is rolling, or stands in the middle of a turn: every eye is on the tug, and nobody talks over it. */ private get busyTurn() { const h = this.world.hooked; if (!h || h.aligning || h.aircraft.parkingBrake || this.done) return false; const { now, max } = Crew.angles(h); return Math.abs(this.world.tug.forwardSpeed) > 0.15 || now.some((v, i) => max[i] > 0 && v > max[i] * 0.4); }
  private tight(h: Towbar) { const { now, max } = Crew.angles(h); return now.some((v, i) => max[i] > 0 && v > max[i] * 0.75); }
  /** The aircraft that has to end up on the ramp and is not there yet. */
  private get goesOut() { const J = this.level.job; return J ? this.movers.find(q => J.out.includes(q.id) && !this.inside.has(q.id)) ?? null : null; }
  /** The aircraft that is still to go out to the ramp, when this one was in its way. */
  private behind(a: Aircraft) { const J = this.level.job; if (!J || J.out.includes(a.id)) return null; const from = this.level.aircraft.find(q => q.id === a.id)!.pose; return J.hall && from.z < this.level.zone.z + this.level.zone.d / 2 ? this.goesOut : null; }
  /** The crew's advice once the bar is folded as far as it may go: the wheel first, then which way to drive. */
  private wayOut(c: CrewCall) { if (c.steers) return `${c.out}. ${STEERS}`; const t = this.world.tug, going = (c.out === 'Reverse' ? -1 : 1) * t.forwardSpeed > 0.05; return going ? `Keep going ${c.out === 'Reverse' ? 'back' : 'forward'}, until the bar is straight.` : Math.abs(t.steer - c.wheel) < 0.35 ? `Lever ${c.out === 'Reverse' ? 'to Reverse' : 'Forward'}, to straighten the bar.` : `Wheel ${wheelWord(c.wheel)}, then lever ${c.out === 'Reverse' ? 'to Reverse' : 'Forward'}.`; }
  /** Does this aircraft roll away by itself where it stands, with nothing to hold it? Across the slope it stays. */
  private rolls(a: Aircraft) { const { x, z } = a.body.pos, p = this.world.slope?.(x, z); return !!p && Math.abs(along(p, a.pose.yaw)) > this.world.surface.rolling * (1 + START.aircraft); }
  /** Where a loose aircraft began to roll. */ private adrift: { a: Aircraft; x: number; z: number } | null = null;
  /** Someone runs after a loose aircraft and gets chocks under it before it reaches anything: at once in the first job, and later only when the driver has not stopped it for a long way. */
  private chase() {
    if (!this.world.slope) return; const a = this.runaway; if (!a) { if (this.adrift && (this.adrift.a.parkingBrake || this.world.hooked?.aircraft === this.adrift.a)) this.adrift = null; return; } if (this.adrift?.a !== a) this.adrift = { a, x: a.body.pos.x, z: a.body.pos.z };
    const { x, z } = a.body.pos, o = this.scene.airport.position, near = this.scene.standing.some(p => Math.hypot(p.x + o.x - x, p.z + o.z - z) < a.radius + 9); if (Math.hypot(x - this.adrift.x, z - this.adrift.z) < (this.level.id === 'first' ? 2 : near ? 4 : 40)) return;
    trouble.step(`${a.spec.name}: chocked by the crew`); a.parkingBrake = true; if (a === this.riding) this.rider.reset(a); this.adrift = null; this.toast(`The line crew ran after the ${a.spec.name} and put chocks under it. ${this.level.id === 'first' ? 'The ramp is not flat: set the brakes before you drop the bar.' : 'Drive up to its towbar and hook up again.'}`, 6, true, true);
  }
  /** An aircraft rolling free with its brakes off: the most urgent thing there is. */
  private get runaway() { return this.world.aircraft.find(a => !a.parkingBrake && this.world.hooked?.aircraft !== a && a.speed > 0.06 && !(this.world.slope && this.turn && a === this.turn.ship && !this.turn.plane.parked) /* One with a pilot at the brakes is not loose. */); }
  /** How far an aircraft stands off the line of its space, in degrees. Which way round it faces is up to the driver, and with more than one aircraft so is the arrangement, so there is no line. */
  private crooked(a: Aircraft) { /* With several aircraft the plan is only one way of many. */ const p = this.level.stack || this.level.aircraft.length > 1 ? null : this.level.plan[this.level.aircraft.findIndex(q => q.id === a.id)]; return p ? offLine(a.pose.yaw, p.yaw, this.level.job?.diagonal) : 0; }
  /** Position in the shift, or -1. */
  private get shift() { return SHIFT.indexOf(this.level); }
  /** Label of the button that follows a dropped pin. */
  private get onward() { return this.round < HOOKUPS.length - 1 ? 'Next plane' : 'Finish'; }
  private startCard() {
    { const p = this.places.get(this.level.id); $('goon').hidden = !p; if (p) $('goon').textContent = `Go on: ${p.inside} of ${p.of} in`; $('begin').textContent = p ? 'Start over' : 'Start'; }
    const L = this.level, solo = this.shift >= 0, at = this.along ? ORDERED.indexOf(L.id) : -1, z = L.zone, met = this.people && !!L.walkers, goal = target(L);
    $('jobcount').textContent = at >= 0 ? `Job ${at + 1} of ${ORDERED.length}` : solo ? `Extra plane ${EXTRA.shift.indexOf(L) + 1} of ${EXTRA.shift.length}` : L.stack ? `${L.aircraft.length} planes, one hangar` : L.snow ? 'Snow job' : ''; if (L.snow) $('jobcount').textContent += `${at >= 0 ? ', target' : ', target'} ${this.snow.target}`; else if (goal) $('jobcount').textContent += `${$('jobcount').textContent ? ', target' : 'Target'} ${clock(goal)}`;
    $('jobname').textContent = L.name.replace(/-/g, '\u2060-\u2060'); /* No line break inside AT-802A. */ { const e = $('jobno'), t = at >= 0 ? `New here: ${NEWS[at]}.` : L.job ? `${L.job.idea}.` : ''; e.hidden = !t; e.textContent = t; }
    $('jobbrief').textContent = solo ? `Hook it up first. ${L.brief}` : L.brief; if (met && this.newCrew) $('jobbrief').textContent += ' New: two people watch the wings and signal clear, slow or stop, and Call brakes goes to a third in the cockpit.';
    // What a job asks for beyond parking inside the lines.
    { const J = L.job, e = $('jobask'), one = J && !L.stack && L.aircraft.length === 1, t = J ? [this.whereTo(L), ...(one ? [`Park it ${J.diagonal ? 'corner to corner' : 'straight'}, to within ${STRAIGHT}\u00b0.`] : []), ...(J.first ? [`Leave the ${AIRCRAFT[L.aircraft.find(q => q.id === J.first)!.type].name} free to go.`] : []), ...(J.tugOut ? ['Your tug has to come out again.'] : [])].join(' ') : ''; e.hidden = !t; e.textContent = t; }
    // From the third part on, the player asks for the tip.
    { const ask = !solo && !met && (L.job ? !L.job.told : !L.snow && ORDERED.includes(L.id) && !TAUGHT.has(L.id)); $('tip').hidden = !ask; $('jobhow').textContent = L.how; $('jobhow').hidden = true; $('jobhow').hidden = ask || !L.job && L !== TURN; }
    { const none = !!L.job?.noHint; $('coachtick').hidden = !this.isPush && !L.stack && !none; this.showLessons(); this.cast.brief($('jobsaid')); $('coach2').hidden = none; if (none) $('coachsay').textContent = 'No wheel hint here: the straight way in does not work'; }
    $('job').hidden = false; this.paused = true; this.face(true); this.scene.update(0, 0, this.near, true);
  }
  private whereTo(L: Level) {
    const J = L.job!, z = L.zone, h = L.obstacles?.find(o => /^hangar /.test(o.name))?.h, out = J.out.map(id => L.aircraft.find(q => q.id === id)!).map(q => AIRCRAFT[q.type].name).join(' and '), lo = L.obstacles?.find(o => o.name === 'low beam')?.lo;
    return `${J.hall ? `The hangar is ${z.w} by ${z.d} m and ${h} m high${lo ? `, with a beam at ${lo} m` : ''}` : `The blue box is ${z.w} by ${z.d} m`}.${out ? ` The ${out} goes to the blue box on the ramp.` : ''}`;
  }
  /** Nobody has finished a job with the walkers yet. */ private get newCrew() { const d = saved(); return !SHIFT.some(l => l.walkers && d[l.id]); }
  /** Close the start card and hand over the tug. */
  begin() {
    trouble.step('start card closed'); this.cast.begun(); $('job').hidden = true; this.face(false); if (this.snow.on) this.scene.cut(); /* Not through the driver's coat. */ this.paused = false; this.last = 0; if (!this.pinning) { /* The turnaround's card said it all, and the first words are already on the radio. */ if (this.turn) return; this.toast(this.riding && this.newCrew ? 'Watch the two wing walkers: arms crossed means stop.' : this.first || this.level.how, 6); return; }
    if (this.calm && !this.overview) { this.overview = LOOK; this.scene.view = 'top'; this.toast(`${Object.keys(saved()).length ? 'Pull' : 'Your first job: pull'} this Bonanza into the blue box. First hook it up.`, LOOK); this.slowTick(); return; }
    this.hookRules();
  }
  /** The whole job from above, until the time is up or the player drives. Then down to the rings. */
  private looking(dt: number) { this.overview -= dt; if (this.overview > 0 && !this.pad.drive && !this.pad.steer && !this.keys.size) return; this.overview = 0; this.scene.view = this.pick ?? 'chase'; this.dropToast(); this.hookRules(); this.slowTick(); }
  // The rules of the hookup, once. After that they are known.
  private hookRules() {
    try { if (localStorage.getItem('tarmac-told')) return; localStorage.setItem('tarmac-told', '1'); } catch { /* private mode */ } this.toast('Creep up until the rings line up. Drop the pin when its button turns white. A touch costs 5 seconds.', 6);
  }
  /** Show the result card. It takes no taps for a moment, so the tap that dropped the bar cannot also press a button on the card. */
  /** The finger that dropped the last bar may still be down when the card comes up under it. Only a press that began on the card counts, however long that finger stays. */
  private showResult() {
    const e = $('result'); let mine = false; e.hidden = false; /* A long card starts at its top, not where the last one was left. */ for (const q of [e, ...e.children]) q.scrollTop = 0; e.classList.add('wait'); setTimeout(() => e.classList.remove('wait'), 450);
    e.onpointerdown = () => { mine = true; }; if (this.stray) e.removeEventListener('click', this.stray, true);
    this.stray = q => { if (!mine && q.detail) { q.preventDefault(); q.stopImmediatePropagation(); } }; e.addEventListener('click', this.stray, true);
  }
  private stray: ((e: MouseEvent) => void) | null = null;
  /** Cards show the driver, with the controls out of the way. */
  /** Bring the driver up beside a card, or the filled hangar when one has just been finished. */
  private face(on: boolean, hangar = false, cheer: 'plain' | 'good' | 'bad' = 'plain') { /* On the way up from the driver's face the camera would fly through the aircraft. */ if (this.scene.portrait && !on && this.scene.view === 'top') this.scene.cut(); this.scene.cheer = cheer; this.scene.admire = on && hangar ? this.level.zone : null; this.scene.portrait = on && !hangar && !(this.turn && !this.done); document.body.classList.toggle('face', on); }
  private showView() { const v = this.scene.close && this.scene.view !== 'pov' ? 'wing' : this.scene.view; for (const [id, c] of CAMS) $(id).setAttribute('aria-pressed', String(v === c)); $('gl').hidden = $('gr').hidden = this.scene.view !== 'pov' || !$('cams').hidden; $('cring').hidden = this.snow.plowing; }
  /** Show or put away the four camera names. */
  private cameras(on: boolean) { $('cams').hidden = !on; $('camb').hidden = on; $('camb').setAttribute('aria-expanded', String(on)); this.showView(); clearTimeout(this.camsAt); if (on) this.camsAt = window.setTimeout(() => { this.cameras(false); this.foot.notBefore = performance.now() + 900; }, 5000); } private camsAt = 0;
  /** Camera chosen by the player. It stays for every job until they pick another. */
  private pick: View | null = null; /** They looked away from the close-up of the rings, until the next approach. */ private away = false;
  /** The crew was steering a folded tug straight. */ private steered = false; /** The tug has backed away since the bar was dropped, so it is on its way in again. */ private strayed = false;
  /** An aircraft just parked and let go, until the tug has backed away: no advice to hook it up again. */ private left = '';
  /** The part of the screen the touch controls leave free, for the camera. None on a computer, where they are out of the way. */
  private clear() {
    if (this.turn) return this.turn.free(); const R = (id: string) => $(id).getBoundingClientRect(), steer = R('steer'); if (!steer.width) return null; const W = innerWidth, H = innerHeight, top = R('menu').top;
    const roof = this.scene.view === 'top' && this.world.hooked ? 146 : 96; /* From above, the space it goes to is at the top: keep it clear of the words under the dial. */
    if (W < H) return { x: 0, y: top + roof, /* From above, the tug is what one steers by, and beside the gear and Stop buttons it is in sight. */ w: this.scene.view === 'top' ? (R('gear').left || W + 6) - 6 : W, h: Math.max(60, R('acts').top - 6 - top - roof) };
    /* On a computer the steering strip shows where to hold the wheel, but there are no buttons on the right, and nothing takes room from the picture. */ if (!R('brake').width) return null; const x = steer.right + 8; return { x, y: top, w: Math.max(60, R('brake').left - 8 - x), h: Math.max(60, H - 8 - top) };
  }
  private gauges() { if (this.snow.plowing) { const s = this.snow, d = s.digger!; if (this.done) return; this.gauge.plow({ percent: s.percent, goal: s.goal, full: d.full, down: d.down, clock: clock(s.time) }); return; } this.gauge.update(this.near, this.world.tug.spinning || this.world.tug.locked, this.scene.view === 'pov', this.done || this.paused); }
  private look(v: View) { trouble.step(`camera ${v}`); const c = this.scene; this.pick = c.view = v; this.away = v !== 'wing'; c.orbit = { az: 0, el: 0, zoom: 1 }; this.lookTo(0); this.slowTick(); try { localStorage.setItem('tarmac-view', v); } catch { /* private mode */ } }
  /** Turn the driver's head. */
  private lookTo(a: number) { this.scene.glance = a; this.scene.orbit.az = this.scene.orbit.el = 0; }
  /** One step round to the left (1) or right (-1). */
  private turnHead(by: number) { const n = GLANCES.length; this.lookTo(GLANCES[(GLANCES.indexOf(this.scene.glance) + by + n) % n]); }
  /** Second half of a shift job: the pin is in, so the same aircraft now has to be moved. No card and no pause, play just goes on. */
  private startMove() { trouble.step(`${this.level.name}: pin in, on to the move`); this.pinning = this.away = false; this.scene.view = this.pick ?? (this.level.parked && !this.people || this.scene.spotBehind /* It would lie behind the camera all the way. */ ? 'top' : 'chase'); this.scene.orbit = { az: 0, el: 0, zoom: 1 }; /* The card before the hookup told where it goes. This is the moment to say how. */ /* It covers the ground ahead, so it goes once the aircraft is rolling. */ const from = this.world.time; this.toast(`${this.pinned} ${!this.riding && this.world.hooked?.aircraft.parkingBrake ? 'Release the brakes first. ' : ''}${this.riding && this.newCrew ? 'Watch the two wing walkers: arms crossed means stop.' : this.level.how}`, 8, false, false, () => this.world.time - from > 3 && (this.world.hooked?.aircraft.speed ?? 0) > 0.15); }
  private nextRound() {
    if (this.round < HOOKUPS.length - 1) { this.round++; void this.start('hookup', undefined, true); return; }
    this.ready = false; this.over(); const s = this.stats, clean = !s.bumps && !s.rams && !s.misses, t = Math.round(s.time); $('verdict').textContent = clean ? 'Not a scratch' : 'All hooked up';
    this.results([['Time', clock(t)], ['Average off centre', `${Math.round(s.offs.reduce((a, b) => a + b, 0) / Math.max(1, s.offs.length) * 1000)} mm`]], [['Touches', s.bumps], ['Rams', s.rams], ['Missed pins', s.misses]]);
    this.cast.end(clean ? 'clean' : null, $('resultsaid')); $('next').hidden = true; this.face(true, false, clean ? 'good' : 'plain'); this.showResult();
  }
  /** The pin will go through: rings centred, tug square to the bar and standing still, bar on its pins. */
  /** Drop the pin. If the opening is too small, or anything is off, it lands on the ring. */
  private tryPin() {
    if (this.canPin) return true; const b = this.near, r = b?.closestRing; if (!b || !r || r.opening <= 0 || performance.now() < this.pinAgain) return false;
    this.cast.cue('miss'); this.pinAgain = performance.now() + 1300; this.stats.misses++; this.stats.time += 5; this.scene.missPin(b); this.sound.clunk(0.25);
    this.toast(`${!r.fits ? `The pin hit the ring, ${Math.max(1, Math.ceil((b.tug.spec.pintle - r.opening) * 1000 - 1e-6))} mm short. Wait until Drop pin turns white.` : !r.square ? 'The pin jammed: the tug is too crooked to the bar.' : 'The pin bounced off: the tug was still rolling.'} 5 seconds added.`, 4, true, false, () => performance.now() - this.toastFrom > 1800 && this.canPin); return false;
  }
  private pinAgain = 0; /** Keep looking at the rings until then, to see the pin go in. */ private watchPin = 0;
  private get canPin() { return !!(this.world.seated ?? this.back); }
  /** The bar that was just let go, and where the tug and the bar's ring stood then. */ private let: { id: string; x: number; z: number; yaw: number; ex: number; ez: number } | null = null;
  /** The pin goes back into the hole it came out of. A pull leaves the rings at the end of their slack, a little further apart than a fresh pin allows, and nobody has moved since. */
  private get back() {
    const l = this.let; if (!l) return null; const b = this.world.hooked ? null : this.world.bars.get(l.id), t = this.world.tug.body;
    if (!b || b.stowed || Math.hypot(t.pos.x - l.x, t.pos.z - l.z) > 0.004 || Math.abs(wrap(t.yaw - l.yaw)) > 0.004 || Math.hypot(b.eye.x - l.ex, b.eye.z - l.ez) > 0.004) { this.let = null; return null; }
    const r = b.closestRing; return r.still && r.square && b.check(r.end).ok ? b : null;
  }
  /** Fits with a little to spare. Only then does the panel say so: the tug still settles back a millimetre on its springs, and a pin that was promised has to go in. */
  private get sure() { if (this.back) return true; const b = this.world.seated; return !!b && b.closestRing.off < b.play - Math.min(0.0025, b.play / 4); }
  /** The job has ended, one way or another. The engine is left running well, so that the tug can still be driven around. */
  /** The last plane that was parked in this hangar, or the start: the way back after a hit. */ private last_: Snap | null = null; private saved_ = -1;
  private readonly places = new Places<Snap>(() => localStorage, s => usable(s));
  private keepPlace(parked: number, of: number) {
    if (this.world.hooked) { if (this.saved_ < 0) { /* The page was closed with a plane on the bar. */ const p = this.places.get(this.level.id); if (p && p.inside <= parked) this.last_ = p.snap; } /* One that is taken out again is parked anew later. */ this.saved_ = this.saved_ < 0 ? parked : Math.min(this.saved_, parked); }
    else if (parked > this.saved_ && parked < of) { const first = this.saved_ < 0; this.saved_ = parked; this.last_ = structuredClone(this.snapshot()); if (!first && parked) { this.places.keep(this.level.id, { snap: this.last_, inside: parked, of }); } }
    const s = this.stats, b = this.last_?.stats; const h = this.world.hooked, home = !!h && h.aircraft.parkingBrake && this.inside.has(h.aircraft.id), /* Put away: going back now would only lose it. */ hit = !!b && !home && (s.touches !== b.touches || s.pins !== b.pins), long = !!b && !!h && !this.inside.has(h.aircraft.id) && s.time - b.time > JAMMED; $('undo').hidden = !hit && !long; $('undo').classList.toggle('now', hit); if (b) $('undo').textContent = b.hooks ? 'Go back to the last plane' : 'Go back to the start'; const a = $('undo').hidden ? this.helped : null; /* One offer at a time. */ const go = $('undo').hidden ? this.fetching : null; $('ride').hidden = !go; if (go) $('ride').textContent = `Go to the ${short(go)}`; $('bring').hidden = !a; if (a) $('bring').textContent = `Let the crew bring the ${short(a)}`;
  }
  /** The one to drive to now, when it is far enough away that a lift there saves something: the next one in the plan, or else the nearest that is still outside. */
  private get fetching(): Aircraft | null { const w = this.world, t = w.tug.body.pos; if (!this.level.stack || w.hooked || this.done || this.pinning || !this.stats.hooks || this.level.job && this.goesOut || this.scene.spotBehind && this.inTheWay /* Getting out from under the nose is part of the job. */) return null; const far = (q: Aircraft) => { const e = w.bars.get(q.id)!.eye; return Math.hypot(e.x - t.x, e.z - t.z); }, a = this.nextUp ?? this.movers.filter(q => !this.inside.has(q.id)).sort((p, q) => far(p) - far(q))[0]; return a && far(a) > 7 ? a : null; }
  /** Straight to the next plane: the tug stands in front of its bar, and the clock counts the drive. */
  private ride() {
    const a = this.fetching, w = this.world, t = w.tug; if (!a || this.loading) return; const p = tugPoseFor(a.spec, t.spec, a.pose, a.steer, 1), c = Math.cos(p.yaw), s = Math.sin(p.yaw), solid = [...w.aircraft.flatMap(q => patchesAt(q.spec, q.pose)), ...w.obstacles.map(obstaclePatch)], L = t.spec.length / 2 + 0.3, W = t.spec.width / 2 + 0.3;
    for (const back of [2.6, 1.8, 1.2]) for (const side of [0.15, 0]) {
      const at = { x: p.x - c * back - s * side, z: p.z + s * back - c * side, yaw: p.yaw }, me: Patch[] = [{ name: 'tug', lo: 0.3, hi: t.spec.height, pts: [[-L, -W], [L, -W], [L, W], [-L, W]].map(([x, z]) => toWorld({ x, z }, at)) }]; if (patchesHit(me, solid)) continue;
      const far = Math.hypot(at.x - t.body.pos.x, at.z - t.body.pos.z); trouble.step(`lift to ${a.id}`); t.throttle = 0; t.steer = 0; w.moveTug(at); this.pad.drive = this.pad.steer = 0; this.stats.time += far / LIFT_PACE; this.left = ''; this.near = w.bars.get(a.id)!; this.scene.cut(); this.slowTick(); return;
    }
    this.toast(`There is no room in front of the ${short(a)}. Drive there and look.`, 4, true);
  }
  private asked = -Infinity;
  /** Back to how it stood when the last plane was parked, with the bill of that moment. */
  private goBack() { const q = this.last_; if (!q || this.loading) return; const hit = $('undo').classList.contains('now'), now = performance.now(); /* Nothing is broken yet, so a stray tap must not throw the tow away. */ if (!hit && now - this.asked > 5000) { this.asked = now; this.toast(`Stuck? Tap once more to go back to ${q.stats.hooks ? 'when the last plane was parked' : 'the start'}.`, 5); return; } this.asked = -Infinity; void this.start(this.level.id, { ...q, card: false, stats: { ...q.stats, backs: (this.stats.backs ?? 0) + 1 } }).then(() => { this.leave(); this.toast(`Back to ${q.stats.hooks ? 'when the last plane was parked' : 'the start'}.${hit ? ' The hit is off the bill.' : ''}`, 5); }); }
  /** Started beside a plane that is already parked: that one is done with, and not the next to hook up. */ private leave() { const a = this.near?.aircraft; if (a && !this.world.hooked && this.inside.has(a.id)) { this.left = a.id; this.slowTick(); } }
  /** In a hangar of three or more the crew brings one for each one that the driver has parked. */
  private get helped(): Aircraft | null { const L = this.level, a = this.nextUp; return !a || this.world.hooked || this.done || !this.stats.hooks || L.job?.out.length || this.movers.length < 3 || this.saved_ <= 2 * (this.stats.crew ? this.stats.crew.split(', ').length : 0) || this.inside.has(a.id) ? null : a; }
  private bring() {
    const a = this.helped; if (!a || this.loading) return; const to = this.planned[this.level.aircraft.findIndex(q => q.id === a.id)]!, mine = patchesAt(a.spec, to), t = this.world.tug, there = this.world.aircraft.find(q => q !== a && !this.asPlanned(q) && patchesHit(mine, patchesAt(q.spec, q.pose)));
    if (there) { this.toast(`The ${there.spec.name} is in the way there. Change the plan first.`, 5, true); return; } if (Math.hypot(t.body.pos.x - to.x, t.body.pos.z - to.z) < a.radius + 5) { this.toast('Drive your tug out of the hangar first, so the crew can get past.', 5); return; }
    const q = this.snapshot(), inside = this.saved_ + 1; q.world = { ...q.world, aircraft: q.world.aircraft.map(e => e.id === a.id ? { ...e, pose: { ...to }, steer: 0, brake: true } : e) }; void this.start(this.level.id, { ...q, card: false, stats: { ...q.stats, crew: [this.stats.crew, a.spec.name].filter(Boolean).join(', ') } }).then(() => { this.leave(); if (!this.done && inside < this.movers.length) { this.last_ = structuredClone(this.snapshot()); this.places.keep(this.level.id, { snap: this.last_, inside, of: this.movers.length }); } this.toast(`The crew put the ${a.spec.name} in its place.`, 5); });
  }
  private over() { this.done = true; this.places.drop(this.level.id); if (this.level.stack) keepPlan(this.level.id, null); $('undo').hidden = $('bring').hidden = $('ride').hidden = true; this.life.reset(this.life.on); this.scene.shake = 0; trouble.step(`${this.level.name}: over`); trouble.forget(); }
  private sentHome() { this.over(); if (this.school.task) { this.school.ended('You hit the towbar too hard, three times.'); return; } this.paused = true; $('verdict').textContent = 'Sent home'; this.results([['Bar rammed', '3 times'], this.shift >= 0 ? ['Planes parked', this.along ? '0 of 1' : `${this.shift} of ${SHIFT.length}`] : ['Planes hooked up', `${this.round} of ${HOOKUPS.length}`]], []); $('next').hidden = true; this.cast.end('home', $('resultsaid')); this.face(true, false, 'bad'); this.showResult(); }
  /** Two figures large, then only what went wrong. */
  private results(figures: [string, string][], faults: [string, string | number][], /** With true, it went wrong. */ notes: [string, string, boolean?][] = []) {
    const make = (tag: string, text: string) => { const e = document.createElement(tag); e.textContent = text; return e; };
    $('figures').replaceChildren(...figures.map(([k, v]) => { const d = document.createElement('div'); d.append(make('b', v), make('span', k)); return d; })); $('rows').replaceChildren(...faults.filter(f => f[1]).flatMap(([k, v]) => [make('span', k), make('b', String(v))]), ...notes.flatMap(([k, v, bad]) => { const b = make('b', v); if (!bad) b.className = 'plain'; return [make('span', k), b]; }));
  }
  private finish() {
    this.over(); if (this.school.task) { this.school.ended(); return; } const first = this.level.job?.first; if (first) this.rollOut(first); else this.finished();
  }
  /** Next morning, for the jobs where one has to leave first: it rolls straight out before the card comes up. Only the picture moves, the aircraft stays where it was parked. */
  private leaving: { id: string; name: string; far: number; at: number; time: number; /** 1 nose first, -1 tail first. */ dir: number } | null = null;
  private rollOut(id: string) {
    const a = this.world.aircraft.find(q => q.id === id)!, z = this.level.zone; this.leaving = { id, name: a.spec.name, far: z.z + z.d / 2 - a.pose.z + a.spec.length + 2, at: 0, time: 0, dir: Math.sin(a.pose.yaw) < 0 ? 1 : -1 }; this.face(true, true, 'good'); $('morning').textContent = `Next morning. The ${a.spec.name} rolls straight out, and nobody else has to move.`; $('morning').hidden = false;
  }
  /** What the crew has to say about it. */
  private crewRows(): [string, string][] {
    if (!this.riding) return []; const c = this.walkers.calls, took = c.flatMap(q => (q.took === null ? [] : [q.took]));
    return [['Stop calls', c.length ? `${c.length}${took.length ? `, stopped in ${(took.reduce((a, b) => a + b, 0) / took.length).toFixed(1)} s` : ''}` : 'None']];
  }
  private rolling(dt: number) {
    const l = this.leaving; if (!l) return; l.time += dt; const u = clamp((l.time - 0.8) / 4.5, 0, 1); l.at = l.far * u * u * (3 - 2 * u); this.scene.away = { id: l.id, far: l.at * l.dir }; if (l.time > 5.6) this.endRoll();
  }
  /** At the end, or as soon as the player taps. */
  private endRoll(show = true) { if (!this.leaving) return; this.leaving = null; this.scene.away = null; $('morning').hidden = true; if (show) this.finished(); }
  private finished() {
    const s = this.stats, off = Math.max(0, ...this.movers.map(a => this.crooked(a))), failed = !!s.struck, clean = !failed && (!this.snow.on || this.snow.enough && !this.snow.brushed && !this.snow.rescues) && off <= STRAIGHT && !s.touches && !s.pins && !s.limits && !s.tips && (this.shift < 0 || !s.bumps && !s.misses), last = !this.along && this.shift >= 0 && this.level === EXTRA.shift.at(-1), goal = target(this.level), quick = !s.backs && !s.crew && clean && s.time <= goal; /* Only a push that went well is one the driver no longer needs help with. */ const led = this.lessons.on; if ((this.level.stack || this.isPush) && !this.snow.on && off <= STRAIGHT && !s.pins) { this.lessons.parked(); this.showLessons(); } const alone = led && !this.lessons.on; $('verdict').textContent = failed ? 'Failed for safety' : last ? 'Shift done' : this.level.stack ? clean ? s.slams ? 'All in, with a clang' : 'Not a scratch' : s.bill ? 'All in, with a bill' : 'All in' : quick && !s.slams ? 'Clean tow, on time' : clean ? s.slams ? 'Clean, with a clang' : 'Clean tow' : s.touches ? 'Parked, with paperwork' : off > STRAIGHT && !s.pins && !s.limits ? 'Parked crooked' : this.snow.on && !this.snow.enough ? 'Parked, ramp not clear' : 'Parked';
    this.results([['Time', clock(s.time)], ...(goal ? [['Target', clock(goal)]] as [string, string][] : []), ...(!s.touches && !Number.isFinite(s.minGap) ? [] /* Nothing stood near. */ : [['Closest gap', s.touches ? 'Touched' : Number.isFinite(s.minGap) ? `${s.minGap.toFixed(1)} m` : 'Over 6 m']] as [string, string][])], [...(this.shift >= 0 ? [['Hookup touches', s.bumps + s.rams], ['Missed pins', s.misses]] as [string, number][] : []), ...(failed ? [['Walked into a running engine', s.struck!]] as [string, number][] : []), ['Contacts', s.touches], ['Pins broken', s.pins], ['Tow limits exceeded', s.limits], ['Nose wheel lifted', s.tips], ...(off > STRAIGHT ? [['Off straight', `${Math.round(off)}\u00b0`]] as [string, string][] : []), ...(this.level.stack ? [['Damage', s.bill && money(s.bill)], this.level.job ? ['Tows', s.hooks > this.level.job.tows ? `${s.hooks}, and ${this.level.job.tows} is enough` : 0] : ['Extra moves', Math.max(0, s.hooks - this.movers.length)]] as [string, string | number][] : []), ['Hard hits on the bar', s.slams ?? 0], ['Times the engine died', s.stalls ?? 0]], [...(alone ? [['Wheel hint', 'Off now. Tick it on a start card to get it back']] as [string, string][] : []), ...(this.level.job?.first ? [['First to leave', 'Way out is free']] as [string, string][] : []), ...(this.level.zone.ties ? [['Furthest from a tie-down', `${Math.round(100 * Math.max(...this.movers.flatMap(a => tiesOf(this.level, a.spec.id, a.pose)!.at.map(q => q.off))))} cm`]] as [string, string][] : []), ...(this.snow.on ? this.snow.rows() : []), ...(s.backs ? [['Went back', s.backs === 1 ? 'Once' : `${s.backs} times`]] as [string, string][] : []), ...(s.crew ? [['The crew brought', s.crew]] as [string, string][] : []), ...this.crewRows()]);
    if (this.snow.on && !failed) this.snow.keep(this.level.id); this.cast.end(failed ? null : clean && !s.slams ? 'clean' : s.touches ? 'damage' : s.pins ? 'pins' : off > STRAIGHT ? 'crooked' : 'parked', $('resultsaid')); $('next').hidden = !this.following || failed && !saved()[this.level.id]; $('next').textContent = this.shift >= 0 && !this.along && this.following ? `Next plane: ${this.following.name.replace(MAKER, '')}` : (this.along || this.level.stack || this.level.job) && this.following ? `Next: ${this.following.name}` : 'Next job'; if (this.coming && this.following) $('next').textContent = `Next: wave in a ${this.coming.plane}`; this.face(true, this.level.stack, failed ? 'bad' : clean ? 'good' : 'plain'); this.showResult(); if (!failed) try { const v = saved(); v[this.level.id] = Math.max(quick && !s.slams /* What the card says and what the list says are the same. */ ? 3 : clean ? 2 : 1, v[this.level.id] ?? 0); localStorage.setItem('tarmac-done', JSON.stringify(v)); } catch { /* private mode */ } this.fillMenu();
  }
  /** The player is going through the jobs in the one order, not picking from the other lists. */ private along = true;
  /** The level after this one in the same list. In a shift, one still to do comes before one already done. */
  private get following(): Level | undefined { const list = this.along ? inOrder(ALL) : this.shift >= 0 ? EXTRA.shift : this.level.stack || this.level.job ? EXTRA.halls : this.level.snow ? snowJobs() : EXTRA.ramp, i = list.indexOf(this.level), d = saved(); if (!this.along && i === list.length - 1) /* The last extra leads back to the order. */ return inOrder(ALL).find(l => !d[l.id]); return i < 0 ? undefined : ((this.along || this.shift >= 0 || this.level.job) && list.slice(i + 1).find(l => !d[l.id])) || list[i + 1]; }
  private fillMenu() { this.menus.fill(saved()); }
  /** When the driver last changed down, by the clock of the world. */ private changedDown = -9;
  private setGear(g: Gear) { if (this.world.tug.gear !== g) { this.changedDown = g < this.world.tug.gear ? this.world.time : -9; trouble.step(`gear ${g}`); this.world.tug.gear = g; this.asking = 0; this.sound.shift(); } this.showGear(); }
  /** Which gear would do better, and since when, in seconds of driving. */ private asking = 0; private better = 0;
  /** Rings the gear that suits the work: a higher one when the tug runs flat out with little to pull, a lower one when it strains and hardly moves. Never a higher one while pushing, which wants care. */
  private adviseGear(dt: number) {
    const to = this.done ? 0 : this.snow.plowing ? this.snow.slower ? 1 : 0 : this.turn && !this.turn.driving ? 0 : this.turn?.part?.close && this.world.tug.gear > 1 ? 1 : this.snow.stuck && this.world.tug.gear > 1 ? 1 : betterGear(this.world.tug, !!this.world.hooked && !this.turn?.away); this.asking = to && to === this.better ? this.asking + dt : 0; this.better = to;
    $('gear').classList.toggle('now', this.wanted > 0);
  }
  /** The gear to change to, once that has been so for a moment, or 0. */ private get wanted() { return this.asking > (this.snow.plowing ? 0 : 1.5) ? this.better : 0; }
  /** A tap goes to the gear that suits the work if another one would, and otherwise one up. */
  private nextGear() { this.setGear((this.wanted || this.world.tug.gear % 3 + 1) as Gear); }
  private showGear() { const t = this.world.tug, b = $('gear'), back = t.lever === 'R'; b.querySelector('b')!.textContent = String(t.gear); b.querySelector('small')!.textContent = back ? 'reverse' : 'gear'; b.setAttribute('aria-label', `Gear ${t.gear}${back ? ', in reverse now' : ''}. Tap for another gear.`); this.stood = t.lever; this.stoodIn = t.gear; }
  /** The lever as last shown. */ private stood: Lever = 1; private stoodIn: Gear = 1;
  /** The lever follows the drive pad into reverse and out of it. */
  private followLever() { const l = this.world.tug.lever, g = this.world.tug.gear; /* Another machine may stand in another gear. */ if (l === this.stood && g === this.stoodIn) return; if ((l === 'R') !== (this.stood === 'R')) this.sound.shift(); this.showGear(); }
  /** Which tug the player drives. It stays for every job. */ private style: TugStyle = 'burgundy'; private get base() { const t = this.world.tug.spec; return TUGS[t.id] ? styledTug(TUGS[t.id], t.style) : t; }
  /** Start again from `snap` after a change to the tug, and go back to where the change was made: the start card, or the menu with whatever is behind it. */
  private rebuild(snap: Snap) { const card = !$('job').hidden, from = this.fromCard; void this.start(this.level.id, snap).then(() => { if (card) { this.startCard(); return; } this.fromCard = from; $('job').hidden = true; $('sheet').hidden = false; this.paused = true; this.syncSettings(); }); }
  /** Swap the tug where it stands, from the start card or the menu. */
  private pickTug(style: TugStyle) {
    if (this.loading || !this.world || style === this.style) return; trouble.step(`${style} tug`); const snap = this.snapshot(), full = this.world.tug.spec.ballast / this.base.ballast; this.style = style;
    try { localStorage.setItem('tarmac-tug', style); } catch { /* private mode */ }
    if (this.level.snow) { void this.start(this.level.id); return; } snap.world.tug.style = style; snap.world.tug.ballast = styledTug(TUGS[snap.world.tug.type], style).ballast * full; this.rebuild(snap);
  }
  private syncSettings() { if (this.turn?.away) return; const t = this.world.tug.spec, base = this.base; if (TUGS[t.id]) this.style = t.style ?? 'burgundy'; for (const b of document.querySelectorAll<HTMLElement>('[data-tug]')) b.setAttribute('aria-pressed', String(b.dataset.tug === this.style)); $<HTMLInputElement>('slack').value = String(Math.round(this.world.bars.values().next().value!.play * 2000)); $('slackv').textContent = `${$<HTMLInputElement>('slack').value} mm`; $<HTMLInputElement>('ballast').value = String(Math.round((t.ballast / base.ballast) * 100)); $('ballastv').textContent = `${(t.ballast / 1000).toFixed(1)} t`; $<HTMLSelectElement>('surface').value = this.surface; for (const e of document.querySelectorAll('.tugsay')) e.textContent = { burgundy: 'Burgundy: smooth, with a moody engine', green: 'Green: strong and a bit jerky', white: 'White: smooth, and always runs' }[this.style]; $<HTMLInputElement>('plan').checked = this.scene.showPlan; }
  /** The menu was opened from the start card, so closing it goes back there. */ private fromCard = false;
  private cancelHold = () => {}; /** Why the bar should not come off yet. */ private risk() { const a = this.world.hooked?.aircraft; return a && !a.parkingBrake && this.rolls(a) ? 'Without the tug it rolls down the ramp.' : 'The aircraft can still roll.'; }
  private bind() {
    const sel = $<HTMLSelectElement>('type'); for (const g of ['Pistons', 'Turboprops', 'Jets', 'Airliners']) { const o = document.createElement('optgroup'); o.label = g; for (const a of Object.values(AIRCRAFT).filter(x => x.group === g)) o.append(new Option(`${a.name} (limit ${a.maxTowAngle}°${a.limitSource ? '' : ', estimate'})`, a.id)); sel.append(o); } sel.value = this.free;
    $('freego').onclick = () => { this.free = sel.value; void this.start('free'); }; $('again').onclick = $('restart').onclick = () => void this.start(this.level.id); $('undo').onclick = () => this.goBack(); $('bring').onclick = () => this.bring(); $('ride').onclick = () => this.ride(); $('goon').onclick = () => { const p = this.places.get(this.level.id); if (!p) return; this.sound.wake(); void this.start(this.level.id, { ...p.snap, card: false }).then(() => { this.begin(); this.leave(); }); }; $('next').onclick = () => { const l = this.following; if (!l) return; if (this.coming) { void this.wave(this.coming, l.id); return; } if (ORDERED.includes(l.id)) this.along = true; void this.start(l.id); }; $('stay').onclick = () => { this.paused = false; this.last = 0; this.face(false); $('result').hidden = true; $('back').className = 'now'; $('back').hidden = false; };
    $('back').onclick = () => { $('back').hidden = true; this.face(true, this.level.stack); this.showResult(); };
    $('morning').onclick = () => this.endRoll(); $('tip').onclick = () => { $('tip').hidden = true; $('jobhow').hidden = false; };
    $('planit').onclick = $('jobplan').onclick = () => this.openBoard();
    $('begin').onclick = () => { this.sound.wake(); this.begin(); }; $('alljobs').onclick = () => { this.fromCard = true; $('job').hidden = true; sheet(true); };
    const sheet = (v: boolean, page?: string) => { if (this.school.task) return; if (v) this.cancelHold(); trouble.step(v ? 'menu open' : 'menu closed'); if (v && !$('result').hidden) { $('result').hidden = true; $('back').hidden = false; this.face(false); } $('sheet').hidden = !v; $('about').hidden = $('erase').hidden = true; const out = this.foot?.active || !!this.blower || !!this.guest; if (out) { this.keys.clear(); if (this.foot.walk?.active) this.foot.walk.sleep(v); this.blower?.sleep(v); this.sound.sleep(v); } $('people').hidden = out; this.paused = v || !!this.foot?.active || !!this.guest; if (v) { this.syncSettings(); this.menus.show(page ?? this.menus.pageOf(this.level)); } else if (this.fromCard) this.startCard(); else this.last = 0; $('close').textContent = this.fromCard ? 'Back' : 'Resume'; $('restart').hidden = this.fromCard; if (!v) this.fromCard = false; }; this.menu = sheet; $('ver').onclick = () => { $('about').hidden = false; $('aboutok').focus(); }; $('aboutok').onclick = () => { $('about').hidden = true; }; $('anew').onclick = () => { $('erase').hidden = false; $('eraseno').focus(); }; $('eraseno').onclick = () => { $('erase').hidden = true; }; $('erasego').onclick = () => { trouble.hush(); try { erase(localStorage); } catch { /* private mode: nothing was kept */ } location.reload(); }; $('menu').onclick = () => sheet($('sheet').hidden); $('close').onclick = () => sheet(false); $('people').onclick = () => { trouble.step('meeting the people'); $('sheet').hidden = true; this.cast.meet(this.level, () => sheet(true, 'ramp')); }; /* From the result card there was no way to the job list on a phone. */ $('jobs2').onclick = () => sheet(true);
    // Browsers send no click for a second finger, so with a thumb on the lever these act when that finger lifts.
    for (const id of ['menu', 'planit', 'jobplan', 'tow']) { const b = $(id); b.addEventListener('pointerup', e => { const q = document.elementFromPoint(e.clientX, e.clientY); if (!e.isPrimary && e.pointerType === 'touch' && q && b.contains(q)) b.click(); }); }
    // A swipe that scrolls the menu must not move the slider it began on.
    for (const b of document.querySelectorAll<HTMLInputElement>('#sheet input[type=range]')) { let was = b.value; b.addEventListener('pointerdown', () => { was = b.value; }); b.addEventListener('pointercancel', () => { if (b.value === was) return; b.value = was; b.dispatchEvent(new Event('input')); b.dispatchEvent(new Event('change')); }); }
    // Act on touch-down: browsers send no click for a second finger while the first holds the lever.
    const press = (id: string, f: () => void) => { const b = $<HTMLButtonElement>(id); b.onpointerdown = e => { if (e.button === 0 && !b.disabled && !swapped(id)) f(); }; b.onclick = e => { if (e.detail === 0) f(); }; }, swapped = (id: string) => performance.now() - (this.swapped[id] ?? 0) < 350;
    const hook = () => { if (this.loading) return; if (this.snow.plowing) { this.sound.clunk(this.snow.toggle() ? 0.3 : 0.12); this.slowTick(); return; } const w = this.world, h = w.hooked; if (h && this.snow.on && !this.ready && !this.inside.has(h.aircraft.id) && performance.now() > this.meant) { this.meant = performance.now() + 4000; this.toast(`Not ${this.level.zone.ties ? 'on its tie-downs' : 'in the box'} yet: ${this.toBox(h.aircraft)} Tap again to drop the bar here.`, 4, true); return; } if (h && performance.now() < this.watchPin) return; /* A second tap on Drop pin must do nothing. */ if (this.ready) { this.nextRound(); return; } if (h) { trouble.step('drop bar'); if (this.parkable) h.aircraft.parkingBrake = true; { const p = w.tug.body, e = h.eye; this.let = { id: h.aircraft.id, x: p.pos.x, z: p.pos.z, yaw: p.yaw, ex: e.x, ez: e.z }; } w.unhook(); if (h.aircraft.parkingBrake && this.inside.has(h.aircraft.id)) this.left = h.aircraft.id; if (!h.aircraft.parkingBrake) this.toast(this.rolls(h.aircraft) ? `Bar dropped with the brakes off, and the ramp runs downhill to the east. Tap ${h.aircraft === this.riding ? 'Call' : 'Set'} brakes!` : 'Bar dropped with the aircraft brakes off', 4, true, false, () => h.aircraft.parkingBrake || !!this.world.hooked); } else if (this.precise ? this.tryPin() : w.hookable) { const bar = (this.precise ? w.seated ?? this.back : w.hookable)!, off = bar.closestRing.off; trouble.step('pin in'); bar.hook(); this.moved.add(bar.aircraft.id); if (this.precise) this.watchPin = performance.now() + 1100; this.crew.reset(); this.sound.clunk(0.3); this.stats.offs.push(off); this.stats.hooks++; if (this.pinning) { this.cast.cue(this.stats.bumps + this.stats.rams + this.stats.misses ? 'rough' : 'hooked'); this.pinned = 'Pin in.'; if (this.shift >= 0) this.startMove(); else if (this.school.task) { this.over(); this.school.ended(); } else { this.ready = true; this.toast(`${this.pinned} Tap ${this.onward}, or release the brakes and try the tow.`, 5); } this.slowTick(); return; } } this.slowTick(); };
    const brakes = () => { if (this.loading) return; if (this.snow.plowing) { if (!this.snow.enough && performance.now() > this.meant) { this.meant = performance.now() + 4000; this.toast(`Only ${this.snow.percent}% clear. Tap again to go on anyway.`, 4, true, true); } else if (this.snow.walled) void this.toBlower(); else void this.toTug(); return; } if (this.bogged) { void this.toPlow(); return; } const { aircraft: a, person } = this.braked; if (a && person) { if (!this.world.hooked && this.rider.state === 'set') { this.toast('Hook up first. The brakes stay on until the pin is in.', 3, true, false, () => !!this.world.hooked); return; } const c = this.rider.call(a); if (c) { trouble.step(`${a.spec.name}: call brakes ${c}`); this.sound.shout(); this.slowTick(); } return; } if (a && a.parkingBrake && !this.world.hooked) { this.toast('Hook up first. The aircraft brakes stay on until the pin is in.', 3, true, false, () => !!this.world.hooked); return; } if (a) { trouble.step(`${a.spec.name}: ${a.parkingBrake ? 'release' : 'set'} brakes`); a.parkingBrake = !a.parkingBrake; a.body.rb.wakeUp(); this.slowTick(); } }; press('brakes', brakes);
    // Dropping the bar while anything can still roll takes a one-second hold, so a thumb that slips off the wheel does nothing.
    const hb = $<HTMLButtonElement>('hook'); let held = 0; const risky = () => { const h = this.world.hooked; return !!h && !this.ready && !this.parkable && performance.now() > this.watchPin && (!h.aircraft.parkingBrake || h.aircraft.speed > 0.05 || Math.abs(this.world.tug.forwardSpeed) > 0.05); };
    const down = () => { if (held) return; if (!risky()) { hook(); return; } hb.classList.add('hold'); held = window.setTimeout(() => { held = 0; hb.classList.remove('hold'); if (this.world.hooked && !this.paused) hook(); }, 1000); };
    this.cancelHold = () => { clearTimeout(held); held = 0; hb.classList.remove('hold'); }; const up = () => { if (!held) return; clearTimeout(held); held = 0; hb.classList.remove('hold'); this.toast(`${this.risk()} Set its brakes first, or hold Drop bar for a second.`, 4); };
    hb.onpointerdown = e => { if (e.button === 0 && !hb.disabled && !swapped('hook')) { hb.setPointerCapture(e.pointerId); down(); } }; hb.onpointerup = hb.onpointercancel = up; hb.onclick = e => { if (e.detail === 0) { if (risky()) this.toast(`${this.risk()} Set its brakes first.`, 4); else hook(); } };
    const view = () => { const order = CAMS.map(c => c[1]), c = this.scene; this.look(order[(order.indexOf(c.close && c.view !== 'pov' ? 'wing' : c.view) + 1) % order.length]); }; for (const [id, v] of CAMS) press(id, () => { this.look(v); this.cameras(false); }); press('camb', () => this.cameras(true)); press('gl', () => this.turnHead(1)); press('gr', () => this.turnHead(-1)); press('gear', () => this.nextGear()); /* A click leaves no focus ring behind once the driver is back on the keys. */ $('gear').addEventListener('mousedown', e => e.preventDefault());
    const plan = () => { this.scene.showPlan = !this.scene.showPlan; $<HTMLInputElement>('plan').checked = this.scene.showPlan; }; $('plan').onchange = plan;
    $('slack').oninput = () => { const mm = +$<HTMLInputElement>('slack').value, b = this.world.bars.values().next().value!; this.slack = this.world.extraPlay + mm / 2000 - b.play; this.world.extraPlay = this.slack; $('slackv').textContent = `${mm} mm`; };
    $('ballast').onchange = () => { if (this.turn) return; const f = +$<HTMLInputElement>('ballast').value / 100; this.ballast = f; const snap = this.snapshot(); snap.world.tug.ballast = this.base.ballast * f; this.rebuild(snap); }; $('ballast').oninput = () => { $('ballastv').textContent = `${(this.base.ballast * +$<HTMLInputElement>('ballast').value / 1e5).toFixed(1)} t`; };
    { const b = $<HTMLButtonElement>('ignite'); b.onpointerdown = e => { if (e.button === 0) this.ignite(); }; b.onclick = e => { if (e.detail === 0) this.ignite(); }; }
    for (const b of document.querySelectorAll<HTMLElement>('[data-tug]')) b.onclick = () => this.pickTug(b.dataset.tug as TugStyle);
    const power = $<HTMLInputElement>('power'), setPower = (v: number) => { this.strength = v / 100; power.value = String(v); $('powerv').textContent = `${v}%`; };
    // A tap on the tow angle shows pull, speed and weight below it.
    try { this.gauge.open = localStorage.getItem('tarmac-details') === '1'; } catch { /* private mode */ }
    const details = () => { this.gauge.open = !this.gauge.open; this.gauges(); try { localStorage.setItem('tarmac-details', this.gauge.open ? '1' : ''); } catch { /* private mode */ } }; $('tow').onclick = e => { details(); if (e.detail) $('tow').blur(); };
    // Drawing quality: picked by the game unless the player sets it.
    const gq = $<HTMLSelectElement>('quality'), NAMES = ['Low', 'Medium', 'High', 'Best'], tell = () => { gq.options[0].text = quality.pick === null ? `Automatic (${NAMES[quality.level].toLowerCase()} now)` : 'Automatic'; };
    try { const v = localStorage.getItem('tarmac-quality'); if (v && /^[0-3]$/.test(v)) quality.choose(+v as Detail); } catch { /* private mode */ } gq.value = quality.pick === null ? '' : String(quality.pick); quality.on(tell);
    gq.onchange = () => { trouble.step(`graphics ${gq.value || 'automatic'}`); quality.choose(gq.value ? (+gq.value as Detail) : null); try { localStorage.setItem('tarmac-quality', gq.value); } catch { /* private mode */ } };
    this.bindSky();
    // A tap that began somewhere else is not a tap on the card that has come up under the finger.
    { const CARDS = '#job,#result,#board,#sheet,#fault,#skybox,#jobsheet,#load'; let from: Element | null | undefined, up = 0; const at = (e: Event) => (e.target as Element).closest?.(CARDS) ?? null;
      addEventListener('pointerdown', e => { if (e.isPrimary) from = at(e); }, true);
      addEventListener('pointerup', e => { if (e.isPrimary) up = e.timeStamp; }, true);
      addEventListener('click', e => { const c = at(e), f = e.timeStamp - up < 1000 ? from : undefined; from = undefined; if (c && e.detail && f !== undefined && f !== c) { e.preventDefault(); e.stopImmediatePropagation(); } }, true); }
    try { const v = Number(localStorage.getItem('tarmac-power')); if (v >= 40 && v <= 200) setPower(v); } catch { /* private mode */ }
    power.oninput = () => { setPower(+power.value); try { localStorage.setItem('tarmac-power', power.value); } catch { /* private mode */ } };
    // Ticks stay as the player left them, like the sliders.
    const keep = (id: string, key: string, set: (on: boolean) => void) => { const b = $<HTMLInputElement>(id); try { b.checked = localStorage.getItem(key) !== 'off'; } catch { /* private mode */ } set(b.checked); b.onchange = () => { set(b.checked); if (this.world) this.slowTick(); try { localStorage.setItem(key, b.checked ? 'on' : 'off'); } catch { /* private mode */ } }; };
    keep('precise', 'tarmac-precise', on => { this.precise = on; }); keep('guide', 'tarmac-guide', on => { this.guide = on; }); keep('folding', 'tarmac-folding', on => { this.warns = on; }); keep('crew', 'tarmac-crew', on => { this.crew.on = on; this.crew.reset(); });
    { const c = $<HTMLSelectElement>('crewed'); try { const v = localStorage.getItem('tarmac-people'); if (v === 'always' || v === 'never') this.crewed = v; } catch { /* private mode */ } c.value = this.crewed; c.onchange = () => this.setCrewed(c.value as Crewed); }
    for (const id of ['coach', 'coach2']) $(id).onchange = () => { this.lessons.choose($<HTMLInputElement>(id).checked); this.showLessons(); if (this.world) this.slowTick(); }; this.showLessons();
    $('hookgame').onclick = () => void this.start('hookup');
    { const s = $<HTMLSelectElement>('heads'), h = this.scene.heads; s.value = h.mode; s.onchange = () => { h.mode = s.value as HeadMode; }; }
    $('surface').onchange = () => { this.surface = $<HTMLSelectElement>('surface').value || 'dry'; if (!this.snow.on) this.world.surface = this.ground(); };
    // Enter presses the yellow button of the card that is up, unless another button in it has the focus.
    const go = (e: KeyboardEvent) => {
      if (['sheet', 'board', 'fault', 'meet'].some(id => !$(id).hidden)) return false; if (this.loading) return true;
      for (const [card, id] of [['result', 'next'], ['job', $('goon').hidden ? 'begin' : 'goon']]) if (!$(card).hidden) { if ($(card).contains(e.target as Node) && !(e.target as HTMLElement).dataset?.tug || $(id).hidden) return false; $(id).click(); return true; }
      if (this.ready) { this.nextRound(); return true; } return false; 
    };
    $('toast').onclick = () => this.dropToast();
    addEventListener('keydown', e => { if (e.code === 'Escape') { if (!e.repeat && !this.sky.shown) this.escape(); return; } if (this.guest || this.sky.shown || this.menuUp && (this.foot.active || !!this.blower) && e.key !== '?' || (e.target as HTMLElement).matches?.('select,input')) return; if (e.metaKey || e.ctrlKey || e.altKey) return; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.repeat) { if (/Enter$/.test(e.code)) e.preventDefault(); return; } if (/Enter$/.test(e.code) && go(e)) { e.preventDefault(); return; } this.keys.add(e.code); this.sound.wake(); if (!this.world || this.loading) return; if (/^(Digit|Numpad)[123]$/.test(e.code) && (!this.turn || this.turn.driving)) this.setGear(+e.code.slice(-1) as Gear); if (e.code === 'KeyE') this.ignite(); if (e.code === 'KeyO' && !this.paused) this.hangar.press(); if (e.code === 'KeyF') this.readout.toggle(); if (/^Key[HP]$/.test(e.code) && !this.paused) down(); if (e.code === 'KeyB' && !this.paused) brakes(); if (e.code === 'KeyV') view(); if (e.code === 'KeyI') details(); if (e.code === 'KeyM') plan(); if (e.code === 'KeyN' && !this.paused) this.ride(); if (e.code === 'KeyL') { this.toast(`Headlights ${this.scene.heads.toggle() ? 'on' : 'off'}`, 1.5); $<HTMLSelectElement>('heads').value = this.scene.heads.mode; } if (e.key === '?' && ['board', 'fault'].every(id => $(id).hidden)) { if ($('sheet').hidden) { if ($('job').hidden) sheet(true, 'keys'); else { $('alljobs').click(); this.menus.show('keys'); } } else if (document.querySelector<HTMLElement>('[data-page=keys]')?.hidden === false) sheet(false); else this.menus.show('keys'); } }); addEventListener('keyup', e => { this.keys.delete(e.code); if (/^Key[HP]$/.test(e.code)) up(); }); addEventListener('blur', () => { this.keys.clear(); up(); });
    // Touch steering strip and drive lever. Both spring back to centre.
    const pad = (id: string, axis: 'x' | 'y', set: (v: number) => void) => { const el = $(id), knob = el.querySelector<HTMLElement>('i')!; const move = (e: PointerEvent) => { const r = el.getBoundingClientRect(), span = (axis === 'x' ? r.width : r.height) / 2 - 36, v = clamp((axis === 'x' ? e.clientX - r.left - r.width / 2 : e.clientY - r.top - r.height / 2) / span, -1, 1); knob.style.transform = axis === 'x' ? `translateX(${v * span}px)` : `translateY(${v * span}px)`; const d = Math.abs(v) < 0.06 ? 0 : (Math.abs(v) - 0.06) / 0.94; set(-Math.sign(v) * d ** 1.9); }; let mine = -1; el.onpointerdown = e => { if (mine >= 0 && el.hasPointerCapture(mine)) return; mine = e.pointerId; el.setPointerCapture(e.pointerId); el.classList.add('held'); if (axis === 'y') setTimeout(() => $('hud').classList.add('driven'), 4000); this.sound.wake(); move(e); }; el.onpointermove = e => { if (e.pointerId === mine && el.hasPointerCapture(e.pointerId)) move(e); }; el.onpointerup = el.onpointercancel = e => { if (e.pointerId !== mine) return; mine = -1; knob.style.transform = ''; el.classList.remove('held'); set(0); }; };
    pad('steer', 'x', v => { this.pad.steer = v; }); pad('drive', 'y', v => { this.pad.drive = v; }); const bk = $('brake'); bk.onpointerdown = e => { bk.setPointerCapture(e.pointerId); this.pad.brake = true; }; bk.onpointerup = bk.onpointercancel = () => { this.pad.brake = false; };
    const cv = $('view'), pts = new Map<number, { x: number; y: number }>(); cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.sound.wake(); };
    cv.onpointermove = e => { const p = pts.get(e.pointerId); if (!p) return; const o = this.scene.orbit, all = [...pts.values()], before = all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0, dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (all.length > 1) { const d = Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y); o.zoom = clamp(o.zoom * before / Math.max(20, d), 0.3, 3); } else if (this.scene.view !== 'wing' /* It looks straight down on the rings: turned, it would end up inside the tug. */) { o.az += (this.scene.view === 'pov' ? dx : -dx) * 0.006; o.el = clamp(o.el + dy * 0.005, -1.4, 1.4); } }; cv.onpointerup = cv.onpointercancel = e => pts.delete(e.pointerId); cv.addEventListener('wheel', e => { e.preventDefault(); this.scene.orbit.zoom = clamp(this.scene.orbit.zoom * Math.exp(e.deltaY * 0.001), 0.3, 3); }, { passive: false });
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(() => $('keys').classList.add('gone'), 60e3);
    const fingers = new Fingers(window); addEventListener('blur', () => fingers.lift());
    document.addEventListener('visibilitychange', () => { this.last = 0; if (document.hidden) { fingers.lift(); this.keys.clear(); } this.sound.sleep(document.hidden); this.guest?.part.sound.sleep(document.hidden); });
    // An iPhone only lets sound start when a finger lifts or taps, not when it lands, and stops it after a phone call.
    for (const type of ['pointerup', 'touchend', 'click']) addEventListener(type, () => this.sound.wake(), { capture: true, passive: true });
    const vol = $<HTMLInputElement>('volume'), setVol = (v: number) => { this.sound.volume = v / 100; vol.value = String(v); $('volumev').textContent = v ? `${v}%` : 'Off'; };
    try { const v = localStorage.getItem('tarmac-volume'); if (v !== null && +v >= 0 && +v <= 100) setVol(+v); } catch { /* private mode */ }
    vol.oninput = () => { setVol(+vol.value); try { localStorage.setItem('tarmac-volume', vol.value); } catch { /* private mode */ } };
  }
}
const trouble = new Trouble<Snap>();
const hot = (window as unknown as { claude?: { hot?: { data?: Snap; ready?: (f: (d?: Snap) => void) => void; snapshot?: (f: () => Snap) => void } } }).claude?.hot;
/** Every aircraft the job needs is in the saved place, and of the same type: an update of the game may have changed the job. */
const whole = (s: Snap) => { const l = ALL.find(q => q.id === s.level); return !l || (faceWest(l.site) ? l.site : undefined) === s.site && [...l.aircraft, ...l.parked ?? []].every(a => s.world.aircraft.some(q => q.id === a.id && q.type === a.type)) && /* A stand that became a hangar: its old neighbours would be in the way. */ s.world.aircraft.every(q => !q.id.startsWith('parked-') || (l.parked ?? []).some(a => a.id === q.id)); };
/** A saved place that can be gone back to: a job that exists, with every number in order. */
/** The plan of a hangar, kept from the moment it is made: thinking it out is most of the work, and it has to survive a look at the menu. */
const PLANS = 'tarmac-plans', plans = (): Record<string, (Pose | null)[]> => { try { const v = JSON.parse(localStorage.getItem(PLANS) ?? '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
const keepPlan = (id: string, p: (Pose | null)[] | null) => { try { const { [id]: _, ...rest } = plans(); localStorage.setItem(PLANS, JSON.stringify(p?.some(q => q) ? { ...rest, [id]: p } : rest)); } catch { /* private mode or full */ } };
const keptPlan = (L: Level) => { const p = plans()[L.id]; return Array.isArray(p) && p.length === L.aircraft.length && p.every(q => q === null || [q?.x, q?.z, q?.yaw].every(Number.isFinite)) ? p : null; };
const usable = (s?: Snap | null): s is Snap => { try { return usable_(s); } catch { return false; } };
const usable_ = (s?: Snap | null): boolean => !!s?.level && !!s.stats && !!TUGS[s.world.tug.type] && !!SURFACES[s.world.surface] && (s.level !== 'hookup' || HOOKUPS[s.round ?? 0]?.type === s.world.aircraft[0]?.type) && !!s.world && ALL.some(l => l.id === s.level || s.level === 'free' || s.level === 'hookup') && s.world.aircraft.every(a => AIRCRAFT[a.type]) && whole(s) && (s.level !== 'free' || AIRCRAFT[s.free]) && [s.world.tug, ...s.world.aircraft].every(q => Number.isFinite(q.pose?.x) && Number.isFinite(q.pose?.z) && Number.isFinite(q.pose?.yaw));
async function boot(d?: Snap) {
  try {
    trouble.step('page opened'); await loadDriver(); const g = new Game(); (window as unknown as { tow: unknown }).tow = { game: g, AIRCRAFT, TUGS, deg, quality };
    const cv = $('view'); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); trouble.lost(new Error('WebGL context lost')); });
    trouble.attach({
      snapshot: () => { if (!g.playing && !g.carded) return null; const s = g.snapshot(); return usable(s) ? s : null; }, job: () => g.playing || g.carded ? g.level.id : null, freeze: on => { g.frozen = on; if (on) g.hush(); },
      recover: (s, again) => { const own = g.school.abort(); g.foot.end(); return usable(s) && !again ? g.start(s.level, s) : g.start(own?.level ?? g.level.id); },
      extra: () => { const m = g.scene.renderer.info.memory; return `${g.level?.name ?? 'no job'}, ${g.scene.view} view, ${g.world?.aircraft.length ?? 0} aircraft, ${m.geometries} shapes, ${m.textures} textures`; },
    });
    // An update of the page hands its state over. Otherwise go back to where a recent visit stopped, unless that keeps failing.
    const b = trouble.before, well = !!b && (!trouble.fell || b.falls < 2), back = d ?? (well ? b!.snap : null), /* Snow and the turnaround begin anew, but still come first. */ open = well && [...ALL, TURN].some(l => l.id === b!.job) ? b!.job! : null, ok = usable(back);
    const first = () => (typeof PREVIEW !== 'undefined' ? PREVIEW === 'turn' ? TURN : SNOWS.find(l => l.id === PREVIEW) ?? SNOWS[0] : inOrder(ALL).find(l => !saved()[l.id]) ?? SHIFT[0]).id; if (typeof PREVIEW === 'undefined' && (!ok || back.card)) await g.welcome(ok ? back.level : open ?? first()); else if (ok) try { await g.start(back.level, back); } catch (e) { console.warn(e); trouble.forget(); await g.start(first()); } else await g.start(first()); hot?.snapshot?.(() => g.snapshot()); $('load').remove(); if (trouble.fell && !d) trouble.tellFall(); else if (ok && !d && !g.carded && !g.opening.active) g.toast('Carrying on where you were.', 4);
    const loop = (t: number) => { if (!(window as unknown as { hold?: boolean }).hold) try { g.frame(t); } catch (e) { trouble.caught('The game hit an error', e, { broken: true }); } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  } catch (e) { $('load').textContent = 'The game could not start.'; trouble.caught('The game could not start', e, { reload: true }); }
}
if (hot?.ready) hot.ready(d => void boot(d)); else void boot(hot?.data);
