import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Grade } from './trucks.ts';

/** Overwing fuelling kit, in metres. Everything seen through the filler hole is drawn before the wing, then sealed with a depth-only disc,
 *  so a solid wing mesh under the filler never covers the inside of the tank. Draw order: well, tab, nozzle, fuel, stream, droplets, seal. */
const ORDER = { well: -30, solid: -28, fuel: -26, stream: -24, drops: -22, seal: -20 };
/** Clear opening. EI 1542 / GAMA: avgas at most 60 mm, turbine at least 75 mm, so that a 67 mm duckbill cannot enter an avgas filler. */
export const FILLER_RADIUS: Record<Grade, number> = { '100LL': 0.029, 'JET A': 0.04 };
/** How far the end of the spout sits below the plane of the hole. The spout leans with the body, so the tip is also aft and to the viewer's left. */
export const SPOUT_TIP = 0.036;
const TIP = { x: -0.016, z: 0.012, dx: -0.8, dz: 0.28 }; // tip offset, and drift of the stream per metre of fall
/** Tank fraction to depth of the surface under the skin, in metres: the last quarter gets nearly half of the travel. */
export function fuelDepth(level: number) {
  const l = Math.max(0, Math.min(1.05, level));
  return l < 0.75 ? 0.2 - (l / 0.75) * 0.1 : l < 1 ? 0.1 - ((l - 0.75) / 0.25) * 0.094 : 0.006 - ((l - 1) / 0.05) * 0.0092;
}
/** Where the cap rests when it is off: hole-frame x and z. */
const capRest = (R: number) => new THREE.Vector3(0.026, 0, 2 * R + 0.036);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- merged solids: one draw call, colour + roughness + metalness per vertex
export type Style = [color: string, roughness: number, metalness: number];
export const ALU: Style = ['#c9ccd0', 0.3, 0.92], STEEL: Style = ['#8d9196', 0.36, 0.9], BLACK: Style = ['#141518', 0.62, 0], RUBBER: Style = ['#101113', 0.9, 0], HOLE: Style = ['#050506', 0.95, 0];
export class Kit {
  private parts: THREE.BufferGeometry[] = [];
  add(g: THREE.BufferGeometry, s: Style, m?: THREE.Matrix4) {
    const n = g.attributes.position.count, c = new THREE.Color(s[0]), col = new Float32Array(n * 3), mr = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; mr[i * 2] = s[1]; mr[i * 2 + 1] = s[2]; }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    if (!g.index) g.setIndex(Array.from({ length: n }, (_, i) => i));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('mr', new THREE.BufferAttribute(mr, 2)); g.clearGroups(); g.morphAttributes = {};
    if (m) g.applyMatrix4(m); this.parts.push(g); return this;
  }
  mesh(mat: THREE.Material = kitMaterial()) { const g = mergeGeometries(this.parts)!; for (const p of this.parts) p.dispose(); this.parts = []; const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m; }
}
function kitMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 mr; varying vec2 vMr; varying vec3 vKit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMr = mr; vKit = position;');
    // Handling wear: broad, faint changes of gloss, or bare parts look like plastic.
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMr; varying vec3 vKit;')
      .replace('#include <roughnessmap_fragment>', 'float wear = sin(vKit.x*190.+sin(vKit.z*130.)*2.)*sin(vKit.y*170.+vKit.z*90.); float roughnessFactor = clamp(vMr.x + wear*0.05, 0.05, 1.); diffuseColor.rgb *= 1. + wear*0.05;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMr.y;');
  };
  m.customProgramCacheKey = () => 'fuelkit'; return m;
}
export const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1));
const basis = (x: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, o: THREE.Vector3) => new THREE.Matrix4().makeBasis(x, y, z).setPosition(o);
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 8, r1 = r) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r, d.length(), seg); g.applyMatrix4(new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); return g; };
export const lathe = (p: [number, number][], seg = 40) => new THREE.LatheGeometry(p.map(([r, y]) => new THREE.Vector2(r, y)), seg);
/** A bar of rectangular section between two points; `up` is the direction of its thickness. */
const bar = (a: THREE.Vector3, b: THREE.Vector3, w: number, t: number, up: THREE.Vector3) => { const d = b.clone().sub(a), L = d.length(); d.normalize(); const s = V().crossVectors(d, up).normalize(), u = V().crossVectors(s, d); const g = box(w, t, L); g.applyMatrix4(basis(s, u, d.negate(), a.clone().lerp(b, 0.5))); return g; };

/** One cross-section of a loft: centre, two axes, half sizes and squareness (2 round, more is boxier). */
interface Sec { c: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; a: number; b: number; n?: number }
function loftInto(secs: Sec[], seg: number, pos: Float32Array, o: number) {
  for (const s of secs) for (let i = 0; i <= seg; i++) {
    const t = ((i % seg) / seg) * Math.PI * 2, e = 2 / (s.n ?? 2), c = Math.cos(t), q = Math.sin(t), x = Math.sign(c) * Math.abs(c) ** e * s.a, y = Math.sign(q) * Math.abs(q) ** e * s.b;
    pos[o++] = s.c.x + s.u.x * x + s.v.x * y; pos[o++] = s.c.y + s.u.y * x + s.v.y * y; pos[o++] = s.c.z + s.u.z * x + s.v.z * y;
  }
  return o;
}
function loftIndex(rings: number, seg: number, base: number, idx: number[], ends = true) {
  const m = seg + 1; for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * m + i, c = a + m; idx.push(a, a + 1, c, c, a + 1, c + 1); }
  if (ends) for (let i = 1; i < seg - 1; i++) { idx.push(base, base + i + 1, base + i); const e = base + (rings - 1) * m; idx.push(e, e + i, e + i + 1); }
}
/** computeVertexNormals, with the two sides of each loft seam welded. `spans` lists first vertex, rings and segments. */
function weld(g: THREE.BufferGeometry, spans: [number, number, number][]) {
  g.computeVertexNormals(); const n = (g.attributes.normal as THREE.BufferAttribute).array as Float32Array;
  for (const [o, rings, seg] of spans) for (let j = 0; j < rings; j++) { const a = (o + j * (seg + 1)) * 3, b = a + seg * 3; let x = n[a] + n[b], y = n[a + 1] + n[b + 1], z = n[a + 2] + n[b + 2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; n[a] = n[b] = x; n[a + 1] = n[b + 1] = y; n[a + 2] = n[b + 2] = z; }
  g.attributes.normal.needsUpdate = true;
}
/** Right-handed u, v, along: u x v points along the path. */
function loft(secs: Sec[], seg = 18) {
  const pos = new Float32Array(secs.length * (seg + 1) * 3), idx: number[] = []; loftInto(secs, seg, pos, 0); loftIndex(secs.length, seg, 0, idx);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); weld(g, [[0, secs.length, seg]]); return g;
}
/** Sections along a smooth path with a fixed side axis. */
function along(points: THREE.Vector3[], side: THREE.Vector3, size: (t: number) => [number, number, number?], rings: number): Sec[] {
  const c = new THREE.CatmullRomCurve3(points, false, 'centripetal'), out: Sec[] = [];
  for (let i = 0; i <= rings; i++) { const t = i / rings, p = c.getPointAt(t), d = c.getTangentAt(t), v = V().crossVectors(d, side).normalize(), u = V().crossVectors(v, d).normalize(), [a, b, n] = size(t); out.push({ c: p, u, v, a, b, n }); }
  return out;
}
const table = (rows: number[][]) => (t: number) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < t) i++; const a = rows[i], b = rows[i + 1], k = clamp((t - a[0]) / Math.max(1e-6, b[0] - a[0])); return a.slice(1).map((q, j) => q + (b[j + 1] - q) * k); };

const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const FONT = '"Arial Narrow","Helvetica Neue",Arial,sans-serif';
function placard(grade: Grade, usable: number) {
  return canvas(1024, 576, g => {
    const av = grade === '100LL', bg = av ? '#b3121b' : '#0b0c0e';
    g.fillStyle = '#eceae4'; g.beginPath(); g.roundRect(0, 0, 1024, 576, 44); g.fill(); g.fillStyle = bg; g.beginPath(); g.roundRect(16, 16, 992, 544, 32); g.fill();
    g.fillStyle = '#f6f4ee'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const line = (s: string, y: number, size: number, w = 930) => { g.font = `800 ${size}px ${FONT}`; g.fillText(s, 512, y, w); };
    const cap = `CAP ${Math.round(usable * 10) / 10} US GAL`;
    if (av) { line('FUEL', 118, 100); line('100LL', 338, 250); line('MIN GRADE', 424, 74); line(cap, 526, 92); }
    else { line('JET A', 262, 262); line('TURBINE FUEL ONLY', 372, 98); line(cap, 500, 104); g.fillRect(70, 398, 884, 5); }
    // A few seasons of sun and boots.
    g.globalAlpha = 0.1; g.strokeStyle = '#fff'; for (let i = 0; i < 26; i++) { const x = (i * 397) % 1024, y = (i * 211) % 576; g.lineWidth = 1 + (i % 3); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 60 - ((i * 53) % 120), y + 18 - ((i * 29) % 40)); g.stroke(); }
  });
}
/** The skin around the filler: a screwed doubler panel in the wing colour with stencils, seams and handling marks. Canvas up is aft, right is the viewer's right. */
const SKIN = { w: 0.62, back: 0.3, front: 0.19 };
function skinTexture(paint: string, R: number) {
  const H = SKIN.back + SKIN.front, W = 1024, S = W / SKIN.w; return canvas(W, Math.round(H * S), g => {
    const X = (right: number) => (right + SKIN.w / 2) * S, Y = (aft: number) => (SKIN.back - aft) * S, L = (l: number) => l * S;
    g.fillStyle = paint; g.fillRect(0, 0, W, H * S); let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 60; i++) { const x = rnd() * W, y = rnd() * H * S, r = 40 + rnd() * 140, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(${rnd() > 0.5 ? '70,62,48' : '255,255,255'},${0.03 + rnd() * 0.03})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    // Old fuel stain running aft.
    { const q = g.createLinearGradient(0, Y(0), 0, Y(0.28)); q.addColorStop(0, 'rgba(92,84,66,.2)'); q.addColorStop(1, 'rgba(92,84,66,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(X(-R - 0.018), Y(0)); g.quadraticCurveTo(X(-R - 0.03), Y(0.18), X(-0.02), Y(0.29)); g.lineTo(X(0.03), Y(0.27)); g.quadraticCurveTo(X(R + 0.026), Y(0.12), X(R + 0.018), Y(0)); g.fill(); }
    const rivet = (x: number, y: number) => { g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); g.arc(X(x), Y(y), L(0.0027), 0, 7); g.fill(); g.strokeStyle = 'rgba(30,32,36,.36)'; g.lineWidth = 1.3; g.stroke(); };
    const seam = (y: number) => { g.fillStyle = 'rgba(24,26,30,.62)'; g.fillRect(0, Y(y), W, 2.2); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(0, Y(y) + 2.2, W, 1.4); };
    seam(0.215); seam(-0.135); for (let x = -0.3; x < 0.31; x += 0.0254) { rivet(x, 0.204); rivet(x, 0.226); rivet(x, -0.124); rivet(x, -0.146); } for (let y = -0.1; y < 0.19; y += 0.0254) { rivet(-0.26, y); rivet(0.26, y); }
    // Scuffs from caps and hoses.
    g.lineCap = 'round'; for (let i = 0; i < 34; i++) { const a = rnd() * 6.28, r = R + 0.02 + rnd() * 0.1, x = X(Math.cos(a) * r), y = Y(Math.sin(a) * r * 0.8), b = rnd() * 6.28, l = 8 + rnd() * 34; g.strokeStyle = `rgba(${rnd() > 0.4 ? '70,72,76' : '255,255,255'},${0.08 + rnd() * 0.14})`; g.lineWidth = 0.7 + rnd() * 1.3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(b) * l * 0.5 + 3, y + Math.sin(b) * l * 0.5 - 3, x + Math.cos(b) * l, y + Math.sin(b) * l); g.stroke(); }
    // Grounding jack: earth symbol and stencil, in front of the hole.
    const [jx, jy] = jack(R), px = X(jx), py = Y(jy); g.strokeStyle = g.fillStyle = '#16181b'; g.lineWidth = 3; g.textAlign = 'left'; g.font = `700 21px ${FONT}`; g.fillText('GROUND HERE', px + 58, py + 7);
    g.beginPath(); g.moveTo(px + 34, py - 16); g.lineTo(px + 34, py); g.moveTo(px + 20, py); g.lineTo(px + 48, py); g.moveTo(px + 25, py + 8); g.lineTo(px + 43, py + 8); g.moveTo(px + 30, py + 16); g.lineTo(px + 38, py + 16); g.stroke();
  });
}
/** Jack position: metres to the viewer's right, metres aft. */
const jack = (R: number): [number, number] => [-0.128, -R - 0.052];

// ---------------------------------------------------------------- liquid
const LIQUID: Record<Grade, { absorb: [number, number, number]; body: string; film: string }> = {
  '100LL': { absorb: [15, 5.2, 0.9], body: '#1b62d6', film: '#4a93dc' },
  'JET A': { absorb: [0.7, 1.9, 7.5], body: '#c9a94a', film: '#bfa86a' },
};
const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }`;
/** The dry tank, traced analytically from inside the hole: neck, floor with a stringer and rivets, spar and walls. Root frame. */
const TANK = /* glsl */`
uniform float uR; uniform vec3 uSun; const float NECK=.02, FLOOR=-.222;
vec3 floorCol(vec2 q){
  float light = .62*exp(-dot(q-vec2(-.05,0.),q-vec2(-.05,0.))*150.) + .05;
  vec3 c = vec3(.50,.51,.52)*(.9+.2*vn(q*vec2(60.,600.)));
  float s = q.x+.103; // stringer running spanwise
  float rib = smoothstep(.0085,.0075,abs(s)); c *= mix(1., 1.55-.6*smoothstep(-.008,.008,s), rib); c *= 1.-.75*smoothstep(.02,.0,s-.0082)*step(.0082,s);
  float w = q.y-.045; float web = smoothstep(.0045,.0035,abs(w)); c *= mix(1.,1.5,web); c *= 1.-.6*smoothstep(.016,0.,w-.004)*step(.004,w);
  vec2 rv = vec2(abs(s)-.0165, fract(q.y/.018)*.018-.009); c *= 1.-.55*smoothstep(.0034,.0024,length(rv));
  return c*light; }
vec3 tank(vec3 o, vec3 d){
  if(o.y > -NECK){ // still in the neck
    float a=dot(d.xz,d.xz), b=dot(o.xz,d.xz), c=dot(o.xz,o.xz)-uR*uR; float t = a<1e-6 ? 1e3 : (-b+sqrt(max(b*b-a*c,0.)))/a; vec3 p=o+d*t;
    if(p.y>-NECK){ float k=clamp(-p.y/NECK,0.,1.); vec3 n=vec3(-p.x,0.,-p.z)/uR; float l=.35+.65*max(dot(n,normalize(vec3(uSun.x,.0,uSun.z))),0.); vec3 m=mix(vec3(.62,.63,.65),vec3(.16,.17,.19),k*k)*l; m*=.85+.3*vn(vec2(atan(p.z,p.x)*9.,p.y*900.)); m*=1.-.75*smoothstep(.0016,.0,abs(p.y+NECK*.86)); return m; } }
  float tf=(FLOOR-o.y)/min(d.y,-1e-4), tx=((d.x<0.?-.26:.14)-o.x)/(abs(d.x)<1e-5?1e-5:d.x), tz=((d.z<0.?-.2:.2)-o.z)/(abs(d.z)<1e-5?1e-5:d.z);
  float t=min(tf,min(tx,tz)); vec3 p=o+d*t; if(t==tf) return floorCol(p.xz);
  return vec3(.40,.42,.40)*(.05+.32*smoothstep(-.03,FLOOR,p.y))*(t==tx?1.:.7); }`;
const VERT = /* glsl */`uniform float uDepth; varying vec3 vP; varying vec3 vCam; void main(){ vP = position + vec3(0.,-uDepth,0.); vCam = (inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(vP,1.); }`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const blend = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, transparent: false } as const; // blended, yet sorted with the opaque list
const FUEL = /* glsl */`
uniform float uTime,uFoam,uRipple,uDepth,uOver; uniform vec3 uAbs,uBody; varying vec3 vP; varying vec3 vCam;
${NOISE}${TANK}
float wave(vec2 q){ float r=length(q-vec2(-.016-.8*max(uDepth-.036,0.),.002+.28*max(uDepth-.036,0.))); float a=.00032+uRipple*.0011;
  float h = a*.8*(vn(q*48.+vec2(uTime*.5,-uTime*.32))+vn(q*48.-vec2(uTime*.41,uTime*.46)+9.)-1.);
  h += uRipple*.0006*sin(r*420.-uTime*17.)*exp(-r*22.); h += uRipple*.0011*(vn(q*130.+vec2(uTime*2.2,-uTime*1.9))-.5); return h; }
vec3 bubbles(vec2 q, float s){ vec2 g=q*s, i=floor(g), f=fract(g); float a=9., b=9.; vec2 v=vec2(0.); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 c=vec2(x,y); float h=h21(i+c), k=h21(i+c+31.7); vec2 o=c+.5+.38*vec2(sin(uTime*(.5+h)+h*6.3),cos(uTime*(.4+k)+k*6.3))-f; float d=length(o); if(d<a){ b=a; a=d; v=o; } else b=min(b,d); } return vec3(b-a, v); }
void main(){
  vec2 q=vP.xz; float r=length(q); if(uDepth>.0005 && length(mix(vCam,vP,vCam.y/(vCam.y-vP.y)).xz)>uR+.009) discard; if(uDepth<.001 && r>uR+.0035) discard;
  float e=.0012; float h0=wave(q); vec3 N=normalize(vec3(h0-wave(q+vec2(e,0.)), e, h0-wave(q+vec2(0.,e))));
  float inNeck = smoothstep(NECK+.004,NECK-.002,uDepth); float rim=smoothstep(uR-.0035,uR,r)*inNeck; // meniscus
  if(r>1e-4) N=normalize(N+vec3(-q.x/r,0.,-q.y/r)*rim*mix(.8,-1.1,uOver));
  vec3 I=normalize(vP-vCam); float ci=max(dot(-I,N),0.);
  vec3 T=refract(I,N,1./1.42); float path=(vP.y-FLOOR)/max(-T.y,.2);
  vec3 open=vec3(q.x,0.,q.y); float lit=uR*uR/(uR*uR+uDepth*uDepth*.22+max(r-uR*.6,0.)*max(r-uR*.6,0.)*1.6);
  vec3 bed=tank(vec3(vP.x,min(vP.y,-NECK-.001),vP.z),T); vec3 tr=exp(-uAbs*path);
  // Moving light net on the bottom of the tank.
  vec2 cq=(vP+T*path).xz; float ca=abs(vn(cq*55.+uTime*.7)-vn(cq*55.-uTime*.6+5.)); bed*=1.+.9*smoothstep(.22,.0,ca)*(.35+uRipple);
  vec3 col=bed*tr + uBody*(1.-exp(-path*7.))*(.10+.50*lit);
  // Reflection: the sky through the opening, or the dark underside of the skin.
  vec3 L=reflect(I,N); L.y=max(L.y,.03); vec2 hq=q+L.xz*(max(uDepth,0.)/L.y); float sky=smoothstep(uR*1.03,uR*.93,length(hq)); if(uDepth<.004) sky=1.;
  float F=.045+.955*pow(1.-ci,5.); vec3 skyc=mix(vec3(1.5,1.25,1.02),vec3(.62,.86,1.2),smoothstep(.1,.95,L.y))*1.7;
  float ringl=smoothstep(uR*1.16,uR*1.05,length(hq))*(1.-sky);
  col=mix(col, skyc*sky+vec3(.75)*ringl+vec3(.02), F*1.7);
  vec3 SL=normalize(uSun); vec2 sq=q+SL.xz*(max(uDepth,0.)/SL.y); float sv=smoothstep(uR,uR*.9,length(sq));
  col+=vec3(1.,.82,.58)*(pow(max(dot(L,SL),0.),260.)*9.+pow(max(dot(L,SL),0.),26.)*.22)*mix(.12,1.,sv);
  col*=1.-.55*smoothstep(uR-.0022,uR-.0006,r)*inNeck*(1.-uOver);
  // Foam: a raft of bubbles that thins towards clear liquid.
  float n=vn(q*70.+uTime*.35)*.6+vn(q*170.-uTime*.5)*.4; float cover=smoothstep(1.06-uFoam*1.12,1.16-uFoam*.95,n+.22*smoothstep(uR*.45,uR,r)*inNeck);
  if(cover>.003){ vec3 b=bubbles(q+.0016*vec2(vn(q*300.),vn(q*300.+7.)),250.), s=bubbles(q+3.,640.); float big=smoothstep(.45,.6,vn(q*110.+4.)), wall=smoothstep(.24,.0,b.x)*big, wl2=smoothstep(.34,.0,s.x); float hi=smoothstep(.17,.03,length(b.yz-vec2(.17,.12)));
    vec3 fc=mix(uBody*.45+.30, vec3(.95,.96,.96), .50+.34*wall+.26*wl2*(1.-.6*big)+.25*(vn(q*90.-uTime*.2)-.5))*(.34+.62*lit)+hi*big*.4; col=mix(col,fc,cover*(.62+.3*max(wall,wl2*.7))); }
  gl_FragColor=vec4(col, mix(.86,1.,max(cover,uOver)));${OUT}}`;
const discGeo = (r: number, seg = 40, rings = 1) => { const g = new THREE.RingGeometry(0.0001, r, seg, rings); g.rotateX(-Math.PI / 2); return g; };

export class FillerMesh {
  readonly root = new THREE.Group(); private R: number; private grade: Grade; private _open = -1; private spill = 0; private target = 0;
  private cap = new THREE.Group(); private tab: THREE.Mesh; private chain: THREE.InstancedMesh; private seal: THREE.Mesh; private fuel: THREE.Mesh; private film: THREE.Mesh;
  private uFuel: Record<string, THREE.IUniform>; private uFilm = { uAmt: { value: 0 }, uTime: { value: 0 }, uFilm: { value: new THREE.Color() }, uR: { value: 0 } }; private trash: { dispose(): void }[] = [];
  private pts = [V(), V(), V(), V(), V()]; private curve = new THREE.CatmullRomCurve3(this.pts, false, 'centripetal'); private m4 = new THREE.Matrix4(); private p = V();
  constructor(o: { placard: Grade; usable: number; tab?: number; paint: string }) {
    this.grade = o.placard; const R = this.R = FILLER_RADIUS[o.placard], root = this.root, keep = <T extends { dispose(): void }>(t: T) => { this.trash.push(t); return t; };
    // Skin patch with the hole cut out of it. Shape axes: x to the viewer's right (-Z), y aft (-X).
    const flat = basis(V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0), V());
    const sh = new THREE.Shape(), w = SKIN.w / 2; sh.moveTo(-w, -SKIN.front); sh.lineTo(w, -SKIN.front); sh.lineTo(w, SKIN.back); sh.lineTo(-w, SKIN.back); sh.closePath(); const hole = new THREE.Path(); hole.absarc(0, 0, R + 0.011, 0, Math.PI * 2, true); sh.holes.push(hole);
    const sg = new THREE.ShapeGeometry(sh, 40), uv = sg.attributes.uv as THREE.BufferAttribute, sp = sg.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (sp.getX(i) + w) / SKIN.w, (sp.getY(i) + SKIN.front) / (SKIN.back + SKIN.front)); sg.applyMatrix4(flat);
    const skin = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: keep(skinTexture(o.paint, R)), roughness: 0.36, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); skin.position.y = 0.0006; skin.receiveShadow = true; root.add(skin);
    const pg = new THREE.PlaneGeometry(0.16, 0.09); pg.applyMatrix4(flat); const pl = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ map: keep(placard(o.placard, o.usable)), roughness: 0.34, transparent: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    pl.position.set(-R - 0.068, 0.0011, 0.082); pl.receiveShadow = true; pl.renderOrder = 1; root.add(pl);
    // Adapter ring: bare metal with a seat, screws, the rubber bed it is sealed on, and the ground jack.
    const k = new Kit(), O = R + 0.017;
    k.add(lathe([[O + 0.0022, 0.0006], [O + 0.0018, 0.0014], [O, 0.0016]], 56), RUBBER).add(lathe([[O, 0.0014], [O - 0.0004, 0.0023], [O - 0.001, 0.0026], [R + 0.0052, 0.0026], [R + 0.0046, 0.0022], [R + 0.0044, -0.0004], [R + 0.0012, -0.0012], [R, -0.002], [R, -0.012]], 56), ALU);
    k.add(lathe([[R + 0.0046, -0.0002], [R + 0.0032, 0.0003], [R + 0.0012, -0.0009]], 48), RUBBER);
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4, x = Math.cos(a) * (R + 0.0112), z = Math.sin(a) * (R + 0.0112), q = i * 1.7; k.add(new THREE.CylinderGeometry(0.0034, 0.0034, 0.0008, 14), STEEL, at(x, 0.0027, z)); for (const r of [0, Math.PI / 2]) k.add(box(0.0042, 0.0004, 0.0009), HOLE, at(x, 0.00312, z, 0, q + r)); }
    const [jr, ja] = jack(R); k.add(lathe([[0.0085, 0.0006], [0.008, 0.0024], [0.0044, 0.003], [0.0036, 0.0022], [0.0036, 0.001], [0.0001, 0.001]], 22), ['#c08a3e', 0.34, 0.9], at(-ja, 0, -jr)); k.add(discGeo(0.0036, 14), HOLE, at(-ja, 0.0012, -jr));
    root.add(k.mesh());
    // The well, the anti-siphon tab, the fuel, and the seal that stops the wing being drawn over the hole.
    const wellU = { uR: { value: R }, uSun: { value: V(-75, 62, -50).normalize() }, uDepth: { value: 0 } };
    const well = new THREE.Mesh(discGeo(R + 0.0008, 48), new THREE.ShaderMaterial({ uniforms: wellU, vertexShader: VERT, fragmentShader: `varying vec3 vP; varying vec3 vCam;${NOISE}${TANK} void main(){ gl_FragColor=vec4(tank(vP,normalize(vP-vCam)),1.);${OUT}}`, depthWrite: false })); well.renderOrder = ORDER.well; root.add(well);
    if (o.tab) { const d = fuelDepth(o.tab), z = 0.011, x = -R * 0.4 - d * 0.56, a = V(-R + 0.003, -0.012, z), b = V(x - 0.006, -d, z), t = new Kit().add(bar(a, b, 0.009, 0.0016, V(1, 0, 0)), ['#4f5357', 0.45, 0.5]).add(box(0.026, 0.0018, 0.019), ['#777c80', 0.4, 0.5], at(x + 0.006, -d, z)).mesh(); t.renderOrder = ORDER.solid; t.castShadow = false; root.add(t); }
    this.uFuel = { ...wellU, uDepth: { value: 0.2 }, uTime: { value: 0 }, uFoam: { value: 0 }, uRipple: { value: 0 }, uOver: { value: 0 }, uAbs: { value: V() }, uBody: { value: new THREE.Color() } };
    this.fuel = new THREE.Mesh(discGeo(0.24, 40), new THREE.ShaderMaterial({ uniforms: this.uFuel, vertexShader: VERT, fragmentShader: FUEL, ...blend })); this.fuel.renderOrder = ORDER.fuel; this.fuel.frustumCulled = false; root.add(this.fuel);
    this.seal = new THREE.Mesh(discGeo(R + 0.012, 40), new THREE.MeshBasicMaterial({ colorWrite: false })); this.seal.position.y = 0.0005; this.seal.renderOrder = ORDER.seal; root.add(this.seal);
    this.film = this.makeFilm(); root.add(this.film);
    // Cap: flush head with an engraved face, plug with an O-ring, and a latch tab that lies in a recess.
    const C = R + 0.0042, c = new Kit().add(lathe([[0.0001, -0.0215], [R * 0.62, -0.0215], [R * 0.66, -0.0205], [R * 0.66, -0.016], [R - 0.0035, -0.0155], [R - 0.0022, -0.0145], [R - 0.0022, -0.0028], [C - 0.0014, -0.0024], [C, -0.0012], [C, 0.0012], [C - 0.0012, 0.0024]], 48), ALU);
    { const t = new THREE.TorusGeometry(R - 0.0024, 0.0019, 8, 40); t.rotateX(Math.PI / 2); c.add(t, ['#7a2a1c', 0.55, 0], at(0, -0.0092, 0)); } c.add(box(R * 1.5, 0.004, 0.011), STEEL, at(0, -0.0195, 0));
    this.cap.add(c.mesh());
    const fg = discGeo(C - 0.0011, 48); const fu = fg.attributes.uv as THREE.BufferAttribute, fp = fg.attributes.position; for (let i = 0; i < fu.count; i++) fu.setXY(i, 0.5 - fp.getZ(i) / (2 * C), 0.5 - fp.getX(i) / (2 * C));
    const face = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: keep(this.capFace()), roughness: 0.34, metalness: 0.85 })); face.position.y = 0.0024; face.receiveShadow = true; this.cap.add(face);
    // Half-moon latch tab, hinged across the middle, free edge towards the viewer.
    const tr = C * 0.66, ts = new THREE.Shape(); ts.moveTo(-tr, 0); ts.absarc(0, 0, tr, Math.PI, Math.PI * 2, false); ts.closePath(); const finger = new THREE.Path(); finger.absellipse(0, -tr * 0.67, tr * 0.36, tr * 0.14, 0, Math.PI * 2, true); ts.holes.push(finger);
    const tg = new THREE.ExtrudeGeometry(ts, { depth: 0.0018, bevelEnabled: true, bevelSize: 0.0005, bevelThickness: 0.0005, bevelSegments: 2, curveSegments: 18 }); tg.applyMatrix4(flat);
    this.tab = new Kit().add(tg, ['#dfe1e4', 0.24, 0.95]).add(rod(V(0, 0.0008, -tr * 0.93), V(0, 0.0008, tr * 0.93), 0.0021, 10), STEEL).mesh(); this.tab.position.y = 0.0026; this.cap.add(this.tab); root.add(this.cap);
    this.chain = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.00155, 1), new THREE.MeshStandardMaterial({ color: '#c3c6ca', roughness: 0.28, metalness: 0.95 }), 46); this.chain.castShadow = true; this.chain.frustumCulled = false; root.add(this.chain);
    root.traverse(q => { if (q instanceof THREE.Mesh) { keep(q.geometry); keep(q.material as THREE.Material); } });
    this.open = 0; this.setFuel(0, o.placard, 0, 0); this.setSpill(0, o.placard);
  }
  private capFace() {
    return canvas(512, 512, g => {
      g.fillStyle = '#c6c9cd'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(${i % 2 ? '255,255,255' : '40,44,50'},${0.05 + ((i * 37) % 10) / 160})`; g.lineWidth = 1.4; g.beginPath(); g.arc(256, 256, 4 + i * 2.8, 0, 7); g.stroke(); }
      g.fillStyle = 'rgba(16,18,22,.86)'; g.beginPath(); g.arc(256, 256, 180, -0.06, Math.PI + 0.06); g.fill(); g.strokeStyle = 'rgba(20,22,26,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(256, 256, 246, 0, 7); g.stroke();
      g.fillStyle = this.grade === '100LL' ? '#b3121b' : '#101114'; g.textAlign = 'center'; g.font = `800 ${this.grade === '100LL' ? 92 : 88}px ${FONT}`; g.fillText(this.grade, 256, 206); g.fillStyle = '#23262b'; g.font = `700 36px ${FONT}`; g.fillText('FUEL', 256, 108); g.fillText('LIFT TO OPEN', 256, 482);
    });
  }
  private makeFilm() {
    const W = 0.44, L = 0.62, g = new THREE.PlaneGeometry(W, L, 1, 1); g.translate(0, L / 2 - 0.1, 0); g.applyMatrix4(basis(V(0, 0, -1), V(-1, 0, 0), V(0, 1, 0), V()));
    const m = new THREE.MeshStandardMaterial({ roughness: 0.06, transparent: true, premultipliedAlpha: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    this.uFilm.uR.value = this.R;
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.uFilm); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = vec2(-position.z, -position.x);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vQ; uniform float uAmt,uTime,uR; uniform vec3 uFilm;${NOISE}
// Thickness of the sheet: a pool round the ring that runs aft in tongues. q.x is to the viewer's right, q.y aft.
float film(vec2 q){ float g=sqrt(uAmt), rr=uR+.012+.055*g/(1.+.35*g); float wob=(vn(q*26.+3.)-.5)*.024+(vn(q*75.)-.5)*.005;
  float d=length(q*vec2(1.,1.1))-rr; float len=.40*g; float along=clamp(q.y/max(len,.001),0.,1.);
  for(int i=0;i<3;i++){ float fi=float(i); float cx=(fi-1.)*.026+.009*sin(q.y*(22.+fi*7.)+fi*2.); float l=len*(1.-.24*abs(fi-.7)); float wd=(.024+.012*fi*(2.-fi))*smoothstep(0.,.6,g); vec2 c=vec2(q.x-cx*(1.+along), q.y-clamp(q.y,0.,l)); float t=length(c)-wd; float k=.045; float h=clamp(.5+.5*(d-t)/k,0.,1.); d=mix(d,t,h)-k*h*(1.-h); }
  return -(d+wob); }`)
        .replace('#include <normal_fragment_maps>', `float hT=film(vQ); float cover=smoothstep(0.,.0014,hT)*step(uR+.0045,length(vQ))*smoothstep(0.,.02,uAmt); if(cover<.004) discard;
{ float e=.0012; float s0=smoothstep(0.,.013,hT), sx=smoothstep(0.,.013,film(vQ+vec2(e,0.))), sy=smoothstep(0.,.013,film(vQ+vec2(0.,e))); vec2 gr=vec2(sx-s0,sy-s0)*.0024/e;
 float fl=uTime*.10; vec2 rp=vec2(vn(vQ*62.+vec2(0.,-fl*62.))-vn(vQ*62.+vec2(.6,-fl*62.)), vn(vQ*62.+vec2(3.,-fl*62.))-vn(vQ*62.+vec2(3.,.6-fl*62.)))*.05;
 vec2 t=gr+rp; normal=normalize(mat3(viewMatrix)*normalize(vec3(t.y,1.,t.x))); }`)
        .replace('#include <opaque_fragment>', `float edge=smoothstep(.0065,.0006,hT); float al=cover*(.16+.17*smoothstep(0.,.03,hT)+.20*edge); vec3 body=uFilm*(1.-.75*edge);
outgoingLight=body*(totalDiffuse*.5+.02)*al+totalSpecular*cover*.8; diffuseColor.a=al;\n#include <opaque_fragment>`).replace('#include <premultiplied_alpha_fragment>', '');
    };
    const f = new THREE.Mesh(g, m); f.position.y = 0.0029; f.renderOrder = 2; f.receiveShadow = true; f.visible = false; return f;
  }
  get open() { return this._open; }
  set open(v: number) {
    v = clamp(v); if (v === this._open) return; this._open = v; const R = this.R, rest = capRest(R);
    const flip = smooth(0, 0.25, v), lift = smooth(0.2, 0.55, v), go = smooth(0.42, 0.9, v), down = smooth(0.78, 1, v);
    this.tab.rotation.z = flip * (1.75 - 1.05 * down);
    this.cap.position.set(rest.x * go, 0.0002 + lift * 0.075 * (1 - down) + down * 0.0226, rest.z * go); this.cap.rotation.set(0.5 * Math.sin(Math.PI * smooth(0.3, 1, v)) + 0.05 * down, 0.55 * go, -0.35 * Math.sin(Math.PI * smooth(0.35, 0.95, v)) - 0.05 * down);
    this.cap.updateMatrix(); this.chain.visible = v > 0.24; if (!this.chain.visible) return;
    // Bead chain: neck wall, over the ring, a lazy loop on the skin, and the bottom of the plug.
    const P = this.pts, a = 0.62; P[0].set(Math.sin(a) * R * 0.97, -0.012, Math.cos(a) * R * 0.97); P[1].set(Math.sin(a) * (R + 0.006), 0.0045, Math.cos(a) * (R + 0.006)); P[4].set(R * 0.45, -0.019, -R * 0.2).applyMatrix4(this.cap.matrix);
    P[2].copy(P[1]).lerp(P[4], 0.4); P[3].copy(P[1]).lerp(P[4], 0.75); P[2].x += 0.03 * go; P[3].x += 0.034 * go; P[2].y = THREE.MathUtils.lerp(P[2].y - 0.012, 0.0028, down); P[3].y = THREE.MathUtils.lerp(P[3].y - 0.012, 0.0028, down); if (go < 0.2) P[2].y = Math.max(P[2].y, 0.006); P[4].y = Math.max(P[4].y, 0.0028);
    this.curve.updateArcLengths(); const n = this.chain.count; for (let i = 0; i < n; i++) { this.curve.getPointAt(i / (n - 1), this.p); if (Math.hypot(this.p.x, this.p.z) > R + 0.017) this.p.y = Math.max(this.p.y, 0.0022); this.chain.setMatrixAt(i, this.m4.makeTranslation(this.p)); } this.chain.instanceMatrix.needsUpdate = true;
  }
  setFuel(level: number, grade: Grade, foam: number, ripple: number) {
    const u = this.uFuel, q = LIQUID[grade], d = fuelDepth(level); u.uDepth.value = d; u.uOver.value = smooth(0.0015, -0.0015, d); u.uFoam.value = clamp(foam); u.uRipple.value = clamp(ripple); (u.uAbs.value as THREE.Vector3).fromArray(q.absorb); (u.uBody.value as THREE.Color).set(q.body); this.fuel.visible = level > 0.004;
  }
  setSpill(litres: number, grade: Grade) { this.target = Math.max(0, litres); this.uFilm.uFilm.value.set(LIQUID[grade].film); if (this.target < this.spill) this.spill = this.target; this.pour(0); }
  private pour(dt: number) { this.spill += (this.target - this.spill) * (dt ? 1 - Math.exp(-dt * 2.2) : 0); this.uFilm.uAmt.value = this.spill; this.film.visible = this.target > 0.001; }
  update(dt: number, time: number) { this.uFuel.uTime.value = time % 1000; this.uFilm.uTime.value = time % 1000; if (this.target !== this.spill) this.pour(dt); }
  dispose() { for (const t of this.trash) t.dispose(); this.chain.dispose(); this.root.removeFromParent(); }
}

// ---------------------------------------------------------------- nozzle and glove
/** Grip frame: t along the handle towards the spout (thumb side), f the way the fingers reach, p from the back of the hand to the palm. */
const A = V(0.62, 0.27, -0.74).normalize(), T = A.clone().negate(), PALM = V(-0.36, -0.93, 0.1), F = V().crossVectors(PALM, T).normalize(), P = V().crossVectors(T, F).normalize();
const ELBOW = V(0.034, 0.1, -0.034), GRIP = ELBOW.clone().addScaledVector(A, 0.108);
const g3 = (t: number, f: number, p: number, o = V()) => o.copy(GRIP).addScaledVector(T, t).addScaledVector(F, f).addScaledVector(P, p);
const FINGERS = [{ t: 0.0335, f: 0.012, k: 0.94, r: 0.0102, lag: 0 }, { t: 0.0115, f: 0.0165, k: 1.03, r: 0.0106, lag: 0.02 }, { t: -0.011, f: 0.013, k: 0.97, r: 0.0101, lag: 0.05 }, { t: -0.0325, f: 0.004, k: 0.8, r: 0.0091, lag: 0.08 }];
const FR = 20, FS = 14, HS = 24;
class Glove {
  readonly mesh: THREE.Mesh; private pos: Float32Array; private spans: [number, number, number][] = []; private pts = [V(), V(), V(), V(), V(), V()]; private curve = new THREE.CatmullRomCurve3(this.pts, false, 'centripetal', 0.5); private secs: Sec[] = Array.from({ length: FR + 1 }, () => ({ c: V(), u: V(), v: V(), a: 0, b: 0 })); private d = V();
  constructor() {
    const idx: number[] = [], info: number[] = [], uv: number[] = [], stat: { s: Sec[]; seg: number; kind: (j: number, i: number) => number[] }[] = [];
    // kind: [coating 0..1 threshold field, part: 0 glove, 1 cuff, 2 hem, 3 sleeve, 4 reflective band]
    const arm = V(0.66, 0.42, -0.5).normalize(), wr = g3(-0.012, -0.082, -0.03), aw = V().crossVectors(P, arm).normalize(), ap = V().crossVectors(arm, aw).normalize(), nF = F.clone().negate();
    const row = (t: number, f: number, p: number, a: number, b: number, n: number): Sec => ({ c: g3(t, f, p), u: V().crossVectors(P, nF).normalize(), v: P, a, b, n });
    const hand = [row(0, 0.0155, -0.0265, 0.030, 0.003, 2), row(0, 0.0135, -0.0275, 0.0375, 0.0066, 2.3), row(0, 0.007, -0.0298, 0.0415, 0.0094, 2.4), row(0, -0.003, -0.0322, 0.0432, 0.0120, 2.4), row(0.0005, -0.016, -0.0340, 0.0425, 0.0140, 2.3), row(0.001, -0.031, -0.0347, 0.0400, 0.0156, 2.2), row(0, -0.048, -0.0342, 0.0360, 0.0170, 2.2)];
    const bend = (k: number, a: number, b: number): Sec => { const s0 = hand[hand.length - 1], u = s0.u.clone().lerp(aw, smooth(0, 1, k)).normalize(), v = P.clone().lerp(ap, smooth(0, 1, k)).normalize(); return { c: s0.c.clone().lerp(wr, k).add(V()), u, v, a, b, n: 2.2 }; };
    hand.push(bend(0.5, 0.0335, 0.0178), bend(1, 0.0302, 0.0186));
    const down = (l: number, a: number, b: number, n = 2.1): Sec => ({ c: wr.clone().addScaledVector(arm, l), u: aw, v: ap, a, b, n });
    hand.push(down(0.012, 0.0296, 0.019)); stat.push({ s: hand, seg: HS, kind: (j, i) => [0.62 * Math.max(0, Math.sin((i / HS) * Math.PI * 2)) + 0.62 * (1 - smooth(1, 5, j)), 0] });
    stat.push({ s: [0.006, 0.010, 0.02, 0.032, 0.044, 0.052].map((l, i) => down(l, 0.0302 + i * 0.0006 + (i ? 0 : -0.002), 0.0196 + i * 0.0011 + (i ? 0 : -0.002))), seg: HS, kind: () => [0, 1] });
    stat.push({ s: [[0.0515, 0.0322, 0.0246], [0.0525, 0.0345, 0.0268], [0.057, 0.0348, 0.0271], [0.0585, 0.0335, 0.0258], [0.0586, 0.029, 0.021]].map(q => down(q[0], q[1], q[2])), seg: HS, kind: () => [0, 2] });
    // Jacket sleeve, with folds and a reflective band.
    const sl = [[0.05, 0.030, 0.022], [0.0485, 0.0375, 0.0305], [0.0505, 0.0405, 0.0335], [0.062, 0.0415, 0.0345], [0.068, 0.0395, 0.0330], [0.082, 0.0420, 0.0362], [0.095, 0.0424, 0.0370], [0.11, 0.0452, 0.0392], [0.12, 0.0440, 0.0384], [0.14, 0.0478, 0.0420], [0.155, 0.0466, 0.0412], [0.18, 0.0505, 0.0455], [0.21, 0.052, 0.048]].map((q, i) => { const s = down(q[0], q[1], q[2], 2.1); s.c.addScaledVector(aw, Math.sin(i * 2.4) * 0.0012); return s; });
    stat.push({ s: sl, seg: HS, kind: () => [0, 3] });
    // Thumb lies along the top of the body.
    const tp = [g3(0.022, -0.043, -0.031), g3(0.036, -0.036, -0.029), g3(0.053, -0.0255, -0.0285), g3(0.0685, -0.0165, -0.0295), g3(0.083, -0.0085, -0.0285), g3(0.094, -0.002, -0.0262)], ts = table([[0, 0.0165, 0.0145], [0.2, 0.0165, 0.0142], [0.42, 0.0128, 0.0118], [0.62, 0.0119, 0.0110], [0.72, 0.0121, 0.0111], [0.86, 0.0112, 0.0098], [0.94, 0.0090, 0.0076], [0.985, 0.0052, 0.0042], [1, 0.0012, 0.001]]);
    stat.push({ s: along(tp, F, t => ts(t) as [number, number], 18), seg: FS, kind: (j, i) => [smooth(1, 9, j) * 0.95 + 0.25 * Math.max(0, -Math.sin((i / FS) * Math.PI * 2)), 0] });
    const total = stat.reduce((n, s) => n + s.s.length * (s.seg + 1), 0) + 4 * (FR + 1) * (FS + 1); this.pos = new Float32Array(total * 3); let o = 0;
    for (let q = 0; q < 4; q++) { this.spans.push([o, FR + 1, FS]); loftIndex(FR + 1, FS, o, idx); for (let j = 0; j <= FR; j++) for (let i = 0; i <= FS; i++) { info.push(0.55 + 0.45 * smooth(3, 13, j) + 0.3 * Math.max(0, -Math.sin((i / FS) * Math.PI * 2)) * smooth(2, 6, j), 0); uv.push(i / FS * 0.066, j / FR * 0.11); } o += (FR + 1) * (FS + 1); }
    for (const s of stat) { this.spans.push([o, s.s.length, s.seg]); loftIndex(s.s.length, s.seg, o, idx); loftInto(s.s, s.seg, this.pos, o * 3); let l = 0; s.s.forEach((q, j) => { if (j) l += q.c.distanceTo(s.s[j - 1].c); for (let i = 0; i <= s.seg; i++) { info.push(...s.kind(j, i)); uv.push(i / s.seg * (s.seg === FS ? 0.07 : 0.2), l); } }); o += s.s.length * (s.seg + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 2)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ roughness: 0.8, metalness: 0 }); m.defines = { USE_UV: '' };
    m.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 info; varying vec2 vInfo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = info;');
      s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_pars_fragment>', `#include <clipping_planes_pars_fragment>\nvarying vec2 vInfo;${NOISE}
float gHeight(float coat){ if(vInfo.y>2.5) return (vn(vUv*vec2(120.,60.))*.0011+vn(vUv*vec2(1500.,1500.))*.00008); if(vInfo.y>1.5) return .0002*sin(vUv.y*2600.); if(vInfo.y>.5) return .0007*abs(sin(vUv.x*1000.)); vec2 k=vUv*vec2(640.,520.); float st=abs(fract(k.y+abs(fract(k.x)-.5)*.9)-.5)*2.; float knit=.00022*st+.00016*abs(sin(k.x*3.14159)); float nit=.00030*vn(vUv*420.)+.00012*vn(vUv*1300.); return mix(knit,nit,coat)+coat*.00035; }`)
        .replace('#include <color_fragment>', `float coat=vInfo.y<.5?smoothstep(.49,.51,vInfo.x+(vn(vUv*160.)-.5)*.10):0.; vec3 gc=mix(vec3(.19,.205,.22),vec3(.018,.020,.023),coat); float dirt=vn(vUv*70.)*.6+vn(vUv*240.)*.4; gc*=mix(.72+.42*dirt,1.,coat); float rgh=mix(.92,.46+.16*dirt,coat);
if(vInfo.y>2.5){ gc=vec3(.030,.045,.075)*(.8+.4*dirt); rgh=.82; float b=vUv.y; if(b>.052&&b<.077){ gc=vec3(.70,.72,.72); rgh=.38; } else if(b>.044&&b<.085){ gc=vec3(.62,.78,.05); rgh=.7; } } else if(vInfo.y>1.5){ gc=vec3(.72,.20,.03); } else if(vInfo.y>.5){ gc=vec3(.20,.215,.23)*(.72+.42*dirt); }
diffuseColor.rgb=gc;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
        .replace('#include <normal_fragment_maps>', `{ float H=gHeight(coat); vec3 dx=dFdx(-vViewPosition), dy=dFdy(-vViewPosition); vec3 r1=cross(dy,normal), r2=cross(normal,dx); float det=dot(dx,r1); vec3 gr=sign(det)*(dFdx(H)*r1+dFdy(H)*r2); vec3 q=abs(det)*normal-clamp(gr,-abs(det)*.7,abs(det)*.7); normal=normalize(q); }`);
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.squeeze(0);
  }
  squeeze(v: number) {
    let o = 0; const c = this.pts;
    for (const q of FINGERS) {
      const k = clamp(v - q.lag * (1 - v)), a1 = 0.10 + 0.30 * k, a2 = 1.22 + 0.42 * k, a3 = 2.12 + 0.52 * k, L = [0.043 * q.k, 0.0275 * q.k, 0.0225 * q.k]; let f = q.f, p = -0.0305;
      g3(q.t, f - 0.018, p + 0.001, c[0]); g3(q.t, f, p, c[1]); f += Math.cos(a1) * L[0]; p += Math.sin(a1) * L[0]; g3(q.t * 0.97, f, p, c[3]); g3(q.t, q.f + Math.cos(a1) * L[0] * 0.5, -0.0305 + Math.sin(a1) * L[0] * 0.5 - 0.0008, c[2]);
      f += Math.cos(a2) * L[1]; p += Math.sin(a2) * L[1]; g3(q.t * 0.94, f, p, c[4]); f += Math.cos(a3) * L[2]; p += Math.sin(a3) * L[2]; g3(q.t * 0.92, f, p, c[5]);
      this.curve.updateArcLengths();
      for (let j = 0; j <= FR; j++) { // rings bunch up towards the rounded tip
        const s = this.secs[j], t = 1 - (1 - j / FR) ** 1.25; this.curve.getPointAt(t, s.c); this.curve.getTangentAt(t, this.d); s.v.crossVectors(this.d, T).normalize(); s.u.crossVectors(s.v, this.d).normalize();
        const tip = Math.sqrt(Math.max(0.004, 1 - Math.max(0, (t - 0.9) / 0.1) ** 2)), joint = 0.07 * Math.exp(-(((t - 0.52) / 0.05) ** 2)) + 0.05 * Math.exp(-(((t - 0.78) / 0.04) ** 2)) + 0.09 * Math.exp(-(((t - 0.17) / 0.07) ** 2)); s.a = q.r * (1.02 - 0.14 * t + joint) * tip; s.b = q.r * (0.98 - 0.16 * t + joint) * tip;
      }
      o = loftInto(this.secs, FS, this.pos, o);
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; weld(g, this.spans);
  }
}

export class NozzleMesh {
  readonly root = new THREE.Group(); readonly hoseEnd: THREE.Vector3; private lever: THREE.Mesh; private glove = new Glove(); private stream: THREE.Mesh; private drops: THREE.InstancedMesh; private u = { uTime: { value: 0 }, uDrop: { value: 0.1 }, uFlow: { value: 0 }, uCol: { value: new THREE.Color() }, uSun: { value: V(-75, 62, -50).normalize() } }; private v = -1; private m4 = new THREE.Matrix4(); private p = V(); private s = V(); private q = new THREE.Quaternion(); private wide: boolean;
  constructor(grade: Grade) {
    const jet = this.wide = grade === 'JET A', body: Style = jet ? ['#17191c', 0.42, 0.05] : ['#b8141c', 0.4, 0.02], k = new Kit(), X = jet ? V(0.7071, 0, -0.7071) : V(1, 0, 0), dir = A.clone();
    // Spout. The duckbill is 67 x 21 mm at the lip, set square to the lean of the body, and swells to the round collar above the skin.
    const neck = [V(TIP.x, -SPOUT_TIP, TIP.z), V(TIP.x * 0.55, -0.018, TIP.z * 0.55), V(0, 0.003, 0), V(0.0085, 0.03, -0.008), V(0.021, 0.064, -0.02), ELBOW.clone().add(V(-0.001, -0.004, 0.001))];
    const sz = table(jet ? [[0, 0.0335, 0.0105, 4], [0.38, 0.0335, 0.0108, 4], [0.58, 0.031, 0.014, 3], [0.82, 0.0205, 0.0195, 2], [1, 0.0205, 0.0205, 2]] : [[0, 0.0172, 0.0172, 2], [0.4, 0.0185, 0.0185, 2], [0.62, 0.02, 0.02, 2], [1, 0.0202, 0.0202, 2]]);
    k.add(loft(along(neck, X, t => sz(t) as [number, number, number], 22), 28), ['#dfe2e5', 0.24, 0.92]);
    // Dark mouth and a rolled lip.
    const inner = (y: number, s: number): Sec => ({ c: V(TIP.x, y, TIP.z), u: X, v: V(X.z, 0, -X.x), a: sz(0)[0] * s, b: sz(0)[1] * s, n: sz(0)[2] }); k.add(loft([inner(-SPOUT_TIP - 0.0002, 0.9), inner(-SPOUT_TIP - 0.0001, 0.88)].reverse(), 20), HOLE);
    // Grade band and hex collar where the spout screws in.
    const cv = new THREE.CatmullRomCurve3(neck, false, 'centripetal'), on = (t: number) => ({ p: cv.getPointAt(t), d: cv.getTangentAt(t) }), collar = (t0: number, t1: number, r: number, s: Style, seg = 24) => k.add(rod(on(t0).p, on(t1).p, r, seg), s);
    collar(0.76, 0.80, 0.0217, body); collar(0.83, 0.95, 0.0262, STEEL, 6); collar(0.815, 0.835, 0.0245, RUBBER);
    // Body: elbow, valve chamber, grip, swivel.
    const bp = [ELBOW.clone().add(V(-0.001, -0.006, 0.001)), ELBOW.clone().add(V(0.003, 0.012, -0.003)), ELBOW.clone().addScaledVector(dir, 0.026).add(V(0, 0.006, 0)), g3(0.05, 0, 0), GRIP, g3(-0.05, 0, 0), g3(-0.074, 0, 0)];
    const bs = table([[0, 0.0235, 0.0235, 2.2], [0.1, 0.0262, 0.0262, 2.2], [0.2, 0.0275, 0.0272, 2.3], [0.31, 0.0255, 0.0245, 2.3], [0.42, 0.0185, 0.0185, 2.4], [0.55, 0.0165, 0.0168, 2.5], [0.88, 0.0165, 0.0168, 2.5], [0.93, 0.0205, 0.0205, 2], [1, 0.0205, 0.0205, 2]]);
    k.add(loft(along(bp, P, t => bs(t) as [number, number, number], 34), 22), body);
    { // Valve cap boss on the elbow, with a slotted plug.
      const c = ELBOW.clone().add(V(-0.004, 0.018, 0.004)), n = V(-0.35, 0.85, 0.38).normalize(); k.add(rod(c, c.clone().addScaledVector(n, 0.017), 0.0168, 24, 0.0158), body); k.add(rod(c.clone().addScaledVector(n, 0.016), c.clone().addScaledVector(n, 0.0212), 0.0118, 6), STEEL); }
    const end = g3(-0.074, 0, 0); k.add(rod(end, end.clone().addScaledVector(A, 0.02), 0.0225, 6), STEEL).add(rod(end.clone().addScaledVector(A, 0.02), end.clone().addScaledVector(A, 0.03), 0.0205, 20), ALU).add(rod(end.clone().addScaledVector(A, 0.03), end.clone().addScaledVector(A, 0.062), 0.0225, 20, 0.0205), RUBBER);
    this.hoseEnd = end.clone().addScaledVector(A, 0.058);
    // Lever guard: a flat strap round the fingers, in the grade colour.
    const gp = [g3(0.086, 0.016, 0.004), g3(0.080, 0.052, 0.004), g3(0.066, 0.079, 0.004), g3(0.03, 0.0865, 0.004), g3(-0.03, 0.082, 0.004), g3(-0.052, 0.066, 0.004), g3(-0.066, 0.034, 0.004), g3(-0.069, 0.014, 0.004)]; k.add(loft(along(gp, P, () => [0.0068, 0.0021, 4], 30), 10), jet ? ['#24272b', 0.5, 0] : ['#9c1017', 0.45, 0]);
    const solid = k.mesh(); solid.renderOrder = ORDER.solid; this.root.add(solid);
    // Lever, modelled about its pivot, dipped in vinyl where the fingers sit.
    const lp = [V(0, 0, 0), V(-0.018, 0.013, 0), V(-0.04, 0.0185, 0), V(-0.09, 0.0195, 0), V(-0.124, 0.022, 0)], lk = new Kit().add(loft(along(lp, V(0, 0, 1), t => [0.0078 - 0.0012 * t, 0.0030, 4], 16), 12), jet ? ['#3a3e43', 0.55, 0] : ['#d8d4c8', 0.5, 0]).add(rod(V(0, 0, -0.011), V(0, 0, 0.011), 0.0042, 12), STEEL);
    this.lever = lk.mesh(); this.lever.renderOrder = ORDER.solid; const lg = new THREE.Group(); lg.matrixAutoUpdate = false; lg.matrix.copy(basis(T, F, P, g3(0.072, 0.0245, 0.004))); lg.add(this.lever); this.root.add(lg);
    this.glove.mesh.renderOrder = ORDER.solid; this.root.add(this.glove.mesh);
    // Stream: a unit tube stretched in the vertex shader; drawn with the opaque list so that the seal cannot hide it.
    const sg = new THREE.CylinderGeometry(1, 1, 1, 18, 14, true); sg.translate(0, -0.5, 0);
    this.stream = new THREE.Mesh(sg, new THREE.ShaderMaterial({ uniforms: this.u, ...blend, depthWrite: false, vertexShader: `uniform float uTime,uDrop,uFlow; varying vec3 vN,vW; varying vec2 vS; void main(){ float t=-position.y, a=atan(position.z,position.x); vec2 r=vec2(${jet ? '.0265,.0080' : '.0135,.0135'})*(.35+.65*sqrt(uFlow)); float pull=1./(1.+t*uDrop*2.4); r*=mix(1.,.8,1.-pull); r+=${jet ? 'vec2(-.006,.004)*smoothstep(0.,1.,t*uDrop*8.)' : 'vec2(0.)'}; float w=1.+.10*sin(a*3.+t*uDrop*90.-uTime*31.)*t+.07*sin(a*5.-t*uDrop*150.+uTime*47.); r*=w; r*=1.+.55*smoothstep(uDrop-.012,uDrop,t*uDrop); vec3 p=vec3(position.x*r.x,${(-SPOUT_TIP).toFixed(3)}-t*uDrop,position.z*r.y); ${jet ? 'p.xz=vec2(p.x+p.z,p.z-p.x)*.7071;' : ''} p.xz+=vec2(${TIP.x},${TIP.z})+vec2(${TIP.dx},${TIP.dz})*t*uDrop; vec4 q=modelMatrix*vec4(p,1.); vW=q.xyz; vN=normalize(mat3(modelMatrix)*vec3(cos(a)/r.x,0.,sin(a)/r.y)); vS=vec2(a,t*uDrop); gl_Position=projectionMatrix*viewMatrix*q; }`,
      fragmentShader: `uniform float uTime,uFlow; uniform vec3 uCol,uSun; varying vec3 vN,vW; varying vec2 vS;${NOISE} void main(){ vec3 E=normalize(cameraPosition-vW), N=normalize(vN); float st=vn(vec2(vS.x*3.,vS.y*34.-uTime*26.)); N=normalize(N+vec3(st-.5,0.,.5-st)*.55); float f=pow(1.-abs(dot(E,N)),2.); vec3 c=uCol*(.24+.34*st)+vec3(.85,.92,1.)*(.05+.34*f); c+=vec3(1.,.85,.65)*pow(max(dot(reflect(-E,N),normalize(uSun)),0.),40.)*.5; c+=.22*smoothstep(.70,.95,st); gl_FragColor=vec4(c,(.38+.5*f+.25*st)*smoothstep(0.,.05,uFlow));${OUT}}` }));
    this.stream.renderOrder = ORDER.stream; this.stream.frustumCulled = false; this.stream.visible = false; this.root.add(this.stream);
    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 0.05, metalness: 0, opacity: 0.75, ...blend, depthWrite: false, envMapIntensity: 2.2 }), 26); this.drops.renderOrder = ORDER.drops; this.drops.frustumCulled = false; this.drops.visible = false; this.root.add(this.drops);
    this.trigger = 0;
  }
  get trigger() { return this.v; }
  set trigger(v: number) { v = clamp(v); if (Math.abs(v - this.v) < 0.002) return; this.v = v; this.lever.rotation.z = 0.02 + 0.135 * v; this.glove.squeeze(v); }
  /** `drop` is the fall from the end of the spout (SPOUT_TIP below the origin) to the surface; at or below zero the spout is under the fuel. */
  setStream(flow: number, grade: Grade, time: number, drop: number) {
    const on = flow > 0.01 && drop > 0.004; this.stream.visible = this.drops.visible = on; if (!on) return;
    const c = LIQUID[grade].film; this.u.uTime.value = time % 100; this.u.uFlow.value = clamp(flow); this.u.uDrop.value = drop; this.u.uCol.value.set(c); (this.drops.material as THREE.MeshStandardMaterial).color.set(c);
    // Splash crown: each droplet hops on its own clock.
    const reach = Math.min(1, drop / 0.05), cx = TIP.x + TIP.dx * drop, cz = TIP.z + TIP.dz * drop, n = this.drops.count; for (let i = 0; i < n; i++) {
      const life = 0.2 + 0.16 * ((i * 0.618) % 1), ph = time / life + i * 0.37, t = ph % 1, h = Math.sin((Math.floor(ph) * 12.9898 + i * 78.233)) * 43758.5453, k = h - Math.floor(h), a = (i + k) * 2.39996, r = 0.012 + t * (0.012 + 0.030 * k), y = 4 * t * (1 - t) * (0.010 + 0.034 * ((i * 0.37) % 1)) * reach, z = (0.0009 + 0.0013 * k) * (1 - 0.5 * t) * (0.4 + 0.6 * clamp(flow));
      this.p.set(cx + Math.cos(a) * r * (this.wide ? 1.35 : 1), -SPOUT_TIP - drop + y, cz + Math.sin(a) * r); this.s.set(z, z * (1.5 - Math.abs(0.5 - t)), z); this.drops.setMatrixAt(i, this.m4.compose(this.p, this.q, this.s));
    } this.drops.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.root.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); this.drops.dispose(); this.root.removeFromParent(); }
}

/** Heavy bonding clamp. Jaws at the origin bite across X; the handles and the cable leave along +Y. */
export class ClipMesh {
  readonly root = new THREE.Group();
  constructor() {
    const k = new Kit(), Z = V(0, 0, 1), copper: Style = ['#b8733a', 0.35, 0.95];
    for (const s of [-1, 1]) {
      const pts = [V(s * 0.0015, -0.004, 0), V(s * 0.008, 0.004, 0), V(s * 0.013, 0.02, 0), V(s * 0.010, 0.046, 0), V(s * 0.012, 0.062, 0), V(s * 0.022, 0.09, 0), V(s * 0.024, 0.132, 0)], w = table([[0, 0.0045, 0.002], [0.12, 0.010, 0.0028], [0.4, 0.0125, 0.0030], [0.75, 0.011, 0.0026], [1, 0.009, 0.0024]]);
      k.add(loft(along(pts, Z, t => [...w(t), 5] as [number, number, number], 20), 12), STEEL); k.add(loft(along(pts.slice(4), Z, t => [0.0125 - 0.001 * t, 0.0052, 3], 10), 14), ['#a81c1c', 0.6, 0]);
      for (let i = 0; i < 5; i++) k.add(new THREE.ConeGeometry(0.0022, 0.005, 4), copper, at(s * (0.0025 + i * 0.0019), 0.0005 + i * 0.0036, 0, 0, 0, s * 1.25)); for (const z of [-0.0105, 0.0105]) k.add(bar(V(s * 0.011, 0.036, z), V(s * 0.0105, 0.058, z), 0.003, 0.012, V(1, 0, 0)), STEEL);
    }
    k.add(rod(V(0, 0.049, -0.0155), V(0, 0.049, 0.0155), 0.0038, 14), ALU); { const t: THREE.Vector3[] = []; for (let i = 0; i <= 60; i++) t.push(V(Math.cos(i * 0.62) * 0.0072, 0.049 + Math.sin(i * 0.62) * 0.0072, -0.009 + i * 0.0003)); k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(t), 90, 0.0011, 6), ['#5d6166', 0.35, 0.9]); }
    // Cable lug on one handle, strain relief, and the start of the cable.
    k.add(rod(V(0.014, 0.079, 0), V(0.008, 0.081, 0), 0.0055, 6), ['#c08a3e', 0.35, 0.9]); k.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.011, 0.082, 0), V(0.007, 0.1, 0), V(0.001, 0.122, 0), V(0, 0.145, 0)]), 16, 0.0033, 8), ['#d8a020', 0.55, 0.05]); k.add(rod(V(0.001, 0.12, 0), V(0, 0.146, 0), 0.0058, 12, 0.0042), RUBBER);
    this.root.add(k.mesh());
  }
}

/** Fibreglass A-frame step ladder. Height is the top cap; the climbing side faces +X. */
export class LadderMesh {
  readonly root = new THREE.Group();
  constructor(height: number) {
    const k = new Kit(), yellow: Style = ['#e8a80c', 0.5, 0], H = height, front = 0.105 + H * 0.19, back = 0.09 + H * 0.16, top = H - 0.03, half = (y: number) => 0.17 + 0.06 * (1 - y / H) * Math.min(1.6, H);
    const rail = (x0: number, x1: number, s: number, w: number) => { const a = V(x0, 0.03, s * half(0)), b = V(x1, top, s * half(H)), n = V(0, 0, s); k.add(bar(a, b, w, 0.004, n), yellow); const d = b.clone().sub(a).normalize(), e = V().crossVectors(n, d).normalize(); for (const q of [-1, 1]) k.add(bar(a.clone().addScaledVector(e, q * w * 0.46).addScaledVector(n, -0.012), b.clone().addScaledVector(e, q * w * 0.46).addScaledVector(n, -0.012), 0.024, 0.0045, e), yellow); k.add(box(w + 0.02, 0.035, 0.036), RUBBER, at(x0, 0.0175, s * (half(0) - 0.01))); k.add(box(w + 0.008, 0.07, 0.032), ALU, at(x0 + (x1 - x0) * 0.03, 0.07, s * (half(0.05) - 0.01))); };
    for (const s of [-1, 1]) { rail(front, 0.075, s, 0.078); rail(-back, -0.06, s, 0.055); }
    const n = Math.max(1, Math.round(top / 0.3)); for (let i = 1; i < n; i++) { // treads, ribbed, with knee braces under the lowest
      const y = (i / n) * top, x = front + (0.075 - front) * (y / top), w = 2 * half(y) - 0.03; k.add(box(0.085, 0.006, w), ALU, at(x, y, 0)).add(box(0.005, 0.026, w), ALU, at(x + 0.041, y - 0.012, 0)).add(box(0.005, 0.02, w), ALU, at(x - 0.041, y - 0.009, 0)); for (let j = -3; j <= 3; j++) k.add(box(0.005, 0.0024, w - 0.01), STEEL, at(x + j * 0.0112, y + 0.004, 0));
      if (i === 1) for (const s of [-1, 1]) k.add(bar(V(x, y - 0.008, s * w * 0.28), V(x + 0.02, y - 0.13, s * (half(y - 0.13) - 0.03)), 0.022, 0.003, V(0, 1, 0)), ALU);
    }
    for (let i = 1; i < n; i++) { const y = (i / n) * top, x = -back + (back - 0.06) * (y / top); k.add(rod(V(x, y, -half(y) + 0.02), V(x, y, half(y) - 0.02), 0.0095, 10), ALU); }
    { const y = top * 0.5, xf = front + (0.075 - front) * 0.5, xb = -back + (back - 0.06) * 0.5; for (const s of [-1, 1]) { const z = s * (half(y) - 0.03), m = V((xf + xb) / 2, y - 0.012, z); k.add(bar(V(xf, y, z), m, 0.02, 0.0035, V(0, 0, 1)), STEEL).add(bar(m, V(xb, y, z), 0.02, 0.0035, V(0, 0, 1)), STEEL); } }
    const cap = new THREE.Shape(), cw = 0.115, cz = half(H) + 0.02; cap.moveTo(-cw + 0.02, -cz); cap.lineTo(cw - 0.02, -cz); cap.quadraticCurveTo(cw, -cz, cw, -cz + 0.02); cap.lineTo(cw, cz - 0.02); cap.quadraticCurveTo(cw, cz, cw - 0.02, cz); cap.lineTo(-cw + 0.02, cz); cap.quadraticCurveTo(-cw, cz, -cw, cz - 0.02); cap.lineTo(-cw, -cz + 0.02); cap.quadraticCurveTo(-cw, -cz, -cw + 0.02, -cz);
    const cg = new THREE.ExtrudeGeometry(cap, { depth: 0.042, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2, curveSegments: 6 }); cg.rotateX(Math.PI / 2); k.add(cg, ['#1c1e21', 0.7, 0], at(0, H - 0.004, 0));
    this.root.add(k.mesh());
  }
}

/** A hose or cable: a tube through the caller's points. Buffers are allocated once; `set` writes in place. */
export class Rope {
  readonly mesh: THREE.Mesh; private pos: Float32Array; private nor: Float32Array; private g = new THREE.BufferGeometry(); private n: number; private static S = 8;
  private p = V(); private q = V(); private d = V(); private u = V(); private v = V();
  constructor(private radius: number, color: string, max = 100) {
    const n = this.n = Math.max(2, max), S = Rope.S, m = S + 1; this.pos = new Float32Array(n * m * 3); this.nor = new Float32Array(n * m * 3); const idx: number[] = []; loftIndex(n, S, 0, idx);
    this.g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage)); this.g.setIndex(idx);
    this.mesh = new THREE.Mesh(this.g, new THREE.MeshStandardMaterial({ color, roughness: 0.62 })); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  /** Uniform Catmull-Rom with reflected end points, so the rope starts and ends exactly on the path. */
  private sample(k: THREE.Vector3[], s: number, o: THREE.Vector3) {
    const last = k.length - 1, i = Math.min(last - 1, Math.floor(s)), t = s - i, b = k[i], c = k[i + 1], a = i > 0 ? k[i - 1] : null, d = i + 2 <= last ? k[i + 2] : null, t2 = t * t, t3 = t2 * t;
    const f = (b: number, c: number, a: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
    o.x = f(b.x, c.x, a ? a.x : 2 * b.x - c.x, d ? d.x : 2 * c.x - b.x); o.y = f(b.y, c.y, a ? a.y : 2 * b.y - c.y, d ? d.y : 2 * c.y - b.y); o.z = f(b.z, c.z, a ? a.z : 2 * b.z - c.z, d ? d.z : 2 * c.z - b.z); return o;
  }
  set(points: THREE.Vector3[]) {
    this.mesh.visible = points.length > 1; if (points.length < 2) return;
    const { n, p, q, d, u, v, pos, nor } = this, S = Rope.S, r = this.radius, L = points.length - 1; let o = 0; this.sample(points, 0, p);
    for (let j = 0; j < n; j++) {
      if (j < n - 1) { this.sample(points, ((j + 1) / (n - 1)) * L, q); if (q.distanceToSquared(p) > 1e-12) d.copy(q).sub(p).normalize(); }
      if (!j) u.set(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0);
      u.addScaledVector(d, -u.dot(d)).normalize(); v.crossVectors(d, u); // carried along, so it does not twist
      for (let i = 0; i <= S; i++) { const a = (i / S) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = u.x * c + v.x * s, y = u.y * c + v.y * s, z = u.z * c + v.z * s; nor[o] = x; nor[o + 1] = y; nor[o + 2] = z; pos[o] = p.x + x * r; pos[o + 1] = p.y + y * r; pos[o + 2] = p.z + z * r; o += 3; }
      p.copy(q);
    }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
  dispose() { this.g.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
