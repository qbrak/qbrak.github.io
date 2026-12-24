import * as THREE from 'three';
import { LATER, LESSONS, type Lesson } from './course.ts';
import { FILMS, Set as Stage, type Crew, type Film } from './films.ts';
import { picture } from './pictures.ts';
import type { School } from './school.ts';
import { CSS } from './style.ts';

const KEY = 'tarmac-training', /** Set by the first minute of the game once somebody has been through it. */ FIRST = 'tarmac-first';
type Mark = { quiz?: boolean; tried?: boolean };
const load = (): Record<string, Mark> => { try { const m = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return m && typeof m === 'object' ? m : {}; } catch { return {}; /* private mode */ } };
const store = (m: Record<string, Mark>) => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* private mode */ } };
const veteran = () => { try { return !!localStorage.getItem(FIRST); } catch { return false; } };
const STEPS = ['Read', 'Watch', 'Quiz', 'Try it', 'Certificate'] as const; type Step = 0 | 1 | 2 | 3 | 4;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
/** Seconds before a slide lets go of its button. There is always a way round it. */ const DWELL = 2;
const REMARKS = ['That is not the answer we were looking for.', 'No. Please read the question, and then the answers.', 'There are three answers and you have now ruled out two.'];

/** The software on the training computer. Every step of every lesson can be opened or skipped at any time; the waiting is only for show. */
export class Desk {
  private root = document.createElement('div'); private main: HTMLElement; private marks = load(); private lesson: Lesson | null = null; private film: Player | null = null; private timers = new Set<number>(); private off = new AbortController(); private leaving = false; /** What a practice has put over the game: its buttons and its card. */ private extras: HTMLElement[] = [];
  constructor(private school: School<any>, private done: () => Promise<void>) {
    this.root.id = 'desk'; this.root.setAttribute('role', 'dialog'); this.root.setAttribute('aria-label', 'Training computer'); this.root.innerHTML = `<style>${CSS}</style><header><b>Jacob's Jet Center<br>Learning Portal</b><button>Log off</button></header><main></main>`; this.main = this.root.querySelector('main')!; this.root.querySelector<HTMLElement>('header button')!.onclick = () => void this.leave(); document.body.append(this.root);
    // Keys belong to this screen while it is up, and to the game during a practice.
    for (const t of ['keydown', 'keyup'] as const) addEventListener(t, e => { if (this.root.hidden) return; e.stopPropagation(); if (t === 'keydown' && e.code === 'Escape') { if (this.lesson) this.home(); else void this.leave(); } }, { capture: true, signal: this.off.signal }); this.home();
  }
  private after(s: number, f: () => void) { const id = window.setTimeout(() => { this.timers.delete(id); f(); }, s * 1000); this.timers.add(id); }
  /** Empty the page for the next one. */
  private page(html: string) { for (const t of this.timers) clearTimeout(t); this.timers.clear(); this.film?.close(); this.film = null; this.root.querySelector('.save')?.remove(); this.main.innerHTML = html; this.main.scrollTop = 0; }
  private on(sel: string, f: (e: HTMLButtonElement) => void) { for (const b of this.main.querySelectorAll<HTMLButtonElement>(sel)) b.onclick = () => f(b); }
  private passed(l: Lesson) { const m = this.marks[l.id]; return !!(m?.quiz || m?.tried); }
  private mark(l: Lesson, m: Mark) { this.marks[l.id] = { ...this.marks[l.id], ...m }; store(this.marks); }

  private home() {
    this.lesson = null; const n = LESSONS.filter(l => this.passed(l)).length, all = n === LESSONS.length, state = (l: Lesson) => { const m = this.marks[l.id]; return m?.quiz && m.tried ? 'Complete, twice over' : m?.tried ? 'Complete. Practical passed' : m?.quiz ? 'Complete. Quiz passed' : l.id === 'hook' && veteran() ? 'Not started. Your first tow has been noted' : 'Not started'; };
    this.page(`<h1>${all ? 'You have no training due' : 'You have training due'}</h1><div class="bar"><i style="width:${n / LESSONS.length * 100}%"></i></div><p><small>${n} of ${LESSONS.length} lessons complete. A lesson counts once you pass its quiz or its practical.</small></p>${all ? '<button class="do all">Open your certificate</button>' : ''}<ul>${LESSONS.map((l, i) => `<li class="${this.passed(l) ? 'ok' : ''}"><div><b>${l.name}</b><small>${state(l)}</small></div><div><button data-l="${i}" data-s="0" class="${l === LESSONS.find(q => !this.passed(q)) ? 'do' : ''}" aria-label="Open ${l.name}">Open</button>${l.practice ? `<button data-l="${i}" data-s="3" aria-label="Try ${l.name}">Try it</button>` : ''}</div></li>`).join('')}${LATER.map(t => `<li class="later"><b>${t}</b><small>Not assigned to you yet</small></li>`).join('')}</ul><p><small>Training is recommended, not required. The airplanes do not check.</small></p>`);
    this.on('[data-l]', b => this.open(LESSONS[+b.dataset.l!], +b.dataset.s! as Step)); this.on('.all', () => this.certificate(null));
  }
  private open(l: Lesson, step: Step = 0) { this.lesson = l; [() => this.read(0), () => this.watch(), () => this.quiz(0), () => this.tryIt(), () => this.certificate(l)][step](); }
  /** The lesson's name and its steps, any of which can be opened. */
  private head(step: Step) { const l = this.lesson!; return `<h1>${l.name}</h1><nav aria-label="Steps">${STEPS.map((s, i) => `<button data-s="${i}" ${i === step ? 'aria-current="step"' : ''} ${i === 4 && !this.passed(l) ? 'disabled' : ''}>${s}</button>`).join('')}</nav>`; }
  private step(step: Step, html: string) { this.page(this.head(step) + html); this.on('nav button', b => this.open(this.lesson!, +b.dataset.s! as Step)); this.on('.list', () => this.home()); }

  private read(n: number) {
    const l = this.lesson!, s = l.slides[n], last = n === l.slides.length - 1, go = () => (last ? this.watch() : this.read(n + 1));
    this.step(0, `<div class="slide">${picture(s.picture, s.alt)}<div><h2>${s.title}</h2><p>${s.text}</p></div></div><div class="foot"><small>Slide ${n + 1} of ${l.slides.length}</small>${n ? '<button class="prev">Back</button>' : ''}<button class="text skip">Skip slides</button><button class="do next" disabled></button></div>`);
    const b = this.main.querySelector<HTMLButtonElement>('.next')!; for (let i = 0; i <= DWELL; i++) this.after(i, () => { b.disabled = i < DWELL; b.textContent = i < DWELL ? `Next in ${DWELL - i}` : last ? 'To the video' : 'Next'; }); this.on('.next', go); this.on('.skip', () => this.watch()); this.on('.prev', () => this.read(n - 1));
  }
  private watch() {
    const f: Film = FILMS[this.lesson!.film]; this.step(1, `<h2>${f.title}</h2><div class="film"><div class="pic"><div class="wait">Buffering</div></div><p class="say" aria-live="polite"></p><div class="run"><i></i></div><div class="keys"><button class="hold">Pause</button><button class="again">Start over</button><span></span></div></div><div class="foot"><small>Produced on location by the training department</small><button class="do next">Skip to the quiz</button></div>`);
    this.on('.next', () => this.quiz(0)); const p = this.film = new Player(this.school, f, this.main.querySelector('.film')!, () => { const b = this.main.querySelector('.next'); if (b) b.textContent = 'To the quiz'; }); this.on('.hold', b => { b.textContent = p.toggle() ? 'Play' : 'Pause'; }); this.on('.again', () => { this.watch(); }); this.after(0.7, () => void p.open());
  }
  private quiz(n: number) {
    const l = this.lesson!, q = l.quiz[n], k = (l.name.length + n * 2) % 3, order = q.answers.map((_, i) => (i + k) % 3); let misses = 0;
    this.step(2, `<small>Question ${n + 1} of ${l.quiz.length}</small><h2>${q.ask}</h2><div class="answers">${order.map(i => `<button data-a="${i}">${q.answers[i]}</button>`).join('')}</div><p class="note" role="status"></p><div class="foot"><button class="text list">All lessons</button><button class="do next" hidden>${n < l.quiz.length - 1 ? 'Next question' : 'Submit'}</button></div>`);
    const note = this.main.querySelector('.note')!, next = this.main.querySelector<HTMLButtonElement>('.next')!; this.on('[data-a]', b => { if (+b.dataset.a!) { b.className = 'wrong'; b.disabled = true; note.textContent = REMARKS[misses ? 2 : (l.name.length + n) % 2]; misses++; return; } b.className = 'right'; for (const o of this.main.querySelectorAll<HTMLButtonElement>('[data-a]')) o.disabled = o !== b; note.textContent = q.why; next.hidden = false; next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest' }); });
    this.on('.next', () => { if (n < l.quiz.length - 1) this.quiz(n + 1); else { this.mark(l, { quiz: true }); this.saving(() => this.certificate(l)); } });
  }
  /** The bar that stops at 99%. A tap ends it. */
  private saving(then: () => void) {
    const e = document.createElement('div'); e.className = 'save'; e.innerHTML = '<div><p>Saving your progress</p><div class="bar"><i></i></div><small>99%</small></div>'; const i = e.querySelector('i')!, s = e.querySelector('small')!, to = (p: number) => { i.style.width = `${p}%`; s.textContent = `${p}%`; }; let over = false; const end = () => { if (over || !e.isConnected) return; over = true; e.remove(); then(); };
    this.root.append(e); e.onclick = end; [[0, 8], [0.15, 41], [0.3, 87], [0.45, 99]].forEach(([t, p]) => this.after(t, () => to(p))); this.after(1.7, () => { to(99); s.textContent = '99%. Almost there'; }); this.after(2.6, end);
  }
  private tryIt() {
    const l = this.lesson!, p = l.practice; if (!p) { this.step(3, `<div class="slide"><div><h2>Nothing to try yet</h2><p>${l.none}</p></div></div><div class="foot"><button class="text list">All lessons</button><button class="do next">To the quiz</button></div>`); this.on('.next', () => this.quiz(0)); return; }
    this.step(3, `<div class="slide"><div><h2>${p.level.name.replace('Practice: ', 'On the ramp: ')}</h2><p>${p.level.how}</p><p>${l.id === 'hook' && veteran() ? 'You did a straight one on your first tow. This one is a little to one side.' : 'This is the real game. Nothing you break here is billed.'}</p></div></div><div class="foot"><button class="text list">All lessons</button><button class="do next">Go to the ramp</button></div>`); this.on('.next', b => { b.disabled = true; b.textContent = 'Walking there'; this.after(0.06, () => void this.practise(l)); });
  }
  private async practise(l: Lesson) {
    const p = l.practice!, tools = document.getElementById('tools')!, bs = ['Back to desk', 'Start again'].map(t => { const b = document.createElement('button'); b.textContent = t; b.hidden = true; tools.append(b); return b; }); this.extras = bs; let card: HTMLElement | null = null;
    const back = () => { card?.remove(); for (const b of bs) b.remove(); this.extras = []; this.school.stop(); this.root.hidden = false; if (this.passed(l)) this.certificate(l); else this.tryIt(); }, run = async () => { card?.remove(); card = null; /* No way out while the ramp is being set up, because the game can only set up one job at a time. */ for (const b of bs) b.hidden = true; try { await this.school.practise(p, over); for (const b of bs) b.hidden = false; } catch (e) { console.warn(e); back(); } };
    const over = (fault: string | null) => {
      if (card) return; for (const b of bs) b.hidden = true; if (!fault) this.mark(l, { tried: true }); const t = Math.round(this.school.game.stats.time); card = document.createElement('div'); card.id = 'passed'; card.innerHTML = `<div class="card" role="dialog" aria-label="Practical"><h1>${fault ? 'Not quite' : 'Practical passed'}</h1><p>${fault ? `${fault} Nobody was billed. You can do it again, or call it a day.` : `Done in ${clock(t)}. A certificate is waiting at the desk.`}</p><div class="row"><button class="${fault ? 'go' : ''} once">Do it again</button><button class="${fault ? '' : 'go'} desk">Back to the desk</button></div></div>`;
      // As on the result card, the tap that dropped the bar cannot also press a button here.
      card.style.pointerEvents = 'none'; const c = card; setTimeout(() => { c.style.pointerEvents = ''; }, 450); card.querySelector<HTMLElement>('.once')!.onclick = () => void run(); card.querySelector<HTMLElement>('.desk')!.onclick = back; document.body.append(card); this.extras = [...bs, card]; card.querySelector<HTMLElement>('.go')!.focus();
    };
    bs[0].onclick = back; bs[1].onclick = () => void run(); this.film?.close(); this.film = null; this.root.hidden = true; await run();
  }
  /** For one lesson, or for all of them. */
  private certificate(l: Lesson | null) {
    const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }), html = `<div class="cert"><h1>Certificate of Completion</h1><p>This certifies that</p><span class="who">the person in this chair</span><p>has completed ${l ? `<b>${l.name}</b> and has shown some skill in ${l.skill}.` : `all ${LESSONS.length} lessons, and may now be trusted near an airplane while somebody is watching.`}</p><div><span>${date}<br>Good until the first scratch</span><span>Training department<br>Jacob's Jet Center</span></div></div>`;
    const next = LESSONS.find(q => !this.passed(q)), foot = `<div class="foot"><button class="text list">All lessons</button>${l?.practice && !this.marks[l.id]?.tried ? '<button class="try">Try it for real</button>' : ''}${l && next ? `<button class="do next">Next: ${next.name}</button>` : ''}</div>`;
    if (l) this.step(4, html + foot); else { this.page(html + foot); this.on('.list', () => this.home()); } this.on('.try', () => this.tryIt()); this.on('.next', () => this.open(next!));
  }
  private async leave() {
    if (this.leaving) return; this.leaving = true; this.page('<p>Logging off. Please do not turn off the computer.</p>'); this.school.frame(null); await new Promise(r => setTimeout(r, 60)); try { await this.done(); } finally { this.close(); }
  }
  /** Gone at once, with everything it put up. */ close() { this.page(''); this.off.abort(); for (const e of this.extras) e.remove(); this.extras = []; this.root.remove(); }
}

/** Shows one film in a box on the page, with the game's own renderer. */
class Player {
  private set: Stage | null = null; private dead = false; private held = false; private snap = true; private eye: { at: THREE.Vector3; yaw: number; pitch: number; fov: number } | null = null; private gap = false; private helm: HTMLElement | null = null; private slow = 0; private fall = 1; private ended = false;
  constructor(private school: School<any>, private film: Film, private box: HTMLElement, private over: () => void) {}
  private q<T extends HTMLElement = HTMLElement>(s: string) { return this.box.querySelector(s) as T; }
  toggle() { return (this.held = !this.held); }
  async open() {
    const { school: S, film: f } = this, sc = S.game.scene; try {
      const set = await Stage.open(f, this.crew()); if (this.dead) { set.dispose(); return; } this.set = set; S.dirty = true; S.frame(this.q('.pic'));
      const L = f.level; sc.close = null; sc.portrait = false; sc.admire = null; sc.free = null; sc.act = null; sc.spot = L.parked || L.stack ? L.zone : null; sc.glance = 0; sc.shake = 0; sc.showPlan = false; sc.setPath(null, [], 0); sc.setGap(null); sc.load(set.w, L.zone, [], L.stack ? L.name : 'Workshop', L.site ?? 'ramp'); sc.clearMarks(false); sc.view = 'chase'; this.q('.wait').hidden = true; S.show = (dt, ms) => this.frame(dt, ms);
    } catch (e) { this.fail(e); }
  }
  private fail(e: unknown) { console.warn(e); this.school.show = () => {}; this.school.frame(null); const w = this.q('.wait'); w.hidden = false; w.textContent = 'This video is not available. Please continue as if you had seen it.'; this.over(); }
  private crew(): Crew {
    const S = this.school, sc = S.game.scene, V = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2]);
    return {
      say: t => { const e = this.q('.say'); if (e.textContent !== t) e.textContent = t; }, gap: on => { this.gap = on; }, wheel: on => { this.helm?.remove(); this.helm = null; if (on) { const e = this.helm = document.createElement('div'); e.className = 'helm'; e.innerHTML = '<svg viewBox="-20 -20 40 40" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="4"><circle r="16"/><path d="M0 0V16M0 0L-14 -7M0 0L14 -7"/></g></svg><span></span>'; this.q('.pic').append(e); } }, slow: k => { this.fall = k; },
      look: (view, az = 0, el = 0, zoom = 1) => { this.eye = null; sc.view = view; sc.orbit = { az, el, zoom }; this.snap = true; },
      eye: (at, to, fov = 46, airport = false) => { const a = V(at), d = V(to).sub(a); if (airport) a.add(sc.airport.position); this.eye = { at: a, yaw: Math.atan2(-d.z, d.x), pitch: Math.atan2(d.y, Math.hypot(d.x, d.z)), fov }; sc.view = 'top'; this.snap = true; },
      noise: n => { const s = S.game.sound; if (n === 'pin') s.clunk(0.3); else if (n === 'snap') s.snap(); else s.thud(0.7); },
    };
  }
  private frame(dt: number, ms: number) {
    const s = this.set!, sc = this.school.game.scene; try {
      if (!this.held && !this.ended) s.advance(dt); const a = s.w.hooked ?? s.w.bars.get(s.plane.id)!, focus = a.stowed ? null : a;
      if (this.gap && ms - this.slow > 100) { this.slow = ms; sc.setGap(s.w.clearance(s.plane, 6)); } const cut = this.snap; if (cut) sc.endWalk(); sc.update(cut ? 0 : dt * this.fall, ms / 1000, focus, cut); this.snap = false;
      if (this.eye) { const e = this.eye; sc.walkView(e.at, e.yaw, e.pitch, 0, e.fov, ms / 1000); } sc.render();
      if (this.helm) { const v = s.w.tug.steer, word = `Steering ${Math.abs(v) < 0.035 ? 'straight' : `${Math.abs(v) < 0.2 ? 'a little ' : ''}${v > 0 ? 'left' : 'right'}`}`, l = this.helm.lastElementChild!; this.helm.querySelector('g')!.style.transform = `rotate(${-v * 200}deg)`; if (l.textContent !== word) l.textContent = word; }
      const L = this.film.length; this.q('.run i').style.width = `${Math.min(100, (this.ended ? 1 : s.t / L) * 100)}%`; this.q('.keys span').textContent = `${clock(Math.min(s.t, L))} / ${clock(L)}`; if (s.done && !this.ended) { this.ended = true; this.over(); }
    } catch (e) { this.fail(e); }
  }
  close() { if (this.dead) return; this.dead = true; this.school.show = () => {}; const sc = this.school.game.scene; sc.setGap(null); this.school.frame(null); /* The scene still points at this world until the next one is loaded, but nothing draws it. */ this.set?.dispose(); this.set = null; }
}
