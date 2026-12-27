import type { TowWorld } from '../engine/world.ts';
import type { Surface, TugSpec } from '../engine/specs.ts';
import type { Crumbs } from './crumbs.ts';
import { crumble } from './tracks.ts';
import { JobSheet } from './job-sheet.ts';
import { COVERS, footing, type Edge, type Kind, type SnowLayer, type Tread } from './layer.ts';

/** The big yellow snow plow: a wheel loader that bends in the middle, with a box blade on its arms. A made-up machine; all figures are estimates. */
export const LOADER: TugSpec = {
  id: 'loader', name: 'Snow plow', chassis: 15800, ballast: 1200, length: 6.0, width: 2.6, height: 3.35, wheelbase: 3.2, track: 2.05, wheelR: 0.8, hinge: 0.1,
  maxForce: 118000, power: 170000, maxSpeed: 11.5, brakeForce: 140000, maxSteer: 38, pedals: { press: 1.6, lift: 4, brake: 4, against: 0.35, rolls: 0.3, pickUp: 1.7, soft: 1.2 }, pintle: 0.05, ringBore: 0.064, hitchHeight: 0.6,
};
/** The box blade: a wall of steel with side plates that reach ahead and keep the snow in. */
export const BLADE = { /** 23 feet, measured from a photo of the real one. */ wide: 7, tall: 1.42, /** Metres from the middle of the machine to the wall, with the machine straight. */ reach: 3.3, /** Length of the side plates. */ plate: 1.05, /** Height of the edge while driving about. */ carry: 0.62 };
/** Newtons that snow can hold against the blade, at most. Beyond that it gives way and rolls off to the sides, so a full blade slows the plow but never stops it in an old pile. */ const MOST = 32000;
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;

/** Joins a `SnowLayer` to a `TowWorld`: every tyre finds its own grip and presses its own rut. */
/**
 * Deep snow under a low tractor. Published figures for wheels in fresh snow (CRREL, about 0.5 kN for each wheel of this size in
 * 28 cm of powder) show that the wheels alone would wade on. What stops a tug is its belly: once the snow is deeper than the gap
 * under the hull, it carries part of the weight, and the wheels lose that much grip while the hull drags. The gap, the
 * firmness of the snow (about 5 kPa when pressed 8 cm) and the friction are estimates.
 */
export const BELLY = { /** Gap under the hull, metres. */ gap: 0.2, /** Pressure for each metre that powder is pressed, Pa. Heaped snow is firmer. */ firm: 60000, heap: 2.2, /** Never quite all of the weight. */ most: 0.92, /** Snow on steel. */ rub: 0.16, /** Newtons for each metre of loose snow at the wheels, which press it down as they go. */ wheels: 4300, /** Pa against the nose, for each metre of depth above the gap. */ plow: 16000,
  /** Tyres only pull on loose snow while they slip, so the pull costs speed: newtons for each metre of depth beyond the first few centimetres, and each m/s. */ slip: 60000, thin: 0.06,
  /** What the hull shoves along instead of passing over: it gathers over so many metres, up to so many newtons for each metre of depth above the gap, never more than `heaped`. It is harder to move faster. */ gather: 8, jam: 100000, heaped: 14000 };
export class SnowRamp {
  readonly surface: Surface; private spot: Surface = { id: 'snow', name: 'Snow', mu: 0.8, rolling: 0.012, slide: 1 }; private foot = footing(); private was = new Map<string, { x: number; z: number; far: number; dx?: number; dz?: number }>(); /** Where lumps from beside the ruts go. */ crumbs: Crumbs | null = null;
  /** Seconds of a wheel spinning, and what most of the tug stands on, for sounds and hints. */ spin = 0; under: Kind = 'bare'; deep = 0; /** Metres of snow that fell since the job began. The tyres do not feel it, so that a slow driver never ends up with snow too deep for the tug. */ fresh = 0;
  /** `sheltered` says where no snow lies, as in a hangar. */
  constructor(readonly world: TowWorld, readonly layer: SnowLayer) {
    const { foot, spot } = this; this.surface = { id: 'snow', name: 'Snow', mu: 0.4, rolling: 0.03, at: (x, z) => { layer.read(x, z, foot); /* Ramp tugs have hard tyres with little tread, and on ice they slide more than a car. The plow has chains. */ spot.mu = foot.mu * (world.tug.spec.id === LOADER.id ? 1 + 0.7 * foot.ice + 0.6 * Math.min(1, foot.pack / COVERS) * (1 - foot.ice) : (1 - 0.45 * foot.ice * (foot.depth > 0.03 ? 0.4 : 1)) * (1 - 0.2 * Math.min(1, foot.depth / 0.03))); spot.rolling = foot.rolling - 0.42 * Math.min(this.fresh, foot.depth); spot.slide = foot.ice > 0.4 ? 0.8 : foot.mu < 0.5 ? 0.9 : 1; return spot; } }; world.surface = this.surface;
  }
  /** Share of the tug's weight that lies on snow under its belly, 0 to 1. */ hang = 0; /** Snow above the gap at the end that leads, metres. */ private bow = 0; private soft = 0; /** Loose snow the leading end drives into, metres beyond `thin`. */ private fore = 0; /** Newtons of snow gathered ahead of the hull and under it, and which way it was shoved. */ jam = 0; private way = 0; private sledge = { x: 0, z: 0, on: false };
  /** The tug takes over from the plow: from now on the snow lifts it and holds it back. */
  wade() { this.hang = this.bow = this.soft = this.fore = this.jam = this.way = 0; this.sledge.on = false; this.world.extra = dt => this.belly(dt); }
  /** Forces of the snow under the hull, in every physics step. */
  private belly(dt: number) {
    const t = this.world.tug, b = t.body; if (this.hang < 0.005 && this.bow <= 0 && this.soft <= 0 && this.fore <= 0 && this.jam <= 0) return; const W = b.mass * 9.81, v = b.vel, l = Math.hypot(v.x, v.z), up = this.hang * W; b.impulse({ x: 0, y: up * dt, z: 0 }, b.com);
    if (l < 1e-5) return; const F = Math.min(up * BELLY.rub + this.bow * BELLY.plow * t.spec.width + this.soft * BELLY.wheels + this.fore * BELLY.slip * l + this.jam * (0.7 + l / 0.7), l * b.mass / dt * 0.6); b.impulse({ x: -v.x / l * F * dt, y: 0, z: -v.z / l * F * dt }, b.com);
  }
  /** How much lies under the hull, and what the hull does to it. Once a frame. */
  private wallow() {
    const t = this.world.tug, S = t.spec, L = this.layer, b = t.body, q = this.sledge, p = b.world({ x: 0, y: 0, z: 0 }), c = Math.cos(b.yaw), s = -Math.sin(b.yaw), far = q.on ? Math.min(0.5, Math.hypot(p.x - q.x, p.z - q.z)) : 0; q.x = p.x; q.z = p.z; q.on = true;
    // The hull flattens what it passes over, and most of that within its own length. So the way back is easier than the way in.
    const flat = 1 - Math.exp(-far * 2.4 / S.length); let sum = 0, bow = 0, fore = 0; const way = t.throttle < 0 ? -1 : 1, X = 7, Z = 5;
    for (let i = 0; i < X; i++) for (let j = 0; j < Z; j++) {
      const x = ((i + 0.5) / X - 0.5) * S.length, z = ((j + 0.5) / Z - 0.5) * S.width * 0.8, k = L.index(p.x + x * c - z * s, p.z + x * s + z * c); if (k < 0) continue; const deep = L.powder[k] + L.heap[k] - this.fresh, over = deep - BELLY.gap, lead = way > 0 ? i === X - 1 : i === 0; if (lead) fore += Math.max(0, Math.min(deep, 0.5) - BELLY.thin) / Z; if (over <= 0) continue;
      sum += Math.min(over, 0.35) * (L.heap[k] > L.powder[k] ? BELLY.heap : 1); if (lead) bow += Math.min(over, 0.5) / Z; if (flat > 0) L.squash(k, over * flat);
    }
    this.hang = Math.min(BELLY.most, sum / (X * Z) * BELLY.firm * S.length * S.width * 0.8 / (b.mass * 9.81)); this.bow = bow; this.fore = fore;
    // Turning back leaves the gathered snow lying. On clear ground it drops off within a few metres.
    const v = t.forwardSpeed, to = Math.min(BELLY.heaped, bow * BELLY.jam); if (Math.abs(v) > 0.05 && Math.sign(v) !== this.way) { this.way = Math.sign(v); this.jam = 0; } this.jam += (to - this.jam) * (1 - Math.exp(-far / (to > this.jam ? BELLY.gather : 1.5)));
  }
  /** Once a frame, after the world has moved. */
  step(dt: number) {
    if (dt <= 0) return; const w = this.world, L = this.layer, t = w.tug; L.follow(t.body.pos.x, t.body.pos.z); if (t.spec.id === LOADER.id) this.hang = this.bow = 0; else this.wallow(); let ice = 0, soft = 0, pack = 0, deep = 0, spun = 0;
    const roll = (key: string, x: number, z: number, wide: number, load: number, slip: number, tread: Tread) => { const p = this.was.get(key); if (!p) { this.was.set(key, { x, z, far: 0 }); return; } const far = Math.hypot(x - p.x, z - p.z); if (far > 1.5) { p.x = x; p.z = z; return; } if (far < 0.03 && slip < 0.2) return; const dx = (x - p.x) / Math.max(far, 1e-5), dz = (z - p.z) / Math.max(far, 1e-5); L.press(p.x, p.z, x, z, wide, load, slip, dt, tread, p.far, p.dx === undefined || far < 0.01 ? 0 : -(p.dx * dz - p.dz! * dx) / far); if (far > 0.01) { p.dx = dx; p.dz = dz; if (this.crumbs) crumble(L, this.crumbs, x, z, dx, dz, wide, far); } p.x = x; p.z = z; p.far += far; };
    const wide = t.spec.id === LOADER.id ? 0.58 : t.spec.wheelR * 0.62 + 0.04, v = t.forwardSpeed;
    t.wheels.forEach((q, i) => { const p = t.body.world(q.at); L.read(p.x, p.z, this.foot); const f = this.foot; if (f.kind === 'ice') ice++; else if (f.kind === 'powder') soft++; else if (f.kind === 'pack') pack++; deep += f.depth / 4;
      // The physics has no spinning wheels, only a limit to the pull. What the pedal asks for beyond that is the spin.
      const slide = q.slip > 0.98 ? Math.abs(t.body.velAt(p).x * Math.sin(t.body.yaw + q.steer) + t.body.velAt(p).z * Math.cos(t.body.yaw + q.steer)) + (Math.abs(t.throttle) > 0.1 && t.brake < 0.05 ? Math.max(0, Math.abs(t.throttle) * t.gearSpeed * 1.2 + 0.5 - Math.abs(v)) : Math.abs(v)) : 0; spun = Math.max(spun, slide); roll(`t${i}`, p.x, p.z, wide, q.load, slide, t.spec.id === LOADER.id ? 'bars' : 'blocks'); });
    this.spin = spun; this.deep = deep; this.soft = Math.max(0, deep - this.fresh); this.under = ice >= 2 ? 'ice' : soft >= 2 ? 'powder' : pack + ice + soft >= 2 ? 'pack' : 'bare';
    for (const a of w.aircraft) { if (a.speed < 0.01) continue; for (const [i, q] of [a.nose, ...a.mains].entries()) { const p = a.body.world(q.at); roll(`${a.id}${i}`, p.x, p.z, a.spec.gear.mainR * 0.45, q.load, 0, 'grooves'); } }
    if (L instanceof JobSheet) L.dt = dt; L.settle();
  }
  /** The vehicle was swapped or moved by hand: draw no line from where it was. */ lift() { this.was.clear(); }
}

/** The blade on the front of the snow plow. The machine itself is an ordinary `Tug`. */
export class Digger {
  /** What the driver asked for. */ down = false; /** Lift by itself when backing up. */ auto = true; /** Height of the cutting edge, metres. */ lift = BLADE.carry;
  /** How full the box is, 0 to 1. */ full = 0; /** Bare edge over hard ground, 0 to 1, for the noise. */ scrape = 0; /** Newtons of snow against the blade. */ get load() { return this.drag.force; }
  private drag = { force: 0, turn: 0, full: 0 }; private back = 0; private edge: Edge | null = null; private parts: { c: ReturnType<TowWorld['addToTug']>; x: number; y: number; z: number }[] = []; private foot = footing();
  constructor(readonly ramp: SnowRamp) {
    const w = ramp.world, W = BLADE.wide, H = BLADE.tall, box = (name: string, l: number, h: number, d: number, x: number, y: number, z: number) => this.parts.push({ c: w.addToTug(name, l, h, d, { x, y: y + 0.4, z }), x, y, z });
    box('blade', 0.3, H, W, BLADE.reach - 0.13, H / 2 + 0.06, 0); for (const s of [-1, 1]) box('blade', BLADE.plate, H * 0.8, 0.08, BLADE.reach + BLADE.plate / 2, H * 0.4 + 0.06, s * (W / 2 - 0.04)); box('front', 2.4, 1.1, 2.5, 1.55, 0.95, 0); w.extra = dt => this.push(dt); this.swing();
  }
  /** Where the blade is now. */
  get here(): Edge { const t = this.ramp.world.tug, b = t.body, h = LOADER.hinge!, yaw = b.yaw + t.steerAngle, r = BLADE.reach - h, c = Math.cos(b.yaw), s = -Math.sin(b.yaw); return { x: b.pos.x + c * h + Math.cos(yaw) * r, z: b.pos.z + s * h - Math.sin(yaw) * r, yaw, half: BLADE.wide / 2, bottom: this.lift, tall: BLADE.tall, plate: BLADE.plate, leak: 0.2 }; }
  /** Is it low enough to move snow? */ get working() { return this.lift < 0.12; }
  /** Turn the front half's boxes with the steering. */
  private swing() { const a = this.ramp.world.tug.steerAngle, h = LOADER.hinge!, c = Math.cos(a), n = Math.sin(a), q = { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }; for (const p of this.parts) { const x = p.x - h; p.c.setTranslationWrtParent({ x: h + x * c + p.z * n, y: p.y + (p.x > 2 ? this.lift : 0), z: -x * n + p.z * c }); p.c.setRotationWrtParent(q); } }
  /** The ground of the job. The plow is held back a few metres outside it, so that nobody backs it into a car park. */ fence: { x: number; z: number; w: number; d: number } | null = null; /** Which way it is out, 1 or -1 along x and z, or 0. */ readonly far = { x: 0, z: 0 };
  private hold() {
    const A = this.fence, b = this.ramp.world.tug.body, f = this.far; if (!A) return; const x = b.pos.x - A.x, z = b.pos.z - A.z; f.x = Math.abs(x) > A.w / 2 + 5 ? Math.sign(x) : 0; f.z = Math.abs(z) > A.d / 2 + 5 ? Math.sign(z) : 0; if (!f.x && !f.z) return;
    const v = b.vel, k = 0.12 * b.mass, u = f.x && v.x * f.x > 0 ? -v.x * k : 0, w = f.z && v.z * f.z > 0 ? -v.z * k : 0; if (u || w) b.impulse({ x: u, y: 0, z: w }, b.com);
  }
  /** Snow leaning on the blade, felt by the machine in every physics step. */
  private push(dt: number) {
    this.hold();
    const F = this.drag.force, t = this.ramp.world.tug, b = t.body, v = t.forwardSpeed; if (F < 1 || Math.abs(v) < 1e-4) return; const yaw = b.yaw + t.steerAngle, f = Math.min(F, Math.abs(v) * b.mass / dt * 0.5) * -Math.sign(v); b.impulse({ x: Math.cos(yaw) * f * dt, y: 0, z: -Math.sin(yaw) * f * dt }, { x: b.com.x, y: b.com.y, z: b.com.z }); if (v > 0.05) b.yawImpulse(clamp(this.drag.turn, -F, F) * 0.35 * dt);
  }
  /** Once a frame, before the ramp's own `step`. */
  step(dt: number) {
    if (dt <= 0) return; const L = this.ramp.layer, t = this.ramp.world.tug, v = t.forwardSpeed; this.back = v < -0.12 || t.throttle < -0.05 && v < 0.15 ? Math.min(1, this.back + dt * 6) : v > 0.08 || t.throttle > 0.05 ? 0 : this.back;
    const goal = !this.down || this.auto && this.back > 0.5 ? BLADE.carry : 0; this.lift += clamp(goal - this.lift, -1.3 * dt, 1.3 * dt); this.swing();
    const now = this.here, was = this.edge; this.edge = now; this.drag.force = 0; this.scrape = 0;
    if (was && Math.hypot(now.x - was.x, now.z - was.z) < 1.5) L.scoop(was, now, Math.abs(v), 0);
    if (this.lift < 0.3 && v > -0.05) { L.ahead(now, this.drag); this.drag.force = Math.min(MOST, this.drag.force * 1.4); this.full += (this.drag.full - this.full) * Math.min(1, dt * 8); L.read(now.x, now.z, this.foot); if (this.lift < 0.04) { this.drag.force += 1500; this.scrape = v > 0.2 ? clamp(v / 2, 0, 1) : 0; if (this.foot.pack > 0.004 && v < 2) this.drag.force += 9000; } } else this.full *= 0.9;
  }
}
