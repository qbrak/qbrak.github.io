import * as THREE from 'three';
import { AIRCRAFT } from '../engine/index.ts';
import type { LitRooms } from '../render/rooms.ts';
import type { P } from '../walk/place.ts';
import type { Room, Walk } from '../walk/walk.ts';
import { LobbyMesh, type Job } from './mesh.ts';
import { DOORS, type DoorId } from './doors.ts';
import { INNER, OUTER, Swing } from './leaves.ts';
import { stoop } from '../render/stoop.ts';
import { LINE, N, SPOTS, W, keepIn, type Spot } from './room.ts';

/** What the lobby needs from the game round it. */
export interface Front { readonly walk: Walk; /** The shift: aircraft type, name and how far it is. */ jobs(): { id: string; type: string; name: string; done: boolean }[]; play(id: string): void; /** The training computer. */ train(): void; /** The windows of the building as seen from outside. */ readonly rooms: LitRooms; /** Where the camera is, in the airport's frame. */ eye(): THREE.Vector3 }
/** Going into the jet center on foot: adds its doors to the walk, and is the room while the walker is inside. */
export class Lobby implements Room {
  private mesh: LobbyMesh | null = null; private walk: Walk; private list: HTMLElement | null = null; private seated: Spot | null = null; private rock = 0; /** Indoors nobody runs. */ readonly pace = 0.55;
  /** Every frame, inside or out: the room draws over everything, so from outside it must be gone. */ readonly tick = (dt: number) => { if (this.mesh) this.swing(dt); };
  private inner = INNER.map(q => new Swing(q)); private outer = new Map(Object.values(OUTER).map(q => [q.id as DoorId, new Swing(q)]));
  constructor(private front: Front) { this.walk = front.walk; for (const s of [...this.inner, ...this.outer.values()]) s.heard = (look, what) => { if (this.walk.active) this.walk.door(look, what); }; }
  /** Doors open for whoever walks up to them, and shut behind them. The ones to the outside also carry you through. */
  private swing(dt: number) {
    const { walk } = this, p = walk.at, inside = walk.room === this, f = { x: Math.cos(walk.yaw), z: -Math.sin(walk.yaw) }, facing = (s: Swing) => { const m = s.mid, dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz); return { d, aim: d < 0.3 ? 1 : (dx * f.x + dz * f.z) / d }; };
    // You come into the porch right in front of its inner door. That one waits until you walk on.
    if (inside) for (const s of this.inner) { const { d, aim } = facing(s); if (!this.seated && (s.leaf.locked ? d < 0.75 && aim > 0.85 && walk.pushing && !this.tried : d < 1.5 && aim > 0.72 && (s.leaf.id !== 'porch' || walk.pushing && !walk.busy) || d < 0.75 && aim > 0.3)) { s.open(p); if (s.leaf.locked) { this.tried = true; this.locked(); } } else if (s.leaf.locked && d > 1.1) this.tried = false; }
    // The side door opens only to somebody up on its landing.
    if (!walk.busy && !this.seated) for (const [id, s] of this.outer) { const { d, aim } = facing(s); if (aim > 0.88 && walk.pushing && d < (inside ? 0.95 : 1.75) && (inside || !s.leaf.up || stoop(p.x, p.z) > s.leaf.up)) { if (inside) this.leave(id); else this.enter(id); break; } }
    for (const s of [...this.inner, ...this.outer.values()]) { s.step(dt, p); this.mesh!.turn(s.leaf, s.a); }
    this.raise(this.outer.get('locker-door')!, inside);
    // From the ramp you look in through the glass, at the rooms themselves once you are near.
    const far = Math.hypot(Math.max(-30 - p.x, 0, p.x - W), Math.max(0, p.z - N)), near = inside || far < 15 ? 1 : 0, { rooms } = this.front; this.seen = Math.max(0, Math.min(1, this.seen + (near && this.built ? dt : -dt) * 2)); rooms.real(this.seen); this.view(); if (!inside && this.seen) { const e = this.front.eye(); this.mesh!.update(dt, e); }
  }
  /** Show the rooms to somebody where the walker is now. Called at the doorstep as well, so that no frame is drawn from one side with the picture for the other. */
  private view() { this.mesh!.show(this.walk.room === this ? 'inside' : this.seen ? 'outside' : 'nowhere', [...this.outer.values()].filter(s => !s.shut).map(s => s.leaf.id)); }
  /** The shaders are there. Until then a door waits, and the windows show their pictures. */ private built = false; done(root: THREE.Object3D) { if (this.mesh?.root === root) this.built = true; }
  get mirror() { return this.mesh!.mirror; }
  private raise(s: Swing, inside: boolean) { this.lift = s.shut && !this.leaving ? 0 : s.leaf.up!; this.mesh!.raise(this.lift, s.leaf, inside); }
  /** On the way out by the side door. */ private leaving = false;
  /** How much the rooms themselves show from outside, against pictures of them. */ private seen = 0; private tried = false; private locked() { this.walk.tell('Locked. The maintenance hangar is behind it.', 3); }
  /** From outside through a door: it swings open, and you step in. */
  enter(id: DoorId) {
    if (this.walk.busy) return; this.ready(); const d = DOORS[id], s = this.outer.get(id)!; this.seated = null; this.walk.glide([{ ...d.out, look: d.through }, { ...d.out, look: d.through, wait: () => { s.open(this.walk.at); return !s.clear || !this.built; } }, { ...d.through, look: d.in, then: () => { this.walk.inside(this); this.view(); } }, { ...d.in }], d.yaw);
    this.walk.tell(id === 'locker-door' ? 'The lockers. The line room is through the door on your right.' : id === 'line-door' ? 'The line room. The computers have today\'s planes and the training.' : 'Jacob\'s Jet Center. The line room is down the corridor, past the stairs.', 4);
  }
  /** Built before anybody is at the door, so that it opens at once. */ ready() { const was = this.mesh; this.open(); if (!was) { this.walk.keep(this); this.mesh!.show('nowhere'); } return this.mesh!.root; }
  go(at: P, yaw: number, pitch = -0.08) { this.open(); this.walk.room = this; this.walk.place(at, yaw, pitch); this.seated = null; }
  private open() { if (this.mesh) return; const all = this.front.jobs(), next = all.find(j => !j.done), jobs: Job[] = all.map(j => ({ name: j.name, state: j.done ? 'done' : j === next ? 'next' : 'open' })); this.mesh = new LobbyMesh(jobs, all.filter(j => j.done).map(j => AIRCRAFT[j.type]), this.front.rooms.mesh.geometry); this.mesh.join(this.walk.ground); }
  private leave(id: DoorId) {
    if (id === 'locker-door') { this.leaving = true; this.raise(this.outer.get(id)!, true); }
    const d = DOORS[id], s = this.outer.get(id)!, { x, z } = d.through, n = { x: x - d.in.x, z: z - d.in.z }, l = Math.hypot(n.x, n.z), before = id === 'ramp' ? { x: x + 1.1, z } : id === 'ramp-west' ? { x: x - 1.1, z } : { x: x - n.x / l * 1.1, z: z - n.z / l * 1.1 };
    this.walk.glide([{ ...before, look: d.out, wait: () => { s.open(this.walk.at); return !s.clear; } }, { x, z, look: d.out, then: () => { this.walk.inside(null); this.leaving = false; this.view(); } }, { ...d.out }], d.outYaw);
  }

  settle(p: P): P {
    // Round an open leaf, inside the walls, and not through a shut one. In that order: a shut door always holds.
    let q = p; for (const s of this.inner) if (s.clear) { const l = s.leaf, a = l.yaw + s.a, c = Math.cos(a), n = Math.sin(a), dx = q.x - l.x, dz = q.z - l.z, t = Math.max(0, Math.min(l.w, dx * c - dz * n)), ex = dx - c * t, ez = dz + n * t, d = Math.hypot(ex, ez); if (d < 0.2 && d > 1e-4) q = { x: q.x + ex / d * (0.2 - d), z: q.z + ez / d * (0.2 - d) }; }
    q = keepIn(q.x, q.z); for (const s of this.inner) if (!s.clear && !s.leaf.locked) { const was = s.over(this.walk.at), now = s.over(q), k = was.off < 0 ? -1 : 1; if (now.along > -0.25 && now.along < s.leaf.w + 0.25 && Math.abs(was.off) < 1 && now.off * k < 0.29) { const m = (0.29 * k - now.off), n = { x: -Math.sin(s.leaf.yaw), z: -Math.cos(s.leaf.yaw) }; q = { x: q.x + n.x * m, z: q.z + n.z * m }; } }
    return q;
  }
  get watching() { return this.seated?.id === 'sill'; }
  floor() { return 0.04 + this.lift; }
  /** The side door is 3 ft above the pavement, and yet all floors and all ground here are level. So the inside is lifted by that much while this door is open, against the outside: nobody sees both that door and a window. */
  private lift = 0;
  indoors(p: P) { return p.x < LINE.x1 ? 'hard' : p.x < -8.95 ? 'soft' : 'hard'; }
  get seat() { const s = this.seated?.seat; return s ? { x: s.x + (this.seated!.id === 'rocker' ? Math.sin(this.rock) * 0.05 : 0), y: s.y + (this.seated!.id === 'rocker' ? Math.cos(this.rock * 2) * 0.006 : 0), z: s.z } : null; }
  stand() { this.seated = null; }
  /** What the button is for: near, and rather what you look at than what is a step closer. */
  private spot(p: P, yaw: number) { let best: Spot | null = null, bd = 99; for (const s of SPOTS) { const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz), aim = d < 0.6 ? 1 : (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d, k = d * (1.25 - aim) + (1 - aim); if (d < s.reach && aim > 0.3 && k < bd) { best = s; bd = k; } } return best; }
  prompt(p: P, yaw: number) { return this.list ? null : this.seated ? this.seated.id === 'radar' ? 'Step back' : 'Get up' : this.spot(p, yaw)?.label ?? null; }
  act(p: P, yaw: number) { if (this.seated) { this.stand(); return; } const s = this.spot(p, yaw); if (s) this.use(s); }
  /** Straight into the chair at the training computer. */ study() { const s = SPOTS.find(q => q.id === 'training')!; this.go(this.settle({ x: s.seat!.x + 0.5, z: s.seat!.z }), Math.PI); this.seated = s; this.front.train(); }
  /** Seconds until the computer comes on, once somebody has sat down at it. */ private boot = 0;
  private use(s: Spot) { if (s.id === 'board') this.jobs(); else if (s.seat) { this.seated = s; this.rock = 0; this.walk.face(s.seat.yaw, s.id === 'radar' ? 0 : -0.03); if (s.id === 'training') this.boot = 0.9; } else if (s.id === 'hangar') { this.inner.find(d => d.leaf.id === 'hangar')!.open(this.walk.at); this.locked(); } else this.leave(s.id as DoorId); }
  /** Something to do near a tapped place, and how close to walk first. */
  target(at: THREE.Vector3): { at: P; reach: number; then: () => void } | null { let best: Spot | null = null, bd = 1.1; for (const s of SPOTS) { const d = Math.hypot(s.x - at.x, (s.y - at.y) * 0.8, s.z - at.z); if (d < bd) { best = s; bd = d; } } return best ? { at: best, reach: best.reach - 0.35, then: () => this.use(best!) } : null; }
  frame(dt: number, eye: THREE.Vector3) { if (this.boot > 0 && (this.boot -= dt) <= 0 && this.seated?.id === 'training') this.front.train(); this.rock += dt * 2.1; this.mesh?.update(dt, eye); }
  /** The computer, read up close: pick a plane and go and tow it. */
  private jobs() {
    if (this.list) return; const all = this.front.jobs(), next = all.find(j => !j.done), e = this.list = document.createElement('div'); e.id = 'jobsheet'; e.innerHTML = '<style>#jobsheet{position:fixed;inset:0;z-index:3;display:grid;place-items:center;padding:12px;background:rgba(22,24,23,.5)}#jobsheet .card{width:min(420px,100%)}#jobsheet .list{display:grid;gap:6px}#jobsheet .list button{display:flex;justify-content:space-between;align-items:center;text-align:left}#jobsheet .list button:not(.go){background:#3a3e3c}#jobsheet .list span{font-size:14px;color:var(--dim)}#jobsheet .list .go span{color:inherit}</style><div class="card" role="dialog" aria-label="Jobs"><header><h1>Today\'s planes</h1><button class="shut">Close</button></header><div class="list"></div></div>';
    this.walk.sleep(true); const shut = this.shut = () => { this.shut = null; e.remove(); removeEventListener('keydown', esc, true); this.list = null; this.walk.sleep(false); }, esc = (k: KeyboardEvent) => { k.stopPropagation(); if (k.repeat && /Enter$/.test(k.code)) k.preventDefault(); /* the press that opened the sheet, still held */ if (k.code === 'Escape') shut(); }; e.querySelector<HTMLElement>('.shut')!.onclick = shut; addEventListener('keydown', esc, true); for (const j of all) { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = j.name; s.textContent = j.done ? 'Parked' : j === next ? 'Next' : 'To do'; if (j === next) b.className = 'go'; b.append(n, s); b.onclick = () => { shut(); this.front.play(j.id); }; e.querySelector('.list')!.append(b); } document.body.append(e); (e.querySelector<HTMLElement>('.go') ?? e.querySelector<HTMLElement>('.list button'))?.focus();
  }
  /** Closes the job sheet and gives the keys back. */ private shut: (() => void) | null = null;
  /** The walk is over. */
  dispose() { this.shut?.(); this.seated = null; this.leaving = false; this.lift = 0; this.mesh?.dispose(); this.mesh = null; this.built = false; this.seen = 0; this.front.rooms.real(0); for (const s of [...this.inner, ...this.outer.values()]) s.still(); this.walk.room = null; }
}
