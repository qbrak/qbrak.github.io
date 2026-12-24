import * as THREE from 'three';

/** Lit length of a wand, from the collar of its handle, metres. */
export const TUBE = { from: 0.093, to: 0.475, base: 0.0215, tip: 0.017 };
const BLEND = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
/** Two quads, each turned about its wand to face the camera: a tube with a hot middle, and the haze round it. Never thinner than a pixel or two, so it reads across a ramp. */
const TUBE_VS = `attribute vec2 corner; attribute float which; uniform vec3 ends[4]; varying vec2 vP; varying float vHalf, vHalo, vR;
#include <common>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
void main() {
  int w = int(which + .5) * 2; vec3 a = (modelViewMatrix * vec4(ends[w], 1.)).xyz, b = (modelViewMatrix * vec4(ends[w + 1], 1.)).xyz, c = (a + b) * .5, ray = normalize(c), d = b - a, flat3 = d - ray * dot(d, ray); float n = length(flat3);
  vec3 along = n > 1e-4 ? flat3 / n : normalize(cross(ray, vec3(1., 0., 0.))), side = cross(ray, along); float dist = length(c); vR = dist * .0014; vHalo = .17 + dist * .011; vHalf = n * .5;
  vec3 p = c + (corner.x > 0. ? d : -d) * .5 + (along * corner.x + side * corner.y) * vHalo; vP = vec2((vHalf + vHalo) * corner.x, vHalo * corner.y); vec4 mvPosition = vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #include <fog_vertex>
}`;
const TUBE_FS = `uniform vec3 tint; uniform float power, day; varying vec2 vP; varying float vHalf, vHalo, vR;
#include <common>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  float t = clamp((vP.x + vHalf) / max(vHalf * 2., 1e-4), 0., 1.), d = length(vec2(vP.x - clamp(vP.x, -vHalf, vHalf), vP.y)), r = max(mix(${TUBE.base}, ${TUBE.tip}, t), vR), x = d / r, core = 1. - smoothstep(.82, 1.08, x), hot = pow(max(0., 1. - x * x), 1.6);
  float s = r * 1.7, halo = 1. / (1. + d * d / (s * s)); halo *= pow(max(0., 1. - d / vHalo), 1.5);
  // The plastic is orange even when the lamp inside is off.
  vec3 body = tint * (.10 + power * (.95 + .5 * hot)) + vec3(1., .5, .12) * hot * power * .55; body = mix(body, tint * (.75 + .35 * hot), day); vec3 col = body * core + tint * halo * power * .36 * (1. - .85 * day) * (1. - core);
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float f = exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float f = 1. - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    // A lamp cuts through haze better than the ground does.
    col *= mix(sqrt(f), 1., .25);
  #endif
  gl_FragColor = vec4(col, core);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const POOL_VS = `varying vec3 vP;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  #include <logdepthbuf_vertex>
}`;
const POOL_FS = `uniform vec3 ends[4], tint; uniform float power, day; varying vec3 vP;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  float e = 0.; for (int i = 0; i < 4; i += 2) { vec3 m = (ends[i] + ends[i + 1]) * .5; float h = m.y + .12; vec2 q = vP.xz - m.xz; e += h / pow(dot(q, q) + h * h, 1.5); }
  // Feet block some of it.
  float r = length(vP.xz), fade = smoothstep(2.4, .9, r) * mix(.45, 1., smoothstep(.08, .4, r)); gl_FragColor = vec4(tint * power * (1. - .92 * day) * e * .034 * fade, 0.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
let tubes: THREE.BufferGeometry | null = null, disc: THREE.BufferGeometry | null = null;
export interface Lamps { tube: THREE.Mesh; pool: THREE.Mesh; /** Collar and tip of the right wand, then of the left, in the walker's frame. */ ends: THREE.Vector3[]; tint: THREE.Color; power: { value: number }; /** 0 at night, 1 in daylight. */ day: { value: number } }
const spare: Lamps[] = [];
/** A pair of lit wands and the light they throw on the ground: two draws. */
export function lamps(): Lamps {
  const old = spare.pop(); if (old) return old;
  if (!tubes) {
    tubes = new THREE.BufferGeometry();
    tubes.setAttribute('position', new THREE.Float32BufferAttribute(new Array(24).fill(0), 3))
      .setAttribute('corner', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1], 2))
      .setAttribute('which', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1)); tubes.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]); tubes.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 1.8);
    disc = new THREE.CircleGeometry(2.4, 24).rotateX(-Math.PI / 2);
  }
  const ends = [0, 1, 2, 3].map(() => new THREE.Vector3()), tint = new THREE.Color(), power = { value: 1 }, day = { value: 0 }, u = { ends: { value: ends }, tint: { value: tint }, power, day };
  const tube = new THREE.Mesh(tubes, new THREE.ShaderMaterial({ ...BLEND, side: THREE.DoubleSide, fog: true, vertexShader: TUBE_VS, fragmentShader: TUBE_FS, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u } })); tube.renderOrder = 6;
  const pool = new THREE.Mesh(disc!, new THREE.ShaderMaterial({ ...BLEND, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, vertexShader: POOL_VS, fragmentShader: POOL_FS, uniforms: u })); pool.position.y = 0.012; pool.renderOrder = 3;
  return { tube, pool, ends, tint, power, day };
}
export function giveBackLamps(l: Lamps) { spare.push(l); }
