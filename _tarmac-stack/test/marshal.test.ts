import { expect, test } from 'vitest';
import { JOBS, grade } from '../src/marshal/levels.ts';
import { perform, Reader, type Kind, type Phase } from '../src/marshal/signals.ts';
import { lesson } from '../src/marshal/signs.ts';
import { AIRCRAFT } from '../src/engine/index.ts';

const show = (kind: Kind, phase: Phase, secs = 2.5) => { const r = new Reader(); let out = r.read(...perform('none', 0), 1 / 60, 'taxi').kind; for (let t = 0; t < 0.5; t += 1 / 60) r.read(...perform('ahead', t), 1 / 60, phase === 'arrive' ? 'arrive' : 'taxi'); for (let t = 0; t < secs; t += 1 / 60) out = r.read(...perform(kind, t), 1 / 60, phase).kind; return out; };
test.each([['ahead', 'taxi'], ['left', 'taxi'], ['right', 'taxi'], ['slow', 'taxi'], ['stop', 'taxi'], ['estop', 'taxi'], ['gate', 'arrive'], ['brakes', 'stopped']] as [Kind, Phase][])('%s is read while %s', (k, p) => expect(show(k, p)).toBe(k));
test('an outstretched right arm sends the aircraft to its own left', () => { const [l, r] = perform('left', 0); expect(r.u).toBe(1); expect(l.u).toBeLessThan(0.3); });
test('every job names a known aircraft', () => { for (const j of JOBS) for (const t of [j.type, ...j.parked.map(p => p.type)]) expect(AIRCRAFT[t], t).toBeTruthy(); });
test('parking nowhere near the mark earns nothing', () => { const r = { along: -20, across: 0, crooked: 0, gap: 9, touched: null, jolts: 0, lost: 0, needed: false, seconds: 9 }; expect(grade(r).wands).toBe(0); expect(grade({ ...r, along: 0.1 }).wands).toBe(3); });

import { Secure, reaches } from '../src/marshal/secure.ts';
import { tieRopes } from '../src/marshal/levels.ts';
test.each(JOBS.filter(j => j.spot))('$id: on its mark all three ropes reach, and one person can chock and tie it without touching a propeller', j => {
  const s = AIRCRAFT[j.type], pose = { x: -s.wheelbase, z: 0, yaw: 0 }, w = new Secure(s, pose, tieRopes(j, pose), { x: s.noseOverhang + 6, z: -1, yaw: Math.PI }); expect(w.ropes.every(r => r.ok)).toBe(true); const px = s.wheelbase + s.noseOverhang;
  while (w.next) w.pick(w.next); let t = 0, close = 9; for (; !w.over && t < 60; t += 1 / 30) { w.update(1 / 30); if (s.engines.prop) for (const k of s.engines.z ? [-1, 1] : [0]) { const at = { x: s.engines.z ? pose.x + s.engines.x + s.engines.length / 2 : px - s.wheelbase, z: k * s.engines.z }; close = Math.min(close, Math.hypot(w.x - at.x, w.z - at.z)); } }
  expect(t).toBeLessThan(45); expect(close).toBeGreaterThan(1.1);
});
test('a rope that does not reach costs wands', () => { const r = { along: 0.5, across: 0.2, crooked: 0, gap: 9, touched: null, jolts: 0, lost: 0, needed: false, seconds: 9 }; expect(grade(r).wands).toBe(3); expect(grade({ ...r, short: 1 }).wands).toBe(1); });
test('a little short of the anchors still gets tied, well short does not', () => {
  const j = JOBS.find(q => q.id === 'baron')!, s = AIRCRAFT[j.type], reach = (x: number) => tieRopes(j, { x: x - s.wheelbase, z: 0.2, yaw: 8 * Math.PI / 180 }).every(reaches); expect(reach(-0.36)).toBe(true); expect(reach(-1.6)).toBe(false);
  // What cannot be tied does not hold up the rest.
  const p = { x: -1.6 - s.wheelbase, z: 0, yaw: 0 }, w = new Secure(s, p, tieRopes(j, p), { x: s.noseOverhang + 6, z: -1, yaw: Math.PI }); expect(w.steps.some(q => q.short)).toBe(true); for (const q of w.steps) w.pick(q); for (let t = 0; t < 60 && !w.over; t += 1 / 30) w.update(1 / 30); expect(w.over).toBe(true);
});
test('the way each sign is shown to the player is the sign itself', () => { for (const [k, p] of [['gate', 'arrive'], ['ahead', 'taxi'], ['left', 'taxi'], ['right', 'taxi'], ['slow', 'taxi'], ['stop', 'taxi'], ['brakes', 'stopped'], ['cut', 'braked']] as [Kind, Phase][]) { const r = new Reader(); let got: Kind = 'none'; for (let t = 0; t < 1.6; t += 1 / 60) got = r.read(...lesson(k, t), 1 / 60, p).kind; expect(got, k).toBe(k); } });
test('thumbs pushed straight up at an ordinary pace are a stop, not an emergency stop', () => { const r = new Reader(); let got: Kind = 'none'; for (let t = 0; t < 1.2; t += 1 / 60) { const v = t < 0.5 ? -0.3 : Math.min(1, -0.3 + (t - 0.5) * 4), h = { u: 0.05, v, on: true }; const k = r.read(h, { ...h }, 1 / 60, 'taxi').kind; if (/stop/.test(k)) got = k; expect(k).not.toBe('estop'); } expect(got).toBe('stop'); });
