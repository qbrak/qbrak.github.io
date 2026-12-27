import * as THREE from 'three';
import { quality } from '../gfx/quality.ts';
import type { AircraftSpec, Panel } from '../../engine/index.ts';
import type { Look } from './looks.ts';
import { finish } from './parts.ts';

/**
 * One picture for the wings and tail of an aircraft: paint, the joints of flaps and rudders, seams, dirt, and the soft shade beside the body
 * and the engines. In a picture a line thinner than a pixel melts into the paint. As a strip of its own it broke up into dashes.
 * Across runs the span, root to tip. Up runs once round the section: rear edge, over the top, front edge in the middle, and back underneath.
 */
const W = 1024, H = 256, EDGE = 0.012;
export type Slot = [x: number, y: number, w: number, h: number];
const kindOf = (p: Panel) => (p.name.includes('V-tail') ? 'vee' : p.name === 'fin' ? 'fin' : p.name.includes('tailplane') ? 'stab' : p.name.includes('wing') && !p.name.includes('tip') ? p.name.includes('inner') ? 'inner' : 'wing' : '');
/** Where a panel's part of the picture lies, or null for the small ones that are painted plainly. Left and right share one. */
export class PanelPaint {
  readonly slots = new Map<string, Slot>(); readonly mat: THREE.MeshStandardMaterial;
  constructor(s: AircraftSpec, look: Look, all: Panel[], colors: { wing: string; stab: string; tail: string }) {
    const kinds: string[] = [...new Set(all.map(kindOf))].filter(Boolean), big = (k: string) => k === 'wing' || k === 'inner', wide = kinds.filter(big), small = kinds.filter(k => !big(k)); let y = 0;
    for (const k of wide) { this.slots.set(k, [0, y, W, H]); y += H; } small.forEach((k, i) => { this.slots.set(k, [i % 2 * W / 2, y, W / 2, H]); if (i % 2 || i === small.length - 1) y += H; });
    const c = document.createElement('canvas'); const g = c.getContext('2d')!, k = quality.settings.best ? 2 : 1; c.width = W * k; c.height = y * k; g.scale(k, k);
    for (const [k, at] of this.slots) { const p = all.find(q => kindOf(q) === k)!; g.save(); g.beginPath(); g.rect(...at); g.clip(); g.translate(at[0], at[1]); draw(g, at[2], at[3], s, look, p, k, k === 'stab' ? colors.stab : k === 'fin' || k === 'vee' ? colors.tail : colors.wing); g.restore(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.onUpdate = () => { c.width = c.height = 1; }; /* As with the body: the graphics chip has it now. */
    this.mat = finish(new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.05 }), 'paint'); this.high = y;
  }
  private readonly high: number;
  has(p: Panel) { return this.slots.has(kindOf(p)); }
  /** `t` up the span, `v` round the section. */
  uv(p: Panel, t: number, v: number): [number, number] { const [x, y, w, h] = this.slots.get(kindOf(p))!, k = (q: number) => EDGE + (1 - 2 * EDGE) * Math.min(1, Math.max(0, q)); return [(x + w * k(t)) / W, (y + h * k(v)) / this.high]; }
}
function draw(g: CanvasRenderingContext2D, w: number, h: number, s: AircraftSpec, look: Look, p: Panel, kind: string, color: string) {
  g.fillStyle = color; g.fillRect(0, 0, w, h); const lit = new THREE.Color(color), pale = lit.r + lit.g + lit.b > 0.9, isWing = kind === 'wing' || kind === 'inner', flat = isWing || kind === 'stab';
  const long = Math.hypot(p.tip.le.y - p.root.le.y, p.tip.le.z - p.root.le.z), X = (t: number) => w * (EDGE + (1 - 2 * EDGE) * t), Y = (v: number) => h * (EDGE + (1 - 2 * EDGE) * v), sides = [(u: number) => Y(0.5 - 0.5 * u), (u: number) => Y(0.5 + 0.5 * u)], chord = (p.root.chord + p.tip.chord) / 2;
  const px = w * (1 - 2 * EDGE) / long, py = h * (1 - 2 * EDGE) / 2 / chord;
  /** A line across the chord at `t`, or along the span at `u`, so many metres wide. */
  const across = (t: number, a: number, b: number, m: number, ink: string, at = sides) => { g.fillStyle = ink; const n = Math.max(1, m * px); for (const q of at) g.fillRect(X(t) - n / 2, Math.min(q(a), q(b)), n, Math.abs(q(b) - q(a))); };
  const along = (u: number, a: number, b: number, m: number, ink: string, at = sides) => { g.fillStyle = ink; const n = Math.max(1, m * py); for (const q of at) g.fillRect(X(a), q(u) - n / 2, X(b) - X(a), n); };
  const fade = (x0: number, y0: number, x1: number, y1: number, stops: [number, string][]) => { const q = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of stops) q.addColorStop(t, c); g.fillStyle = q; };
  const u = isWing ? look.flaps?.u ?? 0.74 : kind === 'fin' ? 0.66 : 0.64, body = p.root.le.z ? 0 : Math.min(0.9, s.fuselage.width / 2 / Math.max(0.1, Math.abs(p.tip.le.z - p.root.le.z)));
  const from = isWing ? p.root.le.z ? 0.01 : Math.max(body, look.flaps?.from ?? 0) : kind === 'fin' ? 0.12 : 0.1, to = isWing ? 0.96 : 0.94, cuts = kind === 'wing' ? look.flaps?.cuts ?? [0.58] : [];
  if (pale && flat) {
    // The top falls away to the rear, so from above a wing is brightest just behind its front edge.
    fade(0, sides[0](0), 0, sides[0](1), [[0, 'rgba(40,46,56,0)'], [0.3, 'rgba(40,46,56,.02)'], [u, 'rgba(40,46,56,.10)'], [1, 'rgba(40,46,56,.15)']]); g.fillRect(0, sides[0](1), w, sides[0](0) - sides[0](1));
    // The moving part behind the joint is a sheet of its own, and never quite the same white.
    g.fillStyle = 'rgba(70,72,74,.045)'; for (const q of sides) g.fillRect(X(from), Math.min(q(u), q(1)), X(to) - X(from), Math.abs(q(1) - q(u)));
    // Dirt drawn out along the wind, more of it underneath.
    let seed = 11; const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) { const k = i % 3 ? 1 : 0, t = dice(), a = dice() < 0.5 ? u : 0.1 + dice() * 0.5, b = Math.min(1, a + 0.12 + dice() * 0.3), n = 1 + dice() * 0.05 * px, q = sides[k]; fade(0, q(a), 0, q(b), [[0, 'rgba(74,66,56,0)'], [a === u ? 0 : 0.2, `rgba(74,66,56,${(k ? 0.13 : 0.07) * (0.4 + dice())})`], [1, 'rgba(74,66,56,0)']]); g.fillRect(X(t), Math.min(q(a), q(b)), n, Math.abs(q(b) - q(a))); }
  }
  // Seams between sheets: ribs every metre or so and the two spars. Faint, as on the body.
  const seam = `rgba(52,58,66,${pale ? 0.22 : 0.16})`, gap = s.length > 20 ? 2 : 1.1; if (isWing) { for (let t = Math.max(from, body) + gap / long; t < 0.97; t += gap / long) across(t, 0.05, u, 0.006, seam); along(0.15, body, 0.98, 0.006, seam); along(0.52, body, 0.98, 0.006, seam); } else if (flat) along(0.3, 0.05, 0.96, 0.006, seam);
  // Joints: a dark gap, with shade just ahead of it where the skin rolls in.
  const gapw = Math.max(0.012, p.root.chord * 0.008), ink = 'rgba(38,42,48,.78)';
  if (pale) for (const q of sides) { fade(0, q(u - 0.05), 0, q(u), [[0, 'rgba(40,44,52,0)'], [1, 'rgba(40,44,52,.22)']]); g.fillRect(X(from), Math.min(q(u - 0.05), q(u)), X(to) - X(from), Math.abs(q(u) - q(u - 0.05))); }
  along(u, from, to, gapw, ink); for (const t of [from, ...cuts, to]) across(t, u, 1, gapw, ink);
  // Less of the sky reaches the corner beside the body, and either side of an engine on the wing.
  if (pale && isWing && !p.root.le.z) { const x = X(body), n = 0.55 * px; fade(x, 0, x + n, 0, [[0, 'rgba(36,40,50,.34)'], [0.35, 'rgba(36,40,50,.13)'], [1, 'rgba(36,40,50,0)']]); g.fillRect(x, 0, n, h); }
  const e = s.engines; if (pale && isWing && e.z && e.prop) { const t = (e.z - Math.abs(p.root.le.z)) / Math.abs(p.tip.le.z - p.root.le.z), n = (e.r * 1.05 + 0.5) * px; if (X(t) + n > 0 && X(t) - n < w) { const x = X(t), r = e.r / (e.r * 1.05 + 0.5) / 2; fade(x - n, 0, x + n, 0, [[0, 'rgba(36,40,50,0)'], [0.5 - r, 'rgba(36,40,50,.28)'], [0.5 + r, 'rgba(36,40,50,.28)'], [1, 'rgba(36,40,50,0)']]); g.fillRect(x - n, 0, 2 * n, h); } }
}
