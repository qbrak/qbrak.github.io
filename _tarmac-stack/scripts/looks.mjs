/* Looks at the built game the way a player would: draws fixed scenes and compares each with the picture kept in test/looks, then looks for flicker.
     npm run looks                       all scenes
     npm run looks -- hangar plow        only scenes with that in their name
     npm run looks -- --accept hangar-from-above,plow-blizzard    these changed on purpose: keep the new ones. The others are still compared. `all` takes every one.
     npm run looks -- --accept all --accept-flicker    also accept more flicker than before. Only with a reason.
     npm run looks -- --dist other/dist --out folder     another build */
import { chromium } from 'playwright-core'; import { createServer } from 'node:http'; import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { SCENES } from './looks/scenes.mjs';
const args0 = process.argv.slice(2), args = args0.filter(a => a !== '--accept-flicker'), take = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; }, dist = take('--dist', 'dist'), out = take('--out', 'looks'), kept = take('--kept', 'test/looks'), accept = (take('--accept', '') || '').split(',').filter(Boolean), still = args.includes('--still') && args.splice(args.indexOf('--still'), 1).length > 0;
const wanted = SCENES.filter(s => !args.length || args.some(a => s.name.includes(a))); if (!wanted.length) throw new Error('No scene has that name');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true }); mkdirSync(kept, { recursive: true });
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp', json: 'application/json' }, srv = createServer((q, r) => { try { const f = q.url === '/' ? '/index.html' : q.url, b = readFileSync(dist + f); r.setHeader('content-type', types[f.split('.').pop()] ?? 'application/octet-stream'); r.end(b); } catch { r.statusCode = 404; r.end(); } }).listen(0, '127.0.0.1'); await new Promise(f => srv.once('listening', f));
const SIZE = { phone: [390, 844], side: [844, 390], desk: [960, 600] }, keep = (f, url) => writeFileSync(f, Buffer.from(url.split(',')[1], 'base64')), rows = [];
const queue = wanted.map(s => s).sort((a, b) => (b.screen === 'desk') - (a.screen === 'desk')); /* The slowest first. */
async function browse() {
  const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
    for (let s; (s = queue.shift());) {
    const { screen } = s, [width, height] = SIZE[screen], began = Date.now(), row = { name: s.name, screen }; rows.push(row); /* A page of its own, so that no scene leaves anything behind for the next. */ const c = await b.newContext({ viewport: { width, height }, hasTouch: screen !== 'desk', isMobile: screen !== 'desk', deviceScaleFactor: 1 }), p = await c.newPage(), errors = []; p.setDefaultTimeout(120000); p.on('pageerror', e => errors.push(e.message)); try {
      await p.route(/\/(people|crowd)\//, r => r.abort()); /* People come when they have been fetched, which is never the same moment twice. */ await p.addInitScript({ path: new URL('./looks/page.js', import.meta.url).pathname }); await p.goto(`http://127.0.0.1:${srv.address().port}/`); await p.waitForFunction(() => window.tow && !document.getElementById('load'));
      await p.evaluate(s.set); const old = `${kept}/${s.name}.webp`, was = existsSync(old) ? `data:image/webp;base64,${readFileSync(old).toString('base64')}` : null; row.known = !!was;
      const r = await p.evaluate(was => looks.compare(was), was); keep(`${out}/${s.name}.webp`, r.now); if (r.diff) { keep(`${out}/${s.name}-changed.png`, r.diff); keep(`${out}/${s.name}-before.webp`, was); } row.changed = r.changed; row.drew = Date.now() - began;
      if (!still) { const f = await p.evaluate(() => looks.flicker()); row.flicker = {}; for (const [k, v] of Object.entries(f)) { row.flicker[k] = v.patches; keep(`${out}/${s.name}-${k}.png`, v.map); } }
    } catch (e) { row.error = e.message.split('\n')[0]; } row.error ??= errors.splice(0).join('; ') || undefined; row.took = Date.now() - began; await c.close(); process.stdout.write('.');
  } await b.close();
}
await Promise.all(Array.from({ length: Math.min(3, wanted.length) }, browse)); srv.close();

/* --- What it means --- */
const NOTE = `${kept}/flicker.json`, before = existsSync(NOTE) ? JSON.parse(readFileSync(NOTE, 'utf8')) : {}, WHAT = { creep: 'moving the camera by a hair', shade: 'sliding the grid of the shadows', swap: 'drawing things in another order' }, all = accept.includes('all'), quieter = args0.includes('--accept-flicker'), told = { ...before };
/** Fine lines always shimmer a little. A scene may do that as much as when it was accepted, and a little over. */ const most = n => Math.round(n * 1.4 + 12);
let bad = 0; rows.sort((a, b) => SCENES.findIndex(s => s.name === a.name) - SCENES.findIndex(s => s.name === b.name)); for (const r of rows) {
  const ok = all || accept.includes(r.name), say = [], fail = t => { bad++; say.push(t); }; if (r.error) fail(`broke: ${r.error}`); else {
    const moved = !r.known || r.changed > 0.0005; if (!r.known) ok ? say.push('new, kept') : fail(`no picture kept yet: look at ${out}/${r.name}.webp, then --accept ${r.name}`); else if (moved) ok ? say.push(`${(r.changed * 100).toFixed(2)}% changed, kept`) : fail(`${(r.changed * 100).toFixed(2)}% of the picture changed`);
    if (r.flicker) { const n = Object.fromEntries(Object.entries(r.flicker).map(([k, v]) => [k, v.length])), was = before[r.name]; let worse = false; for (const k in n) if (was && n[k] > most(was[k] ?? 0)) { worse = true; if (!quieter) fail(`flickers when ${WHAT[k]}: ${n[k]} patches, was ${was[k] ?? 0} (white in ${out}/${r.name}-${k}.png)`); } if (ok && (!worse || quieter)) told[r.name] = n; }
    if (ok && moved) copyFileSync(`${out}/${r.name}.webp`, `${kept}/${r.name}.webp`);
  } r.say = say.join('; ') || 'as before'; console.log(`${say.length && !ok ? 'LOOK' : 'ok  '} ${r.name}: ${r.say}`);
}
if (accept.length) writeFileSync(NOTE, `${JSON.stringify(Object.fromEntries(SCENES.filter(s => told[s.name]).map(s => [s.name, told[s.name]])), null, 1)}\n`);
writeFileSync(`${out}/index.html`, `<!doctype html><meta charset="utf-8"><title>What changed</title><style>body{font:15px system-ui;margin:20px;background:#16181b;color:#eee}img{max-height:420px;max-width:32%;margin:4px}h2{margin:28px 0 4px}</style><h1>Before, now, and where they differ</h1>${rows.filter(r => r.say !== 'as before').map(r => `<h2>${r.name}</h2><p>${r.say.replace(/</g, '&lt;')}</p>${['-before.webp', '.webp', '-changed.png'].filter(x => existsSync(`${out}/${r.name}${x}`)).map(x => `<img src="${r.name}${x}">`).join('')}`).join('')}`);
console.log(bad ? `\n${bad} to look at: open ${out}/index.html. Changed on purpose? npm run looks -- --accept name,name` : `\nAll ${rows.length} scenes are fine.`); process.exitCode = bad ? 1 : 0;
