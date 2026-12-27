/** The snow model by itself: no game, no physics engine, no drawing. */
import { describe, expect, it } from 'vitest';
import { Blade, column, deposit, footing, SnowField, step, take, Tyre, type Tile } from '../src/snowpack/index.ts';

const FT = 0.3048, DT = 1 / 60;
/** Let everything slide to rest. */ const rest = (f: SnowField) => { for (let i = 0; i < 4000 && f.moving; i++) f.settle(DT); };
/** Highest snow in the field, metres. */ const highest = (f: SnowField) => { let h = 0; for (const t of f.tiles()) for (let k = 0; k < t.mass.length; k++) h = Math.max(h, f.top(t, k)); return h; };
/** m3 that the moved snow takes up. */ const movedVolume = (f: SnowField) => { let v = 0; for (const t of f.tiles()) for (let k = 0; k < t.mass.length; k++) if (t.mass[k] > 0) v += t.depth[k] * Math.min(1, t.worked[k] / t.mass[k]); return v * f.p.cell ** 2; };
/** A spike or hole: a cell that stands higher above a neighbour than resting snow can, in metres over the limit. */
const worstStep = (f: SnowField) => { const n = f.p.tile, c = f.p.cell, lim = f.p.repose * c * Math.SQRT2 + f.p.stand; let worst = 0; for (const t of f.tiles()) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; if (t.depth[k] <= 1e-5) continue; const h = f.top(t, k); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) worst = Math.max(worst, h - f.heightAt(t.ix * n + i + a, t.iz * n + j + b) - lim); } return worst; };
const rng = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Push a blade from x0 to x1 along z = 0 at `speed`, `hz` times a second. */
const plow = (f: SnowField, x0: number, x1: number, half: number, hz = 60, speed = 2.5) => { const b = new Blade(f, { half, tall: 1.1, film: 1 }), e = { x: x0, z: 0, fx: 1, fz: 0, bottom: 0 }; for (let x = x0; x < x1 + 1e-9; x += speed / hz) { e.x = x; b.move(e); f.settle(1 / hz); } return b; };

describe('snow model', () => {
  it('holds 15 to 20 cm of snow on 15 by 30 feet as the 630 to 840 kg it is, and plows it into a pile 60% of that size without losing any', () => {
    const W = 30 * FT, D = 15 * FT;
    for (const cm of [15, 17.5, 20]) {
      const f = new SnowField(); f.reset(cm / 100); const before = f.massIn(-4, -4, 16, 4), strip = W * D * cm / 100;
      expect(f.massIn(0, -D / 2, W, D / 2)).toBeCloseTo(strip * 100, -1.5);
      const b = plow(f, -0.5, W, D / 2); b.lift(); rest(f);
      expect(f.massIn(-4, -6, 20, 6) - f.massIn(-4, -6, 20, 6) + f.balance()).toBeCloseTo(0, 6); expect(f.check()).toEqual([]);
      const c = f.sample(W / 2, 0, column()); expect(c.depth).toBeLessThan(0.001); expect(c.pack).toBeCloseTo(1, 1); expect(f.sample(W / 2, D, column()).depth).toBeCloseTo(cm / 100, 3);
      const pile = movedVolume(f), ratio = pile / strip; console.log(`${cm} cm on 15 x 30 ft: fell as ${strip.toFixed(1)} m3, ${(strip * 100).toFixed(0)} kg; pushed pile ${pile.toFixed(1)} m3 (${(ratio * 100).toFixed(0)}%), ${highest(f).toFixed(2)} m high`);
      expect(ratio).toBeGreaterThan(0.55); expect(ratio).toBeLessThan(0.7); expect(highest(f)).toBeGreaterThan(0.7); void before;
    }
  });

  it('a tyre leaves a rut with a packed floor and a rim on each side, and a second pass changes nothing', () => {
    const f = new SnowField(); f.reset(0.12); const t = new Tyre(f, 0.24), drive = () => { t.lift(); for (let x = 0; x <= 6; x += 0.05) t.roll(x, 0.01, 200000); };
    drive(); const floor = f.sample(3, 0.01, column()), rim = f.sample(3, 0.01 + 0.12 + 0.11, column());
    expect(floor.depth).toBeLessThan(0.001); expect(floor.pack).toBeGreaterThan(8); expect(floor.height).toBeLessThan(0.03); expect(rim.height).toBeGreaterThan(0.125); expect(footing(floor).ground).toBe('pack');
    expect(Math.abs(f.balance())).toBeLessThan(1e-9); const snap = [...f.tiles()].map(q => Float32Array.from(q.depth)); drive(); [...f.tiles()].forEach((q, i) => expect(q.depth).toEqual(snap[i]));
    rest(f); expect(f.sample(3, 0.01, column()).height).toBeLessThan(0.03); // The walls of the rut stand.
    for (let n = 0; n < 12; n++) drive(); expect(f.sample(3, 0.01, column()).ice).toBeGreaterThan(0.6); expect(footing(f.sample(3, 0.01, column())).mu).toBeLessThan(0.22);
  });

  it('a wheel that slides sideways smears a wider track, and a spinning wheel digs itself in and throws the snow behind it', () => {
    const wide = (sideways: boolean) => { const f = new SnowField(); f.reset(0.12); const t = new Tyre(f, 0.22); for (let x = 0; x <= 4; x += 0.05) t.roll(x, 0.01, 200000, sideways ? 0.05 : 0, sideways ? 0.5 : 1, sideways ? 0.866 : 0); let n = 0; for (let z = -0.6; z < 0.6; z += 0.01) if (f.sample(2, z, column()).depth < 0.06) n++; expect(Math.abs(f.balance())).toBeLessThan(1e-9); expect(f.check()).toEqual([]); return n / 100; };
    expect(wide(false)).toBeGreaterThan(0.15); expect(wide(false)).toBeLessThan(0.3); expect(wide(true)).toBeGreaterThan(wide(false) + 0.03);
    const spin = (hz: number) => { const f = new SnowField(); f.reset(0.3); const t = new Tyre(f, 0.3); t.roll(0, 0.01, 2e5); t.roll(0.3, 0.01, 2e5); for (let s = 0; s < 2 * hz; s++) t.roll(0.3, 0.01, 2e5, 3 / hz, 1, 0); return f; }, a = spin(30), b = spin(240), under = a.sample(0.25, 0.01, column());
    expect(under.pack).toBeLessThan(3); expect(under.ice).toBe(1); { let top = 0; for (let x = -1.7; x < -0.2; x += 0.03) for (let z = -0.4; z < 0.4; z += 0.03) top = Math.max(top, a.sample(x, z, column()).height); expect(top).toBeGreaterThan(0.33); } expect(Math.abs(a.balance())).toBeLessThan(1e-9); expect(b.sample(0.25, 0.01, column()).pack).toBeCloseTo(under.pack, 1);
  });

  it('a boot presses a print without bonding it to the ground', () => { const f = new SnowField(); f.reset(0.1); step(f, 0.03, 0.03, 1, 0); const c = f.sample(0.03, 0.03, column()); expect(c.depth).toBeLessThan(0.05); expect(c.depth).toBeGreaterThan(0.02); expect(c.pack).toBe(0); expect(Math.abs(f.balance())).toBeLessThan(1e-9); });

  it('gives the same snow at 30 and at 240 steps a second', () => {
    const run = (hz: number) => {
      const f = new SnowField(); f.reset(0.1); const t = new Tyre(f, 0.24), dt = 1 / hz;
      for (let s = 0; s < 4 * hz; s++) { const a = s * dt; t.roll(a * 2, Math.sin(a) * 2, 180000); f.fall(0.5 * dt); f.settle(dt); } // 2 m/s through a bend while 2 kg/m2 fall.
      for (let s = 0; s < 4 * hz; s++) { f.melt(0.25 * dt); f.settle(dt); } f.flush(); return f;
    };
    const a = run(30), b = run(240), ca = column(), cb = column(); let worst = 0, sum = 0, n = 0;
    for (let z = -3; z <= 3; z += 0.05) for (let x = -1; x <= 9; x += 0.05) { a.sample(x, z, ca); b.sample(x, z, cb); const d = Math.abs(ca.height - cb.height); worst = Math.max(worst, d); sum += d; n++; }
    console.log(`30 against 240 steps a second: on average ${(sum / n * 1000).toFixed(3)} mm apart, at worst ${(worst * 1000).toFixed(1)} mm`);
    expect(sum / n).toBeLessThan(0.0005); expect(a.massIn(-2, -4, 10, 4)).toBeCloseTo(b.massIn(-2, -4, 10, 4), 0); expect(a.virgin.mass).toBeCloseTo(b.virgin.mass, 9);
    // A blade: the pile it leaves is the same size and nearly the same shape.
    const p = (hz: number) => { const f = new SnowField(); f.reset(0.15); plow(f, 0, 8, 1.5, hz).lift(); rest(f); return f; }, pa = p(30), pb = p(240);
    expect(movedVolume(pa) / movedVolume(pb)).toBeCloseTo(1, 1); expect(highest(pa) / highest(pb)).toBeCloseTo(1, 0.7);
  });

  it('builds up while it snows, fills old ruts, and melts away again', () => {
    const f = new SnowField(); f.reset(0.08); const t = new Tyre(f, 0.24); for (let x = 0; x <= 4; x += 0.05) t.roll(x, 0, 200000);
    const rut = () => f.sample(2, 3, column()).height - f.sample(2, 0, column()).height, was = rut(); for (let s = 0; s < 3600; s++) f.fall(20 / 3600); f.flush(); // 20 cm in an hour.
    expect(f.sample(2, 3, column()).depth).toBeCloseTo(0.28, 3); expect(rut()).toBeLessThan(was * 0.5); expect(Math.abs(f.balance())).toBeLessThan(1e-6);
    for (let s = 0; s < 600; s++) f.melt(0.1); f.flush(); expect(f.liveMass()).toBe(0); expect(f.virgin.mass).toBe(0); expect(f.check()).toEqual([]); expect(Math.abs(f.balance())).toBeLessThan(1e-6);
  });

  it('lays no snow under a roof', () => { const f = new SnowField({}, (x, z) => !(x > 0 && x < 5 && z > 0 && z < 5)); f.reset(0.1); f.fall(5); f.flush(); expect(f.sample(2.5, 2.5, column()).height).toBe(0); new Tyre(f, 0.3).roll(2, 2, 1e5); f.at(40, 40, true); f.fall(5); f.flush(); expect(f.sample(2.5, 2.5, column()).height).toBe(0); expect(f.sample(-1, -1, column()).depth).toBeCloseTo(0.2, 4); });

  it('survives two minutes of everything at once: no kilogram unaccounted for, no bad number, no spike', () => {
    const f = new SnowField(), r = rng(11), c = column(); f.reset(0.18); const cars = [0, 1, 2].map(() => ({ x: r() * 20, z: r() * 20, yaw: r() * 6, tyres: [0, 1, 2, 3].map(() => new Tyre(f, 0.22)) })), blade = new Blade(f, { half: 1.4, tall: 1, film: 1, leak: 0.3 }), plow = { x: 10, z: 10, yaw: 0, down: true }; let worstBalance = 0;
    const t0 = performance.now(), steps = 120 * 60;
    for (let s = 0; s < steps; s++) {
      for (const q of cars) { q.yaw += (r() - 0.5) * 0.08; const v = 3 + r() * 4; q.x += Math.cos(q.yaw) * v * DT; q.z += Math.sin(q.yaw) * v * DT; if (Math.abs(q.x - 10) > 14 || Math.abs(q.z - 10) > 14) q.yaw += 0.1; q.tyres.forEach((t, i) => { const a = i < 2 ? 1.3 : -1.3, b = i % 2 ? 0.8 : -0.8; t.roll(q.x + Math.cos(q.yaw) * a - Math.sin(q.yaw) * b, q.z + Math.sin(q.yaw) * a + Math.cos(q.yaw) * b, 150000 + r() * 100000, r() < 0.05 ? 0.3 : 0, Math.cos(q.yaw + (r() < 0.1 ? 0.6 : 0)), Math.sin(q.yaw + (r() < 0.1 ? 0.6 : 0))); }); }
      plow.yaw += (r() - 0.45) * 0.03; if (r() < 0.003) plow.down = !plow.down; const v = r() < 0.1 ? -2 : 2.5; plow.x += Math.cos(plow.yaw) * v * DT; plow.z += Math.sin(plow.yaw) * v * DT; if (Math.abs(plow.x - 10) > 12 || Math.abs(plow.z - 10) > 12) plow.yaw += 0.06;
      if (plow.down) blade.move({ x: plow.x, z: plow.z, fx: Math.cos(plow.yaw), fz: Math.sin(plow.yaw), bottom: r() < 0.9 ? 0 : 0.05 }, 0.5, r() < 0.01 ? 50 : 0); else blade.lift();
      if (r() < 0.2) { const a = r() * 6.3; step(f, r() * 20, r() * 20, Math.cos(a), Math.sin(a)); }
      if (r() < 0.01) deposit(f, r() * 20, r() * 20, 0.2 + r() * 1.5, r() * 80, 120 + r() * 200); if (r() < 0.01) take(f, r() * 20, r() * 20, 1, 0, 1 + r() * 2, 1 + r() * 2, r(), r());
      if (s % 3600 < 2400) f.fall(0.002); else f.melt(0.001); // 7 cm a minute: far more than any weather. f.settle(DT);
      if (s % 600 === 599) { expect(f.check()).toEqual([]); worstBalance = Math.max(worstBalance, Math.abs(f.balance())); f.sample(plow.x, plow.z, c); expect(Number.isFinite(footing(c).mu)).toBe(true); }
    }
    const ms = (performance.now() - t0) / steps; blade.lift(); rest(f); f.flush();
    console.log(`two minutes of everything: ${f.tileCount} tiles, ${f.liveMass().toFixed(0)} kg, worst unaccounted ${worstBalance.toExponential(1)} kg, ${ms.toFixed(2)} ms a step, highest ${highest(f).toFixed(2)} m, worst step ${(worstStep(f) * 1000).toFixed(1)} mm over`);
    expect(worstBalance).toBeLessThan(1e-5); expect(f.check()).toEqual([]); expect(highest(f)).toBeLessThan(3); expect(worstStep(f)).toBeLessThan(0.01);
    const tiles = f.tileCount; expect(f.forget(10, 10, 6)).toBeGreaterThan(0); expect(f.tileCount).toBeLessThan(tiles); expect(Math.abs(f.balance())).toBeLessThan(1e-5); // Far tiles can be let go without losing count.
  });
});
