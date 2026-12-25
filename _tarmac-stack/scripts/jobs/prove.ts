/** Runs solve.ts for a list of jobs. Usage: prove.ts outDir id [id ...]. Writes outDir/id.json (see Solved) and outDir/id.svg. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { JOBS } from '../../src/game/jobs/defs.ts';
import { draw } from './draw.ts';
import { RECIPES } from './recipes.ts';
import { driveJob, planJob } from './solve.ts';
const [dir, ...ids] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
for (const id of ids) {
  const J = JOBS.find(j => j.id === id)!, t = Date.now(), lines: string[] = [], P = planJob(J, s => lines.push(s)), took = () => `${((Date.now() - t) / 1000).toFixed(0)}s`; if (!P) { console.log(`${id}: NO PLAN ${took()}\n${lines.join('\n')}`); writeFileSync(`${dir}/${id}.svg`, draw(J, J.planes.map(q => q.at ?? null), J.planes.map((q, i) => RECIPES[id].steps.filter(s => s.i === i).at(-1)?.to ?? q.at ?? null))); continue; }
  writeFileSync(`${dir}/${id}.svg`, draw(J, P.start, P.end, P.legs.map(l => ({ i: l.i, pts: l.path }))));
  const D = await driveJob(J, P); console.log(`${id}: ${D.why ? `FAILED ${D.why}` : D.events.length ? 'NOT CLEAN' : 'ok'} | ${D.time}s, ${P.legs.length} tows, gap ${D.gap} ${D.gapWhere} | ${took()}\n${lines.join('\n')}${D.events.length ? `\n  ${D.events.slice(0, 3).join('\n  ')}` : ''}`);
  const { why, events, ...ok } = D; if (!why && !events.length) writeFileSync(`${dir}/${id}.json`, JSON.stringify({ id, ...P, ...ok, end: P.end, parked: ok.end, hooks: P.legs.length }));
}
