import * as THREE from 'three';
import { OUTLET, clamp, heading, patchesAt, toWorld, type Aircraft, type Pose } from '../engine/index.ts';
import type { AircraftMesh } from '../render/aircraft-mesh.ts';
import type { CartMesh } from '../render/cart-mesh.ts';
import { dress as finish } from '../render/gfx/finish.ts';
import type { TowScene } from '../render/scene.ts';
import { footing } from '../walk/place.ts'; import { lieOf, rampAt } from '../engine/apron.ts';
import { chockAt, type End, type Procedure } from './procedure.ts';
import { Cable, SLOPE, chock, drop, glow, hands, plug, socket } from './things.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Where a cable plugs in, in the aircraft's own frame. `side` is -1 left, 1 right. On the body at height `y`, or in the underside of the wing `out` metres from the middle. */
export interface SocketAt { x: number; side: -1 | 1; y?: number; out?: number }
/** What is in the hands. */ export type Hand = 'chocks' | 'plug' | null;
/** Metres of cable that go up, down and round corners. */ const SLACK = 0.5;
/** Nose wheel that the drawn chock was made for, radius in metres: a bigger tyre gets a bigger chock. */ const TYRE = 0.23;

/**
 * Chocks, rope, plug, socket and cable at one parked aircraft, for any game that stands it in a `TowScene`. No rules, buttons or camera here.
 * Without `socket` it is the chocks alone. Call `place` when the aircraft or cart has moved, and `sync` after the `Procedure` has changed.
 */
export class PowerKit {
  readonly root = new THREE.Group(); readonly chocks: Record<End, THREE.Group>; readonly plug = plug(); readonly cable = new Cable(); readonly held: { chocks: THREE.Group; plug: THREE.Group }; readonly socket = V(); /** Way out of the socket. */ readonly out = V(0, 0, 1); readonly outlet = V(); readonly outlines: { x: number; z: number }[][];
  private rope = new Cable(0.006, 24, 5); private hole: THREE.Group | null = null; private spark = glow('#bcd8ff', 0.9); private sparkT = 0; private size: number;
  constructor(readonly scene: TowScene, readonly jet: Aircraft, readonly mesh: AircraftMesh, readonly o: { socket?: SocketAt; length?: number; cart?: Aircraft; cartMesh?: CartMesh; /** Size of plug and socket: airliners have a bigger one. */ plug?: number; /** No chocks here: somebody else sees to them. */ bare?: boolean } = {}) {
    this.size = clamp(jet.spec.gear.noseR / TYRE, 1, 1.5); this.chocks = { front: chock(), back: chock() }; for (const c of [this.chocks.front, this.chocks.back]) c.scale.setScalar(this.size); (this.rope.mesh.material as THREE.MeshStandardMaterial).color.set('#c9b98a'); this.root.add(this.chocks.front, this.chocks.back, this.rope.mesh); mesh.root.updateMatrixWorld(true);
    if (o.socket) { this.find(o.socket); this.hole = socket(); this.hole.scale.setScalar(o.plug ?? 1); this.plug.scale.setScalar(o.plug ?? 1); this.hole.position.copy(this.socket); this.aim(this.hole, this.out); this.root.add(this.hole, this.plug, this.cable.mesh, this.spark); this.spark.visible = false; }
    /* Each thing is joined up by itself, since they move apart. */ for (const c of this.root.children) c.userData.moves = true; finish(this.root); scene.scene.add(this.root); this.outlines = patchesAt(jet.spec, jet.pose).map(q => q.pts);
    /* What is carried hangs on the camera. Chocks are held by the near end, one below the other. */ const pair = new THREE.Group(); for (const [i, y] of [0.01, -0.13].entries()) { const c = chock(); c.rotation.set(0.12, i * 0.12 - 0.1, i ? Math.PI : 0); c.position.set(-0.03 + i * 0.05, y, -0.15 - i * 0.02); pair.add(c); }
    const p = plug(); p.rotation.y = Math.PI / 2; p.position.set(-0.03, 0.02, -0.1); this.held = { chocks: hands(pair), plug: hands(p) }; for (const h of [this.held.chocks, this.held.plug]) { h.visible = false; finish(h); } this.low(); scene.scene.add(scene.camera); scene.camera.add(this.held.chocks, this.held.plug); this.place();
  }
  /** Carried low, or the chocks held up high for the captain to see. */ low() { this.held.chocks.position.set(0.3, -0.5, -0.86); this.held.plug.position.set(0.2, -0.24, -0.5); } high() { this.held.chocks.position.set(0.12, -0.1, -0.95); }
  dispose() { drop(this.root); drop(this.held.chocks); drop(this.held.plug); }

  at(x: number, y: number, z: number) { const p = toWorld({ x, z }, this.jet.pose); return V(p.x, y, p.z); }
  /** A point of the world in the aircraft's own frame. */ frame(p: { x: number; z: number }) { const j = this.jet.pose, c = Math.cos(j.yaw), s = Math.sin(j.yaw), dx = p.x - j.x, dz = p.z - j.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
  /** Half width of the hull at a place, as drawn. */
  /** The aircraft without lamps and signs, which a ray cannot hit. */ private get solid() { const l: THREE.Object3D[] = []; this.mesh.root.traverseVisible(o => { if ((o as THREE.Mesh).isMesh) l.push(o); }); return l; }
  hull(x: number, y: number, side: number) { const from = this.at(x, y, side * 6), d = this.at(x, y, 0).sub(from).normalize(), hit = new THREE.Raycaster(from, d, 0, 6).intersectObjects(this.solid, false)[0]; return hit ? 6 - hit.distance : 0.5; }
  /** On the body the socket is where a line from the side meets the hull, under a wing where a line from the ground meets the skin. */
  private find(s: SocketAt) {
    if (s.out !== undefined) { const from = this.at(s.x, 0.1, s.side * s.out), hit = new THREE.Raycaster(from, V(0, 1, 0), 0, 3).intersectObjects(this.solid, false)[0]; this.socket.copy(from).setY(hit ? 0.1 + hit.distance : 1.2); this.out.set(0, -1, 0); return; }
    const z = this.hull(s.x, s.y!, s.side), above = this.hull(s.x, s.y! + 0.1, s.side); this.socket.copy(this.at(s.x, s.y!, s.side * z)); this.out.copy(this.at(s.x, 0, s.side)).sub(this.at(s.x, 0, 0)).setY(-(above - z) / 0.1).normalize();
  }
  /** Turn a thing so that its +x points along `d`. */ private aim(o: THREE.Object3D, d: THREE.Vector3) { const f = heading(this.jet.pose.yaw), x = d.clone().normalize(), z = V(f.x, 0, f.z).addScaledVector(x, -x.dot(V(f.x, 0, f.z))).normalize(), y = z.clone().cross(x); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); }

  /** Read where the cart stands now. */ place() { const c = this.o.cart; if (c) { const p = toWorld(OUTLET, c.pose); this.outlet.set(p.x, OUTLET.y, p.z); } }
  get length() { return this.o.length ?? 9; }
  /** Metres of cable left over with the cart where it stands; negative when it is too short. */ get spare() { return this.length - this.reach - SLACK; } get reach() { return Math.hypot(this.outlet.x - this.socket.x, this.outlet.z - this.socket.z); }
  /** The hub of the nose wheel, on the ground. */ get nose() { return this.at(this.jet.spec.wheelbase, 0, 0); }
  /** Place of a chock with `gap` metres of air to the tyre. */
  spot(e: End, gap: number): { p: THREE.Vector3; yaw: number } { const s = this.jet.spec, k = e === 'front' ? 1 : -1; return { p: this.at(s.wheelbase + k * (chockAt(s.gear.noseR, SLOPE) + gap), 0.002, 0), yaw: this.jet.pose.yaw + (k < 0 ? Math.PI : 0) }; }
  slide(e: End, gap: number) { const m = this.chocks[e], q = this.spot(e, gap); m.visible = true; m.position.copy(q.p); m.rotation.set(0, q.yaw, 0); }
  /** The rope between the two, wherever they are. */
  tie() { const k = this.size, side = (m: THREE.Group) => m.localToWorld(V(0.12, 0.075, 0.185)), a = side(this.chocks.front), b = side(this.chocks.back); if (a.distanceTo(b) > 2.4) { this.rope.mesh.visible = false; return; } const away = this.at(this.jet.spec.wheelbase, 0, -0.42 * k); this.rope.mesh.visible = true; this.rope.lay([a, a.clone().lerp(away, 0.45).setY(0.01), away.setY(0.012), b.clone().lerp(away, 0.45).setY(0.01), b]); }
  /** Put everything where the work has it. `spare` chocks lie on the cart's front deck, or wait beside the wheel when there is none. */
  sync(w: Pick<Procedure, 'chocks' | 'chocked' | 'plug' | 'generator' | 'output' | 'volts' | 'nominal'>, hand: Hand = null, show = false) {
    const c = this.o.cart?.pose; for (const [i, e] of (['front', 'back'] as const).entries()) { const m = this.chocks[e]; if (w.chocks[e]) this.slide(e, 0.004); else if (c) this.stow(m, c, i); else { const p = this.at(this.jet.spec.wheelbase + 0.5 - i * 0.42 * this.size, 0.002, -1.15); m.position.copy(p); m.rotation.set(0, this.jet.pose.yaw, 0); } m.visible = !this.o.bare && (hand !== 'chocks' || w.chocks[e]); m.updateMatrixWorld(true); }
    if (w.chocked && !this.o.bare) this.tie(); else this.rope.mesh.visible = false;
    if (this.o.socket) { const k = this.o.cartMesh; if (k) { k.cable = w.plug !== 'cart'; this.dials(w); } this.cable.mesh.visible = w.plug !== 'cart'; this.plug.visible = w.plug === 'aircraft'; if (w.plug === 'aircraft') this.seat(0); } this.held.chocks.visible = show && hand === 'chocks'; this.held.plug.visible = show && hand === 'plug';
  }
  private stow(m: THREE.Group, c: Pose, i: number) { const p = toWorld({ x: 2 + i * 0.02, z: i ? 0.21 : -0.21 }, c); m.position.set(p.x, 0.605, p.z); m.rotation.set(0, c.yaw, 0); }
  /** The lamp and the three dials on the cart. */ dials(w: Pick<Procedure, 'generator' | 'volts' | 'nominal' | 'output' | 'plug'>) { const k = this.o.cartMesh; if (!k) return; k.live = w.generator !== 'off'; const v = w.volts / w.nominal; k.gauges(v * 0.78, w.generator === 'off' ? v * 0.5 : 0.74, w.output && w.plug === 'aircraft' ? 0.45 : 0); }
  /** The plug `d` metres short of home, with the cable hanging from it. */
  seat(d: number) { const k = this.o.plug ?? 1; this.plug.visible = this.cable.mesh.visible = true; this.plug.position.copy(this.socket).addScaledVector(this.out, 0.015 * k + d); this.aim(this.plug, this.out.clone().negate()); this.lay(this.plug.position.clone().addScaledVector(this.out, 0.21 * k), this.out); }
  /** The cable to the plug that is carried in front of the camera. */ trail() { const m = this.scene.camera; m.updateMatrixWorld(); const a = this.held.plug.localToWorld(V(-0.03, 0, 0.12)), b = this.held.plug.localToWorld(V(0.02, -0.12, 0.4)); this.lay(a, b.sub(a).normalize()); }
  /** The cable from the cart to a point: down to the ground, along it in a loose curve, and up. `tail` is the way it leaves the plug. */
  lay(to: THREE.Vector3, tail: THREE.Vector3) {
    const a = this.outlet.clone(), l = Math.hypot(to.x - a.x, to.z - a.z), c = this.o.cart!.pose, back = V(-Math.cos(c.yaw), 0, Math.sin(c.yaw)), dir = V(to.x - a.x, 0, to.z - a.z).normalize(), low = 0.024, k = Math.min(0.7, l * 0.25), wave = V(-dir.z, 0, dir.x).multiplyScalar(clamp((this.length - l) * 0.14, 0.05, 0.6)), at = (t: number, y: number, w = 0) => V(a.x + (to.x - a.x) * t, y, a.z + (to.z - a.z) * t).addScaledVector(wave, w), end = to.clone().addScaledVector(tail, 0.12); end.y = Math.max(low, end.y - 0.05);
    this.cable.lay(l < 1.6 ? [a, a.clone().addScaledVector(back, 0.2).setY(a.y - 0.15), at(0.5, Math.max(low, Math.min(a.y, to.y) * 0.35)), end, to] : [a, a.clone().addScaledVector(back, 0.22).setY(a.y - 0.12), at(0, low).addScaledVector(back, 0.42).addScaledVector(dir, k * 0.4), at(0.35, low, 1), at(0.68, low, -1), V(end.x, low, end.z).addScaledVector(dir, -k * 0.5), end, to]);
  }
  /** A short circuit at the socket. */ arc() { this.sparkT = 0.35; }
  update(dt: number) { this.sparkT = Math.max(0, this.sparkT - dt); this.spark.visible = this.sparkT > 0 && Math.random() > 0.35; if (this.spark.visible) { this.spark.position.copy(this.socket).addScaledVector(this.out, 0.06); this.spark.scale.setScalar(0.3 + Math.random() * 0.8); } }
}
/** Height of the ground for a walker, in the world, for a scene with the airport round it. */
export const floor = (scene: TowScene, x: number, z: number) => { const o = scene.airport.position, a = x - o.x, b = z - o.z; /* The job lies on the slope of the ramp. */ return lieOf(scene.site) ? footing(a, b) - rampAt(a, b) : footing(a, b) + o.y; };
