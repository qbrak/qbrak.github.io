import * as THREE from 'three';
import { AIR } from '../render/air.ts';
import { FINISH, HEAVEN, LIGHT } from '../render/sky.ts';
import { skyLight } from '../snow/powder.ts';

/**
 * Snow thrown from the chutes: soft puffs that fly like thrown snow does, slow down in the air, drift with the wind and spread. The shader
 * works out where each one is, so the processor only notes where every chute was a few times a second. All trucks together are one draw call.
 */
/** Seconds a puff lasts, and how many notes on the chute cover that time. */ const LIFE = 5.4, NOTES = 9;
let puff: THREE.DataTexture | null = null;
/** Four billows side by side: red is how thick, green how lit from above. */
function billows() {
  if (puff) return puff; const n = 64, d = new Uint8Array(n * 4 * n * 4); let seed = 5; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 4; k++) {
    const balls = Array.from({ length: 13 }, () => { const a = dice() * 6.283, r = Math.sqrt(dice()) * 0.56; return [Math.cos(a) * r, Math.sin(a) * r, 0.2 + 0.24 * dice()]; });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1; let a = 0, l = 0, w = 1e-4; for (const [bx, by, r] of balls) { const q = Math.max(0, 1 - ((u - bx) ** 2 + (v - by) ** 2) / (r * r)); a += q * q * 0.8; l += q * q * (0.5 + 0.5 * (v - by) / r); w += q * q; } const edge = Math.max(0, 1 - (u * u + v * v)), i = (y * n * 4 + k * n + x) * 4; d[i] = 255 * Math.min(1, a) * Math.min(1, edge * 2.4); d[i + 1] = 255 * Math.min(1, l / w * 0.75 + (v + 1) * 0.12); d[i + 3] = 255; }
  }
  puff = new THREE.DataTexture(d, n * 4, n); puff.magFilter = puff.minFilter = THREE.LinearFilter; puff.needsUpdate = true; return puff;
}
export class Plume {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private from: THREE.Vector4[]; private go: THREE.Vector4[]; private clock = 0; private time = 0;
  /** `each` puffs for each of `trucks` chutes. */
  constructor(readonly trucks: number, each: number, size = 1) {
    this.from = Array.from({ length: trucks * NOTES }, () => new THREE.Vector4()); this.go = Array.from({ length: trucks * NOTES }, () => new THREE.Vector4());
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const n = trucks * each, a = new Float32Array(n * 4);
    // Oldest first within each truck does not matter: they are all nearly the same colour.
    for (let i = 0; i < n; i++) a.set([i % trucks, (Math.floor(i / trucks) + 0.5) / each, (i * 0.618034) % 1, (i * 0.754878) % 1], i * 4); g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { from: { value: this.from }, go: { value: this.go }, clock: { value: 0 }, note: { value: 0 }, wind: { value: new THREE.Vector2() }, size: { value: size }, map: { value: billows() }, sun: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, hazeC: HEAVEN.hazeC, sight: { value: 1e4 }, lamp: { value: 0 } },
      vertexShader: `attribute vec4 seed; uniform vec4 from[${trucks * NOTES}], go[${trucks * NOTES}]; uniform float clock, note, size, sight; uniform vec2 wind; varying vec2 u; varying vec3 w;
        void main() { float t = fract(clock / ${LIFE.toFixed(2)} + seed.y), a = t * ${LIFE.toFixed(2)}, f = min(a < note ? a / max(note, 1e-3) : 1. + (a - note) / ${(LIFE / (NOTES - 1.5)).toFixed(4)}, ${(NOTES - 1).toFixed(1)} - .001); int k = int(seed.x) * ${NOTES} + int(f); float e = fract(f);
          vec4 A = mix(from[k], from[k + 1], e), B = mix(go[k], go[k + 1], e); float r1 = seed.z - .5, r2 = seed.w - .5, slow = .22; w = vec3(0.); gl_Position = vec4(2., 2., 2., 1.); if (A.w < .02 || dot(go[k + 1], go[k + 1]) < .01) return;
          vec3 v = B.xyz; float s = length(v); v += vec3(r1, .55 * r2, fract(seed.z * 7.) - .5) * s * .19; float q = (1. - exp(-slow * a)) / slow; vec3 p = A.xyz + v * q; p.y -= 9.81 * .5 * a * a * (1. - slow * a * .3); p.xz += wind * a * a * .16;
          // What has come down hangs over the ground as a low mist.
          float low = B.w + .3, down = smoothstep(1.5, -1.5, p.y - low); p.y = max(p.y, low + .5 * a * .4);
          float R = size * (.42 + 1.05 * a + .10 * a * a) * (.75 + .5 * seed.w); vec4 m = viewMatrix * vec4(p, 1.);
          // Fresh out of the chute it is a jet: drawn out along the way it flies, so that the puffs join up.
          vec2 way = (viewMatrix * vec4(v.x, v.y - 9.81 * a, v.z, 0.)).xy; float fast = length(way) * (1. - smoothstep(.25, 1.5, a)); way = fast > .1 ? normalize(way) : vec2(0., 1.); vec2 o = position.xy * R; m.xy += fast > .1 ? way * o.y * (1. + fast * .055 / R) + vec2(way.y, -way.x) * o.x : o; gl_Position = projectionMatrix * m;
          float al = A.w * smoothstep(0., .02, t) * (1. - smoothstep(.55, 1., t)) * mix(.95, .42, smoothstep(.1, .8, t)) * mix(1., .45, down), far = length(m.xyz), k2 = far * 1.73 / sight; al *= smoothstep(1.2, 4.5, -m.z);
          u = vec2((floor(seed.z * 4.) + .5 + position.x * sign(seed.w - .5) * .49) * .25, .5 + position.y * .49); w = vec3(al, exp(-k2 * k2), .5 + position.y * .5); }`,
      fragmentShader: `uniform sampler2D map; uniform float lamp; uniform vec3 sun, sky, hazeC; varying vec2 u; varying vec3 w; void main() { vec4 q = texture2D(map, u); float a = q.r * w.x * w.y; if (a < .006) discard; vec3 c = sky * vec3(.96, 1., 1.05) * (.68 + .54 * q.g) + sun * (.15 + .85 * q.g * q.g) + lamp * vec3(.20, .205, .22) * (.45 + .75 * q.g); gl_FragColor = vec4(mix(hazeC, c, w.y), 1.);${FINISH} gl_FragColor = vec4(gl_FragColor.rgb * a, a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; this.mesh.raycast = () => {};
  }
  /** Forget everything in the air. */ clear() { for (const v of this.from) v.set(0, 0, 0, 0); for (const v of this.go) v.set(0, 0, 0, 0); this.clock = 0; }
  /** `set(i, from, go)` writes a chute's mouth and how much comes out (w, 0 to 1), then its speed and the height of the ground (w), in world metres. */
  update(dt: number, set: (i: number, from: THREE.Vector4, go: THREE.Vector4) => void) {
    const gap = LIFE / (NOTES - 1.5); this.time = (this.time + dt) % (LIFE * 1000); this.clock += dt;
    while (this.clock >= gap) { this.clock -= gap; for (let i = 0; i < this.trucks; i++) for (let k = NOTES - 1; k > 0; k--) { this.from[i * NOTES + k].copy(this.from[i * NOTES + k - 1]); this.go[i * NOTES + k].copy(this.go[i * NOTES + k - 1]); } }
    let any = false; for (let i = 0; i < this.trucks; i++) { set(i, this.from[i * NOTES], this.go[i * NOTES]); for (let k = 0; k < NOTES; k++) any ||= this.from[i * NOTES + k].w > 0.02; }
    // The first note is always now, and the second is `clock` seconds old.
    const q = this.mesh.material.uniforms; q.clock.value = this.time; q.note.value = this.clock; q.wind.value.set(AIR.windX, AIR.windZ); q.sight.value = AIR.sight; /* The trucks' own work lamps light it at night. */ q.lamp.value = AIR.lamps; q.sun.value.copy(LIGHT.sun).multiplyScalar(LIGHT.power * 0.16 * AIR.through); skyLight(q.sky.value, 1.3) /* Snow in the air is as bright as the sky behind it. */; this.mesh.visible = any;
  }
}
