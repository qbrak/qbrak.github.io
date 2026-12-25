import * as THREE from 'three';
import { expect, test } from 'vitest';
import type { Mat } from '../src/lobby/build.ts';
import { Opening } from '../src/lobby/flaps.ts';
import type { LobbyMesh } from '../src/lobby/mesh.ts';
import { LEVELS, SHIFT } from '../src/game/levels.ts';
import { BOTTLE, SPOTS, keepIn, room } from '../src/lobby/room.ts';
import { BAY } from '../src/render/bay.ts';
import { SITES } from '../src/render/billings.ts';
import { PARKED, specOf } from '../src/render/parked-planes.ts';
import { airing, carry, partOf, placeAt, seenFrom, type Place } from '../src/lobby/sight.ts';
import { Hands, type Touch } from '../src/lobby/touch.ts';

const EYE = 1.68, shut = () => 0, open = () => 1;
const see = (x: number, z: number, yaw: number, closed: (leaf: string) => boolean) => {
  const c = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 200), at = new THREE.Vector3(x, EYE, z); c.position.copy(at); c.lookAt(x + Math.cos(yaw), EYE, z - Math.sin(yaw)); c.updateMatrixWorld();
  return [...seenFrom(at, new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)), new THREE.Vector3(), closed)].sort();
};
const geometry = () => { const { parts, flaps } = room(), by = new Map<Mat, THREE.BufferGeometry>(); for (const [m, p] of parts) by.set(m, new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3))); return { flaps, points: (m: Mat) => by.get(m)! }; };

test('a shut door hides the room behind it, an open one shows it', () => {
  // In the line room, towards the corridor.
  expect(see(-26.5, -19.9, 0, () => true)).toEqual(['shack']); expect(see(-26.5, -19.9, 0, l => l !== 'line')).toContain('hall'); expect(see(-26.5, -19.9, 0, () => false)).toContain('lobby');
  // Its window always shows the ramp, and facing away from a door, nothing behind it is drawn.
  expect(see(-27, -18.5, -Math.PI / 2, () => true)).toContain('out'); expect(see(-26.5, -19.9, Math.PI, () => false)).not.toContain('hall');
});
test('from the porch the ramp is seen whichever way they look', () => { for (let a = 0; a < 6.2; a += 0.4) expect(see(-9.1, -13.4, a, () => true)).toContain('out'); });
test('the room somebody stands in is always seen, in any direction', () => { for (const [x, z] of [[-27, -18], [-28, -24], [-22, -19.9], [-17, -16.5], [-14, -23.8], [-5, -18]]) for (let a = 0; a < 6.2; a += 0.4) expect(see(x, z, a, () => true)).toContain(placeAt(x, z)); });
test('whatever is in a doorway belongs to no single room', () => { const v = (x: number, z: number) => new THREE.Vector3(x, 1, z); expect(partOf(v(-24.3, -20), v(-24.1, -19.8))).toBeNull(); expect(partOf(v(-28, -18), v(-27.5, -17.5))).toBe('shack' satisfies Place); });
test('the ramp is louder with a door open, and softer the further in', () => {
  expect(airing(-23.5, -15, shut)).toBeLessThan(0.25); for (const [x, z] of [[-26, -16], [-28, -24], [-10, -16]]) expect(airing(x, z, open), `${x}, ${z}`).toBeGreaterThan(airing(x, z, shut) * 2);
  expect(airing(-14, -24, open)).toBeLessThan(airing(-10, -15.5, open)); expect(carry('kitchen', 'shack', shut)).toBeLessThan(0.05); expect(carry('kitchen', 'kitchen', shut)).toBe(1); expect(carry('lobby', 'shack', open)).toBeGreaterThan(carry('lobby', 'shack', shut) * 5);
});
test('cupboards open out into the room and shut exactly as they were', () => {
  const { flaps, points } = geometry(); expect(flaps.length).toBeGreaterThan(8);
  for (const f of flaps) {
    const mid = () => { let x = 0, y = 0, z = 0, n = 0; for (const [m, a, b] of f.runs) { const p = points(m).getAttribute('position'); for (let i = a; i < b; i++) { x += p.getX(i); y += p.getY(i); z += p.getZ(i); n++; } } return new THREE.Vector3(x / n, y / n, z / n); }, copy = () => f.runs.map(([m, a, b]) => Array.from(points(m).getAttribute('position').array.slice(a * 3, b * 3)));
    const o = new Opening(f, points), before = copy(), from = mid(); o.toggle(); for (let i = 0; i < 200; i++) expect(o.step(1 / 60)).toBe(false); expect(o.k).toBe(1); const to = mid(), grip = new THREE.Vector3(...f.grip);
    // A door is thin from front to back, and its handle is on the side of the room, so that is the way it must go.
    const box = new THREE.Box3(); for (const [i, r] of before.entries()) if (f.runs[i]) for (let j = 0; j < r.length; j += 3) box.expandByPoint(new THREE.Vector3(r[j], r[j + 1], r[j + 2])); const s = box.getSize(new THREE.Vector3()), n = s.x < s.z ? 'x' : 'z';
    expect(to.distanceTo(from), f.kind).toBeGreaterThan(0.1); expect((to[n] - from[n]) * Math.sign(grip[n] - from[n]), `${f.kind} at ${f.grip}`).toBeGreaterThan(0.1);
    o.toggle(); let fell = 0; for (let i = 0; i < 300; i++) if (o.step(1 / 60)) fell++; expect(fell, 'one thud').toBe(1); expect(o.k).toBe(0); copy().forEach((r, i) => r.forEach((v, j) => expect(Math.abs(v - before[i][j])).toBeLessThan(1e-5)));
  }
});
test('everything there is to touch can be reached, and answers', () => {
  const g = geometry(), said: string[] = [], hum = new Proxy({}, { get: () => () => {} }), h = new Hands(hum as never, t => said.push(t)); h.join({ ...g, keep() {} } as unknown as LobbyMesh); const things = (h as unknown as { things: Touch[] }).things; expect(new Set(things.map(t => t.id)).size).toBe(things.length);
  for (const t of things) {
    // Some free spot near it from which looking straight at it offers just this one.
    let ok = false; for (let x = t.x - 1.3; x < t.x + 1.3 && !ok; x += 0.1) for (let z = t.z - 1.3; z < t.z + 1.3 && !ok; z += 0.1) { const p = keepIn(x, z); if (Math.hypot(p.x - x, p.z - z) > 1e-6 || placeAt(x, z) !== placeAt(t.x, t.z) && !t.id.startsWith('switch')) continue; const y = EYE + 0.04, dx = t.x - x, dz = t.z - z; ok = h.aimed(x, y, z, Math.atan2(-dz, dx), Math.atan2(t.y - y, Math.hypot(dx, dz)))?.t === t; }
    expect(ok, t.id).toBe(true); const was = t.label(); t.act(); expect(t.label(), t.id).not.toBe(was);
  }
  for (let i = 0; i < 60 * 16; i++) h.tick(1 / 60); expect(said).toEqual(['The coffee is ready.']); expect(h.brewing || h.running || h.filling).toBe(false); expect(h.radio).toBe(false); expect(h.fridge).toBe(1);
});
test('from the seat in the window you look over the sill at the King Air, and no job on that line touches it', () => {
  const s = SPOTS.find(q => q.id === 'sill')!.seat!, k = PARKED.find(p => p.snug)!; expect(k.line).toBe('king'); const to = Math.atan2(-(k.z - s.z), k.x - s.x); expect(Math.abs(to - s.yaw)).toBeLessThan(0.2); expect(s.z).toBeLessThan(BOTTLE.z - 0.5); expect(s.y).toBeGreaterThan(BAY.lo + 0.05);
  // Its nose, tail and wingtips stay clear of the building, and of every plane before and after a tow.
  const { span, length } = specOf(k.type); expect(k.z - span / 2).toBeGreaterThan(-8); const o = SITES.king, away: string[] = []; let n = 0;
  for (const l of [...LEVELS, ...SHIFT]) if (l.site === 'king') {
    const at = (t: string, p: { x: number; z: number }) => ({ q: specOf(t), dx: Math.abs(p.x + o.x - k.x), dz: Math.abs(p.z + o.z - k.z) }), all = [...l.aircraft, ...(l.parked ?? [])].map(a => at(a.type, a.pose)), reach = Math.max(span, length) / 2 + 1;
    /* It stays away when something of the job stands there, as `clear` has it. */ if (all.some(({ q, dx, dz }) => { const r = Math.max(q.length, q.span) / 2; return Math.hypot(Math.max(0, dx - r), Math.max(0, dz - r)) < reach; })) { away.push(l.id); continue; }
    for (const { q, dx, dz } of [...all, ...l.aircraft.map((a, i) => at(a.type, l.plan[i]))]) { n++; expect(Math.max(dx - (q.length + length) / 2 - Math.max(q.wheelbase, 5), dz - (q.span + span) / 2), l.id).toBeGreaterThan(1); }
  }
  expect(away, 'seen on most jobs').toEqual(['laststand']); expect(n).toBeGreaterThan(4);
});
