import * as THREE from 'three';
import { Pad } from '../blowers/drive/pad.ts';
import { MOST } from '../blowers/drive/rules.ts';
import { Plume } from '../blowers/plume.ts';
import { Roar } from '../blowers/roar.ts';
import { Lamps } from '../blowers/show.ts';
import { BlowerRig } from '../blowers/rig.ts';
import { EYES, WHEELS } from '../blowers/truck-mesh.ts';
import { DriverMesh } from '../render/driver.ts';
import type { Sound } from '../game/sound.ts';
import { AIR } from '../render/air.ts';
import type { TowScene } from '../render/scene.ts';
import { Blower, LOW, type Said, type Site } from './blower.ts';
import { CELL, type SnowLayer } from './layer.ts';
import { SNOW } from './look.ts';
import { layout, Stakes } from './stakes.ts';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const WORDS: Record<Exclude<Said, 'done'>, [string, number, boolean?]> = { choke: ['Choked. Stop, and let the fan clear itself.', 4, true], clear: ['The fan turns again. Go in slower.', 3], back: ['Snow is landing on ground that you cleared. Keep the ring between the green flags.', 4, true], plane: ['You are burying the aircraft.', 4, true], bump: ['Careful, that is not snow.', 3, true] };
/** Longest step of the rules, s. */ const STEP = 1 / 50;

/** Draws the snow blower on the ramp and lets the player drive it, between the plow and the tug. */
export class BlowerCab {
  readonly rules: Blower; private pad = new Pad(); private root = new THREE.Group(); private rig = new BlowerRig(1); private truck = this.rig.root; private man = new DriverMesh(); private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; private plume = new Plume(1, 150, 1.7); private lamps = new Lamps(12); private roar = new Roar(); /** Round the wall to open, and round the ground that the snow is thrown to. */ private stakes: Stakes;
  private time = 0; private tint = 0; private arrow = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.3, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#2f8fe8', fog: false })); private cab = false; private yaw: number; private spin = 0; private rolled = 0; private eye = V(); private shake = 0; private sure = 0; private calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  constructor(private scene: TowScene, private sound: Sound, private snow: SnowLayer, site: Site, private leave: () => void, menu: () => void) {
    const s = this.rules = new Blower(snow, site, { x: AIR.windX, z: AIR.windZ }); this.yaw = s.truck.yaw; document.body.classList.add('blowing'); scene.driver.pov = scene.driver.far = false; scene.setWalk(true, false);
    this.man.root.position.copy(this.rig.seat); this.man.cockpit.root.visible = false; this.truck.add(this.man.root);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.05, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f7c61e', transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, side: THREE.DoubleSide, fog: false })); this.ring.renderOrder = 10; this.arrow.visible = false; this.root.add(this.truck, this.arrow, this.ring, this.plume.mesh, this.lamps.points); { const o = layout([site.gap], site.dump, site.solid.filter(q => !q.plane)), p = site.solid.find(q => q.plane); /* None under the airplane. */ if (p) o.green = o.green.filter(q => Math.hypot(q.x - p.x, q.z - p.z) > p.r); this.stakes = new Stakes(o, Math.atan2(-AIR.windZ, AIR.windX)); this.bend(1); this.root.add(this.stakes.root); } scene.scene.add(this.root); this.plume.clear(); { /* The ring starts on the nearest green that is not right beside the truck. */ const far = (b: { x: number; z: number }) => Math.hypot(b.x - s.truck.x, b.z - s.truck.z), b = [...site.dump].filter(q => far(q) > 9).sort((x, y) => far(x) - far(y))[0] ?? s.mark; this.spot.x = b.x; this.spot.z = b.z; }
    const p = this.pad, on = (q: string, t: string) => { for (const b of p.root.querySelectorAll<HTMLElement>(q)) b.textContent = t; }; on('.top .leave', 'To the tug'); on('.box p:first-child span', 'Load'); on('.hint', ''); p.root.querySelector<HTMLElement>('.top .leave')!.style.whiteSpace = 'nowrap'; p.root.querySelector('.end .leave')!.classList.replace('leave', 'go'); on('.end .go:not(.again)', 'Get in the tug'); p.root.querySelector<HTMLElement>('.end .again')!.hidden = true; p.onAgain = () => { if (s.done) this.leave(); };
    p.onMenu = menu; p.onLeave = () => { if (s.open || performance.now() < this.sure) { this.leave(); return; } this.sure = performance.now() + 4000; p.say('The wall is still in the way. Tap again to take the tug anyway.', 4, true); }; p.onView = () => { this.cab = !this.cab; p.view(this.cab); }; p.say('Drive slowly into the snow between the orange stakes. It is thrown to the green flags by itself, or drag to aim it.', 9); /* The chute points at the green before the first snow comes out. */ this.helper(1e3); { const m = s.mouth(), t = s.truck; t.turn = clamp(wrap(Math.atan2(-(this.spot.z - m.z), this.spot.x - m.x) - t.yaw), -2.4, 2.4); t.far = clamp(Math.hypot(this.spot.x - m.x, this.spot.z - m.z), 5, 38); }
  }
  /** Leave the keys to the menu, or take them back. */ sleep(on: boolean) { this.pad.sleep(on); }
  frame(dt: number, ms: number) {
    const s = this.rules, t = s.truck, pad = this.pad; this.time += dt; if (!s.done) this.steer(dt); let left = dt; while (left > 1e-4 && !s.done) { const d = Math.min(STEP, left); s.step(d); left -= d; } if (dt > 0) this.snow.settle(); if ((this.tint -= dt) < 0) { this.tint = 0.4; this.mark(); }
    for (const w of s.said.splice(0)) if (w === 'done') this.finish(); else if (w !== 'back' || !s.mark.good && this.alone < 3 && this.nagged <= 0) { if (w === 'back') this.nagged = 8; pad.say(...WORDS[w]); if (w === 'choke' || w === 'bump') pad.stop(); }
    this.spin -= dt * 13 * s.rpm; this.rolled -= dt * t.speed / WHEELS.r; const rough = this.calm ? 0 : 0.006 * s.rpm + 0.02 * s.fill; this.shake += dt * 60; const jig = (k: number) => Math.sin(this.shake * k) * rough;
    this.truck.position.set(t.x, jig(1.1), t.z); this.truck.rotation.set(jig(0.83) * 0.3, t.yaw, jig(0.61) * 0.2); this.rig.drum.rotation.z = this.spin; this.rig.spout.rotation.y = t.turn; this.rig.wheels.forEach((w, i) => { w.rotation.z = this.rolled; w.parent!.rotation.y = (i < 2 ? 1 : -1) * t.wheel * 0.3; });
    { const m = this.man, c = m.scene, turn = t.wheel * 0.5; c.steer = turn; c.drive = s.hands.lever; c.brake = 0; c.speed = t.speed; m.pov = this.cab; m.far = !this.cab; m.update(dt); this.rig.post.update(dt, turn, false, 700 + 1500 * s.rpm); }
    this.bend(dt); const m = s.mark; this.ring.position.set(m.x, this.snow.depthAt(m.x, m.z) + 0.12, m.z); this.ring.material.color.set(m.good ? '#6fdc5a' : '#f7c61e'); this.ring.visible = !s.done; this.arrow.rotation.y = this.time * 1.5; if (s.done) this.arrow.visible = false; this.camera(dt, ms); if (this.arrow.visible && this.arrow.position.distanceTo(this.eye) < 11) this.arrow.visible = false;
  }
  /** The stakes under the truck. */ private bend(dt: number) { const t = this.rules.truck; this.stakes.update(dt, { at: t, ahead: 5.5, astern: 5, half: 1.7, speed: t.speed }, (x, z) => this.snow.depthAt(x, z)); }
  /** An arrow over the biggest pile that is left. */
  private mark() { const s = this.snow, g = this.rules.site.gap; const B = 12; let best = 0, bx = 0, bz = 0; for (let z = g.z - g.d / 2; z < g.z + g.d / 2; z += B * CELL) for (let x = g.x - g.w / 2; x < g.x + g.w / 2; x += B * CELL) { let m = 0, mx = 0, mz = 0; for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const px = Math.min(x + (i + 0.5) * CELL, g.x + g.w / 2), pz = Math.min(z + (j + 0.5) * CELL, g.z + g.d / 2), h = s.depthAt(px, pz) - LOW; if (h > 0) { m += h; mx += h * px; mz += h * pz; } } if (m > best) { best = m; bx = mx / m; bz = mz / m; } } this.arrow.visible = best > 0 && !this.rules.done; this.arrow.position.set(bx, s.depthAt(bx, bz) + 2, bz); }
  /** The spot on the ground that the snow is aimed at. It stays there while the truck drives and turns. */ private spot = { x: 0, z: 0 }; private off = 0; /** Seconds since the player last aimed. */ private alone = 9; private seek = 0; private best: { x: number; z: number } | null = null; private opened = false; private nagged = 0; private full = 0;
  /** The helper at the chute: when the player leaves the aim alone, the snow goes to the green by itself, to a place in easy reach and away from anything parked. */
  private helper(dt: number) {
    const s = this.rules, t = s.truck, m = s.mouth(), p = this.spot; if ((this.seek -= dt) <= 0) { this.seek = 0.4; let low = 1e9; const old = this.best; this.best = null;
      for (const b of s.site.dump) for (let x = b.x - b.w / 2 + 3.5; x <= b.x + b.w / 2 - 3.4; x += 2.5) for (let z = b.z - b.d / 2 + 3.5; z <= b.z + b.d / 2 - 3.4; z += 2.5) { const d = Math.hypot(x - m.x, z - m.z), a = Math.abs(wrap(Math.atan2(-(z - m.z), x - m.x) - t.yaw)); if (d < 9 || d > 34 || a > 2.2 || s.site.solid.some(o => Math.hypot(o.x - x, o.z - z) < o.r + (o.plane ? 7 : 2))) continue; const v = Math.abs(d - 16) * 0.5 + a * 3 + this.snow.depthAt(x, z) * 2 + (old ? Math.hypot(x - old.x, z - old.z) * 0.5 : 0); if (v < low) { low = v; this.best = { x, z }; } } }
    const g = this.best; if (!g) return; const x = g.x - p.x, z = g.z - p.z, d = Math.hypot(x, z), k = d > 0 ? Math.min(1, 16 * dt / d) : 0; p.x += x * k; p.z += z * k;
  }
  private steer(dt: number) {
    const s = this.rules, t = s.truck, h = s.hands, r = this.pad.read(dt); h.steer = r.steer; h.lever = r.lever;
    // The finger moves the spot over the ground, as the camera sees it, and the chute turns after it.
    const p = this.spot, c = Math.cos(this.yaw), q = -Math.sin(this.yaw); p.x += c * r.y - q * r.x; p.z += q * r.y + c * r.x; this.alone = r.x || r.y ? 0 : this.alone + dt; if (this.alone > 3) this.helper(dt);
    const m = s.mouth(); let dx = p.x - m.x, dz = p.z - m.z, d = Math.hypot(dx, dz) || 1; if (d > 38 || d < 5) { const k = clamp(d, 5, 38) / d; if (r.x || r.y || d < 5) { p.x = m.x + dx * k; p.z = m.z + dz * k; } dx *= k; dz *= k; d = Math.hypot(dx, dz); }
    // The snow keeps the way of the truck, and the wind takes some of it along.
    const lead = s.lead(d); h.turn = clamp(wrap(Math.atan2(-(dz - lead.z), dx - lead.x) - t.yaw), -2.4, 2.4); h.far = clamp(Math.hypot(dx - lead.x, dz - lead.z), 5, 38);
    this.off = this.alone < 3 && !s.mark.good && s.flow > 250 ? this.off + dt : 0; if (this.off > 2) { this.off = -6; this.pad.say('The snow is not landing between the green flags. Drag the ring there, or let go and it goes there by itself.', 4, true); } this.nagged -= dt; if ((this.full -= dt) < 0 && s.fill > 0.32 && !s.choked) { this.full = 6; this.pad.say('Slow down, the blower is filling up.', 2.5, true); } if (s.open && !this.opened) { this.opened = true; this.pad.say('That is enough. The way is open.', 4); }
  }
  private camera(dt: number, ms: number) {
    const { scene } = this, s = this.rules, t = s.truck, tall = scene.camera.aspect < 1, c = Math.cos(t.yaw), q = -Math.sin(t.yaw), lean = clamp(t.turn, -1.8, 1.8); /* Straight behind the truck, wherever the snow goes, so that left stays left. */ this.yaw += wrap(t.yaw + (this.cab ? lean * 0.06 : 0) - this.yaw) * Math.min(1, dt * 3.2); let pitch: number, fov: number;
    if (this.cab) { /* Out in front of the glass: from the seat the head hides the snow that it is about to eat. */ this.eye.set(4, EYES.y + 0.48, 0.2); this.truck.updateMatrixWorld(true); this.truck.localToWorld(this.eye); pitch = tall ? -0.2 : -0.17; fov = tall ? 78 : 62; }
    else { const f = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) }, /* High enough to see the head over the cab. */ back = tall ? 16 : 14; this.eye.set(t.x - f.x * back, tall ? 17 : 12.5, t.z - f.z * back); pitch = tall ? -0.6 : -0.5; fov = tall ? 68 : 56; }
    SNOW.snowK.value.z = 1; scene.walkView(this.eye, this.yaw, pitch, 0, fov, ms / 1000);
    const v = s.throwing(), go = s.way, a = s.mouth(); this.plume.update(dt, (_i, from, to) => { from.set(a.x, a.y, a.z, s.done ? 0 : clamp(s.flow / 700, 0, 1)); to.set(v.x + go.x, v.y, v.z + go.z, 0.2); });
    const L = this.lamps; L.start(); this.truck.updateMatrixWorld(true); L.truck(this.truck.matrixWorld, this.eye, this.time, 0.8, !this.cab); L.end(); this.roar.update(this.sound.bus, s.done ? 0.12 : 0.5, this.cab ? 0.35 : 0.8, Math.max(0.25, s.rpm), clamp(s.flow / MOST, 0, 1));
    const load = clamp(s.flow / MOST * 0.72 + s.fill * 0.75, 0, 1); this.pad.gauge(s.choked ? 1 : load, s.choked > 0 || s.fill > 0.5, s.choked ? 'choked' : `${Math.round(s.flow)} kg/s`, `${Math.floor(s.cleared * 100)}% of ${Math.round(s.site.goal * 100)}%`, clock(s.time)); this.pad.tick();
  }
  private finish() { const s = this.rules, T = s.tally, t = (kg: number) => `${(kg / 1000).toFixed(1)} t`; if (this.cab) this.pad.onView(); this.pad.stop(); this.pad.end(!T.back && !T.plane && !T.chokes ? 'The way is open. Clean work!' : 'The way is open', [['Time', clock(s.time)], ['Thrown to the green flags', t(T.dump)], ['Landed on cleared ground', t(T.back)], ['Blower choked', ['Never', 'Once'][T.chokes] ?? `${T.chokes} times`]]); }
  dispose() { document.body.classList.remove('blowing'); this.pad.dispose(); this.roar.stop(); this.scene.scene.remove(this.root); this.plume.mesh.geometry.dispose(); this.plume.mesh.material.dispose(); this.lamps.points.geometry.dispose(); this.lamps.points.material.dispose(); this.man.root.removeFromParent(); this.truck.removeFromParent(); this.rig.dispose(); this.root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); this.scene.setWalk(false); this.scene.endWalk(); }
}
