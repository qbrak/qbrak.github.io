import * as THREE from 'three';
import { BODIES, type BodyName, type CrowdAsset, type CrowdBody } from './asset.ts';
import { FRAMES, ZONE, type Clip } from './shape.ts';

/** What somebody wears and carries. Colours are CSS colours. */
export interface Outfit { top: string; legs: string; bag: string; hair: string; /** Multiplies the skin of the body: 1 leaves it, 0.7 is darker. */ skin: number; /** Where sleeves and trousers end: 0.45 above the elbow or the knee, 1 at the hand or the foot. */ sleeve: number; leg: number; pattern: Pattern; /** Loose or thick cloth, 0 to 1. */ loose: number; pack?: boolean; tote?: boolean; roller?: boolean; phone?: boolean; glasses?: boolean; cap?: boolean; vest?: boolean; /** Wands in both hands and ear defenders. */ gear?: boolean }
const PATTERNS = ['plain', 'stripes', 'checks', 'block', 'print'] as const; export type Pattern = (typeof PATTERNS)[number];
/** One person, ready to be drawn: `wide` and `tall` stretch the body a little. */
export interface Look { body: BodyName; bits: [number, number, number, number]; wide: number; tall: number }
const c0 = new THREE.Color(), rgb = (s: string) => c0.set(s).getHex(), flag = (b: boolean | undefined, i: number) => (b ? 1 << i : 0), four = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 15);
export function look(body: BodyName, o: Outfit, wide = 1, tall = 1): Look {
  return { body, wide, tall, bits: [
    (rgb(o.top) << 8 | flag(o.pack, 0) | flag(o.tote, 1) | flag(o.roller, 2) | flag(o.phone, 3) | flag(o.glasses, 4) | flag(o.cap, 5) | flag(o.vest, 6) | flag(o.gear, 7)) >>> 0, (rgb(o.legs) << 8 | four(o.sleeve) << 4 | four(o.leg)) >>> 0,
    (rgb(o.bag) << 8 | PATTERNS.indexOf(o.pattern)) >>> 0, (rgb(o.hair) << 8 | four((o.skin - 0.5) / 0.75) << 4 | four(o.loose)) >>> 0] };
}

const HEAD = (bones: number) => /* glsl */`
attribute vec4 boneAt, boneBy; attribute vec2 zone; attribute uvec4 looks; attribute vec3 pose; uniform highp sampler2D poses; flat varying vec3 cTop, cLegs, cBag, cHair; flat varying vec4 cut; varying vec3 cloth; varying float limb; flat varying int part;
mat4 bone(int b, int row) { b *= 3; return transpose(mat4(texelFetch(poses, ivec2(b, row), 0), texelFetch(poses, ivec2(b + 1, row), 0), texelFetch(poses, ivec2(b + 2, row), 0), vec4(0., 0., 0., 1.))); }
mat4 stand(int row) { return ${Array.from({ length: bones }, (_, i) => `bone(int(boneAt[${i}]), row) * (boneBy[${i}]${bones === 2 ? ' / max(boneBy[0] + boneBy[1], .01)' : ''})`).join(' + ')}; }
vec3 paint(uint c) { return pow(vec3(uvec3(c >> 24, c >> 16, c >> 8) & 255u) / 255., vec3(2.2)); }
bool shown(int z, uint f) { return z == ${ZONE.pack} ? (f & 1u) > 0u : z == ${ZONE.tote} ? (f & 2u) > 0u : z == ${ZONE.roller} || z == ${ZONE.pole} || z == ${ZONE.metal} ? (f & 4u) > 0u : z == ${ZONE.phone} ? (f & 8u) > 0u : z == ${ZONE.glasses} ? (f & 16u) > 0u : z == ${ZONE.cap} ? (f & 32u) > 0u : z == ${ZONE.vest} ? (f & 64u) > 0u : z == ${ZONE.wand} || z == ${ZONE.ears} ? (f & 128u) > 0u : true; }`;
/** Poses the corner. `objectNormal` and `transformed` are what three.js calls them. */
const POSE = /* glsl */`
  part = int(zone.x + .5); limb = zone.y / 255.; cloth = position; cut = vec4(float((looks.y >> 4) & 15u) / 15., float(looks.y & 15u) / 15., float((looks.w >> 4) & 15u) / 20. + .5, float(looks.z & 255u)); cTop = paint(looks.x); cLegs = paint(looks.y); cBag = paint(looks.z); cHair = paint(looks.w);
  mat4 how = pose.z > .001 ? stand(int(pose.x + .5)) * (1. - pose.z) + stand(int(pose.y + .5)) * pose.z : stand(int(pose.x + .5)); float puff = 0.;
  if (part == ${ZONE.top} || part == ${ZONE.legs}) { float at = part == ${ZONE.top} ? cut.x : cut.y; puff = limb > at && at < .99 ? -.007 * smoothstep(at, at + .06, limb) : .014 * float(looks.w & 15u) / 15. * (part == ${ZONE.top} ? 1. : .6); }`;
/** Teaches a material to draw the crowd. */
function teach(m: THREE.Material, b: CrowdBody, bones: 2 | 4, shade: boolean) {
  m.customProgramCacheKey = () => `crowd${bones}${shade}`; m.onBeforeCompile = s => {
    s.uniforms.poses = { value: b.bones }; s.uniforms.skinOf = { value: b.skin }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${HEAD(bones)}`);
    const move = `transformed = shown(part, looks.x) ? (how * vec4(position + normal * puff, 1.)).xyz : vec3(0., .9, 0.);`;
    if (!shade) { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE}\n${move}`); return; }
    s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${POSE}\nobjectNormal = mat3(how) * normal;`).replace('#include <skinning_vertex>', move);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 skinOf; flat varying vec3 cTop, cLegs, cBag, cHair; flat varying vec4 cut; varying vec3 cloth; varying float limb; flat varying int part; float dull = .85;`)
      .replace('#include <map_fragment>', /* glsl */`
      vec4 tx = texture2D(map, vMapUv); vec3 c = tx.rgb; vec3 tan_ = pow(vec3(cut.z), vec3(1., 1.2, 1.35));
      if (part == ${ZONE.top} || part == ${ZONE.legs}) {
        bool top = part == ${ZONE.top}; float at = top ? cut.x : cut.y; vec3 dye = top ? cTop : cLegs;
        if (top && cut.w > .5) { float w = fwidth(cloth.y) + .0005; vec3 pale = mix(vec3(.72), dye, .12);
          if (cut.w < 1.5) dye = mix(dye, pale, smoothstep(-w, w, abs(fract(cloth.y / .055) - .5) * .055 - .017) * (1. - smoothstep(.01, .03, w)) + .4 * smoothstep(.01, .03, w));
          else if (cut.w < 2.5) { vec2 q = abs(fract(cloth.yz / .062) - .5) * .062; float far = smoothstep(.008, .022, w); dye *= mix(mix(.55, 1., .5 * (smoothstep(-w, w, q.x - .015) + smoothstep(-w, w, q.y - .015))), .78, far); }
          else if (cut.w < 3.5) dye = cloth.y > .0 && limb < .02 && mod(floor(cloth.y * 3.3), 2.) > .5 ? pale : dye;
          else { vec2 q = cloth.zy / .045; q.x += .5 * mod(floor(q.y), 2.); float d = length(fract(q) - .5); dye = mix(dye, pale, (1. - smoothstep(.18, .30, d)) * (1. - smoothstep(.006, .016, w)) + .2 * smoothstep(.006, .016, w)); } }
        c = mix(c, c * 2. * dye, smoothstep(.65, .95, tx.a)); dull = .92; if (at < .99 && limb > at) { c = skinOf * tan_ * (.9 + .25 * tx.rgb); dull = .6; } else if (at < .99 && limb > at - .02) c *= .72; tx.a = 1.; }
      else if (part == ${ZONE.skin}) { c *= tan_; dull = .58; tx.a = 1.; } else if (part == ${ZONE.hair}) { c = c * 2. * cHair; dull = .62; } else if (part == ${ZONE.shoes}) { dull = .6; tx.a = 1.; } else if (part == ${ZONE.cap}) { c = c * 2. * cBag; tx.a = 1.; }
      else if (part == ${ZONE.pack} || part == ${ZONE.tote} || part == ${ZONE.roller}) { c = cBag * (.55 + .9 * limb); if (part == ${ZONE.roller}) { dull = .5; c *= .82 + .18 * step(.25, fract(cloth.z / .06)); } else c *= part == ${ZONE.pack} && limb > .45 ? 1. - .45 * (1. - smoothstep(.003, .006, abs(fract(cloth.y / .23) - .5) * .23)) : 1.; tx.a = 1.; }
      else if (part == ${ZONE.phone}) { c = limb > .5 ? vec3(.35, .5, .62) : vec3(.012); dull = .3; tx.a = 1.; } else if (part == ${ZONE.pole} || part == ${ZONE.metal}) { c = vec3(limb < .3 ? .015 : .42); dull = .45; tx.a = 1.; } else if (part == ${ZONE.wand}) { c = limb > .5 ? vec3(1., .16, .01) : vec3(.012); tx.a = 1.; } else if (part == ${ZONE.ears}) { c = limb > .4 ? vec3(.55, .03, .02) : vec3(.02); dull = .5; tx.a = 1.; } else { tx.a = part == ${ZONE.glasses} ? 1. : max(tx.a, .55); if (part == ${ZONE.glasses}) dull = .3; }
      diffuseColor.rgb = c; diffuseColor.a = tx.a;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dull;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\nif (part == ${ZONE.wand} && limb > .5) totalEmissiveRadiance += vec3(.55, .09, .01);`);
  }; return m;
}
/** Distances at which the second and the third shape take over, in metres on a phone's screen. */ const NEAR = 8.5, MID = 21, ROOM = 40;
interface Bin { mesh: THREE.InstancedMesh; looks: THREE.InstancedBufferAttribute; pose: THREE.InstancedBufferAttribute }
/** Draws many people, each at a place of their own in a movement of their own. Call `begin`, `add` for each one, then `end`. */
export class Crowd {
  readonly root = new THREE.Group(); /** The simplest shape that may be used, 0 to 2. */ least = 2; private bins = new Map<BodyName, Bin[]>(); private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private eye = new THREE.Vector3(); private lens = 1; private mats: THREE.Material[] = [];
  constructor(readonly asset: CrowdAsset, bodies: readonly BodyName[] = BODIES) {
    this.root.name = 'crowd'; this.root.userData.moves = true;
    for (const n of bodies) { const b = asset[n], mat = ([4, 2] as const).map(k => { const m = teach(new THREE.MeshStandardMaterial({ map: b.map, alphaTest: 0.5, side: THREE.DoubleSide }), b, k, true) as THREE.MeshStandardMaterial; m.userData.finish = 'keep'; return m; }), deep = teach(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), b, 2, false); this.mats.push(...mat, deep);
      this.bins.set(n, b.levels.map((g0, l) => { const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g0.attributes)) g.setAttribute(k, a); g.setIndex(g0.index); const looks = new THREE.InstancedBufferAttribute(new Uint32Array(ROOM * 4), 4), pose = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3); (looks as unknown as { gpuType: number }).gpuType = THREE.IntType; looks.setUsage(THREE.DynamicDrawUsage); pose.setUsage(THREE.DynamicDrawUsage); g.setAttribute('looks', looks).setAttribute('pose', pose);
        const mesh = new THREE.InstancedMesh(g, mat[l ? 1 : 0], ROOM); mesh.name = `${n}-${l}`; mesh.customDepthMaterial = deep; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.userData.moves = true; mesh.count = 0; mesh.visible = false; this.root.add(mesh); return { mesh, looks, pose }; })); }
  }
  begin(cam: THREE.PerspectiveCamera) { cam.getWorldPosition(this.eye); this.lens = Math.tan(cam.fov * Math.PI / 360) / Math.tan(31 * Math.PI / 180); for (const b of this.bins.values()) for (const q of b) q.mesh.count = 0; }
  /** Row in the table of poses for a place in a round, `t` from 0 to 1. */
  row(body: BodyName, clip: Clip, t = 0) { const c = this.asset[body].clips[clip]; if (!c) return 0; return c[0] + ((Math.floor(t * c[1]) % c[1]) + c[1]) % c[1]; }
  /** `a` and `b` are rows, `mix` how far it is from one to the other. */
  add(who: Look, x: number, y: number, z: number, yaw: number, a: number, b: number, mix: number) {
    const far = this.eye.distanceTo(this.p.set(x, y + 1, z)) * this.lens, l = far < NEAR ? 0 : Math.min(this.least, far < MID ? 1 : 2), bin = this.bins.get(who.body)![l], i = bin.mesh.count; if (i >= ROOM) return; this.p.y = y; bin.mesh.setMatrixAt(i, this.m.compose(this.p, this.q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yaw), this.s.set(who.wide, who.tall, who.wide))); bin.looks.setXYZW(i, ...who.bits); bin.pose.setXYZ(i, a, b, mix); bin.mesh.count++;
  }
  /** The same, for somebody in the middle of a round. */
  play(who: Look, x: number, y: number, z: number, yaw: number, clip: Clip, t: number) { const c = this.asset[who.body].clips[clip]?.[1] ?? 1, f = t * c; this.add(who, x, y, z, yaw, this.row(who.body, clip, t), this.row(who.body, clip, t + 1 / c), c > 1 ? f - Math.floor(f) : 0); }
  end() { for (const b of this.bins.values()) for (const q of b) { q.mesh.visible = q.mesh.count > 0; if (q.mesh.count) { q.mesh.instanceMatrix.needsUpdate = q.looks.needsUpdate = q.pose.needsUpdate = true; } } }
  dispose() { for (const b of this.bins.values()) for (const q of b) { q.mesh.geometry.dispose(); q.mesh.dispose(); } for (const m of this.mats) m.dispose(); this.root.removeFromParent(); }
}
export { FRAMES };
