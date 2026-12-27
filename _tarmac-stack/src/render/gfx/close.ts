import * as THREE from 'three';
import { onQuality } from './quality.ts';
/** What only the quality "Best" draws: surfaces as fine as they are in life, for whoever stands beside them. All of it is worked out from the place, so it needs no pictures and has no pixels of its own. */
const held = new Set<WeakRef<THREE.Material>>(); let on = false;
const set = (m: THREE.Material) => { const d = (m.defines ??= {}); if (on === 'BEST' in d) return; if (on) d.BEST = ''; else delete d.BEST; m.needsUpdate = true; };
onQuality((_, s) => { on = s.best; for (const w of held) { const m = w.deref(); if (m) set(m); else held.delete(w); } });
/** Gives a material the define BEST while the player asks for it. */ export function close<M extends THREE.Material>(m: M): M { held.add(new WeakRef(m)); set(m); return m; }

/** Stones pressed into a binder, about one per unit of `p`: slope of the stone in xy, its height in z, and in w a number of its own. */
export const PEBBLES = /* glsl */`vec3 dice3(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec4 pebbles(vec2 p) { vec2 i = floor(p), f = p - i; vec4 top = vec4(0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); vec3 h = dice3(i + o); vec2 d = f - o - .12 - .76 * h.xy; float a = h.z * 6.3, R = .34 + .30 * h.x * h.z; d = vec2(d.x * cos(a) + d.y * sin(a), (d.y * cos(a) - d.x * sin(a)) * (1. + .5 * h.y)) / R; /* A little square, as broken stone is. */ float l = pow(pow(abs(d.x), 2.6) + pow(abs(d.y), 2.6), .3846), z = (1. - l * l) * (.55 + .45 * h.y); if (z > top.z) { vec2 s = d * l; top = vec4(vec2(s.x * cos(a) - s.y * sin(a), s.x * sin(a) + s.y * cos(a)), z, h.y * .6 + h.z * .4); } } return top; }`;

const WALL = (streaks: number) => /* glsl */`
#ifdef BEST
{ vec3 n_ = abs(bN), wide_ = max(abs(dFdx(bW)), abs(dFdy(bW))); float pix = max(wide_.x, max(wide_.y, wide_.z)), away = length(vViewPosition);
  if (n_.y < .5 && away < 90.) { /* Along the wall, and up it. */ vec2 q = vec2(n_.x > n_.z ? bW.z : bW.x, bW.y); float near = 1. - smoothstep(.004, .016, pix), mid = 1. - smoothstep(.03, .12, pix), far_ = 1. - smoothstep(45., 90., away);
    // Rain has run down it for years: broad veils, and thin dark runs that begin at a seam or a screw.
    float veil = grit(vec2(q.x * .9, q.y * .16)) * .6 + grit(vec2(q.x * 4.1 + 9., q.y * .3)) * .4, run_ = smoothstep(.60, .92, grit(vec2(q.x * 21., q.y * .5 + 3.))) * smoothstep(.35, .7, grit(vec2(q.x * 3.3, q.y * .8)));
    diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.80, .77, .72), vec3(1.05), smoothstep(.25, .72, veil)), .85 * float(${streaks}) * far_); diffuseColor.rgb *= mix(vec3(1.), vec3(.70, .65, .58), run_ * .55 * float(${streaks}) * mid * far_);
    // Chalked paint: a fine, uneven bloom.
    diffuseColor.rgb *= 1. + (grit(q * 55.) * .5 + grit(q * 170.) * .5 - .5) * .13 * near + (grit(q * 6.) - .5) * .09 * mid;
    // Screws with their washers in rows, each with a little rust below it.
    vec2 c = vec2(.305, 1.22), k = floor(q / c + .5), d = q - k * c; float r_ = length(d), a_ = max(pix, .0015), head = 1. - smoothstep(.0085, .0085 + a_ * 1.5, r_), ring = (1. - smoothstep(.013, .013 + a_ * 1.5, r_)) - head, own = grit(k * 7.3 + .5), rust = smoothstep(.45, .9, own) * exp(d.y * 9.) * step(d.y, 0.) * (1. - smoothstep(.004, .012, abs(d.x + .003 * sin(q.y * 40.)))); float seen = 1. - smoothstep(.006, .018, pix);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .19, .10), rust * .5 * seen); diffuseColor.rgb *= 1. - (.35 * ring - .10 * head) * seen;
    // Thin sheet is never quite flat.
    bend_ = (vec2(grit(q * vec2(1.7, .8) + .3), grit(q * vec2(1.7, .8) + 7.7)) - .5) * .10 * far_ + (head > .1 ? clamp(d / .0085, -1., 1.) * .5 * seen : vec2(0.)); wallX = n_.x > n_.z; } }
#endif`;
/** Sheet metal outdoors: rain streaks, chalked paint, screws and gentle dents. Call it last, after the maker's own shader is hooked in. `moves` ties the marks to the thing itself, for doors; `streaks` is less than 1 where the maker has drawn some already. */
export function wall<M extends THREE.MeshStandardMaterial>(m: M, moves = false, streaks = 1): M {
  const before = m.onBeforeCompile, key = Object.hasOwn(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : m.onBeforeCompile.toString(); m.onBeforeCompile = (p, r) => {
    before.call(m, p, r); p.vertexShader = p.vertexShader.replace('#include <common>', '#include <common>\n#ifdef BEST\nvarying vec3 bW, bN;\n#endif').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef BEST\nbW = ${moves ? 'position' : '(modelMatrix * vec4(position, 1.)).xyz'}; bN = normal;\n#endif`);
    p.fragmentShader = p.fragmentShader.replace('#include <common>', `#include <common>\n#ifdef BEST\nvarying vec3 bW, bN; vec2 bend_ = vec2(0.); bool wallX = false;\nfloat die(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float grit(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3. - 2. * f); return mix(mix(die(i), die(i + vec2(1., 0.)), f.x), mix(die(i + vec2(0., 1.)), die(i + 1.), f.x), f.y); }\n#endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${WALL(streaks)}`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n#ifdef BEST\nnormal = normalize(normal + (viewMatrix * vec4(wallX ? 0. : bend_.x, bend_.y, wallX ? bend_.x : 0., 0.)).xyz);\n#endif');
  }; m.customProgramCacheKey = () => `wall${moves ? 1 : 0}${streaks}${key}`; return close(m);
}
