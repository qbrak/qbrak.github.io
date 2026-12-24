// Contact sheet of planes. Usage: node scripts/planes.mjs out.jpg id,id view,view [width] [height] [json options]
import { build } from 'esbuild'; import { mkdirSync, writeFileSync } from 'node:fs'; import { chromium } from 'playwright-core';
const [out, ids, views = 'pov,nose', W = '640', H = '420', opt = '{}'] = process.argv.slice(2), exe = process.env.CHROME ?? '/usr/bin/google-chrome'; mkdirSync('.tmp', { recursive: true });
const js = (await build({ entryPoints: ['preview/planes.ts'], bundle: true, format: 'iife', write: false, logLevel: 'error' })).outputFiles[0].text;
const b = await chromium.launch({ executablePath: exe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] }), p = await b.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
await p.setContent('<canvas></canvas>'); await p.addScriptTag({ content: js }); await p.waitForFunction(() => window.ready, null, { timeout: 8000 });
const [w, h] = [+W, +H], list = ids.split(','), vs = views.split(',');
const url = await p.evaluate(async ({ list, vs, w, h, opt }) => { const s = document.createElement('canvas'); s.width = w * vs.length; s.height = h * list.length; const g = s.getContext('2d'), log = []; for (const [i, id] of list.entries()) for (const [j, v] of vs.entries()) { const n = await window.show(id, v, w, h, opt); g.drawImage(document.querySelector('canvas'), j * w, i * h); g.font = '600 15px sans-serif'; g.fillStyle = '#000'; g.fillText(`${id} ${v}`, j * w + 8, i * h + 18); if (!j) log.push(`${id} draws ${n.calls} triangles ${n.triangles}`); } return [s.toDataURL('image/jpeg', 0.88), log]; }, { list, vs, w, h, opt: JSON.parse(opt) });
writeFileSync(out, Buffer.from(url[0].split(',')[1], 'base64')); console.log(url[1].join('\n')); await b.close();
