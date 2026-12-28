import { behind } from '../gfx/depth.ts';
import * as THREE from 'three';
import { soften, solidify } from '../../walk/rides.ts';
import { light, planHull, toWorld, type TowWorld, type Zone } from '../../engine/index.ts';
import { CAST } from '../../game/people/cast.ts';
import { Soup } from '../soup.ts';
import { AIR } from '../air.ts';
import { COATS, JACKETS, letGo, loadPerson, type Body, type Name } from './asset.ts';
import { Chores, idle, type Work } from './chores.ts';
import { Breath } from './breath.ts';
import { TREAD, Yard, type Ground } from './yard.ts';
import { Person } from './person.ts';
import type { Feeling, PoseName } from './poses.ts';

interface P2 { x: number; z: number } interface Post extends P2 { yaw: number }
interface Out { who: Name; p: Person; home: Post; habit: number; calm: number; clearSince: number; seated: boolean; /** Walks with the aircraft, on this side of its nose, unless it is a small one: nobody walks with those. 0 stays by the box. */ side: -1 | 0 | 1; /** Up from the chair to tell somebody something. */ errand?: Errand; /** Has a job of their own out here. */ work?: Work; /** Metres up a ladder. */ up: number; /** A chair of their own, which comes along when they must move. */ chair?: THREE.Mesh; /** On the way out of the rain, or out of it already: a place on the bench under the awning, or null for a door. `back` is where they go once it is dry again. */ dry?: { spot: Post | null; back?: Post; route: P2[] | null; there: boolean }; /** Fetches a rain jacket. */ dressing?: boolean }
/** `out` walks to the tug, `there` stands before it, `back` goes home. */ interface Errand { stage: 'out' | 'there' | 'back'; t: number; from: Post }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** How close a wing, a tail or the tug may come before somebody steps back, metres. */ const ROOM = 3.2, /** The same for the two who walk with it. */ BESIDE = 1.7;
/** Distance from a point to a closed outline, 0 inside it. */
export function gapTo(p: P2, h: P2[]) {
  let best = Infinity, inside = false; for (let i = 0, j = h.length - 1; i < h.length; j = i++) { const a = h[j], b = h[i], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)); if (b.z > p.z !== a.z > p.z && p.x < (a.x - b.x) * (p.z - b.z) / (a.z - b.z) + b.x) inside = !inside; } return inside ? 0 : best;
}
/** The nearest of the free places to `from` that has `room` around it and can be walked to in a straight line. */
export function stepAside(from: P2, hulls: P2[][], room: number, walls: P2[][] = []): P2 | null {
  const all = [...hulls, ...walls], clear = (p: P2) => Math.min(Infinity, ...all.map(h => gapTo(p, h))), here = clear(from); let best: P2 | null = null, score = Infinity;
  for (const r of [2, 3.5, 5, 7, 10, 14]) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, p = { x: from.x + Math.cos(a) * r, z: from.z + Math.sin(a) * r }, c = clear(p); if (c < room) continue; let cost = r; for (let k = 1; k < 5; k++) if (clear({ x: from.x + (p.x - from.x) * k / 5, z: from.z + (p.z - from.z) * k / 5 }) < Math.min(here, 0.6) - 0.01) cost += 9; if (cost < score) { score = cost; best = p; } } return best;
}

/** Next point on the way to `to` for somebody who must not walk through anything: the bearing nearest to straight that is free for a few metres. */
export function around(from: P2, to: P2, hulls: P2[][]): P2 {
  const a0 = Math.atan2(to.z - from.z, to.x - from.x), reach = Math.min(5, Math.hypot(to.x - from.x, to.z - from.z)); for (let i = 0; i < 13; i++) { const a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3, free = [1, 2, 3, 4].every(k => { const p = { x: from.x + Math.cos(a) * reach * k / 4, z: from.z + Math.sin(a) * reach * k / 4 }; return hulls.every(h => gapTo(p, h) > 0.5); }); if (free) return { x: from.x + Math.cos(a) * reach, z: from.z + Math.sin(a) * reach }; } return from;
}
/** Weather for a coat, a wool hat and gloves. */ export const cold = () => AIR.snow > 0.08 || AIR.snowRamp > 0.05 || AIR.snowLand > 0.35 || AIR.temp < 2;
/** Raining so that nobody would stand in it for fun. It has to be nearly over before they come out again. */ export const pours = () => AIR.rain > 0.06, dries = () => AIR.rain < 0.02;
/** The line crew, who are paid to be out there. Everybody else only looks on. */ export const LINE: readonly Name[] = ['lou', 'cody', 'roz'];
/** Height of the bench, and how far before it they turn round to sit down. */ const BENCH = 0.47, BEFORE = 0.62;
/** How far onlookers keep from a tow that moves, metres. */ const SHY = 5.5;
/** The people who are out on the ramp for a job. They watch the tow, keep out of its way, and have feelings about it. */
export class Ramp {
  readonly root = new THREE.Group(); private out = new Map<Name, Out>(); private job = 0; private world: TowWorld | null = null; private hulls: P2[][] = []; private parked: P2[][] = []; private walls: P2[][] = []; private checked = 0; private t = 0; private chair: THREE.Mesh | null = null; /** Somebody the page for meeting people is showing. */ guest: Person | null = null; private outlines = new Map<string, P2[]>(); private mine: string[] = []; /** What moves, or may at any moment: the tug, what hangs on it, and anything that rolls. */ private danger: P2[][] = []; /** Where that will be over the next three seconds. */ private coming: P2[][] = []; readonly yard = new Yard(); readonly chores = new Chores(this.yard); private breath = new Breath(); private coats = false; /** It rains, and people behave like it. */ private rains = false; /** Seconds of dry weather. */ private since = 0; private towed: string | null = null;
  constructor(/** Gets the shaders and pictures of somebody on to the graphics chip before they are seen. */ private settled: (o: THREE.Object3D) => Promise<void> = () => Promise.resolve()) { this.root.name = 'people'; this.root.add(this.yard.root, this.breath.points); }
  get names() { return [...this.out.keys()]; } who(n: Name) { return this.out.get(n)?.p; }
  clear() { this.job++; this.yard.clear(); this.towed = null; for (const n of this.names) this.drop(n); if (this.chair) { this.root.remove(this.chair); this.chair.geometry.dispose(); this.chair = null; } for (const c of this.left) { this.root.remove(c); c.geometry.dispose(); } this.left = []; }
  /** Set out the people for a job. They arrive as their files do. `front` is the line of the buildings on the open ramp, or null at a hangar. */
  stage(who: Name[], movers: string[], world: TowWorld, zone: Zone | null, front: number | null, ground: Ground | null = null, hands: Name[] = [], /** The space opens to the west, as on the tie-downs. */ west = false) {
    soften(world); this.clear(); this.expected = 0; this.coats = cold(); this.rains = pours(); this.since = 0; this.open = !!ground?.ramp; if (ground) { this.yard.set(ground, world.aircraft, world.tug.spec.style); solidify(world, ground.at); this.chores.begin(ground); } letGo([...who, ...hands, 'walt', 'dartin'].map(n => this.dressed(n as Name))); this.world = world; const job = this.job; this.outlines.clear(); this.mine = movers; this.look(); this.walls = world.obstacles.map(o => { const c = Math.cos(o.yaw ?? 0), s = Math.sin(o.yaw ?? 0); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: o.x + i * o.w / 2 * c + j * o.d / 2 * s, z: o.z - i * o.w / 2 * s + j * o.d / 2 * c })); });
    const z = zone && Math.abs(zone.z) < 1000 ? zone : { x: 0, z: -14, w: 10, d: 8 }, mouth = z.z + z.d / 2, spots: P2[] = []; this.goal = zone && Math.abs(zone.z) < 1000 ? zone : null; this.lay(); for (const r of [2.6, 5, 7.5]) for (const s of [-1, 1]) spots.push(west ? { x: z.x + z.w / 2 + 1.6, z: z.z + s * (z.d / 2 + r) } : { x: z.x + s * (z.w / 2 + r), z: mouth + (front === null ? 2.2 : 1.6) }); const alone = light(this.nearest().spec);
    const taken: P2[] = [], place = (p: P2, room: number) => { const all = [...this.hulls, ...this.walls, ...this.lane, ...taken.map(q => [{ x: q.x - 0.5, z: q.z - 0.5 }, { x: q.x + 0.5, z: q.z - 0.5 }, { x: q.x + 0.5, z: q.z + 0.5 }, { x: q.x - 0.5, z: q.z + 0.5 }])], ok = Math.min(Infinity, ...all.map(h => gapTo(p, h))) >= room, q = ok ? p : stepAside(p, all, room) ?? p; taken.push(q); return q; };
    /* Those who have no work out here wait under the awning when it rains. At a hangar there is none, and they stay inside. */ let walkers = 0; const shelter = this.shelter();
    who.forEach((n, i) => { const crew = LINE.includes(n); if (this.rains && !crew) { const at = this.open ? shelter.shift() : undefined; if (at) void this.bring(n, at, job, false, 0, this.spare(at)); return; } const side = crew ? ([1, -1, 0] as const)[Math.min(walkers++, 2)] : 0, p = side && !alone ? this.beside(side) : place(spots[(alone ? i : Math.max(0, i - 2)) % spots.length], crew ? 1.7 : 3.4); taken.push(p); void this.bring(n, { ...p, yaw: this.toward(p, side || alone ? this.world!.tug.body.pos : z) }, job, false, side); });
    hands.forEach((n, i) => void this.employ(n, i, job, place(spots[(who.length + i) % spots.length], 1.7)));
    // Walt's chair: by the line-room door, or wherever the shade of the hangar is.
    if (!who.includes('walt') && !this.rains) { /* Nobody sits outside in the snow. */ const sits = !this.coats, home = this.yard.porch, p = place(home ?? { x: z.x - z.w / 2 - 6.5, z: mouth + 1.6 }, 1.3), yaw = home?.yaw ?? -Math.PI / 2 + 0.5; if (sits) { this.chair = seat(); this.chair.position.set(p.x, this.yard.height(p.x, p.z), p.z); this.chair.rotation.y = yaw; this.root.add(this.chair); } void this.bring('walt', { ...p, yaw }, job, sits); }
  }
  /** Which figure somebody has today. */ private dressed(n: Name): Body { return this.coats && COATS.includes(n) ? `${n}-winter` : this.rains && JACKETS.includes(n) ? `${n}-rain` : n; }
  /** The airport's own ramp, with the main building. */ private open = false;
  /** The places on the bench under the awning of the main building that nobody has taken. None while the tow is right there. */
  private shelter(): Post[] { const all = this.open ? this.yard.bench() : []; return all.filter(p => ![...this.out.values()].some(o => o.dry?.spot && Math.hypot(o.dry.spot.x - p.x, o.dry.spot.z - p.z) < 0.4) && !this.lane.some(h => gapTo(p, h) < 2) && !this.danger.some(h => gapTo(p, h) < SHY)); }
  /** Where somebody from under the awning goes to watch once it is dry: a free place by the box. */
  private spare(from: Post): Post { const z = this.goal ?? { x: 0, z: -14, w: 10, d: 8 }, all = [...this.hulls, ...this.walls, ...this.lane], k = from.x > (this.yard.bench()[1]?.x ?? 0) ? 1 : -1, p = { x: z.x + k * (z.w / 2 + 5), z: z.z + z.d / 2 + 1.6 }, q = Math.min(Infinity, ...all.map(h => gapTo(p, h))) >= 3.4 ? p : stepAside(p, all, 3.4) ?? p; return { ...q, yaw: this.toward(q, z) }; }
  /** Rain begins or ends while people are out here. */
  private weather(dt: number) {
    if (!this.rains) { if (!pours()) return; this.rains = true; this.since = 0; }
    this.since = dries() ? this.since + dt : 0; if (this.since > 12) { this.rains = false; for (const o of this.out.values()) if (o.dry) { this.rise(o); o.dry = { spot: null, back: o.home, route: null, there: false }; } } else for (const o of [...this.out.values()]) if (!LINE.includes(o.who) && !o.errand && (!o.dry || o.dry.back)) { if (this.open) this.leave(o); else if (this.eye && !this.seen(o, this.eye)) this.gone(o); /* Hangars have no awning: in they go, when nobody looks. */ }
  }
  /** Out of the rain: under the awning while there is room, or in through the line crew's door. A chair stays where it is. */
  private leave(o: Out) { const spot = o.seated ? null : this.shelter()[0] ?? null; o.dry = { spot, route: null, there: false }; o.p.do(null); o.p.goal = null; o.p.seat = 0; o.p.rest = 'stand'; if (o.work) { this.chores.release(o.who); o.work = idle(); } }
  /** Up from the bench. */ private rise(o: Out) { o.p.do(null); o.p.goal = null; o.p.seat = 0; o.p.rest = 'stand'; }
  private front(p: Post): Post { return { x: p.x, z: p.z + BEFORE, yaw: p.yaw }; }
  private hide(o: Out, moving: boolean) {
    const d = o.dry!, p = o.p, at = p.root.position, tug = this.world!.tug.body.pos, to = d.back ?? (d.spot ? this.front(d.spot) : this.yard.door), gap = (q: P2) => Math.min(Infinity, ...this.danger.map(h => gapTo(q, h)), ...(moving ? this.coming.map(h => gapTo(q, h) + 1.5) : []));
    if (d.there) { if (gap(at) < 2 && d.spot) { d.there = false; d.spot = null; d.route = null; this.rise(o); } return; }
    if (p.seat || p.busy || o.up > 0) return; if (gap(at) < (moving ? ROOM : 0.8)) { if (p.goal && gap(p.goal) > ROOM) return; const q = stepAside(at, [...this.danger, ...this.coming], ROOM + 0.6, [...this.parked, ...this.walls, ...this.yard.around(at, 16)]); d.route = null; p.goal = q ? { ...q, speed: moving ? 2.4 : 1.8 } : null; return; }
    if (Math.hypot(to.x - at.x, to.z - at.z) < 0.15 || !d.spot && !d.back && Math.hypot(to.x - at.x, to.z - at.z) < 0.8) { p.goal = null; if (d.back) { p.yaw = d.back.yaw; p.rest = CAST[o.who].rest; o.clearSince = 0; o.dry = undefined; return; } if (!d.spot) { this.gone(o); return; } p.yaw = d.spot.yaw; /* Nobody moves while they are out of sight, so they sit at once. */ if (!p.root.visible) p.stand(d.spot.x, d.spot.z, d.spot.yaw); else if (Math.abs(Math.atan2(Math.sin(p.yaw - p.root.rotation.y), Math.cos(p.yaw - p.root.rotation.y))) > 0.2) return; d.there = true; p.seat = BENCH; p.rest = 'sit'; return; }
    if (!d.route) { /* Straight off the bench first. */ const s = this.yard.bench().find(q => Math.hypot(q.x - at.x, q.z - at.z) < 0.4), from = s ? this.front(s) : at; d.route = [...(s ? [from] : []), ...(this.yard.way(from, to, this.world!.aircraft) ?? [{ x: to.x, z: to.z }])]; } const g = d.route[0]; if (d.route.length > 1 && Math.hypot(g.x - at.x, g.z - at.z) < 0.6) { d.route.shift(); return; }
    if ([1.5, 3].some(k => { const l = Math.hypot(g.x - at.x, g.z - at.z) || 1, u = Math.min(1, k / l); return gap({ x: at.x + (g.x - at.x) * u, z: at.z + (g.z - at.z) * u }) < (moving ? ROOM : 0.8); })) { p.goal = null; p.yaw = this.toward(at, tug); return; } /* Nobody strolls in the rain. */ const last = d.route.length === 1; p.goal = { ...g, speed: d.back ? 1.25 : o.who === 'walt' || o.who === 'dartin' ? 1.4 : 1.8, via: !last, ...(last && (d.back || d.spot) ? { yaw: to.yaw } : {}) };
  }
  /** Inside, and not seen again on this job. Chairs wait out there. */ private gone(o: Out) { const c = o.chair; o.chair = undefined; this.drop(o.who); if (c) this.left.push(c); } private left: THREE.Mesh[] = [];
  /** In the picture, and near enough to make out. */ private seen(o: Out, cam: THREE.PerspectiveCamera) { const at = o.p.root.position, q = V(at.x, at.y + 1, at.z).project(cam); return at.distanceTo(cam.position) < 60 && !behind(q.z, cam) && Math.abs(q.x) < 1.15 && Math.abs(q.y) < 1.3; }
  /** Into a rain jacket, while nobody is looking. */
  private async jacket(o: Out, cam: THREE.PerspectiveCamera) {
    const body = this.dressed(o.who), job = this.job, seen = () => this.seen(o, cam); if (o.dressing || o.p.name === body || o.p.busy || o.up > 0 || seen()) return; o.dressing = true;
    try { await loadPerson(body); } catch { return; } if (job !== this.job || this.out.get(o.who) !== o) return; const n = new Person(body, 1); await this.settled(n.root); if (job !== this.job || this.out.get(o.who) !== o || seen() || o.p.busy || o.up > 0) { n.dispose(); o.dressing = false; return; }
    const p = o.p; n.rest = p.rest; n.feeling = p.feeling; n.creak = p.creak; n.slick = p.slick; n.root.position.copy(p.root.position); n.stand(p.root.position.x, p.root.position.z, p.root.rotation.y); n.yaw = p.yaw; n.goal = p.goal; n.talk = p.talk; for (let i = 0; i < 20; i++) n.update(0.001); p.dispose(); o.p = n; o.dressing = false; this.root.add(n.root);
  }
  /** Somebody of the line crew who has work to do out here. They are at it already when the job begins. */
  private async employ(n: Name, i: number, job: number, spare: P2) {
    const w = this.world!, keep = this.keep, c = this.chores.next(n, { x: 0, z: 0 }, w.aircraft, keep, i ? 'fuel' : 'lean', n === 'roz'), k = Math.min(c.steps.length - 1, c.name === 'fuel' ? 1 : 0), s = c.steps[k], at = s.at ?? { ...spare, yaw: this.toward(spare, w.tug.body.pos) }; await this.bring(n, at, job, false); const o = this.out.get(n); if (!o || job !== this.job) return;
    // One is in the middle of something. The other has just set out.
    o.work = { ...idle(), steps: c.steps, i: k, last: c.name }; const from = i && this.yard.leans()[1]; if (from && s.at && Math.hypot(from.x - at.x, from.z - at.z) > 6) o.p.stand(from.x, from.z, from.yaw); else { o.work.stage = 'do'; o.work.t = s.s * 0.35; } if (o.work.stage === 'do' && at.up) o.up = at.up; o.p.rest = o.work.stage === 'do' ? s.do : s.walk ?? 'stand'; for (let q = 0; q < 40; q++) o.p.update(0.05);
  }
  /** Where the next aircraft goes: straight from where it stands to its place, and as wide as it takes to pull it there. Nobody waits or works on it. */ private lane: P2[][] = []; private goal: Zone | null = null;
  private lay() { const a = this.world!.hooked?.aircraft ?? this.nearest(), z = this.goal; this.lane = []; if (!a || !z) return; const p = a.pose, dx = z.x - p.x, dz = z.z - p.z, l = Math.hypot(dx, dz); if (l < 3 || this.world!.aircraft.length && a.parkingBrake && Math.abs(dx) < z.w / 2 && Math.abs(dz) < z.d / 2) return; const w = 3.5 / l, /* From behind the tug's end of it. */ x = p.x - dx / l * 6, y = p.z - dz / l * 6; this.lane = [[{ x: x - dz * w, z: y + dx * w }, { x: z.x - dz * w, z: z.z + dx * w }, { x: z.x + dz * w, z: z.z - dx * w }, { x: x + dz * w, z: y - dx * w }]]; }
  /** The aircraft of this job that stands closest to the tug. */ private nearest() { const w = this.world!, t = w.tug.body.pos; return w.aircraft.filter(q => this.mine.includes(q.id)).sort((p, q) => Math.hypot(p.pose.x - t.x, p.pose.z - t.z) - Math.hypot(q.pose.x - t.x, q.pose.z - t.z))[0] ?? w.aircraft[0]; }
  /** Ground close to what moves, where nobody begins anything. */ private keep = (p: P2) => this.lane.some(h => gapTo(p, h) < 0.5) || this.danger.some(h => gapTo(p, h) < ROOM + 1.5) || [...this.out.values()].some(o => !o.work && Math.hypot(o.p.root.position.x - p.x, o.p.root.position.z - p.z) < 1.4);
  /** On with the work, unless a tow comes by. */
  private toil(o: Out, moving: boolean) {
    const w = o.work!, p = o.p, at = p.root.position, gap = (q: P2) => Math.min(Infinity, ...this.danger.map(h => gapTo(q, h))), close = gap(at), next = Math.min(Infinity, ...this.coming.map(h => gapTo(at, h))), room = moving ? ROOM : 1.2, /* Coming this way counts as being here. */ near = next < 1.7 ? Math.min(close, room - 0.01) : close, tow = this.world!.hooked?.aircraft.body.pos ?? this.world!.tug.body.pos;
    if (o.up > 0 && (w.stage === 'go' || near < room)) { if (w.stage === 'do') w.stage = 'go'; p.goal = null; p.rest = this.loose(w); return; /* Down the ladder first. */ }
    if (near < room) {
      w.clear = 0; const on = p.goal && w.held && gap(p.goal) > room * 0.7 && !this.coming.some(h => gapTo(p.goal!, h) < 1.2); if (!on) { const q = stepAside(at, [...this.danger, ...this.coming], room + (moving ? 0.4 : 1.8), [...this.parked, ...this.walls, ...this.yard.around(at, 16)]); if (w.stage === 'do') w.stage = 'go'; w.held = true; w.route = null; p.rest = this.loose(w); p.goal = q ? { ...q, speed: moving && (close < 4 || next < 0.5) ? 2.7 : 1.8, yaw: this.toward(q, tow) } : null; } return;
    }
    if (w.held) { if (p.goal) return; w.clear += 0.2; p.yaw = this.toward(at, tow); if (w.clear > (moving ? 3 : 1.6)) w.held = false; return; }
    const s = w.steps[w.i]; if (!s || this.chores.waiting && w.last !== 'chock' && w.last !== 'fuel' && w.stage === 'go') { const c = this.chores.next(o.who, at, this.world!.aircraft, this.keep, w.last, o.who === 'roz'); o.work = { ...idle(), steps: c.steps, last: c.name }; return; }
    if (w.stage === 'go') {
      if (!s.at || !w.route && Math.hypot(s.at.x - at.x, s.at.z - at.z) < 0.12) { this.arrive(o, s); return; }
      if (!w.route) { if (gap(s.at) < ROOM + 0.8) { /* The tow is there just now. */ p.rest = this.loose(w); p.yaw = this.toward(at, tow); if ((w.stuck += 0.2) > 25) w.steps = []; return; } w.route = this.yard.way(at, s.at, this.world!.aircraft); if (!w.route) { w.steps = []; return; } w.stuck = 0; }
      p.rest = s.walk ?? 'stand'; const g = w.route[0], look = g && Math.hypot(g.x - at.x, g.z - at.z), ahead = (k: number) => ({ x: at.x + (g.x - at.x) * Math.min(1, k / look), z: at.z + (g.z - at.z) * Math.min(1, k / look) });
      if (g && [1.5, 3, 4.5].some(k => gap(ahead(k)) < (moving ? ROOM : 0.8))) { p.goal = null; p.yaw = this.toward(at, tow); if ((w.stuck += 0.2) > 6) { w.route = null; w.stuck = 0; if (!moving) w.steps = []; } return; }
      const last = w.route.length === 1; if (g && look < (last ? 0.12 : 0.6)) { w.route.shift(); if (last) { p.goal = null; this.arrive(o, s); return; } } const to = w.route[0]; if (to) p.goal = { ...to, speed: s.pace ?? 1.3, via: w.route.length > 1, ...(w.route.length === 1 ? { yaw: s.at.yaw } : {}) }; return;
    }
    if (s.at?.up && o.up < s.at.up) { p.rest = this.loose(w); return; } p.rest = s.do; w.t += 0.2; if (s.now && !p.busy && w.t > 5 && (w.t % 8) < 0.2) p.do(s.now); if (w.t > s.s) { w.i++; w.stage = 'go'; w.t = 0; w.route = null; if (p.busy) p.do(null); }
  }
  /** Two people who meet pass each other with a shoulder's width between them. Whoever walks makes the room. */
  private pass(dt: number) {
    const all = [...this.out.values()]; for (const a of all) { const p = a.p, at = p.root.position, g = p.goal; if (!g || a.up) continue; const d = Math.hypot(g.x - at.x, g.z - at.z) || 1, fx = (g.x - at.x) / d, fz = (g.z - at.z) / d; for (const b of all) { if (a === b) continue; const q = b.p.root.position, x = q.x - at.x, z = q.z - at.z, l = Math.hypot(x, z), on = x * fx + z * fz; if (l > 1.5 || on < -0.35) continue; const off = -x * fz + z * fx, side = off > 0 || off === 0 && a.who < b.who ? -1 : 1, want = Math.max(0, 0.8 - Math.abs(off)), k = Math.min(want, 1) * (l < 0.7 ? 2.2 : 1.3) * dt * (b.p.goal ? 0.7 : 1), n = { x: at.x - fz * side * k, z: at.z + fx * side * k }; if (k > 0 && this.yard.clear2(n, this.world!.aircraft)) { at.x = n.x; at.z = n.z; } } }
  }
  /** What the hands do while somebody waits: they keep what they carry. */ private loose(w: Work): PoseName { const s = w.steps[w.i]; return s?.walk && s.walk !== 'board' ? s.walk : 'stand'; }
  private arrive(o: Out, s: Work['steps'][number]) { const w = o.work!; w.stage = 'do'; w.t = 0; w.route = null; o.p.goal = null; if (s.at) o.p.yaw = s.at.yaw; o.p.rest = s.do; }
  private drop(n: Name) { const o = this.out.get(n); if (!o) return; o.p.dispose(); if (o.chair) { this.root.remove(o.chair); o.chair.geometry.dispose(); } this.out.delete(n); }
  /** Somebody who is paid to sit: on a chair of his own by the parking box, clear of everything. */
  hire(n: Name, zone: Zone | null) {
    const w = this.world; if (!w) return; this.drop(n); this.look(); const z = zone && Math.abs(zone.z) < 1000 ? zone : { x: 0, z: -14, w: 10, d: 8 }, all = [...this.hulls, ...this.walls, ...[...this.out.values()].map(o => [-1, 1].flatMap(i => [-1, 1].map(j => ({ x: o.home.x + i * 0.6, z: o.home.z + i * j * 0.6 }))))], room = (p: P2) => Math.min(Infinity, ...all.map(h => gapTo(p, h)));
    const spots = [6, 8, 10, 12].flatMap(r => [-1, 1].map(s => ({ x: z.x + s * (z.w / 2 + r), z: z.z + z.d / 2 + 1.6 }))), p = spots.find(q => room(q) > 4) ?? spots.reduce((a, b) => (room(b) > room(a) ? b : a)), home = { ...p, yaw: this.toward(p, w.tug.body.pos) }; void this.bring(n, home, this.job, true).then(() => { const o = this.out.get(n); if (!o || o.chair) return; o.chair = seat(); o.chair.position.set(home.x, this.yard.height(home.x, home.z), home.z); o.chair.rotation.y = home.yaw; this.root.add(o.chair); });
  }
  /** Is somewhere else just now. */ away: Name | null = null;
  /** Out of a job. */ fire(n: Name) { this.drop(n); }
  /** Speed of the tug, m/s. */ get pace() { return this.world?.tug.forwardSpeed ?? 0; }
  /** Nobody is on the way to the player, there or on the way back. */ get quiet() { return ![...this.out.values()].some(o => o.errand); }
  /** Off to tell the driver something, at no great pace. Those who are not out here yet come from `from`. `there` is called once, when they stand before the tug or have walked far enough to shout. */
  async send(n: Name, from: Post, there: () => void) {
    if (!this.world || !this.quiet) return; const job = this.job; if (!this.out.has(n)) await this.bring(n, from, job, false); const o = this.out.get(n); if (!o || job !== this.job) return; o.errand = { stage: 'out', t: 0, from: { ...o.home } }; o.p.seat = 0; o.p.rest = 'hips'; this.there = there;
  }
  private there = () => {};
  /** Said what there was to say. */ dismiss() { for (const o of this.out.values()) if (o.errand && o.errand.stage !== 'back') { o.errand.stage = 'back'; o.errand.t = 0; o.p.goal = null; } }
  /** Gone, at once. */ recall(n: Name) { const o = this.out.get(n); if (!o?.errand) return; if (!o.chair) { this.drop(n); return; } this.settle(o); o.p.stand(o.home.x, o.home.z, o.home.yaw); }
  private settle(o: Out) { o.errand = undefined; o.p.goal = null; o.p.seat = CAST[o.who].seat ?? 0; o.p.rest = CAST[o.who].rest; o.p.yaw = o.home.yaw; }
  private trudge(o: Out, moving: boolean) {
    const e = o.errand!, p = o.p, at = p.root.position, w = this.world!, tug = w.tug.body.pos, all = [...this.hulls, ...this.walls], near = Math.min(...this.hulls.map(h => gapTo(at, h))); e.t += 0.2;
    if (near < (moving ? ROOM : 1.4)) { const q = p.goal && Math.min(...this.hulls.map(h => gapTo(p.goal!, h))) > ROOM + 1 ? null : stepAside(at, this.hulls, ROOM + 1.6, this.walls); if (q) { p.do(null); p.goal = { ...q, speed: near < 1.8 && moving ? 2.4 : 1.5, yaw: this.toward(q, tug) }; } if (p.goal) return; }
    const seen = e.stage === 'out' ? this.before(at) : null, to = e.stage === 'back' ? e.from : seen ?? tug, d = Math.hypot(to.x - at.x, to.z - at.z), step = () => { const q = d < 1.5 ? to : around(at, to, all.filter(h => gapTo(to, h) > 0.05 || d > 9)); p.goal = { x: q.x, z: q.z, speed: e.stage === 'back' ? 1.05 : 0.95 }; };
    if (e.stage === 'out') { if (d < (seen ? 0.6 : 7.5) || e.t > 80) { e.stage = 'there'; p.goal = null; p.yaw = this.toward(at, tug); this.there(); } else step(); }
    else if (e.stage === 'there') { if (!p.goal) p.yaw = this.toward(at, tug); }
    else if (d < 0.5 || e.t > 120) { if (o.chair) { if (d >= 0.5) p.stand(o.home.x, o.home.z, o.home.yaw); this.settle(o); } else this.drop(o.who); } else step();
  }
  private eye: THREE.PerspectiveCamera | null = null;
  /** A free place by the tug that the driver can see: ahead of it as the picture looks, on either side. */
  private before(at: P2): P2 | null {
    const cam = this.eye; if (!cam) return null; const f = cam.getWorldDirection(V()), l = Math.hypot(f.x, f.z), t = this.world!.tug.body.pos, all = [...this.hulls, ...this.walls]; if (l < 0.2) return null; f.x /= l; f.z /= l; let best: P2 | null = null, bd = Infinity;
    const others = [...this.out.values()].filter(o => !o.errand).map(o => o.p.root.position);
    for (const a of [2, 3.5, 5, 0.5]) for (const s of [2.7, 3.6, 5, 6.5]) for (const k of [-1, 1]) { const p = { x: t.x + f.x * a - f.z * s * k, z: t.z + f.z * a + f.x * s * k }; if (Math.min(...all.map(h => gapTo(p, h))) < 1.7 || others.some(o => Math.hypot(o.x - p.x, o.z - p.z) < 1.1)) continue; const q = V(p.x, 1.2, p.z).project(cam); if (behind(q.z, cam) || Math.abs(q.x) > 0.85 || q.y > 0.7 || q.y < 0.04) continue; /* Higher than the card with his words. */ const c = Math.hypot(p.x - at.x, p.z - at.z) + s * 0.5; if (c < bd) { bd = c; best = p; } } return best;
  }
  /** Called when a chair has to move. */ scoot: () => void = () => {};
  private shift(o: Out) { const at = o.p.root.position; if (o.p.goal || Math.min(...this.hulls.map(h => gapTo(at, h))) > 2.6) return; const q = stepAside(at, this.hulls, ROOM + 2.5, this.walls); if (!q) return; const yaw = this.toward(q, this.world!.tug.body.pos); o.home = { ...q, yaw }; o.p.goal = { ...q, speed: 1.9, yaw }; this.scoot(); }
  /** Off the nose of the aircraft in hand, clear of the bar, where whoever drives can see them. */
  private beside(side: number): P2 { const w = this.world!, t = w.tug.body.pos, a = w.hooked?.aircraft ?? this.nearest(), h = this.outlines.get(a.spec.id)!, nose = Math.max(...h.map(q => q.x)), p = toWorld({ x: nose + 1.6, z: side * (3.7 + a.spec.span * 0.05) }, a.pose), all = [...this.hulls, ...this.walls]; return Math.min(...all.map(q => gapTo(p, q))) >= BESIDE ? p : stepAside(p, all, BESIDE + 0.1) ?? p; }
  private toward(p: P2, q: P2) { return Math.atan2(-(q.z - p.z), q.x - p.x); }
  /** How many have been asked to come on this job. */ private expected = 0;
  private async bring(n: Name, home: Post, job: number, seated: boolean, side: -1 | 0 | 1 = 0, /** Where they go once it is dry, for somebody who starts out under the awning. */ later?: Post) {
    let body = this.dressed(n); try { await loadPerson(body); } catch { try { await loadPerson(body = n); } catch { return; /* The tow goes on without them. */ } } if (job !== this.job) return;
    const c = CAST[n], p = new Person(body, this.expected); p.rest = !seated && c.seat ? 'mug' : c.rest; p.slick = AIR.ice > 0.3 || AIR.snowRamp > 0.25; p.root.position.y = this.yard.height(home.x, home.z); p.feeling = c.mood; p.creak = c.creak ?? 0; p.seat = later ? BENCH : seated ? c.seat ?? 0 : 0; if (later) p.rest = 'sit'; p.stand(home.x, home.z, home.yaw); for (let i = 0; i < 40; i++) p.update(0.05); const k = this.expected++; await this.settled(p.root); if (job !== this.job) { p.dispose(); return; } this.root.add(p.root); this.out.set(n, { who: n, p, home: later ?? home, ...(later ? { dry: { spot: home, route: null, there: true } } : {}), habit: 4 + 7 * k, calm: 0, clearSince: 9, seated, side, up: 0 });
  }
  /** Outlines of everything that could hit somebody. */
  /** What the player drives past them on foot, so to say, in the towing frame. */ rolling: { hull: P2[]; v: P2 } | null = null;
  private look() {
    const w = this.world!; this.hulls = []; this.parked = []; this.danger = []; const box = (x0: number, x1: number, y: number) => [{ x: x0, z: -y }, { x: x1, z: -y }, { x: x1, z: y }, { x: x0, z: y }];
    for (const a of w.aircraft) { let h = this.outlines.get(a.spec.id); if (!h) this.outlines.set(a.spec.id, h = planHull(a.spec)); const p = h.map(q => toWorld(q, a.pose)); this.hulls.push(p); if (w.hooked?.aircraft !== a) this.parked.push(p); if (w.hooked?.aircraft === a || a.speed > 0.05) this.danger.push(p); } const t = w.tug.body; this.hulls.push(box(-w.tug.spec.length / 2, w.tug.spec.length / 2, w.tug.spec.width / 2).map(q => toWorld(q, { x: t.pos.x, z: t.pos.z, yaw: t.yaw }))); this.danger.push(this.hulls.at(-1)!); if (this.rolling) { this.hulls.push(this.rolling.hull); } this.coming = []; if (this.rolling) { const { hull, v } = this.rolling; this.danger.push(hull); if (Math.hypot(v.x, v.z) > 0.25) { for (const k of [0.6, 1.2, 1.8]) this.coming.push(hull.map(q => ({ x: q.x + v.x * k, z: q.z + v.z * k }))); } } { const v = t.vel, n = Math.hypot(v.x, v.z); if (n > 0.25) for (const h of this.danger) if (h !== this.rolling?.hull) for (const k of [0.8, 1.6, 2.4, 3.2]) this.coming.push(h.map(q => ({ x: q.x + v.x * k, z: q.z + v.z * k }))); }
    const h = w.hooked?.aircraft.id ?? null; if (this.towed && h !== this.towed && w.aircraft.some(a => a.id === this.towed && a.parkingBrake)) { this.chores.parked(this.towed); this.towed = null; this.lay(); } if (h && h !== this.towed) { this.towed = h; this.lay(); } else if (h) this.towed = h;
  }
  /** Somebody speaks. If they are out here, they are seen doing it. */
  speak(n: Name, seconds: number, mood?: Feeling, act?: PoseName) { const o = this.out.get(n); if (!o) return false; o.p.talk = seconds; o.p.feeling = mood ?? CAST[n].mood; o.calm = seconds + 1.5; if (act && (!o.seated || o.errand) && !o.p.walking && this.idles(o)) o.p.do(act); o.habit = seconds + 4; return true; }
  /** Every shoe that stands on the ramp. */ *shoes() { if (this.root.visible) for (const o of this.out.values()) yield* o.p.shoes; }
  /** Has both hands free. */ private idles(o: Out) { return !o.work || !(o.p.low || /^(fill|chock|kneel|drain|haul)/.test(o.p.rest)); }
  /** Everybody sees the same thing and takes it their own way. */
  react(kind: 'ouch' | 'good' | 'whoa', but?: Name) {
    const set: Record<typeof kind, [Feeling, PoseName[]]> = { ouch: ['wince', ['heads', 'facepalm', 'shrug']], good: ['grin', ['clap', 'thumb', 'clap']], whoa: ['surprise', ['stop', 'heads', 'watch']] }; let i = this.job; for (const [n, o] of this.out) { i++; if (n === but) continue; o.p.feeling = set[kind][0]; o.calm = 3.5; if (!o.seated && !o.p.seat && !o.p.walking && this.idles(o)) o.p.do(set[kind][1][i % 3]); }
  }
  update(dt: number, cam: THREE.PerspectiveCamera, eye: THREE.Vector3 | null = null) {
    this.eye = cam;    const lens = Math.tan(cam.fov * Math.PI / 360) / Math.tan(31 * Math.PI / 180); this.guest?.update(dt, 0); if (!this.world || !this.out.size) return; this.t += dt; const w = this.world, tug = w.tug.body.pos, load = w.hooked?.aircraft.body.pos ?? tug, moving = Math.abs(w.tug.forwardSpeed) > 0.05 || !!this.rolling && Math.hypot(this.rolling.v.x, this.rolling.v.z) > 0.25; if (this.t > this.checked) { this.checked = this.t + 0.2; this.look(); if (dt > 0) this.weather(0.2); if (dt > 0) for (const o of [...this.out.values()]) if (o.dry && !o.errand) this.hide(o, moving); else if (this.rains && JACKETS.includes(o.who) && o.p.name === o.who && (void this.jacket(o, cam), false)) { /* Changes when nobody looks. */ } else if (o.work && !o.errand) this.toil(o, moving); else this.mind(o, moving); }
    if (dt > 0) this.pass(dt); this.breath.begin(dt, AIR.temp < 4 || this.coats, AIR.windX, AIR.windZ); let hand: THREE.Vector3 | null = null;
    for (const [n, o] of this.out) {
      const p = o.p, r = p.root, far = r.position.distanceTo(cam.position) * lens; r.visible = far < 150 && n !== this.away; if (o.chair) o.chair.visible = n !== this.away; if (!r.visible && !p.goal && !o.up) continue; const h = CAST[n], side = n.charCodeAt(1) % 2 ? tug : load; (p.look ??= V()).set(side.x, side === tug ? 1.4 : 1.8, side.z); if (eye && p.talk <= 0 && !moving) p.look.copy(eye); const step = o.work?.stage === 'do' ? o.work.steps[o.work.i]?.look : undefined; if (step && p.talk <= 0) p.look.set(step.x, step.y, step.z); else if (o.work?.route && !o.work.held && p.goal) p.look.set(p.goal.x, 1.5, p.goal.z);
      if (dt > 0) { if ((o.calm -= dt) < 0) p.feeling = h.mood; if ((o.habit -= dt) < 0 && !p.busy && !p.walking && !o.work && !(o.dry && !o.dry.there)) { o.habit = 9 + (this.t * 7.7 + n.length * 3) % 11; const k = h.habits[Math.floor(this.t * 3.1 + n.length) % h.habits.length]; if (o.errand || !o.seated && /^sit/.test(k) && !o.dry) { /* Busy swearing, or no chair. */ } else if (o.dry) p.rest = p.rest === 'sit' ? 'sitfold' : 'sit'; else if (this.coats && this.t % 3 < 1.4 && !o.seated) p.do('rub'); else if (/^sit|sip|wave|watch|thumb|scratch|stroke/.test(k)) p.do(k); else p.rest = p.rest === k ? h.rest : k; } }
      if (dt > 0) { const top = o.work?.stage === 'do' ? o.work.steps[o.work.i]?.at?.up ?? 0 : 0, d = top - o.up; if (d) o.up += Math.sign(d) * Math.min(Math.abs(d), dt * (d < 0 ? 0.62 : 0.42)); const k = o.up / TREAD, i = Math.floor(k + 1e-6), f = Math.max(0, k - i); p.climb = d ? k : null; r.position.y = this.yard.height(r.position.x, r.position.z) + (i + Math.max(0, f * 1.6 - 0.6)) * TREAD; } if (o.dry?.there && o.dry.spot) { /* Back on to the bench while they sit down. */ const s = o.dry.spot, x = s.x - r.position.x, z = s.z - r.position.z, l = Math.hypot(x, z), k = Math.min(1, dt * 0.7 / (l || 1)); r.position.x += x * k; r.position.z += z * k; } p.update(dt, far); if (far < 14) this.breath.from(n, p, dt); if (n === this.pump(o)) hand = p.grip(this.palm);
      if (o.chair && !o.errand && dt > 0) { const c = o.chair, k = p.walking ? 1 : 0; c.position.x = r.position.x - Math.cos(r.rotation.y) * 0.3 * k; c.position.z = r.position.z + Math.sin(r.rotation.y) * 0.3 * k; c.position.y += (r.position.y + (k ? 0.35 : 0) - c.position.y) * Math.min(1, dt * 6); c.rotation.y = r.rotation.y; }
    }
    this.yard.run(hand); this.breath.end();
  }
  private palm = V();
  /** Whose hand has the fuel nozzle. */ private pump(o: Out) { const s = o.work?.steps[o.work.i]; return s?.hose ? o.who : null; }
  /** Walk along with the aircraft, a little behind the times, so that they seem to follow it and not to be tied to it. */
  private escort(o: Out) {
    const p = o.p, at = p.root.position, to = this.beside(o.side), d = Math.hypot(to.x - at.x, to.z - at.z), near = Math.min(...this.hulls.map(h => gapTo(at, h))), face = () => this.toward(to, this.world!.tug.body.pos);
    if (p.goal || d > 2.2 || near < 1.1) { if (d < 0.15) return; if (!p.goal && p.busy && near > 1.1) return; if (p.busy && near < 1.1) p.do(null);
      // Round the outside of the nearest hull instead of through it.
      const all = [...this.hulls, ...this.walls], blocked = [1, 2, 3, 4, 5].some(k => Math.min(...all.map(h => gapTo({ x: at.x + (to.x - at.x) * k / 6, z: at.z + (to.z - at.z) * k / 6 }, h))) < 0.35), q = blocked && near >= 0.35 ? around(at, to, all) : to; p.goal = { ...q, speed: near < 1.1 || d > 7 ? 2.7 : 1.55, yaw: face() }; return; }
    const y = this.toward(at, this.world!.tug.body.pos), e = Math.atan2(Math.sin(y - p.yaw), Math.cos(y - p.yaw)); if (Math.abs(e) > 0.7) p.yaw = y;
  }
  /** Step out of the way of a wing, and go back when it has passed. */
  private mind(o: Out, moving: boolean) {
    if (o.errand) { this.trudge(o, moving); return; } if (o.seated) { if (o.chair) this.shift(o); return; } const p = o.p; if (o.side && !light((this.world!.hooked?.aircraft ?? this.nearest()).spec)) { this.escort(o); return; } const at = p.root.position, far = LINE.includes(o.who) ? ROOM : SHY, tow = (q: P2) => (moving ? Math.min(Infinity, ...this.danger.map(h => gapTo(q, h) - far + ROOM), ...this.coming.map(h => gapTo(q, h) + 0.6)) : Infinity), space = (q: P2) => Math.min(tow(q), ...this.hulls.map(h => gapTo(q, h))), near = space(at), room = moving ? ROOM : 1.2; if (p.goal) { if (space(p.goal) > room * 0.7) return; p.goal = null; }
    if (near < room) { /* Clear of where it is going too, not only of where it is. */ const solid = [...this.walls, ...this.yard.around(at, 16)], q = (moving ? stepAside(at, [...this.danger, ...this.coming, ...this.lane], far + 0.8, [...this.parked, ...solid]) : null) ?? stepAside(at, this.hulls, room + 1.6, solid) ?? stepAside(at, this.hulls, room + 1.6, this.walls); o.clearSince = 0; if (q) { p.do(null); p.goal = { ...q, speed: !moving ? 1.5 : Math.min(...this.danger.map(h => gapTo(at, h))) < 3 ? 2.9 : this.coming.some(h => gapTo(at, h) < 0.8) ? 2.4 : 1.6 }; p.goal.yaw = this.toward(q, this.world!.tug.body.pos); } return; }
    o.clearSince += 0.2; const away = Math.hypot(at.x - o.home.x, at.z - o.home.z), free = Math.min(...this.hulls.map(h => gapTo(o.home, h))); if (away > 0.5 && o.clearSince > 4 && free > ROOM + 3 && !this.lane.some(h => gapTo(o.home, h) < 1) && [1, 2, 3, 4].every(k => Math.min(...this.hulls.map(h => gapTo({ x: at.x + (o.home.x - at.x) * k / 5, z: at.z + (o.home.z - at.z) * k / 5 }, h))) > 1)) p.goal = { x: o.home.x, z: o.home.z, speed: 1.25, yaw: o.home.yaw }; else if (away <= 0.5 || !p.goal) { const y = this.toward(at, this.world!.hooked?.aircraft.body.pos ?? this.world!.tug.body.pos), d = Math.atan2(Math.sin(y - p.yaw), Math.cos(y - p.yaw)); if (Math.abs(d) > 1.1) p.yaw = y; }
  }
}
/** A folding lawn chair and a cooler, facing +X. */
function seat() {
  const s = new Soup(), rod = (a: THREE.Vector3, b: THREE.Vector3, r = 0.011, c = '#c9ced1') => { const d = b.clone().sub(a); s.add(new THREE.CylinderGeometry(r, r, d.length(), 8), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), V(1, 1, 1)), c); }, h = 0.42;
  for (const z of [-0.27, 0.27]) { rod(V(0.24, 0, z), V(-0.24, h, z)); rod(V(-0.26, 0, z), V(0.22, h, z)); rod(V(-0.22, h - 0.02, z), V(-0.40, 0.92, z)); rod(V(0.22, h, z), V(-0.24, h, z)); rod(V(0.18, h, z), V(0.16, 0.64, z)); s.box(-0.32, 0.64, z - 0.025, 0.20, 0.665, z + 0.025, '#e8e4d8'); } rod(V(-0.40, 0.92, -0.27), V(-0.40, 0.92, 0.27)); rod(V(0.24, 0.02, -0.27), V(0.24, 0.02, 0.27)); rod(V(-0.26, 0.02, -0.27), V(-0.26, 0.02, 0.27)); rod(V(0.22, h, -0.27), V(0.22, h, 0.27));
  for (let i = 0; i < 5; i++) { const z = -0.225 + i * 0.1125, c = i % 2 ? '#f0ede2' : '#2f6b4f'; s.box(-0.23, h - 0.012, z - 0.045, 0.22, h - 0.006, z + 0.045, c); const a = V(-0.225, h + 0.02, z), b = V(-0.395, 0.90, z), n = V(0.94, 0.33, 0).multiplyScalar(0.004), P = (q: THREE.Vector3, k: number, dz: number): [number, number, number] => [q.x + n.x * k, q.y + n.y * k, q.z + dz]; s.quad(P(a, 1, 0.045), P(a, 1, -0.045), P(b, 1, -0.045), P(b, 1, 0.045), c); s.quad(P(a, -1, -0.045), P(a, -1, 0.045), P(b, -1, 0.045), P(b, -1, -0.045), c); }
  for (let i = 0; i < 3; i++) { const x = -0.15 + i * 0.14; s.box(x - 0.045, h - 0.005, -0.26, x + 0.045, h - 0.001, 0.26, i % 2 ? '#2f6b4f' : '#f0ede2'); }
  s.box(-0.18, 0, 0.42, 0.20, 0.30, 0.90, '#b5372a'); s.box(-0.195, 0.30, 0.405, 0.215, 0.36, 0.915, '#ece8dc'); s.box(-0.14, 0.36, 0.5, 0.14, 0.372, 0.76, '#d9d2b4'); const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.name = 'lawn chair'; return m;
}
