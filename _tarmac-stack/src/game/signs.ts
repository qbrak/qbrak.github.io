import type { TowScene } from '../render/scene.ts';
import type { Signal, Walker } from './walkers.ts';

/** Frame, text on it, and the ground behind the person. */
const COL: Record<Signal, [string, string, string]> = { idle: ['#5b615f', '#fff', '#8d9694'], clear: ['#2f9e5b', '#fff', '#9fc4ad'], slow: ['#ffc62b', '#17150a', '#5f5a48'], stop: ['#e0301e', '#fff', '#f3d9d3'] };
const NAME = { wing: 'Wing', tail: 'Tail', body: 'Body', 'nose wheel': 'Nose', tug: 'Tug', ice: 'Ice' };
export interface Inset { who: number; x: number; y: number; w: number; h: number; ground: string }

/** A window on each walker at the edge of the screen, on the side where that person stands. */
export class Signs {
  private box = document.getElementById('signs')!; private tags = [0, 1].map(() => { const d = document.createElement('div'), text = document.createElement('span'); d.append(text); this.box.append(d); return { d, text, was: '', size: 1 }; });
  private spot = { /** How much higher the right window sits, above the gear and the brake. */ lift: 0, bottom: 0, left: 0, right: 0, w: 0, h: 0 }; private measured = -1e9; private first = 0; /** How far the left window stands higher now, to keep clear of somebody's words. */ private rise = 0; /** Upper edge of the higher window, so that nothing else is put in front of them. */ get top() { return this.box.hidden || !this.spot.w ? Infinity : this.spot.bottom - this.spot.h - Math.max(this.spot.lift, this.rise); }
  show(on: boolean) { this.box.hidden = !on; }
  /** The bottom corners of the part of the picture that no control covers. */
  private measure() {
    const r = (id: string) => document.getElementById(id)!.getBoundingClientRect(), mid = r('mid'), acts = r('left');
    // A phone held sideways and a computer keep their controls in the two bottom corners. Everything else has them right across.
    const corners = Math.max(acts.right, r('steer').right) < innerWidth / 2;
    if (corners) {
      const right = ['gear', 'brake', 'keys'].map(r).filter(q => q.width && q.left > innerWidth / 2).map(q => q.left);
      const w = innerHeight > 560 ? 112 : 88; this.spot = { lift: 0, bottom: innerHeight - 40, left: Math.max(acts.right, r('steer').right) + 12, right: Math.min(innerWidth, ...right) - 12, w, h: Math.round(w * 1.34) }; return;
    }
    const low = acts.top, w = innerWidth < 360 ? 62 : innerWidth > 700 ? 104 : 74;
    this.spot = { lift: low - r('gear').top, bottom: low - 34, left: 10, right: innerWidth - 10, w, h: Math.min(w * 1.36, low - mid.top - 190) };
  }
  /** `voice` is the upper edge of the card with somebody's words, Infinity without one. */
  draw(ws: readonly Walker[], scene: TowScene, on: boolean, voice = Infinity): Inset[] {
    const now = performance.now(); if (now - this.measured > 400) { this.measured = now; this.measure(); } const s = this.spot, out: Inset[] = []; if (!on) { this.box.hidden = true; return out; } this.box.hidden = false;
    const need = Math.max(0, s.bottom - voice + 8); this.rise += (need - this.rise) * 0.2; if (Math.abs(need - this.rise) < 0.5) this.rise = need;
    // Who is on the left of the picture. A small lead is not enough to swap them.
    const [a, b] = ws.map(w => scene.across(w)); if (a < b - 1) this.first = 0; else if (b < a - 1) this.first = 1;
    ws.forEach((w, i) => {
      const t = this.tags[i], key = w.signal + w.why, [line, ink, ground] = COL[w.signal]; if (key !== t.was) { t.was = key; t.d.style.setProperty('--c', line); t.d.style.setProperty('--on', ink); t.text.textContent = w.why ? NAME[w.why] : ''; }
      t.size += ((w.signal === 'stop' ? 1.28 : w.signal === 'slow' ? 1.12 : 1) - t.size) * 0.3; const W = Math.round(s.w * t.size), h = Math.round(s.h * t.size), x = Math.round(i === this.first ? s.left : s.right - W), y = Math.round(s.bottom - h - (i === this.first ? this.rise : s.lift));
      t.d.style.width = `${W}px`; t.d.style.height = `${h}px`; t.d.style.transform = `translate(${x}px,${y}px)`; out.push({ who: i, x: x + 2, y: y + 2, w: W - 4, h: h - 4, ground });
    }); return out;
  }
}
