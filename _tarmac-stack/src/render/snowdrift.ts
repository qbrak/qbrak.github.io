import * as THREE from 'three';

/**
 * Snow with thickness on and around the buildings: drifts against the foot of the walls, and pads that round over the edges of roofs.
 * Everything is one or two small meshes that are only drawn while snow lies on the land. The rest of a roof is whitened by `settle`.
 * Depths are estimates for a foot of snow and wind.
 */
type P2 = { x: number; z: number };
const noise = (v: number) => { const i = Math.floor(v), f = v - i, h = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }, u = f * f * (3 - 2 * f); return h(i) + (h(i + 1) - h(i)) * u; };
const wave = (v: number) => noise(v * 0.23) * 0.6 + noise(v * 0.81 + 9) * 0.3 + noise(v * 2.7 + 31) * 0.1;
const ease = (v: number) => { const u = Math.min(1, Math.max(0, v)); return u * u * (3 - 2 * u); };
/** 0 without snow, 1 with a deep cover, and more once it has gone on snowing: up to `MOST`. */ export const DEEP = { value: 0 };
const MOST = 1.8;
/** Call when the weather has moved. `land` is how much of the land is white, `top` the metres that fell on that. */ export const pile = (land: number, top: number) => { DEEP.value = Math.min(1, Math.max(0, (land - 0.4) / 0.5)) * Math.min(MOST, 1 + top / 0.11); };

export class Drifts {
  private pos: number[] = []; private rise: number[] = []; private idx: number[] = [];
  /** A band between two ends: `at(u, k)` is point k of the profile at u from 0 to 1, with how much of its height is snow. Counts anticlockwise from outside. */
  band(n: number, m: number, at: (u: number, k: number) => [number, number, number, number]) {
    const b = this.pos.length / 3; for (let i = 0; i <= n; i++) for (let k = 0; k < m; k++) { const [x, y, z, r] = at(i / n, k); this.pos.push(x, y, z); this.rise.push(r); }
    for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) { const a = b + i * m + k, c = a + m; this.idx.push(a, a + 1, c, c, a + 1, c + 1); }
  }
  /** Along the foot of a wall from a to b, with the open side on its right hand. `free` are stretches kept clear for doors, metres from a. */
  wall(a: P2, b: P2, ground: (x: number, z: number) => number, high = 0.5, free: [number, number][] = [], seed = 0) {
    const l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 1.5) return; const dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, nx = -dz, nz = dx, S = [[-0.02, 1], [0.22, 0.97], [0.55, 0.78], [1, 0.46], [1.6, 0.17], [2.3, 0]];
    this.band(Math.max(3, Math.ceil(l / 0.8)), S.length, (u, k) => {
      const s = u * l; let h = high * (0.35 + 0.9 * wave(s + seed)); /* The wind sweeps the corners clean. */ h *= ease(Math.min(s, l - s) / 2.2); for (const [p, q] of free) h *= 1 - ease(1 - Math.max(p - s, s - q) / 0.7);
      const [d, f] = S[k], o = d * (0.55 + h * 1.3), x = a.x + dx * s + nx * o, z = a.z + dz * s + nz * o, y = ground(x, z); return [x, y - (k === S.length - 1 ? 0.05 : 0.02) + h * f, z, h * f];
    });
  }
  /** A pad over the edge of a roof. `edge(u)` runs along the edge with the outside on its right hand, `o` points outwards, `l` is its length, `slope` what the roof gains for each metre inwards. */
  lip(edge: (u: number) => [number, number, number], o: P2, l: number, slope = 0, thick = 0.16, seed = 0, /** Metres between two points along it. */ step = 0.7) {
    const S = [[0.015, -0.03], [0.075, 0.18], [0.07, 0.6], [-0.02, 0.92], [-0.22, 1.02], [-0.7, 0.8], [-1.5, 0]];
    this.band(Math.max(2, Math.ceil(l / step)), S.length, (u, k) => { const [x, y, z] = edge(u), t = thick * (0.65 + 0.7 * wave(u * l + seed)), [d, f] = S[k], e = d > 0 ? d * (0.7 + 0.6 * noise(u * l * 1.7 + seed)) : d; return [x + o.x * e, y + Math.max(0, -d) * slope + f * t + (k === S.length - 1 ? 0.004 : 0), z + o.z * e, Math.max(0, f * t)]; });
  }
  /** A blanket on a sloping awning: from its low edge to its high edge, `p` low left, `q` low right as seen from outside, `back` how far in and `up` how far up the high edge is. */
  blanket(p: [number, number, number], q: [number, number, number], back: P2, up: number, thick = 0.12, seed = 0) {
    const l = Math.hypot(q[0] - p[0], q[2] - p[2]), S = [[-0.03, -0.02], [-0.045, 0.45], [0.02, 0.95], [0.15, 1.1], [0.5, 1], [0.85, 0.9], [1, 0.3]];
    this.band(Math.max(2, Math.ceil(l / 0.4)), S.length, (u, k) => { const [d, f] = S[k], s = u * l, t = thick * (0.7 + 0.6 * wave(s * 1.7 + seed)) * ease(0.25 + Math.min(s, l - s) / 0.3), e = Math.max(0, d); return [p[0] + (q[0] - p[0]) * u + back.x * d, p[1] + (q[1] - p[1]) * u + up * e + f * t, p[2] + (q[2] - p[2]) * u + back.z * d, f * t]; });
  }
  get triangles() { return this.idx.length / 3; }
  /** `mat`: the material of another one, to share. */ mesh(mat?: THREE.Material) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('rise', new THREE.Float32BufferAttribute(this.rise, 1)); g.setIndex(this.idx); g.computeVertexNormals();
    if (mat) { const o = new THREE.Mesh(g, mat); o.receiveShadow = true; return o; } const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.78, 0.82, 0.88), roughness: 0.95, side: THREE.DoubleSide }); m.onBeforeCompile = p => { p.uniforms.deep = DEEP; p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nattribute float rise; uniform float deep;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y -= rise * (1. - deep);'); }; m.customProgramCacheKey = () => 'drift';
    const o = new THREE.Mesh(g, m); o.name = 'drifts'; o.receiveShadow = true; return o;
  }
}
