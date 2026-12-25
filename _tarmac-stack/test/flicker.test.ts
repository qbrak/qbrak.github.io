import { beforeAll, expect, it, vi } from 'vitest'; import * as THREE from 'three';
import { AIRCRAFT, TUGS, TowWorld, tugFor, tugPoseFor } from '../src/engine/index.ts'; import { LEVELS, SHIFT } from '../src/game/levels.ts';
import { gapAt, nothing, overlaps, say, type Options } from './overlap.ts';
/* No two surfaces may lie so close together that the graphics chip cannot tell which is in front: they would flicker. If this fails, move one of the two a few
   millimetres. The message says where they are, in metres in the frame of the model, and what color each one is. Paint on the ground is drawn with polygonOffset instead. */
const canvas = () => { const px = (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), c: Record<string, unknown> = { width: 300, height: 150 }; c.getContext = () => nothing({ canvas: c, createImageData: px, getImageData: (_x: number, _y: number, w: number, h: number) => px(w, h), measureText: () => ({ width: 10 }) }); return nothing(c); };
vi.stubGlobal('document', nothing({ createElement: canvas })); vi.stubGlobal('Path2D', class { constructor() { return nothing(); } }); vi.stubGlobal('localStorage', { getItem: () => null, setItem() {} });
vi.stubGlobal('ImageData', class { constructor(public data: unknown, public width: number, public height: number) {} }); vi.stubGlobal('Image', class { decode() { return Promise.resolve(); } });
beforeAll(async () => { await (await import('../src/render/driver.ts')).loadDriver(); });

/** Distances these things are looked at from: something held in the hand or sat in, a vehicle or an airplane, a building. */ const HAND = gapAt(8), NEAR = gapAt(30), FAR = gapAt(60), INDOORS = gapAt(15, 0.04);
const LONG = 120000, clean = (root: THREE.Object3D, gap: number, more: Partial<Options> = {}, on: (at: number[]) => boolean = () => true) => { let faces = 0; root.traverse(o => { faces += (o as THREE.Mesh).geometry?.attributes.position?.count ?? 0; }); expect(faces).toBeGreaterThan(50); expect(overlaps(root, { gap, ...more }).filter(h => on(h.at)).map(say)).toEqual([]); };
const painted = (g: THREE.BufferGeometry) => { const o = new THREE.Group(); o.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true }))); return o; }, alone = async (spec: unknown = TUGS.open8) => { const w = await TowWorld.create(); w.setTug(spec as never, { x: 0, z: 0, yaw: 0 }); return w; };

it('finds two faces in one plane, and leaves alone what is apart, alike, or painted on', () => {
  const sheet = (y: number, color: string, m: THREE.MeshBasicMaterialParameters = {}) => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, ...m })); }, pair = (...m: THREE.Mesh[]) => { const g = new THREE.Group(); g.add(...m); return overlaps(g, { gap: NEAR }); }, lift = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  expect(pair(sheet(0, '#f00'), sheet(0, '#00f'))[0].cm2).toBeCloseTo(10000, 0); expect(pair(sheet(0, '#f00'), sheet(0.0005, '#00f'))[0].mm).toBeCloseTo(0.5, 3); expect(pair(sheet(0, '#f00', lift), sheet(0, '#00f', lift))).toHaveLength(1);
  const one = sheet(0, '#f00'); expect(pair(one, new THREE.Mesh(one.geometry.clone(), one.material))).toEqual([]); expect(pair(sheet(0, '#f00'), sheet(0.002, '#00f'))).toEqual([]); expect(pair(sheet(0, '#f00'), sheet(0, '#00f', lift))).toEqual([]);
});
it.each(Object.keys(TUGS))('tug %s', async id => { const { TugMesh } = await import('../src/render/tug-mesh.ts'); clean(new TugMesh((await alone(TUGS[id])).tug).root, NEAR); }, LONG);
it.each(Object.keys(AIRCRAFT))('airplane %s and its towbars', async id => {
  const { AircraftMesh } = await import('../src/render/aircraft-mesh.ts'), { BarMesh } = await import('../src/render/bar-mesh.ts'), w = await TowWorld.create(), s = AIRCRAFT[id], pose = { x: 0, z: 0, yaw: 0 }, t = tugFor(s); w.setTug(t, tugPoseFor(s, t, pose, 0, 1)); clean(new AircraftMesh(w.addAircraft('p', id, pose)).root, NEAR); for (const b of w.bars.values()) clean(new BarMesh(b).root, NEAR);
}, LONG);
it('loader, plows, golf cart and snow blowers', async () => {
  const { LoaderMesh, stillPlow } = await import('../src/snow/loader.ts'), { golfCart } = await import('../src/render/golf-cart.ts'), T = await import('../src/blowers/truck-mesh.ts');
  clean(new LoaderMesh((await alone({ ...TUGS.open8, id: 'loader' })).tug).root, NEAR); for (const o of [true, false]) clean(stillPlow(o), NEAR); clean(golfCart(), NEAR); for (const far of [true, false]) for (const n of [0, 1, 2] as const) clean(painted(T.body(n, far)), far ? FAR : NEAR); clean(painted(T.cutters(false)), NEAR); clean(painted(T.chute()), NEAR);
}, LONG);
it('cockpit, dashboard, tools and the person on foot', async () => {
  const { Cockpit } = await import('../src/render/cockpit.ts'), { Dash } = await import('../src/render/dash.ts'), { Tools } = await import('../src/walk/tools.ts'), { WalkerFigure } = await import('../src/render/walker/figure.ts');
  clean(new Cockpit().root, HAND); clean(new Dash().root, HAND); const kit = new THREE.Group(); for (const o of Object.values(new Tools())) if (o instanceof THREE.Object3D) kit.add(o); clean(kit, HAND); clean((new WalkerFigure(1) as unknown as { root: THREE.Object3D }).root, NEAR);
}, LONG);
it('every hangar, with its door shut, on the way and open', async () => {
  const { Hangar, hangarWall } = await import('../src/render/hangar.ts'), done = new Set<string>();
  for (const l of [...LEVELS, ...SHIFT]) {
    const walls = (l.obstacles ?? []).filter(hangarWall), key = JSON.stringify([l.zone?.w, l.zone?.d, l.door?.kind]); if (walls.length !== 3 || !l.zone || done.has(key)) continue; done.add(key);
    const w = await TowWorld.create(); if (l.door) w.addDoor(l.door); for (const open of w.door ? [0, 0.4, 1] : [0]) { if (w.door) w.door.open = open; clean(new Hangar(l.zone, walls, l.name, w.door).root, FAR); }
  }
  expect(done.size).toBeGreaterThan(1);
}, LONG);
it('the lobby', async () => { const { LobbyMesh } = await import('../src/lobby/mesh.ts'); clean(new LobbyMesh([], Object.values(AIRCRAFT)).root, INDOORS, { below: true, least: 25 }); }, LONG);
it('the buildings, the parked airplanes and the ramp', async () => {
  const { ParkedPlanes } = await import('../src/render/parked-planes.ts'), { Airfield } = await import('../src/render/billings.ts'), gl = nothing({ capabilities: nothing({ maxTextureSize: 4096, getMaxAnisotropy: () => 1 }), getRenderTarget: () => null, outputColorSpace: 'srgb', toneMapping: 0, autoClear: true });
  clean(new ParkedPlanes(() => 0).root, FAR); /* What stands further off is only ever seen small. */ clean(new Airfield(gl, new THREE.Scene()).root, FAR, { least: 25 }, ([x, , z]) => Math.hypot(x, z) < 300);
}, LONG);
