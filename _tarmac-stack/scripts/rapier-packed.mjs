/**
 * The physics library comes with its machine code written out as 4.1 MB of text inside the script. This plugin takes it out, squeezes it
 * and puts it in a part of its own: 1.6 MB, about 0.4 MB less to fetch, and a new version of the game does not fetch it again.
 */
import { readFile } from 'node:fs/promises'; import { gzipSync } from 'node:zlib';
const CODE = /(\w+)\.toByteArray\("([A-Za-z0-9+/=]{1000000,})"\)\.buffer/;
export const rapierPacked = {
  name: 'rapier-packed',
  setup(b) {
    let data = null;
    b.onLoad({ filter: /rapier3d-compat[\\/]dist[\\/]rapier\.mjs$/ }, async ({ path }) => {
      const s = await readFile(path, 'utf8'), m = CODE.exec(s); if (!m) throw new Error('This version of Rapier keeps its machine code somewhere else: look at scripts/rapier-packed.mjs.');
      data = gzipSync(Buffer.from(m[2], 'base64'), { level: 9 }).toString('base64');
      /* Fetched at once, not first when the game asks for it. The library already waits for a promise here. */
      return { contents: `const packed = import('rapier-code'); packed.catch(() => {});\n${s.slice(0, m.index)}packed.then(q => q.code())${s.slice(m.index + m[0].length)}`, loader: 'js' };
    });
    b.onResolve({ filter: /^rapier-code$/ }, () => ({ path: 'rapier-code', namespace: 'packed' }));
    b.onLoad({ filter: /.*/, namespace: 'packed' }, () => ({ resolveDir: process.cwd(), loader: 'js', contents: `const DATA = '${data}';
export async function code() {
  const s = atob(DATA), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  if (typeof DecompressionStream === 'function') try { return await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); } catch { /* the slower way below */ }
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js'); const o = gunzipSync(a); return o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength);
}` }));
  },
};
