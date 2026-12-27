/* Runs inside the game's page, before the game does. Everything that would make two pictures of one scene differ is held still here:
   dice, the clock, and the frames themselves, which are only drawn when a scene asks for one. */
(() => {
  let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  let T = null; const real = performance.now.bind(performance); performance.now = () => T ?? real();
  window.hold = true; let open = 0; const get = window.fetch; window.fetch = async (...a) => { open++; try { return await get(...a); } finally { open--; } };
  const wait = ms => new Promise(f => setTimeout(f, ms)), game = () => window.tow.game;
  let at = 100000;
  const L = window.looks = {
    /** Every scene starts from the same dice and the same moment. */
    reset() { seed = 7; at = 100000; const g = game(); g.last = 0; g.hud = g.slow = g.pathAt = 0; /* The clouds, where they were. */ g.scene.scene.traverse(o => [o.material].flat().forEach(m => m?.uniforms?.drift?.value.set(0, 0))); },
    /** `n` frames of the game, `dt` seconds each. Only the last one is drawn. It stops early when `each` says so. */
    run(n, dt = 0.05, each) { const g = game(), S = g.scene, draw = S.render; T = at; try { S.render = () => {}; for (let i = 0; i < n; i++) { T = at += dt * 1000; if (each?.(i)) break; g.frame(at); } } finally { delete S.render; if (S.render !== draw) S.render = draw; T = null; } L.draw(); },
    /** One more picture of just what is there. The lean levels redraw shadows on every other picture only; here it is on each. */
    draw() { const g = game(); /* What flies about is never twice the same. */ for (const o of [g.snow.powder?.mesh, g.snow.look?.crumbs.mesh, g.snow.on && g.scene.precip.root]) if (o) o.visible = false; const x = g.scene.gfx; x.beat = 9; x.still = 0; T = at; try { g.scene.render(); } finally { T = null; } },
    /** What is on the canvas now, as bytes from the bottom row up. */
    bytes() { const gl = game().scene.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); return { w, h, d }; },
    canvas({ w, h, d }) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), p = x.createImageData(w, h); for (let j = 0; j < h; j++) p.data.set(d.subarray((h - 1 - j) * w * 4, (h - j) * w * 4), j * w * 4); for (let i = 3; i < p.data.length; i += 4) p.data[i] = 255; x.putImageData(p, 0, 0); return c; },
    async quiet() { for (let calm = 0; calm < 4;) { await wait(60); calm = open || game().loading ? 0 : calm + 1; } },
    sky({ kind = 'fair', hour = 11, season = 'autumn' } = {}) { const w = game().weather; w.still?.(false); w.auto = false; w.rate = 0; w.air.day = { spring: 110, summer: 190, autumn: 280, winter: 20 }[season]; w.air.hour = hour; w.jump(kind); w.t = 100; w.auto = false; w.rate = 0; w.step(0); game().scene.refresh?.(); },
    /** Set up a job and close its card. `put` moves things before the first picture: it gets a saved place, as the game itself keeps it. */
    async job(id, { tug = 'burgundy', view = 'chase', sky, put, hooked = false } = {}) {
      const g = game(); g.opening.close(); g.waiting = ''; await g.start(id); if (g.style !== tug) { document.querySelector(`[data-tug="${tug}"]`).click(); await L.quiet(); }
      if (put) { const s = g.snapshot(); put(s); await g.start(id, s); } if (hooked && !g.world.hooked) { /* Up to the bar, and the pin in. */ const w = g.world, b = w.tug.body; for (let i = 0; i < 3; i++) { const e = [...w.bars.values()][0].eye, q = w.tug.hitch(1), p = b.rb.translation(); b.rb.setTranslation({ x: p.x + e.x - q.x, y: p.y, z: p.z + e.z - q.z }, true); b.rb.setLinvel({ x: 0, y: 0, z: 0 }, true); w.step(); } if (!w.hook()) throw new Error(`${id}: the pin does not fit`); for (let i = 0; i < 400; i++) w.step(); g.pinning = false; }
      await L.quiet(); if (!g.level.snow) L.sky(sky); else { g.weather.t = 100; g.weather.step(0); g.scene.refresh?.(); } g.begin(); g.overview = 0; if (hooked) g.pinning = false; g.pick = g.scene.view = view; g.scene.cut(); L.reset(); L.run(12); /* The sky fades over into the new one, a little with each picture drawn. */ for (let i = 0; i < 12; i++) L.run(6, 0.05); g.scene.cut(); L.run(4);
    },
    /** A Caravan on its way into the hangar, with the door open: half of it in, or all of it. */
    hall(view) { return L.job('hangar', { view, hooked: true, put: s => { const w = s.world, a = w.aircraft[0], t = w.tug.pose, dx = -a.pose.x, dz = -27 - a.pose.z; for (const p of [a.pose, t]) { p.x += dx; p.z += dz; } if (w.door) w.door.open = 1; } }); },
    /** Straight on with the plow for `n` frames, blade down. */
    push(n) { const g = game(); g.snow.digger.down = true; for (let i = 0; i < 3; i++) g.world.tug.gear = 3; L.run(n, 0.05, () => { g.pad.drive = 1; g.pad.steer = 0; }); g.pad.drive = 0; L.run(2); },
    /** Pushes on until the map of the snow, which goes along with the plow, has just moved. Then a look from low behind it. */
    pushOn() { const g = game(), S = g.snow.layer, at0 = `${S.ox} ${S.oz}`, moved = () => `${S.ox} ${S.oz}` !== at0, D = g.snow.digger; D.down = true; g.world.tug.gear = 3; const on = () => { g.pad.drive = 1; g.pad.steer = 0; return moved(); }; for (let i = 0; i < 12 && !moved(); i++) L.run(80, 0.05, on); if (!moved()) throw new Error(`the plow stopped at ${g.world.tug.body.pos.z.toFixed(1)} m, before the snow map moved`); g.pad.drive = 0; L.run(3); const b = g.world.tug.body, p = b.pos, c = Math.cos(b.yaw), n = -Math.sin(b.yaw), to = (u, v, y) => [p.x + c * u - n * v, y, p.z + n * u + c * v]; L.look(to(-13, 9, 6.5), to(9, -2, 0.5)); },
    /** The snow job under a clear sky at noon in January, with a stretch plowed, seen from close by the ridge along it. The job brings its own clouds, so they go once the plow stands still. */
    async sunnySnow() { await L.job('snow-first'); L.push(120); const w = game().weather, a = w.air, land = a.snowLand; L.sky({ kind: 'clear', hour: 12, season: 'winter' }); a.snowLand = land; a.snowRamp = 0; a.wet = 0; for (let i = 0; i < 12; i++) L.run(6, 0.05); if (a.through < 0.95 || a.snowLand < 0.8) throw new Error(`no sun on the snow: sun ${a.through.toFixed(2)}, snow ${a.snowLand.toFixed(2)}`); const b = game().world.tug.body, p = b.pos, c = Math.cos(b.yaw), n = -Math.sin(b.yaw), to = (u, v, y) => [p.x + c * u - n * v, y, p.z + n * u + c * v]; L.look(to(-11, 5.5, 2.6), to(0, 1, 0.3)); },
    /** Off the tug and at this place, in the airport's own metres. */
    async foot(at, yaw) { const g = game(); await L.job('shift-c208', { hooked: true }); /* By way of the lobby's door: the rooms open to whoever comes near it. */ await g.foot.visit({ x: -9.3, z: -11 }, yaw, ''); for (let i = 0; i < 6; i++) { L.run(3); await L.quiet(); await wait(150); } g.foot.walk.place(at, yaw, 0.02); for (let i = 0; i < 4; i++) { L.run(3); await L.quiet(); await wait(150); } L.reset(); L.run(10); },
    /** Moves the camera to `eye`, looking at `to`, in the ground's metres. */
    look(eye, to, fov = 50) { const c = game().scene.camera; if (c.view?.enabled) c.clearViewOffset(); c.fov = fov; c.position.set(...eye); c.up.set(0, 1, 0); c.lookAt(...to); c.updateProjectionMatrix(); c.updateMatrixWorld(); L.draw(); },

    /* --- Flicker --- */
    /** Moves the camera by less than a pixel at a time, with everything else standing still, and gives how far each pixel went to and fro beyond what the move itself explains. An edge that slides past a pixel changes it once. Two surfaces that fight change it back and forth. */
    creep(steps = 7, px = 0.13) {
      const c = game().scene.camera, p0 = c.position.clone(), q0 = c.quaternion.clone(), up = c.up.clone().set(0, 1, 0).applyQuaternion(q0), side = c.up.clone().set(1, 0, 0).applyQuaternion(q0), turn = c.fov * Math.PI / 180 / game().scene.renderer.domElement.height * px, shots = [];
      for (let i = 0; i < steps; i++) { c.quaternion.copy(q0); c.rotateOnAxis(c.up.clone().set(0.6, 0.8, 0), turn * i); c.position.copy(p0).addScaledVector(side, 0.00015 * i).addScaledVector(up, 0.0001 * i); c.updateMatrixWorld(); L.draw(); shots.push(L.bytes()); }
      c.position.copy(p0); c.quaternion.copy(q0); c.updateMatrixWorld(); L.draw(); return L.unrest(shots);
    },
    /** Slides the grid of the shadow picture along by parts of its own pixels, with everything else standing still, as it does under anything that moves. Only the edges of shadows may answer to that. Where a surface shades itself, stripes run all over it. */
    shade(steps = 7) {
      const s = game().scene.sun, c = s.shadow.camera, texel = c.right * 2 / s.shadow.mapSize.x, p0 = s.position.clone(), t0 = s.target.position.clone(), side = p0.clone().sub(t0).cross(p0.clone().set(0, 1, 0)).normalize(), shots = [];
      for (let i = 0; i < steps; i++) { const d = side.clone().multiplyScalar(texel * i * 0.37); s.position.copy(p0).add(d); s.target.position.copy(t0).add(d); s.target.updateMatrixWorld(); L.draw(); shots.push(L.bytes()); }
      s.position.copy(p0); s.target.position.copy(t0); s.target.updateMatrixWorld(); L.draw(); return L.unrest(shots);
    },
    /** How far each pixel went to and fro over these pictures, 0 to 255, less the distance between its lowest and highest. */
    unrest(shots) {
      const { w, h } = shots[0], out = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) { let worst = 0; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0, sum = 0, was = shots[0].d[k * 4 + c]; for (const s of shots) { const v = s.d[k * 4 + c]; sum += Math.abs(v - was); was = v; if (v < lo) lo = v; if (v > hi) hi = v; } worst = Math.max(worst, (sum - hi + lo) / 2); } out[k] = Math.min(255, worst); } return { w, h, d: out };
    },
    /** Draws the same picture with every solid thing in the opposite order. Where that makes a difference, nothing says which surface is in front, and a graphics chip is free to settle it anew for every frame and tile, as Apple's do. */
    swap() {
      L.draw(); const S = game().scene, r = S.renderer, a = L.bytes(), done = new Map(), order = (p, q) => p.groupOrder - q.groupOrder || p.renderOrder - q.renderOrder || p.material.id - q.material.id || p.materialVariant - q.materialVariant || q.z - p.z || p.id - q.id;
      r.setOpaqueSort((p, q) => p.groupOrder - q.groupOrder || p.renderOrder - q.renderOrder || q.id - p.id);
      S.scene.traverse(o => { const g = o.geometry; if (!o.isMesh || !g || done.has(g) || [o.material].flat().some(m => m.transparent)) return; done.set(g, g.index); const n = g.index?.count ?? g.attributes.position?.count ?? 0; if (n < 6) return; const old = g.index?.array, N = g.attributes.position.count, now = new (N > 65535 ? Uint32Array : Uint16Array)(n), parts = g.groups.length ? g.groups : [{ start: g.drawRange.start, count: Math.min(n - g.drawRange.start, g.drawRange.count) }];
        for (let i = 0; i < n; i++) now[i] = old ? old[i] : i; for (const { start, count } of parts) { const m = Math.floor(Math.min(count, n - start) / 3); for (let t = 0; t < m; t++) for (let k = 0; k < 3; k++) { const from = start + (m - 1 - t) * 3 + k; now[start + t * 3 + k] = old ? old[from] : from; } }
        let I = g.attributes.position; if (I.isInterleavedBufferAttribute) return; do I = Object.getPrototypeOf(I); while (!Object.hasOwn(I, 'onUploadCallback')); g.setIndex(new I.constructor(now, 1)); });
      L.draw(); const b = L.bytes(), out = new Uint8Array(a.w * a.h); for (const [g, i] of done) { if (g.index !== i) { const mine = g.index; g.setIndex(i); mine.dispose?.(); } } r.setOpaqueSort(order); for (let k = 0; k < out.length; k++) out[k] = Math.max(Math.abs(a.d[k * 4] - b.d[k * 4]), Math.abs(a.d[k * 4 + 1] - b.d[k * 4 + 1]), Math.abs(a.d[k * 4 + 2] - b.d[k * 4 + 2])); return { w: a.w, h: a.h, d: out };
    },
    /** `n` real frames of play, one after the other as on a screen. */
    film(n, dt, each) { const g = game(), shots = []; for (let i = 0; i < n; i++) { T = at += dt * 1000; each?.(i); g.frame(at); T = null; shots.push(L.bytes()); } return shots; },
    /** Groups what is over `least` into patches of 8 pixels. One loud pixel is an edge, a patch full of them is a fault. */
    patches({ w, h, d }, least = 40, many = 6) { const S = 8, out = []; for (let y = 0; y + S <= h; y += S) for (let x = 0; x + S <= w; x += S) { let n = 0, sum = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const v = d[(y + j) * w + x + i]; if (v >= least) { n++; sum += v; } } if (n >= many) out.push({ x, y: h - y - S, n, v: Math.round(sum / n) }); } return out; },
    async image(url) { const i = new Image(); i.src = url; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0); return x.getImageData(0, 0, c.width, c.height); },
    /** The picture now, and where it differs from `was`: patches of 8 pixels whose average color has moved. An edge that lies half a pixel elsewhere does not count. */
    async compare(was) {
      L.draw(); const now = L.canvas(L.bytes()).toDataURL('image/webp', 0.9); if (!was) return { now, changed: null }; const a = await L.image(was), b = await L.image(now); if (a.width !== b.width || a.height !== b.height) return { now, changed: 1 };
      const S = 8, w = a.width, h = a.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); let n = 0, all = 0; x.putImageData(b, 0, 0); x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 0, w, h);
      for (let j = 0; j + S <= h; j += S) for (let i = 0; i + S <= w; i += S) { const m = [0, 0, 0]; for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) { const k = ((j + v) * w + i + u) * 4; for (let q = 0; q < 3; q++) m[q] += a.data[k + q] - b.data[k + q]; } all++; if (Math.max(...m.map(Math.abs)) / (S * S) > 8) { n++; x.fillStyle = 'rgba(255,60,40,.8)'; x.fillRect(i, j, S, S); } }
      return { now, changed: n / all, diff: n ? c.toDataURL() : null };
    },
    flicker() {
      const out = {}, add = (k, d) => { const patches = k === 'swap' ? L.patches(d, 40, 6) : L.patches(d, 12, 20); out[k] = { patches, map: L.gray(d).toDataURL() }; }; add('creep', L.creep()); add('shade', L.shade()); add('swap', L.swap());
      return out;
    },
    gray({ w, h, d }) { const q = new Uint8Array(w * h * 4); for (let k = 0; k < w * h; k++) q[k * 4] = q[k * 4 + 1] = q[k * 4 + 2] = d[k]; return L.canvas({ w, h, d: q }); },
  };
})();
