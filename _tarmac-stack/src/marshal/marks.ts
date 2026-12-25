import * as THREE from 'three';
import type { Sky } from './levels.ts';

/** Paint for one stand: the taxilane, the lead-in line with its curves, the T where the nose wheel stops. */
type P2 = [number, number];
const YELLOW = '#d8a013', LAYER = { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.75 } as const;
export class Marks {
  readonly root = new THREE.Group(); private lines = new THREE.MeshStandardMaterial({ vertexColors: true, ...LAYER });
  constructor() { this.root.position.y = 0.022; }
  paint(o: { lane?: number; /** Where the lead-in line begins without a lane, metres before the T as a negative number. */ from?: number }, sky: Sky) {
    for (const m of [...this.root.children] as THREE.Mesh[]) m.geometry.dispose(); this.root.clear(); this.lines.opacity = sky === 'snow' ? 0.4 : 0.93;
    const pos: number[] = [], col: number[] = [], idx: number[] = [], long = (n: number, f: (t: number) => P2) => Array.from({ length: n + 1 }, (_, i) => f(i / n)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
    const ribbon = (p: P2[], w: number, c: string) => { const q = new THREE.Color(c), at = pos.length / 3; p.forEach((a, i) => { const b = p[Math.min(i + 1, p.length - 1)], d = p[Math.max(i - 1, 0)], l = Math.hypot(b[0] - d[0], b[1] - d[1]), nx = -(b[1] - d[1]) / l * w / 2, nz = (b[0] - d[0]) / l * w / 2; pos.push(a[0] + nx, 0, a[1] + nz, a[0] - nx, 0, a[1] - nz); col.push(q.r, q.g, q.b, q.r, q.g, q.b); if (i) { const k = at + i * 2; idx.push(k - 2, k, k - 1, k, k + 1, k - 1); } }); };
    // Drawn in this order, black edges first. Yellow on concrete is edged in black so it can be found in low sun.
    const runs: P2[][] = [], start = o.lane ?? o.from ?? -70; if (o.lane !== undefined) { const r = Math.min(14, -start * 0.42); runs.push(long(30, t => [start, mix(-70, 60, t)])); for (const s of [-1, 1]) runs.push(long(18, t => { const a = t * Math.PI / 2; return [start + r * (1 - Math.cos(a)), s * r * (1 - Math.sin(a))]; })); runs.push(long(12, t => [mix(start + r, -0.1, t), 0])); } else runs.push(long(12, t => [mix(start, -0.1, t), 0]));
    for (const p of runs) ribbon(p, 0.42, '#17181a'); ribbon([[0, -1.32], [0, 1.32]], 0.5, '#17181a'); for (const p of runs) ribbon(p, 0.2, YELLOW); ribbon([[0, -1.2], [0, 1.2]], 0.3, '#f4f2ea'); for (const s of [-1, 1]) ribbon([[-0.75, s * 1.2], [0.15, s * 1.2]], 0.12, '#f4f2ea');
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); const m = new THREE.Mesh(g, this.lines); m.receiveShadow = true; m.renderOrder = 1.5; this.root.add(m);
  }
}
