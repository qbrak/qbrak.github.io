import { clamp } from '../engine/math.ts';
import { OneHand, type Hand, type Kind, type Phase } from './signals.ts';

interface Pad { x: number; y: number; ux: number; uy: number }
const DOWN: Hand = { u: 0.2, v: -1, on: false };
/**
 * Two thumbs, two wands. Each side of the screen is one arm, seen from behind the marshaller: thumb high is hand high, thumb out is
 * arm out. With one finger (or a mouse) both wands move together, and going to one side holds that arm out.
 */
export class Pads {
  readonly left: Pad = { x: 0, y: 0, ux: 1, uy: 1 }; readonly right: Pad = { x: 0, y: 0, ux: 1, uy: 1 }; readonly solo: Pad = { x: 0, y: 0, ux: 1, uy: 1 };
  private at = new Map<number, { side: 'left' | 'right'; x: number; y: number; dx: number; dy: number; age: number }>(); private one = new OneHand(); private w = 1; private h = 1; private lifted = 9; private wasTwo = false; /** Set by touch, so a mouse never asks for a second thumb. */ touch = false;
  constructor(el: HTMLElement, wake: () => void) {
    const end = (e: PointerEvent) => { this.spare.delete(e.pointerId); if (!this.at.delete(e.pointerId)) return; this.lifted = 0; const n = this.spare.entries().next().value; if (n) { this.spare.delete(n[0]); this.land(n[0], n[1].x, n[1].y); } };
    el.addEventListener('pointerdown', e => { wake(); if (e.pointerType === 'touch') this.touch = true; const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; if (this.at.size > 1) this.spare.set(e.pointerId, { x, y }); else this.land(e.pointerId, x, y); try { el.setPointerCapture(e.pointerId); } catch { /* released already */ } e.preventDefault(); });
    el.addEventListener('pointermove', e => { const q = this.at.get(e.pointerId) ?? this.spare.get(e.pointerId); if (!q) return; const r = el.getBoundingClientRect(); q.x = e.clientX - r.left; q.y = e.clientY - r.top; });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) el.addEventListener(n, end); addEventListener('blur', () => this.clear());
    // iOS starts its own gestures from touch events unless they are refused here.
    for (const n of ['touchstart', 'touchmove'] as const) el.addEventListener(n, e => e.preventDefault(), { passive: false });
  }
  /** A finger that lands while two are down, kept for when one of them lifts. */ private spare = new Map<number, { x: number; y: number }>();
  private land(id: number, x: number, y: number) {
    let side: 'left' | 'right' = x < this.w / 2 ? 'left' : 'right'; if ([...this.at.values()].some(q => q.side === side)) side = side === 'left' ? 'right' : 'left';
    if (!this.at.size) { const s = this.solo; s.x = clamp(x, s.ux + 8, this.w - s.ux - 8); this.one.drop(); } this.meet(this[side], side === 'left' ? 0 : 1, x, y); this.at.set(id, { side, x, y, ...this.nudge(this[side], x, y), age: 0 });
  }
  /** A thumb that lands well outside its pad drags the pad along, so nobody has to aim. */
  private nudge(p: Pad, x: number, y: number) { const over = (d: number, u: number, a: number, b: number) => { const v = d / u; return v > b ? d - b * u : v < a ? d - a * u : 0; }; const k = p === this.left ? -1 : 1; return { dx: k * over((x - p.x) * k, p.ux, -0.35, 1.05), dy: -over(p.y - y, p.uy, -0.8, 1) }; }
  size(w: number, h: number) {
    this.w = w; this.h = h; const tall = h > w, ux = clamp(w * (tall ? 0.18 : 0.115), 62, 120), uy = clamp(h * (tall ? 0.115 : 0.27), 78, 120), y = tall ? h - uy * 1.2 - 62 : h - uy * 1.12 - 14, inset = Math.max(ux * 1.3, ux + 34);
    Object.assign(this.left, { x: inset, y, ux, uy }); Object.assign(this.right, { x: w - inset, y, ux, uy }); Object.assign(this.solo, { x: w / 2, y, ux: clamp(w * 0.2, 76, 130), uy }); this.home = [{ x: inset, y }, { x: w - inset, y }]; this.clear();
  }
  get count() { return this.at.size; }
  clear() { this.at.clear(); this.spare.clear(); this.wasTwo = false; }
  /** Steering with one finger rather than two thumbs. */ single = false;
  read(dt: number, phase: Phase): [Hand, Hand] {
    this.lifted += dt; for (const q of this.at.values()) q.age += dt; const all = [...this.at.values()]; if (all.length === 2) { this.wasTwo = true; this.single = false; } else if (all.length && !this.wasTwo && all[0].age > 0.7) this.single = true;
    if (!all.length) { const back = 1 - Math.exp(-dt / 0.25); [this.left, this.right].forEach((p, i) => { p.x += (this.home[i].x - p.x) * back; p.y += (this.home[i].y - p.y) * back; }); this.wasTwo = false; return [{ ...DOWN }, { ...DOWN }]; }
    const hand = (q: (typeof all)[0]): Hand => { const p = this[q.side], k = q.side === 'left' ? -1 : 1; return { u: clamp((q.x - q.dx - p.x) * k / p.ux, -0.75, 1), v: clamp((p.y - q.y + q.dy) / p.uy, -1, 1), on: true }; };
    if (all.length === 2) { const l = all.find(q => q.side === 'left')!, r = all.find(q => q.side === 'right')!; return [hand(l), hand(r)]; }
    // One thumb. Right after the other one lifts, or just after landing, wait for its partner before reading it as a solo finger.
    const q = all[0]; if (this.touch && (this.wasTwo || q.age < 0.12)) { const h = hand(q); return q.side === 'left' ? [h, { ...DOWN }] : [{ ...DOWN }, h]; }
    if (phase === 'stopped' || phase === 'braked') { const h = hand(q); if (phase === 'braked' || h.v < 0.9) return q.side === 'left' ? [h, { ...DOWN }] : [{ ...DOWN }, h]; }
    const p = this.solo; return this.one.hands(clamp((q.x - p.x) / p.ux, -1, 1), clamp((p.y - q.y) / p.uy, -1, 1), phase, dt);
  }
  private rings: { i: number; age: number; k: number }[] = []; /** An arm has turned at the end of a swing. */ pulse(i: number, k: number) { if (this.rings.length < 6) this.rings.push({ i, age: 0, k }); }
  /** Where the thumbs belong for the sign asked for, so that a thumb that lands near there need not aim. */ private aim: { kind: Kind; hands: [Hand, Hand] } | null = null;
  private home = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  /** The pad moves under a thumb that lands close to its ring. One that lands farther off means something else. */
  private meet(p: Pad, i: number, x: number, y: number) {
    const a = this.aim, h = a?.hands[i]; if (!h?.on) return; const k = i ? 1 : -1, up = a!.kind === 'gate' || a!.kind === 'stop', beat = h.u < 0.5 && !up, v = !beat ? h.v : a!.kind === 'slow' ? -0.5 : 0.3, dx = x - (p.x + k * h.u * p.ux), dy = up ? 0 : y - (p.y - v * p.uy); if (Math.hypot(dx, dy) > 70) return;
    const b = this.home[i]; p.x = clamp(p.x + dx, b.x - 34, b.x + 34); p.y = clamp(p.y + dy, b.y - 40, b.y + 30);
  }
  /** What the thumbs should do: a ring for each, the track it moves along, and a word where one stays put. */
  draw(g: CanvasRenderingContext2D, ghost: [Hand, Hand] | null, now: [Hand, Hand], kind: Kind | null, dt = 1 / 60) {
    this.aim = ghost && kind ? { kind, hands: ghost } : null; g.lineCap = 'round';
    this.rings = this.rings.filter(q => (q.age += dt) < 0.35); const ring = (i: number, x: number, y: number) => { for (const q of this.rings) if (q.i === i) { const t = q.age / 0.35; g.strokeStyle = `rgba(255,${Math.round(120 + 80 * q.k)},60,${(1 - t) * (0.35 + 0.45 * q.k)})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 14 + t * (16 + 22 * q.k), 0, 7); g.stroke(); } };
    const line = (x0: number, y0: number, x1: number, y1: number, both: boolean) => { const a = Math.atan2(y1 - y0, x1 - x0), tip = (x: number, y: number, b: number) => { g.moveTo(x - 13 * Math.cos(b - 0.6), y - 13 * Math.sin(b - 0.6)); g.lineTo(x, y); g.lineTo(x - 13 * Math.cos(b + 0.6), y - 13 * Math.sin(b + 0.6)); }; for (const [c, w] of [['rgba(20,24,28,.55)', 9], ['#ffc41e', 4.5]] as const) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); tip(x1, y1, a); if (both) tip(x0, y0, a + Math.PI); g.stroke(); } };
    const thumb = (x: number, y: number, word = '') => { g.fillStyle = 'rgba(255,196,30,.35)'; g.beginPath(); g.arc(x, y, 30, 0, 7); g.fill(); g.strokeStyle = '#ffc41e'; g.lineWidth = 3.5; g.stroke(); if (word) { g.font = '700 16px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = 'rgba(20,24,28,.7)'; g.strokeText(word, x, y); g.fillStyle = '#fff'; g.fillText(word, x, y); } };
    /** The track of a moving thumb, from the foot of the pad (x, y) with its sizes. */
    const track = (x: number, y: number, ux: number, uy: number, k: number) => { if (kind === 'gate' || kind === 'stop') line(x, y + 0.2 * uy, x, y - uy, false); else if (kind === 'slow') line(x, y + 0.85 * uy, x, y + 0.15 * uy, true); else if (kind === 'cut') line(x - k * 0.6 * ux, y - 0.42 * uy, x + k * 0.55 * ux, y - 0.42 * uy, true); else line(x, y + 0.12 * uy, x, y - 0.72 * uy, true); };
    if (this.single) {
      const p = this.solo; if (ghost) { const [l, r] = ghost, side = kind === 'left' ? 0.85 : kind === 'right' ? -0.85 : 0, x = p.x + side * p.ux, still = kind === 'brakes', v = kind === 'left' ? l.v : r.v; if (!still) track(x, p.y, p.ux, p.uy, 1); thumb(x + (kind === 'cut' ? r.u * p.ux : 0), p.y - v * p.uy, still ? 'hold' : ''); }
      const q = [...this.at.values()][0]; if (q) { ring(0, q.x, q.y); ring(1, q.x, q.y); g.fillStyle = 'rgba(255,92,32,.95)'; g.beginPath(); g.arc(q.x, q.y, 9, 0, 7); g.fill(); } return;
    }
    for (const [side, i] of [['left', 0], ['right', 1]] as const) {
      const p = this[side], k = side === 'left' ? -1 : 1, at = (h: Hand) => [p.x + k * h.u * p.ux, p.y - h.v * p.uy] as const, used = now[i].on, h = ghost?.[i];
      if (h?.on) { const still = kind === 'brakes' || h.u > 0.8 && (kind === 'left' || kind === 'right'), [x, y] = at(h); if (!still) track(kind === 'slow' ? x : p.x, p.y, p.ux, p.uy, k); thumb(x, y, still ? 'hold' : ''); }
      else if (!ghost) { g.strokeStyle = `rgba(255,255,255,${used ? 0.4 : 0.25})`; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y - p.uy); g.lineTo(p.x, p.y + p.uy * 0.85); g.moveTo(p.x, p.y); g.lineTo(p.x + k * p.ux, p.y); g.stroke(); }
      if (used) { const [x, y] = at(now[i]); ring(i, x, y); g.fillStyle = 'rgba(255,92,32,.95)'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
    }
  }
}

/** A little figure making a signal, seen from behind, as the player sees the marshaller. */
export function stick(g: CanvasRenderingContext2D, [l, r]: [Hand, Hand], x: number, y: number, s: number, ink: string) {
  g.lineCap = g.lineJoin = 'round'; g.strokeStyle = ink; g.fillStyle = ink; g.lineWidth = s * 0.075; g.beginPath(); g.arc(x, y - s * 0.42, s * 0.1, 0, 7); g.fill();
  g.beginPath(); g.moveTo(x, y - s * 0.26); g.lineTo(x, y + s * 0.12); g.moveTo(x - s * 0.11, y + s * 0.5); g.lineTo(x, y + s * 0.12); g.lineTo(x + s * 0.11, y + s * 0.5); g.moveTo(x - s * 0.13, y - s * 0.24); g.lineTo(x + s * 0.13, y - s * 0.24); g.stroke();
  for (const [h, k] of [[l, -1], [r, 1]] as const) {
    const sx = x + k * s * 0.13, sy = y - s * 0.24, hx = sx + k * s * (h.on ? 0.05 + 0.3 * h.u : 0.06), hy = sy - s * (h.on ? 0.34 * h.v - 0.04 * (1 - Math.abs(h.v)) : -0.34), dx = hx - sx, dy = hy - sy, d = Math.hypot(dx, dy) || 1, bend = Math.sqrt(Math.max(0, 0.175 ** 2 - (d / s / 2) ** 2)) * s, ex = (sx + hx) / 2 + k * Math.abs(dy / d) * bend, ey = (sy + hy) / 2 + Math.abs(dx / d) * bend;
    g.strokeStyle = ink; g.lineWidth = s * 0.06; g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.lineTo(hx, hy); g.stroke();
    let wx = k * h.u, wy = -1; if (h.on) { if (h.v < -0.2) { wx = k * 0.8; wy = 0.5; } else if (h.u > 0.5) { wx = k * h.u; wy = -h.v * 1.1; } else if (h.v > 0.8) wx = k * (h.u - 0.12) * 4; } else { wx = k * 0.1; wy = 1; } const m = Math.hypot(wx, wy) || 1; g.strokeStyle = '#ff5c20'; g.lineWidth = s * 0.075; g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + wx / m * s * 0.2, hy + wy / m * s * 0.2); g.stroke();
  }
}
