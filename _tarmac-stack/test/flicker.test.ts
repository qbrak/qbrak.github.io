/* @ts-expect-error: the project has no types for node. */
import { readdirSync, readFileSync } from 'node:fs';
import { beforeAll, expect, it, vi } from 'vitest'; import * as THREE from 'three';
import { AIRCRAFT, TUGS, TowWorld, tugFor, tugPoseFor } from '../src/engine/index.ts'; import { LEVELS, SHIFT } from '../src/game/levels.ts';
import { gapAt, nothing, overlaps, say, type Hit, type Options } from './overlap.ts';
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
  clean(new LoaderMesh((await alone({ ...TUGS.open8, id: 'loader' })).tug).root, NEAR); for (const o of [true, false]) clean(stillPlow(o), NEAR); clean(golfCart(), NEAR); for (const n of [0, 1, 2] as const) clean(painted(T.body(n)), FAR); clean(new (await import('../src/blowers/rig.ts')).BlowerRig(1).root, NEAR); clean(painted(T.cutters()), NEAR); clean(painted(T.chute()), NEAR);
}, LONG);
it('belt loader, bag tug, bag carts, catering truck and fuel truck', async () => {
  const L = await import('../src/load/mesh.ts'), { JetTruck } = await import('../src/fuel/jet-truck.ts'), { TRUCKS } = await import('../src/fuel/trucks.ts'), jet = new JetTruck(TRUCKS['JET A']); clean(jet.root, NEAR); clean(new L.TugRig().root, NEAR); clean(new L.CartMesh(1, []).root, NEAR);
  for (const h of [1.1, 2.2, 4.5]) { const b = new L.LoaderMesh(), c = new L.CaterMesh(); b.h = h; b.railUp = 1; c.h = Math.max(1.15, h); c.down = 1; for (let i = 0; i < 30; i++) { b.update(0.1, 0, 0); c.update(0.1, 0, 0); } clean(b.root, NEAR); clean(c.root, NEAR); }
}, LONG);
it('cockpit, dashboard, tools and the person on foot', async () => {
  const { Cockpit } = await import('../src/render/cockpit.ts'), { Dash } = await import('../src/render/dash.ts'), { Tools } = await import('../src/walk/tools.ts'), { WalkerFigure } = await import('../src/render/walker/figure.ts');
  clean(new Cockpit().root, HAND); clean(new Dash().root, HAND); const kit = new THREE.Group(); for (const o of Object.values(new Tools())) if (o instanceof THREE.Object3D) kit.add(o); clean(kit, HAND); clean((new WalkerFigure(1) as unknown as { root: THREE.Object3D }).root, NEAR);
}, LONG);
it('every hangar, with its door shut, on the way and open', async () => {
  const { Hangar, hangarWall } = await import('../src/render/hangar.ts'), done = new Set<string>();
  for (const l of [...LEVELS, ...SHIFT]) {
    const walls = (l.obstacles ?? []).filter(hangarWall), key = JSON.stringify([l.zone?.w, l.zone?.d, !!l.door]); if (walls.length !== 3 || !l.zone || done.has(key)) continue; done.add(key);
    const w = await TowWorld.create(); if (l.door) w.addDoor(l.door); for (const open of w.door ? [0, 0.4, 1] : [0]) { if (w.door) w.door.open = open; clean(new Hangar(l.zone, walls, w.door).root, FAR); }
  }
  expect(done.size).toBeGreaterThan(1);
}, LONG);
it('the lobby', async () => { const { LobbyMesh } = await import('../src/lobby/mesh.ts'); clean(new LobbyMesh([], Object.values(AIRCRAFT)).root, INDOORS, { below: true, least: 25 }); }, LONG);
it('parked airplanes seen from close by', async () => {
  const { detailed } = await import('../src/render/parked-near.ts'), { PARKED } = await import('../src/render/parked-planes.ts'), kinds = new Map(PARKED.filter(p => p.line !== 'gates').map(p => [`${p.type} ${!!p.covers} ${p.paint === 'jacob'}`, p]));
  for (const p of kinds.values()) { const job = detailed(p, new THREE.MeshStandardMaterial(), { value: 0 }); let t = job.next(); while (!t.done) t = job.next(); clean(t.value, NEAR); }
}, 60_000);
it('the buildings, the parked airplanes and the ramp', async () => {
  const { ParkedPlanes } = await import('../src/render/parked-planes.ts'), { Airfield } = await import('../src/render/billings.ts'), gl = nothing({ capabilities: nothing({ maxTextureSize: 4096, getMaxAnisotropy: () => 1 }), getRenderTarget: () => null, outputColorSpace: 'srgb', toneMapping: 0, autoClear: true });
  clean(new ParkedPlanes(() => 0).root, FAR); /* What stands further off is only ever seen small. */ clean(new Airfield(gl, new THREE.Scene()).root, FAR, { least: 25 }, ([x, , z]) => Math.hypot(x, z) < 300);
}, LONG);
/* The rest is what somebody on foot can walk right up to. */
it.each(['burgundy', 'white', 'green'] as const)('what the line crew leaves standing about, with the %s tug in use', async style => {
  const { Yard } = await import('../src/render/people/yard.ts'), { PARKED } = await import('../src/render/parked-planes.ts'), y = new Yard(); y.set({ at: { x: 0, y: 0, z: 0 }, standing: PARKED, busy: [], blocks: [], ramp: true }, [], style);
  const names = () => { const n = new Set<string>(); y.root.traverse(o => n.add(o.name)); return n; }; for (const n of ['spare tug', 'fuel truck out', 'step ladder']) expect(names()).toContain(n);
  clean(y.root, NEAR); /* Once one of the tugs is driven off, each has a mesh of its own. */ y.loosen(); expect(names()).toContain('spare tug'); clean(y.root, NEAR); y.clear();
}, LONG);
it.each(['sedan', 'saloon', 'hatch', 'crossover', 'wagon', 'suv', 'boxy', 'van', 'crew', 'trail', 'work', 'capped'] as const)('parked car: %s', async name => {
  const { drawCar } = await import('../src/render/cars.ts'), { Soup } = await import('../src/render/soup.ts'); for (const [look, gap] of [[0, FAR], [1, FAR], [2, NEAR]] as const) { const s = new Soup(); drawCar(s, new THREE.Matrix4(), name, '#8f1f2b', look, undefined, '#e9ebea'); clean(painted(s.geometry()), gap); }
}, LONG);
it('the pickup, the golf cart that is driven, and the cars at the fence', async () => {
  const { wagon } = await import('../src/render/wagon.ts'), { golfCart } = await import('../src/render/golf-cart.ts'), { Life } = await import('../src/walk/life.ts'); clean(wagon().root, NEAR); clean(golfCart(true), NEAR); clean(new Life().root, NEAR);
}, LONG);
it('the camera tells depths on foot as finely as the tests above expect', async () => {
  const { CLOSE } = await import('../src/render/scene.ts'); expect(gapAt(30, CLOSE.out)).toBeLessThanOrEqual(NEAR); expect(gapAt(15, CLOSE.room)).toBeLessThanOrEqual(INDOORS);
});
/* Somebody walks over the ramp and looks at what is far away. A step moves both surfaces by a hair, and where depth is too coarse to hold them apart, now one is in front and now the other. */
it('what is seen from afar while walking', async () => {
  const { Airfield } = await import('../src/render/billings.ts'), { CLOSE } = await import('../src/render/scene.ts'), { DEPTH } = await import('../src/render/gfx/depth.ts'), gl = nothing({ capabilities: nothing({ maxTextureSize: 4096, getMaxAnisotropy: () => 1 }), getRenderTarget: () => null, outputColorSpace: 'srgb', toneMapping: 0, autoClear: true });
  const AWAY = 170, EYES = 1.6, STEP = 0.07, near = CLOSE.out, far = 4000, plain = (z: number) => Math.round((far + near - 2 * far * near / z) / (far - near) * 0.5 * 2 ** 24 + 2 ** 23), turned = (z: number) => -Math.fround(near / (far - near) * (far / z - 1));
  /** Does the front one stay in front of what lies `gap` metres behind it, all along eight steps from here? */
  const holds = (h: Hit, x: number, z: number, depth: (z: number) => number) => { for (let i = 0; i < 8; i++) { const v = [x + i * STEP - h.at[0], EYES - h.at[1], z + i * STEP * 0.6 - h.at[2]], d = Math.hypot(...v), c = Math.abs(v.reduce((s, q, k) => s + q * h.facing[k], 0)) / d; if (c > 0.05 && depth(d) >= depth(d + h.mm / 1000 / c)) return false; } return true; };
  const field = new Airfield(gl, new THREE.Scene()).root, hits = overlaps(field, { gap: gapAt(AWAY), least: 25 }).filter(h => h.mm / 1000 > FAR && Math.hypot(h.at[0], h.at[2]) < 300), bad = (list: Hit[], depth: (z: number) => number) => list.filter(h => { for (let x = -60; x <= 60; x += 12) for (let z = -10; z <= 60; z += 14) if (Math.hypot(x - h.at[0], z - h.at[2]) < AWAY && !holds(h, x, z, depth)) return true; return false; }).map(say);
  expect(hits.length).toBeGreaterThan(100); expect(bad(hits, DEPTH.reversedDepthBuffer ? turned : plain)).toEqual([]);
  /* Not every browser can count depth the other way round. Signs are there to be looked at, so they hold without it too. */
  expect(bad(hits.filter(h => /dessna|signs/.test(h.a + h.b)), plain)).toEqual([]);
}, LONG);
it('painted lines and pictures are pulled the right way, on both kinds of chip', async () => {
  const D = await import('../src/render/gfx/depth.ts'), calls: number[][] = [], gl = nothing({ polygonOffset: (f: number, u: number) => { calls.push([f, u]); }, getParameter: () => [0, 0, 0, 0], readPixels() {} }) as WebGL2RenderingContext, last = () => calls[calls.length - 1], plain = D.depthType(), as = (on: boolean) => ({ capabilities: { reversedDepthBuffer: on }, getContext: () => gl, setOpaqueSort() {}, setTransparentSort() {} }) as unknown as THREE.WebGLRenderer;
  D.finer(as(false)); expect(D.reversed()).toBe(false); D.finer(as(true)); expect(D.reversed()).toBe(true); expect(D.depthType()).not.toBe(plain); /* three.js has turned the factor by now, not the units. */ gl.polygonOffset(2, -4); expect(last()).toEqual([2, 4]); D.fine(true); expect(last()[1]).toBeGreaterThan(100); D.fine(false); expect(last()).toEqual([2, 4]);
});
it('with depth turned round, the lobby stays in front of the airport and glass is drawn from the back', async () => {
  const D = await import('../src/render/gfx/depth.ts'), calls: number[][] = [], gl = nothing({ depthRange: (a: number, b: number) => { calls.push([a, b]); }, getParameter: () => [0, 0, 0, 0], readPixels() {} }), sorts: Record<string, (a: never, b: never) => number> = {}, r = { capabilities: { reversedDepthBuffer: true }, getContext: () => gl, setOpaqueSort: (f: never) => { sorts.solid = f; }, setTransparentSort: (f: never) => { sorts.glass = f; } } as unknown as THREE.WebGLRenderer; D.finer(r);
  /* The rooms get the front half, which is now the upper one. */ D.range(r, 0, 0.5); expect(calls.pop()).toEqual([0.5, 1]); D.range(r, 0.5, 1); expect(calls.pop()).toEqual([0, 0.5]); D.range(r, 0, 1); expect(calls.pop()).toEqual([0, 1]);
  const thing = (id: number, z: number, renderOrder = 0) => ({ id, z, renderOrder, groupOrder: 0, material: { id: 1 }, materialVariant: 0 }) as never, near = thing(1, 0.1), far = thing(2, 0.001), last = thing(3, 0.0001, 5);
  expect([last, near, far].sort(sorts.glass)).toEqual([far, near, last]); expect([last, far, near].sort(sorts.solid)).toEqual([near, far, last]);
});
/* With the bias turned the wrong way each surface stands in its own shadow, and white paint shows it as stripes that creep about while the tug moves. This runs the very lines of the shader that decide it. */
it('nothing throws a shadow on itself, on both kinds of chip', async () => {
  const { finer } = await import('../src/render/gfx/depth.ts'), gl = nothing({ getParameter: () => [0, 0, 0, 0], readPixels() {} }); finer({ capabilities: { reversedDepthBuffer: true }, getContext: () => gl, setOpaqueSort() {}, setTransparentSort() {} } as unknown as THREE.WebGLRenderer);
  const scene = readFileSync('src/render/scene.ts', 'utf8'), bias = Number(/sun\.shadow\.bias = ([-.\d]+)/.exec(scene)?.[1]), text: string = THREE.ShaderChunk.shadowmap_pars_fragment, from = text.indexOf('float getShadow( sampler2DShadow shadowMap'), pcf = text.slice(from, text.indexOf('SHADOWMAP_TYPE_VSM', from)); expect(from).toBeGreaterThan(0); expect(bias).not.toBe(0);
  /** The lines that are left for this kind of chip, and what they make of a depth: where it is compared, and whether it is looked up at all. */
  const run = (turned: boolean, z: number) => { const on: boolean[] = []; let look = true; for (const l of pcf.split('\n').map(q => q.trim())) { if (l === '#ifdef USE_REVERSED_DEPTH_BUFFER') on.push(turned); else if (l === '#else') on.push(!on.pop()); else if (l === '#endif') on.pop(); else if (!on.every(Boolean)) continue; const add = /^shadowCoord\.z ([-+])= shadowBias;/.exec(l), test = /frustumTest = inFrustum && shadowCoord\.z (<=|>=) ([\d.]+)/.exec(l); if (on.every(Boolean) && add) z += add[1] === '+' ? bias : -bias; if (on.every(Boolean) && test) look = test[1] === '<=' ? z <= +test[2] : z >= +test[2]; } return { z, look }; };
  /* Depth grows away from the sun on a plain chip and towards it on a turned one, and a place is lit if it is no farther than what the sun sees. */
  for (const depth of [0.2, 0.45, 0.8]) { const plain = run(false, depth), turned = run(true, depth); expect(plain.z).toBeLessThan(depth); expect(turned.z).toBeGreaterThan(depth); expect(plain.look && turned.look).toBe(true); expect(turned.z - depth).toBeCloseTo(depth - plain.z, 9); }
  /* Beyond the shadow picture the sun shines. */ expect(run(false, 1.2).look).toBe(false); expect(run(true, -0.2).look).toBe(false);
});
it('nothing reckons with plain depth behind the back of gfx/depth.ts', () => {
  const raw = /gl_Position\.z\s*[-+*]?=|gl_FragDepth|gl_FragCoord\.z|\.depthRange\(|\.clearDepth\(|THREE\.(Always|Equal|Greater|NotEqual)Depth\b|new THREE\.Camera\(\)|setOpaqueSort|setTransparentSort/, all = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e: { name: string; isDirectory(): boolean }) => (e.isDirectory() ? all(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : []));
  const files = all('src'); expect(files.length).toBeGreaterThan(100); expect(files.filter(f => !f.endsWith('gfx/depth.ts') && raw.test(readFileSync(f, 'utf8')))).toEqual([]);
});

/* A factor pulls a floor up more the lower you look, so from the driver's seat it covered the shadows, the box and the steering guides on it. */
it('the hangar floor is not pulled over what lies on it', () => { const slab = readFileSync('src/render/hangar.ts', 'utf8').split('\n').find((l: string) => l.includes('map: floorPicture(')); expect(slab).toMatch(/polygonOffsetFactor: 0,/); });
