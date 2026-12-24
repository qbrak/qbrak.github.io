import { AIRCRAFT, Stacker, patches, rad, toWorld, wrap, type Clearance, type Obstacle, type Pose, type Zone } from '../engine/index.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const TINT = ['#e8b23a', '#5aa9e6', '#7ccf8a', '#e58a6b', '#c49be0', '#e6e0d0', '#7fd0cf'], STOP = '#ff5a45', WARN = '#ffc62b', FONT = 'B612, "Segoe UI", sans-serif';
export interface BoardJob { zone: Zone; obstacles: Obstacle[]; aircraft: { id: string; type: string }[]; solution: Pose[]; order: number[] }

/** The plan board: a floor plan where the player drags aircraft into place. Clearances come from the real 3D shapes. */
export class Board {
  private s: Stacker | null = null; private job!: BoardJob; private pick = 0; private fixed = new Set<number>(); private k = 1; private ox = 0; private oy = 0; private gaps: (Clearance | null)[] = []; private done: ((p: (Pose | null)[]) => void) | null = null; private stale = 0;
  private cv = $<HTMLCanvasElement>('boardcv');
  constructor() {
    const cv = this.cv; let grab: { dx: number; dz: number; turn: boolean } | null = null;
    const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - this.ox) / this.k, z: (e.clientY - r.top - this.oy) / this.k }; };
    cv.onpointerdown = e => {
      const s = this.s; if (!s) return; const p = at(e), sel = s.poses[this.pick], knob = sel && !this.fixed.has(this.pick) ? this.knob(this.pick) : null; cv.setPointerCapture(e.pointerId);
      if (knob && Math.hypot(knob.x - p.x, knob.z - p.z) * this.k < 24) { grab = { dx: 0, dz: 0, turn: true }; return; }
      // The one under the finger, the selected one first, then whichever is nearest.
      const near = s.poses.map((q, i) => ({ i, d: q ? this.reach(i, p) : Infinity })).filter(q => q.d * this.k < 18).sort((a, b) => (a.i === this.pick ? -1 : b.i === this.pick ? 1 : a.d - b.d))[0]; if (!near) return;
      this.pick = near.i; const q = s.poses[near.i]!; grab = this.fixed.has(near.i) ? null : { dx: q.x - p.x, dz: q.z - p.z, turn: false }; this.show();
    };
    cv.onpointermove = e => { const s = this.s, q = s?.poses[this.pick]; if (!grab || !s || !q || !cv.hasPointerCapture(e.pointerId)) return; const p = at(e); this.move(grab.turn ? { ...q, yaw: Math.atan2(-(p.z - q.z), p.x - q.x) } : { ...q, x: p.x + grab.dx, z: p.z + grab.dz }); };
    cv.onpointerup = cv.onpointercancel = () => { grab = null; };
    const turn = (d: number) => { const q = this.s?.poses[this.pick]; if (q && !this.fixed.has(this.pick)) this.move({ ...q, yaw: wrap(q.yaw + rad(d)) }); };
    $('bleft').onclick = () => turn(5); $('bright').onclick = () => turn(-5); $('bout').onclick = () => { if (this.s && !this.fixed.has(this.pick)) { this.s.place(this.pick, null); this.show(); } };
    $('bhint').onclick = () => { const s = this.s; if (!s) return; if (this.fixed.size) { $('bstat').textContent = 'The worked example only fits an empty hangar.'; return; } s.poses.forEach((_, i) => s.place(i, this.job.solution[i])); this.show(); $('bstat').textContent = `One way that works. In this order: ${this.job.order.map(i => this.name(i)).join(', ')}.`; };
    $('bdone').onclick = () => { const p = this.s!.poses.slice(); this.close(); this.done?.(p); };
    addEventListener('resize', () => { if (this.s) this.show(); });
  }
  private name(i: number) { return this.s!.planes[i].spec.name.replace(/^(Beechcraft|Cessna|Pilatus|Piaggio|Bombardier) /, ''); }
  /** `parked` are aircraft already in the hangar: they are drawn where they really stand and cannot be moved here. */
  async open(job: BoardJob, plan: (Pose | null)[], parked: Map<number, Pose>, done: (p: (Pose | null)[]) => void) {
    const mine = ++this.stale; this.close(); this.stale = mine; const s = await Stacker.create(job.aircraft, job.zone, job.obstacles); if (mine !== this.stale) { s.dispose(); return; }
    this.job = job; this.done = done; this.s = s; this.fixed = new Set(parked.keys()); job.aircraft.forEach((_, i) => s.place(i, parked.get(i) ?? plan[i] ?? null)); this.pick = Math.max(0, job.aircraft.findIndex((_, i) => !this.fixed.has(i))); $('board').hidden = false; this.show();
  }
  close() { this.stale++; $('board').hidden = true; this.s?.dispose(); this.s = null; }
  private move(p: Pose) { const z = this.job.zone; this.s!.place(this.pick, { x: Math.max(z.x - z.w / 2 - 4, Math.min(z.x + z.w / 2 + 4, p.x)), z: Math.max(z.z - z.d / 2 - 4, Math.min(z.z + z.d / 2 + 4, p.z)), yaw: p.yaw }); this.show(); }
  /** Handle ahead of the nose, for turning. */
  private knob(i: number) { const a = this.s!.planes[i].spec; return toWorld({ x: a.noseOverhang + (a.taildragger ? 0 : a.wheelbase) + 26 / this.k, z: 0 }, this.s!.poses[i]!); }
  /** Rough distance from a point to the centre lines of the fuselage and wings, m. */
  private reach(i: number, p: { x: number; z: number }) {
    const a = this.s!.planes[i].spec, q = this.s!.poses[i]!, dx = p.x - q.x, dz = p.z - q.z, c = Math.cos(q.yaw), n = Math.sin(q.yaw), f = dx * c - dz * n, r = dx * n + dz * c, nose = a.noseOverhang + (a.taildragger ? 0 : a.wheelbase), seg = (u: number, v: number, u0: number, u1: number, w: number) => Math.max(0, Math.hypot(Math.max(u0 - u, 0, u - u1), v) - w);
    return Math.min(seg(f, r, nose - a.length, nose, a.fuselage.width / 2), seg(r, f - a.wing.rootLeX + a.wing.rootChord / 2, -a.span / 2, a.span / 2, a.wing.rootChord / 2));
  }
  private show() {
    const s = this.s!, n = s.planes.length; for (let i = 0; i < n; i++) this.gaps[i] = s.poses[i] ? s.gap(i, 2.5) : null;
    // The buttons are kept between redraws: replacing one under a finger would lose the tap.
    const list = $('blist'), names = s.planes.map((_, i) => this.name(i)).join(); if (list.dataset.for !== names) {
      list.dataset.for = names; list.replaceChildren(...s.planes.map((_, i) => { const b = document.createElement('button'), dot = document.createElement('i'); dot.style.background = TINT[i % TINT.length]; b.append(dot, this.name(i)); b.onclick = () => { const q = this.s; if (!q) return; this.pick = i; if (!q.poses[i]) this.enter(i); this.show(); }; return b; }));
    }
    s.planes.forEach((_, i) => { const b = list.children[i]; b.setAttribute('aria-pressed', String(i === this.pick)); b.classList.toggle('out', !s.poses[i]); });
    this.draw(); $('bstat').textContent = this.words(); const locked = this.fixed.has(this.pick) || !s.poses[this.pick]; for (const id of ['bleft', 'bright', 'bout']) $<HTMLButtonElement>(id).disabled = locked;
  }
  /** Drop a new aircraft just inside the door, nose out, beside the ones that are there if there is room. */
  private enter(i: number) { const a = AIRCRAFT[this.job.aircraft[i].type], z = this.job.zone, nose = a.noseOverhang + (a.taildragger ? 0 : a.wheelbase); const side = Math.max(0, (z.w - a.span) / 2 - 0.2), at = (k: number) => this.s!.place(i, { x: z.x + k * side, z: z.z + z.d / 2 - nose - 0.3, yaw: -Math.PI / 2 }); for (const k of [0, -1, 1, -0.5, 0.5]) { at(k); if (this.s!.fits(i)) return; } at(0); }
  private words() {
    const s = this.s!, i = this.pick, left = s.poses.filter(p => !p).length, bad = s.poses.findIndex((p, j) => p && !s.fits(j)); if (!s.poses[i]) return 'Tap an aircraft to bring it in. Drag it, and turn it by the dot at its nose.';
    if (this.fixed.has(i)) return `${this.name(i)} is already parked. To move it, hook it up again.`;
    const out = s.out(i), g = this.gaps[i]; if (g && g.distance < 0.02) return `${this.name(i)}: ${g.partA} touches the ${this.other(g, i)}.`; if (out > 0) return `${this.name(i)} sticks out by ${out.toFixed(1)} m.`;
    const room = g ? `${this.name(i)}: ${g.distance.toFixed(1)} m to the ${this.other(g, i)}${this.level(g)}.` : `${this.name(i)} has more than 2 m all round.`;
    return bad >= 0 ? `${room} ${this.name(bad)} does not fit yet.` : left ? `${room} ${left} still to place.` : `${room} Everything fits.`;
  }
  private other(g: Clearance, i: number) { const id = this.s!.planes[i].id, [o, part] = g.a === id ? [g.b, g.partB] : [g.a, g.partA], j = this.s!.planes.findIndex(p => p.id === o); return j < 0 ? o : `${this.name(j)}'s ${part}`; }
  /** Says so when the gap is mostly up and down. */
  private level(g: Clearance) { const up = Math.abs(g.to.y - g.from.y); return up > 0.7 * g.distance && g.distance > 0.02 ? ', one above the other' : ''; }
  private draw() {
    const cv = this.cv, s = this.s!, r = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight, z = this.job.zone; if (!W) return; cv.width = Math.round(W * r); cv.height = Math.round(H * r); const g = cv.getContext('2d')!; g.setTransform(r, 0, 0, r, 0, 0);
    const k = this.k = Math.min(W / (z.w + 3), H / (z.d + 7)); this.ox = W / 2 - z.x * k; this.oy = 1.5 * k - (z.z - z.d / 2) * k; const X = (v: number) => this.ox + v * k, Y = (v: number) => this.oy + v * k;
    g.fillStyle = '#3a3e3c'; g.fillRect(0, 0, W, H); g.fillStyle = '#55595a'; g.fillRect(X(z.x - z.w / 2), Y(z.z - z.d / 2), z.w * k, z.d * k);
    g.strokeStyle = '#666b69'; g.lineWidth = 1; for (let m = 5; m < z.w; m += 5) { g.beginPath(); g.moveTo(X(z.x - z.w / 2 + m), Y(z.z - z.d / 2)); g.lineTo(X(z.x - z.w / 2 + m), Y(z.z + z.d / 2)); g.stroke(); } for (let m = 5; m < z.d; m += 5) { g.beginPath(); g.moveTo(X(z.x - z.w / 2), Y(z.z - z.d / 2 + m)); g.lineTo(X(z.x + z.w / 2), Y(z.z - z.d / 2 + m)); g.stroke(); }
    g.fillStyle = '#c9ced3'; for (const o of this.job.obstacles) g.fillRect(X(o.x - o.w / 2), Y(o.z - o.d / 2), o.w * k, o.d * k); g.strokeStyle = WARN; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(X(z.x - z.w / 2), Y(z.z + z.d / 2)); g.lineTo(X(z.x + z.w / 2), Y(z.z + z.d / 2)); g.stroke(); g.setLineDash([]);
    g.font = `14px ${FONT}`; g.fillStyle = '#a9aca6'; g.textAlign = 'center'; g.fillText('Door', X(z.x), Y(z.z + z.d / 2) + 18);
    // Low pieces first, so a high wing is drawn over what it covers.
    const all = s.planes.flatMap((a, i) => (s.poses[i] ? patches(a.spec).filter(p => !/gear|propeller/.test(p.name)).map(p => ({ i, p, pts: p.pts.map(q => toWorld(q, s.poses[i]!)) })) : [])).sort((a, b) => a.p.hi - b.p.hi);
    const bad = s.planes.map((_, i) => !!s.poses[i] && !s.fits(i));
    for (const { i, p, pts } of all) { const touch = bad[i], c = TINT[i % TINT.length]; g.beginPath(); pts.forEach((q, j) => (j ? g.lineTo(X(q.x), Y(q.z)) : g.moveTo(X(q.x), Y(q.z)))); g.closePath(); g.globalAlpha = p.lo > 2.2 ? 0.62 : 0.88; g.fillStyle = touch ? STOP : c; g.fill(); g.globalAlpha = 1; if (i === this.pick) { g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke(); } }
    s.planes.forEach((a, i) => { const p = s.poses[i]; if (!p) return; const c = toWorld({ x: a.spec.wing.rootLeX - a.spec.wing.rootChord / 2, z: 0 }, p); g.font = `700 14px ${FONT}`; g.lineWidth = 4; g.strokeStyle = '#1b1d1c'; g.strokeText(this.name(i), X(c.x), Y(c.z) + 5); g.fillStyle = '#fff'; g.fillText(this.name(i), X(c.x), Y(c.z) + 5); });
    if (s.poses[this.pick] && !this.fixed.has(this.pick)) { const q = this.knob(this.pick); g.fillStyle = '#fff'; g.beginPath(); g.arc(X(q.x), Y(q.z), 9, 0, 7); g.fill(); g.fillStyle = '#1b1d1c'; g.beginPath(); g.arc(X(q.x), Y(q.z), 4, 0, 7); g.fill(); }
    const m = this.gaps[this.pick]; if (m && s.poses[this.pick]) { g.strokeStyle = m.distance < 0.4 ? STOP : m.distance < 1 ? WARN : '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(m.from.x), Y(m.from.z)); g.lineTo(X(m.to.x), Y(m.to.z)); g.stroke(); }
  }
}
