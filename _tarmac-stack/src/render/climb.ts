/**
 * Getting off the tug, and getting on. Both run from the seat, `u` 0, to standing beside the open side, `u` 1, so getting on starts at 1.
 * Off (`climb`): the left foot goes over the sill and down first, the right hand slides along the steering wheel and holds on until the weight is on the ground.
 * On (`board`): he leans onto the tug, left hand on the hood and right hand on the wheel, the right foot goes up on the floor, a push from the left leg carries the body over it, and the left leg follows once he is over the seat.
 * Everything is in the driver's frame: x ahead, y up from the seat cushion, z right. No drawing in it, so the tests can check it.
 */
type V3 = [x: number, y: number, z: number];
type Key = [u: number, v: number];
/** Where the driver stands beside the tug, from the seat. The open side of every tug is 0.47 m left of the seat. */
export const STAND = { x: 0.15, z: -0.82 }, SILL = -0.47;
/** Floor under the seat, as in `cockpit.ts`. */ const FLOOR = -0.296;
/** Height of the hip bone over the soles, standing. */ const TALL = 0.94;
/** When each foot takes the weight on the ground, for the sound of the steps. */ export const LANDS = { L: 0.47, R: 0.87 }, /** When the right foot leaves the floor of the tug. */ LIFTS = 0.56;

export interface Foot { /** Back of the heel, on the sole. */ heel: V3; /** Toes up, radians. */ pitch: number; yaw: number }
export interface Stance {
  hip: V3; /** Turn to the left, radians. */ yaw: number; /** Leaning back, and to the right. */ lean: number; side: number; /** How much of this is no longer sitting, 0 to 1. */ away: number;
  feet: { L: Foot; R: Foot }; /** Where the right hand holds the rim (0 is the driver's right, a quarter turn the top), and how far each hand has let go. */ rim: number; free: { L: number; R: number }; /** How far each hand has come down to rest beside the body. */ rest: { L: number; R: number };
  /** The left palm laid on the tug, and how much. */ prop?: { at: V3; on: number }; look: V3; /** How far the knees point up and not ahead. */ knee: number;
}

/** A smooth line through the keys that never overshoots them, so a foot does not dip through the floor. */
export function track(keys: Key[]) {
  const n = keys.length, h = keys.slice(1).map((k, i) => k[0] - keys[i][0]), d = h.map((w, i) => (keys[i + 1][1] - keys[i][1]) / w), m = keys.map((_, i) => { if (!i || i === n - 1) return 0; const a = d[i - 1], b = d[i]; if (a * b <= 0) return 0; const p = 2 * h[i] + h[i - 1], q = h[i] + 2 * h[i - 1]; return (p + q) / (p / a + q / b); });
  return (u: number) => { if (u <= keys[0][0]) return keys[0][1]; if (u >= keys[n - 1][0]) return keys[n - 1][1]; let i = 0; while (u > keys[i + 1][0]) i++; const t = (u - keys[i][0]) / h[i], s = t * t, c = s * t; return (2 * c - 3 * s + 1) * keys[i][1] + (c - 2 * s + t) * h[i] * m[i] + (3 * s - 2 * c) * keys[i + 1][1] + (c - s) * h[i] * m[i + 1]; };
}
const ease = (t: number) => { const q = Math.min(1, Math.max(0, t)); return q * q * (3 - 2 * q); };

/** The movement for a tug whose seat is `high` metres above the ground. */
export function climb(high: number) {
  const G = -high, H = G + TALL, { x: X, z: Z } = STAND;
  const hx = track([[0, 0], [0.18, 0.04], [0.38, 0.12], [0.6, 0.16], [1, X]]), hy = track([[0, 0.086], [0.18, 0.16], [0.34, Math.max(0.17, H - 0.01)], [0.52, Math.max(H - 0.03, -0.02)], /* A tug too tall to step from: he lets himself down. */ [0.61, H - 0.06], [0.7, H - 0.07], [1, H]]), hz = track([[0, 0], [0.16, -0.05], [0.34, -0.24], [0.52, -0.48], [0.7, -0.68], [0.88, -0.79], [1, Z]]);
  const yaw = track([[0, 0], [0.18, 0.22], [0.42, 0.7], [0.62, 0.62], [1, 0]]), lean = track([[0, 0], [0.2, -0.3], [0.5, -0.34], [0.72, -0.24], [1, 0]]), side = track([[0, 0], [0.32, -0.1], [0.6, 0.02], [1, 0]]);
  const L = { x: track([[0, 0.575], [0.05, 0.575], [0.2, 0.47], [0.33, 0.3], [0.47, 0.12]]), y: track([[0, FLOOR], [0.05, FLOOR], [0.17, -0.12], [0.27, -0.14], [0.36, Math.min(-0.36, G * 0.6)], [0.47, G]]), z: track([[0, -0.17], [0.06, -0.17], [0.27, -0.64], [0.36, -0.84], [0.47, Z - 0.1]]), pitch: track([[0, 0.4], [0.08, 0.3], [0.24, 0.05], [0.42, -0.42], [0.52, 0]]), yaw: track([[0, 0.13], [0.3, 0.6], [0.47, 0.22], [1, 0.12]]) };
  const R = { x: track([[0, 0.6], [0.04, 0.6], [0.2, 0.38], [LIFTS, 0.38], [0.7, 0.2], [LANDS.R, 0.09]]), y: track([[0, FLOOR], [0.04, FLOOR], [0.12, FLOOR + 0.035], [0.2, FLOOR], [LIFTS, FLOOR], [0.66, FLOOR + 0.13], [0.73, FLOOR + 0.1], [LANDS.R, G]]), z: track([[0, 0.15], [0.04, 0.15], [0.2, -0.1], [LIFTS, -0.1], [0.66, -0.38], [0.74, -0.6], [LANDS.R, Z + 0.1]]), pitch: track([[0, 0.62], [0.2, 0], [0.44, 0], [0.6, -0.5], [0.72, -0.12], [0.82, -0.25], [0.91, 0]]), yaw: track([[0, -0.13], [0.2, 0.25], [0.6, 0.55], [LANDS.R, 0], [1, -0.1]]) };
  const rim = track([[0, 0.22], [0.12, 0.3], [0.4, 1.9], [0.6, 2.6], [1, 2.6]]);
  const foot = (f: typeof L, u: number): Foot => ({ heel: [f.x(u), f.y(u), f.z(u)], pitch: f.pitch(u), yaw: f.yaw(u) });
  return (u: number): Stance => {
    const g = ease((u - 0.55) / 0.3), d = ease((u - 0.02) / 0.12);
    return { hip: [hx(u), hy(u), hz(u)], yaw: yaw(u), lean: lean(u), side: side(u), away: ease(u / 0.22), feet: { L: foot(L, u), R: foot(R, u) }, rim: rim(u), free: { L: ease((u - 0.03) / 0.2), R: ease((u - 0.66) / 0.2) }, rest: { L: ease((u - 0.4) / 0.45), R: ease((u - 0.68) / 0.27) },
      /* At the wheel, then at the ground beside the tug, then ahead. */ look: [2 + (0.35 - 2) * d + (9 - 0.35) * g, 0.1 + (G - 0.1) * d + (H + 0.55 - G) * g, -1.05 * d + (Z + 1.05) * g], knee: 0.45 * (1 - u) };
  };
}

/** Where the driver stands to get on: within reach of the hood ahead of the opening. `hood` is its near edge, from the seat. */ export const ready = (hood: number) => ({ x: hood - 0.55, z: STAND.z });
/** Height of the hood over the seat cushion, on every tug. */ const DECK = 0.22;
/** The climb follows the lean, which takes this much of the time. */ const LEAN = 0.27, after = (w: number) => LEAN + w * (1 - LEAN), late = (keys: Key[]) => track(keys.map(([w, v]) => [after(w), v]));
/** When the boots come down on the floor of the tug while getting on, as `v`. */ export const STEPS = { R: after(0.31), L: after(0.92) };
/** Getting on. Inside, `v` runs the way it happens: 0 standing, 1 sitting. He leans onto the tug first, a hand on the hood and one on the wheel, and then climbs. */
export function board(high: number, hood = 0.86) {
  const G = -high, H = G + TALL, { x: X, z: Z } = ready(hood), key = (a: Key[], b: Key[]) => track([...a, ...b.map(([w, v]): Key => [after(w), v])]);
  const hx = key([[0, X], [0.2, X + 0.05]], [[0.1, X + 0.05], [0.3, X - 0.01], [0.45, 0.23], [0.62, 0.14], [0.82, 0.02], [1, 0]]), hz = key([[0, Z], [0.2, Z + 0.09]], [[0.08, Z + 0.1], [0.32, -0.68], [0.48, -0.48], [0.63, -0.2], [0.78, -0.04], [0.9, 0]]);
  // Down a little into the lean, up over the edge of the seat, and into the cushion, which gives.
  const hy = key([[0, H], [0.2, H - 0.045]], [[0.08, H - 0.05], [0.3, H - 0.075], [0.47, Math.max(H - 0.01, 0.05)], [0.62, Math.max(0.19, H + 0.01)], [0.76, 0.15], [0.9, 0.07], [1, 0.086]]);
  const yaw = key([[0, 0], [0.2, -0.2]], [[0.1, -0.2], [0.38, -0.08], [0.66, 0.34], [0.8, 0.22], [0.96, 0]]), lean = key([[0, 0], [0.2, -0.37]], [[0.1, -0.4], [0.35, -0.42], [0.56, -0.44], [0.76, -0.24], [0.94, 0.02], [1, 0]]), side = key([[0, 0], [0.2, 0.13]], [[0.3, 0.14], [0.58, 0.04], [0.76, -0.06], [1, 0]]);
  const R = { x: late([[0.03, X - 0.06], [0.18, X], [0.31, 0.36], [0.7, 0.36], [0.9, 0.6]]), y: late([[0.03, G], [0.17, FLOOR + 0.13], [0.23, FLOOR + 0.12], [0.31, FLOOR], [0.7, FLOOR], [0.81, FLOOR + 0.04], [0.9, FLOOR]]), z: late([[0.03, Z + 0.1], [0.16, -0.68], [0.31, -0.24], [0.7, -0.24], [0.9, 0.15]]), pitch: late([[0, 0], [0.07, -0.3], [0.2, 0.05], [0.31, 0], [0.7, 0], [0.9, 0.62]]), yaw: late([[0, -0.1], [0.31, 0], [0.7, 0.12], [0.9, -0.13]]) };
  const L = { x: late([[0.47, X - 0.03], [0.6, X - 0.07], [0.73, 0.32], [0.84, 0.5], [0.92, 0.575]]), y: late([[0.47, G], [0.6, FLOOR + 0.06], [0.69, FLOOR + 0.17], [0.82, FLOOR + 0.12], [0.92, FLOOR]]), z: late([[0.47, Z - 0.1], [0.6, -0.84], [0.73, -0.56], [0.84, -0.26], [0.92, -0.17]]), pitch: late([[0.22, 0], [0.47, -0.62], [0.6, -0.5], [0.78, 0.05], [0.92, 0.4]]), yaw: late([[0, 0.12], [0.47, 0.05], [0.73, 0.35], [0.92, 0.13]]) };
  const rim = late([[0.42, 2.6], [0.82, 0.22]]), foot = (f: typeof L, v: number): Foot => ({ heel: [f.x(v), f.y(v), f.z(v)], pitch: f.pitch(v), yaw: f.yaw(v) }), hand: V3 = [hood + 0.05, DECK, -0.36];
  return (u: number): Stance => {
    const v = 1 - u, w = (v - LEAN) / (1 - LEAN), d = ease(v / 0.16), g = ease((w - 0.38) / 0.34);
    return { hip: [hx(v), hy(v), hz(v)], yaw: yaw(v), lean: lean(v), side: side(v), away: 1 - ease((w - 0.8) / 0.2), feet: { L: foot(L, v), R: foot(R, v) }, rim: rim(v), free: { L: 1 - ease((w - 0.68) / 0.24), R: 1 - ease((v - 0.03) / 0.16) }, rest: { L: 1 - ease(v / 0.12), R: 1 - 0.5 * ease(v / 0.14) },
      /* The left hand carries weight on the hood until he is up. */ prop: { at: hand, on: ease((v - 0.02) / 0.15) * (1 - ease((w - 0.4) / 0.24)) },
      /* Ahead, then where the foot goes, then over the wheel. */ look: [9 + (0.6 - 9) * d + (4 - 0.6) * g, H + 0.55 + (-0.3 - H - 0.55) * d + 0.5 * g, Z + (-0.2 - Z) * d + 0.2 * g], knee: 0.1 + 0.5 * v };
  };
}
