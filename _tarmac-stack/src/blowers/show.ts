import { closer } from '../render/gfx/depth.ts';
import * as THREE from 'three';
import { AIR } from '../render/air.ts';
import { settle } from '../render/sky.ts';
import { Convoy, LANE, LANES, TRUCKS, type Block, type Roads } from './convoy.ts';
import { Plume } from './plume.ts';
import { BEACONS, CHUTE, HEAD, LAMPS, body, chute, cutters, muzzle, truckPaint } from './truck-mesh.ts';

type Ground = (x: number, z: number) => number;
/** How far a lamp still shows, as a multiple of how far you can see. */ const LAMP = 1.5;
/** Snow that stays on a working truck. */ const DUST = { value: 0 };
/** The convoy throws to its left, over the grass between the taxiway and the runway. */ export const TURN = 1.75, THROW = { out: 15, up: 15.5 };
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Lamps of the trucks as points that keep a least size, so that the amber beacons show from across the airport and through falling snow. */
export class Lamps {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>; private at: THREE.BufferAttribute; private col: THREE.BufferAttribute; private n = 0;
  constructor(max: number) {
    const g = new THREE.BufferGeometry(); this.at = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); this.col = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3)); g.setAttribute('lamp', this.at); g.setAttribute('tint', this.col);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { px: { value: 1 } }, vertexShader: 'attribute vec4 lamp; attribute vec3 tint; varying vec3 c; uniform float px; void main(){ c = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(lamp.xyz, 1.); gl_PointSize = clamp(lamp.w * px / gl_Position.w, 3., 120.); ' + closer(0.0005) + '}', fragmentShader: 'varying vec3 c; void main(){ float r = length(gl_PointCoord - .5) * 2., a = max(0., 1. - r); gl_FragColor = vec4(c * (a * a * .55 + smoothstep(.42, .1, r)), 1.); }' }));
    this.points.frustumCulled = false; this.points.renderOrder = 9; const size = new THREE.Vector2(); this.points.onBeforeRender = (r, _s, cam) => { r.getDrawingBufferSize(size); this.points.material.uniforms.px.value = size.y * 0.5 * (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5]; };
  }
  start() { this.n = 0; } add(p: THREE.Vector3, size: number, r: number, g: number, b: number) { if (this.n >= this.at.count) return; this.at.setXYZW(this.n, p.x, p.y, p.z, size); this.col.setXYZ(this.n++, r, g, b); }
  end() { this.at.needsUpdate = this.col.needsUpdate = true; this.points.geometry.setDrawRange(0, this.n); this.points.visible = this.n > 0; }
  /** The lamps of one truck. `eye` is in the same frame as `m`. Beacons turn: each sweeps past the eye once a turn. */
  truck(m: THREE.Matrix4, eye: THREE.Vector3, time: number, k: number, work = true) {
    const p = V(), f = V(1, 0, 0).transformDirection(m); BEACONS.forEach((b, i) => { p.set(...b).applyMatrix4(m); const d = p.distanceTo(eye), sweep = Math.max(0, Math.cos(time * 8.5 + i * 1.7)) ** 10; this.add(p, 0.55 + d * 0.004 + sweep * (0.7 + d * 0.012), (0.35 + sweep) * k, (0.13 + 0.42 * sweep) * k, 0.02 * k); });
    if (work) for (const l of LAMPS) { p.set(...l).applyMatrix4(m); const to = eye.clone().sub(p), d = to.length(), q = Math.max(0, to.dot(f) / d), g = q ** 8 + 0.12 * q; if (g > 0.02) this.add(p, 0.4 + g * (0.6 + d * 0.01), g * k, 0.95 * g * k, 0.82 * g * k); }
  }
}

/** Draws the convoy in the airport's own frame: six draw calls for all three trucks, what they throw and what they have cleared. */
export class SnowTeam {
  readonly root = new THREE.Group(); readonly convoy = new Convoy(); private bodies: THREE.Mesh[] = []; private drums: THREE.InstancedMesh; private chutes: THREE.InstancedMesh; readonly plume = new Plume(TRUCKS, 72, 2); private lamps = new Lamps(TRUCKS * 8); private road: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>; private pic: THREE.DataTexture; private stamp = -1; private wait = 0; private time = 0; private turn = 0; private m = TRUCKS_AT();
  constructor(private ground: Ground) {
    this.root.name = 'snow blowers'; const paint = truckPaint(); for (let i = 0; i < TRUCKS; i++) { const b = new THREE.Mesh(body(i as 0 | 1 | 2, true), paint); b.matrixAutoUpdate = false; this.bodies.push(b); this.root.add(b); }
    this.drums = new THREE.InstancedMesh(cutters(true), paint, TRUCKS); this.chutes = new THREE.InstancedMesh(chute(), paint, TRUCKS); this.drums.frustumCulled = this.chutes.frustumCulled = false; this.root.add(this.drums, this.chutes); settle(this.root, DUST);
    this.pic = new THREE.DataTexture(this.convoy.bare, this.convoy.cols, LANES, THREE.RedFormat); this.pic.magFilter = this.pic.minFilter = THREE.LinearFilter; this.pic.unpackAlignment = 1; this.road = this.strip(); this.root.add(this.road, this.lamps.points, this.plume.mesh);
  }
  /** Bare pavement laid over the snow of the ground picture, shown only where a truck has been. */
  private strip() {
    const L = this.convoy.loop, pos: number[] = [], uv: number[] = [], ix: number[] = [], n = Math.ceil(L.length / 6), side = 8, p = { x: 0, z: 0, yaw: 0 };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= side; j++) { const s = L.length * i / n, u = j / side; L.at(s, (u - 0.5) * LANES * LANE, p); pos.push(p.x, this.ground(p.x, p.z) + 0.05, p.z); uv.push(s / L.length, u); if (i < n && j < side) { const a = i * (side + 1) + j, b = a + side + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: '#4c4d50', roughness: 0.95, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }); m.userData.bare = true; m.onBeforeCompile = q => {
      q.uniforms.tBare = { value: this.pic }; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 bU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nbU = uv;');
      // Streaks of snow the cutting edge missed, and ragged edges, run along the road.
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 bU; uniform sampler2D tBare; float bh(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.); } float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(bh(i), bh(i + vec2(1., 0.)), f.x), mix(bh(i + vec2(0., 1.)), bh(i + 1.), f.x), f.y); }')
        .replace('#include <color_fragment>', `{ float b = texture2D(tBare, bU).r, n = bn(bU * vec2(${(L.length / 14).toFixed(1)}, ${LANES * 7}.)); diffuseColor.a = smoothstep(.18, .72, b * 1.1 - n * .3) * .96; if (diffuseColor.a < .01) discard; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .61, .70), .5 * smoothstep(.62, .95, n)); }`); };
    const o = new THREE.Mesh(g, m); o.renderOrder = 1.2; o.frustumCulled = false; o.receiveShadow = false; return o;
  }
  /** A new job. */ begin(roads: Roads) { this.convoy.begin(roads, AIR.snow > 0.05 && AIR.snowRamp > 0.05); this.plume.clear(); this.stamp = -1; }
  /** Snow is about, or was just now: there is something to draw. */
  get busy() { return this.convoy.out; }
  update(dt: number, camera: THREE.Camera, roads: Roads, blocks: readonly Block[]) {
    const c = this.convoy; c.step(dt, roads, AIR.snow, AIR.snowRamp, AIR.sight, blocks); const on = c.out, plenty = AIR.snowRamp > 0.04; this.road.visible = plenty && c.stamp > 1; this.wait -= dt; if (this.stamp !== c.stamp && this.wait <= 0) { this.stamp = c.stamp; this.wait = 0.2; this.pic.needsUpdate = true; }
    for (const b of this.bodies) b.visible = on; this.drums.visible = this.chutes.visible = on; if (!on && !this.plume.mesh.visible) { this.lamps.points.visible = false; return; }
    this.time += dt; this.turn -= dt * 9; DUST.value = Math.min(0.12, AIR.snowLand * 0.16); this.root.updateWorldMatrix(true, false); const w = this.root.matrixWorld, eye = this.root.worldToLocal(camera.position.clone()), g = this.ground, L = this.lamps, a = V(), h = new THREE.Matrix4(), q = new THREE.Matrix4(); L.start();
    c.trucks.forEach((t, i) => {
      const f = V(Math.cos(t.yaw), 0, -Math.sin(t.yaw)), r = V(-f.z, 0, f.x), y0 = g(t.x + f.x * 4, t.z + f.z * 4), y1 = g(t.x - f.x * 4, t.z - f.z * 4), z0 = g(t.x + r.x * 1.3, t.z + r.z * 1.3), z1 = g(t.x - r.x * 1.3, t.z - r.z * 1.3); f.y = (y0 - y1) / 8; r.y = (z0 - z1) / 2.6; f.normalize(); r.addScaledVector(f, -r.dot(f)).normalize(); const up = r.clone().cross(f), m = this.m[i].makeBasis(f, up, r).setPosition(t.x, (y0 + y1) / 2 + 0.06, t.z);
      this.bodies[i].matrix.copy(m); this.bodies[i].matrixWorldNeedsUpdate = true; this.drums.setMatrixAt(i, h.copy(m).multiply(q.makeTranslation(HEAD.x, HEAD.y, 0)).multiply(q.makeRotationZ(this.turn + i))); this.chutes.setMatrixAt(i, h.copy(m).multiply(q.makeRotationY(TURN).setPosition(CHUTE.x, CHUTE.y, CHUTE.z)));
      const far = Math.hypot(t.x - eye.x, t.z - eye.z), k = far * 1.73 / AIR.sight / LAMP; if (on) L.truck(m, eye, this.time + i * 0.4, Math.exp(-k * k) * 1.3);
    }); L.end(); this.drums.instanceMatrix.needsUpdate = this.chutes.instanceMatrix.needsUpdate = true;
    this.plume.update(dt, (i, from, go) => { const t = c.trucks[i]; a.set(...muzzle(TURN)).applyMatrix4(this.m[i]).applyMatrix4(w); from.set(a.x, a.y, a.z, on ? t.flow : 0); const y = t.yaw + TURN; go.set(Math.cos(y) * THROW.out, THROW.up, -Math.sin(y) * THROW.out, a.y - 3.3); });
  }
}
function TRUCKS_AT() { return Array.from({ length: TRUCKS }, () => new THREE.Matrix4()); }
