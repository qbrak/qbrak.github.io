import * as THREE from 'three';
import { LEAF, PANEL, RAILS, type Door } from '../engine/index.ts';
import { FRAME, MIRROR } from './gfx/frame.ts';
import { DUSK } from './billings.ts';
import { Soup, type Cell } from './soup.ts';

export interface DoorPaint { map: THREE.Texture; plain: Cell; leaf: Cell; rib: Cell; wall: string; trim: string; steel: string; beam: string }
const YELLOW = '#e2b52a', DARK = '#26292a';

/** Draws a hangar's door where the physics has it: ribbed panels on two rails, or one leaf on arms that push it up and out. */
export class DoorLook {
  readonly root = new THREE.Group(); private parts: THREE.Mesh[] = []; private arms: { rod: THREE.Mesh; sleeve: THREE.Mesh; x: number }[] = []; private skin: THREE.MeshStandardMaterial; /** Share of the leaf that is drawn: it thins out where it would hide an aircraft from above. */ private solid = 1; private lamp: THREE.MeshBasicMaterial; private room: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  constructor(private door: Door, private p: DoorPaint) {
    const { kind, x, z, w, h } = door.spec, soup = () => new Soup(p.plain), still = soup(); this.skin = this.paint(); this.skin.userData.fades = kind === 'lift'; const mesh = (s: Soup, m: THREE.Material = this.skin) => { const q = new THREE.Mesh(s.geometry(), m); q.castShadow = q.receiveShadow = true; q.layers.enable(MIRROR); this.root.add(q); return q; };
    if (kind === 'slide') {
      const one = door.pieces(0)[0], pw = one.w, ph = one.h, end = w * 0.75 + 0.4;
      // Every panel hangs from a hollow girder over the opening that runs on past the jambs to a post, with a strip of steel in the ground below each rail.
      still.box(x - end, h - 0.03, z + 0.04, x + end, h + 0.3, z + 0.5, p.trim); for (const e of [-1, 1]) { const q = x + e * end; still.box(q - 0.11, 0, z + 0.16, q + 0.11, h - 0.03, z + 0.38, p.beam, 'yY'); still.box(q - 0.12, 0, z + 0.15, q + 0.12, 1, z + 0.39, YELLOW, 'y'); }
      for (const r of RAILS) still.box(x - end, -0.02, z + r - 0.03, x + end, 0.012, z + r + 0.03, '#5c6262', 'y');
      for (const lead of [true, false, true, false]) { const s = soup(), a = pw / 2, b = ph / 2, t = PANEL / 2, n = 2, f = 0.17; for (let i = 0; i < n; i++) { const u = -a + pw * i / n, v = -a + pw * (i + 1) / n; s.quad([u, -b, t], [v, -b, t], [v, b, t], [u, b, t], p.wall, p.leaf); s.quad([v, -b, -t], [u, -b, -t], [u, b, -t], [v, b, -t], '#e4e7e5', p.leaf); }
        // Frame, a rail across the middle, a kick plate, and hazard paint on the edge that leads.
        for (const e of [-1, 1]) { const q = e * (t + 0.012); s.box(-a, b - f, Math.min(q, 0), a, b, Math.max(q, 0), p.trim); s.box(-a, -b, Math.min(q, 0), a, -b + 0.34, Math.max(q, 0), p.trim); for (const g of [-1, 1]) s.box(Math.min(g * a, g * (a - f)), -b, Math.min(q, 0), Math.max(g * a, g * (a - f)), b, Math.max(q, 0), p.trim); s.box(-a, -0.4, Math.min(q, 0), a, -0.28, Math.max(q, 0), p.trim); }
        if (lead) s.box(-a - 0.006, -b, -t - 0.022, -a + 0.07, b, t + 0.022, DARK), s.box(a - 0.07, -b, -t - 0.022, a + 0.006, b, t + 0.022, DARK); for (const e of [-0.32, 0.32]) { s.box(e * pw - 0.2, b, -0.05, e * pw + 0.2, b + 0.1, 0.05, p.steel);
          /* Trolley plates bolted to the head of the panel, and rollers at its foot that run along the strip in the ground. */ for (const g of [-1, 1]) { const f = g * (t + 0.014), o = g * (t + 0.05), m = (u: number, y: number, R: number, l: number, c: string) => s.add(new THREE.CylinderGeometry(R, R, l, 10).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(u, y, g * (t + 0.03)), c); s.box(e * pw - 0.16, b - 0.4, Math.min(f, o), e * pw + 0.16, b - 0.04, Math.max(f, o), p.steel, 'y'); for (const u of [-0.1, 0.1]) for (const y of [-0.31, -0.13]) m(e * pw + u, b + y, 0.022, 0.07, '#b9bfbd'); s.box(e * pw - 0.15, -b + 0.08, Math.min(f, o), e * pw + 0.15, -b + 0.24, Math.max(f, o), YELLOW); for (const u of [-0.09, 0.09]) m(e * pw + u, -b + 0.065, 0.06, 0.05, DARK); } } s.box(-a + 0.008, b - 0.01, -t - 0.017, a - 0.008, b + 0.012, t + 0.017, YELLOW, 'y'); this.parts.push(mesh(s)); }
      for (const [i, m] of this.parts.entries()) if (i % 2 === 0) { /* Stripes only on the edge that meets the other side. */ const s = soup(), e = i ? -1 : 1, q = e * (pw / 2 + 0.011), y0 = -ph / 2; for (let k = 0; k < 8; k++) s.box(Math.min(q, q - e * 0.09), y0 + 0.25 * k, -PANEL / 2 - 0.028, Math.max(q, q - e * 0.09), y0 + 0.25 * k + 0.125, PANEL / 2 + 0.028, YELLOW); const g = mesh(s); m.add(g); }
    } else {
      // The room it needs to swing, as a glow over the ramp that is there only while the leaf moves. The real ramp has no paint for it.
      this.room = new THREE.Mesh(new THREE.PlaneGeometry(w, h + 0.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.room.position.set(x, 0.02, z + (h + 0.25) / 2); this.root.add(this.room);
      const l = h - 0.06, n = Math.max(3, Math.round(w / 6)), s = soup(), t = LEAF; for (let i = 0; i < n; i++) { const u = x - w / 2 + w * i / n, v = x - w / 2 + w * (i + 1) / n; s.quad([u, -l, t], [v, -l, t], [v, 0, t], [u, 0, t], p.wall, p.leaf); s.quad([v, -l, 0.05], [u, -l, 0.05], [u, 0, 0.05], [v, 0, 0.05], '#e4e7e5', p.leaf); if (i) s.box(u - 0.07, -l + 0.2, -0.02, u + 0.07, -0.01, 0.05, p.beam, 'Z'); }
      for (const y of [-l * 0.36, -l * 0.7]) s.box(x - w / 2 + 0.01, y - 0.08, -0.03, x + w / 2 - 0.01, y + 0.08, 0.05, p.beam, 'Z'); for (const e of [-1, 1]) { const q = x + e * w / 2; s.box(Math.min(q, q - e * 0.16), -l + 0.204, 0, Math.max(q, q - e * 0.16), -0.16, t + 0.01, p.trim); } s.box(x - w / 2, -0.16, 0, x + w / 2, 0, t + 0.012, p.trim); s.box(x - w / 2 + 0.004, -l, -0.01, x + w / 2 - 0.004, -l + 0.2, t + 0.012, DARK);
      for (let k = 0, m = Math.floor(w / 0.5); k < m; k++) { const a = x - w / 2 + w * k / m; for (const [f, d] of [[t + 0.02, 1], [-0.018, -1]]) { const q: [number, number, number][] = [[a, -l + 0.005, f], [a + 0.25, -l + 0.005, f], [a + 0.42, -l + 0.195, f], [a + 0.17, -l + 0.195, f]]; if (d > 0) s.quad(q[0], q[1], q[2], q[3], YELLOW); else s.quad(q[1], q[0], q[3], q[2], YELLOW); } }
      const m = mesh(s); m.position.set(0, h, z + 0.1); this.parts.push(m);
      for (const e of [-1, 1]) { const ax = x + e * (w / 2 - 0.2), tube = (r: number, c: string) => mesh(soup().add(new THREE.CylinderGeometry(r, r, 1, 8).rotateX(Math.PI / 2), new THREE.Matrix4(), c)); this.arms.push({ x: ax, rod: tube(0.045, '#cfd6d8'), sleeve: tube(0.085, p.beam) }); }
    }
    // A box with two push buttons and a lamp at every place where the door can be worked on foot.
    for (const b of door.buttons) { const f = b.inside ? 1 : 0, bx = b.x, bz = b.inside ? z - 0.35 : kind === 'slide' ? z + 0.4 : z + 0.03; if (f) { const e = Math.sign(b.x - x), q = x + e * w / 2; still.box(Math.min(q, q - e * 0.12), 1.15, b.z - 0.13, Math.max(q, q - e * 0.12), 1.6, b.z + 0.13, '#d9a514'); still.box(Math.min(q - e * 0.12, q - e * 0.15), 1.42, b.z - 0.05, Math.max(q - e * 0.12, q - e * 0.15), 1.52, b.z + 0.05, '#2f8f4a'); still.box(Math.min(q - e * 0.12, q - e * 0.15), 1.23, b.z - 0.05, Math.max(q - e * 0.12, q - e * 0.15), 1.33, b.z + 0.05, '#c4362a'); } else { still.box(bx - 0.13, 1.15, bz, bx + 0.13, 1.6, bz + 0.12, '#d9a514'); still.box(bx - 0.05, 1.42, bz + 0.12, bx + 0.05, 1.52, bz + 0.15, '#2f8f4a'); still.box(bx - 0.05, 1.23, bz + 0.12, bx + 0.05, 1.33, bz + 0.15, '#c4362a'); } }
    mesh(still, this.paint()); this.lamp = new THREE.MeshBasicMaterial({ color: '#ffab2e' }); for (const e of [-1, 1]) { const g = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), this.lamp); g.position.set(x + e * (w / 2 + 0.3), h + 0.42, z + 0.3); this.root.add(g); } this.update(1, 1, true);
  }
  /** Lit from inside by the hall's lamps on the face that looks into it, and like any wall on the other. */
  private paint() {
    const { x, z, w, h } = this.door.spec, n = (v: number) => v.toFixed(3), m = new THREE.MeshStandardMaterial({ map: this.p.map, vertexColors: true, roughness: 0.75, envMapIntensity: 0.35 });
    m.onBeforeCompile = p => { Object.assign(p.uniforms, FRAME, { dusk: DUSK }); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 doorP, doorN;').replace('#include <begin_vertex>', '#include <begin_vertex>\ndoorP = (modelMatrix * vec4(position, 1.)).xyz; doorN = mat3(modelMatrix) * normal;');
      p.fragmentShader = p.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 doorP, doorN; uniform float dusk;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n{ vec3 q = normalize(doorN); float out_ = max(doorP.z - ${n(z)}, 0.), in_ = max(-q.z, 0.) * exp(-out_ * .5) + max(-q.y, 0.) * exp(-out_ * .16) * .8; in_ *= step(abs(doorP.x - ${n(x)}), ${n(w / 2 + 0.1)}) * smoothstep(-.2, 1.4, doorP.y) * (.72 + .28 * smoothstep(0., ${n(h)}, doorP.y)); reflectedLight.indirectDiffuse += material.diffuseColor * vec3(1., .93, .80) * in_ * mix(.72, .66, dusk); /* The floodlight hangs close by. */ reflectedLight.directDiffuse /= 1. + reflectedLight.directDiffuse * 3. * dusk; }`); };
    m.customProgramCacheKey = () => `door${x}${z}${w}${h}`; return m;
  }
  /** `roof` is 1 with the hangar's roof drawn and 0 with it cut away. */
  update(roof: number, dt: number, snap = false) {
    const d = this.door, { kind, z, h } = d.spec, at = d.pieces(d.open);
    if (kind === 'slide') this.parts.forEach((m, i) => m.position.set(at[i].x, at[i].y, at[i].z)); else {
      const a = at[0].tilt; this.parts[0].rotation.x = -a; const y = h - 1.9, k = Math.min(2.6, h * 0.36), to = new THREE.Vector3(0, h - k * Math.cos(a), z + 0.1 + k * Math.sin(a)), from = new THREE.Vector3(0, y - 0.5, z + 0.06), long = to.distanceTo(from); for (const r of this.arms) { for (const [m, l, o] of [[r.sleeve, Math.min(1.35, long * 0.9), -0.01 / long], [r.rod, long, 0]] as const) { m.scale.set(1, 1, l); m.position.set(r.x, from.y, from.z).lerp(new THREE.Vector3(r.x, to.y, to.z), l / long / 2 + o); m.lookAt(r.x, to.y, to.z); } }
      // Up in the air the leaf is a lid over the aircraft going in. From above it goes the way of the roof.
      const goal = Math.max(roof, d.open < 0.04 ? 1 : d.open > 0.96 ? 0 : 0.45), v = this.solid = snap ? goal : this.solid + Math.sign(goal - this.solid) * Math.min(Math.abs(goal - this.solid), dt * 4), m = this.skin; if (m.transparent !== v < 0.99) { m.transparent = v < 0.99; m.needsUpdate = true; } m.opacity = v; for (const q of [...this.parts, ...this.arms.flatMap(r => [r.rod, r.sleeve])]) q.visible = v > 0.01;
    }
    if (this.room) { const m = this.room.material, goal = d.run ? 0.2 : 0; m.opacity += Math.sign(goal - m.opacity) * Math.min(Math.abs(goal - m.opacity), dt * 0.4); this.room.visible = m.opacity > 0.005; }
    /* The lamps by the door turn while it moves. */ const on = d.run ? 0.35 + 0.65 * Math.max(0, Math.sin(performance.now() / 110)) ** 3 : 0.12; this.lamp.color.set('#ffa21c').multiplyScalar(on * 3);
  }
}
