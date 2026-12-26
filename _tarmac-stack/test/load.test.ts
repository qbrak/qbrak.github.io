import { describe, expect, it } from 'vitest';
import { AIRCRAFT, heading, rad, toWorld, type Pose } from '../src/engine/index.ts';
import { LOOKS } from '../src/render/plane/types/index.ts';
import { BELT, OK, PLATFORM, SPECS, beltEnd, gateOf, nearest, parked, shapesOf, solidsOf, standAt } from '../src/load/gear.ts';
import { Coach, lined } from '../src/load/coach.ts';
import { JOBS } from '../src/load/jobs.ts';
import { BagsPart } from '../src/load/part.ts';
import { CART, Train, cartOk, hitchOf } from '../src/load/train.ts';

const home: Pose = { x: 0, z: 0, yaw: -Math.PI / 2 };
const gate = (type: string, d: number) => gateOf(AIRCRAFT[type], home, LOOKS[type].doors!.find(q => q.d === d)!, 1);
/** Square to a door, its front `gap` metres off the skin. */
function at(type: string, d: number, kind: 'loader' | 'cater', h: number, gap: number, shift = 0, twist = 0): Pose { const g = gate(type, d), yaw = home.yaw + Math.PI / 2 + twist; let out = 8, p: Pose = { ...home }; for (let i = 0; i < 60; i++) { p = { ...toWorld({ x: -out, z: (kind === 'loader' ? -BELT.z : 0) + shift }, { x: g.at.x, z: g.at.z, yaw }), yaw }; out -= standAt(g, kind, p, h).gap - gap; } return p; }

describe('standing at a door', () => {
  it('measures gap, side and angle the way the driver sees them', () => {
    const g = gate('a20n', 8.9), p = at('a20n', 8.9, 'loader', g.sill, 0.1), s = standAt(g, 'loader', p, g.sill); expect(s.gap).toBeCloseTo(0.1, 2); expect(s.off).toBeCloseTo(0, 2); expect(s.turn).toBeCloseTo(0, 3);
    // Standing too far to its own right, the door is to the left. Nose swung left, it has to come back right.
    expect(standAt(g, 'loader', at('a20n', 8.9, 'loader', g.sill, 0.1, 0.4), g.sill).off).toBeCloseTo(-0.4, 1); expect(standAt(g, 'loader', at('a20n', 8.9, 'loader', g.sill, 0.3, 0, 0.1), g.sill).turn).toBeCloseTo(-0.1, 2);
  });
  it('has every door in reach of what is sent to it', () => { for (const j of JOBS) for (const l of j.legs) { if (l.do === 'loader') { const s = gate(j.type, l.door).sill; expect(s).toBeGreaterThan(BELT.low); expect(s).toBeLessThan(BELT.high); } if (l.do === 'cater') { const s = gate(j.type, l.door).sill; expect(s).toBeGreaterThan(2.62); expect(s).toBeLessThan(PLATFORM.high); } } });
  it('can be done without touching anything, at every door of every job', () => {
    for (const j of JOBS) { const solids = [...solidsOf('a', AIRCRAFT[j.type], home), ...(j.others ?? []).flatMap(o => solidsOf(o.id, AIRCRAFT[o.type], o.pose))]; for (const t of j.there ?? []) { const h = gate(j.type, t.door).sill; solids.push(...parked('loader', 'loader', at(j.type, t.door, 'loader', h, 0.08), h)); }
      for (const l of j.legs) if (l.do === 'loader' || l.do === 'cater') { const g = gate(j.type, l.door), h = g.sill - 0.03, gap = l.do === 'loader' ? 0.08 : 0.6, p = at(j.type, l.door, l.do, l.do === 'loader' ? h : PLATFORM.low, gap); expect(nearest(shapesOf(l.do, p, l.do === 'loader' ? h : PLATFORM.low), solids, 'a').d, `${j.id} low`).toBeGreaterThan(0.5); expect(nearest(shapesOf(l.do, p, h), solids, 'a').d, `${j.id} up`).toBeGreaterThan(0.5); if (l.do === 'cater') { expect(gap).toBeLessThan(PLATFORM.reach); expect(gap).toBeLessThan(OK.cab[1]); } if (l.do === 'loader') solids.push(...parked('loader', 'loader', p, h)); } }
  });
  it('draws the belt end back as it rises', () => { expect(beltEnd(1.1)).toBeGreaterThan(beltEnd(3)); expect(beltEnd(3)).toBeGreaterThan(3.5); });
});
describe('bag carts', () => {
  const L = SPECS.tug.length, drive = (t: Train, p: Pose, steer: number, m: number) => { const n = Math.round(Math.abs(m) / 0.05), wb = SPECS.tug.wheelbase; for (let i = 0; i < n; i++) { const ds = Math.sign(m) * 0.05, h = heading(p.yaw); p = { x: p.x + h.x * ds, z: p.z + h.z * ds, yaw: p.yaw + Math.tan(steer) / wb * ds }; t.follow(hitchOf(p, L)); } return p; };
  it('follow straight, and cut the corner', () => { let p: Pose = { x: 0, z: 0, yaw: 0 }; const t = new Train(3, hitchOf(p, L), 0); p = drive(t, p, 0, 10); expect(t.pose(2).z).toBeCloseTo(0, 3); p = drive(t, p, rad(25), 12); const c = { x: p.x + Math.sin(p.yaw) * -SPECS.tug.wheelbase / Math.tan(rad(25)), z: 0 }; void c; expect(t.bend(hitchOf(p, L), p.yaw)).toBeGreaterThan(0.2); expect(t.folded(hitchOf(p, L), p.yaw)).toBe(false); });
  it('fold when they are pushed back', () => { let p: Pose = { x: 0, z: 0, yaw: 0 }; const t = new Train(2, hitchOf(p, L), 0.03); p = drive(t, p, rad(6), 2); p = drive(t, p, 0, -9); expect(t.folded(hitchOf(p, L), p.yaw)).toBe(true); });
  it('know which cart is at the belt', () => { const t = new Train(3, { x: 0, z: 0 }, 0), q = t.pose(1), a = t.at({ x: q.x + 0.2, z: q.z + CART.width / 2 + 0.8 }); expect(a.i).toBe(1); expect(a.gap).toBeCloseTo(0.8, 2); expect(a.along).toBeCloseTo(0.2, 2); expect(cartOk(a)).toBe(true); });
});
describe('tags', () => { it('have some for another city in every load, and never only those', () => { for (const j of JOBS) for (const l of j.legs) if (l.do === 'bags') { const w = l.bags.filter(b => b.to !== j.to).length; expect(w).toBeGreaterThan(0); expect(w).toBeLessThan(l.bags.length / 2); } }); });
describe('advice at a door', () => {
  /** Somebody who looks every 0.8 s and does what the words and the arrow say. Seconds until it stands right, and how often left turned into right within 1.5 s. */
  const follow = (kind: 'loader' | 'cater', d: number, gap: number, off: number, twist: number) => {
    const g = gate('b738', d), S = SPECS[kind], h = kind === 'cater' ? PLATFORM.low : g.sill, half = S.wheelbase / 2, dt = 0.1, c = new Coach(); let p = at('b738', d, kind, h, gap, off, twist), s = standAt(g, kind, p, h), wheel = 0, ask = 0, v = 0, dir = 1, look = 0, backs = 0, last = 0, at0 = -9, flips = 0;
    for (let t = 0; t < 120; t += dt) {
      if (t >= look) { const a = c.dock(kind, g, s, p, v, true, rad(wheel * S.maxSteer)), back = /Back out/.test(a.goal) ? -1 : 1; if (back < dir) backs++; dir = back; ask = a.steer * 0.8; look = t + 0.8; } { const q = c.dock(kind, g, s, p, v, true, rad(wheel * S.maxSteer)), now = q.steer; if (/Back out/.test(q.goal)) last = 0; else if (now) { if (last && now !== last && t - at0 < 1.5) flips++; last = now; at0 = t; } } if (dir > 0 && s.gap <= (kind === 'cater' ? 0.9 : 0.15) && lined(kind, g, s)) return { t, backs, flips };
      wheel += Math.max(-0.26, Math.min(0.26, ask - wheel)); v += Math.max(-0.15, Math.min(0.15, (dir < 0 ? -1.5 : s.gap < 2.2 ? 0.5 : 1.4) - v)); const e = heading(p.yaw), x = p.x + e.x * (v * dt - half), z = p.z + e.z * (v * dt - half); p = { x, z, yaw: p.yaw + v * dt / S.wheelbase * Math.tan(rad(wheel * S.maxSteer)) }; const f = heading(p.yaw); p.x += f.x * half; p.z += f.z * half; s = standAt(g, kind, p, h);
    }
    return { t: Infinity, backs, flips };
  };
  it('brings the belt and the truck in from a crooked start, without going back and forth', () => { for (const [kind, d] of [['loader', 27.97], ['cater', 31.9], ['cater', 5.02]] as const) for (const gap of [4, 8, 12]) for (const off of [-2.5, 0, 2.5]) for (const twist of [-0.35, 0, 0.35]) { const q = follow(kind, d, gap, off, twist), at = `${kind} ${d}: ${gap} m off, ${off} m aside, ${twist} round`; expect(q.t, at).toBeLessThan(75); expect(q.backs, at).toBeLessThan(7); } });
  it('does not call left and right in turns while it comes in', () => {
    let runs = 0, flips = 0; for (const gap of [4, 8, 12, 18]) for (const off of [-2.5, 0, 2.5]) for (const twist of [-0.35, 0, 0.35]) { runs++; flips += follow('loader', 27.97, gap, off, twist).flips; } expect(flips / runs).toBeLessThan(2.2) /* It was 6. */;
  });
  it('says to back out while there is still room to stop, not at the door', () => { const g = gate('b738', 31.9), p = at('b738', 31.9, 'cater', PLATFORM.low, 6, 3), s = standAt(g, 'cater', p, PLATFORM.low); expect(new Coach().dock('cater', g, s, p, 1, true).goal).toMatch(/Back out to \d+ m/); });
});

describe('the bag carts', () => {
  const bag = (to: string) => ({ to, who: 'Reyes', lb: 33 }) as never, bags = () => new BagsPart({ door: 27.97, to: 'DEN', carts: 3, off: [], on: [bag('DEN')] });
  it('are taken away by somebody else once every bag is dealt with, and the loader is next', () => { const b = bags(); b.stage = 'on'; expect(b.emptied).toBe(false); b.cleared(); expect(b.stage).toBe('on'); b.stage = 'away'; expect(b.emptied).toBe(true); b.cleared(); expect(b.stage).toBe('pack'); expect(b.needs).toBe('loader'); });
});
