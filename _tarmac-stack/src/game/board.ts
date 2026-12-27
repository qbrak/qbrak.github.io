import { AIRCRAFT, Stacker, patches, rad, toWorld, wrap, type Clearance, type Obstacle, type Pose, type Zone } from '../engine/index.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const TINT = ['#e8b23a', '#5aa9e6', '#7ccf8a', '#e58a6b', '#c49be0', '#e6e0d0', '#7fd0cf'], STOP = '#ff5a45', WARN = '#ffc62b', FONT = 'B612, "Segoe UI", sans-serif';
export interface BoardJob { zone: Zone; /** Where an aircraft counts as in, a little past the painted lines. */ room?: Zone; obstacles: Obstacle[]; aircraft: { id: string; type: string; /** Pulled in nose first. */ into?: boolean }[]; solution: Pose[]; order: number[]; /** This one must be able to roll straight out before the others. */ first?: number; /** Still in there, but on their way out to the ramp: drawn, not placed. */ others?: { type: string; pose: Pose }[]; /** Where those that are not in yet stand on the ramp. */ outside?: ({ x: number; z: number } | null)[] }

const reachOf = (p: { pts: { z: number }[] }) => Math.max(...p.pts.map(q => Math.abs(q.z)));
/** The plan board: a floor plan where the player drags aircraft into place. Clearances come from the real 3D shapes. */
export class Board {
  private s: Stacker | null = null; private job!: BoardJob; private pick = 0; private fixed = new Set<number>(); private k = 1; private ox = 0; private oy = 0; private gaps: (Clearance | null)[] = []; private done: ((p: (Pose | null)[]) => void) | null = null; private stale = 0;
  /** The player has been told that the worked example replaces their plan. */ private sure = false;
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
    $('bhint').onclick = () => { const s = this.s; if (!s) return; if (this.fixed.size) { /* What is parked stays. The others take their places in the example, as far as those are still free. */ const was = [...s.poses], rest = s.poses.map((_, i) => i).filter(i => !this.fixed.has(i)); rest.forEach(i => s.place(i, this.job.solution[i])); const bad = rest.filter(i => !s.fits(i)); if (bad.length) { rest.forEach(i => s.place(i, was[i])); $('bstat').textContent = `The example has no room for the ${this.name(bad[0])} with what is parked now. Any place where it fits is fine.`; return; } this.show(); $('bstat').textContent = 'One way for the ones that are still outside.'; return; } const own = s.poses.some((p, i) => p && (Math.abs(p.x - this.job.solution[i].x) > 0.05 || Math.abs(p.z - this.job.solution[i].z) > 0.05)); if (own && !this.sure) { this.sure = true; $('bstat').textContent = 'This takes your own plan off the board. Tap again to see it.'; return; } this.sure = false; s.poses.forEach((_, i) => s.place(i, this.job.solution[i])); this.show(); $('bstat').textContent = this.job.order.length < s.planes.length ? 'One way that works.' : `One way that works. In this order: ${this.job.order.map(i => this.name(i)).join(', ')}.`; };
    $('bdone').onclick = () => { const p = this.s!.poses.slice(); this.close(); this.done?.(p); };
    addEventListener('resize', () => { if (this.s) this.show(); });
    /* The words under it take another line, and the drawing gets less room than it was drawn for. */ new ResizeObserver(() => { if (this.s && (cv.clientWidth !== this.drawn.w || cv.clientHeight !== this.drawn.h)) this.draw(); }).observe(cv);
  }
  private name(i: number) { return this.s!.planes[i].spec.name.replace(/^(Beechcraft|Cessna|Pilatus|Piaggio|Bombardier) /, ''); }
  /** `parked` are aircraft already in the hangar: they are drawn where they really stand and cannot be moved here. */
  async open(job: BoardJob, plan: (Pose | null)[], parked: Map<number, Pose>, done: (p: (Pose | null)[]) => void) {
    const mine = ++this.stale; this.close(); this.stale = mine; const s = await Stacker.create(job.aircraft, job.room ?? job.zone, job.obstacles); if (mine !== this.stale) { s.dispose(); return; }
    this.job = job; this.done = done; this.s = s; this.fixed = new Set(parked.keys()); job.aircraft.forEach((_, i) => s.place(i, parked.get(i) ?? plan[i] ?? null)); this.pick = Math.max(0, job.aircraft.findIndex((_, i) => !this.fixed.has(i))); $('board').hidden = false; this.show();
  }
  close() { this.stale++; $('board').hidden = true; this.s?.dispose(); this.s = null; }
  private move(p: Pose) { this.sure = false; const z = this.job.zone; this.s!.place(this.pick, { x: Math.max(z.x - z.w / 2 - 4, Math.min(z.x + z.w / 2 + 4, p.x)), z: Math.max(z.z - z.d / 2 - 4, Math.min(z.z + z.d / 2 + 4, p.z)), yaw: p.yaw }); this.show(); }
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
    this.draw(); $('bstat').textContent = `${this.words()}\n${this.heights()}`; const locked = this.fixed.has(this.pick) || !s.poses[this.pick]; for (const id of ['bleft', 'bright', 'bout']) $<HTMLButtonElement>(id).disabled = locked;
  }
  /** Drop a new aircraft just inside the door, nose out, beside the ones that are there if there is room. */
  private enter(i: number) { /* The way it waits outside: nose to the door is one to pull in. */ const into = !!this.job.aircraft[i].into, a = AIRCRAFT[this.job.aircraft[i].type], z = this.job.zone, nose = a.noseOverhang + (a.taildragger ? 0 : a.wheelbase); const side = Math.max(0, (z.w - a.span) / 2 - 0.2), at = (k: number) => this.s!.place(i, { x: z.x + k * side, z: z.z + z.d / 2 - (into ? a.length - nose : nose) - 0.3, yaw: into ? Math.PI / 2 : -Math.PI / 2 }); for (const k of [0, -1, 1, -0.5, 0.5]) { at(k); if (this.s!.fits(i)) return; } at(0); }
  private words() {
    const s = this.s!, i = this.pick, left = s.poses.filter(p => !p).length, bad = s.poses.findIndex((p, j) => p && !s.fits(j)); if (!s.poses[i]) return 'Tap an aircraft to bring it in. Drag it, and turn it by the dot at its nose.';
    if (this.fixed.has(i)) return `${this.name(i)} is already parked. To move it, hook it up again.`;
    const out = s.out(i), g = this.gaps[i]; if (g && g.distance < 0.02) return `${this.name(i)}: ${g.partA} touches the ${this.other(g, i)}.`; if (out > 0) return out < 0.05 ? `${this.name(i)} is just over the line.` : `${this.name(i)} sticks out by ${out.toFixed(1)} m.`;
    const room = g ? `${this.name(i)}: ${g.distance.toFixed(1)} m to the ${this.other(g, i)}${this.level(g)}.` : `${this.name(i)} has more than 2 m all round.`;
    return bad >= 0 ? `${room} ${this.name(bad)} does not fit yet.` : left ? `${room} ${left} still to place.` : `${room} ${this.leaves()}`;
  }
  /** Everyone fits. Can the one that leaves first also get out? */
  private leaves() {
    const s = this.s!, k = this.job.first; if (k === undefined) return s.planes.length > 2 && !this.fixed.size ? 'Everything fits. Now think about who goes in first.' : 'Everything fits.'; const n = this.name(k), by = s.planes.findIndex((_, j) => j !== k && s.poses[j] && s.inWay(k, j));
    return Math.abs(Math.sin(s.poses[k]!.yaw)) < 0.7 ? `Everything fits, but the ${n} stands sideways and cannot leave first.` : by >= 0 ? `Everything fits, but the ${this.name(by)} stands in the way of the ${n}, which leaves first.` : `Everything fits, and the ${n} can leave first.`;
  }
  /** How high the wing tips and the tail are, which decides who can go over or under whom. */
  private heights() { const a = this.s!.planes[this.pick].spec, p = patches(a), top = Math.max(...p.map(q => q.hi)), tip = p.filter(q => / wing(tip)?$/.test(q.name)).reduce((u, v) => (reachOf(v) > reachOf(u) ? v : u)); return `${this.name(this.pick)}: wing tips ${((tip.lo + tip.hi) / 2).toFixed(1)} m up, top of the tail ${top.toFixed(1)} m.`; }
  private other(g: Clearance, i: number) { const id = this.s!.planes[i].id, [o, part] = g.a === id ? [g.b, g.partB] : [g.a, g.partA], j = this.s!.planes.findIndex(p => p.id === o); return j < 0 ? o : `${this.name(j)}'s ${part}`; }
  /** Says so when the gap is mostly up and down. */
  private level(g: Clearance) { const up = Math.abs(g.to.y - g.from.y); return up > 0.7 * g.distance && g.distance > 0.02 ? ', one above the other' : ''; }
  /** Those still outside, in rows as seen from above, spread so that their names do not cover each other. */
  private waiting(W: number) {
    const all = (this.job.outside ?? []).flatMap((p, i) => (p && !this.fixed.has(i) ? [{ i, ...p, at: 0 }] : [])).sort((a, b) => a.z - b.z), rows: typeof all[] = [], half = (i: number) => this.name(i).length * 4 + 14; if (all.length < 2) return [];
    for (const q of all) { const row = rows.at(-1); if (row && row.length < 3 && /* On a small phone, no more than there is room for. */ row.reduce((t, p) => t + half(p.i) * 2, half(q.i) * 2) <= W - 8 && q.z - row[0].z < 12) row.push(q); else rows.push([q]); }
    for (const row of rows) { row.sort((a, b) => a.x - b.x); row.forEach((q, n) => { const p = row[n - 1]; q.at = Math.max(half(q.i) + 4, W / 2 + (q.x - this.job.zone.x) / 60 * W, p ? p.at + half(p.i) + half(q.i) : 0); }); for (let n = row.length - 1, end = W - 4; n >= 0; n--) { row[n].at = Math.min(row[n].at, end - half(row[n].i)); end = row[n].at - half(row[n].i); } }
    return rows;
  }
  /** The room it was last drawn for. */ private drawn = { w: 0, h: 0 };
  private draw() {
    const cv = this.cv, s = this.s!, r = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight, z = this.job.zone; if (!W) return; this.drawn = { w: W, h: H }; cv.width = Math.round(W * r); cv.height = Math.round(H * r); const g = cv.getContext('2d')!; g.setTransform(r, 0, 0, r, 0, 0);
    const rows = this.waiting(W), k = this.k = Math.min(W / (z.w + 3), (H - (rows.length ? 26 + rows.length * 22 : 0)) / (z.d + (rows.length ? 3.5 : 7))); this.ox = W / 2 - z.x * k; this.oy = 1.5 * k - (z.z - z.d / 2) * k; const X = (v: number) => this.ox + v * k, Y = (v: number) => this.oy + v * k;
    g.fillStyle = '#3a3e3c'; g.fillRect(0, 0, W, H); g.fillStyle = '#55595a'; g.fillRect(X(z.x - z.w / 2), Y(z.z - z.d / 2), z.w * k, z.d * k);
    g.strokeStyle = '#666b69'; g.lineWidth = 1; for (let m = 5; m < z.w; m += 5) { g.beginPath(); g.moveTo(X(z.x - z.w / 2 + m), Y(z.z - z.d / 2)); g.lineTo(X(z.x - z.w / 2 + m), Y(z.z + z.d / 2)); g.stroke(); } for (let m = 5; m < z.d; m += 5) { g.beginPath(); g.moveTo(X(z.x - z.w / 2), Y(z.z - z.d / 2 + m)); g.lineTo(X(z.x + z.w / 2), Y(z.z - z.d / 2 + m)); g.stroke(); }
    g.fillStyle = '#c9ced3'; for (const o of this.job.obstacles) if (o.lo === undefined) g.fillRect(X(o.x - o.w / 2), Y(o.z - o.d / 2), o.w * k, o.d * k); g.strokeStyle = WARN; g.lineWidth = 3; g.setLineDash([8, 6]); g.beginPath(); g.moveTo(X(z.x - z.w / 2), Y(z.z + z.d / 2)); g.lineTo(X(z.x + z.w / 2), Y(z.z + z.d / 2)); g.stroke(); g.setLineDash([]);
    g.font = `14px ${FONT}`; g.fillStyle = '#a9aca6'; g.textAlign = 'center'; g.fillText(rows.length ? 'Door. Waiting outside:' : 'Door', X(z.x), Y(z.z + z.d / 2) + 18);
    // Who stands where on the ramp, the nearest row first: it decides who can go in before whom.
    rows.forEach((row, n) => row.forEach(({ i, at }) => { const y = Y(z.z + z.d / 2) + 42 + n * 22; g.font = `700 13px ${FONT}`; const t = this.name(i), w = g.measureText(t).width; g.fillStyle = TINT[i % TINT.length]; g.beginPath(); g.arc(at - w / 2 - 4, y - 4, 5, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(t, at + 6, y); })); g.font = `14px ${FONT}`;
    for (const o of this.job.others ?? []) { const a = AIRCRAFT[o.type]; g.setLineDash([4, 3]); g.strokeStyle = '#d9dcd6'; g.lineWidth = 1; for (const p of patches(a)) { if (/gear|propeller/.test(p.name)) continue; g.beginPath(); p.pts.map(q => toWorld(q, o.pose)).forEach((q, j) => (j ? g.lineTo(X(q.x), Y(q.z)) : g.moveTo(X(q.x), Y(q.z)))); g.closePath(); g.stroke(); } g.setLineDash([]); g.font = `700 13px ${FONT}`; g.fillStyle = '#fff'; g.fillText(`${a.name.replace(/^\S+ /, '')} (goes out)`, X(o.pose.x), Y(o.pose.z) + 5); }
    // Low pieces first, so a high wing is drawn over what it covers.
    const all = s.planes.flatMap((a, i) => (s.poses[i] ? patches(a.spec).filter(p => !/gear|propeller/.test(p.name)).map(p => ({ i, p, pts: p.pts.map(q => toWorld(q, s.poses[i]!)) })) : [])).sort((a, b) => a.p.hi - b.p.hi);
    const bad = s.planes.map((_, i) => !!s.poses[i] && !s.fits(i));
    for (const { i, p, pts } of all) { const touch = bad[i], c = TINT[i % TINT.length]; g.beginPath(); pts.forEach((q, j) => (j ? g.lineTo(X(q.x), Y(q.z)) : g.moveTo(X(q.x), Y(q.z)))); g.closePath(); g.globalAlpha = p.lo > 2.2 ? 0.62 : 0.88; g.fillStyle = touch ? STOP : c; g.fill(); g.globalAlpha = 1; if (i === this.pick) { g.strokeStyle = '#fff'; g.lineWidth = 1; g.stroke(); } }
    // Beams overhead go over everything, with the height under them.
    for (const o of this.job.obstacles) if (o.name === 'low beam') { g.setLineDash([10, 5]); g.strokeStyle = STOP; g.lineWidth = 4; g.beginPath(); g.moveTo(X(o.x - o.w / 2), Y(o.z)); g.lineTo(X(o.x + o.w / 2), Y(o.z)); g.stroke(); g.setLineDash([]); if (o.w > 6) { g.font = `700 13px ${FONT}`; g.textAlign = 'left'; g.lineWidth = 4; g.strokeStyle = '#1b1d1c'; const t = `Beam, ${o.lo} m`, x = X(Math.max(o.x - o.w / 2, z.x - z.w / 2)) + 6, y = Y(o.z) - 7; g.strokeText(t, x, y); g.fillStyle = '#fff'; g.fillText(t, x, y); g.textAlign = 'center'; } }
    s.planes.forEach((a, i) => { const p = s.poses[i]; if (!p) return; const c = toWorld({ x: a.spec.wing.rootLeX - a.spec.wing.rootChord / 2, z: 0 }, p); g.font = `700 14px ${FONT}`; g.lineWidth = 4; g.strokeStyle = '#1b1d1c'; g.strokeText(this.name(i), X(c.x), Y(c.z) + 5); g.fillStyle = '#fff'; g.fillText(this.name(i), X(c.x), Y(c.z) + 5); });
    if (s.poses[this.pick] && !this.fixed.has(this.pick)) { const q = this.knob(this.pick); g.fillStyle = '#fff'; g.beginPath(); g.arc(X(q.x), Y(q.z), 9, 0, 7); g.fill(); g.fillStyle = '#1b1d1c'; g.beginPath(); g.arc(X(q.x), Y(q.z), 4, 0, 7); g.fill(); }
    const m = this.gaps[this.pick]; if (m && s.poses[this.pick]) { g.strokeStyle = m.distance < 0.4 ? STOP : m.distance < 1 ? WARN : '#fff'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(m.from.x), Y(m.from.z)); g.lineTo(X(m.to.x), Y(m.to.z)); g.stroke(); }
  }
}
