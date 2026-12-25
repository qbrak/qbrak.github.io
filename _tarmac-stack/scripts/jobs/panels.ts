import { LAP, PANEL, RAIL, RAILS, panelCount, type Obstacle } from '../../src/engine/index.ts';
import { doorOf, type JobDef } from '../../src/game/jobs/defs.ts';
/** The door panels where they stand when the door is open: stacked to the right of the doorway. */
export function panels(J: JobDef): Obstacle[] { const d = doorOf(J); if (!d) return []; const n = panelCount(d.w), w = d.w / n + LAP; return [{ name: 'hangar door', x: d.x + (d.w + w) / 2, z: d.z + RAIL + RAILS * (n - 1) / 2, w, d: RAILS * (n - 1) + PANEL, h: d.h }]; }
