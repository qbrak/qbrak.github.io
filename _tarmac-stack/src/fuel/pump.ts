/** One fuel tank as the person at the cap sees it. US gallons. */
export interface Tank { cap: number; start: number; gal: number; /** Over the side. */ spilt: number }
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** The nozzle in the hand: the valve follows the squeeze with a short lag, so it runs on for a moment after you let go. */
export class Pump {
  /** US gallons a second, in game time: pumping is sped up so that a side takes about six seconds. */ flow = 0; foam = 0; max: number;
  constructor(readonly tank: Tank, need: number, /** Pressure fueling: closed lines, and the aircraft shuts its own valve when full. */ readonly pressure = false, /** How long it takes with the valve wide open, when that is not up to the game. */ seconds = 0) { this.max = seconds ? need / seconds : pressure ? clamp(need / 6, 20, 400) : clamp(need / 4.5, 2.4, 22); }
  /** What the gauge on the truck shows, psi. */ get psi() { return this.pressure && this.flow > 0.5 ? 12 + 33 * this.flow / this.max : 0; }
  get level() { return this.tank.gal / this.tank.cap; } get added() { return this.tank.gal - this.tank.start; }
  step(dt: number, squeeze: number) {
    const t = this.tank, goal = squeeze > 0.03 ? this.max * clamp(squeeze) ** 1.7 : 0; this.flow += (goal - this.flow) * Math.min(1, dt / (goal > this.flow ? 0.3 : 0.16)); if (!goal && this.flow < 0.01) this.flow = 0;
    if (this.pressure) { t.gal = Math.min(t.cap, t.gal + this.flow * dt); if (t.gal >= t.cap) this.flow = 0; return; }
    const share = this.flow / this.max; this.foam = clamp(this.foam + (share * share * 0.95 * clamp(this.level * 1.4 - 0.5) - 0.45) * dt);
    t.gal += this.flow * dt;
    // Foam comes back up the neck when a nearly full tank is hit hard.
    if (this.level > 0.965 && share > 0.55) { const s = this.flow * dt * 0.12; t.gal -= s; t.spilt += s; }
    if (t.gal > t.cap) { t.spilt += t.gal - t.cap; t.gal = t.cap; }
  }
}
export interface Side { name: string; asked: number | 'top'; got: number; /** Gallons off what was asked, never negative. */ off: number; spilt: number; /** Close enough to what was asked. */ ok: boolean }
/** Within 0.6 gallons at a wing cap, and within 1.5 % for a big load. */
export function judge(name: string, t: Tank, asked: number | 'top'): Side {
  const got = t.gal - t.start, off = asked === 'top' ? Math.max(0, t.cap * 0.985 - t.gal) : Math.abs(got - asked);
  return { name, asked, got, off, spilt: t.spilt, ok: off < Math.max(0.6, asked === 'top' ? 0 : asked * 0.015) && t.spilt < 0.3 };
}
