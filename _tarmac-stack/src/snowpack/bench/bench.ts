/** A bare page to play with the snow model and nothing else: a view from above, a cut through the snow, a few tools. */
import { Blade, column, deposit, footing, SnowField, step, take, Tyre } from '../index.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const W = 20, D = 12.5, field = new SnowField(), C = field.p.cell, NX = Math.round(W / C), NZ = Math.round(D / C);
const view = $<HTMLCanvasElement>('view'), cut = $<HTMLCanvasElement>('cut'), small = document.createElement('canvas'); small.width = NX; small.height = NZ;
const sctx = small.getContext('2d')!, img = sctx.createImageData(NX, NZ), vctx = view.getContext('2d')!, cctx = cut.getContext('2d')!;
const H = new Float32Array((NX + 2) * (NZ + 2));

type Tool = 'car' | 'plow' | 'walk' | 'dump' | 'shovel'; let tool: Tool = 'car';
interface Rig { x: number; z: number; yaw: number; vx: number; vz: number; slid: number; tyres: Tyre[]; at: [number, number][]; top: number; pressure: number }
const rig = (x: number, z: number, at: [number, number][], width: number, top: number, pressure: number): Rig => ({ x, z, yaw: 0, vx: 0, vz: 0, slid: 0, at, top, pressure, tyres: at.map(() => new Tyre(field, width)) });
const car = rig(3, 3, [[1.35, 0.78], [1.35, -0.78], [-1.35, 0.78], [-1.35, -0.78]], 0.22, 11, 200000), plow = rig(3, 9, [[1.2, 0.95], [1.2, -0.95], [-1.2, 0.95], [-1.2, -0.95]], 0.42, 3, 150000);
const blade = new Blade(field, { half: 1.5, tall: 1, film: 1, leak: 0.25 }), REACH = 2.5, walker = { x: 10, z: 6, since: 0, left: false };
const here = column(); let target: { x: number; z: number } | null = null, pointer = { x: W / 2, z: D / 2 }, ms = 0;

/** Move a rig towards a point like something with wheels: it turns only while it rolls. */
function chase(r: Rig, to: { x: number; z: number } | null, dt: number): boolean {
  if (!to) return false; const dx = to.x - r.x - Math.cos(r.yaw) * (r === plow ? REACH : 1.4), dz = to.z - r.z - Math.sin(r.yaw) * (r === plow ? REACH : 1.4), far = Math.hypot(to.x - r.x, to.z - r.z); if (Math.hypot(dx, dz) < 0.25 || far < 1) return false;
  const v = Math.min(r.top, far * (r === car ? 2.5 : 1.5)); let turn = Math.atan2(to.z - r.z, to.x - r.x) - r.yaw; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); const most = v / 2.4 * dt; r.yaw += Math.max(-most, Math.min(most, turn));
  // The car goes where its tyres can make it go: on snow and ice that is less than where it points, so it drifts.
  if (r === car) { const mu = footing(field.sample(r.x, r.z, here)).mu, wx = Math.cos(r.yaw) * v - r.vx, wz = Math.sin(r.yaw) * v - r.vz, want = Math.hypot(wx, wz), can = Math.min(want, mu * 9.81 * dt * ($<HTMLInputElement>('slick').checked ? 0.35 : 1)); if (want > 1e-6) { r.vx += wx / want * can; r.vz += wz / want * can; } r.slid = (want - can) * dt; r.x += r.vx * dt; r.z += r.vz * dt; return true; }
  r.x += Math.cos(r.yaw) * v * dt; r.z += Math.sin(r.yaw) * v * dt; return true;
}
function wheels(r: Rig) { const c = Math.cos(r.yaw), s = Math.sin(r.yaw); r.tyres.forEach((t, i) => t.roll(r.x + c * r.at[i][0] - s * r.at[i][1], r.z + s * r.at[i][0] + c * r.at[i][1], r.pressure, r.slid, c, s)); }
const edge = { x: 0, z: 0, fx: 1, fz: 0, bottom: 0 };
function tick(dt: number, to: { x: number; z: number } | null) {
  if (tool === 'car' && chase(car, to, dt)) wheels(car);
  if (tool === 'plow' && chase(plow, to, dt)) { wheels(plow); edge.fx = Math.cos(plow.yaw); edge.fz = Math.sin(plow.yaw); edge.x = plow.x + edge.fx * REACH; edge.z = plow.z + edge.fz * REACH; blade.move(edge, 0.5); }
  if (tool === 'walk' && to) { const dx = to.x - walker.x, dz = to.z - walker.z, far = Math.hypot(dx, dz); if (far > 0.05) { const go = Math.min(far, 1.6 * dt), fx = dx / far, fz = dz / far; walker.x += fx * go; walker.z += fz * go; walker.since += go; if (walker.since > 0.7) { walker.since = 0; walker.left = !walker.left; const s = walker.left ? 0.11 : -0.11; step(field, walker.x - fz * s, walker.z + fx * s, fx, fz); } } }
  const snow = +$<HTMLInputElement>('snow').value, thaw = +$<HTMLInputElement>('thaw').value; if (snow > 0) field.fall(snow / 60 * dt); if (thaw > 0) field.melt(thaw / 60 * dt);
  field.settle(dt);
}
function reset() { field.reset(+$<HTMLSelectElement>('depth').value / 100); for (const r of [car, plow]) r.tyres.forEach(t => t.lift()); blade.lift(); car.x = 3; car.z = 3; car.yaw = 0; car.vx = car.vz = car.slid = 0; plow.x = 3; plow.z = 9; plow.yaw = 0; target = null; }
/** Something to look at on arrival: one car through a bend, one lane plowed, a few steps. */
function demo() {
  const dt = 1 / 60; tool = 'car'; for (let i = 0; i < 420; i++) tick(dt, { x: 4 + i * 0.035, z: 3 + Math.sin(i / 60) * 1.6 });
  tool = 'plow'; for (let i = 0; i < 360; i++) tick(dt, { x: 5 + i * 0.03, z: 9.2 }); blade.lift();
  tool = 'walk'; walker.x = 12; walker.z = 5; for (let i = 0; i < 300; i++) tick(dt, { x: 12 + i * 0.012, z: 5 + i * 0.008 }); tool = 'car'; for (let i = 0; i < 200; i++) field.settle(dt);
}

const hash = (i: number, j: number) => { let h = (i * 374761393 + j * 668265263) | 0; h = (h ^ (h >> 13)) * 1274126177; return ((h ^ (h >> 16)) & 255) / 255; };
function draw() {
  const S = NX + 2, P = field.p.packed; for (let j = -1; j <= NZ; j++) for (let i = -1; i <= NX; i++) H[(j + 1) * S + i + 1] = field.heightAt(i, j);
  const d = img.data, v = field.virgin, lx = -0.6, ly = 0.45, lz = -0.65;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const c = (j + 1) * S + i + 1, gx = (H[c + 1] - H[c - 1]) / (2 * C), gz = (H[c + S] - H[c - S]) / (2 * C), light = Math.max(0, (-gx * lx + ly - gz * lz) / Math.hypot(gx, 1, gz));
    let depth = v.depth, pack = v.pack, ice = v.ice, worked = 0; if (field.at(i, j)) { const t = field.T, k = field.K; depth = t.depth[k]; pack = t.pack[k]; ice = t.ice[k]; worked = t.mass[k] > 0 ? Math.min(1, t.worked[k] / t.mass[k]) : 0; }
    // Pavement, then packed snow turning to ice, then loose snow over it; moved snow is a little greyer and grainy.
    let r = 0.2, g = 0.21, b = 0.23; const hard = Math.min(1, pack / 1.1); r += (0.7 - 0.25 * ice - r) * hard; g += (0.77 - 0.17 * ice - g) * hard; b += (0.86 - 0.14 * ice - b) * hard;
    const soft = Math.min(1, depth / 0.02), grain = 1 - worked * (0.05 + 0.09 * hash(i, j)); r += (0.93 * grain - r) * soft; g += (0.95 * grain - g) * soft; b += (1.0 * grain - b) * soft;
    const sh = 0.5 + 0.86 * light, o = (j * NX + i) * 4; d[o] = Math.min(255, r * sh * 255); d[o + 1] = Math.min(255, g * (sh + 0.02) * 255); d[o + 2] = Math.min(255, b * (sh + 0.05) * 255); d[o + 3] = 255;
  }
  sctx.putImageData(img, 0, 0); vctx.imageSmoothingEnabled = true; vctx.drawImage(small, 0, 0, view.width, view.height);
  const px = view.width / W; vctx.lineWidth = 2;
  const box = (r: Rig, len: number, wid: number, colour: string) => { vctx.save(); vctx.translate(r.x * px, r.z * px); vctx.rotate(r.yaw); vctx.strokeStyle = colour; vctx.strokeRect(-len / 2 * px, -wid / 2 * px, len * px, wid * px); if (r === plow) { vctx.lineWidth = 4; vctx.beginPath(); vctx.moveTo(REACH * px, -1.5 * px); vctx.lineTo(REACH * px, 1.5 * px); vctx.moveTo(len / 2 * px, 0); vctx.lineTo(REACH * px, 0); vctx.stroke(); vctx.lineWidth = 2; } vctx.restore(); };
  if (tool === 'car') box(car, 4.2, 1.8, '#c2410c'); if (tool === 'plow') box(plow, 3.6, 2.3, '#c2410c');
  if (tool === 'walk') { vctx.fillStyle = '#c2410c'; vctx.beginPath(); vctx.arc(walker.x * px, walker.z * px, 5, 0, 7); vctx.fill(); }
  vctx.strokeStyle = 'rgba(194,65,12,.55)'; vctx.setLineDash([6, 6]); vctx.lineWidth = 1; vctx.beginPath(); vctx.moveTo(0, pointer.z * px); vctx.lineTo(view.width, pointer.z * px); vctx.stroke(); vctx.setLineDash([]);
  // The cut: heights three times as tall as they are wide.
  const cw = cut.width, ch = cut.height, sx = cw / W, sy = sx * 3, base = ch - 14, col = column(); cctx.fillStyle = '#eef2f6'; cctx.fillRect(0, 0, cw, ch); cctx.fillStyle = '#33363b'; cctx.fillRect(0, base, cw, ch - base);
  for (let x = 0; x < cw; x += 2) { field.sample((x + 1) / sx, pointer.z, col); const p = col.pack / P * sy, l = col.depth * sy, w = col.worked; cctx.fillStyle = `rgb(${120 - 40 * col.ice},${150 - 10 * col.ice},${185})`; cctx.fillRect(x, base - Math.max(p, col.pack > 0.3 ? 1.5 : 0), 2, Math.max(p, col.pack > 0.3 ? 1.5 : 0)); cctx.fillStyle = `rgb(${255 - 60 * w},${255 - 50 * w},${255 - 30 * w})`; cctx.fillRect(x, base - p - l, 2, l); cctx.fillStyle = '#7b8794'; cctx.fillRect(x, base - p - l - 1, 2, 1.5); }
  cctx.fillStyle = '#7b8794'; cctx.font = '12px Barlow, sans-serif'; for (const cm of [25, 50, 100]) { const y = base - cm / 100 * sy; if (y < 8) continue; cctx.fillRect(0, y, 10, 1); cctx.fillText(`${cm} cm`, 14, y + 4); }
  field.sample(pointer.x, pointer.z, col); const f = footing(col);
  $('here').textContent = `${(col.depth * 100).toFixed(1)} cm loose snow at ${col.density.toFixed(0)} kg/m³, ${(col.worked * 100).toFixed(0)}% of it moved. Packed underneath: ${col.pack.toFixed(1)} kg/m², ${(col.ice * 100).toFixed(0)}% iced. Tyre grip ${f.mu.toFixed(2)}.`;
  const kg = field.massIn(0, 0, W, D); $('lying').textContent = `${kg.toFixed(0)} kg`; $('lost').textContent = `${Math.abs(field.balance() * 1000).toFixed(3)} g`; $('tiles').textContent = `${field.tileCount}`; $('cost').textContent = `${ms.toFixed(2)} ms`;
}

function place(e: PointerEvent) { const r = view.getBoundingClientRect(); pointer = { x: (e.clientX - r.left) / r.width * W, z: (e.clientY - r.top) / r.height * D }; }
view.addEventListener('pointerdown', e => { place(e); view.setPointerCapture(e.pointerId); if (tool === 'dump') deposit(field, pointer.x, pointer.z, 0.7, 150); else if (tool === 'shovel') take(field, pointer.x, pointer.z, 1, 0, 1, 1); else { if (tool === 'walk' && !target) { walker.x = pointer.x; walker.z = pointer.z; } target = { ...pointer }; } e.preventDefault(); });
view.addEventListener('pointermove', e => { place(e); if (target) target = { ...pointer }; });
for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, () => { target = null; });
document.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach(b => b.addEventListener('click', () => { tool = b.dataset.tool as Tool; blade.lift(); for (const r of [car, plow]) r.tyres.forEach(t => t.lift()); document.querySelectorAll('[data-tool]').forEach(q => q.setAttribute('aria-pressed', String(q === b))); $('hint').textContent = b.dataset.hint!; }));
$('reset').addEventListener('click', reset); for (const id of ['snow', 'thaw']) $(id).addEventListener('input', () => { $(id + '-says').textContent = `${$<HTMLInputElement>(id).value} ${id === 'snow' ? 'cm' : 'kg/m²'} a minute`; });

reset(); demo(); let last = performance.now();
function frame(now: number) { const dt = Math.min(0.05, (now - last) / 1000); last = now; const t0 = performance.now(); tick(dt, target); ms += (performance.now() - t0 - ms) * 0.05; draw(); requestAnimationFrame(frame); }
(window as unknown as { bench: unknown }).bench = { field, tick, draw }; draw(); requestAnimationFrame(frame);
