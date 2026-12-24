import * as THREE from 'three';
import { TowScene } from '../src/render/scene.ts';
import { loadDriver, type Mood } from '../src/render/driver.ts';
import { AIRCRAFT, TowWorld, tugFor, tugPoseFor } from '../src/engine/index.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** Camera spots around the seat: what to look at, then direction, height angle, distance and lens. */
const VIEWS = { Face: [V(0.03, 0.665, 0), 0.32, 0.06, 1.3, 34], Hands: [V(0.4, 0.33, 0), 0.42, 0.72, 0.95, 40], Side: [V(0.2, 0.3, 0), 1.45, 0.14, 2.3, 38], Tug: [V(0.3, 0.1, 0), 0.75, 0.36, 5.6, 38], Behind: [V(0.6, 0.35, 0), 2.75, 0.34, 3.0, 42], 'His eyes': null } as Record<string, [THREE.Vector3, number, number, number, number] | null>;
const DRIVES = ['Show me', 'Pull', 'Push', 'Stop'] as const, MOODS: Record<string, Mood | null> = { Natural: null, Grin: 'grin', Smile: 'smile', Focus: 'focus', Worry: 'worry', Wince: 'wince', 'Thumbs up': 'grin' };
let view = 'Face', drive: (typeof DRIVES)[number] = 'Show me', face = 'Natural', az = 0, el = 0, zoom = 1, clock = 0, last = 0;

async function start() {
  await loadDriver(); const spec = AIRCRAFT.g58, tug = tugFor(spec), home = { x: 0, z: 0, yaw: 0 }, scene = new TowScene($<HTMLCanvasElement>('view'));
  let world: TowWorld;
  const reset = async () => { world = await TowWorld.create(); world.setTug(tug, tugPoseFor(spec, tug, home)); const a = world.addAircraft('plane', 'g58', home); for (let i = 0; i < 60; i++) world.step(); world.hook(); a.parkingBrake = false; scene.load(world, null, []); };
  await reset(); const fit = () => scene.resize(innerWidth, innerHeight); addEventListener('resize', fit); fit();
  const group = (id: string, names: string[], on: () => string, pick: (n: string) => void) => { const paint = () => { for (const b of $(id).children) b.setAttribute('aria-pressed', String(b.textContent === on())); }; for (const n of names) { const b = document.createElement('button'); b.id = `${id}-${n.toLowerCase().replace(/\W/g, '-')}`; b.textContent = n; b.onclick = () => { pick(n); paint(); }; $(id).append(b); } paint(); return paint; };
  group('views', Object.keys(VIEWS), () => view, n => { view = n; az = el = 0; zoom = 1; }); const paintDrive = group('drive', [...DRIVES], () => drive, n => { drive = n as typeof drive; }); group('moods', Object.keys(MOODS), () => face, n => { face = n; });
  const steer = $<HTMLInputElement>('steer'); steer.oninput = () => { if (drive === 'Show me') { drive = 'Pull'; paintDrive(); } };
  const cv = $('view'), touches = new Map<number, PointerEvent>(); let span = 0;
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); touches.set(e.pointerId, e); span = 0; }; cv.onpointerup = cv.onpointercancel = e => { touches.delete(e.pointerId); span = 0; };
  cv.onpointermove = e => { const p = touches.get(e.pointerId); if (!p) return; if (touches.size === 1) { az -= (e.clientX - p.clientX) * 0.007; el = clamp(el + (e.clientY - p.clientY) * 0.005, -0.7, 1.2); } touches.set(e.pointerId, e); if (touches.size === 2) { const [a, b] = [...touches.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (span) zoom = clamp(zoom * span / d, 0.45, 3); span = d; } };
  cv.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom * Math.exp(e.deltaY * 0.001), 0.45, 3); }, { passive: false });

  const at = V(0, 1, 0), eye = V(3, 1, 0); let lens = 34, fresh = true, busy = false;
  const frame = (dt: number, snap = false) => {
    clock += dt; const t = world.tug, d = scene.driver, bar = world.bars.values().next().value!;
    // The tour: pull away, weave, ease off, stop, then nudge forward.
    const c = clock % 34; if (drive === 'Show me') { t.throttle = c < 2 ? 0 : c < 21 ? -0.75 : c < 25 ? 0 : c < 32 ? 0.5 : 0; t.brake = c > 21 && c < 25 || c >= 32 ? 0.4 : 0; t.steer = c < 4 ? 0 : c < 21 ? 0.62 * Math.sin((c - 4) * 0.74) : 0; steer.value = String(-t.steer); } else { t.throttle = drive === 'Pull' ? -0.7 : drive === 'Push' ? 0.55 : 0; t.brake = drive === 'Stop' ? 0.6 : 0; t.steer = -Number(steer.value); }
    if (dt > 0) world.advance(dt); for (const e of world.drainEvents()) if (e.type !== 'clunk') d.mind.bump();
    if (!busy && (!world.hooked || Math.hypot(t.body.pos.x, t.body.pos.z) > 170 || Math.abs(bar.limit.angle) > bar.limit.max)) { busy = true; void reset().then(() => { busy = false; clock = 0; fresh = true; }); return; }
    const toYou = view === 'Face' && (face === 'Thumbs up' || face === 'Grin' || face === 'Smile' || drive === 'Stop'); scene.act = { mood: MOODS[face], thumb: face === 'Thumbs up', look: toYou ? eye.clone() : null }; scene.view = 'chase'; scene.update(dt, clock, world.hooked ?? bar, true);
    const S = VIEWS[view], root = scene.seatFrame; d.pov = !S; $('watch').innerHTML = ''; $('watch').append('Watching: ', Object.assign(document.createElement('b'), { textContent: d.lookAt ? 'you' : d.mind.on === 'path' ? 'the way he is going' : d.mind.on === 'ahead' ? 'the ramp' : d.mind.on === 'nose' ? 'the nose gear' : d.mind.on === 'gap' ? 'the closest gap' : 'the ' + d.mind.on }));
    const h = innerHeight, top = 76, low = h - $('views').closest('main')!.offsetHeight - 16, clear = low > top + 120, mid = clear ? (top + low) / 2 : h / 2, room = clear ? 0.62 * h / (low - top) : 1; const k = fresh || snap ? 1 : 1 - Math.exp(-dt * 6), tall = innerWidth < innerHeight; let want: THREE.Vector3, target: THREE.Vector3, fov = 60;
    if (S) { const [p, a, e, r, f] = S, A = a + az, E = clamp(e + el, -0.1, 1.45), R = r * zoom * Math.max(tall ? 1.12 : 1, room); target = p.clone(); want = V(p.x + Math.cos(A) * Math.cos(E) * R, p.y + Math.sin(E) * R, p.z - Math.sin(A) * Math.cos(E) * R); fov = f; }
    else { const y = d.gazeYaw + az, p = -0.32 - el; want = V(0.1, 0.77, 0); target = want.clone().add(V(Math.cos(y) * Math.cos(p), Math.sin(p), -Math.sin(y) * Math.cos(p))); }
    // Move in the tug's own frame, so the tug's travel doesn't drag the camera behind.
    at.lerp(target, k); eye.lerp(want, k); lens += (fov - lens) * k; fresh = false; const cam = scene.camera;
    cam.position.copy(root(eye)); cam.lookAt(root(at)); cam.fov = lens; cam.near = 0.03; cam.setViewOffset(innerWidth, h, 0, S ? h / 2 - mid : 0, innerWidth, h); cam.updateProjectionMatrix(); scene.closeShadows(root(at), S ? 5 : 14); scene.render();
  };
  frame(0, true); $('load').remove(); Object.assign(window, { preview: { frame, get scene() { return scene; }, set: (v: string, d?: string, f?: string) => { view = v; if (d) drive = d as typeof drive; if (f) face = f; } } });
  const loop = (t: number) => { if (!(window as unknown as { hold?: boolean }).hold) frame(last ? Math.min(0.05, (t - last) / 1000) : 0); last = t; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
start().catch(e => { $('load').textContent = `The driver could not be loaded: ${e instanceof Error ? e.message : e}`; });
