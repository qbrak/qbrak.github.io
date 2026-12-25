import * as THREE from 'three';
import type { Prop, PoseName } from './poses.ts';
import { Soup } from '../soup.ts';

/** Things in hands: a coffee mug, a clipboard, a handheld radio and a phone. Shared shapes, drawn only while held. */
interface Fist { at: THREE.Vector3; palm: THREE.Vector3; along: THREE.Vector3 }
export interface Props { root: THREE.Group; update(held: [Prop | null, Prop | null] | null, k: number, fist: (s: 'L' | 'R') => Fist, yaw: number, pose: PoseName, since: number): void; dispose(): void }
let shapes: Record<Prop, THREE.BufferGeometry> | null = null, mat: THREE.MeshStandardMaterial | null = null; const M = (x = 0, y = 0, z = 0) => new THREE.Matrix4().makeTranslation(x, y, z);
function make(): Record<Prop, THREE.BufferGeometry> {
  const mug = new Soup(); mug.add(new THREE.CylinderGeometry(0.041, 0.038, 0.098, 20, 1, true), M(), '#1f4a3c'); mug.add(new THREE.CylinderGeometry(0.036, 0.036, 0.002, 20), M(0, 0.034), '#2b1a10'); mug.add(new THREE.CylinderGeometry(0.038, 0.038, 0.004, 20), M(0, -0.047), '#1f4a3c'); mug.add(new THREE.CylinderGeometry(0.0365, 0.034, 0.09, 20, 1, true).scale(-1, 1, 1), M(0, 0.003), '#e9e4d6'); mug.add(new THREE.TorusGeometry(0.041, 0.0022, 6, 20).rotateX(Math.PI / 2), M(0, 0.049), '#e9e4d6'); mug.add(new THREE.TorusGeometry(0.026, 0.0055, 6, 14), M(-0.055, 0, 0), '#1f4a3c');
  const board = new Soup(); board.box(-0.115, -0.003, -0.16, 0.115, 0.003, 0.16, '#6b4a2c'); board.box(-0.103, 0.0035, -0.15, 0.103, 0.006, 0.128, '#f4f3ec'); board.box(-0.045, 0.004, 0.132, 0.045, 0.016, 0.158, '#b9bec2'); for (let i = 0; i < 9; i++) board.box(-0.085, 0.0064, 0.095 - i * 0.026, 0.02 + 0.06 * Math.abs(Math.sin(i * 2.1)), 0.0068, 0.098 - i * 0.026, '#7c8794');
  const radio = new Soup(); radio.box(-0.016, -0.065, -0.028, 0.016, 0.055, 0.028, '#1b1d20'); radio.box(0.0155, -0.045, -0.021, 0.018, 0.0, 0.021, '#33373b'); radio.box(0.0155, 0.012, -0.018, 0.018, 0.034, 0.018, '#7fa08a'); radio.add(new THREE.CylinderGeometry(0.0045, 0.006, 0.11, 8), M(0, 0.108, 0.017), '#141517'); radio.add(new THREE.CylinderGeometry(0.007, 0.007, 0.014, 8), M(0, 0.06, -0.012), '#d9551f');
  const phone = new Soup(); phone.box(-0.005, -0.074, -0.036, 0.005, 0.074, 0.036, '#17181b'); phone.box(0.0048, -0.069, -0.033, 0.0056, 0.069, 0.033, '#9db9d6');
  /* Something dark in butcher's paper. */ const meat = new Soup(); meat.add(new THREE.SphereGeometry(0.05, 12, 8).scale(1.05, 0.34, 0.8), M(0, 0.004, 0), '#d9cfb4'); meat.add(new THREE.TorusGeometry(0.046, 0.007, 5, 11).rotateX(Math.PI / 2).scale(1.1, 1, 0.85), M(0, 0.012, 0), '#e6ddc6'); for (const [x, z, r, a] of [[-0.016, -0.008, 0.024, 0.4], [0.015, 0.006, 0.026, 1.9], [0, 0.012, 0.02, 0.9]]) meat.add(new THREE.SphereGeometry(r, 9, 6).scale(1.25, 0.5, 0.8).rotateY(a), M(x, 0.02, z), '#4a1f17');
  // Two rubber wedges on a rope, held by the middle of the rope.
  const chocks = new Soup(); for (const [z, a, y] of [[-0.05, 0.5, -0.33], [0.055, -0.4, -0.37]]) { chocks.add(new THREE.CylinderGeometry(0.085, 0.085, 0.24, 3), M().makeRotationY(a).multiply(M().makeRotationX(0.25)).setPosition(0, y, z), '#e3ac1c'); const c = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.1, z * 0.6), new THREE.Vector3(0, y + 0.1, z)]); chocks.add(new THREE.TubeGeometry(c, 8, 0.006, 5), M(), '#d8d2bc'); }
  // An overwing nozzle: hand grip under its guard, a red cover, the spout bent down ahead, the hose behind.
  const nozzle = new Soup(), pipe = (p: number[][], r: number, c: string) => nozzle.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map(q => new THREE.Vector3(...q))), 10, r, 8), M(), c); pipe([[-0.13, -0.05, 0], [-0.07, 0, 0], [0.06, 0.012, 0]], 0.022, '#b9bec2'); pipe([[0.05, 0.012, 0], [0.12, 0.01, 0]], 0.031, '#b5231d'); pipe([[0.11, 0.01, 0], [0.18, -0.005, 0], [0.235, -0.07, 0], [0.25, -0.14, 0]], 0.0145, '#c9ced1'); pipe([[-0.09, -0.045, 0], [-0.02, -0.055, 0], [0.05, -0.035, 0], [0.07, 0, 0]], 0.006, '#2a2d30'); pipe([[-0.12, -0.045, 0], [-0.17, -0.10, 0], [-0.19, -0.19, 0]], 0.0175, '#191a1c');
  // Fuel for piston airplanes is blue.
  const jar = new Soup(); jar.add(new THREE.CylinderGeometry(0.033, 0.033, 0.075, 16), M(0, -0.012), '#3f9be0'); for (const y of [-0.051, 0.028, 0.07]) jar.add(new THREE.TorusGeometry(0.035, 0.0025, 5, 18).rotateX(Math.PI / 2), M(0, y), '#e4eef2'); for (let i = 0; i < 3; i++) jar.add(new THREE.CylinderGeometry(0.0015, 0.0015, 0.12, 4), M(0.035 * Math.cos(i * 2.1), 0.01, 0.035 * Math.sin(i * 2.1)), '#e4eef2'); jar.add(new THREE.CylinderGeometry(0.036, 0.036, 0.006, 16), M(0, -0.052), '#e4eef2');
  return Object.fromEntries(Object.entries({ mug, board, radio, phone, meat, chocks, nozzle, jar }).map(([k, s]) => [k, s.geometry()])) as Record<Prop, THREE.BufferGeometry>;
}
export function props(): Props {
  shapes ??= make(); mat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }); const root = new THREE.Group(), held = [0, 1].map(() => { const m = new THREE.Mesh(shapes!.mug, mat!); m.visible = false; m.castShadow = true; root.add(m); return m; }), b = new THREE.Matrix4(), up = new THREE.Vector3();
  return { root, dispose() { root.clear(); }, update(want, k, fist, _yaw, pose, since) {
    held.forEach((m, i) => {
      const p = want?.[i] ?? null; m.visible = !!p && k > 0.35; if (!p) return; m.geometry = shapes![p]; const f = fist(i ? 'L' : 'R'), out = f.palm.clone().negate(); m.position.copy(f.at);
      if (p === 'mug') { const tip = /sip/.test(pose) ? 0.75 * Math.min(1, Math.max(0, Math.min((since - 0.55) / 0.5, (2.3 - since) / 0.4))) : 0; up.set(-Math.sin(tip), Math.cos(tip), 0); const x = out.clone().addScaledVector(up, -out.dot(up)).normalize().negate(); b.makeBasis(x, up, x.clone().cross(up)); m.position.addScaledVector(x, 0.02); }
      else if (p === 'jar') { up.set(0, 1, 0); const x = out.clone().addScaledVector(up, -out.dot(up)).normalize().negate(); b.makeBasis(x, up, x.clone().cross(up)); m.position.addScaledVector(x, 0.012); }
      else if (p === 'chocks' || p === 'nozzle') { up.set(0, 1, 0); const x = p === 'nozzle' && f.along.y > -0.6 ? f.along.clone().setY(0) : new THREE.Vector3(1, 0, 0); if (x.lengthSq() < 0.01) x.set(1, 0, 0); x.normalize(); b.makeBasis(x, up, x.clone().cross(up)); m.position.addScaledVector(out, -0.012); }
      else if (p === 'meat') { up.copy(f.palm).lerp(new THREE.Vector3(0, 1, 0), 0.7).normalize(); const x = f.along.clone().addScaledVector(up, -f.along.dot(up)).normalize(); b.makeBasis(x, up, x.clone().cross(up)); m.position.addScaledVector(up, 0.012); m.visible = m.visible && f.palm.y > 0.3; }
      else if (p === 'board') { up.set(-0.55, 0.83, 0).normalize(); const z = new THREE.Vector3(0.83, 0.55, 0); b.makeBasis(up.clone().cross(z), up, z); m.position.add(new THREE.Vector3(0.05, 0.045, 0.06)); }
      else { up.copy(f.along).cross(f.palm).normalize(); if (up.y < 0) up.negate(); up.addScaledVector(f.along, p === 'phone' ? 0.6 : 0.25).normalize(); const x = f.palm.clone().addScaledVector(up, -f.palm.dot(up)).normalize(); b.makeBasis(x, up, x.clone().cross(up)); m.position.addScaledVector(up, 0.02); }
      m.quaternion.setFromRotationMatrix(b);
    });
  } };
}
