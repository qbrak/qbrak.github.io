import type { Obstacle } from '../../src/engine/index.ts';
import { doorOf, type JobDef } from '../../src/game/jobs/defs.ts';
/** The door panels where they stand when the door is open. */
export function panels(J: JobDef): Obstacle[] { const d = doorOf(J); return d ? [-1, 1].map(s => ({ name: 'hangar door', x: d.x + s * d.w * 0.625, z: d.z + 0.27, w: d.w / 4 + 0.12, d: 0.34, h: d.h })) : []; }
