// Open the built website in Chrome and check that the game and its post render.
// Usage: node scripts/check-site.mjs siteDir shotsDir   (CHROME sets the browser)
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const [site, shots] = process.argv.slice(2);
if (!site || !shots) throw new Error('Usage: node scripts/check-site.mjs siteDir shotsDir');
mkdirSync(shots, { recursive: true });

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.ico': 'image/x-icon' };
const server = createServer((req, res) => {
  try {
    let file = join(site, normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (statSync(file).isDirectory()) file = join(file, 'index.html');
    const body = readFileSync(file);
    res.setHeader('content-type', types[extname(file)] ?? 'application/octet-stream');
    res.end(body);
  } catch { res.statusCode = 404; res.end('Not found'); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const base = `http://127.0.0.1:${server.address().port}`;

const failures = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failures.push(what); };

// The game loads some parts only when they are needed, so a missing one would not show at the start.
const folder = join(site, 'tarmac-stack'), files = readdirSync(folder).filter(f => f.endsWith('.js')), named = new Set(), builds = JSON.parse(readFileSync(join(folder, 'builds.json'), 'utf8'));
for (const f of files) for (const [part] of readFileSync(join(folder, f), 'utf8').matchAll(/part-[\w-]+\.js/g)) named.add(part);
check([...named].every(f => files.includes(f)), `every part of the game is there (${named.size})`);
check(files.every(f => ['sw.js', 'sounds.js'].includes(f) || builds.flat().includes(f)) && builds.flat().every(f => files.includes(f)), `the files are those of the last ${builds.length} builds, no more and no less`);
check(readFileSync(join(folder, 'index.html'), 'utf8').includes(`src="${builds[0][0]}"`), 'the page loads the newest build');

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});
async function open(path, size, wait) {
  const context = await browser.newContext(size);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.url().startsWith(base) && r.status() >= 400) errors.push(`${r.status()} ${r.url()}`); });
  await page.goto(base + path, { waitUntil: 'load' });
  if (wait) await page.waitForFunction(wait, null, { timeout: 120000 });
  return { page, context, errors };
}

// How many different colours the 3D view shows. A blank or failed view has one or two.
const colours = page => page.evaluate(() => new Promise(done => {
  const { scene } = window.tow.game, view = document.getElementById('view');
  requestAnimationFrame(() => {
    scene.render();
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.drawImage(view, 0, 0, 64, 64);
    const d = g.getImageData(0, 0, 64, 64).data, seen = new Set();
    for (let i = 0; i < d.length; i += 4) seen.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | d[i + 2] >> 3);
    done(seen.size);
  });
}));

try {
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const desktop = { viewport: { width: 1280, height: 800 } };
  for (const [name, size] of Object.entries({ phone, desktop })) {
    const { page, context, errors } = await open('/tarmac-stack/', size, () => window.tow && !document.getElementById('load'));
    const n = await colours(page);
    check(n > 40, `game draws the ramp on ${name} (${n} colours)`);
    await page.locator('#play').waitFor({ timeout: 60000 });
    await page.screenshot({ path: join(shots, `opening-${name}.png`), timeout: 120000 });
    await page.locator('#play').click({ timeout: 60000 });
    const playing = page.waitForFunction(() => ['opening', 'job'].every(id => document.getElementById(id).hidden) && document.getElementById('getup').checkVisibility(), null, { timeout: 120000 });
    check(await playing.then(() => true, () => false), `Play opens the first job on ${name}`);
    if (size.hasTouch) check(await page.locator('#steer').isVisible() && await page.locator('#drive').isVisible(), `steering and drive lever show on ${name}`);
    const fault = await page.locator('#fault').isHidden() ? '' : await page.locator('#faultd').inputValue();
    check(!fault, `no error card on ${name} ${fault}`);
    await page.screenshot({ path: join(shots, `game-${name}.png`), timeout: 120000 });
    await page.locator('#getup').click({ timeout: 60000 });
    await page.waitForFunction(() => window.tow.game.foot.active, null, { timeout: 60000 });
    // The driver climbs off first. Without a graphics card that takes a minute, so tap to skip it, as a player can.
    const walking = page.waitForFunction(() => { document.getElementById('climb')?.dispatchEvent(new PointerEvent('pointerdown')); return document.getElementById('walk')?.checkVisibility(); }, null, { timeout: 120000 });
    check(await walking.then(() => true, () => false), `Get up loads the walk on ${name}`);
    check(errors.length === 0, `no page errors on ${name} ${errors.join('; ')}`);
    await context.close();
  }

  const { page, context, errors } = await open('/posts/tarmac-stack/', phone);
  check(await page.locator('h1', { hasText: 'Tarmac Stack' }).count() > 0, 'post has its title');
  check(await page.locator('article a[href="/tarmac-stack/"], .content a[href="/tarmac-stack/"]').count() > 0, 'post links to the game');
  const image = page.locator('.content img').first();
  await image.scrollIntoViewIfNeeded();
  check(await image.evaluate(async i => { i.loading = 'eager'; if (i.dataset.src) i.src = i.dataset.src; await i.decode(); return i.naturalWidth > 0; }), 'post picture loads');
  await page.screenshot({ path: join(shots, 'post-phone.png') });
  check(errors.length === 0, `no page errors on the post ${errors.join('; ')}`);
  await page.goto(`${base}/`);
  check(await page.locator('a[href="/posts/tarmac-stack/"]').count() > 0, 'home page lists the post');
  await context.close();
} finally {
  await browser.close();
  server.close();
}
if (failures.length) { console.error(`\n${failures.length} check(s) failed`); process.exit(1); }
