import { fuselageRings, noseX, panels, v3, type AircraftSpec, type V3 } from '../engine/index.ts';
import type { Grade } from './trucks.ts';

/** One fuel cap. `at` is on the skin, `stand` is where a person works from, both in the aircraft frame (+X nose, +Z right). */
export interface Filler { key: 'L' | 'R' | 'T' | 'P'; name: string; at: V3; /** Turn of the cap frame about +Y: its +X points at the person. */ yaw: number; /** Slope of the skin, radians: along the chord and along the span. */ pitch: number; roll: number; stand: { x: number; z: number }; /** US gallons this cap can take. */ cap: number; /** Needs a ladder. */ high: boolean; /** How far below it the person's feet are, metres. 1.12 when left out. */ reach?: number; /** Pressure fueling through one adapter low on the right side, instead of a cap on top. */ pressure?: boolean }
/** Usable gallons per side and where along the half span the cap is. Sources are in fuel-research notes: G58, C90 and PC-12 capacities are published;
 *  The Citation X holds 12,931 lb, which is 1,930 gallons. On the Global the pressure adapter is in the right wing root. On the Citation X I put it in the same place, which is a guess.
 *  Cap positions are estimates except the Avanti, which has a single cap on top of the fuselage, on the right. */
const TANKS: Record<string, { grade: Grade; cap: number; z: number }> = {
  v35: { grade: '100LL', cap: 37, z: 2.75 }, ttx: { grade: '100LL', cap: 53, z: 3.2 }, g58: { grade: '100LL', cap: 97, z: 3.3 }, c90: { grade: 'JET A', cap: 131, z: 4.6 }, b350: { grade: 'JET A', cap: 190, z: 7.2 },
  pc12: { grade: 'JET A', cap: 201, z: 5.2 }, c208: { grade: 'JET A', cap: 167, z: 2.9 }, p180: { grade: 'JET A', cap: 418, z: 0 }, c560: { grade: 'JET A', cap: 431, z: 5 }, at8t: { grade: 'JET A', cap: 190, z: 3 },
  c750: { grade: 'JET A', cap: 1930, z: 0 }, glex: { grade: 'JET A', cap: 6440, z: 0 }, b738: { grade: 'JET A', cap: 6875, z: 7.7 },
};
export const gradeFor = (type: string): Grade => TANKS[type].grade;
const upper = (u: number, t: number, c: number) => 5 * t * c * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) * 1.15;
export function fillersOf(s: AircraftSpec): Filler[] {
  const T = TANKS[s.id]; if (!T) return [];
  if (s.id === 'b738') { // Boeing's airport planning document, 5.4: one connector under the right wing, 63 ft behind the nose, 25 ft 3 in from the centreline and at most 9 ft 5 in up. The way it faces is an estimate.
    const w = panels(s).find(p => p.name === 'right wing')!, k = (T.z - w.root.le.z) / (w.tip.le.z - w.root.le.z), mix = (a: number, b: number) => a + (b - a) * k, c = mix(w.root.chord, w.tip.chord), t = mix(w.root.thick, w.tip.thick), x = noseX(s) - 19.2, le = mix(w.root.le.x, w.tip.le.x), y = mix(w.root.le.y, w.tip.le.y) - upper((le - x) / c, t, c) / 1.15;
    return [{ key: 'P', name: 'Fueling panel', at: v3(x, y - 0.02, T.z), yaw: 0, pitch: -1.35, roll: 0, stand: { x: x + 0.9, z: T.z }, cap: T.cap, high: true, reach: 1.9, pressure: true }];
  }
  if (!T.z && s.id !== 'p180') { // Low on the right side, just ahead of the wing root, turned a little forward and down.
    const x = s.wing.rootLeX + 0.45, r = fuselageRings(s, 22).reduce((a, q) => (Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a)), a = 0.62, y = r.y - Math.sin(a) * r.ry, z = Math.cos(a) * r.rz;
    return [{ key: 'P', name: 'Fueling panel', at: v3(x, y - 0.01, z + 0.03), yaw: -Math.PI / 2, pitch: -a * 0.8, roll: 0, stand: { x, z: z + 0.75 }, cap: T.cap, high: false, pressure: true }];
  }
  if (s.id === 'p180') { const x = 0.9, r = fuselageRings(s, 22).reduce((a, q) => (Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a)), a = 0.62, y = r.y + Math.cos(a) * r.ry, z = Math.sin(a) * r.rz; return [{ key: 'T', name: 'Fuselage top', at: v3(x, y + 0.004, z), yaw: -Math.PI / 2, pitch: -a, roll: 0, stand: { x, z: r.rz + 0.55 }, cap: T.cap, high: true }]; }
  return ([-1, 1] as const).map(side => {
    const w = panels(s).find(p => p.name === (side < 0 ? 'left wing' : 'right wing'))!, k = T.z / Math.abs(w.tip.le.z), mix = (a: number, b: number) => a + (b - a) * k, c = mix(w.root.chord, w.tip.chord), t = mix(w.root.thick, w.tip.thick), le = v3(mix(w.root.le.x, w.tip.le.x), mix(w.root.le.y, w.tip.le.y), side * T.z), u = Math.min(0.32, 0.55 / c), h = 0.12 / c;
    const y = le.y + upper(u, t, c), pitch = Math.atan2(upper(u - h, t, c) - upper(u + h, t, c), 2 * h * c), roll = Math.atan2(w.tip.le.y - w.root.le.y, Math.abs(w.tip.le.z)) * -side;
    return { key: side < 0 ? 'L' : 'R', name: side < 0 ? 'Left wing' : 'Right wing', at: v3(le.x - u * c, y + 0.006, le.z), yaw: 0, pitch, roll, stand: { x: le.x + 0.4, z: le.z }, cap: T.cap, high: y > 1.9 };
  });
}
