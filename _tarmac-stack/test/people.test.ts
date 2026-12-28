import { Tracks } from '../src/snow/tracks.ts';
import { describe, expect, it } from 'vitest';
// @ts-expect-error The project carries no types for Node.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { CAST, crowd, hands } from '../src/game/people/cast.ts';
import { BRIEFS, ENDS, LINES, type Line } from '../src/game/people/lines.ts';
import { RUNNING, Scold, WALKING } from '../src/game/people/running.ts';
import { DARTIN, Mouth, Temper } from '../src/game/people/dartin.ts';
import { SnowGame } from '../src/snow/dig.ts';
import { ankle, Gait, ride } from '../src/render/walker/figure-gait.ts';
import { reading, Talk } from '../src/game/people/talk.ts';
import { JOB_LEVELS } from '../src/game/jobs/levels.ts';
import { SNOWS } from '../src/snow/jobs.ts';
import { LEVELS, SHIFT, STACKS, type Level } from '../src/game/levels.ts';
import { COATS, JACKETS, NAMES, type Name } from '../src/render/people/asset.ts';
import { around, gapTo, LINE, stepAside } from '../src/render/people/ramp.ts';
import { Yard } from '../src/render/people/yard.ts';
import { PORCH } from '../src/render/front.ts';
import { FEELINGS, POSES } from '../src/render/people/poses.ts';

const all = (): Line[] => { const out: Line[] = []; for (const set of [BRIEFS, LINES, ENDS, RUNNING, { WALKING }] as Record<string, Line[]>[]) for (const l of Object.values(set)) for (const q of l) for (let k: Line | undefined = q; k; k = k.then) out.push(k); return out; };
const who = (l: Level) => crowd(l.id, l.aircraft.map(a => a.type));
const wait = (t: Talk, s: number) => { const said: Line[] = []; for (let i = 0; i < s * 20; i++) { const q = t.update(0.05); if (q) said.push(q); } return said; };

describe('running on the ramp', () => {
  const all: Name[] = ['lou', 'cody', 'walt', 'roz'], go = (s: Scold, seconds: number, running: boolean, near = all, icy = false) => { const out: Line[] = []; for (let t = 0; t < seconds; t += 0.05) { const q = s.update(0.05, running, true, icy, () => near); if (q) out.push(q); } return out; };
  it('gets a complaint soon, then ever fewer, from different people and only from those who see it', () => {
    const s = new Scold(() => 0.4), first = go(s, 2, true); expect(first.length).toBe(1); expect(go(s, 15, true)).toEqual([]); const more = [...first, ...go(s, 183, true)]; expect(more.length).toBeGreaterThan(3); expect(more.length).toBeLessThan(7); expect(new Set(more).size).toBe(more.length); for (let i = 1; i < more.length; i++) expect(more[i].who).not.toBe(more[i - 1].who); for (const q of more) expect(all).toContain(q.who);
  });
  it('says nothing to somebody who walks, runs a few steps, or runs where nobody is', () => { const s = new Scold(() => 0); expect(go(s, 60, false)).toEqual([]); expect(go(s, 0.8, true)).toEqual([]); go(s, 5, false); expect(go(s, 60, true, [])).toEqual([]); });
  it('knows ice, and says thank you once', () => { const s = new Scold(() => 0); const q = go(s, 2, true, ['lou'], true); expect(RUNNING.ice).toContain(q[0]); expect(go(s, 5, false, ['lou'])).toEqual([WALKING[0]]); go(s, 40, true, ['lou']); expect(go(s, 9, false, ['lou'])).toEqual([]); });
  it('never runs out of words', () => { const s = new Scold(() => 0.9); for (let i = 0; i < 60; i++) { s.begin(); expect(go(s, 2, true, ['merle']).length).toBe(1); } });
});

describe('people', () => {
  it('has a baked shape and pictures for everyone, with the bones the figure needs', () => {
    for (const n of NAMES) { for (const f of ['.json', '.webp', 'N.webp', '-s.webp', 'N-s.webp']) expect(existsSync(`public/people/${n}${f}`)).toBe(true); const h = JSON.parse(readFileSync(`public/people/${n}.json`, 'utf8')).head; const bones = h.rig.map((r: { name: string }) => r.name); for (const b of ['hips', 'spine', 'chest', 'neck', 'head', 'eyeL', 'eyeR', ...['L', 'R'].flatMap(s => ['clav', 'armA', 'armB', 'foreA', 'foreB', 'hand', 'fingA', 'fingB', 'thumbA', 'thumbB', 'thighA', 'thighB', 'shin', 'foot', 'toe'].map(k => k + s))]) expect(bones).toContain(b); const [a, b, c] = h.L.map((l: number[]) => l[1] / 3); expect(a).toBeLessThan(24000); expect(b).toBeLessThan(6500); expect(c).toBeLessThan(2000); expect(statSync(`public/people/${n}.json`).size).toBeLessThan(800e3); }
  });
  it('has rain jackets for the line crew that works outside, on the same bones, and for nobody else', () => {
    expect([...JACKETS].sort()).toEqual([...LINE].sort());
    for (const n of JACKETS) { for (const f of ['.json', '.webp', 'N.webp', '-s.webp', 'N-s.webp']) expect(existsSync(`public/people/${n}-rain${f}`)).toBe(true); const rig = (f: string) => JSON.parse(readFileSync(`public/people/${f}.json`, 'utf8')).head.rig.map((r: { name: string; parent: number }) => `${r.name} ${r.parent}`); expect(rig(`${n}-rain`)).toEqual(rig(n)); }
  });
  it('has two places on the bench under the awning, both on its seat, and none where there is no awning', () => {
    const y = new Yard(); expect(y.bench()).toEqual([]); (y as unknown as { g: object }).g = { at: { x: 0, z: 0 }, ramp: true }; const b = y.bench(), [l, r] = PORCH.awning; expect(b).toHaveLength(2);
    for (const p of b) { expect(p.x).toBeGreaterThan(l); expect(p.x).toBeLessThan(r); expect(p.x - 0.25).toBeGreaterThan(-10.75); expect(p.x + 0.25).toBeLessThan(-8.8); expect(p.z).toBeGreaterThan(-12.81); expect(p.z).toBeLessThan(-12.35); } expect(Math.abs(b[0].x - b[1].x)).toBeGreaterThan(0.8);
  });
  it('has winter clothes for whoever works outside, on the same bones', () => {
    for (const n of COATS) { for (const f of ['.json', '.webp', 'N.webp', '-s.webp', 'N-s.webp']) expect(existsSync(`public/people/${n}-winter${f}`)).toBe(true); const rig = (f: string) => JSON.parse(readFileSync(`public/people/${f}.json`, 'utf8')).head.rig.map((r: { name: string; parent: number }) => `${r.name} ${r.parent}`); expect(rig(`${n}-winter`)).toEqual(rig(n)); }
    for (const l of [...SHIFT, ...STACKS, ...LEVELS, ...JOB_LEVELS, ...SNOWS]) for (const n of [...who(l), ...hands(who(l))]) expect([...COATS, 'dot'], `${l.id} ${n}`).toContain(n);
  });
  it('gives two people work, and never the first two of a job, who wait with the player', () => { for (const l of LEVELS) { const c = who(l), h = hands(c); expect(h.length).toBe(2); expect(new Set([...c.slice(0, 2), ...h]).size).toBe(c.slice(0, 2).length + 2); } });
  it('keeps its steps short at the coarsest time step it is given', () => {
    for (const ice of [false, true]) { const g = new Gait(0.3); let x = 0; for (let i = 0; i < 60; i++) for (let k = 0; k < 4; k++) { x += 1.3 * 0.05; g.update(0.05, x, 0, 0, false, ice); expect(Math.hypot(g.feet[0].x - g.feet[1].x, g.feet[0].z - g.feet[1].z)).toBeLessThan(ice ? 0.8 : 1); } }
  });
  /** Walk a figure of ordinary size straight on, and note every frame. */
  const stroll = (v: number, sec = 8, every: number | (() => number) = 1 / 60, stop = Infinity) => { const g = new Gait(0.3, 0.86), out: { t: number; x: number; hips: number; phase: number; feet: { x: number; z: number; air: boolean; steps: number }[]; run: number }[] = []; let x = 0, s = 0; for (let t = 0, dt = 0; t < sec; t += dt) { dt = typeof every === 'number' ? every : every(); s += Math.max(-3 * dt, Math.min(2 * dt, (t > stop ? 0 : v) - s)); x += s * dt; g.update(dt, x, 0, 0, false, false); const legs = g.feet.map(f => { const n = ankle(f.pitch), d = f.x + n.x - x; return { flat: Math.abs(d), foot: n.y + f.lift, drop: 0 }; }); out.push({ t: t + dt, x, hips: g.sink(ride(g, legs, 0.86), legs, 0.86, dt), phase: g.phase, feet: g.feet.map(f => ({ x: f.x, z: f.z, air: f.air, steps: f.steps })), run: g.run }); } return out; };
  it('keeps a shoe where it came down until it is lifted, also while setting off and stopping', () => { for (const v of [0.4, 0.8, 1.3, 1.9, 2.7]) for (const dt of [1 / 60, 1 / 20]) { const q = stroll(v, 9, dt, 6); for (let i = 1; i < q.length; i++) for (const k of [0, 1]) if (!q[i].feet[k].air && !q[i - 1].feet[k].air) expect(Math.hypot(q[i].feet[k].x - q[i - 1].feet[k].x, q[i].feet[k].z - q[i - 1].feet[k].z)).toBe(0); const e = q.at(-1)!; for (const k of [0, 1]) { expect(e.feet[k].air).toBe(false); expect(Math.abs(e.feet[k].x - e.x)).toBeLessThan(0.14); } } });
  it('takes steps that fit the speed, jogs when in a hurry, and does not bob', () => {
    for (const [v, from, to, bob] of [[0.8, 0.52, 0.65, 0.045], [1.3, 0.66, 0.78, 0.055], [1.9, 0.78, 0.9, 0.085], [2.7, 0.88, 1.05, 0.08]]) { const q = stroll(v, 10).filter(o => o.t > 4), n = q.at(-1)!.feet[0].steps - q[0].feet[0].steps, step = (q.at(-1)!.x - q[0].x) / n / 2; expect(step, `${v}`).toBeGreaterThan(from * 0.93); expect(step, `${v}`).toBeLessThan(to * 1.07); const h = q.map(o => o.hips); expect(Math.max(...h) - Math.min(...h), `${v}`).toBeLessThan(bob); expect(q.at(-1)!.run > 0.9, `${v}`).toBe(v > 2); }
    // Never a lunge, not even with the first steps.
    for (const v of [1.3, 1.9, 2.7]) for (const o of stroll(v, 9, 1 / 60, 6)) { const [a, b] = o.feet; if (!a.air && !b.air) expect(Math.abs(a.x - b.x), `${v} ${o.t}`).toBeLessThan(1); }
  });
  it('leaves its prints where the shoes are', () => { const seen: number[][] = [], dig = { layer: { print: (...a: number[]) => seen.push(a), settle() {} }, steps: new Tracks() }, tread = (steps: number, x: number) => SnowGame.prototype.tread.call(dig as unknown as SnowGame, 0.1, [{ key: 'lou0', x, z: 2, yaw: 0.5, steps }]); tread(4, 1); tread(4, 1); expect(seen).toEqual([]); tread(5, 1.7); tread(5, 1.7); expect(seen).toEqual([[1.7, 2, 0.5]]); });
  it('keeps every line short, in plain characters, and never said twice in the script', () => {
    const seen = new Set<string>(); for (const q of all()) { expect(CAST[q.who]).toBeTruthy(); expect(q.text.length, q.text).toBeLessThanOrEqual(108); expect(q.text).toMatch(/^[\x20-\x7e]+$/); expect(seen.has(q.text), q.text).toBe(false); seen.add(q.text); if (q.mood) expect(FEELINGS[q.mood]).toBeTruthy(); if (q.act) expect(POSES[q.act]).toBeTruthy(); } expect(seen.size).toBeGreaterThan(130);
  });
  it('has a brief and a small crowd for every job', () => { for (const l of [...SHIFT, ...STACKS, ...LEVELS, ...JOB_LEVELS, ...SNOWS]) { expect(BRIEFS[l.id], l.id).toBeTruthy(); const c = crowd(l.id, l.aircraft.map(a => a.type)); expect(c.length).toBeLessThanOrEqual(3); expect(new Set(c).size).toBe(c.length); } });
  it('leaves quiet between remarks, and lets an accident cut in', () => {
    const t = new Talk(() => 0.3); t.job(['v35']); expect(t.cue('hooked')).toBeNull(); wait(t, 5); const q = t.cue('hooked')!; expect(q).toBeTruthy(); expect(t.cue('tight')).toBeNull(); const c = t.cue('contact')!; expect(LINES.contact).toContain(c); expect(t.now).toBe(c); wait(t, reading(c.text) + 1); expect(t.now).toBeNull(); expect(t.cue('tight')).toBeNull(); wait(t, 9); expect(t.cue('tight', 'x')).toBeTruthy(); wait(t, 30); expect(t.cue('tight', 'x')).toBeNull();
  });
  it('answers a question, and drops the answer when something happens first', () => {
    const t = new Talk(() => 0); t.job(['c208']); wait(t, 30); const q = t.cue('chat')!; expect(q.then).toBeTruthy(); expect(wait(t, 10)).toEqual([q.then]); wait(t, 40); const r = t.cue('chat')!; expect(r.then).toBeTruthy(); t.cue('ram'); expect(wait(t, 12)).toEqual([]);
  });
  it('goes through all the remarks before it repeats one', () => { const t = new Talk(() => 0.6), seen = new Set<Line>(); t.job(['c208']); const n = LINES.ram.length; for (let i = 0; i < n; i++) { wait(t, 12); seen.add(t.cue('ram')!); } expect(seen.size).toBe(n); });
  it('is silent when switched off', () => { const t = new Talk(); t.on = false; wait(t, 60); expect(t.cue('contact')).toBeNull(); expect(t.cue('chat')).toBeNull(); });
  const box = (x: number, z: number, w: number, d: number) => [{ x: x - w, z: z - d }, { x: x + w, z: z - d }, { x: x + w, z: z + d }, { x: x - w, z: z + d }];
  it('rises and falls the same over the left foot and the right one, and never drops or pops up from one frame to the next', () => {
    const phone = () => { let s = 7; return () => { s = (s * 16807) % 2147483647; return [1 / 60, 1 / 60, 1 / 30, 1 / 60, 1 / 20][s % 5]; }; };
    for (const v of [0.6, 1, 1.3, 1.6, 1.9, 2.1, 2.7, 3]) for (const every of [1 / 60, 1 / 30, 1 / 120, phone()]) {
      const w = stroll(v, 12, every, 9), at = `${v} m/s`; for (let i = 3; i < w.length; i++) { const up = (k: number) => (w[k].hips - w[k - 1].hips) / (w[k].t - w[k - 1].t); if (w[i].t > 1) expect(Math.abs(up(i) - up(i - 1)), `${at} after ${w[i].t.toFixed(2)} s`).toBeLessThan((w[i].t > 4 && w[i].t < 9 ? 0.03 : 0.4) + 8 * Math.max(w[i].t - w[i - 1].t, w[i - 1].t - w[i - 2].t)); }
      const steady = w.filter(q => q.t > 4 && q.t < 9), half = (o: number) => Array.from({ length: 8 }, (_, i) => { const l = steady.filter(q => { const p = (q.phase + o) % 1; return p >= i / 16 && p < (i + 1) / 16; }); return l.length > 5 ? l.reduce((s, q) => s + q.hips, 0) / l.length : NaN; }), r = half(0), l = half(0.5);
      r.forEach((y, i) => { if (y && l[i]) expect(Math.abs(y - l[i]), at).toBeLessThan(0.006); }); /* One wave for each step: up once and down once. */ if (every === 1 / 120) { const ys = r.map((y, i) => (y + l[i]) / 2), turns = ys.filter((y, i) => (y - ys[(i + 7) % 8]) * (ys[(i + 1) % 8] - y) < 0).length; expect(turns, at).toBe(2); }
    }
  });
  it('steps out of the way and walks round things', () => {
    expect(gapTo({ x: 0, z: 0 }, box(0, 0, 1, 1))).toBe(0); expect(gapTo({ x: 3, z: 0 }, box(0, 0, 1, 1))).toBeCloseTo(2); const h = [box(0, 0, 2, 2)], q = stepAside({ x: 2.5, z: 0 }, h, 3)!; expect(gapTo(q, h[0])).toBeGreaterThanOrEqual(3);
    let p = { x: -6, z: 0.2 }; const to = { x: 6, z: 0 }; for (let i = 0; i < 400 && Math.hypot(p.x - to.x, p.z - to.z) > 0.3; i++) { const g = around(p, to, h), d = Math.hypot(g.x - p.x, g.z - p.z) || 1, s = Math.min(d, 0.2); p = { x: p.x + (g.x - p.x) / d * s, z: p.z + (g.z - p.z) / d * s }; expect(gapTo(p, h[0])).toBeGreaterThan(0.2); } expect(Math.hypot(p.x - to.x, p.z - to.z)).toBeLessThanOrEqual(0.3);
  });
  it('lets Male Dartin swear, with stars in it and in short lines', () => {
    for (const [k, list] of Object.entries(DARTIN) as [string, Line[]][]) { expect(new Set(list.map(q => q.text)).size, k).toBe(list.length); for (const q of list) { expect(q.who).toBe('dartin'); expect(q.text.length, q.text).toBeLessThanOrEqual(108); expect(q.text).toMatch(/^[\x20-\x7e]+$/); expect(q.text).not.toMatch(/fuck|shit/i); if (q.act) expect(POSES[q.act]).toBeTruthy(); } }
  });
  it('gives the answers he is known for first, and then all the others before one comes back', () => {
    const m = new Mouth(() => 0.4), said = DARTIN.talk.map(() => m.next('talk').text); expect(said.slice(0, 4)).toEqual(['F*** off.', 'I wanna go fishin.', 'Would you like some bear meat?', 'There is not enough guys here.']); expect(new Set(said).size).toBe(said.length); expect(said).toContain(m.next('talk').text);
    expect(m.next('spray').text).toMatch(/^Get this .* out of here! People eat here!$/); m.next('spray'); m.restart('spray'); expect(m.next('spray').text).toMatch(/People eat here/);
  });
  it('has him come out when the tug stands about, never because you go slowly or stop to look, and not again soon', () => {
    const until = (t: Temper, moving: boolean) => { let s = 0; while (!t.step(0.1, moving) && s < 1999) s += 0.1; return s; }, first = new Temper(), a = until(first, false); expect(until(new Temper(), true)).toBeGreaterThan(1900); expect(a).toBeGreaterThan(80); expect(a).toBeLessThan(100); expect(until(first, false)).toBeGreaterThan(a * 1.5);
    // A careful driver: twenty-five seconds of looking after every ten of creeping, for half an hour.
    const careful = new Temper(); let came = 0; for (let i = 0; i < 18000; i++) if (careful.step(0.1, i % 350 < 100)) came++; expect(came).toBe(0);
  });
});
