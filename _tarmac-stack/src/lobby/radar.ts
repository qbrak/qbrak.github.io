import * as THREE from 'three';
import { AIR } from '../render/air.ts';
import { flights, invented, type Arrival } from '../walk/arrivals.ts';
import { STATES } from './states.ts';

type P = readonly [number, number];
const W = 896, H = 560, BIL: P = [470, 235], /** Kilometres to a pixel, near Billings. */ KM = 3.2, GREEN = '#58ff6c';
/** Where flights come from, in pixels of the map (see states.ts). Some lie outside it. */
const CITY: P[] = [[137, 177], [564, 432], [841, 266], [387, 402], [130, 243], [970, 364], [310, 548], [284, 312], [659, 201], [749, 641], [386, 627], [134, 502]], CODE = ['SEA', 'DEN', 'MSP', 'SLC', 'PDX', 'ORD', 'LAS', 'BOI', 'BIS', 'DFW', 'PHX', 'SFO'];
const NAMES: [string, number, number][] = [['Montana', 430, 180], ['Idaho', 322, 330], ['Wyoming', 492, 345], ['North Dakota', 668, 172], ['South Dakota', 668, 290], ['Nebraska', 690, 384], ['Colorado', 545, 478], ['Utah', 392, 462], ['Nevada', 268, 440], ['Washington', 195, 160], ['Oregon', 190, 312], ['California', 190, 505], ['Minnesota', 806, 212], ['Iowa', 836, 362], ['Kansas', 716, 476], ['Missouri', 850, 470]];
/** The ones on the map. */ const NEAR = [0, 1, 2, 3, 4, 6, 7, 8];
/** Flights that only pass over: from, to, type, and the number they fly under. All invented, and so are the letters in front. */
const OVER: [number, number, string, string][] = [[0, 5, 'B738', 'PRA218'], [2, 4, 'A320', 'RMK640'], [1, 0, 'B738', 'PRA77'], [5, 11, 'A320', 'BSK903']];
/** Kilometres an hour on the way. */
const speed = (type: string) => { const t = type.toUpperCase(); return /^(C1|P28|SR2|DA4|BE3)/.test(t) ? 240 : /^(C2|PC12|BE9|B350|DH|AT|SW)/.test(t) ? 480 : 790; };
const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], hash = (s: string) => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const clock = (h: number) => { const m = Math.round(((h % 24) + 24) % 24 * 60) % 1440; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
interface Dot { at: P; from: P; to: P; name: string; when: string; mine: boolean }

/** The flight map on the counter of the line room: the western states, planes on their way with the time they land, and rain as a weather radar shows it. North is up. */
export class Radar {
  readonly texture: THREE.CanvasTexture; private g: CanvasRenderingContext2D; private map: HTMLCanvasElement; private rain: HTMLCanvasElement[]; private due = 0; private lands = new Map<string, number>();
  /** Hours the game's clock runs in one real second, as measured. */ private rate = 1 / 60; private hour = AIR.hour; private since = 0;
  constructor() {
    const make = (w = W, h = H) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, c = make(); this.g = c.getContext('2d')!; this.map = make(); this.land(this.map.getContext('2d')!);
    this.rain = [3, 11, 29].map(seed => { const s = make(56, 56); shower(s.getContext('2d')!, seed); return s; }); this.texture = new THREE.CanvasTexture(c); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8; this.draw(invented(performance.now() / 1000));
  }
  /** Once a second is plenty. Call it only while somebody is near. */
  update(dt: number) {
    this.due -= dt; this.since += dt; if (this.due > 0) return; const run = (AIR.hour - this.hour) / this.since; if (run >= 0 && run < 0.2 && Math.abs(run - this.rate) > this.rate * 0.2) { this.rate = run; this.lands.clear(); } this.hour = AIR.hour; this.since = 0; this.due = 1; this.draw(flights.list?.() ?? invented(performance.now() / 1000));
  }
  private land(g: CanvasRenderingContext2D) {
    g.fillStyle = '#0b1f4b'; g.fillRect(0, 0, W, H); g.lineJoin = 'round'; g.strokeStyle = '#4d6699'; g.lineWidth = 1.6; const p = new Path2D(); for (const line of STATES.split('M')) { const q = line.split(' ').map(s => s.split(',').map(Number)); q.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); } g.stroke(p);
    g.fillStyle = '#6f87b8'; g.font = '17px sans-serif'; g.textAlign = 'center'; for (const [n, x, y] of NAMES) g.fillText(n, x, y);
  }
  /** Darkness west or east, wherever the sun is down. */
  private night() {
    const { g } = this, s = g.createLinearGradient(0, 0, W, 0), way = AIR.hour < 13 ? 1 : -1; for (let i = 0; i <= 10; i++) { const alt = AIR.sunAlt + way * (i / 10 * W - BIL[0]) / 24.2 * 0.72, day = Math.max(0, Math.min(1, (alt + 8) / 22)); s.addColorStop(i / 10, day > 0.5 ? `rgba(120,160,230,${((day - 0.5) * 0.36).toFixed(3)})` : `rgba(1,4,18,${((0.5 - day) * 1.1).toFixed(3)})`); } g.fillStyle = s; g.fillRect(0, 0, W, H);
  }
  /** Two showers that drift along the map, and the weather that is over the airport or on its way there. */
  private weather(now: number) {
    const { g } = this; g.imageSmoothingEnabled = false; const put = (i: number, x: number, y: number, size: number, a: number) => { g.globalAlpha = a; g.drawImage(this.rain[i], x - size / 2, y - size / 2, size, size); }; put(0, ((now * 11 + 620) % 1100) - 100, 450, 150, 0.85); put(1, ((now * 9 + 180) % 1100) - 100, 118, 118, 0.8);
    const wet = Math.min(1, Math.max(AIR.rain, AIR.snow, AIR.front < 13 ? AIR.darkIn : 0)); if (wet > 0.15) { const far = AIR.front * 13; for (const [i, e, size] of [[2, 0, 170], [0, 92, 130], [1, -92, 130]] as const) put(i, BIL[0] - AIR.from.x * far + AIR.from.z * e, BIL[1] - AIR.from.z * far + AIR.from.x * e, size, 0.45 + wet * 0.45); } g.globalAlpha = 1; g.imageSmoothingEnabled = true;
  }
  private dots(list: readonly Arrival[], now: number) {
    const out: Dot[] = []; for (const id of [...this.lands.keys()]) if (!list.some(f => f.id === id)) this.lands.delete(id);
    for (const f of [...list].sort((a, b) => a.eta - b.eta).slice(0, 5)) {
      // The time is worked out once, so that it stands still on the screen. Close in, a plane is as far out as it would be; one that is hours away is still near where it comes from.
      const lands = this.lands.get(f.id) ?? AIR.hour + f.eta * this.rate; this.lands.set(f.id, lands); const n = hash(f.id), from = CITY[NEAR[n % NEAR.length]], km = f.eta * Math.max(this.rate, 1 / 3600) * speed(f.type), l = Math.hypot(from[0] - BIL[0], from[1] - BIL[1]);
      out.push({ at: mix(BIL, from, Math.max(1 - Math.exp(-km / KM / l), 9 / l)), from, to: BIL, name: `${['PRA', 'RMK', 'BSK'][n % 3]}${100 + n % 890} ${f.type.toUpperCase()}`, when: `ETA ${clock(lands)}`, mine: true });
    }
    OVER.forEach(([a, b, type, name], i) => { const from = CITY[a], to = CITY[b], long = Math.hypot(to[0] - from[0], to[1] - from[1]) * KM / speed(type), s = (now + i * 1.37) % (long + 0.7); if (s < long) out.push({ at: mix(from, to, s / long), from, to, name: `${name} ${type}`, when: `${CODE[b]} ${clock(now + long - s)}`, mine: false }); });
    return out;
  }
  private draw(list: readonly Arrival[]) {
    const { g } = this, now = AIR.day * 24 + AIR.hour, dots = this.dots(list, now), used: [number, number][] = [], say = (t: string, x: number, y: number, c = GREEN) => { g.lineWidth = 5; g.strokeStyle = '#000000'; g.strokeText(t, x, y); g.fillStyle = c; g.fillText(t, x, y); };
    g.drawImage(this.map, 0, 0); this.night(); this.weather(now); g.lineJoin = 'round'; g.setLineDash([9, 8]); g.lineWidth = 2.4; g.strokeStyle = '#8fc4ff'; for (const d of dots) if (d.mine) { g.beginPath(); g.moveTo(...d.from); g.lineTo(...d.to); g.stroke(); } g.setLineDash([]);
    g.fillStyle = '#ffd91a'; g.beginPath(); g.arc(...BIL, 6, 0, 7); g.fill(); g.textAlign = 'center'; g.font = 'bold 25px sans-serif'; say('BIL', BIL[0], BIL[1] + 31, '#ffd91a');
    for (const d of dots) { const [x, y] = d.at; g.save(); g.translate(x, y); g.rotate(Math.atan2(d.to[1] - y, d.to[0] - x)); if (d.mine) g.scale(1.25, 1.25); g.beginPath(); for (const [a, b] of PLANE) g.lineTo(a, b); for (const [a, b] of [...PLANE].reverse()) g.lineTo(a, -b); g.closePath(); g.lineWidth = 3; g.strokeStyle = '#000000'; g.stroke(); g.fillStyle = GREEN; g.fill(); g.restore(); }
    // Each tag goes to whichever corner is free. Flights to here choose first.
    g.textAlign = 'left'; for (const d of dots) {
      const [x, y] = d.at, TW = 142, TH = 44; if (x < -10 || x > W + 10 || y < -10 || y > H + 10) continue;
      const [a, b] = ([[18, -40], [18, 2], [-18 - TW, -40], [-18 - TW, 2], [-TW / 2, 20], [-TW / 2, -TH - 18]] as const).map(([p, q]) => [Math.max(6, Math.min(W - TW - 4, x + p)), Math.max(6, Math.min(H - TH - 6, y + q))] as [number, number]).map(q => ({ q, bad: used.reduce((s, u) => s + (Math.abs(u[0] - q[0]) < TW && Math.abs(u[1] - q[1]) < TH ? 2 : 0), 0) + dots.reduce((s, o) => s + (o.at[0] > q[0] - 10 && o.at[0] < q[0] + TW + 10 && o.at[1] > q[1] - 10 && o.at[1] < q[1] + TH + 10 ? 1 : 0), 0) + (q[0] < BIL[0] + 26 && q[0] + TW > BIL[0] - 26 && q[1] < BIL[1] + 34 && q[1] + TH > BIL[1] - 8 ? 1.5 : 0) })).sort((p, q) => p.bad - q.bad)[0].q; used.push([a, b]);
      g.font = '18px sans-serif'; say(d.name, a, b + 17); g.font = 'bold 24px sans-serif'; say(d.when, a, b + 40);
    } this.texture.needsUpdate = true;
  }
}
/** Half of a plane seen from above, nose to the right. */
const PLANE: P[] = [[14, 0], [10, 2], [4, 2.4], [-3, 13], [-7, 13], [-3.5, 2.4], [-9, 2], [-12, 6], [-14.5, 6], [-13, 0]];
/** One shower on a weather radar: rough cells from blue at the edge through green and yellow to pink. */
function shower(g: CanvasRenderingContext2D, seed: number) {
  const N = 56, rnd = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); }, noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (rnd(i, j) * (1 - a) + rnd(i + 1, j) * a) * (1 - b) + (rnd(i, j + 1) * (1 - a) + rnd(i + 1, j + 1) * a) * b; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const d = Math.hypot(x - N / 2, (y - N / 2) * 1.25) / (N / 2), v = (noise(x / 9, y / 9) * 0.6 + noise(x / 4, y / 4) * 0.4) * 1.5 * (1 - d * d); const c = v > 0.86 ? '#ff5fc0' : v > 0.7 ? '#ffd83a' : v > 0.5 ? '#2fae3f' : v > 0.36 ? '#1f7a3a' : v > 0.27 ? '#3a78d8' : ''; if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); } }
}
