/* Builds the bare snow page into one file: node scripts/snow-bench.mjs [out.html]. Not minified, so the page stays readable. */
import { build } from 'esbuild'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { dirname } from 'node:path';
const out = process.argv[2] ?? '.tmp/snow-bench/index.html', made = await build({ entryPoints: ['src/snowpack/bench/bench.ts'], bundle: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none' });
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, readFileSync('src/snowpack/bench/bench.html', 'utf8').replace('/*SCRIPT*/', () => made.outputFiles[0].text.replaceAll('</script', '<\\/script'))); console.log(out);
