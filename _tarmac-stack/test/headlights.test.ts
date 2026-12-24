import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { TUGS, type Aircraft, type Tug } from '../src/engine/index.ts';
import { AIR } from '../src/render/air.ts';
import { HEAD, Headlights, lamplit, lampsOf, wanted } from '../src/render/headlights.ts';
import { Weather } from '../src/render/weather.ts';

const tug = { spec: TUGS.open5 } as unknown as Tug, frame = (x = 0, z = 0, yaw = 0) => { const o = new THREE.Object3D(); o.position.set(x, 0, z); o.rotation.y = yaw; o.updateMatrixWorld(); return o; };
beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) }); });
afterEach(() => { AIR.lamps = 0; });

describe('switching', () => {
  it('follows the ramp lamps unless the driver says otherwise', () => { expect(wanted('auto', 0)).toBe(0); expect(wanted('auto', 0.4)).toBeCloseTo(0.5); expect(wanted('auto', 1)).toBe(1); expect(wanted('on', 0)).toBe(1); expect(wanted('off', 1)).toBe(0); });
  it('is dark by day, and lit at night and in fog', () => { const w = new Weather(); w.auto = false; w.season('autumn'); const at = (h: number, k: 'clear' | 'fog') => { w.time(h); w.jump(k); return wanted('auto', AIR.lamps); }; expect(at(12, 'clear')).toBe(0); expect(at(23, 'clear')).toBe(1); expect(at(12, 'fog')).toBeGreaterThan(0.9); });
  it('fades, keeps the choice, and goes back to automatic where that gives the same', () => {
    const h = new Headlights(); h.update(tug, frame(), null, 10); expect(HEAD.headTo.value.z).toBe(0); expect(h.glow.visible).toBe(false); AIR.lamps = 1; h.update(tug, frame(), null, 10.05); expect(h.level).toBeCloseTo(0.25); h.update(tug, frame(), null, 20); expect(h.level).toBe(1);
    expect(h.toggle()).toBe(false); expect(h.mode).toBe('off'); expect(new Headlights().mode).toBe('off'); h.update(tug, frame(), null, 30); expect(HEAD.headTo.value.z).toBe(0); expect(h.toggle()).toBe(true); expect(h.mode).toBe('auto');
  });
});
describe('beam', () => {
  it('has lamps inside the ends of every tug', () => { for (const s of Object.values(TUGS)) { const l = lampsOf(s); expect(l.z + l.w / 2).toBeLessThan(s.width / 2); expect(l.y + l.h / 2).toBeLessThan(s.height); expect(l.y).toBeGreaterThan(s.hitchHeight); } });
  it('moves and turns with the tug', () => { AIR.lamps = 1; const h = new Headlights(), l = lampsOf(tug.spec); h.update(tug, frame(3, 4, Math.PI / 2), null, 5); const a = HEAD.headAt.value, t = HEAD.headTo.value; expect(a.x).toBeCloseTo(3); expect(a.z).toBeCloseTo(4 - l.x); expect(t.x).toBeCloseTo(0); expect(t.y).toBeCloseTo(-1); });
  it('throws the shade of the nose wheel straight ahead when all is in line', () => {
    AIR.lamps = 1; const h = new Headlights(), l = lampsOf(tug.spec), nose = l.x + 2.8, spec = { wheelbase: 2, track: 2.9, gear: { noseR: 0.18, mainR: 0.2 } }, aircraft = { spec, triangle: false, body: { world: (v: { x: number; z: number }) => ({ x: nose + 2 - v.x, y: 0, z: -v.z }) } } as unknown as Aircraft;
    h.update(tug, frame(), { head: { x: nose, y: 0.18, z: 0 }, aircraft }, 5); const [g, m1, m2] = HEAD.headGear.value; expect(g.x).toBeCloseTo(2.8); expect(g.y).toBeCloseTo(0); expect(g.w).toBeGreaterThan(1); expect(m1.x).toBeCloseTo(4.8); expect(m1.y).toBeCloseTo(-m2.y);
    // Left and right lamp throw the bar's shade to opposite sides.
    const [a, b] = HEAD.headBar.value; expect(a.w).toBeCloseTo(-b.w); expect(a.z).toBeGreaterThan(2.8);
    h.update(tug, frame(20, 0), { head: { x: nose, y: 0.18, z: 0 }, aircraft }, 6); expect(HEAD.headGear.value.every(v => v.w === 0)).toBe(true); expect(HEAD.headBar.value[0].z).toBe(0);
  });
  it('hooks a shader once', () => { const p = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\n#include <opaque_fragment>' }; lamplit(p, 'w'); const once = p.fragmentShader; lamplit(p, 'w'); expect(p.fragmentShader).toBe(once); expect(once).toContain('if (headTo.z > 0.'); expect(p.uniforms).toHaveProperty('headAt'); });
});
