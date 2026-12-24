import { expect, it } from 'vitest';
import { HEADER } from '../src/render/driver-data.ts';
import { LIGHT, LIGHT_AT } from '../src/render/driver-light.ts';
it('the light driver uses corners that exist and far fewer triangles', () => {
  const h = JSON.parse(HEADER) as { meshes: Record<string, { P: [number, number]; I: [number, number] }> }, all = new Uint16Array(Uint8Array.from(atob(LIGHT), c => c.charCodeAt(0)).buffer); let light = 0, full = 0;
  for (const [k, [from, n]] of Object.entries(LIGHT_AT)) { expect(n % 3).toBe(0); expect(Math.max(...all.subarray(from, from + n))).toBeLessThan(h.meshes[k].P[1] / 3); light += n; full += h.meshes[k].I[1]; }
  expect(light).toBeLessThan(full * 0.25);
});
