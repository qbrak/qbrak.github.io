/** Floor plan of a job as SVG: aircraft piece by piece, higher pieces lighter, with tow paths. */
import { AIRCRAFT, patchesAt, type Pose } from '../../src/engine/index.ts';
import { JOBS, solids, type JobDef } from '../../src/game/jobs/defs.ts';
const TINT = ['#e8b23a', '#5aa9e6', '#7ccf8a', '#e58a6b', '#c49be0', '#e6e0d0'];
export function draw(j: JobDef, start: (Pose | null)[], end: (Pose | null)[], paths: { i: number; pts: { x: number; z: number }[] }[] = [], b = { x0: -34, x1: 34, z0: -48, z1: 34 }): string {
  const o: string[] = [], poly = (pts: { x: number; z: number }[], s: string) => o.push(`<polygon points="${pts.map(q => `${q.x.toFixed(2)},${q.z.toFixed(2)}`).join(' ')}" ${s}/>`), rect = (x: number, z: number, w: number, d: number, s: string) => o.push(`<rect x="${x - w / 2}" y="${z - d / 2}" width="${w}" height="${d}" ${s}/>`);
  rect((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.x1 - b.x0, b.z1 - b.z0, 'fill="#3a3e3c"'); rect(j.zone.x, j.zone.z, j.zone.w, j.zone.d, 'fill="#5d6263" stroke="#fff" stroke-width=".15"'); if (j.box) rect(j.box.x, j.box.z, j.box.w, j.box.d, 'fill="#456" stroke="#8cf" stroke-width=".15"');
  const plane = (i: number, p: Pose, a: number, dash: boolean) => { for (const q of patchesAt(AIRCRAFT[j.planes[i].type], p).filter(q => !/gear/.test(q.name)).sort((u, v) => u.hi - v.hi)) poly(q.pts, `fill="${TINT[i]}" fill-opacity="${a * (q.lo > 2 ? 0.55 : 0.85)}" ${dash ? `stroke="${TINT[i]}" stroke-width=".06"` : ''}`); };
  start.forEach((p, i) => { if (p) plane(i, p, 0.25, true); }); end.forEach((p, i) => { if (p) plane(i, p, 1, false); });
  for (const s of solids(j)) rect(s.x, s.z, s.w, s.d, s.lo ? 'fill="none" stroke="#f66" stroke-width=".12" stroke-dasharray=".6 .3"' : 'fill="#c9ced3"');
  for (const { i, pts } of paths) o.push(`<polyline points="${pts.map(q => `${q.x.toFixed(2)},${q.z.toFixed(2)}`).join(' ')}" fill="none" stroke="${TINT[i]}" stroke-width=".25"/>`);
  o.push(`<text x="${b.x0 + 1}" y="${b.z0 + 3}" font-size="2.6" fill="#fff" font-family="sans-serif">${JOBS.indexOf(j) + 1}. ${j.name}</text>`); return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.x0} ${b.z0} ${b.x1 - b.x0} ${b.z1 - b.z0}" width="${(b.x1 - b.x0) * 7}" height="${(b.z1 - b.z0) * 7}">${o.join('')}</svg>`;
}
