import * as THREE from 'three';
import { clamp, heading, wrap, type TowWorld } from '../engine/index.ts';
import { AIR } from '../render/air.ts';
import { loadDriver } from '../render/driver.ts';
import { lean } from '../render/lean.ts';
import type { TowScene } from '../render/scene.ts';
import type { Arrival } from './arrival.ts';
import { ropes as hang, type Rope, type Spot } from '../tiedown/rules.ts';
import { Anchors } from './anchors.ts';
import { Bot } from './bot.ts';
import { Figure } from './figure.ts';
import { Live } from './live.ts';
import { Marks } from './marks.ts';
import { Pads } from './pads.ts';
import { Secure, type Step } from './secure.ts';
import { NAMES, perform, Reader, type Hand, type Kind } from './signals.ts';
import { RampSound } from './sound.ts';
import { Trail } from './trail.ts';

/** From winter-shift/PLAN.md. */
export interface Host { world: TowWorld; scene: TowScene; ui: HTMLElement; toast(text: string, seconds?: number, bad?: boolean): void }
const KEYS: Record<string, Kind> = { KeyW: 'ahead', ArrowUp: 'ahead', KeyD: 'left', ArrowRight: 'left', KeyA: 'right', ArrowLeft: 'right', KeyS: 'slow', ArrowDown: 'slow', Space: 'stop', KeyX: 'estop', KeyG: 'gate', KeyB: 'brakes', KeyE: 'cut' };
const CSS = `.msh{position:absolute;inset:0;pointer-events:none;-webkit-touch-callout:none}.msh canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:auto;touch-action:none}
.msh>div{--face:var(--green);--line:var(--cream);position:absolute;border-radius:6px;padding:9px 14px 7px;background:var(--face);color:var(--line);font-weight:600;line-height:1.2;box-shadow:0 0 0 1.5px var(--ink),inset 0 0 0 2px var(--face),inset 0 0 0 3.5px var(--line)}
.msh .who{top:calc(var(--st) + 8px);left:calc(var(--sl) + var(--edge));width:min(270px,calc(100% - 120px))}.msh .who b{display:block}.msh .who span{display:block;font-size:15px;color:#ffd27a}.msh .who span[data-same=true]{color:var(--cream)}.msh .who i{display:block;font-style:normal;font-weight:400;font-size:15px}
.msh .tell{--face:var(--cream);--line:var(--green);color:var(--ink);left:50%;top:calc(var(--st) + 100px);transform:translateX(-50%);width:max-content;max-width:min(420px,calc(100% - 24px));text-align:center;text-wrap:balance}.msh .show{left:50%;bottom:max(12px,var(--sb));transform:translateX(-50%);white-space:nowrap}.msh .show[data-k=none]{opacity:.75}.msh .show[data-k=stop],.msh .show[data-k=estop]{--face:var(--red);--line:#fff}
.msh .dot{--face:var(--cream);--line:var(--green);color:var(--ink);position:absolute;transform:translate(-50%,-50%);pointer-events:auto;font-size:16px;white-space:nowrap}.msh .dot[data-wait=true]{--face:var(--green);--line:var(--cream);color:var(--cream)}.msh .dot.crew{--face:var(--green);--line:var(--cream);color:var(--cream);left:50%;bottom:max(14px,var(--sb));top:auto;transform:translateX(-50%)}
@media(max-height:480px){.msh .tell{top:calc(var(--st) + 8px);left:calc(var(--sl) + var(--edge) + 282px);right:calc(var(--sr) + var(--edge) + 84px);transform:none;width:fit-content;max-width:none;margin-inline:auto}}`;

let soft: THREE.Mesh | null = null;
/** Under a grey sky there is no sun to throw a shadow, so a little shade keeps the feet on the ground. */
function shade() { if (!soft) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, k = g.createRadialGradient(32, 32, 4, 32, 32, 32); k.addColorStop(0, 'rgba(20,23,28,.55)'); k.addColorStop(1, 'rgba(20,23,28,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); soft = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); soft.position.y = 0.03; } return soft; }
/** The aircraft's own lights, propeller and paint on the ground, there from the start whether or not anybody marshals. Make it right after `scene.load`. */
export class ArrivalLook {
  readonly live: Live; private marks: Marks | null = null; private after = 0;
  constructor(private host: Pick<Host, 'scene'>, readonly arrival: Arrival, /** Paint the T and the lead-in line. */ paint = true) {
    const m = host.scene.meshOf(arrival.a.id); if (!m) throw new Error(`Not in the picture yet: ${arrival.a.id}`); this.live = new Live(arrival.a, m);
    if (paint) { const k = this.marks = new Marks(), p = arrival.place(0, 0), l = arrival.look.lane; k.paint({ from: l === undefined ? -30 : Math.min(-6, l) }, 'day' /* The crew sweeps the line, however much snow lies. */); k.root.position.x = p.x; k.root.position.z = p.z; k.root.rotation.y = arrival.plan.stand.yaw; host.scene.scene.add(k.root); }
  }
  /** Once a frame. */ update(dt: number, time: number) { const v = this.arrival, l = this.live; if (this.marks) this.marks.root.position.y = 0.022 + this.host.scene.lies; l.turning = v.turning; l.update(dt, time, v.power, AIR.lamps, 0); /* Chocks go down a moment after the engine has stopped. */ this.after = v.parked && v.turning < 0.1 ? this.after + dt : 0; l.mesh.showChocks = this.after > 2 ? null : false; }
  dispose() { this.live.mesh.showChocks = null; if (this.marks) { this.marks.root.removeFromParent(); this.marks.root.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.marks = null; } }
}

/**
 * The wands. `begin` and `end` may come at any time, and again. Each frame: `part.step(dt)`, `arrival.step(dt)`, `world.advance(dt)`, then
 * `part.view(dt, time)` in place of `scene.update` while the wands are out, and `scene.render()`.
 */
export class MarshalPart {
  readonly sound: RampSound; /** Say how to give each signal. */ hints = true; /** The signal the marshaller gives now. */ showing: Kind = 'none';
  private host: Host | null = null; private me: Figure | null = null; private trail: Trail | null = null; private root: HTMLElement | null = null; private ink!: CanvasRenderingContext2D; private pads!: Pads; private reader = new Reader(); private coach = new Bot(true); private hands: [Hand, Hand] = perform('none', 0); private keys: Kind[] = []; private keyAt = 0; private t = 0; private turn = 0; private off: (() => void)[] = []; private seq = 0; private face = 0; private at = new THREE.Vector3(); private aim = new THREE.Vector3(); private snap = true; private size = { w: 0, h: 0, r: 0 }; private lesson: Kind | null = null; private lessonAt = 0; private wide = 0; private heard = 0; private swing = [{ hi: 0, lo: 0, dir: 0 }, { hi: 0, lo: 0, dir: 0 }];
  /** Someone at a wingtip shows stop: what to tell the player. */ alert: string | null = null;
  /** Chocks and ropes, once the propeller stands still. */ work: Secure | null = null; ropes: Rope[] = []; private anchors: Anchors | null = null; private hand: Figure | null = null; private dots: HTMLButtonElement[] = [];
  /** `spot` is the tie-down it stands on, in the world's own metres. With it, the job goes on until the aircraft is chocked and tied. */
  constructor(readonly arrival: Arrival, readonly spot: Spot | null = null) { this.sound = new RampSound(); this.sound.kind(arrival.a.spec.group); }
  /** Whoever leaves tracks here: the marshaller, with or without wands. */ get feet() { const out: { key: string; x: number; z: number }[] = []; for (const [key, f] of [['marshaller', this.me], ['hand', this.hand]] as const) if (f?.root.visible) out.push({ key, x: f.root.position.x, z: f.root.position.z }); return out; }
  get active() { return !!this.me; } get done() { return this.arrival.parked && (!this.spot || !!this.work?.over); }

  async begin(host: Host, _aircraftId = this.arrival.a.id) {
    if (this.host) return; const seq = ++this.seq, v = this.arrival; this.host = host; await loadDriver(); const f = new Figure(), p = v.spot; f.root.position.set(p.x, 0, p.z); f.root.rotation.y = p.yaw; lean(f.root); f.root.add(shade()); await host.scene.ready(f.root); if (seq !== this.seq) { f.dispose(); return; }
    if (this.spot && !this.anchors) { this.anchors = new Anchors(v.a); host.scene.scene.add(this.anchors.root); this.hand = new Figure({ wands: false }); this.hand.root.visible = false; lean(this.hand.root); host.scene.scene.add(this.hand.root); }
    this.me = f; this.trail = new Trail(); host.scene.scene.add(f.root, this.trail.mesh); this.reader = new Reader(); this.coach = new Bot(true); this.keys = []; this.snap = true; this.lesson = null; this.showing = 'none'; v.attended = true; v.signal = { kind: 'none', rate: 0 };
    if (!document.getElementById('msh-css')) { const s = document.createElement('style'); s.id = 'msh-css'; s.textContent = CSS; document.head.append(s); }
    const r = this.root = document.createElement('div'); r.className = 'msh'; const c = document.createElement('canvas'), add = (name: string, ...kids: string[]) => { const d = document.createElement('div'); d.className = name; for (const k of kids) d.append(document.createElement(k)); r.append(d); }; r.append(c); add('who', 'b', 'span', 'i'); add('tell'); add('show'); host.ui.prepend(r); this.ink = c.getContext('2d')!; this.pads = new Pads(c, () => this.sound.wake()); this.size = { w: 0, h: 0, r: 0 };
    const on = <K extends keyof WindowEventMap>(n: K, g: (e: WindowEventMap[K]) => void) => { addEventListener(n, g); this.off.push(() => removeEventListener(n, g)); };
    on('keydown', e => { const k = KEYS[e.code]; if (!k || e.metaKey || e.ctrlKey) return; e.preventDefault(); this.sound.wake(); if (!e.repeat) { this.keys = [k, ...this.keys.filter(q => q !== k)]; this.keyAt = this.t; } }); on('keyup', e => { const k = KEYS[e.code]; if (this.keys[0] === k) this.keyAt = this.t; this.keys = this.keys.filter(q => q !== k); }); on('blur', () => { this.keys = []; this.pads.clear(); });
    if (this.work && !this.work.over) this.buttons();
  }
  /** Put the wands away. If the aircraft is still rolling, the pilot stops there and waits. */
  end() {
    this.seq++; const h = this.host; this.host = null; if (!h || !this.me) return; for (const f of this.off) f(); this.off = []; this.root?.remove(); this.root = null; this.dots = []; if (this.hand) this.hand.root.visible = false; this.me.dispose(); this.me = null; const m = this.trail!.mesh; m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); this.trail = null; this.arrival.attended = false; this.arrival.signal = null; this.showing = 'none'; h.scene.stir = []; h.scene.endWalk(); this.sound.squeal(0);
  }
  /** Before `arrival.step`. The driving controls of the host are not used. */
  step(dt: number, _input?: unknown) {
    const f = this.me, v = this.arrival; if (!f) return; this.t += dt; this.fit(); const phase = v.phase, k = this.keys[0], over = v.parked;
    this.hands = over ? perform('none', 0) : k && !this.pads.count ? perform(k === 'stop' && phase === 'arrive' ? 'gate' : k, this.t - this.keyAt, 0.5) : this.pads.read(dt, phase); this.reader.solo = this.pads.single; const s = over ? { kind: 'none' as Kind, rate: 0 } : this.reader.read(this.hands[0], this.hands[1], dt, phase); v.signal = s; this.showing = s.kind; if (!over) this.beat(); else this.tie(dt);
    const lone = phase === 'stopped' && this.hands[0].on !== this.hands[1].on; f.left = this.hands[0]; f.right = this.hands[1]; f.palm = lone ? (this.hands[0].on ? 'L' : 'R') : null; f.fistL = f.fistR = this.reader.fist; const near = Math.min(v.gaps.left ?? 9, v.gaps.right ?? 9); f.mood = over ? 'grin' : near < 0.8 ? 'worry' : 'focus';
    // Too close: the marshaller ducks, and the pilot stops at once.
    const n = v.nose, p = f.root.position, close = Math.hypot(n.x - p.x, n.z - p.z); f.duck = clamp((4.2 - close) / 2, 0, 1) * (v.speed > 0.3 ? 1 : 0); if (close < 2.6 && v.speed > 0.1) { v.halt(true); this.host!.toast('Too close. The pilot stopped for you.', 3, true); }
  }
  private tie(dt: number) {
    if (!this.spot || this.arrival.touched || this.arrival.turning > 0.01) return; const b = this.arrival.a.body, m = this.me!.root;
    if (!this.work) { this.work = new Secure(this.arrival.a.spec, { x: b.pos.x, z: b.pos.z, yaw: b.yaw }, this.ropes, { x: m.position.x, z: m.position.z, yaw: m.rotation.y }); this.pads.clear(); this.buttons(); }
    const w = this.work; w.update(dt); const f = w.finished; if (f) { if (f.rope) this.sound.knot(); else this.sound.chock({ x: f.mark.x, y: 0, z: f.mark.z }); }
  }
  private buttons() {
    const w = this.work!, add = (cls: string, text: string, go: () => void) => { const b = document.createElement('button'); b.className = cls; b.textContent = text; b.onclick = go; this.root!.append(b); this.dots.push(b); return b; };
    for (const s of w.steps) add('dot', s.short ? 'Too far' : s.rope ? `Tie the ${s.rope === 'tail' ? 'tail' : 'wing'}` : 'Chock', () => { w.pick(s); this.sound.wake(); this.sound.tick(); }).disabled = s.short; add('dot crew', 'Let the crew finish', () => w.all());
  }
  private spots() { const w = this.work, cam = this.host!.scene.camera; if (!w || !this.dots.length) return; /* The walk's view has only just been set. */ cam.updateMatrixWorld(); const { w: W, h: H } = this.size; const put: { b: HTMLElement; x: number; y: number; w: number; h: number }[] = []; [...w.steps, null].forEach((s: Step | null, i) => { const b = this.dots[i]; b.hidden = w.over || !!s && s.done >= 1; if (!s) return; b.dataset.wait = String(w.waits(s)); const p = new THREE.Vector3(s.mark.x, 0.1, s.mark.z).project(cam), half = b.offsetWidth / 2 + 4; if (!b.hidden) put.push({ b, x: clamp((p.x + 1) / 2 * W, half, W - half), y: clamp((1 - p.y) / 2 * H + (s.rope === 'tail' ? 0 : s.rope ? 25 : -25), 130, H - 90), w: b.offsetWidth, h: b.offsetHeight }); });
    // On a small screen the wheels and ropes lie close together: two that would touch move apart, up and down.
    put.sort((a, b) => a.y - b.y); for (let n = 0; n < 4; n++) for (let i = 0; i < put.length; i++) for (let j = i + 1; j < put.length; j++) { const a = put[i], b = put[j], near = (a.h + b.h) / 2 + 6 - (b.y - a.y); if (near <= 0 || Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + 6) continue; a.y = Math.max(130, a.y - near / 2); b.y = Math.min(H - 90, b.y + near / 2); } for (const q of put) { q.b.style.left = `${q.x}px`; q.b.style.top = `${q.y}px`; }
  }
  private beat() { this.hands.forEach((h, i) => { const s = this.swing[i]; if (!h.on) { s.hi = s.lo = h.v; s.dir = 0; return; } s.hi = Math.max(s.hi, h.v); s.lo = Math.min(s.lo, h.v); const turn = s.dir >= 0 && s.hi - h.v > 0.12 ? -1 : s.dir <= 0 && h.v - s.lo > 0.12 ? 1 : 0; if (!turn) return; const size = s.hi - s.lo; if (s.dir && size > 0.25) { this.pads.pulse(i, Math.min(1, size)); if (this.t - this.heard > 0.09) { this.heard = this.t; this.sound.swish(Math.min(1, size * 0.7)); } } s.dir = turn; s.hi = s.lo = h.v; }); }
  /** The picture from behind the marshaller, and the signs over it. */
  view(dt: number, time: number) {
    const f = this.me, h = this.host; if (!f || !h) return; const v = this.arrival, sc = h.scene, me = f.root.position, b = v.a.body, n = v.nose, mid = new THREE.Vector3(n.x * 0.6 + b.pos.x * 0.4, 0, n.z * 0.6 + b.pos.z * 0.4), home = v.spot.yaw, k = this.snap ? 1 : 1 - Math.exp(-dt * 3.2);
    // The marshaller turns towards the aircraft, up to some 65 degrees.
    this.face += (clamp(wrap(Math.atan2(-(mid.z - me.z), mid.x - me.x) - home), -1.15, 1.15) - this.face) * k; f.root.rotation.y = home + this.face; f.glow = AIR.lamps; f.root.updateMatrixWorld(); const s = v.a.spec; f.lookAt = f.root.worldToLocal(new THREE.Vector3(n.x, s.fuselage.centreY + s.fuselage.height * 0.3, n.z)); f.update(dt); this.trail!.update(f, this.t, AIR.lamps);
    const tall = this.size.w < this.size.h, d = heading(home + this.face), side = { x: -d.z, z: d.x }, dist = Math.hypot(mid.x - me.x, mid.z - me.z); this.wide += (clamp((38 - dist) / 18, 0, 1) - this.wide) * k; const back = 3.7 + (clamp(s.span * 0.42, 3.7, tall ? 8 : 6.5) - 3.7) * this.wide, fov = tall ? 62 : 44;
    let pos = new THREE.Vector3(me.x - d.x * back + side.x * 0.6, 2.75 + (back - 3.7) * 0.42, me.z - d.z * back + side.z * 0.6), aim = new THREE.Vector3(me.x + d.x * 9, tall ? -0.6 + (back - 3.7) * 0.1 : 0.9, me.z + d.z * 9); const w = this.work; if (this.spot) { this.ropes = hang(s, { x: b.pos.x, z: b.pos.z, yaw: b.yaw }, this.spot); this.anchors!.update(this.ropes, !w && Math.hypot(b.pos.x - this.spot.x, b.pos.z - this.spot.z) < 9, clamp(this.at.distanceTo(new THREE.Vector3(b.pos.x, 0, b.pos.z)) * 0.008, 0.08, 0.2), w); }
    if (w) { const R = (tall ? 1.6 : 0.95) * Math.max(s.span, s.length * 1.05), h = heading(b.yaw); pos = new THREE.Vector3(b.pos.x + (h.x * 0.62 + h.z * 0.3) * R, R * 0.78, b.pos.z + (h.z * 0.62 - h.x * 0.3) * R); aim = new THREE.Vector3(b.pos.x - h.x * s.length * 0.12, 0, b.pos.z - h.z * s.length * 0.12); this.crouch(dt); }
    const q = this.snap ? 1 : 1 - Math.exp(-dt * 3); this.at.lerp(pos, q); this.aim.lerp(aim, q); this.snap = false;
    // `update` moves the tug, the aircraft and the weather on; the walk's own camera then takes the picture. With its clock at 0 the weather is not moved on twice.
    sc.endWalk(); sc.update(dt, time, null); const o = this.aim.clone().sub(this.at); sc.walkView(this.at, Math.atan2(-o.z, o.x), Math.atan2(o.y, Math.hypot(o.x, o.z)), 0, fov, time); sc.stir = [this.t]; this.signs(dt); this.spots();
  }
  /** The marshaller without wands, at work round the aircraft. */
  private crouch(dt: number) { const w = this.work!, f = this.hand!; this.me!.root.visible = this.trail!.mesh.visible = false; f.root.visible = true; f.root.position.set(w.x, 0, w.z); f.root.rotation.y = w.yaw; f.walk = w.speed; f.duck = w.bent * 0.62; const low = -0.55 - 0.45 * w.bent; f.left = { u: 0.05, v: low, on: true }; f.right = { u: 0.05, v: low + (w.bent > 0.5 ? 0.1 * Math.sin(this.t * 9) : 0), on: true }; f.root.updateMatrixWorld(); const at = w.at?.mark; f.lookAt = at ? f.root.worldToLocal(new THREE.Vector3(at.x, 0.2, at.z)) : null; f.update(dt); }
  /** The engine, from wherever the camera is. Once a frame, also while the wands are away. Silent until the first touch, or `sound.wake()`. */
  hear(dt: number) { const v = this.arrival, c = this.host?.scene.camera ?? this.lastCamera; if (!c) return; this.lastCamera = c; const s = v.a.spec, e = c.position, p = v.a.body.world({ x: s.engines.x, y: s.engines.y, z: 0 }), n = v.nose; this.sound.engine(s.length, v.engines ? 0.35 + 0.65 * v.power : 0.35 * v.turning, p, Math.abs(v.speed), e, { x: n.x - e.x, z: n.z - e.z }, dt); }
  private lastCamera: THREE.Camera | null = null;
  dispose() { this.end(); this.sound.close(); this.anchors?.dispose(); this.hand?.root.removeFromParent(); this.hand?.dispose(); this.anchors = this.hand = null; }

  private fit() { const c = this.ink.canvas, w = c.clientWidth, h = c.clientHeight, r = Math.min(devicePixelRatio || 1, 2), z = this.size; if (z.w === w && z.h === h && z.r === r) return; this.size = { w, h, r }; c.width = w * r; c.height = h * r; this.ink.setTransform(r, 0, 0, r, 0, 0); this.pads.size(w, h); }
  /** What to show next, and how. */
  advice(): [Kind | null, string] {
    const v = this.arrival, touch = this.pads.touch || matchMedia('(pointer:coarse)').matches, how = (two: string, one: string, keys: string) => (!touch ? keys : this.pads.single ? one : two); if (v.touched) return [null, '']; if (v.parked) return [null, !this.spot ? `Chocks go in while the ${v.a.spec.engines.z ? 'engines run' : 'engine runs'} down` : this.done ? '' : !this.work ? 'Wait for the propeller to stop' : this.work.at || this.work.steps.some(s => s.done) ? '' : 'Chock both main wheels, then tie the wings and the tail']; if (v.state === 'rolling in') return [null, ''];
    if (v.state === 'waiting') return v.moving ? [null, ''] : ['gate', how('Both thumbs up high: this is your stand', 'Finger to the top: this is your stand', 'Hold G: this is your stand')];
    if (v.astray) return v.astray > 0 ? ['left', how('Too far round. Right thumb out, beat the left', 'Too far round. Send it to your right', 'Too far round. Hold D')] : ['right', how('Too far round. Left thumb out, beat the right', 'Too far round. Send it to your left', 'Too far round. Hold A')];
    if (v.state === 'stopped') return v.wheel.x < -0.9 && !this.alert ? ['ahead', this.spot ? 'Short of the anchors. Bring it on' : 'Short of the T. Bring it on'] : ['brakes', how('Set brakes: lift one thumb, hold the other by the shoulder', 'Set brakes: hold still by the shoulder', 'Hold B: set brakes')];
    if (v.state === 'braked') return ['cut', how('Cut engine: swipe one thumb across', 'Cut engine: swipe across', 'Hold E: cut engine')]; if (!this.hints) return [null, ''];
    if (this.alert && v.moving) return ['stop', this.alert]; const l = v.gaps.left ?? 9, r = v.gaps.right ?? 9; if (this.next === 'stop' && Math.min(l, r) < 1.2 && v.wheel.x < -2) return ['stop', `The wing on your ${l < r ? 'right' : 'left'} is too close. Stop it now`]; const k = this.next, line: Partial<Record<Kind, string>> = { ahead: how('Come ahead: beat both thumbs up and down', 'Come ahead: rub up and down', 'Hold W: come ahead'), slow: how('Slow down: pat both thumbs low', 'Slow down: pat low', 'Hold S: slow down'), stop: how('Stop: thumbs out, round and up until the wands cross', 'Stop: slide to the top', 'Hold Space: stop'), left: how('Send it to your right: right thumb out, beat the left', 'Send it to your right: slide right and beat', 'Hold D: send it to your right'), right: how('Send it to your left: left thumb out, beat the right', 'Send it to your left: slide left and beat', 'Hold A: send it to your left') }; return line[k] ? [k, line[k]!] : [null, ''];
  }
  /** What a steady marshaller would show now. */ next: Kind = 'none'; /** Seconds this player takes to follow the coach, and when it last asked for something. */ private react = 0.6; private asked = 0;
  private signs(dt: number) {
    const v = this.arrival, g = this.ink, r = this.root!, q = <T extends HTMLElement>(s: string) => r.querySelector<T>(s)!; if (!v.parked) { const was = this.next; this.next = this.coach.pick({ ...v.look, halt: !!this.alert, react: this.react }, dt).kind; if (this.next !== was) this.asked = this.t; if (this.asked && this.showing === this.next) { this.react += (clamp(this.t - this.asked, 0.2, 2) - this.react) * 0.4; this.asked = 0; } } const [k, line] = this.advice(); if (k !== this.lesson) { this.lesson = k; this.lessonAt = this.t; } const since = this.t - this.lessonAt; g.clearRect(0, 0, this.size.w, this.size.h);
    if (!v.parked && (this.pads.touch || matchMedia('(pointer:coarse)').matches)) this.pads.draw(g, k && this.showing !== k ? perform(k, k === 'stop' ? since % 1.9 : since, 0.35) : null, this.hands, k, dt);
    const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }, p = v.pilot, seen = p.seen.kind, sign: Kind = v.state === 'braked' && this.showing !== 'cut' || v.parked ? 'none' : this.showing; set(q('.show'), NAMES[sign]); q('.show').dataset.k = sign; q('.show').hidden = v.parked; set(q('.who b'), `${p.p.name}, ${v.a.spec.name.replace(/^(Beechcraft|Cessna|Bombardier|Dassault|Pilatus|Piaggio) /, '')}`); const near = Math.min(v.gaps.left ?? 9, v.gaps.right ?? 9), tip = near < 2.5 && v.state === 'moving' ? ` · ${(v.gaps.left ?? 9) < (v.gaps.right ?? 9) ? 'right' : 'left'} gap ${(near * 3.28).toFixed(0)} ft` : '';
    r.classList.toggle('shut', v.parked); set(q('.who span'), v.state === 'waiting' ? (v.moving ? 'Stopping' : 'Waiting for you') : v.state === 'rolling in' ? 'Coming in' : v.state === 'braked' ? 'Thumbs up, brakes set' : v.parked ? 'Shut down' : (seen === 'none' ? (p.want > 0 ? 'Rolling on' : 'Holding') : NAMES[seen]) + tip); q('.who span').dataset.same = String(seen === sign); const said = p.said && this.t - this.lastSaid < 3.2 ? `“${p.said}”` : ''; if (p.saidAt !== this.saidAt) { this.saidAt = p.saidAt; this.lastSaid = this.t; } set(q('.who i'), said); set(q('.tell'), line); q('.tell').hidden = !line;
  }
  private saidAt = -9; private lastSaid = -9;
}
