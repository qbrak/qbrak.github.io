import * as THREE from 'three';
/**
 * Finds surfaces that would flicker: two faces that look the same way, cover each other and lie closer together than the depth buffer can tell apart.
 * Which of the two is drawn is then settled anew for every frame, and on Apple's chips for every small tile of the picture.
 */
export interface Hit { a: string; b: string; /** Square centimetres that cover each other. */ cm2: number; /** Smallest distance in millimetres. */ mm: number; /** Middle of the largest piece, and the way it faces, in the root's frame. */ at: number[]; facing: number[]; /** Share of the places tried that can be seen from outside. */ seen: number }
/** Metres between two surfaces that are told apart at this distance: twice one step of a 24 bit depth buffer. The camera on foot begins at 4 cm, the others at 10 cm. */
export const gapAt = (metres: number, near = 0.1) => 2 * metres * metres / (near * 2 ** 24);
interface Part { name: string; material: THREE.Material; geometry: THREE.BufferGeometry; both: boolean; clear: boolean; /** Paint and snow are pulled towards the camera by this much, so they win from what lies under them. */ pull: string; tints: [string, THREE.BufferAttribute | THREE.InterleavedBufferAttribute][] }
const LEAF = 6;
class Tree {
  readonly order: Uint32Array; private box: number[] = []; private kids: number[] = [];
  constructor(readonly lo: Float64Array, readonly hi: Float64Array, n: number) { this.order = Uint32Array.from({ length: n }, (_, i) => i); if (n) this.build(0, n); }
  private build(from: number, to: number): number {
    const id = this.kids.length / 4, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], { lo, hi, order } = this; this.kids.push(0, 0, from, to); for (let i = from; i < to; i++) { const t = order[i] * 3; for (let k = 0; k < 3; k++) { if (lo[t + k] < b[k]) b[k] = lo[t + k]; if (hi[t + k] > b[k + 3]) b[k + 3] = hi[t + k]; } } this.box.push(...b); if (to - from <= LEAF) return id;
    const ax = [0, 1, 2].reduce((m, k) => (b[k + 3] - b[k] > b[m + 3] - b[m] ? k : m), 0); order.subarray(from, to).sort((p, q) => lo[p * 3 + ax] + hi[p * 3 + ax] - lo[q * 3 + ax] - hi[q * 3 + ax]); const mid = (from + to) >> 1, l = this.build(from, mid), r = this.build(mid, to); this.kids[id * 4] = l; this.kids[id * 4 + 1] = r; return id;
  }
  /** Calls back for every triangle whose box may meet what `test` accepts. Stops when `f` returns true. */
  find(test: (box: number[], at: number) => boolean, f: (t: number) => boolean | void): boolean {
    if (!this.kids.length) return false; const todo = [0]; while (todo.length) { const n = todo.pop()!; if (!test(this.box, n * 6)) continue; const l = this.kids[n * 4]; if (l) { todo.push(l, this.kids[n * 4 + 1]); continue; } for (let i = this.kids[n * 4 + 2]; i < this.kids[n * 4 + 3]; i++) if (f(this.order[i])) return true; } return false;
  }
}
/** What two convex outlines have in common, and its middle. */
function common(A: number[][], B: number[][]) {
  let poly = A; for (let i = 0; i < 3 && poly.length; i++) { const p = B[i], q = B[(i + 1) % 3], out: number[][] = [], side = (v: number[]) => (q[0] - p[0]) * (v[1] - p[1]) - (q[1] - p[1]) * (v[0] - p[0]); for (let j = 0; j < poly.length; j++) { const s = poly[j], e = poly[(j + 1) % poly.length], a = side(s), b = side(e); if (a >= 0) out.push(s); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); out.push([s[0] + (e[0] - s[0]) * t, s[1] + (e[1] - s[1]) * t]); } } poly = out; }
  let z = 0, u = 0, v = 0; poly.forEach((s, j) => { const e = poly[(j + 1) % poly.length]; z += s[0] * e[1] - s[1] * e[0]; u += s[0] / poly.length; v += s[1] / poly.length; }); return { area: Math.abs(z) / 2, u, v };
}
export interface Options { /** Metres that must lie between two surfaces. */ gap: number; /** Leave out hits smaller than this many square centimetres. */ least?: number; /** Leave a mesh out. */ skip?: (o: THREE.Mesh) => boolean; /** Can be seen from below as well. */ below?: boolean }
export function overlaps(root: THREE.Object3D, { gap, least = 3, skip, below = false }: Options): Hit[] {
  const parts: Part[] = [], pos: number[] = [], norm: number[] = [], part: number[] = [], vert: number[] = []; root.updateMatrixWorld(true); const back = root.matrixWorld.clone().invert(), M = new THREE.Matrix4(), one = new THREE.Matrix4(), p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], u = new THREE.Vector3(), w = new THREE.Vector3();
  const walk = (o: THREE.Object3D) => { if (!o.visible) return; const m = o as THREE.Mesh; if (m.isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh && !skip?.(m)) take(m); o.children.forEach(walk); };
  const take = (o: THREE.Mesh) => {
    const g = o.geometry, P = g.attributes.position, I = g.index, all = I ? I.count : P.count, list = Array.isArray(o.material) ? o.material : [o.material], groups = g.groups.length && list.length > 1 ? g.groups : [{ start: g.drawRange.start, count: Math.min(all - g.drawRange.start, g.drawRange.count), materialIndex: 0 }], inst = (o as THREE.InstancedMesh).isInstancedMesh ? o as THREE.InstancedMesh : null;
    for (const { start, count, materialIndex } of groups) { const m = list[materialIndex ?? 0]; if (!m || !m.visible || !m.depthTest || m.opacity === 0 || (m as THREE.ShaderMaterial).isShaderMaterial && !m.transparent && !m.depthWrite) continue; const id = parts.push({ name: `${o.name || o.parent?.name || '?'}/${m.name || (m as THREE.MeshStandardMaterial).color?.getHexString() || m.type}`, material: m, geometry: g, both: m.side === THREE.DoubleSide, clear: m.transparent, pull: m.polygonOffset ? `${m.polygonOffsetFactor} ${m.polygonOffsetUnits}` : '', tints: Object.entries(g.attributes).filter(([k]) => k !== 'position' && (k !== 'color' || m.vertexColors) && (k !== 'uv' || !!(m as THREE.MeshStandardMaterial).map)) as Part['tints'] }) - 1, flip = m.side === THREE.BackSide;
      for (let c = 0; c < (inst ? Math.min(inst.count, 300) : 1); c++) { M.copy(back).multiply(o.matrixWorld); if (inst) { inst.getMatrixAt(c, one); M.multiply(one); }
        for (let i = start; i + 2 < start + count; i += 3) { const v = [0, 1, 2].map(k => I ? I.getX(i + k) : i + k); v.forEach((j, k) => p[k].fromBufferAttribute(P, j).applyMatrix4(M)); u.subVectors(p[1], p[0]).cross(w.subVectors(p[2], p[0])); const l = u.length(); if (!(l > 2e-6)) continue; u.multiplyScalar((flip ? -1 : 1) / l); for (const q of p) pos.push(q.x, q.y, q.z); norm.push(u.x, u.y, u.z); part.push(id); vert.push(...v); } } }
  };
  walk(root); const n = part.length, lo = new Float64Array(n * 3), hi = new Float64Array(n * 3); for (let t = 0; t < n; t++) for (let k = 0; k < 3; k++) { const a = pos[t * 9 + k], b = pos[t * 9 + 3 + k], c = pos[t * 9 + 6 + k]; lo[t * 3 + k] = Math.min(a, b, c); hi[t * 3 + k] = Math.max(a, b, c); }
  const tree = new Tree(lo, hi, n), hits = new Map<string, Hit & { top: number; spots: { c: number[]; N: number[] }[] }>();
  /** Do both look alike at this point? Then it does not matter which is in front. */
  const alike = (s: number, t: number, c: number[]) => {
    const A = parts[part[s]], B = parts[part[t]]; if (A.material !== B.material) return false; if (A.tints.length !== B.tints.length) return false;
    const mix = (q: number) => { const P = (k: number) => [pos[q * 9 + k * 3], pos[q * 9 + k * 3 + 1], pos[q * 9 + k * 3 + 2]], a = P(0), e = P(1).map((v, i) => v - a[i]), f = P(2).map((v, i) => v - a[i]), d = c.map((v, i) => v - a[i]), dot = (x: number[], y: number[]) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], ee = dot(e, e), ff = dot(f, f), ef = dot(e, f), de = dot(d, e), df = dot(d, f), z = ee * ff - ef * ef, y = (ff * de - ef * df) / z, x = (ee * df - ef * de) / z; return [1 - y - x, y, x]; }, ka = mix(s), kb = mix(t);
    return A.tints.every(([name, q]) => { const r = B.tints.find(([k]) => k === name)?.[1]; if (!r || r.itemSize !== q.itemSize) return false; const by = name === 'normal' ? 0.06 : 0.015; for (let k = 0; k < q.itemSize; k++) { let x = 0; for (let i = 0; i < 3; i++) x += ka[i] * q.getComponent(vert[s * 3 + i], k) - kb[i] * r.getComponent(vert[t * 3 + i], k); if (Math.abs(x) > by) return false; } return true; });
  };
  /* The same places are tried on every run. */ let dice = 1; const roll = () => (dice = dice * 16807 % 2147483647) / 2147483647;
  for (let s = 0; s < n; s++) {
    const S = s * 3, N = [norm[S], norm[S + 1], norm[S + 2]], x0 = lo[S] - gap, y0 = lo[S + 1] - gap, z0 = lo[S + 2] - gap, x1 = hi[S] + gap, y1 = hi[S + 1] + gap, z1 = hi[S + 2] + gap, A = parts[part[s]], m = N.map(Math.abs), ax = m[0] > m[1] && m[0] > m[2] ? 0 : m[1] > m[2] ? 1 : 2, i = (ax + 1) % 3, j = (ax + 2) % 3, d = N[0] * pos[s * 9] + N[1] * pos[s * 9 + 1] + N[2] * pos[s * 9 + 2];
    const flat = (t: number) => { const q = [0, 3, 6].map(k => [pos[t * 9 + k + i], pos[t * 9 + k + j]]), z = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]); return z < 0 ? [q[0], q[2], q[1]] : q; }; let mine: number[][] | null = null;
    tree.find((b, k) => b[k] <= x1 && b[k + 1] <= y1 && b[k + 2] <= z1 && b[k + 3] >= x0 && b[k + 4] >= y0 && b[k + 5] >= z0, t => {
      if (t <= s) return; const T = t * 3; if (lo[T] > x1 || lo[T + 1] > y1 || lo[T + 2] > z1 || hi[T] < x0 || hi[T + 1] < y0 || hi[T + 2] < z0) return; const B = parts[part[t]], turn = N[0] * norm[T] + N[1] * norm[T + 1] + N[2] * norm[T + 2]; if (Math.abs(turn) < 0.99995 || (turn < 0 && !A.both && !B.both)) return; /* What never writes depth is settled by the order of drawing. */ if (A.pull !== B.pull || !A.material.depthWrite && !B.material.depthWrite) return;
      const { area, u: cu, v: cv } = common(mine ??= flat(s), flat(t)); if (area < 1e-6) return; const c = [0, 0, 0]; c[i] = cu; c[j] = cv; c[ax] = (d - N[i] * cu - N[j] * cv) / N[ax]; const off = Math.abs(norm[T] * (c[0] - pos[t * 9]) + norm[T + 1] * (c[1] - pos[t * 9 + 1]) + norm[T + 2] * (c[2] - pos[t * 9 + 2])); if (off >= gap || alike(s, t, c)) return;
      const F = A.both && !B.both ? [norm[T], norm[T + 1], norm[T + 2]] : N, key = [A.name, B.name].sort().join('|') + F.map(v => Math.round(v * 8)) + Math.round((F[0] * c[0] + F[1] * c[1] + F[2] * c[2]) * 50), h = hits.get(key) ?? { a: A.name, b: B.name, cm2: 0, mm: 1e9, at: c, facing: F, seen: 0, top: 0, spots: [] }; h.cm2 += area * 1e4; h.mm = Math.min(h.mm, off * 1e3); if (area > h.top) { h.top = area; h.at = c; } if (h.spots.length < 16) h.spots.push({ c, N: F }); else if (roll() < 0.1) h.spots[Math.floor(roll() * 16)] = { c, N: F }; hits.set(key, h);
    });
  }
  // Hidden inside something it does no harm.
  const free = (c: number[], N: number[]) => {
    const o = c.map((v, k) => v + N[k] * (gap + 0.002)), up = Math.abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], X = [N[1] * up[2] - N[2] * up[1], N[2] * up[0] - N[0] * up[2], N[0] * up[1] - N[1] * up[0]], l = Math.hypot(...X), U = X.map(v => v / l), V = [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]];
    return [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6], [1.5, 1.5], [-1.5, 1.5]].some(([a, b]) => { const d = N.map((v, k) => v + U[k] * a + V[k] * b), m = Math.hypot(...d), r = d.map(v => v / m); if (!below && r[1] < -0.2) return false; return !tree.find((q, k) => { let t0 = 0, t1 = 1.5; for (let e = 0; e < 3; e++) { const f = 1 / (r[e] || 1e-12), a0 = (q[k + e] - o[e]) * f, a1 = (q[k + e + 3] - o[e]) * f; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1)); } return t0 <= t1; }, t => {
      if (parts[part[t]].clear) return; const P = t * 9, e1 = [pos[P + 3] - pos[P], pos[P + 4] - pos[P + 1], pos[P + 5] - pos[P + 2]], e2 = [pos[P + 6] - pos[P], pos[P + 7] - pos[P + 1], pos[P + 8] - pos[P + 2]], h = [r[1] * e2[2] - r[2] * e2[1], r[2] * e2[0] - r[0] * e2[2], r[0] * e2[1] - r[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2]; if (Math.abs(det) < 1e-12) return; const s = [o[0] - pos[P], o[1] - pos[P + 1], o[2] - pos[P + 2]], x = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (x < 0 || x > 1) return; const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], y = (r[0] * q[0] + r[1] * q[1] + r[2] * q[2]) / det; if (y < 0 || x + y > 1) return; const f = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) / det; return f > 1e-4 && f < 1.5; }); });
  };
  return [...hits.values()].filter(h => h.cm2 >= least).map(({ spots, top: _top, ...h }) => ({ ...h, seen: spots.filter(s => free(s.c, s.N)).length / spots.length })).filter(h => h.seen > 0.1).sort((a, b) => b.cm2 - a.cm2);
}
export const say = (h: Hit) => `${h.cm2.toFixed(0)} cm² ${h.mm.toFixed(2)} mm apart, seen ${h.seen.toFixed(2)}: ${h.a} + ${h.b} at ${h.at.map(v => v.toFixed(3))} facing ${h.facing.map(v => v.toFixed(2))}`;
/** Stands in for everything a browser would give the models: canvases, contexts, a renderer. It takes any call and draws nothing. */
export function nothing(over: Record<string, unknown> = {}): never {
  const f = function () { /* */ }, p: unknown = new Proxy(f, { get: (_t, k) => k in over ? over[k as string] : k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? [][Symbol.iterator] : k === 'then' ? undefined : k === 'length' ? 0 : p, set: (_t, k, v) => { over[k as string] = v; return true; }, apply: () => p, construct: () => p as object }); return p as never;
}
