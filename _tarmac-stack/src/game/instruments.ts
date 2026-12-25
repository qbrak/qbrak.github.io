import { clamp, deg, rad, type Towbar } from '../engine/index.ts';
const GREEN = '#39c46f', AMBER = '#ffc02e', RED = '#e8392b', CREAM = '#ece8d8', INK = '#1b2320', SIGN = '#1f5e4a';

/** The tow joint in numbers and words. `near` is the ring to hook when it is close enough to line up. */
export function readings(bar: Towbar | null, spinning: boolean) {
  const max = bar?.limit.max ?? rad(60), turn = Math.abs(bar?.limit.angle ?? 0), warn = Math.min(rad(15), max * 0.25), on = !!bar?.hooked, ring = bar && !on ? bar.closestRing : null, near = ring && ring.off < 0.6 ? ring : null;
  const state = !on ? 'Not hooked' : bar!.aligning ? 'Hooking up' : spinning ? 'Wheels slipping' : Math.abs(bar!.force) <= 1 ? 'Slack' : bar!.axial > 0 ? 'Pulling' : 'Pushing';
  const load = on ? Math.abs(bar!.axial) / bar!.spec.pinAxial : 0;
  return { max, turn, warn, on, near, state, load };
}

/** Half the width of the scale on screen, for the limit itself, and how far the red runs past it. */
const REACH = 56, PAST = 14, R = 70, Y = -18;
/**
 * The tow limit, at the top of the screen in every view. It is a small map: the nose wheel is above, the bar hangs from it, and its end
 * swings to the side where the tug really is. Every aircraft's limit fills the same width, so 10 degrees reads as easily as 90.
 * While the rings come together in the driver's view it shows the three holes instead.
 */
export class Gauge {
  private root = document.getElementById('tow')!; private turn = this.root.querySelector('b')!; private of = this.root.querySelector('small')!; private more = document.getElementById('more')!; private arc = document.getElementById('arc')!; private key = ''; private needle: SVGElement | null = null;
  /** At the snow plow: how much of the ramp is clear, against the share that is enough, and how full the blade is. */
  plow(q: { percent: number; goal: number; full: number; down: boolean; clock: string }) {
    this.root.hidden = false; const put = (e: Element, t: string) => { if (e.textContent !== t) e.textContent = t; }, over = q.full > 0.85, x = (v: number) => (-80 + 160 * Math.min(1, v)).toFixed(1);
    put(this.turn, `${q.percent}%`); put(this.of, `clear, needs ${Math.round(q.goal * 100)}`); put(this.more, `${q.clock}, blade ${q.down ? 'down' : 'up'}`); this.root.classList.toggle('near', over); this.root.classList.remove('over');
    const key = `plow ${q.percent} ${Math.round(q.full * 40)} ${over}`; if (key === this.key) return; this.key = key; this.needle = null;
    const bar = (y: number, v: number, c: string, h: number) => `<path d="M-80 ${y}H80" stroke="${INK}" stroke-width="${h + 4}" stroke-linecap="round"/>${v > 0.01 ? `<path d="M-80 ${y}H${x(v)}" stroke="${c}" stroke-width="${h}" stroke-linecap="round"/>` : ''}`;
    this.arc.innerHTML = `${bar(14, q.percent / 100, q.percent >= q.goal * 100 ? GREEN : CREAM, 7)}<path d="M${x(q.goal)} 6V22" stroke="${AMBER}" stroke-width="4"/>${bar(34, q.full, over ? AMBER : '#dfe7f0', 5)}<rect x="-62" y="42" width="124" height="18" rx="4" fill="${INK}"/><text x="0" y="55.5" text-anchor="middle" fill="${CREAM}" font-size="12.5" font-weight="600">${over ? 'Blade full' : 'Snow on the blade'}</text>`;
  }
  /** The line of details below the scale. */ get open() { return this.root.getAttribute('aria-expanded') === 'true'; } set open(v: boolean) { this.root.setAttribute('aria-expanded', String(v)); }
  /** `rings` asks for the three holes while they come together. */
  update(bar: Towbar | null, spinning: boolean, rings: boolean, off: boolean) {
    const q = readings(bar, spinning), holes = rings && !!q.near; this.root.hidden = off || !holes && (!q.on || bar!.aligning); if (this.root.hidden || !bar) return;
    const put = (e: Element, t: string) => { if (e.textContent !== t) e.textContent = t; };
    if (holes) { this.holes(bar, q.near!); put(this.turn, `${Math.max(0, Math.floor(q.near!.opening * 1000))} mm`); put(this.of, `hole, needs ${Math.round(bar.tug.spec.pintle * 1000)}`); put(this.more, `${Math.round(q.near!.off * 1000)} mm off centre`); this.root.classList.remove('near', 'over'); return; }
    // Only the turn of the nose gear, which is what the airplane's limit is about. How far the bar is folded against the tug is seen on the ground beside the tug.
    const share = q.turn / q.max, edge = 1 - q.warn / q.max, strain = q.load > 0.4 && q.load > share, facing = bar.end === 1;
    // Left and right are the driver's. Hooked on the back bumper the aircraft is behind, so the map turns over.
    const at = Math.sign(bar.limit.angle) * (facing ? 1 : -1) * Math.min(share * REACH, REACH + PAST);
    this.scale(edge, facing); this.needle!.setAttribute('transform', `rotate(${(facing ? -at : at).toFixed(1)} 0 ${facing ? Y : 60 - Y})`);
    if (strain) { put(this.turn, `Pin ${Math.round(q.load * 100)}%`); put(this.of, 'of breaking'); } else { put(this.turn, `${bar.aircraft.triangle ? 'Bar' : 'Nose wheel'} ${Math.round(deg(q.turn))}°`); put(this.of, `of ${Math.round(deg(q.max))}°`); }
    this.root.classList.toggle('over', share > 1 || q.load > 0.7); this.root.classList.toggle('near', strain || share > edge);
    if (this.open) put(this.more, `${q.state}, ${(Math.abs(bar.axial) / 1000).toFixed(1)} of ${(bar.spec.pinAxial / 1000).toFixed(0)} kN, ${Math.abs(bar.tug.forwardSpeed * 3.6).toFixed(1)} km/h, ${(bar.aircraft.mass / 1000).toFixed(1)} t`);
  }
  /** Draw the scale, only when it changes. */
  private scale(edge: number, facing: boolean) {
    const key = `${edge.toFixed(3)} ${facing}`; if (key === this.key) return; this.key = key;
    const at = (a: number) => { const y = Y + R * Math.cos(rad(a)); return `${(R * Math.sin(rad(a))).toFixed(1)} ${(facing ? y : 60 - y).toFixed(1)}`; }, line = (a: number, b: number, c: string, w: number) => `<path d="M${at(a)}A${R} ${R} 0 0 ${facing ? 0 : 1} ${at(b)}" fill="none" stroke="${c}" stroke-width="${w}"/>`, e = REACH + PAST, w = edge * REACH, tip = facing ? Y + R : 60 - Y - R, up = facing ? -1 : 1;
    this.arc.innerHTML = line(-e - 1.5, e + 1.5, INK, 12) + line(-e, -REACH, RED, 8) + line(REACH, e, RED, 8) + line(-REACH, -w, AMBER, 8) + line(w, REACH, AMBER, 8) + line(-w, w, GREEN, 8)
      + `<g><path d="M0 ${tip + up * 34}V${tip}" stroke="${INK}" stroke-width="7"/><path d="M0 ${tip + up * 33}V${tip}" stroke="${CREAM}" stroke-width="4"/><path d="M0 ${tip - 10}L10 ${tip} 0 ${tip + 10}-10 ${tip}z" fill="${SIGN}" stroke="${INK}" stroke-width="5"/><path d="M0 ${tip - 10}L10 ${tip} 0 ${tip + 10}-10 ${tip}z" fill="${SIGN}" stroke="${CREAM}" stroke-width="2.5"/></g>`;
    this.needle = this.arc.querySelector('g');
  }
  /** To scale and seen from above, zooming in as the rings close: the bar's rings, the tug's ring and the pin between them. */
  private holes(bar: Towbar, ring: NonNullable<ReturnType<typeof readings>['near']>) {
    this.key = ''; const k = 22 / (0.03 + Math.min(0.09, ring.off)), x = -clamp(ring.left, -0.13, 0.13) * k, y = -clamp(ring.ahead, -0.13, 0.13) * k, { bar: B, tug: T } = bar.bores, w = Math.max(2.5, 0.014 * k);
    const hole = (cx: number, cy: number, bore: number, c: string) => [[INK, w + 3], [c, w]].map(([s, u]) => `<circle cx="${cx.toFixed(1)}" cy="${(cy + 34).toFixed(1)}" r="${(bore / 2 * k + w / 2).toFixed(1)}" fill="none" stroke="${s}" stroke-width="${u}"/>`).join('');
    this.arc.innerHTML = hole(x, y, B, CREAM) + hole(0, 0, T, AMBER) + (ring.opening > 0 ? `<circle cx="${(x / 2).toFixed(1)}" cy="${(y / 2 + 34).toFixed(1)}" r="${(bar.tug.spec.pintle / 2 * k).toFixed(1)}" fill="${ring.fits ? GREEN : RED}" stroke="${INK}" stroke-width="1.5"/>` : '');
  }
}
