import * as THREE from 'three';

/** What the walker carries, in the camera's own frame (x right, y up, looking down -z): a sprayer wand on the right once it has been fetched, a litter grabber on the left. */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), ease = (t: number) => t * t * (3 - 2 * t);
const std = (color: string, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const rod = (r: number, a: THREE.Vector3, b: THREE.Vector3, m: THREE.Material, r2 = r) => { const d = b.clone().sub(a), q = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, d.length(), 14), m); q.position.copy(a).addScaledVector(d, 0.5); q.quaternion.setFromUnitVectors(UP, d.normalize()); return q; };
/** A work glove closed round a handle that runs along -z. */
export function glove() {
  const g = new THREE.Group(), m = std('#c98f45', 0.9), cuff = std('#2c5a86', 0.95), finger = new THREE.CapsuleGeometry(0.0125, 0.04, 6, 12), palm = new THREE.Mesh(new THREE.SphereGeometry(0.043, 20, 14), m); palm.scale.set(0.72, 0.95, 1.12); palm.position.set(0.024, -0.006, 0.004); g.add(palm);
  for (let i = 0; i < 4; i++) for (const [x, y, rz] of [[-0.004, 0.026, 1.35], [-0.027, 0.002, 0.12], [-0.01, -0.022, -1.2]]) { const f = new THREE.Mesh(finger, m); f.position.set(x, y, -0.036 + i * 0.0245); f.rotation.z = rz; f.scale.setScalar(i === 3 ? 0.88 : 1); g.add(f); }
  const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0145, 0.042, 6, 12), m); thumb.position.set(0.004, 0.034, -0.03); thumb.rotation.set(1.35, 0, 0.35); g.add(thumb); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.047, 0.09, 20), cuff); c.position.set(0.042, -0.02, 0.078); c.rotation.set(1.25, 0, -0.45); g.add(c); return g;
}
/** The sprayer standing on the ground: a pump tank with its handle up, the wand clipped to its side and the hose hanging in a loop. */
export function sprayer() {
  const g = new THREE.Group(), white = std('#e3dfd0', 0.55), black = std('#1e2123', 0.7), red = std('#c23a2a', 0.5), brass = std('#c9a04c', 0.3, 0.8), sheet = document.createElement('canvas'); sheet.width = 256; sheet.height = 128; const c = sheet.getContext('2d')!; c.fillStyle = '#4d7a34'; c.fillRect(0, 0, 256, 128); c.fillStyle = '#f3efe0'; c.font = 'bold 44px Arial,sans-serif'; c.textAlign = 'center'; c.fillText('WEEDS', 128, 58, 220); c.font = '26px Arial,sans-serif'; c.fillText('not for coffee', 128, 98, 220); const print = new THREE.CanvasTexture(sheet); print.colorSpace = THREE.SRGBColorSpace;
  const tank = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.02], [0.1, 0.02], [0.112, 0.035], [0.112, 0.3], [0.1, 0.345], [0.055, 0.38], [0.045, 0.4], [0, 0.4]].map(([x, y]) => new THREE.Vector2(x, y)), 40), white), foot = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.122, 0.04, 40), black), cap = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.054, 0.045, 28), black), label = new THREE.Mesh(new THREE.CylinderGeometry(0.1135, 0.1135, 0.13, 32, 1, true, -0.95, 1.9), new THREE.MeshStandardMaterial({ map: print, roughness: 0.6 })); foot.position.y = 0.02; cap.position.y = 0.415; label.position.y = 0.19;
  const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0.05, 0.36, 0.03), V(0.17, 0.4, 0.07), V(0.24, 0.24, 0.05), V(0.2, 0.05, 0.02), V(0.15, 0.13, 0), V(0.14, 0.24, 0)]), 48, 0.0085, 10), black);
  g.add(tank, foot, cap, label, hose, rod(0.009, V(0, 0.43, 0), V(0, 0.53, 0), std('#b9bec0', 0.35, 0.7)), rod(0.015, V(-0.075, 0.535, 0), V(0.075, 0.535, 0), red), rod(0.016, V(0.14, 0.23, 0), V(0.14, 0.4, 0), black, 0.014), rod(0.0065, V(0.14, 0.4, 0), V(0.14, 0.88, 0), brass), rod(0.0065, V(0.14, 0.88, 0), V(0.165, 0.925, 0), brass), rod(0.012, V(0.163, 0.922, 0), V(0.185, 0.948, 0), std('#e0b52c', 0.5), 0.009));
  g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = m.receiveShadow = true; });
  return { root: g, dispose() { print.dispose(); g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); } };
}
/** Droplets in flight. */ const DROPS = 220;

export class Tools {
  readonly hand = new THREE.Group(); readonly world = new THREE.Group(); private wand = new THREE.Group(); private tip = new THREE.Object3D(); private grab = new THREE.Group(); private pole: THREE.Mesh; private claw = new THREE.Group(); private jaws: THREE.Group[] = []; private drops: THREE.Points; private p = new Float32Array(DROPS * 3); private v = new Float32Array(DROPS * 3); private life = new Float32Array(DROPS); private next = 0; private due = 0; /** 1 with the wand out of sight, as at the start. */ private out = 1; private sway = V(0, 0, 0); private size = { value: 1 };
  /** Pumping the handle, 0 at rest. */ pump = 0;
  constructor() {
    const brass = std('#c9a04c', 0.3, 0.8), black = std('#1e2123', 0.7), w = this.wand; w.add(rod(0.0065, V(0, 0, -0.06), V(0, 0, -0.6), brass), rod(0.017, V(0, 0, 0.1), V(0, 0, -0.09), black, 0.0145), rod(0.0095, V(0, 0, -0.085), V(0, 0, -0.12), std('#d8b13a', 0.5)), rod(0.0065, V(0, 0, -0.6), V(0, -0.03, -0.65), brass), rod(0.014, V(0, -0.028, -0.648), V(0, -0.047, -0.68), std('#e0b52c', 0.5), 0.01));
    const lever = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.008, 0.11), std('#c23a2a', 0.5)); lever.position.set(0, 0.024, -0.03); lever.rotation.x = -0.12; const hold = glove(); hold.scale.setScalar(0.8); w.add(lever, hold); const hose = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0, 0.09), V(0.01, -0.01, 0.17), V(0.07, -0.09, 0.26), V(0.16, -0.28, 0.3)]), 24, 0.0085, 8), black); w.add(hose); this.tip.position.set(0, -0.05, -0.685); w.add(this.tip);
    const alu = std('#c6ccd0', 0.35, 0.7), red = std('#c8372b', 0.5); this.pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.009, 1, 12), alu); this.grab.add(this.pole, this.claw); this.claw.add(rod(0.012, V(0, 0, 0.03), V(0, 0, -0.012), red));
    for (const s of [-1, 1]) { const j = new THREE.Group(), curve = new THREE.CatmullRomCurve3([V(0, 0, 0), V(s * 0.026, 0, -0.022), V(s * 0.024, 0, -0.055), V(s * 0.004, 0, -0.078)]); j.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.0045, 8), red)); const pad = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 8), black); pad.position.set(s * 0.004, 0, -0.078); j.add(pad); this.jaws.push(j); this.claw.add(j); } this.grab.visible = this.wand.visible = false;
    this.hand.add(this.wand, this.grab); this.life.fill(9); this.p.fill(-999); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('life', new THREE.BufferAttribute(this.life, 1));
    this.drops = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { k: this.size }, vertexShader: 'attribute float life;varying float a;uniform float k;void main(){a=life;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=clamp(k*projectionMatrix[1][1]*(.010+.055*life)/gl_Position.w,1.5,46.);}', fragmentShader: 'varying float a;void main(){float r=length(gl_PointCoord*2.-1.);gl_FragColor=vec4(mix(vec3(.86,.94,1.),vec3(.45,.68,.98),a),smoothstep(1.,.1,r)*(.42-.30*a)*step(a,1.));}' })); this.drops.onBeforeRender = r => { this.size.value = r.domElement.height / 2; }; this.drops.frustumCulled = false; this.drops.renderOrder = 7; this.world.add(this.drops);
    this.hand.traverse(o => { o.castShadow = false; (o as THREE.Mesh).receiveShadow = false; });
  }
  /** Where the spray leaves the nozzle, in the world. */ nozzle(out = V(0, 0, 0)) { return this.tip.getWorldPosition(out); }
  /**
   * `aim` is where the spray lands, in the camera's frame, or null with the wand held low. `half` is half the width of the
   * view one metre ahead, so that the hands stay on a narrow screen. `bob` is the step, `turn` how fast the view turns.
   */
  update(dt: number, aim: THREE.Vector3 | null, half: number, bob: { x: number; y: number }, turn: number, hide: boolean) {
    this.out += ((hide ? 1 : 0) - this.out) * (1 - Math.exp(-dt * 6)); this.wand.visible = this.out < 0.97; this.sway.x += (clamp(turn * 0.018, -0.03, 0.03) - this.sway.x) * (1 - Math.exp(-dt * 7)); this.pump = Math.max(0, this.pump - dt * 3);
    const lift = Math.sin(ease(1 - Math.abs(this.pump * 2 - 1)) * 1.57) * (this.pump > 0 ? 1 : 0), x = Math.min(0.24, half * 0.36), home = V(x + this.sway.x + bob.x * 0.5, -0.25 + bob.y * 0.7 - this.out * 0.4 - lift * 0.028, -0.46); this.wand.position.lerp(home, dt ? 1 - Math.exp(-dt * 16) : 1);
    const to = aim ?? V(x * 0.45, -0.72, -1.5), d = to.clone().sub(this.wand.position).normalize(), low = d.lerp(V(-0.12, -0.34, -1).normalize(), aim ? 0.42 : 0.75).normalize(), q = new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), low); this.wand.quaternion.slerp(q, 1 - Math.exp(-dt * 12));
  }
  /** Throw droplets from the nozzle to `to` in the world. `force` is the pressure left, 0 to 1. */
  spray(dt: number, to: THREE.Vector3 | null, force: number) {
    if (to) { const from = this.nozzle(); this.due += dt * 420; while (this.due > 1) { this.due--; const i = this.next++ % DROPS, spread = 0.13 + 0.1 * force, t = 0.24, a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * spread; for (const [k, s, e] of [[0, from.x, to.x + Math.cos(a) * r], [1, from.y, to.y], [2, from.z, to.z + Math.sin(a) * r]] as const) { this.v[i * 3 + k] = (e - s) / t; this.p[i * 3 + k] = s + this.v[i * 3 + k] * Math.random() * dt; } this.v[i * 3 + 1] += 0.5 * 9.8 * t * 0.5; this.life[i] = 0; } }
    for (let i = 0; i < DROPS; i++) { if (this.life[i] > 1) continue; this.life[i] += dt / 0.27; this.v[i * 3 + 1] -= 4.9 * dt; for (let k = 0; k < 3; k++) this.p[i * 3 + k] += this.v[i * 3 + k] * dt; if (this.life[i] > 1) this.p[i * 3 + 1] = -999; } this.drops.geometry.attributes.position.needsUpdate = this.drops.geometry.attributes.life.needsUpdate = true;
  }
  /** The grabber: `reach` 0 is out of sight, 1 has the claw at `at` in the camera's frame; `shut` closes the jaws. */
  grabber(at: THREE.Vector3 | null, reach: number, shut: number) {
    this.grab.visible = !!at && reach > 0.01; if (!at) return; const from = V(-0.16, -0.5, -0.12), e = from.clone().lerp(at, 0.12 + 0.88 * ease(clamp(reach, 0, 1))), d = e.clone().sub(from), l = d.length(); d.normalize(); const back = e.clone().addScaledVector(d, -0.085); this.pole.position.copy(from).lerp(back, 0.5); this.pole.scale.y = Math.max(0.01, l - 0.085); this.pole.quaternion.setFromUnitVectors(UP, d); this.claw.position.copy(back); this.claw.quaternion.setFromUnitVectors(V(0, 0, -1), d); this.claw.scale.setScalar(1.5); this.jaws.forEach((j, i) => { j.rotation.y = (i ? -1 : 1) * (0.42 * (1 - shut) - 0.03); });
  }
  dispose() { for (const g of [this.hand, this.world]) g.traverse(o => { const m = o as THREE.Mesh; if (m.geometry) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }
}
