import * as THREE from 'three';
import type { Obstacle } from '../engine/index.ts';
import { Soup } from './soup.ts';

/** Height plate: black on yellow, as on a parking garage. */
function plate(text: string) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d')!; g.fillStyle = '#f7c61e'; g.fillRect(0, 0, 256, 96); g.strokeStyle = '#17150a'; g.lineWidth = 8; g.strokeRect(6, 6, 244, 84); g.fillStyle = '#17150a'; g.font = 'bold 62px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 51);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide });
}
/** A steel beam across a hangar with striped edge, and the screen over it that closes the gap to the roof. Nothing fits over it, so the screen can be glassy. */
export function beam(o: Obstacle) {
  const a = new THREE.Group(), s = new Soup(), lo = o.lo ?? 0, d = o.d / 2, w = o.w, deep = 0.55, n = Math.max(1, Math.round(w / 0.5));
  s.box(-w / 2, lo + 0.22, -d, w / 2, lo + deep, d, '#4d524f'); for (let i = 0; i < n; i++) s.box(-w / 2 + w * i / n, lo, -d - 0.01, -w / 2 + w * (i + 1) / n, lo + 0.22, d + 0.01, i % 2 ? '#1b1d1c' : '#f7c61e');
  const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); m.castShadow = true; a.add(m);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, o.h - lo - deep), new THREE.MeshStandardMaterial({ color: '#cfd6d8', transparent: true, opacity: 0.32, roughness: 0.8, depthWrite: false, side: THREE.DoubleSide })); screen.position.y = (o.h + lo + deep) / 2; a.add(screen);
  const text = `${lo.toFixed(1)} m`, sign = plate(text); for (const x of w > 12 ? [-w / 4, w / 4] : w > 3 ? [0] : []) for (const e of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.8), sign); q.position.set(x, lo + deep + 0.45, e * (d + 0.02)); if (e < 0) q.rotation.y = Math.PI; a.add(q); }
  a.position.set(o.x, 0, o.z); return a;
}
/** A light mast with a striped guard round its foot, which is the part that gets hit. */
export function mast(o: Obstacle) {
  const a = new THREE.Group(), s = new Soup(), r = o.w / 2; for (let i = 0; i < 8; i++) s.box(-r, i * 0.4, -r, r, i * 0.4 + 0.4, r, i % 2 ? '#f4f2ea' : '#d83b2a');
  s.box(-0.2, 3.2, -0.2, 0.2, o.h, 0.2, '#9aa1a3'); s.box(-1.5, o.h - 0.5, -0.1, 1.5, o.h - 0.3, 0.1, '#6d7476'); for (const x of [-1.2, -0.4, 0.4, 1.2]) s.box(x - 0.3, o.h - 0.3, -0.25, x + 0.3, o.h + 0.12, 0.2, '#3c4244');
  const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); m.castShadow = m.receiveShadow = true; a.add(m); a.position.set(o.x, 0, o.z); return a;
}
