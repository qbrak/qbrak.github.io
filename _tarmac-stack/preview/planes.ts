/** Plane viewer for checking shapes: scripts/planes.mjs drives it. show(id, view) draws one picture. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AIRCRAFT, TowWorld, noseX, tugFor, tugPoseFor } from '../src/engine/index.ts';
import { AircraftMesh } from '../src/render/aircraft-mesh.ts';

const canvas = document.querySelector('canvas')!, r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true }); r.shadowMap.enabled = true; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#b9cbd8'); scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42;
scene.add(new THREE.HemisphereLight('#cfe0ee', '#8a7c66', 1)); const sun = new THREE.DirectionalLight('#ffd9a6', 3.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04; scene.add(sun, sun.target);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: '#9a9b97', roughness: 0.95 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
let mesh: AircraftMesh | null = null, cur = '';
/**
 * Views: pov (tug driver's seat), nose (close, front quarter), gear (nose gear), main (main gear), walk (standing by the cabin), quarter, tail, and the flat ones side, front, top.
 * Flat views have no perspective: `scale` pixels per metre, nose to the left in side and top, nose tip `pad` metres from the left edge, ground `pad` metres from the bottom.
 */
async function show(id: string, view: string, w = 1000, h = 640, opt: { scale?: number; pad?: number; at?: [number, number, number]; steer?: number; paint?: string } = {}) {
  const s = AIRCRAFT[id], paintName = opt.paint ?? id; if (cur !== id + paintName) { if (mesh) scene.remove(mesh.root); const world = await TowWorld.create(); const a = world.addAircraft(id, id, { x: 0, z: 0, yaw: 0 }); a.parkingBrake = false; a.paint = opt.paint; mesh = new AircraftMesh(a); mesh.update(0); mesh.root.position.set(0, 0, 0); scene.add(mesh.root); cur = id + paintName; }
  r.setPixelRatio(1); r.setSize(w, h, false); const nx = noseX(s), cy = s.fuselage.centreY, P = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), R = s.fuselage.height; let cam: THREE.Camera; const flat = ['side', 'front', 'top'].includes(view);
  ground.visible = !flat; scene.background = new THREE.Color(flat ? '#7f97a8' : '#b9cbd8');
  if (flat) {
    const pad = opt.pad ?? 0.5, k = opt.scale ?? (view === 'front' ? w / (s.span + 2 * pad) : w / (s.length + 2 * pad)), W = w / k, H = h / k, o = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0.1, 400);
    if (view === 'side') { o.position.set(nx + pad - W / 2, H / 2 - pad, -150); o.lookAt(nx + pad - W / 2, H / 2 - pad, 0); }
    if (view === 'top') { o.position.set(nx + pad - W / 2, 150, 0); o.up.set(0, 0, -1); o.lookAt(nx + pad - W / 2, 0, 0); o.up.set(0, 0, 1); o.rotation.set(-Math.PI / 2, 0, Math.PI); }
    if (view === 'front') { o.position.set(150, H / 2 - pad, 0); o.lookAt(0, H / 2 - pad, 0); }
    cam = o;
  } else {
    const p = new THREE.PerspectiveCamera(46, w / h, 0.05, 900), t = tugFor(s), tp = tugPoseFor(s, t, { x: 0, z: 0, yaw: 0 }); let from: THREE.Vector3, to: THREE.Vector3;
    if (view === 'walk') { const w = s.fuselage.width / 2, k = s.engines.z > 0 && s.engines.z < 6 && s.engines.prop ? 1.0 : 2.6; from = P(nx - s.length * 0.3, Math.max(1.7, cy + R * 0.2), -w - k); to = P(nx - s.length * 0.22, Math.max(1.5, cy + R * 0.2), 0); }
    else if (view === 'well') { from = P(1.3, 0.25, -s.track / 2 - 0.9); to = P(0, s.wing.y, -s.track / 2 + 0.55); }
    else if (view === 'main') { from = P(1.9, 0.75, -s.track / 2 - 1.5); to = P(0, Math.min(1, s.gear.mainR * 2), -s.track / 2 + 0.3); }
    else if (view === 'pov') { from = P(tp.x + t.length * 0.16, t.height * 0.56 + 1.07, 0); to = P(nx, Math.max(1.2, cy * 0.8), 0); p.fov = 62; }
    else if (view === 'nose') { from = P(nx + R * 2.2, cy + R * 0.35, -R * 1.7); to = P(nx - R * 0.7, cy + R * 0.05, 0); }
    else if (view === 'gear') { const q = Math.max(1.1, cy - R / 2); from = P(s.wheelbase * (s.taildragger ? 0 : 1) + q * 1.5, q * 0.75, -q * 1.35); to = P(s.taildragger ? 0 : s.wheelbase, q * 0.55, 0); }
    else if (view === 'tail') { from = P(nx - s.length * 1.35, cy * 2.2, -s.length * 0.55); to = P(nx - s.length * 0.62, cy * 1.1, 0); }
    else { from = P(nx + s.length * 0.45, cy * 1.9, -s.length * 0.62); to = P(nx - s.length * 0.42, cy, 0); }
    if (opt.at) from = P(...opt.at); p.position.copy(from); p.lookAt(to); p.updateProjectionMatrix(); cam = p;
  }
  sun.position.set(nx + 30, 45, -38); sun.target.position.set(nx - s.length / 2, 0, 0); const c = sun.shadow.camera, q = Math.max(s.length, s.span) * 0.7; c.left = c.bottom = -q; c.right = c.top = q; c.near = 1; c.far = 160; c.updateProjectionMatrix(); sun.shadow.needsUpdate = true;
  r.render(scene, cam); return { calls: r.info.render.calls, triangles: r.info.render.triangles };
}
Object.assign(window, { show, ready: true });
