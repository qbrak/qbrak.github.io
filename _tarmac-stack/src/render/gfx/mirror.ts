import * as THREE from 'three';
import { fine } from './depth.ts';
import { FRAME, MIRROR } from './frame.ts';
/** Where the ground of the job lies, if it is not level: see `Airfield.stand`. */ export const LIE = new THREE.Matrix4();
/** Draws what is on the MIRROR layer as seen in a mirror that lies on the ground of the job, into a small picture that ground shaders look up by screen position. */
export class Mirror {
  readonly target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true });
  private cam = new THREE.PerspectiveCamera(); private back = new THREE.Matrix4(); private flip = new THREE.Matrix4().makeScale(1, -1, 1); private turn = new THREE.Matrix4().makeScale(-1, 1, 1); private plane = new THREE.Plane(); private q = new THREE.Vector4(); private c = new THREE.Vector4(); private n = new THREE.Matrix3();
  constructor() { this.cam.matrixAutoUpdate = false; this.cam.matrixWorldAutoUpdate = false; this.cam.layers.set(MIRROR); }
  size(w: number, h: number) { this.target.setSize(Math.max(4, Math.round(w)), Math.max(4, Math.round(h))); }
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, from: THREE.PerspectiveCamera) {
    const c = this.cam; from.updateMatrixWorld(); c.near = from.near; c.far = from.far;
    // The view turned upside down through the ground. A second flip, left to right on the screen, keeps the front of every face in front.
    c.matrixWorld.copy(LIE).multiply(this.flip).multiply(this.back.copy(LIE).invert()).multiply(from.matrixWorld); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.multiplyMatrices(this.turn, from.projectionMatrix); const p = c.projectionMatrix.elements, turned = from.reversedDepth, far = c.far - c.near; if (turned) { /* Worked out below with plain depth. */ p[10] = -(c.far + c.near) / far; p[14] = -2 * c.far * c.near / far; }
    // Tilt the near plane onto the ground, so that nothing below it shows.
    this.plane.set(new THREE.Vector3(0, 1, 0), 0.01).applyMatrix4(LIE).applyMatrix4(c.matrixWorldInverse, this.n.getNormalMatrix(c.matrixWorldInverse)); const k = this.c.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant), q = this.q;
    q.set((Math.sign(k.x) * Math.sign(p[0]) * 1 + p[8]) / p[0], (Math.sign(k.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]); k.multiplyScalar(2 / k.dot(q)); p[2] = k.x; p[6] = k.y; p[10] = k.z + 1; p[14] = k.w; if (turned) for (let i = 2; i < 16; i += 4) p[i] = (p[i + 1] - p[i]) / 2; (c as unknown as { _reversedDepth: boolean })._reversedDepth = turned; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const was = r.getRenderTarget(); FRAME.mirrorOn.value = 0; r.setRenderTarget(this.target); r.clear(); const on = fine(false); r.render(scene, c); fine(on); r.setRenderTarget(was); FRAME.tMirror.value = this.target.texture; FRAME.mirrorOn.value = 1;
  }
  dispose() { this.target.dispose(); }
}
