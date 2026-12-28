import { rampAt } from '../../engine/apron.ts';
import * as THREE from 'three';
import { AIRCRAFT, headX, mainGearX, noseX, panels, patchesAt, styledTug, toWorld, TUGS, type AircraftSpec, type Tug, type TugStyle } from '../../engine/index.ts';
import { block, box, free, GIRTH, GUESTS, HEAD, near, path, survey, type Block, type P } from '../../walk/place.ts';
import { CARTS, FUEL, FUEL_Z, ground } from '../billings.ts';
import { fuelTruck, TANKER } from '../fuel-truck.ts';
import { keepOff } from '../../walk/danger.ts';
import { isHome, keepTug, outline, park, resume, RIDES, tidy, type Ride } from '../../walk/rides.ts';
import { CART } from '../golf-cart.ts';
import { specOf, type Parked } from '../parked-planes.ts';
import { Soup } from '../soup.ts';
import { TugMesh } from '../tug-mesh.ts';

/** A place to stand and the way to face, in the towing frame: x west, z north, metres. */ export interface Post extends P { yaw: number; /** Metres up a step ladder. */ up?: number }
interface Area { x0: number; x1: number; z0: number; z1: number }
interface Plane { id: string; spec: AircraftSpec; pose: { x: number; z: number; yaw: number } }
/** What the yard needs to know about a job. */
export interface Ground { /** Where the airport's zero lies in the towing frame. */ at: { x: number; y: number; z: number }; standing: readonly Parked[]; /** Ground that the job needs. */ busy: Area[]; blocks: Block[]; /** The airport's own ramp, with the line crew's things on it, and not a hangar. */ ramp: boolean }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), fwd = (yaw: number) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });
/** Where the tugs that are not in use stand: side by side along the shack's side wall, noses to the ramp, as in the player's photo from the shack. The nearest is clear of the walk and of the way off its end. In the airport's frame. */ export const SPARES = [{ x: -33.3, z: -17.2 }, { x: -35.5, z: -17.4 }];
/** Low wings that somebody can fill from the ground. */ const LOW = ['p28a', 'v35', 'ttx', 'g58', 'b350', 'c90', 'be40'];

/** The filler of one wing: where it is, and where to stand for it. `side` is -1 or 1. In the aircraft's frame, x ahead. */
export function filler(s: AircraftSpec, side: number) {
  const w = panels(s).filter(q => /wing/i.test(q.name) && Math.max(Math.abs(q.root.le.z), Math.abs(q.tip.le.z)) > s.span * 0.2).sort((a, b) => Math.abs(b.tip.le.z) - Math.abs(a.tip.le.z))[0], z = s.span * 0.27; if (!w) return null;
  const a = Math.abs(w.root.le.z), b = Math.abs(w.tip.le.z), k = Math.max(0, Math.min(1, (z - a) / (b - a || 1))), m = (p: number, q: number) => p + (q - p) * k; return { x: m(w.root.le.x, w.tip.le.x), y: m(w.root.le.y, w.tip.le.y), z: side * z };
}
const idle = new Map<TugStyle, THREE.BufferGeometry>(); const paint = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.05 });
/** A tug without a driver, as a single shape. People walk right up to it. */
function idleTug(style: TugStyle) {
  const have = idle.get(style); if (have) return have; const spec = styledTug(TUGS.open5, style), wheels = [1, -1].flatMap(f => [-1, 1].map(s => ({ at: { x: f * spec.wheelbase / 2, y: 0, z: s * spec.track / 2 }, steer: 0 }))), t = new TugMesh({ spec, wheels } as unknown as Tug), s = new Soup(); t.driver.root.removeFromParent(); t.dash.root.removeFromParent(); t.root.updateMatrixWorld(true);
  t.root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh || !m.visible) return; const c = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial; /* The mesh over the air intake is a picture: without it only the dark behind it is left, or the two would flicker. */ if (c.map && !c.normalMap) return; if (c.color && !c.transparent) s.add(m.geometry, m.matrixWorld, c.color); }); /* Every corner stays where it is: rounded to a grid, plates and lamps end up in one plane with what they sit on, and flicker. */ const g = s.geometry(); g.deleteAttribute('uv'); idle.set(style, g); return g;
}
/** How a tug stands at one of those places, nose north: on all four wheels, on ground that falls away. In the airport's frame. */
function parkedAt({ x, z }: P) {
  const b = TUGS.open5.wheelbase / 2, t = TUGS.open5.track / 2, at = (i: number, j: number) => V(x + i, ground(x + i, z + j), z + j), f = at(0, b).sub(at(0, -b)).normalize(), side = at(-t, 0).sub(at(t, 0)), up = side.cross(f).normalize(); return new THREE.Matrix4().makeBasis(f, up, f.clone().cross(up)).setPosition(x, (ground(x, z + b) + ground(x, z - b)) / 2, z);
}
let row: { key: string; mesh: THREE.Mesh } | null = null;
/** The spare tugs as one mesh, so that two cost no more to draw than one. */
function idleRow(all: { style: TugStyle; at: P }[]) {
  const key = all.map(q => `${q.style} ${q.at.x}`).join(); if (row?.key === key) return row.mesh; const parts = all.map(q => idleTug(q.style).clone().applyMatrix4(parkedAt(q.at))), g = new THREE.BufferGeometry();
  for (const name of Object.keys(parts[0].attributes)) { const n = parts.reduce((s, p) => s + p.attributes[name].array.length, 0), out = new Float32Array(n); let o = 0; for (const p of parts) { out.set(p.attributes[name].array, o); o += p.attributes[name].array.length; } g.setAttribute(name, new THREE.BufferAttribute(out, 3)); } for (const p of parts) p.dispose();
  if (row) { row.mesh.geometry.dispose(); row.mesh.geometry = g; row.key = key; } else { const m = new THREE.Mesh(g, paint()); m.castShadow = m.receiveShadow = true; m.name = 'spare tug'; row = { key, mesh: m }; } return row.mesh;
}
let lorry: THREE.BufferGeometry | null = null; /** Height of one step of the ladder. */ export const TREAD = 0.235; const ladders = new Map<number, THREE.BufferGeometry>();
/** A green step ladder with its top step `up` metres high under the origin. It is climbed from behind, along +x. */
function steps(up: number) {
  let g = ladders.get(up); if (g) return g; const s = new Soup(), C = '#1f6a4c', n = Math.round(up / TREAD), rod = (a: THREE.Vector3, b: THREE.Vector3, r: number) => { const d = b.clone().sub(a); s.add(new THREE.CylinderGeometry(r, r, d.length(), 7), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()), V(1, 1, 1)), C); };
  for (const z of [-0.27, 0.27]) { rod(V(-0.16 - 0.17 * (n - 1), 0, z), V(0.02, up - 0.03, z), 0.018); rod(V(0.42, 0, z), V(0.12, up - 0.03, z), 0.016); } for (let i = 0; i < n; i++) { const y = (i + 1) * TREAD, x = -0.17 * (n - 1 - i), a = i === n - 1 ? 0.2 : 0.09; s.box(x - 0.12, y - 0.03, -0.27, x + a, y - 0.004, 0.27, '#8b9296'); } rod(V(0.33, up * 0.35, -0.27), V(0.33, up * 0.35, 0.27), 0.012); ladders.set(up, g = s.geometry()); return g;
}

/** What the line crew works with: a tug they are not using, a truck fuelling one of the parked airplanes, and its hose. And the ways to walk between all of it. */
export class Yard {
  readonly root = new THREE.Group(); private g: Ground | null = null; private solid: Block[] = []; private find: (p: P) => Block[] = () => []; private truck: THREE.Mesh | null = null; private hose: THREE.Mesh | null = null; private laid = V(1e9); private mat: THREE.MeshStandardMaterial | null = null;
  /** The airplane that is being filled, with a place at each wing, and where the hose comes off the truck. */ fuel: { wings: (Post & { cap: THREE.Vector3 })[]; reel: Post; desk: Post; lean: Post } | null = null;
  constructor() { this.root.name = 'yard'; }
  clear() { GUESTS.length = 0; tidy(); this.row = null; this.tugs = []; this.root.clear(); this.truck = null; this.hose?.geometry.dispose(); this.hose = null; this.fuel = null; this.g = null; this.solid = []; }
  /** Height of the ground under a place in the towing frame. */ height(x: number, z: number) { const g = this.g; if (!g?.ramp) return 0; const a = x - g.at.x, b = z - g.at.z; /* The towing frame lies on the slope of the ramp. */ return ground(a, b) - rampAt(a, b); }
  /** `style` is the tug that is in use. */ set(g: Ground, planes: readonly Plane[], style: TugStyle = 'burgundy') {
    this.clear(); this.g = g; /* Whatever can be driven away is looked up where it stands. */ this.solid = [...g.blocks.filter(b => !b.ride), /* Nobody here walks into a propeller. */ ...g.standing.filter(p => p.runs).flatMap(p => keepOff(specOf(p.type), p))]; this.moved(); if (g.ramp) { const { length: l, width: w } = TUGS.open5, left = (['white', 'burgundy', 'green'] as const).filter(s => s !== style), all = SPARES.filter(p => this.open(p.x + g.at.x, p.z + g.at.z, l, w, -Math.PI / 2, planes, 0.12)).map((at, i) => ({ style: left[i], at })); if (all.length) { const m = this.row = idleRow(all); m.position.set(g.at.x, g.at.y, g.at.z); this.root.add(m); this.tugs = all.map(q => keepTug(q.style, { ...q.at, yaw: -Math.PI / 2 })); this.moved(); } this.visit(planes); } resume(this.solid, () => this.loosen()); this.moved();
  }
  /** The spare tugs of this job, and the one picture of them all. */ private tugs: Ride[] = []; private row: THREE.Mesh | null = null;
  /** The nearest spare tug, to lean on, while it is where it is kept. */ private get tug(): P | null { const r = this.tugs[0]; return r && isHome(r) ? r.home : null; }
  /** One of the tugs is about to be driven off: from now on each has a picture of its own. */
  loosen() { if (!this.row || !this.g) return; const { at } = this.g; this.row.removeFromParent(); this.row = null; const q = new THREE.Group(); q.position.set(at.x, at.y, at.z); this.root.add(q); for (const r of this.tugs) { const m = new THREE.Mesh(idleTug(r.style!), paint()); m.castShadow = m.receiveShadow = true; m.name = 'spare tug'; q.add(m); r.mesh = m; park(r, r.at); } }
  /** Something has been driven somewhere else: everybody walks round it there. */
  moved() { this.all = [...this.solid, ...[...RIDES.values()].map(r => ({ ...outline(r.kind, r.at), ride: r.id }))]; this.find = near(this.all); } private all: Block[] = [];
  private put(b: Block) { GUESTS.push(b); this.solid.push(b); }
  /** Nothing stands within `room` of a rectangle, and the job does not need the ground. */
  private open(x: number, z: number, l: number, w: number, yaw: number, planes: readonly Plane[], room: number) {
    const g = this.g!, f = fwd(yaw); for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) { const p = { x: x + f.x * l * i / 4 - f.z * w * j / 2, z: z + f.z * l * i / 4 + f.x * w * j / 2 }; if (g.busy.some(a => p.x > a.x0 - 4 && p.x < a.x1 + 4 && p.z > a.z0 - 4 && p.z < a.z1 + 4) && room > 0.5) return false; if (!free({ x: p.x - g.at.x, z: p.z - g.at.z }, this.all, room)) return false; if (planes.some(a => Math.hypot(a.pose.x - p.x, a.pose.z - p.z) < (room > 0.5 ? a.spec.length * 0.6 + a.spec.span * 0.5 : 1))) return false; } return true;
  }
  /** A fuel truck across the nose of the nearest airplane that has room for it, tail to the first wing. */
  private visit(planes: readonly Plane[]) {
    const g = this.g!, far = (p: Parked) => Math.hypot(p.x + g.at.x, p.z + g.at.z), all = g.standing.filter(p => LOW.includes(p.type) && far(p) < 130 && !p.cloth && !p.runs).sort((a, b) => far(a) - far(b));
    for (const p of all) for (const turn of [1, -1]) {
      const s = specOf(p.type), pose = { x: p.x + g.at.x, z: p.z + g.at.z, yaw: p.yaw }, yaw = p.yaw + turn * Math.PI / 2, c = toWorld({ x: noseX(s) + 3.4, z: -turn * 1.2 }, pose); if (!this.open(c.x, c.z, TANKER.l, TANKER.w, yaw, planes, 0.9)) continue;
      const y = this.height(c.x, c.z), f = fwd(yaw), side = turn, out = { x: -f.z * side, z: f.x * side }, on = (a: number, b: number) => ({ x: c.x + f.x * a + out.x * b, z: c.z + f.z * a + out.z * b }), to = (p0: P, q: P) => Math.atan2(-(q.z - p0.z), q.x - p0.x);
      const wings = [-1, 1].map(k => { const q = filler(s, k)!, at = toWorld({ x: q.x + 0.42, z: q.z }, pose), cap = toWorld({ x: q.x - 0.16, z: q.z }, pose); return { ...at, up: Math.max(0, Math.ceil((q.y - 1.16) / TREAD)) * TREAD, yaw: p.yaw + Math.PI, cap: V(cap.x, this.height(cap.x, cap.z) + q.y + 0.05, cap.z) }; });
      if (!lorry) { const q = new Soup(); fuelTruck(q, new THREE.Matrix4()); lorry = q.geometry(); } const m = this.truck = new THREE.Mesh(lorry, this.mat ??= paint()); m.castShadow = m.receiveShadow = true; m.name = 'fuel truck out'; m.position.set(c.x, y, c.z); m.rotation.y = yaw; this.root.add(m); this.put(box(c.x - g.at.x, c.z - g.at.z, TANKER.l, TANKER.w, yaw));
      const reel = on(-3.75, TANKER.w / 2 + 0.42), desk = on(1.0, TANKER.w / 2 + 0.55), lean = on(3.3, TANKER.w / 2 + 0.16); if (Math.hypot(wings[1].x - reel.x, wings[1].z - reel.z) < Math.hypot(wings[0].x - reel.x, wings[0].z - reel.z)) wings.reverse();
      for (const w of wings) if (w.up) { const l = new THREE.Mesh(steps(w.up), this.mat); l.castShadow = l.receiveShadow = true; l.name = 'step ladder'; l.position.set(w.x, this.height(w.x, w.z), w.z); l.rotation.y = w.yaw; this.root.add(l); }
      this.fuel = { wings, reel: { ...reel, yaw: to(reel, c) }, desk: { ...desk, yaw: to(desk, on(1, 0)) }, lean: { ...lean, yaw: to(on(3.3, 0), lean) } }; this.drum = V(...[on(-3.75, 0.45)].flatMap(q => [q.x, y + 1.35, q.z]) as [number, number, number]); return;
    }
  }
  private drum = V();
  /** Lays the hose from the truck to a hand, or takes it in. */
  run(hand: THREE.Vector3 | null) {
    if (!hand || !this.fuel) { if (this.hose) this.hose.visible = false; this.laid.set(1e9, 0, 0); return; } if (this.hose?.visible && this.laid.distanceToSquared(hand) < 0.0009) return; this.laid.copy(hand);
    const a = this.drum, r = this.fuel.reel, out = V(r.x - a.x, 0, r.z - a.z).normalize(), lay = (x: number, z: number) => V(x, this.height(x, z) + 0.022, z), b = lay(a.x + out.x * 1.15, a.z + out.z * 1.15), d = V(hand.x - b.x, 0, hand.z - b.z), l = d.length(); if (l > 1e-3) d.divideScalar(l); const n = V(-d.z, 0, d.x), pts = [a.clone(), a.clone().addScaledVector(out, 0.5).setY(a.y - 0.28), b];
    /* It lies in lazy bends, and comes up off the ground just before the hand. */ const m = 7; for (let i = 1; i < m; i++) { const t = i / m, w = Math.min(0.55, l * 0.09) * Math.sin(t * 9 + 0.6) * Math.sin(Math.PI * t); pts.push(lay(b.x + d.x * (l - 0.55) * t + n.x * w, b.z + d.z * (l - 0.55) * t + n.z * w)); } if (l > 0.7) pts.push(lay(hand.x - d.x * 0.5, hand.z - d.z * 0.5)); pts.push(V(hand.x - d.x * 0.1, hand.y - 0.22, hand.z - d.z * 0.1), hand.clone());
    /* It lies on the ground, never in it, however the curve swings. */ const low = this.height(hand.x, hand.z) + 0.024, g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 64, 0.017, 6), at = g.attributes.position; for (let i = 0; i < at.count; i += 7) { let m = 0; for (let k = 0; k < 6; k++) m += at.getY(i + k) / 6; if (m < low) for (let k = 0; k < 7; k++) at.setY(i + k, at.getY(i + k) + low - m); } if (!this.hose) { this.hose = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#191a1c', roughness: 0.7 })); this.hose.castShadow = true; this.hose.frustumCulled = false; this.hose.name = 'fuel hose'; this.root.add(this.hose); } else { this.hose.geometry.dispose(); this.hose.geometry = g; } this.hose.visible = true;
  }
  /** Just outside the line room's door, coming out. */ get door(): Post { const a = this.g?.at ?? { x: 0, z: 0 }; return { x: -25.15 + a.x, z: -13.75 + a.z, yaw: -Math.PI / 2 }; }
  /** Beside that door, for a chair. */ get porch(): Post | null { const g = this.g; return g?.ramp ? { x: -27.6 + g.at.x, z: -13.2 + g.at.z, yaw: -Math.PI / 2 + 0.25 } : null; }
  /** The bench under the green awning of the main building: two places on it, facing the ramp. Its seat is 0.47 high. */ bench(): Post[] { const g = this.g; return g?.ramp ? [-10.29, -9.26].map((x, i) => ({ x: x + g.at.x, z: -12.6 + g.at.z, yaw: -Math.PI / 2 + (i ? 0.12 : -0.12) })) : []; }
  /** Beside the golf cart, the spare tug or one of the trucks by the fence, with a back or a hip against it. */
  leans(): Post[] { const g = this.g; if (!g?.ramp) return this.fuel ? [this.fuel.lean] : []; const n = -Math.PI / 2, at = (x: number, z: number): Post => ({ x: x + g.at.x, z: z + g.at.z, yaw: n }); return [...(this.cartHome ? [at(CART.x + 0.85, CART.z + 0.62 + 0.15)] : []), ...(this.tug ? [at(this.tug.x, this.tug.z + TUGS.open5.length / 2 + 0.15)] : []), at(FUEL[0], FUEL_Z + TANKER.l / 2 + 0.16), ...(this.fuel ? [this.fuel.lean] : [])]; }
  private get cartHome() { return isHome(RIDES.get('cart')!); }
  /** Where the chocks are kept: on the back of the golf cart, unless somebody has taken it. */ store(): Post | null { const g = this.g; return g?.ramp && this.cartHome ? { x: CART.x - CART.l / 2 - 0.45 + g.at.x, z: CART.z + 0.1 + g.at.z, yaw: 0 } : null; }
  /** Beside each fuel truck at the fence, at the drain under its tank. */ drains(): Post[] { const g = this.g; if (!g?.ramp) return []; return FUEL.slice(1).map(x => ({ x: x - TANKER.w / 2 - 0.66 + g.at.x, z: FUEL_Z - 0.4 + g.at.z, yaw: 0 })).filter(p => !CARTS.some(c => Math.abs(c + g.at.x - p.x) < 1.2)); }

  private with(planes: readonly Plane[]): (p: P) => Block[] { const g = this.g!, more = planes.flatMap(a => patchesAt(a.spec, a.pose).filter(q => q.lo < HEAD).map(q => block(q.pts.map(p => ({ x: p.x - g.at.x, z: p.z - g.at.z }))))), at = this.find; return p => [...at(p), ...more.filter(b => Math.hypot(b.x - p.x, b.z - p.z) < b.r + 1)]; }
  /** Nobody would be inside anything here. */ clear2(p: P, planes: readonly Plane[]) { const g = this.g; if (!g) return true; const q = { x: p.x - g.at.x, z: p.z - g.at.z }; return free(q, this.with(planes)(q)); }
  /** Corners of a way on foot between two places in the towing frame, or null. */
  way(from: P, to: P, planes: readonly Plane[]): P[] | null {
    const g = this.g; if (!g) return null; const a = { x: from.x - g.at.x, z: from.z - g.at.z }, b = { x: to.x - g.at.x, z: to.z - g.at.z }, cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, reach = Math.hypot(a.x - b.x, a.z - b.z) / 2 + 30, more = planes.flatMap(p => patchesAt(p.spec, p.pose).filter(q => q.lo < HEAD).map(q => block(q.pts.map(v => ({ x: v.x - g.at.x, z: v.z - g.at.z })))));
    const w = path(a, b, 0.5, [...this.all, ...more].filter(k => Math.hypot(k.x - cx, k.z - cz) < k.r + reach)); return w && [...w.map(p => ({ x: p.x + g.at.x, z: p.z + g.at.z })), { x: to.x, z: to.z }];
  }
  /** Solid outlines near a place, for somebody who has to get out of the way in a hurry. */
  around(p: P, r: number): P[][] { const g = this.g; if (!g) return []; const x = p.x - g.at.x, z = p.z - g.at.z; return this.all.filter(b => Math.hypot(b.x - x, b.z - z) < b.r + r).map(b => b.pts.map(q => ({ x: q.x + g.at.x, z: q.z + g.at.z }))); }
  /** A place to kneel beside a wheel of a parked airplane: the nose wheel, or a main wheel where the wing leaves room. */
  wheel(a: Plane, planes: readonly Plane[]): (Post & { wheel: P }) | null {
    const s = a.spec, wheels = [...(s.taildragger ? [] : [{ x: headX(s), z: 0, r: s.gear.noseR }]), ...[-1, 1].map(k => ({ x: mainGearX(s)[0], z: k * s.track / 2, r: s.gear.mainR }))]; let best: (Post & { wheel: P }) | null = null, score = 1.35;
    for (const [i, w] of wheels.entries()) for (const d of [0.62, 0.8, 1, 1.2]) for (let k = 0; k < 12; k++) { const t = k * Math.PI / 6, q = { x: w.x + Math.cos(t) * (d + w.r), z: w.z + Math.sin(t) * (d + w.r) }, c = d + (i ? 0.05 : 0) + (Math.abs(Math.cos(t)) > 0.9 && !i ? 0.3 : 0); if (c >= score) continue; const p = toWorld(q, a.pose), v = toWorld(w, a.pose); if (!this.clear2(p, planes)) continue; score = c; best = { ...p, yaw: Math.atan2(-(v.z - p.z), v.x - p.x), wheel: v }; } return best;
  }
  /** Four places on a walk round an airplane: nose, one wingtip, tail, the other wingtip. */
  circle(a: Plane, planes: readonly Plane[]): Post[] { const s = a.spec, tip = Math.min(s.span / 2 + 0.7, 20), tx = panels(s).find(q => /wing/i.test(q.name))?.tip.le.x ?? 0; return [{ x: noseX(s) + 0.9, z: 0.7 }, { x: tx + 0.3, z: tip }, { x: noseX(s) - s.length - 0.9, z: 0.4 }, { x: tx + 0.3, z: -tip }].map(q => { const p = toWorld(q, a.pose), c = toWorld({ x: q.z ? q.x - 0.6 : 0, z: q.z * (Math.abs(q.z) > 1 ? 0.6 : 0) }, a.pose); return { ...p, yaw: Math.atan2(-(c.z - p.z), c.x - p.x) }; }).filter(p => this.clear2(p, planes)); }
}
/** The parked airplanes of the airport as the yard sees them. */
export const guests = (g: Ground): Plane[] => g.standing.filter(p => !p.runs && p.x > -160 && p.x < 140 && p.z < 110).map((p, i) => ({ id: `stands-${i}`, spec: AIRCRAFT[p.type] ?? specOf(p.type), pose: { x: p.x + g.at.x, z: p.z + g.at.z, yaw: p.yaw } }));
export const room = GIRTH; export { survey };
