import { Filter, RATE, type Sig } from './dsp.ts';
import * as metal from './metal.ts'; import * as ground from './ground.ts'; import * as planes from './planes.ts'; import { ATIS, overRadio, speak } from './voice.ts';

export interface Made { /** One or two channels. */ data: Sig[]; /** Loudness of the loudest 0.4 s, in LUFS. */ loud: number }
export interface Entry {
  make: () => Sig | [Sig, Sig]; loop?: boolean;
  /** How loud it plays up close, in LUFS at its loudest. The tug idles at -29 in the game and pulls at -22, so the background stays under that. */ db: number;
  /** Takes long enough to make that it is done in the background. */ slow?: boolean;
}
export const SOUNDS = {
  wind: { make: ground.wind, loop: true, db: -38, slow: true },
  kingAirStart: { make: planes.kingAirStart, db: -16, slow: true }, kingAirIdle: { make: planes.kingAirIdle, loop: true, db: -17, slow: true },
  jetStart: { make: planes.jetStart, db: -15, slow: true }, jetIdle: { make: planes.jetIdle, loop: true, db: -18, slow: true },
  piston: { make: planes.pistonIdle, loop: true, db: -20, slow: true }, departure: { make: planes.departure, db: -27, slow: true },
  creep: { make: () => metal.clunk(0.12, 1), db: -27 }, clunkA: { make: () => metal.clunk(0.45, 2), db: -22 }, clunkB: { make: () => metal.clunk(0.5, 3), db: -22 }, bang: { make: () => metal.clunk(1, 4), db: -17 },
  pin: { make: metal.pinDrop, db: -20 }, snap: { make: metal.pinSnap, db: -14 }, crunch: { make: () => metal.crunch(0.35, 3), db: -17 }, crash: { make: () => metal.crunch(1, 4), db: -14 },
  chocksIn: { make: () => metal.chocks(), db: -22 }, chocksOut: { make: () => metal.chocks(true), db: -23 },
  door: { make: metal.hangarDoor, db: -20, slow: true }, whistle: { make: metal.whistle, db: -16 },
  dry: { make: ground.tyresDry, loop: true, db: -30, slow: true }, wet: { make: ground.tyresWet, loop: true, db: -29, slow: true }, snow: { make: ground.tyresSnow, loop: true, db: -27, slow: true },
  jointA: { make: () => ground.joint(1), db: -27 }, jointB: { make: () => ground.joint(2), db: -27 }, brakes: { make: ground.brakes, loop: true, db: -27 },
  atis: { make: () => overRadio(speak(ATIS)), db: -26, slow: true },
} satisfies Record<string, Entry>;
export type SoundId = keyof typeof SOUNDS;
export const entry = (id: SoundId): Entry => SOUNDS[id];

/** Loudness of the loudest 0.4 seconds, weighted as in ITU-R BS.1770 (fitted to this sample rate). A shorter sound counts as if silence followed. */
export function loudness(ch: Sig[]) {
  const n = ch[0].length, win = Math.round(RATE * 0.4), hop = win / 4, power = new Float64Array(n); for (const x of ch) { const shelf = new Filter('high', 1500, 0.5), low = new Filter('high', 38, 0.5); for (let i = 0; i < n; i++) { const v = x[i], y = low.run(v + 0.585 * shelf.run(v)); power[i] += y * y / ch.length; } }
  let best = 0; for (let a = 0; a === 0 || a + win <= n; a += hop) { let s = 0; for (let i = a; i < Math.min(n, a + win); i++) s += power[i]; best = Math.max(best, s / win); } return -0.691 + 10 * Math.log10(best + 1e-12);
}
export function make(id: SoundId): Made { const m = entry(id).make(), data = Array.isArray(m) ? m : [m]; return { data, loud: loudness(data) }; }
