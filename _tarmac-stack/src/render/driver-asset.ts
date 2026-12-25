import * as THREE from 'three';
import { isPhone } from './gfx/quality.ts';
import { LIGHT, LIGHT_AT } from './driver-light.ts';

/** One bone of the driver's rig. Bones have no rest rotation, so a bone's rotation is how far it has turned from rest. */
export interface RigBone { name: string; parent: number; head: [number, number, number]; tail: [number, number, number] }
interface Piece { P: number[]; N: number[]; U: number[]; J: number[]; W: number[]; I: number[]; M: Record<string, { i: number[]; p: number[]; n: number[] }> }
export interface DriverAsset { rig: RigBone[]; morphs: string[]; ears: number[][]; eyes: number[][]; top: number[]; geo: Record<string, THREE.BufferGeometry>; mat: Record<string, THREE.Material> }

/** Skin lets light bleed a little way past the edge of shade, red furthest. Cheap stand-in for light scattering under it. */
function soften(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = s => {
    const chunk = THREE.ShaderChunk.lights_physical_pars_fragment, at = chunk.indexOf('void RE_Direct_Physical'), from = 'reflectedLight.directDiffuse += irradiance *';
    // Only the matt part of the light bleeds. Highlights keep the plain falloff, or they flare along edges.
    if (at >= 0 && chunk.indexOf(from, at) > 0) s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', chunk.slice(0, at) + chunk.slice(at).replace(from, 'vec3 bleed = vec3(.34,.13,.07); reflectedLight.directDiffuse += saturate((vec3(dot(geometryNormal, directLight.direction)) + bleed) / (1. + bleed)) * directLight.color *'));
  };
  return m;
}
/** The lids shade the top of the eyeball. The shade stays put while the eye turns under it. */
function shadeEyes(m: THREE.MeshStandardMaterial, y: number) {
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLid;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvLid = position.y - ${y.toFixed(5)};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLid;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(.92,.88,.86), vec3(.45,.4,.38), smoothstep(.002, .0078, vLid));').replace('#include <opaque_fragment>', '// Catchlight: the low sun and sky, held by the wet surface whichever way he looks.\nvec3 hEye = normalize(normalize(vViewPosition) + normalize((viewMatrix * vec4(.35, .75, -.55, 0.)).xyz)); outgoingLight += vec3(1., .96, .9) * smoothstep(.9925, .9965, dot(normalize(vNormal), hEye)) * .9;\n#include <opaque_fragment>');
  };
  return m;
}

let asset: DriverAsset | null = null, loading: Promise<DriverAsset> | null = null;
/** Ready once `loadDriver` has resolved. */
export function driverAsset() { if (!asset) throw new Error('Call and await loadDriver() before making a driver'); return asset; }
/** Unpacks the driver and decodes his textures. Call once while the game loads; later calls return the same asset. */
export function loadDriver() { return (loading ??= unpack().catch(e => { loading = null; throw e; })); }

/** A phone never comes close enough to see the finest pores, so it keeps pictures of up to 1024 across: a quarter of the memory for the face. */
function small(im: HTMLImageElement): HTMLImageElement | HTMLCanvasElement {
  if (!isPhone() || im.naturalWidth <= 1024) return im; const c = document.createElement('canvas'), k = 1024 / im.naturalWidth; c.width = 1024; c.height = Math.round(im.naturalHeight * k); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); return c;
}
async function unpack(): Promise<DriverAsset> {
  /* A file of its own, so that a new version of the game does not make players fetch the driver again. */ const { BLOB, HEADER } = await import('./driver-data.ts');
  const h = JSON.parse(HEADER) as { rig: RigBone[]; morphs: string[]; ears: number[][]; eyes: number[][]; top: number[]; meshes: Record<string, Piece>; images: Record<string, number[]> };
  const s = atob(BLOB), raw = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) raw[i] = s.charCodeAt(i); const b = raw.buffer;
  const tex: Record<string, THREE.Texture> = {};
  await Promise.all(Object.entries(h.images).map(async ([k, [at, n]]) => {
    const url = URL.createObjectURL(new Blob([new Uint8Array(b, at, n)], { type: 'image/webp' })), im = new Image(); im.src = url; await im.decode(); URL.revokeObjectURL(url);
    const t = (tex[k] = new THREE.Texture(small(im))); t.colorSpace = /[NR]$/.test(k) ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
  }));
  const geo: Record<string, THREE.BufferGeometry> = {}, light = new Uint16Array(Uint8Array.from(atob(LIGHT), c => c.charCodeAt(0)).buffer);
  for (const [name, m] of Object.entries(h.meshes)) {
    const g = (geo[name] = new THREE.BufferGeometry()), n = m.P[1] / 3, pos = new Float32Array(n * 3), q = new Int16Array(b, m.P[0], n * 3); for (let i = 0; i < pos.length; i++) pos[i] = q[i] * 1.2 / 32767;
    const nor = new Float32Array(n * 3), qn = new Int8Array(b, m.N[0], n * 3); for (let i = 0; i < nor.length; i++) nor[i] = qn[i] / 127;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('normal', new THREE.BufferAttribute(nor, 3)).setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(b, m.U[0], n * 2), 2, true));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(b, m.J[0], n * 4), 4)).setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(b, m.W[0], n * 4), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, m.I[0], m.I[1]), 1));
    // The light triangle list goes behind the full one in the same index, so changing over only moves the range that is drawn.
    if (LIGHT_AT[name]) { const [from, count] = LIGHT_AT[name], full = m.I[1], both = new Uint16Array(full + count); both.set(new Uint16Array(b, m.I[0], full)); both.set(light.subarray(from, from + count), full); g.setIndex(new THREE.BufferAttribute(both, 1)); g.setDrawRange(0, full); g.userData.ranges = { full: [0, full], light: [full, count] }; }
    if (Object.keys(m.M).length) {
      const mp: THREE.BufferAttribute[] = [], mn: THREE.BufferAttribute[] = [];
      for (const k of h.morphs) { const p = new Float32Array(n * 3), o = new Float32Array(n * 3), d = m.M[k]; if (d) { const i = new Uint16Array(b, d.i[0], d.i[1]), dp = new Int16Array(b, d.p[0], d.p[1]), dn = new Int8Array(b, d.n[0], d.n[1]); for (let j = 0; j < i.length; j++) for (let c = 0; c < 3; c++) { p[i[j] * 3 + c] = dp[j * 3 + c] * 0.1 / 32767; o[i[j] * 3 + c] = dn[j * 3 + c] / 63; } } mp.push(new THREE.BufferAttribute(p, 3)); mn.push(new THREE.BufferAttribute(o, 3)); }
      g.morphAttributes.position = mp; g.morphAttributes.normal = mn; g.morphTargetsRelative = true;
    }
  }
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o), two = THREE.DoubleSide, bump = (v: number) => new THREE.Vector2(v, v);
  const mat = {
    skin: soften(std({ map: tex.skin, normalMap: tex.skinN, normalScale: bump(0.75), roughnessMap: tex.skinR, roughness: 1 })),
    eyes: shadeEyes(std({ map: tex.eyes, roughness: 0.06, envMapIntensity: 1.5 }), h.eyes[0][1]),
    teeth: std({ map: tex.teeth, roughness: 0.22 }), tongue: std({ map: tex.tongue, roughness: 0.4 }),
    brows: std({ map: tex.brows, roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), lashes: std({ map: tex.lashes, color: '#2a1c14', roughness: 0.9, transparent: true, depthWrite: false, side: two }),
    hair: std({ map: tex.hair, roughness: 0.72, alphaTest: 0.55, side: two }), wisps: std({ map: tex.hair, roughness: 0.72, transparent: true, depthWrite: false, side: two, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    clothes: std({ map: tex.clothes, normalMap: tex.clothesN, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.92, side: two }), shoes: std({ map: tex.shoes, roughness: 0.55 }),
    vest: std({ map: tex.vest, roughnessMap: tex.vestR, metalnessMap: tex.vestR, roughness: 1, metalness: 0.6, normalMap: null, alphaTest: 0.5, side: two }),
  };
  return (asset = { rig: h.rig, morphs: h.morphs, ears: h.ears, eyes: h.eyes, top: h.top, geo, mat });
}
