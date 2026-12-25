import * as THREE from 'three';
import { clamp, propX, type Aircraft } from '../engine/index.ts';
import { AircraftMesh } from '../render/aircraft-mesh.ts';
import { dress } from '../render/gfx/finish.ts';
import { settle } from '../render/sky.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const glowMap = (() => { let t: THREE.Texture | null = null; return () => { if (t) return t; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d')!, k = g.createRadialGradient(32, 32, 0, 32, 32, 32); k.addColorStop(0, '#fff'); k.addColorStop(0.2, 'rgba(255,255,255,.7)'); k.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(0, 0, 64, 64); return (t = new THREE.CanvasTexture(c)); }; })();
const lamp = (color: string, size: number) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); s.scale.setScalar(size); return s; };

/**
 * An aircraft with its engines running: fans or propellers turning to a blur, a flashing beacon and taxi lights. Give it the mesh of an
 * aircraft that is already drawn, right after `TowScene.load`, and it only adds to that one.
 */
export class Live {
  readonly mesh: AircraftMesh; private fans: THREE.Mesh[] = []; private discs: THREE.Mesh[] = []; private beacon = lamp('#ff2a1a', 1.5); private eyes: THREE.Sprite[] = []; /** Where the taxi lights sit, in the aircraft's own frame. */ readonly light = V(); /** 1 at idle. */ turning = 1; private load = { value: 0 }; private rev = 0; private spin = 0; private own: boolean;
  constructor(readonly a: Aircraft, mesh?: AircraftMesh) {
    const s = a.spec, e = s.engines, m = this.mesh = mesh ?? new AircraftMesh(a); this.own = !mesh; m.showChocks = false; if (this.own) { dress(m.root, undefined, this.load); settle(m.root, this.load); }
    // At idle the blades run together. A turning disc of streaks in front of them says so without a hundred moving parts.
    if (!e.prop && s.id !== 'f18') for (const k of [-1, 1]) { const f = new THREE.Mesh(new THREE.CircleGeometry(e.r * 0.79, 36), blur()); f.position.set(e.x + e.length * 0.34, e.y, k * e.z); f.rotation.order = 'YXZ'; f.rotation.y = Math.PI / 2; this.fans.push(f); m.root.add(f); }
    if (e.prop) for (const k of e.z ? [-1, 1] : [0]) { const f = new THREE.Mesh(new THREE.CircleGeometry(e.prop / 2, 48), haze()); f.position.set(propX(s), e.y, k * e.z); f.rotation.order = 'YXZ'; f.rotation.y = Math.PI / 2; f.renderOrder = 2; this.discs.push(f); m.root.add(f); }
    const top = s.fuselage.profile ? Math.max(...s.fuselage.profile.map(p => p[2])) : s.fuselage.centreY + s.fuselage.height / 2; this.beacon.position.set(-s.wheelbase * 0.1, top + 0.12, 0); m.root.add(this.beacon);
    this.light.set(s.wheelbase + 0.18, s.gear.noseR * 2 + 0.4, 0.15); for (const z of [-0.15, 0.15]) { const q = lamp('#fff3d6', 1); q.position.set(this.light.x, this.light.y, z); this.eyes.push(q); m.root.add(q); }
  }
  update(dt: number, time: number, power: number, dark: number, snow: number) {
    if (this.own) { this.mesh.update(0); this.load.value = snow; } this.rev += dt * this.turning * (9 + power * 6); const fast = clamp(this.turning * 1.6 - 0.35, 0, 1); for (const f of this.fans) { f.rotation.z = -this.rev; (f.material as THREE.Material).opacity = 0.9 * fast; f.visible = fast > 0.02; }
    // A propeller at idle turns some fifteen times a second: the blades themselves are only seen as it starts and stops.
    { const quick = clamp((this.turning - 0.12) / 0.3, 0, 1); this.spin += dt * Math.PI * 2 * 16 * this.turning ** 2; for (const p of this.mesh.props) { p.rotation.x = this.spin; p.visible = quick < 0.8; } for (const d of this.discs) { d.rotation.z = -this.spin * 0.07; (d.material as THREE.Material).opacity = quick; d.visible = quick > 0.02; } }
    this.beacon.visible = time % 1.1 < 0.14 && this.turning > 0.05; const on = this.turning > 0.3; for (const e of this.eyes) { e.visible = on; e.scale.setScalar(0.45 + dark * 1.0); (e.material as THREE.SpriteMaterial).opacity = 0.5 + dark * 0.4; }
  }
}
let streaks: THREE.CanvasTexture | null = null;
function blur() {
  if (!streaks) { const c = document.createElement('canvas'), n = c.width = c.height = 128, g = c.getContext('2d')!; g.translate(n / 2, n / 2); g.fillStyle = 'rgba(38,42,46,.92)'; g.beginPath(); g.arc(0, 0, n / 2, 0, 7); g.fill(); const k = (g as unknown as { createConicGradient?: CanvasRenderingContext2D['createConicGradient'] }).createConicGradient?.(0, 0, 0); if (k) { for (let i = 0; i <= 24; i++) k.addColorStop(i / 24, `rgba(170,178,186,${[0.05, 0.34, 0.12, 0.26][i % 4]})`); g.fillStyle = k; g.beginPath(); g.arc(0, 0, n / 2, 0, 7); g.fill(); } g.fillStyle = '#17191b'; g.beginPath(); g.arc(0, 0, n * 0.13, 0, 7); g.fill(); g.strokeStyle = '#e8e8e2'; g.lineWidth = 3; g.beginPath(); for (let i = 0; i < 20; i++) { const a = i / 19 * 4.6, r = n * 0.012 + n * 0.1 * i / 19; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); streaks = new THREE.CanvasTexture(c); streaks.colorSpace = THREE.SRGBColorSpace; }
  return new THREE.MeshStandardMaterial({ map: streaks, transparent: true, depthWrite: false, roughness: 0.5 });
}

let hazeMap: THREE.CanvasTexture | null = null;
/** What the eye makes of a turning propeller: a thin grey veil, a little thicker where the blades are wide, with a pale ring at the tips. */
function haze() {
  if (!hazeMap) { const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!; g.translate(n / 2, n / 2); const k = g.createRadialGradient(0, 0, n * 0.05, 0, 0, n / 2); for (const [at, col] of [[0, 'rgba(30,33,37,.5)'], [0.45, 'rgba(34,38,42,.3)'], [0.9, 'rgba(34,38,42,.17)'], [0.915, 'rgba(236,236,228,.34)'], [0.985, 'rgba(236,236,228,.3)'], [1, 'rgba(236,236,228,0)']] as const) k.addColorStop(at, col); g.fillStyle = k; g.beginPath(); g.arc(0, 0, n / 2, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 5; i++) { g.rotate(Math.PI * 2 / 5); const s = g.createLinearGradient(0, -n * 0.16, 0, n * 0.16); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(0.5, 'rgba(0,0,0,.35)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, n / 2, -0.3, 0.3); g.fill(); } hazeMap = new THREE.CanvasTexture(c); hazeMap.colorSpace = THREE.SRGBColorSpace; }
  return new THREE.MeshStandardMaterial({ map: hazeMap, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.6 });
}
