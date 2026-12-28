import * as THREE from 'three';
import type { TowWorld, WorldEvent } from '../../engine/index.ts';
import type { TowScene } from '../../render/scene.ts';
import { chip, loadPerson, NAMES, type Name } from '../../render/people/asset.ts';
import { Person } from '../../render/people/person.ts';
import type { Feeling } from '../../render/people/poses.ts';
import { LINE, pours, Ramp } from '../../render/people/ramp.ts';
import type { Regular } from '../../lobby/lobby.ts';
import type { Level } from '../levels.ts';
import { faceWest } from '../tie-spots.ts';
import type { Sound } from '../sound.ts';
import { CAST, crowd, hands } from './cast.ts';
import { survey } from '../../walk/place.ts';
import { SITES } from '../../render/billings.ts';
import { AIR } from '../../render/air.ts';
import { Mouth, Temper, type Mood } from './dartin.ts';
import { caller } from './danger.ts';
import type { Cue, End, Line } from './lines.ts';
import { Scold } from './running.ts';
import { reading, Talk } from './talk.ts';

const $ = (id: string) => document.getElementById(id)!;
/** Row of the sheet of faces for each feeling. */ const FACE: Record<Feeling, number> = { plain: 0, calm: 0, bored: 0, smile: 1, welcome: 1, grin: 1, worry: 2, wince: 2, surprise: 2, stern: 3 };
/** Which cues the people on the ramp act out. */ const SEEN: Partial<Record<Cue, 'ouch' | 'good' | 'whoa'>> = { contact: 'ouch', ram: 'ouch', brakes: 'ouch', snatch: 'ouch', coast: 'ouch', swing: 'ouch', load: 'ouch', turnpin: 'ouch', loose: 'whoa', tip: 'whoa', limit: 'whoa' };
/** Fill in a card with somebody's face, name and words. */
function quote(e: HTMLElement, q: Line | null) {
  e.hidden = !q; if (!q) return; const [i, b, s] = [...e.children] as HTMLElement[], r = CAST[q.who], job = document.createElement('small'); i.style.backgroundPosition = `${NAMES.indexOf(q.who) * 100 / (NAMES.length - 1)}% ${FACE[q.mood ?? r.mood] * 100 / 3}%`; job.textContent = `, ${r.job.toLowerCase().replace(/^pilot, .*/, 'pilot').replace(/, .*/, '')}`; b.replaceChildren(r.name, job); s.textContent = q.text;
}

/** Everything the people do in the game: who stands on the ramp, what comes over the radio, what is said on the cards. The game only reports what happens. */
export class People {
  private mouth = new Mouth(); private temper = new Temper(); private hired = false; /** Lines still to come in one telling-off. */ private queue: Line[] = []; private after: (() => void) | null = null; private crewAt = 25; /** Until he grumbles over the radio again. */ private grumble = 70;
  readonly ramp: Ramp; readonly talk = new Talk(); private idle = 0; private chatAt = 45; private showing: Line | null = null; private meeting = 0; private guest: Name | null = null; private said = new Map<Name, number>(); private leave = () => {}; private quiet = 0;
  constructor(private scene: TowScene, private sound: Sound, private hold: (on: boolean) => void) {
    this.ramp = new Ramp(o => scene.settle(o)); chip.send = t => scene.send(t); scene.live(this.ramp.root); scene.shoes = () => this.ramp.shoes();
    const c = $('chatter') as HTMLInputElement; try { if (localStorage.getItem('tarmac-chatter') === 'off') this.talk.on = c.checked = false; } catch { /* private mode */ } c.onchange = () => { this.talk.on = c.checked; if (!c.checked) { this.talk.hush(); this.show(null); } try { localStorage.setItem('tarmac-chatter', c.checked ? 'on' : 'off'); } catch { /* private mode */ } };
    $('meetprev').onclick = () => void this.turnTo(this.meeting - 1); $('meetnext').onclick = () => void this.turnTo(this.meeting + 1); $('meettalk').onclick = () => this.greet(); $('meetback').onclick = () => this.close(); try { this.hired = localStorage.getItem('tarmac-dartin') === 'hired'; } catch { /* private mode */ } $('hire').onclick = $('meethire').onclick = () => this.employ(!this.hired); this.label(); this.ramp.scoot = () => this.swear('scoot');
  }
  /** A job has been set up. */
  job(l: Level, w: TowWorld, lesson = false) { this.lesson = lesson; if (!$('meet').hidden) this.close(false); const types = l.aircraft.map(a => a.type); this.talk.job(types); this.show(null); this.idle = 0; this.chatAt = 45; const who = crowd(l.id, types), work = lesson || l.id === 'hookup' ? [] : hands(who).filter(n => !pours() || LINE.includes(n)); this.ramp.stage(who.filter(n => !work.includes(n)), l.aircraft.map(a => a.id), w, l.zone, this.scene.front, this.ground(w), work, faceWest(l.site)); this.level = l; this.temper.calm(); this.queue = []; this.after = null; this.crewAt = 25; if (this.hired && !pours()) this.ramp.hire('dartin', l.zone); }
  /** The airport as the people see it: where things stand, and what the job needs. */
  private ground(w: TowWorld) { this.ramp.yard.clear(); const s = this.scene, at = s.airport.position, site = SITES[s.site], open = s.site !== 'east1' && s.site !== 'east2', take = site.take; return { at: { x: at.x, y: at.y, z: at.z }, standing: s.standing, busy: s.busy, blocks: survey([], null, at, s.standing, w.obstacles, open ? 0 : take), ramp: open && s.front !== null }; }
  private level!: Level; /** At the training computer nobody comments, and he stays in his chair. */ private lesson = false;
  /** Nobody about, and none of their trucks, until the next `job`: an aircraft comes in under its own power. */ clear() { this.ramp.clear(); this.queue = []; this.after = null; this.show(null); this.talk.hush(); }
  brief(e: HTMLElement) { this.opening = this.lesson ? null : this.talk.brief(this.level.id); quote(e, this.opening); }
  /** Nobody talks over the player's very first tow. */ mute = false;
  private opening: Line | null = null;
  /** The start card closes. If it had no room for the words, they come over the radio. */ begun() { const q = this.opening; this.opening = null; if (q && !this.mute && !$('jobsaid').offsetParent && this.talk.on) this.show(this.talk.say(q, 1)); }
  /** The job is over. Null when there is nothing to say about it. */
  end(kind: End | null, e: HTMLElement) { this.queue = []; this.after = null; this.ramp.dismiss(); this.show(null); const q = kind && this.talk.end(kind, this.level?.id); quote(e, q); if (!q) this.talk.hush(); if (kind === 'clean') this.ramp.react('good'); if (q) this.ramp.speak(q.who, reading(q.text), q.mood); }
  cue(c: Cue, key?: string) { if (this.lesson || this.mute) return; if (c === 'hooked' || c === 'inside') this.temper.please(); const q = this.talk.cue(c, key), k = SEEN[c]; if (q) this.show(q); if (k) this.ramp.react(k, q?.who); }
  event(e: WorldEvent, ram: number) {
    if (e.type === 'contact') this.cue('contact'); else if (e.type === 'bar-bump') { if (e.value > ram) this.cue('ram'); else if (e.value > 0.02) this.cue('bump'); }
    else if (e.type === 'pin-axial') this.cue(e.cause === 'aircraft-brakes' ? 'brakes' : e.cause === 'tug-braked' ? 'coast' : e.cause === 'swing' ? 'swing' : e.cause === 'snatch' ? 'snatch' : 'load'); else if (e.type === 'pin-turn') this.cue('turnpin'); else if (e.type === 'oversteer') this.cue('limit'); else if (e.type === 'jackknife') this.cue('fold'); else if (e.type === 'tail-tip') this.cue('tip');
  }
  private show(q: Line | null) { const e = $('radio'); if (q === this.showing) return; if (!q) { if (this.showing && !this.hush) this.sound.squelch(false); e.classList.remove('on'); } else { quote(e, q); e.classList.add('on'); if (!this.hush) this.sound.squelch(); this.ramp.speak(q.who, reading(q.text) * 0.8, q.mood, q.act); } this.showing = q; }
  /** Once a frame. `playing` is false behind a card; `turning` keeps the radio off the picture; `busy` is true while the player is at the controls. */
  update(dt: number, playing: boolean, turning: boolean, busy: boolean) {
    if (playing && !this.lesson && !this.mute) {
      const q = this.talk.update(dt), still = Math.abs(this.speed()) < 0.15; this.show(q ?? this.talk.now); /* The small sign stays small until the next words. */ if (!this.showing) this.brief_ = false; else if (!still) this.brief_ = true; $('radio').classList.toggle('brief', this.brief_); $('radio').classList.toggle('hold', this.hush = turning); this.idle = busy ? 0 : this.idle + dt; this.quiet = this.talk.silence;
      if (this.idle > 60 && !turning) { this.idle = 0; this.cue('idle'); } else if (this.quiet > this.chatAt && still && !turning) { this.chatAt = 38 + 34 * Math.random(); this.cue('chat'); }
      this.dartin(dt, Math.abs(this.speed()) > 0.15);
    }
    this.ramp.update(dt, this.scene.camera, this.scene.portrait || this.scene.visit ? this.scene.camera.position : null);
  }

  /** What is said while the tug moves is shown small, and small talk waits until it stands. */ private brief_ = false; private hush = false; private speed = () => this.ramp.pace;
  /** Say one of his. */ private swear(m: Mood) { if (!this.talk.on || (this.talk.now && this.talk.now.who !== 'dartin' && m !== 'rant')) return; this.show(this.talk.say(this.mouth.next(m), 1)); }
  /** His part of a frame on the ramp: he loses patience, comes out, says two or three things and goes back to his chair. */
  private dartin(dt: number, moving: boolean) {
    if (!this.talk.on) return; if (this.queue.length || this.after) { if (!this.talk.now) { const q = this.queue.shift(); if (q) this.show(this.talk.say(q, 1)); else { const f = this.after!; this.after = null; f(); } } return; }
    if (this.hired && this.ramp.who('dartin') && this.ramp.quiet && (this.crewAt -= dt) < 0 && !moving) { this.crewAt = 34 + 26 * Math.random(); this.swear('crew'); return; }
    if (this.level.id !== 'hookup' && !this.ramp.who('dartin') && this.ramp.quiet && !this.talk.now && this.quiet > 6 && (this.grumble -= dt) < 0 && !moving) { this.grumble = 90 + 60 * Math.random(); this.swear('window'); return; }
    if (this.level.id === 'hookup' || !this.ramp.quiet || !this.temper.step(dt, Math.abs(this.speed()) > 0.03 /* Creeping up to a bar is work too. */)) return; const f = this.scene.front, some = () => { const n = Math.random() < 0.5 ? 2 : 3; this.queue = Array.from({ length: n }, () => this.mouth.next('rant')); };
    if (f === null && !this.hired || pours()) { this.queue = [this.mouth.next('door'), this.mouth.next('rant')]; return; } // A hangar is too far to walk. That is what the radio is for.
    this.swear('door'); void loadPerson('dartin').then(() => this.ramp.send('dartin', this.ramp.yard.door, () => { some(); this.after = () => { this.show(this.talk.say(this.mouth.next('back'), 1)); this.ramp.dismiss(); }; })).catch(() => {});
  }
  /** Take him on, or let him go. It makes no difference to the work. */
  private employ(on: boolean) {
    if (!this.level) return; this.hired = on; this.label(); try { localStorage.setItem('tarmac-dartin', on ? 'hired' : 'no'); } catch { /* private mode */ } const q = this.mouth.next(on ? 'hired' : 'fired'); if (on) { /* Not out into the rain. */ if (!pours()) this.ramp.hire('dartin', this.level.zone); } else this.ramp.fire('dartin'); this.crewAt = 25; this.queue = []; this.after = null;
    if ($('meet').hidden) { $('hiresaid').textContent = `"${q.text}"`; $('hiresaid').hidden = false; } else { const s = $('meetsay'); s.textContent = `"${q.text}"`; s.classList.add('on'); const p = this.ramp.guest; if (p) p.talk = reading(q.text) * 0.75; } this.sound.squelch();
  }
  private label() { $('hire').textContent = $('meethire').textContent = `${this.hired ? 'Fire' : 'Hire'} ${CAST.dartin.name}`; }

  /** In the line room he sits in his chair, whatever happens. */
  readonly regular: Regular = ((): Regular => {
    let p: Person | null = null, home: object | null = null, sprayed = false, gap = 0, was = false, quiet = 0, fidget = 6, greeted = false, away = false, passed = 0; const say = (m: Mood) => { const q = this.mouth.next(m); this.show(this.talk.say(q, 2)); if (p) { p.talk = reading(q.text) * 0.75; p.feeling = q.mood ?? 'stern'; p.rest = CAST.dartin.rest; p.do(q.act ?? null); quiet = 0; } gap = reading(q.text) + (m === 'spray' ? 2.2 : 8 + 8 * Math.random()); };
    return {
      get there() { return !!p; }, name: CAST.dartin.name, talk: () => { if (p) say('talk'); }, gone: () => { p?.dispose(); p = home = null; was = sprayed = false; },
      sit: (put, chair, light) => { const mine = home = {}; void loadPerson('dartin').then(a => a.pictures.sharp()).then(() => { if (home !== mine) return; p = new Person('dartin', 2); p.into({ lamp: light.lamp, sky: light.sky, window: new THREE.Vector3(0.5, 0.2, 0.84).normalize() }); p.root.position.y = 0.04; p.rest = 'doze'; quiet = 99; p.feeling = 'stern'; p.seat = chair.h - 0.04; p.stand(chair.x, chair.z, chair.yaw); for (let i = 0; i < 40; i++) p.update(0.05); put(p.root); }).catch(() => { /* A day off. */ }); },
      tick: (dt, eye, near, sprayer) => {
        if (!p) return; p.root.visible = near || eye.x < -14 && !this.ramp.who('dartin'); this.ramp.away = near ? 'dartin' : null; if (!p.root.visible) { p.unseen(); return; } if (near && !was) { gap = 0.9; greeted = !!sprayer; away = false; passed = 8; this.ramp.recall('dartin'); this.queue = []; this.after = null; } was = near; (p.look ??= new THREE.Vector3()).copy(eye); const far = Math.hypot(eye.x - p.root.position.x, eye.z - p.root.position.z);
        if (p.talk <= 0 && !this.talk.now) p.feeling = 'stern'; if (!p.busy && (quiet += dt) > 9) { p.rest = 'doze'; p.look = null; } else if (!p.busy && (fidget -= dt) < 0) { fidget = 7 + 6 * Math.random(); p.do(Math.random() < 0.5 ? 'scratch' : 'stroke'); } p.update(dt, far); if (!near) { sprayed = false; return; } gap -= dt; passed -= dt; if (far > 2.6) away = true; const past = away && far < 1.7 && passed < 0 && !this.talk.now; if (past) { away = false; passed = 14; } if (sprayer && !sprayed) { sprayed = true; this.mouth.restart('spray'); say('spray'); } else if (sprayer ? gap < 0 : gap < 0 && !this.talk.now) { say(sprayer ? 'spray' : greeted ? 'mutter' : 'enter'); greeted = true; } else if (past) say('pass');
      },
    };
  })();

  private met = new Map<Name, number>(); private strolled = 0; private scold = new Scold();
  /** Who notices somebody running: within a stone's throw, in view, and either looking that way or close enough to hear the boots. */
  private watching(walk: { seen(from: { x: number; z: number }): boolean }) {
    const eye = this.scene.camera.position, o = this.scene.airport.position; return this.ramp.names.filter(n => { const p = this.ramp.who(n)!, at = p.root.position, dx = eye.x - at.x, dz = eye.z - at.z, d = Math.hypot(dx, dz), yaw = p.root.rotation.y; return p.root.visible && d < 32 && (d < 12 || (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d > -0.2) && walk.seen({ x: at.x - o.x, z: at.z - o.z }); });
  }
  /** The player is on foot: whoever they walk up to looks round and has a word with them. */
  stroll(dt: number, walk: { room: unknown; hurry: boolean; seen(from: { x: number; z: number }): boolean; /** Not there yet while they are still climbing off the tug. */ garage?: { rolling: { hull: { x: number; z: number }[]; v: { x: number; z: number } } | null } } | null) {
    const indoors = !!walk?.room; if (indoors !== this.inside) { this.inside = indoors; if (!indoors || this.talk.now?.who !== 'dartin') this.talk.hush(); }
    { /* Something is being driven past them. */ const q = walk?.garage?.rolling, o = this.scene.airport.position; this.ramp.rolling = q ? { v: q.v, hull: q.hull.map(p => ({ x: p.x + o.x, z: p.z + o.z })) } : null; } this.strolled += dt; this.talk.update(dt); const eye = this.scene.camera.position; this.ramp.update(dt, this.scene.camera, indoors ? null : eye); if (!indoors) {
      const told = walk && this.talk.on ? this.scold.update(dt, walk.hurry, !this.talk.now, AIR.ice > 0.12 || AIR.snowRamp > 0.25, () => this.watching(walk)) : null; if (told) { this.show(this.talk.say(told, 1)); this.met.set(told.who, this.strolled + 14); }
      if (!this.talk.now) for (const n of this.ramp.names) { const p = this.ramp.who(n)!, at = p.root.position; if (Math.hypot(at.x - eye.x, at.z - eye.z) > 2.8 || this.strolled < (this.met.get(n) ?? 0)) continue; const r = CAST[n], k = this.said.get(n) ?? 0; this.said.set(n, k + 1); this.met.set(n, this.strolled + 14); this.show(this.talk.say({ who: n, text: r.hello[k % r.hello.length], mood: r.mood === 'plain' ? 'smile' : r.mood, act: k ? 'shrug' : 'wave' }, 1)); break; } }
    this.show(this.talk.now);
  }
  private inside = false;
  /** Whoever is nearest shouts at a walker who comes close to a running engine. It does not wait for anybody to finish. */
  caution(by: 'propeller' | 'intake', last: boolean) { this.sound.shout(); if (!this.talk.on) return; const e = this.scene.camera.position, d = (n: Name) => { const p = this.ramp.who(n)!.root; return p.visible ? Math.hypot(p.position.x - e.x, p.position.z - e.z) : Infinity; }; this.show(this.talk.say(caller(by, last, this.ramp.names.filter(n => d(n) < 45).sort((a, b) => d(a) - d(b))), 3)); }
  /** Nobody says another word. */ silence() { this.talk.hush(); this.show(null); }
  /** Back on the tug. */ home() { this.scold.begin(); this.ramp.rolling = null; this.ramp.away = null; this.inside = false; this.talk.hush(); this.show(null); }

  /** The page where you meet everyone, one at a time. */
  meet(l: Level, back: () => void) { this.leave = back; this.talk.hush(); this.show(null); $('meet').hidden = false; this.hold(true); this.scene.orbit = { az: 0, el: 0, zoom: 1 }; const z = l.zone, f = this.scene.front; this.spot = f === null ? { x: z.x - z.w / 2 - 14, z: z.z + z.d / 2 + 10 } : { x: this.scene.airport.position.x - 17, z: this.scene.airport.position.z - 9 }; void this.turnTo(this.meeting, true); }
  private spot = { x: 0, z: 0 };
  private async turnTo(i: number, snap = false) {
    const n = NAMES.length; this.meeting = (i % n + n) % n; const who = NAMES[this.meeting], r = CAST[who]; this.guest = who; $('meetname').textContent = r.name; $('meetjob').textContent = r.job; $('meetabout').textContent = r.about; $('meetcount').textContent = `${this.meeting + 1} of ${n}`; const say = $('meetsay'); say.textContent = ''; say.classList.remove('on'); $('meethire').hidden = who !== 'dartin';
    try { await (await loadPerson(who)).pictures.sharp(); } catch { if (this.guest === who) say.textContent = 'On a break. Check your connection and try again.'; return; } if (this.guest !== who || $('meet').hidden) return;
    this.ramp.guest?.dispose(); const p = this.ramp.guest = new Person(who, 3); p.rest = r.seat ? 'mug' : r.rest; p.feeling = r.mood; p.stand(this.spot.x, this.spot.z, 1.9 - 0.32); p.root.position.y = this.ramp.yard.height(this.spot.x, this.spot.z); p.look = this.scene.camera.position; for (let k = 0; k < 30; k++) p.update(0.05); this.ramp.root.add(p.root); this.scene.renderer.compile(p.root, this.scene.camera, this.scene.scene);
    this.scene.visit = { ...this.spot, tall: p.eye.y + 0.21 }; void snap; for (const d of [1, n - 1]) void loadPerson(NAMES[(this.meeting + d) % n]).catch(() => {});
  }
  private greet() {
    const who = this.guest, p = this.ramp.guest; if (!who || !p) return; const r = CAST[who], k = this.said.get(who) ?? 0, t = r.hello[k % r.hello.length], s = $('meetsay'); this.said.set(who, k + 1); s.textContent = `"${t}"`; s.classList.add('on'); this.sound.squelch(); p.talk = reading(t) * 0.75; p.feeling = r.mood === 'plain' || r.mood === 'bored' ? 'smile' : r.mood; const act = (['shrug', 'wave', 'thumb', 'point'] as const)[(k + this.meeting) % 4]; p.do(act);
  }
  private close(menu = true) { $('meet').hidden = true; this.guest = null; this.scene.visit = null; this.ramp.guest?.dispose(); this.ramp.guest = null; this.hold(false); if (menu) this.leave(); }
}
