import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * The fuel truck parking strip. Origin on the ground at the middle of the fence line, ramp to +X, fence along Z, metres.
 * Solid parts are one mesh with a colour per vertex; the wire, the lettering and the paint on the ground are the others.
 */
type P3 = [number, number, number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1);
const ORANGE = '#f0500f', BAND = '#f3f3ee', STEEL = '#a9afb3', BLACK = '#17191b', YELLOW = '#e9b80f', RED = '#c4161c', WOOD = '#54453a';
/** Fence fabric and post height; how far the arms lean, and what they carry. */
const FABRIC = 2, ARM = 0.36, TILE = 0.48, MESHES = 8;

class Parts {
  private list: THREE.BufferGeometry[] = [];
  /** `shade` scales the colour at a point, for dirt and weathering. */
  put(g: THREE.BufferGeometry, color: string, at: P3 | THREE.Matrix4 = [0, 0, 0], shade?: (p: THREE.Vector3) => number) {
    if (Array.isArray(at)) g.translate(...at); else g.applyMatrix4(at); g.deleteAttribute('uv'); g.clearGroups(); g.morphAttributes = {};
    const p = g.attributes.position, c = new THREE.Color(color), a = new Float32Array(p.count * 3), v = V(); for (let i = 0; i < p.count; i++) { const k = shade ? shade(v.fromBufferAttribute(p, i)) : 1; a[i * 3] = c.r * k; a[i * 3 + 1] = c.g * k; a[i * 3 + 2] = c.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); if (!g.index) g.setIndex([...Array(p.count).keys()]); this.list.push(g); return this;
  }
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string) { return this.put(new THREE.BoxGeometry(w, h, d), color, [x, y, z]); }
  rod(a: P3, b: P3, r: number, color: string, seg = 8, r2 = r) { const A = V(...a), d = V(...b).sub(A), l = d.length(); return this.put(new THREE.CylinderGeometry(r2, r, l, seg), color, new THREE.Matrix4().compose(A.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()), V(1, 1, 1))); }
  lathe(pts: [number, number][], color: string, at: P3, seg = 16) { return this.put(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(...q)), seg), color, at); }
  merge() { const g = mergeGeometries(this.list)!; for (const q of this.list) q.dispose(); this.list = []; return g; }
}

/** Coverage only. The colour is constant, so smaller mips fade to an even grey haze with no dark fringe. */
function wire(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineCap = 'round'; draw(g); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; }
function chainLink() { return wire(512, 512, g => { const n = MESHES, s = 512 / n; g.lineWidth = 4.6; for (let i = -n; i <= n * 2; i++) { g.beginPath(); g.moveTo(i * s, -8); g.lineTo(i * s + 528, 520); g.moveTo(i * s, -8); g.lineTo(i * s - 528, 520); g.stroke(); } }); }
function barbed() { return wire(512, 128, g => { for (const y of [14, 64, 114]) { g.lineWidth = 3.2; g.beginPath(); g.moveTo(-8, y); g.lineTo(520, y); g.stroke(); g.lineWidth = 2.6; for (const x of [64, 192, 320, 448]) { g.beginPath(); g.moveTo(x - 7, y - 10); g.lineTo(x + 5, y + 10); g.moveTo(x + 8, y - 9); g.lineTo(x - 5, y + 9); g.stroke(); } } }); }
/** The warning sign, and labels for the spill kit and the extinguisher cart, on one sheet. */
function lettering() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d')!, text = (s: string, x: number, y: number, size: number, max: number, fill: string) => { g.font = `800 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`; g.textAlign = 'center'; g.fillStyle = fill; g.fillText(s, x, y, max); };
  g.fillStyle = '#eeeeea'; g.fillRect(0, 0, 1024, 736); g.strokeStyle = '#b3161c'; g.lineWidth = 8; g.strokeRect(22, 22, 980, 692); ['NO', 'SMOKING', 'WITHIN', '50 FEET OF', 'FUEL TRUCKS'].forEach((s, i) => text(s, 512, 150 + i * 132, 134, 900, '#b3161c'));
  g.fillStyle = '#6c7075'; for (const x of [52, 972]) for (const y of [52, 684]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  g.fillStyle = '#f7f6f0'; g.fillRect(0, 752, 500, 272); text('SPILL KIT', 250, 878, 104, 450, '#17191b'); text('FUEL AND OIL ONLY', 250, 962, 50, 440, '#17191b'); g.fillStyle = '#c4161c'; g.fillRect(516, 752, 508, 272); text('FIRE', 770, 878, 116, 440, '#fff'); text('EXTINGUISHER', 770, 974, 70, 450, '#fff');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
type Cell = [u0: number, v0: number, u1: number, v1: number];
const WARN: Cell = [0, 1 - 736 / 1024, 1, 1], SPILL: Cell = [0, 0, 500 / 1024, 272 / 1024], FIRE: Cell = [516 / 1024, 0, 1, 272 / 1024];
/** A label facing +X or -X. */
function label(c: Cell, w: number, h: number, x: number, y: number, z: number, face: 1 | -1) { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, c[0] + (c[2] - c[0]) * u.getX(i), c[1] + (c[3] - c[1]) * u.getY(i)); return g.rotateY((face * Math.PI) / 2).translate(x, y, z); }

/** Jersey barrier, `l` metres along Z. Dirt gathers towards the foot and the ends. */
function barrier(k: Parts, x: number, z: number, l: number, color: string, seed: number) {
  const s = new THREE.Shape(([[-0.3, 0], [0.3, 0], [0.3, 0.075], [0.13, 0.33], [0.075, 0.79], [0.055, 0.81], [-0.055, 0.81], [-0.075, 0.79], [-0.13, 0.33], [-0.3, 0.075]] as [number, number][]).map(q => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(s, { depth: l, bevelEnabled: false, steps: 9 });
  k.put(g, color, [x, 0, z - l / 2], p => { const e = Math.min(1, (l / 2 - Math.abs(p.z - z)) / 0.3); return (0.72 + 0.28 * Math.min(1, p.y / 0.45)) * (0.84 + 0.16 * e) * (0.94 + 0.06 * Math.sin(p.z * 4.1 + seed * 2.3 + p.y * 3)); }); for (const e of [-1, 1]) k.box(0.04, 0.3, 0.05, x, 0.42, z + e * (l / 2 + 0.012), '#2d2d2c');
}
/** Flexible marker: rubber foot, orange tube, two white bands. */
function marker(k: Parts, x: number, z: number, h: number, r: number) {
  k.lathe([[0.001, 0.05], [0.09, 0.05], [0.16, 0.03], [0.17, 0]].reverse() as [number, number][], BLACK, [x, 0, z], 16); k.lathe([[r * 1.15, 0.04], [r, 0.12], [r, h - 0.05], [r * 0.7, h - 0.01], [0.001, h]], ORANGE, [x, 0, z], 12); for (const t of [h - 0.22, h - 0.4]) k.lathe([[r + 0.003, t], [r + 0.003, t + 0.09]], BAND, [x, 0, z], 12);
}

export class YardMesh {
  readonly root = new THREE.Group(); private mats: THREE.Material[] = []; private maps: THREE.Texture[] = [];
  constructor(width: number) {
    const k = new Parts(), h = width / 2, signs: THREE.BufferGeometry[] = [], paint = new Parts();
    // Posts, rails and arms. The arms lean out, away from the ramp.
    const n = Math.max(1, Math.round(width / 3)), step = width / n; for (let i = 0; i <= n; i++) { const z = -h + i * step, end = i === 0 || i === n; k.rod([0, 0, z], [0, FABRIC + 0.06, z], end ? 0.042 : 0.03, STEEL, 10); k.lathe([[0.001, 0.05], [0.05, 0.04], [0.05, 0]].reverse() as [number, number][], STEEL, [0, FABRIC + 0.03, z], 10); k.rod([0, FABRIC + 0.05, z], [-ARM * 0.72, FABRIC + 0.05 + ARM * 0.72, z], 0.016, STEEL, 6); k.lathe([[0.13, 0], [0.12, 0.02], [0.001, 0.03]], '#a7a297', [0, 0, z], 12); }
    k.rod([0, FABRIC, -h], [0, FABRIC, h], 0.021, STEEL, 8); k.rod([0, 0.06, -h], [0, 0.06, h], 0.005, STEEL, 4);
    // Barriers end to end along the outside foot, some still in faded teal.
    const m = Math.max(1, Math.round(width / 3.1)), bl = width / m, tint = ['#b5ada0', '#7b9896', '#aaa398', '#b9b2a6', '#83a09c', '#ada598', '#b3aa9b']; for (let i = 0; i < m; i++) barrier(k, -0.62, -h + (i + 0.5) * bl, bl - 0.05, tint[i % 7], i);
    // Warning signs, lettered both sides, wired to the fence; timber posts outside between them.
    const c = Math.max(2, Math.round(width / 6)); for (let i = 0; i < c; i++) { const z = -h + (width * (i + 0.5)) / c, y = 1.42; k.box(0.012, 0.66, 0.92, 0.045, y, z, '#d9dad6'); k.box(0.012, 0.66, 0.92, -0.045, y, z, '#d9dad6'); signs.push(label(WARN, 0.9, 0.646, 0.0525, y, z, 1), label(WARN, 0.9, 0.646, -0.0525, y, z, -1)); k.box(0.12, 1.05, 0.12, -1.06, 0.525, z + width / c / 2 - 0.3, WOOD); }

    // Two bays, open towards the ramp, with a parking block at the back of each.
    const line = (x0: number, x1: number, z0: number, z1: number, color = '#d9ab16') => paint.put(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), color, [(x0 + x1) / 2, 0.006, (z0 + z1) / 2]);
    for (const z of [-3, 3]) { for (const e of [-1, 1]) line(1.5, 11, z + e * 2 - 0.06, z + e * 2 + 0.06); line(1.5, 1.62, z - 1.94, z + 1.94); k.box(0.15, 0.1, 1.7, 1.86, 0.05, z, YELLOW); }
    // Between the bays: hatching and flexible markers. Tall slim poles stand at the back corners of the bays.
    for (let i = 0; i < 6; i++) { const x = 1.9 + i * 1.6, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x, 0.006, 0.94, x + 0.12, 0.006, 0.94, x + 1.2, 0.006, -0.94, x + 1.08, 0.006, -0.94], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); paint.put(g, '#d9ab16'); }
    for (const x of [2.6, 5.4, 8.2, 11]) marker(k, x, 0, 1.12, 0.042); for (const z of [-5.35, 5.35]) for (const x of [3.6, 7.6]) marker(k, x, z, 1.12, 0.042); for (const z of [-5, -1, 1, 5]) marker(k, 1.35, z, 2.3, 0.03);
    // Spill kit drum.
    const dx = 0.75, dz = 0.48; k.lathe([[0.001, 0], [0.285, 0], [0.292, 0.02], [0.285, 0.05], [0.285, 0.28], [0.295, 0.295], [0.285, 0.31], [0.285, 0.55], [0.295, 0.565], [0.285, 0.58], [0.285, 0.8]], YELLOW, [dx, 0, dz], 24); k.lathe([[0.305, 0.79], [0.305, 0.86], [0.285, 0.885], [0.001, 0.9]], BLACK, [dx, 0, dz], 24);
    const lab = new THREE.CylinderGeometry(0.2905, 0.2905, 0.2, 10, 1, true, Math.PI / 2 - 0.62, 1.24), u = lab.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, SPILL[0] + (SPILL[2] - SPILL[0]) * u.getX(i), SPILL[1] + (SPILL[3] - SPILL[1]) * u.getY(i)); signs.push(lab.translate(dx, 0.43, dz));
    // Wheeled extinguisher: bottle on an axle, handle, coiled hose and horn.
    const ex = 0.85, ez = -0.5; k.lathe([[0.001, 0.14], [0.1, 0.15], [0.155, 0.2], [0.16, 0.25], [0.16, 0.92], [0.135, 1.02], [0.06, 1.08], [0.045, 1.13], [0.001, 1.13]], RED, [ex, 0, ez], 20); k.rod([ex, 1.12, ez], [ex, 1.19, ez], 0.03, STEEL, 10); k.box(0.05, 0.025, 0.16, ex, 1.2, ez, BLACK);
    for (const e of [-1, 1]) { k.put(new THREE.TorusGeometry(0.17, 0.032, 8, 20), BLACK, [ex - 0.1, 0.2, ez + e * 0.24]); k.rod([ex - 0.1, 0.2, ez + e * 0.215], [ex - 0.1, 0.2, ez + e * 0.265], 0.14, '#d7d9d6', 16); k.rod([ex - 0.1, 0.2, ez + e * 0.18], [ex - 0.2, 1.1, ez + e * 0.18], 0.013, STEEL, 6); k.rod([ex + 0.13, 0.14, ez + e * 0.1], [ex + 0.13, 0, ez + e * 0.1], 0.013, STEEL, 6); } k.rod([ex - 0.1, 0.2, ez - 0.24], [ex - 0.1, 0.2, ez + 0.24], 0.014, STEEL, 6); k.rod([ex - 0.2, 1.1, ez - 0.18], [ex - 0.2, 1.1, ez + 0.18], 0.015, BLACK, 6); k.box(0.3, 0.03, 0.3, ex, 0.14, ez, STEEL);
    for (const i of [0, 1, 2]) k.put(new THREE.TorusGeometry(0.13 - i * 0.004, 0.013, 6, 20).rotateY(Math.PI / 2), BLACK, [ex + 0.18 + i * 0.012, 0.86 - i * 0.02, ez]); k.rod([ex + 0.21, 0.72, ez + 0.11], [ex + 0.2, 0.5, ez + 0.13], 0.014, BLACK, 8, 0.034); signs.push(label(FIRE, 0.2, 0.107, ex + 0.1605, 0.52, ez - 0.02, 1));

    const add = (g: THREE.BufferGeometry, mat: THREE.Material, name: string, cast = false) => { const q = new THREE.Mesh(g, mat); q.name = 'yard-' + name; q.castShadow = cast; q.receiveShadow = true; this.mats.push(mat); this.root.add(q); return q; };
    const quad = (p: P3[], uv: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; };
    // Wire is tested against a low cut-off and blended above it: a hard cut-off would crawl and drop out with distance.
    const link = chainLink(), barb = barbed(), art = lettering(), net = (map: THREE.Texture) => new THREE.MeshStandardMaterial({ color: '#b4babd', alphaMap: map, alphaTest: 0.03, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.6, metalness: 0.25 }); this.maps.push(link, barb, art);
    add(k.merge(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }), 'solid', true);
    add(paint.merge(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 'lines');
    add(mergeGeometries(signs)!, new THREE.MeshStandardMaterial({ map: art, roughness: 0.5 }), 'signs'); for (const g of signs) g.dispose();
    const U = width / TILE; add(quad([[0, 0.05, -h], [0, FABRIC, -h], [0, FABRIC, h], [0, 0.05, h]], [0, 0.05 / TILE, 0, FABRIC / TILE, U, FABRIC / TILE, U, 0.05 / TILE]), net(link), 'fence'); const y = FABRIC + 0.05, a = ARM * 0.72; add(quad([[-a * 0.3, y + a * 0.3, -h], [-a, y + a, -h], [-a, y + a, h], [-a * 0.3, y + a * 0.3, h]], [0, 0, 0, 1, width / 1.6, 1, width / 1.6, 0]), net(barb), 'barbed');
  }
  dispose() { for (const o of this.root.children) (o as THREE.Mesh).geometry.dispose(); for (const m of this.mats) m.dispose(); for (const t of this.maps) t.dispose(); this.root.removeFromParent(); }
}

let cone: { g: THREE.BufferGeometry; m: THREE.Material } | undefined;
/** Traffic cone, 0.7 m, with two reflective bands. All cones share one geometry and material. */
export function coneMesh(): THREE.Object3D {
  if (!cone) {
    const k = new Parts(), r = (y: number) => 0.135 - (y - 0.04) * 0.162; k.box(0.38, 0.035, 0.38, 0, 0.0175, 0, BLACK); k.lathe([[0.16, 0.035], [r(0.06), 0.06], [r(0.3), 0.3], [r(0.5), 0.5], [r(0.69), 0.69], [r(0.69) - 0.008, 0.7], [0.016, 0.7], [0.014, 0.6]], ORANGE, [0, 0, 0], 24); for (const [a, b] of [[0.3, 0.4], [0.48, 0.63]]) k.lathe([[r(a) + 0.002, a], [r(b) + 0.002, b]], BAND, [0, 0, 0], 24);
    cone = { g: k.merge(), m: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }) };
  }
  const o = new THREE.Mesh(cone.g, cone.m); o.name = 'cone'; o.castShadow = o.receiveShadow = true; return o;
}
