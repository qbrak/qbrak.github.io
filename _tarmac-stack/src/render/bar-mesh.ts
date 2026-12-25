import * as THREE from 'three';
import { EYE_RIM, REACH, clamp, type Towbar } from '../engine/index.ts';
import { cyl, metal, std, wheel } from './aircraft-mesh.ts';
import type { Foot } from './contact.ts';
import { eyeShape, hitchPin } from './tug-mesh.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const worn = (c: string) => { const m = std(c, 0.5); m.userData.finish = 'worn'; return m; };
/** How far above and below the tug's ring the bar's two sit, and half their height, m. */ const APART = 0.034, HALF = 0.012;
/**
 * A towbar. Its sizes are the ones the physics works with (`tube`, `tubeEnd`, `eyeRadius` in `engine/towbar.ts`), so what cannot pass there does not pass here:
 * the tug's ring goes in between the bar's two rings, and meets the rounded end of the red tube.
 */
export class BarMesh {
  root = new THREE.Group(); /** The bar itself, sloping from nose gear to hitch. */ private arm = new THREE.Group(); /** The two rings and the pin, always level. */ private joint = new THREE.Group(); private glow = std('#d6dadd', 0.35, 0.6); private pin: THREE.Group; private rings: THREE.Mesh[] = []; private bore = 0; private t = 9; private was = false; private missed = false; private give = V(0, 0, 0); /** Its own little wheels, where it has them. */ readonly wheels: Foot[] = [];
  constructor(readonly b: Towbar) {
    const s = b.spec, sp = b.aircraft.spec, L = s.length, r = b.tube, paint = worn(sp.cart ? '#25282b' : '#cf3a2a'), from = b.tubeEnd - L, c = b.tubeEnd - r, add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, 0); q.userData.moves = true; q.castShadow = q.receiveShadow = true; return q; };
    this.root.add(this.arm, this.joint); this.joint.position.x = L; for (const g of [this.arm, this.joint]) g.userData.moves = true;
    // Drawn hole and pin sizes are the ones that decide whether the pin goes in.
    for (const y of [-APART, APART]) { const eye = add(eyeShape(s.eyeBore / 2, b.eyeRadius, HALF), this.glow, 0, y); this.rings.push(eye); this.joint.add(eye);
      // Two flat straps carry the rings, one over and one under the tug's ring.
      const a = from - r - 0.016, e = -b.eyeRadius + EYE_RIM / 2; this.joint.add(add(new THREE.BoxGeometry(e - a, 0.016, 0.045), metal, (a + e) / 2, y)); }
    this.joint.add(add(new THREE.CylinderGeometry(0.012, 0.012, 2 * APART + 0.032, 6), std('#6f767b', 0.45, 0.7), from - r / 2 - 0.013, 0));
    this.joint.add(add(new THREE.BoxGeometry(r, 2 * APART + 0.012, 0.04), metal, from - r / 2 - 0.013, 0)); this.arm.add(add(new THREE.SphereGeometry(r, 24, 16), paint, c, 0));
    // The pin the crew drops through the upper ring, the tug's ring and the lower ring.
    this.pin = hitchPin(b.tug.spec.pintle / 2); this.pin.userData.moves = true; this.pin.visible = false; this.joint.add(this.pin);
    // Its own wheels stand on the ground, each pair on a leg down from the bar.
    const head = b.aircraft.triangle ? sp.gear.mainR : sp.gear.noseR, down = (at: number, tyre: number) => tyre - (head + (b.tug.spec.hitchHeight - head) * at), leg = (at: number, y: number, z: number) => this.arm.add(cyl(0.02, V(L * at, 0, z), V(L * at, y, z), metal));
    if (b.aircraft.triangle) { const z = sp.track / 2 - 0.25, apex = V(c, 0, 0); for (const k of [-1, 1]) { this.arm.add(cyl(r, V(0, 0, k * z), apex, paint)); this.arm.add(cyl(r * 1.5, V(0, -0.07, k * z), V(0, 0.09, k * z), metal)); const w = wheel(0.16, 0.08); w.position.set(L * 0.42, down(0.42, 0.16), k * z * 0.58); this.arm.add(w); this.wheels.push({ m: w, r: 0.16, w: 0.08 }); leg(0.42, down(0.42, 0.16), k * z * 0.5); this.arm.add(cyl(0.02, V(L * 0.42, down(0.42, 0.16), k * z * 0.49), V(L * 0.42, down(0.42, 0.16), k * z * 0.58), metal)); } this.arm.add(cyl(r * 0.8, V(L * 0.42, 0, -z * 0.58), V(L * 0.42, 0, z * 0.58), paint)); }
    else { this.arm.add(cyl(r, V(0.25, 0, 0), V(L * 0.78, 0, 0), paint), /* The head is welded on through a collar. */ cyl(r * 1.22, V(0.232, 0, 0), V(0.3, 0, 0), metal)); if (c > L * 0.86) this.arm.add(cyl(r, V(L * 0.86, 0, 0), V(c, 0, 0), paint)); const w = Math.max(0.09, sp.gear.noseR * 0.45); for (const k of [-1, 1]) { this.arm.add(cyl(r * 0.7, V(0.27, 0, 0), V(0.0, 0, k * w * 1.4), metal)); if (L > 3) { const q = wheel(0.15, 0.08); q.position.set(L * 0.45, down(0.45, 0.15), k * 0.26); this.arm.add(q); this.wheels.push({ m: q, r: 0.15, w: 0.08 }); } } /* A painted band, not a sleeve: a sleeve would stand out into the tug. It is a piece of the tube itself, so the two paints never flicker through each other. */ this.arm.add(cyl(r, V(L * 0.78, 0, 0), V(Math.min(c, L * 0.86), 0, 0), worn('#ebe8de'))); if (L > 3) { const y = down(0.45, 0.15); this.arm.add(cyl(0.02, V(L * 0.45, y, -0.26), V(L * 0.45, y, 0.26), metal)); leg(0.45, y, 0); } }
  }
  /** The pin is in the rings, falling, or standing on them. */ get pinShown() { return this.root.visible && this.pin.visible; }
  /** The pin does not fit: drop it, and leave it standing on the ring for a moment. */
  miss() { this.t = 0; this.missed = true; }
  /** `tug` is the drawn tug, already in its place: the crew holds the bar at the height of its ring, also when it dips on its springs or shakes. */
  update(dt = 0, tug?: THREE.Object3D) {
    const b = this.b, h = b.head, e = b.eye, sp = b.tug.spec, on = b.hooked && !b.aligning; this.t += dt; if (on && !this.was) { this.t = 0; this.missed = false; } this.was = on; if (this.missed && this.t > 1.3) this.missed = false;
    this.glow.color.set(b.hooked ? '#4fd17f' : '#d6dadd'); if (Math.abs(b.bores.bar - this.bore) > 1e-5) { this.bore = b.bores.bar; for (const r of this.rings) { r.geometry.dispose(); r.geometry = eyeShape(this.bore / 2, b.eyeRadius, HALF); } }
    const end = b.hooked ? b.end : b.closestRing.end, q = b.tug.hitch(end), at = tug ? tug.localToWorld(V(end * (sp.length / 2 + REACH), sp.hitchHeight, 0)) : V(q.x, q.y, q.z); let x = e.x, z = e.z, dx = e.x - at.x, dz = e.z - at.z; const off = Math.hypot(dx, dz);
    // The pin holds the rings together. What the shock absorber gives under load is taken up at the nose gear, where it does not show.
    if (on) { const X = x, Z = z, k = Math.min(1, Math.max(0, b.play - 0.001) / (off || 1)); dx *= k; dz *= k; x = at.x + dx; z = at.z + dz; this.give.set(x - X, 0, z - Z); }
    // A pin that broke lets go of that slowly.
    else if (this.give.lengthSq() > 0) { this.give.setLength(Math.max(0, this.give.length() - dt * 0.05)); x += this.give.x; z += this.give.z; }
    const y = e.y + (at.y - e.y) * (b.hooked ? 1 : clamp((0.5 - off) / 0.25, 0, 1)), l = Math.hypot(x - h.x, z - h.z), L = b.spec.length;
    this.root.position.set(h.x, h.y, h.z); this.root.rotation.y = Math.atan2(h.z - z, x - h.x); this.joint.position.set(l, y - h.y, 0);
    // The arm slopes, but from above it stays as long as it is. Its end stays the same distance from the rings.
    this.arm.rotation.z = Math.atan2(y - h.y, l); this.arm.scale.x = Math.hypot(y - h.y, l) / L;
    // The pin stands midway between the two hole centres, which is the middle of the opening.
    const c = Math.cos(this.root.rotation.y), s = Math.sin(this.root.rotation.y), lean = this.missed ? Math.min(1, Math.max(0, this.t - 0.3) * 5) : 0, rest = this.missed ? 0.139 + lean * 0.011 : 0;
    this.pin.visible = on || this.missed; this.pin.position.set(-(dx * c - dz * s) / 2, Math.max(rest, 0.4 - 4.9 * this.t * this.t), -(dx * s + dz * c) / 2); this.pin.rotation.set(lean * 0.14, 0, lean * 0.2);
  }
}
