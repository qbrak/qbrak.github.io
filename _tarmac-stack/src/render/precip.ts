import { atDepth } from './gfx/depth.ts';
import * as THREE from 'three';
import type { Air } from './air';
import { HEAD as HEADLIGHTS, IN_AIR } from './headlights.ts';
import { EXTRAS } from './air.ts';

/**
 * Everything that falls or flashes near the camera: rain, its splashes, snow, snow blown along the ground, and lightning.
 * Nothing is uploaded per frame but a few uniforms: each drop hangs in an endless world grid that wraps round the camera, and the shaders move it.
 * Colours are display colours (the caller's `ambient` is one), so no shader here converts them.
 */
export type Shelter = { x0: number; x1: number; z0: number; z1: number; top: number };
/** The lowest number is what phones draw; a storm there is a matter of light and sky, not of more drops. */ const DROPS = [1250, 4500, 9000], SPLASHES = [0, 800, 2000], RIBBONS = [24, 60, 110], SEGS = 20;
/** Drops hang in three nested boxes, L by 2/3 L high. All sizes divide SPAN, so the wind's drift can wrap there unseen; a drop's own speed is a multiple of 1/8, hence the 8. */
const BOX = [9, 18, 36], SPAN = 36 * 8, HIGH = 24 * 8, DRIFT = 96 * 8, SHELL = 2600, BOLT = 2400;
const clamp = THREE.MathUtils.clamp, step = THREE.MathUtils.smoothstep, wrap = (v: number, m: number) => v - Math.floor(v / m) * m;

const HEAD = 'precision highp float;\n#define fall(a, b, x) (1. - smoothstep(b, a, x))\n';
const SOFT = HEAD.replace('highp', 'mediump');
/** Where the scene is drawn to a bright-range picture first, that picture wants light and not display colours. `c` is multiplied by its alpha already. */
const OUT = 'uniform float light;vec4 shown(vec4 c){if(light<.5)return c;float a=max(c.a,1e-3);return vec4(pow(min(c.rgb/a,1.),vec3(2.2))*a,c.a);}\n';
const COMMON = `${HEAD}uniform vec4 roof;uniform vec3 lay;uniform float roofTop;uniform vec3 ambient,lampAt;uniform float lamp;
${IN_AIR}bool under(vec3 p,float m){return p.y<roofTop&&p.x>roof.x-m&&p.x<roof.y+m&&p.z>roof.z-m&&p.z<roof.w+m;}
vec3 lit(vec3 p){vec3 q=lampAt-p,e=p-cameraPosition;float d=dot(q,q);float f=max(dot(e,q)/sqrt(max(dot(e,e)*d,1e-6)),0.);return vec3(1.,.90,.74)*lamp*(.55+1.6*f*f*f)/(1.+d/170.)+headAir(p);}`;
/** Rain and snow: a soft capsule from where a drop is to where it was a moment ago, as the camera saw it. */
const FALL = `${COMMON}uniform vec3 base[3],off,vel;uniform float size[3];uniform vec2 view;uniform float count,wide,shut,alpha,time;attribute vec4 position4;
varying vec2 q;varying float len,hw;varying vec4 col;
void main(){int id=gl_VertexID/4,c=gl_VertexID&3,j=min(id&3,2);vec4 s=position4;vec3 B=size[j]*vec3(1.,2./3.,1.);
float r=fract(s.w*61.7),k=(5.+floor(s.w*7.99))/8.,a=smoothstep(0.,1.,(count-float(id))/(count*.12+40.));
vec3 p=base[j]+mod(s.xyz*B+off*vec3(1.,k,1.)-base[j],B),e=abs((p-base[j])/B*2.-1.);e=fall(vec3(1.),vec3(.72),e);a*=e.x*e.y*e.z;
vec3 v=vec3(vel.x,vel.y*k,vel.z);float turn=1.;
#ifdef SNOW
float h=6.283*r,g=.7+1.6*fract(r*7.);vec3 w=vec3(sin(time*g+h)+.4*sin(time*g*2.3+h*3.),.45*sin(time*g*1.3+h*5.),cos(time*g*.9+h*2.)+.4*cos(time*g*2.1+h));p+=w*(.10+.22*fract(r*13.));v+=w.zyx*vec3(.35,.3,-.35)*g;turn=.62+.38*sin(time*(2.+5.*r)+h*4.);
#else
v+=(vec3(fract(r*11.),.5,fract(r*17.))-.5)*.7;
#endif
gl_Position=vec4(2.,2.,2.,1.);if(a<=.004||p.y<.02+dot(lay,vec3(p.xz,1.))||under(p,.1)||under(p-v*shut,.1))return;
vec4 A=viewMatrix*vec4(p,1.),T=viewMatrix*vec4(p-v*shut,1.);float d=min(-A.z,-T.z);if(d<.4)return;float dist=max(length(A.xyz),d);a*=smoothstep(.55,1.3,min(d*1.15,dist));
A=projectionMatrix*A;T=projectionMatrix*T;vec3 na=A.xyz/A.w,nt=T.xyz/T.w;vec2 half_=view*.5,sa=na.xy*half_,sd=nt.xy*half_-sa;float L=length(sd);vec2 u=L>.01?sd/L:vec2(0.,1.);len=min(L,view.y*.3);
float px=wide*
#ifdef SNOW
/* Most flakes are small; now and then a clump of them comes down. */(.6+1.9*r*r*r*r)*
#else
(.65+.7*r)*
#endif
projectionMatrix[1][1]*half_.y/dist,least=view.y*LEAST+.75;hw=max(px,least)*.5;a*=pow(min(px/least,1.),.6)*alpha*(.45+.55*fract(r*29.));
#ifdef SNOW
a*=mix(1.,hw*2./(hw*2.+len),.62)*(.75+.25*turn);
#endif
float along=(c&1)==0?-hw-1.:len+hw+1.,side=((c&2)==0?-1.:1.)*(hw+1.);q=vec2(along,side);
vec2 o=sa+u*along+vec2(-u.y,u.x)*side;gl_Position=vec4(o/half_,mix(na.z,nt.z,L>.01?clamp(along/L,0.,1.):0.),1.);
float up=(p.y-cameraPosition.y)/dist;vec3 body=ambient*
#ifdef SNOW
mix(1.18,.86,smoothstep(-.12,.35,up))+.02,ray=lit(p)*1.1;
#else
mix(1.12,1.02,smoothstep(-.1,.3,up))+.015,ray=lit(p)*1.7;
#endif
col=vec4((min(body,1.)+ray)*a,a);hw=
#ifdef SNOW
hw*turn;
#else
hw;
#endif
}`;
const DROP = `${SOFT}${OUT}varying highp vec2 q;varying highp float len,hw;varying vec4 col;void main(){highp float t=clamp(q.x,0.,len),d=length(vec2(q.y,q.x-t));
#ifdef SNOW
float a=smoothstep(0.,.85,1.-d/(hw+.8));
#else
float f=t/max(len,1.),a=fall(hw+.6,hw-.6,d)*(len<3.?1.:smoothstep(0.,.2,f)*fall(1.,.35,f));
#endif
gl_FragColor=shown(col*a);}`;
/** Splashes: half of them rings on the ground, half little crowns standing up. Three patch sizes fade into each other as the camera backs off. */
const SPLASH = `${COMMON}uniform vec2 aim,view;uniform vec3 size,weight;uniform float count,time,big,alpha;attribute vec4 position4;varying vec4 q;varying vec4 col;
vec2 hash(vec2 p){vec3 a=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy);}
void main(){int id=gl_VertexID/4,c=gl_VertexID&3,j=id%3;bool crown=(id/3)%2==0;vec4 s=position4;float S=size[j],life=crown?.16+.1*s.w:.3+.25*s.w,n=time/life+s.z*50.,f=fract(n);
vec2 h=hash(vec2(floor(n),s.x*977.+s.y*313.)),b=aim-S*.5,g=b+mod(h*S-b,S),e=fall(vec2(1.),vec2(.7),abs((g-b)/S*2.-1.));vec3 p=vec3(g.x,.02+dot(lay,vec3(g,1.)),g.y);
float a=alpha*weight[j]*e.x*e.y*smoothstep(0.,1.,(count-float(id))/(count*.15+20.)),d=distance(p,cameraPosition);a*=smoothstep(.5,1.,d)*fall(75.,50.,distance(g,aim));
gl_Position=vec4(2.,2.,2.,1.);if(a<.004||under(p,.1))return;
float px=projectionMatrix[1][1]*view.y*.5/d,r=(crown?.028:.012+.055*sqrt(f))*big*(.6+.8*s.w),l=max(r,(crown?1.6:1.3)*(view.y*.0008+.5)/px);a*=pow(r/l,.7);r=l;
vec2 u=vec2((c&1)==0?-1.:1.,(c&2)==0?-1.:1.);vec3 z=cameraPosition-p;vec3 right=normalize(vec3(z.z,0.,-z.x)+vec3(1e-4,0.,0.));
if(crown){a*=.85*(1.-f*f)*smoothstep(0.,.12,abs(z.y)/d*-1.+1.);p+=right*u.x*r+vec3(0.,(u.y*.5+.5)*r*1.5,0.);}else{a*=.8*(1.-f)*(1.-f);p+=vec3(u.x,0.,u.y)*r;}
q=vec4(u,crown?1.+f:-r*px,h.x);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);col=vec4((min(ambient*1.12+.02,1.)+lit(p)*1.2)*a,a);}`;
const SPLAT = `${SOFT}${OUT}varying vec4 q;varying vec4 col;void main(){float a;if(q.z>0.){float f=q.z-1.,y=q.y*.5+.5,x=q.x,w=mix(.3,.75,f),top=.55*f*(1.-f)*4.*(.6+.4*sin(x*(9.+q.w*6.)+q.w*40.));
/* a thin wall of water flaring outwards with a ragged rim, a lit foot, and two droplets thrown off it */ float wall=w*(.7+.5*y);a=fall(wall+.15,wall-.2,abs(x))*(.45+.55*fall(.4,.0,wall-abs(x)))*fall(top+.2,top-.35,y);a+=.5*fall(1.,.2,length(vec2(x/w,y*7.)));
float s=q.w*2.-1.,b=fract(q.w*17.);a+=fall(.12,.03,length(vec2(x-s*(.3+f),y-(.2+(2.2+b)*f*(1.-f)))))+.7*fall(.1,.02,length(vec2(x+s*(.2+.6*f)*b,y-(.15+(1.6+b)*f*(1.-f)))));a=min(a,1.);}
else{float r=length(q.xy),w=clamp(1.2/max(-q.z,1.),.14,.6);a=fall(w,0.,abs(r-(1.-w)));}gl_FragColor=shown(col*a);}`;
/** Snow blown along the ground: soft ribbons that snake downwind, torn by streaming noise. */
const BLOWN = `${COMMON}uniform vec2 aim,off,wind;uniform float count,time,alpha,sand;varying vec4 q;varying vec4 col;
vec4 hash(float n){return fract(sin(vec4(n,n+1.7,n+3.1,n+5.3)*vec4(12.99,78.23,37.72,93.99))*vec4(4375.85,2263.21,1357.61,3571.93));}
void main(){float i=position.z,S=mod(i,3.)<.5?32.:96.;vec4 h=hash(i+1.);float k=(6.+floor(h.w*4.))/8.;vec2 b=aim-S*.5,m=b+mod(h.xy*S+off*k-b,S),e=fall(vec2(1.),vec2(.65),abs((m-b)/S*2.-1.));
float L=mix(12.,24.,h.z),s=(position.x-.5)*L,ph=h.w*40.,W=mix(.8,2.6,fract(h.w*17.))*(S>40.?1.5:.8);vec2 g=m+wind*s+vec2(-wind.y,wind.x)*(.42*sin(s*.36-time*1.1+ph)+.08*sin(s*.8-time*2.1+ph*2.)+position.y*W*.5*(.78+.22*sin(s*.5+ph-time*1.7)));
float t=position.y*.5+.5,up=W*mix(.04,.28,h.y*h.y)*(.7+.3*sin(s*.9-time*3.+ph));vec3 p=vec3(g.x,.03+t*up+dot(lay,vec3(g,1.)),g.y);
float a=alpha*e.x*e.y*clamp(count-i,0.,1.)*smoothstep(0.,.3,position.x)*fall(1.,.6,position.x)*smoothstep(.5,1.4,distance(p,cameraPosition))*fall(80.,55.,distance(g,aim));if(under(p,1.2))a=0.;
q=vec4(s*.55-time*2.6+ph,position.y*W*1.1+ph*3.,position.y,s*2.1-time*7.);col=vec4(mix(min(ambient*1.12+.03,1.),vec3(.88,.70,.50)*min(ambient.g*1.12,1.),sand)+lit(p)*mix(.8,.3,sand),a);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`;
const WISP = `${HEAD}${OUT}varying vec4 q;varying vec4 col;float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*7.);}float n(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
void main(){if(col.a<.004)discard;float e=max(1.-q.z*q.z,0.),a=min(col.a,1.)*e*e*smoothstep(.15,1.05,n(q.xy*vec2(.7,1.))*.7+n(vec2(q.w*.35,q.y*1.8))*.4);gl_FragColor=shown(vec4(col.rgb*a,a));}`;
/** The bolt: vertices in real metres round the camera, shrunk onto a shell inside the far plane and laid on the sky's depth. */
const FLASH = `attribute vec3 before,after;attribute vec3 pen;uniform vec2 view;uniform float scale;varying vec3 q;vec2 at(vec4 p){return p.xy/max(p.w,1.)*view*.5;}
void main(){mat4 m=projectionMatrix*modelViewMatrix;vec4 p=m*vec4(position,1.),b=m*vec4(before,1.),a=m*vec4(after,1.);vec2 u=normalize(at(a)-at(b)+vec2(1e-4,1e-4));bool soft=pen.z<0.;
float m1=scale*view.y*projectionMatrix[1][1]*.5/max(p.w,1.),w=soft?min(view.y*.05,170.*m1)*pen.y:max(4.5*pen.y*m1,1.+view.y*.0016*pen.y);gl_Position=p;gl_Position.xy+=vec2(-u.y,u.x)*pen.x*w/view*2.*p.w;${atDepth(0.99999)}q=vec3(pen.x,abs(pen.z),soft?1.:0.);}`;
const GLOW = `${SOFT}${OUT}varying vec3 q;uniform float power;void main(){float e=1.-abs(q.x);vec3 c=q.z>.5?vec3(.42,.44,.95)*e*e*e*.38:mix(vec3(.55,.55,1.),vec3(1.),smoothstep(.2,.6,e))*smoothstep(0.,.55,e);gl_FragColor=shown(vec4(c*q.y*power,1.));}`;

export class Precip {
  readonly root = new THREE.Group();
  private readonly rain: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private readonly snow: typeof this.rain; private readonly splash: typeof this.rain; private readonly blown: typeof this.rain; private readonly bolt: typeof this.rain;
  private readonly shared = { ...HEADLIGHTS, roof: { value: new THREE.Vector4(1, -1, 1, -1) }, /** The ground as a plane: rise per metre along x and z, and its height at zero. */ lay: { value: new THREE.Vector3() }, roofTop: { value: -1e4 }, ambient: { value: new THREE.Color() }, lampAt: { value: new THREE.Vector3() }, lamp: { value: 0 }, view: { value: new THREE.Vector2(900, 500) }, time: { value: 0 }, light: { value: 0 }, base: { value: BOX.map(() => new THREE.Vector3()) }, size: { value: [...BOX] }, aim: { value: new THREE.Vector2() } };
  level: 0 | 1 | 2 = 1; private box: Shelter | null = null;
  /** Camera last frame, its smoothed speed, and whether the drops are out past a hangar door. `veil` hides them while that changes. */
  private readonly last = new THREE.Vector3(NaN, 0, 0); private readonly pace = new THREE.Vector3(); private inside = false; private veil = 1; private fresh = true;
  /** Bolt: seconds since the strike, second flash or none, where, and when recent flashes were. */
  private age = 9; private again = 0; private soft = false; private metres = 4000; private clock = 0; private peaks: number[] = [];

  /** How the ground lies. */ lie(m: THREE.Matrix4) { const e = m.elements, a = e[4] / e[5], b = e[6] / e[5]; this.shared.lay.value.set(-a, -b, e[13] + a * e[12] + b * e[14]); }
  constructor() {
    // One static buffer serves rain, snow and splashes: four random numbers, the same for the four corners of a drop. The shader gets the corner from the vertex number.
    const N = DROPS[2], at = new Uint16Array(N * 16), ix = new Uint16Array(N * 6); for (let i = 0; i < N; i++) { for (let k = 0; k < 4; k++) { const v = Math.random() * 65535; for (let c = 0; c < 4; c++) at[i * 16 + c * 4 + k] = v; } ix.set([0, 1, 2, 2, 1, 3].map(c => c + i * 4), i * 6); }
    const seeds = new THREE.BufferAttribute(at, 4, true), index = new THREE.BufferAttribute(ix, 1), u = this.shared, one = () => ({ value: 0 }), v3 = () => ({ value: new THREE.Vector3() });
    const mesh = (g: THREE.BufferGeometry, vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, order: number, more: THREE.ShaderMaterialParameters = {}) => {
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, forceSinglePass: true, ...more }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = order; m.raycast = () => { }; m.onBeforeRender = r => { r.getDrawingBufferSize(u.view.value); }; this.root.add(m); return m;
    };
    const drops = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position4', seeds); g.setIndex(index); g.setDrawRange(0, 0); return g; }, fall = () => ({ ...u, off: v3(), vel: v3(), count: one(), wide: one(), shut: one(), alpha: one() });
    this.rain = mesh(drops(), FALL, DROP, fall(), 8, { defines: { LEAST: '.0011' } }); this.snow = mesh(drops(), FALL, DROP, fall(), 8, { defines: { SNOW: 1, LEAST: '.0022' } });
    this.splash = mesh(drops(), SPLASH, SPLAT, { ...u, size: v3(), weight: v3(), count: one(), big: one(), alpha: one() }, 6);
    const R = RIBBONS[2], p = new Float32Array(R * (SEGS + 1) * 6), bi: number[] = []; let o = 0; for (let i = 0; i < R; i++) for (let s = 0; s <= SEGS; s++) { const v = o / 3; if (s < SEGS) bi.push(v, v + 1, v + 2, v + 2, v + 1, v + 3); for (const e of [-1, 1]) { p[o++] = s / SEGS; p[o++] = e; p[o++] = i; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(bi); g.setDrawRange(0, 0); this.blown = mesh(g, BLOWN, WISP, { ...u, off: { value: new THREE.Vector2() }, wind: { value: new THREE.Vector2(1, 0) }, count: one(), alpha: one(), sand: one() }, 7);
    const b = new THREE.BufferGeometry(), bx: number[] = []; for (const n of ['position', 'before', 'after', 'pen']) b.setAttribute(n, new THREE.BufferAttribute(new Float32Array(BOLT * 3), 3).setUsage(THREE.DynamicDrawUsage)); for (let i = 0; i + 3 < BOLT; i += 2) bx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3); b.setIndex(bx);
    this.bolt = mesh(b, FLASH, GLOW, { view: u.view, light: u.light, scale: one(), power: one() }, 5, { blending: THREE.AdditiveBlending });
  }
  setLevel(n: 0 | 1 | 2) { this.level = n; }
  /** Drawn into a picture of light instead of straight to the screen. */ set light(on: boolean) { this.shared.light.value = on ? 1 : 0; }
  shelter(b: Shelter | null) { this.box = b ? { ...b } : null; if (b) this.shared.roof.value.set(b.x0, b.x1, b.z0, b.z1); this.shared.roofTop.value = b ? b.top : -1e4; }

  update(camera: THREE.PerspectiveCamera, dt: number, air: Air, ambient: THREE.Color, lampAt: THREE.Vector3, lampPower: number) {
    const u = this.shared, cam = camera.position, e = camera.matrixWorld.elements, L = this.level; dt = clamp(dt, 0, 0.1); this.clock += dt; this.strobe(cam, dt);
    const drift = Math.max(Math.hypot(air.windX, air.windZ), air.wind), blow = step(drift, 7, 16) * Math.max(air.snowRamp, air.snowLand * 0.7, air.snow * 0.9) * (1 - air.rain) * step(-air.temp, -2.5, 0), grit = air.dust * step(drift, 4, 11) * (1 - air.rain), ash = air.snow > 0 || !EXTRAS.plume ? 0 : step(air.smoke, 0.55, 0.9) * 0.012;
    // The camera's own speed slants the drops too, but a cut to another view is not speed.
    const jump = this.last.distanceTo(cam); if (dt > 0) { if (jump < 40 * dt + 0.02) this.pace.lerp(_v.copy(cam).sub(this.last).divideScalar(dt).clampLength(0, 14), 1 - Math.exp(-dt * 12)); else this.pace.set(0, 0, 0); this.last.copy(cam); }
    const on = air.rain > 0.004 || air.snow > 0.004 || blow > 0.01 || grit > 0.02 || ash > 0.004; if (!on && !this.rain.visible && !this.snow.visible && !this.splash.visible && !this.blown.visible) { this.fresh = false; return; }
    u.time.value = (u.time.value + dt) % 5000; u.lampAt.value.copy(lampAt); u.lamp.value = lampPower; u.ambient.value.copy(ambient).lerp(_flash, clamp(air.flash, 0, 1) * 0.5);
    camera.updateMatrixWorld(); const fx = -e[8], fy = -e[9], fz = -e[10], flat = Math.hypot(fx, fz) || 1e-3;
    // Under a roof the nearest drops are out past the door, so all three boxes move out there and grow.
    const b = this.box, under = !!b && cam.y < b.top && cam.x > b.x0 && cam.x < b.x1 && cam.z > b.z0 && cam.z < b.z1; if (under !== this.inside) { this.veil = Math.max(0, this.veil - dt * 7); if (!this.veil || jump > 3 || this.fresh) { this.inside = under; this.veil = 0; } } else this.veil = Math.min(1, this.veil + dt * 5);
    let out = 0; const hx = fx / flat, hz = fz / flat; if (this.inside && b) out = clamp(Math.min(hx ? ((hx > 0 ? b.x1 : b.x0) - cam.x) / hx : 1e3, hz ? ((hz > 0 ? b.z1 : b.z0) - cam.z) / hz : 1e3), 0, 90);
    for (let j = 0; j < 3; j++) { const s = u.size.value[j] = this.inside ? 36 : BOX[j], h = s * 2 / 3, k = out ? out + s * 0.4 : 0; u.base.value[j].set(cam.x + (out ? hx * k : fx * s * 0.4) - s / 2, Math.max(cam.y + fy * h * 0.42, h * 0.36) - h / 2, cam.z + (out ? hz * k : fz * s * 0.4) - s / 2); }
    // Where the camera looks at the ground.
    const reach = Math.min(fy < -0.02 ? cam.y / -fy : 1e3, 34 / flat), dist = Math.max(1, Math.hypot(cam.y, flat * reach)); u.aim.value.set(cam.x + fx * reach, cam.z + fz * reach);
    const wx = air.windX, wz = air.windZ, rich = L === 0 ? 1.25 : L === 1 ? 1.1 : 1;

    const fall = (m: typeof this.rain, amount: number, vx: number, vy: number, vz: number, wide: number, shut: number, alpha: number) => {
      const w = m.material.uniforms, off = w.off.value as THREE.Vector3, want = amount > 0.004 ? (m === this.snow ? [4500, 9000, 9000][L] : DROPS[L]) * Math.pow(clamp(amount, 0, 1), m === this.snow ? 0.5 : 0.75) : 0, n = w.count.value += (want - w.count.value) * (this.fresh ? 1 : 1 - Math.exp(-dt * 3));
      off.set(wrap(off.x + vx * dt, SPAN), wrap(off.y + vy * dt, HIGH), wrap(off.z + vz * dt, SPAN)); (w.vel.value as THREE.Vector3).set(vx, vy, vz).sub(this.pace); w.wide.value = wide * rich * (this.inside ? 1.6 : 1); w.shut.value = shut; w.alpha.value = alpha * (this.inside && m === this.rain ? 1.5 : 1) * this.veil * Math.min(1, n / 60);
      m.visible = n > 6 && this.veil > 0.01; m.geometry.setDrawRange(0, Math.ceil(Math.min(n, DROPS[2])) * 6); return n;
    };
    const r = clamp(air.rain, 0, 1); fall(this.rain, r, wx * 0.8, -(4 + 4.6 * Math.sqrt(r)), wz * 0.8, 0.0022 + 0.0022 * r, 0.02 + 0.014 * r, 0.36 + 0.14 * r);
    /* A little ash comes down out of thick wildfire smoke. */ const s = clamp(air.snow || ash, 0, 1); fall(this.snow, s, wx * 0.95, -((air.snow ? 0.85 : 0.35) + 0.6 * s), wz * 0.95, 0.017 + 0.003 * s, 0.005 + 0.006 * step(drift, 6, 18), 0.92);

    const w = this.splash.material.uniforms, wet = SPLASHES[L] * Math.pow(r, 0.8), n = w.count.value += ((r > 0.004 ? wet : 0) - w.count.value) * (this.fresh ? 1 : 1 - Math.exp(-dt * 3)); this.splash.visible = n > 3; this.splash.geometry.setDrawRange(0, Math.ceil(n) * 6);
    if (this.splash.visible) { const lod = Math.log2(clamp(dist * 1.1, 2.5, 90)), k = Math.floor(lod), f = lod - k; for (let i = 0; i < 3; i++) { const g = (k + i) % 3; (w.size.value as THREE.Vector3).setComponent(g, 2 ** (k + i)); (w.weight.value as THREE.Vector3).setComponent(g, i === 0 ? 1 - f : i === 1 ? 1 : f); } w.big.value = 0.75 + 0.6 * r; w.alpha.value = 0.4 + 0.25 * r; }

    const q = this.blown.material.uniforms, c = q.count.value += (RIBBONS[L] * Math.sqrt(Math.max(blow, grit)) - q.count.value) * (this.fresh ? 1 : 1 - Math.exp(-dt * 1.5)), o = q.off.value as THREE.Vector2, dir = q.wind.value as THREE.Vector2; this.blown.visible = c > 0.5 && Math.max(blow, grit) > 0.004; this.blown.geometry.setDrawRange(0, Math.ceil(c) * SEGS * 6);
    if (this.blown.visible) { o.set(wrap(o.x + wx * 0.7 * dt, DRIFT), wrap(o.y + wz * 0.7 * dt, DRIFT)); const a = Math.hypot(wx, wz); if (a > 1) dir.set(wx / a, wz / a); q.alpha.value = Math.max(0.42 * Math.min(1, blow * 1.6), 0.36 * Math.min(1, grit * 1.5)); q.sand.value = grit / (grit + blow + 1e-4); }
    this.fresh = false;
  }

  strike(azimuth: number, metres: number, soft = false) {
    // Never more than three flashes in any second, over all strikes, for people whom flicker harms.
    this.peaks = this.peaks.filter(t => this.clock - t < 1.05); if (this.peaks.length > 2) return; this.peaks.push(this.clock); this.soft = soft; this.again = this.peaks.length < 3 && !soft ? 0.36 : 0; /* In step with AIR.flash. */ if (this.again) this.peaks.push(this.clock + this.again);
    this.age = 0; this.metres = clamp(metres, 600, 15000); const g = this.bolt.geometry, get = (n: string) => g.attributes[n] as THREE.BufferAttribute, P = get('position'), A = get('before'), Z = get('after'), W = get('pen'), sx = Math.sin(azimuth), sz = Math.cos(azimuth), rnd = (k: number) => (Math.random() - 0.5) * 2 * k; let v = 0;
    type Q = [number, number]; const put = (k: THREE.BufferAttribute, i: number, q: Q) => k.setXYZ(i, sx * this.metres + sz * q[0], q[1], sz * this.metres - sx * q[0]);
    /** One stroke of the pen along `l`; doubled points of no width at the ends hide the jump to the next one. */
    const draw = (l: Q[], w: (t: number) => number, light: (q: Q, t: number) => number, soft: boolean) => {
      if (v + l.length * 2 + 4 > BOLT) return; const dot = (i: number, side: number, t: number, z: number) => { put(P, v, l[i]); put(A, v, l[Math.max(0, i - 1)]); put(Z, v, l[Math.min(l.length - 1, i + 1)]); W.setXYZ(v++, side, w(t), z); };
      const n = l.length - 1; dot(0, 0, 0, 0); dot(0, 0, 0, 0); l.forEach((q, i) => { const t = i / n, z = (soft ? -1 : 1) * light(q, t); dot(i, -1, t, z); dot(i, 1, t, z); }); dot(n, 0, 1, 0); dot(n, 0, 1, 0);
    };
    /** A jagged way from a to b, by halving. */
    const way = (a: Q, b: Q, deep: number, rough: number): Q[] => { if (!deep) return [a, b]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) * rough, m: Q = [(a[0] + b[0]) / 2 + rnd(d), (a[1] + b[1]) / 2 + rnd(d * 0.45)]; return [...way(a, m, deep - 1, rough), ...way(m, b, deep - 1, rough).slice(1)]; };
    const high = 1300 + Math.random() * 700, main = way([rnd(500), high], [0, -30], 7, 0.17), dim = (q: Q) => step(high - q[1], -high * 0.02, high * 0.2), coarse = (l: Q[], n: number) => l.filter((_, i) => i % n === 0 || i === l.length - 1);
    const limb = (l: Q[], from: number, size: number, bright: number, deep: number) => { const a = l[from], way1 = l[Math.min(l.length - 1, from + 6)], lean = Math.sign(way1[0] - a[0] || rnd(1)) * (Math.random() < 0.7 ? 1 : -1), g1 = lean * (0.45 + Math.random() * 0.65), b: Q = [a[0] + Math.sin(g1) * size, Math.max(40, a[1] - Math.cos(g1) * size)], k = way(a, b, deep, 0.15); draw(k, t => bright * (1 - t * 0.85), (q, t) => dim(q) * bright * 1.35 * (1 - t * t * 0.9), false); if (deep > 4) draw(coarse(k, 8), t => bright * 0.7 * (1 - t), (q, t) => dim(q) * bright * (1 - t), true); return k; };
    draw(coarse(main, 16), () => 1.25, q => dim(q), true); draw(main, t => 1 - t * 0.25, q => dim(q), false);
    const arms = 5 + Math.floor(Math.random() * 5); for (let i = 0; i < arms; i++) { const at = Math.floor((0.08 + 0.72 * Math.random()) * main.length), k = limb(main, at, high * (0.12 + 0.33 * Math.random()), 0.3 + 0.28 * Math.random(), 5); for (let j = Math.floor(Math.random() * 3.6); j > 0; j--) limb(k, 4 + Math.floor(Math.random() * (k.length - 12)), high * (0.05 + 0.1 * Math.random()), 0.22, 4); }
    for (const k of [P, A, Z, W]) { k.clearUpdateRanges(); k.addUpdateRange(0, v * 3); k.needsUpdate = true; } g.setDrawRange(0, Math.max(0, v - 2) * 3);
  }
  /** Each flash jumps up and dies away; the gap between two is a dip, not darkness. */
  private strobe(cam: THREE.Vector3, dt: number) {
    const t = this.age, end = 0.75; this.bolt.visible = t < end; if (!this.bolt.visible) return; const k = SHELL / this.metres, w = this.bolt.material.uniforms, pulse = (s: number, fast: number) => s < 0 ? 0 : Math.exp(-s * fast); this.age += dt;
    w.power.value = Math.min(1, Math.max(pulse(t, this.again ? 7 : 4), this.again ? 0.9 * pulse(t - this.again, 6) : 0)) * step(end - t, 0, 0.18) * clamp(1.15 - this.metres / 26000, 0.6, 1) * (this.soft ? 0.3 : 1); w.scale.value = k; this.bolt.scale.setScalar(k); this.bolt.position.set(cam.x, cam.y - cam.y * k, cam.z);
  }
  dispose() { for (const m of [this.rain, this.snow, this.splash, this.blown, this.bolt]) { m.geometry.dispose(); m.material.dispose(); } this.root.removeFromParent(); this.root.clear(); }
}
const _v = new THREE.Vector3(), _flash = new THREE.Color(0.82, 0.86, 1);
