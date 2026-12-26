import * as THREE from 'three';
import { propX, type AircraftSpec } from '../../engine/index.ts';
import { openings } from '../exhausts.ts';
import { V, mesh, paint } from './parts.ts';

/** Where the red strap goes that keeps a turbine's propeller from turning: a sleeve on the low blade nearest the exhaust pipe, and a rope from there to the pipe. One for each engine. */
export function straps(s: AircraftSpec, park = 17) { park = s.engines.held ?? park;
  const e = s.engines, out: { sleeve: [THREE.Vector3, THREE.Vector3]; r: number; rope: [THREE.Vector3, THREE.Vector3] }[] = []; if (!e.prop || s.group === 'Pistons') return out;
  const n = e.blades ?? 3, R = e.prop / 2, a0 = park * Math.PI / 180, holes = openings(s);
  for (const side of e.z ? [-1, 1] : [1]) {
    const hub = V(propX(s), e.y, side * e.z), pipe = holes.filter(o => o.pipe && o.side === side).sort((a, b) => b.at.z * side - a.at.z * side)[0]; if (!pipe) continue;
    const tip = (i: number, t: number) => { const a = a0 + i / n * Math.PI * 2; return hub.clone().add(V(0, Math.cos(a) * R * t, Math.sin(a) * R * t)); }, cost = (i: number) => tip(i, 1).distanceTo(pipe.at) + tip(i, 1).y, low = Array.from({ length: n }, (_, i) => i).sort((a, b) => cost(a) - cost(b))[0];
    out.push({ sleeve: [tip(low, 0.5), tip(low, 0.66)], r: Math.max(0.09, R * 0.075), rope: [tip(low, 0.6), pipe.at] });
  }
  return out;
}
/** For a plane that is towed with the strap on (`held`). A turbine's propeller turns freely when the engine is off. */
export function strapMeshes(s: AircraftSpec) {
  const g = new THREE.Group(), red = paint('#c22f2a', 0.8, 0), rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, seg: number) => { const d = b.clone().sub(a), m = mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), red); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.add(m); };
  for (const q of straps(s)) { rod(...q.sleeve, q.r, 14); rod(...q.rope, 0.018, 6); } return g;
}
