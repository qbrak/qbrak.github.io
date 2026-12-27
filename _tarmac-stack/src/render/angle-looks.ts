/** What the dial has to show, in radians. `angle` is positive to the driver's right. */
export interface DialFacts { angle: number; max: number }
type Pen = CanvasRenderingContext2D;

/** Pixels across a picture, and what that is in units of the dial's size. */
export const SIZE = 640, SPAN = 3.2;
const U = SIZE / SPAN, rad = Math.PI / 180, FONT = 'B612, "Segoe UI", sans-serif', INK = '#ffffff', DARK = '#14171a';

/** How far round the plate the limit sits, whatever the aircraft: a real 10 degrees would be too little to read. */
export const reach = (max: number) => Math.min(80 * rad, Math.max(55 * rad, max));
/** Clear the canvas and put its origin in the middle, with the dial's size as unit. */
const begin = (g: Pen) => { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, SIZE, SIZE); g.setTransform(U, 0, 0, U, SIZE / 2, SIZE / 2); g.lineCap = 'butt'; g.lineJoin = 'round'; };
/** Part of a circle, with angles clockwise from straight up. */
const arc = (g: Pen, a: number, b: number, r: number, w: number, col: string) => { g.beginPath(); g.arc(0, 0, r, a - Math.PI / 2, b - Math.PI / 2); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
const spoke = (g: Pen, a: number, r0: number, r1: number, w: number, col: string) => { g.beginPath(); g.moveTo(Math.sin(a) * r0, -Math.cos(a) * r0); g.lineTo(Math.sin(a) * r1, -Math.cos(a) * r1); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
const text = (g: Pen, t: string, x: number, y: number, size: number, col: string) => { g.font = `700 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(t, x, y); };
const shape = (g: Pen, pts: [number, number][], col: string) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = col; g.fill(); };
/** Where an angle sits on a scale that puts the limit at `S`, a little past the red at most. */
export const place = (f: DialFacts, S: number, past: number) => Math.max(-S - past, Math.min(S + past, f.angle * S / f.max));
/** Degrees between two marks. */
const step = (max: number) => (max <= 20 * rad ? 5 : max <= 45 * rad ? 10 : 20) * rad;

/** A stamped metal turn limit plate, as clamped to some nose legs: black marks, red ends and a steel pointer. */
export function plate(g: Pen, f: DialFacts) {
  begin(g); const S = reach(f.max), E = S + 20 * rad, k = S / f.max, metal = g.createLinearGradient(-1, -1.1, 1, 0.2); metal.addColorStop(0, '#f1f2f0'); metal.addColorStop(0.45, '#c3c7c8'); metal.addColorStop(0.6, '#dcdfde'); metal.addColorStop(1, '#a3a8aa');
  arc(g, -E - 0.05, E + 0.05, 0.9, 0.5, 'rgba(12,14,16,.55)'); g.beginPath(); g.arc(0, 0, 1.12, -E - Math.PI / 2, E - Math.PI / 2); g.arc(0, 0, 0.68, E - Math.PI / 2, -E - Math.PI / 2, true); g.closePath(); g.fillStyle = metal; g.fill();
  for (const s of [-1, 1]) { arc(g, Math.min(s * S, s * E), Math.max(s * S, s * E), 0.9, 0.44, '#c8271b'); spoke(g, s * S, 0.68, 1.12, 0.035, DARK); }
  for (let a = 0; a < f.max - 0.01; a += step(f.max) / 2) for (const s of a ? [-1, 1] : [1]) { const big = Math.abs(a / step(f.max) - Math.round(a / step(f.max))) < 0.01; spoke(g, s * a * k, 0.68, big ? 0.83 : 0.77, big ? 0.032 : 0.022, DARK); if (big && f.max - a > step(f.max) * 0.4) { g.save(); g.rotate(s * a * k); text(g, String(Math.round(a / rad)), 0, -0.98, 0.18, DARK); g.restore(); } }
  g.save(); g.rotate(place(f, S, 16 * rad)); shape(g, [[-0.12, -0.36], [0.12, -0.36], [0, -0.86]], DARK); shape(g, [[-0.08, -0.39], [0.08, -0.39], [0, -0.77]], /* White past the limit, to stand out on the red. */ Math.abs(f.angle) > f.max ? INK : '#f7c61e'); g.restore();
}
