import type { Cell } from './soup.ts';

/**
 * Close-up wall finishes, drawn into the lower three quarters of the 1024 by 1024 picture that all buildings share: stone, plaster, ribbed metal, the boards under the eaves, and upstairs glass.
 * Everything is near white, except the stone and the glass, so that each wall keeps its own colour.
 */
const SIZE = 1024, cell = (x: number, y: number, w: number, h: number): Cell => [x / SIZE, 1 - (y + h) / SIZE, (x + w) / SIZE, 1 - y / SIZE];
/** Metres that a finish covers across and up. */
export const STONE = { cell: cell(8, 264, 400, 512), w: 2.5, h: 3.2 }, PLASTER = { cell: cell(420, 264, 240, 240), w: 3.2, h: 3.2 }, RIBS = { cell: cell(672, 264, 344, 512), w: 2.4 }, BOARDS = cell(420, 520, 100, 250);
/** Upstairs windows: some with blinds, some with the ceiling lamps showing. */ export const UPSTAIRS = [0, 1, 2, 3, 4, 5].map(i => cell(10 + i * 168, 792, 156, 220));
/** Part of a finish: from `x` to `x + w` and `y` to `y + h`, in metres from its lower left corner. */
export const part = (f: { cell: Cell; w: number; h: number }, x: number, y: number, w: number, h: number): Cell => { const [a, b, c, d] = f.cell; return [a + (c - a) * x / f.w, b + (d - b) * y / f.h, a + (c - a) * (x + w) / f.w, b + (d - b) * (y + h) / f.h]; };

const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function drawFinishes(g: CanvasRenderingContext2D) {
  const r = dice(4711), speckle = (x: number, y: number, w: number, h: number, n: number, dark: string, pale: string, size = 1.6) => { for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? dark : pale; const q = 0.6 + r() * size; g.fillRect(x + r() * (w - q), y + r() * (h - q), q, q); } };
  // Stone: sawn blocks of sandstone in uneven courses, pale at the top edge, with dark joints. A few blocks go over two courses.
  { const X = 0, Y = 256, W = 416, H = 528; g.fillStyle = '#4b4133'; g.fillRect(X, Y, W, H); const tones = ['#b39a6c', '#a58c62', '#c2ab7f', '#9a835d', '#b8a27a', '#8d7a5c', '#ab9a7b', '#c9b68f', '#a08a68', '#94866d'], taken: [number, number, number][] = [];
    for (let y = Y, k = 0; y < Y + H; k++) { const h = 13 + r() * r() * 34, tall = taken.splice(0); for (let x = X - r() * 20; x < X + W;) {
      const skip = tall.find(([a, b]) => x + 4 > a && x < b); if (skip) { x = skip[1]; continue; } let w = 20 + r() * r() * 62 + 8; for (const [a] of tall) if (a > x) w = Math.min(w, a - x); const over = w < 46 && w > 18 && r() < 0.16 ? 18 : 0; if (over) taken.push([x, x + w, over]);
      const j = () => (r() - 0.5) * 6, p: [number, number][] = [[x + 1.4 + j() / 2, y + 1.4 + j() / 2], [x + w - 1.4 + j() / 2, y + 1.4 + j() / 2], [x + w - 1.4 + j() / 2, y + h + over - 1.2 + j() / 2], [x + 1.4 + j() / 2, y + h + over - 1.2 + j() / 2]], path = () => { g.beginPath(); p.forEach(([a, b], i) => i ? g.lineTo(a, b) : g.moveTo(a, b)); g.closePath(); };
      path(); g.fillStyle = tones[Math.floor(r() * tones.length)]; g.fill(); g.save(); path(); g.clip(); const q = g.createLinearGradient(0, y, 0, y + h + over); q.addColorStop(0, 'rgba(255,240,205,.34)'); q.addColorStop(0.22, 'rgba(255,240,205,.05)'); q.addColorStop(0.75, 'rgba(40,28,14,.04)'); q.addColorStop(1, 'rgba(40,28,14,.38)'); g.fillStyle = q; g.fillRect(x, y, w, h + over);
      for (let i = 0; i < 3; i++) { g.fillStyle = r() < 0.5 ? 'rgba(70,48,24,.16)' : 'rgba(255,238,200,.14)'; g.beginPath(); g.ellipse(x + r() * w, y + r() * h, 4 + r() * 12, 2 + r() * 5, r() * 3, 0, 7); g.fill(); } speckle(x, y, w, h + over, w * h / 26, 'rgba(50,34,16,.22)', 'rgba(255,244,215,.20)', 1.3); g.restore(); x += w;
    } y += h; } }
  // Plaster: fine grain with faint clouds.
  { const X = 416, Y = 256, W = 248, H = 256; g.fillStyle = '#f4f4f4'; g.fillRect(X, Y, W, H); for (let i = 0; i < 26; i++) { const x = X + 40 + r() * (W - 80), y = Y + 40 + r() * (H - 80), q = 20 + r() * 20, c = g.createRadialGradient(x, y, 0, x, y, q), a = 0.015 + r() * 0.02; c.addColorStop(0, r() < 0.5 ? `rgba(80,66,46,${a})` : `rgba(255,255,255,${a * 4})`); c.addColorStop(1, 'rgba(160,150,130,0)'); g.fillStyle = c; g.fillRect(x - q, y - q, q * 2, q * 2); } speckle(X, Y, W, H, 9000, 'rgba(80,70,54,.07)', 'rgba(255,255,255,.3)', 0.9); }
  // Boards under the eaves: long, narrow, a groove between each.
  { const X = 416, Y = 512, W = 108, H = 266; g.fillStyle = '#efefef'; g.fillRect(X, Y, W, H); for (let y = Y; y < Y + H; y += 22) { g.fillStyle = 'rgba(30,24,16,.55)'; g.fillRect(X, y, W, 3); g.fillStyle = 'rgba(30,24,16,.12)'; g.fillRect(X, y + 3, W, 7); g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(X, y + 20, W, 2); } }
  // Ribbed metal: six raised ribs, each with a lit side and a shaded one, two shallow ones in the pan between them, and screws along the laps.
  { const X = 664, Y = 256, W = 360, H = 528, P = 344 / 6; g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip(); g.fillStyle = '#ededed'; g.fillRect(X, Y, W, H); for (let i = -1; i < 7; i++) { const x = 672 + i * P; for (const [a, w, c] of [[2, 3, 'rgba(40,44,48,.16)'], [5, 5, 'rgba(255,255,255,.75)'], [10, 9, 'rgba(255,255,255,.32)'], [19, 5, 'rgba(40,44,48,.34)'], [24, 6, 'rgba(40,44,48,.13)'], [36, 2, 'rgba(40,44,48,.10)'], [38, 2, 'rgba(255,255,255,.4)'], [47, 2, 'rgba(40,44,48,.10)'], [49, 2, 'rgba(255,255,255,.4)']] as const) { g.fillStyle = c; g.fillRect(x + a, Y, w, H); } for (const y of [440, 612]) for (const a of [31, 43, 55]) { g.fillStyle = 'rgba(40,44,48,.32)'; g.fillRect(x + a, y - 5, 2, 2); } }
    for (const y of [440, 612]) { g.fillStyle = 'rgba(40,44,48,.20)'; g.fillRect(X, y, W, 1.5); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(X, y + 1.5, W, 1.5); } const q = g.createLinearGradient(0, 264, 0, 776); q.addColorStop(0, 'rgba(26,28,32,.36)'); q.addColorStop(0.05, 'rgba(26,28,32,.12)'); q.addColorStop(0.12, 'rgba(26,28,32,0)'); q.addColorStop(0.86, 'rgba(98,86,68,0)'); q.addColorStop(0.96, 'rgba(98,86,68,.16)'); q.addColorStop(1, 'rgba(70,62,50,.36)'); g.fillStyle = q; g.fillRect(X, Y, W, H); g.restore(); }
  upstairs(g, false);
}

/** The upstairs windows by day, tinted dark, or what shines in them in the evening. */
export function upstairs(g: CanvasRenderingContext2D, lit: boolean) {
  const r = dice(99); for (let i = 0; i < 6; i++) { const x = 2 + i * 168, W = 172, Y = 784, H = 236, on = i % 3 !== 1, q = g.createLinearGradient(0, Y, 0, Y + H);
    if (lit) { q.addColorStop(0, on ? '#9a7a4c' : '#1d1a1c'); q.addColorStop(0.4, on ? '#c79a5c' : '#2a2322'); q.addColorStop(1, on ? '#7a5a36' : '#191616'); } else { q.addColorStop(0, '#131a20'); q.addColorStop(0.45, '#202c36'); q.addColorStop(0.72, '#3a4852'); q.addColorStop(0.76, '#191f23'); q.addColorStop(1, '#22282b'); }
    g.fillStyle = q; g.fillRect(x, Y, W, H);
    /* Ceiling lamps, far in. */ if (on) for (let k = 0; k < 3; k++) { g.fillStyle = lit ? '#ffe9bd' : 'rgba(235,240,238,.2)'; const a = x + 14 + r() * 110; g.beginPath(); g.moveTo(a, Y + 34 + k * 20); g.lineTo(a + 34 - k * 7, Y + 34 + k * 20); g.lineTo(a + 32 - k * 7, Y + 39 + k * 20); g.lineTo(a + 3, Y + 39 + k * 20); g.fill(); }
    /* Blinds, let down a different way in each. */ const h = [0, 96, 0, 150, 0, 60][i]; for (let y = 0; y < h; y += 7) { g.fillStyle = lit ? 'rgba(255,214,150,.35)' : 'rgba(214,212,200,.13)'; g.fillRect(x, Y + y, W, 4.5); }
    /* Things on the sill. */ if (i % 2 === 0) for (let k = 0; k < 4; k++) { const w = 6 + r() * 22, t = 8 + r() * 26; g.fillStyle = lit ? 'rgba(20,14,10,.75)' : 'rgba(18,22,26,.6)'; g.fillRect(x + 12 + r() * 130, Y + H - 8 - t, w, t); } }
}

/**
 * What the weather does to metal walls, as a colour to multiply with: no two sheets quite the same, grey streaks down from the eaves, and rust that runs from a few screws.
 * It goes by the place on the airport, so it never repeats as the picture does, and fades where it would be finer than a pixel.
 */
export const WEAR = `float wearDice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float wearNoise(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(wearDice(i), wearDice(i + vec2(1., 0.)), f.x), mix(wearDice(i + vec2(0., 1.)), wearDice(i + 1.), f.x), f.y); }
vec3 wear(vec3 p) {
  /* Upright sheets only. */ if (abs(normalize(cross(dFdx(p), dFdy(p))).y) > .5) return vec3(1.);
  float u = p.x + p.z, w = fwidth(u), near = 1. - smoothstep(.05, .22, w), mid = 1. - smoothstep(.2, .9, w);
  float sheet = wearDice(vec2(floor(u / .92), 3.)) - .5, streak = smoothstep(.45, .95, wearNoise(vec2(u * 4.6, p.y * .22))) * near + smoothstep(.5, .95, wearNoise(vec2(u * 1.1, p.y * .13 + 9.))) * mid;
  float rust = smoothstep(.78, .97, wearNoise(vec2(u * 7., p.y * .55 + 31.))) * smoothstep(.52, .8, wearNoise(vec2(u * .33, p.y * .2 + 5.))) * near;
  return (1. + sheet * .07 * mid) * mix(vec3(1.), vec3(.80, .78, .74), min(1., streak * .62)) * mix(vec3(1.), vec3(.74, .52, .36), rust * .8);
}`;
