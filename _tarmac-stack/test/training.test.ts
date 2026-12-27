import { afterEach, describe, expect, it, vi } from 'vitest';
import { AIRCRAFT, SURFACES, TUGS, TowWorld, overhang, tugPoseFor } from '../src/engine/index.ts';
import { LESSONS } from '../src/training/course.ts';
import { FILMS, Set, type Crew, type FilmId } from '../src/training/films.ts';
import { School, type Campus } from '../src/training/school.ts';
import { AIR } from '../src/render/air.ts';
import { Weather } from '../src/render/weather.ts';

const listener = () => { const said: string[] = [], heard: string[] = []; const crew: Crew = { say: t => { said.push(t); }, look: () => {}, eye: () => {}, gap: () => {}, wheel: () => {}, slow: () => {}, noise: n => { heard.push(n); } }; return { said, heard, crew }; };
/** What each film promises in its captions. */
const PROOF: Record<FilmId, (s: Set, heard: string[]) => void> = {
  hook: (s, h) => { expect(h).toEqual(['pin']); expect(s.w.hooked).not.toBeNull(); expect(s.saw('pin-axial')).toBe(false); },
  brakes: (s, h) => { expect(h).toEqual(['snap']); expect(s.w.hooked).toBeNull(); },
  limit: (s, h) => { expect(h).toEqual(['snap']); expect(s.w.hooked).toBeNull(); },
  back: s => { const to = s.film.level.plan[0], p = s.plane.pose; expect(Math.hypot(p.x - to.x, p.z - to.z)).toBeLessThan(0.6); expect(s.saw('contact')).toBe(false); expect(s.plane.parkingBrake).toBe(true); },
  wing: (s, h) => { expect(h).toEqual(['thud']); expect(s.saw('contact')).toBe(true); },
  stack: s => { for (const a of s.w.aircraft.slice(0, 3)) expect(overhang(a.spec, a.pose, s.film.level.zone)).toBeLessThanOrEqual(0); },
  ropes: () => {},
};
describe('training films', () => {
  it.each(Object.keys(FILMS) as FilmId[])('%s ends as its captions say, about when the bar under it says', async id => {
    const l = listener(), s = await Set.open(FILMS[id], l.crew); for (let i = 0; i < 90 * 60 && !s.done; i++) s.tick();
    expect(s.done).toBe(true); expect(Math.abs(s.t - FILMS[id].length)).toBeLessThan(2); for (const t of l.said) expect(t.length).toBeLessThan(85); PROOF[id](s, l.heard); s.dispose();
  }, 30000);
});
describe('training course', () => {
  it('has a film, a few slides and two fair questions in each lesson', () => {
    expect(new globalThis.Set(LESSONS.map(l => l.film)).size).toBe(LESSONS.length);
    for (const l of LESSONS) { expect(l.slides.length).toBeGreaterThan(2); expect(l.slides.length).toBeLessThan(7); for (const s of l.slides) expect(s.text.length).toBeLessThan(290); expect(l.quiz).toHaveLength(2); for (const q of l.quiz) expect(new globalThis.Set(q.answers).size).toBe(3); expect(!!l.practice || !!l.none).toBe(true); }
  });
  it.each(LESSONS.filter(l => l.practice))('$name: the place to park is in the box and touches nothing', async l => {
    const L = l.practice!.level, w = await TowWorld.create(), a = L.aircraft[0]; for (const o of L.obstacles ?? []) w.addObstacle(o); w.setTug(TUGS[L.tug], tugPoseFor(AIRCRAFT[a.type], TUGS[L.tug], L.plan[0] ?? a.pose)); const at = L.plan[0] ?? a.pose, me = w.addAircraft('p', a.type, at); for (const q of L.parked ?? []) w.addAircraft(q.id, q.type, q.pose); w.step();
    if (L.plan[0]) expect(overhang(AIRCRAFT[a.type], at, L.zone)).toBeLessThanOrEqual(0); const c = w.clearance(me, 30); if (c) expect(c.distance).toBeGreaterThan(0.5); expect(l.practice!.fault({ touches: 0, pins: 0, limits: 0, bumps: 0, misses: 0 } as never)).toBeNull(); w.dispose();
  });
});
it.each(LESSONS.filter(l => l.practice?.level.plan.length))('$name: doing what the yellow text says, once a second, parks the plane', async l => {
  const L = l.practice!.level, w = await TowWorld.create(), a = L.aircraft[0]; w.setTug(TUGS[L.tug], tugPoseFor(AIRCRAFT[a.type], TUGS[L.tug], a.pose)); const me = w.addAircraft('p', a.type, a.pose); for (const q of L.parked ?? []) { w.addAircraft(q.id, q.type, q.pose); w.bars.get(q.id)!.stowed = true; } for (const o of L.obstacles ?? []) w.addObstacle(o);
  for (let i = 0; i < 60; i++) w.step(); w.hook(); me.parkingBrake = false; const s = new School({ world: w } as never); s.task = l.practice; let steer = 0, drive = 0, worst = 0, touched = false, i = 0;
  for (; i < 120 * 60 && overhang(me.spec, me.pose, L.zone) > 0; i++) {
    if (i % 60 === 0) { const say = s.coach()!; expect(say).toMatch(/^(Forward|Reverse), slowly\. Steer (straight|(a little |hard )?(left|right))\. (Almost in|\d+ m to go)\.$/); drive = say[0] === 'F' ? 0.45 : -0.45; steer = /straight/.test(say) ? 0 : /* so far out on the steering line */ ((/little/.test(say) ? 0.35 : /hard/.test(say) ? 0.95 : 0.68) - 0.06) ** 1.9 * (/left/.test(say) ? 1 : -1); }
    w.tug.gear = 1; w.tug.pace = 1; w.tug.pickUp = 0.5; w.tug.speedLimit = 0.9; w.tug.brake = 0; w.tug.throttle += Math.max(-1 / 24, Math.min(1 / 24, drive - w.tug.throttle)); w.tug.steer += Math.max(-1 / 40, Math.min(1 / 40, steer - w.tug.steer)); for (let k = 0; k < 4; k++) w.step(); worst = Math.max(worst, Math.abs(me.steer) * 180 / Math.PI); touched ||= w.drainEvents().some(e => e.type === 'contact');
  }
  expect(i).toBeLessThan(120 * 60); expect(worst).toBeLessThan(me.spec.maxTowAngle); expect(touched).toBe(false); w.dispose();
}, 30000);
it('gives the weather back as it was', () => {
  const w = new Weather(); w.load({ day: 20, hour: 22, kind: 'blizzard', rate: 1, auto: true, wet: 0, land: 1, ramp: 0.6, ice: 0.2 }); const was = w.save(); w.still(true); w.still(true); expect(AIR.snow).toBe(0); expect(AIR.hour).toBe(10); expect(w.save()).toEqual(was); w.step(5); w.still(false); expect(w.save()).toEqual(was);
});
it('hands a practice its verdict once it is over', async () => {
  const g = { world: { aircraft: [] }, stats: { limits: 1, pins: 0 }, start: async () => {}, hold: () => {}, fit: () => {}, scene: { renderer: { domElement: null } } }, s = new School(g as unknown as Campus<{ level: string }>); s.frame = () => {}; (globalThis as { document?: unknown }).document = { body: { classList: { add: () => {}, remove: () => {} } } };
  let heard: string | null | undefined; await s.practise(LESSONS.find(l => l.id === 'limit')!.practice!, f => { heard = f; }); s.ended(); expect(heard).toMatch(/limit/); g.stats.limits = 0; s.ended(); expect(heard).toBeNull(); s.stop(); expect(s.task).toBeNull(); delete (globalThis as { document?: unknown }).document;
});

describe('the job that was put aside', () => {
  const own = { level: 'shift-g36' }, practice = LESSONS.find(l => l.id === 'limit')!.practice!;
  /** Like the game: setting up takes a moment, and a second one meanwhile is refused. */
  const setUp = () => {
    const starts: [string, unknown][] = [], still: boolean[] = []; let loading = false;
    const g = { world: { aircraft: [], surface: SURFACES.ice }, stats: {}, done: false, hold: () => {}, fit: () => {}, weather: { still: (on: boolean) => still.push(on) }, start: async (id: string, snap?: unknown) => { if (loading) return; loading = true; starts.push([id, snap]); await new Promise(r => setTimeout(r, 5)); loading = false; } };
    vi.stubGlobal('document', { body: { classList: { add: () => {}, remove: () => {} } } }); const s = new School(g as unknown as Campus<{ level: string }>); s.frame = () => {}; s.kept = own; const back = () => (s as unknown as { giveBack(): Promise<void> }).giveBack(); return { g, s, starts, still, back };
  };
  afterEach(() => vi.unstubAllGlobals());
  it('comes back on logging off, and a practice is on dry ground', async () => { const { g, s, starts, back } = setUp(); await s.practise(practice, () => {}); expect(g.world.surface).toBe(SURFACES.dry); s.stop(); await back(); expect(starts.at(-1)).toEqual([own.level, own]); expect(s.kept).toBeNull(); expect(s.show).toBeNull(); });
  it('keeps the screen when a practice is left while it loads', async () => { const { s } = setUp(); const p = s.practise(practice, () => {}); s.stop(); await p; expect(s.task).toBeNull(); expect(s.show).not.toBeNull(); expect(s.kept).toBe(own); });
  it('is handed over after an error, and nothing of the training is left', async () => { const { s, starts, still, back } = setUp(); let closed = 0; (s as unknown as { desk: unknown }).desk = { close: () => { closed++; } }; await s.practise(practice, () => {}); expect(s.abort()).toBe(own); expect([s.task, s.kept, s.show, s.box, s.dirty, closed]).toEqual([null, null, null, null, false, 1]); expect(still).toEqual([false]); expect(s.abort()).toBeNull(); const n = starts.length; await back(); expect(starts.length).toBe(n); });
});
