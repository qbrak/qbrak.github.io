import * as THREE from 'three';
import { BAY, bayCorners } from './bay.ts';
import { EAST_WINDOW, PORCH, WINDOWS } from './front.ts';
import { FINISH } from './gfx/tone.ts';
import { SKY_MAP, SKY_MAP_GLSL } from './gfx/sky-map.ts';
import { MIRROR } from './gfx/frame.ts';
import { DAY, SHEET, SUNSET } from './rooms-picture.ts';

type V3 = readonly [number, number, number];
/** The glass is tinted dark, as the player asked: the share of a room's light that comes out through it. From inside it is clear. */ export const TINT = { day: '.17', night: '.5' };
/** One flat picture of a room: straight at a side of its box, everything between `near` and `far` along the way it looks. `rate` is pixels per metre. */
export interface Slice { room: 0 | 1 | 2; look: V3; up: V3; near: number; far: number; rate: number; /** What stands nearest the windows, cut out, on its own plane at this z. */ front?: number }
/** The insides behind the ramp windows as plain boxes, in the airport's frame (x west, z north): the lobby, the room of the line crew, and the office. */
export const ROOMS: readonly { lo: V3; hi: V3 }[] = [{ lo: [-17.6, 0.04, -22.75], hi: [7.45, 3.05, -14.95] }, { lo: [-30.1, 0.04, -21.6], hi: [-24.32, 2.75, -14.95] }, { lo: [-20.2, 0.04, -17.88], hi: [-14.62, 2.75, -14.95] }];
const S: V3 = [0, 0, -1], W: V3 = [1, 0, 0], E: V3 = [-1, 0, 0], UP: V3 = [0, 1, 0], DOWN: V3 = [0, -1, 0], N: V3 = [0, 0, 1];
/** In the order the shader counts them: back, front, floor, ceiling, west and east side of each room. */
export const SLICES: readonly Slice[] = [
  { room: 0, look: S, up: UP, near: -19.3, far: -27, rate: 44 }, { room: 0, look: S, up: UP, near: -15.1, far: -19.3, rate: 44, front: -17.2 }, { room: 0, look: DOWN, up: S, near: 0.12, far: -0.1, rate: 24 }, { room: 0, look: UP, up: N, near: 2.7, far: 3.4, rate: 14 }, { room: 0, look: W, up: UP, near: 4.4, far: 7.8, rate: 44 }, { room: 0, look: E, up: UP, near: -15.4, far: -25, rate: 44 },
  { room: 1, look: S, up: UP, near: -20.2, far: -25.5, rate: 56 }, { room: 1, look: S, up: UP, near: -15.6, far: -20.2, rate: 56, front: -17.9 }, { room: 1, look: DOWN, up: S, near: 0.12, far: -0.1, rate: 24 }, { room: 1, look: UP, up: N, near: 2.55, far: 3.1, rate: 14 }, { room: 1, look: W, up: UP, near: -25.4, far: -23.5, rate: 44 }, { room: 1, look: E, up: UP, near: -28.6, far: -30.5, rate: 44 },
  { room: 2, look: S, up: UP, near: -17.2, far: -18.1, rate: 56 }, { room: 2, look: S, up: UP, near: -15.1, far: -17.4, rate: 56, front: -16.3 }, { room: 2, look: DOWN, up: S, near: 0.12, far: -0.1, rate: 24 }, { room: 2, look: UP, up: N, near: 2.55, far: 3.1, rate: 14 }, { room: 2, look: W, up: UP, near: -15, far: -14.1, rate: 40 }, { room: 2, look: E, up: UP, near: -19.4, far: -20.6, rate: 40 },
];

/**
 * The rooms of the main building seen through its windows. Nothing of them is built: each pane follows the line of sight to the sides of a box and looks
 * that up in one small sheet of flat pictures, so the view shifts as the camera moves. One draw, no light, no transparency. The panes sit just in front of
 * the building's own glass, which shows until the sheet is ready or when a browser cannot read it.
 */
export class LitRooms {
  /** What fills the glass doors of the porch while the rooms are only a picture. With the rooms themselves there, you see through both doors to the ramp beyond. */ shut: THREE.Object3D | null = null;
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private sheets = new Map<string, THREE.Texture>(); private want = '';
  constructor() {
    const pos: number[] = [], nor: number[] = [], room: number[] = [], Z = -14.7, X1 = 7.7, { a: PA, b: PB, window: [W0, W1] } = PORCH;
    const pane = (at: V3, along: V3, tall: number, k: number) => { /* A little over the edge, so that the glass behind never shows from the side. */ const O = 0.014, l = Math.hypot(...along), o = [at[0] - along[0] / l * O, at[1] - O, at[2] - along[2] / l * O], u = along.map(q => q * (1 + 2 * O / l)), h = tall + 2 * O; for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(o[0] + u[0] * s, o[1] + h * t, o[2] + u[2] * s); nor.push(-u[2] / l, 0, u[0] / l); room.push(k); } };
    // The same panes as Buildings.office draws, 25 mm further out.
    for (const [k, [a, b, n]] of WINDOWS.entries()) for (let i = 0; i < n; i++) { const w = (b - a) / n, x0 = a + w * i + (i ? 0.04 : 0), x1 = a + w * (i + 1) - (i < n - 1 ? 0.04 : 0); pane([x0, 0.75, Z + 0.125], [x1 - x0, 0, 0], 2, k ? 0 : 2); }
    pane([W0, 0.93, Z + 1.905], [W1 - W0, 0, 0], 1.49, 0); pane([PA - 0.105, 2.2, Z + 0.2], [0, 0, 0.95], 0.48, 0); pane([PB + 0.105, 2.2, Z + 1.15], [0, 0, -0.95], 0.48, 0); const door0 = room.length; pane([PA - 0.105, 0.1, Z + 0.2], [0, 0, 0.95], 1.95, 0); pane([PB + 0.105, 0.1, Z + 1.15], [0, 0, -0.95], 1.95, 0); const door1 = room.length;
    for (const d of [0.98, 4.64, 7.05]) pane([X1 + 0.215, 0.43, Z - d - 0.08], [0, 0, -0.79], 2.19, 0); const c = bayCorners(); for (let i = 0; i < 3; i++) { const [p, q] = [c[i], c[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], e = i ? 0.07 : 0.13, w = l - e - (i < 2 ? 0.07 : 0.13), o = 0.04; pane([p[0] + d[0] * e - d[1] * o, BAY.lo, p[1] + d[1] * e + d[0] * o], [d[0] * w, 0, d[1] * w], BAY.hi - BAY.lo, 1); }
    { const { z: [a, c], lo, hi, panes: n } = EAST_WINDOW, w = (c - a) / n; for (let i = 0; i < n; i++) { const p = a + w * i + (i ? 0.04 : 0), q = a + w * (i + 1) - (i < n - 1 ? 0.04 : 0); pane([-30.455, lo, p], [0, 0, q - p], hi - lo, 1); } }
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', pos, 3], ['normal', nor, 3], ['room', room, 1], ['leaf', room.map((_, i) => (i >= door0 && i < door1 ? 1 : 0)), 1]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    const v = (a: readonly number[]) => `vec${a.length}(${a.map(q => q.toFixed(4)).join(',')})`, list = (t: string, n: string, a: string[]) => `const ${t} ${n}[${a.length}] = ${t}[${a.length}](${a.join(',')});`;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...SKY_MAP, map: { value: null }, eye: { value: new THREE.Vector3() }, real: { value: 0 } }, vertexShader: 'attribute float room, leaf; varying float r, d0; varying vec3 p, n; void main(){ r = room; d0 = leaf; p = position; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `${SKY_MAP_GLSL} uniform sampler2D map; uniform vec3 eye; uniform float real; varying float r, d0; varying vec3 p, n;
      ${list('vec3', 'LO', ROOMS.map(q => v(q.lo)))} ${list('vec3', 'HI', ROOMS.map(q => v(q.hi)))} ${list('vec4', 'AT', SHEET.at.map(v))} ${list('float', 'RATE', SLICES.map(s => s.rate.toFixed(1)))} ${list('float', 'FRONT', SLICES.filter(s => s.front).map(s => s.front!.toFixed(2)))}
      // One slice at u, v (0 to 1), from the size at which a pixel of the screen covers a pixel of the sheet, and never from the slice next to it.
      vec4 look(int i, vec2 u, float wide){ vec4 a = AT[i]; float l = clamp(log2(max(wide * RATE[i], 1.)), 0., 5.); vec2 m = min(vec2(.5 * exp2(ceil(l))), a.zw * .5), q = a.xy + clamp(u * a.zw, m, a.zw - m); return textureLod(map, q / ${v([SHEET.w, SHEET.h])}, l); }
      void main(){
        int k = int(r + .5), b = k * 6, i; vec3 lo = LO[k], hi = HI[k], s = hi - lo, d = normalize(p - eye), far = (mix(lo, hi, step(0., d)) - p) / (d + vec3(equal(d, vec3(0.))) * 1e-5); float spread = length(fwidth(d)), out0 = distance(p, eye), t = min(far.x, min(far.y, far.z)); vec3 w = (p + d * t - lo) / s; vec2 u;
        if (t == far.z) { i = 0; u = w.xy; } else if (t == far.y) { if (d.y < 0.) { i = 2; u = vec2(w.x, 1. - w.z); } else { i = 3; u = w.xz; } } else if (d.x > 0.) { i = 4; u = w.zy; } else { i = 5; u = vec2(1. - w.z, w.y); }
        vec3 c = look(b + i, u, spread * (out0 + t)).rgb;
        float f = (FRONT[k] - p.z) / min(d.z, -1e-4); vec2 q = ((p + d * f - lo) / s).xy; if (d.z < 0. && f > 0. && f < t && q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec4 o = look(b + 1, q, spread * (out0 + f)); c = mix(c, o.rgb / max(o.a, .01), o.a); }
        // The pictures hold what the screen should show, so turn them back into light: the opposite of the tone curve.
        c = pow(c, vec3(2.2)); float top = max(c.r, max(c.g, c.b)); if (top > .68) c *= (.36 + .1024 / (1. - min(top, .96))) / top;
        // The sky in the glass: tinted panes throw back a twenty-fifth straight on, and nearly half of it along the wall. Below the horizon it is the ramp.
        vec3 e = reflect(d, n), sky = skyMap(vec3(e.x, max(e.y, .02), e.z)); sky *= 1. - .6 * smoothstep(.0, -.06, e.y); float k0 = .04 + .42 * pow(1. - abs(dot(d, n)), 4.); /* With the real room behind the glass, only the sky in it is left. The door has glass of its own then. */ if (real > 0. && d0 > .5) k0 *= 1. - real;
        // Against daylight a room looks darker than it is, so by day the glass holds back a part of it.
        float a = 1. - (1. - k0) * (1. - .38 * smoothstep(-.03, .16, sunD.y) * (real > 0. && d0 > .5 ? 1. - real : 1.)) * mix(1., mix(${TINT.night}, ${TINT.day}, smoothstep(-.03, .16, sunD.y)), real > 0. && d0 > .5 ? 1. - real : 1.); c = c * (1. - a) + sky * k0;
        gl_FragColor = vec4(mix(c, sky * k0 / max(a, .001), real), mix(1., a, real));${FINISH}
      }` }));
    this.mesh.name = 'lit rooms'; this.mesh.layers.enable(MIRROR); this.mesh.visible = false; this.mesh.onBeforeRender = (_r, _s, c) => { this.mesh.worldToLocal((this.mesh.material.uniforms.eye.value as THREE.Vector3).setFromMatrixPosition(c.matrixWorld)); this.mesh.material.uniformsNeedUpdate = true; };
  }
  private stands = true; private ready = false;
  /** Is their building there? A job's own hangar can stand in its place, and then no new picture may bring the windows back. */ set home(on: boolean) { this.stands = on; this.mesh.visible = on && this.ready; }
  /** 0: pictures of the rooms. 1: only the sky in the glass, for when the rooms themselves are drawn behind it. */
  real(k: number) { if (this.shut) this.shut.visible = k === 0; const m = this.mesh.material; m.uniforms.real.value = k; if (m.transparent === k > 0) return; m.transparent = k > 0; this.mesh.renderOrder = k > 0 ? 11 : 0; m.needsUpdate = true; }
  /** Day and sunset have a sheet each, read the first time it is wanted. */
  look(sunset: boolean) {
    const url = sunset ? SUNSET : DAY, u = this.mesh.material.uniforms, show = (t: THREE.Texture) => { u.map.value = t; this.ready = true; this.mesh.visible = this.stands; }; if (this.want === url) return; this.want = url; const old = this.sheets.get(url); if (old) { show(old); return; }
    const i = new Image(); i.onload = () => { const t = new THREE.Texture(i); t.premultiplyAlpha = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; this.sheets.set(url, t); if (this.want === url) show(t); }; i.src = url;
  }
}
