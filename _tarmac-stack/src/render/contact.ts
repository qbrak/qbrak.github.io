import * as THREE from 'three';
/** A tyre that stands on the ground, or a shoe: its radius (for a shoe, how round its edge is) and its width. */ export interface Foot { m: THREE.Object3D; r: number; w: number }
/** How far a tyre is pressed flat, as a share of its radius. The drawn wheels sit this much lower. */ export const PRESS = 0.028;
/** Widest a wheel is across its axle. */
export function tyreWidth(o: THREE.Object3D) { const b = new THREE.Box3(), q = o.rotation.clone(), at = o.position.clone(), up = o.parent; up?.remove(o); o.rotation.set(0, 0, 0); o.position.set(0, 0, 0); o.updateMatrixWorld(true); b.setFromObject(o); o.rotation.copy(q); o.position.copy(at); up?.add(o); return b.max.z - b.min.z; }
const ROOM = 96, C = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4();
/**
 * The dark line where a tyre or a shoe meets the ground. Light from the sky cannot get in there, sun or no sun, and without it everything seems to float.
 * Worked out from the shape of the tyre, so it stays sharp up close: nearly black where the tread closes on the ground, and soft beside the wall of the tyre.
 * One draw call for all of them.
 */
export class Contact {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private shape: THREE.InstancedBufferAttribute; private n = 0; private rise: ((x: number, z: number) => number) | null = null; private feet: Foot[] = [];
  constructor() {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); g.setAttribute('shape', this.shape = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8, uniforms: { wide: { value: 0.5 } },
      vertexShader: `attribute vec3 shape; varying vec2 p; varying vec3 s; void main() { s = shape; p = position.xz * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
      // s: radius, half width, strength. \`gap\` is how far the tread has left the ground.
      fragmentShader: `uniform float wide; varying vec2 p; varying vec3 s; void main() { float R = s.x, a = max(abs(p.x) - R * ${Math.sqrt(2 * PRESS).toFixed(3)}, 0.), b = max(abs(p.y) - s.y * .86, 0.), gap = a * a / (2. * R);
        float tight = .92 * exp(-gap / (s.y * .55)) * exp(-b / (R * .13)), soft = wide * exp(-(a * a + b * b) / (R * R * .42)), edge = 1. - smoothstep(.7, 1., length(vec2(a, b)) / (R * 1.45));
        gl_FragColor = vec4(vec3(.006, .007, .009), s.z * edge * (1. - (1. - tight) * (1. - soft))); }`,
    }), ROOM); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.name = 'contact'; this.mesh.count = 0;
  }
  /** What stands on the ground in this job. */ set(feet: Foot[]) { this.feet = feet; }
  /** One more spot this frame: a point on the ground, the way it runs, its size, and how far it is lifted. */
  put(x: number, z: number, yaw: number, r: number, w: number, high = 0) {
    const k = 1 - Math.max(0, high) / (r * 0.35); if (k <= 0 || this.n >= ROOM) return; M.makeRotationY(yaw).scale(C.set(r * 1.75, 1, w / 2 + r * 1.45)).setPosition(x, 0.02 + (this.rise?.(x, z) ?? 0), z); this.mesh.setMatrixAt(this.n, M); this.shape.setXYZ(this.n++, r, w / 2, k);
  }
  /** `flat` is how much of the light comes from the whole sky, 0 to 1. After everything has moved. */
  begin(flat: number, /** Height of the ground at a point, where it is not flat. */ rise: ((x: number, z: number) => number) | null = null) { this.rise = rise;
    this.n = 0; this.mesh.material.uniforms.wide.value = 0.42 + 0.3 * flat;
    for (const { m, r, w } of this.feet) { let o: THREE.Object3D | null = m; while (o && o.visible) o = o.parent; if (o) continue; const up = m.parent; if (!up) continue; up.updateWorldMatrix(true, false); C.copy(m.position).applyMatrix4(up.matrixWorld); this.mesh.parent?.worldToLocal(C); X.setFromMatrixColumn(up.matrixWorld, 0); const { x, y, z } = C; this.put(x, z, Math.atan2(-X.z, X.x), r, w, y - r); }
  }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; for (const a of [this.mesh.instanceMatrix, this.shape]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; } }
}
