/* Runs inside the game's page, before the game does. Everything that would make two pictures of one scene differ is held still here:
   dice, the clock, and the frames themselves, which are only drawn when a scene asks for one. */
(() => {
  let seed = 7; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  let T = null; const real = performance.now.bind(performance); performance.now = () => T ?? real();
  window.hold = true; let open = 0; const seen = HTMLImageElement.prototype.decode; HTMLImageElement.prototype.decode = async function () { open++; try { return await seen.call(this); } finally { open--; } }; const get = window.fetch; window.fetch = async (...a) => { open++; try { return await get(...a); } finally { open--; } };
  /* What comes or goes after a long while by the clock on the wall would depend on how fast this computer is. */ const later = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => later(f, ms >= 20000 ? 2 ** 31 - 1 : ms, ...a);
  if (window.wordsOnly) for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'readPixels', 'texImage2D', 'texSubImage2D', 'generateMipmap']) WebGL2RenderingContext.prototype[k] = () => {}; /* Nobody looks at the world then, and it takes most of the time. */
  const wait = ms => new Promise(f => setTimeout(f, ms)), game = () => window.tow.game;
  let at = 100000;
  const L = window.looks = {
    /** Every scene starts from the same dice and the same moment. */
    reset(from = 7) { seed = from; at = 100000; const g = game(); g.last = 0; g.hud = g.slow = g.pathAt = 0; /* The clouds, where they were. */ g.scene.scene.traverse(o => [o.material].flat().forEach(m => m?.uniforms?.drift?.value.set(0, 0))); },
    /** `n` frames of the game, `dt` seconds each. Only the last one is drawn. It stops early when `each` says so. */
    run(n, dt = 0.05, each) { const g = game(), S = g.scene, draw = S.render; T = at; try { S.render = () => {}; for (let i = 0; i < n; i++) { T = at += dt * 1000; if (each?.(i)) break; g.frame(at); } } finally { delete S.render; if (S.render !== draw) S.render = draw; T = null; } L.draw(); },
    /** One more picture of just what is there. The lean levels redraw shadows on every other picture only; here it is on each. */
    draw(flying = false) { const g = game(); /* The world behind the words is not looked at. */ if (window.wordsOnly) return; /* What flies about is never twice the same. */ if (!flying) for (const o of [g.snow.powder?.mesh, g.snow.look?.crumbs.mesh, g.snow.on && g.scene.precip.root]) if (o) o.visible = false; const x = g.scene.gfx; x.beat = 9; x.still = 0; T = at; try { g.scene.render(); } finally { T = null; } },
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

    /* --- Words and buttons --- */
    /** A job with its start card still up. */
    async card(id) { const g = game(); g.opening.close(); g.waiting = ''; await g.start(id); await L.quiet(); L.reset(); L.run(12); },
    /** The menu, open at one of its pages. */
    menu(page) { document.getElementById('menu').click(); document.querySelector(`#tabs [data-tab="${page}"]`).click(); },
    /** What a player would trip over, in words: writing cut off, writing on writing, a button under something else or off the screen. `least` pixels may go by unnoticed. */
    misfits(least = 3) {
      const W = innerWidth, H = innerHeight, out = [], name = e => `${e.id ? `#${e.id}` : e.closest('[id]') ? `#${e.closest('[id]').id} ${e.tagName.toLowerCase()}` : e.tagName.toLowerCase()} "${(e.textContent.trim() || e.getAttribute('aria-label') || '').slice(0, 40)}"`;
      /* For words, also things that let a finger through count as lying on top. */ const free = document.createElement('style'); free.textContent = '* { pointer-events: auto !important; }'; document.head.append(free);
      try {
        const on = e => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }), /* What of a box is not scrolled or cut away by what holds it. */ seen = (e, r) => { let { left: x0, top: y0, right: x1, bottom: y1 } = r, cut = null; for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) { const c = getComputedStyle(q); if (c.overflowX === 'visible' && c.overflowY === 'visible') continue; const b = q.getBoundingClientRect(); if (x0 < b.left - least || x1 > b.right + least || y0 < b.top - least || y1 > b.bottom + least) cut = c; x0 = Math.max(x0, b.left); y0 = Math.max(y0, b.top); x1 = Math.min(x1, b.right); y1 = Math.min(y1, b.bottom); } return x1 - x0 < 2 || y1 - y0 < 2 ? null : { x0, y0, x1, y1, scrolls: !!cut && /auto|scroll/.test(cut.overflowX + cut.overflowY) }; };
        /** Does it hide what lies under it? */ const paints = q => { const c = getComputedStyle(q); return on(q) && (c.backgroundImage !== 'none' || !/, 0(\.[0-3]\d*)?\)$/.test(c.backgroundColor) && c.backgroundColor !== 'transparent'); };
        /** Is `e` what one sees there, or what a finger meets there? */ const top = (e, x, y, touch) => { for (const q of document.elementsFromPoint(x, y)) { if (e.contains(q) || q.contains(e)) return true; if (touch || paints(q)) return false; } return false; };
        const words = []; for (const e of document.body.querySelectorAll('*')) {
          if (e.closest('svg, script, style, select') || !on(e)) continue; const mine = [...e.childNodes].filter(n => n.nodeType === 3 && n.data.trim()); if (!mine.length) continue; const style = getComputedStyle(e);
          if (style.overflowX !== 'visible' && !/auto|scroll/.test(style.overflowX) && e.scrollWidth > e.clientWidth + least) out.push(`cut off: ${name(e)}`);
          for (const n of mine) { const q = document.createRange(); q.selectNodeContents(n); for (const r of q.getClientRects()) { const v = r.width > 1 && seen(e, r); if (!v) continue; if (!v.scrolls && (r.left < -least || r.right > W + least || r.top < -least || r.bottom > H + least)) out.push(`off the screen: ${name(e)}`); if (top(e, (v.x0 + v.x1) / 2, (v.y0 + v.y1) / 2)) words.push({ e, ...v }); } }
        }
        /* The box of a line is taller than its letters. */ const over = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > least && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > Math.min(a.y1 - a.y0, b.y1 - b.y0) * 0.35;
        for (const [i, a] of words.entries()) for (const b of words.slice(i + 1)) if (a.e !== b.e && !a.e.contains(b.e) && !b.e.contains(a.e) && over(a, b)) out.push(`on top of each other: ${name(a.e)} and ${name(b.e)}`);
        free.remove(); /* With a card up, what lies under it is meant to be covered. */ const card = [...document.querySelectorAll('#opening, #job, #meet, #result, #about, #erase, #sheet, #board')].filter(on).at(-1);
        for (const e of (card ?? document.body).querySelectorAll('button, input, select, .pad')) { if (!on(e) || e.disabled) continue; const r = e.getBoundingClientRect(), v = r.width > 1 && seen(e, r); if (!v) continue; if (!v.scrolls && (r.left < -least || r.top < -least || r.right > W + least || r.bottom > H + least)) out.push(`off the screen: ${name(e)}`); else { const x = (v.x0 + v.x1) / 2, y = (v.y0 + v.y1) / 2; if (!top(e, x, y, true) && !e.closest('label')) out.push(`covered: ${name(e)}`); } }
      } finally { free.remove(); } return [...new Set(out)];
    },
    /** Who says what is a matter of dice, and any change to the game throws them differently. So everybody says this. */
    sayTheSame() { for (const e of document.querySelectorAll('.said')) { const [i, b, t] = e.children; i.style.backgroundPosition = '0% 0%'; const job = document.createElement('small'); job.textContent = ', mechanic'; b.replaceChildren('Roz Delgado', job); t.textContent = 'The walls don\'t move. I say that because of last week.'; } },
    /** The same as `compare`, for a picture of the screen. */
    async screen(url, was) { const i = await L.image(url), c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d').putImageData(i, 0, 0); return L.differ(c.toDataURL('image/webp', 0.9), was); },

    /* --- People --- */
    /** Runs `n` frames in short stretches, and waits for whatever was sent for in between. */
    async calm(n = 24) { for (let i = 0; i < n; i += 4) { L.run(4); await L.quiet(); await wait(120); } },
    /** A job with its people. They are fetched the first time; the second time they all come at once and in the same order, whatever the line does. */
    async crew(id, how = {}) { const R = game().cast.ramp, all = async () => { for (let same = 0, n = -1; same < 8;) { await wait(100); same = R.names.length === n && !open ? same + 1 : 0; n = R.names.length; } }; await L.job(id, how); await all(); seed = 7; await L.job(id, how); await all(); if (!R.names.length) throw new Error(`${id}: nobody came`); L.reset(); await L.calm(); return R; },
    /** Close to somebody, from the front. */
    async face(who, far = 2.2) { const p = game().cast.ramp.who(who); if (!p) throw new Error(`${who} is not here: ${game().cast.ramp.names}`); const a = p.root.position, y = p.root.rotation.y, at = [a.x + Math.cos(y - 0.5) * far, a.y + 1.6, a.z - Math.sin(y - 0.5) * far], cam = game().scene.camera; L.look(at, [a.x, a.y + 1.3, a.z], 45); /* From here they get their fine shape and their full pictures. */ for (let i = 0; i < 3; i++) { game().cast.ramp.update(0, cam, cam.position); await wait(150); await L.quiet(); } L.draw(); },

    /** The student at the front desk, seen by somebody who stands before it. */
    async desk() { await L.foot({ x: -9, z: -18 }, Math.PI / 2); const g = game(), o = g.scene.airport.position, p = g.foot.lobby?.desk?.p ?? null; for (let i = 0; i < 20 && !g.foot.lobby?.desk?.there; i++) { await wait(200); L.run(1); } await L.quiet(); L.reset(); await L.calm(); L.look([o.x - 6.92 + Math.cos(2 - 0.2) * 2, o.y + 1.5, o.z - 16.7 - Math.sin(2 - 0.2) * 2], [o.x - 6.92, o.y + 1.1, o.z - 16.7], 45); },
    /** Passengers on the steps of the 737 and on their way over. The steps come and the doors open without the rest of the turnaround. */
    async passengers() { await L.job('turnaround'); const t = game().turn, c = t.cabin, cam = game().scene.camera; await c.ready; await L.quiet(); for (let i = 0; i < 700; i++) c.update(0.05, Math.min(1, i / 1400), 0, true); if (!c.walkers.length) throw new Error('nobody got off'); const at = c.steps.position, y = c.steps.rotation.y, u = [Math.cos(y), -Math.sin(y)], n = [Math.sin(y), Math.cos(y)], to = (f, s, h) => [at.x + u[0] * f + n[0] * s, h, at.z + u[1] * f + n[1] * s]; for (let i = 0; i < 2; i++) { L.look(to(11, 7, 2.6), to(4, 0, 1.4)); c.view(cam, 0.05); } L.draw(); },
    /** The page where one meets everybody, at this one. */
    async meet(who) { const g = game(), G = g.cast; await L.job('shift-c208'); document.getElementById('people').click(); for (let i = 0; i < 12 && G.guest !== who; i++) { document.getElementById('meetnext').click(); await wait(50); } for (let i = 0; i < 100 && G.ramp.guest?.name !== who; i++) await wait(100); if (G.ramp.guest?.name !== who) throw new Error(`${who} did not come`); await L.quiet(); L.reset(); L.run(2); g.scene.cut(); await L.calm(); },

    /* --- Snow in the air --- */
    /** What flies about, by name. `draw` leaves it out. */
    air: { blade: g => [g.snow.powder?.mesh, g.snow.look?.crumbs.mesh], sky: g => [g.scene.precip.root] },
    /** No two flakes fall alike, so pictures of them can't be compared. Their effect can: each moment is drawn with and without them. Gives how much of the picture they change (percent), by how much they brighten it (0 to 255, below 0 is darker), and where their middle is (percent from the left and from the bottom). `on` keeps the game going in between. */
    flying(what, on, moments = 6) {
      const g = game(), all = L.air[what](g).filter(Boolean), sum = { share: 0, light: 0, x: 0, y: 0 }; let n = 0, first = null; if (!all.length) throw new Error(`nothing flies: ${what}`);
      for (let m = 0; m < moments; m++) { L.run(6, 0.05, on); const a = L.bytes(); for (const o of all) o.visible = true; L.draw(true); const b = L.bytes(); first = m === moments >> 1 ? L.canvas(b).toDataURL('image/webp', 0.9) : first; L.draw();
        for (let k = 0; k < a.w * a.h; k++) { let d = 0; for (let c = 0; c < 3; c++) d += b.d[k * 4 + c] - a.d[k * 4 + c]; d /= 3; if (Math.abs(d) < 4) continue; n++; sum.light += d; sum.x += k % a.w / a.w; sum.y += Math.floor(k / a.w) / a.h; } sum.share += a.w * a.h; }
      const r = v => Math.round(v * 10) / 10; return { now: first, air: { share: r(n / sum.share * 100), light: r(sum.light / (n || 1)), x: r(sum.x / (n || 1) * 100), y: r(sum.y / (n || 1) * 100) } };
    },
    /** Straight on with the blade down. */ plowing: () => { game().pad.drive = 1; game().pad.steer = 0; },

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
      L.draw(); return L.differ(L.canvas(L.bytes()).toDataURL('image/webp', 0.9), was);
    },
    async differ(now, was) {
      if (!was) return { now, changed: null }; const a = await L.image(was), b = await L.image(now); if (a.width !== b.width || a.height !== b.height) return { now, changed: 1 };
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
