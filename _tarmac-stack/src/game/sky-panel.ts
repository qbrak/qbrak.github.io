import { AIR, EXTRAS, type Kind, type Season } from '../render/air.ts';
import { sunAt, type Kept, type Weather } from '../render/weather.ts';

/** The Sky button and its panel: jump to any season, weather and hour, and the settings that go with them. Makes its own markup. */
const SEASON: [Season, string][] = [['winter', 'Winter'], ['spring', 'Spring'], ['summer', 'Summer'], ['autumn', 'Autumn']];
const KIND: [Kind, string][] = [['clear', 'Clear'], ['fair', 'Broken cloud'], ['overcast', 'Overcast'], ['rain', 'Rain'], ['storm', 'Thunderstorm'], ['fog', 'Fog'], ['flurries', 'Flurries'], ['snow', 'Snow'], ['blizzard', 'Blizzard'], ['smoke', 'Wildfire smoke'], ...(EXTRAS.dust ? [['dust', 'Blowing dust'] as [Kind, string]] : [])];
const NAME = Object.fromEntries(KIND) as Record<Kind, string>, MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const CSS = `#skygo{transition:opacity .3s,visibility .3s}@media(max-width:600px),(max-height:560px){#skygo.gone{opacity:0;visibility:hidden}}#tools #skygo{padding:0 4px;font-size:12px;letter-spacing:-.01em;line-height:1.2;white-space:pre;text-align:center}#skybox{position:fixed;left:0;right:0;bottom:0;background:color-mix(in srgb,var(--tar) 94%,transparent);border-radius:14px 14px 0 0;padding:12px 14px calc(12px + env(safe-area-inset-bottom));display:grid;gap:10px;touch-action:pan-y;max-height:62vh;overflow:auto;z-index:1}
#skybox header{display:flex;justify-content:space-between;align-items:center;gap:10px}#skynow{display:grid}#skynow b{font-size:18px}#skynow span{font-size:14px;color:var(--dim)}#skybox button{background:#3a3e3c;font-size:14px;padding:0 10px}#skybox button[aria-pressed=true]{background:var(--ink);color:#1b1d1c}#skybox #skydone{background:var(--sign);color:#17150a;font-weight:700;font-size:16px;padding:0 16px}
.skyrow{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.skykinds{display:flex;flex-wrap:wrap;gap:6px}.skykinds button{flex:1 0 auto}#skybox input[type=range]{width:100%;accent-color:var(--sign);min-height:30px;margin:0;display:block}#skybox label.tick{font-size:14px}
.sky #top,.sky #tools,.sky #acts,.sky #gears,.sky #brake,.sky .pad,.sky #glance,.sky #gap,.sky #keys,.sky #toast{visibility:hidden}
@media(min-width:800px) and (min-height:561px){#skybox{left:auto;right:12px;bottom:12px;width:400px;border-radius:14px}}@media(max-height:560px){#skybox{left:auto;width:min(380px,52vw);top:0;max-height:none;border-radius:14px 0 0 14px;padding:10px 12px;gap:7px;align-content:start}#skybox button{min-height:38px}}`;
const date = (day: number) => { let d = day, m = 0; while (d > DAYS[m]) d -= DAYS[m++]; return `${MONTHS[m]} ${d}`; };
const clock = (h: number) => { const t = Math.floor(h * 60 + 0.01), q = Math.floor(t / 60) % 24; return `${q % 12 || 12}:${String(t % 60).padStart(2, '0')} ${q < 12 ? 'AM' : 'PM'}`; };
const COMPASS = ['north', 'northwest', 'west', 'southwest', 'south', 'southeast', 'east', 'northeast'];
export interface SkyHost { weather: Weather; /** Not in the middle of setting up a job, which ends by letting play go on. */ ready: () => boolean; /** The sky was changed by hand. */ changed: () => void; /** The panel opened or closed. */ shown: (on: boolean) => void; /** Where the open panel stands on the page. */ moved: (r: DOMRect) => void }

export class SkyPanel {
  private go = document.createElement('button'); private box = document.createElement('div'); private kept = 0; private rolls = false; private get w() { return this.host.weather; }
  constructor(private host: SkyHost, before: HTMLElement) {
    const style = document.createElement('style'); style.textContent = CSS; document.head.append(style); this.go.id = 'skygo'; this.go.title = 'Time, weather and season'; before.before(this.go); this.go.onclick = () => { if (host.ready()) this.open(true); };
    const row = (cls: string, list: [string, string, () => void][]) => { const d = document.createElement('div'); d.className = cls; for (const [k, name, f] of list) { const b = document.createElement('button'); b.textContent = name; b.dataset.k = k; b.onclick = f; d.append(b); } return d; };
    const b = this.box; b.id = 'skybox'; b.hidden = true; b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'Time, weather and season'); b.innerHTML = '<header><div id="skynow"><b></b><span></span></div><button id="skydone">Done</button></header>';
    const slide = document.createElement('input'); slide.type = 'range'; slide.min = '0'; slide.max = '1435'; slide.step = '5'; slide.id = 'skyhour'; slide.setAttribute('aria-label', 'Time of day'); slide.oninput = () => { this.w.time(+slide.value / 60); this.host.changed(); this.tick(); }; slide.onchange = () => this.did();
    const at = (f: () => number) => () => { this.w.time(f()); this.did(); }, roll = document.createElement('label'); roll.className = 'tick'; roll.innerHTML = 'Let new weather roll in slowly<input id="skyroll" type="checkbox">';
    b.append(row('skyrow', SEASON.map(([k, n]) => [k, n, () => { this.w.season(k); this.did(); }])), row('skykinds', KIND.map(([k, n]) => [k, n, () => { if (this.rolls) this.w.bring(k, 40); else this.w.jump(k); this.did(!this.rolls); }])), roll, slide, row('skyrow', [['dawn', 'Sunrise', at(() => sunAt(AIR.day, -1.2, false))], ['noon', 'Noon', at(() => 13)], ['dusk', 'Sunset', at(() => sunAt(AIR.day, -1.2, true))], ['night', 'Night', at(() => 23)]]));
    document.body.append(b); b.querySelector<HTMLInputElement>('#skyroll')!.onchange = e => { this.rolls = (e.target as HTMLInputElement).checked; }; b.querySelector<HTMLButtonElement>('#skydone')!.onclick = () => this.open(false);
    addEventListener('resize', () => { if (this.shown) this.host.moved(b.getBoundingClientRect()); });
    addEventListener('keydown', e => { if (e.code === 'Escape' && !b.hidden) { e.stopImmediatePropagation(); this.open(false); } }, { capture: true });
    try { const k = JSON.parse(localStorage.getItem('tarmac-sky') ?? 'null') as Kept | null; if (k) this.w.load(k); } catch { /* private mode, or an old note */ }
  }
  get shown() { return !this.box.hidden; }
  open(on: boolean) { this.box.hidden = !on; document.body.classList.toggle('sky', on); this.host.shown(on); this.tick(); if (on) this.host.moved(this.box.getBoundingClientRect()); if (on) this.box.querySelector<HTMLElement>('#skydone')!.focus({ preventScroll: true }); }
  private did(now = true) { if (now) this.host.changed(); this.tick(); this.keep(true); }
  private rolled = -1e4;
  /** On a phone the clock gives up its place while the tug moves, and comes back a moment after it stops. */
  roll(speed: number) { const t = performance.now(); if (Math.abs(speed) > 0.05) this.rolled = t; this.go.classList.toggle('gone', t - this.rolled < 1500 && !this.shown); }
  /** Refresh the words, a few times a second. */
  tick() {
    const a = AIR, f = `${Math.round(a.temp * 1.8 + 32)}°F`, next = this.w.coming; this.go.textContent = `${clock(a.hour)}\n${f}`; this.keep(false); if (this.box.hidden) return; const from = COMPASS[Math.round(((Math.atan2(-a.windX, -a.windZ) * 180 / Math.PI + 360) % 360) / 45) % 8], b = this.box;
    b.querySelector('#skynow b')!.textContent = `${date(a.day)}, ${clock(a.hour)}`; b.querySelector('#skynow span')!.textContent = `${NAME[a.kind]}${next && next !== a.kind ? `, ${NAME[next].toLowerCase()} coming` : ''}. ${f}, wind ${Math.round(a.wind * 2.237)} mph from the ${from}`;
    for (const q of b.querySelectorAll<HTMLButtonElement>('button[data-k]')) if (SEASON.some(s => s[0] === q.dataset.k) || KIND.some(s => s[0] === q.dataset.k)) q.setAttribute('aria-pressed', String(q.dataset.k === a.season || q.dataset.k === (next ?? a.kind)));
    const s = b.querySelector<HTMLInputElement>('#skyhour')!; if (document.activeElement !== s || !s.matches(':active')) s.value = String(Math.round(a.hour * 12) * 5);
  }
  private keep(now: boolean) { const t = performance.now(); if (!now && t - this.kept < 5000) return; this.kept = t; try { localStorage.setItem('tarmac-sky', JSON.stringify(this.w.save())); } catch { /* private mode */ } }
}
