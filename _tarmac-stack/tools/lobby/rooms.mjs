// Takes the flat pictures of the lobby and the line room that the main building's windows show, and writes src/render/rooms-picture.ts.
// Needs the lobby (src/lobby). Run after tools/lobby/bake.ts:   npm run build && node tools/lobby/rooms.mjs [path of a Chrome]   and build again.
import { build } from 'esbuild'; import { chromium } from 'playwright-core'; import { createServer } from 'node:http'; import { readFileSync, writeFileSync } from 'node:fs';
// The list of pictures to take, as a script for the page.
const list = (await build({ stdin: { contents: "export { ROOMS, SLICES } from './src/render/rooms.ts'; export { OrthographicCamera as Ortho, Vector3 as Vec } from 'three';", resolveDir: '.', loader: 'ts' }, bundle: true, write: false, format: 'iife', globalName: 'ROOMLIST', logLevel: 'error' })).outputFiles[0].text;
const srv = createServer((q, r) => { try { r.setHeader('content-type', q.url === '/' ? 'text/html' : 'text/javascript'); r.end(q.url === '/' ? readFileSync('dist/index.html', 'utf8') : readFileSync('dist' + q.url)); } catch { r.statusCode = 404; r.end(); } }).listen(5304);
const b = await chromium.launch({ executablePath: process.argv[2] ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] }), p = await b.newPage({ viewport: { width: 1440, height: 700 } }); p.on('pageerror', e => console.log(e.message)); await p.addInitScript(() => { window.hold = true; }); await p.goto('http://localhost:5304/'); await p.waitForFunction(() => window.tow && !document.getElementById('load'), null, { timeout: 60000 }); await p.addScriptTag({ content: `${list};window.ROOMLIST=ROOMLIST` });
// Walk up to the main building and in, so that the inside is there.
await p.evaluate(async () => { const g = window.tow.game; document.querySelector('#job button.go')?.click(); await new Promise(f => setTimeout(f, 1500)); window.T = performance.now() + 1000; window.step = n => { g.scene.render = () => {}; for (let i = 0; i < n; i++) g.frame(window.T += 33); delete g.scene.render; }; window.step(40); await g.foot.start(); g.foot.walk.place({ x: -12.5, z: -13.4 }, 0.3); });
for (let i = 0; i < 40 && !(await p.evaluate(() => { window.step(4); document.querySelector('#walk .act')?.click(); window.step(110); return !!window.tow.game.foot.walk.room; })); i++) await p.waitForTimeout(500);
const made = await p.evaluate(() => {
  const g = window.tow.game, { ROOMS, SLICES, Ortho, Vec } = window.ROOMLIST, room = g.foot.walk.room, s = g.scene, r = s.renderer, cut = (a, n) => a.reduce((v, q, i) => v + q * n[i], 0), size = SLICES.map(q => { const R = ROOMS[q.room], d = R.hi.map((h, i) => h - R.lo[i]), up = q.up.map(Math.abs), side = q.look.map((v, i) => (v || q.up[i] ? 0 : 1)); return [Math.round(cut(d, side) * q.rate), Math.round(cut(d, up) * q.rate)]; });
  // Shelves, tallest first.
  const PAD = 4, wide = Math.max(...size.map(q => q[0])) + PAD, at = []; let x = 0, y = 0, tall = 0; for (const i of size.map((_, i) => i).sort((a, c) => size[c][1] - size[a][1])) { const [w, h] = size[i]; if (x + w > wide) { x = 0; y += tall + PAD; tall = 0; } at[i] = [x, y, w, h]; x += w + PAD; tall = Math.max(tall, h); }
  const w = Math.ceil(wide / 4) * 4, h = Math.ceil((y + tall) / 4) * 4, out = {}; r.setPixelRatio(1); const el = r.domElement, tmp = document.createElement('canvas'), tx = tmp.getContext('2d', { willReadFrequently: true });
  for (const look of ['day', 'sunset']) {
    g.weather.auto = false; g.weather.rate = 0; g.weather.time(look === 'day' ? 10.3 : 21.5); g.foot.walk.place({ x: -5, z: -19.4 }, 0); window.step(30); const root = room.mesh.root; g.frame(window.T += 33); const o = s.airport.position, sheet = document.createElement('canvas'); sheet.width = w; sheet.height = h; const sx = sheet.getContext('2d');
    SLICES.forEach((q, i) => {
      const [W, H] = size[i], R = ROOMS[q.room], mid = R.lo.map((l, k) => (l + R.hi[k]) / 2), axis = q.look.findIndex(v => v), c = new Ortho(-W / 2 / q.rate, W / 2 / q.rate, H / 2 / q.rate, -H / 2 / q.rate, 0, Math.abs(q.far - q.near)); mid[axis] = q.near; c.up.set(...q.up); c.position.set(mid[0] + o.x, mid[1] + o.y, mid[2] + o.z); c.lookAt(c.position.x + q.look[0], c.position.y + q.look[1], c.position.z + q.look[2]); c.updateMatrixWorld();
      room.mesh.update(0, new Vec(...mid.map((v, k) => v - q.look[k] * 60))); // Behind these there is nothing: outside in the west windows, and the walls, floor or beams of the part that is not a box.
      const blank = i === 4 ? (look === 'day' ? 0xb9c8d4 : 0xb98a94) : i === 3 ? 0x1c100d : i === 2 ? 0x55402b : look === 'day' ? 0x8f7b4f : 0x9c7a45, shot = colour => { r.setSize(W, H, false); r.setRenderTarget(null); r.setClearColor(colour, 1); r.clear(); r.render(root, c); tmp.width = W; tmp.height = H; tx.drawImage(el, 0, 0); return tx.getImageData(0, 0, W, H); };
      const a = shot(q.front ? 0x000000 : blank); if (q.front) { const z = shot(0xffffff); for (let k = 0; k < a.data.length; k += 4) { const A = Math.max(0, Math.min(255, 255 - (z.data[k + 1] - a.data[k + 1]))); a.data[k + 3] = A; for (let j = 0; j < 3; j++) a.data[k + j] = A ? Math.min(255, a.data[k + j] * 255 / A) : 0; } }
      sx.putImageData(a, at[i][0], at[i][1]);
    }); out[look] = sheet.toDataURL('image/webp', 0.86);
  }
  // The shader counts v upwards.
  return { ...out, w, h, at: at.map(([x, y, W, H]) => [x, h - y - H, W, H]) };
});
if (!made.day.startsWith('data:image/webp')) throw new Error('This browser cannot write WebP');
writeFileSync('src/render/rooms-picture.ts', `/** Taken by tools/lobby/rooms.mjs. Do not edit. \`at\` is x, y from the bottom left, width and height of every slice. */\nexport const SHEET = { w: ${made.w}, h: ${made.h}, at: ${JSON.stringify(made.at)} };\nexport const DAY = '${made.day}';\nexport const SUNSET = '${made.sunset}';\n`);
console.log(`${made.w} by ${made.h}, ${((made.day.length + made.sunset.length) / 1000).toFixed(0)} kB`); await b.close(); srv.close(); if (process.env.SHEET) for (const k of ['day', 'sunset']) writeFileSync(`${process.env.SHEET}-${k}.webp`, Buffer.from(made[k].split(',')[1], 'base64'));
