/** An automatic gearbox as the driver notices it: the engine climbs, lets go for a moment, and climbs again from lower down. */
export class Gearbox {
  /** The gear it is in, from 0. */ gear = 0; /** Seconds without pull while it changes over. */ private gap = 0;
  /** `tops` are the speeds, m/s, at which the engine is at the top of its range in each gear. */
  constructor(readonly tops: readonly number[]) {}
  /** It lets go of the engine just now. */ get changing() { return this.gap > 0; }
  step(dt: number, speed: number) {
    const v = Math.abs(speed), { tops } = this, was = this.gear; this.gap = Math.max(0, this.gap - dt);
    if (this.gap > 0) return; /* It goes down well below where it goes up, so that it does not hunt. */ if (this.gear < tops.length - 1 && v > tops[this.gear]) this.gear++; else if (this.gear > 0 && v < tops[this.gear - 1] * 0.72) this.gear--;
    /* Going down it lets go of nothing: nobody has the foot down then. */ if (this.gear > was) this.gap = 0.28;
  }
  /** How far up the range of this gear the engine is, 0 to 1. Just after a change it is well above the bottom. */
  turns(speed: number) { return Math.min(1, Math.abs(speed) / this.tops[this.gear]); }
}
