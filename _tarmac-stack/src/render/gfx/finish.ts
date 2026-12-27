import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lamplit } from '../headlights.ts';
import { FRAME, FRAME_GLSL, MIRROR } from './frame.ts';
import { onQuality } from './quality.ts';
/**
 * What things are made of. Models keep using plain MeshStandardMaterial and may say what a part is with `material.userData.finish`;
 * `dress` then gives it gloss, reflections, hangar light and raindrops. 'keep' leaves the maker's own shader alone.
 */
export type Finish = 'paint' | 'glass' | 'metal' | 'rubber' | 'plain' | 'worn' | 'keep';
/** Gloss, metal, strength of reflections, share of mirrored light seen face on, and how well water stands on it. */
const LOOK: Record<Exclude<Finish, 'keep'>, [rough: number, metal: number, env: number, face: number, drops: number]> = {
  paint: [0.27, 0, 1.0, 0.045, 1], glass: [0.05, 0, 1.3, 0.07, 1], metal: [0.24, 0.95, 1.05, 0.04, 0.6], rubber: [0.88, 0, 0.45, 0.025, 0], plain: [0.72, 0, 0.7, 0.035, 0.35], /* Brushed-on paint of tow bars, chocks and hitches, knocked about for years. */ worn: [0.5, 0, 0.8, 0.04, 0.6],
};
const KINDS = Object.keys(LOOK) as (keyof typeof LOOK)[];
const guess = (m: THREE.MeshStandardMaterial): Finish => m.userData.finish ?? (m.metalness > 0.5 ? 'metal' : m.roughness >= 0.85 ? 'rubber' : m.roughness <= 0.41 ? 'paint' : 'plain');

/** Small helpers and drops. All of it is worked out from the place on the object, so it rides along and needs no pictures. */
const HELP = /* glsl */`
uniform mat3 normalMatrix;
float hash1(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hash3(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float noise1(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + 1.), f.x), f.y); }
/** One drop per cell at most: slope in xy, 1 inside in z. Many small, few large, outlines a little uneven. \`e\` is a pixel in cells. */
vec3 drop(vec2 p, float share, float e) { p += .14 * sin(p.yx * 2.3 + 1.7) + .05 * sin(p.yx * 6.1); vec2 i = floor(p), f = fract(p) - .5; vec3 h = hash3(i); if (h.z > share) return vec3(0.); float u = fract(h.z * 37.7), r = .13 + .29 * u * u; vec2 d = (f - (h.xy - .5) * (1. - 2.2 * r)) / r; float l = length(d), in_ = 1. - smoothstep(1. - min(e / r, .9), 1., l); return vec3(d * (.22 + .78 * l * l), 1.) * in_; }
/** Water creeping down a steep side: a heavy head with a thinning tail above it. */
vec3 run(vec2 p, float e) { float c = floor(p.x / .05); vec3 h = hash3(vec2(c, 7.)); if (h.z > rain * .6) return vec3(0.); float x = p.x - (c + .3 + .4 * h.x) * .05 + .004 * sin(p.y * 23. + h.y * 6.) + .002 * sin(p.y * 61.), y = fract(p.y / 1.3 + time * (.05 + .09 * h.x) + h.y), w = .0045 * (1. - y) * smoothstep(0., .006, y) * (1. + 1.2 * exp(-y * 60.)); float d = x / max(w, .0004), in_ = (1. - smoothstep(.7, 1. + e / max(w, .0004), abs(d))) * smoothstep(.75, .3, y); return vec3(clamp(d, -1., 1.) * .8, -.7 * exp(-y * 90.), 1.) * in_; }
`;
/** What the surface itself is like: colour, gloss, small tilts. Runs before the light. \`kind\` counts through KINDS. */
const SURFACE = (kind: string) => /* glsl */`
  float kind = ${kind}; /* Windows painted into a livery are glass too. */ if (kind < .5 && max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) < .032) kind = 1.; vec4 look_ = ${KINDS.map((k, i) => { const l = LOOK[k].slice(0, 4).map(v => v.toFixed(3)).join(); return i < KINDS.length - 1 ? `kind < ${i}.5 ? vec4(${l}) : ` : `vec4(${l})`; }).join('')}; faceOn = look_.w; envGain = look_.z;
  #ifndef USE_ROUGHNESSMAP
    roughnessFactor = look_.x;
  #endif
  #ifndef USE_METALNESSMAP
    metalnessFactor = look_.y;
  #endif
  // White aircraft paint gives back about four fifths of the light; more than that and it has no room left for shape.
  if (kind < .5) diffuseColor.rgb *= .8; else if (kind < 1.5) diffuseColor.rgb *= vec3(.8, 1., 1.08);
  #ifdef FINE
  // Some skins are wound inside out and drawn from both sides: take the side that is seen.
  #ifdef DOUBLE_SIDED
    float sideOf = faceDirection;
  #else
    const float sideOf = 1.;
  #endif
  { vec3 wide = max(abs(dFdx(fP)), abs(dFdy(fP))), out_ = fN * sideOf, side_ = abs(fN); float pix = max(wide.x, max(wide.y, wide.z)), spot = sqrt(length(dFdx(fP)) * length(dFdy(fP))), dry = wet * (1. - indoors(fW)), lowDust = 1. - smoothstep(.04, .55, fW.y), across = fP.y * 1.3 + fP.z;
    if (kind < .5) {
      // Skin pulled slightly between its frames bends the mirrored horizon.
      normal = normalize(normal + normalMatrix * vec3(cos(fP.x * 11.3 + sin(across * 3.1)), cos(fP.y * 9.7 + fP.x * 2.3), cos(fP.z * 10.1 - fP.x * 1.9)) * .007);
      // Air blows dirt aft: long faint streaks, most of them on the belly, and short tails behind every joint.
      float near_ = 1. - smoothstep(.012, .05, pix), belly = 1. - smoothstep(-1., -.1, out_.y), streak = mix(.5, noise1(vec2(fP.x * .45, across * 17.)), near_), c = -fP.x / .92, t = fract(c);
      float tail = smoothstep(0., .03, t) * exp(-t * 4.) * smoothstep(.55, .95, noise1(vec2(floor(c) * 17.3, across * 27.))) * near_, dirt = belly * (.10 + .16 * streak) + tail * (.10 + .22 * belly) + lowDust * (.10 + .35 * streak);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.46, .43, .39), min(dirt, .6)); roughnessFactor += dirt * .35 + .03 * streak; }
    else if (kind > 1.5 && kind < 2.5) {
      // Fine turning marks and a cloudy hand polish.
      float brush = mix(.5, noise1(vec2(fP.x * 170., across * 7.)), .6 * (1. - smoothstep(.0015, .004, pix))) + (noise1(vec2(fP.x * 46., across * 5.)) - .5) * .6 * (1. - smoothstep(.005, .015, pix)), cloud = noise1(vec2(fP.x * 5., across * 7.)); roughnessFactor += (brush - .5) * .16 + (cloud - .4) * .14 + lowDust * .12; diffuseColor.rgb *= .84 + .10 * brush + .12 * cloud; }
    else if (kind > 2.5 && kind < 3.5 && diffuseColor.g < .06) {
      // A tyre, axle along z: grooves round the tread, faint rings on the wall, dust where it meets the ground.
      float tread = smoothstep(.75, .35, side_.z), near_ = 1. - smoothstep(.002, .010, pix), g = abs(fract(fP.z / .034) - .5) * 2., groove = smoothstep(.78, .92, g) * tread * near_, ring = sin(length(fP.xy) * 420.) * (1. - tread) * near_, n = noise1(fP.xy * 23. + fP.z * 31.);
      diffuseColor.rgb = mix(diffuseColor.rgb * (1. + .25 * ring), vec3(.125, .118, .108), (tread * .22 + lowDust * .16) * (.35 + n) * (1. - .75 * dry)) * (1. - .75 * groove); roughnessFactor = mix(roughnessFactor + .1 * n, .55, dry * .8); }
    else if (kind > 4.5) {
      // Chipped down to primer and bare steel, scuffed along its length, faded where the sun gets at it.
      float near_ = 1. - smoothstep(.002, .009, pix), far_ = 1. - smoothstep(.02, .07, pix), patch_ = noise1(vec2(fP.x * 2.1 + 3., across * 9.)), chip = noise1(vec2(fP.x * 31., across * 45.)) * .62 + noise1(vec2(fP.x * 83., across * 95.)) * .38, bare = smoothstep(.0, .035, chip - .895 + .13 * patch_) * near_, rim = smoothstep(-.05, .0, chip - .895 + .13 * patch_) * near_ - bare;
      float scuff = smoothstep(.62, .95, noise1(vec2(fP.x * 5., across * 150.))) * near_ * patch_, dust_ = (.10 + .22 * max(out_.y, 0.) + .35 * lowDust) * (.4 + .9 * patch_) * mix(.7, 1., far_);
      diffuseColor.rgb = mix(diffuseColor.rgb * mix(.80, 1.02, patch_), vec3(.36, .33, .29), dust_ * .42 + scuff * .28); diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .35 * rim), mix(vec3(.17, .165, .16), vec3(.20, .095, .045), smoothstep(.45, .7, noise1(fP.xy * 31. + fP.z * 17.))), bare);
      roughnessFactor = mix(roughnessFactor + dust_ * .35 + scuff * .15, .42, bare * .6); metalnessFactor = bare * .35; roughnessFactor = mix(roughnessFactor, .3, dry * .5); diffuseColor.rgb *= 1. - .15 * dry; }
    else if (kind > 3.5) { roughnessFactor = mix(roughnessFactor, .5, dry * .6); diffuseColor.rgb *= 1. - .22 * dry; }
    #ifdef BEST
    { vec2 q = side_.y > .5 ? fP.xz : side_.z > side_.x ? fP.xy : fP.zy; float near_ = 1. - smoothstep(.0012, .005, pix); vec2 lift = vec2(0.); if (near_ > .01) {
      if (kind < .5) { // Sprayed paint is never a mirror up close: a skin like an orange's, wipe marks, and specks of dust and road salt low down.
        vec2 e = vec2(.35, 0.), o = q * 210.; float a = noise1(o), wipe = smoothstep(.72, .98, noise1(vec2(q.x * 19. + q.y * 7., q.y * 420. - q.x * 90.))) * noise1(q * 3.1), speck_ = smoothstep(.80, .93, noise1(q * 330.)) * (.25 + .75 * lowDust); lift = vec2(noise1(o + e) - a, noise1(o + e.yx) - a) * .045; roughnessFactor += .10 * wipe; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .31, .27), speck_ * .30 * near_); }
      else if (kind > 2.5 && kind < 3.5 && diffuseColor.g < .2) { // Tread cut across into blocks, and raised rings and lettering on the wall.
        float turn_ = atan(fP.y, fP.x), wall_ = smoothstep(.55, .85, side_.z), r = length(fP.xy), rib = floor(fP.z / .034 + .5), cut = step(r, .75) * smoothstep(.72, .90, abs(fract(turn_ * 9.55 + .5 * mod(rib, 2.) + fP.z * 5.) - .5) * 2.) * (1. - wall_); diffuseColor.rgb *= 1. - .6 * cut * near_; float word = step(.5, noise1(vec2(turn_ * 34., 3.))) * step(.45, noise1(vec2(turn_ * 6., 9.))) * step(.35, fract(r * 38.)) * step(fract(r * 19.), .5) * wall_ * step(r, .75); diffuseColor.rgb *= 1. + .55 * word * near_; }
      else if (kind > 3.5) { vec2 e = vec2(.4, 0.), o = q * 260.; float a = noise1(o); lift = vec2(noise1(o + e) - a, noise1(o + e.yx) - a) * .22; diffuseColor.rgb *= 1. + (a - .5) * .12 * near_; }
      normal = normalize(normal + normalMatrix * (side_.y > .5 ? vec3(lift.x, 0., lift.y) : side_.z > side_.x ? vec3(lift, 0.) : vec3(0., lift.y, lift.x)) * near_); } }
    #endif
    float hold = dry * (${KINDS.map((k, i) => (i < KINDS.length - 1 ? `kind < ${i}.5 ? ${LOOK[k][4].toFixed(2)} : ` : LOOK[k][4].toFixed(2))).join('')}) * smoothstep(-.45, .0, out_.y);
    if (hold > .02) {
      vec2 q = side_.y > .5 ? fP.xz : side_.z > side_.x ? fP.xy : fP.zy; float bend = length(max(abs(dFdx(fN)), abs(dFdy(fN)))) / max(pix, 1e-5);
      // Water gathers in loose patches and along sharp edges.
      float crowd = hold * clamp(.45 + .5 * noise1(q * 5.) + .35 * smoothstep(1.5, 8., bend), 0., .97), big = 1. - smoothstep(.24, .60, spot / .026), small_ = 1. - smoothstep(.20, .50, spot / .0105); vec3 b = vec3(0.);
      if (big > 0.) { b = drop(q / .026, crowd, spot / .026) * big; if (rain > .01 && side_.y < .75) { vec3 r = run(q, spot) * big; if (r.z > .02) b = r; } if (b.z < .02 && small_ > 0.) b = drop(q / .0105 + 7.3, crowd * .75, spot / .0105) * small_ * vec3(.8, .8, .9); }
      vec3 tilt = normalMatrix * (side_.y > .5 ? vec3(b.x, 0., b.y) : side_.z > side_.x ? vec3(b.xy, 0.) : vec3(0., b.y, b.x)); bead = b.z; glint = b.z * (1. - smoothstep(.10, .32, spot / .026)); beadN = normalize(normal + tilt * 1.25);
      // A drop is a lens: dark towards the light, bright where the light comes out on the far side.
      #if NUM_DIR_LIGHTS > 0
        diffuseColor.rgb *= clamp(1. - 1.35 * dot(tilt, directionalLights[0].direction) - .10 * bead, .35, 1.7);
      #endif
      // Too far off to see them one by one, they only take the edge off the gloss.
      roughnessFactor = mix(roughnessFactor + .10 * crowd * (1. - small_), .06, bead); }
  }
  #endif
  if (bead < .001) beadN = normal;`;
/** Hook the shared light into a standard material: lamps and white walls inside the hangar, tarmac seen in glossy undersides, drops when wet. `mixed` reads the kind from each corner. */
export function light<M extends THREE.MeshStandardMaterial>(m: M, kind: Finish, mixed = false): M {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey(), keep = kind === 'keep';
  m.onBeforeCompile = (p, r) => {
    before.call(m, p, r); Object.assign(p.uniforms, FRAME); const vary = `varying vec3 fW, fP, fN;${mixed ? ' varying float fK;' : ''}`;
    p.vertexShader = p.vertexShader.replace('#include <common>', `#include <common>\n${mixed ? 'attribute float kind; ' : ''}${vary}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      fP = position; fN = normal; { vec4 w = vec4(position, 1.);
      #ifdef USE_INSTANCING
        w = instanceMatrix * w;
      #endif
      fW = (modelMatrix * w).xyz; }${mixed ? ' fK = kind;' : ''}`);
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\n${vary}\n${FRAME_GLSL}${keep ? '' : HELP}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n float bead = 0., glint = 0., faceOn = .04, envGain = 1.; vec3 beadN = normal;${keep ? '' : SURFACE(mixed ? 'floor(fK + .5)' : `${KINDS.indexOf(kind as keyof typeof LOOK)}.`)}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${keep ? '' : '\n material.specularColor = vec3(faceOn); material.specularColorBlended = mix(vec3(faceOn), diffuseColor.rgb, metalnessFactor);'}`)
      // Direct light falls on the paint under a drop, mirrored light on the drop itself.
      .replace('#include <lights_fragment_maps>', `${keep ? '' : 'geometryNormal = beadN;'}\n#include <lights_fragment_maps>
      { float in_ = indoors(fW); vec3 wN = inverseTransformDirection(normal, viewMatrix), wR = inverseTransformDirection(reflect(-geometryViewDir, beadN), viewMatrix), turn = fwidth(wR); float rough = material.roughness, up = wR.y, soft = .012 + rough * .42;
        // Below the horizon a glossy surface shows the ramp, not the sky's own lower half: pale far away, darker underfoot and in the plane's own shade. Far hills draw a thin line between the two.
        vec3 ramp = groundGlow * (.42 + .45 * exp(min(up, 0.) * 5.)) * (1. - .45 * smoothstep(.3, .95, -up) * (1. - smoothstep(.6, 4., fW.y)));
        radiance *= envGain * (1. - .30 * (1. - smoothstep(.1, .4, rough)) * exp(-pow2((up - .015) / .035))); radiance = mix(ramp * envMapIntensity * envGain, radiance, smoothstep(-soft, soft * .6, up));
        #if NUM_DIR_LIGHTS > 0
          if (glint > .01) reflectedLight.directSpecular += directLight.color * pow(saturate(dot(beadN, normalize(directLight.direction + geometryViewDir))), 300.) * glint * 1.6;
        #endif
        if (in_ > .001) { vec3 soft_ = mix(vec3(.34,.34,.325), vec3(.82,.81,.78), wN.y * .5 + .5) + doorGlow * max(wN.z, 0.) * .25; soft_ *= .80 + .20 * clamp(fW.y / 3., 0., 1.);
          // Lamps are far brighter than anything they light, so they show even in white paint.
          // On a thin tube they pass from one pixel to the next, so there they are smeared to keep them from sparkling.
          float smear = min(rough * .6 + .9 * length(turn), 1.); vec3 room = hallAt(fW, wR, smear); room += max(room - 1., 0.) * 4. * (1. - smoothstep(.10, .32, smear)) * (1. - metalnessFactor);
          irradiance = mix(irradiance, vec3(0.), in_); iblIrradiance = mix(iblIrradiance, soft_ * PI, in_); radiance = mix(radiance, room * min(envGain, 1.), in_); } }`); lamplit(p, 'fW');
  };
  m.customProgramCacheKey = () => `${key}|light${mixed ? 'mixed' : kind}`; tuned.add(new WeakRef(m)); tune(m); return m;
}
/** Everything that was hooked, so that a new quality level reaches it. Held weakly: planes come and go with every job. */
const tuned = new Set<WeakRef<THREE.Material>>(); let fine = true, best = false;
function tune(m: THREE.Material) { const d = (m.defines ??= {}); if (fine === 'FINE' in d && best === 'BEST' in d) return; if (fine) d.FINE = ''; else delete d.FINE; if (best) d.BEST = ''; else delete d.BEST; m.needsUpdate = true; }
onQuality((_, s) => { fine = s.relief; best = s.best; for (const w of tuned) { const m = w.deref(); if (m) tune(m); else tuned.delete(w); } });

/** Dressed materials, and whether their maker had hooked a shader of his own into them. */
const made = new WeakMap<THREE.Material, boolean>();
const hooked = (m: THREE.Material) => made.get(m) ?? m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile;
const BLACK = 0.05, darken = (c: THREE.Color) => { const top = Math.max(c.r, c.g, c.b); if (top > BLACK) c.multiplyScalar(BLACK / top); return c; };
/** Give one material its finish. Safe to call twice. */
export function finish(m: THREE.Material) {
  const s = m as THREE.MeshStandardMaterial; if (!s.isMeshStandardMaterial || made.has(m)) return m; made.set(m, hooked(m)); const f = guess(s); s.userData.finish = f;
  if (f === 'keep') return light(s, f); const l = LOOK[f]; if (!s.roughnessMap) s.roughness = l[0]; if (!s.metalnessMap) s.metalness = l[1]; if (f === 'glass' && !s.map) darken(s.color); return light(s, f);
}
/** One material for all joined parts of any finish, for each `load` of snow. Shared by every model and kept for good, so new jobs build no new shaders. */
const joint = new Map<string, THREE.MeshStandardMaterial>(), owners = new WeakMap<object, number>(); let owner = 0;
function jointOf(m: THREE.MeshStandardMaterial, load?: object) { if (load && !owners.has(load)) owners.set(load, ++owner); const k = `${m.side}|${m.flatShading}|${load ? owners.get(load) : 0}`; let j = joint.get(k); if (!j) { j = new THREE.MeshStandardMaterial({ vertexColors: true, side: m.side, flatShading: m.flatShading }); made.set(j, false); joint.set(k, light(j, 'plain', true)); } return j; }

/** For a model in one mesh whose corners carry its colours: say by colour what each part is made of. Still one draw, now with gloss and reflections. Models with the same `load` share a material. */
export function tinted(q: THREE.Mesh, made: Record<string, Exclude<Finish, 'keep'>>, load?: object) {
  const g = q.geometry, c = g.attributes.color, t = new THREE.Color(); if (!g.attributes.kind) { const kind = new Float32Array(c.count), seen = new Map<string, number>(); for (let i = 0; i < c.count; i++) { const k = `${c.getX(i)}|${c.getY(i)}|${c.getZ(i)}`; let f = seen.get(k); if (f === undefined) seen.set(k, f = KINDS.indexOf(made['#' + t.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHexString()] ?? 'plain')); kind[i] = f; } g.setAttribute('kind', new THREE.BufferAttribute(kind, 1)); }
  q.material = jointOf(q.material as THREE.MeshStandardMaterial, load); q.layers.enable(MIRROR); return q;
}

/** Movers turn or hide by themselves and stay apart: `object.userData.moves`. */
const moves = (o: THREE.Object3D) => !!o.userData.moves;
/** Materials that carry more than a plain colour cannot be painted onto the corners; they are only joined with parts of the same material. */
const special = (m: THREE.MeshStandardMaterial) => !!(m.map || m.normalMap || m.bumpMap || m.emissiveMap || m.roughnessMap || m.metalnessMap || m.aoMap || m.lightMap || m.alphaMap || m.displacementMap || m.envMap || m.vertexColors || m.emissive.getHex() || m.alphaTest || m.polygonOffset || m.wireframe || !m.visible || !m.depthTest || !m.depthWrite || (m as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial || hooked(m));
const fill = (n: number, v: number[]) => { const a = new Float32Array(n * v.length); for (let i = 0; i < a.length; i++) a[i] = v[i % v.length]; return new THREE.BufferAttribute(a, v.length); };
/**
 * Dress a finished model and join the parts that never move against each other into one mesh, so that a plane of two hundred parts
 * costs a handful of draws. Each corner remembers its colour and finish. Works inside each moving part as well. What must stay apart:
 * `userData.moves` on anything that turns or shifts, finish 'keep' on a material whose colour changes. Hidden things stay apart by themselves.
 */
export function dress(root: THREE.Object3D, skip: (o: THREE.Object3D) => boolean = () => false, load?: object) {
  const work: THREE.Object3D[] = [root];
  while (work.length) {
    const top = work.pop()!, sets = new Map<string, { m: THREE.MeshStandardMaterial; own: boolean; list: THREE.BufferGeometry[]; from: THREE.Mesh[]; shadow: boolean; order: number }>(), gone: THREE.Mesh[] = []; top.updateWorldMatrix(true, true); const inv = top.matrixWorld.clone().invert(), mat = new THREE.Matrix4();
    const walk = (o: THREE.Object3D) => {
      if (o !== top && skip(o)) return; if (o !== top && (moves(o) || !o.visible)) { work.push(o); return; } for (const c of o.children) walk(c); const q = o as THREE.Mesh; if (!q.isMesh || (q as unknown as THREE.SkinnedMesh).isSkinnedMesh) return; q.layers.enable(MIRROR);
      if (Array.isArray(q.material)) { q.material.forEach(finish); return; } const m = q.material as THREE.MeshStandardMaterial, src = q.geometry; if (!m.isMeshStandardMaterial) return; const f = guess(m), own = special(m), odd = Object.keys(src.attributes).some(k => !/^(position|normal|uv|color)$/.test(k)) && own;
      if (m.transparent || f === 'keep' || q === top || odd || (q as unknown as THREE.InstancedMesh).isInstancedMesh || (q as unknown as THREE.BatchedMesh).isBatchedMesh || Object.keys(src.morphAttributes).length || src.drawRange.count !== Infinity) { finish(m); return; }
      const key = `${own ? m.uuid : ''}|${m.side}|${m.flatShading}|${q.castShadow}|${q.renderOrder}`; let s = sets.get(key); if (!s) sets.set(key, s = { m, own, list: [], from: [], shadow: q.castShadow, order: q.renderOrder });
      mat.multiplyMatrices(inv, q.matrixWorld); const g = src.index && !src.attributes.normal ? src.toNonIndexed() : src.clone(), n = g.attributes.position.count; if (!g.attributes.normal) g.computeVertexNormals(); if (!g.index) g.setIndex([...Array(n).keys()]); g.applyMatrix4(mat); if (mat.determinant() < 0) turnOver(g); g.clearGroups();
      const keep = own ? m.vertexColors ? /^(position|normal|uv|color)$/ : /^(position|normal|uv)$/ : /^(position|normal)$/; for (const k of Object.keys(g.attributes)) if (!keep.test(k)) g.deleteAttribute(k);
      if (own) { if (!g.attributes.uv) g.setAttribute('uv', fill(n, [0, 0])); if (m.vertexColors && !g.attributes.color) g.setAttribute('color', fill(n, [1, 1, 1])); }
      else { const c = m.color.clone(); if (f === 'glass') darken(c); g.setAttribute('color', fill(n, [c.r, c.g, c.b])); g.setAttribute('kind', fill(n, [KINDS.indexOf(f)])); }
      s.list.push(g); s.from.push(q);
    };
    walk(top);
    for (const s of sets.values()) {
      if (s.own) finish(s.m); const g = s.own && s.list.length === 1 ? null : mergeGeometries(s.list, false); s.list.forEach(q => q.dispose()); if (!g) { finish(s.m); continue; }
      const q = new THREE.Mesh(g, s.own ? s.m : jointOf(s.m, load)); q.castShadow = s.shadow; q.receiveShadow = true; q.renderOrder = s.order; q.layers.enable(MIRROR); q.name = s.own ? `joined ${guess(s.m)}` : 'joined'; gone.push(...s.from); top.add(q);
    }
    // Deepest first. A joined part that still carries something, a mover for example, leaves an empty holder in its place; groups the joining emptied go too.
    const depth = (o: THREE.Object3D) => { let n = 0; for (let p = o.parent; p; p = p.parent) n++; return n; }; for (const [o] of gone.map(o => [o, depth(o)] as const).sort((a, b) => b[1] - a[1])) {
      o.geometry.dispose(); let up = o.parent; if (o.children.length) { const h = new THREE.Group(); h.position.copy(o.position); h.quaternion.copy(o.quaternion); h.scale.copy(o.scale); h.name = o.name; h.add(...o.children); up?.add(h); } o.removeFromParent();
      while (up && up !== top && up.type === 'Group' && !up.children.length && !moves(up)) { const p: THREE.Object3D | null = up.parent; up.removeFromParent(); up = p; }
    }
  }
}
function turnOver(g: THREE.BufferGeometry) { const a = g.index!; for (let i = 0; i < a.count; i += 3) { const v = a.getX(i + 1); a.setX(i + 1, a.getX(i + 2)); a.setX(i + 2, v); } }
