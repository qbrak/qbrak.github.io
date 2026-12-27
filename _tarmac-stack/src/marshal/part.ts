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
import { perform, Reader, type Hand, type Kind } from './signals.ts';
import { DOES, lesson, met, SAYS, SHEET_CSS, Signs } from './signs.ts';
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
@media(max-height:480px){.msh .tell{top:calc(var(--st) + 8px);left:calc(var(--sl) + var(--edge) + 282px);right:calc(var(--sr) + var(--edge) + 84px);transform:none;width:fit-content;max-width:none;margin-inline:auto}}
.msh .tell b,.msh .tell span{display:block}.msh .tell b{font-size:18px}.msh .tell span{font-weight:400}.msh .tell span:empty{display:none}.msh .show[data-ok=false]{--face:#8a4b00;--line:#ffd27a}
.msh .that{transform:translateX(-50%);white-space:nowrap;font-size:14px;padding:5px 9px 3px;--face:#ffc41e;--line:#ffc41e;color:var(--ink)}
${SHEET_CSS}`;
const short = (n: string) => n.replace(/^(Beechcraft|Cessna|Bombardier|Dassault|Pilatus|Piaggio) /, '');

/** Seconds in the air. */ const LEAP = 0.6;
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
    this.me = f; this.trail = new Trail(); host.scene.scene.add(f.root, this.trail.mesh); this.reader = new Reader(); this.coach = new Bot(true); this.keys = []; this.snap = true; this.leap = null; this.lesson = null; this.showing = 'none'; v.attended = true; v.signal = { kind: 'none', rate: 0 };
    if (!document.getElementById('msh-css')) { const s = document.createElement('style'); s.id = 'msh-css'; s.textContent = CSS; document.head.append(s); }
    const r = this.root = document.createElement('div'); r.className = 'msh'; const c = document.createElement('canvas'), add = (name: string, ...kids: string[]) => { const d = document.createElement('div'); d.className = name; for (const k of kids) d.append(document.createElement(k)); r.append(d); }; r.append(c); add('who', 'b', 'span', 'i'); add('tell', 'b', 'span'); add('show'); add('that'); const help = document.createElement('button'); help.className = 'help'; help.textContent = 'Signs'; help.onclick = () => this.teach(false); r.append(help); host.ui.prepend(r); this.ink = c.getContext('2d')!; this.pads = new Pads(c, () => this.sound.wake()); this.size = { w: 0, h: 0, r: 0 };
    const on = <K extends keyof WindowEventMap>(n: K, g: (e: WindowEventMap[K]) => void) => { addEventListener(n, g); this.off.push(() => removeEventListener(n, g)); };
    on('keydown', e => { const k = KEYS[e.code]; if (!k || e.metaKey || e.ctrlKey) return; e.preventDefault(); this.sound.wake(); if (!e.repeat) { this.keys = [k, ...this.keys.filter(q => q !== k)]; this.keyAt = this.t; } }); on('keyup', e => { const k = KEYS[e.code]; if (this.keys[0] === k) this.keyAt = this.t; this.keys = this.keys.filter(q => q !== k); }); on('blur', () => { this.keys = []; this.pads.clear(); });
    if (this.work && !this.work.over) this.buttons(); if (!v.parked && !met()) this.teach(true);
  }
  /** Put the wands away. If the aircraft is still rolling, the pilot stops there and waits. */
  end() {
    this.seq++; const h = this.host; this.host = null; if (!h || !this.me) return; for (const f of this.off) f(); this.off = []; this.card = null; this.root?.remove(); this.root = null; this.dots = []; if (this.hand) this.hand.root.visible = false; this.me.dispose(); this.me = null; const m = this.trail!.mesh; m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); this.trail = null; this.arrival.attended = false; this.arrival.signal = null; this.showing = 'none'; h.scene.stir = []; h.scene.endWalk(); this.sound.squeal(0);
  }
  /** Before `arrival.step`. The driving controls of the host are not used. */
  step(dt: number, _input?: unknown) {
    const f = this.me, v = this.arrival; if (!f) return; this.t += dt; this.fit(); const phase = v.phase, k = this.keys[0], over = v.parked;
    this.hands = over ? perform('none', 0) : k && !this.pads.count ? perform(k === 'stop' && phase === 'arrive' ? 'gate' : k, this.t - this.keyAt, 0.5) : this.pads.read(dt, phase); this.reader.solo = this.pads.single; const s = this.card ? { kind: (phase === 'taxi' ? 'stop' : 'none') as Kind, rate: 1 } : over ? { kind: 'none' as Kind, rate: 0 } : this.reader.read(this.hands[0], this.hands[1], dt, phase); v.signal = s; this.showing = s.kind; if (!over) this.beat(); else this.tie(dt);
    const lone = phase === 'stopped' && this.hands[0].on !== this.hands[1].on; f.left = this.hands[0]; f.right = this.hands[1]; f.palm = lone ? (this.hands[0].on ? 'L' : 'R') : null; f.fistL = f.fistR = this.reader.fist; const near = Math.min(v.gaps.left ?? 9, v.gaps.right ?? 9); f.mood = over ? 'grin' : near < 0.8 ? 'worry' : 'focus';
    // Too close: the marshaller ducks, then jumps out of the way, and the pilot stops at once.
    const n = v.nose, p = f.root.position, close = Math.hypot(n.x - p.x, n.z - p.z); f.walk = 0; if (this.leap) { this.fly(dt, f); return; } f.duck = clamp((4.2 - close) / 2, 0, 1) * (v.speed > 0.3 ? 1 : 0);
    if (v.speed > 0.1 && !v.parked && !v.touched && (close < 2.6 || close < v.a.spec.length + v.a.spec.span && v.reach(p) < 0.9)) {
      // Off to the nearer side of the nose. From a wing there is only the way ahead of it.
      const b = v.a.body, h = heading(b.yaw), l = (p.x - b.pos.x) * -h.z + (p.z - b.pos.z) * h.x, side = l < 0 ? -1 : 1, nose = Math.abs(l) < v.a.spec.fuselage.width / 2 + 1.6, a = nose ? 0.4 : 0.9, c = (nose ? 0.92 : 0.43) * side;
      this.leap = { x: p.x, z: p.z, dx: h.x * a - h.z * c, dz: h.z * a + h.x * c, t: 0 }; v.jump(); this.sound.swish(1); this.host!.toast('You jumped clear, and the pilot stopped.', 3, true);
    }
  }
  /** Where the marshaller jumped from, which way, and seconds since. */ private leap: { x: number; z: number; dx: number; dz: number; t: number } | null = null;
  private fly(dt: number, f: Figure) {
    const l = this.leap!; l.t += dt; const k = clamp(l.t / LEAP, 0, 1), far = 2.8 * (1 - (1 - k) ** 1.7); f.root.position.set(l.x + l.dx * far, 0.32 * Math.sin(Math.PI * k), l.z + l.dz * far); f.walk = k < 1 ? 3 : 0; f.mood = l.t < 3 ? 'wince' : 'worry';
    // Arms out in the air, a low landing, and up again.
    f.duck = k < 1 ? 0.15 : clamp(1 - (l.t - LEAP - 0.25) / 0.6, 0, 1) * 0.8; if (l.t < LEAP + 0.3) f.left = f.right = { u: 0.85, v: 0.25, on: true };
  }
  private tie(dt: number) {
    if (!this.spot || this.arrival.touched || this.arrival.jumped || this.arrival.turning > 0.01) return; const b = this.arrival.a.body, m = this.me!.root;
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
    sc.endWalk(); sc.update(dt, time, null); const o = this.aim.clone().sub(this.at); sc.walkView(this.at, Math.atan2(-o.z, o.x), Math.atan2(o.y, Math.hypot(o.x, o.z)), 0, fov, time); sc.stir = [this.t]; this.signs(dt); this.point(sc.camera); this.spots();
  }
  /** A tag over the aircraft that comes in, while it is far off or still has to turn in: others stand all round it. */
  private point(cam: THREE.Camera) {
    const v = this.arrival, e = this.root!.querySelector<HTMLElement>('.that')!, s = v.a.spec, b = v.a.body.pos, { w: W, h: H } = this.size, show = v.world.aircraft.length > 1 && !v.parked && !this.card && v.state !== 'braked' && (-v.wheel.x > 16 || Math.abs(v.skew) > 0.7); e.hidden = !show; if (!show) return; cam.updateMatrixWorld();
    const name = `${short(s.name)} ▼`; if (e.textContent !== name) e.textContent = name; const p = new THREE.Vector3(b.x + (v.nose.x - b.x) * 0.3, s.height + 0.3, b.z + (v.nose.z - b.z) * 0.3), back = p.clone().applyMatrix4(cam.matrixWorldInverse).z > 0; p.project(cam); const half = e.offsetWidth / 2 + 6, x = (back ? -p.x : p.x) * W / 2 + W / 2, tell = this.root!.querySelector<HTMLElement>('.tell')!, t = tell.hidden ? this.root!.querySelector<HTMLElement>('.who')! : tell, low = t.offsetTop + t.offsetHeight + 6;
    e.style.left = `${clamp(x, half, W - half)}px`; e.style.top = `${clamp((1 - p.y) / 2 * H - e.offsetHeight, Math.min(low, H * 0.5), H * 0.6)}px`;
  }
  /** The marshaller without wands, at work round the aircraft. */
  private crouch(dt: number) { const w = this.work!, f = this.hand!; this.me!.root.visible = this.trail!.mesh.visible = false; f.root.visible = true; f.root.position.set(w.x, 0, w.z); f.root.rotation.y = w.yaw; f.walk = w.speed; f.duck = w.bent * 0.62; const low = -0.55 - 0.45 * w.bent; f.left = { u: 0.05, v: low, on: true }; f.right = { u: 0.05, v: low + (w.bent > 0.5 ? 0.1 * Math.sin(this.t * 9) : 0), on: true }; f.root.updateMatrixWorld(); const at = w.at?.mark; f.lookAt = at ? f.root.worldToLocal(new THREE.Vector3(at.x, 0.2, at.z)) : null; f.update(dt); }
  /** The engine, from wherever the camera is. Once a frame, also while the wands are away. Silent until the first touch, or `sound.wake()`. */
  hear(dt: number) { const v = this.arrival, c = this.host?.scene.camera ?? this.lastCamera; if (!c) return; this.lastCamera = c; const s = v.a.spec, e = c.position, p = v.a.body.world({ x: s.engines.x, y: s.engines.y, z: 0 }), n = v.nose; this.sound.engine(s.length, v.engines ? 0.35 + 0.65 * v.power : 0.35 * v.turning, p, Math.abs(v.speed), e, { x: n.x - e.x, z: n.z - e.z }, dt); }
  private lastCamera: THREE.Camera | null = null;
  dispose() { this.end(); this.sound.close(); this.anchors?.dispose(); this.hand?.root.removeFromParent(); this.hand?.dispose(); this.anchors = this.hand = null; }

  private fit() { const c = this.ink.canvas, w = c.clientWidth, h = c.clientHeight, r = Math.min(devicePixelRatio || 1, 2), z = this.size; if (z.w === w && z.h === h && z.r === r) return; this.size = { w, h, r }; c.width = w * r; c.height = h * r; this.ink.setTransform(r, 0, 0, r, 0, 0); this.pads.size(w, h); }
  /** What to show next, what it is for, and what the thumbs do. */
  advice(): [Kind | null, string, string?] {
    const v = this.arrival, touch = this.pads.touch || matchMedia('(pointer:coarse)').matches, how = (two: string, one: string, keys: string) => (!touch ? keys : this.pads.single ? one : two); if (v.touched) return [null, '']; if (v.jumped && (this.spot || !v.parked && (!this.leap || this.leap.t < 3))) return [null, 'You jumped clear, and the pilot stopped']; if (v.parked) return [null, !this.spot ? `Chocks go in while the ${v.a.spec.engines.z ? 'engines run' : 'engine runs'} down` : this.done ? '' : !this.work ? 'Wait for the propeller to stop' : this.work.at || this.work.steps.some(s => s.done) ? '' : 'Chock both main wheels, then tie the wings and the tail']; if (v.state === 'rolling in') return [null, ''];
    const on = this.pads.count === 2, HOW: Partial<Record<Kind, string>> = { gate: on ? 'Now push both thumbs up' : how('Put a thumb on each ring and push both up', 'Slide your finger to the top', 'Hold G'), ahead: this.showing === 'slow' ? how('A bit higher: low means slow down', 'A bit higher: low means slow down', 'Hold W') : how('Both thumbs up and down, and keep going', 'Up and down in the middle, and keep going', 'Hold W'), slow: how('Both thumbs low, small moves', 'Finger low, small moves', 'Hold S'), stop: how('Both thumbs to the top', 'Finger to the top', 'Hold Space'), left: how('Hold the right thumb out, left thumb up and down', 'Finger to the right, up and down', 'Hold D'), right: how('Hold the left thumb out, right thumb up and down', 'Finger to the left, up and down', 'Hold A'), brakes: how('Lift one thumb, hold the other still in its ring', 'Hold still in the middle', 'Hold B'), cut: how('Slide one thumb from side to side', 'Slide from side to side', 'Hold E') };
    const ask = (k: Kind, what: string): [Kind, string, string?] => [k, what, HOW[k]], turn = (way: number, why = '') => (way > 0 ? ask('left', why ? `${why}. Turn it to your right` : 'Turn it to your right') : ask('right', why ? `${why}. Turn it to your left` : 'Turn it to your left'));
    if (v.state === 'waiting') return v.moving ? [null, ''] : ask('gate', 'Show the pilot where to come');
    // Beside a wing, with the pilot standing: the way out, or the tug.
    if (v.state === 'stopped' && v.jumped) return ask('brakes', 'It stays here. Set the brakes'); if (v.state === 'stopped' && v.stuck) return ask('brakes', 'No room to turn, so the tug has to move it. Set the brakes');
    if (v.tight && v.moving) return [null, 'The pilot stops, a wing is close']; if (v.state === 'stopped' && v.out.length) { const k = this.next === 'left' ? 1 : this.next === 'right' ? -1 : 0, way = v.out.includes(k) ? k : v.out[0]; return way ? turn(way, 'A wing is close') : ask('ahead', 'A wing is close. Bring it straight ahead'); }
    if (v.astray) return turn(v.astray, 'Too far round');
    if (v.state === 'stopped') return v.wheel.x < -0.9 && !this.alert ? ask('ahead', `${Math.round(-v.wheel.x * 3.28)} ft short. Wave it closer`) : ask('brakes', 'It’s there! Set the brakes');
    if (v.state === 'braked') return ask('cut', v.a.spec.engines.z ? 'Engines off' : 'Engine off'); if (!this.hints) return [null, ''];
    if (this.alert && v.moving) return ask('stop', this.alert); const l = v.gaps.left ?? 9, r = v.gaps.right ?? 9; if (this.next === 'stop' && Math.min(l, r) < 1.2 && v.wheel.x < -2) return ask('stop', `The wing on your ${l < r ? 'right' : 'left'} is too close. Stop it now`);
    const togo = -v.wheel.x * 3.28, left = Math.abs(v.skew) < 0.6 && togo > 3 ? `, ${togo > 20 ? Math.round(togo / 5) * 5 : Math.round(togo)} ft to go` : '';
    switch (this.next) { case 'ahead': return ask('ahead', `Wave it closer${left}`); case 'slow': return ask('slow', `Slow it down${left}`); case 'stop': return ask('stop', 'Stop it now'); case 'left': return turn(1); case 'right': return turn(-1); default: return [null, '']; }
  }
  /** The card with all the signs. While it is open, the pilot stands still. */ private card: Signs | null = null;
  private teach(first: boolean) { if (this.card || !this.root) return; const v = this.arrival; this.pads.clear(); this.keys = []; this.card = new Signs(this.root, first, !(this.pads.touch || matchMedia('(pointer:coarse)').matches) ? 2 : this.pads.single ? 1 : 0, short(v.a.spec.name), () => { this.card?.close(); this.card = null; this.sound.wake(); this.sound.tick(); }); }
  /** What a steady marshaller would show now. */ next: Kind = 'none'; /** Seconds this player takes to follow the coach, and when it last asked for something. */ private react = 1.1; private asked = 0;
  private signs(dt: number) {
    const v = this.arrival, g = this.ink, r = this.root!, q = <T extends HTMLElement>(s: string) => r.querySelector<T>(s)!; if (!v.parked) { const was = this.next; this.next = this.coach.pick({ ...v.look, halt: !!this.alert, react: this.react }, dt).kind; if (this.next !== was) this.asked = this.t; if (this.asked && this.showing === this.next) { this.react += (clamp(this.t - this.asked, 0.2, 2) - this.react) * 0.4; this.asked = 0; } } const [k, line, more] = this.advice(); if (k !== this.lesson) { this.lesson = k; this.lessonAt = this.t; } const since = this.t - this.lessonAt; g.clearRect(0, 0, this.size.w, this.size.h);
    if (!v.parked && (this.pads.touch || matchMedia('(pointer:coarse)').matches)) this.pads.draw(g, k && this.showing !== k ? lesson(k, since) : null, this.hands, k, dt);
    const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }, p = v.pilot, seen = p.seen.kind, sign: Kind = v.state === 'braked' && this.showing !== 'cut' || v.parked || this.card ? 'none' : this.showing, same = !k || sign === k || k === 'stop' && /estop|closing/.test(sign), /* It takes a moment to change over. */ ok = same || since < 1.5 || /stop/.test(sign); this.card?.draw(this.t);
    // The sign of the player's own arms: a tick when it is the one asked for, and what it means to the pilot when it is not.
    set(q('.show'), ok ? `${same ? '✓ ' : ''}${SAYS[sign]}` : `That says: ${SAYS[sign]}`); q('.show').dataset.k = ok ? sign : 'other'; q('.show').dataset.ok = String(ok); q('.show').hidden = sign === 'none'; set(q('.who b'), `${p.p.name}, ${short(v.a.spec.name)}`); const near = Math.min(v.gaps.left ?? 9, v.gaps.right ?? 9), tip = near < 1.6 && v.state === 'moving' ? ` · ${(v.gaps.left ?? 9) < (v.gaps.right ?? 9) ? 'right' : 'left'} gap ${(near * 3.28).toFixed(0)} ft` : '';
    r.classList.toggle('shut', v.parked); set(q('.who span'), v.state === 'waiting' ? (v.moving ? 'Stopping' : 'Waiting for you') : v.state === 'rolling in' ? 'Coming in' : v.state === 'braked' ? 'Thumbs up, brakes set' : v.parked ? 'Shut down' : (seen === 'none' ? (p.want > 0 ? 'Rolling on' : 'Holding') : /stop|closing/.test(seen) && !v.moving ? 'Stopped' : DOES[seen]) + tip); q('.who span').dataset.same = String(seen === sign); const said = p.said && this.t - this.lastSaid < 3.2 ? `“${p.said}”` : ''; if (p.saidAt !== this.saidAt) { this.saidAt = p.saidAt; this.lastSaid = this.t; } set(q('.who i'), said); set(q('.tell b'), line); set(q('.tell span'), more ?? ''); q('.tell').hidden = !line;
  }
  private saidAt = -9; private lastSaid = -9;
}
