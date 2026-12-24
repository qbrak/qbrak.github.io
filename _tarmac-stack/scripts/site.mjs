// Copy the built game to ../tarmac-stack, the folder the website publishes. Usage: npm run site [outDir]
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
const out = process.argv[2] ?? '../tarmac-stack';
mkdirSync(out, { recursive: true });
// Parts have their content in the name, so the ones from the last build have to go.
for (const f of readdirSync(out)) if (/^part-.*\.js$/.test(f)) rmSync(`${out}/${f}`);
cpSync('dist', out, { recursive: true });

const swap = (html, from, to) => { if (!html.includes(from)) throw new Error(`public/index.html no longer contains ${from}`); return html.replace(from, () => to); };
// Browsers keep files for ten minutes. The hash makes a new page ask for the game.js it was built with. The build time is left out of it.
const game = readFileSync('dist/game.js', 'utf8').replace(/version 20[\d-]+ [\d:]+/, 'version');
const hash = createHash('sha256').update(game).digest('hex').slice(0, 10);
let html = readFileSync('dist/index.html', 'utf8');
html = swap(html, 'src="game.js"', `src="game.js?v=${hash}"`);
html = swap(html, '<meta name="claude:search"', '<link rel="icon" href="/assets/img/favicons/favicon.ico"><meta name="description"');
html = swap(html, '</body>', '<script>navigator.serviceWorker?.register("sw.js").catch(() => {})</script>\n</body>');
writeFileSync(`${out}/index.html`, html);

// The blog's service worker keeps the first copy of every file it sees, so returning players would stay on an old game.
// This one covers only the game's folder and has no fetch handler, so the game always comes from the network.
writeFileSync(`${out}/sw.js`, "self.addEventListener('install', () => self.skipWaiting());\n");
