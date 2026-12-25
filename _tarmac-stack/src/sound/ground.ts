import { Filter, RATE, dice, edges, finish, hiss, knock, pink, seam, seconds, strike, tame, wander, type Mode, type Sig } from './dsp.ts';

/** Wind over an open ramp, two channels that share the gusts but not the detail. `whine` is the thin note it makes at a building's edge. */
export function wind(): [Sig, Sig] {
  const span = 24, n = span * RATE, over = RATE * 2, gust = wander(101, span, 0.04, 0.2, 5), flurry = wander(102, span, 0.25, 1.1, 7), side = [wander(103, span, 0.1, 0.5), wander(104, span, 0.1, 0.5)], pitch = wander(105, span, 0.05, 0.3);
  const make = (ch: number): Sig => {
    const x = new Float32Array(n + over) as Sig, p = pink(110 + ch), w = hiss(120 + ch), deep = new Filter('low', 170, 0.6), mid = new Filter('band', 420, 0.5), high = new Filter('band', 1250, 0.55), whine = new Filter('band', 640, 13), whine2 = new Filter('band', 930, 16);
    for (let i = 0; i < x.length; i++) {
      const t = i / RATE, g = Math.max(0.45, 0.7 + 0.36 * gust(t) + 0.18 * flurry(t) + 0.12 * side[ch](t));
      // Harder wind is brighter as well as louder: the note of an edge rises with its speed.
      if (i % 64 === 0) { mid.tune(260 + 330 * g, 0.5); high.tune(800 + 900 * g, 0.55); const h = 420 + 330 * g + 50 * pitch(t); whine.tune(h, 13); whine2.tune(h * 1.47, 16); }
      const q = p(), r = w(); x[i] = deep.run(q) * 0.75 * g ** 1.5 + mid.run(q) * 1.25 * g ** 1.7 + high.run(r) * 0.17 * g ** 2.4 + (whine.run(r) * 0.3 + whine2.run(r) * 0.12) * Math.max(0, g - 0.45) ** 1.5;
    } return seam(x, over);
  };
  const a = make(0), b = make(1); return [finish(a, 0.7, 30, true), finish(b, 0.7, 30, true)];
}

/** Solid tyres rolling on a concrete ramp at 1 m/s: a low rumble and grit popping under the tread. */
export function tyresDry(): Sig {
  const span = 6, over = RATE, x = new Float32Array(span * RATE + over) as Sig, p = pink(131), w = hiss(132), d = dice(133), low = new Filter('band', 190, 0.6), mid = new Filter('band', 560, 0.7), lug = wander(134, span, 5, 9, 4), slow = wander(135, span, 0.3, 1.5), pops = new Filter('band', 2300, 0.9), sand = new Filter('band', 3600, 0.7); let pop = 0;
  for (let i = 0; i < x.length; i++) { const t = i / RATE, r = w(), q = p(); if (d() < 60 / RATE) pop = 0.25 + d() ** 3 * 2.1; pop *= 0.991; x[i] = (low.run(q) * 0.95 + mid.run(q) * 0.75) * (1 + 0.22 * lug(t) + 0.2 * slow(t)) + pops.run(r * pop) * 0.72 + sand.run(r) * 0.035; }
  return finish(tame(seam(x, over), 1.1), 0.8, 40, true);
}
/** The same on wet concrete: water torn off the tread. */
export function tyresWet(): Sig {
  const span = 6, over = RATE, x = new Float32Array(span * RATE + over) as Sig, p = pink(141), w = hiss(142), d = dice(143), low = new Filter('band', 210, 0.6), spray = new Filter('band', 3300, 0.5), slosh = new Filter('band', 1100, 0.8), lug = wander(144, span, 5, 10, 5), slow = wander(145, span, 0.3, 1.8), drop = new Filter('band', 1900, 3); let e = 0;
  for (let i = 0; i < x.length; i++) { const t = i / RATE, r = w(), q = p(); if (d() < 34 / RATE) e = 0.3 + 0.9 * d(); e *= 0.9965; x[i] = low.run(q) * 0.55 + spray.run(r) * 0.36 * (1 + 0.28 * lug(t) + 0.22 * slow(t)) + slosh.run(r) * 0.26 * (1 + 0.4 * lug(t)) + drop.run(r * e) * 0.5; }
  return finish(tame(seam(x, over), 1.1), 0.8, 40, true);
}
/**
 * Cold, packed snow at 1 m/s. Each tread block crushes its own patch in a run of tiny breaks, and below about -10 °C the grains no longer
 * slide on a film of water but rub, so the snow also squeaks.
 */
export function tyresSnow(): Sig {
  const span = 6, over = Math.round(RATE * 0.4), x = new Float32Array(span * RATE + over) as Sig, d = dice(151), body = new Filter('band', 480, 0.7), crisp = new Filter('band', 1700, 0.6), tick = new Filter('band', 3900, 0.8), w = hiss(152), press = new Float32Array(x.length);
  // Four tyres, tread blocks about 14 cm apart, each a little out of step.
  for (let wheel = 0; wheel < 4; wheel++) for (let t = d() * 0.14; t < span + 0.4; t += 0.14 * (0.82 + 0.36 * d())) { const a = Math.round(t * RATE), len = Math.round((0.07 + 0.07 * d()) * RATE), g = 0.35 + 0.65 * d(); for (let i = 0; i < len && a + i < press.length; i++) press[a + i] += g * Math.sin(Math.PI * i / len) ** 1.3; }
  let grain = 0; for (let i = 0; i < x.length; i++) { const q = press[i]; if (d() < q * 1500 / RATE) grain += 0.2 + 1.3 * d() ** 4; grain *= 0.955; const r = w() * grain; x[i] = body.run(r) * 1.15 + crisp.run(r) * 1 + tick.run(r) * 0.42; }
  // Squeaks: grains that stick and slip together, a few a second.
  for (let k = 0; k < span * 5; k++) { const a = Math.round((0.1 + d() * (span - 0.3)) * RATE), len = Math.round((0.03 + 0.06 * d()) * RATE), f0 = 850 + 1500 * d(), g = 0.03 + 0.11 * d() ** 2; let ph = 0; for (let i = 0; i < len; i++) { const u = i / len; ph += f0 * (1 + 0.22 * u) * (1 + 0.05 * (d() - 0.5)) / RATE; const s = ph - Math.floor(ph); x[a + i] += g * Math.sin(Math.PI * u) * (Math.sin(2 * Math.PI * ph) + 0.8 * (s - 0.5)); } }
  return finish(tame(seam(x, over), 1.4), 0.8, 60, true);
}
/** One axle over the sealed gap between two concrete slabs. */
export function joint(seed = 1): Sig { const x = seconds(0.4), d = dice(160 + seed), m: Mode[] = [[71, 1, 0.12], [112, 0.9, 0.1], [178, 0.7, 0.08], [290, 0.42, 0.06], [520, 0.22, 0.04]]; for (const t of [0.003, 0.012 + d() * 0.012]) strike(x, Math.round(t * RATE), knock(3 + d()), m.map(([h, g, q]) => [h * (0.95 + d() * 0.1), g, q] as Mode), 0.6 + 0.4 * d()); const e = Math.round(0.02 * RATE); strike(x, e, knock(0.5), [[1450, 0.1, 0.03], [2300, 0.07, 0.025]], 1); return edges(finish(x, 0.8, 45), 0.002, 0.05); }
/** Drum brakes taking hold, as a loop: a rub that pulses with the drum, and a faint groan. */
export function brakes(): Sig {
  const span = 4, over = RATE / 2, x = new Float32Array(span * RATE + over) as Sig, w = hiss(171), rub = new Filter('band', 1350, 0.8), dull = new Filter('band', 430, 1), turn = wander(172, span, 1.5, 3, 3), jit = wander(173, span, 4, 13); let g = 0;
  for (let i = 0; i < x.length; i++) { const t = i / RATE, r = w(); g += 236 * (1 + 0.02 * jit(t)) / RATE; const s = g - Math.floor(g); x[i] = (rub.run(r) * 0.6 + dull.run(r) * 0.8) * (1 + 0.45 * turn(t)) + (s - 0.5) * 0.07 * Math.max(0, turn(t)); } return finish(seam(x, over), 0.7, 60, true);
}

/**
 * The echo of a big steel hangar, for a convolver: first the walls, floor and roof worked out from its size, then a tail that dies in
 * about 3.4 s at low notes and faster at high ones (estimate for an empty building with a hard floor).
 */
export function hangarEcho(rate: number, w = 40, d = 32, h = 10, side = 0): Sig {
  const n = Math.round(rate * 2.4), x = new Float32Array(n), c = 340, src = [w * 0.42, 1, d * 0.6], ear = [w * 0.55 + side * 0.2, 1.7, d * 0.35], r = dice(180 + side), base = Math.hypot(...src.map((v, i) => v - ear[i]));
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 2; k++) { const bounces = Math.abs(i) + Math.abs(j) + Math.abs(k); if (!bounces) continue; const at = (m: number, size: number, s: number) => (m % 2 ? (m + 1) * size - s : m * size + s), dx = at(i, w, src[0]) - ear[0], dy = at(j, h, src[1]) - ear[1], dz = at(k, d, src[2]) - ear[2], q = Math.hypot(dx, dy, dz), t = Math.round((q - base) / c * rate); if (t > 0 && t < n - 2) { const g = 0.8 ** bounces * base / q * (r() < 0.5 ? -1 : 1); x[t] += g * 0.7; x[t + 1] += g * 0.3; } }
  const bands: [number, number, number][] = [[230, 3.4, 1], [700, 2.8, 0.8], [1900, 1.9, 0.62], [4800, 0.95, 0.4]], tail = dice(190 + side);
  for (const [hz, t60, g] of bands) { const f = new Filter('band', hz, 0.7, 0, rate); for (let i = 0; i < n; i++) { const t = i / rate; x[i] += f.run(tail() * 2 - 1) * g * 0.05 * Math.min(1, t / 0.05) * Math.exp(-6.91 * t / t60) * Math.min(1, (n - i) / rate / 0.3); } }
  let e = 0; for (const v of x) e += v * v; const k = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) x[i] *= k; return x;
}
