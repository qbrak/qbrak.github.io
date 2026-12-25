import type { BodyName } from './asset.ts';
import { look, type Look, type Outfit, type Pattern } from './crowd.ts';
import type { Clip } from './shape.ts';

/** Somebody with a ticket. `with` is the number of the group they travel in, `lane` how far beside the others they like to walk. */
export interface Passenger { look: Look; /** On the flat, on the steps going down and going up, and when they stand. */ walk: Clip; down: Clip; up: Clip; wait: Clip; /** Metres a second. */ pace: number; steps: number; lane: number; with: number; child: boolean }
/** A small random number maker, so that the same flight always has the same people. */ function dice(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const TOPS = ['#f2f0ea', '#2b2d33', '#3c5a80', '#8f2f35', '#5d7f5f', '#c9a14a', '#6f747c', '#9fbfd6', '#d58b94', '#1f3a55', '#b5562f', '#d9d2bf', '#3f7f86', '#6a4a72', '#e4e6e8', '#7d8f4a'], DENIM = ['#33476a', '#25324a', '#5a7396', '#40506b'], LEGS = [...DENIM, ...DENIM, '#2a2b2f', '#8b7a5e', '#bfae8c', '#4b4f45', '#54565b'], BAGS = ['#22252a', '#26364f', '#7a2b2e', '#4c5a48', '#6b6f75', '#8a5a34', '#2f6d78', '#b0475a', '#1c1d20', '#c4a24c'];
/** What each body is like: bodies with white hair stay old. `beard` keeps the colour of the hair near to that of the stubble. */
const KIND: Record<BodyName, { hair: string[]; old: number; often: number; man: boolean; capped?: boolean; glasses?: number; skin: [number, number]; long?: boolean }> = {
  marlene: { hair: ['#8e8478', '#6b4a30', '#a47c4a', '#4a3428', '#b8aea2'], old: 0.4, often: 1, man: false, skin: [0.72, 1.04], long: true }, dot: { hair: ['#c4beb8', '#b0a89e', '#8f7f70', '#d6d2cc'], old: 1, often: 0.7, man: false, glasses: 0.7, skin: [0.85, 1.02] }, walt: { hair: ['#aaa8a4', '#8f8a84'], old: 1, often: 0.6, man: true, capped: true, skin: [0.8, 1.02] },
  lou: { hair: ['#221b18', '#1a1614', '#3a2620'], old: 0.2, often: 1, man: false, glasses: 0.4, skin: [0.8, 1.25] }, cody: { hair: ['#8a5a34', '#5b3d28', '#2c211b', '#b08a52'], old: 0, often: 1, man: true, skin: [0.68, 1.02] }, roz: { hair: ['#2c1e18', '#5a3a26', '#8a6236', '#1f1917'], old: 0.1, often: 1.2, man: false, skin: [0.62, 1.06] },
  vance: { hair: ['#705c4e', '#3a2d25', '#8c8378', '#5a4636'], old: 0.3, often: 1, man: true, glasses: 0.25, skin: [0.7, 1.05] }, merle: { hair: ['#8c684e', '#5f4636', '#8d8780'], old: 0.6, often: 0.7, man: true, capped: true, skin: [0.85, 1.08] }, neil: { hair: ['#342e2b', '#1f1b1a', '#6a625c'], old: 0.4, often: 0.9, man: true, glasses: 0.6, skin: [0.8, 1.25] }, dartin: { hair: ['#847f76', '#5f5850'], old: 0.8, often: 0.5, man: true, skin: [0.85, 1.05] },
  boy: { hair: ['#8a5a34', '#c29a5c', '#3a2a20'], old: 0, often: 0, man: true, skin: [0.7, 1.02] }, girl: { hair: ['#221b18', '#3a2620'], old: 0, often: 0, man: false, skin: [0.85, 1.25] },
};
const ADULTS = (Object.keys(KIND) as BodyName[]).filter(k => KIND[k].often);

/** A planeload on a summer afternoon: alone, in twos and as families, with what they carry. */
export function planeload(count: number, seed: number): Passenger[] {
  const r = dice(seed), pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)], out: Passenger[] = []; let group = 0, last: BodyName[] = [];
  const adult = () => { for (;;) { const total = ADULTS.reduce((s, k) => s + KIND[k].often, 0); let v = r() * total; const k = ADULTS.find(q => (v -= KIND[q].often) < 0) ?? 'roz'; if (last.includes(k)) continue; last = [k, ...last].slice(0, 4); return k; } };
  const dress = (body: BodyName, child: boolean): Passenger => {
    const k = KIND[body], hot = r() < (k.old > 0.7 ? 0.35 : 0.7), shorts = r() < (child ? 0.7 : k.old > 0.7 ? 0.12 : 0.3), v = r(), roller = !child && v < 0.40, pack = child ? r() < 0.45 : v > 0.32 && v < 0.72, tote = !child && !pack && (r() < (k.man ? 0.18 : 0.55)), phone = !child && !roller && r() < (k.old > 0.7 ? 0.08 : 0.26), jacket = body === 'marlene' || body === 'neil' || body === 'vance', p = r(), pattern: Pattern = body === 'merle' || jacket && p > 0.3 ? 'plain' : p < 0.52 ? 'plain' : p < 0.67 ? 'stripes' : p < 0.8 ? 'checks' : p < 0.88 ? 'block' : 'print';
    const o: Outfit = { top: pick(TOPS), legs: shorts ? pick(['#8b7a5e', '#2f3a4c', '#5b5f55', '#bfae8c', '#3a3c42']) : pick(LEGS), bag: pick(BAGS), hair: pick(k.hair), skin: k.skin[0] + (k.skin[1] - k.skin[0]) * r() ** 0.6, sleeve: hot ? 0.36 + 0.10 * r() : r() < 0.3 ? 0.74 : 1, leg: shorts ? 0.42 + 0.10 * r() : r() < 0.12 && !k.man ? 0.78 : 1, pattern, loose: r() ** 1.5, pack, tote, roller, phone, glasses: r() < (k.glasses ?? 0), cap: k.capped || body === 'cody' && r() < 0.3 };
    const old = k.old * (0.7 + 0.3 * r()), pace = (child ? 1.2 : 1.42 - 0.36 * old) * (0.90 + 0.22 * r()) * (phone ? 0.86 : 1), walk: Clip = phone ? 'phone' : roller ? 'roll' : (pack || tote) && r() < 0.4 ? 'strap' : 'walk';
    return { look: look(body, o, 0.95 + 0.12 * r(), child ? 0.9 + 0.2 * r() : 0.97 + 0.07 * r()), walk, down: roller ? 'downbag' : 'down', up: roller ? 'upbag' : 'up', wait: phone ? 'wait' : roller ? 'hold' : 'stand', pace, steps: (0.84 - 0.22 * old) * (child ? 0.9 : 1), lane: (r() - 0.5) * 2.6, with: 0, child };
  };
  while (out.length < count) {
    group++; const v = r(), size = v < 0.55 ? 1 : v < 0.83 ? 2 : v < 0.93 ? 3 : 4, kids = size > 2 ? size - 2 + (r() < 0.3 ? 1 : 0) : size === 2 && r() < 0.22 ? 1 : 0, mid = (r() - 0.5) * 1.6; let pace = 9; const all: Passenger[] = [];
    for (let i = 0; i < size && out.length + all.length < count; i++) { const child = i >= size - kids; all.push(dress(child ? (r() < 0.5 ? 'boy' : 'girl') : adult(), child)); } for (const p of all) pace = Math.min(pace, p.pace); all.forEach((p, i) => { p.with = group; if (all.length > 1) { p.pace = pace; p.lane = mid + (i - (all.length - 1) / 2) * 0.72; } }); out.push(...all);
  } return out;
}
