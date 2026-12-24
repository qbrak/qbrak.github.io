import * as THREE from 'three';

/** A few soft puffs of exhaust. Nothing is drawn while there are none. */
export class Smoke {
  readonly root = new THREE.Group(); private puffs: { s: THREE.Sprite; age: number; life: number; v: THREE.Vector3; size: number }[] = []; private next = 0;
  constructor(n = 14) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, f = g.createRadialGradient(32, 32, 2, 32, 32, 31); f.addColorStop(0, 'rgba(255,255,255,.9)'); f.addColorStop(0.5, 'rgba(255,255,255,.45)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64); const map = new THREE.CanvasTexture(c);
    for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); s.visible = false; this.root.add(s); this.puffs.push({ s, age: 9, life: 1, v: new THREE.Vector3(), size: 1 }); }
  }
  /** Let one go at a point in the world. `dark` is 0 for steam and 1 for soot. */
  puff(at: THREE.Vector3, dark = 0.6, size = 1) { const p = this.puffs[this.next++ % this.puffs.length], r = () => Math.random() - 0.5; p.age = 0; p.life = 1.3 + Math.random() * 0.7; p.size = size; p.v.set(r() * 0.5, 0.75 + Math.random() * 0.4, r() * 0.5); p.s.position.copy(at); p.s.material.color.setScalar(0.62 - dark * 0.45); p.s.visible = true; }
  clear() { for (const p of this.puffs) { p.age = 9; p.s.visible = false; } }
  update(dt: number) { for (const p of this.puffs) { if (!p.s.visible) continue; p.age += dt; const t = p.age / p.life; if (t >= 1) { p.s.visible = false; continue; } p.s.position.addScaledVector(p.v, dt); p.v.multiplyScalar(Math.exp(-dt * 0.9)); p.s.scale.setScalar((0.3 + t * 1.1) * p.size); p.s.material.opacity = 0.85 * (1 - t) * Math.min(1, p.age * 12); } }
}
