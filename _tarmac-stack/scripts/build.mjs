import { build, context } from 'esbuild'; import { cpSync, mkdirSync } from 'node:fs';
mkdirSync('dist', { recursive: true }); cpSync('public', 'dist', { recursive: true });
const o = { entryPoints: { game: 'src/game/main.ts' }, bundle: true, minify: true, keepNames: true, format: 'esm', target: 'es2022', outdir: 'dist', legalComments: 'inline', define: { BUILD: JSON.stringify(new Date().toISOString().slice(0, 16).replace('T', ' ')) }, logLevel: 'info' };
if (process.argv.includes('--serve')) { const c = await context(o); await c.watch(); const s = await c.serve({ servedir: 'dist', port: 5173 }); console.log(`http://localhost:${s.port}`); } else await build(o);
