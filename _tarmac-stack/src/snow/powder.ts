import * as THREE from 'three';
import { AIR } from '../render/air.ts';
import { FINISH, HEAVEN, LIGHT } from '../render/sky.ts';
import { SNOW } from './look.ts';

/**
 * Loose snow in the air near the ground: what curls off the blade, what wheels throw up, and what slides off a wing. Each puff is written
 * once, when it starts; the shader works out where it is from then on. All of them are one draw call.
 */
const MANY = 640;
const wrap = 512;
/** What light the sky gives to snow in the air: as bright as the haze, but white, for haze under heavy cloud is brown. In a storm the haze is darker than the snow on the ground, which would make loose snow look like soot, so it is never darker than what the ground gets from above. */ export function skyLight(to: THREE.Color, k: number) { const h = HEAVEN.hazeC.value, u = LIGHT.up, l = Math.max((h.r * 0.3 + h.g * 0.6 + h.b * 0.1) * k, (u.r * 0.3 + u.g * 0.6 + u.b * 0.1) * LIGHT.env * 1.1); return to.setRGB(l * 0.95, l, l * 1.07); }
export class Powder {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private next = 0; private time = 0; private until = 0; private owed = 0;
  constructor() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = MANY;
    g.setAttribute('from', this.a = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('go', this.b = new THREE.InstancedBufferAttribute(new Float32Array(MANY * 4), 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { now: { value: 0 }, wind: { value: new THREE.Vector2() }, sun: { value: new THREE.Color() }, sky: { value: new THREE.Color() }, tSnow: SNOW.tSnow, tLie: SNOW.tLie, snowR: SNOW.snowR, snowW: SNOW.snowW, snowK: SNOW.snowK },
      // A puff flies off, is stopped by the air within a second, sinks, and drifts away with the wind.
      vertexShader: `attribute vec4 from, go; uniform float now; uniform vec2 wind; uniform sampler2D tLie; uniform vec4 snowW, snowK; varying vec2 u; varying vec2 w; varying vec3 at;
        void main() { float a = now - from.w, r = fract(from.x * 7.31 + from.z * 3.17), life = .7 + 1.1 * r; if (a < 0.) a += ${wrap}.; at = vec3(0.); gl_Position = vec4(2., 2., 2., 1.); if (a > life || go.w == 0.) return; float t = a / life, q = (1. - exp(-2.6 * a)) / 2.6;
          if (go.w < 0.) { /* A clump: it flies like a stone and is gone when it lands. */ vec3 p = from.xyz + go.xyz * a; p.y -= 4.9 * a * a; if (p.y < .02) return; vec4 m = viewMatrix * vec4(p, 1.); float R = max(-go.w, -m.z * .0011); m.xy += position.xy * R; gl_Position = projectionMatrix * m; u = position.xy; w = vec2(-1., r); return; }
          vec3 p = from.xyz + go.xyz * q; p.y -= 1.1 * a * a; p.y = max(p.y, .05); p.xz += wind * a * a * .18; vec4 m = viewMatrix * vec4(p, 1.); float R = go.w * (.35 + 1.5 * sqrt(t)); m.xy += position.xy * R; gl_Position = projectionMatrix * m;
          /* Where this corner is in the world, with its height taken from the ground there. */ at = p + (vec4(position.xy * R, 0., 0.) * viewMatrix).xyz; if (snowK.x > .5) at.y -= textureLod(tLie, ((p.xz - snowW.xy) / 2. + .5) / (snowW.zw / 2. + 2.), 0.).r;
          u = position.xy; w = vec2(smoothstep(0., .06, t) * (1. - t) * (1. - t) * smoothstep(1., 3.2, -m.z), r); }`,
      fragmentShader: `uniform vec3 sun, sky; uniform sampler2D tSnow; uniform vec4 snowR, snowK; varying vec2 u, w; varying vec3 at; float h(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.); } float n(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
        void main() { float d = 1. - dot(u, u); if (d <= 0.) discard; if (w.x < 0.) { gl_FragColor = vec4(sky * (.92 + .16 * u.y) + sun * .5 * max(0., u.y * .5 + .5), 1.);${FINISH} gl_FragColor.a = 1.; return; } vec2 q = u * 2.3 + w.y * 61.; float k = n(q) * .5 + n(q * 2.7) * .3 + n(q * 6.1) * .2, a = smoothstep(.10, .95, d * (.15 + 1.35 * k)) * w.x * .8; /* It thins out where it meets the snow, so no puff is cut off by a slope. */ a *= smoothstep(0., .55, at.y - (snowK.x > .5 ? textureLod(tSnow, (at.xz - snowR.xy) * snowR.zw, 0.).r : 0.)); if (a < .008) discard; float lit = .55 + .45 * clamp(u.y * .5 + k, 0., 1.); gl_FragColor = vec4(sky * (.80 + .34 * lit) + sun * lit * lit, 1.);${FINISH} gl_FragColor = vec4(gl_FragColor.rgb * a, a); }` }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; this.mesh.visible = false; this.mesh.raycast = () => {}; this.mesh.userData.moves = true; this.mesh.name = 'powder';
  }
  /** One puff from a point in the world, with its speed and its size in metres. */
  puff(x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number) { const i = this.next; this.next = (i + 1) % MANY; this.a.setXYZW(i, x, y, z, this.time); this.b.setXYZW(i, vx, vy, vz, size); for (const q of [this.a, this.b]) { q.addUpdateRange(i * 4, 4); q.needsUpdate = true; } this.until = 2; this.mesh.visible = true; }
  /** A handful of clumps from about there, thrown roughly that way. */ clumps(n: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, wide: number, spread: number) { const r = () => Math.random() - 0.5; for (; n > 0; n--) this.puff(x + r() * wide, y + r() * 0.2, z + r() * wide, vx + r() * spread, vy + r() * spread * 0.7, vz + r() * spread, -(0.01 + 0.03 * Math.random() ** 3)); }
  /** Puffs due by now at so many a second. */ due(rate: number, dt: number) { this.owed += rate * dt; const n = Math.min(6, Math.floor(this.owed)); this.owed -= n; if (this.owed > 1) this.owed = 0; return n; }
  update(dt: number) { this.time = (this.time + dt) % wrap; if ((this.until -= dt) <= 0) { this.mesh.visible = false; return; } const q = this.mesh.material.uniforms; q.now.value = this.time; q.wind.value.set(AIR.windX, AIR.windZ); q.sun.value.copy(LIGHT.sun).multiplyScalar(LIGHT.power * 0.15 * AIR.through); skyLight(q.sky.value, 1.12); }
}
