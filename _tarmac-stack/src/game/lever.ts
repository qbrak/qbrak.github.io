/** Seconds after a thumb last moved that still count as the same movement. */ const MOVING = 0.6;
/** Less than this is a thumb that trembles, as a share of the way. */ const STILL = 0.004;
/** Which way the lever is going. A thumb that brings it home stops as gently as one that lets it spring back, so both count as rolling to a stop. */
export class LeverHand {
  private was = 0; private less = -9; private more = -9;
  /** Once a frame: where the lever stands, -1 to 1, at this time in seconds. */
  move(at: number, time: number) { if (time < Math.max(this.less, this.more)) this.less = this.more = -9; const d = Math.abs(at) - Math.abs(this.was); if (at * this.was < 0 || d > STILL) this.more = time; else if (d < -STILL) this.less = time; else if (at && at !== this.was) return; this.was = at; }
  /** Home, or on its way there. */
  coming(time: number) { return !this.was || time - this.less < MOVING && time - this.more > MOVING; }
}
