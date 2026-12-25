import { Filter, RATE, curve, dice, edges, finish, hiss, knock, peakOf, puff, seconds, strike, tame, wander, type Mode, type Sig } from './dsp.ts';

/** Speed of sound along a steel bar, m/s. */ const STEEL = 5050;
/** Ringing notes of a bar that is free at both ends (Euler-Bernoulli). `gyr` is the radius of gyration: a quarter of the width of a solid rod, about a third of a tube's. */
export function barNotes(length: number, gyr: number, count: number) { return Array.from({ length: count }, (_, i) => { const b = i ? (i + 1.5) * Math.PI : 4.73004; return b * b / (2 * Math.PI * length * length) * STEEL * gyr; }); }
/** The towbar: 3.5 m of 76 mm tube. */ export const TOWBAR = barNotes(3.5, 0.0255, 13);
/** The hitch pin: 50 mm across, 0.26 m long. */ export const PIN = barNotes(0.26, 0.0125, 3);

/** Long waves barely push the air, so the lowest bending notes are weak, and rubber tyres and loose joints soak the bar up. */
const barModes = (seed: number, ring: number): Mode[] => { const d = dice(seed); return TOWBAR.map((hz, i) => [hz * (1 + (d() - 0.5) * 0.02), Math.min(1, hz / 420) * (0.35 + 0.65 * d()) / (1 + i * 0.09), ring * (0.55 + 0.45 * d()) / (1 + hz / 2600)] as Mode); };
/** Small stiff parts: the ring eyes, the hitch plate and the bumper. */
const plate = (seed: number, from: number, to: number, n: number, t60: number): Mode[] => { const d = dice(seed); return Array.from({ length: n }, (_, i) => [from * (to / from) ** ((i + d() * 0.8) / n), 0.3 + 0.7 * d(), t60 * (0.4 + 0.6 * d())] as Mode); };
/** The tug's body takes the blow: a dull, short thump. */ const BODY: Mode[] = [[62, 1, 0.16], [94, 0.9, 0.14], [147, 0.7, 0.11], [236, 0.55, 0.09]];

/** Struck steel starts with a spike far above the rest. Rounding it off a little lets the ring be heard without the first instant overloading a phone. */
const round = (x: Sig) => tame(x, peakOf(x) * 0.5);

/** Ring against ring as the slack runs out. `hard` is 0 for a creep and 1 for a hit that should worry you. */
export function clunk(hard: number, seed = 1): Sig {
  const x = seconds(0.9), d = dice(seed), at = Math.round(0.004 * RATE), f = knock(0.6 - 0.34 * hard);
  // Steel meets steel for well under a millisecond, and a harder hit is shorter still, so it is brighter and not only louder.
  strike(x, at, knock(2.6), BODY, 0.5 + 0.35 * hard); strike(x, at, f, barModes(seed, 0.34 + 0.3 * hard), 0.7 + 0.35 * hard); strike(x, at, f, plate(seed + 5, 620, 2900, 9, 0.12), 0.62 + 0.5 * hard); strike(x, at, knock(0.2), plate(seed + 6, 2600, 7600, 7, 0.06), 0.32 + 0.5 * hard);
  // The rings are loose on each other, so they chatter once or twice after the first contact.
  let t = at; for (let i = 0, g = 0.42; i < 2 + Math.round(hard * 2); i++, g *= 0.48) { t += Math.round((0.021 + d() * 0.026) * RATE); strike(x, t, knock(0.25), plate(seed + 9 + i, 900, 4200, 7, 0.07), g * 0.85); strike(x, t, knock(1.4), BODY, g * 0.35); }
  return edges(finish(round(x), 0.85, 40), 0.001, 0.05);
}
/** The hitch pin: slides down through three eyes, drops, and its head lands on the top ring. */
export function pinDrop(): Sig {
  const x = seconds(1.3), d = dice(17), pin: Mode[] = [...PIN.map((hz, i) => [hz, 0.55 / (i + 1), 0.16] as Mode), [STEEL / 2 / 0.26, 0.22, 0.1]], rings = plate(31, 1250, 5200, 8, 0.13), scrape = new Filter('band', 3100, 1.1), low = new Filter('high', 900);
  puff(x, Math.round(0.02 * RATE), 0.2, 0.05, 0.09, 0.22, [scrape, low], 7);
  for (const [t, g] of [[0.07, 0.16], [0.128, 0.22], [0.171, 0.3]]) { const a = Math.round(t * RATE); strike(x, a, knock(0.12), pin, g * 1.5); strike(x, a, knock(0.2), rings, g * 1.2); }
  // The head lands: the whole joint takes it.
  let a = Math.round(0.235 * RATE), g = 1; for (let i = 0; i < 4; i++) { strike(x, a, knock(0.14 + i * 0.03), pin, g * 1.1); strike(x, a, knock(0.25), rings, g * 1.15); strike(x, a, knock(0.5), barModes(40 + i, 0.4), g * 0.8); strike(x, a, knock(2.2), BODY, g * 0.42); a += Math.round((0.075 * 0.62 ** i + d() * 0.004) * RATE); g *= 0.36; }
  return edges(finish(round(x), 0.85, 40), 0.002, 0.05);
}
/** A pin that shears: a crack, then the bar springs back and rings. */
export function pinSnap(): Sig {
  const x = seconds(1.6), a = Math.round(0.004 * RATE); puff(x, a, 0.05, 0.0002, 0.006, 1.6, [new Filter('band', 2700, 0.5)], 51); strike(x, a, knock(0.08), plate(52, 1100, 9000, 14, 0.09), 1.6); strike(x, a, knock(0.3), barModes(53, 0.95), 1.1); strike(x, a, knock(2), BODY, 1.6);
  const b = Math.round(0.115 * RATE); strike(x, b, knock(0.4), barModes(54, 0.7), 0.7); strike(x, b, knock(0.25), plate(55, 700, 3600, 9, 0.1), 0.7); const c = Math.round(0.31 * RATE); strike(x, c, knock(0.5), barModes(56, 0.5), 0.32); strike(x, c, knock(0.25), plate(57, 900, 3400, 8, 0.08), 0.32);
  return edges(finish(round(x), 0.9, 40), 0.0005, 0.1);
}
/** Thin aluminium giving way: a hollow boom from the skin panels, a run of small buckles, and a creak. */
export function crunch(hard: number, seed = 3): Sig {
  const x = seconds(1.2), d = dice(seed), skin = plate(seed + 60, 170, 1500, 16, 0.2), tin = plate(seed + 61, 1300, 6200, 12, 0.07), a = Math.round(0.004 * RATE);
  strike(x, a, knock(2.2), [[88, 1, 0.22], [131, 0.8, 0.2], [205, 0.7, 0.17]], 0.7); strike(x, a, knock(0.5), skin, 0.75); strike(x, a, knock(0.12), tin, 0.7);
  const len = 0.12 + 0.34 * hard, n = Math.round(9 + 34 * hard); for (let i = 0; i < n; i++) { const u = d() ** 1.4, t = a + Math.round(u * len * RATE), g = (1 - u) * (0.12 + 0.4 * d()); strike(x, t, knock(0.1 + d() * 0.15), tin.slice(i % 6, i % 6 + 5), g * 1.7); strike(x, t, knock(0.5), skin.slice(i % 9, i % 9 + 6), g * 0.55); }
  return edges(finish(round(x), 0.85, 40), 0.001, 0.1);
}

/** Two rubber chocks on a rope: thrown down, then kicked up against the tyre. `out` is the same pair pulled away. */
export function chocks(out = false): Sig {
  const x = seconds(1.7), d = dice(out ? 71 : 70), rub: Mode[] = [[118, 1, 0.07], [187, 0.95, 0.06], [306, 0.75, 0.05], [492, 0.5, 0.04], [760, 0.34, 0.03], [1180, 0.2, 0.022]];
  const drop = (t: number, g: number) => { const a = Math.round(t * RATE), k = 0.93 + d() * 0.14; strike(x, a, knock(1.7), rub.map(([h, v, q]) => [h * k, v, q] as Mode), g); puff(x, a, 0.06, 0.001, 0.012, g * 0.32, [new Filter('band', 1700, 0.7)], Math.round(t * 1000)); };
  const drag = (t: number, len: number, g: number) => { const a = Math.round(t * RATE), n = Math.round(len * RATE), w = hiss(Math.round(t * 999)), b = new Filter('band', 1050, 0.8), c = new Filter('band', 3000, 0.7); let hold = 0; for (let i = 0; i < n; i++) { if (d() < 0.012) hold = 0.35 + 0.65 * d(); hold *= 0.9985; const e = Math.sin(Math.PI * i / n) ** 0.7, r = w(); x[a + i] += (b.run(r) * 0.62 + c.run(r) * 0.32) * e * g * hold; } };
  if (!out) { drop(0.02, 1); drop(0.095, 0.45); drop(0.15, 0.7); drop(0.215, 0.26); drag(0.52, 0.2, 0.75); drop(0.71, 0.6); drag(0.98, 0.17, 0.75); drop(1.14, 0.66); }
  else { drop(0.02, 0.5); drag(0.05, 0.42, 0.9); drop(0.5, 0.36); drag(0.62, 0.34, 0.8); drop(1.0, 0.7); drop(1.075, 0.35); drop(1.13, 0.2); }
  return edges(finish(round(x), 0.8, 50), 0.001, 0.05);
}

/** The hangar door: an American four-pole motor (1,725 rpm on 60 Hz), its gearbox and chain, and steel leaves rolling on a rail. */
export const DOOR = { motor: 1725 / 60, mains: 120, teeth: 17, end: 13 };
export function hangarDoor(): Sig {
  const x = seconds(DOOR.end), n = x.length, w = hiss(81), d = dice(82), run = curve([0.35, 0], [1.15, 1], [11.1, 1], [11.6, 0]), roll = new Filter('band', 170, 0.6), grit = new Filter('band', 900, 0.7), sway = wander(83, 13, 0.15, 0.8), quick = wander(84, 13, 3, 9); let m = 0, g = 0;
  const leaf = plate(85, 95, 1400, 18, 0.32), link = plate(86, 1500, 5200, 7, 0.035), box: Mode[] = [[410, 1, 0.05], [980, 0.8, 0.04], [2150, 0.6, 0.03]];
  for (let i = 0; i < n; i++) {
    const t = i / RATE, s = run(t), v = s * (1 + 0.012 * sway(t)); m += DOOR.motor * v / RATE; g += DOOR.motor * DOOR.teeth * v / RATE; const on = t > 0.35 && t < 11.15 ? 1 : 0, p = 2 * Math.PI;
    x[i] += 0.05 * on * (Math.sin(p * DOOR.mains * t) + 0.55 * Math.sin(p * 240 * t) + 0.3 * Math.sin(p * 360 * t)) + s * (0.045 * Math.sin(p * m) + 0.06 * Math.sin(p * g) * (1 + 0.4 * quick(t)) + 0.035 * Math.sin(p * g * 2) + 0.018 * Math.sin(p * g * 3)); const r = w(); x[i] += s * (roll.run(r) * 0.34 * (1 + 0.3 * quick(t)) + grit.run(r) * 0.06);
  }
  strike(x, Math.round(0.33 * RATE), knock(0.4), box, 0.5);
  for (let t = 0.7; t < 11.4; t += 0.105 / Math.max(0.3, run(t)) * (0.97 + d() * 0.06)) strike(x, Math.round(t * RATE), knock(0.15), link, 0.07 + 0.07 * d());
  // Rail joints under the rollers, and the leaf shaking after each.
  for (let t = 1.1; t < 11.3; t += 0.62 + (d() - 0.5) * 0.1) { const a = Math.round(t * RATE); strike(x, a, knock(1.6), leaf, 0.09 + 0.14 * d()); strike(x, a + Math.round(0.07 * RATE), knock(1.4), leaf, 0.05 + 0.06 * d()); }
  // It meets the stop.
  const e = Math.round(11.52 * RATE); strike(x, e, knock(2.4), [[58, 1, 0.4], [91, 0.9, 0.34], ...leaf.map(([h, k, q]) => [h, k, q * 2.2] as Mode)], 0.95); strike(x, e + Math.round(0.13 * RATE), knock(1.5), leaf, 0.3); strike(x, Math.round(11.16 * RATE), knock(0.4), box, 0.35);
  return edges(finish(tame(x, 1.1), 0.8, 35), 0.02, 0.4);
}

/** A referee's pea whistle: two close notes, with the pea chopping the air. */
export function whistle(): Sig {
  const x = seconds(0.62), w = hiss(91), b = new Filter('band', 2900, 3), slow = wander(92, 1, 3, 9); let a = 0, c = 0, p = 0;
  for (let i = 0; i < x.length; i++) { const t = i / RATE, e = Math.min(1, t / 0.014) * Math.min(1, (0.58 - t) / 0.03); if (e < 0) break; p += 41 * (1 + 0.05 * slow(t)) / RATE; const pea = 0.5 + 0.5 * Math.sin(2 * Math.PI * p), up = 1 - 0.05 * Math.exp(-t / 0.02); a += 2760 * up * (1 + 0.018 * pea) / RATE; c += 2965 * up * (1 - 0.012 * pea) / RATE; x[i] = e * ((0.42 + 0.58 * pea) * (Math.sin(2 * Math.PI * a) + 0.75 * Math.sin(2 * Math.PI * c)) * 0.5 + 0.09 * Math.sin(4 * Math.PI * a) + b.run(w()) * 0.25); }
  return finish(x, 0.8, 200);
}
