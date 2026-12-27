import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Pose } from '../engine/index.ts';

interface Box { x: number; z: number; w: number; d: number }
export interface Stake { x: number; z: number }
/** Metres between two stakes along an edge, at most. */ const APART = 6;
/** Heights, metres: the orange stakes stand round the ground to clear, the green ones with a flag round the ground for the piles. */ const TALL = 1.8, FLAG = 2.3;
/** This much always shows above the snow: where a pile gets higher, the crew pulls the stake up. */ const SHOWS = 1.1;
const inside = (p: Stake, b: Box, more = 0) => Math.abs(p.x - b.x) < b.w / 2 + more && Math.abs(p.z - b.z) < b.d / 2 + more;

/** Stakes at the corners of a piece of ground and evenly along its edges. */
export function along(b: Box): Stake[] {
  const out: Stake[] = [], x0 = b.x - b.w / 2, z0 = b.z - b.d / 2, nx = Math.ceil(b.w / APART), nz = Math.ceil(b.d / APART);
  for (let i = 0; i < nx; i++) out.push({ x: x0 + b.w * i / nx, z: z0 }, { x: x0 + b.w * (i + 1) / nx, z: z0 + b.d });
  for (let j = 0; j < nz; j++) out.push({ x: x0 + b.w, z: z0 + b.d * j / nz }, { x: x0, z: z0 + b.d * (j + 1) / nz });
  return out;
}
/** Where the stakes of a job go. No green one stands in the ground to clear or right at its edge, and none at all within 1.2 m of `keep`: wings, tails and whatever else is parked. */
export function layout(clear: Box[], pile: Box[], keep: Stake[] = []): { orange: Stake[]; green: Stake[] } {
  const free = (p: Stake) => !keep.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 1.2);
  return { orange: clear.flatMap(b => along(b).filter(p => !clear.some(q => q !== b && inside(p, q)))).filter(free), green: pile.flatMap(b => along(b).filter(p => !pile.some(q => q !== b && inside(p, q)))).filter(p => !clear.some(q => inside(p, q, 1.5)) && free(p)) };
}

const tinted = (g: THREE.BufferGeometry, colour: string) => { const c = new THREE.Color(colour).toArray(), n = g.attributes.position.count; g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => c[i % 3]), 3)); return g; };
/** A round pole from `a` to `b` metres above the ground. */ const piece = (a: number, b: number, colour: string, r = 0.05) => tinted(new THREE.CylinderGeometry(r, r, b - a, 7).translate(0, (a + b) / 2, 0), colour);
/** A thin flag, so that light falls on both of its sides as it should. */ const flag = (colour: string) => tinted(new THREE.BoxGeometry(0.72, 0.46, 0.02).translate(0.4, FLAG - 0.25, 0), colour);

/** The stakes that show where the plow clears and where the snow goes, like the ones that crews put out before winter. They bend when something drives over them, and come up again. */
export class Stakes {
  readonly root = new THREE.Group(); private sets: { mesh: THREE.InstancedMesh; at: Stake[]; h: number; bent: Float32Array; way: Float32Array; up: Float32Array }[] = []; private look = 0; private wide = 1; private stale = true;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private turn = new THREE.Quaternion(); private axis = new THREE.Vector3(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(where: { orange: Stake[]; green: Stake[] }, /** Which way the flags fly, radians. */ private wind = 0) {
    const O = '#ff5a08', G = '#0c8f3c', W = '#f4f6f2', set = (at: Stake[], h: number, parts: THREE.BufferGeometry[]) => {
      const g = mergeGeometries(parts), mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, /* Bright plastic, still seen at dusk and in driving snow. */ emissive: h === FLAG ? '#06421c' : '#5a1c00' }), at.length); for (const q of parts) q.dispose();
      /* No shadow: one this thin breaks up into dashes that flicker. */ mesh.frustumCulled = false; mesh.userData.moves = true; this.root.add(mesh); this.sets.push({ mesh, at, h, bent: new Float32Array(at.length), way: new Float32Array(at.length), up: new Float32Array(at.length) });
    };
    this.root.name = 'stakes'; this.root.userData.moves = true;
    set(where.orange, TALL, [piece(0, 1.35, O), piece(1.35, 1.55, W, 0.055), piece(1.55, TALL, O)]); set(where.green, FLAG, [piece(0, FLAG, G), flag(G)]); this.update(0, null, () => 0);
  }
  /** From straight above a pole is only a dot, so there it is drawn thicker. */ fromAbove(on: boolean) { const w = on ? 3.2 : 1; if (w !== this.wide) { this.wide = w; this.stale = true; } }
  /** `by` is the machine that drives here, `ahead` and `astern` how far it reaches from there, `half` half its width. */
  update(dt: number, by: { at: Pose; ahead: number; astern: number; half: number; speed: number } | null, depth: (x: number, z: number) => number) {
    let all = this.stale; this.stale = false; if ((this.look -= dt) <= 0) { this.look = 0.3; for (const S of this.sets) S.at.forEach((p, i) => { const up = Math.max(0, depth(p.x, p.z) + SHOWS - S.h); if (Math.abs(up - S.up[i]) > 0.01) { S.up[i] = up; all = true; } }); }
    const c = by ? Math.cos(by.at.yaw) : 1, n = by ? -Math.sin(by.at.yaw) : 0;
    for (const S of this.sets) { let moved = all; S.at.forEach((p, i) => {
      let to = 0; if (by) { const x = p.x - by.at.x, z = p.z - by.at.z, u = x * c + z * n, v = z * c - x * n; if (u < by.ahead && u > -by.astern && Math.abs(v) < by.half) { to = 1.5; if (S.bent[i] < 0.05) S.way[i] = by.at.yaw + (by.speed < 0 ? Math.PI : 0); } }
      const was = S.bent[i], now = to > was ? Math.min(to, was + dt * 9) : Math.max(to, was - dt * 2.2); if (now !== was) { S.bent[i] = now; moved = true; }
    }); if (moved) this.place(S); }
  }
  private place(S: Stakes['sets'][number]) {
    S.at.forEach((p, i) => { const w = S.way[i], f = this.wind + Math.sin(p.x * 3.1 + p.z * 1.7) * 0.25; this.turn.setFromAxisAngle(this.axis.set(0, 1, 0), f); this.q.setFromAxisAngle(this.axis.set(-Math.sin(w), 0, -Math.cos(w)), S.bent[i]).multiply(this.turn); S.mesh.setMatrixAt(i, this.m.compose(this.p.set(p.x, S.up[i], p.z), this.q, this.s.set(this.wide, 1, this.wide))); }); S.mesh.instanceMatrix.needsUpdate = true;
  }
}
