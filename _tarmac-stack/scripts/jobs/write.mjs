// Collects the proofs that solve.ts wrote into src/game/jobs/jobs.json (what the game needs) and scripts/jobs/proofs.json (the paths, for tests and rides).
// Usage: node scripts/jobs/write.mjs dir
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const dir = process.argv[2], game = {}, proofs = {};
for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
  const s = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')), r = v => +v.toFixed(5);
  game[s.id] = { start: s.start, end: s.end, tows: s.legs.map(l => l.i), time: s.time, gap: s.gap };
  proofs[s.id] = s.legs.map(l => ({ i: l.i, path: l.path.map(q => [r(q.x), r(q.z), +q.yaw.toFixed(6), +q.d.toFixed(6), q.dir]) }));
}
writeFileSync('src/game/jobs/jobs.json', `{\n${Object.entries(game).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`);
writeFileSync('scripts/jobs/proofs.json', `{\n${Object.entries(proofs).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`); console.log(Object.keys(game).length, 'jobs');
