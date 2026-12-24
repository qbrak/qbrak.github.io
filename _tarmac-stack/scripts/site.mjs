// Copy the built game to ../tarmac-stack, the folder the website publishes. Usage: npm run site [outDir]
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const out = process.argv[2] ?? '../tarmac-stack';
mkdirSync(out, { recursive: true });
cpSync('dist/game.js', `${out}/game.js`);

const swap = (html, from, to) => { if (!html.includes(from)) throw new Error(`public/index.html no longer contains ${from}`); return html.replace(from, () => to); };
let html = readFileSync('dist/index.html', 'utf8');
html = swap(html, '<meta name="claude:search"', '<link rel="icon" href="/assets/img/favicons/favicon.ico"><meta name="description"');
html = swap(html, '</body>', '<script>navigator.serviceWorker?.register("sw.js").catch(() => {})</script>\n</body>');
writeFileSync(`${out}/index.html`, html);

// The blog's service worker keeps the first copy of every file it sees, so returning players would stay on an old game.
// This one covers only the game's folder and has no fetch handler, so the game always comes from the network.
writeFileSync(`${out}/sw.js`, "self.addEventListener('install', () => self.skipWaiting());\n");
