import * as THREE from 'three';
import { Soup, type P3 } from './soup.ts';

/** Something the grass keeps off: a line of points with a width, or a filled outline. */
export interface Hard { points: [number, number][]; half: number; filled: boolean }
/** Beyond this many metres from pavement the ground no longer cares how far it is. */ const REACH = 110, CELL = 64;

/** Metres from a point to the nearest pavement or building, 0 on it and never more than `REACH`. The shapes are sorted into squares, so a question only looks at what is near. */
export function clearing(hard: Hard[]) {
  type Side = { h: Hard; i: number; ax: number; az: number; ex: number; ez: number }; const squares = new Map<string, Side[]>(), key = (i: number, j: number) => `${i},${j}`;
  for (const h of hard) for (let n = h.points.length, i = h.filled ? 0 : 1; i < n; i++) {
    const [ax, az] = h.points[(i + n - 1) % n], [bx, bz] = h.points[i], s = { h, i, ax, az, ex: bx - ax, ez: bz - az }, far = REACH + h.half, l = Math.hypot(s.ex, s.ez);
    for (let u = Math.floor((Math.min(ax, bx) - far) / CELL); u * CELL <= Math.max(ax, bx) + far; u++) for (let v = Math.floor((Math.min(az, bz) - far) / CELL); v * CELL <= Math.max(az, bz) + far; v++) {
      // A long slanting side has a wide box round it, but passes only a few of the squares in it.
      if (l && Math.abs((u * CELL + CELL / 2 - ax) * s.ez - (v * CELL + CELL / 2 - az) * s.ex) / l > far + CELL) continue; const k = key(u, v), q = squares.get(k); if (q) q.push(s); else squares.set(k, [s]);
    }
  }
  const filled = hard.filter(h => h.filled).map(h => ({ p: h.points, x0: Math.min(...h.points.map(q => q[0])), x1: Math.max(...h.points.map(q => q[0])), z0: Math.min(...h.points.map(q => q[1])), z1: Math.max(...h.points.map(q => q[1])) }));
  return (x: number, z: number) => {
    for (const { p, x0, x1, z0, z1 } of filled) { if (x < x0 || x > x1 || z < z0 || z > z1) continue; let odd = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[j][1] > z !== p[i][1] > z && x < p[j][0] + (p[i][0] - p[j][0]) * (z - p[j][1]) / (p[i][1] - p[j][1])) odd = !odd; if (odd) return 0; }
    let d = REACH; for (const { h, ax, az, ex, ez } of squares.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []) { const t = Math.min(1, Math.max(0, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t) - h.half); }
    return Math.max(0, d);
  };
}

const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Deepest part of a ditch, metres under the edge of the pavement. */ export const DITCH = 2.8;
/**
 * How deep the ground lies in a ditch, 0 to 1, `clear` metres from the pavement. A level verge, then down over some 20 m, then slowly up again where there is room:
 * between a runway and its taxiway the two sides meet in one long ditch. `edge` is the width of the verge.
 */
export const dip = (clear: number, edge: number) => step(edge, edge + 21, clear) * (1 - 0.72 * step(edge + 25, edge + 62, clear));

/** Bunchgrass: five clumps side by side, each a fan of fine dry stems, tallest in the middle. */
function stems() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d')!; let s = 41; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.lineCap = 'round';
  for (const [x, tall, wide] of [[48, 0.8, 40], [140, 1, 54], [236, 0.62, 46], [330, 0.9, 58], [440, 0.72, 62]]) for (let i = 0; i < 120; i++) {
    const a = (r() + r() - 1) * wide, h = (1 - (a / wide) ** 2 * 0.75) * tall * (22 + r() * 38), foot = x + a * 0.45, lean = a * 0.55 + (r() - 0.4) * 8, v = Math.round(140 + r() * 115);
    g.strokeStyle = `rgb(${v},${v},${Math.round(v * 0.92)})`; g.lineWidth = 1 + r() * 0.9; g.beginPath(); g.moveTo(foot, 65); g.quadraticCurveTo(foot + lean * 0.3, 64 - h * 0.65, foot + lean, 64 - h); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
/** Colours of the standing grass: cured prairie grass, and the few green weeks of early summer. */ const STRAW = new THREE.Color('#bda677'), GREEN = new THREE.Color('#838f55'), DUN = new THREE.Color('#a3947a'), RIME = new THREE.Color('#f4f1ea');

/** Clumps of prairie grass on the airfield within sight of the ramp, as standing cards in one mesh. `clear` and `height` are of the drawn ground. */
export class Prairie {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  constructor(clear: (x: number, z: number) => number, height: (x: number, z: number) => number, wet: (x: number, z: number) => number) {
    const s = new Soup(), c = new THREE.Color(); let k = 2027; const r = () => (k = (k * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26000; i++) {
      const x = -520 + r() * 1100, z = -90 + r() * 640, far = Math.hypot(x, z - 60); if (far > 560 || r() > 1.15 - far / 700) continue; const d = clear(x, z); if (d < 2.2 || d >= REACH) continue;
      // Mown short beside the pavement, left to stand in the ditches, and in uneven stands everywhere.
      const low = wet(x, z), stand = 0.5 + 0.5 * Math.sin(x * 0.071 + 2 * Math.sin(z * 0.043)) * Math.sin(z * 0.093 + 1.7 * Math.sin(x * 0.037)), h = (0.22 + 0.2 * step(4, 14, d) + 0.42 * low * stand) * (0.75 + r() * 0.5), w = 2.4 + r() * 2.4, a = r() * Math.PI, dx = Math.cos(a) * w / 2, dz = Math.sin(a) * w / 2, u = r();
      const p = (e: number, up: number): P3 => [x + dx * e, height(x + dx * e, z + dz * e) + up, z + dz * e]; c.setScalar(0.78 + r() * 0.3); c.g *= 1 + low * 0.10; c.b *= 1 - low * 0.12; s.quad(p(-1, -0.05), p(1, -0.05), p(1, h), p(-1, h), c, [u, 0.02, u + w / 6, 0.98], [0.72, 0.72, 1, 1], [0, 1, 0]);
    }
    const m = new THREE.MeshStandardMaterial({ map: stems(), alphaTest: 0.34, vertexColors: true, roughness: 1, envMapIntensity: 0.6, side: THREE.DoubleSide }); m.name = 'grass'; /* Snow buries the foot of the stems, and the dry tops stand out of it. */ m.userData.bare = true;
    // Both sides of a card are lit like the ground it stands on, or half of them would be black.
    m.onBeforeCompile = p => { p.fragmentShader = p.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);'); };
    this.mesh = new THREE.Mesh(s.geometry(), m); this.mesh.name = 'grass'; this.mesh.receiveShadow = true;
  }
  /** `green` 1 is early summer, `leaf` 0 is winter, `snow` 1 lies deep: the stems then carry some of it. */
  season(green: number, leaf: number, snow: number) { this.mesh.material.color.copy(DUN).lerp(STRAW, leaf).lerp(GREEN, green * 0.8).lerp(RIME, snow * 0.6); }
}
