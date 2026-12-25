// @ts-expect-error The project carries no types for Node.
import { readdirSync, readFileSync } from 'node:fs'; import { expect, test } from 'vitest';
/** A level of detail that loses its clothes leaves a head floating over the ramp, and only from far away, where nobody looks while testing. */
const people = (readdirSync('public/people') as string[]).filter(f => f.endsWith('.json'));
test.each(people)('%s keeps clothes and legs at every distance', file => {
  const { head, data } = JSON.parse(readFileSync(`public/people/${file}`, 'utf8')) as { head: { n: number; P: [number, number]; L: [number, number][] }; data: string }, b = Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer, p = new Int16Array(b, head.P[0], head.n * 3);
  const cover = ([at, length]: [number, number]) => { const t = new Uint16Array(b, at, length), sum = { legs: 0, body: 0 }; for (let i = 0; i < length; i += 3) { const [q, r, s] = [0, 1, 2].map(k => [0, 1, 2].map(c => p[t[i + k] * 3 + c] * 2.2 / 32767)), u = r.map((v, c) => v - q[c]), w = s.map((v, c) => v - q[c]), a = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2, y = (q[1] + r[1] + s[1]) / 3; if (y > 0.2 && y < 0.8) sum.legs += a; else if (y >= 0.8 && y < 1.35) sum.body += a; } return sum; };
  const near = cover(head.L[0]); for (const l of head.L) { const c = cover(l); expect(c.legs).toBeGreaterThan(near.legs * 0.75); expect(c.body).toBeGreaterThan(near.body * 0.75); }
});
