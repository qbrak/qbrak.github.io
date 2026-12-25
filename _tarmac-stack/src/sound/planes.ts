import { Filter, RATE, curve, dice, edges, finish, fit, hiss, pink, rmsOf, seam, seconds, tame, wander, type Sig } from './dsp.ts';

/**
 * Aircraft engines from their published speeds. A propeller or fan sings at blades x turns per second, its blade-pass frequency.
 * Blade counts and idle speeds marked "estimate" were not found in a published source.
 */
export const PT6 = { /** Rated propeller speed, rpm (EASA IM.E.078). */ prop: 1700, /** Lowest propeller speed for standing on the ground, rpm (FAA A24CE, B300). */ idle: 1050, blades: 4, /** Gas generator at 100%, rpm (EASA IM.E.078). */ core: 37468, /** Low idle, share of the core speed (King Air 350 study guide). */ coreIdle: 0.62, /** First compressor stage, estimate. */ coreBlades: 16 };
export const PW535 = { /** Fan at 100%, rpm (EASA IM.E.048). */ fan: 15850, /** Core at 100%, rpm (same). */ core: 33970, /** Estimates. */ fanIdle: 0.28, coreIdle: 0.52, fanBlades: 22, coreBlades: 15, /** Nozzle, m, estimate. */ nozzle: 0.5 };
export const LYCOMING = { /** Rough ground idle of a direct-drive four, rpm. */ idle: 1000, cylinders: 4, blades: 2 };
/** Blade-pass frequency, Hz. */ export const bladePass = (rpm: number, blades: number) => rpm / 60 * blades;

/** One turn of a propeller as pressure at a point on the ramp: a sharp pulse for each blade, no two quite alike. */
function propTurn(blades: number, seed: number, sharp: number) {
  const N = 4096, t = new Float32Array(N), d = dice(seed); let mean = 0;
  for (let b = 0; b < blades; b++) { const g = 1 + (d() - 0.5) * 0.22, c = (b + (d() - 0.5) * 0.03) / blades; for (let i = 0; i < N; i++) { let p = i / N - c; p -= Math.round(p); const u = p * blades * sharp; t[i] += g * (Math.exp(-u * u) - 0.55 * Math.exp(-((u - 1.5) ** 2) * 0.7)); } }
  for (const v of t) mean += v / N; for (let i = 0; i < N; i++) t[i] -= mean; return (turns: number) => { const x = (turns - Math.floor(turns)) * N, i = x | 0, f = x - i; return t[i] * (1 - f) + t[(i + 1) % N] * f; };
}

interface PropState { /** Core speed, 0 to 1. */ ng: number; /** Propeller, rpm. */ np: number; /** Flame, 0 to 1. */ fire: number; /** Electric starter, 0 to 1. */ starter: number }
/** One or two turboprops. In a loop the state must not change. */
function turboprop(span: number, engines: number, state: (t: number) => PropState, loop: boolean, seed = 5) {
  const over = loop ? RATE : 0, n = Math.round(span * RATE), tone = new Float32Array(n), air = new Float32Array(n + over) as Sig;
  for (let e = 0; e < engines; e++) {
    // The second engine runs a touch faster: on the ground nothing keeps the propellers in step, and they beat against each other.
    const off = 1 + e * 0.0085, turn = propTurn(PT6.blades, seed + e, 3.1), w = hiss(seed * 31 + e), rough = pink(seed * 77 + e), swish = new Filter('band', 950, 0.55), slap = new Filter('band', 2600, 0.8), roar = new Filter('band', 330, 0.45), jet = new Filter('band', 1300, 0.5);
    const drift = wander(seed + 9 + e, span, 0.1, 0.7), quick = wander(seed + 19 + e, span, 1.5, 7), flutter = wander(seed + 29 + e, span, 3, 14); let prop = 0.13 * e, c1 = 0, c2 = 0, c3 = 0, st = 0;
    for (let i = 0; i < n + over; i++) {
      const t = i / RATE, s = state(loop ? 0 : t), sway = 1 + 0.0022 * drift(t), rev = loop ? fit(s.np * off / 60, span) : s.np * off / 60, shaft = s.ng * off * PT6.core / 60, k = s.np / PT6.idle, buzz = 1 + 0.0009 * quick(t);
      prop += rev * sway / RATE; const near = prop * PT6.blades, bp = near - Math.floor(near), beat = Math.exp(-((bp < 0.5 ? bp : 1 - bp) ** 2) * 28);
      const f1 = shaft * PT6.coreBlades; c1 += (loop ? fit(f1, span) : f1) * sway * buzz / RATE; c2 += (loop ? fit(shaft * 21, span) : shaft * 21) * sway * buzz / RATE; c3 += (loop ? fit(shaft * 8, span) : shaft * 8) * sway * buzz / RATE;
      if (i < n) {
        const loud = s.ng ** 1.6 * 2, far = e ? 0.62 : 1 /* The other engine stands behind the cabin. */; let x = turn(prop) * 0.62 * k ** 2.2 * (1 + 0.1 * flutter(t));
        x += loud * (0.17 * Math.sin(2 * Math.PI * c1) * (1 + 0.35 * flutter(t)) + 0.05 * Math.sin(2 * Math.PI * c2) * (1 + 0.4 * quick(t)) + 0.045 * Math.sin(2 * Math.PI * c3));
        if (s.starter > 0) { st += (90 + 760 * s.ng / 0.2 * 0.6) / RATE; const h = 2 * Math.PI * st; x += s.starter * (0.055 * Math.sin(h) + 0.03 * Math.sin(2 * h) + 0.04 * Math.sin(3 * h) + 0.035 * Math.sin(5 * h) + 0.045 * Math.sin(7 * h)); }
        tone[i] += x * far;
      }
      const r = w(); air[i] += swish.run(r) * k ** 2.4 * (0.12 + 0.72 * beat) * (1 + 0.15 * flutter(t)) + slap.run(r) * k ** 3 * 0.32 * beat + roar.run(rough()) * s.fire * 0.95 * (1 + 0.12 * quick(t)) + jet.run(r) * (0.24 * s.fire + 0.1 * s.ng);
    }
  }
  return { tone, air: loop ? seam(air, over) : air };
}
const mix = (a: ArrayLike<number>, b: ArrayLike<number>, ga = 1, gb = 1): Sig => { const y = new Float32Array(a.length); for (let i = 0; i < y.length; i++) y[i] = a[i] * ga + b[i] * gb; return y; };

/** Both engines of a King Air 350 at ground idle, as a loop. */
export function kingAirIdle(): Sig { const p = turboprop(8, 2, () => ({ ng: PT6.coreIdle, np: PT6.idle, fire: 1, starter: 0 }), true); return finish(tame(mix(p.tone, p.air), 1.9), 0.8, 25, true); }
/** How one PT6 starts: the starter turns the core, the igniters tick, it lights, and the propeller follows on its own turbine. */
export const PT6_START = { ng: curve([0.6, 0], [7.5, 0.18], [10, 0.23], [17, 0.42], [24, 0.6], [27, PT6.coreIdle]), np: curve([4, 0], [9.5, 60], [14, 260], [19, 610], [25.5, 1010], [29, PT6.idle]), fire: curve([8.4, 0], [8.9, 0.75], [10.5, 0.5], [20, 0.85], [27, 1]), starter: curve([0.4, 0], [0.7, 1], [15.6, 1], [16.2, 0]), light: 8.4, end: 32 };
export function kingAirStart(): Sig {
  const S = PT6_START, p = turboprop(S.end, 1, t => ({ ng: S.ng(t), np: S.np(t), fire: S.fire(t), starter: S.starter(t) }), false, 8), x = mix(p.tone, p.air), w = hiss(4), snap = new Filter('band', 3400, 1.2), low = new Filter('low', 190), body = pink(99);
  // Igniters: a spark about twice a second from just before the fuel goes in until the engine keeps itself going.
  for (let t = 6.8; t < 15.5; t += 0.47) { const a = Math.round(t * RATE); for (let i = 0; i < RATE * 0.012; i++) x[a + i] += snap.run(w()) * 2.1 * Math.exp(-i / RATE / 0.0016); }
  // It lights with a soft thump.
  for (let i = 0; i < RATE * 0.9; i++) { const t = i / RATE; x[Math.round(S.light * RATE) + i] += low.run(body()) * 3.2 * Math.min(1, t / 0.03) * Math.exp(-t / 0.16); }
  return edges(finish(tame(x, 1.5), 0.8), 0.05, 0.5);
}

interface JetState { n1: number; n2: number; fire: number }
/** A small business jet turbofan: fan tone, core whine, and the rush of the jet, which peaks near 0.2 x speed / nozzle width. */
function turbofan(span: number, state: (t: number) => JetState, loop: boolean, seed = 3) {
  const over = loop ? RATE : 0, n = Math.round(span * RATE), tone = new Float32Array(n), air = new Float32Array(n + over) as Sig, w = hiss(seed), rough = pink(seed + 1), E = PW535;
  const rush = new Filter('band', 100, 0.35), hollow = new Filter('band', 500, 0.6), intake = new Filter('band', 2000, 0.9), fizz = new Filter('band', 5200, 0.6), drift = wander(seed + 2, span, 0.1, 0.6), quick = wander(seed + 3, span, 2, 11), slow = wander(seed + 4, span, 0.4, 2.2); let a = 0, b = 0, c = 0, d = 0;
  for (let i = 0; i < n + over; i++) {
    const t = i / RATE, s = state(loop ? 0 : t), sway = 1 + 0.0016 * drift(t) + 0.0011 * quick(t), sh1 = s.n1 * E.fan / 60, sh2 = s.n2 * E.core / 60, hz = (f: number) => (loop ? fit(f, span) : f) * sway / RATE, bp = sh1 * E.fanBlades;
    a += hz(bp); b += hz(sh2 * E.coreBlades); c += hz(bp * 2); d += hz(sh2 * 6);
    if (i % 64 === 0) { const speed = 90 + 420 * s.n1 ** 1.2; rush.tune(Math.max(45, 0.2 * speed / E.nozzle * 1.35), 0.35); intake.tune(Math.max(300, bp), 0.9); }
    if (i < n) { const f = s.n1 ** 1.5, g = s.n2 ** 1.8; tone[i] = f * (1.1 * Math.sin(2 * Math.PI * a) * (1 + 0.3 * slow(t)) + 0.32 * Math.sin(2 * Math.PI * c) * (1 + 0.4 * quick(t))) + g * (0.34 * Math.sin(2 * Math.PI * b) * (1 + 0.3 * quick(t)) + 0.13 * Math.sin(2 * Math.PI * d)); }
    const r = w(), p = rough(); air[i] = rush.run(p) * s.fire * (0.35 + 7 * s.n1 ** 2.2) * (1 + 0.1 * quick(t)) + hollow.run(p) * s.fire * (0.5 + 2.2 * s.n1 ** 2) + intake.run(r) * 1.3 * s.n1 ** 1.4 * (1 + 0.15 * slow(t)) + fizz.run(r) * (0.16 * s.n2 ** 2 + 0.7 * s.n1 ** 2);
  }
  return { tone, air: loop ? seam(air, over) : air };
}
export function jetIdle(): Sig { const p = turbofan(8, () => ({ n1: PW535.fanIdle, n2: PW535.coreIdle, fire: 1 }), true); return finish(tame(mix(p.tone, p.air), 1.4), 0.8, 25, true); }
/** Start to idle, then the push of thrust that gets it rolling, and back. */
export const PW535_START = { n2: curve([0.5, 0], [6, 0.13], [9, 0.22], [16, 0.46], [20, 0.52], [23.5, 0.52], [27.5, 0.71], [30, 0.71], [33.5, 0.52]), n1: curve([3, 0], [8, 0.035], [15, 0.2], [20, 0.28], [23.8, 0.28], [28.2, 0.52], [30, 0.52], [34, 0.28]), fire: curve([6, 0], [6.6, 0.5], [18, 1]), end: 36 };
export function jetStart(): Sig { const S = PW535_START, p = turbofan(S.end, t => ({ n1: S.n1(t), n2: S.n2(t), fire: S.fire(t) }), false, 12); return edges(finish(tame(mix(p.tone, p.air), 2.4), 0.8), 0.05, 1); }

/**
 * An airliner leaving, heard from the ramp. The path is worked out and the sound follows from it: distance, late arrival, Doppler shift,
 * the air soaking up the high notes, and the ground reflection, whose hollow sweep moves as the plane climbs.
 */
export const DEPARTURE = { /** Runway 28R passes this close to the ramp, m (game map), and the roll starts this far before that point. */ side: 262, from: -1085, /** Estimates for a 737 or A320: m/s², lift-off speed in m/s, and share of the way it climbs. */ accel: 2.4, lift: 74, climb: 0.16, /** Nozzle width, m, and speed of the mixed jet, m/s (estimates). */ nozzle: 1.55, jet: 300, /** Seconds before the brakes come off. */ hold: 4, span: 58 };
/** Where it is after `t` seconds: metres along the runway from the closest point, and height. */
export function departurePath(t: number) { const D = DEPARTURE, s = Math.max(0, t - D.hold), tl = D.lift / D.accel, air = Math.max(0, s - tl), v = s < tl ? D.accel * s : Math.min(95, D.lift + 0.8 * air); return { x: D.from + (s < tl ? D.accel * s * s / 2 : D.accel * tl * tl / 2 + (D.lift + 6) * air), y: 3 + D.climb * (D.lift + 6) * Math.max(0, air - 2), v }; }
export function departure(): Sig {
  const D = DEPARTURE, n = Math.round(D.span * RATE), x = seconds(D.span), src = pink(41), src2 = pink(43), w = hiss(44), c = 340, len = 2048, ring = new Float32Array(len);
  const rumble = new Filter('band', 0.2 * D.jet / D.nozzle * 3, 0.32), mid = new Filter('band', 420, 0.5), air1 = new Filter('low', 1500, 0.6), air2 = new Filter('low', 1500, 0.6), buzz = new Filter('band', 210, 1.2), wob = wander(5, D.span, 0.3, 1.6), fast = wander(6, D.span, 2, 6), crackle = dice(8); let fan = 0, pop = 0, saw = 0;
  const power = curve([0, 0.12], [2.5, 0.4], [6.5, 1], [D.span, 0.95]); let r = 0, lag = 1100, tau = 0, cosA = 0, hz = 1, loud = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    if (i % 160 === 0) { const sent = t - lag / c, p = departurePath(sent); r = Math.hypot(p.x, p.y, D.side); lag = r; cosA = -p.x / r; const shift = 1 / (1 - p.v / c * cosA); hz = shift; tau = 2 * p.y * 1.7 / r / c * RATE; /* Notes above this lose 6 dB to the air on the way. */ const shut = Math.min(9000, 1000 * (1500 / r) ** 0.59); air1.tune(shut * 1.3, 0.6); air2.tune(shut * 2, 0.6); mid.tune(420 * shift, 0.5); rumble.tune(0.2 * D.jet / D.nozzle * 3 * shift, 0.32); /* The jet is loudest about 40 degrees off its tail. */ const tail = Math.exp(-((Math.acos(Math.max(-1, Math.min(1, -cosA))) - 0.75) ** 2) / 0.9); loud = power(sent) ** 2 * (0.25 + 1.1 * tail) * 900 / (r + 250) * (1 + 0.32 * wob(t)); }
    if (crackle() < 0.0011) pop = 1 + crackle(); pop *= 0.985; fan += 2950 * power(t - 3) * hz / RATE; saw += 78 * hz / RATE;
    const q = src(), s = rumble.run(q) * 1.15 + mid.run(src2()) * 0.8 * (1 + 0.15 * fast(t)) + buzz.run((saw - Math.floor(saw) - 0.5) * 0.12 * power(t) + pop * w() * 0.6) + 0.02 * Math.sin(2 * Math.PI * fan);
    let y = air2.run(air1.run(s)); ring[i % len] = y; const di = Math.min(len - 2, tau), k = di | 0, f = di - k; y += 0.62 * (ring[(i - k + len) % len] * (1 - f) + ring[(i - k - 1 + len) % len] * f); x[i] = y * loud;
  }
  return edges(finish(tame(x, rmsOf(x) * 5), 0.8), 1.5, 7);
}

/** A four-cylinder single at ground idle, as a loop: two blades and four cylinders, both near 33 times a second. */
export function pistonIdle(): Sig {
  const span = 8, n = span * RATE, turn = propTurn(2, 21, 4), w = hiss(22), rev = fit(LYCOMING.idle / 60, span), d = dice(9), drift = wander(24, span, 0.2, 0.9), p1 = new Filter('band', 125, 1.6), p2 = new Filter('band', 310, 1.8), p3 = new Filter('band', 820, 1.4), sw = new Filter('band', 1100, 0.6), valve = new Filter('band', 2700, 2), own = [1, 0.82, 1.1, 0.9], strokes = Math.round(rev * 2 * span), each = Array.from({ length: strokes }, (_, i) => own[i % 4] * (0.72 + 0.56 * d())), out = seconds(span), over = RATE, air = new Float32Array(n + over) as Sig;
  for (let pass = 0; pass < 2; pass++) { let phase = 0; for (let i = 0; i < n; i++) { const t = i / RATE; phase += rev * (1 + 0.008 * drift(t)) / RATE; const s = phase * 2, k = Math.floor(s) % strokes, u = (s - Math.floor(s)), push = each[k] * Math.min(1, u / 0.02) * Math.exp(-u / 0.085); const y = p1.run(push) * 1.7 + p2.run(push) * 1.5 + p3.run(push * (1 + 0.6 * w())) * 1.6 + turn(phase) * 0.16 + valve.run(u < 0.06 ? w() : 0) * 0.05; if (pass) out[i] = y; } }
  let phase = 0; for (let i = 0; i < n + over; i++) { phase += rev * (1 + 0.008 * drift(i / RATE)) / RATE; const q = phase * 2 - Math.floor(phase * 2); air[i] = sw.run(w()) * (0.1 + 0.42 * Math.exp(-((q - 0.4) ** 2) * 40)); }
  return finish(tame(mix(out, seam(air, over)), 1.3), 0.8, 25, true);
}
