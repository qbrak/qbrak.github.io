import * as THREE from 'three';
import { depthType, fine, reversed } from './depth.ts';
import { FINISH } from './tone.ts';
const VERT = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
/** Draws the scene in full brightness range, then adds glow round bright things and shade in corners, and brings it to the screen. */
export class Post {
  private scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true, /* For looking into rooms, see lobby/mesh.ts. No bigger than plain depth. */ stencilBuffer: true, depthTexture: new THREE.DepthTexture(4, 4, depthType(), undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat) }); private steps: THREE.WebGLRenderTarget[] = []; private shade = new THREE.WebGLRenderTarget(4, 4, { format: THREE.RedFormat, depthBuffer: false }); private shade2 = this.shade.clone();
  private quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))); private eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private make = (uniforms: Record<string, THREE.IUniform>, frag: string, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: 'varying vec2 u;' + frag, depthTest: false, depthWrite: false, ...extra });
  private down = this.make({ t: { value: null }, p: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D t;uniform vec2 p;uniform float first;
    vec3 g(vec2 o){vec3 c=min(texture2D(t,u+o*p).rgb,vec3(24.));if(first>.5){float m=max(c.r,max(c.g,c.b));c*=smoothstep(.85,2.2,m);c/=1.+m*.06;}return c;}
    void main(){gl_FragColor=vec4(g(vec2(0.))*.25+(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.125+(g(vec2(-2.,0.))+g(vec2(2.,0.))+g(vec2(0.,-2.))+g(vec2(0.,2.)))*.0625,1.);}`);
  private up = this.make({ t: { value: null }, p: { value: new THREE.Vector2() } }, 'uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,u).rgb*.25;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,i%2==0?-1.:1.);c+=texture2D(t,u+o*p).rgb*.1875;}gl_FragColor=vec4(c*.82,1.);}', { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  private ao = this.make({ d: { value: this.scene.depthTexture }, p: { value: new THREE.Vector2() }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() } }, `uniform highp sampler2D d;uniform vec2 p;uniform mat4 inv,proj;
    vec3 at(vec2 q){float s=texture2D(d,q).r;vec4 v=inv*vec4(q*2.-1.,${reversed() ? 's' : 's*2.-1.'},1.);return v.xyz/v.w;}
    void main(){float z=texture2D(d,u).r;if(${reversed() ? 'z<.0001' : 'z>.9999'}){gl_FragColor=vec4(1.);return;} vec3 v=at(u);if(-v.z>90.){gl_FragColor=vec4(1.);return;} vec3 a=at(u+vec2(p.x,0.))-v,b=v-at(u-vec2(p.x,0.)),c=at(u+vec2(0.,p.y))-v,e=v-at(u-vec2(0.,p.y));vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
      float R=.75,r=clamp(R*proj[1][1]*.5/-v.z,p.y*3.,.16),f=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))),o=0.;
      for(int i=0;i<10;i++){float k=(float(i)+.5)/10.,w=f+float(i)*2.39996;vec3 q=at(u+vec2(cos(w)*proj[0][0]/proj[1][1],sin(w))*r*sqrt(k))-v;float l=length(q);o+=max(0.,dot(q,n)/(l+.001)-.12-.012*-v.z)*smoothstep(R*1.6,R*.3,l);}
      gl_FragColor=vec4(1.-min(.8,o*.17)*smoothstep(90.,50.,-v.z));}`);
  private soft = this.make({ t: { value: null }, d: { value: this.scene.depthTexture }, p: { value: new THREE.Vector2() }, near: { value: 0.1 } }, `uniform sampler2D t;uniform highp sampler2D d;uniform vec2 p;uniform float near;float z(vec2 q){return near/max(${reversed() ? '' : '1.-'}texture2D(d,q).r,1e-7);}
    void main(){float c=z(u),s=0.,w=0.;for(int i=-2;i<=2;i++){vec2 q=u+p*float(i);float k=exp(-abs(z(q)-c)/(c*.03+.02))+1e-4;s+=texture2D(t,q).r*k;w+=k;}gl_FragColor=vec4(s/w);}`);
  private last = this.make({ t: { value: this.scene.texture }, b: { value: null }, a: { value: this.shade.texture }, on: { value: 0 }, glow: { value: 0.55 } }, `uniform sampler2D t,b,a;uniform float on,glow;
    void main(){vec3 c=texture2D(t,u).rgb;if(on>.5){float s=texture2D(a,u).r,m=max(c.r,max(c.g,c.b));c*=mix(s*mix(vec3(.92,.96,1.),vec3(1.),s),vec3(1.),smoothstep(.8,2.,m));} c+=texture2D(b,u).rgb*glow; vec2 q=u-.5; c*=1.-.30*smoothstep(.12,.62,dot(q,q)); gl_FragColor=vec4(c,1.);
    ${FINISH} gl_FragColor.rgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;}`);
  corners = false;
  constructor() { this.quad.frustumCulled = false; for (let i = 0; i < 6; i++) this.steps.push(new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false })); }
  size(w: number, h: number) { this.scene.setSize(w, h); let a = w, b = h; for (const s of this.steps) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); s.setSize(a, b); } for (const s of [this.shade, this.shade2]) s.setSize(this.corners ? w >> 1 : 2, this.corners ? h >> 1 : 2); }
  private pass(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; r.setRenderTarget(to); r.render(this.quad, this.eye); }
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    const clear = r.autoClear; r.setRenderTarget(this.scene); fine(true); r.render(scene, cam); fine(false); r.autoClear = false; const s = this.steps; let from: THREE.WebGLRenderTarget = this.scene;
    for (const [i, t] of s.entries()) { const m = this.down.uniforms; m.t.value = from.texture; m.p.value.set(1 / from.width, 1 / from.height); m.first.value = i ? 0 : 1; this.pass(r, this.down, t); from = t; }
    for (let i = s.length - 1; i > 0; i--) { const m = this.up.uniforms; m.t.value = s[i].texture; m.p.value.set(1 / s[i].width, 1 / s[i].height); this.pass(r, this.up, s[i - 1]); }
    if (this.corners) { const w = this.shade.width, h = this.shade.height, a = this.ao.uniforms, b = this.soft.uniforms; a.p.value.set(1 / w, 1 / h); a.proj.value.copy(cam.projectionMatrix); a.inv.value.copy(cam.projectionMatrixInverse); this.pass(r, this.ao, this.shade); b.near.value = cam.near; b.t.value = this.shade.texture; b.p.value.set(1 / w, 0); this.pass(r, this.soft, this.shade2); b.t.value = this.shade2.texture; b.p.value.set(0, 1 / h); this.pass(r, this.soft, this.shade); }
    const l = this.last.uniforms; l.b.value = s[0].texture; l.on.value = this.corners ? 1 : 0; this.pass(r, this.last, null); r.autoClear = clear;
  }
  dispose() { for (const t of [this.scene, this.shade, this.shade2, ...this.steps]) t.dispose(); }
}
