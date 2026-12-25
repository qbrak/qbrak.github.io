import * as THREE from 'three';
import type { Clip } from './shape.ts';

/** The bodies of the crowd, as packed by tools/crowd. The last two are children. Only the first of `CREW` have a vest, wands and ear defenders. */
export const BODIES = ['marlene', 'dot', 'walt', 'lou', 'cody', 'roz', 'vance', 'merle', 'neil', 'dartin', 'boy', 'girl'] as const;
export type BodyName = (typeof BODIES)[number]; export const CREW: BodyName[] = ['lou', 'walt', 'cody'];
export interface CrowdBody { /** Close, across the ramp, far off. */ levels: THREE.BufferGeometry[]; map: THREE.Texture; /** A row for every pose, three texels for every bone. */ bones: THREE.DataTexture; clips: Partial<Record<Clip, [first: number, count: number]>>; /** Metres walked in one round of `walk`. */ cycle: number; tall: number; skin: THREE.Color }
export type CrowdAsset = Record<BodyName, CrowdBody>;
type Run = [at: number, length: number];
interface Head { map: string; skin: number[]; n: number; tall: number; cycle: number; rig: [parent: number, x: number, y: number, z: number][]; clips: CrowdBody['clips']; frames: number; P: Run; N: Run; U: Run; J: Run; W: Run; Z: Run; L: Run[]; Q: Run; M: Run }

let got: Promise<CrowdAsset> | null = null;
/** Fetches everybody once. They are files beside the page, so nobody waits for them who does not open this job. */
export function loadCrowd() { if (!got) { got = unpack(); got.catch(() => { got = null; }); } return got; }
async function picture(url: string) { const im = new Image(); im.src = url; await im.decode(); const t = new THREE.Texture(im); t.flipY = false; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
async function unpack(): Promise<CrowdAsset> {
  const res = await fetch('crowd/crowd.json'); if (!res.ok) throw new Error(`crowd: ${res.status}`); const { bodies, data } = (await res.json()) as { bodies: Record<BodyName, Head>; data: string }, maps = new Map(await Promise.all([...new Set(Object.values(bodies).map(b => b.map))].map(async m => [m, await picture(`crowd/${m}.webp`)] as const))), s = atob(data), raw = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) raw[i] = s.charCodeAt(i);
  return Object.fromEntries(BODIES.map(n => [n, body(bodies[n], raw.buffer, maps.get(bodies[n].map)!)])) as CrowdAsset;
}
function body(h: Head, b: ArrayBuffer, map: THREE.Texture): CrowdBody {
  const n = h.n, pos = new Float32Array(n * 3), q = new Int16Array(b, h.P[0], n * 3), nor = new Float32Array(n * 3), qn = new Int8Array(b, h.N[0], n * 3); for (let i = 0; i < n * 3; i++) { pos[i] = q[i] * 2.2 / 32767; nor[i] = qn[i] / 127; }
  const all = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), uv: new THREE.BufferAttribute(new Uint16Array(b, h.U[0], n * 2), 2, true), boneAt: new THREE.BufferAttribute(new Uint8Array(b, h.J[0], n * 4), 4), boneBy: new THREE.BufferAttribute(new Uint8Array(b, h.W[0], n * 4), 4, true), zone: new THREE.BufferAttribute(new Uint8Array(b, h.Z[0], n * 2), 2) };
  const levels = h.L.map(l => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(all)) g.setAttribute(k, a); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, l[0], l[1]), 1)); return g; });
  return { levels, map, bones: poses(h, b), clips: h.clips, cycle: h.cycle, tall: h.tall, skin: new THREE.Color().setRGB(h.skin[0], h.skin[1], h.skin[2], THREE.SRGBColorSpace) };
}
/** The file holds how every bone is turned. Here that becomes where it takes the corners that hang on it. */
function poses(h: Head, b: ArrayBuffer) {
  const R = h.rig.length, wide = (R + 2) * 3, out = new Float32Array(wide * h.frames * 4), Q = new Int16Array(b, h.Q[0], h.Q[1]), M = new Float32Array(b, h.M[0], h.M[1]), p = h.rig.map(() => new THREE.Vector3()), q = h.rig.map(() => new THREE.Quaternion()), rest = h.rig.map(r => new THREE.Vector3(r[1], r[2], r[3])), m = new THREE.Matrix4(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), turn = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
  for (let f = 0; f < h.frames; f++) {
    const put = (bone: number) => { const e = m.elements, o = (f * wide + bone * 3) * 4; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[o + r * 4 + c] = e[c * 4 + r]; }, x = f * 8;
    for (let i = 0; i < R; i++) { const o = (f * R + i) * 4, up = h.rig[i][0]; q[i].set(Q[o], Q[o + 1], Q[o + 2], Q[o + 3]).normalize(); if (up < 0) p[i].set(M[x], M[x + 1], M[x + 2]); else p[i].copy(rest[i]).sub(rest[up]).applyQuaternion(q[up]).add(p[up]); v.copy(rest[i]).negate().applyQuaternion(q[i]).add(p[i]); m.compose(v, q[i], one); put(i); }
    // The case and its handle, which slides into it.
    turn.setFromAxisAngle(Z, M[x + 6]); v.set(M[x + 3], M[x + 4], M[x + 5]); m.compose(v, turn, one); put(R); m.setPosition(v.add(new THREE.Vector3(0, M[x + 7], 0).applyQuaternion(turn))); put(R + 1);
  }
  const t = new THREE.DataTexture(out, wide, h.frames, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}
