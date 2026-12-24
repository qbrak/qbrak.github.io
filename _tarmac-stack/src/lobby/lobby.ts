import * as THREE from 'three';
import { AIRCRAFT } from '../engine/index.ts';
import type { P } from '../walk/place.ts';
import type { Room, Walk } from '../walk/walk.ts';
import { LobbyMesh, type Job } from './mesh.ts';
import { DOORS, type DoorId } from './doors.ts';
import { LINE, SPOTS, keepIn, type Spot } from './room.ts';

/** What the lobby needs from the game round it. */
export interface Front { readonly walk: Walk; /** The shift: aircraft type, name and how far it is. */ jobs(): { id: string; type: string; name: string; done: boolean }[]; play(id: string): void }
/** Going into the jet center on foot: adds its doors to the walk, and is the room while the walker is inside. */
export class Lobby implements Room {
  private mesh: LobbyMesh | null = null; private walk: Walk; private list: HTMLElement | null = null; private seated: Spot | null = null; private rock = 0; /** Indoors nobody runs. */ readonly pace = 0.55;
  /** Every frame, inside or out: the room draws over everything, so from outside it must be gone. */ readonly tick = () => { if (this.mesh) this.mesh.root.visible = this.walk.room === this; };
  constructor(private front: Front) { this.walk = front.walk; }
  /** Stand just inside a door. The room is built the first time in a walk. */
  enter(id: DoorId) { const d = DOORS[id]; this.go({ ...d.in }, d.yaw); this.walk.tell(id === 'line-door' ? 'The line room. The training computer has today\'s planes on it.' : 'Jacob\'s Jet Center. The line room is down the corridor, past the stairs.', 4); }
  go(at: P, yaw: number, pitch = -0.08) { this.open(); this.walk.room = this; this.walk.place(at, yaw, pitch); this.seated = null; }
  private open() { if (this.mesh) return; const all = this.front.jobs(), next = all.find(j => !j.done), jobs: Job[] = all.map(j => ({ name: j.name, state: j.done ? 'done' : j === next ? 'next' : 'open' })); this.mesh = new LobbyMesh(jobs, all.filter(j => j.done).map(j => AIRCRAFT[j.type])); this.walk.ground.add(this.mesh.root); }
  private leave(id: DoorId) { this.walk.cut(() => { this.walk.room = null; this.walk.place({ ...DOORS[id].out }, DOORS[id].outYaw, -0.1); }); }

  settle(p: P): P { return keepIn(p.x, p.z); }
  floor() { return 0.04; }
  indoors(p: P) { return p.x < LINE.x1 ? 'hard' : p.x < -8.95 ? 'soft' : 'hard'; }
  get seat() { const s = this.seated?.seat; return s ? { x: s.x + (this.seated!.id === 'rocker' ? Math.sin(this.rock) * 0.05 : 0), y: s.y + (this.seated!.id === 'rocker' ? Math.cos(this.rock * 2) * 0.006 : 0), z: s.z } : null; }
  stand() { this.seated = null; }
  /** What the button is for: near, and rather what you look at than what is a step closer. */
  private spot(p: P, yaw: number) { let best: Spot | null = null, bd = 99; for (const s of SPOTS) { const dx = s.x - p.x, dz = s.z - p.z, d = Math.hypot(dx, dz), aim = d < 0.6 ? 1 : (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d, k = d * (1.25 - aim) + (1 - aim); if (d < s.reach && aim > 0.3 && k < bd) { best = s; bd = k; } } return best; }
  prompt(p: P, yaw: number) { return this.list ? null : this.seated ? 'Get up' : this.spot(p, yaw)?.label ?? null; }
  act(p: P, yaw: number) { if (this.seated) { this.stand(); return; } const s = this.spot(p, yaw); if (s) this.use(s); }
  private use(s: Spot) { if (s.id === 'board') this.jobs(); else if (s.seat) { this.seated = s; this.rock = 0; this.walk.face(s.seat.yaw, -0.03); } else this.leave(s.id as DoorId); }
  /** Something to do near a tapped place, and how close to walk first. */
  target(at: THREE.Vector3): { at: P; reach: number; then: () => void } | null { let best: Spot | null = null, bd = 1.1; for (const s of SPOTS) { const d = Math.hypot(s.x - at.x, (s.y - at.y) * 0.8, s.z - at.z); if (d < bd) { best = s; bd = d; } } return best ? { at: best, reach: best.reach - 0.35, then: () => this.use(best!) } : null; }
  frame(dt: number, eye: THREE.Vector3) { this.rock += dt * 2.1; this.mesh?.update(dt, eye); }
  /** The computer, read up close: pick a plane and go and tow it. */
  private jobs() {
    if (this.list) return; const all = this.front.jobs(), next = all.find(j => !j.done), e = this.list = document.createElement('div'); e.id = 'jobsheet'; e.innerHTML = '<style>#jobsheet{position:fixed;inset:0;z-index:3;display:grid;place-items:center;padding:12px;background:rgba(22,24,23,.5)}#jobsheet .card{width:min(420px,100%)}#jobsheet .list{display:grid;gap:6px}#jobsheet .list button{display:flex;justify-content:space-between;align-items:center;text-align:left}#jobsheet .list button:not(.go){background:#3a3e3c}#jobsheet .list span{font-size:14px;color:var(--dim)}#jobsheet .list .go span{color:inherit}</style><div class="card" role="dialog" aria-label="Jobs"><header><h1>Today\'s planes</h1><button class="shut">Close</button></header><div class="list"></div></div>';
    this.walk.sleep(true); const shut = () => { e.remove(); removeEventListener('keydown', esc, true); this.list = null; this.walk.sleep(false); }, esc = (k: KeyboardEvent) => { k.stopPropagation(); if (k.code === 'Escape') shut(); }; e.querySelector<HTMLElement>('.shut')!.onclick = shut; addEventListener('keydown', esc, true); for (const j of all) { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = j.name; s.textContent = j.done ? 'Parked' : j === next ? 'Next' : 'To do'; if (j === next) b.className = 'go'; b.append(n, s); b.onclick = () => { shut(); this.front.play(j.id); }; e.querySelector('.list')!.append(b); } document.body.append(e); (e.querySelector<HTMLElement>('.go') ?? e.querySelector<HTMLElement>('.list button'))?.focus();
  }
  /** The walk is over. */
  dispose() { this.list?.remove(); this.list = null; this.seated = null; this.mesh?.dispose(); this.mesh = null; this.walk.room = null; }
}
