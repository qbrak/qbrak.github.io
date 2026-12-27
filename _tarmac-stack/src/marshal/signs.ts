import { stick } from './pads.ts';
import { perform, type Hand, type Kind } from './signals.ts';

/** What the arms say, in the words of the person waving. */
export const SAYS: Record<Kind, string> = { none: '', gate: 'Over here', ahead: 'Come closer', left: 'Turn →', right: '← Turn', slow: 'Slow down', closing: 'Stop', stop: 'Stop', estop: 'Stop right now', brakes: 'Set the brakes', cut: 'Engine off' };
/** What the pilot does about it. */
export const DOES: Record<Kind, string> = { none: '', gate: 'Sees you', ahead: 'Rolling to you', left: 'Turning →', right: '← Turning', slow: 'Slowing down', closing: 'Stopping', stop: 'Stopping', estop: 'Stopping hard', brakes: 'Setting the brakes', cut: 'Engine off' };
type How = [Kind, string, two: string, one: string, keys: string];
const ALL: How[] = [
  ['ahead', 'Come closer', 'Both thumbs up and down', 'Finger up and down in the middle', 'Hold W'],
  ['left', 'Turn', 'One thumb out to that side, the other up and down', 'Finger to that side, up and down', 'Hold A or D'],
  ['stop', 'Stop', 'Both thumbs to the top', 'Finger to the top', 'Hold Space'],
  ['slow', 'Slow down', 'Both thumbs low, small moves', 'Finger low, small moves', 'Hold S'],
  ['brakes', 'Set the brakes', 'Lift one thumb, hold the other still in its ring', 'Hold still in the middle', 'Hold B'],
  ['cut', 'Engine off', 'Slide one thumb from side to side', 'Slide from side to side', 'Hold E'],
];
const SEEN = 'tarmac-wands'; export const met = () => { try { return !!localStorage.getItem(SEEN); } catch { return false; } };
export const SHEET_CSS = `.msh .signs{inset:0;margin:auto;width:min(420px,calc(100% - 24px));height:fit-content;max-height:calc(100% - var(--st) - var(--sb) - 16px);overflow:auto;pointer-events:auto;z-index:3;--face:var(--cream);--line:var(--green);color:var(--ink);padding:18px 18px 16px;box-sizing:border-box}
.msh .signs h2{font-size:24px;margin:0 0 4px;line-height:1.15}.msh .signs p{margin:0 0 8px;font-weight:400}.msh .signs li{display:flex;align-items:center;gap:12px;font-weight:400;font-size:15px}.msh .signs ul{list-style:none;margin:0 0 12px;padding:0}.msh .signs b{display:block;font-size:17px}.msh .signs canvas{position:static;flex:none;width:72px;height:78px;pointer-events:none}.msh .signs.all canvas{width:58px;height:62px}.msh .signs button{width:100%;min-height:48px}
body:has(.msh.reading) #shiftradio{visibility:hidden}
.msh .help{position:absolute;left:calc(var(--sl) + var(--edge));bottom:max(10px,var(--sb));pointer-events:auto;min-height:44px}.msh.shut .help,.msh.reading>:not(.signs){visibility:hidden}
@media(max-height:480px){.msh .signs{width:min(680px,calc(100% - 24px));padding:12px 16px}.msh .signs ul{display:grid;grid-template-columns:repeat(3,1fr);gap:0 10px;margin-bottom:6px}.msh .signs canvas,.msh .signs.all canvas{width:46px;height:50px}.msh .signs li{gap:6px;font-size:14px;line-height:1.15}.msh .signs button{min-height:44px}}`;

/** The signs with little moving figures. It comes up by itself before the first aircraft anybody waves in, and from the button after that. */
export class Signs {
  private figures: { g: CanvasRenderingContext2D; k: Kind }[] = []; private readonly box = document.createElement('div');
  constructor(root: HTMLElement, first: boolean, way: 0 | 1 | 2, plane: string, done: () => void) {
    const d = this.box, add = <K extends keyof HTMLElementTagNameMap>(to: HTMLElement, tag: K, text = '') => { const e = document.createElement(tag); e.textContent = text; to.append(e); return e; }; d.className = first ? 'signs' : 'signs all'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'How to wave it in');
    add(d, 'h2', first ? `Wave the ${plane} in` : 'What your arms say'); add(d, 'p', ['Your thumbs are the two arms. The pilot does what your arms say.', 'Your finger moves both arms. The pilot does what they say.', 'The keys move your arms. The pilot does what they say.'][way]);
    const ul = add(d, 'ul'); for (const [k, name, ...how] of first ? ALL.slice(0, 3) : ALL) { const li = add(ul, 'li'), c = add(li, 'canvas'), t = add(li, 'span'); c.width = 144; c.height = 156; add(t, 'b', name); t.append(how[way]); this.figures.push({ g: c.getContext('2d')!, k }); }
    if (first) add(d, 'p', 'You are told which sign to give, and when.'); const b = add(d, 'button', first ? 'I’m ready' : 'Back to it'); b.className = 'go'; b.onclick = () => { try { localStorage.setItem(SEEN, '1'); } catch { /* private mode */ } done(); }; root.classList.add('reading'); root.append(d); b.focus({ preventScroll: true });
  }
  draw(t: number) { for (const { g, k } of this.figures) { g.clearRect(0, 0, 144, 156); stick(g, lesson(k, t), 72, 84, 122, '#1b2320'); } }
  close() { this.box.parentElement?.classList.remove('reading'); this.box.remove(); }
}
/** The next sign as two thumbs should make it, over and over. */
export function lesson(k: Kind, t: number): [Hand, Hand] {
  if (k !== 'gate' && k !== 'stop') return perform(k, t, 0.15); const a = Math.min(1, (t % 1.7) / 0.6), v = -0.2 + 1.18 * a * a * (3 - 2 * a), p: Hand = { u: 0.1 * a, v, on: true }; return [p, { ...p }];
}
