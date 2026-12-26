import { toWorld, type Pose } from '../engine/index.ts';
import { BELT, OK, SPECS, offOk, toLocal, within, type Gate, type Kind, type Stand } from './gear.ts';
import { cartOk, type Train } from './train.ts';

/** Distance in words. */
export const how = (m: number) => { const a = Math.abs(m); return a < 0.995 ? `${Math.round(a * 100)} cm` : `${a.toFixed(1)} m`; };
/** Slower than this counts as standing still, m/s. */ export const STILL = 0.05;
/** Seconds. */ const LOOK = 0.3;
type Docker = 'loader' | 'cater';
const rad = Math.PI / 180, tightest = (k: Docker) => SPECS[k].wheelbase / Math.tan(SPECS[k].maxSteer * rad);

/** Where the front ends up beside the door if the wheel stays straight from here on, metres, positive when the door is then to the right. */
export const landing = (kind: Docker, s: Stand) => s.off - Math.max(0, s.gap - (kind === 'loader' ? OK.belt[1] : OK.cab[1])) * Math.tan(s.turn);
/** Out of square that a parked machine may be, radians. */ const askew = (k: Docker) => (k === 'loader' ? OK.turn : OK.turnCab);
/** Straight on from here is good: both the angle and the place it leads to. */
export const lined = (kind: Docker, g: Gate, s: Stand) => Math.abs(s.turn) < askew(kind) && Math.abs(landing(kind, s)) < offOk(kind, g);
/** The rear axle, which goes where the wheels point: `y` metres beside the line, positive when the line is to the right, and `x` metres from where it stands in the end. */
const axle = (kind: Docker, s: Stand) => { const l = SPECS[kind].wheelbase / 2 + (kind === 'loader' ? 3.7 : 4.45), side = kind === 'loader' ? BELT.z : 0; return { y: s.off + l * Math.sin(s.turn) - side * (1 - Math.cos(s.turn)), x: s.gap - (kind === 'loader' ? OK.belt[1] : OK.cab[1]) + l * (Math.cos(s.turn) - 1) }; };
/** How far round the machine still has to come to run in along the line, radians, positive to the left, and how much of that may be left over. */
function bend(kind: Docker, g: Gate, s: Stand): { a: number; ok: number } {
  // Straight on is good.
  if (lined(kind, g, s)) return { a: 0, ok: 1 };
  // The place is right: what is left is to take the angle out.
  const { y } = axle(kind, s); if (Math.abs(y) < offOk(kind, g) * 0.6 && s.gap < 5) return { a: s.turn, ok: askew(kind) * 0.55 };
  // The angle from which one steady turn ends square and on the line.
  return { a: s.turn - Math.sign(y) * Math.min(0.75, Math.acos(Math.max(0, 1 - Math.abs(y) / (tightest(kind) * 5)))), ok: s.gap > 6 ? 0.06 : 0.03 };
}
/** Where it stands after `m` more metres with the front wheels as they are, `lock` radians, positive to the left. */
function ahead(kind: Docker, s: Stand, m: number, lock: number): Stand { const turn = s.turn - m / SPECS[kind].wheelbase * Math.tan(lock), mid = (s.turn + turn) / 2; return { ...s, gap: s.gap - m * Math.cos(mid), off: s.off - m * Math.sin(mid), turn }; }
/** How far off the skin a run has to begin so that there is room to get square and in the middle: toward the line on one turn, and square again on the other. */
export function runUp(kind: Docker, g: Gate, s: Stand) {
  if (lined(kind, g, s)) return 0; const R = tightest(kind) * 2.4, q = axle(kind, s), ok = offOk(kind, g) * 0.6, turn = Math.sign(s.turn) * Math.max(0, Math.abs(s.turn) - askew(kind) * 0.6), at = Math.sign(q.y) * Math.max(0, Math.abs(q.y) - ok), c = Math.cos(turn);
  const way = at - Math.sign(turn) * R * (1 - c) >= 0 ? 1 : -1, top = Math.acos(Math.max(-0.2, Math.min(1, (1 + c - way * at / R) / 2))); return s.gap + Math.max(0, R * (2 * Math.sin(top) - way * Math.sin(turn))) - q.x;
}
/** Which way to turn the wheel while backing out: until the machine is square with the door again. */
const wheelBack = (s: Stand): -1 | 0 | 1 => (Math.abs(s.turn) < 0.06 ? 0 : s.turn > 0 ? -1 : 1);

export interface Advice { goal: string; /** Turn of the wheel to show on the steering pad. */ steer: -1 | 0 | 1; /** Everything is right for the next step. */ ok: boolean }
/** Tells the driver one thing at a time. Keep one for each approach: it remembers that it asked for a new run. */
export class Coach {
  private redo = false; /** The way the wheel was last asked to go, and the gap at which that began. */ private way: Advice['steer'] = 0; private was: Advice['steer'] = 0; private from = 0;
  reset() { this.redo = false; this.way = this.was = 0; }
  /**
   * Which way to turn the wheel to come in along the line: 1 left, -1 right, 0 straight. It looks as far ahead as somebody needs to read it and turn back,
   * and does not call the other way right after the first, or whoever follows the words weaves up to the door.
   */
  private wheel(kind: Docker, g: Gate, s: Stand, v: number, lock: number): Advice['steer'] {
    const { a, ok } = bend(kind, g, ahead(kind, s, Math.min(LOOK * Math.abs(v), s.gap * 0.5), lock)), to = a > 0 ? 1 : -1, other = this.was !== 0 && to !== this.was && Math.abs(this.from - s.gap) < 2;
    if (this.way && to === this.way && Math.abs(a) > ok * 0.4) return this.way;
    const next = Math.abs(a) < ok * (other ? 4 : 1.3) ? 0 : to; if (this.way && next === -this.way) return this.way = 0; if (this.way && !next) this.from = s.gap; if (next) this.was = next; return this.way = next;
  }
  /** Coming up to a door with the loader or the truck. `checked` means the brake check is behind you. */
  dock(kind: Docker, g: Gate, s: Stand, pose: Pose, v: number, checked: boolean, /** Angle of the front wheels, radians, positive to the left. */ lock = 0): Advice {
    const loader = kind === 'loader', r = loader ? OK.belt : OK.cab, rest = Math.abs(v) <= STILL, straight = lined(kind, g, s), no = (goal: string, steer: Advice['steer'] = 0): Advice => ({ goal, steer, ok: false });
    if (!(s.gap <= 22 && Math.abs(s.off) < 12 && (this.redo || Math.abs(s.turn) < (s.gap <= 12 ? 1.4 : 1)))) return no(`Drive to the ${loader ? 'hold' : 'galley door'} with the yellow frame.`);
    /* A run that is 3 m too short hardly ever works out, so say it then, and not at the door. */ const need = runUp(kind, g, s), out = Math.min(16, Math.ceil(Math.max(7, need))); if (straight || s.gap >= out - 0.2 || s.gap > 6 && need < s.gap - 2) this.redo = false; else if (s.gap < 4 && need > s.gap + 0.8 || need > s.gap + 3 && s.gap < 13 || s.gap <= r[1]) this.redo = true;
    if (this.redo) { this.way = this.was = 0; const back = wheelBack(s); return no(`Too close to get in line from here. Back out to ${out} m${back ? `, wheel to the ${back > 0 ? 'left' : 'right'}` : ''}.`, back); }
    const turn = this.wheel(kind, g, s, v, lock), way = turn > 0 ? 'Steer left' : 'Steer right';
    if (turn && s.gap > r[1] + 0.15) return no(checked ? straight || Math.abs(landing(kind, s)) < offOk(kind, g) ? `${way} a little, to get square.` : `${way}, to get onto the yellow line.` : `${way}. Stop at the crossbar to check your brakes.`, turn);
    if (!checked) return no('Stop at the crossbar to check your brakes.');
    if (s.gap < r[0]) return no('Too close. Back off a little.');
    if (loader && !within(s.high, OK.beltHigh)) return no(!rest ? 'Stop, then set the height of the belt.' : s.high < 0 ? 'Raise the belt to the sill.' : 'Lower the belt to the sill.');
    if (s.gap > r[1]) return no(loader ? 'Creep in until the belt is 10 cm off.' : 'Creep in until you are 70 cm off.');
    return { goal: rest ? 'Good spot.' : 'That’s it. Stop.', steer: 0, ok: rest };
  }
  /** Bringing the carts to the foot of the belt. */
  carts(q: ReturnType<Train['at']>, v: number): Advice {
    const rest = Math.abs(v) <= STILL; if (cartOk(q)) return { goal: rest ? 'Good spot.' : 'That’s it. Stop.', steer: 0, ok: rest };
    return { steer: 0, ok: false, /* From where the words about the way there end: the tug is close by then, but its carts may still be a train's length off. */ goal: q.gap < 9 && Math.abs(q.along) < 14 ? (q.gap >= 1.7 ? `Cart ${q.i + 1} is ${how(q.gap - 1)} too far ${q.side > 0 ? 'left' : 'right'}.` : q.gap <= 0.25 && Math.abs(q.along) < 2 /* Farther on, a cart that comes round swings away again. */ ? 'Too tight. Back up, and leave room to stand.' : `Cart ${q.i + 1}: ${how(q.along)} ${q.along > 0 ? 'forward' : 'back'}.`) : 'Bring a cart alongside the low end of the belt.' };
  }
  /** Box and bridge of the catering truck. `h` is the height of the floor. */
  lift(g: Gate, h: number, gap: number): Advice {
    const d = h - g.sill, no = (goal: string): Advice => ({ goal, steer: 0, ok: false }); if (!within(d, OK.floorHigh)) return no(d > 0 ? 'Too high. The door swings out over the platform.' : 'Box up, to just under the sill.');
    return within(gap, OK.bridge) ? { goal: 'Good. Rails are up.', steer: 0, ok: true } : no(gap < OK.bridge[0] ? 'Too tight. Bridge in a little.' : 'Slide the bridge out. Stop before the skin.');
  }
}
/** The brake check counts in front of the door, not under some other part of the aircraft. */
export const atCheck = (s: Stand) => s.gap > OK.stop[0] && s.gap < OK.stop[1] && Math.abs(s.off) < 3 && Math.abs(s.turn) < 0.6;
/** Speed of the last metres, m/s. */
export const creep = (kind: Docker, gap: number) => (gap < 0.35 ? 0.14 : gap < 1 ? (kind === 'loader' ? 0.3 : 0.4) : gap < 2.2 ? 0.7 : 1.4);
/** The bridge slows down by itself close to the skin, m/s. */
export const bridgePace = (gap: number) => (gap < 0.09 ? 0.02 : gap < 0.25 ? 0.07 : 0.26);
