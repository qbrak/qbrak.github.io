import { furthestOut, type TugStyle, styledTug, AIRCRAFT, PICK_UP, SURFACES, TUGS, TowWorld, SQUARE, clamp, deg, overhang, overlaps, planHull, patchesAt, patchesHit, predictPath, rad, toWorld, wrap, tugFor, tugPoseFor, type Aircraft, type Clearance, type Gear, type Patch, type Pose, type SavedState, type Towbar, type WorldEvent } from '../engine/index.ts';
import type { DialLook } from '../render/angle-dial.ts';
import { loadDriver } from '../render/driver.ts';
import { AIR } from '../render/air.ts';
import { Weather } from '../render/weather.ts';
import { SkyPanel } from './sky-panel.ts';
import type { HeadMode } from '../render/headlights.ts';
import { TowScene, type View } from '../render/scene.ts';
import { quality, type Level as Detail } from '../render/gfx/quality.ts';
import { drawInstruments, readings } from './instruments.ts';
import { Board } from './board.ts';
import { HOOKUPS, LEVELS, SHIFT, STACKS, hookupLevel, type Level } from './levels.ts';
import { Coach, LESSONS, Lessons, onStrip, type Advice } from './coach.ts';
import { Crew, FOLD, wheelWord, type CrewCall } from './crew.ts';
import { Rider, brakeTarget } from './rider.ts';
import { Signs } from './signs.ts';
import { Walkers, type StopCall } from './walkers.ts';
import { EngineLife, LAST_WORDS } from './engine-life.ts';
import { Trouble } from './trouble.ts';
import { Sound } from './sound.ts';
import { Revs, engineOf } from './engine-sound.ts';
import { Readout } from './readout.ts';
import type { Walk } from '../walk/walk.ts';
import { HangarDoor } from './hangar-door.ts';
import { Foot } from '../walk/foot.ts';
import { School } from '../training/school.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
/** When people watch the wings: on the big aircraft of the shift, on every job, or never. */ type Crewed = 'big' | 'always' | 'never';
interface Stats { touches: number; pins: number; limits: number; tips: number; time: number; minGap: number; bumps: number; rams: number; misses: number; bill: number; hooks: number; offs: number[]; /** Times the engine died. */ stalls?: number; /** Times the slack was taken up too fast. */ slams?: number }
interface Snap { level: string; free: string; world: SavedState; stats: Stats; round?: number; pinning?: boolean; planned?: (Pose | null)[]; /** The job was over, and the player was looking around. */ done?: boolean; /** The start card was still up. */ card?: boolean; /** What the crew has said so far. */ crew?: { calls: StopCall[] } }
/** The rings meeting faster than this is a hard hit, m/s. */ const HARD = 0.18;
const fresh = (): Stats => ({ touches: 0, pins: 0, limits: 0, tips: 0, time: 0, minGap: Infinity, bumps: 0, rams: 0, misses: 0, bill: 0, hooks: 0, offs: [] });
/** Results by level id: 1 parked, 2 clean. */
const saved = (): Record<string, number> => { try { const v = JSON.parse(localStorage.getItem('tarmac-done') ?? '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; /* private mode */ } };
const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
/** Repair bill for a touch, in dollars: more for a bigger aircraft and a harder knock (game rule, not real prices). */
const PRICE: Record<string, number> = { Pistons: 1, Turboprops: 3, Jets: 8, Airliners: 14 };
const repair = (group: string, speed: number) => Math.round(PRICE[group] * (900 + 22000 * Math.min(speed, 2)) / 100) * 100;
const money = (v: number) => `$${v.toLocaleString('en-US')}`;
const nameOf = (w: TowWorld, id: string) => w.aircraft.find(a => a.id === id)?.spec.name ?? (id === 'tug' ? 'the tug' : `the ${id}`);

/** Camera buttons, in order. */
const CAMS: [string, View][] = [['cpov', 'pov'], ['cchase', 'chase'], ['ctop', 'top'], ['cring', 'wing']];
/** Contact speed that knocks the bar off the nose gear, m/s, and how far to back away for the refit, m (game rules). */
const RAM = 0.12, BACK_OFF = 1.2;
/** Degrees off the line that still count as parked straight. */ const STRAIGHT = 10;
const GLANCES = [['gl', 0.9], ['gb', 2.95], ['gr', -0.9]] as const;

class Game {
  /** Two people at the wingtips and one in the cockpit, in place of the automatic crew stop. In the shift they join when the aircraft get big; the menu can have them always or never. */ crewed: Crewed = 'big'; readonly walkers = new Walkers(); readonly rider = new Rider(); /** The aircraft that person sits in. */ private riding: Aircraft | null = null; private readonly signs = new Signs();
  readonly weather = new Weather(); private sky!: SkyPanel; /** Rain, snow and ice change how the tyres hold. The player's choice, off to begin with. */ private grip = false;
  readonly board = new Board(); /** The player's own plan for a hangar, by aircraft. */ private planned: (Pose | null)[] = [];
  /** An error is on screen: nothing moves. */ frozen = false; /** A job is being set up, so the world and the level do not match yet. */ private loading = false;
  /** In a hookup round: the hookup game itself, or the first half of a shift job. */ private pinning = false; /** How the hookup half of this shift job went. */ private pinned = '';
  world!: TowWorld; level!: Level; stats = fresh(); done = false; paused = true; readonly scene: TowScene; readonly sound = new Sound(); private revs = new Revs(); private readout = new Readout(document.querySelector<HTMLElement>('#sheet h1')!); readonly crew = new Crew(); /** Says where the wheel belongs while pushing. */ private coach = new Coach(); private readonly lessons = new Lessons(() => localStorage); private tip: Advice | null = null; private word = ''; private wordAge = 0; /** Pulled back far enough, and still pulling. */ private again = false; /** Throttle strength from the menu. */ strength = 1;
  private keys = new Set<string>(); private pad = { steer: 0, drive: 0, brake: false }; private last = 0; private hud = 0; private slow = 0; private near: Towbar | null = null; private toastAt = 0; /** Said once about the aircraft brakes since the lever was last let go. */ private told = false; private call: CrewCall | null = null; private hushed = new Map<string, number>(); private keepUntil = 0; private free = 'c208'; private get movers() { return this.world.aircraft.filter(a => this.level.aircraft.some(q => q.id === a.id)); } private round = 0; private precise = true; private bumped = false; private ready = false; private knocked = false; private pathAt = 0; private heading: 1 | -1 = -1; private guide = true; private inside = new Set<string>(); /** Aircraft that have been towed in this job, so one that stands just outside is a miss and not a start. */ private moved = new Set<string>(); private touched = new Map<string, number>(); private slack = 0; private ballast: number | null = null; private surface = 'dry';
  constructor() {
    this.weather.air.hour = matchMedia('(pointer: coarse)').matches ? 9.5 : 16.85; /* First visit: a fine October afternoon with the sunset on its way. On a phone or tablet it is morning, with the whole day before the sunset. */ this.weather.step(0);
    try { const v = localStorage.getItem('tarmac-view'); this.pick = CAMS.find(c => c[1] === v)?.[1] ?? null; } catch { /* private mode */ }
    try { const t = localStorage.getItem('tarmac-tug'); if (t === 'green' || t === 'white') this.style = t; } catch { /* private mode */ }
    this.scene = new TowScene($<HTMLCanvasElement>('view')); addEventListener('resize', () => this.fit()); this.fit(); this.bind(); this.menu(); this.foot = new Foot(this, $('getup'), t => this.toast(t, 5));
  }
  /** The picture fills the window, unless the training computer has it. */
  fit() { const b = this.school.box, w = b?.clientWidth || innerWidth, h = b?.clientHeight || innerHeight; this.scene.resize(w, h); }
  /** The training computer in the line room: see src/training. */ readonly school = new School<Snap>(this);
  /** Sit down at it. */ train(walk: Walk) { return this.school.open(walk); }
  /** On foot: see src/walk. */ readonly foot: Foot; /** The hangar's door, for the driver and the walker. */ readonly hangar = new HangarDoor(this.sound, $<HTMLButtonElement>('door'), (t, s, bad) => { if (bad) this.sound.shout(); this.toast(t, s, bad); });
  /** For the job board in the line room. */ get jobs() { const d = saved(); return SHIFT.map(l => ({ id: l.id, type: l.aircraft[0].type, name: l.name, done: !!d[l.id] })); }
  play(id: string) { void this.start(id); }
  /** Getting up is possible with no card open. */
  get walkable() { return !!this.world && !this.school.task && !this.loading && !this.frozen && !this.paused && ['sheet', 'job', 'result', 'board', 'fault'].every(id => $(id).hidden); }
  /** The job stands still while the driver is off the tug, exactly as it was left. */
  hold(on: boolean) { if (!on && this.world?.door) this.world.door.walker = null; trouble.step(on ? 'off the tug, on foot' : 'back on the tug'); this.paused = on; this.last = 0; this.keys.clear(); if (on) { this.pad = { steer: 0, drive: 0, brake: false }; this.hush(); } }
  /** Engine down to a faint idle, tyres and brakes silent: nothing moves for now. */
  hush() { if (this.world) try { const e = engineOf(this.world.tug.spec); this.revs.step(e, 0.2, this.life.state, 0, 0); this.sound.bed(e, this.revs.rpm, 0, 0, 0, false); this.sound.weather(AIR, this.scene.indoors, false); this.hangar.quiet(); } catch (e) { console.warn(e); /* Silence is never worth a card that does not come up. */ } }
  private freeLevel(type: string): Level {
    const s = AIRCRAFT[type], tug = tugFor(s).id; return { id: 'free', name: s.name, brief: 'Open ramp. Pull it, push it, find its limits.', how: 'No rush and no rules here.', tug, zone: { x: 0, z: -45 - s.length, w: s.span + 5, d: s.length + 5 }, aircraft: [{ id: type, type, pose: { x: 0, z: 10, yaw: Math.PI / 2 } }], plan: [{ x: 0, z: -45 - s.length + (s.noseOverhang + (s.taildragger ? 0 : s.wheelbase)) - s.length / 2, yaw: Math.PI / 2 }] };
  }
  async start(id: string, snap?: Snap, keep = false) {
    if (this.loading) return; this.loading = true; trouble.step(`set up ${id}${snap ? ' from a saved place' : ''}`);
    try { await this.setUp(id, snap, keep); } finally { this.loading = false; } trouble.step(`ready: ${this.level.name}`);
  }
  private async setUp(id: string, snap?: Snap, keep = false) {
    this.cancelHold(); this.hush(); this.hangar.quiet(); if (this.sky.shown) this.sky.open(false); if (id === 'free' && snap) this.free = snap.free;
    if (snap) this.round = snap.round ?? 0; else if (id !== 'hookup' || !keep) this.round = 0;
    const L = this.level = id === 'hookup' ? hookupLevel(this.round) : id === 'free' ? this.freeLevel(this.free) : this.school.task?.level ?? [...SHIFT, ...STACKS, ...LEVELS].find(l => l.id === id) ?? SHIFT[0], old = this.world; this.paused = true;
    if (snap) { this.world = await TowWorld.restore(snap.world, L.obstacles, L.door); this.stats = { ...fresh(), ...snap.stats, minGap: snap.stats.minGap ?? Infinity }; this.surface = snap.world.surface; this.slack = snap.world.extraPlay; const b = this.world.tug.spec.ballast / this.base.ballast; this.ballast = Math.abs(b - 1) < 0.005 ? null : b; }
    else {
      const w = this.world = await TowWorld.create(), a = L.aircraft[L.order?.[0] ?? 0], base = styledTug(TUGS[L.tug], this.style), spec = { ...base, ballast: this.ballast === null ? base.ballast : this.ballast * base.ballast };
      const H = L.hookup ?? { back: id === 'first' || id === 'free' ? 0 : 3, side: 0.35, yaw: 4, bar: 0 }, gap = H.back, bar = rad(H.bar), p = tugPoseFor(AIRCRAFT[a.type], spec, a.pose, bar, 1);
      if (gap) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); p.x -= c * gap + s * H.side; p.z += s * gap - c * H.side; p.yaw += rad(H.yaw); }
      w.setTug(spec, p); for (const q of [...L.aircraft, ...(L.parked ?? [])]) w.addAircraft(q.id, q.type, q.pose).paint = `${L.id} ${q.id}`; L.obstacles?.forEach(o => w.addObstacle(o)); if (L.door) w.addDoor(L.door); w.extraPlay = this.slack; w.aircraft[0].steer = AIRCRAFT[a.type].taildragger ? 0 : bar; for (let i = 0; i < 60; i++) w.step();
      if (!gap) { w.hook(); w.aircraft[0].parkingBrake = false; } if (!keep) this.stats = fresh();
    }
    this.planned = snap?.planned ?? L.aircraft.map(() => null); this.board.close(); $('planit').hidden = $('jobplan').hidden = !L.stack;
    this.pinning = snap ? id === 'hookup' || !!snap.pinning && !this.world.hooked : !!L.hookup?.back; this.pinned = '';
    for (const q of L.parked ?? []) this.world.bars.get(q.id)!.stowed = true;
    this.near = this.world.hooked ?? this.closest(); this.world.drainEvents(); this.hangar.begin(this.world); this.done = !!snap?.done; this.keepUntil = 0; this.crew.reset(); this.coach.reset(); this.tip = null; this.word = ''; this.call = null; this.hushed.clear(); this.inside.clear(); this.moved.clear(); this.touched.clear(); this.scene.spot = L.parked || L.stack || L.plan.length === 1 ? L.zone : null; old?.dispose(); this.ready = this.knocked = this.bumped = false; this.left = ''; this.slamAt = -9; $('toast').classList.remove('on'); if (snap && id === 'hookup') this.ready = !this.done && !!this.world.hooked; /* Nothing said or done in the last job counts in this one. */ this.face(false); this.scene.load(this.world, id === 'hookup' ? null : L.zone, this.ghosts(), L.stack ? L.name : 'Workshop', L.site); this.away = false; this.scene.view = this.school.task ? 'chase' : this.pick ?? (L.parked && !this.pinning && !this.people ? 'top' : 'chase'); this.lookTo(0); this.showView(); this.world.surface = this.ground(); this.muster(); if (snap?.crew) this.walkers.calls.push(...snap.crew.calls); await this.scene.warm(); this.scene.showPlan = !!L.parked || !!L.stack; $('title').textContent = L.name; $('result').hidden = $('sheet').hidden = true; $('back').hidden = !this.done; this.paused = false; this.last = 0; this.syncSettings(); this.life.reset(this.style === 'burgundy'); this.showGear(); this.slowTick(); if (this.done) return; if (snap && !snap.card || keep || this.school.task) this.toast(L.brief, 6); else this.startCard();
  }
  /** Does this job have people at the wingtips and in the cockpit? A round of hookups and a lesson at the training computer are about the towbar, so nobody comes along there. */
  private get people() { return this.crewed !== 'never' && this.level.id !== 'hookup' && !this.school.task && (this.crewed === 'always' || !!this.level.walkers); }
  /** What the weather or the menu puts under the tyres. */
  private ground() { return this.grip ? this.footing() : SURFACES[this.surface]; }
  /** Send the crew to the aircraft: walkers to the wingtips, someone up into the cockpit. */
  private muster() {
    const a = this.world.hooked?.aircraft ?? this.movers[0], on = this.people; this.riding = on ? a : null; this.rider.reset(this.riding); for (const q of this.world.aircraft) if (q !== a) q.pedal = 0;
    this.scene.icy = this.world.surface.mu < 0.3; if (on) this.walkers.place(this.world, a); this.scene.setCrew(on ? this.walkers.walkers : null); this.signs.show(on); document.body.classList.toggle('people', on);
  }
  /** Change who watches the wings, on the same spot. */
  private setCrewed(v: Crewed) { this.crewed = v; try { localStorage.setItem('tarmac-people', v); } catch { /* private mode */ } if (!this.world || this.people === !!this.riding) return; for (const a of this.world.aircraft) a.pedal = 0; this.call = null; this.crew.reset(); this.muster(); this.slowTick(); }
  /** With people out there nothing stops the tug but the driver. It only runs a little slower while the nose wheel nears its limit, as a careful foot would. */
  private easeOnly(c: CrewCall): CrewCall { return { cap: Math.max(c.cap, 0.45), stop: false, out: null, wheel: 0, help: false, say: null }; }
  /** One frame of the crew: what they see, signal and do. */
  private crewWork(dt: number, ask: number) {
    if (!this.riding) return; const h = this.world.hooked; if (h && h.aircraft !== this.riding) { /* Whoever climbs out leaves the brakes on. */ this.riding.pedal = 0; if (!this.riding.parkingBrake) { this.riding.parkingBrake = true; this.riding.body.rb.wakeUp(); } this.riding = h.aircraft; this.rider.reset(h.aircraft); }
    this.scene.icy = this.world.surface.mu < 0.3; this.walkers.update(this.world, h, dt, ask); if (this.walkers.whistle) this.sound.whistle(this.walkers.whistle === 'long');
    const did = this.rider.update(this.riding, dt, this.world.surface.mu); if (did) { this.sound.radio(); this.slowTick(); }
  }
  /** The brakes button speaks to this aircraft, and to the person in it if there is one. */
  private get braked() { return brakeTarget(this.runaway ?? null, this.world.hooked?.aircraft ?? null, this.near?.aircraft ?? null, this.riding); }
  /** In the middle of a job, not on a card. */
  get playing() { return !!this.world && !this.loading && !this.paused && !this.done; }
  /** On the start card of a job. */ get carded() { return !!this.world && !this.loading && !$('job').hidden; }
  snapshot(): Snap { return this.school.kept ?? { level: this.level.id, free: this.free, world: { ...this.world.save(), surface: this.surface }, stats: this.stats, round: this.round, pinning: this.pinning, planned: this.planned, done: this.done, card: this.carded, crew: { calls: this.walkers.calls.map(c => ({ ...c })) } }; }
  private ghosts() { const L = this.level; return (L.stack ? this.planned : L.plan).flatMap((pose, i) => (pose ? [{ pose, id: L.aircraft[i].id }] : [])); }
  /** Open the plan board. Play stops while it is up. */
  private openBoard() {
    const L = this.level; if (!L.stack || this.loading) return; trouble.step('plan board open'); const was = this.paused; this.paused = true;
    const parked = new Map<number, Pose>(); L.aircraft.forEach((q, i) => { const a = this.world.aircraft.find(b => b.id === q.id)!; if (this.inside.has(q.id) && a.parkingBrake && this.world.hooked?.aircraft !== a) parked.set(i, { ...a.pose }); });
    void this.board.open({ zone: L.zone, obstacles: L.obstacles ?? [], aircraft: L.aircraft, solution: L.plan, order: L.order ?? [] }, this.planned, parked, p => { this.planned = p.map((q, i) => (parked.has(i) ? null : q)); this.scene.setPlan(this.ghosts()); this.scene.showPlan = true; this.paused = was; this.last = 0; trouble.step('plan board done'); });
  }
  /** What makes the message on screen out of date, so that it goes as soon as the driver has done it. */ private obeyed: (() => boolean) | null = null; private toastFrom = 0;
  /** `gone` says when the message no longer holds. */
  toast(t: string, s = 3, bad = false, keep = false, gone?: () => boolean) { if (performance.now() < this.keepUntil && !keep) return; this.obeyed = gone ?? null; this.toastFrom = performance.now(); if (keep) this.keepUntil = performance.now() + s * 1000; const e = $('toast'); e.textContent = t; e.className = bad ? 'bad on' : 'on'; this.toastAt = performance.now() + s * 1000; }

  frame(ms: number) {

    const began = performance.now();
    const dt = this.last ? Math.min(0.1, (ms - this.last) / 1000) : 0; if (this.last && this.playing) quality.frame(ms - this.last); this.last = ms; if (!this.world || this.loading || this.frozen) return;
    this.weather.step(dt, this.paused && !this.foot.active);
    if (this.school.show) { this.school.show(dt, ms); return; }
    if (this.foot.active) { this.hangar.tick(dt, this.scene.camera.position); this.foot.frame(dt, ms); if (this.foot.active) { this.scene.render(); if (ms - this.hud > 45) { this.hud = ms; this.sound.weather(AIR, this.scene.indoors, true); } } return; } this.foot.watch(ms);
    if (this.paused) this.hangar.quiet(); else { this.input(dt); this.hangar.tick(dt, this.scene.camera.position); this.world.advance(dt); if (!this.done) this.stats.time += dt; for (const e of this.world.drainEvents()) this.event(e); }
    this.near = this.world.hooked ?? this.closest(); this.scene.update(dt, ms / 1000, this.near); this.scene.insets = this.riding ? this.signs.draw(this.walkers.walkers, this.scene, this.playing && !this.pinning) : []; this.scene.render();
    if (ms - this.hud > 45) { const gap = Math.min(0.2, (ms - this.hud) / 1000); this.hud = ms; this.gauges(); { const t = this.world.tug, e = engineOf(t.spec), v = Math.abs(t.forwardSpeed), run = !this.paused; this.revs.step(e, gap, this.life.state, run ? t.revShare : 0, run ? t.load : 0); this.sound.bed(e, this.revs.rpm, this.revs.load, v, t.brake, run); this.sound.weather(AIR, this.scene.indoors, run || this.sky.shown); } if (ms > this.toastAt) $('toast').classList.remove('on'); }
    this.showEngine(dt, ms / 1000); this.pointer(); if (ms - this.pathAt > 60) { this.pathAt = ms; this.path(); }
    if (ms - this.slow > 160) { this.slow = ms; this.slowTick(); }

    this.readout.frame(ms, performance.now() - began, this.scene, `${this.level.id} ${this.style}`);
  }
  /** Where the wings and tail will go if the wheel stays as it is. A guide only: it never touches the physics. */
  private path() {
    const w = this.world, h = w.hooked, t = w.tug, v = t.forwardSpeed; if (Math.abs(t.throttle) > 0.03) this.heading = t.throttle > 0 ? 1 : -1; else if (Math.abs(v) > 0.1) this.heading = v > 0 ? 1 : -1;
    if (!this.guide || !h || h.aligning || this.done) { this.scene.setPath(null, [], 0); return; }
    const a = h.aircraft, hull = planHull(a.spec), poses = predictPath(h, t.steerAngle, this.heading, clamp(a.spec.span, 9, 30)).map(q => q.aircraft);
    const reach = a.radius + 30, near = w.aircraft.filter(q => q !== a && Math.hypot(q.body.pos.x - a.body.pos.x, q.body.pos.z - a.body.pos.z) < q.radius + reach).map(q => this.outline(q));
    const walls = w.obstacles.map(o => { const c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: o.x + i * o.w / 2 * c + j * o.d / 2 * s, z: o.z - i * o.w / 2 * s + j * o.d / 2 * c })); });
    // Outlines first, which is quick. Where they cross, piece by piece with heights, so a low wing may pass under a high one.
    let hit = Infinity; for (let i = 0; i < poses.length && hit === Infinity; i += 3) { const p = hull.map(q => toWorld(q, poses[i])), close = near.filter(o => overlaps(p, o.hull)); if (walls.some(o => overlaps(p, o)) || close.length && close.some(o => patchesHit(patchesAt(a.spec, poses[i]), o.parts)) || this.hangar.ahead(a, poses[i], i * 0.2, v)) hit = i; }
    this.scene.setPath(a.spec, poses, hit);
  }
  private outlines = new Map<string, { key: string; hull: { x: number; z: number }[]; parts: Patch[] }>();
  /** Ground outline and pieces of a standing aircraft, worked out again only when it has moved. */
  private outline(q: Aircraft) { const p = q.pose, key = `${q.spec.id} ${p.x.toFixed(2)} ${p.z.toFixed(2)} ${p.yaw.toFixed(3)}`; let o = this.outlines.get(q.id); if (o?.key !== key) this.outlines.set(q.id, o = { key, hull: planHull(q.spec).map(v => toWorld(v, p)), parts: patchesAt(q.spec, p) }); return o; }
  /** Arrow and distance to the parking box, which is often behind the driver when pulling. */
  private pointer() { if (this.pinning || this.level.id === 'hookup') { $('box').hidden = true; return; } const z = this.level.zone, a = this.world.hooked?.aircraft, p = a?.body.pos ?? this.world.tug.body.pos, out = a ? overhang(a.spec, a.pose, z) : Math.max(Math.abs(p.x - z.x) - z.w / 2, Math.abs(p.z - z.z) - z.d / 2), e = $('box'); e.hidden = out <= 0; if (out > 0) { e.querySelector('svg')!.style.transform = `rotate(${this.scene.bearing(z)}rad)`; e.querySelector('span')!.textContent = `${this.level.stack ? 'Hangar' : 'Box'}${this.school.task ? '' : ` ${out < 1 ? '< 1' : Math.round(out)} m`}`; } }
  private closest() { let b: Towbar | null = null, d = 14; for (const q of this.world.bars.values()) { if (q.stowed) continue; const e = q.eye, t = this.world.tug.body.pos, m = Math.hypot(e.x - t.x, e.z - t.z); if (m < d) { d = m; b = q; } } return b; }
  private input(dt: number) {
    const k = this.keys, t = this.world.tug, on = (...c: string[]) => c.some(x => k.has(x)) ? 1 : 0, kd = on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown'), ks = on('KeyA', 'ArrowLeft') - on('KeyD', 'ArrowRight');
    // Nosing up to the bar: the driver rides the pedal, and lifts off when the bar is hit.
    const nosing = this.precise && !this.world.hooked && this.near ? this.near.closestRing : null, slow = !!nosing && nosing.off < 1.3;
    const ease = (v: number, to: number, r: number) => v + clamp(to - v, -r * dt, r * dt), gentle = on('ShiftLeft', 'ShiftRight') ? 0.35 : 1;
    // A boot on a pedal, not a switch: drive and brake come on over about a second and lift off quickly.
    const h = this.world.hooked, held = !!h?.aircraft.parkingBrake, raw = this.pad.drive || kd * gentle, turn = this.pad.steer || ks * gentle, ask = this.bumped && raw * (nosing?.end ?? 1) > 0 ? 0 : raw, call = this.call = h && !h.aligning ? this.riding ? this.easeOnly(this.crew.watch(h, dt, ask, turn)) : this.crew.watch(h, dt, ask, turn) : null, goal = this.engine(dt, raw, h, call, nosing?.off ?? 9) ? 0 : held ? clamp(ask, -0.3, 0.3) : call?.stop ? 0 : ask;
    if (Math.abs(raw) < 0.02 || raw * (nosing?.end ?? 1) < 0) this.bumped = false;
    this.crewWork(dt, ask);
    if (call?.say) { this.sound.shout(); this.toast(call.say, 4, true, false, () => !this.call?.out); }
    if (Math.abs(raw) < 0.02) this.told = false; if (held && Math.abs(ask) > 0.05 && !this.told) { this.told = true; this.toast('The aircraft brakes are still on. Tap Release brakes.', 4, true, false, () => !this.world.hooked?.aircraft.parkingBrake); }
    t.throttle = ease(t.throttle * goal < 0 ? 0 : t.throttle, goal, Math.abs(goal) > Math.abs(t.throttle) ? 0.6 : 2.5); t.steer = ease(t.steer, call?.help ? call.wheel : turn, 1.5); t.pace = this.strength; t.pickUp = PICK_UP * this.strength; t.speedLimit = call && call.cap < t.spec.maxSpeed ? call.cap : slow ? nosing!.off < 0.2 ? 0.15 : 0.36 : t.spec.maxSpeed; const v = t.forwardSpeed, foot = this.pad.brake || k.has('Space'), over = !!call && Math.abs(v) > call.cap + 0.12, back = ask * v < 0 && Math.abs(v) > 0.15;
    // Over the crew's speed, or with the lever pulled against the way it rolls, the tug brakes itself, more gently than with the pedal.
    t.brake = foot || call?.stop || this.life.off || over || back ? Math.min(foot ? h ? 0.7 : 1 : call?.stop || this.life.off ? 0.35 : 0.14, t.brake + dt * (foot && h ? 0.6 : h ? 1.2 : 3)) : 0;
  }
  /** The burgundy tug's moods. The other two always run. */ readonly life = new EngineLife(); private puffAt = 0; /** The light explains itself in words twice, and after that it is on its own. */ private hints = 2;
  /** Follow the engine for a moment, and tell the driver what it is up to. True while there is no pull. */
  private engine(dt: number, ask: number, h: Towbar | null, call: CrewCall | null, near: number) {
    const e = this.life, t = this.world.tug, news = e.update(this.done ? 0 : dt, { ask, pace: Math.abs(t.forwardSpeed) / Math.max(0.1, t.gearSpeed), towing: !!h && !h.aircraft.parkingBrake, heavy: h ? h.aircraft.mass / t.mass : 0, busy: near < 3 || !!h?.aligning || !!call?.stop || !!call?.out });
    if (news === 'cough') { this.puffAt = 0; if (this.hints-- > 0) this.toast(e.cause === 'idle' ? 'The engine light is blinking: too long at idle. Drive a little.' : e.cause === 'haul' ? 'The engine light is blinking: it is too hot. Let go of the lever for a moment.' : 'The engine light is blinking: too much strain. Ease off the lever.', 5, true); }
    if (news === 'saved') this.toast('Saved it. The engine is running again.', 2.5);
    if (news === 'died') { trouble.step('engine died'); /* The words below come first, and the reminder after them. */ this.fresh('engine off', 6); this.stats.stalls = (this.stats.stalls ?? 0) + 1; this.sound.dies(); this.scene.flinch(); this.scene.puff(1, 1.7); this.scene.puff(0.2, 1.3); this.toast(LAST_WORDS[(this.stats.stalls - 1) % LAST_WORDS.length], 4, true); }
    if (news === 'started') { trouble.step('engine started'); this.sound.clunk(0.2); for (let i = 0; i < 3; i++) this.scene.puff(0.8, 1.2); }
    if (e.state === 'cough' && (this.puffAt -= dt) < 0) { this.puffAt = 0.45 + Math.random() * 0.5; this.sound.cough(); this.scene.puff(0.9); this.scene.puff(0.6, 0.7); }
    this.scene.shake = e.state === 'cough' ? 1 : e.state === 'cranking' ? 0.7 : 0; if (e.state === 'dead' && Math.abs(ask) > 0.05 && this.fresh('engine off', 6)) this.toast('The engine is off. Tap Start engine.', 3, true, false, () => this.life.state !== 'dead');
    return e.off;
  }
  /** Turn the key. */
  private ignite() { if (this.paused || !this.life.start()) return; this.sound.crank(); }
  private showEngine(dt: number, now: number) { const e = this.life, lit = e.light(now), m = $('mil'); m.hidden = !e.warning || this.done || this.paused; m.classList.toggle('lit', lit); this.scene.dash(dt, { rpm: e.off ? 0 : this.world.tug.rpm, heat: e.heat, warn: lit }); const s = this.life.state, b = $<HTMLButtonElement>('ignite'), on = this.life.off && !this.done; b.hidden = !on; $('gears').classList.toggle('off', on); b.disabled = s === 'cranking'; b.textContent = s === 'cranking' ? 'Starting' : 'Start engine'; }
  /** True at most once every `s` seconds for each key, so a warning is not repeated while nothing has changed. */
  private fresh(key: string, s = 20) { const now = performance.now(); if (now < (this.hushed.get(key) ?? 0)) return false; this.hushed.set(key, now + s * 1000); return true; }
  /** Times the player has been told what a slam is. */ private taught = 0; private slamAt = -9;
  /** The slack ran out. Everything here follows from the speed at which the rings met, and the load on the pin is in the physics already. */
  private slam(id: string, v: number, pull: boolean) {
    const b = this.world.bars.get(id); if (!b) return; this.sound.clang(v, b.spec.length); this.scene.jolt(id, v, pull); if (v < HARD || this.world.time - this.slamAt < 0.5) return; this.slamAt = this.world.time; this.stats.slams = (this.stats.slams ?? 0) + 1; this.scene.flinch();
    try { navigator.vibrate?.(Math.round(20 + 160 * v)); } catch { /* not allowed here */ }
    if (this.taught < 2 && Math.abs(this.world.tug.throttle) > 0.05 && !this.pad.brake && !this.keys.has('Space')) { this.taught++; this.toast(this.world.time - this.changedDown < 3 ? 'That was a hard jerk on the bar. Slow down before you change to a lower gear.' : 'That was a hard jerk on the bar. Ease the lever on until the airplane moves with you. Then faster.', 4, true); }
  }
  private event(e: WorldEvent) {
    if (e.type === 'contact' || e.type === 'pin-axial' || e.type === 'pin-turn' || (e.type === 'bar-bump' && e.value > 0.02)) this.scene.flinch();
    if (e.type === 'contact') {
      const key = [e.a, e.b].sort().join(), now = this.world.time, last = this.touched.get(key) ?? -9; this.touched.set(key, now); if (now - last < 2) return;
      this.stats.touches++; let bill = 0; for (const id of [e.a, e.b]) { const q = this.world.aircraft.find(p => p.id === id); if (q) bill += repair(q.spec.group, e.speed); } this.stats.bill += bill; this.sound.thud(e.speed); const [a, b] = e.a === 'tug' ? [e.b, e.a] : [e.a, e.b], part = e.a === 'tug' ? e.partB : e.partA; const h = this.world.hooked, own = h?.aircraft.id === a ? this.side(part, h.end) : part; this.toast(`Contact: ${nameOf(this.world, a)}${part === a ? '' : `, ${own},`} touched ${nameOf(this.world, b)}${b === 'tug' || !this.world.aircraft.some(q => q.id === b) ? '' : ' ' + (e.a === 'tug' ? e.partA : e.partB)}${this.level.stack && bill ? `. Repair ${money(bill)}` : ''}${this.riding && this.walkers.walkers.some(q => q.signal === 'stop' && q.held > 0.6) ? '. They were signalling stop.' : ''}`, 4, true);
    } else if (e.type === 'clunk') this.slam(e.aircraft, e.value, e.pull);
    else if (e.type === 'bar-bump') { if (this.knocked) { this.bumped = true; this.sound.clunk(0.2); return; } this.bumped = true; this.sound.clunk(0.2 + e.value * 2); if (e.value > RAM) {
        this.stats.rams++; this.stats.pins++; this.knocked = true; const left = 3 - this.stats.rams, game = this.pinning && !this.done;
        if (game && left <= 0) { this.sentHome(); return; }
        this.toast(`You rammed the bar at ${(e.value * 3.6).toFixed(1)} km/h and knocked it off its pins. Back off ${BACK_OFF} m so the crew can refit it.${game ? ` ${left} more and you are sent home.` : ''}`, 6, true);
      } else if (e.value > 0.02 && !(this.left && this.left === this.near?.aircraft.id)) { this.stats.bumps++; this.stats.time += 5; this.toast('You touched the bar. 5 seconds added. Back up and line up again.', 3, true); }
    }
    else if (e.type === 'pin-axial') { this.stats.pins++; this.sound.snap(); this.toast(this.why(e) + this.after(e.aircraft), 8, true, true); }
    else if (e.type === 'pin-turn') { this.stats.pins++; this.sound.snap(); this.toast(`The towbar broke: it was turned past its limit.${this.after(e.aircraft)}`, 8, true, true); }
    else if (e.type === 'oversteer') { /* A plane that rolls free swings its own nose wheel. Nobody is towing it. Nor is it the driver's doing when the bar settles as the pin goes in. */ if (this.world.hooked?.aircraft.id !== e.aircraft || performance.now() < this.watchPin) return; this.stats.limits++; if (this.fresh('limit')) this.toast(`Tow limit exceeded on the ${nameOf(this.world, e.aircraft)}`, 4, true); }
    else if (e.type === 'jackknife') { if (this.fresh('fold')) this.toast('Jackknifed. Drive the other way to straighten.', 3, true); }
    else if (e.type === 'tail-tip') { this.stats.tips++; if (this.fresh('tip')) this.toast('Nose wheel off the ground. Too much pull for this aircraft.', 4, true); }
  }
  /** What to do after a pin has gone. An aircraft with its brakes off comes first. */
  private after(id: string) { return this.world.aircraft.find(a => a.id === id)?.parkingBrake === false ? ' The aircraft is loose: set its brakes, then hook up again.' : ' Line up and hook up again.'; }
  private why(e: Extract<WorldEvent, { type: 'pin-axial' | 'pin-turn' }>) {
    const g = this.world.tug.gear;
    if (e.cause === 'aircraft-brakes') return 'The weak bolt in the towbar broke: the airplane\'s brakes were still on.';
    if (e.cause === 'tug-braked') return 'The weak bolt in the towbar broke: the tug braked hard and the aircraft kept rolling. Slow down earlier.';
    if (e.cause === 'swing') return 'The weak bolt in the towbar broke: the tug swung round too fast and wrenched the bar sideways. Slow down before you turn.';
    if (e.cause === 'snatch') return `The weak bolt in the towbar broke: the bar was jerked at ${(e.closing * 3.6).toFixed(1)} km/h. Start slower.`;
    return `The weak bolt in the towbar broke: too much ${g === 1 ? 'pull in first' : `load in gear ${g}`}. Use less lever${g < 3 ? ' or a higher gear' : ''}.`;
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
    this.sky.tick(); if (this.grip) this.world.surface = this.ground();
    const w = this.world, L = this.level, h = w.hooked; const c: Clearance | null = h ? w.clearance(h.aircraft, 6) : null;
    if (h) { if (c) this.stats.minGap = Math.min(this.stats.minGap, Math.max(0, c.distance)); } this.scene.setGap(this.riding ? null : c); $('gap').textContent = c && h && !this.riding ? `${Math.max(0, c.distance).toFixed(1)} m from ${nameOf(w, c.a === h.aircraft.id ? c.b : c.a).replace(/^the /, '').replace(/ (left|right|back) wall/, ' wall')}, ${this.side(c.a === h.aircraft.id ? c.partA : c.partB, h.end)}` : ''; $('gap').className = c && c.distance < 0.5 ? 'bad' : ''; if (c && c.distance < 1.2 && !this.riding && !this.paused && h && h.aircraft.speed > 0.05 && w.tug.forwardSpeed > 0.05 /* Never while backing up. */) this.sound.beep(c.distance);
    let n = 0, parked = 0; const movers = this.movers; for (const a of movers) { const o = overhang(a.spec, a.pose, L.zone); if (o <= 0) { n++; if (a.parkingBrake && h?.aircraft !== a) parked++; if (!this.inside.has(a.id)) { this.inside.add(a.id); if (!L.stack && (!this.riding || this.crooked(a) > STRAIGHT)) this.toast(this.crooked(a) > STRAIGHT ? `${a.spec.name} is inside, but ${Math.round(this.crooked(a))}° crooked. Straighten it before you ${this.riding ? 'call the brakes' : 'set its brakes'}.` : `${a.spec.name} is inside. Set its brakes and drop the bar.`, 4); } } else this.inside.delete(a.id); }
    if (h && !this.paused) this.hangar.watch(h.aircraft); this.hangar.show(this.done); this.scene.setZone(n === movers.length); $('count').textContent = this.school.task ? 'Training' : L.id === 'hookup' ? '' : this.shift >= 0 ? `${this.shift + 1} of ${SHIFT.length}, ${this.pinning ? 'hookup' : 'move'}` : `${parked} of ${movers.length} ${L.stack ? `in, ${money(this.stats.bill)} damage` : 'parked'}`; this.steerTip(0.16); $('goal').textContent = this.nextStep(n);
    if (h && !this.pinning && h.aircraft.speed > 0.1) this.moved.add(h.aircraft.id);
    this.scene.free = this.clear(); const hook = $<HTMLButtonElement>('hook'), b = this.near, loose = this.runaway; if (loose && loose !== this.riding && this.fresh(`loose ${loose.id}`, 12)) { this.sound.shout(); if (performance.now() > this.keepUntil) this.toast(`The ${loose.spec.name} is rolling with its brakes off. Tap Set brakes.`, 5, true, false, () => !this.runaway); } hook.textContent = h ? 'Drop bar' : this.precise ? 'Drop pin' : 'Hook up'; hook.disabled = !h && !w.hookable; const br = $<HTMLButtonElement>('brakes'), a = this.braked.aircraft; br.classList.remove('go', 'busy'); hook.classList.add('go'); hook.hidden = false; br.disabled = !a; br.textContent = a?.parkingBrake === false ? 'Set brakes' : 'Release brakes'; br.classList.toggle('alert', !!loose || !!h && !!a?.parkingBrake); hook.classList.toggle('dark', !h && (!!this.left || this.precise && !this.sure) || !!h && !this.ready && !(h.aircraft.parkingBrake && this.inside.has(h.aircraft.id))); if (this.braked.person) this.brakeButton(br, hook);
    if (this.knocked && (!this.near || this.near.closestRing.off > BACK_OFF)) { this.knocked = false; this.toast('Bar refitted. Try again, slower.', 3); }
    if (!h && this.near && this.precise) hook.disabled = this.knocked || this.near.closestRing.opening <= 0; if (this.ready) hook.textContent = this.onward;
    if (this.left && (h || !this.near || this.near.aircraft.id !== this.left || this.near.closestRing.off > 3)) this.left = '';
    const by = !this.left && (!h || performance.now() < this.watchPin) && this.precise && this.near && this.near.closestRing.off < 2.8 ? this.near : null; if (!by) this.away = false; this.scene.close = this.away && this.scene.view !== 'pov' ? null : by; this.showView();
    $('plane').textContent = a ? a.spec.name : 'No aircraft near'; const q = b && !h ? [b.check(1), b.check(-1)].sort((x, y) => Math.abs(x.gap) - Math.abs(y.gap))[0] : null; $('info').textContent = h ? `${(h.aircraft.mass / 1000).toFixed(1)} t, ${Math.abs(w.tug.forwardSpeed * 3.6).toFixed(1)} km/h` : q ? (q.ok ? 'Ring in reach' : `Ring ${Math.abs(q.gap).toFixed(1)} m ${q.gap < 0 ? 'too close' : 'away'}`) : `${Math.abs(w.tug.forwardSpeed * 3.6).toFixed(1)} km/h`;
    if (this.level.id !== 'hookup' && !this.done && parked === movers.length && !h && Math.abs(w.tug.forwardSpeed) < 6) this.finish();
  }
  /** The brakes are a person: the button is a call, and shows what came of it. Dropping the bar waits until the aircraft stands. */
  private brakeButton(br: HTMLButtonElement, hook: HTMLButtonElement) {
    const r = this.rider, a = this.riding!, h = this.world.hooked, rolling = a.speed > 0.08; br.disabled = !h && r.state === 'set'; br.textContent = { off: 'Call brakes', called: 'Called', braking: 'Braking', set: 'Release brakes', 'letting go': 'Letting go' }[r.state];
    br.classList.toggle('alert', !!h && r.state === 'set' || !h && rolling && r.state === 'off'); br.classList.toggle('go', !!h && r.state === 'off'); br.classList.toggle('busy', r.state === 'called' || r.state === 'braking' || r.state === 'letting go'); hook.classList.toggle('go', !h || r.state === 'set'); hook.hidden = !!h && r.state !== 'set' && !this.ready;
  }
  /** What the tyres stand on under this weather. Under the hangar roof it stays dry. */
  private footing() { const a = AIR, dry = SURFACES.dry; const t = this.world.tug.body.pos; if (this.scene.covered(t.x, t.z)) return dry; const wet = Math.min(1, a.wet * 1.6), mu = Math.min(dry.mu + (SURFACES.wet.mu - dry.mu) * wet, dry.mu + (0.24 - dry.mu) * Math.min(1, a.snowRamp * 1.4), dry.mu + (SURFACES.ice.mu - dry.mu) * Math.min(1, a.ice * 1.3)); return { id: mu < 0.3 ? 'ice' : mu < 0.7 ? 'wet' : 'dry', name: 'Weather', mu, rolling: dry.rolling + 0.012 * a.snowRamp }; }
  private bindSky() {
    const w = this.weather, box = (id: string) => $<HTMLInputElement>(id), note = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } }, read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
    let was = false, orbit = this.scene.orbit, due = 0; /* Dragging the hour changes the sky many times a second; the slow parts follow a few times a second. */ const follow = () => { due = 0; this.scene.refresh(); }; this.sky = new SkyPanel({ weather: w, ready: () => !this.loading, changed: () => { due ||= window.setTimeout(follow, 120); }, shown: on => { if (on) { was = this.paused; this.paused = true; orbit = this.scene.orbit; this.scene.orbit = { az: 0, el: 0, zoom: 1 }; } else { this.scene.orbit = orbit; this.paused = was; this.last = 0; this.scene.gaze = null; } }, moved: r => { /* The horizon sits low in what the panel leaves free. */ const side = r.left > 40, w = side ? r.left : innerWidth, h = side || r.top < 40 ? innerHeight : r.top; this.scene.gaze = { x: 0, y: h * 0.3, w, h }; } }, $('menu'));
    w.onStrike = (az, m, p) => { this.scene.strike(az, m, w.soft); this.sound.thunder(m, p); };
    const rate = $<HTMLSelectElement>('dayrate'); rate.value = [...rate.options].reduce((a, b) => (Math.abs(+b.value - w.rate) < Math.abs(+a.value - w.rate) ? b : a)).value; rate.onchange = () => { w.rate = +rate.value; };
    const auto = box('autosky'); auto.checked = w.auto; auto.onchange = () => { w.auto = auto.checked; };
    const grip = box('skygrip'); this.grip = grip.checked = read('tarmac-grip') === '1'; grip.onchange = () => { this.grip = grip.checked; note('tarmac-grip', this.grip ? '1' : ''); $<HTMLSelectElement>('surface').disabled = this.grip; $<HTMLSelectElement>('surface').value = this.surface; this.world.surface = this.ground(); }; $<HTMLSelectElement>('surface').disabled = this.grip;
    const soft = box('softsky'), s = read('tarmac-soft'); w.soft = soft.checked = s === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : s === '1'; soft.onchange = () => { w.soft = soft.checked; note('tarmac-soft', w.soft ? '1' : '0'); };
  }
  /** The one thing to do now, always on the panel. */
  /** A part of the towed plane in the driver's words. The plane faces a tug hooked on by its front, so its left wing is on the driver's right. */
  private side(part: string, end: number) { const m = /^(left|right) (.+)$/.exec(part); return m ? `${m[2]} on your ${(m[1] === 'left') === (end === 1) ? 'right' : 'left'}` : part; }
  private nextStep(inside: number) {
    const h = this.world.hooked, movers = this.movers, a = h?.aircraft;
    const loose = this.runaway; if (loose && loose === this.riding) return this.rider.state === 'off' ? 'It is rolling away. Call brakes!' : 'Brakes are coming on.'; if (loose) return `The ${loose.spec.name} is rolling. Tap Set brakes.`; if (this.life.off && !this.done) return this.life.state === 'dead' ? 'The engine died. Tap Start engine.' : 'Starting the engine.'; if (this.done) return 'Job done.'; if (this.ready && h) return `Hooked up. Tap ${this.onward}.`;
    if (!h && this.near && this.moved.has(this.near.aircraft.id) && !this.inside.has(this.near.aircraft.id) && this.near.aircraft.parkingBrake && this.near.closestRing.off < 0.3) { const out = this.sticksOut(this.near.aircraft); if (out) return `Not all in the ${this.level.stack ? 'hangar' : 'box'}: the ${out}. Hook up again.`; }
    if (!h && inside === movers.length && movers.every(q => q.parkingBrake)) return 'All parked.';
    // One that is parked where it belongs is finished, so nobody is sent back to it.
    const done = !h && !!this.near && this.moved.has(this.near.aircraft.id) && this.inside.has(this.near.aircraft.id) && this.near.aircraft.parkingBrake;
    if (!h && this.precise && this.near && !this.left && !done) {
      if (this.knocked) return `Back off ${BACK_OFF} m for the refit.`; if (this.sure) return this.school.again ?? 'The pin fits. Tap Drop pin.'; const r = this.near.closestRing, cm = (v: number) => r.off < 0.1 ? `${Math.round(Math.abs(v) * 1000)} mm` : Math.abs(v) < 0.995 ? `${Math.round(Math.abs(v) * 100)} cm` : `${Math.abs(v).toFixed(1)} m`;
      if (r.fits && !r.square) return 'You are coming in at an angle. Back up, and come in straight.'; if (r.fits && !r.still) return 'It fits. Stop there.';
      const coach = this.school.coach(); if (coach) return coach; if (r.off > 0.8 && r.off < 10 && r.ahead > 0 && Math.abs(r.left) > r.ahead * 0.4) return `Towbar ${cm(r.left)} to your ${r.left > 0 ? 'left' : 'right'}, too far aside. Back up first, then line up.`; if (r.off < 10) return `${r.ahead > 0 ? 'Forward' : 'Back'} ${cm(r.ahead)}. ${Math.abs(r.left) > (r.off < 0.1 ? 0.004 : 0.01) ? `Towbar ${cm(r.left)} to your ${r.left > 0 ? 'left' : 'right'}.` : 'In line with the towbar.'}`;
    }
    if (a && this.riding === a) {
      const s = this.rider.state, where = this.level.stack ? 'hangar' : 'box'; if (s === 'called' || s === 'braking') return 'Lift off the lever.'; if (s === 'letting go') return 'Brakes coming off.';
      const o = this.walkers.wayOut; if (o && s === 'off') return `${o.drive > 0 ? 'Forward' : 'Reverse'} ${o.steer ? `and steer ${o.steer > 0 ? 'left' : 'right'}` : 'with the wheel straight'} to straighten the bar.`;
      if (this.inside.has(a.id)) return s === 'set' ? 'Brakes set. Tap Drop bar.' : !this.level.stack && this.crooked(a) > STRAIGHT && a.speed < 0.15 ? `In the box, but ${Math.round(this.crooked(a))}° crooked. Straighten it, or call brakes.` : 'All of it is in. Call brakes.';
      const out = this.pinning || a.speed > 0.15 || !this.moved.has(a.id) ? null : this.sticksOut(a); if (s === 'set') return out ? `Not all in the ${where}: the ${out}. Tap Release brakes.` : 'Tap Release brakes.';
      return this.hangar.advice(a) ?? (this.word || null) ?? (this.level.stack ? 'Push it into the hangar.' : 'Put it in the blue box.') + (out ? ` The ${out}.` : '');
    }
    if (a) {
      // The way out of a folded bar comes before everything else, wherever the aircraft stands.
      if (this.call?.out && !a.parkingBrake) return this.school.wayOut(this.call.out, this.call.wheel) ?? this.wayOut(this.call);
      if (this.inside.has(a.id)) return a.parkingBrake ? this.crooked(a) > STRAIGHT ? `Parked ${Math.round(this.crooked(a))}° crooked. Release the brakes to straighten it, or tap Drop bar.` : 'In the box. Tap Drop bar.' : a.speed > 0.15 ? this.level.stack ? movers.length - inside > 0 ? 'Inside. Leave room for the next one.' : 'Inside. Stop where you like the spot.' : 'In the box. Let it stop.' : this.level.stack ? 'Inside. Set brakes when you like the spot.' : this.crooked(a) > STRAIGHT ? `In the box, but ${Math.round(this.crooked(a))}° crooked. Straighten it, or tap Set brakes.` : 'In the box. Tap Set brakes.';
      // Before the crew has to hold the tug: the bar folds slowly at first and then all at once.
      if (!this.tip && this.world.tug.throttle * h!.end > 0.05 && this.tight(h!)) return 'The bar is folding. Go back a little to straighten it.';
      const short = this.pinning || a.speed > 0.15 ? null : this.sticksOut(a), where = this.level.stack ? 'hangar' : 'box';
      if (a.parkingBrake) return this.school.coach() ?? (short && this.moved.has(a.id) ? `Not all in the ${where}: the ${short}. Tap Release brakes.` : 'Tap Release brakes.');
      return this.school.coach() ?? this.hangar.advice(a) ?? (this.word || null) ?? (this.level.stack ? 'Push it into the hangar.' : 'Put it in the blue box.') + (short ? ` The ${short}.` : '');
    }
    const open = movers.find(q => this.inside.has(q.id) && !q.parkingBrake); if (open) return `Set the brakes on the ${open.spec.name}.`;
    if (inside === movers.length) return 'All parked.';
    return this.world.hookable && !this.left && !done ? 'Tap Hook up.' : movers.length - inside === 1 ? `Drive to the ${movers.find(q => !this.inside.has(q.id))!.spec.name}.` : 'Drive to the next aircraft.';
  }
  /** One aircraft to push tail first into one space: the jobs that have the wheel hint. */
  private get isPush() { const L = this.level; return !L.stack && L.aircraft.length === 1 && !!L.plan[0] && !AIRCRAFT[L.aircraft[0].type].taildragger && Coach.off(L.aircraft[0].pose, L.plan[0]).front > 0; }
  private showLessons() { const q = this.lessons; for (const id of ['coach', 'coach2']) $<HTMLInputElement>(id).checked = q.on; $('coachsay').textContent = q.over ? `Wheel hint: off now, after ${LESSONS} good pushes. Tick it to get it back` : 'Wheel hint: put the yellow knob in the green frame'; }
  /** Where the aircraft on the bar has to end up when the job is one push into one space, else null. */
  private get berth() { const h = this.world.hooked, L = this.level; return !h || L.stack || !!this.school.task || this.pinning || this.done || this.inside.has(h.aircraft.id) || L.aircraft.length !== 1 ? null : L.plan[0] ?? null; }
  /** Ask the coach, show the answer on the steering strip, and settle on words that do not flicker. */
  private steerTip(dt: number) {
    const h = this.world.hooked, to = this.lessons.on ? this.berth : null; if (!h || !to) this.coach.reset();
    const t = h && to ? this.coach.advise(h, to, Math.max(1, (this.level.zone.w - h.aircraft.spec.span) / 2), dt) : null, away = !!h && this.world.tug.throttle * h.end < -0.03;
    /* A stop from the walkers comes before any hint to push on. */ const halt = !!this.riding && (!!this.walkers.wayOut || this.walkers.walkers.some(m => m.signal === 'stop')); this.tip = t && !halt && !this.call?.out && (t.pull || !away || this.again) ? t : null; if (t?.pull) this.again = true; else if (!away || !t) this.again = false; const e = $('mark'); e.hidden = !this.tip; if (!this.tip) { this.word = ''; return; }
    const w = this.tip.wheel, span = $('steer').clientWidth / 2 - 30; e.style.transform = `translateX(${-onStrip(w) * span}px)`;
    const word = this.tip.pull ? 'Off line. Pull back with the wheel straight, until this says push.' : this.again ? 'Good. Now push again.' : 'Push slowly, with the yellow knob in the green frame.'; if (word === this.word) this.wordAge = 0; else if (!this.word || (this.wordAge += dt) > 0.3) { this.word = word; this.wordAge = 0; }
  }
  /** Which end of an aircraft is still outside, and how far, or null when it is all inside or not near yet. */
  private sticksOut(a: Aircraft) {
    const o = furthestOut(a.spec, a.pose, this.level.zone); if (o.out <= 0 || o.out > a.spec.length) return null;
    return `${this.side(o.part, this.world.hooked?.aircraft === a ? this.world.hooked.end : 1)} is ${o.out < 0.995 ? `${Math.max(1, Math.round(o.out * 100))} cm` : `${o.out.toFixed(1)} m`} outside`;
  }
  /** Close to a limit of the nose wheel or of the fold. */
  private tight(h: Towbar) { const { now, max } = Crew.angles(h); return now.some((v, i) => max[i] > 0 && v > max[i] * 0.75); }
  /** The crew's advice once the bar is folded as far as it may go: the wheel first, then which way to drive. */
  private wayOut(c: CrewCall) { const t = this.world.tug, going = (c.out === 'Reverse' ? -1 : 1) * t.forwardSpeed > 0.05; return going || Math.abs(t.steer - c.wheel) < 0.35 ? `${c.out} to straighten the bar.` : `Wheel ${wheelWord(c.wheel)}, then ${c.out === 'Reverse' ? 'reverse' : 'go forward'}.`; }
  /** An aircraft rolling free with its brakes off: the most urgent thing there is. */
  private get runaway() { return this.world.aircraft.find(a => !a.parkingBrake && this.world.hooked?.aircraft !== a && a.speed > 0.06); }
  /** How far an aircraft stands off the line of its space, in degrees. Which way round it faces is up to the driver. */
  private crooked(a: Aircraft) { /* With several aircraft the plan is only one way of many. */ const p = this.level.stack || this.level.aircraft.length > 1 ? null : this.level.plan[this.level.aircraft.findIndex(q => q.id === a.id)]; if (!p) return 0; const d = Math.abs(deg(wrap(a.pose.yaw - p.yaw))); return Math.min(d, 180 - d); }
  /** Position in the shift, or -1. */
  private get shift() { return SHIFT.indexOf(this.level); }
  /** Label of the button that follows a dropped pin. */
  private get onward() { return this.round < HOOKUPS.length - 1 ? 'Next plane' : 'Finish'; }
  private startCard() {
    const L = this.level, movers = this.movers, z = L.zone, game = this.pinning, solo = this.shift >= 0, p = movers[0].body.pos, m = Math.round(Math.hypot(p.x - z.x, p.z - z.z));
    $('jobname').textContent = L.name; $('jobbrief').textContent = solo ? `Plane ${this.shift + 1} of ${SHIFT.length}. First hook it up. Then: ${/^Jacob/.test(L.brief) ? L.brief : L.brief[0].toLowerCase() + L.brief.slice(1)}` : L.brief; $('jobmovet').textContent = game ? solo ? 'Plane' : 'Planes' : 'Move'; $('jobtot').textContent = game ? 'Goal' : 'To'; $('jobdone').textContent = game ? solo ? 'All of it inside the blue box, aircraft brakes set, bar dropped' : 'Pin dropped on all five, with as few bumps as you can' : 'All of it inside the lines, aircraft brakes set, bar dropped'; $('jobmove').textContent = game && !solo ? HOOKUPS.map(q => q.name).join(', ') : movers.map(a => a.spec.name).join(', ');
    $('jobto').textContent = L.stack ? `The hangar, ${z.w} by ${z.d} m, door towards you` : game ? 'Your front ring between the towbar\'s two rings' : `The blue box under the blue arrow, ${m} m away${L.parked ? ', between parked aircraft' : ''}`; const met = this.people && !!L.walkers; $('jobhowt').textContent = met ? 'Crew' : 'How'; $('jobhow').textContent = met ? `${this.newCrew ? 'New: t' : 'T'}wo wing walkers signal clear, slow or stop, but only you stop the tug. Call brakes goes to the person in the cockpit, who needs a second.` : solo && game ? 'The pin only drops when all three rings are in one line. The button Drop pin lights up when it fits. Line up early, and come in straight and slow. A touch or a missed pin costs 5 seconds. Ram the bar three times and you are sent home.' : L.how; $('coachtick').hidden = !this.isPush; $('job').hidden = false; this.paused = true; this.face(true); this.scene.update(0, 0, this.near, true);
  }
  /** Nobody has finished a job with the walkers yet. */ private get newCrew() { const d = saved(); return !SHIFT.some(l => l.walkers && d[l.id]); }
  /** Close the start card and hand over the tug. */
  begin() { trouble.step('start card closed'); $('job').hidden = true; this.face(false); this.paused = false; this.last = 0; }
  /** Show the result card. It takes no taps for a moment, so the tap that dropped the bar cannot also press a button on the card. */
  /** The finger that dropped the last bar may still be down when the card comes up under it. Only a press that began on the card counts, however long that finger stays. */
  private showResult() {
    const e = $('result'); let mine = false; e.hidden = false; e.style.pointerEvents = 'none'; setTimeout(() => { e.style.pointerEvents = ''; }, 450);
    e.onpointerdown = () => { mine = true; }; if (this.stray) e.removeEventListener('click', this.stray, true);
    this.stray = q => { if (!mine && q.detail) { q.preventDefault(); q.stopImmediatePropagation(); } }; e.addEventListener('click', this.stray, true);
  }
  private stray: ((e: MouseEvent) => void) | null = null;
  /** Cards show the driver, with the controls out of the way. */
  /** Bring the driver up beside a card, or the filled hangar when one has just been finished. */
  private face(on: boolean, hangar = false, cheer: 'plain' | 'good' | 'bad' = 'plain') { this.scene.cheer = cheer; this.scene.admire = on && hangar ? this.level.zone : null; this.scene.portrait = on && !hangar; document.body.classList.toggle('face', on); }
  private showView() { const v = this.scene.close && this.scene.view !== 'pov' ? 'wing' : this.scene.view; for (const [id, c] of CAMS) $(id).setAttribute('aria-pressed', String(v === c)); $('glance').hidden = this.scene.view !== 'pov'; }
  /** Camera chosen by the player. It stays for every job until they pick another. */
  private pick: View | null = null; /** They looked away from the close-up of the rings, until the next approach. */ private away = false;
  /** Panel folded down to one line of readings. */ private folded = false;
  /** An aircraft just parked and let go, until the tug has backed away: no advice to hook it up again. */ private left = '';
  /** The part of the screen the touch controls leave free, for the camera. None on a computer, where they are out of the way. */
  private clear() {
    const R = (id: string) => $(id).getBoundingClientRect(), steer = R('steer'); if (!steer.width) return null; const W = innerWidth, H = innerHeight, top = R('cams').bottom + 6, look = $('glance').hidden ? null : R('glance');
    if (W < H || steer.width > W / 2) return { x: 0, y: top, w: W, h: Math.max(60, (look ?? R(this.scene.view === 'top' ? 'brake' : 'gears')).top - 6 - top) };
    const x = steer.right + 8; return { x, y: top, w: Math.max(60, R('gears').left - 8 - x), h: Math.max(60, (look ? look.top : H) - 8 - top) };
  }
  private gauges() {
    if (!this.folded) { drawInstruments($<HTMLCanvasElement>('dials'), this.near, this.world.tug.spinning); return; }
    const q = readings(this.near, this.world.tug.spinning), set = (id: string, t: string, col: string) => { const e = $(id); if (e.textContent !== t) e.textContent = t; e.style.color = col; };
    if (q.tight) { set('mturn', `Fold ${Math.round(deg(q.fold))}°`, q.foldCol); set('mmax', `of ${Math.round(deg(FOLD))}°`, ''); } else { set('mturn', this.near ? `${Math.round(deg(q.turn))}°` : '–', q.turnCol); set('mmax', `of ${Math.round(deg(q.max))}°`, ''); } set('mstate', q.state, ''); set('mload', q.on ? `Pin ${Math.round(q.load * 100)}%` : '', q.loadCol);
  }
  private fold(on: boolean, chosen = true) {
    this.folded = on; $('panel').classList.toggle('folded', on); $('fold').setAttribute('aria-expanded', String(!on)); $('fold').setAttribute('aria-label', on ? 'Show the full panel' : 'Shrink the panel'); if (this.world) this.gauges();
    if (chosen) try { localStorage.setItem('tarmac-panel2', on ? 'small' : 'full'); } catch { /* private mode */ }
  }
  private look(v: View) { trouble.step(`camera ${v}`); const c = this.scene; this.pick = c.view = v; this.away = v !== 'wing'; c.orbit = { az: 0, el: 0, zoom: 1 }; this.lookTo(0); this.slowTick(); try { localStorage.setItem('tarmac-view', v); } catch { /* private mode */ } }
  /** Turn the driver's head. Asking for the same side again looks ahead. */
  private lookTo(a: number) { this.scene.glance = this.scene.glance === a ? 0 : a; this.scene.orbit.az = this.scene.orbit.el = 0; for (const [id, v] of GLANCES) $(id).setAttribute('aria-pressed', String(this.scene.glance === v)); }
  /** Second half of a shift job: the pin is in, so the same aircraft now has to be moved. No card and no pause, play just goes on. */
  private startMove() { trouble.step(`${this.level.name}: pin in, on to the move`); this.pinning = this.away = false; this.scene.view = this.pick ?? (this.level.parked && !this.people ? 'top' : 'chase'); this.scene.orbit = { az: 0, el: 0, zoom: 1 }; /* The card before the hookup told where it goes. This is the moment to say how. It covers the ground ahead, so it goes once the aircraft is rolling. */ const from = this.world.time; this.toast(`${this.pinned} ${this.riding && this.newCrew ? 'Watch the two wing walkers: arms crossed means stop.' : this.level.how}`, 8, false, false, () => this.world.time - from > 3 && (this.world.hooked?.aircraft.speed ?? 0) > 0.15); }
  private nextRound() {
    if (this.round < HOOKUPS.length - 1) { this.round++; void this.start('hookup', undefined, true); return; }
    this.ready = false; this.over(); const s = this.stats, clean = !s.bumps && !s.rams && !s.misses, t = Math.round(s.time); $('verdict').textContent = clean ? 'Not a scratch' : 'All hooked up';
    this.results([['Time', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`], ['Touches', String(s.bumps)], ['Rams', String(s.rams)], ['Missed pins', String(s.misses)], ['Average off centre', `${Math.round(s.offs.reduce((a, b) => a + b, 0) / Math.max(1, s.offs.length) * 1000)} mm`]]);
    $('next').hidden = true; this.face(true, false, clean ? 'good' : 'plain'); this.showResult();
  }
  /** The pin will go through: rings centred, tug square to the bar and standing still, bar on its pins. */
  /** Drop the pin. If the opening is too small, or anything is off, it lands on the ring. */
  private tryPin() {
    if (this.canPin) return true; const b = this.near, r = b?.closestRing; if (!b || !r || this.knocked || r.opening <= 0 || performance.now() < this.pinAgain) return false;
    this.pinAgain = performance.now() + 1300; this.stats.misses++; this.stats.time += 5; this.scene.missPin(b); this.sound.clunk(0.25);
    const mm = (v: number) => Math.floor(v * 1000); this.toast(`${!r.fits ? `The pin hit the ring: the hole is ${mm(r.opening)} mm and the pin is ${mm(b.tug.spec.pintle + 1e-6)} mm.` : !r.square ? 'The pin jammed: the tug is too crooked to the bar.' : 'The pin bounced off: the tug was still rolling.'} 5 seconds added.`, 4, true, false, () => performance.now() - this.toastFrom > 1800 && this.canPin); return false;
  }
  private pinAgain = 0; /** Keep looking at the rings until then, to see the pin go in. */ private watchPin = 0;
  private get canPin() { return !this.knocked && !!this.world.seated; }
  /** Fits with a little to spare. Only then does the panel say so: the tug still settles back a millimetre on its springs, and a pin that was promised has to go in. */
  private get sure() { const b = this.knocked ? null : this.world.seated; return !!b && b.closestRing.off < b.play - Math.min(0.0025, b.play / 4); }
  /** The job has ended, one way or another. The engine is left running well, so that the tug can still be driven around. */
  private over() { this.done = true; this.life.reset(this.life.on); this.scene.shake = 0; trouble.step(`${this.level.name}: over`); trouble.forget(); }
  private sentHome() { this.over(); if (this.school.task) { this.school.ended('You hit the towbar too hard, three times.'); return; } this.paused = true; $('verdict').textContent = 'Sent home'; this.results([['Bar rammed', '3 times'], this.shift >= 0 ? ['Planes parked', `${this.shift} of ${SHIFT.length}`] : ['Planes hooked up', `${this.round} of ${HOOKUPS.length}`]]); $('next').hidden = true; this.face(true, false, 'bad'); this.showResult(); }
  private results(rows: [string, string][]) { $('rows').replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('span'), b = document.createElement('b'); a.textContent = k; b.textContent = v; d.append(a, b); return d; })); }
  private finish() {
    this.over(); if (this.school.task) { this.school.ended(); return; } const s = this.stats, off = Math.max(0, ...this.movers.map(a => this.crooked(a))), clean = off <= STRAIGHT && !s.touches && !s.pins && !s.limits && !s.tips && (this.shift < 0 || !s.bumps && !s.misses), last = this.shift === SHIFT.length - 1; /* Only a push that went well is one the driver no longer needs help with. */ if (this.isPush && off <= STRAIGHT && !s.pins) { this.lessons.parked(); this.showLessons(); } $('verdict').textContent = last ? 'Shift done' : this.level.stack ? clean ? 'Not a scratch' : s.bill ? 'All in, with a bill' : 'All in' : clean ? 'Clean tow' : s.touches ? 'Parked, with paperwork' : off > STRAIGHT && !s.pins && !s.limits ? 'Parked crooked' : 'Parked';
    const rows: [string, string][] = [['Time', clock(s.time)], ...(this.shift >= 0 ? [['Hookup touches', String(s.bumps + s.rams)], ['Missed pins', String(s.misses)]] as [string, string][] : []), ['Contacts', String(s.touches)], ['Pins broken', String(s.pins)], ['Tow limits exceeded', String(s.limits)], ...this.crewRows(), ...(this.level.stack || this.level.aircraft.length > 1 || !this.level.plan.length ? [] : [['Off straight', `${Math.round(off)}°`]] as [string, string][]), ...(this.level.stack ? [['Damage', money(s.bill)], ['Extra moves', String(Math.max(0, s.hooks - this.movers.length))]] as [string, string][] : []), ['Closest gap', Number.isFinite(s.minGap) ? `${s.minGap.toFixed(1)} m` : 'over 6 m'], ...(s.slams ? [['Hard hits on the bar', String(s.slams)]] as [string, string][] : []), ...(s.stalls ? [['Engine died', s.stalls === 1 ? 'Once' : `${s.stalls} times`]] as [string, string][] : [])]; this.results(rows);
    $('next').hidden = !this.following; $('next').textContent = this.shift >= 0 && this.following ? `Next plane: ${this.following.name.replace(/^(Beechcraft|Cessna|Bombardier|Dassault) /, '')}` : this.level.stack && this.following ? `Next: ${this.following.name}` : 'Next job'; this.face(true, this.level.stack, clean ? 'good' : 'plain'); this.showResult(); try { const v = saved(); v[this.level.id] = clean ? 2 : Math.max(1, v[this.level.id] ?? 0); localStorage.setItem('tarmac-done', JSON.stringify(v)); } catch { /* private mode */ } this.menu();
  }
  /** What the crew has to say about it. */
  private crewRows(): [string, string][] {
    if (!this.riding) return []; const c = this.walkers.calls, took = c.flatMap(q => (q.took === null ? [] : [q.took]));
    return [['Stop calls', c.length ? `${c.length}${took.length ? `, stopped in ${(took.reduce((a, b) => a + b, 0) / took.length).toFixed(1)} s` : ''}` : 'None']];
  }
  /** The level after this one in the same list. In a shift, one still to do comes before one already done. */
  private get following(): Level | undefined { const list = this.shift >= 0 ? SHIFT : this.level.stack ? STACKS : LEVELS, i = list.indexOf(this.level), d = saved(); return i < 0 ? undefined : (this.shift >= 0 && list.slice(i + 1).find(l => !d[l.id])) || list[i + 1]; }
  private menu() {
    const d = saved(), list = (id: string, levels: Level[]) => $(id).replaceChildren(...levels.map(l => { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = l.name; s.textContent = d[l.id] === 2 ? 'Clean' : d[l.id] ? 'Parked' : l.hookup ? 'To do' : l.aircraft.length === 1 ? '1 aircraft' : `${l.aircraft.length} aircraft`; b.append(n, s); b.onclick = () => void this.start(l.id); return b; })); list('shift', SHIFT); list('stacks', STACKS); list('levels', LEVELS);
  }
  /** When the driver last changed down, by the clock of the world. */ private changedDown = -9;
  private setGear(g: Gear) { if (this.world.tug.gear !== g) { this.changedDown = g < this.world.tug.gear ? this.world.time : -9; trouble.step(`gear ${g}`); this.world.tug.gear = g; this.scene.driver.shiftGear(); this.sound.shift(); } this.showGear(); }
  private showGear() { const t = this.world.tug; for (const g of [1, 2, 3]) $(`g${g}`).setAttribute('aria-pressed', String(t.gear === g)); }
  /** Which tug the player drives. It stays for every job. */ private style: TugStyle = 'burgundy'; private get base() { const t = this.world.tug.spec; return styledTug(TUGS[t.id], t.style); }
  /** Swap the tug where it stands, from the start card or the menu. */
  private pickTug(style: TugStyle) {
    if (this.loading || !this.world || style === this.style) return; trouble.step(`${style} tug`); const card = !$('job').hidden, snap = this.snapshot(), full = this.world.tug.spec.ballast / this.base.ballast; this.style = style;
    try { localStorage.setItem('tarmac-tug', style); } catch { /* private mode */ }
    snap.world.tug.style = style; snap.world.tug.ballast = styledTug(TUGS[snap.world.tug.type], style).ballast * full; void this.start(this.level.id, snap).then(() => { if (card) this.startCard(); else { $('sheet').hidden = false; this.paused = true; this.syncSettings(); } });
  }
  private syncSettings() { const t = this.world.tug.spec, base = styledTug(TUGS[t.id], t.style); this.style = t.style ?? 'burgundy'; for (const b of document.querySelectorAll<HTMLElement>('[data-tug]')) b.setAttribute('aria-pressed', String(b.dataset.tug === this.style)); $<HTMLInputElement>('slack').value = String(Math.round(this.world.bars.values().next().value!.play * 2000)); $('slackv').textContent = `${$<HTMLInputElement>('slack').value} mm`; $<HTMLInputElement>('ballast').value = String(Math.round((t.ballast / base.ballast) * 100)); $('ballastv').textContent = `${(t.ballast / 1000).toFixed(1)} t`; $<HTMLSelectElement>('surface').value = this.surface; $('tugname').textContent = `${{ burgundy: 'Burgundy', green: 'Green', white: 'White' }[this.style]}: ${t.name}, four-wheel drive, front steering`; $<HTMLInputElement>('plan').checked = this.scene.showPlan; }
  private cancelHold = () => {};
  private bind() {
    const sel = $<HTMLSelectElement>('type'); for (const g of ['Pistons', 'Turboprops', 'Jets', 'Airliners']) { const o = document.createElement('optgroup'); o.label = g; for (const a of Object.values(AIRCRAFT).filter(x => x.group === g)) o.append(new Option(`${a.name} (limit ${a.maxTowAngle}°${a.limitSource ? '' : ', estimate'})`, a.id)); sel.append(o); } sel.value = this.free;
    $('freego').onclick = () => { this.free = sel.value; void this.start('free'); }; $('again').onclick = $('restart').onclick = () => void this.start(this.level.id); $('next').onclick = () => { if (this.following) void this.start(this.following.id); }; $('stay').onclick = () => { this.paused = false; this.last = 0; this.face(false); $('result').hidden = true; $('back').hidden = false; };
    $('back').onclick = () => { $('back').hidden = true; this.face(true, this.level.stack); this.showResult(); };
    $('planit').onclick = $('jobplan').onclick = () => this.openBoard();
    $('begin').onclick = () => { this.sound.wake(); this.begin(); }; $('alljobs').onclick = () => { $('job').hidden = true; this.face(false); sheet(true); };
    const sheet = (v: boolean) => { if (this.school.task) return; if (v) this.cancelHold(); trouble.step(v ? 'menu open' : 'menu closed'); if (v && !$('result').hidden) { $('result').hidden = true; $('back').hidden = false; this.face(false); } $('sheet').hidden = !v; this.paused = v; if (v) this.syncSettings(); }; $('menu').onclick = () => sheet($('sheet').hidden); $('close').onclick = () => sheet(false);
    // Browsers send no click for a second finger, so with a thumb on the lever these act when that finger lifts.
    for (const id of ['menu', 'planit', 'jobplan', 'panel']) { const b = $(id); b.addEventListener('pointerup', e => { const q = document.elementFromPoint(e.clientX, e.clientY); if (!e.isPrimary && e.pointerType === 'touch' && q && b.contains(q)) b.click(); }); }
    // A swipe that scrolls the menu must not move the slider it began on.
    for (const b of document.querySelectorAll<HTMLInputElement>('#sheet input[type=range]')) { let was = b.value; b.addEventListener('pointerdown', () => { was = b.value; }); b.addEventListener('pointercancel', () => { if (b.value === was) return; b.value = was; b.dispatchEvent(new Event('input')); b.dispatchEvent(new Event('change')); }); }
    // Act on touch-down: browsers send no click for a second finger while the first holds the lever.
    const press = (id: string, f: () => void) => { const b = $<HTMLButtonElement>(id); b.onpointerdown = e => { if (e.button === 0 && !b.disabled) f(); }; b.onclick = e => { if (e.detail === 0) f(); }; };
    const hook = () => { if (this.loading) return; const w = this.world, h = w.hooked; if (h && performance.now() < this.watchPin) return; /* A second tap on Drop pin must do nothing. */ if (this.ready) { this.nextRound(); return; } if (h) { trouble.step('drop bar'); w.unhook(); if (h.aircraft.parkingBrake && this.inside.has(h.aircraft.id)) this.left = h.aircraft.id; if (!h.aircraft.parkingBrake) this.toast('Bar dropped with the aircraft brakes off', 3, true); } else if (this.precise ? this.tryPin() : w.hookable) { const bar = (this.precise ? w.seated : w.hookable)!, off = bar.closestRing.off; trouble.step('pin in'); bar.hook(); if (this.precise) this.watchPin = performance.now() + 1100; this.crew.reset(); this.sound.clunk(0.3); this.stats.offs.push(off); this.stats.hooks++; if (this.pinning) { const n = this.stats.bumps + this.stats.rams; this.pinned = `Pin in, ${Math.round(off * 1000)} mm off centre, ${n === 0 ? 'no touches' : n === 1 ? '1 touch' : `${n} touches`}${this.stats.misses ? `, ${this.stats.misses} missed pin${this.stats.misses > 1 ? 's' : ''}` : ''}.`; if (this.shift >= 0) this.startMove(); else if (this.school.task) { this.over(); this.school.ended(); } else { this.ready = true; this.toast(`${this.pinned} Tap ${this.onward}, or release the brakes and try the tow.`, 5); } this.slowTick(); return; } if (this.near?.aircraft.parkingBrake) this.toast('Hooked up. Release the aircraft brakes before you move.', 4, false, false, () => !this.near?.aircraft.parkingBrake); } this.slowTick(); };
    const brakes = () => { if (this.loading) return; const { aircraft: a, person } = this.braked; if (a && person) { if (!this.world.hooked && this.rider.state === 'set') { this.toast('Hook up first. The brakes stay on until the pin is in.', 3, true, false, () => !!this.world.hooked); return; } const c = this.rider.call(a); if (c) { trouble.step(`${a.spec.name}: call brakes ${c}`); this.sound.shout(); this.slowTick(); } return; } if (a && a.parkingBrake && !this.world.hooked) { this.toast('Hook up first. The aircraft brakes stay on until the pin is in.', 3, true, false, () => !!this.world.hooked); return; } if (a) { trouble.step(`${a.spec.name}: ${a.parkingBrake ? 'release' : 'set'} brakes`); a.parkingBrake = !a.parkingBrake; a.body.rb.wakeUp(); this.slowTick(); } }; press('brakes', brakes);
    // Dropping the bar while anything can still roll takes a one-second hold, so a thumb that slips off the wheel does nothing.
    const hb = $<HTMLButtonElement>('hook'); let held = 0; const risky = () => { const h = this.world.hooked; return !!h && !this.ready && performance.now() > this.watchPin && (!h.aircraft.parkingBrake || h.aircraft.speed > 0.05 || Math.abs(this.world.tug.forwardSpeed) > 0.05); };
    const down = () => { if (held) return; if (!risky()) { hook(); return; } hb.classList.add('hold'); held = window.setTimeout(() => { held = 0; hb.classList.remove('hold'); if (this.world.hooked && !this.paused) hook(); }, 1000); };
    this.cancelHold = () => { clearTimeout(held); held = 0; hb.classList.remove('hold'); }; const up = () => { if (!held) return; clearTimeout(held); held = 0; hb.classList.remove('hold'); this.toast('The aircraft can still roll. Set its brakes first, or hold Drop bar for a second.', 4); };
    hb.onpointerdown = e => { if (e.button === 0 && !hb.disabled) { hb.setPointerCapture(e.pointerId); down(); } }; hb.onpointerup = hb.onpointercancel = up; hb.onclick = e => { if (e.detail === 0) { if (risky()) this.toast('The aircraft can still roll. Set its brakes first.', 4); else hook(); } };
    const view = () => { const order = CAMS.map(c => c[1]), c = this.scene; this.look(order[(order.indexOf(c.close && c.view !== 'pov' ? 'wing' : c.view) + 1) % order.length]); }; for (const [id, v] of CAMS) press(id, () => this.look(v)); for (const [id, v] of GLANCES) press(id, () => this.lookTo(v)); for (const g of [1, 2, 3] as Gear[]) press(`g${g}`, () => this.setGear(g));
    const plan = () => { this.scene.showPlan = !this.scene.showPlan; $<HTMLInputElement>('plan').checked = this.scene.showPlan; }; $('plan').onchange = plan;
    $('slack').oninput = () => { const mm = +$<HTMLInputElement>('slack').value, b = this.world.bars.values().next().value!; this.slack = this.world.extraPlay + mm / 2000 - b.play; this.world.extraPlay = this.slack; $('slackv').textContent = `${mm} mm`; };
    $('ballast').onchange = () => { const f = +$<HTMLInputElement>('ballast').value / 100; this.ballast = f; const snap = this.snapshot(); snap.world.tug.ballast = this.base.ballast * f; void this.start(this.level.id, snap).then(() => sheet(true)); }; $('ballast').oninput = () => { $('ballastv').textContent = `${(this.base.ballast * +$<HTMLInputElement>('ballast').value / 1e5).toFixed(1)} t`; };
    { const b = $<HTMLButtonElement>('ignite'); b.onpointerdown = e => { if (e.button === 0) this.ignite(); }; b.onclick = e => { if (e.detail === 0) this.ignite(); }; }
    for (const b of document.querySelectorAll<HTMLElement>('[data-tug]')) b.onclick = () => this.pickTug(b.dataset.tug as TugStyle);
    const power = $<HTMLInputElement>('power'), setPower = (v: number) => { this.strength = v / 100; power.value = String(v); $('powerv').textContent = `${v}%`; };
    // A tap anywhere on the panel folds or unfolds it. The camera buttons and messages below it move with its height.
    let small = innerWidth < innerHeight ? innerHeight < 760 : innerHeight < 430; /* Little room, as in Safari on a phone: start with it folded. */ try { const v = localStorage.getItem('tarmac-panel2'); if (v) small = v === 'small'; } catch { /* private mode */ } this.fold(small, false);
    $('panel').onclick = e => { this.fold(!this.folded); if (e.detail) $('fold').blur(); };
    new ResizeObserver(() => document.documentElement.style.setProperty('--panel', `${$('panel').offsetHeight}px`)).observe($('panel'));
    // Drawing quality: picked by the game unless the player sets it.
    const gq = $<HTMLSelectElement>('quality'), NAMES = ['Low', 'Medium', 'High'], tell = () => { gq.options[0].text = quality.pick === null ? `Automatic (${NAMES[quality.level].toLowerCase()} now)` : 'Automatic'; };
    try { const v = localStorage.getItem('tarmac-quality'); if (v && /^[012]$/.test(v)) quality.choose(+v as Detail); } catch { /* private mode */ } gq.value = quality.pick === null ? '' : String(quality.pick); quality.on(tell);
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
    keep('precise', 'tarmac-precise', on => { this.precise = on; }); keep('guide', 'tarmac-guide', on => { this.guide = on; }); keep('crew', 'tarmac-crew', on => { this.crew.on = on; this.crew.reset(); });
    { const c = $<HTMLSelectElement>('crewed'); try { const v = localStorage.getItem('tarmac-people'); if (v === 'always' || v === 'never') this.crewed = v; } catch { /* private mode */ } c.value = this.crewed; c.onchange = () => this.setCrewed(c.value as Crewed); }
    for (const id of ['coach', 'coach2']) $(id).onchange = () => { this.lessons.choose($<HTMLInputElement>(id).checked); this.showLessons(); if (this.world) this.slowTick(); }; this.showLessons();
    $('hookgame').onclick = () => void this.start('hookup');
    { const s = $<HTMLSelectElement>('dial'), d = this.scene.dial, set = () => { d.on = s.value !== 'off'; if (s.value !== 'off') d.look = s.value as DialLook; }; try { const v = localStorage.getItem('tarmac-dial'); if (v === 'off' || v === 'above') s.value = v; } catch { /* private mode */ } set(); s.onchange = () => { set(); try { localStorage.setItem('tarmac-dial', s.value); } catch { /* private mode */ } }; }
    { const s = $<HTMLSelectElement>('heads'), h = this.scene.heads; s.value = h.mode; s.onchange = () => { h.mode = s.value as HeadMode; }; }
    $('surface').onchange = () => { this.surface = $<HTMLSelectElement>('surface').value; this.world.surface = this.ground(); };
    // Enter presses the yellow button of the card that is up, unless another button in it has the focus.
    const go = (e: KeyboardEvent) => {
      if (['sheet', 'board', 'fault'].some(id => !$(id).hidden)) return false; if (this.loading) return true;
      for (const [card, id] of [['result', 'next'], ['job', 'begin']]) if (!$(card).hidden) { if ($(card).contains(e.target as Node) || $(id).hidden) return false; $(id).click(); return true; }
      if (this.ready) { this.nextRound(); return true; } return false;
    };
    $('toast').onclick = () => this.dropToast();
    addEventListener('keydown', e => { if (this.sky.shown || (e.target as HTMLElement).matches?.('select,input')) return; if (e.metaKey || e.ctrlKey || e.altKey) return; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.repeat) { if (/Enter$/.test(e.code)) e.preventDefault(); return; } if (/Enter$/.test(e.code) && go(e)) { e.preventDefault(); return; } this.keys.add(e.code); this.sound.wake(); if (!this.world || this.loading) return; if (/^(Digit|Numpad)[123]$/.test(e.code)) this.setGear(+e.code.slice(-1) as Gear); if (e.code === 'KeyE') this.ignite(); if (e.code === 'KeyO' && !this.paused) this.hangar.press(); if (e.code === 'KeyF') this.readout.toggle(); if (e.code === 'KeyH' && !this.paused) down(); if (e.code === 'KeyB' && !this.paused) brakes(); if (e.code === 'KeyV') view(); if (e.code === 'KeyI') this.fold(!this.folded); if (e.code === 'KeyP') plan(); if (e.code === 'KeyL') { this.toast(`Headlights ${this.scene.heads.toggle() ? 'on' : 'off'}`, 1.5); $<HTMLSelectElement>('heads').value = this.scene.heads.mode; } if (e.code === 'Escape' && ['job', 'board', 'fault'].every(id => $(id).hidden)) sheet($('sheet').hidden); }); addEventListener('keyup', e => { this.keys.delete(e.code); if (e.code === 'KeyH') up(); }); addEventListener('blur', () => { this.keys.clear(); up(); });
    // Touch steering strip and drive lever. Both spring back to centre.
    const pad = (id: string, axis: 'x' | 'y', set: (v: number) => void) => { const el = $(id), knob = el.querySelector<HTMLElement>('i')!; const move = (e: PointerEvent) => { const r = el.getBoundingClientRect(), span = (axis === 'x' ? r.width : r.height) / 2 - 30, v = clamp((axis === 'x' ? e.clientX - r.left - r.width / 2 : e.clientY - r.top - r.height / 2) / span, -1, 1); knob.style.transform = axis === 'x' ? `translateX(${v * span}px)` : `translateY(${v * span}px)`; const d = Math.abs(v) < 0.06 ? 0 : (Math.abs(v) - 0.06) / 0.94; set(-Math.sign(v) * d ** 1.9); }; let mine = -1; el.onpointerdown = e => { if (mine >= 0 && el.hasPointerCapture(mine)) return; mine = e.pointerId; el.setPointerCapture(e.pointerId); el.classList.add('held'); this.sound.wake(); move(e); }; el.onpointermove = e => { if (e.pointerId === mine && el.hasPointerCapture(e.pointerId)) move(e); }; el.onpointerup = el.onpointercancel = e => { if (e.pointerId !== mine) return; mine = -1; knob.style.transform = ''; el.classList.remove('held'); set(0); }; };
    pad('steer', 'x', v => { this.pad.steer = v; }); pad('drive', 'y', v => { this.pad.drive = v; }); const bk = $('brake'); bk.onpointerdown = e => { bk.setPointerCapture(e.pointerId); this.pad.brake = true; }; bk.onpointerup = bk.onpointercancel = () => { this.pad.brake = false; };
    const cv = $('view'), pts = new Map<number, { x: number; y: number }>(); cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.sound.wake(); };
    cv.onpointermove = e => { const p = pts.get(e.pointerId); if (!p) return; const o = this.scene.orbit, all = [...pts.values()], before = all.length > 1 ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0, dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (all.length > 1) { const d = Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y); o.zoom = clamp(o.zoom * before / Math.max(20, d), 0.3, 3); } else { o.az += (this.scene.view === 'pov' ? dx : -dx) * 0.006; o.el = clamp(o.el + dy * 0.005, -1.4, 1.4); } }; cv.onpointerup = cv.onpointercancel = e => pts.delete(e.pointerId); cv.addEventListener('wheel', e => { e.preventDefault(); this.scene.orbit.zoom = clamp(this.scene.orbit.zoom * Math.exp(e.deltaY * 0.001), 0.3, 3); }, { passive: false });
    document.addEventListener('visibilitychange', () => { this.last = 0; this.sound.sleep(document.hidden); });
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
const whole = (s: Snap) => { const l = [...SHIFT, ...STACKS, ...LEVELS].find(q => q.id === s.level); return !l || [...l.aircraft, ...l.parked ?? []].every(a => s.world.aircraft.some(q => q.id === a.id && q.type === a.type)); };
/** A saved place that can be gone back to: a job that exists, with every number in order. */
const usable = (s?: Snap | null): s is Snap => { try { return usable_(s); } catch { return false; } };
const usable_ = (s?: Snap | null): boolean => !!s?.level && !!s.stats && !!TUGS[s.world.tug.type] && !!SURFACES[s.world.surface] && (s.level !== 'hookup' || HOOKUPS[s.round ?? 0]?.type === s.world.aircraft[0]?.type) && !!s.world && [...SHIFT, ...STACKS, ...LEVELS].some(l => l.id === s.level || s.level === 'free' || s.level === 'hookup') && s.world.aircraft.every(a => AIRCRAFT[a.type]) && whole(s) && (s.level !== 'free' || AIRCRAFT[s.free]) && [s.world.tug, ...s.world.aircraft].every(q => Number.isFinite(q.pose?.x) && Number.isFinite(q.pose?.z) && Number.isFinite(q.pose?.yaw));
async function boot(d?: Snap) {
  try {
    trouble.step('page opened'); await loadDriver(); const g = new Game(); (window as unknown as { tow: unknown }).tow = { game: g, AIRCRAFT, TUGS, deg, quality };
    const cv = $('view'); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); trouble.caught('The device took the graphics away', new Error('WebGL context lost'), { reload: true }); });
    trouble.attach({
      snapshot: () => { if (!g.playing && !g.carded) return null; const s = g.snapshot(); return usable(s) ? s : null; }, freeze: on => { g.frozen = on; if (on) g.hush(); },
      recover: (s, again) => { const own = g.school.abort(); g.foot.end(); return usable(s) && !again ? g.start(s.level, s) : g.start(own?.level ?? g.level.id); },
      extra: () => { const m = g.scene.renderer.info.memory; return `${g.level?.name ?? 'no job'}, ${g.scene.view} view, ${g.world?.aircraft.length ?? 0} aircraft, ${m.geometries} shapes, ${m.textures} textures`; },
    });
    // An update of the page hands its state over. Otherwise go back to where a recent visit stopped, unless that keeps failing.
    const b = trouble.before, back = d ?? (b && (!trouble.fell || b.falls < 2) ? b.snap : null), ok = usable(back);
    const first = () => (SHIFT.find(l => !saved()[l.id]) ?? SHIFT[0]).id; if (ok) try { await g.start(back.level, back); } catch (e) { console.warn(e); trouble.forget(); await g.start(first()); } else await g.start(first()); hot?.snapshot?.(() => g.snapshot()); $('load').remove(); if (trouble.fell && !d) trouble.tellFall(); else if (ok && !d && !g.carded) g.toast('Carrying on where you were.', 4);
    const loop = (t: number) => { if (!(window as unknown as { hold?: boolean }).hold) try { g.frame(t); } catch (e) { trouble.caught('The game hit an error', e, { broken: true }); } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  } catch (e) { $('load').textContent = 'The game could not start.'; trouble.caught('The game could not start', e, { reload: true }); }
}
if (hot?.ready) hot.ready(d => void boot(d)); else void boot(hot?.data);
