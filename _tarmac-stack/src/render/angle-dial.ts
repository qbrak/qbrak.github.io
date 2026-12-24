import * as THREE from 'three';

const rad = Math.PI / 180, GO = '#3ddc7a', WARN = '#ffc62b', STOP = '#ff4030', INK = '#ffffff';
/** How far round the dial the limit sits, whatever the aircraft: a real 10 degrees would be too little to read. */
const reach = (max: number) => Math.min(80 * rad, Math.max(55 * rad, max));

/**
 * The tow angle standing upright around the nose wheel, for the driver only. It is a drawing over the picture and not a thing on the aircraft, so
 * nothing covers it, and its middle is open for the wheel and the bar. It always faces the driver and keeps its size on the screen. Left and right are
 * the driver's, as on the dial in the panel.
 */
export class AngleDial {
  readonly root = new THREE.Group(); /** Off in the menu. */ on = true; private hand = new THREE.Group(); private tint = new THREE.MeshBasicMaterial(); private k = 1; private made: THREE.BufferGeometry[] = [];
  constructor() { this.root.name = 'angle dial'; this.root.visible = false; this.root.renderOrder = 20; }
  /** Draw it for one aircraft: its limit and where the amber starts, in radians. */
  build(max: number, warn: number) {
    for (const g of this.made) g.dispose(); this.made = []; this.root.clear(); this.hand.clear(); const S = reach(max), W = warn * S / max, E = S + 20 * rad; this.k = S / max;
    const flat = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }), add = (g: THREE.BufferGeometry, m: THREE.Material, order: number, to: THREE.Object3D = this.root) => { this.made.push(g); const q = new THREE.Mesh(g, m); q.renderOrder = order; q.frustumCulled = false; to.add(q); };
    /** Part of the ring, with angles clockwise from straight up. */ const arc = (a: number, b: number, r0: number, r1: number, m: THREE.Material, order: number) => add(new THREE.RingGeometry(r0, r1, Math.max(3, Math.ceil((b - a) / (4 * rad))), 1, Math.PI / 2 - b, b - a), m, order);
    arc(-E - 0.03, E + 0.03, 0.8, 1.04, flat('#14171a', 0.6), 20); arc(-S + W, S - W, 0.84, 1, flat(GO, 0.8), 21); const amber = flat(WARN, 0.95), red = flat(STOP, 0.95), ink = flat(INK, 1); for (const s of [1, -1]) { const q = (a: number, b: number) => (s > 0 ? [a, b] : [-b, -a]) as [number, number]; arc(...q(S - W, S), 0.84, 1, amber, 21); arc(...q(S, E), 0.84, 1, red, 21); arc(...q(S - 0.014, S + 0.014), 0.78, 1.1, ink, 22); }
    // The hand: a wedge on the ring with a dark rim. It starts well outside the wheel.
    const wedge = (w: number, r0: number, r1: number) => { const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-w * 0.45, r0, 0, w * 0.45, r0, 0, w, r1, 0, -w * 0.45, r0, 0, w, r1, 0, -w, r1, 0], 3)); return g; };
    this.tint = flat(INK, 1); add(wedge(0.1, 0.56, 1.13), flat('#14171a', 0.9), 23, this.hand); add(wedge(0.062, 0.6, 1.1), this.tint, 24, this.hand); this.root.add(this.hand);
  }
  /** `at` is the nose wheel, `angle` how far it is turned, positive to the driver's right. */
  update(show: boolean, at: { x: number; z: number }, y: number, eye: THREE.Vector3, angle: number, max: number) {
    this.root.visible = show && this.on; if (!this.root.visible) return; const d = Math.hypot(eye.x - at.x, eye.z - at.z); this.root.position.set(at.x, y, at.z); this.root.rotation.y = Math.atan2(eye.x - at.x, eye.z - at.z); this.root.scale.setScalar(Math.max(0.45, d * 0.17));
    const q = Math.abs(angle), top = reach(max) + 18 * rad; this.hand.rotation.z = -Math.max(-top, Math.min(top, angle * this.k)); this.tint.color.set(q > max ? STOP : INK);
  }
}
