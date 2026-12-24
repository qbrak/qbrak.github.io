import * as THREE from 'three';
import { PICTURES, SIZE, SPAN, type DialFacts } from './angle-looks.ts';

const rad = Math.PI / 180;
/** `plate` is a stamped turn limit plate over the wheel, `above` a small picture of the nose from above beside it. */
export type DialLook = keyof typeof PICTURES;

/**
 * The tow angle standing upright by the nose wheel, for the driver only. It is a drawing over the picture and not a thing on the aircraft, so
 * nothing covers it. It always faces the driver and keeps its size on the screen. Left and right are the driver's, as on the dial in the panel.
 */
export class AngleDial {
  readonly root = new THREE.Group(); /** Off in the menu. */ on = true; look: DialLook = 'plate';
  private facts: DialFacts = { angle: 0, max: 1, warn: 0.2 }; private drawn = ''; private g: CanvasRenderingContext2D; private map: THREE.CanvasTexture;
  constructor() {
    const cv = document.createElement('canvas'); cv.width = cv.height = SIZE; this.g = cv.getContext('2d')!; this.map = new THREE.CanvasTexture(cv); this.map.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(SPAN, SPAN), new THREE.MeshBasicMaterial({ map: this.map, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false })); m.renderOrder = 21; m.frustumCulled = false;
    this.root.name = 'angle dial'; this.root.visible = false; this.root.renderOrder = 20; this.root.add(m);
  }
  /** Set it up for one aircraft: its limit and where the amber starts, in radians. */
  build(max: number, warn: number) { this.facts = { angle: 0, max, warn }; this.drawn = ''; }
  /** `at` is the nose wheel, `angle` how far it is turned, positive to the driver's right. A triangle bar turns no nose wheel, so it always gets the plate. */
  update(show: boolean, at: { x: number; z: number }, y: number, eye: THREE.Vector3, angle: number, triangle: boolean) {
    this.root.visible = show && this.on; if (!this.root.visible) return; const d = Math.hypot(eye.x - at.x, eye.z - at.z); this.root.position.set(at.x, y, at.z); this.root.rotation.y = Math.atan2(eye.x - at.x, eye.z - at.z); this.root.scale.setScalar(Math.max(0.45, d * 0.17));
    // Drawn again only when it would look different.
    const look = triangle ? 'plate' : this.look, over = Math.abs(angle) > this.facts.max, key = `${look} ${Math.round(angle / rad * 4)} ${over}`; if (key === this.drawn) return;
    this.drawn = key; this.facts.angle = angle; PICTURES[look](this.g, this.facts); this.map.needsUpdate = true;
  }
}
