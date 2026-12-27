import * as THREE from 'three'; import { describe, expect, it, vi } from 'vitest';
import { PARKED, specOf } from '../src/render/parked-planes.ts';

describe('parked planes', () => {
  it('all have a known type and fit in the paint picture', () => {
    for (const p of PARKED) expect(specOf(p.type), p.type).toBeDefined();
    expect(new Set(PARKED.map(p => `${p.type} ${p.paint} ${!!p.shades}`)).size).toBeLessThanOrEqual(20); expect(PARKED.length).toBeLessThanOrEqual(49);
  });
  it('include one King Air of the jet center, by the line crew\'s window', () => { const own = PARKED.filter(p => p.paint === 'jacob'); expect(own.length).toBe(1); expect(own[0]).toMatchObject({ type: 'b350', line: 'king', z: 11 }); });
  it('stand clear of each other', () => {
    PARKED.forEach((p, i) => PARKED.slice(i + 1).forEach(q => {
      const a = specOf(p.type), b = specOf(q.type), wide = (a.span + b.span) / 2, long = (a.length + b.length) / 2, gap = Math.max(Math.abs(p.x - q.x) - Math.max(long, p.line === 'gates' ? wide : 0), Math.abs(p.z - q.z) - (p.line === 'gates' ? Math.max(wide, long) : wide));
      expect(Math.max(gap, p.line === 'gates' ? Math.hypot(p.x - q.x, p.z - q.z) - wide : gap), `${p.type} at ${p.x}, ${p.z} and ${q.type} at ${q.x}, ${q.z}`).toBeGreaterThan(1);
    }));
  });
  it('point west on the ramps', () => { for (const p of PARKED) if (p.line !== 'gates') expect(Math.abs(p.yaw)).toBeLessThan(0.1); });
  it('throw their shadows inside their own square of the picture, wherever the sun is', () => {
    /* The same sum as in look(): a plane reaches as far as half its size, and its highest point throws a shadow no longer than 1.1 times its height. */
    for (const p of PARKED) { const s = specOf(p.type), size = Math.max(s.span, s.length) + 2 * s.height + 4; for (let e = 3; e <= 90; e += 3) { const up = Math.sin(e * Math.PI / 180), flat = Math.cos(e * Math.PI / 180), u = Math.max(0.05, up), long = Math.min(1, 1.1 * u / (flat + 1e-6)) / u; expect(Math.max(s.span, s.length) / 2 + flat * long * s.height, `${p.type} at ${e} degrees`).toBeLessThan(size / 2); } }
  });
  it('are drawn again only when the sun has moved, a few at a time, and the renderer is left as it was', async () => {
    const { ParkedPlanes } = await import('../src/render/parked-planes.ts'), px = () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }), g: unknown = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'getImageData' || k === 'createImageData' ? px : () => g), set: () => true }); vi.stubGlobal('document', { createElement: () => ({ width: 1, height: 1, getContext: () => g }) }); vi.stubGlobal('Path2D', class { constructor() { return g as object; } });
    let drawn = 0, target: unknown = 'mine', alpha = 0.7; const c = new THREE.Color('#123456'), r = { autoClear: true, getRenderTarget: () => target, setRenderTarget(t: unknown) { target = t; }, getClearColor: (o: THREE.Color) => o.copy(c), getClearAlpha: () => alpha, setClearColor(n: THREE.ColorRepresentation, a: number) { c.set(n); alpha = a; }, clear() {}, render() { drawn++; } };
    const p = new ParkedPlanes(() => 0), look = (sun: THREE.Vector3, now = false, hard = 1) => { drawn = 0; p.look(r as unknown as THREE.WebGLRenderer, sun.normalize(), hard, 1, now); return drawn / 2; }, noon = () => new THREE.Vector3(0, 1, -1);
    expect(look(noon(), true)).toBe(PARKED.length); expect(look(noon())).toBe(0); expect(look(new THREE.Vector3(0.1, 1, -1))).toBe(3); let n = 3; for (let i = 0; i < 40; i++) n += look(new THREE.Vector3(0.1, 1, -1)); expect(n).toBe(PARKED.length); expect(look(noon(), false, 0)).toBe(0);
    /* Each shadow is laid on an outline with eight sides. All of the shadow must lie inside it, and the outline inside the plane's own square of the picture. */
    const q = p as unknown as { shade: THREE.Mesh; sizes: number[]; casts: { lean: { value: THREE.Vector2 } }; lines: Map<string, { mesh: THREE.Mesh; index: Uint32Array; planes: { p: (typeof PARKED)[number]; from: number; count: number }[] }> }, at = q.shade.geometry.attributes.position, uv = q.shade.geometry.attributes.uv;
    for (const sun of [noon(), new THREE.Vector3(1, 0.05, 0.3), new THREE.Vector3(-0.8, 0.5, -0.7), new THREE.Vector3(0.2, 0.2, 1)]) {
      look(sun, true); const { x: lx, y: lz } = q.casts.lean.value; let out = 0, square = 0;
      for (const { mesh, index, planes } of q.lines.values()) for (const o of planes) {
        const i = PARKED.indexOf(o.p), side = Array.from({ length: 8 }, (_, k) => [at.getX(i * 8 + k), at.getZ(i * 8 + k)]), v = mesh.geometry.attributes.position; for (let k = 0; k < 8; k++) square = Math.max(square, Math.abs(uv.getX(i * 8 + k) * 7 - i % 7 - 0.5), Math.abs(uv.getY(i * 8 + k) * 7 - Math.floor(i / 7) - 0.5));
        for (let n = o.from; n < o.from + o.count; n += 7) { const up = Math.max(v.getY(index[n]), 0), x = v.getX(index[n]) - lx * up, z = v.getZ(index[n]) - lz * up; for (let k = 0; k < 8; k++) { const [a, b] = side[k], [d, e] = side[(k + 1) % 8]; out = Math.min(out, (d - a) * (z - b) - (e - b) * (x - a)); } }
      }
      expect(out).toBeGreaterThan(-0.01); expect(square).toBeLessThan(0.5001);
    }
    expect([target, r.autoClear, alpha, c.getHexString()]).toEqual(['mine', true, 0.7, '123456']); vi.unstubAllGlobals();
  });
});
