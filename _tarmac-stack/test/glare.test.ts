// @ts-expect-error The project carries no types for Node.
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest'; import * as THREE from 'three';
import { lampSoft, WORK_LIGHT } from '../src/render/gfx/tone.ts';

/* At night white walls, white paint and snow must stay short of plain white. In light, 1 is white paper in full sun and the screen starts to run out of steps at about 0.7. */
/** What the work light alone brings back from a matt surface at so many metres. */ const back = (metres: number, white: number, facing = 1) => lampSoft((WORK_LIGHT.dusk + WORK_LIGHT.night) / metres ** WORK_LIGHT.decay * facing / Math.PI, white);

test('white things close to the work light do not run up into plain white', () => { for (let m = 2; m < 60; m++) expect(back(m, 0.95)).toBeLessThan(0.33); });
test('near is still brighter than far, white brighter than grey, and the far end of the ramp is not left dark', () => {
  for (let m = 3; m < 60; m++) expect(back(m, 0.9)).toBeGreaterThan(back(m + 1, 0.9)); for (const m of [5, 10, 20, 40]) expect(back(m, 0.9)).toBeGreaterThan(back(m, 0.25) * 2); expect(back(25, 0.25, 0.35)).toBeGreaterThan(0.025);
});
test('every material gets it, right after the lamps are added up and before anything else is', () => {
  const s = THREE.ShaderChunk.lights_fragment_begin, at = s.indexOf('NUM_POINT_LIGHTS > 0'), from = s.indexOf('vec3 unlamped = reflectedLight.directDiffuse;'), loop = s.indexOf('#pragma unroll_loop_start', at), end = s.indexOf('#pragma unroll_loop_end', at), cap = s.indexOf('reflectedLight.directDiffuse = unlamped + lamp / (1. +');
  expect(at).toBeGreaterThan(0); expect(from).toBeGreaterThan(at); expect(loop).toBeGreaterThan(from); expect(cap).toBeGreaterThan(end); expect(s.indexOf('#endif', end)).toBeGreaterThan(cap);
});
test('no material dims the lamps in a way of its own: where two of those met, a wall broke up into white stripes', () => {
  const all = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e: { name: string; isDirectory(): boolean }) => (e.isDirectory() ? all(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : []));
  expect(all('src').filter(f => /reflectedLight\.directDiffuse\s*\/=/.test(readFileSync(f, 'utf8')))).toEqual([]);
});
