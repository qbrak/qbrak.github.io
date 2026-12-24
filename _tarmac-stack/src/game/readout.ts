import type { TowScene } from '../render/scene.ts';

declare const BUILD: string;
/** A small box of numbers about drawing speed, for a screenshot. Hidden until it is asked for: three quick taps on the game's name in the menu, or the F key. */
export class Readout {
  private box: HTMLElement | null = null; private last = 0; private gaps: number[] = []; private work: number[] = []; private draw: number[] = []; private shown = 0; private most = { calls: 0, tris: 0 }; private taps: number[] = [];
  constructor(title: HTMLElement) { title.addEventListener('click', () => { const t = performance.now(); this.taps = [...this.taps.filter(q => t - q < 1200), t]; if (this.taps.length >= 3) { this.taps = []; this.toggle(); } }); }
  toggle() {
    if (this.box) { this.box.remove(); this.box = null; return; }
    const b = this.box = document.createElement('div'); b.id = 'readout'; b.style.cssText = 'position:fixed;left:50%;top:38%;transform:translateX(-50%);z-index:50;background:rgba(0,0,0,.72);color:#fff;font:12px/1.45 ui-monospace,Menlo,monospace;padding:8px 10px;border-radius:6px;pointer-events:none;white-space:pre'; document.body.append(b); this.gaps = []; this.work = []; this.draw = []; this.last = 0; b.textContent = 'Measuring';
  }
  /** Call once a frame, with the time that the whole frame took to prepare. */
  frame(now: number, spent: number, s: TowScene, what: string) {
    if (!this.box) return; const f = s.facts; if (this.last && now - this.last < 2000) this.gaps.push(now - this.last); this.last = now; this.work.push(spent - s.cost); this.draw.push(s.cost); for (const a of [this.gaps, this.work, this.draw]) if (a.length > 300) a.shift(); this.most.calls = Math.max(this.most.calls, f.calls); this.most.tris = Math.max(this.most.tris, f.tris);
    if (now - this.shown < 500 || !this.gaps.length) return; this.shown = now; const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length, top = (a: number[]) => Math.max(...a), g = this.gaps, slow = g.filter(x => x > 25).length;
    this.box.textContent = [`${Math.round(1000 / mean(g))} frames a second`, `frame ${mean(g).toFixed(1)} ms, worst ${Math.round(top(g))}, slow ${slow} of ${g.length}`, `game ${mean(this.work).toFixed(1)} ms, worst ${Math.round(top(this.work))}`, `draw ${mean(this.draw).toFixed(1)} ms, worst ${Math.round(top(this.draw))}`, `picture ${f.w} x ${f.h}, ${f.ratio.toFixed(2)} a point, ${['low', 'medium', 'high'][f.level]}`, `pieces ${this.most.calls}, triangles ${Math.round(this.most.tris / 1000)}k`, `textures ${f.textures}, shapes ${f.shapes}, shaders ${f.programs}`, `${what}, ${f.view}, ${f.look}`, `screen ${innerWidth} x ${innerHeight} at ${devicePixelRatio}`, `version ${BUILD}`].join('\n'); this.most = { calls: 0, tris: 0 };
  }
}
