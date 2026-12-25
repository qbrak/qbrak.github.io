import * as THREE from 'three';
import { FRAME } from './frame.ts';
import { Mirror } from './mirror.ts';
import { Post } from './post.ts';
import { quality, type Settings } from './quality.ts';
import { useTone } from './tone.ts';
/** Turns the scene into a picture at the present quality level. */
export class Gfx {
  private mirror: Mirror | null = null; private post: Post | null = null; private set!: Settings; private size = { w: 1, h: 1 }; private beat = 0; private warming = false; private still = 0; private was: number[] = []; private buffer = new THREE.Vector2();
  /** Where things that cast shadows stand, and the sun. While it stays the same the shadow picture is kept. */ readonly key: number[] = [];
  /** Something in view is wet or polished enough to mirror. Set by the scene each frame. */ shiny = false;
  /** Something that is a drawing over the picture, not a part of it. */ over: THREE.Object3D | null = null;
  constructor(readonly r: THREE.WebGLRenderer, private sun: THREE.DirectionalLight) {
    r.info.autoReset = false; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; useTone(r);
    quality.on((_l, s) => { this.set = s; if (sun.shadow.mapSize.x !== s.shadow) { sun.shadow.mapSize.set(s.shadow, s.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; } this.fit(); });
  }
  resize(w: number, h: number) { this.size = { w, h }; this.fit(); }
  private fit() {
    const s = this.set, { w, h } = this.size, ratio = Math.min(devicePixelRatio || 1, s.pixels); this.r.setPixelRatio(ratio); this.r.setSize(w, h, false); const b = this.r.getDrawingBufferSize(this.buffer); FRAME.px.value.set(1 / b.x, 1 / b.y);
    if (s.mirror) (this.mirror ??= new Mirror()).size(b.x * s.mirror, b.y * s.mirror); else { this.mirror?.dispose(); this.mirror = null; }
    if (s.post) { this.post ??= new Post(); this.post.corners = s.corners; this.post.size(b.x, b.y); } else { this.post?.dispose(); this.post = null; }
  }
  /**
   * Build every shader and send every picture and shape to the graphics chip before play starts, hidden things included, so nothing has
   * to be built while driving. The shaders are built side by side where the browser can.
   */
  async warm(scene: THREE.Scene, cam: THREE.PerspectiveCamera, seen = false) {
    if (seen) { /* Only what stands in view, for the first screen. The rest follows while it is looked at. */ const some = new THREE.Group(), list: THREE.Object3D[] = []; scene.traverseVisible(o => { if ((o as THREE.Mesh).material) list.push(o); }); some.traverse = f => list.forEach(f); this.r.compile(some, cam, scene); await this.built(); this.warming = true; this.beat = 1; this.still = 0; this.draw(scene, cam); this.warming = false; return; }
    this.r.compile(scene, cam); await this.built(); const hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = [], bare: THREE.Object3D[] = [], fades: THREE.Material[] = [], flip = () => { for (const m of fades) { m.transparent = !m.transparent; m.needsUpdate = true; } };
    scene.traverse(o => { if ((o as THREE.Light).isLight) return; const fade = (o as THREE.Mesh).material as THREE.Material | undefined; if (fade?.userData?.fades && !fades.includes(fade)) fades.push(fade); if (!o.visible) { hidden.push(o); o.visible = true; } /* The driver throws a shadow in some views only. */ if ((o as THREE.SkinnedMesh).isSkinnedMesh && !o.castShadow && !o.renderOrder) { bare.push(o); o.castShadow = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    const shiny = this.shiny; this.shiny = true; this.warming = true; this.beat = 1; this.still = 0; this.draw(scene, cam); if (fades.length) { flip(); this.draw(scene, cam); flip(); } this.shiny = shiny; for (const o of hidden) o.visible = false; for (const o of culled) o.frustumCulled = true; for (const o of bare) o.castShadow = false; this.beat = 1; this.still = 0; /* Only the last picture of the two reaches the screen. */ this.draw(scene, cam); this.warming = false;
  }
  /** Where the browser builds shaders side by side: until all of them are there. */
  private async built() { for (const end = performance.now() + 8000; performance.now() < end && !this.r.info.programs!.every(p => (p as unknown as { isReady(): boolean }).isReady());) await new Promise(f => setTimeout(f, 10)); }
  draw(scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const r = this.r, k = this.key, same = k.length === this.was.length && k.every((v, i) => Math.abs(v - this.was[i]) < 1e-4); this.still = same ? this.still + 1 : 0; this.was = k.slice(); this.beat++;
    // Lean levels redraw shadows on every other frame, and once in a while when nothing drives, for the driver's own small movements.
    // Without sun or moon there is no shadow to see.
    r.shadowMap.needsUpdate = !this.sun.shadow.map || this.warming || this.sun.intensity > 0.02 && (!this.set.lean || this.beat % (this.still > 4 ? 10 : 2) === 0);
    if (this.mirror && this.shiny) this.mirror.draw(r, scene, cam); else FRAME.mirrorOn.value = 0;
    if (!this.post) { r.render(scene, cam); return; }
    // The glow and the tone curve leave the dial alone: it is drawn afterwards, straight on to the screen.
    const o = this.over, on = !!o?.visible; if (o) o.visible = false; this.post.draw(r, scene, cam); if (!o || !on) return; const clear = r.autoClear; o.visible = true; r.autoClear = false; r.render(o, cam); r.autoClear = clear;
  }
}
