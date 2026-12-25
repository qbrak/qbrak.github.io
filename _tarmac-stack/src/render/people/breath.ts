import * as THREE from 'three';
import type { Person } from './person.ts';

const N = 28, V = new THREE.Vector3();
/** Breath in cold air: a small cloud at the mouth every few seconds, for those who stand close enough to see it. One draw for everybody, none when it is warm. */
export class Breath {
  readonly points: THREE.Points; private age = new Float32Array(N).fill(9); private v = new Float32Array(N * 3); private at: THREE.BufferAttribute; private life: THREE.BufferAttribute; private next = 0; private wait = new Map<string, number>(); private on = false; private wx = 0; private wz = 0;
  constructor() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', this.at = new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('life', this.life = new THREE.BufferAttribute(new Float32Array(N).fill(1), 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tall: { value: 800 } }, vertexShader: 'attribute float life;varying float k;uniform float tall;void main(){k=life;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=life>=1.?0.:tall*projectionMatrix[1][1]*.5*(.05+.26*sqrt(life))/-p.z;}', fragmentShader: 'varying float k;void main(){vec2 q=gl_PointCoord*2.-1.;float a=max(0.,1.-dot(q,q));gl_FragColor=vec4(.93,.95,.98,a*a*.20*(1.-k)*min(1.,k*12.));}' });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false; this.points.visible = false; this.points.name = 'breath'; this.points.onBeforeRender = r => { m.uniforms.tall.value = r.getDrawingBufferSize(new THREE.Vector2()).y; };
  }
  begin(dt: number, on: boolean, wx: number, wz: number) { this.on = on; this.wx = wx; this.wz = wz; if (!this.points.visible || dt <= 0) return; for (let i = 0; i < N; i++) { if (this.age[i] > 1) continue; this.age[i] += dt / 1.5; const s = Math.exp(-2.4 * dt); for (let c = 0; c < 3; c++) this.v[i * 3 + c] *= s; this.at.array[i * 3] += (this.v[i * 3] + this.wx * 0.08) * dt; this.at.array[i * 3 + 1] += (this.v[i * 3 + 1] + 0.09) * dt; this.at.array[i * 3 + 2] += (this.v[i * 3 + 2] + this.wz * 0.08) * dt; this.life.array[i] = Math.min(1, this.age[i]); } }
  /** Somebody close by breathes out, now and then, and with every word. */
  from(who: string, p: Person, dt: number) {
    if (!this.on || dt <= 0) return; const t = (this.wait.get(who) ?? Math.random() * 3) - dt; if (t > 0) { this.wait.set(who, t); return; } this.wait.set(who, p.talk > 0 ? 0.35 : 2.8 + Math.random()); const y = p.root.rotation.y, i = this.next = (this.next + 1) % N; p.mouth(V); this.at.setXYZ(i, V.x, V.y, V.z); this.v.set([Math.cos(y) * 0.55, -0.08, -Math.sin(y) * 0.55], i * 3); this.age[i] = 0; this.life.setX(i, 0.001);
  }
  end() { this.points.visible = this.on || this.age.some(a => a < 1); if (this.points.visible) this.at.needsUpdate = this.life.needsUpdate = true; }
}
