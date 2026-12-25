import * as THREE from 'three';
import { ALU, Kit, at, box, lathe, rod, type Style } from './kit-mesh.ts';
import type { Grade } from './trucks.ts';

/* Pressure ("single point") fueling, in metres. The frame of the panel: +X out of the aircraft towards the person, +Y up, +Z along the skin. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const STEEL: Style = ['#8d9196', 0.36, 0.9], BLACK: Style = ['#141518', 0.62, 0], RUBBER: Style = ['#101113', 0.9, 0], WELL: Style = ['#8a9a72', 0.7, 0.05], RED: Style = ['#b8141c', 0.45, 0.02];
/** The adapter's ring: three lugs on a standard 2.5 inch coupling. */ const RING = 0.046;
/** Turn a shape that was made upright so that its top points out of the aircraft. */
const out = (x: number, y = 0, z = 0) => at(x, y, z, 0, 0, -Math.PI / 2);
const HALF = { h: 0.17, w: 0.23 };

function placard() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!;
  g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, 512, 256); g.strokeStyle = g.fillStyle = '#f6f4ee'; g.lineWidth = 6; g.strokeRect(10, 10, 492, 236); g.textAlign = 'center';
  for (const [s, y, px] of [['JET A', 104, 96], ['PRESSURE FUELING', 162, 44], ['MAX 50 PSI', 218, 44]] as const) { g.font = `800 ${px}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`; g.fillText(s, 256, y, 460); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** The fueling panel on the right side of a jet: a small door, the adapter behind it, and its dust cap. Works like `FillerMesh`. */
export class PressurePanel {
  readonly root = new THREE.Group(); private door = new THREE.Group(); private cap: THREE.Mesh; private lamp = new THREE.MeshStandardMaterial({ color: '#1f5a30', emissive: '#37e06a', emissiveIntensity: 0, roughness: 0.4 }); private map = placard(); private _open = 0;
  constructor(paint: string) {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.08).rotateY(Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.map, roughness: 0.4 })); sign.position.set(0.004, 0.09, -0.1); this.root.add(sign);
    const { h, w } = HALF, k = new Kit();
    // A shallow green-primed well with a bright rim, proud of the skin by a few millimetres so that a curved belly never cuts through it.
    k.add(box(0.004, 2 * h, 2 * w), WELL, at(0, 0, 0)); for (const s of [-1, 1]) { k.add(box(0.03, 0.012, 2 * w + 0.024), ALU, at(0.008, s * (h + 0.006), 0)); k.add(box(0.03, 2 * h, 0.012), ALU, at(0.008, 0, s * (w + 0.006))); }
    k.add(lathe([[RING + 0.03, 0], [RING + 0.03, 0.006], [RING + 0.004, 0.01], [RING, 0.012], [RING, 0.05], [RING - 0.005, 0.054], [RING - 0.009, 0.05], [RING - 0.009, 0.03]], 40), ALU, out(0.002, -0.03, 0.06));
    k.add(lathe([[RING - 0.009, 0.03], [0.02, 0.034], [0.018, 0.042], [0.0001, 0.044]], 32), STEEL, out(0.002, -0.03, 0.06));
    for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3 + 0.4; k.add(box(0.014, 0.018, 0.012), ALU, at(0.045, -0.03 + Math.sin(a) * (RING + 0.004), 0.06 + Math.cos(a) * (RING + 0.004), a)); }
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; k.add(new THREE.CylinderGeometry(0.004, 0.004, 0.004, 6), STEEL, out(0.01, -0.03 + Math.sin(a) * (RING + 0.022), 0.06 + Math.cos(a) * (RING + 0.022))); }
    // Test switches beside it.
    k.add(box(0.012, 0.1, 0.13), BLACK, at(0.008, -0.05, -0.115)); for (let i = 0; i < 3; i++) k.add(rod(V(0.014, -0.075, -0.155 + i * 0.04), V(0.034, -0.068, -0.155 + i * 0.04), 0.004, 8), ALU);
    this.root.add(k.mesh()); for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 10, 8), this.lamp); l.position.set(0.015, -0.025, -0.155 + i * 0.04); this.root.add(l); }
    const lid = new Kit().add(box(0.012, 2 * h + 0.02, 2 * w + 0.02), [paint, 0.35, 0.05], at(0, -h, 0)); for (const s of [-1, 1]) lid.add(box(0.004, 0.03, 0.05), STEEL, at(0.008, -2 * h + 0.03, s * w * 0.6)); this.door.add(lid.mesh()); this.door.position.set(0.026, h, 0); this.root.add(this.door);
    this.cap = new Kit().add(lathe([[0.0001, 0.004], [RING + 0.002, 0.004], [RING + 0.002, 0], [RING + 0.01, 0], [RING + 0.01, 0.018], [RING, 0.024], [0.0001, 0.026]], 32), RED).add(box(0.02, 0.012, 0.05), RED, at(0, 0.03, 0)).mesh(); this.root.add(this.cap); this.open = 0;
  }
  get open() { return this._open; }
  /** 0 is shut, 1 is open with the dust cap hanging. The door goes first. */
  set open(v: number) { this._open = v; const d = Math.min(1, v * 1.8), c = Math.max(0, v * 2.2 - 1.2); this.door.rotation.z = d * 2.0; this.cap.rotation.set(0, 0, -Math.PI / 2 - c * 0.5); this.cap.position.set(0.034 + 0.05 * Math.sin(c * Math.PI), -0.03 - 0.19 * c, 0.06 - 0.02 * c); this.cap.visible = v > 0.05; }
  /** The panel's lamps come on while fuel flows. */ setFuel(_level: number, _grade: Grade, _foam: number, ripple: number) { this.lamp.emissiveIntensity = ripple > 0.15 ? 1.6 : 0; }
  setSpill(_gallons: number, _grade: Grade) { /* The tank shuts its own valve, so nothing comes over. */ }
  update(_dt: number, _time: number) { /* Nothing moves by itself. */ }
  dispose() { this.root.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); this.map.dispose(); this.root.removeFromParent(); }
}

/** The pressure nozzle: twists onto the adapter's lugs, two handles, and a lever that opens the poppet. Its origin sits on the adapter. */
export class PressureNozzle {
  readonly root = new THREE.Group(); readonly hoseEnd = V(0.3, -0.21, 0); private lever: THREE.Mesh; private v = 0;
  constructor() {
    const k = new Kit(), body: Style = ['#b9bdc1', 0.42, 0.75];
    k.add(lathe([[RING + 0.004, 0], [RING + 0.02, 0], [RING + 0.022, 0.012], [RING + 0.022, 0.04], [RING + 0.014, 0.05], [0.052, 0.058], [0.05, 0.13], [0.044, 0.16], [0.0001, 0.17]], 36), body, out(0));
    k.add(lathe([[RING + 0.0235, 0.014], [RING + 0.026, 0.02], [RING + 0.026, 0.032], [RING + 0.0235, 0.038]], 36), RUBBER, out(0));
    // Elbow and swivel, then the hose cuff.
    k.add(rod(V(0.12, -0.01, 0), V(0.225, -0.115, 0), 0.041, 20), body).add(rod(V(0.215, -0.105, 0), V(0.245, -0.145, 0), 0.046, 20), STEEL).add(rod(V(0.24, -0.138, 0), V(0.3, -0.215, 0), 0.042, 20, 0.037), RUBBER);
    // Two loop handles, dipped in black.
    for (const s of [-1, 1]) { const p = [V(0.03, 0, s * 0.066), V(0.06, 0.012, s * 0.128), V(0.12, 0.014, s * 0.142), V(0.16, 0.004, s * 0.1), V(0.13, 0, s * 0.045)]; k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 28, 0.011, 8), BLACK); }
    this.root.add(k.mesh()); this.lever = new Kit().add(rod(V(0, 0, 0), V(0, 0.09, 0), 0.007, 8), STEEL).add(new THREE.SphereGeometry(0.014, 12, 8), RED, at(0, 0.095, 0)).mesh(); this.lever.position.set(0.1, 0.045, 0); this.root.add(this.lever); this.trigger = 0;
  }
  get trigger() { return this.v; } set trigger(v: number) { this.v = v; this.lever.rotation.z = 0.7 - 1.4 * Math.min(1, v * 4); }
  setStream(_flow: number, _grade: Grade, _time: number, _drop: number) { /* All of it stays inside. */ }
}

/** Two rubber wedges, one each side of a wheel of radius `r`. Origin on the ground under the wheel, which rolls along X. */
export class Chocks {
  readonly root = new THREE.Group();
  constructor() { this.root.visible = false; }
  fit(r: number, wide: number) {
    this.root.clear(); const h = r * 0.42, l = r * 0.62, x = Math.sqrt(r * r - (r - h) ** 2) * 0.82, shape = new THREE.Shape([[0, 0], [l, 0], [l * 0.82, h * 0.55], [l * 0.5, h], [l * 0.3, h]].map(([a, b]) => new THREE.Vector2(a, b)));
    const k = new Kit(); for (const s of [-1, 1]) { const g = new THREE.ExtrudeGeometry(shape, { depth: wide, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 1 }).translate(x, 0, -wide / 2), m = new THREE.Matrix4().makeRotationY(s > 0 ? 0 : Math.PI); k.add(g, ['#e6b012', 0.75, 0], m); k.add(box(l * 0.5, 0.012, 0.05), BLACK, m.clone().multiply(at(x + l * 0.62, h * 0.62, wide * 0.28, 0, 0, -0.75))); }
    // The rope that ties the two together, on the near side.
    k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-x - l, 0.05, wide / 2), V(-x * 0.6, 0.012, wide / 2 + 0.16), V(x * 0.5, 0.012, wide / 2 + 0.2), V(x + l, 0.05, wide / 2)]), 20, 0.008, 6), ['#d9d4c2', 0.9, 0]);
    this.root.add(k.mesh());
  }
}
