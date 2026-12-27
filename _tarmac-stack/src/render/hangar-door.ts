import * as THREE from 'three';
import { PANEL, RAIL, RAILS, bayOf, trackOf, type Door } from '../engine/index.ts';
import { wall } from './gfx/close.ts';
import { FRAME, MIRROR } from './gfx/frame.ts';
import { DUSK } from './billings.ts';
import { Soup, type Cell } from './soup.ts';

export interface DoorPaint { map: THREE.Texture; plain: Cell; leaf: Cell; rib: Cell; wall: string; trim: string; steel: string; beam: string }
const YELLOW = '#e2b52a', DARK = '#26292a';

/** Draws a hangar's door where the physics has it: ribbed panels on a rail each that stack to the right. */
export class DoorLook {
  readonly root = new THREE.Group(); private parts: THREE.Mesh[] = []; private skin: THREE.MeshStandardMaterial; private lamp: THREE.MeshBasicMaterial; private head: THREE.Mesh;
  constructor(private door: Door, private p: DoorPaint) {
    const { x, z, w, h } = door.spec, soup = () => new Soup(p.plain), still = soup(), head = soup(); this.skin = this.paint(); const mesh = (s: Soup, m: THREE.Material = this.skin) => { const q = new THREE.Mesh(s.geometry(), m); q.castShadow = q.receiveShadow = true; q.layers.enable(MIRROR); this.root.add(q); return q; };
    const all = door.pieces(0), pw = all[0].w, ph = all[0].h, x0 = x - w / 2 - 0.4, x1 = x + w / 2 + 0.6 + bayOf(w), out = trackOf(w) - 0.14;
    // Every panel hangs from a hollow girder over the opening that runs on over the bay beside the doorway, with a post at each end, with a strip of steel in the ground below each rail.
    head.box(x0, h - 0.03, z + 0.04, x1, h + 0.3, z + out + 0.14, p.trim); /* The side walls reach out as far as the rails, so the panels run and stack inside the building. */ for (const q of [x0 - 0.11, x1 - 0.06]) still.box(q - 0.06, 0, z + 0.05, q + 0.06, h - 0.03, z + out + 0.08, p.wall, 'yYz'); for (const q of [x0 + 0.13, x1 - 0.13]) { still.box(q - 0.11, 0, z + out - 0.1, q + 0.11, h - 0.03, z + out + 0.12, p.beam, 'yY'); still.box(q - 0.12, 0, z + out - 0.11, q + 0.12, 1, z + out + 0.13, YELLOW, 'y'); }
    for (const [i] of all.entries()) { const r = z + RAIL + RAILS * i; still.box(x0 + 0.3, -0.02, r - 0.03, x1 - 0.3, 0.012, r + 0.03, '#5c6262', 'y'); }
    for (const i of all.keys()) { const lead = !i; const s = soup(), a = pw / 2, b = ph / 2, t = PANEL / 2, n = 2, f = 0.17; for (let k = 0; k < n; k++) { const u = -a + pw * k / n, v = -a + pw * (k + 1) / n; s.quad([u, -b, t], [v, -b, t], [v, b, t], [u, b, t], p.wall, p.leaf); s.quad([v, -b, -t], [u, -b, -t], [u, b, -t], [v, b, -t], '#e4e7e5', p.leaf); }
      // Frame, a rail across the middle, a kick plate, and hazard paint on the edge that leads.
      for (const e of [-1, 1]) { const q = e * (t + 0.012); s.box(-a, b - f, Math.min(q, 0), a, b, Math.max(q, 0), p.trim); s.box(-a, -b, Math.min(q, 0), a, -b + 0.34, Math.max(q, 0), p.trim); for (const g of [-1, 1]) s.box(Math.min(g * a, g * (a - f)), -b, Math.min(q, 0), Math.max(g * a, g * (a - f)), b, Math.max(q, 0), p.trim); s.box(-a, -0.4, Math.min(q, 0), a, -0.28, Math.max(q, 0), p.trim); }
      if (lead) s.box(-a - 0.006, -b, -t - 0.022, -a + 0.07, b, t + 0.022, DARK), s.box(a - 0.07, -b, -t - 0.022, a + 0.006, b, t + 0.022, DARK); for (const e of [-0.32, 0.32]) { s.box(e * pw - 0.2, b, -0.05, e * pw + 0.2, b + 0.1, 0.05, p.steel);
        /* Trolley plates bolted to the head of the panel, and rollers at its foot that run along the strip in the ground. */ for (const g of [-1, 1]) { const f = g * (t + 0.014), o = g * (t + 0.022), m = (u: number, y: number, R: number, l: number, c: string) => s.add(new THREE.CylinderGeometry(R, R, l, 10).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(u, y, g * (t + 0.012)), c); s.box(e * pw - 0.16, b - 0.4, Math.min(f, o), e * pw + 0.16, b - 0.04, Math.max(f, o), p.steel, 'y'); for (const u of [-0.1, 0.1]) for (const y of [-0.31, -0.13]) m(e * pw + u, b + y, 0.022, 0.034, '#b9bfbd'); s.box(e * pw - 0.155, -b + 0.08, Math.min(f, o), e * pw + 0.155, -b + 0.24, Math.max(f, o), YELLOW); for (const u of [-0.09, 0.09]) m(e * pw + u, -b + 0.065, 0.06, 0.034, DARK); } } s.box(-a + 0.008, b - 0.01, -t - 0.017, a - 0.008, b + 0.012, t + 0.017, YELLOW, 'y'); this.parts.push(mesh(s)); }
    { /* Stripes only on the edge that meets the jamb. */ const m = this.parts[0], s = soup(), e = -1, q = e * (pw / 2 + 0.011), y0 = -ph / 2; for (let k = 0; k < 8; k++) s.box(Math.min(q, q - e * 0.09), y0 + 0.25 * k, -PANEL / 2 - 0.028, Math.max(q, q - e * 0.09), y0 + 0.25 * k + 0.125, PANEL / 2 + 0.028, YELLOW); const g = mesh(s); m.add(g); }
    // The controls at every place where the door can be worked on foot: a light grey steel box with a green and a black button, and a red mushroom on yellow that stops everything.
    for (const b of door.buttons) { const e = Math.sign(b.x - x), wall = b.inside ? x + e * w / 2 : b.z - 0.355;
      // `u` runs along the wall, `v` out from it.
      const box = (u0: number, y0: number, v0: number, u1: number, y1: number, v1: number, c: string) => { if (b.inside) still.box(Math.min(wall - e * v0, wall - e * v1), y0, b.z + u0, Math.max(wall - e * v0, wall - e * v1), y1, b.z + u1, c); else still.box(b.x + u0, y0, wall + v0, b.x + u1, y1, wall + v1, c); };
      box(-0.15, 1.05, 0, 0.15, 1.62, 0.13, '#c9cdca'); box(-0.025, 0.1, 0, 0.025, 1.05, 0.05, '#8d9593'); box(-0.1, 1.5, 0.13, 0.1, 1.57, 0.137, '#1d2a30'); box(-0.085, 1.37, 0.13, -0.015, 1.44, 0.155, '#2f8f4a'); box(0.015, 1.37, 0.13, 0.085, 1.44, 0.155, '#22282a'); box(-0.09, 1.11, 0.13, 0.09, 1.29, 0.138, YELLOW); box(-0.02, 1.18, 0.138, 0.02, 1.22, 0.165, '#8f1f18'); box(-0.045, 1.155, 0.165, 0.045, 1.245, 0.19, '#cf2b20'); }
    mesh(still, this.paint()); this.head = mesh(head, this.paint()); this.lamp = new THREE.MeshBasicMaterial({ color: '#ffab2e' }); for (const e of [-1, 1]) { const g = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this.lamp); g.position.set(x + e * (w / 2 + 0.3), h + 0.42, z + 0.3); this.root.add(g); } this.update();
  }
  /** Lit from inside by the hall's lamps on the face that looks into it, and like any wall on the other. */
  private paint() {
    const { x, z, w, h } = this.door.spec, n = (v: number) => v.toFixed(3), m = new THREE.MeshStandardMaterial({ map: this.p.map, vertexColors: true, roughness: 0.75, envMapIntensity: 0.35 });
    m.onBeforeCompile = p => { Object.assign(p.uniforms, FRAME, { dusk: DUSK }); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 doorP, doorN;').replace('#include <begin_vertex>', '#include <begin_vertex>\ndoorP = (modelMatrix * vec4(position, 1.)).xyz; doorN = mat3(modelMatrix) * normal;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 doorP, doorN; uniform float dusk;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec3 q = normalize(doorN); float out_ = max(doorP.z - ${n(z)}, 0.), in_ = max(-q.z, 0.) * exp(-out_ * .5) + max(-q.y, 0.) * exp(-out_ * .16) * .8; in_ *= step(abs(doorP.x - ${n(x)}), ${n(w / 2 + 0.1)}) * smoothstep(-.2, 1.4, doorP.y) * (.72 + .28 * smoothstep(0., ${n(h)}, doorP.y)); reflectedLight.indirectDiffuse += material.diffuseColor * vec3(1., .93, .80) * in_ * mix(.72, .66, dusk); }`); };
    m.customProgramCacheKey = () => `door${x}${z}${w}${h}`; return wall(m, true);
  }
  /** The girder over the opening goes when the camera looks through it at the work: close by it would lie right across the picture. */
  clear(cam: THREE.Vector3, target: THREE.Vector3) { const { z, h, w, x } = this.door.spec, d = cam.z - target.z, u = d > 0.1 ? (cam.z - z) / d : -1, y = cam.y + (target.y - cam.y) * u; this.head.visible = !(cam.z > z - 0.5 && cam.z < z + 16 && Math.abs(cam.x - x) < w && (u < 0 || u > 1 ? Math.abs(cam.y - h) < 2.5 : Math.abs(y - h) < 0.6 + 0.35 * (cam.z - z))); }
  /** Puts the panels where they are now. */
  update() {
    const d = this.door; d.pieces(d.open).forEach((p, i) => this.parts[i].position.set(p.x, p.y, p.z));
    /* The lamps by the door turn while it moves. */ const on = d.run ? 0.35 + 0.65 * Math.max(0, Math.sin(performance.now() / 110)) ** 3 : 0.12; this.lamp.color.set('#ffa21c').multiplyScalar(on * 3);
  }
}
