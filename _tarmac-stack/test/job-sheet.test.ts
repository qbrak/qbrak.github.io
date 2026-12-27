import { describe, expect, it } from 'vitest';
import { JobSheet } from '../src/snow/job-sheet.ts';
import { FINE } from '../src/snow/layer.ts';

/** A lane plowed along x at z = 0, 16 m long, through 18 cm of powder. */
const plow = (hz = 60) => { const L = JobSheet.over(-20, -16, 40, 32); L.fill({ powder: 0.18 }); L.settle(); const at = (x: number) => ({ x, z: 0, yaw: 0, half: 1.8, bottom: 0, tall: 1.1, plate: 0.9, leak: 0.2 }); let x = -10; const step = 2 / hz; while (x < 6) { L.scoop(at(x), at(x + step), 2, 0); x += step; L.dt = 1 / hz; L.settle(); } for (let i = 0; i < hz; i++) { L.dt = 1 / hz; L.settle(); } return { L, x }; };
const row = (L: JobSheet, x: number, z0: number, z1: number, of: (k: number) => number) => { const out: number[] = []; for (let z = z0; z < z1; z += 0.25) out.push(of(L.index(x, z + 0.01))); return out; };

describe('the plow on the snow model', () => {
  it('leaves a streaky film, ridges on both sides, and a pile no higher than the blade holds', () => {
    const { L, x } = plow(), loose = (k: number) => L.powder[k] + L.heap[k], film = row(L, -2, -1.5, 1.5, k => L.pack[k] * 1000); expect(Math.min(...film)).toBeGreaterThan(0.4); expect(Math.max(...film)).toBeLessThan(4); expect(Math.max(...film) / Math.min(...film)).toBeGreaterThan(1.5); expect(Math.max(...row(L, -2, -1.5, 1.5, k => loose(k) + L.dent[k]))).toBeLessThan(0.003);
    for (const [a, b] of [[-3, -1.8], [1.8, 3]]) expect(Math.max(...row(L, -2, a, b, loose))).toBeGreaterThan(0.24); let top = 0; for (let u = 0; u < 5; u += 0.25) top = Math.max(top, ...row(L, x + u, -2, 2, loose)); expect(top).toBeGreaterThan(0.8); expect(top).toBeLessThan(1.1 * 1.38 + 0.05); expect(L.field.check()).toEqual([]); expect(Math.abs(L.field.balance())).toBeLessThan(1e-4);
    let streaks = 0; const W = L.nx * FINE; for (let z = -1.5; z < 1.5; z += 0.03) { const m = L.marks[Math.floor((z - L.z0) * 32) * W + Math.floor((-2 - L.x0) * 32)]; if (m > 0 && m < 92) streaks++; } expect(streaks).toBeGreaterThan(80);
  });
  it('does the same at 30 and at 120 pictures a second, but for single lumps', () => { const s = (hz: number) => { const { L } = plow(hz); return row(L, -2, -4, 4, k => L.powder[k] + L.heap[k]).reduce((a, b) => a + b, 0); }, a = s(30), b = s(120); expect(Math.abs(a - b) / a).toBeLessThan(0.08); });
  it('keeps a lane clear that the crew has shoveled', () => {
    const { L } = plow(), ks = row(L, -2, -3, 3, k => k); let got = 0; for (const k of ks) got += L.skim(k, 0.03); expect(got).toBeGreaterThan(0.05); L.press(-3, 0, -1, 0, 0.3, 9000); for (let i = 0; i < 30; i++) { L.dt = 1 / 60; L.settle(); } L.settle(); for (const k of row(L, -2, -1.5, 1.5, k => k)) expect(L.powder[k] + L.heap[k]).toBeLessThan(0.05); expect(Math.abs(L.field.balance())).toBeLessThan(1e-4);
  });
  it('shows what a blade moved in the same frame, also when all the untouched snow has to be drawn anew', () => {
    const L = JobSheet.over(-64, -64, 128, 128); L.fill({ powder: 0.28 }); L.settle(); L.settle();
    for (const x of [-60, -20, 0, 30, 60]) { L.fall(0.004); L.add(x, x / 2, 1.5, 1.2); L.dt = 1 / 60; L.settle(); expect(L.heap[L.index(x, x / 2)]).toBeGreaterThan(0.1); }
  });
});
