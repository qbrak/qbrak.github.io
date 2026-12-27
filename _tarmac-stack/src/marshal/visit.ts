import type { Site } from '../render/billings.ts';
import { SITES } from '../render/billings.ts';
import { loadDriver } from '../render/driver.ts';
import type { TowScene } from '../render/scene.ts';
import { pullOf, SLOPED } from '../engine/apron.ts';
import { AIRCRAFT, TowWorld, type Surface } from '../engine/index.ts';
import { outlines, WalkIn, walksIn } from '../game/walk-in.ts';
import { Anchors } from './anchors.ts';
import { Arrival } from './arrival.ts';
import { JOBS, MARKS, siteOf, THINGS, type Job } from './levels.ts';
import { ArrivalLook, MarshalPart } from './part.ts';
import { PILOTS } from './pilot.ts';
import { ropes, type Spot } from '../tiedown/rules.ts';
import { reaches, type Secure } from './secure.ts';

/**
 * One arrival as a short job inside the towing game: the aircraft taxies in, the player waves it onto its spot, chocks it and ties it down,
 * about a minute in all. It brings its own world, screen and card, and gives the scene back when it is over, so it can come up between any two towing jobs.
 */
const CSS = `.visiting :is(#hud,#job,#result,#board,#meet){display:none!important}
#arrival{position:fixed;inset:0;z-index:1;touch-action:none}#arrival>button{position:absolute;right:calc(var(--sr) + var(--edge));top:calc(var(--st) + 8px)}
#arrival .card{position:absolute;left:50%;bottom:max(14px,var(--sb));transform:translateX(-50%);width:min(400px,calc(100% - 24px))}#arrival .card h1{font-size:30px;padding:0}@media(orientation:landscape){#arrival .card{left:auto;right:calc(var(--sr) + 14px);transform:none}}`;

export class Visit {
  private root = document.createElement('div'); private time = 0; private shown = false; private neighbours: Anchors[] = []; crew: WalkIn | null = null; /** 0 to 3, once it is over. */ wands = 0;
  private constructor(readonly job: Job, private scene: TowScene, readonly world: TowWorld, readonly arrival: Arrival, readonly part: MarshalPart, private look: ArrivalLook, private leave: (wands: number | null, again?: boolean) => void) {}
  /** Builds the job on the scene of the game. `leave` is called once, with the wands earned, or null when the player goes early, and whether they want another try. */
  static async open(id: string, scene: TowScene, surface: Surface, leave: (wands: number | null, again?: boolean) => void) {
    const job = JOBS.find(j => j.id === id)!; await loadDriver(); const s = AIRCRAFT[job.type], site = siteOf(job), o = SITES[site], mark = job.at ?? MARKS[site === 'stand' ? site : 'king'];
    // Jobs count from the nose wheel mark, the game from the middle of the painted spot. All spots of a row look the same, so the job goes to the one the game uses.
    const dx = mark.x - o.x, dz = job.spot ? 0 : mark.z - o.z, world = await TowWorld.create(), y = job.start.yaw, back = (x: number, z: number) => ({ x: x + dx - Math.cos(y) * s.wheelbase, z: z + dz + Math.sin(y) * s.wheelbase });
    world.surface = surface; world.slope = SLOPED ? pullOf(site) : null; const start = { ...back(job.start.x, job.start.z), yaw: y }, a = world.addAircraft('arrival', job.type, start); world.setTug('open5', { x: dx + 21, z: dz - 13, yaw: Math.PI / 2 }); const parked = job.parked.map((p, i) => world.addAircraft(`${AIRCRAFT[p.type].name}#${i}`, p.type, { x: p.pose.x + dx, z: p.pose.z + dz, yaw: p.pose.yaw })); for (const p of parked) { p.parkingBrake = true; world.bars.get(p.id)!.stowed = true; }
    const things = job.things.map((t, i) => ({ name: `${t.kind}#${i}`, x: t.x + dx, z: t.z + dz, yaw: (t.yaw ?? 0) * Math.PI / 180, w: THINGS[t.kind][0], d: THINGS[t.kind][2], h: THINGS[t.kind][1] }));
    const arrival = new Arrival(world, a, { start, stand: { x: dx - s.wheelbase, z: dz, yaw: 0 }, pilot: PILOTS[job.pilot], seed: 1 + Math.floor(Math.random() * 999) }), spot: Spot | null = job.spot ? { ...job.spot, x: job.spot.x + dx, z: job.spot.z + dz } : null, part = new MarshalPart(arrival, spot);
    scene.endWalk(); scene.setCrew(null); scene.setSnow(null); scene.load(world, null, [], site); const v = new Visit(job, scene, world, arrival, part, new ArrivalLook({ scene }, arrival, !spot), leave);
    if (spot) for (const p of parked) { const q = new Anchors(p), at = { ...spot, z: p.body.pos.z }; q.update(ropes(p.spec, p.pose, at), false, 0, TIED); scene.meshOf(p.id)!.showChocks = false; v.neighbours.push(q); scene.scene.add(q.root); }
    if (walksIn(s)) { v.crew = new WalkIn(s, { stand: { x: dx, z: dz, yaw: 0 } }, outlines(parked, things)); scene.setCrew(v.crew.walkers); }
    if (!document.getElementById('visit-css')) { const c = document.createElement('style'); c.id = 'visit-css'; c.textContent = CSS; document.head.append(c); } const b = document.createElement('button'); b.className = 'leave'; b.textContent = 'Skip'; b.onclick = () => v.go(null); v.root.id = 'arrival'; v.root.append(b); document.body.append(v.root); document.body.classList.add('visiting');
    await part.begin({ world, scene, ui: v.root, toast: () => {} }); await scene.warm(); return v;
  }
  /** Everybody on foot. */ get feet() { return [...this.part.feet, ...(this.crew?.walkers ?? []).map((w, i) => ({ key: `wing${i}`, x: w.x, z: w.z }))]; }
  private gone = false; private go(w: number | null, again = false) { if (this.gone) return; this.gone = true; this.leave(w, again); }
  /** Seconds since it touched something, or since it was parked. */ private over = 0;
  /** One frame, picture included except `scene.render()`. The game moves the weather. */
  frame(dt: number, ms: number) {
    this.time += dt; const v = this.arrival, p = this.part, m = v.spot, c = this.crew, b = v.a.body; p.step(dt); v.step(dt); this.world.advance(dt); for (const e of this.world.drainEvents()) v.event(e); if (v.touched || v.jumped && Math.abs(v.speed) < 0.05) v.shutdown();
    if (c) { c.update({ spec: v.a.spec, pose: { x: b.pos.x, z: b.pos.z, yaw: b.yaw }, speed: v.speed, steer: v.a.steer, slowing: v.pilot.p.brake }, m, dt); if (c.whistle) p.sound.whistle(); const w = c.walkers.find(q => q.signal === 'stop'); p.alert = w ? `The wing walker on your ${w.side < 0 ? 'right' : 'left'} shows stop. Stop it now` : null; }
    this.look.update(dt, ms / 1000); if (this.part.work) this.look.live.mesh.showChocks = false; else if (this.job.spot && v.parked) this.look.live.mesh.showChocks = false; p.view(dt, ms / 1000); p.hear(dt); this.over = v.touched || v.jumped || v.parked ? this.over + dt : 0;
    // A touch ends it. A jet's engines run down for longer than anybody wants to wait.
    if (!this.shown && (v.touched ? this.over > 1.4 : v.jumped ? this.over > 2.6 : p.done && (v.turning < 0.05 || !this.job.spot && this.over > 3.5))) this.card();
  }
  /** What the aircraft did that made the marshaller jump. */
  private get came() { const v = this.arrival, on = v.wheel.x, name = v.a.spec.name.split(' ').slice(1).join(' ') || v.a.spec.name; return on > 1 && Math.abs(v.skew) < 0.6 ? `The ${name} rolled ${Math.round(on * 3.28)} ft past its spot, right at you. Cross the wands sooner.` : `The ${name} came right at you. Turn it onto the line sooner, or cross the wands.`; }
  private card() {
    this.shown = true; const g = this.arrival.grade, hit = this.arrival.touched ?? (this.arrival.jumped ? this.came : null), short = this.part.ropes.filter(r => !reaches(r)).length, n = this.wands = hit ? 0 : Math.min(g?.wands ?? 0, short ? 1 : 3), s = this.arrival.pilot.p.says, d = document.createElement('div'), h = document.createElement('h1'), t = document.createElement('p'), b = document.createElement('button'), r = document.createElement('button'), row = document.createElement('div'); d.className = 'card'; row.className = 'row'; r.textContent = hit ? 'Try again' : 'Again'; r.onclick = () => this.go(hit ? null : n, true); this.part.sound.done(n);
    h.textContent = hit ? (this.arrival.touched ? 'That was a touch' : 'You had to jump clear') : short ? 'One for the tug' : this.job.spot ? 'Tied down for the night' : n > 1 ? 'On the mark' : 'Parked, sort of'; t.textContent = hit ?? (short ? `${short} of 3 ropes won’t reach the anchors.` : `${this.arrival.pilot.p.name}: “${(n === 3 ? s.good : n === 2 ? 'That’ll do.' : s.bad) ?? ''}” ${n} of 3 wands.`); b.className = 'go'; b.textContent = 'Back to the tug'; b.onclick = () => this.go(hit ? null : n); if (hit) { r.className = 'go'; b.className = ''; row.append(r, b); } else row.append(b, r); d.append(h, t, row); this.root.querySelector('.leave')?.remove(); this.root.append(d); /* The card comes up where "Let the crew finish" was: a second tap on that must not start the wave-in again. */ d.style.pointerEvents = 'none'; setTimeout(() => { d.style.pointerEvents = ''; }, 800);
  }
  dispose() { this.part.dispose(); this.look.dispose(); this.arrival.dispose(); for (const q of this.neighbours) q.dispose(); this.scene.setCrew(null); this.scene.endWalk(); this.root.remove(); document.body.classList.remove('visiting'); this.world.dispose(); }
}
const TIED = { steps: [{ done: 1 }, ...(['left', 'tail', 'right'] as const).map(rope => ({ done: 1, rope, short: false })), { done: 1 }] } as unknown as Secure;
