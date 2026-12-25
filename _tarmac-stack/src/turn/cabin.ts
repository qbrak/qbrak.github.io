import * as THREE from 'three';
import { toWorld, type Aircraft, type TowWorld } from '../engine/index.ts';
import { Skin, type Door } from '../render/plane/skin.ts';
import { LOOKS } from '../render/plane/types/index.ts';
import { Soup } from '../render/soup.ts';
import { freed, openDoor } from '../load/mesh.ts';
import { loadCrowd } from '../crowd/asset.ts';
import { Crowd } from '../crowd/crowd.ts';
import { planeload, type Passenger } from '../crowd/passengers.ts';
import { TREAD } from '../crowd/shape.ts';

/** Only every second passenger is drawn. */ const DRAWN = 81, POOL = 72;
/** Out from the door, metres: the edge of the landing and the foot of the steps. */ const LANDING = 1.35, FOOT = 5.6;
/** Where the first line of the steps begins and the last one ends: half a tread more at both ends, because the landing and the ground are trodden like steps. */ const TOP = LANDING - TREAD / 2, BOTTOM = FOOT + TREAD / 2;
/** The doors of the terminal, in metres of the job. */ const HOME = { x: -9.5, z: -45.5 };
/** Room between two people, one behind the other: on the steps and on the ramp. */ const GAP = 0.74, ROOM = 1.05;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** Somebody on the way. `s` counts metres from where they set out, `v` is their speed, `side` how far they are beside the line, `t` the place in their stride. */
interface Walker { who: Passenger; back: boolean; s: number; v: number; side: number; t: number; yaw: number; id: number }

/** The steps at the front left door, and the passengers who use them. They roll up by themselves once the chocks are in, and back off when everybody is seated. */
export class Cabin {
  readonly root = new THREE.Group(); private steps: THREE.Mesh; private crowd: Crowd | null = null; private walkers: Walker[] = []; private out = 0; private in = 0; /** 0 away, 1 at the door. */ private near = 0; private solid = false; private sill = 2.5; private at = { x: 0, z: 0 }; private gone = false; private doorway: THREE.Group; private off = planeload(DRAWN, 1137); private on = planeload(DRAWN, 2204);
  /** Resolves when the passengers can be seen. Without their files the turnaround goes on, and nobody is seen on the steps. */ readonly ready: Promise<void>;
  constructor(private world: TowWorld, private ship: Aircraft, private show: (o: THREE.Object3D) => void = () => {}) {
    const spec = ship.spec, door = (LOOKS[spec.id]?.doors as Door[]).find(d => d.side === -1)!, skin = Skin.of(spec), low = door.y - door.h / 2; this.sill = low - 0.05; this.at = { x: skin.nose - door.d, z: Math.abs(skin.corner([door.d, low]).z) + 0.04 };
    this.steps = this.build(); this.steps.visible = false; this.steps.userData.moves = true; this.root.add(this.steps); this.doorway = openDoor({ door, skin, side: -1 }); this.doorway.visible = false; this.doorway.userData.moves = true; this.root.add(this.doorway); this.ready = loadCrowd().then(a => { if (this.gone) return; this.crowd = new Crowd(a); this.root.add(this.crowd.root); this.show(this.crowd.root); }, () => {});
  }
  /** In its own frame: +x out from the door, y up, z along the aircraft. */
  private build() {
    const s = new Soup(), n = 11, y = this.sill, w = 0.62, white = '#e4e5e1', dark = '#3a3f42', run = FOOT - LANDING; s.box(0, y - 0.1, -w - 0.12, LANDING, y, w + 0.12, dark); for (let i = 0; i < n; i++) { const a = LANDING + run * i / n, h = y - y * (i + 1) / (n + 1); s.box(a, h - 0.05, -w, a + run / n + 0.03, h, w, '#5a6063'); }
    const slab = (z0: number, z1: number, lift: number, thick: number, c: string) => { const a: [number, number][] = [[LANDING, y + lift], [FOOT, lift]]; for (const [z, o] of [[z1, 1], [z0, -1]] as const) { const q = [[a[0][0], a[0][1] - thick, z], [a[1][0], a[1][1] - thick, z], [a[1][0], a[1][1], z], [a[0][0], a[0][1], z]] as [number, number, number][]; if (o > 0) s.quad(q[0], q[1], q[2], q[3], c); else s.quad(q[1], q[0], q[3], q[2], c); } s.quad([a[0][0], a[0][1], z1], [a[1][0], a[1][1], z1], [a[1][0], a[1][1], z0], [a[0][0], a[0][1], z0], c); };
    for (const z of [-w - 0.12, w + 0.04]) { slab(z, z + 0.08, 0.12, 0.34, white); slab(z, z + 0.05, 1.02, 0.06, white); s.box(0.05, y, z, LANDING, y + 1.02, z + 0.04, white); for (const k of [0.25, 0.5, 0.75]) { const x = LANDING + run * k, h = y * (1 - k); s.box(x, h, z, x + 0.05, h + 1.02, z + 0.05, white); } }
    for (const x of [0.5, LANDING + 1.4]) for (const z of [-w, w]) { const h = x < LANDING ? y - 0.1 : y * (1 - 1.4 / run) - 0.1; s.box(x - 0.05, 0.2, z - 0.05, x + 0.05, h, z + 0.05, dark); s.add(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 14), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(x, 0.2, z), '#17181a'); }
    const m = new THREE.Mesh(s.geometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; return m;
  }
  /** The steps stand at the door. */ get docked() { return this.near >= 1; }
  /** Nothing of it is in the way any more. */ get away() { return this.near <= 0 && !this.walkers.length; }
  /** `off` and `on` are the shares of passengers that have left and boarded; `wanted` brings the steps to the door. */
  update(dt: number, off: number, on: number, wanted: boolean) {
    if (on < 1 && wanted || this.walkers.length) this.near = Math.min(1, this.near + dt / 5); else this.near = Math.max(0, this.near - dt / 5);
    const p = this.ship.pose, k = 1 - this.near, far = 9 * k * k * (3 - 2 * k), at = toWorld({ x: this.at.x, z: -this.at.z - far }, p); this.steps.visible = this.near > 0; this.steps.position.set(at.x, 0, at.z); /* +x of the steps is the aircraft's left. */ this.steps.rotation.y = p.yaw + Math.PI / 2; this.doorway.visible = this.near > 0.9; this.doorway.position.set(p.x, 0, p.z); this.doorway.rotation.y = p.yaw;
    if (this.solid !== this.near > 0.5) { this.solid = !this.solid; if (this.solid) { const m = toWorld({ x: this.at.x, z: -this.at.z - FOOT / 2 }, p); this.world.addObstacle({ name: 'stairs', unseen: true, x: m.x, z: m.z, yaw: p.yaw + Math.PI / 2, w: FOOT, d: 1.5, h: this.sill }); } else this.world.removeObstacle('stairs'); }
    if (this.docked) { this.out = this.send(off, this.out, false); this.in = this.send(on, this.in, true); } this.walk(dt);
  }
  /** Lets out as many as the clock says, one at a time: somebody has to step off the spot first. */
  private send(share: number, sent: number, back: boolean) {
    const list = back ? this.on : this.off; if (sent >= Math.floor(share * DRAWN) || this.walkers.length >= POOL) return sent; const who = list[sent], mate = sent > 0 && list[sent - 1].with === who.with; if (this.walkers.some(w => w.back === back && w.s < (back ? mate ? 0.1 : 0.9 : 0.85))) return sent;
    this.walkers.push({ who, back, s: 0, v: who.pace * 0.7, side: back ? who.lane : (sent * 0.618 % 1 - 0.5) * 0.3, t: sent * 0.37 % 1, yaw: NaN, id: sent }); return sent + 1;
  }
  /** Metres from the foot of the steps to the doors. */ private get way() { const p = this.ship.pose, f = toWorld({ x: this.at.x, z: -this.at.z - BOTTOM }, p); return Math.hypot(HOME.x - f.x, HOME.z - f.z); }
  /** Everybody goes at their own pace, keeps to those they came with, and never walks through anybody. */
  private walk(dt: number) {
    const all = BOTTOM + this.way, from = (w: Walker) => (w.back ? all - w.s : w.s), W = this.walkers;
    for (const w of W) {
      const d = from(w), steps = d < BOTTOM + 0.3, onRamp = d > BOTTOM + 1; let want = d < BOTTOM && d > TOP ? w.who.steps : w.who.pace, side = 0;
      if (onRamp) { side = w.who.lane * smooth((d - BOTTOM - 1) / 5); } else side = clamp(w.side, -0.2, 0.2);
      for (const o of W) if (o !== w) {
        const e = from(o), ahead = o.s - w.s, same = o.back === w.back; if (same && w.who.with === o.who.with && onRamp && e > BOTTOM + 1) { if (ahead < -0.5) want = Math.min(want, w.who.pace * 0.6); else if (ahead > 0.4) want = Math.max(want, w.who.pace * 1.14); continue; }
        if (same) { if (ahead > 0 || ahead === 0 && o.id < w.id) { const beside = Math.abs(o.side - w.side), room = steps || e < BOTTOM + 1.2 ? GAP : ROOM; if ((steps || beside < 0.55) && ahead < room + 0.9) { want = Math.min(want, Math.max(0, o.v + (ahead - room) * 1.6)); if (onRamp && e > BOTTOM + 2.5 && ahead < 2.2) side += (w.side >= o.side ? 1 : -1) * 0.9; } } }
        /* Somebody comes the other way: both step to their right. */ else if (onRamp && e > BOTTOM && Math.abs(d - e) < 4 && Math.abs(o.side - w.side) < 0.8) side += w.back ? -0.7 : 0.7;
      }
      // Nobody goes up while others still come down.
      if (w.back && d < BOTTOM + 1.6 + 0.2 && d > BOTTOM && W.some(o => !o.back && o.s < BOTTOM + 1.5)) want = 0;
      w.v += clamp(want - w.v, -3.2 * dt, 1.6 * dt); if (w.v < 0.02 && want < 0.02) w.v = 0; w.s += w.v * dt; w.side += clamp(clamp(side, -2.2, 2.2) - w.side, -0.42 * dt, 0.42 * dt) * Math.min(1, w.v / 0.6);
    }
    this.walkers = W.filter(w => w.s < all);
  }
  /** Place and height on the way, `d` metres from the door and `side` to the left of whoever comes out. */
  private place(d: number, side: number, foot: { x: number; z: number }, dir: { x: number; z: number }, long: number) {
    const p = this.ship.pose; if (d <= BOTTOM) { const q = toWorld({ x: this.at.x + side, z: -this.at.z - d }, p); return { x: q.x, z: q.z, y: this.sill * clamp((BOTTOM - d) / (BOTTOM - TOP)) }; }
    // Round the corner from the steps towards the terminal.
    const r = d - BOTTOM, R = 3.2, far = toWorld({ x: this.at.x, z: -this.at.z - BOTTOM - R * 0.5 }, p), k = clamp(r / R), end = { x: foot.x + (HOME.x - foot.x) * R / long, z: foot.z + (HOME.z - foot.z) * R / long }, a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k, over = Math.max(0, r - R), n = toWorld({ x: this.at.x + 1, z: 0 }, p), o = toWorld({ x: this.at.x, z: 0 }, p), t = smooth(r / R), nx = (n.x - o.x) * (1 - t) - dir.z * t, nz = (n.z - o.z) * (1 - t) + dir.x * t;
    return { x: foot.x * a + far.x * b + end.x * c + dir.x * over + nx * side, z: foot.z * a + far.z * b + end.z * c + dir.z * over + nz * side, y: 0 };
  }
  /** Draws them as this camera sees them. Call once a picture. */
  view(cam: THREE.PerspectiveCamera, dt: number) {
    const c = this.crowd; if (!c) return; c.begin(cam); if (this.walkers.length) {
      const foot = toWorld({ x: this.at.x, z: -this.at.z - BOTTOM }, this.ship.pose), long = Math.hypot(HOME.x - foot.x, HOME.z - foot.z), dir = { x: (HOME.x - foot.x) / long, z: (HOME.z - foot.z) / long }, all = BOTTOM + long;
      for (const w of this.walkers) {
        const d = w.back ? all - w.s : w.s, g = this.place(d, w.side, foot, dir, long), h = this.place(d + (w.back ? -0.25 : 0.25), w.side, foot, dir, long), to = d < BOTTOM && w.back || Math.hypot(h.x - g.x, h.z - g.z) > 0.02 ? Math.atan2(-(h.z - g.z), h.x - g.x) : w.yaw; if (Number.isNaN(w.yaw)) w.yaw = to; const e = Math.atan2(Math.sin(to - w.yaw), Math.cos(to - w.yaw)); w.yaw += e * Math.min(1, dt * 7);
        const body = w.who.look.body, a = c.asset[body], still = clamp(1 - w.v / 0.35); w.t += w.v * dt / (a.cycle * w.who.look.tall * (0.72 + 0.28 * clamp(w.v / w.who.pace))); const u = (d - TOP) / TREAD - 1, stairs = smooth(Math.min(u + 1.55, 11.45 - u) / 0.9), walk = w.who.walk, up = w.back ? w.who.up : w.who.down, turn = ((w.back ? 40 - u : u + 40) / 2) % 1;
        // On the steps the stride belongs to the treads, so that every foot lands on one.
        if (stairs >= 1) c.play(w.who.look, g.x, g.y, g.z, w.yaw, up, turn); else if (stairs > 0) c.add(w.who.look, g.x, g.y, g.z, w.yaw, c.row(body, walk, w.t), c.row(body, up, turn), stairs);
        else if (still > 0) c.add(w.who.look, g.x, g.y, g.z, w.yaw, c.row(body, walk, w.t), c.row(body, w.who.wait), smooth(still)); else c.play(w.who.look, g.x, g.y, g.z, w.yaw, walk, w.t);
      } } c.end();
  }
  dispose() { this.gone = true; freed(this.doorway); this.crowd?.dispose(); if (this.solid) this.world.removeObstacle('stairs'); this.root.removeFromParent(); }
}
