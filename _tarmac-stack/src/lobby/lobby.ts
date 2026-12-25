import * as THREE from 'three';
import { AIRCRAFT } from '../engine/index.ts';
import type { LitRooms } from '../render/rooms.ts';
import type { P } from '../walk/place.ts';
import { LESSONS } from '../training/course.ts';
import { done, load } from '../training/marks.ts';
import { EYE, type Room, type Walk } from '../walk/walk.ts';
import type { Floor } from '../walk/noise.ts';
import type { Sound } from '../game/sound.ts';
import { ahead, lampIn, light, LobbyMesh, type Job } from './mesh.ts';
import { Hum } from './hum.ts';
import { Hands, type Touch } from './touch.ts';
import { airing } from './sight.ts';
import { Reception } from './reception.ts';
import { PAGE } from './panels.ts';
import { Screens, type Hit } from './screens.ts';
import { DOORS, FOLD, porchDoor, roundPier, type DoorId } from './doors.ts';
import { INNER, OUTER, Swing } from './leaves.ts';
import { BOARD, DARTINS, LINE, MATS, N, S1, SEAT, SPOTS, W, keepIn, type Spot } from './room.ts';

/** What the lobby needs from the game round it. */
export interface Front { readonly walk: Walk; /** The jobs in their order: first aircraft, name and whether it is done. */ jobs(): { id: string; type: string; name: string; done: boolean }[]; /** Types that have been towed in, for the cabinet. */ models(): string[]; play(id: string): void; /** The training computer, at a lesson or at its first page. */ train(lesson?: string): void; /** What the walker looks through. */ camera(): THREE.PerspectiveCamera; /** The windows of the building as seen from outside. */ readonly rooms: LitRooms; /** Where the camera is, in the airport's frame. */ eye(): THREE.Vector3; readonly sound: Sound; /** Whoever sits in the line room. */ readonly regular?: Regular }
/** Somebody who is always in there. */
export interface Regular { /** `put` stands him in the rooms. */ sit(put: (o: THREE.Object3D) => void, chair: { x: number; z: number; yaw: number; h: number }, light: { lamp: { value: number }; sky: { value: THREE.Color } }): void; /** `eye` is in the frame of the airport; `near` is in the same room. */ tick(dt: number, eye: THREE.Vector3, near: boolean, sprayer: boolean): void; talk(): void; readonly there: boolean; readonly name: string; gone(): void }
/** Going into the jet center on foot: adds its doors to the walk, and is the room while the walker is inside. */
export class Lobby implements Room {
  private mesh: LobbyMesh | null = null; private walk: Walk; private list: HTMLElement | null = null; private seated: Spot | null = null; private rock = 0; /** Indoors nobody runs. */ readonly pace = 0.55;
  /** Every frame, inside or out: the room draws over everything, so from outside it must be gone. */ readonly tick = (dt: number) => { if (this.mesh) { this.swing(dt); this.live(dt); } };
  private inner = INNER.map(q => new Swing(q)); private outer = new Map(Object.values(OUTER).map(q => [q.id as DoorId, new Swing(q)]));
  private desk: Reception; private hum: Hum; private hands: Hands;
  /** How far a door stands open, 0 to 1. */ private ajar = (id: string) => { const s = this.outer.get(id as DoorId) ?? this.inner.find(q => q.leaf.id === id); return s ? Math.min(1, Math.abs(s.a) / 1.2) : 0; };
  /** What moves and sounds by itself. */
  private live(dt: number) { const { hands: h, walk } = this, inside = walk.room === this; if (inside || this.seen) h.tick(dt); this.hum.update(dt, { at: walk.at, yaw: walk.yaw, inside: inside && !walk.away, open: this.ajar, tubes: h.tubes, fridge: h.fridge, brewing: h.brewing, tap: h.running, fill: h.filling, radio: h.radio }); }
  /** How much of what goes on outside is heard in here, 0 to 1. */ get air() { return airing(this.walk.at.x, this.walk.at.z, this.ajar); }
  constructor(private front: Front) { this.walk = front.walk; this.desk = new Reception(front.sound, (t, s) => this.walk.tell(t, s)); this.hum = new Hum(front.sound); this.hands = new Hands(this.hum, (t, s) => { if (this.walk.room === this) this.walk.tell(t, s); }); for (const s of [...this.inner, ...this.outer.values()]) s.heard = (look, what) => { if (this.walk.active) this.walk.door(look, what); }; }
  /** On while the rooms stand further south, where the back door meets the outer wall (see `FOLD`). Whoever is inside is moved along with them, so they see no change. */
  private folded = false; private fold(on: boolean) { if (on === this.folded) return; this.folded = on; this.mesh?.shift(on ? FOLD : 0); if (this.walk.room === this) this.walk.at.z += on ? -FOLD : FOLD; }
  /** Where the walker stands as the door `id` sees it. */ private from(id: string): P { const p = this.walk.at; return id === 'back-door' && this.walk.room === this && !this.folded ? { x: p.x, z: p.z - FOLD } : p; }
  /** Doors open for whoever walks up to them, and shut behind them. The ones to the outside also carry you through. */
  private swing(dt: number) {
    const { walk } = this, p = walk.at, inside = walk.room === this, f = { x: Math.cos(walk.yaw), z: -Math.sin(walk.yaw) }, facing = (s: Swing) => { const m = s.mid, p = this.from(s.leaf.id), dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz); return { d, aim: d < 0.3 ? 1 : (dx * f.x + dz * f.z) / d }; };
    if (!inside && !walk.busy) this.fold(p.z < -33);
    // You come into the porch right in front of its inner door. That one waits until you walk on.
    if (inside) for (const s of this.inner) { const { d, aim } = facing(s); if (!this.seated && (s.leaf.locked ? d < 0.75 && aim > 0.85 && walk.pushing && !this.tried : d < 1.5 && aim > 0.72 && (s.leaf.id !== 'porch' || walk.pushing && !walk.busy) || d < 0.75 && aim > 0.3)) { s.open(p); if (s.leaf.locked) { this.tried = true; this.locked(); } } else if (s.leaf.locked && d > 1.1) this.tried = false; }
    if (!walk.busy && !this.seated) for (const [id, s] of this.outer) { const { d, aim } = facing(s); if (aim > 0.88 && walk.pushing && d < (inside ? 0.95 : 1.75)) { if (inside) this.leave(id); else this.enter(id); break; } }
    if (!inside && !walk.busy && walk.pushing) { const id = porchDoor(p, -f.z); if (id) this.enter(id); }
    for (const s of [...this.inner, ...this.outer.values()]) { s.step(dt, this.from(s.leaf.id)); this.mesh!.turn(s.leaf, s.a); }
    // From the ramp you look in through the glass, at the rooms themselves once you are near.
    const far = Math.hypot(Math.max(-30 - p.x, 0, p.x - W), Math.max(0, p.z - N)), near = inside || far < 15 ? 1 : 0, { rooms } = this.front; this.seen = Math.max(0, Math.min(1, this.seen + (near && this.built ? dt : -dt) * 2)); rooms.real(this.seen); this.view(); if (inside || this.seen) { const e = this.front.eye(); if (!inside) { this.mesh!.update(dt, e); this.mesh!.screens!.update(dt, e, this.front.camera(), false); } this.desk.tick(dt, e, p, walk.yaw, inside, !walk.busy); this.front.regular?.tick(dt, e, inside && p.x < LINE.x1, walk.carrying); }
  }
  /** Show the rooms to somebody where the walker is now. Called at the doorstep as well, so that no frame is drawn from one side with the picture for the other. */
  private view() { this.mesh!.show(this.walk.room === this ? 'inside' : this.seen ? 'outside' : 'nowhere', [...this.outer.values()].filter(s => !s.shut).map(s => s.leaf.id)); }
  /** The shaders are there. Until then a door waits, and the windows show their pictures. */ private built = false; done(root: THREE.Object3D) { if (this.mesh?.root === root) this.built = true; }
  get mirror() { return this.mesh!.mirror; }
  /** How much the rooms themselves show from outside, against pictures of them. */ private seen = 0; private tried = false; private locked() { this.walk.tell('Locked. The maintenance hangar is behind it.', 3); }
  /** From outside through a door: it swings open, and you step in. */
  enter(id: DoorId) {
    if (this.walk.busy) return; this.ready(); this.fold(id === 'back-door'); const d = DOORS[id], s = this.outer.get(id)!, round = roundPier(id, this.walk.at); this.seated = null; this.walk.glide([...(round ? [{ ...round, pass: 0.5 }] : []), { ...d.out, look: d.through }, { ...d.out, look: d.through, wait: () => { s.open(this.walk.at); return !s.clear || !this.built; } }, { ...d.through, look: d.in, then: () => { this.walk.inside(this); this.view(); } }, { ...d.in, then: () => this.fold(false) }], d.yaw);
    this.walk.tell(id === 'locker-door' ? 'The lockers. The line room is through the door on your right.' : id === 'back-door' ? 'The lockers. The line room is straight on, through the other door.' : id === 'line-door' ? 'The line room. The computer has today\'s planes and the training.' : 'Jacob\'s Jet Center. The line room is down the corridor, past the stairs.', 4);
  }
  /** The slow parts of the rooms, a few milliseconds of them in each frame, so that making the rooms doesn't stop the game. */ async prepare() { for (const s = ahead(); !this.mesh;) { const t = performance.now(); while (performance.now() - t < 6) if (s.next().done) return; await new Promise(r => setTimeout(r, 16)); } }
  /** Built before anybody is at the door, so that it opens at once. */ ready() { const was = this.mesh; this.open(); if (!was) { this.walk.keep(this); this.mesh!.show('nowhere'); } return this.mesh!.root; }
  go(at: P, yaw: number, pitch = -0.08) { this.open(); this.fold(false); this.walk.room = this; this.walk.place(at, yaw, pitch); this.seated = null; }
  private open() { if (this.mesh) return; const all = this.front.jobs(), next = all.find(j => !j.done), jobs: Job[] = all.map(j => ({ name: j.name, state: j.done ? 'done' : j === next ? 'next' : 'open' })); const lessons = () => { const m = load(); return LESSONS.map(l => ({ id: l.id, name: l.name, done: done(m, l.id) })); }; let was = lessons(), today = all; this.read = () => { was = lessons(); today = this.front.jobs(); this.mesh?.screens!.fill(); };
    this.mesh = new LobbyMesh(jobs, this.front.models().map(t => AIRCRAFT[t]), this.front.rooms.mesh.geometry, new Screens(() => was, () => today)); this.mesh.join(this.walk.ground); const m = this.mesh; this.hands.join(m); this.desk.sit(o => m.put(o), { lamp: lampIn.lobby, sky: light.sky }); this.front.regular?.sit(o => m.put(o), { ...DARTINS, h: SEAT }, { lamp: lampIn.shack, sky: light.sky }); }
  private leave(id: DoorId) {
    if (id === 'back-door') { for (const s of this.inner) s.still(); this.fold(true); }
    const d = DOORS[id], s = this.outer.get(id)!, { x, z } = d.through, n = { x: x - d.in.x, z: z - d.in.z }, l = Math.hypot(n.x, n.z), before = id === 'ramp' ? { x: x + 1.1, z } : id === 'ramp-west' ? { x: x - 1.1, z } : { x: x - n.x / l * 1.1, z: z - n.z / l * 1.1 };
    this.walk.glide([{ ...before, look: d.out, wait: () => { s.open(this.walk.at); return !s.clear; } }, { x, z, look: d.out, then: () => { this.walk.inside(null); this.view(); } }, { ...d.out }], d.outYaw);
  }

  settle(p: P): P {
    // Round an open leaf, inside the walls, and not through a shut one. In that order: a shut door always holds.
    let q = p; for (const s of this.inner) if (s.clear) { const l = s.leaf, a = l.yaw + s.a, c = Math.cos(a), n = Math.sin(a), dx = q.x - l.x, dz = q.z - l.z, t = Math.max(0, Math.min(l.w, dx * c - dz * n)), ex = dx - c * t, ez = dz + n * t, d = Math.hypot(ex, ez); if (d < 0.2 && d > 1e-4) q = { x: q.x + ex / d * (0.2 - d), z: q.z + ez / d * (0.2 - d) }; }
    q = keepIn(q.x, q.z); for (const s of this.inner) if (!s.clear && !s.leaf.locked) { const was = s.over(this.walk.at), now = s.over(q), k = was.off < 0 ? -1 : 1; if (now.along > -0.25 && now.along < s.leaf.w + 0.25 && Math.abs(was.off) < 1 && now.off * k < 0.29) { const m = (0.29 * k - now.off), n = { x: -Math.sin(s.leaf.yaw), z: -Math.cos(s.leaf.yaw) }; q = { x: q.x + n.x * m, z: q.z + n.z * m }; } }
    return q;
  }
  get watching() { return this.seated?.id === 'sill'; }
  floor() { return 0.04; }
  indoors(p: P): Floor { if (p.x < LINE.x1) return 'vinyl'; if (p.z < S1) return 'wood'; return p.x < -8.95 || p.z > N || MATS.some(([x, z, a, b]) => { const dx = p.x - x, dz = p.z - z; return Math.abs(dx * a + dz * b) < 1.6 && Math.abs(dx * b - dz * a) < 0.55; }) ? 'carpet' : 'tile'; }
  get seat() { const s = this.seated?.seat; return s ? { x: s.x + (this.seated!.id === 'rocker' ? Math.sin(this.rock) * 0.05 : 0), y: s.y + (this.seated!.id === 'rocker' ? Math.cos(this.rock * 2) * 0.006 : 0), z: s.z } : null; }
  stand() { this.seated = null; }
  /** What there is to do. */ private get spots() { return SPOTS.filter(s => s.id === 'reception' ? this.desk.there : s.id === 'training' || s.id === 'board' ? s.id === (this.mesh?.screens?.on ?? 'training') : s.id !== 'dartin' || this.front.regular?.there); }
  private named(s: Spot | null) { return s?.id === 'dartin' ? `Talk to ${this.front.regular!.name}` : s?.label ?? null; }
  /** Something small to touch: what they look at when nothing bigger is near, or what they look at squarely. */
  private touch(p: P, yaw: number): Touch | null { const a = this.hands.aimed(p.x, this.floor() + EYE, p.z, yaw, this.walk.pitch); return a && (a.off < 0.2 || !this.spot(p, yaw)) ? a.t : null; }
  /** What the button is for: near, and rather what you look at than what is a step closer. The desk comes before the chairs round it. */
  private spot(p: P, yaw: number) { let best: Spot | null = null, bd = 99; for (const s of this.spots) { const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz), aim = d < 0.6 ? 1 : (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d, k = (d * (1.25 - aim) + (1 - aim)) * (s.id === 'training' || s.id === 'board' ? 0.5 : 1); if (d < s.reach && aim > 0.3 && k < bd) { best = s; bd = k; } } return best; }
  prompt(p: P, yaw: number) { return this.list ? null : this.seated ? this.seated.id === 'radar' ? 'Step back' : 'Get up' : this.touch(p, yaw)?.label() ?? this.named(this.spot(p, yaw)); }
  act(p: P, yaw: number) { if (this.seated) { this.stand(); return; } const t = this.touch(p, yaw); if (t) { t.act(); return; } const s = this.spot(p, yaw); if (s) this.use(s); }
  /** Straight into the chair at the training computer. */ study() { const s = SPOTS.find(q => q.id === 'training')!; this.go(this.settle({ x: s.seat!.x + 0.5, z: s.seat!.z }), Math.PI); this.seated = s; this.mesh?.screens!.show('training'); this.front.train(); }
  /** Seconds until the computer comes on, once somebody has sat down at it, and the lesson it opens. */ private boot = 0; private lesson = ''; /** Brings the screens up to date. */ private read = () => {}; private stale = 0;
  private sit(lesson = '') { this.use(SPOTS.find(q => q.id === 'training')!); this.lesson = lesson; }
  /** A tap or click on the screen. Small print goes to the big list instead, where a finger can hit it. */
  private press(h: Hit, at: THREE.Vector3) {
    const s = this.mesh!.screens!, c = this.front.camera(), d = at.distanceTo(this.front.eye()), r = h.region, tall = r ? r.h / PAGE.h * BOARD.h * innerHeight / (2 * d * Math.tan(c.fov * Math.PI / 360)) : 0, id = r && tall >= (!matchMedia('(pointer: coarse)').matches ? 13 : r.look === 'go' || r.look === 'tab' ? 8 : 30) ? r.id : ''; if (id) s.press(h);
    const [what, which] = id.split(':'); if (what === 'tab') { if (which === 'training' || which === 'board') s.show(which); return; } const next = LESSONS.find(l => !done(load(), l.id)); if (h.screen === 'training') { this.sit(what === 'lesson' ? which : what === 'start' ? next?.id ?? 'all' : ''); return; }
    const job = what === 'job' ? which : what === 'next' ? this.front.jobs().find(j => !j.done)?.id : null; if (job) { if (this.going) return; this.going = true; setTimeout(() => { this.going = false; if (this.mesh?.screens === s) this.front.play(job); }, 160); } else this.jobs();
  }
  /** A job has been pressed and is about to start. */ private going = false;
  private use(s: Spot) { if (s.id === 'reception') this.desk.talk(); else if (s.id === 'dartin') this.front.regular?.talk(); else if (s.id === 'board') this.jobs(); else if (s.seat) { this.seated = s; this.rock = 0; this.walk.face(s.seat.yaw, s.id === 'radar' ? 0 : -0.03); if (s.id === 'training') { this.mesh?.screens!.show('training'); this.boot = 0.9; this.lesson = ''; } } else if (s.id === 'hangar') { this.inner.find(d => d.leaf.id === 'hangar')!.open(this.walk.at); this.locked(); } else this.leave(s.id as DoorId); }
  /** Something to do near a tapped place, and how close to walk first. */
  target(at: THREE.Vector3): { at: P; reach: number; then: () => void } | null {
    const h = this.mesh?.screens?.hit(this.walk.ground.localToWorld(at.clone())); if (h) { const s = SPOTS.find(q => q.id === h.screen)!, p = at.clone(); return { at: s, reach: s.reach - 0.35, then: () => this.press(h, p) }; } if (this.seated) return null;
    const t = this.hands.under(at); if (t) return { at: t, reach: t.reach - 0.12, then: () => t.act() }; let best: Spot | null = null, bd = 1.1; for (const s of this.spots) { const d = Math.hypot(s.x - at.x, (s.y - at.y) * 0.8, s.z - at.z); if (d < bd) { best = s; bd = d; } } return best ? { at: best, reach: best.reach - 0.35, then: () => this.use(best!) } : null; }
  frame(dt: number, eye: THREE.Vector3) { if (this.boot > 0 && (this.boot -= dt) <= 0 && this.seated?.id === 'training') this.front.train(this.lesson); if ((this.stale -= dt) <= 0) { this.stale = 1; this.read(); } this.mesh?.screens!.update(dt, eye, this.front.camera(), !this.list && !(this.boot > 0)); this.rock += dt * 2.1; this.mesh?.update(dt, eye); }
  /** The computer, read up close: pick a plane and go and tow it. */
  private jobs() {
    if (this.list) return; const all = this.front.jobs(), next = all.find(j => !j.done), e = this.list = document.createElement('div'); e.id = 'jobsheet'; e.innerHTML = '<style>#jobsheet{position:fixed;inset:0;z-index:3;display:grid;place-items:center;padding:12px;background:rgba(22,24,23,.5)}#jobsheet .card{width:min(420px,100%);max-height:100%;grid-template-rows:auto minmax(0,1fr)}#jobsheet .list{display:grid;gap:6px;overflow:auto;touch-action:pan-y}#jobsheet .list button{display:flex;justify-content:space-between;align-items:center;text-align:left}#jobsheet .list span{font-size:14px}#jobsheet .list .go span{color:inherit}</style><div class="card" role="dialog" aria-label="Jobs"><header><h1>Today\'s jobs</h1><button class="shut">Close</button></header><div class="list"></div></div>';
    this.walk.sleep(true); const shut = this.shut = () => { this.shut = null; e.remove(); removeEventListener('keydown', esc, true); this.list = null; this.walk.sleep(false); }, esc = (k: KeyboardEvent) => { k.stopPropagation(); if (k.repeat && /Enter$/.test(k.code)) k.preventDefault(); /* the press that opened the sheet, still held */ if (k.code === 'Escape') shut(); }; e.querySelector<HTMLElement>('.shut')!.onclick = shut; addEventListener('keydown', esc, true); for (const j of all) { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = j.name; s.textContent = j.done ? 'Done' : j === next ? 'Next' : 'To do'; if (j === next) b.className = 'go'; b.append(n, s); b.onclick = () => { shut(); this.front.play(j.id); }; e.querySelector('.list')!.append(b); } document.body.append(e); (e.querySelector<HTMLElement>('.go') ?? e.querySelector<HTMLElement>('.list button'))?.focus();
  }
  /** Closes the job sheet and gives the keys back. */ private shut: (() => void) | null = null;
  /** The walk is over. */
  dispose() { this.shut?.(); this.seated = null; this.desk.gone(); this.hum.stop(); this.hands.gone(); this.front.regular?.gone(); this.mesh?.dispose(); this.mesh = null; this.built = this.folded = false; this.seen = 0; this.front.rooms.real(0); for (const s of [...this.inner, ...this.outer.values()]) s.still(); this.walk.room = null; }
}
