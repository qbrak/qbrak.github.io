import { expect, test } from 'vitest';
import { LEVELS, SHIFT } from '../src/game/levels.ts';
import { ROWS, faceWest, type Row } from '../src/game/tie-spots.ts';
import { AIRCRAFT, headX, toWorld } from '../src/engine/index.ts';
import { SITES } from '../src/render/billings.ts';
import { PARKED } from '../src/render/parked-planes.ts';
import { SNOWS } from '../src/snow/jobs.ts';
import { LESSONS } from '../src/training/course.ts';

const all = [...LEVELS, ...SHIFT, ...SNOWS, ...LESSONS.flatMap(l => (l.practice ? [l.practice.level] : []))], outside = all.filter(l => !l.obstacles?.some(o => /^hangar/.test(o.name)));
test('every job outside with a small aircraft, or one of King Air size, ends on a tie-down', () => { for (const l of outside) if (!['snow-morning' /* goes to the door of the building */, 'triangle' /* fills one box */].includes(l.id) && l.aircraft.every(a => AIRCRAFT[a.type].group === 'Pistons' || ['c90', 'b350', 'pc12', 'c560', 'c56e', 'at8t'].includes(a.type))) expect(faceWest(l.site), l.id).toBe(true); });
test.each(all.filter(l => faceWest(l.site)).map(l => [l.id, l] as const))('%s: wings over their spots, tail over its own, nose west', (_, l) => {
  const row = ROWS[l.site as Row]; for (const [type, p] of [...l.plan.map((p, i) => [l.aircraft[i].type, p] as const), ...(l.parked ?? []).filter(q => !['f18', 'g58', 'p180' /* wing far aft, slanting ropes */].includes(q.type) || q.type === 'g58' && l.site === 'small').map(q => [q.type, q.pose] as const)]) {
    const s = AIRCRAFT[type], near = Math.round(p.z / row.pitch) * row.pitch, w = s.wing, tail = toWorld({ x: headX(s) - s.length + s.noseOverhang, z: 0 }, p); expect(p.yaw).toBe(0); expect(p.z).toBeCloseTo(near, 6);
    /* The holes lie under the wing, fore and aft, and inside its span. */ expect(p.x + w.rootLeX).toBeGreaterThan(row.ahead); expect(p.x + w.rootLeX - w.rootChord).toBeLessThan(row.ahead); expect(s.span / 2).toBeGreaterThan(row.wing); expect(Math.abs(tail.x - (row.ahead - row.tail))).toBeLessThan(2.6);
  }
});
test('the spots of the jobs are painted ones, and nothing parked for show stands on them', () => { for (const k of ['small', 'king'] as const) { const s = SITES[k]; expect(((s.z - (k === 'small' ? -0.4 : 11)) / ROWS[k].pitch) % 1).toBeCloseTo(0, 6); expect(PARKED.some(p => p.x === s.x && Math.abs(p.z - s.z) < 1)).toBe(false); } });
