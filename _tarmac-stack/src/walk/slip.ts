/**
 * How a light car moves where the ground is slippery. Every tyre holds as much as the snow under it allows and no more, whichever way it is asked: what it spends on
 * pulling or braking it no longer has for the bend. So wheels spin, the nose runs wide, the tail steps out, and steering into it catches it, without a rule for any of them.
 * It knows nothing of the game: angles are radians with left positive, `a` is ahead of the middle and `v` is speed ahead, everything per kilogram of car.
 */
export interface Tyres { /** Front and rear axle, ahead of the middle, and the track, m. */ axles: readonly [number, number]; track: number; /** Share of the engine that goes to the front wheels. */ front: number; /** Height of its weight above the ground, m. */ high: number }
/** The ground under one wheel. */ export interface Patch { /** Friction. */ mu: number; /** Rolling drag, as a share of the weight. Deep loose snow has a lot, and it also holds what is pushed sideways through it. */ drag: number }
/** What the driver asks: `pull` and `brake` in m/s², at most `upto` m/s on the speedometer, and the angle of the front wheels. */ export interface Feet { pull: number; upto: number; coast: number; brake: number; steer: number }

const G = 9.81, /** Weight of the turning wheels of one axle as a share of the car. */ WHEELS = 0.05;
/** How far a tread has to slip before it holds best, as a share of the speed, and how much is left once it only slides. */ const PEAK = 0.11, LEFT = 0.82;
/** The rear tyres are the older pair and hold a little less, so the tail goes before the nose. */ const TAIL = 0.91;
/** The slowest speed that counts for that share, m/s: below it a tyre would snatch. */ const CREEP = 2.2;
/** Longest step, s. */ const STEP = 1 / 480;
/** Share of the friction a tyre gives when its tread slips `s` times as far as it holds best. */
const holds = (s: number) => (s < 1 ? s * (2 - s) : LEFT + (1 - LEFT) / (1 + 0.6 * (s - 1)));

export class Slip {
  /** Speed ahead and to the left, m/s, and how fast it turns to the left, rad/s. */ v = 0; side = 0; turn = 0; /** Speed of the treads of the front and the rear wheels, m/s. */ readonly tread: [number, number] = [0, 0];
  /** How hard it gathers speed ahead and to the left, m/s². */ push = 0; pull = 0; /** Metres each tread slid over the ground in the last step: front left, front right, rear left, rear right. */ readonly slid: [number, number, number, number] = [0, 0, 0, 0];
  constructor(readonly t: Tyres) {}
  /** Carry on from wheels that only rolled. */ begin(v: number, steer: number) { const [a, b] = this.t.axles; this.v = v; this.turn = v * Math.tan(steer) / (a - b); this.side = -b * this.turn; this.tread[0] = v / Math.cos(steer); this.tread[1] = v; this.push = this.pull = 0; }
  /** Angle between where the front wheels go and where the nose points. */ get drift() { return Math.abs(this.v) + Math.abs(this.side) < 0.8 ? 0 : Math.atan2(this.side + this.t.axles[0] * this.turn, Math.abs(this.v)); }
  /** Whether the rear slides sideways or the wheels spin so little that they may as well be rolling, on ground that grips. */ get caught() { const [a, b] = this.t.axles; return Math.abs(this.side + b * this.turn) < 0.12 && Math.abs(this.tread[1] - this.v) < 0.4 && a > b; }
  /** One frame. `move` is told each small step ahead, to the left and round, and moves the car. */
  step(dt: number, f: Feet, under: readonly Patch[], move: (ahead: number, left: number, turned: number) => void) {
    const n = Math.max(1, Math.ceil(dt / STEP)), h = dt / n, { axles, track, front, high } = this.t, base = axles[0] - axles[1], round = base * base * 0.24, cs = Math.cos(f.steer), sn = Math.sin(f.steer); this.slid.fill(0); let X = 0, Y = 0;
    for (let i = 0; i < n; i++) {
      let ax = 0, ay = 0, spin = 0; const shift = Math.max(-0.2, Math.min(0.2, this.push * high / (G * base))), lean = Math.max(-0.3, Math.min(0.3, this.pull * high / (G * track)));
      for (let e = 0; e < 2; e++) {
        const load = (e ? -axles[0] : axles[1]) / -base + (e ? shift : -shift), c = e ? 1 : cs, s = e ? 0 : sn, w = this.tread[e]; let along = 0, best = 0;
        for (let k = 0; k < 2; k++) {
          const p = under[e * 2 + k], z = (k ? 0.5 : -0.5) * track, N = load * G * (0.5 + (k ? lean : -lean)), vx = this.v + z * this.turn, vy = this.side + axles[e] * this.turn, u = vx * c + vy * s, l = vy * c - vx * s, sx = u - w, sy = l, far = Math.hypot(sx, sy), of = PEAK * Math.max(CREEP, Math.abs(u), Math.abs(w)), F = far > 1e-6 ? p.mu * (e ? TAIL : 1) * N * holds(far / of) / far : 0;
          /* Snow that is pushed aside holds too. */ const plow = p.drag * N * (0.4 + Math.min(1.6, Math.abs(l) / 1.5)) * l / Math.max(1, Math.abs(l)), fx = -F * sx - p.drag * N * u / Math.max(0.4, Math.abs(u)), fy = -F * sy - plow;
          along += -F * sx; best += p.mu * (e ? TAIL : 1) * N; this.slid[e * 2 + k] += far * h; const gx = fx * c - fy * s, gy = fx * s + fy * c; ax += gx; ay += gy; spin += gy * axles[e] + gx * z;
        }
        // The wheels of an axle turn as one. The brake lets go before they lock, or the car could not be steered.
        const share = e ? 1 - front : front, going = f.pull ? Math.sign(f.pull) : 0, room = going ? Math.max(0, Math.min(1, (f.upto - w * going) / 0.6)) : 0, stop = Math.min(f.brake * load, best * 0.9) + (going && room > 0 ? 0 : f.coast * load); let torque = f.pull * share * room; torque -= along; let next = w + torque / WHEELS * h; const b = stop / WHEELS * h; next = Math.abs(next) <= b ? 0 : next - Math.sign(next) * b; this.tread[e] = next;
      }
      this.push += (ax - this.push) * Math.min(1, h * 12); this.pull += (ay - this.pull) * Math.min(1, h * 12); X = this.v; Y = this.side; this.v += (ax + this.turn * Y) * h; this.side += (ay - this.turn * X) * h; this.turn += spin / round * h; move(this.v * h, this.side * h, this.turn * h);
    }
  }
}
