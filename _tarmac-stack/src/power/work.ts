import { VOLTS, type Procedure } from './procedure.ts';

/** The cards for work with the hands: one button to hold while something slides, and the panel of the generator. Makes its own markup. */
const CSS = `
.sheetlet{position:fixed;left:50%;transform:translateX(-50%);bottom:max(14px,env(safe-area-inset-bottom));width:min(420px,calc(100vw - 24px));background:color-mix(in srgb,var(--tar) 94%,transparent);border-radius:14px;padding:14px;display:grid;gap:12px;z-index:2;touch-action:none}
.sheetlet b{font-size:19px}.sheetlet p{margin:0;color:var(--dim);min-height:2.7em}.sheetlet p.bad{color:#ff9384}.sheetlet .hold{min-height:84px;font-size:20px;font-weight:700;background:var(--sign);color:#17150a;touch-action:none}.sheetlet .hold.held{background:#ffe07a}
.track{position:relative;height:26px;border-radius:6px;background:#3a3e3c;overflow:hidden}.track i{position:absolute;top:0;bottom:0}.track .good{background:#2f9e5b}.track .over{background:var(--stop)}.track .now{width:6px;margin-left:-3px;background:var(--ink)}
.volts{display:flex;align-items:center;gap:14px}.volts svg{width:132px;height:78px;flex:none}.volts strong{font-size:30px;font-variant-numeric:tabular-nums;display:block}.volts span{color:var(--dim)}.pair{display:grid;grid-template-columns:1fr 1fr;gap:8px}.pair button{min-height:64px;background:#3a3e3c;white-space:normal;line-height:1.2}.pair button.on{background:#2f7d4c}.pair button.go{background:var(--sign)!important}.sheetlet .shut{background:#3a3e3c}.sheetlet .shut.go{background:var(--sign)}
@media(max-height:560px) and (orientation:landscape){.sheetlet{left:auto;right:max(12px,env(safe-area-inset-right));transform:none;width:310px;gap:8px;padding:12px}.sheetlet p{min-height:2.7em;font-size:15px}.sheetlet .hold{min-height:64px}.pair button{min-height:48px}}`;
const el = <T extends HTMLElement>(html: string) => { const t = document.createElement('template'); t.innerHTML = html; return t.content.firstElementChild as T; };
let dressed = false; const dress = () => { if (dressed) return; dressed = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); };

/** One thing slid by holding a button. `good` and `over` are shares of the track. */
export class Slide {
  readonly root: HTMLElement; held = false; private keys = new AbortController(); private q = (s: string) => this.root.querySelector<HTMLElement>(s)!;
  constructor(o: { title: string; text: string; button: string; good: [number, number]; over: boolean }) {
    dress(); this.root = el(`<div class="sheetlet" role="group"><b></b><p role="status"></p><div class="track"><i class="good"></i><i class="over"></i><i class="now"></i></div><button class="hold"></button></div>`); this.q('b').textContent = o.title; this.q('p').textContent = o.text; const b = this.q('.hold'); b.textContent = o.button;
    this.q('.good').style.cssText = `left:${o.good[0] * 100}%;width:${(o.good[1] - o.good[0]) * 100}%`; this.q('.over').style.cssText = o.over ? `left:${o.good[1] * 100}%;right:0` : 'display:none'; document.body.append(this.root);
    const on = (v: boolean) => { this.held = v; b.classList.toggle('held', v); }, s = { signal: this.keys.signal }; b.addEventListener('pointerdown', e => { b.setPointerCapture(e.pointerId); on(true); }, s); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(t, () => on(false), s); b.addEventListener('contextmenu', e => e.preventDefault(), s);
    addEventListener('keydown', e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) on(true); } }, s); addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') on(false); }, s); addEventListener('blur', () => on(false), s);
  }
  set at(v: number) { this.q('.now').style.left = `${Math.min(1, Math.max(0, v)) * 100}%`; }
  say(t: string, bad = false) { const p = this.q('p'); if (p.textContent !== t) p.textContent = t; p.classList.toggle('bad', bad); }
  close() { this.keys.abort(); this.root.remove(); }
}

/** The generator's panel: engine, volts and the switch for the cable. */
export class Panel {
  readonly root: HTMLElement; private keys = new AbortController(); private q = <T extends HTMLElement = HTMLElement>(s: string) => this.root.querySelector<T>(s)!; private ac: boolean; private top: number;
  constructor(private p: Procedure, on: { generator(): void; power(): void; shut(): void }) {
    dress(); this.ac = p.nominal > 60; const top = this.top = this.ac ? 150 : 36, tick = (v: number, l: number) => { const a = Math.PI * (1 - v / top), c = Math.cos(a), s = Math.sin(a); return `M${66 + c * 54} ${68 - s * 54}L${66 + c * (54 - l)} ${68 - s * (54 - l)}`; }, arc = (a: number, b: number) => { const f = (v: number) => { const q = Math.PI * (1 - v / top); return `${66 + Math.cos(q) * 58} ${68 - Math.sin(q) * 58}`; }; return `M${f(a)}A58 58 0 0 1 ${f(b)}`; };
    this.root = el(`<div class="sheetlet" role="group" aria-label="Generator panel"><b>Generator</b><div class="volts"><svg viewBox="0 0 132 78" aria-hidden="true"><path d="${[0, 1, 2, 3, 4, 5, 6].map(k => tick(k * top / 6, 10)).join('')}" stroke="#f4f2ea" stroke-width="2"/><path d="${arc(p.nominal * 0.965, p.nominal * 1.03)}" stroke="#4fd17f" stroke-width="7" fill="none"/><path class="needle" d="M66 68L66 18" stroke="#ff5a45" stroke-width="3"/><circle cx="66" cy="68" r="5" fill="#f4f2ea"/></svg><div><strong></strong><span></span></div></div><div class="pair"><button class="gen"></button><button class="out"></button></div><button class="shut">Step back</button></div>`);
    document.body.append(this.root); const s = { signal: this.keys.signal }; this.q('.gen').addEventListener('click', on.generator, s); this.q('.out').addEventListener('click', on.power, s); this.q('.shut').addEventListener('click', on.shut, s); addEventListener('keydown', e => { if (e.repeat) return; if (e.code === 'KeyG') on.generator(); if (e.code === 'KeyP') on.power(); }, s); /* Before the menu hears of it. */ addEventListener('keydown', e => { if (e.code !== 'Escape' || e.repeat || !document.getElementById('sheet')?.hidden) return; e.stopImmediatePropagation(); on.shut(); }, { ...s, capture: true }); this.update('');
  }
  /** `hint` is which button comes next. */
  update(hint: 'gen' | 'out' | 'shut' | '') {
    const p = this.p, v = p.volts, set = (s: string, t: string) => { const e = this.q(s); if (e.textContent !== t) e.textContent = t; }; set('strong', `${v.toFixed(this.ac ? 0 : 1)} V`); set('.volts span', p.generator === 'off' ? 'Stopped' : p.generator === 'settling' ? 'Settling. Give it a moment.' : `Steady${this.ac ? ', 400 Hz' : ''}${p.output ? ', power on' : ''}`);
    this.root.querySelector<SVGElement>('.needle')!.setAttribute('transform', `rotate(${(v / this.top - 0.5) * 180} 66 68)`); set('.gen', p.generator === 'off' ? 'Start generator' : 'Stop generator'); set('.out', p.output ? 'Power off' : 'Power on'); this.q('.out').classList.toggle('on', p.output); this.q<HTMLButtonElement>('.out').disabled = p.generator === 'off'; for (const k of ['gen', 'out', 'shut'] as const) this.q(`.${k}`).classList.toggle('go', k === hint);
  }
  close() { this.keys.abort(); this.root.remove(); }
}
export { VOLTS };
