import * as THREE from 'three';
import type { Flap } from './build.ts';
import { Opening } from './flaps.ts';
import type { Hum } from './hum.ts';
import { light, type LobbyMesh, type Lamps } from './mesh.ts';
import { E2, KITCHEN, LINE, LOCKERS, N, OFFICE, RADIO, W, HALL } from './room.ts';

/** Something small that answers to a hand: where it is, from how near, and what the button says. No label, nothing to do just now. */
export interface Touch { id: string; x: number; y: number; z: number; reach: number; /** How big it is, for a finger. */ size: number; label(): string | null; act(): void }
/** Every light switch, and the lamps it works. */
const SWITCHES: [Lamps, number, number][] = [['shack', -24.5, N], ['shack', LINE.x1, HALL.door[1] + 0.2], ['lockers', LOCKERS.back[1] + 0.22, LOCKERS.z0], ['lobby', OFFICE.door[1] + 0.25, OFFICE.back], ['lobby', W, -21.715], ['office', OFFICE.door[1] + 0.25, OFFICE.z0], ['kitchen', KITCHEN.door[1] + 0.2, KITCHEN.z1]];
/** When a tube catches, seconds after the switch, and how bright it then is. */ const CATCH = [[0, 0.1], [0.06, 0.75], [0.1, 0.12], [0.27, 0.85], [0.31, 0.3], [0.44, 1]];
const NAMES: Record<Flap['kind'], string> = { cupboard: 'cupboard', fridge: 'refrigerator', microwave: 'microwave', dishwasher: 'dishwasher' };

/** What a visitor can touch in the rooms, apart from doors and seats. The state of it lasts as long as the game is open; the shapes are made anew with the rooms. */
export class Hands {
  readonly lit: Record<Lamps, boolean> = { shack: true, lockers: true, lobby: true, office: true, kitchen: true }; radio = true; private caught = { shack: 9, lockers: 9 }; private doors: Opening[] = []; private things: Touch[] = []; private brew = 0; private tap = 0; private cup = 0; private water: THREE.Mesh | null = null; private coffee: THREE.Mesh | null = null; private pour: THREE.Mesh | null = null; private time = 0;
  constructor(private hum: Hum, private tell: (text: string, seconds: number) => void) {}
  get brewing() { return this.brew > 1.2; } get running() { return this.tap > 0; } get filling() { return this.cup > 1.4; }
  /** How far the refrigerator is open, 0 to 1. */ get fridge() { return this.doors.reduce((m, d) => (d.of.kind === 'fridge' ? Math.max(m, d.k) : m), 0); }
  /** For the hum of the tubes: 1 while they burn. */ get tubes() { return { shack: light.on.value[0], lockers: light.on.value[1] }; }
  /** The rooms have been built: find in them what can be touched. */
  join(mesh: LobbyMesh) {
    this.brew = this.tap = this.cup = 0; this.doors = mesh.flaps.map(f => new Opening(f, m => mesh.points(m))); const { x0, x1, z0 } = KITCHEN, sink = x1 - 1.75, spout = z0 + 0.235, a = z0 + 0.95 + 0.36, tap = E2 + 0.26;
    this.things = [
      ...SWITCHES.map(([id, x, z], i): Touch => ({ id: `switch ${i}`, x, y: 1.17, z, reach: 1.25, size: 0.2, label: () => (this.lit[id] ? 'Lights off' : 'Lights on'), act: () => this.flick(id) })),
      ...this.doors.map((d, i): Touch => { const [x, y, z] = d.of.grip, name = NAMES[d.of.kind]; return { id: `${name} ${i}`, x, y, z, reach: 1.3, size: d.of.kind === 'cupboard' ? 0.3 : 0.5, label: () => (d.open ? `Close the ${name}` : `Open the ${name}`), act: () => { d.toggle(); this.hum.hinge(d.of.kind, d.open ? 'open' : 'close'); } }; }),
      { id: 'faucet', x: sink, y: 1.12, z: z0 + 0.12, reach: 1.35, size: 0.22, label: () => (this.tap > 0 ? 'Turn the water off' : 'Turn the water on'), act: () => { this.tap = this.tap > 0 ? 0 : 14; } },
      { id: 'coffee', x: x0 + 0.45, y: 1.3, z: a, reach: 1.35, size: 0.32, label: () => (this.brew > 0 ? null : 'Make coffee'), act: () => { if (this.brew > 0) return; this.brew = 13; this.hum.press(); } },
      { id: 'water', x: tap + 0.12, y: 1.2, z: -19.24, reach: 1.3, size: 0.3, label: () => (this.cup > 0 ? null : 'Fill a cup'), act: () => { if (this.cup > 0) return; this.cup = 5.2; this.hum.press(); } },
      { id: 'radio', x: RADIO.x, y: RADIO.y, z: RADIO.z, reach: 1.45, size: 0.2, label: () => (this.radio ? 'Turn the radio off' : 'Turn the radio on'), act: () => { this.radio = !this.radio; this.hum.click(this.radio); } },
    ];
    // Water and coffee as they run, and a paper cup.
    const stream = (x: number, z: number, y0: number, y1: number, r: number, color: string, opacity: number) => { const g = new THREE.CylinderGeometry(r * 1.1, r * 0.75, y1 - y0, 9, 6, true); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); m.position.set(x, (y0 + y1) / 2, z); m.renderOrder = 10; m.visible = false; mesh.keep(m, 'mix'); return m; };
    this.water = stream(sink, spout, 0.757, 1.156, 0.0085, '#dcebf2', 0.42); this.coffee = stream(x0 + 0.37, a, 1.108, 1.156, 0.004, '#1c0d05', 0.92); this.pour = stream(tap, -19.312, 0.905, 1.085, 0.0065, '#dcebf2', 0.42);
    const c = new THREE.Mesh(new THREE.LatheGeometry([[0.0001, 0.003], [0.024, 0.003], [0.026, 0], [0.036, 0.086], [0.038, 0.088], [0.0355, 0.087], [0.0245, 0.006], [0.0001, 0.006]].map(([r, y]) => new THREE.Vector2(r, y)), 18), new THREE.MeshBasicMaterial({ color: '#b9ae97', side: THREE.DoubleSide })); c.position.set(0, -0.0895 - 0.018, 0); c.renderOrder = 9; this.pour.add(c); mesh.keep(c, 'solid', false);
  }
  /** The touch that a look from `eye` along `yaw` and `pitch` rests on, and how far off the middle it is, rad. */
  aimed(x: number, y: number, z: number, yaw: number, pitch: number): { t: Touch; off: number } | null {
    const p = Math.cos(pitch), f = [Math.cos(yaw) * p, Math.sin(pitch), -Math.sin(yaw) * p]; let best: Touch | null = null, bd = 9, off = 9;
    for (const t of this.things) { const dx = t.x - x, dy = t.y - y, dz = t.z - z, flat = Math.hypot(dx, dz), d = Math.hypot(dx, dy, dz); if (flat > t.reach || !t.label()) continue; const a = Math.acos(Math.max(-1, Math.min(1, (dx * f[0] + dy * f[1] + dz * f[2]) / d))); /* A phone held level sees a good deal above and below. */ if (a < 0.62 && a + flat * 0.1 < bd) { bd = a + flat * 0.1; best = t; off = a; } } return best && { t: best, off };
  }
  /** The one under a finger that came down on `at`. */
  under(at: THREE.Vector3): Touch | null { let best: Touch | null = null, bd = 1; for (const t of this.things) { const d = Math.hypot(t.x - at.x, t.y - at.y, t.z - at.z) / t.size; if (d < bd && t.label()) { bd = d; best = t; } } return best; }
  private flick(id: Lamps) { const on = this.lit[id] = !this.lit[id]; this.hum.click(on); if (id === 'shack' || id === 'lockers') { this.caught[id] = on ? 0 : 9; if (on) this.hum.ping(id); } }
  tick(dt: number) {
    this.time += dt; for (const d of this.doors) if (d.step(dt)) this.hum.hinge(d.of.kind, 'shut');
    for (const [i, id] of (['shack', 'lockers', 'lobby', 'office', 'kitchen'] as const).entries()) { let v = this.lit[id] ? 1 : 0; const l = light.on.value; if (v && (id === 'shack' || id === 'lockers')) { const t = this.caught[id] += dt; v = CATCH.reduce((q, [at, k]) => (t >= at ? k : q), 0); l[i] = v; } else l[i] += (v - l[i]) * Math.min(1, dt * 14); }
    if (this.brew > 0) { this.brew -= dt; if (this.brew <= 0) { this.hum.done(); this.tell('The coffee is ready.', 3.5); } } if (this.tap > 0) this.tap = Math.max(0, this.tap - dt); if (this.cup > 0) this.cup = Math.max(0, this.cup - dt);
    const wob = 1 + 0.06 * Math.sin(this.time * 31) + 0.05 * Math.sin(this.time * 47); if (this.water) { this.water.visible = this.tap > 0; this.water.scale.set(wob, 1, wob); } if (this.coffee) { this.coffee.visible = this.brew > 1.2 && this.brew < 11; this.coffee.scale.set(wob, 1, wob); }
    if (this.pour) { this.pour.visible = this.cup > 0; (this.pour.material as THREE.MeshBasicMaterial).opacity = this.filling && this.cup < 4.9 ? 0.42 : 0; }
  }
  gone() { this.doors = []; this.things = []; this.water = this.coffee = this.pour = null; }
}
