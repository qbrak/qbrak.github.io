import { describe, expect, it } from 'vitest';
import { FINE } from '../src/snow/layer.ts';
import { FieldSheet } from '../src/snow/sheet.ts';
import { Tracks } from '../src/snow/tracks.ts';
import { WeatherField } from '../src/snow/weather-field.ts';

/** Snow, its picture, and a wheel that rolls along x at z = 0. */
const lie = (deep = 0.09) => { const M = new WeatherField(x => x < 30, deep), S = new FieldSheet(M.field, 0, 0, 96), T = new Tracks(); S.shelter(x => x >= 30); S.settle(); let at = -6; return { M, S, roll: (to: number) => { for (; at < to; at += 0.1) { const w = [{ key: 'w', x: at, z: 0.1, wide: 0.24, load: 9000 }]; T.tread(S, 1 / 60, [], w); M.tread(1 / 60, [], w); } S.settle(); } }; };
const mark = (S: FieldSheet, x: number, z: number) => S.marks[Math.floor((z - S.z0) * 4 * FINE) * S.nx * FINE + Math.floor((x - S.x0) * 4 * FINE)];

describe('the picture of the snow model', () => {
  it('shows the depth of the model, with a rut in it that weighs what the model says', () => {
    const { M, S, roll } = lie(); roll(6); expect(S.depthAt(-20, 8)).toBeCloseTo(0.09, 4); expect(S.depthAt(35, 0)).toBe(0); expect(mark(S, 0, 0.1)).toBeGreaterThan(92); expect(mark(S, 0, 3)).toBe(0);
    let kg = 0, real = 0; const c = M.field.sample(0, 0, { mass: 0, depth: 0, worked: 0, pack: 0, ice: 0, height: 0, density: 0 }); expect(c.pack).toBeGreaterThan(0);
    for (let z = -1; z < 1; z += 0.25) { const k = S.index(1.1, z + 0.1); kg += S.powder[k] + S.heap[k]; real += S.pack[k]; } expect(real).toBeGreaterThan(0); expect(kg / 8).toBeLessThan(0.09);
    /* The rut itself is drawn into snow that stands nearly as high as beside it. */ const k = S.index(1.1, 0.1); expect(S.powder[k] + S.heap[k] + S.dent[k]).toBeGreaterThan(0.06); expect(S.powder[k] + S.heap[k] + S.dent[k]).toBeLessThan(0.13);
  });
  it('rises with new snow, which fills the rut and hides it in the end, and sinks when it melts', () => {
    const { M, S, roll } = lie(); roll(6); const m = mark(S, 0, 0.1), snow = (d: number) => { S.fall(Math.max(0, d)); M.weather(d); for (let i = 0; i < 60; i++) { M.field.settle(1 / 60); S.settle(); } };
    snow(0.03); expect(S.depthAt(-20, 8)).toBeCloseTo(0.12, 2); const n = mark(S, 0, 0.1); expect(n).toBeGreaterThan(92); expect(n).toBeLessThan(m); for (let i = 0; i < 8; i++) snow(0.03); expect(mark(S, 0, 0.1)).toBe(0); expect(S.depthAt(1.1, 0.1)).toBeGreaterThan(0.2); const d = S.depthAt(-20, 8); snow(-0.1); expect(S.depthAt(-20, 8)).toBeLessThan(d - 0.09);
  });
  it('goes along with the player and finds old tracks again', () => {
    const { S, roll } = lie(); roll(6); const m = mark(S, 0, 0.1), k = S.index(1.1, 0.1), h = S.pack[k]; expect(S.follow(-150, 0)).toBe(true); S.settle(); for (let i = 0; i < 40; i++) S.settle(); expect(S.inside(0, 0)).toBe(false); expect(S.depthAt(-150, 0)).toBeCloseTo(0.09, 3); S.follow(0, 0); for (let i = 0; i < 40; i++) S.settle(); expect(mark(S, 0, 0.1)).toBe(m); expect(S.pack[S.index(1.1, 0.1)]).toBeCloseTo(h, 5);
  });
});
