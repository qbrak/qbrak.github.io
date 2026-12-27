import * as THREE from 'three';
/*
 * Which of two surfaces is in front. A plain depth buffer is fine close by and coarse far away: at 120 m, with a near plane of 10 cm, it cannot tell things apart that
 * lie less than 17 mm from each other, so signs, window frames and trim flicker as you walk. Counted the other way round (1 at the near plane, 0 at the far end) in
 * floating point, the error stays below a tenth of a millimetre all over the airport. It takes EXT_clip_control. Without it all is as before.
 */
/** What to ask of the renderer. */ export const DEPTH = { reversedDepthBuffer: true };
/** How far something painted on is pulled towards the camera: one unit of a floating point depth is far smaller than one of a plain depth. */ const PULL = 64;
let gl: WebGL2RenderingContext | null = null, floats = false, pull = 1, last: [number, number] = [0, 0], put: ((f: number, u: number) => void) | null = null;
/** Is depth counted the other way round? */ export const reversed = () => !!gl; /** And is it in floating point everywhere? */ export const floating = () => floats;
/** Many chips, Apple's among them, keep a depth of 24 bits in floating point. Then one unit is just as small there. Tried out with a depth that 24 bits would round to 0. */
function probe(g: WebGL2RenderingContext) {
  const P = g.createProgram()!, parts = [[g.VERTEX_SHADER, 'void main(){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,1e-9,1.);}'], [g.FRAGMENT_SHADER, 'precision lowp float;out vec4 c;void main(){c=vec4(1.);}']].map(([kind, code]) => { const o = g.createShader(kind as number)!; g.shaderSource(o, `#version 300 es\n${code}`); g.compileShader(o); g.attachShader(P, o); return o; }); g.linkProgram(P);
  const F = g.createFramebuffer(), C = g.createRenderbuffer(), D = g.createRenderbuffer(), func = g.getParameter(g.DEPTH_FUNC) as number, clear = g.getParameter(g.DEPTH_CLEAR_VALUE) as number, view = g.getParameter(g.VIEWPORT) as Int32Array, colour = g.getParameter(g.COLOR_CLEAR_VALUE) as Float32Array, test = g.isEnabled(g.DEPTH_TEST), cull = g.isEnabled(g.CULL_FACE), px = new Uint8Array(4);
  g.bindFramebuffer(g.FRAMEBUFFER, F); g.bindRenderbuffer(g.RENDERBUFFER, C); g.renderbufferStorage(g.RENDERBUFFER, g.RGBA8, 1, 1); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, C); g.bindRenderbuffer(g.RENDERBUFFER, D); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH24_STENCIL8, 1, 1); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_STENCIL_ATTACHMENT, g.RENDERBUFFER, D);
  g.viewport(0, 0, 1, 1); g.clearColor(0, 0, 0, 0); g.clearDepth(0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.enable(g.DEPTH_TEST); g.disable(g.CULL_FACE); g.depthFunc(g.GREATER); g.useProgram(P); g.drawArrays(g.TRIANGLES, 0, 3); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  g.useProgram(null); g.bindFramebuffer(g.FRAMEBUFFER, null); g.bindRenderbuffer(g.RENDERBUFFER, null); g.depthFunc(func); g.clearDepth(clear); g.clearColor(colour[0], colour[1], colour[2], colour[3]); g.viewport(view[0], view[1], view[2], view[3]); if (!test) g.disable(g.DEPTH_TEST); if (cull) g.enable(g.CULL_FACE); g.deleteProgram(P); parts.forEach(o => g.deleteShader(o)); g.deleteFramebuffer(F); g.deleteRenderbuffer(C); g.deleteRenderbuffer(D); return px[0] > 0;
}
/** What the renderer sorts by. `z` is depth, so with reversed depth it falls with distance, and three.js 0.184 does not reckon with that. */
interface Item { id: number; groupOrder: number; renderOrder: number; z: number; material: { id: number }; materialVariant: number }
/** Solid things: like with like, and the nearest first, so that what is hidden costs nothing. */ export const solidFirst = (a: Item, b: Item) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.material.id - b.material.id || a.materialVariant - b.materialVariant || b.z - a.z || a.id - b.id;
/** Glass and such: the farthest first, so that it shows through what is nearer. */ export const farFirst = (a: Item, b: Item) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id;
/**
 * three.js 0.184 also forgets to turn the shadow's bias round. The bias is there so that a surface does not throw a shadow on itself; turned the wrong way it made sure that
 * it did, in stripes that crept over the paint as a tug or the camera moved, plainest on the white tug. And what lies beyond the reach of the shadow picture was in shade.
 * This mends the text that all shaders are built from, so `shadow.bias` means the same on every chip: below 0 is less shadow. Without reversed depth the text comes out as it was.
 */
export function mendShadows() {
  /* Once is enough, for however many renderers. */ if (mended) return; mended = true;
  THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/shadowCoord\.z \+= shadowBias;/g, m => `\n#ifdef USE_REVERSED_DEPTH_BUFFER\nshadowCoord.z -= shadowBias;\n#else\n${m}\n#endif\n`).replace(/bool frustumTest = inFrustum && shadowCoord\.z <= 1\.0;/g, m => `\n#ifdef USE_REVERSED_DEPTH_BUFFER\nbool frustumTest = inFrustum && shadowCoord.z >= 0.0;\n#else\n${m}\n#endif\n`);
}
let mended = false;
/** Call once for the renderer that was made with `DEPTH`. */
export function finer(r: THREE.WebGLRenderer) {
  if (!r.capabilities.reversedDepthBuffer) return; mendShadows(); gl = r.getContext() as WebGL2RenderingContext; floats = probe(gl); if (floats) pull = PULL; r.setOpaqueSort(solidFirst as never); r.setTransparentSort(farFirst as never); const real = gl.polygonOffset.bind(gl); put = (f, u) => real(f, u * pull);
  // three.js 0.184 turns the factor round, and forgets the units.
  gl.polygonOffset = (f, u) => { last = [f, -u]; put!(f, -u); };
}
/** Before drawing into a picture whose depth is in floating point, and with false before one whose depth is not. Gives back what it was. */
export function fine(on: boolean) { const was = pull > 1; if (put && !floats && was !== on) { pull = on ? PULL : 1; put(...last); } return was; }
/** The type of depth to ask for, with a stencil. */ export const depthType = () => (gl ? THREE.FloatType : THREE.UnsignedInt248Type) as THREE.TextureDataType;
/** three.js 0.184 also takes "always" for "never" when depth is reversed. */ export const always = () => (gl ? THREE.NeverDepth : THREE.AlwaysDepth);
/** Behind the camera, for a point that has been through `project`. */ export const behind = (z: number, cam: THREE.Camera) => z > 1 || cam.reversedDepth && z < 0;
/* For vertex shaders, after gl_Position is set. `k` is the plain depth, from -1 to 1. */
const both = (plain: string, turned: string) => `\n#ifdef USE_REVERSED_DEPTH_BUFFER\n${turned}\n#else\n${plain}\n#endif\n`, turn = (k: number) => ((1 - k) / 2).toFixed(9);
/** Put it at this depth. */ export const atDepth = (k: number) => both(`gl_Position.z=gl_Position.w*${k.toFixed(6)};`, `gl_Position.z=gl_Position.w*${turn(k)};`);
/** No farther than this depth, so that the far end does not cut it off. */ export const within = (k: number) => both(`gl_Position.z=min(gl_Position.z,gl_Position.w*${k.toFixed(6)});`, `gl_Position.z=max(gl_Position.z,gl_Position.w*${turn(k)});`);
/** Closer by this much. */ export const closer = (d: number) => both(`gl_Position.z-=gl_Position.w*${d.toFixed(6)};`, `gl_Position.z+=gl_Position.w*${(d / 2).toFixed(9)};`);
/** Give what is drawn from now on this part of the depth, with 0 in front of all and 1 behind it. */ export const range = (r: THREE.WebGLRenderer, near: number, far: number) => (gl ? r.getContext().depthRange(1 - far, 1 - near) : r.getContext().depthRange(near, far));
