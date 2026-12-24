import { clamp, deg, rad, type Towbar } from '../engine/index.ts';
import { FOLD } from './crew.ts';
const INK = '#f4f2ea', DIM = '#a9aca6', GO = '#4fd17f', WARN = '#ffc62b', STOP = '#ff5a45', FONT = 'B612, "Segoe UI", sans-serif';
/** The same readings in words, for the folded panel. `near` is the ring to hook when it is close enough to line up. */
export function readings(bar: Towbar | null, spinning: boolean) {
  const max = bar?.limit.max ?? rad(60), turn = Math.abs(bar?.limit.angle ?? 0), warn = Math.min(rad(15), max * 0.25), on = !!bar?.hooked, ring = bar && !on ? bar.closestRing : null, near = ring && ring.off < 0.6 ? ring : null;
  const state = near ? (near.opening <= 0 ? 'Line up' : `Hole ${Math.floor(near.opening * 1000)}, needs ${Math.round(bar!.tug.spec.pintle * 1000)}`) : !on ? 'Not hooked' : bar!.aligning ? 'Hooking up' : spinning ? 'Wheels slipping' : Math.abs(bar!.force) <= 1 ? 'Slack' : bar!.axial > 0 ? 'Pulling' : 'Pushing';
  // The second limit: how far the tug is folded against the bar. A triangle bar has only that one, and the dial shows it already.
  const fold = on && !bar!.aircraft.triangle ? Math.abs(bar!.tugAngle) : 0, tight = fold > FOLD * 0.6 && fold / FOLD > turn / max;
  const load = on ? Math.abs(bar!.axial) / bar!.spec.pinAxial : 0;
  return { max, turn, on, near, state, load, fold, tight, foldCol: fold > FOLD - rad(4) ? STOP : fold > FOLD * 0.75 ? WARN : INK, turnCol: !on ? DIM : turn > max ? STOP : turn > max - warn ? WARN : INK, loadCol: load > 0.7 ? STOP : load > 0.4 ? WARN : INK };
}
/** Draws the tow limit dial and a close-up of the ring joint. */
export function drawInstruments(cv: HTMLCanvasElement, bar: Towbar | null, spinning: boolean) {
  const r = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
  if (cv.width !== Math.round(W * r) || cv.height !== Math.round(H * r)) { cv.width = Math.round(W * r); cv.height = Math.round(H * r); }
  const g = cv.getContext('2d')!; g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, W, H);
  const text = (t: string, x: number, y: number, size: number, col = INK, align: CanvasTextAlign = 'left', bold = false) => { g.font = `${bold ? '700 ' : ''}${size}px ${FONT}`; g.fillStyle = col; g.textAlign = align; g.fillText(t, x, y); };
  const cx = W * 0.27, cy = H - 40, R = Math.min(W * 0.23, H - 58);
  const max = bar?.limit.max ?? rad(60), a = bar?.limit.angle ?? 0, warn = Math.min(rad(15), max * 0.25), on = !!bar?.hooked, q = readings(bar, spinning);
  const arc = (p: number, q: number, col: string, w = 9) => { g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2 + p, -Math.PI / 2 + q); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
  arc(-max - rad(18), max + rad(18), STOP); arc(-max, max, WARN); arc(-max + warn, max - warn, GO);
  g.strokeStyle = INK; g.lineWidth = 2.5; for (const s of [-1, 1]) { const e = -Math.PI / 2 + s * max; g.beginPath(); g.moveTo(cx + Math.cos(e) * (R - 9), cy + Math.sin(e) * (R - 9)); g.lineTo(cx + Math.cos(e) * (R + 8), cy + Math.sin(e) * (R + 8)); g.stroke(); }
  // Aircraft nose, with the bar as the needle. Left and right are the driver's: hooked on the front bumper the driver faces
  // the aircraft, so its left is on their right.
  const facing = !bar || (on ? bar.end : bar.closestRing.end) === 1;
  g.fillStyle = '#5b615f'; g.beginPath(); g.moveTo(cx - 13, cy + 14); g.lineTo(cx - 13, cy - 2); g.quadraticCurveTo(cx - 11, cy - 22, cx, cy - 27); g.quadraticCurveTo(cx + 11, cy - 22, cx + 13, cy - 2); g.lineTo(cx + 13, cy + 14); g.fill();
  const left = Math.abs(a), col = left > max ? STOP : left > max - warn ? WARN : INK;
  g.save(); g.translate(cx, cy); g.rotate(facing ? a : -a); g.strokeStyle = on ? col : DIM; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, -4); g.lineTo(0, -R + 8); g.stroke(); g.fillStyle = '#1d1f1e'; g.fillRect(-6, -7, 4, 14); g.fillRect(2, -7, 4, 14);
  // The tug itself at the end of the bar, turned the way it is folded.
  if (on && !bar!.aircraft.triangle) { g.translate(0, -R + 6); g.rotate(facing ? -bar!.tugAngle : bar!.tugAngle); g.fillStyle = q.foldCol; g.fillRect(-5, -17, 10, 17); }
  g.restore();
  if (q.tight) text(`Fold ${Math.round(deg(q.fold))}° of ${Math.round(deg(FOLD))}°`, cx, 13, 13, q.foldCol, 'center', true);
  text(bar ? `${Math.round(deg(left))}°` : '–', cx, H - 6, 19, on ? col : DIM, 'right', true); text(` of ${Math.round(deg(max))}°`, cx, H - 6, 14, DIM);

  // Ring joint, about actual size. The bar's ring moves around the tug's ring.
  const short = H < 140, x = W * 0.72, y = short ? 36 : 44, k = bar ? 27 / (bar.tug.spec.pintle / 2 + bar.play) : 800, play = bar?.play ?? 0.013, F = bar?.force ?? 0, taut = F > 1;
  const px = clamp((bar?.pin.x ?? 0), -play * 1.4, play * 1.4) * k, py = clamp((bar?.pin.y ?? 0), -play * 1.4, play * 1.4) * k;
  const ring = bar && !on ? bar.closestRing : null, near = !!ring && ring.off < 0.6;
  if (!near) { g.lineWidth = 8; g.strokeStyle = on ? '#c9ced3' : '#666b69'; g.beginPath(); g.arc(x, y, 31, 0, Math.PI * 2); g.stroke(); g.strokeStyle = '#d9412f'; g.lineWidth = 9; g.beginPath(); g.moveTo(x - 36, y); g.lineTo(x - W * 0.17, y); g.stroke();
  }
  if (on) { const hot = Math.abs(bar!.axial) / bar!.spec.pinAxial; g.fillStyle = hot > 0.7 ? STOP : hot > 0.4 ? WARN : taut ? GO : INK; g.beginPath(); g.arc(x + px, y - py, Math.max(5, (bar!.tug.spec.pintle / 2) * k), 0, Math.PI * 2); g.fill(); }
  if (near) {
    // To scale and seen from above, zooming in as the rings close: the bar's rings, the tug's ring and the pin between them.
    const q = 27 / (0.03 + Math.min(0.09, ring.off)), c = clamp(ring.left, -0.13, 0.13) * q, d = clamp(ring.ahead, -0.13, 0.13) * q, { bar: B, tug: T } = bar!.bores, w = 0.014 * q;
    const hole = (px: number, py: number, bore: number, col: string) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(px, py, bore / 2 * q + w / 2, 0, Math.PI * 2); g.stroke(); };
    hole(x - c, y - d, B, '#c9ced3'); hole(x, y, T, '#f7c61e');
    if (ring.opening > 0) { g.strokeStyle = ring.fits ? GO : STOP; g.lineWidth = 2; g.beginPath(); g.arc(x - c / 2, y - d / 2, bar!.tug.spec.pintle / 2 * q, 0, Math.PI * 2); g.stroke(); }
  }
  text(q.state, x, short ? 83 : 96, short ? 13 : 15, spinning ? WARN : INK, 'center', true);
  const lx = W * 0.52, lw = W * 0.44, ly = H - 30, frac = bar ? Math.abs(bar.axial) / bar.spec.pinAxial : 0, pk = bar ? bar.peak / bar.spec.pinAxial : 0;
  g.fillStyle = '#4a4f4d'; g.fillRect(lx, ly, lw, 8); g.fillStyle = frac > 0.7 ? STOP : frac > 0.4 ? WARN : GO; g.fillRect(lx, ly, lw * Math.min(1, frac), 8); g.fillStyle = INK; g.fillRect(lx + lw * Math.min(1, pk) - 1, ly - 3, 2, 14);
  text(on ? `${(Math.abs(bar!.axial) / 1000).toFixed(1)} kN` : '', lx, H - 6, 13, INK); text(bar ? `pin ${(bar.spec.pinAxial / 1000).toFixed(0)} kN` : '', lx + lw, H - 6, 13, DIM, 'right');
}
