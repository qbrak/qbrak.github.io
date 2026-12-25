import { expect, test } from 'vitest';
import { HOOKUPS, LEVELS, SHIFT, hookupLevel } from '../src/game/levels.ts';
import { LINES, ROWS, faceWest, lineOf, type Row } from '../src/game/tie-spots.ts';
import { AIRCRAFT, headX, patchesAt, patchesHit, toWorld } from '../src/engine/index.ts';
import { SITES } from '../src/render/billings.ts';
import { LAMPS } from '../src/render/yard.ts';
import { MAP } from '../src/render/billings-data.ts';
import { PARKED } from '../src/render/parked-planes.ts';
import { ORDERED } from '../src/game/one-order.ts';
import { JOB_LEVELS } from '../src/game/jobs/levels.ts';
import { ARRIVALS } from '../src/game/arrivals.ts';
import { JOBS, siteOf } from '../src/marshal/levels.ts';
import { SNOWS } from '../src/snow/jobs.ts';
import { LESSONS } from '../src/training/course.ts';

const all = [...LEVELS, ...SHIFT, ...SNOWS, ...LESSONS.flatMap(l => (l.practice ? [l.practice.level] : []))], outside = all.filter(l => !l.obstacles?.some(o => /^hangar/.test(o.name)));
test('every job outside with a small aircraft, or one of King Air size, ends on a tie-down', () => { for (const l of outside) if (!['snow-morning' /* goes to the door of the building */, 'shift-g36', 'first' /* a plain box, away from the lines */].includes(l.id) && l.aircraft.every(a => AIRCRAFT[a.type].group === 'Pistons' || ['c90', 'b350', 'pc12', 'c560', 'c56e', 'at8t'].includes(a.type))) expect(faceWest(l.site), l.id).toBe(true); });
test.each(all.filter(l => faceWest(l.site) && l.site !== 'open').map(l => [l.id, l] as const))('%s: wings over their spots, tail over its own, nose west', (_, l) => {
  const row = ROWS[l.site as Row]; for (const [type, p] of [...l.plan.map((p, i) => [l.aircraft[i].type, p] as const), ...(l.parked ?? []).filter(q => !['f18', 'g58', 'p180' /* wing far aft, slanting ropes */].includes(q.type) || q.type === 'g58' && l.site === 'small').map(q => [q.type, q.pose] as const)]) {
    const s = AIRCRAFT[type], near = Math.round(p.z / row.pitch) * row.pitch, w = s.wing, tail = toWorld({ x: headX(s) - s.length + s.noseOverhang, z: 0 }, p); expect(p.yaw).toBe(0); expect(p.z).toBeCloseTo(near, 6);
    /* The holes lie under the wing, fore and aft, and inside its span. */ expect(p.x + w.rootLeX).toBeGreaterThan(row.ahead); expect(p.x + w.rootLeX - w.rootChord).toBeLessThan(row.ahead); expect(s.span / 2).toBeGreaterThan(row.wing); expect(Math.abs(tail.x - (row.ahead - row.tail))).toBeLessThan(2.6);
  }
});
/** Every place where tow jobs leave an aircraft standing outside: the parked ones and those that are brought in. The three light singles of `pistons` start on the wrong line, which is what that job is about. */
const jobs = [...outside, ...JOB_LEVELS.filter(l => !l.job!.hall), ...HOOKUPS.map((_, i) => hookupLevel(i))];
test.each(jobs.filter(l => l.id !== 'snow-morning' /* goes to the door of the building */).map((l, i) => [`${l.id} ${i}`, l] as const))('%s: every aircraft on its own line, the rest on the open ramp', (_, l) => {
  expect(l.site).toBeDefined(); expect(l.site).not.toBe('ramp'); if (l.site === 'open') { expect(l.aircraft.every(a => lineOf(a.type) === 'small')).toBe(true); return; }
  if (l.site === 'apron') { /* A space in a row is for the big ones. A box to fill, or a puzzle, may have anything. */ if (l.id.startsWith('shift-')) for (const a of [...l.aircraft, ...l.parked ?? []]) expect(lineOf(a.type), a.type).toBe('apron'); return; }
  for (const a of [...l.aircraft, ...l.parked ?? []]) expect(lineOf(a.type), a.type).toBe(l.site);
});
test('the Hornet and the Air Tractors stand on the third line, further east than the others', () => { expect(all.find(l => l.id === 'shift-f18')!.site).toBe('back'); expect(all.find(l => l.id === 'shift-at8t')!.site).toBe('back'); expect(SITES.back.x).toBeLessThan(SITES.king.x); expect(SITES.king.x).toBeLessThan(SITES.small.x); });
test('no building stands behind the Hornet on the third line', () => { const at = SITES.back, r = AIRCRAFT.f18.span / 2 + 8; for (const b of MAP.near) { const xs = b.slice(1).filter((_, i) => i % 2 === 0), zs = b.slice(1).filter((_, i) => i % 2 === 1); if (Math.max(...xs) < at.x && Math.min(...xs) > at.x - 100) expect(Math.min(...zs) > at.z + r || Math.max(...zs) < at.z - r, `building ${b[0]}`).toBe(true); } });
test('no job outside starts, ends or has its box on a light pole', () => { for (const l of jobs.filter(q => q.site)) { const q = SITES[l.site!], front = l.back ?? Math.min(0, l.zone.z - l.zone.d / 2 + 5), o = 'spot' in q ? { x: q.x, z: q.z } : { x: q.x, z: q.z + 10 - front }; for (const [x, z] of LAMPS) { const at = { x: x - o.x, z: z - o.z }; if (Math.abs(l.zone.z) < 1000) expect(Math.abs(at.x - l.zone.x) < l.zone.w / 2 + 1 && Math.abs(at.z - l.zone.z) < l.zone.d / 2 + 1, l.id).toBe(false); for (const p of [...l.aircraft, ...l.parked ?? []]) expect(patchesHit(patchesAt(AIRCRAFT[p.type], p.pose), [{ name: 'pole', lo: 0, hi: 11, pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: at.x + a, z: at.z + b })) }]), `${l.id} ${p.type}`).toBe(false); } } });
test('what is waved in follows the same rule', () => { for (const a of ARRIVALS) { const j = JOBS.find(q => q.id === a.id)!, at = siteOf(j); expect(at, j.id).toBe(({ apron: 'stand', back: 'stand' } as Record<string, string>)[lineOf(j.type)] ?? lineOf(j.type)); for (const p of j.parked) expect(lineOf(p.type), `${j.id} ${p.type}`).toBe(lineOf(j.type)); if (at === 'stand') expect(SITES.stand.x + (j.lane ?? 0) - AIRCRAFT[j.type].span / 2).toBeGreaterThan(SITES.small.x + 3); } });
test('what is parked for show follows the same rule', () => { for (const p of PARKED) if (p.line in LINES) expect(lineOf(p.type), p.type).toBe(p.line); });
test('the open ramp is clear of the tie-downs: no job there reaches the front line', () => { for (const l of jobs.filter(q => q.site === 'apron')) for (const p of [...l.plan.map((q, i) => ({ q, t: l.aircraft[i].type })), ...(l.parked ?? []).map(q => ({ q: q.pose, t: q.type }))]) expect(SITES.apron.x + p.q.x - AIRCRAFT[p.t].span / 2, `${l.id} ${p.t}`).toBeGreaterThan(SITES.small.x + 5); });
test('the first job is a box on bare pavement, with no tie-down within reach', () => { for (const l of all.filter(q => q.site === 'open')) { expect(l.zone.ties).toBeUndefined(); expect(l.brief).toMatch(/box/); expect(l.brief + l.how).not.toMatch(/tie/); expect(SITES.open.x + l.zone.x - l.zone.w / 2 - SITES.small.x).toBeGreaterThan(25); } expect(all.find(l => l.id === ORDERED[0])!.site).toBe('open'); });
test('the spots of the jobs are painted ones, and nothing parked for show stands on them', () => { for (const k of ['small', 'king', 'back'] as const) { const s = SITES[k]; expect(((s.z - ({ small: -0.4, king: 11, back: -125.4 })[k]) / ROWS[k].pitch) % 1).toBeCloseTo(0, 6); expect(PARKED.some(p => p.x === s.x && Math.abs(p.z - s.z) < 1)).toBe(false); } });
