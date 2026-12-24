import * as THREE from 'three';
import { COLOURS, HEAVEN, LOOKUP, PICTURE } from '../sky.ts';
/**
 * The painted sky of sky.ts, for everything that mirrors it, and the light from all of it that falls on level ground, added up once
 * into a picture of one pixel. Add it up again whenever the reflections are taken again.
 */
export const SKY_MAP = { ...HEAVEN, ...PICTURE, tUp: { value: null as THREE.Texture | null } };
/** `skyMap(v)`: the sky with its haze in direction `v`, which points up. */
export const SKY_MAP_GLSL = `${COLOURS}${LOOKUP}vec3 skyMap(vec3 v) { vec4 p = skyPic(v); return mix(p.rgb + flash(v, p.a), hazeC, mist.x); }\n`;
export class Above {
  private up = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }); private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // Points spread evenly over a disc are, seen from below, spread over the sky as level ground feels it. Lightning lights the ground by itself.
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...HEAVEN, ...PICTURE }, vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `${COLOURS}${LOOKUP}void main(){vec3 c=vec3(0.);for(int i=0;i<256;i++){float f=float(i)+.5,r=sqrt(f/256.),a=f*2.39996;c+=skyPic(vec3(cos(a)*r,sqrt(1.-r*r),sin(a)*r)).rgb;}c=mix(c/256.,hazeC,mist.x);/* Buildings, dust and the ground itself take the edge off the colour of the sky. */gl_FragColor=vec4(mix(c,vec3(dot(c,vec3(.2126,.7152,.0722))),.32),1.);}` }));
  constructor() { this.quad.frustumCulled = false; SKY_MAP.tUp.value = this.up.texture; }
  draw(r: THREE.WebGLRenderer) { const was = r.getRenderTarget(); r.setRenderTarget(this.up); r.render(this.quad, this.cam); r.setRenderTarget(was); }
}
