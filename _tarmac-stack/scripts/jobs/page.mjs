// Opens the built prototype in Chrome at a given size, stepping its clock by hand. Usage: import { open, done } from './shots.mjs'
import { chromium } from 'playwright-core'; import { createServer } from 'node:http'; import { readFileSync } from 'node:fs';
const root = process.env.ROOT ?? 'dist', types = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', json: 'application/json' };
const srv = createServer((q, r) => { const f = q.url === '/' ? '/index.html' : q.url; try { r.setHeader('content-type', types[f.split('.').pop()] ?? 'text/plain'); r.end(readFileSync(root + f)); } catch { r.statusCode = 404; r.end(); } }).listen(0); const port = srv.address().port;
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
export const open = async (w = 390, h = 844, touch = true) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 }), p = await c.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_|Failed to load/.test(m.text())) console.log('CONSOLE', m.text()); });
  await p.route(u => u.hostname !== 'localhost', r => r.abort()); await p.goto(`http://localhost:${port}/`); await p.waitForFunction(() => window.tow && !document.getElementById('load'), null, { timeout: 60000 });
  // Hold the page's own loop and step the game: go(seconds) runs without drawing, then draws once.
  await p.evaluate(() => { window.hold = true; window.go = (s, dt = 1 / 20, draw = true) => { const g = window.tow.game, r = g.scene.render; g.scene.render = () => {}; window.T ??= performance.now() + 50; for (let i = 0; i < s / dt; i++) g.frame(window.T += dt * 1000); g.scene.render = r; if (draw) g.frame(window.T += 1); }; }); return p;
};
export const done = async () => { await b.close(); srv.close(); };
