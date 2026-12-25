// Copy the built game to ../tarmac-stack, the folder the website publishes. Usage: npm run site [outDir]
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const out = process.argv[2] ?? '../tarmac-stack', KEEP = 4;
mkdirSync(out, { recursive: true });

const swap = (html, from, to) => { if (!html.includes(from)) throw new Error(`public/index.html no longer contains ${from}`); return html.replace(from, () => to); };
// Every file but the page has its content in its name, so an old page never meets a new file. The build time is left out of the name.
const game = readFileSync('dist/game.js', 'utf8'), hash = createHash('sha256').update(game.replace(/version 20[\d-]+ [\d:]+/, 'version')).digest('hex').slice(0, 10), main = `game-${hash}.js`;
const parts = readdirSync('dist').filter(f => /^(part|sounds)-.*\.js$/.test(f)).sort();
for (const f of parts) if (/["']\.\/game\.js/.test(readFileSync(`dist/${f}`, 'utf8'))) throw new Error(`${f} loads game.js, which gets another name here`);

// Pages opened before a release still ask for the files of their own build, so the last few builds stay. What counts is what is live
// (origin/main), not what was built here in between, and so the same source always gives the same folder.
const live = (...a) => execFileSync('git', a, { maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
let before = [], from = null;
if (!process.env.CI) try { execFileSync('git', ['fetch', '-q', 'origin', 'main'], { stdio: 'ignore', timeout: 30000 }); } catch { console.warn('Could not fetch origin/main: the builds kept are those of the main branch last seen here.'); }
for (const ref of ['origin/main', 'HEAD']) try { const names = live('ls-tree', '--full-tree', '--name-only', `${ref}:tarmac-stack`).toString().split('\n'); before = names.includes('builds.json') ? JSON.parse(live('show', `${ref}:tarmac-stack/builds.json`)) : [names.filter(f => /^(game|part-.*)\.js$/.test(f))]; from = ref; break; } catch { /* no such branch or folder */ }
const now = [main, ...parts], builds = [now, ...before.filter(b => b.join() !== now.join())].slice(0, KEEP), keep = new Set(builds.flat());
for (const f of readdirSync(out)) if (/^(game|part-|sounds-).*\.js$/.test(f) && !keep.has(f)) rmSync(`${out}/${f}`);
cpSync('dist', out, { recursive: true, filter: f => !/[\\/](game\.js|index\.html)$/.test(f) });
writeFileSync(`${out}/${main}`, game);
for (const f of keep) if (!now.includes(f)) writeFileSync(`${out}/${f}`, live('show', `${from}:tarmac-stack/${f}`));
writeFileSync(`${out}/builds.json`, `${JSON.stringify(builds, null, 1)}\n`);

let html = readFileSync('dist/index.html', 'utf8');
html = swap(html, 'src="game.js"', `src="${main}"`);
html = swap(html, 'href="screens.css"', `href="screens.css?${createHash('sha256').update(readFileSync('dist/screens.css')).digest('hex').slice(0, 10)}"`);
html = swap(html, '<meta name="claude:search"', '<link rel="icon" href="/assets/img/favicons/favicon.ico"><meta name="description"');
// The blog's service worker keeps every file it sees, so a visitor who comes from the blog has a copy of the game that nothing uses.
html = swap(html, '</body>', `<script>navigator.serviceWorker?.register("sw.js").catch(() => {});
addEventListener("load", async () => { try { for (const k of await caches.keys()) { const c = await caches.open(k); for (const r of await c.keys()) if (new URL(r.url).pathname.startsWith("/tarmac-stack/")) await c.delete(r); } } catch {} })</script>\n</body>`);
writeFileSync(`${out}/index.html`, html);

// The blog's service worker keeps the first copy of every file it sees, so returning players would stay on an old game.
// This one covers only the game's folder and has no fetch handler, so the game always comes from the network. It takes over the open page too.
writeFileSync(`${out}/sw.js`, "self.addEventListener('install', () => self.skipWaiting());\nself.addEventListener('activate', e => e.waitUntil(self.clients.claim()));\n");
