import * as THREE from 'three';
import { panels, type Aircraft, type AircraftSpec } from '../engine/index.ts';
import { AircraftMesh, type Coat } from './aircraft-mesh.ts';
import { openings } from './exhausts.ts';
import { dress } from './gfx/finish.ts';
import { onQuality } from './gfx/quality.ts';
import { lean } from './lean.ts';
import { AIR } from './air.ts';
import { Live } from '../marshal/live.ts';
import { Kit, Hull, PAINTS, RED, REGISTRATION, REG_AT, dressing, emblem, paintBody, paintEmblem, paintFin, pitchOf, specOf, streamer, type Parked, type ParkedPlanes, type Scheme } from './parked-planes.ts';
import { paint } from './plane/parts.ts';
import { straps } from './plane/strap.ts';
import type { Look } from './plane/looks.ts';
import { LOOKS } from './plane/types/index.ts';
import { settle } from './sky.ts';

/** The type's own look in a parked plane's colours. */
export function lookFor(type: string, c: Scheme): Look {
  const o = LOOKS[type], swap: Record<string, string> = {}; for (const q of o.stripes ?? []) swap[q.color] = c.trim; if (o.nacelleTop?.line) swap[o.nacelleTop.line] = c.trim; for (const k of [o.belly, o.tail, o.stripe]) swap[k] = c.main; swap[o.base] = c.base;
  const l = JSON.parse(JSON.stringify({ ...o, schemes: undefined, radome: undefined }), (_, v) => (typeof v === 'string' && swap[v]) || v) as Look, keel = c.body === 'keel', s = specOf(type);
  l.tail = c.base; l.tipColor = keel ? c.base : c.main; l.stabColor = s.stab.y > s.height * 0.85 && c.main === '#17181b' ? '#3a3c40' : c.base;
  if (s.engines.prop && s.engines.z) { l.nacelleColor = keel ? c.main : c.base; l.nacelleTop = c.cowl && l.nacelle ? { color: c.cowl, y: l.nacelleTop?.y ?? [-0.1, 0.05], line: keel ? c.base : c.trim } : undefined; } return l;
}
const SIZE = 256, silver = paint('#98a3ab', 0.45, 0.2);
function coatOf(type: string, c: Scheme, s: AircraftSpec, shades: boolean): Coat {
  const pic = document.createElement('canvas'); pic.width = SIZE * 2; pic.height = SIZE; const f = pic.getContext('2d')!; paintFin(f, c, 0, 0, SIZE, SIZE, false); if (c.emblem) paintEmblem(f, [SIZE + 4, 4, SIZE - 8, SIZE - 8]);
  const fin = new THREE.CanvasTexture(pic); fin.colorSpace = THREE.SRGBColorSpace; fin.flipY = false; fin.anisotropy = 8; fin.onUpdate = () => { pic.width = pic.height = 1; };
  return { look: lookFor(type, c), fin, share: 0.5, glass: shades ? silver : undefined, body(g, X, row, H) {
    // Both sides, and once more a turn further round, because the keel is not at the edge of the picture.
    for (const k of [0, H]) for (const side of [1, -1]) paintBody(g, s.length, c, X, deg => { const a = deg * Math.PI / 180; return row(side > 0 ? a : Math.PI - a) + k; });
    if (!c.emblem) return; const { from, to, low, high } = REG_AT, r = new Hull(s).at((from + to) / 2), a = (low + high) / 2 * Math.PI / 180, tall = Math.hypot(r.ry, r.rz) / Math.SQRT2, sx = X(1) - X(0), sy = row(1 / tall) - row(0);
    g.fillStyle = '#e9ebe6'; g.font = 'bold 100px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const side of [1, -1]) { g.save(); g.translate(X((from + to) / 2), (row(side > 0 ? a : Math.PI - a) + H) % H); g.scale(-side * sx * 0.0037, -side * sy * 0.0037); g.fillText(REGISTRATION, 0, 6); g.restore(); }
  } };
}
/** Red covers on the engines of a detailed plane, with their streamers, and the strap that keeps a turbine's propeller from turning. */
function covers(k: Kit, s: AircraftSpec) {
  const e = s.engines, holes = openings(s);
  for (const o of holes) {
    if (o.pipe) { if (s.group === 'Pistons') continue; k.rod(o.at.clone().addScaledVector(o.way, -0.1), o.at.clone().addScaledVector(o.way, 0.05), Math.max(o.w, o.h) * 0.6, RED, 14); streamer(k, o.at.clone().addScaledVector(o.way, 0.04)); }
    else { k.turned(o.at, [[0.05, 0.02], [0.045, o.w * 0.4], [0.03, o.w * 0.5], [-0.02, o.w * 0.5]], RED, 18, o.h / o.w); streamer(k, o.at.clone().add(new THREE.Vector3(0.06, -o.h * 0.2, o.w * 0.2)), 0.4); }
  }
  if (e.z && !e.prop) for (const side of [-1, 1]) { const at = new THREE.Vector3(e.x, e.y, side * e.z), l = e.length / 2, r = e.r; k.turned(at, [[l + 0.05, 0.02], [l + 0.045, r * 0.75], [l + 0.01, r * 0.9], [l - 0.06, r * 0.93]], RED, 24); k.turned(at, [[-l * 0.8, r * 0.6], [-l * 1.17, r * 0.56], [-l * 1.2, 0.02]], RED, 20); streamer(k, new THREE.Vector3(at.x + l + 0.07, at.y - r * 0.3, at.z), 0.55); streamer(k, new THREE.Vector3(at.x - l * 1.22, at.y - r * 0.2, at.z), 0.5); }
  for (const q of straps(s, LOOKS[s.id].prop?.park)) { k.rod(...q.sleeve, q.r, RED, 10); k.rod(...q.rope, 0.018, RED, 5); }
}
/** Geometry in a kit, as one mesh. */
function meshOf(k: Kit, mat: THREE.Material) {
  const g = new THREE.BufferGeometry(); for (const [n, a, m] of [['position', k.pos, 3], ['normal', k.nor, 3], ['uv', k.uv, 2], ['color', k.col, 3]] as const) g.setAttribute(n, new THREE.Float32BufferAttribute(a, m)); g.setIndex(k.idx); return new THREE.Mesh(g, mat);
}
/** One parked plane with every detail of those that are towed, made in a few steps so that no single frame has to wait for all of it. */
export function* detailed(p: Parked, paintMat: THREE.Material, load: { value: number }, /** Gets its engines running. */ start?: (l: Live) => void): Generator<void, THREE.Object3D> {
  const s = specOf(p.type), c: Scheme = PAINTS[p.paint], coat = coatOf(p.type, c, s, !!p.shades), a = { spec: s, parkingBrake: false, steer: 0, triangle: false, live: !!start, pose: { x: 0, z: 0, yaw: 0 } } as unknown as Aircraft; yield; const m = new AircraftMesh(a, coat), root = m.root; yield* m.rest!;
  // Nothing on it turns but a running propeller, so all the rest can be joined.
  root.traverse(o => { if (!m.props.includes(o as THREE.Group)) delete o.userData.moves; });
  const fin = panels(s).find(q => q.name === 'fin'); if (fin && c.emblem) { const k = new Kit(); emblem(k, fin, 0.36, [SIZE + 4, 4, SIZE - 8, SIZE - 8], 10); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(k.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(k.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(k.uv.map((v, i) => i % 2 ? v * 2048 / SIZE : v * 1024 / (SIZE * 2)), 2)); g.setIndex(k.idx); let art: THREE.Material | undefined; root.traverse(o => { const q = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (q?.map === coat.fin) art = q; }); root.add(new THREE.Mesh(g, art)); }
  yield; dress(root, undefined, load); settle(root, load); yield;
  const k = new Kit(); dressing(k, s, new Hull(s), p); if (p.covers) covers(k, s); const extra = meshOf(k, paintMat); root.add(extra);
  for (const o of [...root.children]) { lean(o); yield; }
  root.traverse(o => { o.castShadow = o.receiveShadow = false; }); start?.(new Live(a, m)); return root;
}

/**
 * The parked planes next to the camera, drawn as finely as the ones that are towed. All others stay in the simple version that
 * `ParkedPlanes` keeps in one mesh a row. One is built at a time, so that walking along the row never stops for long.
 */
export class NearPlanes {
  readonly root = new THREE.Group(); private made = new Map<Parked, THREE.Object3D>(); private at = new THREE.Vector3(); private most = 4; private reach = 75; private last = -1; private busy: { p: Parked; job: Generator<void, THREE.Object3D> } | null = null; private known: Parked[] = []; /** Those with their engines running. */ private lives = new Map<Parked, Live>(); private on: Parked[] = []; private then = 0;
  constructor(private parked: ParkedPlanes, private ground: (x: number, z: number) => number, private load: { value: number }) { this.root.name = 'parked near'; onQuality((_, q) => { this.most = q.lean ? 2 : 4; this.reach = q.lean ? 38 : 75; }); }
  /** Start the engines of these, and stop all others. */
  run(planes: Parked[]) { for (const p of new Set([...this.on, ...planes])) { if (this.on.includes(p) === planes.includes(p)) continue; const o = this.made.get(p); if (o) { this.drop(o); this.made.delete(p); } this.lives.delete(p); if (this.busy?.p === p) this.busy = null; } this.on = planes; this.last = -1; this.parked.yield(new Set(this.made.keys())); }
  update(camera: THREE.Camera, time: number) {
    const dt = Math.min(0.1, Math.max(0, time - this.then)); this.then = time; for (const l of this.lives.values()) l.update(dt, time, 0, AIR.lamps, 0);
    const fresh = this.known !== this.parked.standing; if (!fresh && this.busy) { this.work(); return; } if (!fresh && Math.abs(time - this.last) < 0.25) return; this.last = time; this.known = this.parked.standing;
    const eye = this.root.worldToLocal(this.at.setFromMatrixPosition(camera.matrixWorld)); this.parked.sort(eye.x, eye.z, this.reach + 15); const far = (p: Parked) => Math.hypot(p.x - eye.x, p.z - eye.z) - (this.made.has(p) ? 6 : 0), want = this.known.filter(p => p.line !== 'gates' && far(p) < this.reach).sort((a, b) => far(a) - far(b)).slice(0, this.most); let changed = false;
    for (const [p, o] of this.made) if (!want.includes(p)) { this.drop(o); this.made.delete(p); this.lives.delete(p); changed = true; }
    if (changed || fresh) this.parked.yield(new Set(this.made.keys())); if (this.busy && !want.includes(this.busy.p)) this.busy = null;
    // A new job loads behind a curtain, so there everything can be made at once.
    for (const p of want) if (!this.made.has(p) && this.busy?.p !== p) { this.busy = { p, job: detailed(p, this.parked.paint, this.load, this.on.includes(p) ? l => this.lives.set(p, l) : undefined) }; if (!fresh) return; while (this.busy) this.work(); }
  }
  /** One more step of the plane being made. It takes the simple one's place when it is whole. */
  private work() {
    const { p, job } = this.busy!, t = job.next(); if (!t.done) return; this.busy = null; const o = t.value; o.position.set(p.x, this.ground(p.x, p.z), p.z); o.rotation.set(0, p.yaw, pitchOf(p, this.ground)); this.root.add(o); o.updateMatrixWorld(true); this.made.set(p, o); this.parked.yield(new Set(this.made.keys()));
  }
  private drop(o: THREE.Object3D) { o.removeFromParent(); o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); if (m.material !== this.parked.paint) (m.material as THREE.MeshStandardMaterial).map?.dispose(); }); }
}
