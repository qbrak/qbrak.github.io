import type { Soup } from './soup.ts';

/**
 * The three runways of Billings Logan, end to end. Ends, widths and kind of markings are the FAA's published figures
 * (airport diagram and airport data of December 2026), in game metres: x west, z north. `a` is the west end. `pad` is the paved blast pad past each end.
 */
export interface Runway { a: [number, number]; b: [number, number]; width: number; names: [string, string]; marks: 'precision' | 'nonprecision' | 'basic'; pad: number; /** Paved shoulder outside each edge line, off an aerial picture. */ shoulder: number; /** Published heights of the two ends, feet above the sea. */ feet: [number, number] }
export const RUNWAYS: Runway[] = [
  { a: [1866.9, 1027.4], b: [-1106, -158.7], width: 45.72, names: ['10L', '28R'], marks: 'precision', pad: 60, shoulder: 7.5, feet: [3584.4, 3488.2] },
  { a: [2143.4, 467], b: [480.2, 641.2], width: 22.86, names: ['7', '25'], marks: 'nonprecision', pad: 0, shoulder: 0, feet: [3636.3, 3533.8] },
  { a: [2757.3, 741.7], b: [1682.6, 314.2], width: 22.86, names: ['10R', '28L'], marks: 'basic', pad: 0, shoulder: 0, feet: [3662.3, 3614] },
];
export const lengthOf = (r: Runway) => Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]);

/** Where a point lies along a runway, 0 at end a to 1 at end b, and how far it is from the centre line. */
export function beside(r: Runway, x: number, z: number) { const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], along = ((x - r.a[0]) * dx + (z - r.a[1]) * dz) / (dx * dx + dz * dz), t = Math.min(1, Math.max(0, along)); return { along, off: Math.hypot(x - r.a[0] - dx * t, z - r.a[1] - dz * t) }; }

/** GLSL: `runway(P)` is how much of the pixel at P is runway pavement, then how black tyres have made it. Worked out, not painted, so it is sharp over the whole length. */
export const RUNWAY_GLSL = `vec2 runway(vec2 P) { vec2 on = vec2(0.), q, e;\n${RUNWAYS.map((r, i) => { const l = lengthOf(r), d = [(r.b[0] - r.a[0]) / l, (r.b[1] - r.a[1]) / l], f = (v: number) => v.toFixed(5); return `  q = P - vec2(${f((r.a[0] + r.b[0]) / 2)}, ${f((r.a[1] + r.b[1]) / 2)}); q = vec2(dot(q, vec2(${f(d[0])}, ${f(d[1])})), dot(q, vec2(${f(-d[1])}, ${f(d[0])}))); e = (vec2(${f(l / 2 + r.pad)}, ${f(r.width / 2 + r.shoulder)}) - abs(q)) / (fwidth(q) + 1e-4) + .5; on.x = max(on.x, clamp(min(e.x, e.y), 0., 1.));${i ? '' : ` { float s = ${f(l / 2)} - abs(q.x); on.y = smoothstep(130., 380., s) * (1. - .8 * smoothstep(650., 1250., s)) * exp(-q.y * q.y / 34.) * (.92 + .08 * sin(q.y * 3.1)); }`}`; }).join('\n')}\n  return on; }\n`;

/** Strokes of the painted numbers in a box 1 wide and 1 high, as x0, y0, x1, y1. */
const T = [0, 1, 1, 1], M = [0, 0.5, 1, 0.5], B = [0, 0, 1, 0], TL = [0, 0.5, 0, 1], TR = [1, 0.5, 1, 1], BL = [0, 0, 0, 0.5], BR = [1, 0, 1, 0.5];
const GLYPH: Record<string, number[][]> = { 0: [T, B, TL, TR, BL, BR], 1: [[0.5, 0, 0.5, 1]], 2: [T, TR, M, BL, B], 5: [T, TL, M, BR, B], 7: [T, [1, 1, 0.35, 0]], 8: [T, M, B, TL, TR, BL, BR], L: [TL, BL, B], R: [T, M, TL, TR, BL, [0.45, 0.5, 1, 0]] };
const WHITE = '#e4e2da', YELLOW = '#d9a51c', FT = 0.3048;

/** Paint of every runway by the FAA's standard sizes (AC 150/5340-1), as strips laid on `height`. */
export function paint(s: Soup, height: (x: number, z: number) => number) {
  for (const r of RUNWAYS) {
    const L = lengthOf(r), W = r.width, main = r.marks === 'precision';
    for (const end of [0, 1]) {
      const [o, e] = end ? [r.b, r.a] : [r.a, r.b], dx = (e[0] - o[0]) / L, dz = (e[1] - o[1]) / L;
      // `along` is metres from this end of the runway, `right` metres to the right of a pilot landing here.
      const at = (along: number, right: number): [number, number, number] => { const x = o[0] + dx * along - dz * right, z = o[1] + dz * along + dx * right; return [x, height(x, z) + 0.025 + Math.hypot(x, z) * 4e-5, z]; };
      const bar = (s0: number, s1: number, t0: number, t1: number, c = WHITE): void => { if (t1 - t0 > 10) { const m = (t0 + t1) / 2; bar(s0, s1, t0, m, c); bar(s0, s1, m, t1, c); return; } const n = Math.max(1, Math.ceil((s1 - s0) / 12.5)); for (let i = 0; i < n; i++) { const p = s0 + (s1 - s0) * i / n, q = s0 + (s1 - s0) * (i + 1) / n; s.quad(at(p, t0), at(p, t1), at(q, t1), at(q, t0), c); } };
      /** A stroke between two points, `w` wide. */ const stroke = (p: number[], q: number[], w: number, c = WHITE) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l * w / 2, v = (q[1] - p[1]) / l * w / 2, k = (a: number[], f: number, g: number) => at(a[0] + u * f - v * g, a[1] + v * f + u * g); s.quad(k(p, -1, -1), k(p, -1, 1), k(q, 1, 1), k(q, 1, -1), c); };
      /* Letter first, then the number, as seen from the air over 28R. */ const word = (text: string, from: number) => { const h = 60 * FT, w = 5, gap = 3.6, all = text.length * w + (text.length - 1) * gap; [...text].forEach((ch, i) => { const left = -all / 2 + i * (w + gap); for (const [x0, y0, x1, y1] of GLYPH[ch]) stroke([from + 0.8 + y0 * (h - 1.6), left + 0.75 + x0 * (w - 1.5)], [from + 0.8 + y1 * (h - 1.6), left + 0.75 + x1 * (w - 1.5)], 1.5); }); };
      let to = 0;
      if (r.marks !== 'basic') { const w = 1.75, n = main ? 6 : 3; bar(0, 3, -W / 2, W / 2); to = 5; for (let i = 0; i < n; i++) for (const f of [-1, 1]) { const t = f * (w + i * 2 * w); bar(to, to + 150 * FT, Math.min(t, t + f * w), Math.max(t, t + f * w)); } to += 150 * FT + 10; }
      const name = r.names[end], side = name.match(/[LR]/)?.[0]; if (side) { word(side, to); to += 60 * FT + 6; } word(name.replace(/[LR]/, ''), to); to += 60 * FT + 12;
      // Half of the centre line and of the edge lines from each end.
      const half = main ? 0.46 : 0.23, dash = 120 * FT, step = 200 * FT; for (let d = to; d < L / 2; d += step) bar(d, Math.min(L / 2, d + dash), -half, half);
      if (r.marks !== 'basic') for (const f of [-1, 1]) { const t = f * (W / 2 - 0.6); bar(0, L / 2, t - half, t + half); }
      if (main) for (const f of [-1, 1]) {
        const block = (d: number, n: number, len: number, w: number) => { for (let i = 0; i < n; i++) { const t = f * (36 * FT + i * (w + 1.5)); bar(d, d + len, Math.min(t, t + f * w), Math.max(t, t + f * w)); } };
        block(1020 * FT, 1, 150 * FT, 30 * FT); for (const [d, n] of [[500, 3], [1500, 2], [2000, 2], [2500, 1], [3000, 1]]) block(d * FT, n, 75 * FT, 6 * FT);
      }
      // Yellow chevrons on the blast pad, pointing at the runway.
      for (let d = 15; d <= r.pad; d += 15) for (const f of [-1, 1]) { const t = f * W * 0.42, n = 4; for (let i = 0; i < n; i++) { const p = (k: number) => [-d + 13 - Math.abs(t * k) , t * k]; if (p((i + 1) / n)[0] > -r.pad) stroke(p(i / n), p((i + 1) / n), 0.9, YELLOW); } }
    }
  }
}
